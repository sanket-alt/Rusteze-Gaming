'use strict';
let roomSocket = null, networkRoom = null, networkPlayers = [], networkId = '', networkRoster = [];
let networkTargets = new Map(), networkStateClock = 0, networkFinishSent = false, networkStartAuthorized = false;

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
    roomSocket?.close();
    let socket;
    try {
        socket = new WebSocket(url);
        roomSocket = socket;
    } catch (error) {
        $('roomStatus').textContent = error.message;
        return;
    }
    socket.addEventListener('open', () => {
        socket.send(JSON.stringify({
            type: action, name, code, driver: chosenDriver
        }));
    }, { once: true });
    socket.addEventListener('message', event => {
        let message;
        try {
            message = JSON.parse(event.data);
        } catch {
            $('roomStatus').textContent = 'The room server sent an invalid response.';
            return;
        }
        if (message.type === 'error') {
            $('roomStatus').textContent = message.message;
            return;
        }
        if (message.type === 'room') {
            networkRoom = message;
            networkId = message.selfId;
            networkPlayers = message.players;
            if (panel === 'friends') showRoomLobby();
            else if (state === 'finished' && panel === 'results' && message.phase === 'lobby') popup('results');
            return;
        }
        if (message.type === 'started') {
            if (networkRoom) {
                networkRoom.phase = 'race';
                networkRoom.settings = message.settings;
            }
            networkRoster = message.players;
            laps = message.settings.laps;
            clockMode = message.settings.clockMode;
            difficulty = message.settings.difficulty;
            assisted = message.settings.assisted;
            tractionControl = message.settings.tractionControl;
            networkStartAuthorized = true;
            startRace();
        } else if (message.type === 'state') {
            networkTargets.set(message.playerId, message.state);
        } else if (message.type === 'finished') {
            const car = cars.find(entry => entry.playerId === message.playerId);
            if (car && !car.finished) {
                car.finished = message.finishTime || elapsed;
                finishers.push(car);
            }
        }
    });
    socket.addEventListener('close', () => {
        if (roomSocket !== socket) return;
        if (networkRoom?.phase === 'race')
            notice('Room connection lost');
        networkRoom = null;
        networkPlayers = [];
        networkId = '';
        networkRoster = [];
        networkTargets.clear();
        roomSocket = null;
        if (panel === 'friends')
            popup('friends');
    });
    socket.addEventListener('error', () => {
        if ($('roomStatus')) $('roomStatus').textContent = 'Could not connect. Open the game from the room server URL.';
    });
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
    if (roomSocket) {
        try { roomSend({ type: 'leave' }); } catch { }
        roomSocket.close();
    }
    networkRoom = null;
    networkPlayers = [];
    networkId = '';
    networkRoster = [];
    networkTargets.clear();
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
    if (!networkRoster.length || !roomSocket || roomSocket.readyState !== WebSocket.OPEN) return;
    for (let i = 1; i < cars.length; i++) {
        const car = cars[i], target = networkTargets.get(car.playerId);
        if (!target) continue;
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
    if (networkStateClock >= .05) {
        networkStateClock = 0;
        const player = cars[0];
        try {
            roomSend({
                type: 'state',
                state: {
                    s: player.s, d: player.d, h: player.h, u: player.u, v: player.v,
                    lap: player.lap, gear: player.gear, steer: player.steer, rpm: player.rpm,
                    finished: !!player.finished, finishTime: player.finished || 0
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
    try { roomSend({ type: 'finish', finishTime: cars[0].finished || elapsed }); } catch (error) { notice(error.message); }
}
