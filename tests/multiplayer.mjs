import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { WebSocket } from 'ws';
import { createGameServer } from '../server.mjs';

const timeoutMs = 3000;
const waitFor = (socket, predicate, timeout = timeoutMs) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => {
    socket.off('message', onMessage);
    reject(Error('Timed out waiting for room message'));
  }, timeout);
  const onMessage = data => {
    const message = JSON.parse(data.toString());
    if (!predicate(message)) return;
    clearTimeout(timer);
    socket.off('message', onMessage);
    resolve(message);
  };
  socket.on('message', onMessage);
});
const openSocket = address => new Promise((resolve, reject) => {
  const socket = new WebSocket(address);
  socket.once('open', () => resolve(socket));
  socket.once('error', reject);
});
const closed = socket => socket.readyState === WebSocket.CLOSED
  ? Promise.resolve()
  : new Promise(resolve => socket.once('close', (code, reason) => resolve({ code, reason: reason.toString() })));
const close = async socket => {
  if (!socket || socket.readyState >= WebSocket.CLOSING) return;
  const done = closed(socket);
  socket.close();
  await done;
};
const send = (socket, value) => socket.send(JSON.stringify(value));
const runClientHarness = () => {
  const source = readFileSync(new URL('../src/multiplayer.js', import.meta.url), 'utf8');
  const timers = new Map();
  let nextTimer = 1;
  class BrowserSocket {
    static OPEN = 1;
    static CLOSING = 2;
    static CLOSED = 3;
    static sockets = [];
    constructor(url) {
      this.url = url;
      this.readyState = 0;
      this.listeners = new Map();
      this.sent = [];
      BrowserSocket.sockets.push(this);
    }
    addEventListener(type, fn, options = {}) {
      const entries = this.listeners.get(type) || [];
      entries.push({ fn, once: options.once === true });
      this.listeners.set(type, entries);
    }
    emit(type, value = {}) {
      const entries = this.listeners.get(type) || [];
      this.listeners.set(type, entries.filter(entry => !entry.once));
      for (const entry of entries) entry.fn(value);
    }
    open() { this.readyState = BrowserSocket.OPEN; this.emit('open'); }
    send(value) { this.sent.push(JSON.parse(value)); }
    message(value) { this.emit('message', { data: JSON.stringify(value) }); }
    close(code = 1000, reason = '') {
      if (this.readyState >= BrowserSocket.CLOSING) return;
      this.readyState = BrowserSocket.CLOSED;
      this.closeCode = code;
      this.emit('close', { code, reason });
    }
  }
  const elements = {
    roomName: { value: 'Racer' }, roomCode: { value: '' },
    roomStatus: { textContent: '' }, overlay: { hidden: true }
  };
  const context = {
    WebSocket: BrowserSocket,
    location: { protocol: 'https:', host: 'game.example' },
    sessionStorage: {
      value: '',
      getItem() { return this.value; },
      setItem(key, value) { this.value = value; },
      removeItem() { this.value = ''; }
    },
    RUSTEZE_WS_RENEWAL_MIN_MS: 20,
    RUSTEZE_WS_RENEWAL_MAX_MS: 30,
    setTimeout(fn, delay) { const id = nextTimer++; timers.set(id, { fn, delay }); return id; },
    clearTimeout(id) { timers.delete(id); },
    Math: Object.create(Math),
    state: 'race', panel: '', cars: [
      { playerId: 'p1', s: 30, d: .7, u: 9, lap: 2, gear: 3 },
      { playerId: 'p2', s: 31, d: -.7, u: 8, lap: 2, gear: 2, remote: true }
    ], finishers: [], elapsed: 50,
    chosenDriver: 0, opponents: 1, laps: 3, clockMode: 2, difficulty: 1,
    assisted: false, tractionControl: true, networkRaceId: '',
    startRaceCount: 0,
    startRace() { this.startRaceCount++; },
    notice() {},
    $(id) { return elements[id] || (elements[id] = { value: '', textContent: '', hidden: false }); }
  };
  context.Math.random = () => .5;
  vm.createContext(context);
  vm.runInContext(source, context);
  const fire = id => {
    const timer = timers.get(id);
    assert(timer, `expected timer ${id}`);
    timers.delete(id);
    timer.fn();
    return timer.delay;
  };
  vm.runInContext("roomConnect('create')", context);
  const first = BrowserSocket.sockets[0];
  first.open();
  assert.equal(first.sent[0].type, 'create');
  const roster = [
    { id: 'p1', name: 'Racer', slot: 0 },
    { id: 'p2', name: 'Remote', slot: 1 }
  ];
  first.message({
    type: 'room', code: 'ABC234', hostId: 'p1', selfId: 'p1',
    phase: 'race', players: roster, sessionToken: 'x'.repeat(43), raceId: 'race-one'
  });
  const firstRenewal = vm.runInContext('renewalTimer', context);
  const renewalDelay = fire(firstRenewal);
  assert(renewalDelay >= 20 && renewalDelay <= 30, 'renewal delay is randomized within configured test bounds');
  const second = BrowserSocket.sockets[1];
  second.open();
  assert.equal(second.sent[0].type, 'resume');
  assert.equal(vm.runInContext('roomSocket', context), first, 'old socket stays active until resume succeeds');
  second.message({
    type: 'resumed', code: 'ABC234', hostId: 'p1', selfId: 'p1',
    phase: 'race', players: roster, raceId: 'race-one', finishRecords: []
  });
  assert.equal(vm.runInContext('roomSocket', context), second);
  assert.equal(first.closeCode, 4001);
  assert.equal(context.startRaceCount, 0, 'resuming an existing race must not restart it');
  assert.equal(vm.runInContext('elapsed', context), 50, 'resume does not reset the race timer');
  assert.equal(vm.runInContext('cars[0].lap', context), 2, 'resume does not reset the local lap');
  assert.equal(vm.runInContext('cars[0].s', context), 30, 'resume does not reset the local kart position');
  assert.equal(vm.runInContext('networkId', context), 'p1');
  assert.equal(vm.runInContext('networkRoom.phase', context), 'race');

  second.close(1006, 'network loss');
  assert.notEqual(vm.runInContext('networkRoom', context), null, 'temporary loss preserves room state');
  assert.equal(vm.runInContext('networkId', context), 'p1');
  const retryTimer = vm.runInContext('reconnectTimer', context);
  const retryDelay = fire(retryTimer);
  assert(retryDelay >= 375 && retryDelay <= 625, 'retry uses bounded jitter around exponential backoff');
  const third = BrowserSocket.sockets[2];
  third.open();
  assert.equal(third.sent[0].type, 'resume');
  third.message({
    type: 'resumed', code: 'ABC234', hostId: 'p1', selfId: 'p1',
    phase: 'race', players: [roster[0]], raceId: 'race-one', finishRecords: []
  });
  assert.equal(vm.runInContext('roomSocket', context), third);
  assert.equal(vm.runInContext('cars[1].expired', context), true, 'expired remote racers are removed from the live field');
  const secondRenewal = vm.runInContext('renewalTimer', context);
  fire(secondRenewal);
  const fourth = BrowserSocket.sockets[3];
  fourth.open();
  assert.equal(fourth.sent[0].type, 'resume');
  assert.equal(vm.runInContext('roomSocket', context), third);
  fourth.message({
    type: 'resumed', code: 'ABC234', hostId: 'p1', selfId: 'p1',
    phase: 'race', players: [roster[0]], raceId: 'race-one', finishRecords: []
  });
  assert.equal(vm.runInContext('roomSocket', context), fourth);
  assert.equal(third.closeCode, 4001);
  assert.equal(context.startRaceCount, 0);
  for (const [id] of timers) timers.delete(id);
};

