'use strict';
let roomSocket = null, networkRoom = null, networkPlayers = [], networkId = '', networkRoster = [];
let networkTargets = new Map(), networkStateClock = 0, networkFinishSent = false, networkStartAuthorized = false;
let networkSession = null, renewalTimer = 0, reconnectTimer = 0, reconnectAttempt = 0;
let candidateSocket = null, intentionalDisconnect = false, networkStateSeq = 0, heartbeatTimer = 0;
let networkRaceId = '';
const renewalMinMs = Number(globalThis.RUSTEZE_WS_RENEWAL_MIN_MS) || 240000;
const renewalMaxMs = Number(globalThis.RUSTEZE_WS_RENEWAL_MAX_MS) || 270000;
const reconnectBaseMs = 500, reconnectMaxMs = 15000;

function saveNetworkSession() {
    try {
        if (networkSession) sessionStorage.setItem('rustezeRoomSession', JSON.stringify(networkSession));
    }
    catch { }
}

function loadNetworkSession() {
    if (networkSession) return networkSession;
    try { networkSession = JSON.parse(sessionStorage.getItem('rustezeRoomSession') || 'null'); }
    catch { networkSession = null; }
    return networkSession;
}

function clearReconnectTimers() {
    clearTimeout(renewalTimer);
    clearTimeout(reconnectTimer);
    clearTimeout(heartbeatTimer);
    renewalTimer = reconnectTimer = heartbeatTimer = 0;
}

function scheduleHeartbeat() {
    clearTimeout(heartbeatTimer);
    heartbeatTimer = setTimeout(() => {
        heartbeatTimer = 0;
        if (roomSocket?.readyState === WebSocket.OPEN) {
            try { roomSend({ type: 'heartbeat' }); }
            catch { }
        }
        if (networkSession && !intentionalDisconnect) scheduleHeartbeat();
    }, 20000);
}

function scheduleRenewal() {
    clearTimeout(renewalTimer);
    const span = Math.max(0, renewalMaxMs - renewalMinMs);
    const delay = renewalMinMs + Math.random() * span;
    renewalTimer = setTimeout(() => connectResume(), delay);
}

function reconnectDelay() {
    const ceiling = Math.min(reconnectMaxMs, reconnectBaseMs * 2 ** reconnectAttempt++);
    return ceiling * (.75 + Math.random() * .5);
}

function reconnectNotice(text) {
    const status = $('roomStatus');
    if (status) status.textContent = text;
    if (state === 'race') notice(text, 9999);
}

function connectResume() {
    const session = loadNetworkSession();
    if (!session || intentionalDisconnect || candidateSocket) return;
    let socket;
    try {
        socket = new WebSocket(`${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/api/ws`);
        candidateSocket = socket;
    } catch {
        scheduleReconnect();
        return;
    }
    socket.addEventListener('open', () => {
        if (candidateSocket !== socket) return;
        socket.send(JSON.stringify({
            type: 'resume', code: session.code, playerId: session.playerId,
            sessionToken: session.sessionToken, lastSeq: networkStateSeq
        }));
    }, { once: true });
    attachRoomSocket(socket, true);
}

function scheduleReconnect() {
    if (intentionalDisconnect || reconnectTimer || !loadNetworkSession()) return;
    reconnectNotice('Reconnecting…');
    reconnectTimer = setTimeout(() => {
        reconnectTimer = 0;
        connectResume();
    }, reconnectDelay());
}

function clearNetworkState() {
    clearReconnectTimers();
    candidateSocket = null;
    networkSession = null;
    networkRoom = null;
    networkPlayers = [];
    networkId = '';
    networkRoster = [];
    networkRaceId = '';
    networkStateSeq = 0;
    networkTargets.clear();
    try { sessionStorage.removeItem('rustezeRoomSession'); }
    catch { }
}

