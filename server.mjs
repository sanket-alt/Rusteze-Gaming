import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import Redis from 'ioredis';
import { WebSocketServer, WebSocket } from 'ws';

const root = fileURLToPath(new URL('.', import.meta.url));
const codeChars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const roomLifetime = 86400;
const reconnectGraceMs = Number(process.env.RECONNECT_GRACE_MS) || 90000;
const snapshotIntervalMs = 1000;
const deployment = process.env.VERCEL_ENV === 'production' ? 'production'
  : process.env.VERCEL_ENV === 'preview' ? 'preview' : 'local';
const eventChannel = `rusteze:${deployment}:room-events`;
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
const tokenHash = token => createHash('sha256').update(token).digest('hex');

const roomMutationScript = `
local raw = redis.call('GET', KEYS[1])
if not raw then return cjson.encode({status='missing'}) end
local room = cjson.decode(raw)
local op, now = ARGV[1], tonumber(ARGV[2])
local grace, ttl = tonumber(ARGV[3]), tonumber(ARGV[4])
local function removePlayer(index)
  table.remove(room.players, index)
end
local function sweep()
  for i = #room.players, 1, -1 do
    local p = room.players[i]
    if tonumber(p.leaseUntil or 0) <= now then removePlayer(i) end
  end
  if #room.players == 0 then return false end
  local hostFound = false
  for _, p in ipairs(room.players) do if p.id == room.hostId then hostFound = true end end
  if not hostFound then room.hostId = room.players[1].id end
  local done = room.phase == 'race'
  if done then
    for _, p in ipairs(room.players) do
      local found = false
      for _, entry in ipairs(room.finished or {}) do if entry.id == p.id then found = true; break end end
      if not found then done = false; break end
    end
  end
  if done then room.lastResults = room.finished; room.phase = 'lobby' end
  return true
end
local function save()
  redis.call('SET', KEYS[1], cjson.encode(room), 'EX', ttl)
end
local function result(status, changed)
  if changed then save() end
  return cjson.encode({status=status, room=room, changed=changed or false})
end
if op == 'join' then
  sweep()
  if #room.players == 0 and room.phase == 'race' then return cjson.encode({status='missing'}) end
  if room.phase ~= 'lobby' then return cjson.encode({status='started'}) end
  if #room.players >= 15 then return cjson.encode({status='full'}) end
  local player = cjson.decode(ARGV[5])
  if #room.players == 0 then room.hostId = player.id end
  local used = {}
  for _, p in ipairs(room.players) do used[tonumber(p.slot)] = true end
  local slot = 0
  while used[slot] do slot = slot + 1 end
  player.slot, player.generation = slot, 1
  player.connected, player.leaseUntil = true, now + grace
  player.state, player.lastSeq = nil, 0
  table.insert(room.players, player)
  return result('ok', true)
elseif op == 'resume' then
  local id, hash = ARGV[5], ARGV[6]
  local index
  for i, p in ipairs(room.players) do if p.id == id then index = i; break end end
  if not index then return cjson.encode({status='expired'}) end
  local player = room.players[index]
  if player.tokenHash ~= hash then return cjson.encode({status='invalid-token'}) end
  if tonumber(player.leaseUntil or 0) <= now then
    removePlayer(index)
    if not sweep() then redis.call('DEL', KEYS[1]); return cjson.encode({status='expired'}) end
    save()
    return cjson.encode({status='expired', room=room})
  end
  player.generation = tonumber(player.generation or 0) + 1
  player.connected, player.leaseUntil = true, now + grace
  if ARGV[7] ~= '' then player.lastSeq = math.max(tonumber(player.lastSeq or 0), tonumber(ARGV[7])) end
  return result('ok', true)
elseif op == 'state' or op == 'heartbeat' or op == 'disconnect' or op == 'leave' then
  local id, generation = ARGV[5], tonumber(ARGV[6])
  local index
  for i, p in ipairs(room.players) do
    if p.id == id and tonumber(p.generation) == generation then index = i; break end
  end
  if not index then return cjson.encode({status='stale'}) end
  local player = room.players[index]
  if op == 'heartbeat' then
    player.connected, player.leaseUntil = true, now + grace
    sweep()
    return result('ok', true)
  elseif op == 'disconnect' then
    player.connected, player.leaseUntil = false, now + grace
    return result('ok', true)
  elseif op == 'leave' then
    removePlayer(index)
    if #room.players == 0 then redis.call('DEL', KEYS[1]); return cjson.encode({status='closed'}) end
    if room.hostId == id then room.hostId = room.players[1].id end
    sweep()
    return result('ok', true)
  end
  local raceId, seq = ARGV[7], tonumber(ARGV[8])
  if room.phase ~= 'race' or room.raceId ~= raceId then return cjson.encode({status='stale'}) end
  local state = cjson.decode(ARGV[9])
  if seq <= tonumber(player.lastSeq or 0) then return cjson.encode({status='stale'}) end
  player.lastSeq = seq
  player.connected, player.leaseUntil = true, now + grace
  if now - tonumber(player.snapshotAt or 0) >= tonumber(ARGV[10]) then
    player.state = state
    player.snapshotAt = now
    save()
  end
  redis.call('PUBLISH', ARGV[11], cjson.encode({
    type='state', code=room.code, playerId=id, raceId=raceId, state=state
  }))
  return cjson.encode({status='ok', state=state})
elseif op == 'start' then
  sweep()
  if #room.players == 0 then return cjson.encode({status='missing'}) end
  local authorized = false
  for _, p in ipairs(room.players) do
    if p.id == ARGV[5] and tonumber(p.generation) == tonumber(ARGV[6]) and tonumber(p.leaseUntil) > now then
      authorized = true
    end
  end
  if not authorized then return cjson.encode({status='stale'}) end
  if room.hostId ~= ARGV[5] then return cjson.encode({status='not-host'}) end
  if room.phase == 'race' then return cjson.encode({status='already-started', room=room}) end
  if room.phase ~= 'lobby' or #room.players < 2 then save(); return cjson.encode({status='not-ready'}) end
  room.phase, room.settings = 'race', cjson.decode(ARGV[7])
  room.raceId, room.startedAt = ARGV[8], now
  room.finished, room.snapshotAt = {}, now
  for _, p in ipairs(room.players) do p.lastSeq, p.state, p.snapshotAt = 0, nil, now end
  return result('ok', true)
elseif op == 'finish' then
  local id, generation, raceId = ARGV[5], tonumber(ARGV[6]), ARGV[7]
  if room.phase ~= 'race' or room.raceId ~= raceId then return cjson.encode({status='stale'}) end
  local player
  for _, p in ipairs(room.players) do
    if p.id == id and tonumber(p.generation) == generation then player = p; break end
  end
  if not player then return cjson.encode({status='stale'}) end
  for _, entry in ipairs(room.finished or {}) do
    if entry.id == id then return cjson.encode({status='duplicate', room=room}) end
  end
  room.finished = room.finished or {}
  table.insert(room.finished, {id=id, time=tonumber(ARGV[8])})
  local done = true
  for _, p in ipairs(room.players) do
    local found = false
    for _, entry in ipairs(room.finished) do if entry.id == p.id then found = true; break end end
    if not found then done = false; break end
  end
  if done then
    room.lastResults = room.finished
    room.phase = 'lobby'
  end
  return result('ok', true)
end
return cjson.encode({status='invalid-operation'})
`;

