'use strict';

function clearVictory() {
    winSerial++;
    celebrating = false;
    $('victory').hidden = true;
}

function standings() {
    clearVictory();
    $('overlay').hidden = false;
}

function celebrate() {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const id = ++winSerial, begin = performance.now();
    celebrating = true;
    $('overlay').hidden = $('hud').hidden = true;
    $('victory').hidden = false;
    $('winnerTime').textContent = 'KART 27   /   ' + fmt(cars[0].finished);
    const canvas = $('ribbons'), g = canvas.getContext('2d');
    canvas.width = innerWidth;
    canvas.height = innerHeight;
    const confetti = Array.from({ length: 164 }, () => [Math.random() < .5 ? 1 : -1, .12 + .82 * Math.random(), .88 + Math.random() * 1.18, Math.random() * 2.4, Math.random() * 6]);
    const colors = ['#ffce24', '#faf4df', '#f33833', '#fff', '#ff9d24'];
    let note = 0;
    function fly(now) {
        if (id !== winSerial || !celebrating)
            return;
        const t = Math.max(.001, (now - begin) * .001);
        if (t > 6.2) {
            standings();
            return;
        }
        if (note < 6 && t > [0, .14, .27, .55, .85, 1.02][note])
            beep([392, 494, 587, 784, 659, 988][note++], .46, 'triangle');
        if (!reduced || t < .09)
            render(.016, 0, false, 0, reduced ? 1.13 : t);
        const W = canvas.width, H = canvas.height;
        g.clearRect(0, 0, W, H);
        if (!reduced)
            confetti.forEach(([side, v, h, delay, angle], i) => {
                const s = t - delay;
                if (s < 0)
                    return;
                const x = W * ((side < 0 ? 1 : 0) + side * v * (1 - Math.exp(-1.02 * s)) + .026 * sin(s * 5 + angle));
                const y = H * (.94 - h * s + .58 * s * s) + 8 * sin(s * 7 + angle);
                if (y > H + 20)
                    return;
                g.save();
                g.translate(x, y);
                g.rotate(s * 4 + angle);
                g.fillStyle = colors[i % 5];
                g.fillRect(-6, -3, 12, 6 * cos(13 * s + angle));
                g.restore();
            });
        requestAnimationFrame(fly);
    }
    fly(begin);
}
