'use strict';
let gl, program, uni = {}, scene, carModels = [], helmets = [], plaque = [], wheelLamp, lightRed, lightGreen, skyMesh, eyeYaw, camMode = 0, clockMode = 2, quality = 1;
// Maximum backing-store pixels before the adaptive timing controller.
const renderBudgets = [950000, 1650000, 4147200];
const lamps = [];
let glowMesh, hills;
let graphics = 1;
try {
    const saved = Number(localStorage.kariGraphics);
    if (Number.isInteger(saved) && saved >= 0 && saved < renderBudgets.length)
        graphics = saved;
}
catch { }

function initGL(canvas) {
    gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl)
        throw Error('WebGL 2 is required. Enable browser hardware acceleration.');
    program = gl.createProgram();
    for (let [t, s] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
        let a = gl.createShader(t);
        gl.shaderSource(a, s);
        gl.compileShader(a);
        if (!gl.getShaderParameter(a, gl.COMPILE_STATUS))
            throw Error(gl.getShaderInfoLog(a));
        gl.attachShader(program, a);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
        throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    for (let k of 'breeze studio fixedWorld wearMap cascade kartDepth framePose bodyPose tyrePose cam eye proj base pivot rot roll steering joints offsetView tint sun horizon zenith direct ambient night cars contactCount atlas grain viewport treeDepth hasShade detail skyAccess'.split(' '))
        uni[k] = gl.getUniformLocation(program, k);
    gl.uniform1i(uni.atlas, 0);
    gl.uniform1i(uni.grain, 1);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    textures();
    roadWear();
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    const mask=Uint8Array.from(atob(skyMaskBase64),c=>c.charCodeAt(0));
    gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,512,1280,0,gl.RED,gl.UNSIGNED_BYTE,mask);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.uniform1i(uni.skyAccess,3);
    gl.activeTexture(gl.TEXTURE0);
    loadCAD();
    driver();
    quad([-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0], white, 9);
    skyMesh = gpu(data);
    data = [];
    for (let j = 0; j < 2; j++) {
        for (let k of [-1, 1])
            ball(0, 4.94 + k * .186, .32, .153, .15, .076, j ? 0x36ff74 : 0xff2214, 10, 4);
        if (j)
            lightGreen = gpu(data);
        else
            lightRed = gpu(data);
        data = [];
    }
    track();
    sector();
    pits();
    sector();
    paddockDetails();
    sector();
    scenery();
    flush();
    scene = chunks;
    hills = foothills();
    for(const lamp of lamps){
        quad(lamp, lamp, lamp, lamp, 0xfff3ce, 14,
             [[-1,-1],[1,-1],[1,1],[-1,1]],[0,1,0]);
    }
    glowMesh = gpu(data);
    data = [];
    prepareSun();
    prepareKarts();
}
// Orthographic depth for static circuit geometry. Rebuild only on a sun change.
let shadeProgram, depthMap, shadeBuffer, bakedTime = -1, shadeSize, shadeLoc;

function prepareSun() {
    const vs = `#version 300 es
 layout(location=0) in vec3 position;
 layout(location=3) in vec3 tex;
 uniform vec2 shear;
 ${sunProjection}
 out vec3 tc;
 void main(){
  tc=tex;
  vec2 p=2.*projectShadow(position,shear);
  gl_Position=vec4(p,(26.-position.y)/30.,1.);
 }`;
    const fs = `#version 300 es
 precision highp float;
 in vec3 tc;
 uniform sampler2D sheet;
 void main(){
  if((tc.z==5.||tc.z==11.)&&texture(sheet,tc.xy).a<.46)discard;
 }`;
    shadeProgram = gl.createProgram();
    for (let [type, code] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
        let shader = gl.createShader(type);
        gl.shaderSource(shader, code);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
            throw Error(gl.getShaderInfoLog(shader));
        gl.attachShader(shadeProgram, shader);
    }
    gl.linkProgram(shadeProgram);
    if (!gl.getProgramParameter(shadeProgram, gl.LINK_STATUS))
        throw Error(gl.getProgramInfoLog(shadeProgram));
    shadeLoc = gl.getUniformLocation(shadeProgram, 'shear');
    shadeSize = min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE));
    gl.activeTexture(gl.TEXTURE2);
    depthMap = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, depthMap);
    const T = gl.TEXTURE_2D;
    gl.texStorage2D(T, 1, gl.DEPTH_COMPONENT16, shadeSize / 2, shadeSize);
    for (let [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]])
        gl.texParameteri(T, k, v);
    shadeBuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadeBuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, T, depthMap, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(uni.treeDepth, 2);
    gl.uniform1f(uni.hasShade, ok ? 1 : 0);
    if (!ok)
        shadeBuffer = null;
}

