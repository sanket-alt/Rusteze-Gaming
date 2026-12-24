import { randomUUID } from 'node:crypto';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import Redis from 'ioredis';
import { WebSocketServer, WebSocket } from 'ws';

const root = fileURLToPath(new URL('.', import.meta.url));
const codeChars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const roomLifetime = 86400;
const eventChannel = 'rusteze:room-events';
const mimeTypes = {
  '.bin': 'application/octet-stream',
  '.css': 'text/css; charset=utf-8',
  '.glsl': 'text/plain; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8'
};
const finite = value => typeof value === 'number' && Number.isFinite(value);
const bounded = (value, min, max) => finite(value) && value >= min && value <= max;
const cleanName = name => typeof name === 'string'
  ? [...name.trim()].slice(0, 18).join('') || 'Racer'
  : 'Racer';

const joinRoomScript = `
local raw = redis.call('GET', KEYS[1])
if not raw then return 'missing' end
local room = cjson.decode(raw)
if room.phase ~= 'lobby' then return 'started' end
if #room.players >= 15 then return 'full' end
local player = cjson.decode(ARGV[1])
local used = {}
for _, entry in ipairs(room.players) do used[tonumber(entry.slot)] = true end
local slot = 0
while used[slot] do slot = slot + 1 end
player.slot = slot
table.insert(room.players, player)
redis.call('SET', KEYS[1], cjson.encode(room), 'EX', ARGV[2])
return cjson.encode(room)
`;

const startRoomScript = `
local raw = redis.call('GET', KEYS[1])
if not raw then return 'missing' end
local room = cjson.decode(raw)
if room.hostId ~= ARGV[1] then return 'not-host' end
if room.phase ~= 'lobby' or #room.players < 2 then return 'not-ready' end
room.phase = 'race'
room.settings = cjson.decode(ARGV[2])
room.finished = {}
redis.call('SET', KEYS[1], cjson.encode(room), 'EX', ARGV[3])
return cjson.encode(room)
`;

const finishRoomScript = `
local raw = redis.call('GET', KEYS[1])
if not raw then return 'missing' end
local room = cjson.decode(raw)
if room.phase ~= 'race' then return 'not-racing' end
room.finished = room.finished or {}
local found = false
for _, id in ipairs(room.finished) do if id == ARGV[1] then found = true end end
if not found then table.insert(room.finished, ARGV[1]) end
local done = true
for _, player in ipairs(room.players) do
  local playerDone = false
  for _, id in ipairs(room.finished) do if id == player.id then playerDone = true end end
  if not playerDone then done = false end
end
if done then room.phase = 'lobby'; room.finished = {} end
redis.call('SET', KEYS[1], cjson.encode(room), 'EX', ARGV[2])
return cjson.encode(room)
`;

const removeRoomPlayerScript = `
local raw = redis.call('GET', KEYS[1])
if not raw then return 'missing' end
local room = cjson.decode(raw)
for index, player in ipairs(room.players) do
  if player.id == ARGV[1] then table.remove(room.players, index); break end
end
if #room.players == 0 then redis.call('DEL', KEYS[1]); return 'closed' end
if room.hostId == ARGV[1] then room.hostId = room.players[1].id end
local done = true
for _, player in ipairs(room.players) do
  local playerDone = false
  for _, id in ipairs(room.finished or {}) do if id == player.id then playerDone = true end end
  if not playerDone then done = false end
end
if room.phase == 'race' and done then room.phase = 'lobby'; room.finished = {} end
redis.call('SET', KEYS[1], cjson.encode(room), 'EX', ARGV[2])
return cjson.encode(room)
`;

function roomData(room) {
  return {
    code: room.code,
    hostId: room.hostId,
    phase: room.phase,
    settings: room.settings,
    players: room.players.map(({ id, name, driver, slot }) => ({ id, name, driver, slot })),
    finished: [...room.finished]
  };
}

function publicRoom(room, selfId) {
  return {
    type: 'room',
    code: room.code,
    hostId: room.hostId,
    selfId,
    phase: room.phase,
    settings: room.settings,
    players: room.players.map(({ id, name, driver, slot }) => ({ id, name, driver, slot }))
  };
}

function send(socket, value) {
  if (socket.readyState === WebSocket.OPEN)
    socket.send(JSON.stringify(value));
}

function raceSettings(options = {}) {
  return {
    laps: [1, 3, 5].includes(options.laps) ? options.laps : 3,
    clockMode: Number.isInteger(options.clockMode) && options.clockMode >= 0 && options.clockMode <= 3 ? options.clockMode : 2,
    difficulty: Number.isInteger(options.difficulty) && options.difficulty >= 0 && options.difficulty <= 2 ? options.difficulty : 1,
    assisted: options.assisted === true,
    tractionControl: options.tractionControl !== false
  };
}

