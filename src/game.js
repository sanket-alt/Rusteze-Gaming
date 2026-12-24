'use strict';
let chosenDriver = 1;
try {
    if (localStorage.rustezePilot === '0')
        chosenDriver = 0;
}
catch { }
const $ = id => document.getElementById(id), icon = id => '<svg><use href="#' + id + '"/></svg>';
let state = 'menu', panel = '', opponents = gridSize - 1, audioOn = true, ctx, volume, motor, engineGain, whine, grit, wind, ready = false, keys = {}, count = 0, acc = 0, prev = 0, msgTimer = 0, msg = '', high = Infinity, drawBoard = 0, lapFlash = 0;
const fmt = t => !isFinite(t) ? '--:--.---' : Math.floor(Math.round(t * 1000) / 60000) + ':' + ((Math.round(t * 1000) % 60000) / 1000).toFixed(3).padStart(6, '0');
try {
    high = Number(localStorage.kari15Best) || Infinity;
}
catch { }

function full() { if (document.fullscreenElement)
    document.exitFullscreen();
else if (document.documentElement.requestFullscreen)
    document.documentElement.requestFullscreen().catch(() => popup('controls'));
else
    popup('controls'); }

function setTime(i) { clockMode = i; refreshRoom(); Array.from($('times').children).forEach((b, j) => { b.classList.toggle('on', j === i); b.setAttribute('aria-pressed', j === i); }); }

function info() { $('lapInfo').textContent = laps + ' lap' + (laps === 1 ? '' : 's'); $('gridInfo').textContent = opponents === 0 ? 'Solo run' : (opponents + 1) + ' drivers'; }
const closeButton = '<button class="close" onclick="closePanel()" aria-label="Close">' + icon('close') + '</button>';

const fieldSizes = [1, 4, 6, 8, gridSize];
function choices(label, arr, current, what) { return '<div class="timeLabel">' + label + '</div><div class="choices">' + arr.map((s, i) => '<button class="' + (i === current ? 'on' : '') + '" onclick="choose(\'' + what + '\',' + i + ')">' + s + '</button>').join('') + '</div>'; }

function choose(what, i) {
    if (what === 'quality') {
        graphics = i;
        quality = 1;
        try {
            localStorage.kariGraphics = String(i);
        }
        catch { }
    }
    if (what === 'laps')
        laps = [1, 3, 5][i];
    if (what === 'opp')
        opponents = fieldSizes[i] - 1;
    if (what === 'level')
        difficulty = i;
    if (what === 'assist')
        assisted = !!i;
    if (what === 'traction')
        tractionControl = !!i;
    info();
    popup('settings');
}

function popup(name) {
    panel = name;
    let h = '', close = closeButton;
    if (name === 'friends' && networkRoom) {
        showRoomLobby();
        return;
    }
    if (name === 'friends')
        h = '<h2>Race with friends</h2><label class="room-label" for="roomName">YOUR NAME</label><input class="room-input" id="roomName" maxlength="18" autocomplete="nickname" placeholder="Racer"><label class="room-label" for="roomCode">ROOM CODE</label><input class="room-input room-code-input" id="roomCode" maxlength="6" autocomplete="off" placeholder="6-CHARACTER CODE"><p id="roomStatus">Create a room and share its code, or enter a friend’s code. Online rooms need the multiplayer server.</p><button class="primary" onclick="roomConnect(\'create\')">CREATE ROOM</button><button class="secondary" onclick="roomConnect(\'join\')">JOIN ROOM</button>';
    if (name === 'course') h=circuitPreview();
    if (name === 'settings')
        h = '<h2>Race setup</h2>' + choices('LAPS', [1, 3, 5], [1, 3, 5].indexOf(laps), 'laps') + choices('TOTAL DRIVERS', fieldSizes.map(n => n === 1 ? 'Solo' : n), fieldSizes.indexOf(opponents + 1), 'opp') + (opponents ? choices('RIVAL PACE', ['Club', 'Sport', 'Pro'], difficulty, 'level') : '') + choices('DRIVING ASSIST', ['Off', 'On'], assisted ? 1 : 0, 'assist') + choices('TRACTION CONTROL', ['Off', 'On'], tractionControl ? 1 : 0, 'traction') + choices('GRAPHICS', ['Fast', 'Auto', 'Detail'], graphics, 'quality') + '<p>' + (assisted ? 'Automatic braking helps slow for corners. Traction control cuts throttle on rear-wheel spin, with stronger intervention while Driving Assist is on.' : 'Full steering and braking control. Traction control cuts throttle on rear-wheel spin. The six-speed gearbox shifts automatically.') + '</p><button class="primary" onclick="closePanel()">DONE</button>';
    if (name === 'controls')
        h = '<h2>Controls</h2>' + [['Accelerate', 'W ↑'], ['Brake / Reverse', 'S ↓'], ['Steer', 'A D ← →'], ['Camera / Look back', 'C B'], ['Reset kart (+2 s)', 'R'], ['Horn', 'H'], ['Hide / show HUD', 'F'], ['Tyre loads', 'V'], ['Front brake bias', '[ ]'], ['Pause / Sound', 'Esc M']].map(([l, k]) => '<div class="row">' + l + '<span>' + k.split(' ').map(x => '<kbd>' + x + '</kbd>').join(' ') + '</span></div>').join('') + '<p>Gamepad: left stick to steer, RT to accelerate and LT to brake. Hold the brake at a stop to reverse. Press C twice from chase for the shoulder view. Watch the left hand shift and the feet work the pedals. C also cycles through driver and elevated views. Hold B to look behind.</p><button class="primary" onclick="closePanel()">GOT IT</button>';
    if (name === 'pause') {
        close = '';
        h = '<h2>Paused</h2><div class="row">Personal best <b>' + fmt(high) + '</b></div><button class="primary" onclick="resume()">RESUME</button>' + ['Restart race', 'Controls', 'Reset kart (+2 s)', 'Sound · ' + (audioOn ? 'On' : 'Off'), 'Main menu'].map((x, i) => '<button class="secondary" onclick="pauseAction(' + i + ')">' + x + '</button>').join('');
    }
    if (name === 'results') {
        close = '';
        let c = cars[0], standings = order();
        const replay = networkRoster.length && networkRoom?.phase === 'race'
            ? '<button class="primary" disabled>WAITING FOR FRIENDS</button>'
            : '<button class="primary" onclick="startRace()">RACE AGAIN</button>';
        h = '<small>CHEQUERED FLAG</small><h2>' + (opponents ? 'P' + (standings.indexOf(c) + 1) + ' / ' + standings.length : 'Time trial') + '</h2>' + standings.map((a, i) => '<div class="result ' + (a.i === 0 ? 'me' : '') + '"><b>' + (i + 1) + '　' + names[a.i] + '</b><span>' + (a.finished ? fmt(a.finished) : Math.max(1, Math.round(laps * L - a.s)) + ' m left') + '</span></div>').join('') + '<p>Best lap　' + fmt(min(...c.times)) + (c.penalty ? '　 +' + c.penalty + ' s resets' : '') + '<br>Personal best　' + fmt(high) + '</p>' + replay + '<button class="secondary" onclick="menu()">Main menu</button>';
    }
    $('modal').innerHTML = close + h;
    $('overlay').hidden = false;
}