function markExpiredPlayers(players, phase) {
    if (phase !== 'race' && networkRoom?.phase !== 'race') return;
    const activeIds = new Set(players.map(player => player.id));
    for (const player of networkPlayers) {
        if (activeIds.has(player.id)) continue;
        const car = cars.find(entry => entry.playerId === player.id);
        if (car?.remote && !car.finished) {
            car.expired = true;
            networkTargets.delete(player.id);
        }
    }
    networkRoster = networkRoster.filter(player => activeIds.has(player.id));
    opponents = Math.max(0, networkRoster.length - 1);
}

function attachRoomSocket(socket, isResume = false, initial = null) {
    socket.addEventListener('message', event => {
        let message;
        try { message = JSON.parse(event.data); }
        catch {
            if ($('roomStatus')) $('roomStatus').textContent = 'The room server sent an invalid response.';
            return;
        }
        if (message.type === 'error') {
            if (isResume && candidateSocket === socket) {
                candidateSocket = null;
                socket.close();
                if (/expired|invalid/i.test(message.message)) {
                    clearNetworkState();
                    reconnectNotice(message.message);
                } else scheduleReconnect();
                return;
            }
            if ($('roomStatus')) $('roomStatus').textContent = message.message;
            return;
        }
        if (message.type === 'room') {
            markExpiredPlayers(message.players, message.phase);
            networkRoom = message;
            networkId = message.selfId || networkId;
            networkPlayers = message.players;
            if (message.sessionToken) {
                networkSession = {
                    code: message.code, playerId: message.selfId,
                    sessionToken: message.sessionToken
                };
                saveNetworkSession();
            }
            if (panel === 'friends') showRoomLobby();
            else if (state === 'finished' && panel === 'results' && message.phase === 'lobby') popup('results');
            if (socket === roomSocket || !isResume) {
                scheduleRenewal();
                scheduleHeartbeat();
            }
            return;
        }
        if (message.type === 'resumed') {
            if (candidateSocket !== socket) return;
            const previous = roomSocket;
            candidateSocket = null;
            roomSocket = socket;
            reconnectAttempt = 0;
            clearTimeout(reconnectTimer);
            reconnectTimer = 0;
            markExpiredPlayers(message.players, message.phase);
            networkRoom = message;
            networkPlayers = message.players;
            networkId = message.selfId;
            networkRaceId = message.raceId || '';
            networkRoster = [
                ...message.players.filter(player => player.id === networkId),
                ...message.players.filter(player => player.id !== networkId).sort((a, b) => a.slot - b.slot)
            ];
            networkStateSeq = Math.max(networkStateSeq, ...message.players.map(player => player.lastSeq || 0));
            for (const player of message.players) {
                if (player.id !== networkId && player.state && !networkTargets.has(player.id))
                    networkTargets.set(player.id, player.state);
                const car = cars.find(entry => entry.playerId === player.id);
                const finish = (message.finishRecords || []).find(entry => entry.id === player.id);
                if (car && finish && !car.finished) {
                    car.finished = finish.time;
                    finishers.push(car);
                }
            }
            if (previous && previous !== socket && previous.readyState < WebSocket.CLOSING)
                previous.close(4001, 'Renewed');
            if (panel === 'friends') showRoomLobby();
            scheduleRenewal();
            scheduleHeartbeat();
            reconnectNotice('Reconnected');
            if (state === 'finished' && cars[0]?.finished) {
                networkFinishSent = false;
                reportRoomFinish();
            }
            return;
        }
        if (message.type === 'started') {
            if (message.raceId && message.raceId === networkRaceId) return;
            if (networkRoom) {
                networkRoom.phase = 'race';
                networkRoom.settings = message.settings;
                networkRoom.raceId = message.raceId;
            }
            networkRaceId = message.raceId || '';
            networkStateSeq = 0;
            networkRoster = message.players;
            laps = message.settings.laps;
            clockMode = message.settings.clockMode;
            difficulty = message.settings.difficulty;
            assisted = message.settings.assisted;
            tractionControl = message.settings.tractionControl;
            networkStartAuthorized = true;
            startRace();
        } else if (message.type === 'state') {
            if (message.raceId === networkRaceId)
                networkTargets.set(message.playerId, message.state);
        } else if (message.type === 'finished') {
            if (message.raceId && message.raceId !== networkRaceId) return;
            const car = cars.find(entry => entry.playerId === message.playerId);
            if (car && !car.finished) {
                car.finished = message.finishTime || elapsed;
                finishers.push(car);
            }
        }
    });
    socket.addEventListener('close', () => {
        if (candidateSocket === socket) {
            candidateSocket = null;
            if (!intentionalDisconnect) scheduleReconnect();
            return;
        }
        if (roomSocket !== socket || intentionalDisconnect) return;
        roomSocket = null;
        if (!candidateSocket) scheduleReconnect();
    });
    socket.addEventListener('error', () => {
        if ($('roomStatus') && !networkRoom)
            $('roomStatus').textContent = 'Could not connect. Open the game from the room server URL.';
    });
    if (initial) {
        socket.addEventListener('open', () => {
            socket.send(JSON.stringify(initial));
        }, { once: true });
    }
}