const service = createGameServer({ reconnectGrace: 30000, snapshotInterval: 0 });
await new Promise(resolve => service.http.listen(0, '127.0.0.1', resolve));
const address = `ws://127.0.0.1:${service.http.address().port}/api/ws`;
const sockets = new Set();
const connect = async () => {
  const socket = await openSocket(address);
  sockets.add(socket);
  socket.once('close', () => sockets.delete(socket));
  return socket;
};

try {
  const page = await fetch(`http://127.0.0.1:${service.http.address().port}/`);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /friendsButton/);

  const host = await connect(), guest = await connect();
  const hostCreated = waitFor(host, message => message.type === 'room' && !!message.sessionToken);
  send(host, { type: 'create', name: 'Host', driver: 0 });
  const created = await hostCreated;
  assert.match(created.code, /^[A-HJ-NP-Z2-9]{6}$/);
  assert.equal(created.players.length, 1);
  assert.equal(created.hostId, created.selfId);
  assert.equal(created.sessionToken.length, 43);
  const guestJoined = waitFor(guest, message => message.type === 'room' && !!message.sessionToken);
  const hostRoster = waitFor(host, message => message.type === 'room' && message.players.length === 2);
  send(guest, { type: 'join', name: 'Guest', code: created.code, driver: 1 });
  const [joined] = await Promise.all([guestJoined, hostRoster]);
  assert.equal(joined.players.length, 2);
  assert.equal(joined.players[1].name, 'Guest');
  assert.equal(Object.hasOwn(joined.players[1], 'sessionToken'), false, 'private session token is never shared');
  assert.equal(Object.hasOwn(joined.players[1], 'tokenHash'), false, 'server token hash is never shared');

  const hostStart = waitFor(host, message => message.type === 'started');
  const guestStart = waitFor(guest, message => message.type === 'started');
  send(host, { type: 'start', settings: { laps: 5, clockMode: 1 } });
  const [started] = await Promise.all([hostStart, guestStart]);
  assert.equal(started.settings.laps, 5);
  assert.equal(started.settings.clockMode, 1);
  const raceId = started.raceId;
  const hostId = joined.players[0].id, guestId = joined.players[1].id;
  const hostSlot = joined.players[0].slot, guestSlot = joined.players[1].slot;
  const hostState = { s: 14, d: .4, h: .3, u: 8, v: 0, elapsed: 42.5, lap: 2, gear: 2 };
  const guestState = { s: 20, d: -.5, h: .2, u: 12, v: 0, elapsed: 42.5, lap: 2, gear: 3 };
  send(host, { type: 'state', raceId, seq: 1, state: hostState });
  const relayedState = waitFor(host, message => message.type === 'state' && message.playerId === guestId);
  send(guest, { type: 'state', raceId, seq: 1, state: guestState });
  assert.equal((await relayedState).state.s, guestState.s);
  let guestStateEvents = 0;
  const countGuestState = data => {
    const message = JSON.parse(data.toString());
    if (message.type === 'state' && message.playerId === guestId) guestStateEvents++;
  };
  host.on('message', countGuestState);
  await new Promise(resolve => setTimeout(resolve, 200));
  send(guest, { type: 'state', raceId, seq: 1, state: { ...guestState, s: 900 } });
  await new Promise(resolve => setTimeout(resolve, 30));
  host.off('message', countGuestState);
  assert.equal(guestStateEvents, 0, 'out-of-order state messages are rejected');
  let startedEvents = 0;
  const countStart = data => {
    if (JSON.parse(data.toString()).type === 'started') startedEvents++;
  };
  host.on('message', countStart);
  send(host, { type: 'start', settings: { laps: 1 } });
  await new Promise(resolve => setTimeout(resolve, 30));
  host.off('message', countStart);
  assert.equal(startedEvents, 0, 'duplicate race starts do not restart an active race');

  const oldHostClosed = closed(host);
  const renewedHost = await connect();
  const renewedHostPromise = waitFor(renewedHost, message => message.type === 'resumed');
  send(renewedHost, {
    type: 'resume', code: created.code, playerId: hostId,
    sessionToken: created.sessionToken, lastSeq: 1
  });
  const hostSnapshot = await renewedHostPromise;
  assert.equal(hostSnapshot.phase, 'race');
  assert.equal(hostSnapshot.raceId, raceId);
  assert.equal(hostSnapshot.settings.laps, 5);
  assert.equal(hostSnapshot.hostId, hostId);
  assert.equal(hostSnapshot.selfId, hostId);
  assert.deepEqual(hostSnapshot.selfState, { ...hostState, steer: 0, rpm: 1700, finished: false, finishTime: 0 });
  assert.equal(hostSnapshot.players.find(player => player.id === hostId).slot, hostSlot);
  assert.equal(hostSnapshot.selfState.d, hostState.d);
  assert.equal(hostSnapshot.selfState.u, hostState.u);
  assert.equal(hostSnapshot.selfState.gear, hostState.gear);
  assert.equal(hostSnapshot.selfState.finished, false);
  assert.equal((await oldHostClosed).code, 4001, 'the superseded host socket is closed after resume');

  const rejected = await connect();
  const invalid = waitFor(rejected, message => message.type === 'error');
  send(rejected, {
    type: 'resume', code: created.code, playerId: hostId,
    sessionToken: 'z'.repeat(43), lastSeq: 1
  });
  assert.match((await invalid).message, /token is invalid/i);
  await close(rejected);

  await close(guest);
  const guestDisconnected = waitFor(renewedHost, message =>
    message.type === 'room' && message.players.some(player => player.id === guestId && player.connected === false));
  await guestDisconnected;
  const resumedGuest = await connect();
  const guestSnapshotPromise = waitFor(resumedGuest, message => message.type === 'resumed');
  send(resumedGuest, {
    type: 'resume', code: created.code, playerId: guestId,
    sessionToken: joined.sessionToken, lastSeq: 1
  });
  const guestSnapshot = await guestSnapshotPromise;
  assert.equal(guestSnapshot.phase, 'race');
  assert.equal(guestSnapshot.raceId, raceId);
  assert.equal(guestSnapshot.hostId, hostId);
  assert.equal(guestSnapshot.players.find(player => player.id === guestId).slot, guestSlot);
  assert.equal(guestSnapshot.selfState.s, guestState.s);
  assert.equal(guestSnapshot.selfState.u, guestState.u);
  assert.equal(guestSnapshot.selfState.gear, guestState.gear);
  assert.equal(guestSnapshot.selfState.lap, 2);
  assert.equal(guestSnapshot.selfState.elapsed, 42.5);

  const simultaneousA = await connect(), simultaneousB = await connect();
  const resumedA = waitFor(simultaneousA, message => message.type === 'resumed');
  const resumedB = waitFor(simultaneousB, message => message.type === 'resumed');
  const simultaneousCloseA = closed(simultaneousA), simultaneousCloseB = closed(simultaneousB);
  const resumeMessage = {
    type: 'resume', code: created.code, playerId: guestId,
    sessionToken: joined.sessionToken, lastSeq: 1
  };
  send(simultaneousA, resumeMessage);
  send(simultaneousB, resumeMessage);
  const [snapshotA, snapshotB] = await Promise.all([resumedA, resumedB]);
  const generationA = snapshotA.generation;
  const generationB = snapshotB.generation;
  assert.notEqual(generationA, generationB);
  const latestGuest = generationA > generationB ? simultaneousA : simultaneousB;
  const supersededGuest = latestGuest === simultaneousA ? simultaneousB : simultaneousA;
  assert.equal(latestGuest.readyState, WebSocket.OPEN);
  const supersededEvent = await (supersededGuest === simultaneousA ? simultaneousCloseA : simultaneousCloseB);
  assert.equal(supersededEvent.code, 4001, 'one concurrent resume wins and invalidates the other');

  let duplicateFinishes = 0;
  const onFinished = data => {
    const message = JSON.parse(data.toString());
    if (message.type === 'finished' && message.playerId === hostId) duplicateFinishes++;
  };
  latestGuest.on('message', onFinished);
  const hostFinish = waitFor(renewedHost, message => message.type === 'finished' && message.playerId === hostId);
  send(renewedHost, { type: 'finish', raceId, finishTime: 123.4 });
  assert.equal((await hostFinish).finishTime, 123.4);
  const ack = waitFor(renewedHost, message => message.type === 'finish-ack');
  send(renewedHost, { type: 'finish', raceId, finishTime: 999 });
  await ack;
  await new Promise(resolve => setTimeout(resolve, 30));
  assert.equal(duplicateFinishes, 1, 'duplicate finish messages are acknowledged without duplicate broadcasts');
  const lobby = waitFor(renewedHost, message => message.type === 'room' && message.phase === 'lobby');
  send(latestGuest, { type: 'finish', raceId, finishTime: 130 });
  const finishedRoom = await lobby;
  assert.equal(finishedRoom.finished.length, 2);
  assert.deepEqual(finishedRoom.finished.map(entry => entry.id), [hostId, guestId]);

  const expiryService = createGameServer({ reconnectGrace: 120, snapshotInterval: 0 });
  await new Promise(resolve => expiryService.http.listen(0, '127.0.0.1', resolve));
  const expiryAddress = `ws://127.0.0.1:${expiryService.http.address().port}/api/ws`;
  const expiringHost = await openSocket(expiryAddress), keeper = await openSocket(expiryAddress);
  const expiringCreatedPromise = waitFor(expiringHost, message => message.type === 'room' && !!message.sessionToken);
  send(expiringHost, { type: 'create', name: 'Expiring host' });
  const expiringCreated = await expiringCreatedPromise;
  const keeperJoinedPromise = waitFor(keeper, message => message.type === 'room' && !!message.sessionToken);
  send(keeper, { type: 'join', name: 'Keeper', code: expiringCreated.code });
  const keeperJoined = await keeperJoinedPromise;
  await close(expiringHost);
  await new Promise(resolve => setTimeout(resolve, 160));
  const pruned = waitFor(keeper, message => message.type === 'room' && message.players.length === 1);
  send(keeper, { type: 'heartbeat' });
  const afterExpiry = await pruned;
  assert.equal(afterExpiry.hostId, keeperJoined.selfId, 'expired host lease transfers ownership once');
  const expiredResume = await openSocket(expiryAddress);
  const expiredMessage = waitFor(expiredResume, message => message.type === 'error');
  send(expiredResume, {
    type: 'resume', code: expiringCreated.code, playerId: expiringCreated.selfId,
    sessionToken: expiringCreated.sessionToken, lastSeq: 0
  });
  assert.match((await expiredMessage).message, /expired/i);
  await close(expiredResume);
  await close(keeper);
  await expiryService.close();

  runClientHarness();
} finally {
  await Promise.all([...sockets].map(close));
  await service.close();
}

console.log('Room authentication, race resumption, socket generations, lease expiry, and client renewal passed.');
