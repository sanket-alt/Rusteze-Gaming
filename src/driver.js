'use strict';
// Front and profile landmarks are expressed in the same orthographic coordinate system.

function buildPilot(second = false) {
    const points = [], indices = [], { sin, cos, abs, sqrt, pow, PI, exp, min, max } = Math, unit = t => min(1, max(0, t)), lerp = (a, b, t) => a + (b - a) * t;
    const smooth = (a, b, x) => { let t = unit((x - a) / (b - a)); return t * t * (3 - 2 * t); };
    function loft(array, at) {
        let b = 1;
        while (b < array.length - 1 && array[b][0] < at)
            b++;
        let p = array[b - 1], q = array[b], prev = array[max(0, b - 2)], next = array[min(array.length - 1, b + 1)], d = q[0] - p[0], t = unit((at - p[0]) / d);
        return p.map((x, i) => { let m = (q[i] - prev[i]) * d / (q[0] - prev[0]), n = (next[i] - p[i]) * d / (next[0] - p[0]); return x + (m + (3 * (q[i] - x) - 2 * m - n + (2 * (x - q[i]) + m + n) * t) * t) * t; });
    }
    function surface(cols, rows, kind, fn) {
        let start = points.length / 11, vs = [];
        for (let j = 0; j <= rows; j++)
            for (let i = 0; i <= cols; i++)
                vs.push(fn((i / cols - .5) * 2 * PI, j / rows));
        for (let j = 0; j <= rows; j++)
            for (let i = 0; i <= cols; i++) {
                let k = j * (cols + 1) + i, v = vs[k], a = vs[i === cols ? k - cols + 1 : k + 1], b = vs[i === 0 ? k + cols - 1 : k - 1], u = vs[j === rows ? k : k + cols + 1], l = vs[j === 0 ? k : k - cols - 1];
                let x = a[0] - b[0], y = a[1] - b[1], z = a[2] - b[2], X = u[0] - l[0], Y = u[1] - l[1], Z = u[2] - l[2];
                let nx = y * Z - z * Y, ny = z * X - x * Z, nz = x * Y - y * X, r = Math.hypot(nx, ny, nz) || 1;
                points.push(...v.slice(0, 3), nx / r, ny / r, nz / r, ...v.slice(3), kind);
                if (j && i) {
                    let p = k + start;
                    indices.push(p - cols - 2, p - cols - 1, p, p - cols - 2, p, p - 1);
                }
            }
    }
    // y, half width, depth at temples, face depth, back of skull, profile at midline, bridge width
    const section = [
        [100, 22, -24, 40, -52, 40, 42], [180, 171, -15, 225, -211, 225, 40], [270, 209, -9, 282, -255, 282, 42], [355, 219, 0, 309, -271, 309, 40],
        [409, 223, 1, 321, -273, 321, 37], [438, 224, 0, 320, -267, 321, 34], [461, 223, 0, 304, -266, 314, 31], [482, 222, 0, 298, -262, 314, 29],
        [510, 221, 0, 305, -254, 333, 28], [559, 214, 5, 310, -246, 365, 31], [594, 209, 11, 308, -236, 385, 34], [612, 206, 12, 307, -230, 386, 36],
        [628, 202, 18, 306, -219, 372, 32], [642, 200, 26, 310, -205, 346, 23], [659, 195, 33, 320, -191, 341, 26],
        [681, 191, 41, 327, -172, 350, 42], [698, 186, 52, 327, -153, 347, 47], [707, 183, 62, 324, -140, 340, 50],
        [724, 178, 70, 324, -99, 347, 47], [744, 169, 78, 317, -48, 335, 56], [766, 155, 92, 311, 4, 320, 56],
        [796, 135, 133, 315, 58, 327, 66], [821, 111, 194, 316, 128, 325, 65], [847, 77, 246, 305, 195, 314, 56], [862, 37, 272, 292, 252, 296, 35], [865, 1, 277, 278, 276, 278, 33]
    ];
    const g = (a, b) => exp(-a * a - b * b);
    // Depth measurements tied to the white driver's brow, nose, lips and lower jaw.
    const profile = [
        [100, 25, -33, 39, -88, 39, 40], [180, 166, -29, 222, -230, 222, 38], [270, 207, -19, 279, -299, 279, 36],
        [359, 224, -16, 314, -315, 314, 34], [410, 229, -16, 320, -319, 320, 34],
        [434, 231, -15, 317, -313, 322, 34], [458, 232, -15, 301, -310, 318, 32],
        [480, 232, -15, 294, -304, 320, 30], [506, 231, -14, 294, -298, 333, 31],
        [558, 227, -12, 304, -290, 362, 33], [594, 224, -10, 306, -278, 384, 38],
        [613, 223, -10, 303, -272, 388, 41], [628, 222, -9, 301, -263, 379, 43],
        [642, 221, -8, 301, -256, 350, 32], [652, 220, -7, 306, -248, 337, 27],
        [679, 216, -6, 313, -231, 343, 39], [694, 214, -4, 314, -215, 340, 44],
        [710, 211, 0, 314, -197, 331, 45], [727, 207, 4, 311, -177, 334, 44],
        [744, 202, 9, 308, -157, 326, 49], [761, 195, 16, 304, -138, 317, 62],
        [788, 184, 26, 304, -101, 318, 68], [812, 168, 43, 300, -66, 316, 73],
        [833, 145, 69, 293, -18, 309, 69], [850, 121, 105, 279, 37, 294, 60],
        [861, 94, 139, 267, 91, 278, 58], [869, 59, 169, 235, 149, 249, 55], [873, 1, 192, 193, 191, 193, 34]
    ];
    surface(second ? 240 : 176, second ? 185 : 154, 0, (a, t) => {
        let h = 100 + (second ? 773 : 765) * t, [, width, mid, base, back, tip, sigma] = loft(second ? profile : section, h);
        let x = width * sin(a), f = cos(a), ax = abs(x), z = mid + (f > 0 ? (base - mid) * pow(f, .78) : (mid - back) * f), y = h;
        if (f > 0) {
            z -= 15 * g((ax - 97) / 79, (h - 493) / 33);
            z += (tip - base) * g(x / sigma, 0) + 18 * g((ax - 39) / 18, (h - 613) / 23) + 11 * g((ax - 132) / 63, (h - 542) / 39)
                - 9 * g((ax - 106) / 61, (h - 481) / 27) + 12 * g((ax - 112) / 61, (h - 442) / 23) + 7 * g((ax - 106) / 39, (h - 487) / 20)
                - 9 * g((ax - 72) / 23, (h - 701) / 19) - 9 * g((ax - 143) / 42, (h - 651) / 73);
        }
        let side = smooth(.65, .988, ax / width);
        if (f < 0)
            side = 1;
        let v = h - 23 * smooth(552, 863, h);
        let u = 390 + x * .995;
        if (second) {
            // Sculpt the ear into the head, sharing the same projection at its perimeter.
            let ey = (y - 574) / 99, ez = (z + 66 - 32 * ey) / 65, dist = Math.hypot(ez, ey);
            let pinna = 28 * smooth(1.26, .66, dist) + 8 * g((dist - .76) / .20, 0) - 11 * g((ez - .20) / .35, (ey + .01) / .34);
            x += Math.sign(x) * pinna;
            let chin = smooth(685, 868, h);
            let texX = 402 + x * (.988 - .056 * chin);
            let texY = h - 4 * g((h - 490) / 56, 0) + 6 * chin;
            let sideX = 1140 - z * .99 + 42 * smooth(20., 230., z);
            let sideY = y - 7 * chin;
            x *= 1.086 + .019 * g((h - 373) / 115, 0) - .224 * smooth(685, 870, h) - .114 * smooth(810, 873, h);
            y += 14 * smooth(702, 873, h) * g(x / 104, 0);
            return [x, y, z, texX, texY, sideX, sideY];
        }
        return [x, y, z, u, h, 1200 - z, v + side * 3];
    });
    // Pinnae with a rolled outer rim, concha and earlobes.
    if (!second)
        for (let s of [-1, 1])
            surface(56, 42, 1, (a, t) => {
                let q = (t - .5) * PI, y = 560 + 94 * sin(q), r = cos(q), x = s * (217 + 36 * sin(a) * r + 9 * cos(q) - .10 * (y - 560)), z = -30 + 68 * cos(a) * r + .31 * (y - 560);
                x += s * (8 * g((y - 526) / 32, (z + 47) / 35) - 14 * g((y - 566) / 34, (z - 1) / 28));
                return [x, y, z, 390 + x * .99, y, 1234 - (z + 30) * 1.02, y - 5];
            });
    // Neck and sloping trapezius
    surface(76, 32, 2, (a, t) => {
        let y = 625 + t * 434, [, r, f, b] = loft([[625, 139, 151, -194], [791, 154, 181, -179], [900, 162, 168, -178], [976, 177, 177, -188], [1059, 226, 192, -206]], y), z = cos(a) * (cos(a) > 0 ? f : -b);
        if (second) {
            const [, w, front, back] = loft([[625, 171, 123, -235], [710, 161, 135, -219], [800, 161, 136, -216], [857, 162, 142, -204], [924, 170, 155, -180], [984, 198, 181, -179], [1059, 216, 170, -176]], y);
            z = (front + back) * .5 + cos(a) * (front - back) * .5;
            return [w * sin(a), y, z, 402 + w * sin(a), y, 1168 - z * .968, -y];
        }
        return [r * sin(a), y, z, 390 + r * sin(a) * .9, 855 + min(91, (y - 623) * .27), 1200 - z, min(925, y)];
    });
    // Curved hair cap and shaped fringe, with depth variation in individual locks.
    const hair = [
        [0, 5, 12, -25, 21, 14], [.12, 127, 48, -29, 160, 145], [.29, 231, 101, -33, 275, 242], [.48, 288, 185, -21, 350, 305], [.64, 301, 271, -14, 385, 334], [.79, 285, 324, -6, 380, 323], [.91, 250, 357, -3, 351, 298], [1, 216, 357, 0, 307, 256]
    ];
    surface(178, 97, 3, (a, t) => {
        let [, rx, y0, cz, front, back] = loft(hair, t), c = cos(a), sa = sin(a);
        if (second) {
            const [, wide, yy, center, reach, rear] = loft([[0, 1, 40, -35, 1, 1], [.15, 132, 67, -34, 161, 162], [.34, 227, 123, -27, 279, 290], [.55, 263, 179, -15, 335, 343], [.72, 268, 226, -10, 332, 354], [.89, 250, 267, -12, 309, 337], [1, 222, 268, -14, 258, 211]], t);
            const temple = smooth(.84, .28, c), behind = smooth(-.02, -.64, c), dip = pow(t, 2.45);
            let y = yy + dip * (26 + temple * 163 + behind * 322 + 37 * g((c - .235) / .145, 0) + 15 * sa * (1 - behind) + 8 * sin(a * 3 + .15) - 18 * g((c + .16) / .18, 0));
            const tuft = (4 * cos(11 * a + 6 * t) + 3 * sin(17 * a - 14 * t) + 1.7 * sin(32 * a + 7 * t) + 1.2 * sin(67 * a - 21 * t)) * smooth(0, .34, t);
            let x = sa * (wide + tuft + dip * (-20 * temple - 7 * behind)) + 10 * sin(t * PI);
            let z = center + c * ((c > 0 ? reach : rear) + tuft * 1.3);
            z += smooth(.74, .99, c) * sin(PI * t) * (9 * sin(6 * a + 1.75 * t) + 5 * sin(16 * a + 1.4 * t) + 4 * sin(32 * a + 3 * t));
            y += tuft * .73 + 11 * sin(4 * a + 1.4) * sin(t * PI);
            y += dip * (9 * behind + 10 * sin(3 * a + .5) - 6 * sin(5 * a + 1.1));
            y -= (90 * g((sa + .25) / .55, 0) + 16 * g((sa - .54) / .33, 0)) * smooth(.48, .94, c) * smooth(.48, 1., t);
            x *= 1.12 - .04 * smooth(380, 540, y);
            let fx = 402 + x * .99, fy = 45 + y * .70 + 10 * sin(PI * t) * sin(3 * a + 2 * t), sy = 66 + y * .785;
            return [x, y, z, fx, fy, 1171 - z * .915, sy];
        }
        let m = smooth(.39, -.04, c), rear = smooth(.0, -.58, c), down = pow(t, 2.5);
        let y = y0 - 10 * sin(PI * t) + (m * 129 + rear * 251 + 83 * g((c - .2) / .123, 0)) * down;
        let field = sin(a * 11 + 13 * t) * cos(21 * t - 2 * a) + .47 * sin(a * 28 + 24 * t) + .33 * cos(44 * a - 36 * t) + .24 * sin(32 * t + sin(a * 13) * 3);
        let d = (field + .31 * sin(a * 81 + 7 * sin(t * 16)) * cos(a * 21 - 68 * t)) * min(1, t * 7), r = d * 7 + (-29 * m - 38 * rear) * pow(t, 2.4);
        let x = sa * (rx + r), z = cz + c * ((c >= 0 ? front : back) + d * 8);
        y += d * 6 + down * (9 * sin(a * 47) * sin(a * 29) + 14 * sin(a * 7) + 11 * sin(a * 15 + 2) + 7 * cos(a * 25));
        let fx = 390 + x * .92, fy = 38 + y * .90 + 12 * sin(17 * a + 11 * t) * sin(PI * t), sy = 47 + y * .90 + 10 * sin(15 * a + 8 * t) * sin(PI * t);
        fx += 11 * cos(23 * a + 15 * t) * sin(PI * t);
        if (c > .4) {
            fy = min(368, fy + 8 * down);
            sy = min(386, sy);
        }
        return [x, y, z, fx, fy, 1202 - z * .925 + d * 7, sy];
    });
    const suitScale = 1.76;
    function cloth(x, y, z, u, v) { return [x * suitScale, 910 + suitScale * y, z * suitScale, 512 + u, v, 0, 0]; }
    const core = [[0, 112, 91, -110], [28, 132, 110, -123], [62, 211, 111, -117], [107, 304, 113, -118], [160, 338, 124, -126], [249, 323, 141, -138], [340, 300, 139, -140], [425, 270, 129, -132], [572, 250, 119, -125], [705, 243, 114, -126], [805, 248, 120, -127], [930, 271, 131, -135]];
    surface(94, 74, 4, (a, t) => {
        let y = 942 * t, [, r, f, b] = loft(core, y), x = r * sin(a), c = cos(a), z = (c > 0 ? f : -b) * c;
        z += c * (5 * sin(y * .047 + 3 * a) * sin(y * .023) + 9 * g((abs(x) - 124) / 107, (y - 271) / 73));
        return cloth(x, y, z, x * .988, y);
    });
    if (second)
        surface(96, 8, 8, (a, t) => {
            let w = (1 - t) * 116, z = (1 - t) * 108 * cos(a);
            return cloth(w * sin(a), 34 * max(0, cos(a)) + t * 12, z, 0, 0);
        });
    surface(72, 12, 4, (a, t) => {
        let x = 115 * sin(a), z = 108 * cos(a), y = 35 * max(0, cos(a)) + t * 72;
        return cloth(x, y, z, x * .96, 43 + t * 64);
    });
    for (let sign of [-1, 1])
        surface(56, 52, 5, (a, t) => {
            let y = 101 + t * 852, [, xc, r, zc, d] = loft([[101, 304, 5, -7, 3], [125, 313, 52, -7, 64], [161, 329, 68, -10, 92], [236, 350, 79, -14, 111], [352, 368, 82, -24, 106], [492, 381, 82, -45, 96], [598, 396, 84, -38, 93], [707, 413, 80, -9, 87], [826, 426, 73, 26, 80], [953, 438, 62, 68, 71]], y);
            let x = xc + sin(a) * (r + 3 * sin(.07 * y + 3 * a)), z = zc + d * cos(a), u = x;
            return cloth(sign * x, y, z, sign * (second ? min(xc + sin(a) * r * .67, 334 + min(97, (y - 100) * .48)) : xc + sin(a) * r * .87), y + 6);
        });
    if (second) {
        // Spectacles. Swept wire sections, hinge bars and slightly curved clear lenses.
        const vec = (a, b) => a.map((v, i) => v - b[i]), norm = v => v.map(q => q / (Math.hypot(...v) || 1)), cross = ([a, b, c], [x, y, z]) => [b * z - c * y, c * x - a * z, a * y - b * x];
        function wire(fn, r, steps = 26, axis = [0, 0, 1]) {
            surface(9, steps, 6, (a, t) => {
                const p = fn(t), v = norm(vec(fn(t + .0001), fn(t - .0001))), i = norm(cross(v, axis)), j = cross(v, i);
                return [...p.map((q, k) => q + r * (cos(a) * i[k] + sin(a) * j[k])), 0, 0, 0, 0];
            });
        }
        const corner = a => Math.sign(a) * pow(abs(a), .49);
        function frame(a, s, t = 1) {
            let v = corner(sin(a)), w = corner(cos(a)), x = 126 + 94 * t * w * (1 - .066 * v) - 2 * v * t, y = 510 + 71 * v * t + 3 * w;
            return [s * x, y, 356 - .00044 * x * x - .10 * (y - 510) + 4 * (1 - t * t)];
        }
        for (let s of [-1, 1]) {
            wire(t => frame(t * PI * 2, s), 2.9, 112);
            wire(t => [s * (215 + 35 * t), 473 + t * 3, 338 - 7 * t], 5, 10);
            wire(t => [s * (250 + 19 * sin(t * 2.2)), 476 + 5 * t + 52 * pow(t, 10), 331 - 405 * t], 3.2, 42, [0, 1, 0]);
            wire(t => [s * (249 + 6 * t), 476 + 2 * t, 331 - 68 * t], 4.1, 10, [0, 1, 0]);
            wire(t => [s * (30 - 5 * t), 504 + 22 * t, 352 - 23 * t], 2.3, 8, [1, 0, 0]);
        }
        wire(t => [(t - .5) * 68, 478 - 4 * sin(PI * t), 357 + 1.8 * sin(t * PI)], 3.3);
        for (let s of [-1, 1])
            surface(108, 8, 7, (a, t) => [...frame(a, s, t * .985), 0, 0, 0, 0]);
    }
    return { vertices: new Float32Array(points), indices: new Uint32Array(indices) };
}
const pilotVertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 P;
layout(location=1) in vec3 N;
layout(location=2) in vec4 UV;
layout(location=3) in float part;
uniform vec4 pose; uniform mediump int alternate;
uniform vec4 expression;
uniform vec4 framing;
out vec3 normal;
out vec3 local;
out vec4 coords;
flat out int piece;
mat2 turn(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
float bell(vec2 d){return exp(-dot(d,d));}
void main(){
 piece=int(part+.5);coords=UV;vec3 p=P,n=N;
 if(piece==0&&P.z>184.){
 float x=abs(P.x),y=P.y;
 float lid=(P.x<0.?expression.x:expression.y)*(1.-smoothstep(35.,62.,abs(x-106.)));
 float center=486.+(x-104.)*.028;
 float dis=y-center;
 float upper=clamp((dis+49.)/33.,0.,1.)*clamp((17.-dis)/32.,0.,1.);
 float lower=clamp((dis+15.)/32.,0.,1.)*clamp((43.-dis)/26.,0.,1.);
 p.y+=lid*(upper*21.-lower*11.);
 p.y-=expression.z*(17.*bell(vec2((x-69.)/39.,(y-704.)/33.))+6.*bell(vec2((x-120.)/63.,(y-545.)/48.)));
 p.x+=expression.z*sign(P.x)*8.*bell(vec2((x-72.)/36.,(y-704.)/41.));
 p.y-=expression.w*13.*bell(vec2((x-105.)/67.,(y-432.)/28.));
 }
 local=P;
 bool whiteNeck=piece==2&&UV.w<0.;
 float head=piece==2?(1.-smoothstep(whiteNeck?749.:690.,978.,p.y)):(piece<4||piece==6||piece==7)?1.:0.;
 float yaw=mix(pose.y,pose.x,head);
 p.y-=635.;p.z-=22.;
 float nod=pose.z-(alternate==1?.042:0.);
 p.yz=turn(nod*head)*p.yz;n.yz=turn(nod*head)*n.yz;
 p.xy=turn(pose.w*head)*p.xy;n.xy=turn(pose.w*head)*n.xy;
 p.zx=turn(yaw)*p.zx;n.zx=turn(yaw)*n.zx;
 if(whiteNeck){
  vec3 q=p;
  q.zx=turn(-pose.x)*q.zx;
  q.xy=turn(-pose.w)*q.xy;
  q.yz=turn(-nod)*q.yz;
  local=mix(q+vec3(0.,635.,22.),P,smoothstep(864.,969.,P.y));
 }
 if(alternate==1){
  float follow=whiteNeck?1.-smoothstep(733.,969.,P.y):head;
  float reach=94.*follow;
  float dir=mix(pose.y,pose.x,.68);
  p.x+=reach*sin(dir);p.z+=reach*cos(dir);p.y+=9.*follow;
 }
 p.y+=635.+framing.w;
 float depth=1.-p.z/6800.;
 gl_Position=vec4(p.x*framing.x,(framing.z-p.y)*framing.y,-p.z*.0007,depth);
 normal=n;
}`;
const pilotFragment = `#version 300 es
precision highp float;
in vec3 normal;
in vec3 local;
in vec4 coords;
flat in int piece;
uniform sampler2D faceTex,clothTex,sideTex;
uniform vec3 warmth; uniform mediump int alternate;
out vec4 color;
float hash(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 p){
 vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
float spot(vec2 d){return exp(-dot(d,d));}
float ggx(vec3 n,vec3 l,float rough){
 vec3 h=normalize(l+vec3(0.,0.,1.));
 float a=rough*rough,a2=a*a,nh=max(0.,dot(n,h));
 float d=nh*nh*(a2-1.)+1.;
 float fres=.028+.972*pow(1.-max(0.,h.z),5.);
 return a2/(d*d)*fres*.25*max(0.,dot(n,l));
}
void main(){
 vec3 n=normalize(normal);if(n.z<0.)n=-n;
 float x=abs(local.x),y=local.y,z=local.z;
 vec3 base;
 if(piece==8){color=vec4(.054,.049,.048,1.);return;}
 if(piece==6){
  float lit=pow(max(0.,dot(n,normalize(vec3(-.4,-.64,.7)))),12.);
  color=vec4(vec3(.12,.115,.124)+.085*n.z+vec3(.65,.6,.54)*lit,1.);return;
 }
 if(piece==7){
  float reflection=exp(-abs(10.*(n.x+.15*n.y-.22)))+.65*exp(-abs(15.*(n.x-.14*n.y+.37)));
  color=vec4(.42,.65,.94,.055+.10*reflection+.115*(1.-n.z));return;
 }
 float darken=1.;
 bool second=alternate==1;
 vec3 cheekTone=.5*(textureLod(faceTex,vec2(.67,.625),4.).rgb+textureLod(faceTex,vec2(.29,.625),4.).rgb);
 if(piece<4){
  float sx=local.x;
  vec2 front=second?vec2(480.-.037*(y-480.)+sx*(.854-.089*smoothstep(619.,807.,y)),689.+(y-482.)*.882-.070*max(0.,y-685.)+.031*sx):vec2(333.+sx*.644,585.+(y-485.)*.661+.018*sx);
  vec2 side=second?vec2(294.+z*.573,61.+.578*y):vec2(459.-.603*z,140.+.787*y);
  vec3 skin=second?vec3(.633,.432,.341):vec3(.747,.536,.416);
  if(piece==3){
   front=second?vec2(479.+sx*.735,357.+y*.42+.057*abs(sx)):vec2(330.+sx*.442,343.+y*.296);
   side=second?vec2(291.+z*.477,109.+y*.384):vec2(453.-z*.445,309.+y*.28);
  }
  vec2 F=second?(front-vec2(210,310))/vec2(550,750):(front-vec2(155,310))/vec2(380,560);
  vec2 S=second?(side-vec2(55,75))/vec2(480,510):(side-vec2(180,240))/vec2(500,535);
  vec3 f=texture(faceTex,clamp(F,.001,.999)).rgb;
  vec3 p=texture(sideTex,clamp(S,.001,.999)).rgb;
  float weight=smoothstep(85.,244.,z);
  if(piece==0&&!second){
    vec3 gn=normalize(cross(dFdx(local),dFdy(local)));
    weight=max(smoothstep(.38,.72,abs(gn.z))*smoothstep(60.,190.,z),smoothstep(200.,290.,z));
  }
  if(piece==3){
    base=mix(p,f,weight);
    float lum=dot(base,vec3(.27,.62,.11));
    base=mix(base,vec3(lum),.68)*min(1.13,.26/max(.001,lum));
    if(second){
     float sheen=clamp(.065+(lum-.12)*.52,.043,.292);
     base=vec3(sheen)*vec3(.91,.94,1.);
    }
    base*=.87;
    float ang=atan(local.x,local.z);
    float st=sin(ang*140.+sin(y*.045)*4.)*sin(ang*63.-y*.021+sin(ang*9.)*3.);
    base*=1.+.42*st*(1.-smoothstep(.6,1.6,fwidth(ang)*140.));
  }else if(piece==2){
    base=second?skin:cheekTone*vec3(.95,.92,.91);
    darken=.60+.29*smoothstep(823.,954.,y)-.24*smoothstep(-75.,165.,z)*(1.-smoothstep(844.,950.,y));
    if(second)base=mix(base,vec3(.126,.098,.089),smoothstep(-51.,80.,z)*(1.-smoothstep(811.,894.,y)));
    if(!second){
      float front=smoothstep(0.,120.,z);
      darken*=1.-.28*front*(1.-smoothstep(775.,865.,y));
      float line=abs(x-mix(112.,28.,clamp((y-720.)/230.,0.,1.)));
      darken*=1.+front*(.10*exp(-line*line/280.)-.08*exp(-(line-34.)*(line-34.)/280.));
      darken*=1.+.09*exp(-x*x/350.-(y-865.)*(y-865.)/500.)*front;
    }
  }else{
   if(piece==1)weight=0.;
   if(second){
    // Blend the front and profile projections inside their respective silhouettes.
    p*=vec3(1.122,1.076,1.054);
    float glasses=1.-smoothstep(9.,26.,abs(y-453.));
    p=mix(p,skin,glasses*smoothstep(-24.,150.,z)*.64);
    f*=vec3(1.052,1.045,1.056);
    // Sample outside the photographed rims. The swept wire and lens meshes
    // supply the actual moving frames and reflections as the head turns.
    float centre=sx<0.?365.:589.;
    float level=sx<0.?706.:719.;
    vec2 eyeSpace=front-vec2(centre,level);
    eyeSpace.y-=.047*eyeSpace.x;
    float shape=length(pow(abs(eyeSpace/vec2(85.,64.)),vec2(2.)));
    float lens=1.-smoothstep(.32,1.55,shape);
    vec3 cheek=texture(faceTex,vec2(clamp(F.x,.24,.72),.666)).rgb;
    vec3 tone=mix(cheek,skin,.44);
    float bridge=1.-smoothstep(25.,57.,x);
    float rimMask=(1.-smoothstep(1.0,1.46,shape))*smoothstep(.32,.74,shape);
    rimMask=max(rimMask,bridge*(1.-smoothstep(5.,20.,abs(y-474.))));
    rimMask=max(rimMask,smoothstep(172.,221.,x)*(1.-smoothstep(32.,67.,abs(y-485.))));
    float gray=dot(f,vec3(.28,.57,.15));
    vec3 clear=tone*(.03+1.79*gray);
    float glare=max(0.,f.b-f.r-.12);
    f=mix(f,mix(clear,tone,min(.82,1.1*glare)),lens*.82);
    vec2 pupil=vec2(x-117.,y-484.-.04*(x-117.));
    float aperture=1.-smoothstep(.68,1.01,length((pupil-vec2(0.,1.5))/vec2(44.,13.)));
    float iris=1.-smoothstep(13.,17.,length(pupil));
    float gleam=1.-smoothstep(1.,3.,length(pupil-vec2(5.*sign(sx),-4.)));
    vec3 eye=mix(vec3(.63,.565,.53)*(.67+.7*gray),vec3(.131,.098,.093)+.1*gray,iris);
    f=mix(f,eye,aperture*(.54+.35*iris))+gleam*.47;
    f*=1.-.35*exp(-pow(abs((pupil.y+10.-.006*pupil.x*pupil.x)/4.),2.))*(1.-smoothstep(28.,48.,abs(pupil.x)));
    f=mix(f,tone,rimMask);
    weight*=1.-smoothstep(154.,226.,x)*.82;
    weight*=1.-.96*smoothstep(110.,190.,x)*smoothstep(626.,780.,y);
    if(y<370.)f=mix(f,skin,(1.-smoothstep(198.,292.,y))*.68);
   }else{
    f*=vec3(.987,.972,.978);
    weight=max(weight,smoothstep(30.,172.,z)*(1.-smoothstep(35.,78.,abs(y-486.))));
   }
   base=mix(p,f,weight);
   if(piece==0){
    vec3 detail=texture(faceTex,clamp(F,.001,.999)).rgb-texture(faceTex,clamp(F,.001,.999),2.).rgb;
    float keep=second?smoothstep(65.,105.,abs(y-480.)):1.;
    base+=detail*.45*weight*keep;
   }
   if(piece==0&&!second){
    float seam=1.-abs(2.*weight-1.);
    base=mix(base,cheekTone,.7*seam*smoothstep(520.,600.,y)*(1.-smoothstep(760.,820.,y)));
   }
   float beard=smoothstep(741.,848.,y);
   if(second)base=mix(base,vec3(.133,.109,.10),beard*.45*smoothstep(-25.,180.,z));
   if(!second)base=mix(base,cheekTone*vec3(.95,.92,.91),.85*smoothstep(770.,865.,y));
   base=mix(base,skin,.85*(1.-smoothstep(-210.,-82.,z))*smoothstep(545.,771.,y));
   darken=1.-.17*smoothstep(757.,887.,y);
  }
 }else{
  vec2 st=coords.xy;
  if(st.y<37.&&abs(st.x-512.)<119.)discard;
  float panel=abs(st.x-512.);
  base=second?vec3(.923,.931,.944):vec3(.855,.049,.061);
  if(piece==4){
   if(st.y<66.||panel>276.)base=vec3(.061,.073,.084);
   if(st.y>=66.&&st.y<149.&&panel>195.)base=vec3(.113,.121,.139);
   if(panel<4.)base=vec3(.143);
   if(panel>256.&&panel<261.)base=vec3(.98,.70,.11);
   if(z>52.){
    vec4 decal=texture(clothTex,st/1024.);
    base=mix(base,decal.rgb,decal.a);
   }
  }else{
   if(panel>390.)base=vec3(.074,.084,.108);
   if(abs(panel-389.)<4.)base=vec3(.99,.67,.11);
   if(st.y<145.)base=vec3(.11);
  }
  base*=1.+.022*sin(st.y*2.)+.036*sin(st.y*.117+2.7*sin(st.x*.029))+.022*cos(.063*st.y+.03*st.x);
  darken=.68+.32*smoothstep(-110.,162.,z);
 }

 bool skinPart=piece<3;
 float face=piece==0?smoothstep(150.,260.,z):0.;
 float lips=face*spot(vec2(x/52.,(y-712.)/19.));
 // Pores and fine grain. Fades out when too small on screen, so it does not shimmer.
 float freq=skinPart?.19:piece==3?.11:.16;
 float fade=1.-smoothstep(.35,1.1,length(fwidth(local))*freq);
 vec3 q=local*freq;
 if(piece==3)q*=vec3(2.2,.22,2.2);
 float h0=noise(q);
 vec3 grad=vec3(noise(q+vec3(.35,0,0)),noise(q+vec3(0,.35,0)),noise(q+vec3(0,0,.35)))-h0;
 n=normalize(n-(grad-n*dot(grad,n))*(skinPart?.32:piece==3?.6:.2)*fade);

 vec3 albedo=pow(max(base,0.),vec3(2.2));
 if(skinPart){
  float blotch=noise(local*.035)-.5;
  albedo*=1.+vec3(.10,-.04,-.05)*blotch+(h0-.5)*.07*fade;
  float flush=face*(spot(vec2((x-125.)/55.,(y-590.)/52.))*.7+spot(vec2(x/38.,(y-612.)/34.)));
  albedo*=1.+vec3(.07,-.07,-.05)*flush;
 }

 // Contact shadows in the creases
 float ao=1.;
 ao-=.20*face*spot(vec2((x-70.)/42.,(y-462.)/30.));
 ao-=.28*face*spot(vec2(x/48.,(y-650.)/17.));
 ao-=.18*face*spot(vec2((x-58.)/22.,(y-625.)/42.));
 ao-=.22*face*spot(vec2(x/55.,(y-750.)/19.));
 if(skinPart)ao-=.12*smoothstep(150.,225.,x)*(1.-smoothstep(330.,430.,y));

 vec3 L=normalize(vec3(-.55,-.50,.68));
 float nl=dot(n,L);
 // Skin lets red light bleed further past the shadow edge
 vec3 wrap=skinPart?vec3(.42,.22,.14):vec3(.08);
 vec3 diff=clamp((nl+wrap)/(1.+wrap),0.,1.);
 vec3 keyLight=vec3(1.62,1.50,1.36)*diff;
 float up=clamp(.5-.5*n.y,0.,1.);
 vec3 ambient=mix(vec3(.20,.14,.11),vec3(.34,.38,.45),up);
 vec3 fillLight=vec3(.16,.19,.25)*max(0.,dot(n,normalize(vec3(.8,-.05,.45))));
 vec3 lit=albedo*(keyLight+ambient+fillLight)*ao*mix(1.,darken,.85);

 float oil=face*max(spot(vec2(x/45.,(y-590.)/70.)),spot(vec2(x/120.,(y-390.)/55.)));
 if(skinPart){
  float rough=mix(mix(.52,.36,oil),.26,lips);
  lit+=vec3(1.,.95,.90)*(ggx(n,L,rough)*.75+ggx(n,L,.22)*.12*(oil+lips))*ao;
 }else if(piece==3){
  vec3 H=normalize(L+vec3(0.,0.,1.));
  float th=dot(normalize(vec3(0.,1.,0.)-n*n.y),H)+(noise(q*1.7)-.5)*.35;
  lit+=(albedo*2.+.012)*pow(sqrt(max(0.,1.-th*th)),60.)*max(0.,nl);
 }else{
  lit+=vec3(ggx(n,L,.62))*.25;
 }

 float edge=pow(1.-clamp(n.z,0.,1.),3.);
 lit+=vec3(1.,.48,.20)*edge*smoothstep(0.,.7,-n.x-.49*n.y)*(piece==3?.22:.14);
 lit+=vec3(.20,.34,.62)*edge*max(0.,n.x)*.16;

 // Soft highlight roll-off, then back to screen colour space
 lit=mix(lit,.8+.2*(1.-exp(-(lit-.8)*5.)),step(.8,lit));
 color=vec4(pow(max(lit,0.),vec3(1./2.2))*warmth,1.);
}`;
const pitDriver = (() => {
    const canvas = $('pilot'), menu = $('menu'), stage = $('garage'), reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let gl, program, loc = {}, models = [], initialized = false, show = true, zoom = false, last = 0, start = 0, target = -.18, turn = -.17, tilt = 0, pitch = 0, near = 0, action = 0, emote = -99, clicks = 0, drag = null, held = -10, cue = 0, raf = 0, drift = 0;
    const now = () => performance.now() * .001;
    const sat = (x, a, b) => Math.min(b, Math.max(a, x));
    function tex(src, unit) {
        return new Promise((ok, fail) => {
            const im = new Image();
            im.onerror = fail;
            im.onload = () => {
                gl.activeTexture(gl.TEXTURE0 + unit);
                gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
                gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
                gl.generateMipmap(gl.TEXTURE_2D);
                const af = gl.getExtension('EXT_texture_filter_anisotropic');
                if (af) gl.texParameterf(gl.TEXTURE_2D, af.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(af.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
                ok();
            };
            im.src = src;
        });
    }
    function makeCloth() {
        let fabric = document.createElement('canvas');
        fabric.width = fabric.height = 1024;
        let g = fabric.getContext('2d');
        g.fillStyle = '#14171d';
        g.fillRect(259, 292, 506, 92);
        g.fillStyle = '#ffca24';
        g.fillRect(259, 384, 506, 6);
        g.fillStyle = 'white';
        g.textAlign = 'center';
        g.font = 'italic bold 84px Arial';
        g.fillText('RUSTEZE', 510, 368, 475);
        g.fillStyle = '#171a20';
        g.fillRect(621, 165, 116, 96);
        g.fillStyle = '#ffc523';
        g.fillRect(625, 169, 108, 88);
        g.fillStyle = '#181920';
        g.font = 'italic 900 77px Arial';
        g.fillText('27', 676, 240);
        g.fillStyle = '#171a20';
        g.fillRect(297, 170, 104, 91);
        for (let i = 0; i < 3; i++) {
            g.fillStyle = ['#ff8c32', '#fff', '#17974c'][i];
            g.fillRect(301, 174 + 18 * i, 96, 18);
        }
        g.fillStyle = '#234aa0';
        g.beginPath();
        g.arc(349, 201, 8, 0, 2 * Math.PI);
        g.fill();
        g.fillStyle = '#fff';
        g.font = 'bold 29px Arial';
        g.fillText('PEC', 349, 255);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, fabric);
        gl.generateMipmap(gl.TEXTURE_2D);
    }
    function useFace(i) {
        gl.uniform1i(loc.alternate, i);
        gl.uniform1i(loc.faceTex, i ? 2 : 0);
        gl.uniform1i(loc.sideTex, i ? 4 : 3);
        gl.bindVertexArray(models[i].vao);
        gl.drawElements(gl.TRIANGLES, models[i].count, gl.UNSIGNED_INT, 0);
    }
    function portraits() {
        canvas.width = canvas.height = 320;
        gl.viewport(0, 0, 320, 320);
        gl.uniform4f(loc.framing, 2 / 1170, 2 / 1170, 554, 0);
        gl.uniform4f(loc.pose, -.09, 0, 0, 0);
        gl.uniform4f(loc.expression, 0, 0, 0, 0);
        gl.uniform3fv(loc.warmth, [1, 1, 1]);
        for (let i = 0; i < 2; i++) {
            gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
            useFace(i);
            for (let c of document.querySelectorAll('.portrait' + i))
                c.getContext('2d').drawImage(canvas, 0, 0, 144, 144);
        }
    }
    async function init() {
        gl = canvas.getContext('webgl2', { alpha: true, powerPreference: "high-performance", antialias: true, premultipliedAlpha: true });
        if (!gl)
            throw Error('WebGL 2 unavailable');
        program = gl.createProgram();
        for (let [type, s] of [[gl.VERTEX_SHADER, pilotVertex], [gl.FRAGMENT_SHADER, pilotFragment]]) {
            let sh = gl.createShader(type);
            gl.shaderSource(sh, s);
            gl.compileShader(sh);
            if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS))
                throw Error(gl.getShaderInfoLog(sh));
            gl.attachShader(program, sh);
        }
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS))
            throw Error(gl.getProgramInfoLog(program));
        gl.useProgram(program);
        gl.enable(gl.DEPTH_TEST);
        gl.enable(gl.BLEND);
        gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        for (let k of ['alternate', 'framing', 'warmth', 'pose', 'expression', 'faceTex', 'clothTex', 'sideTex'])
            loc[k] = gl.getUniformLocation(program, k);
        gl.uniform1i(loc.faceTex, 0);
        gl.uniform1i(loc.clothTex, 1);
        makeCloth();
        let images = Promise.all([tex(pilotPhotos[0], 0), tex(pilotPhotos[1], 2), tex(pilotPhotos[2], 3), tex(pilotPhotos[3], 4)]);
        models = [0, 1].map(i => {
            const mesh = buildPilot(i === 1), vao = gl.createVertexArray();
            gl.bindVertexArray(vao);
            for (let [t, a] of [[gl.ARRAY_BUFFER, mesh.vertices], [gl.ELEMENT_ARRAY_BUFFER, mesh.indices]]) {
                gl.bindBuffer(t, gl.createBuffer());
                gl.bufferData(t, a, gl.STATIC_DRAW);
            }
            ;
            [[3, 0], [3, 3], [4, 6], [1, 10]].forEach(([size, offset], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, 44, 4 * offset); });
            return { vao, count: mesh.indices.length };
        });
        await images;
        portraits();
        initialized = true;
        menu.classList.add('hasPilot');
        last = start = now();
        wake();
    }
    function wake() { if (!raf && initialized && show && !menu.hidden)
        raf = requestAnimationFrame(loop); }
    function loop() {
        raf = 0;
        if (!show || menu.hidden || !initialized)
            return;
        wake();
        let t = now(), dt = Math.min(.08, t - last);
        if (dt <= 0)
            return;
        last = t;
        let k = 1 - Math.exp(-13 * dt), u = t - emote;
        near += ((zoom ? 1 : 0) - near) * k;
        turn += (target - turn) * (drag ? .78 : k);
        pitch += (tilt - pitch) * k;
        let blink = reduced ? 0 : Math.exp(-Math.pow(((t - start + 2.89) % 4.61 - 1.3) / .074, 2));
        let peak = (c, w) => Math.exp(-(((u - c) / w) ** 2));
        let left = blink, right = blink, smile = 0, brow = 0, yaw = 0, nod = 0, lean = 0;
        if (u < 2.4) {
            if (action === 0) {
                left = Math.max(left, peak(.36, .16));
                lean = -.072 * peak(.45, .32);
                smile = .97 * peak(.6, .56);
                brow = peak(.5, .4) * .73;
            }
            if (action === 1) {
                nod = -.16 * Math.sin(12 * u) * peak(.53, .43);
                smile = .65 * peak(.55, .59);
                left = right = Math.max(blink, peak(.36, .08));
            }
            if (action === 2) {
                yaw = .185 * Math.sin(u * 12) * peak(.6, .45);
                brow = peak(.58, .45);
                lean = .076 * peak(1, .4);
            }
            if (action === 3) {
                smile = peak(.65, .66);
                nod = .072 * peak(.49, .47);
                lean = .115 * peak(.63, .53);
                brow = peak(.31, .29);
            }
        }
        let idle = reduced || drag || t - held < 3 ? 0 : Math.min(1, (t - held - 3) * .5);
        let a = turn + yaw + idle * (.087 * Math.sin(t * .85) + .038 * Math.sin(t * 1.39));
        let sw = canvas.clientWidth, sh = canvas.clientHeight;
        if (!sw || !sh)
            return;
        let dpr = Math.min(devicePixelRatio, 2, 2048 / Math.max(sw, sh), Math.sqrt(2200000 / (sw * sh))), w = Math.round(dpr * sw), h = Math.round(dpr * sh);
        if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w;
            canvas.height = h;
            gl.viewport(0, 0, w, h);
        }
        let tall = sw / sh < .8, scale = (1 - near) * (tall ? 2110 : 2230) + near * 1240;
        scale = Math.max(scale, (near > .6 ? 870 : 1200) * sh / sw);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.uniform4f(loc.framing, 2 * sh / sw / scale, 2 / scale, scale * .444, reduced ? 0 : 6 * Math.sin(2.4 * t));
        gl.uniform4f(loc.pose, a, .57 * turn - .075, pitch + nod + .016 * idle * Math.cos(t * 1.3), lean + .012 * idle * Math.sin(t * .86));
        gl.uniform4f(loc.expression, left, right, smile, brow);
        gl.uniform3fv(loc.warmth, [[1, .985, .99], [1.02, 1.01, 1.01], [1.055, .98, .933], [.865, .92, 1.08]][clockMode]);
        useFace(chosenDriver);
    }
    function react(i = clicks++ % 4) {
        action = i;
        emote = now();
        if (Math.abs(target) > .75) {
            target *= .27;
            tilt = 0;
        }
    }
    function reset() { tilt = 0; target = 0; held = now(); zoom = false; updateZoom(); }
    function updateZoom() { $('closer').setAttribute('aria-pressed', zoom); $('closer').title = zoom ? 'Zoom out' : 'Zoom in'; $('zoomLine').style.display = zoom ? 'none' : ''; }
    function focus() { zoom = !zoom; updateZoom(); }
    function toggle() {
        show = !show;
        menu.classList.toggle('showKart', !show);
        $('swap').textContent = show ? 'View kart' : 'View driver';
        stage.hidden = !show;
        if (show) {
            reset();
            wake();
            refreshRoom();
        }
        else
            showroom();
    }
    canvas.onpointerdown = e => { if (drag)
        return; canvas.setPointerCapture(e.pointerId); drag = { id: e.pointerId, x: e.clientX, y: e.clientY, a: turn, p: pitch, moved: false }; canvas.classList.add('held'); };
    canvas.onpointermove = e => {
        if (!drag || e.pointerId !== drag.id)
            return;
        let dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (Math.hypot(dx, dy) > 5)
            drag.moved = true;
        target = sat(drag.a + dx * 4.7 / Math.min(canvas.clientWidth, canvas.clientHeight), -1.59, 1.59);
        tilt = sat(drag.p - dy * 1.1 / canvas.clientHeight, -.21, .21);
    };
    function release(e) {
        if (!drag || e.pointerId !== drag.id)
            return;
        if (!drag.moved && e.type === 'pointerup')
            react();
        drag = null;
        held = now();
        canvas.classList.remove('held');
    }
    canvas.onpointerup = canvas.onpointercancel = canvas.onlostpointercapture = release;
    canvas.onkeydown = e => {
        let k = e.key;
        if (k === 'ArrowLeft' || k === 'ArrowRight') {
            e.preventDefault();
            target = sat(target + (k === 'ArrowLeft' ? -.24 : .24), -1.59, 1.59);
        }
        if (k === ' ') {
            e.preventDefault();
            react();
        }
        if (k === 'Home')
            reset();
        if (k === '+' || k === '-')
            focus();
    };
    canvas.onwheel = e => { e.preventDefault(); zoom = e.deltaY < 0; updateZoom(); };
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); initialized = false; menu.classList.remove('hasPilot'); });
    canvas.addEventListener('webglcontextrestored', () => init().catch(fallback));
    function fallback(e) { console.error(e); menu.classList.add('portraitOnly'); $('pilotHint').textContent = '3D view requires WebGL 2'; }
    function select(i, animate = true) {
        chosenDriver = i;
        menu.classList.toggle('inWhite', !!i);
        $('hud').classList.toggle('inWhite', !!i);
        $('pickRed').setAttribute('aria-pressed', String(i === 0));
        $('pickWhite').setAttribute('aria-pressed', String(i === 1));
        canvas.setAttribute('aria-label', 'Driver 27 in a ' + (i ? 'white' : 'red') + ' suit. Drag to turn, tap to react, or use arrow keys and space.');
        if (animate) {
            try {
                localStorage.rustezePilot = String(i);
            }
            catch { }
            if (!show)
                toggle();
            reset();
            react(3);
            wake();
        }
    }
    select(chosenDriver, false);
    init().catch(fallback);
    return { select, react, focus, reset, toggle, wake };
})();
// Boot after the garage controls and portrait view have been wired.
setTime(1);
info();