function safeText(value) {
    return String(value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
}

function roomSend(value) {
    if (!roomSocket || roomSocket.readyState !== WebSocket.OPEN)
        throw Error('Not connected to the room server.');
    roomSocket.send(JSON.stringify(value));
}

function roomConnect(action) {
    const name = $('roomName').value.trim().slice(0, 18) || 'Racer';
    const code = $('roomCode').value.trim().toUpperCase();
    if (location.protocol === 'file:') {
        $('roomStatus').textContent = 'Online rooms need the multiplayer server. See “Play with friends” in README.md.';
        return;
    }
    const url = `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/api/ws`;
    $('roomStatus').textContent = 'Connecting…';
    intentionalDisconnect = true;
    clearNetworkState();
    roomSocket?.close();
    intentionalDisconnect = false;
    let socket;
    try {
        socket = new WebSocket(url);
        roomSocket = socket;
    } catch (error) {
        $('roomStatus').textContent = error.message;
        return;
    }
    attachRoomSocket(socket, false, { type: action, name, code, driver: chosenDriver });
}

function showRoomLobby() {
    if (!networkRoom) return;
    panel = 'friends';
    const host = networkRoom.hostId === networkId;
    const inRace = networkRoom.phase === 'race';
    const roster = networkPlayers.map(player =>
        `<div class="room-player"><span>${safeText(player.name)}${player.id === networkId ? ' <small>(YOU)</small>' : ''}</span><b>${player.id === networkRoom.hostId ? 'HOST' : 'READY'}</b></div>`
    ).join('');
    $('modal').innerHTML = `${closeButton}<h2>${inRace ? 'Race in progress' : 'Your room'}</h2>
        <p>Share this code with your friends:</p>
        <div class="room-code">${safeText(networkRoom.code)}<button class="secondary" onclick="copyRoomCode()">COPY</button></div>
        <div class="room-roster">${roster}</div>
        <p id="roomStatus">${inRace ? 'The race is underway.' : 'Waiting for friends to join…'}</p>
        ${host && !inRace
            ? `<button class="primary" onclick="launchRoom()" ${networkPlayers.length < 2 ? 'disabled' : ''}>START RACE · ${networkPlayers.length}/15</button>`
            : `<button class="primary" disabled>${inRace ? 'RACE IN PROGRESS' : 'WAITING FOR HOST'}</button>`}
        <button class="secondary" onclick="leaveRoom()">LEAVE ROOM</button>`;
    $('overlay').hidden = false;
}

function copyRoomCode() {
    if (!networkRoom) return;
    if (!navigator.clipboard) {
        const status = $('roomStatus');
        if (status) status.textContent = 'Copy is unavailable here. Select and copy the code above.';
        return;
    }
    navigator.clipboard.writeText(networkRoom.code).then(
        () => { const status = $('roomStatus'); if (status) status.textContent = 'Room code copied.'; },
        () => { const status = $('roomStatus'); if (status) status.textContent = 'Copy failed. Select and copy the code above.'; }
    );
}

function launchRoom() {
    if (!networkRoom || networkRoom.hostId !== networkId || networkRoom.players.length < 2) return;
    try {
        roomSend({ type: 'start', settings: { laps, clockMode, difficulty, assisted, tractionControl } });
    } catch (error) {
        const status = $('roomStatus');
        if (status) status.textContent = error.message;
    }
}

function leaveRoom() {
    intentionalDisconnect = true;
    if (roomSocket) {
        try { roomSend({ type: 'leave' }); } catch { }
        roomSocket.close();
    }
    if (candidateSocket) candidateSocket.close();
    roomSocket = null;
    clearNetworkState();
    intentionalDisconnect = false;
    $('overlay').hidden = true;
    panel = '';
}

function makeRoomGrid() {
    const local = networkRoster.find(player => player.id === networkId);
    if (!local) throw Error('Your racer is missing from this room.');
    const others = networkRoster.filter(player => player.id !== networkId).sort((a, b) => a.slot - b.slot);
    const roster = [local, ...others];
    grid(roster.length - 1);
    names = roster.map(player => player.name);
    networkRoster = roster;
    networkTargets.clear();
    networkFinishSent = false;
    for (let i = 0; i < cars.length; i++) {
        const car = cars[i], player = roster[i], slot = gridSlot(player.slot);
        car.s = slot.s;
        car.d = car.startOffset = car.lane = slot.d;
        [car.x, car.z] = pos(car.s, car.d);
        car.h = at(car.s).h;
        car.remote = i !== 0;
        car.playerId = player.id;
        car.body.setTransform(planck.Vec2(car.x, car.z), car.h);
        if (car.remote) car.body.setActive(false);
    }
}

function networkFrame(dt) {
    if (!networkRoster.length) return;
    for (let i = 1; i < cars.length; i++) {
        const car = cars[i], target = networkTargets.get(car.playerId);
        if (car.expired || !target) continue;
        const t = 1 - Math.exp(-dt * 13);
        car.s += (target.s - car.s) * t;
        car.d += (target.d - car.d) * t;
        car.h += ((target.h - car.h + Math.PI * 3) % (Math.PI * 2) - Math.PI) * t;
        const [x, z] = pos(car.s, car.d);
        car.x += (x - car.x) * t;
        car.z += (z - car.z) * t;
        car.u += (target.u - car.u) * t;
        car.v += (target.v - car.v) * t;
        car.lap = target.lap;
        car.gear = target.gear;
        car.steer = target.steer;
        car.rpm = target.rpm;
        if (target.finished && !car.finished) {
            car.finished = target.finishTime || elapsed;
            finishers.push(car);
        }
    }
    networkStateClock += dt;
    const connected = roomSocket && roomSocket.readyState === WebSocket.OPEN;
    if (!connected) return;
    if (networkStateClock >= .2) {
        networkStateClock = 0;
        const player = cars[0];
        try {
            roomSend({
                type: 'state', raceId: networkRaceId, seq: ++networkStateSeq,
                state: {
                    s: player.s, d: player.d, h: player.h, u: player.u, v: player.v,
                    lap: player.lap, gear: player.gear, steer: player.steer, rpm: player.rpm,
                    elapsed, finished: !!player.finished, finishTime: player.finished || 0
                }
            });
        } catch (error) {
            notice(error.message);
        }
    }
}

function reportRoomFinish() {
    if (!networkRoster.length || networkFinishSent) return;
    networkFinishSent = true;
    try { roomSend({ type: 'finish', raceId: networkRaceId, finishTime: cars[0].finished || elapsed }); }
    catch (error) {
        networkFinishSent = false;
        reconnectNotice(error.message);
    }
}