function closePanel() { if (panel === 'pause') {
    resume();
    return;
} if (panel === 'results') {
    menu();
    return;
} if (state === 'paused') {
    popup('pause');
    return;
} $('overlay').hidden = true; panel = ''; }

function pauseAction(i) { if (i === 0)
    startRace(); if (i === 1)
    popup('controls'); if (i === 2) {
    if (count <= 0)
        recover(cars[0]);
    resume();
} if (i === 3) {
    audioToggle();
    popup('pause');
} if (i === 4)
    menu(); }

function menu() { clearVictory(); state = 'menu'; panel = ''; hush(); $('overlay').hidden = $('hud').hidden = true; $('menu').hidden = false; keys = {}; if ($('menu').classList.contains('showKart'))
    showroom();
else {
    pitDriver.wake();
    refreshRoom();
} }

function pauseRace() { if (state !== 'race')
    return; cancelAnimationFrame(raceFrame); state = 'paused'; keys = {}; hush(); popup('pause'); }

function resume() { resetTiming(); state = 'race'; panel = ''; $('overlay').hidden = true; prev = performance.now(); raceFrame = requestAnimationFrame(frame); }

function changeCamera() { camMode = ({ 0: 1, 1: 4, 4: 2, 2: 0 })[camMode] ?? 0; notice(['Chase', 'Driver', 'Elevated', '', 'Shoulder · controls'][camMode], 1.45); }

function notice(s, n = 2) { msg = s; msgTimer = elapsed + n; }

function startRace() {
    if (networkRoom && !networkStartAuthorized) {
        if (networkRoom.phase === 'lobby' && networkRoom.hostId === networkId) launchRoom();
        else popup('friends');
        return;
    }
    const onlineStart = networkStartAuthorized;
    networkStartAuthorized = false;
    resetTiming();
    clearVictory();
    if (state === 'loading')
        return;
    state = 'loading';
    soundSetup();
    keys = {};
    panel = '';
    $('overlay').hidden = true;
    document.activeElement?.blur();
    $('menu').hidden = true;
    $('hud').classList.remove('cleanView');
    $('hud').hidden = false;
    $('count').textContent = 'GRID';
    $('message').textContent = '';
    requestAnimationFrame(() => setTimeout(() => {
        try {
            if (!ready) {
                initGL($('game'));
                ready = true;
            }
            if (onlineStart) {
                makeRoomGrid();
                opponents = cars.length - 1;
                info();
            } else {
                grid(opponents);
            }
            eyeYaw = cars[0].h;
            count = 3.15;
            prev = performance.now();
            acc = 0;
            msgTimer = 0;
            drawBoard = 0;
            lapFlash = 0;
            state = 'race';
            $('num').textContent = '/ ' + cars.length;
            raceFrame = requestAnimationFrame(frame);
        }
        catch (e) {
            console.error(e);
            menu();
            $('overlay').hidden = false;
            $('modal').innerHTML = closeButton + '<h2>Graphics</h2><p></p>';
            $('modal').querySelector('p').textContent = e.message;
        }
    }, 10));
}

