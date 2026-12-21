'use strict';

function paddockDetails() {
    for (let z of [-20, -39, -54, -71, 81, 93]) {
        let x = z === -71 ? -13 : 13, cloth = 0xede6d7;
        for (let i = 0; i < 4; i++) {
            let a = [x + (i == 0 || i == 3 ? -3 : 3), 2.84, z + (i < 2 ? -3 : 3)], j = (i + 1) % 4;
            let b = [x + (j == 0 || j == 3 ? -3 : 3), 2.84, z + (j < 2 ? -3 : 3)];
            pipe([a[0], 0, a[2]], a, .053, 0xbcb4ac, 6);
            quad(a, b, add(b, [0, .42, 0]), add(a, [0, .42, 0]), cloth);
            let u = add(a, [0, .42, 0]), v = add(b, [0, .42, 0]), tip = [x, 4.51, z];
            quad(v, u, tip, tip, cloth);
            pipe(u, tip, .032, white, 5);
        }
        box(x, .45, z, 2.6, .88, .95, 0x5a606b);
        for (let j = 0; j < 3; j++) {
            let a = x - 2.56, b = z - 1.4 + j * 1.53;
            box(a, .044, b, .405, .081, .405, 0x353638);
            pipe([a, .085, b], [a, .66, b], .165, 0xe16c2a, 9, .034);
            pipe([a, .315, b], [a, .426, b], .119, white, 9, .093);
        }
    }
    sector();
    // Lattice towers with twin floodlight heads
    for (let [x, z] of [[-18, -31], [18, -56], [-18, 64], [19, 87]]) {
        for (let j = 0; j < 3; j++) {
            let p = [x + .58 * cos(j * 2.094), 0, z + .58 * sin(j * 2.094)], q = [x + .58 * cos((j + 1) * 2.094), 0, z + .58 * sin((j + 1) * 2.094)];
            pipe(p, add(p, [0, 14, 0]), .055, 0x444049, 5);
            for (let k = 0; k < 10; k++)
                pipe(add(k % 2 ? p : q, [0, k * 1.4, 0]), add(k % 2 ? q : p, [0, k * 1.4 + 1.4, 0]), .037, 0x56555b, 4);
        }
        box(x, 14, z, 3.11, .17, 1.2, 0x39383e);
        for (let j of [-1, 1]) {
            box(x + j * .82, 14.53, z, 1.29, .84, .28, 0x3e3a39);
            lamps.push([x+j*.82,14.54,z]);
            box(x + j * .82, 14.54, z + .15, 1.12, .67, .035, 0xd6cdbd, 4);
        }
    }
}

function person(x, y, z) {
    const shirts = [0xa33225, 0xe2ded2, 0xd2a447, 0x2b4972, 0x343031, 0x487975];
    const cloth = shirts[floor(rnd() * shirts.length)];
    const skin = [0xa66e47, 0x764735, 0xbd805a][floor(rnd() * 3)];
    const facing = x > 0 ? -1 : 1, h = .91 + rnd() * .135;
    const pt = (a, b, c) => [x + a * facing, y + b * h, z + c];
    pipe(pt(0, .83, 0), pt(.03, 1.39, 0), .159, cloth, 7, .205);
    for (const side of [-1, 1]) {
        pipe(pt(0, .91, .087 * side), pt(0, .04, .125 * side), .102, black, 5, .073);
        const elbow = pt(.039, .99, .215 * side);
        pipe(pt(.018, 1.34, .163 * side), elbow, .078, cloth, 5, .065);
        pipe(elbow, pt(.13 + rnd() * .06, .78 + rnd() * .22, .194 * side), .061, skin, 5, .047);
    }
    pipe(pt(.032, 1.34, 0), pt(.034, 1.66, 0), .082, skin, 7, .121);
    pipe(pt(.034, 1.59, 0), pt(.032, 1.735, 0), .124, black, 7, .079);
    if (rnd() > .6)
        box(...pt(.115, 1.637, 0), .226, .035, .22, cloth);
}
// Both chords and the upper cross braces follow the same parabola.
// The deck extends beyond the racing surface, from stairs to race control.

