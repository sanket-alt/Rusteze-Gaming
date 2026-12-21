'use strict';
// Driver rig. Joint endpoints are in the kart's local coordinate system, in metres.
let rigMesh;

function createRig() {
    function bone(id, fn) {
        let k = data.length;
        fn();
        for (; k < data.length; k += 12) {
            data[k + 9] = id;
            data[k + 11] = 10;
        }
    }
    // Radial normals remove the faceted lighting on sleeves and trouser legs.
    // The same ring positions are used by the shadow and colour passes.
    function sleeve(start,end,r,color,t=r) {
        const first=data.length;
        pipe([0,start,0],[0,end,0],r,color,14,t);
        for(let k=first;k<data.length;k+=12) {
            const length=hypot(data[k],data[k+2])||1;
            const slope=(r-t)/max(.02,(end-start)*.33);
            const normal=unit([data[k]/length,slope,data[k+2]/length]);
            for(let n=0;n<3;n++)data[k+3+n]=normal[n];
        }
    }
    for (let i of [0, 6]) {
        bone(i, () => {
            sleeve(0, 1, .064, paint, .048);
            ball(0, 0, 0, .065, .24, .064, paint, 8);
            sleeve(.22, .34, .063, black, .061);
            sleeve(.35, .39, .061, 0xffbe18, .06);
            ball(0, .99, 0, .05, .21, .049, black, 8);
        });
        bone(i + 1, () => {
            sleeve(0, .76, .049, paint, .038);
            sleeve(.74, 1.06, .04, black, .036);
            sleeve(.78, .84, .041, 0xffbf20);
            sleeve(.14, .19, .049, white);
        });
        bone(i + 2, () => {
            ball(0, .6, 0, .046, .73, .047, 0x191c27, 10);
            sleeve(.36, .67, .047, paint);
            ball(.028, .47, 0, .024, .37, .029, black, 8);
            for (let j = 0; j < 3; j++)
                sleeve(.77 + j * .14, .82 + j * .14, .043, 0x4c5054);
        });
        bone(i + 3, () => {
            sleeve(0,.54,.086,paint,.077);
            sleeve(.54,.60,.077,paint,.079);
            sleeve(.60,1,.079,paint,.067);
            sleeve(.66, .94, .072, black, .069);
            ball(0, 1, 0, .068, .151, .068, black, 10);
        });
        bone(i + 4, () => {
            sleeve(0,.12,.066,paint,.059);
            sleeve(.12,.23,.059,paint,.062);
            sleeve(.23,.33,.062,paint,.057);
            sleeve(.33,.86,.057,paint,.043);
            sleeve(.72, .77, .049, 0xf9bf1e);
            sleeve(.85, 1, .048, black);
        });
        bone(i + 5, () => {
            sleeve(0, 1, .056, 0x171820, .047);
            ball(0, .01, 0, .056, .31, .058, black, 8);
            ball(0, .98, 0, .047, .23, .048, black, 8);
            sleeve(.62, .74, .052, paint);
        });
    }
    rigMesh = gpu(data);
    data = [];
}
const wheelHub = [-.051, .499, -.290], stickAxis = [-.38, .178, -.284], joints = new Float32Array(96);

function hinge(p, origin, a) {
    let [x, y, z] = sub(p, origin);
    return add(origin, [x, y * cos(a) - z * sin(a), z * cos(a) + y * sin(a)]);
}

function wheelGrip(s, a) {
    let axis = unit([-.112, .675, .731]), r = [s * .144, 0, s * .018];
    return add(add(wheelHub, r, cos(a)), cross(axis, r), sin(a));
}

function solveJoint(a, b, len, span, pole) {
    const d = sub(b, a), dist = max(.001, hypot(...d)), u = unit(d);
    const bend = unit(cross(cross(u, pole), u));
    const along = clamp((dist * dist + len * len - span * span) / (2 * dist), .01, len);
    return add(add(a, u, along), bend, sqrt(max(0, len * len - along * along)));
}
const ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

// Apply the same seat pivot as the vertex shader before solving the elbows.
// Wrists stay on the steering rim or lever as the shoulders move.
function seatPoint(c,x,y,z) {
    const dy=y-.185, dz=z-.075;
    const up=dy*cos(c.bow)+dz*sin(c.bow);
    return [-.05+(x+.05)*cos(c.lean)-up*sin(c.lean),
            .185+(x+.05)*sin(c.lean)+up*cos(c.lean),
            .075+dz*cos(c.bow)-dy*sin(c.bow)];
}

function posture(c, win = 0) {
    let a = -clamp(c.steer * 3.05, -1.04, 1.04), t = elapsed - c.shiftTime;
    let reach = ease(t / .128) * (1 - ease((t - .24) / .212)), stroke = c.shiftDir * .176 * ease((t - .11) / .073) * (1 - ease((t - .207) / .11));
    const raise = ease(win / .55), pump = sin(win * 7.2);
    const joint = (k, A, B) => { joints.set(A, k * 8); joints.set(B, k * 8 + 4); };
    const controls = [a, stroke];
    for (let s of [-1, 1]) {
        let i = s < 0 ? 0 : 6, foot = s < 0 ? -.134 : .11;
        let p = -(s < 0 ? c.leftPedal * .32 : c.rightPedal * .45);
        controls.push(p);
        let wrist = wheelGrip(s, a), shoulder = seatPoint(c,-.05 + s * .127, .451, .081);
        if (s < 0) {
            const knob = hinge([-.367, .468, -.234], stickAxis, stroke);
            wrist = wrist.map((v, j) => mix(v, knob[j], reach));
            wrist[1] += .047 * sin(PI * reach);
            if (raise)
                wrist = wrist.map((v, j) => mix(v, [-.362, .826 + .079 * pump, -.063 + .044 * cos(win * 7.2)][j], raise));
        }
        const elbow = solveJoint(shoulder, wrist, .261, .258, [s * .5, -1, .21]);
        const cuff = add(wrist, unit(sub(elbow, wrist)), .058);
        joint(i, shoulder, elbow);
        joint(i + 1, elbow, cuff);
        joint(i + 2, cuff, add(wrist, unit(sub(wrist, elbow)), .025));
        const toe = hinge([foot, .218, -.893], [foot, .118, -.884], p);
        const ankle = [foot, .130, -.757 + .125 * p], hip = [-.05 + s * .092, .176, .035];
        const knee = solveJoint(hip, ankle, .438, .438, [s * .177, 1, 0]);
        joint(i + 3, hip, knee);
        joint(i + 4, knee, ankle);
        joint(i + 5, ankle, toe);
    }
    return controls;
}

