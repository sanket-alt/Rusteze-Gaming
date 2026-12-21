'use strict';
const rgb = c => Array.isArray(c) ? c : [(c >> 16) / 255, (c >> 8 & 255) / 255, (c & 255) / 255];
const sub = (a, b) => a.map((v, i) => v - b[i]), cross = ([x, y, z], [a, b, c]) => [y * c - z * b, z * a - x * c, x * b - y * a], unit = a => a.map(v => v / (hypot(...a) || 1)), add = (a, b, t = 1) => a.map((v, i) => v + b[i] * t);

function gpu(data, index) {
    let vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    for (let i = 0; i < 4; i++) {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 48, i * 12);
    }
    if (index) {
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
    }
    return { vao, count: index ? index.length : data.length / 12, index: !!index };
}
let data = [], chunks = [], ground;
// Keep nearby objects together. Each static batch gets conservative world bounds.

function sector() {
    if (!data.length)
        return;
    let x0 = 1e5, y0 = x0, z0 = x0, x1 = -x0, y1 = x1, z1 = x1;
    const size = data.length / 72, verts = new Float32Array(size * 48), ix = new Uint16Array(size * 6);
    for (let q = 0; q < size; q++) {
        let off = q * 72, b = q * 4;
        ix.set([b, b + 1, b + 2, b, b + 2, b + 3], q * 6);
        for (let j = 0; j < 4; j++) {
            let i = off + (j === 3 ? 5 : j) * 12, x = data[i], y = data[i + 1], z = data[i + 2];
            x0 = min(x0, x);
            y0 = min(y0, y);
            z0 = min(z0, z);
            x1 = max(x1, x);
            y1 = max(y1, y);
            z1 = max(z1, z);
            for (let k = 0; k < 12; k++)
                verts[(b + j) * 12 + k] = data[i + k];
        }
    }
    let batch = gpu(verts, ix);
    batch.x = (x1 + x0) * .5;
    batch.y = (y1 + y0) * .5;
    batch.z = (z1 + z0) * .5;
    batch.radius = hypot(x1 - x0, y1 - y0, z1 - z0) * .5;
    chunks.push(batch);
    data = [];
}
// Padded frustum test for each sphere, including the off-axis garage camera.

function viewTest(eye, yaw, pitch, fx, fy, offX, offY) {
    let cy = cos(yaw), sy = sin(yaw), cp = cos(pitch), sp = sin(pitch);
    let a = (1 + abs(offX)) / fx, b = (1 + abs(offY)) / fy, rx = hypot(1, a), ry = hypot(1, b);
    return (x, y, z, r) => {
        x -= eye[0];
        y -= eye[1];
        z -= eye[2];
        let forward = x * sy - z * cy, d = forward * cp + y * sp;
        return d + r > .05 && abs(x * cy + z * sy) <= a * d + rx * r && abs(y * cp - forward * sp) <= b * d + ry * r;
    };
}

function flush() { sector(); }

function quad(a, b, c, d, color, kind = 0, uv = null, normal = null) {
    let k = rgb(color), m = normal || unit(cross(sub(b, a), sub(c, a)));
    if (m[1] < -.8 && kind !== 0)
        m = [0, 1, 0];
    let pts = [a, b, c, d];
    for (let j of [0, 1, 2, 0, 2, 3]) {
        let t = uv ? uv[j] : [0, 0];
        data.push(...pts[j], ...m, ...k, t[0], t[1], kind);
    }
    if (data.length > 960000)
        flush();
}

function box(x, y, z, a, b, d, col, kind = 0) {
    let l = x - a / 2, r = x + a / 2, t = y + b / 2, v = y - b / 2, f = z + d / 2, h = z - d / 2;
    quad([l, t, f], [r, t, f], [r, t, h], [l, t, h], col, kind);
    quad([l, v, f], [r, v, f], [r, t, f], [l, t, f], col, kind);
    quad([r, v, h], [l, v, h], [l, t, h], [r, t, h], col, kind);
    quad([r, v, f], [r, v, h], [r, t, h], [r, t, f], col, kind);
    quad([l, v, h], [l, v, f], [l, t, f], [l, t, h], col, kind);
    quad([l, v, h], [r, v, h], [r, v, f], [l, v, f], col, kind);
}

function pipe(a, b, r, color, sides = 6, r2 = r) {
    let q = unit(sub(b, a)), u = unit(cross(q, abs(q[1]) > .9 ? [1, 0, 0] : [0, 1, 0])), v = cross(q, u);
    let rim = i => add(u.map(x => x * cos(2 * PI * i / sides)), v, sin(2 * PI * i / sides));
    for (let i = 0; i < sides; i++) {
        let h = rim(i), k = rim(i + 1);
        quad(add(a, h, r), add(a, k, r), add(b, k, r2), add(b, h, r2), color);
    }
}

function ball(x, y, z, rx, ry, rz, c, n = 12, kind = 0) {
    let pt = (i, j) => [x + rx * sin(i * 2 * PI / n) * cos(j * PI / n), y + ry * sin(j * PI / n), z + rz * cos(i * 2 * PI / n) * cos(j * PI / n)];
    for (let j = -n / 2; j < n / 2; j++)
        for (let i = 0; i < n; i++)
            quad(pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1), c, kind);
}
const white = 0xf7f4ed, red = 0xda2523, black = 0x1e2229, metal = 0x9da5ad, paint = 0xf51820;

// Preserve the CAD palette while giving coated steel, bare metal and
// tyre rubber different optical responses. The model stores RGB per vertex.
function cadSurface(mesh,r,g,b) {
    const wheel=[1,2,3,4,6,7,8,9,15,16,17,18,20,21,22,23].includes(mesh);
    if (wheel && r<55 && g<58) return 17;
    if (r>220 && g<85) return 15;
    if (r>72 || (r===42 && g===50)) return 16;
    return 0;
}

function loadCAD() {
    let raw = Uint8Array.from(atob(modelData), c => c.charCodeAt(0)), v = new DataView(raw.buffer), o = 0;
    const distantVertices = [], distantIndices = [];
    for (let m = 0; m < 28; m++) {
        let count = v.getUint32(o, true), size = v.getUint32(o + 4, true);
        o += 8;
        let a = new Float32Array(count * 12);
        for (let j = 0; j < count; j++) {
            for (let k = 0; k < 3; k++) {
                a[j * 12 + k] = v.getInt16(o + 2 * k, true) / 20000;
                a[j * 12 + k + 3] = v.getInt8(o + count * 6 - j * 3 + k) / 126;
                a[j * 12 + k + 6] = raw[o + count * 9 - j * 3 + k] / 255;
            }
            const offset=o+count*9-j*3;
            a[j*12+11]=cadSurface(m,raw[offset],raw[offset+1],raw[offset+2]);
            o += 6;
        }
        o += 6 * count;
        const indices = new Uint16Array(raw.buffer, o, size);
        if (m >= 19 && m <= 23) {
            // The distant CAD parts share a local origin. Batch the chassis and
            // wheels in a single draw while keeping the other mesh IDs stable.
            const first = distantVertices.length / 12;
            if (first + count > 65535) throw Error('Distant kart index overflow');
            for (const value of a) distantVertices.push(value);
            for (const index of indices) distantIndices.push(first + index);
            if (m === 23) carModels[19] = gpu(distantVertices, new Uint16Array(distantIndices));
        } else {
            carModels[m] = gpu(a, indices);
        }
        o += size * 2;
    }
}