function footbridge() {
    const steel = 0xa7a9a4, graphite = 0x474648;
    const deck = 5.86;
    const crown = x => deck + .33 + 2.65 * (1 - ((x + 3) / 13) ** 2);
    box(-3, deck - .18, 0, 26, .29, 1.86, graphite);
    for (let i = 0; i <= 20; i++) {
        const x = -16 + i * 1.3, r = x + 1.3, h = crown(x), k = crown(r);
        box(x, deck - .31, 0, .108, .144, 2.07, steel);
        pipe([x, h, -.96], [x, h, .96], .046, steel);
        for (const z of [-.96, .96]) {
            const u = [x, deck, z], v = [x, h, z];
            pipe(u, v, .052, steel, 5);
            if (i === 20)
                continue;
            pipe(v, [r, k, z], .086, steel, 6);
            pipe(u, [r, deck, z], .104, steel, 5);
            pipe(i < 10 ? u : v, [r, i < 10 ? k : deck, z], .032, steel, 4);
            if (i % 2 === 0)
                pipe(v, [r, k, -z], .033, steel, 4);
        }
    }
    for (const z of [-.91, .91]) {
        for (const dy of [.38, .77, 1.11])
            pipe([-16, deck + dy, z], [10, deck + dy, z], .027, steel, 4);
        for (let i = -16; i < 10; i += .5)
            pipe([i, deck, z], [i, deck + 1.1, z], .016, steel, 4);
        for (const x of [-15.6, -10.2]) {
            for (const dx of [-.51, .51])
                box(x + dx, 2.83, z, .145, 5.66, .14, graphite);
            for (let j = 0; j < 4; j++)
                for (const dx of [-.51, .51])
                    pipe([x + dx, j * 1.38, z], [x - dx, (j + 1) * 1.38, z], .041, graphite, 4);
            box(x, .49, z, 1.47, .99, .58, 0x98918a);
        }
        pipe([-16, deck + 1.1, z], [-26, 1.1, z], .052, steel);
        pipe([-16, deck - .19, z], [-26, -.19, z], .107, steel);
        for (let i = 0; i < 30; i++) {
            const x = -16 - i / 3, y = deck * (1 - i / 30);
            if (z > 0)
                box(x, y, 0, .346, .075, 1.86, graphite);
            if (i % 3 === 0)
                pipe([x, y, z], [x, y + 1.11, z], .039, steel, 4);
        }
    }
    // Double-sided cloth mounted just ahead of the bridge railing.
    for(const side of [-1,1]){
        const z=side*1.08;
        box(-3,5.675,z,26,.07,.07,steel);
        box(-3,6.824,z,26,.069,.07,steel);
        sign([-3-side*7.1,5.709,z],[-3+side*7.1,5.709,z],1.09,'bridge',6);
        for(const dx of [-11,11]){
            box(-3+dx*.912,6.25,z,5.806,1.10,.035,0x343266);
        }
    }
    box(0, 5.41, 0, 4.1, .096, .18, graphite);
    for (let k = -2; k <= 2; k++) {
        const x = k * .74;
        box(x, 5.42, 0, .061, .54, .075, graphite);
        box(x, 4.94, 0, .46, .85, .42, 0x101115);
        for (const dy of [-.186, .186]) {
            ball(x, 4.94 + dy, .21, .153, .148, .075, 0x390f11, 8);
            quad([x - .18, 5.11 + dy, .19], [x + .18, 5.11 + dy, .19], [x + .18, 5.09 + dy, .39], [x - .18, 5.09 + dy, .39], black);
        }
    }
    sector();
}

function raceControl() {
    const ivory = 0xe8e0cf, glass = 0x33414a, x = 13.15;
    box(x, 5.31, -1, 6.18, 10.62, 7.4, ivory);
    for (let level = 0; level < 3; level++) {
        const y = 2.22 + level * 3.17;
        box(x, y, -1, 6.27, 1.69, 7.52, glass, 13);
        for (let j = -3; j <= 3; j++)
            box(x + j * .98, y, 2.79, .068, 1.73, .083, metal);
        for (let j = 0; j < 8; j++)
            box(9.97, y, 2.58 - j * 1.018, .084, 1.73, .063, metal);
        box(x, y + 1.1, -1, 6.91, .27, 8.23, ivory);
        box(x, y + 1.36, 3.02, 6.12, 1.36, .2, 0xb11929);
        sign([x - 3.05, y + .71, 3.132], [x + 3.05, y + .71, 3.132], 1.32, 'rolon', 6);
        sign([9.66, y + .68, -4.99], [9.66, y + .68, 3.01], 1.03, level === 0 ? 'kari' : 'rolon', 6);
        for (let j = 0; j < 3; j++)
            box(9.94, y - .38, -4 + j * 1.5, .45, .42, .73, 0xc2bbb0);
    }
    box(x, 10.65, -1, 4.25, .88, 5.55, white);
    for (let i = 0; i < 4; i++) {
        const u = x - 1.1 + i * .69;
        pipe([u, 11, -1], [u, 12.2 + i % 3, -1], .044, 0x444045, 5);
        if (i % 2)
            box(u, 12.43, -1, .23, 1.28, .12, 0xd2cbc2);
    }
    // Exterior spiral staircase and handrail.
    pipe([17.61, 0, 1], [17.61, 10.62, 1], .13, metal);
    function stepPoint(i, r) { return [17.61 + r * cos(i * .298), .169 * i, 1 + r * sin(i * .298)]; }
    for (let j = 0; j < 63; j++) {
        const a = stepPoint(j, 1.28), b = stepPoint(j + 1, 1.28);
        quad(stepPoint(j, .12), a, [b[0], a[1], b[2]], stepPoint(j, .12), 0xa59a86);
        pipe(a, add(a, [0, 1, 0]), .025, metal, 4);
        pipe(add(a, [0, 1, 0]), add(b, [0, 1, 0]), .036, metal, 4);
    }
    sector();
}