function roomData(room) {
  return {
    code: room.code,
    hostId: room.hostId,
    phase: room.phase,
    settings: room.settings,
    raceId: room.raceId || null,
    startedAt: room.startedAt || null,
    finished: Array.isArray(room.finished) ? room.finished : [...(room.finished || [])],
    lastResults: room.lastResults || [],
    players: room.players.map(({ id, name, driver, slot, generation, connected, leaseUntil, state, lastSeq }) =>
      ({ id, name, driver, slot, generation, connected, leaseUntil, state: state || null, lastSeq: lastSeq || 0 }))
  };
}

function publicRoom(room, selfId) {
  return {
    type: 'room',
    code: room.code,
    hostId: room.hostId,
    phase: room.phase,
    settings: room.settings,
    raceId: room.raceId || null,
    startedAt: room.startedAt || null,
    finished: Array.isArray(room.finished) ? room.finished : [...(room.finished || [])],
    lastResults: room.lastResults || [],
    players: room.players.map(({ id, name, driver, slot, connected }) =>
      ({ id, name, driver, slot, connected })),
    selfId
  };
}

function send(socket, value) {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(value));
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
      !bounded(state.gear, 1, 6) || !bounded(state.elapsed, 0, 1e7)) return null;
  return {
    s: state.s, d: state.d, h: state.h, u: state.u, v: state.v, elapsed: state.elapsed,
    lap: state.lap, gear: state.gear,
    steer: bounded(state.steer, -.5, .5) ? state.steer : 0,
    rpm: bounded(state.rpm, 0, 12000) ? state.rpm : 1700,
    finished: state.finished === true,
    finishTime: bounded(state.finishTime, 0, 1e7) ? state.finishTime : 0
  };
}

