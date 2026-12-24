import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { createGameServer } from '../server.mjs';

const service = createGameServer();
await new Promise(resolve => service.http.listen(0, '127.0.0.1', resolve));
const address = `ws://127.0.0.1:${service.http.address().port}/api/ws`;
const host = new WebSocket(address), guest = new WebSocket(address);
const hostOpened = new Promise((resolve, reject) => { host.once('open', resolve); host.once('error', reject); });
const guestOpened = new Promise((resolve, reject) => { guest.once('open', resolve); guest.once('error', reject); });
const waitFor = (socket, predicate) => new Promise((resolve, reject) => {
  const timeout = setTimeout(() => reject(Error('Timed out waiting for room message')), 3000);
  const onMessage = data => {
    const message = JSON.parse(data.toString());
    if (!predicate(message)) return;
    clearTimeout(timeout);
    socket.off('message', onMessage);
    resolve(message);
  };
  socket.on('message', onMessage);
});

try {
  const page = await fetch(`http://127.0.0.1:${service.http.address().port}/`);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /friendsButton/);

  await Promise.all([hostOpened, guestOpened]);
  let hostRoom = waitFor(host, message => message.type === 'room');
  host.send(JSON.stringify({ type: 'create', name: 'Host', driver: 0 }));
  const created = await hostRoom;
  assert.match(created.code, /^[A-HJ-NP-Z2-9]{6}$/);
  assert.equal(created.players.length, 1);
  const guestRoom = waitFor(guest, message => message.type === 'room');
  hostRoom = waitFor(host, message => message.type === 'room' && message.players.length === 2);
  guest.send(JSON.stringify({ type: 'join', name: 'Guest', code: created.code, driver: 1 }));
  const [joined] = await Promise.all([guestRoom, hostRoom]);
  assert.equal(joined.players.length, 2);
  assert.equal(joined.players[1].name, 'Guest');

  const hostStart = waitFor(host, message => message.type === 'started');
  const guestStart = waitFor(guest, message => message.type === 'started');
  host.send(JSON.stringify({ type: 'start', settings: { laps: 5, clockMode: 1 } }));
  const [started] = await Promise.all([hostStart, guestStart]);
  assert.equal(started.settings.laps, 5);
  assert.equal(started.settings.clockMode, 1);
  const guestId = joined.players[1].id;
  const relayedState = waitFor(host, message => message.type === 'state');
  guest.send(JSON.stringify({
    type: 'state',
    state: { s: 14, d: 1.4, h: 0.3, u: 8, v: 0, lap: 1, gear: 2, steer: .1, rpm: 4000, finished: false }
  }));
  const state = await relayedState;
  assert.equal(state.playerId, guestId);
  assert.equal(state.state.s, 14);

  const finishNotice = waitFor(host, message => message.type === 'finished');
  const lobby = waitFor(host, message => message.type === 'room' && message.phase === 'lobby');
  host.send(JSON.stringify({ type: 'finish', finishTime: 123.4 }));
  guest.send(JSON.stringify({ type: 'finish' }));
  const finished = await finishNotice;
  assert.equal(finished.playerId, joined.players[0].id);
  assert.equal(finished.finishTime, 123.4);
  await lobby;
  assert.equal(host.readyState, WebSocket.OPEN);
} finally {
  host.close();
  guest.close();
  await service.close();
}

console.log('Room creation, joining, race start, state relay and cleanup passed.');
