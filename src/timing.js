'use strict';
// Animation timing uses unmodified requestAnimationFrame timestamps. The
// physics integrator stays at 120 Hz even when the render budget changes.
let raceFrame = 0, sync30 = 0, steadyWindows = 0, sampleStart = 0, frames = 0, fastFrames = 0, lateFrames = 0, headroom = 0, hudDue = 0, miniBase, boardText = '';

function resetTiming() {
    sync30 = steadyWindows = sampleStart = frames = fastFrames = lateFrames = headroom = hudDue = 0;
    $('fps').textContent = '– FPS';
    boardText = null;
}

function pace(now) {
    if (!sampleStart || now - prev > 500) {
        sampleStart = now;
        sync30 = steadyWindows = frames = lateFrames = fastFrames = 0;
        return;
    }
    const interval = now - prev;
    if (abs(interval - 1000 / 30) < 1.5)
        sync30++;
    if (interval > 20)
        lateFrames++;
    if (interval < 14.1)
        fastFrames++;
    frames++;
    const elapsedMs = now - sampleStart;
    if (elapsedMs < 850)
        return;
    const rate = frames * 1000 / elapsedMs, fastDisplay = fastFrames > frames * .24;
    $('fps').textContent = Math.round(rate) + ' FPS';
    // A steady 16.67 ms cadence is already at v-sync on a 60 Hz display.
    const behind = rate < 57.8 || lateFrames > frames * .065 || (fastDisplay && rate < 69);
    // A 30 Hz browser can keep delivering exactly the same cadence after
    // reducing load. Stop lowering resolution when two samples confirm this.
    steadyWindows = sync30 >= frames * .95 && abs(rate - 30) < .55 ? steadyWindows + 1 : 0;
    if (steadyWindows >= 2) {
        quality = min(1, quality + .11);
        headroom = 0;
    }
    else if (behind) {
        quality = max(.48, quality * (rate < 43 ? .78 : .9));
        headroom = 0;
    }
    else if (rate >= 59 && lateFrames <= 1) {
        if (++headroom >= 6) {
            quality = min(1, quality + .045);
            headroom = 0;
        }
    }
    else
        headroom = 0;
    sync30 = frames = fastFrames = lateFrames = 0;
    sampleStart = now;
}