export function createGameServer({
  directory = root, serveStatic = true, distributed = false,
  reconnectGrace = reconnectGraceMs, snapshotInterval = snapshotIntervalMs
} = {}) {
  const baseDirectory = resolve(directory);
  const rooms = new Map(), clients = new Set(), localSockets = new Map();
  let redis, subscriber, redisReady;

  if (distributed) {
    if (!process.env.REDIS_URL) throw Error('Set REDIS_URL to the Upstash Redis TLS connection URL.');
    redis = new Redis(process.env.REDIS_URL, {
      lazyConnect: true, maxRetriesPerRequest: null, enableReadyCheck: true
    });
    subscriber = redis.duplicate({ lazyConnect: true, maxRetriesPerRequest: null, enableReadyCheck: true });
    redis.on('error', error => console.error('Room Redis publisher error:', error.message));
    subscriber.on('error', error => console.error('Room Redis subscriber error:', error.message));
  }

  const roomKey = code => `rusteze:${deployment}:room:${code}`;
  const applyRoom = data => {
    const previous = rooms.get(data.code);
    const previousPlayers = new Map((previous?.players || []).map(player => [player.id, player]));
    const room = {
      ...data,
      players: data.players.map(player => ({
        ...previousPlayers.get(player.id), ...player,
        tokenHash: player.tokenHash || previousPlayers.get(player.id)?.tokenHash,
        socket: localSockets.get(player.id)?.generation === player.generation
          ? localSockets.get(player.id).socket : null
      })),
      finished: Array.isArray(data.finished) ? data.finished : []
    };
    rooms.set(room.code, room);
    return room;
  };
  const keyRoom = room => roomData(room);

  async function readyRedis() {
    if (!redisReady) {
      redisReady = Promise.all([redis.connect(), subscriber.connect()])
        .then(() => subscriber.subscribe(eventChannel))
        .catch(error => { redisReady = null; throw error; });
    }
    return redisReady;
  }
  async function publish(event) {
    if (distributed) {
      await readyRedis();
      await redis.publish(eventChannel, JSON.stringify(event));
    } else {
      await receiveEvent(event);
    }
  }
  function deliverRoom(room) {
    for (const player of room.players) {
      const local = localSockets.get(player.id);
      if (local?.generation === player.generation) send(local.socket, publicRoom(room, player.id));
    }
  }
  async function receiveEvent(event) {
    if (event.type === 'room') {
      deliverRoom(applyRoom(event.room));
    } else if (event.type === 'started') {
      const room = applyRoom(event.room);
      for (const player of room.players) {
        const local = localSockets.get(player.id);
        if (local?.generation === player.generation)
          send(local.socket, { type: 'started', players: room.players.map(({ id, name, driver, slot }) => ({ id, name, driver, slot })),
            settings: room.settings, raceId: room.raceId, startedAt: room.startedAt });
      }
    } else if (event.type === 'state') {
      const room = rooms.get(event.code);
      for (const player of room?.players || []) {
        const local = localSockets.get(player.id);
        if (player.id !== event.playerId && local?.generation === player.generation)
          send(local.socket, { type: 'state', playerId: event.playerId, raceId: event.raceId, state: event.state });
      }
    } else if (event.type === 'finished') {
      const room = rooms.get(event.code);
      for (const player of room?.players || []) {
        const local = localSockets.get(player.id);
        if (local?.generation === player.generation)
          send(local.socket, { type: 'finished', playerId: event.playerId, finishTime: event.finishTime, raceId: event.raceId });
      }
    } else if (event.type === 'superseded') {
      const local = localSockets.get(event.playerId);
      if (local?.generation < event.generation) {
        localSockets.delete(event.playerId);
        local.socket.close(4001, 'Session resumed elsewhere');
      }
    } else if (event.type === 'closed') {
      rooms.delete(event.code);
      for (const socket of clients)
        if (socket.player?.room === event.code) {
          send(socket, { type: 'error', message: 'The room was closed.' });
          socket.close();
        }
    }
  }
  if (distributed) subscriber.on('message', (channel, raw) => {
    if (channel !== eventChannel) return;
    try { void receiveEvent(JSON.parse(raw)); }
    catch (error) { console.error('Room event delivery failed:', error.message); }
  });

  const http = createServer((request, response) => {
    if (!serveStatic) { response.writeHead(404).end('Not found'); return; }
    let pathname;
    try { pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname); }
    catch { response.writeHead(400).end('Bad request'); return; }
    const relative = pathname === '/' ? 'index.html' : pathname.slice(1);
    const file = resolve(baseDirectory, relative);
    if (file !== baseDirectory && !file.startsWith(baseDirectory + sep)) { response.writeHead(403).end('Forbidden'); return; }
    if (!existsSync(file) || !statSync(file).isFile()) { response.writeHead(404).end('Not found'); return; }
    response.writeHead(200, {
      'Content-Type': mimeTypes[extname(file)] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff'
    });
    createReadStream(file).pipe(response);
  });
  const wss = new WebSocketServer({ server: http, maxPayload: 4096 });

  async function mutate(room, op, args = []) {
    if (distributed) {
      await readyRedis();
      const raw = await redis.eval(
        roomMutationScript, 1, roomKey(room),
        op, Date.now(), reconnectGrace, roomLifetime, ...args, eventChannel
      );
      return JSON.parse(raw);
    }
    return mutateLocal(room, op, args);
  }
  function sweepLocal(room) {
    const now = Date.now();
    room.players = room.players.filter(player => player.leaseUntil > now);
    if (!room.players.length) { rooms.delete(room.code); return false; }
    if (!room.players.some(player => player.id === room.hostId)) room.hostId = room.players[0].id;
    if (room.phase === 'race' && room.players.every(player =>
      room.finished.some(entry => entry.id === player.id))) {
      room.lastResults = room.finished;
      room.phase = 'lobby';
    }
    return true;
  }
  function mutateLocal(code, op, args) {
    let room = rooms.get(code);
    if (!room) return { status: 'missing' };
    const now = Date.now();
    if (op === 'join') {
      sweepLocal(room);
      if (!room.players.length && room.phase === 'race') return { status: 'missing' };
      if (room.phase !== 'lobby') return { status: 'started' };
      if (room.players.length >= 15) return { status: 'full' };
      const player = JSON.parse(args[0]);
      const used = new Set(room.players.map(entry => entry.slot));
      player.slot = 0;
      while (used.has(player.slot)) player.slot++;
      Object.assign(player, { generation: 1, connected: true, leaseUntil: now + reconnectGrace, state: null, lastSeq: 0 });
      if (!room.players.length) room.hostId = player.id;
      room.players.push(player);
      rooms.set(code, room);
      return { status: 'ok', room };
    }
    if (op === 'resume') {
      const [id, hash, seq] = args;
      const player = room.players.find(entry => entry.id === id);
      if (!player) return { status: 'expired' };
      if (player.tokenHash !== hash) return { status: 'invalid-token' };
      if (player.leaseUntil <= now) {
        room.players = room.players.filter(entry => entry.id !== id);
        sweepLocal(room);
        return { status: 'expired', room };
      }
      player.generation++;
      player.connected = true;
      player.leaseUntil = now + reconnectGrace;
      player.lastSeq = Math.max(player.lastSeq || 0, Number(seq) || 0);
      return { status: 'ok', room };
    }
    const player = room.players.find(entry => entry.id === args[0] && entry.generation === Number(args[1]));
    if (['state', 'heartbeat', 'disconnect', 'leave'].includes(op) && !player) return { status: 'stale' };
    if (op === 'heartbeat') {
      player.connected = true; player.leaseUntil = now + reconnectGrace;
      sweepLocal(room);
      return { status: 'ok', room };
    }
    if (op === 'disconnect') {
      player.connected = false; player.leaseUntil = now + reconnectGrace;
      return { status: 'ok', room };
    }
    if (op === 'leave') {
      room.players = room.players.filter(entry => entry.id !== player.id);
      if (!room.players.length) { rooms.delete(code); return { status: 'closed' }; }
      if (room.hostId === player.id) room.hostId = room.players[0].id;
      sweepLocal(room);
      return { status: 'ok', room };
    }
    if (op === 'state') {
      const [raceId, seq, state] = args.slice(2);
      if (room.phase !== 'race' || room.raceId !== raceId || Number(seq) <= (player.lastSeq || 0))
        return { status: 'stale' };
      player.lastSeq = Number(seq);
      player.connected = true; player.leaseUntil = now + reconnectGrace;
      if (now - (player.snapshotAt || 0) >= snapshotInterval) {
        player.state = JSON.parse(state);
        player.snapshotAt = now;
      }
      return { status: 'ok', room, state: JSON.parse(state) };
    }
    if (op === 'start') {
      sweepLocal(room);
      if (!room.players.length) return { status: 'missing' };
      if (!room.players.some(entry => entry.id === args[0] &&
        entry.generation === Number(args[1]) && entry.leaseUntil > now)) return { status: 'stale' };
      if (room.hostId !== args[0]) return { status: 'not-host' };
      if (room.phase === 'race') return { status: 'already-started', room };
      if (room.players.length < 2) return { status: 'not-ready' };
      room.phase = 'race'; room.settings = JSON.parse(args[2]); room.raceId = args[3];
      room.startedAt = now; room.finished = []; room.snapshotAt = now;
      for (const entry of room.players) { entry.lastSeq = 0; entry.state = null; entry.snapshotAt = now; }
      return { status: 'ok', room };
    }
    if (op === 'finish') {
      const [id, generation, raceId, finishTime] = args;
      if (room.phase !== 'race' || room.raceId !== raceId || !room.players.some(p => p.id === id && p.generation === Number(generation)))
        return { status: 'stale' };
      if (room.finished.some(entry => entry.id === id)) return { status: 'duplicate', room };
      room.finished.push({ id, time: Number(finishTime) });
      if (room.players.every(entry => room.finished.some(result => result.id === entry.id))) {
        room.lastResults = room.finished;
        room.phase = 'lobby';
      }
      return { status: 'ok', room };
    }
    return { status: 'invalid-operation' };
  }

  async function updateRoom(result, broadcast = true) {
    if (!result.room || !result.changed && !broadcast) return;
    const room = applyRoom(roomData(result.room));
    await publish({ type: 'room', room: keyRoom(room) });
  }
  function tokenFor(socket) {
    return socket.player && localSockets.get(socket.player.id)?.generation === socket.player.generation;
  }
  function error(socket, message) { send(socket, { type: 'error', message }); }

  async function createOrJoin(socket, message) {
    if (socket.player) { error(socket, 'You are already in a room.'); return; }
    const id = randomUUID(), sessionToken = randomBytes(32).toString('base64url');
    const player = {
      id, name: cleanName(message.name), driver: message.driver === 0 ? 0 : 1, slot: 0,
      tokenHash: tokenHash(sessionToken), generation: 1, connected: true,
      leaseUntil: Date.now() + reconnectGrace, state: null, lastSeq: 0
    };
    if (message.type === 'create') {
      let room;
      do {
        const code = Array.from({ length: 6 }, () => codeChars[Math.floor(Math.random() * codeChars.length)]).join('');
        room = {
          code, hostId: id, phase: 'lobby', settings: null, raceId: null, startedAt: null,
          snapshotAt: Date.now(), players: [player], finished: [], lastResults: []
        };
        if (distributed) {
          await readyRedis();
          if (await redis.set(roomKey(code), JSON.stringify(room), 'EX', roomLifetime, 'NX') !== 'OK') room = null;
        } else if (rooms.has(code)) room = null;
      } while (!room);
      if (!distributed) rooms.set(room.code, room);
      socket.player = { id, room: room.code, generation: 1 };
      localSockets.set(id, { socket, generation: 1 });
      applyRoom(roomData(room));
      send(socket, { ...publicRoom(room, id), sessionToken });
      await publish({ type: 'room', room: roomData(room) });
      return;
    }
    const code = typeof message.code === 'string' ? message.code.trim().toUpperCase() : '';
    if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) { error(socket, 'Room not found. Check the code and try again.'); return; }
    const result = await mutate(code, 'join', [JSON.stringify(player)]);
    if (result.status !== 'ok') {
      error(socket, result.status === 'started' ? 'That race is already in progress.'
        : result.status === 'full' ? 'That room is full (15 racers maximum).' : 'Room not found. Check the code and try again.');
      return;
    }
    const room = result.room, joined = room.players.find(entry => entry.id === id);
    socket.player = { id, room: code, generation: 1 };
    localSockets.set(id, { socket, generation: 1 });
    applyRoom(roomData(room));
    send(socket, { ...publicRoom(room, id), sessionToken });
    await publish({ type: 'room', room: roomData(room) });
  }

  async function resumePlayer(socket, message) {
    if (socket.player) { error(socket, 'This connection already has a room session.'); return; }
    const code = typeof message.code === 'string' ? message.code.trim().toUpperCase() : '';
    const id = typeof message.playerId === 'string' ? message.playerId : '';
    const token = typeof message.sessionToken === 'string' ? message.sessionToken : '';
    if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code) || !id || token.length < 40 || token.length > 64) {
      error(socket, 'Room session is invalid or expired.'); return;
    }
    const lastSeq = Number.isSafeInteger(message.lastSeq) && message.lastSeq >= 0 ? message.lastSeq : 0;
    const result = await mutate(code, 'resume', [id, tokenHash(token), String(lastSeq)]);
    if (result.status !== 'ok') {
      error(socket, result.status === 'invalid-token' ? 'Room session token is invalid.' : 'Room session expired. Rejoin from the lobby.');
      return;
    }
    const room = result.room, player = room.players.find(entry => entry.id === id);
    const old = localSockets.get(id);
    socket.player = { id, room: code, generation: player.generation };
    socket.lastStateSeq = Number(player.lastSeq) || 0;
    localSockets.set(id, { socket, generation: player.generation });
    applyRoom(roomData(room));
    send(socket, {
      ...publicRoom(room, id), type: 'resumed', selfId: id,
      generation: player.generation,
      players: room.players.map(({ id: playerId, name, driver, slot, connected, state, lastSeq }) =>
        ({ id: playerId, name, driver, slot, connected, state: state || null, lastSeq: lastSeq || 0 })),
      raceId: room.raceId || null, selfState: player.state || null,
      elapsed: player.state?.elapsed || 0, finishRecords: room.finished
    });
    if (old && old.socket !== socket) {
      if (distributed) await publish({ type: 'superseded', playerId: id, generation: player.generation });
      if (old.generation < player.generation) old.socket.close(4001, 'Session resumed');
    }
    await publish({ type: 'room', room: roomData(room) });
  }

  async function handleMessage(socket, message) {
    if (message.type === 'create' || message.type === 'join') return createOrJoin(socket, message);
    if (message.type === 'resume') return resumePlayer(socket, message);
    const player = socket.player;
    if (!player || !tokenFor(socket)) { error(socket, 'Join a room first.'); return; }
    if (message.type === 'leave') {
      const result = await mutate(player.room, 'leave', [player.id, player.generation]);
      if (localSockets.get(player.id)?.socket === socket)
        localSockets.delete(player.id);
      socket.player = null;
      if (result.status === 'closed') {
        rooms.delete(player.room);
        await publish({ type: 'closed', code: player.room });
      } else if (result.status === 'ok') await publish({ type: 'room', room: roomData(result.room) });
      return;
    }
    if (message.type === 'heartbeat') {
      const result = await mutate(player.room, 'heartbeat', [player.id, player.generation]);
      if (result.status === 'ok') await updateRoom(result);
      return;
    }
    if (message.type === 'start') {
      const settings = raceSettings(message.settings), raceId = randomUUID();
      const result = await mutate(player.room, 'start', [
        player.id, player.generation, JSON.stringify(settings), raceId
      ]);
      if (result.status === 'not-host') { error(socket, 'Only the room host can start the race.'); return; }
      if (result.status === 'not-ready') { error(socket, 'At least two racers are needed to start.'); return; }
      if (result.status === 'ok') {
        applyRoom(roomData(result.room));
        await publish({ type: 'started', room: roomData(result.room) });
      }
      return;
    }
    if (message.type === 'state') {
      const state = checkedState(message.state);
      if (!state || typeof message.raceId !== 'string' || !Number.isSafeInteger(message.seq)) return;
      const now = Date.now();
      if (now - socket.lastStateAt < 180 || message.seq <= (socket.lastStateSeq || 0)) return;
      socket.lastStateAt = now;
      socket.lastStateSeq = message.seq;
      const result = await mutate(player.room, 'state', [
        player.id, player.generation, message.raceId, message.seq, JSON.stringify(state), snapshotInterval
      ]);
      if (result.status === 'ok') {
        if (!distributed)
          await receiveEvent({ type: 'state', code: player.room, playerId: player.id, raceId: message.raceId, state });
      }
      return;
    }
    if (message.type === 'finish') {
      const finishTime = bounded(message.finishTime, 0, 1e7) ? message.finishTime : 0;
      const result = await mutate(player.room, 'finish', [
        player.id, player.generation, message.raceId, finishTime
      ]);
      if (result.status === 'ok') {
        applyRoom(roomData(result.room));
        await publish({
          type: 'finished', code: player.room, playerId: player.id, finishTime, raceId: message.raceId
        });
        if (result.room.phase === 'lobby') await publish({ type: 'room', room: roomData(result.room) });
      } else if (result.status === 'duplicate') {
        send(socket, { type: 'finish-ack', raceId: message.raceId });
      }
    }
  }

  async function disconnect(socket) {
    clients.delete(socket);
    const player = socket.player;
    if (!player) return;
    socket.player = null;
    const current = localSockets.get(player.id);
    if (current?.socket !== socket || current.generation !== player.generation) return;
    localSockets.delete(player.id);
    const result = await mutate(player.room, 'disconnect', [player.id, player.generation]);
    if (result.status === 'ok') await publish({ type: 'room', room: roomData(result.room) });
  }

  wss.on('connection', socket => {
    clients.add(socket);
    socket.player = null;
    socket.lastStateAt = 0;
    socket.lastStateSeq = 0;
    socket.messageChain = Promise.resolve();
    socket.on('message', raw => {
      socket.messageChain = socket.messageChain.then(async () => {
        let message;
        try { message = JSON.parse(raw.toString()); }
        catch { error(socket, 'Invalid message.'); return; }
        if (!message || typeof message.type !== 'string') { error(socket, 'Invalid message.'); return; }
        try { await handleMessage(socket, message); }
        catch (failure) {
          console.error('Room request failed:', failure.message);
          error(socket, 'Room service temporarily unavailable.');
        }
      });
    });
    socket.on('close', () => { void disconnect(socket).catch(failure => console.error('Room cleanup failed:', failure.message)); });
    socket.on('error', failure => console.error('Room WebSocket error:', failure.message));
  });

  return {
    http, wss,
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
  service.http.listen(port, host, () => console.log(`Rusteze Racing listening on http://${host}:${port}`));
}
