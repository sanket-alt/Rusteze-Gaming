'use strict';

function on(i, d, y = 0) { let p = pos(i, d); return [p[0], y, p[1]]; }

function ribbon(i, j, a, b, y, c, kind = 0, uv = null) {
    quad(on(i, a, y), on(i, b, y), on(j, b, y), on(j, a, y), c, kind, uv, [0, 1, 0]);
}

function railPoint(i, side, y, inset = 0) {
    return on(i, edge(i, side) - side * inset, y);
}

function guardRail(i, side, concrete) {
    const a = railPoint(i, side, -.048), b = railPoint(i + 1, side, -.048);
    const up = [0, concrete ? 1.05 : .83, 0], p = at(i);
    const normal = [-side * p.n, 0, -side * p.m];
    const A = add(a, up), B = add(b, up);
    quad(a, b, B, A, concrete ? 0xe1dbce : 0x929497, concrete ? 7 : 12, [[i, 0], [i + 1, 0], [i + 1, 1], [i, 1]], normal);
    quad(A, B, railPoint(i + 1, side, B[1], -.17), railPoint(i, side, A[1], -.17), concrete ? 0xe0dcd5 : 0xbdbbc0, 8);
    if (!concrete && i % 3 === 0)
        box(...railPoint(i, side, .42, -.11), .12, .94, .13, 0x54504e);
}

function track() {
    seed=3027; // Identical mesh for the lighting bake and browser.
    quad([-580, -.046, 960], [580, -.046, 960], [580, -.046, -520], [-580, -.046, -520], white, 3, null, [0, 1, 0]);
    ground = gpu(data);
    data = [];
    for (let i = 0; i < L; i++) {
        if (i % 46 === 0)
            sector();
        const p = at(i), j = i + 1, t = abs(p.k), pit = isApron(i);
        // Lateral metres, distance around the lap and curvature feed the wear shader.
        quad(on(i, -half), on(i, half), on(j, half), on(j, -half), [p.k, at(j).k, 0], 2, [[-half, i], [half, i], [half, j], [-half, j]], [0, 1, 0]);
        for (const s of [-1, 1]) {
            ribbon(i, j, s * (half - .26), s * (half - .11), .007, white, 8);
            const a = edge(i, s), b = edge(j, s);
            const apron = s === 1 && pit;
            quad(on(i, s * (half - .01), -.008), on(i, a, -.008), on(j, b, -.008), on(j, s * (half - .01), -.008), apron ? 0xffdf9d : white, apron ? 8 : 3, [[1, i], [0, i], [0, j], [1, j]], [0, 1, 0]);
            if (apron && i % 3 === 0)
                ribbon(i, j, half - .97, half - .83, .009, white, 8);
            if (hasKerb(p,s,i)) {
                const outer = (half + kerbWidth) * s, inner = (half - .01) * s;
                ribbon(i, j, inner, outer, .034, floor(i / 2) % 2 ? 0xfff9e9 : 0xd4423e, 8);
                quad(on(i, inner), on(j, inner), on(j, inner, .035), on(i, inner, .035), 0xa89d94);
                ribbon(i, j, outer, outer + s * .13, .021, 0xeae1d0, 8);
            }
            const board = pit && !(s > 0 && i > L - 144 && i < L - 72);
            guardRail(i, s, board || (!pit && (i < 190 || i > 780 && i < 1010 && s < 0 || i > 1460 && i < 1700 && s === 1)));
            if (board && (i > L - 160 ? i - L : i) % 8 === 0) {
                const id = ['yellow', 'rolon', 'yellow', 'blue', 'rolon'][Math.floor(i / 8) % 5];
                const start = railPoint(i, s, .026, .045), end = railPoint(i + 7.98, s, .026, .045);
                sign(s < 0 ? start : end, s < 0 ? end : start, .96, id, 6);
            }
            if ((i < 90 && s < 0 || i > L - 74 && s > 0) && i % 4 === 0) {
                const u = railPoint(i, s, .98, -.22), v = railPoint(i + 4, s, .98, -.22);
                pipe(u, add(u, [0, 1.62, 0]), .046, 0x923528, 5);
                pipe(add(u, [0, 1.54, 0]), add(v, [0, 1.54, 0]), .036, 0xad812a, 4);
                sign(u, v, 1.52, 'fence', 5);
            }
            // Break up the edge of the clay runoff with intermittent grass.
            if(!pit && abs(a)>8.9 && sin(i*.087+s)+.65*cos(i*.26)>-.41){
                const reach=abs(a)-7.55;
                for(let k=0;k<2;k++){
                    const [x,z]=pos(i+rnd(),s*(7.24+reach*rnd()));
                    const hue=rnd()<.63?0xf5dc99:0xc3de92;
                    const angle=rnd()*PI, height=.22+rnd()*.35;
                    plant(x,z,angle,.74,height,'meadow',hue);
                    plant(x,z,angle+PI*.5,.63,height*.91,'meadow',hue);
                }
            }
            if (i % 35 === 0 && s === (i % 70 ? 1 : -1)) {
                const a = railPoint(i, s, 0, -.8), b = add(a, [0, 9.5, 0]);
                lamps.push(b);
                pipe(a, b, .093, metal, 6, .047);
                box(...b, 1.11, .39, .42, black);
                for (const z of [-.22, .22])
                    box(b[0], b[1], b[2] + z, 1.02, .30, .03, 0xfff6d0, 4);
            }
        }
    }
    sector();
    for (let i = 0; i < gridSize; i++) {
        const { s, d } = gridSlot(i);
        ribbon(s + 1, s + 1.1, d - 1.04, d + 1.04, .012, white, 8);
        for (const x of [d - 1.04, d + .94])
            ribbon(s - .5, s + 1, x, x + .096, .012, white, 8);
        ribbon(s - .96, s - .88, d - .53, d + .53, .014, 0xfbb633, 8);
    }
    for (let i = 0; i < 30; i++)
        for (let j = 0; j < 3; j++)
            ribbon(j * .35, (j + 1) * .35, -half + i * trackWidth / 30, -half + (i + 1) * trackWidth / 30, .017, (i + j) % 2 ? black : white, 8);
    // Braking boards at major approaches, positioned outside the collision envelope.
    for (const apex of [0,2,5,9,12,13,14].map(idx=>turns[idx]))
        for (let k = 0; k < 3; k++) {
            const i = apex - 100 + 25 * k, side = -Math.sign(at(apex).k), d = edge(i, side) + side * .8;
            pipe(on(i, d), on(i, d, 1.16), .046, black, 5);
            sign(on(i, d - .52, .93), on(i, d + .52, .93), 1.04, 'd' + k, 6);
        }
}