function bakeSun(sun, W, H) {
    if (!shadeBuffer || bakedTime === clockMode || clockMode === 3)
        return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadeBuffer);
    gl.viewport(0, 0, shadeSize / 2, shadeSize);
    gl.useProgram(shadeProgram);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.uniform2f(shadeLoc, sun[0] / sun[1], sun[2] / sun[1]);
    for (const m of scene) {
        if (m.y + m.radius < .12)
            continue;
        gl.bindVertexArray(m.vao);
        gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    gl.useProgram(program);
    bakedTime = clockMode;
}
const palettes = [
    [[-.59,.218,-.795],0xffceaa,0x60699a,[1.19,.842,.631],[.447,.461,.565]],
    [[.66,.61,-.438],0xffebce,0x316b9e,[1.066,.948,.775],[.402,.447,.51]],
    [[.445,.188,-.876],0xffc29b,0x695c7c,[1.52,.971,.56],[.446,.423,.495]],
    [[-.3,.55,.78],0x263450,0x05091a,[.13,.148,.213],[.168,.187,.253]]
];
let zero = [0, 0, 0], shadow = new Float32Array(gridSize * 4);

function draw(mesh, base = zero, h = 0, pivot = zero, angle = 0, roll = 0) {
    gl.uniform3fv(uni.base, base);
    gl.uniform3fv(uni.pivot, pivot);
    gl.uniform4f(uni.rot, cos(h), sin(h), cos(angle), sin(angle));
    gl.uniform1f(uni.roll, roll);
    gl.bindVertexArray(mesh.vao);
    if (mesh.index)
        gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
    else
        gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
}

function render(dt, count, lookBack, show = 0, win = 0) {
    const can = gl.canvas;
    const budget = show ? 1900000 : renderBudgets[graphics];
    const resolution = min(devicePixelRatio, 2, sqrt(budget / (innerWidth * innerHeight)));
    const dpr = resolution * (show ? 1 : quality);
    const W = max(1, floor(innerWidth * dpr)), H = max(1, floor(innerHeight * dpr));
    if (can.width !== W || can.height !== H) {
        can.width = W;
        can.height = H;
        gl.viewport(0, 0, W, H);
    }
    let p = cars[0], mode = lookBack ? 3 : camMode;
    eyeYaw = wrap(eyeYaw + wrap(p.h - eyeYaw) * (1 - exp(-dt * 11)));
    let yaw = (mode === 1 || mode === 4) ? p.h : eyeYaw, back = [3.84, .076, 6.4, 3.45, .30][mode], height = [1.62, .77, 3.46, 1.55, 1.21][mode], pitch = [-.16, -.088, -.338, -.21, -.608][mode];
    if (mode === 3)
        yaw = p.h + PI;
    let f = 1 / Math.tan((.91 + abs(p.u) * .005 + max(0, 1.34 - W / H) * .6) * .5);
    const shake = (p.off ? .005 : .0006) * min(1,abs(p.u)/9) + p.impact*.029;
    let eye = [p.x-sin(yaw)*back,height+shake*sin(elapsed*104),p.z+cos(yaw)*back];
    let ox = 0, oy = 0;
    if (mode === 1 || mode === 4) {
        const head=seatPoint(p,-.05,.77,.076);
        const bank=(p.frontRoll+p.rearRoll)*.5;
        const side=mode===1 ? head[0]-head[1]*bank : -.495;
        if (mode===1) {
            back=head[2]+p.pitch*head[1];
            eye[1]+=head[1]-.77;
        }
        eye[1]+=p.rise+side*bank-p.pitch*back;
        eye = [p.x - sin(yaw)*back + side*cos(yaw),eye[1],p.z + cos(yaw)*back + side*sin(yaw)];
        pitch+=p.pitch-(mode===1?.27*p.bow+.39*p.nod:0);
        yaw+=mode===4?.445:.19*p.gaze;
        f = 1 / Math.tan((mode === 4 ? 1.47 : 1.16) * .5 + max(0, 1 - W / H) * .36);
    }
    if (show === 2) {
        eye = [-4.3, 1.72, 17.4];
        yaw = .16;
        pitch = .073;
        f = 2.35;
    }
    else if (show || win) {
        let turn = show ? showAngle : PI + .61 * cos(win * .86), r = show ? max(3.21, (W / H < 1 ? 3.42 : 5.32) * H / W) : max(2.15, 2.22 * H / W);
        yaw = p.h + turn;
        pitch = show ? -.235 : -.108;
        f = show ? 2.79 : 2.97;
        eye = [p.x - r * sin(yaw), (show ? .40 : .55) - r * Math.tan(pitch), p.z + r * cos(yaw)];
        if (show) {
            if (W / H > 1)
                ox = .404;
            else
                oy = .37;
        }
        else
            oy = -.10;
    }
    gl.uniform2f(uni.offsetView, ox, oy);
    const visible = viewTest(eye, yaw, pitch, f * H / W, f, ox, oy);
    let [sun, horizon, zenith, direct, ambient] = palettes[clockMode];
    bakeSun(sun, W, H);
    castKarts(sun,p,W,H,show,win);
    gl.uniform2f(uni.viewport, W, H);
    gl.uniform1f(uni.detail, show ? 1 : graphics === 0 ? .54 : graphics === 1 ? min(.9,quality) : quality);
    gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
    gl.uniform3fv(uni.eye, eye);
    gl.uniform4f(uni.cam, cos(yaw), sin(yaw), cos(pitch), sin(pitch));
    gl.uniform2f(uni.proj, f * H / W, f);
    gl.uniform3fv(uni.sun, unit(sun));
    gl.uniform3fv(uni.horizon, rgb(horizon));
    gl.uniform3fv(uni.zenith, rgb(zenith));
    gl.uniform3fv(uni.direct, direct);
    gl.uniform3fv(uni.ambient, ambient);
    gl.uniform1f(uni.night, clockMode === 3 ? 1 : 0);
    // The road shader samples contact shadows to 42 m with a 4 m margin.
    let used = 0;
    for (const c of cars) {
        if (c.expired || (eye[0]-c.x)**2 + (eye[2]-c.z)**2 > 46*46 || !visible(c.x,.45,c.z,5))
            continue;
        shadow[used++] = c.x;
        shadow[used++] = c.z;
        shadow[used++] = cos(c.h);
        shadow[used++] = sin(c.h);
    }
    gl.uniform1i(uni.contactCount, used / 4);
    gl.uniform4fv(uni.cars, shadow);
    gl.uniform3fv(uni.tint, rgb(red));
    gl.uniform1f(uni.studio,show===1?1:0);
    gl.uniform1f(uni.breeze, elapsed);
    gl.uniform1i(uni.fixedWorld,1);
    // The circuit is static. Bind the identity transform just once per pass.
    gl.uniform3fv(uni.base, zero);
    gl.uniform3fv(uni.pivot, zero);
    gl.uniform4f(uni.rot, 1, 0, 1, 0);
    gl.uniform1f(uni.roll, 0);
    for (const m of scene)
        if ((eye[0]-m.x)**2+(eye[2]-m.z)**2 < (575+m.radius)**2 && visible(m.x, m.y, m.z, m.radius)) {
            gl.bindVertexArray(m.vao);
            gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0);
        }
    draw(ground);
    gl.uniform1i(uni.fixedWorld,0);
    if (show === 2) {
        finishScene(eye);
        return;
    }
    if (!show && !win && (count > 0 || elapsed < 2))
        for (let j = -2; j <= 2; j++)
            if (count <= 0 || j + 2 < Math.ceil((3.15 - count) * 1.67))
                draw(count > 0 ? lightRed : lightGreen, [j * .74, 0, 0]);
    drawField(p,mode,show,win,visible,Infinity);
    // Shade the sky last so the driver, karts and scenery reject hidden pixels.
    finishScene(eye);
}