// Some embedded browsers expose the Gamepad API but restrict access to it.
let padAvailable = typeof navigator.getGamepads === 'function';
function connectedPads() {
    if (!padAvailable) return [];
    try {
        return navigator.getGamepads();
    } catch (err) {
        if (err.name !== 'SecurityError') throw err;
        padAvailable = false;
        return [];
    }
}

function frame(now) {
    if (state !== 'race')
        return;
    pace(now);
    let dt = clamp((now - prev) * .001, 0, .125);
    prev = now;
    networkFrame(dt);
    let pressed = (a, b) => keys[a] || keys[b] ? 1 : 0, input = [pressed('KeyD', 'ArrowRight') - pressed('KeyA', 'ArrowLeft'), pressed('KeyW', 'ArrowUp'), pressed('KeyS', 'ArrowDown')];
    // Preserve continuous axes and trigger travel when a standard pad is present.
    if (padAvailable) {
        const pads=connectedPads();
        for (const pad of pads) {
            if (!pad || pad.mapping!=='standard') continue;
            const axis=pad.axes[0]||0;
            const x=clamp((abs(axis)-.075)/.925,0,1);
            if (!input[0]) input[0]=Math.sign(axis)*x*(.48+.52*x);
            input[1]=max(input[1],pad.buttons[7]?.value||0);
            input[2]=max(input[2],pad.buttons[6]?.value||0);
            break;
        }
    }
    if (count > 0) {
        let last = Math.ceil(count);
        count -= dt;
        if (Math.ceil(count) !== last)
            beep(count <= 0 ? 1000 : 500, .31);
        cars[0].rpm = input[1] ? 5200 : 1750;
        for (let [k, v] of [['rightPedal', input[1]], ['leftPedal', input[2]]])
            cars[0][k] += (v - cars[0][k]) * (1 - exp(-dt * 19));
    }
    else {
        acc += dt;
        while (acc >= 1 / 120) {
            step(1 / 120, input);
            acc -= 1 / 120;
            if (cars[0].finished)
                break;
        }
    }
    render(dt, count, keys.KeyB);
    if (now >= hudDue || cars[0].lap > lapFlash || cars[0].finished) {
        hud();
        engine(cars[0]);
        hudDue = now + 30;
    }
    if (cars[0].finished) {
        state = 'finished';
        hush();
        reportRoomFinish();
        popup('results');
        if (opponents > 0 && order()[0] === cars[0])
            celebrate();
        else
            beep(780, .5);
        return;
    }
    raceFrame = requestAnimationFrame(frame);
}
window.addEventListener('keydown', e => {
    let k = e.code;
    if (e.ctrlKey || e.metaKey || e.altKey)
        return;
    if (celebrating) {
        if (['Enter', 'Space', 'Escape'].includes(k)) {
            e.preventDefault();
            standings();
        }
        return;
    }
    if (k === 'Escape' || k === 'KeyP') {
        if (!e.repeat)
            panel ? closePanel() : pauseRace();
        return;
    }
    if (k === 'KeyM' && !e.repeat) {
        audioToggle();
        return;
    }
    if (state === 'menu' && k === 'Enter' && !panel && document.activeElement.tagName !== 'BUTTON') {
        startRace();
        return;
    }
    if (state !== 'race')
        return;
    if (k.startsWith('Arrow') || k === 'Space')
        e.preventDefault();
    keys[k] = true;
    if (e.repeat)
        return;
    if (k === 'KeyF') $('hud').classList.toggle('cleanView');
    if (k === 'KeyV') {
        $('hud').classList.remove('cleanView');
        toggleData();
    }
    if (k === 'BracketLeft') adjustBias(-1);
    if (k === 'BracketRight') adjustBias(1);
    if (k === 'KeyC')
        changeCamera();
    if (k === 'KeyH') {
        beep(365, .47, 'square');
        beep(454, .37, 'square');
    }
    if (k === 'KeyR' && count <= 0) {
        recover(cars[0]);
        eyeYaw = cars[0].h;
        notice('Reset   +2 s');
    }
});
window.addEventListener('keyup', e => keys[e.code] = false);
window.addEventListener('blur', () => { keys = {}; pauseRace(); });
document.addEventListener('visibilitychange', () => { if (document.hidden)
    pauseRace(); });
for (let el of document.querySelectorAll('[data-code]')) {
    el.onpointerdown = e => { e.preventDefault(); el.setPointerCapture(e.pointerId); keys[el.dataset.code] = true; el.classList.add('active'); };
    el.onlostpointercapture = el.onpointercancel = el.onpointerup = () => { keys[el.dataset.code] = false; el.classList.remove('active'); };
}
$('overlay').onclick = e => { if (e.target === $('overlay') && panel !== 'results')
    closePanel(); };