function drawRacer(c, base, firstPerson, win) {
    let [wheel, shifter, brake, gas] = posture(c, win), mech = c.i ? 24 : 10;
    gl.uniform1f(uni.steering, wheel);
    draw(carModels[mech + 0], base, c.h, wheelHub);
    gl.uniform1f(uni.steering, 0);
    draw(carModels[mech + 1], base, c.h, stickAxis, 0, shifter);
    draw(carModels[mech + 2], base, c.h, [-.134, .118, -.884], 0, brake);
    draw(carModels[mech + 3], base, c.h, [.11, .118, -.884], 0, gas);
    if (!c.i && chosenDriver === 1)
        gl.uniform3fv(uni.tint, [.98, .99, 1]);
    if (!firstPerson) {
        gl.uniform3f(uni.bodyPose,c.lean,c.bow,0);
        draw(helmets[0], base, c.h);
        // The neck stabilizes the head while the driver looks at the exit.
        gl.uniform3f(uni.bodyPose,c.lean,c.bow,-.54*c.lean);
        draw(helmets[1], base, c.h, [-.05, .68, .07], c.gaze + .23 * sin(win * 3), win ? .093 * sin(win * 7) : -c.nod);
        gl.uniform3f(uni.bodyPose,0,0,0);
    }
    gl.uniform4fv(uni.joints, joints);
    draw(rigMesh, base, c.h);
}

// Smooth ellipsoidal shells with continuous normals across the longitude seam.
function shell(x,y,z,rx,ry,rz,color,kind,sides=32) {
    const center=[x,y,z],radius=[rx,ry,rz],start=data.length;
    ball(x,y,z,rx,ry,rz,color,sides,kind);
    for(let j=start;j<data.length;j+=12){
        const v=unit(center.map((value,k)=>(data[j+k]-value)/(radius[k]*radius[k])));
        for(let k=0;k<3;k++)data[j+3+k]=v[k];
    }
}

function driver() {
    createRig();
    let suit = paint;
    shell(-.05,.332,.105,.163,.241,.13,suit,19,20);
    for (let s of [-1, 1])
        pipe([-.05 + s * .067, .505, .165], [-.05 + s * .075, .27, .228], .021, black, 6);
    pipe([-.05, .477, .098], [-.05, .62, .077], .089, black, 14);
    helmets.push(gpu(data));
    data = [];
    shell(-.05,.681,.065,.14,.154,.16,paint,20,36);
    shell(-.05,.688,.008,.143,.084,.138,0x101929,18);
    shell(-.05,.612,.008,.132,.056,.146,paint,20);
    for (const side of [-1,1]) {
        shell(-.05+side*.137,.69,.048,.012,.026,.026,0x93959a,16,12);
        shell(-.05+side*.147,.69,.048,.005,.013,.013,black,15,10);
        // Rear air vents and matching edge piping.
        for (let k=0;k<3;k++)
            shell(-.05+side*.068,.669+k*.011,.204,.019,.0036,.006,black,0,8);
    }
    box(-.05,.68,.224,.104,.032,.006,black);
    sign([-.098,.667,.228],[-.002,.667,.228],.026,'team',6);
    helmets.push(gpu(data));
    data = [];
    // At distance a compact driver silhouette replaces details smaller than a pixel.
    ball(-.05, .332, .105, .166, .244, .134, paint, 8);
    ball(-.05, .68, .061, .144, .153, .16, paint, 10);
    ball(-.05, .68, .005, .147, .085, .14, 0x111921, 8);
    for (let s of [-1, 1]) {
        pipe([-.05 + .13 * s, .46, .077], [-.05 + .21 * s, .35, -.09], .063, paint, 5);
        pipe([-.05 + .21 * s, .35, -.09], [-.05 + .14 * s, .5, -.29], .05, black, 5);
        pipe([-.05 + .09 * s, .18, .04], [.12 * s, .36, -.38], .083, paint, 5);
        pipe([.12 * s, .36, -.38], [.12 * s, .14, -.8], .064, black, 5);
    }
    pipe([-.05, .5, -.31], [-.05, .49, -.284], .14, black, 10);
    helmets.push(gpu(data));
    data = [];
    for (let j = 0; j < gridSize; j++) {
        box(0, .235, .799, .375, .269, .024, black);
        sign([-.178, .112, .813], [.178, .112, .813], .247, 'n' + j, 6);
        box(0, .375, .792, .285, .028, .02, 0x980a12);
        for (let s of [-1, 1]) {
            let x = .604 * s;
            box(x, .163, -.005, .026, .19, .55, paint);
            sign([x + .015 * s, .082, .14 * s], [x + .015 * s, .082, -.10 * s], .163, 'n' + j, 6);
        }
        plaque.push(gpu(data));
        data = [];
    }
    box(0, .38, .81, .274, .038, .018, 0xff3425, 4);
    wheelLamp = gpu(data);
    data = [];
}
