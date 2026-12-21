'use strict';

function soundSetup() {
    if (ctx) {
        ctx.resume();
        return;
    }
    if (!window.AudioContext)
        return;
    ctx = new AudioContext();
    volume = ctx.createGain();
    volume.gain.value = audioOn ? .32 : 0;
    volume.connect(ctx.destination);
    let filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 750;
    filter.connect(volume);
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineGain.connect(filter);
    function osc(t) { let a = ctx.createOscillator(); a.type = t; a.connect(engineGain); a.start(); return a; }
    motor = osc('sawtooth');
    whine = osc('triangle');
    let b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), data = b.getChannelData(0);
    for (let i = 0; i < data.length; i++)
        data[i] = Math.random() * 2 - 1;
    let src = ctx.createBufferSource();
    src.buffer = b;
    src.loop = true;
    wind = ctx.createGain();
    wind.gain.value = 0;
    grit = ctx.createBiquadFilter();
    grit.type = 'bandpass';
    grit.frequency.value = 520;
    src.connect(grit);
    grit.connect(wind);
    wind.connect(volume);
    src.start();
}

function audioToggle() { audioOn = !audioOn; if (ctx)
    volume.gain.value = audioOn ? .32 : 0; document.querySelectorAll('.soundIcon').forEach(e => e.setAttribute('href', audioOn ? '#sound' : '#mute')); if (audioOn) {
    soundSetup();
    beep(740, .1);
} }

function beep(freq, dur, wave = 'sine') { if (!ctx || !audioOn)
    return; let a = ctx.createOscillator(), g = ctx.createGain(); a.type = wave; a.frequency.value = freq; a.connect(g); g.connect(volume); g.gain.value = .38; g.gain.exponentialRampToValueAtTime(.001, ctx.currentTime + dur); a.start(); a.stop(ctx.currentTime + dur); }

function engine(c) {
    if (!ctx) return;
    const t=ctx.currentTime;
    motor.frequency.setTargetAtTime(c.rpm/120,t,.024);
    whine.frequency.setTargetAtTime(c.rpm/30,t,.037);
    engineGain.gain.setTargetAtTime((c.shift?.032:.115)+c.gas*.092,t,.035);
    const running=min(1,abs(c.u)/6);
    const scrub=clamp((c.slip-.075)*2.2,0,.62);
    const rough=(c.off?.18:c.kerb?.08:0)+.42*c.bump;
    const level=.003*abs(c.u)+c.impact*.92+running*(rough+scrub);
    wind.gain.setTargetAtTime(level,t,.02);
    const freq=c.impact || rough>.12 ? 215 : 640+min(1,scrub*5)*1490;
    grit.frequency.setTargetAtTime(freq,t,.033);
}

function hush() { if (ctx)
    for (let a of [engineGain, wind])
        a.gain.setTargetAtTime(0, ctx.currentTime, .025); }