function checkedState(state) {
  if (!state || !bounded(state.s, -100, 1e7) || !bounded(state.d, -20, 20) ||
      !bounded(state.h, -Math.PI * 4, Math.PI * 4) || !bounded(state.u, -60, 100) ||
      !bounded(state.v, -60, 60) || !bounded(state.lap, 0, 6) ||
      !bounded(state.gear, 1, 6)) return null;
  return {
    s: state.s, d: state.d, h: state.h, u: state.u, v: state.v,
    lap: state.lap, gear: state.gear,
    steer: bounded(state.steer, -.5, .5) ? state.steer : 0,
    rpm: bounded(state.rpm, 0, 12000) ? state.rpm : 1700,
    finished: state.finished === true,
    finishTime: bounded(state.finishTime, 0, 1e7) ? state.finishTime : 0
  };
}

export function createGameServer({ directory = root, serveStatic = true, distributed = false } = {}) {
  const baseDirectory = resolve(directory);
  const rooms = new Map();
  const clients = new Set();
  const localSockets = new Map();
  let redis, subscriber, redisReady;

  if (distributed) {
    if (!process.env.REDIS_URL)
      throw Error('Set REDIS_URL to your Upstash Redis TLS connection URL.');
    redis = new Redis(process.env.REDIS_URL, {
      lazyConnect: true, maxRetriesPerRequest: null, enableReadyCheck: true
    });
    subscriber = redis.duplicate({
      lazyConnect: true, maxRetriesPerRequest: null, enableReadyCheck: true
    });
    redis.on('error', error => console.error('Room Redis publisher error:', error.message));
    subscriber.on('error', error => console.error('Room Redis subscriber error:', error.message));
  }

  function readyRedis() {
    if (!redisReady) {
      redisReady = Promise.all([redis.connect(), subscriber.connect()])
        .then(() => subscriber.subscribe(eventChannel))
        .catch(error => {
          redisReady = null;
          throw error;
        });
    }
    return redisReady;
  }

  function roomKey(code) {
    return `rusteze:room:${code}`;
  }

  function applyRoom(data) {
    const finished = Array.isArray(data.finished) ? data.finished : [];
    const room = {
      ...data,
      players: data.players.map(player => ({ ...player, socket: localSockets.get(player.id) })),
      finished: new Set(finished)
    };
    rooms.set(room.code, room);
    return room;
  }

  function deliverRoom(room) {
    for (const player of room.players)
      if (player.socket) send(player.socket, publicRoom(room, player.id));
  }

  async function publish(event) {
    await readyRedis();
    await redis.publish(eventChannel, JSON.stringify(event));
  }

  async function publishRoom(room) {
    if (distributed)
      await publish({ type: 'room', room: roomData(room) });
    else
      deliverRoom(room);
  }

  async function receiveRedisEvent(raw) {
    let event;
    try {
      event = JSON.parse(raw);
    } catch (error) {
      console.error('Ignoring invalid room event from Redis:', error.message);
      return;
    }
    if (event.type === 'room') {
      deliverRoom(applyRoom(event.room));
      return;
    }
    if (event.type === 'closed') {
      rooms.delete(event.code);
      for (const socket of clients)
        if (socket.player?.room === event.code) {
          send(socket, { type: 'error', message: 'The room was closed.' });
          socket.close();
        }
      return;
    }
    const room = rooms.get(event.code);
    if (!room) return;
    if (event.type === 'started') {
      applyRoom(event.room);
      for (const player of rooms.get(event.code).players)
        if (player.socket)
          send(player.socket, { type: 'started', players: event.room.players, settings: event.room.settings });
      return;
    }
    if (event.type === 'state') {
      for (const player of room.players)
        if (player.socket && player.id !== event.playerId)
          send(player.socket, { type: 'state', playerId: event.playerId, state: event.state });
      return;
    }
    if (event.type === 'finished') {
      for (const player of room.players)
        if (player.socket)
          send(player.socket, { type: 'finished', playerId: event.playerId, finishTime: event.finishTime });
    }
  }

  if (distributed) {
    subscriber.on('message', (channel, raw) => {
      if (channel === eventChannel)
        void receiveRedisEvent(raw).catch(error => console.error('Room event delivery failed:', error));
    });
  }

  const http = createServer((request, response) => {
    if (!serveStatic) {
      response.writeHead(404).end('Not found');
      return;
    }
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    } catch {
      response.writeHead(400).end('Bad request');
      return;
    }
    const relative = pathname === '/' ? 'index.html' : pathname.slice(1);
    const file = resolve(baseDirectory, relative);
    if (file !== baseDirectory && !file.startsWith(baseDirectory + sep)) {
      response.writeHead(403).end('Forbidden');
      return;
    }
    if (!existsSync(file) || !statSync(file).isFile()) {
      response.writeHead(404).end('Not found');
      return;
    }
    response.writeHead(200, {
      'Content-Type': mimeTypes[extname(file)] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff'
    });
    createReadStream(file).pipe(response);
  });
  const wss = new WebSocketServer({ server: http, maxPayload: 4096 });

  async function removePlayer(socket) {
    clients.delete(socket);
    const player = socket.player;
    if (!player) return;
    socket.player = null;
    localSockets.delete(player.id);
    const room = rooms.get(player.room);
    if (distributed) {
      await readyRedis();
      const result = await redis.eval(removeRoomPlayerScript, 1, roomKey(player.room), player.id, roomLifetime);
      if (result === 'closed') {
        rooms.delete(player.room);
        await publish({ type: 'closed', code: player.room });
      } else if (result !== 'missing') {
        const updated = applyRoom(JSON.parse(result));
        await publishRoom(updated);
      }
      return;
    }
    if (!room) return;
    room.players = room.players.filter(entry => entry.id !== player.id);
    if (!room.players.length) {
      rooms.delete(room.code);
      return;
    }
    if (room.hostId === player.id)
      room.hostId = room.players[0].id;
    if (room.phase === 'race' && room.players.every(entry => room.finished.has(entry.id))) {
      room.phase = 'lobby';
      room.finished.clear();
    }
    deliverRoom(room);
  }

  async function createOrJoin(socket, message) {
    if (socket.player) {
      send(socket, { type: 'error', message: 'You are already in a room.' });
      return;
    }
    const id = randomUUID();
    const playerData = { id, name: cleanName(message.name), driver: message.driver === 0 ? 0 : 1, slot: 0 };
    if (distributed) {
      await readyRedis();
      if (message.type === 'create') {
        let room;
        do {
          const code = Array.from({ length: 6 }, () => codeChars[Math.floor(Math.random() * codeChars.length)]).join('');
          room = {
            code, hostId: id, phase: 'lobby', settings: null,
            players: [playerData], finished: []
          };
        } while (await redis.set(roomKey(room.code), JSON.stringify(room), 'EX', roomLifetime, 'NX') !== 'OK');
        socket.player = { ...playerData, room: room.code, socket };
        localSockets.set(id, socket);
        applyRoom(room);
        await publish({ type: 'room', room });
        return;
      }
      const code = typeof message.code === 'string' ? message.code.trim().toUpperCase() : '';
      if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) {
        send(socket, { type: 'error', message: 'Room not found. Check the code and try again.' });
        return;
      }
      const result = await redis.eval(joinRoomScript, 1, roomKey(code), JSON.stringify(playerData), roomLifetime);
      if (result === 'missing') {
        send(socket, { type: 'error', message: 'Room not found. Check the code and try again.' });
        return;
      }
      if (result === 'started') {
        send(socket, { type: 'error', message: 'That race is already in progress.' });
        return;
      }
      if (result === 'full') {
        send(socket, { type: 'error', message: 'That room is full (15 racers maximum).' });
        return;
      }
      const room = JSON.parse(result);
      socket.player = { ...playerData, slot: room.players.find(entry => entry.id === id).slot, room: code, socket };
      localSockets.set(id, socket);
      applyRoom(room);
      await publish({ type: 'room', room });
      return;
    }

    let room;
    if (message.type === 'create') {
      let code;
      do {
        code = Array.from({ length: 6 }, () => codeChars[Math.floor(Math.random() * codeChars.length)]).join('');
      } while (rooms.has(code));
      room = {
        code, hostId: null, phase: 'lobby', settings: null, players: [], finished: new Set()
      };
      rooms.set(code, room);
    } else {
      const code = typeof message.code === 'string' ? message.code.trim().toUpperCase() : '';
      if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) {
        send(socket, { type: 'error', message: 'Room not found. Check the code and try again.' });
        return;
      }
      room = rooms.get(code);
      if (!room) {
        send(socket, { type: 'error', message: 'Room not found. Check the code and try again.' });
        return;
      }
      if (room.phase !== 'lobby') {
        send(socket, { type: 'error', message: 'That race is already in progress.' });
        return;
      }
      if (room.players.length >= 15) {
        send(socket, { type: 'error', message: 'That room is full (15 racers maximum).' });
        return;
      }
    }
    const player = { ...playerData, room: room.code, socket, slot: room.players.length };
    room.players.push(player);
    if (!room.hostId) room.hostId = id;
    socket.player = player;
    await publishRoom(room);
  }

  async function handleMessage(socket, message) {
    if (message.type === 'create' || message.type === 'join') {
      await createOrJoin(socket, message);
      return;
    }
    const player = socket.player;
    const room = player && rooms.get(player.room);
    if (!room) {
      send(socket, { type: 'error', message: 'Join a room first.' });
      return;
    }
    if (message.type === 'start') {
      const settings = raceSettings(message.settings);
      if (distributed) {
        await readyRedis();
        const result = await redis.eval(
          startRoomScript, 1, roomKey(room.code), player.id, JSON.stringify(settings), roomLifetime
        );
        if (result === 'not-host') {
          send(socket, { type: 'error', message: 'Only the room host can start the race.' });
          return;
        }
        if (result === 'not-ready') {
          send(socket, { type: 'error', message: 'At least two racers are needed to start.' });
          return;
        }
        if (result === 'missing') {
          send(socket, { type: 'error', message: 'Room expired. Create a new room.' });
          return;
        }
        const startedRoom = JSON.parse(result);
        applyRoom(startedRoom);
        await publish({
          type: 'started', code: room.code, room: startedRoom,
          players: startedRoom.players, settings
        });
        return;
      }
      if (player.id !== room.hostId) {
        send(socket, { type: 'error', message: 'Only the room host can start the race.' });
        return;
      }
      if (room.phase !== 'lobby' || room.players.length < 2) {
        send(socket, { type: 'error', message: 'At least two racers are needed to start.' });
        return;
      }
      room.settings = settings;
      room.phase = 'race';
      room.finished.clear();
      const players = room.players.map(({ id, name, driver, slot }) => ({ id, name, driver, slot }));
      for (const racer of room.players)
        send(racer.socket, { type: 'started', players, settings: room.settings });
      return;
    }
    if (message.type === 'state') {
      const state = checkedState(message.state);
      if (room.phase !== 'race' || !state) return;
      const now = Date.now();
      if (now - socket.lastStateAt < 25) return;
      socket.lastStateAt = now;
      if (distributed)
        await publish({ type: 'state', code: room.code, playerId: player.id, state });
      else
        for (const racer of room.players)
          if (racer.id !== player.id)
            send(racer.socket, { type: 'state', playerId: player.id, state });
      return;
    }
    if (message.type === 'finish' && room.phase === 'race') {
      const finishTime = bounded(message.finishTime, 0, 1e7) ? message.finishTime : 0;
      if (distributed) {
        await readyRedis();
        const result = await redis.eval(finishRoomScript, 1, roomKey(room.code), player.id, roomLifetime);
        if (result === 'missing' || result === 'not-racing') return;
        const finishedRoom = JSON.parse(result);
        applyRoom(finishedRoom);
        await publish({ type: 'finished', code: room.code, playerId: player.id, finishTime });
        if (finishedRoom.phase === 'lobby')
          await publish({ type: 'room', room: finishedRoom });
      } else {
        room.finished.add(player.id);
        for (const racer of room.players)
          send(racer.socket, { type: 'finished', playerId: player.id, finishTime });
        if (room.players.every(entry => room.finished.has(entry.id))) {
          room.phase = 'lobby';
          room.finished.clear();
          deliverRoom(room);
        }
      }
      return;
    }
    if (message.type === 'leave')
      await removePlayer(socket);
  }

  wss.on('connection', socket => {
    clients.add(socket);
    socket.player = null;
    socket.lastStateAt = 0;
    socket.on('message', raw => {
      let message;
      try {
        message = JSON.parse(raw.toString());
      } catch {
        send(socket, { type: 'error', message: 'Invalid message.' });
        return;
      }
      if (!message || typeof message.type !== 'string') {
        send(socket, { type: 'error', message: 'Invalid message.' });
        return;
      }
      void handleMessage(socket, message).catch(error => {
        console.error('Room request failed:', error);
        send(socket, { type: 'error', message: 'Room service temporarily unavailable.' });
      });
    });
    socket.on('close', () => {
      void removePlayer(socket).catch(error => console.error('Room cleanup failed:', error));
    });
    socket.on('error', error => {
      console.error('Room WebSocket error:', error.message);
      void removePlayer(socket).catch(cleanupError => console.error('Room cleanup failed:', cleanupError));
    });
  });

  return {
    http,
    wss,
    close() {
      for (const socket of clients) socket.close();
      return new Promise(resolveClose => {
        wss.close(() => http.close(async () => {
          if (distributed) await Promise.all([redis.quit(), subscriber.quit()]);
          resolveClose();
        }));
      });
    }
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 8000;
  const host = process.env.HOST || '0.0.0.0';
  const service = createGameServer();
  service.http.listen(port, host, () => {
    console.log(`Rusteze Racing listening on http://${host}:${port}`);
  });
}