function pits() {
    footbridge();
    raceControl();
    for(let i=0;i<9;i++){
        const z=-7-i*8.1, x=-9.92, h=5.44+.15*sin(i);
        pipe([x,0,z],[x,h,z],.031,0x676570,5);
        // Slightly bowed banners, with a tapered tip.
        for(let j=0;j<6;j++){
            const t=j/6,u=(j+1)/6;
            const pt=(f,b)=>[x+(.855-.27*f**8)*b, h-3+f*3-.14*b*f**5,z+b*.21*sin(i+f*5)];
            const v=f=>(1722-392*f)/2048;
            quad(pt(t,0),pt(t,1),pt(u,1),pt(u,0),white,6,
              [[592/2048,v(t)],[700/2048,v(t)],[700/2048,v(u)],[592/2048,v(u)]]);
        }
    }
    box(17, -.026, 37, 16, .045, 85, 0xafa99a);
    for (let i = 0; i < 12; i++) {
        if (i % 4 === 0)
            sector();
        const z = 6.4 + i * 5.48;
        box(18, 2.01, z, 9, 4, 5.49, 0xf3ecdc);
        box(13.49, 1.47, z, .13, 2.96, 4.79, 0x434349);
        for (let j = 0; j < 11; j++)
            box(13.39, .27 + j * .246, z, .061, .03, 4.79, 0x292a2e);
        box(18, 4.32, z, 9.34, .77, 5.49, 0xe9dfc8);
        for (const dx of [11.58, 21.4]) {
            box(dx, 5.12, z - 2.58, .13, 3.75, .11, metal);
            pipe([dx, 5.96, z - 2.58], [dx + (dx < 16 ? 1.7 : -1.7), 6.85, z - 2.58], .054, metal);
        }
        box(16.76, 6.93, z, 13.24, .174, 5.5, 0x414044);
        box(16.76, 6.74, z - 2.59, 13.25, .21, .13, 0x262329);
        for (let j = 0; j < 12; j++)
            box(10.37 + j * 1.07, 6.81, z, .07, .11, 5.5, 0x777573);
        box(11.66, 3.93, z, .11, .105, 5.5, 0x9d2928);
        sign([13.34, 3.15, z - 2.41], [13.34, 3.15, z + 2.41], .81, i % 2 ? 'team' : 'g', 6);
        for (let j = 0; j < 2; j++)
            person(10.66 + rnd() * 1.9, 0, z + rnd() * 4);
    }
    sector();
    // Low viewing terrace beyond the line, on the left of the straight.
    for (let j = 0; j < 4; j++) {
        box(-13 - j, .24 + j * .38, -45, 1.14, .54, 63, 0xb1a690);
        for (let i = 0; i < 68; i++)
            if (rnd() < .49)
                person(-13 - j, .51 + j * .38, -74 + i * .89);
    }
    box(-15, 4.64, -45, 7.62, .17, 64, 0xb59a58);
    for (let z = -76; z < -12; z += 5.3) {
        box(-17.5, 2.32, z, .14, 4.64, .14, metal);
        box(-11.72, 2.32, z, .104, 4.64, .104, 0xa38340);
        pipe([-11.72, 3.91, z], [-17.5, 4.56, z], .053, metal);
    }
    for (let j = 0; j < 4; j++) {
        let x = 22 + j * 6;
        box(x, 1.6, -24, 5.95, 3.2, 8, 0xdddcd5);
        for (let s of [-1, 1])
            quad([x + s * 3, 3.2, -20], [x + s * 3, 3.2, -28], [x, 4.8, -28], [x, 4.8, -20], white);
    }
}