function drawField(p,mode,show,win,visible,range) {
    for (let c of cars) {
        if (c.expired) continue;
        let distance = hypot(p.x - c.x, p.z - c.z);
        if (distance > range || c.i && visible && !visible(c.x, .47, c.z, 1.52))
            continue;
        let dist = distance / max(.6, quality);
        let idx = !visible ? (c.i?14:5) : c.i ? (dist < 5.8 ? 5 : dist < 22 ? 14 : 19) : (show || win || mode === 1 || mode === 4 || graphics === 2 && quality > .94 && mode !== 2 ? 0 : 5), base = [c.x, 0, c.z];
        gl.uniform4f(uni.framePose,c.frontRoll,c.rearRoll,c.pitch,c.rise+.052*c.pitch);
        gl.uniform3fv(uni.tint, rgb(liveries[c.i]));
        draw(carModels[idx], base, c.h);
        if (idx !== 19) {
            for (let i=0;i<4;i++) {
                const w=c.wheels[i], radius=kart.radius[i];
                base[1]=-w.jack;
                gl.uniform2f(uni.tyrePose,radius,w.compression);
                draw(carModels[idx+1+i],base,c.h,[w.right,radius,i<2?-.526:.526],w.angle,-w.spin);
            }
            base[1]=0;
            gl.uniform2f(uni.tyrePose,0,0);
        }
        draw(plaque[c.i], base, c.h);
        if (c.brake > .15)
            draw(wheelLamp, base, c.h);
        if (c.i && (dist > (graphics===2?15:9) || !visible)) {
            gl.uniform3f(uni.bodyPose,c.lean,c.bow,0);
            draw(helmets[2], base, c.h);
            gl.uniform3f(uni.bodyPose,0,0,0);
            continue;
        }
        drawRacer(c, base, !c.i && mode === 1 && !show && !win, c.i ? 0 : win);
    }
    gl.uniform4f(uni.framePose,0,0,0,0);
}

// Occlude lamp halos behind structures with the existing depth buffer.
// Additive blending needs one draw call and no full-screen bloom buffer.
function finishScene(eye) {
    draw(hills,[eye[0],0,eye[2]]);
    draw(skyMesh);
    if (clockMode !== 3) return;
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    draw(glowMesh);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
}
