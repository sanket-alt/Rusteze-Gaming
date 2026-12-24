'use strict';
let cars = [], elapsed = 0, laps = 3, difficulty = 1, assisted = false, tractionControl = true, finishers = [];
const driverNames = ['Jai nandi', 'Verma', 'Das', 'Bisht', 'Vishwa', 'Paanav', 'Ayush', 'Vivek',
    'Aditya', 'Kavita', 'Tara', 'Mihika', 'Mohit', 'Anwesha', 'Simran'];
let names = ['You', ...driverNames.slice(0, gridSize - 1)];
const nums = [27, 14, 63, 5, 89, 31, 12, 77, 42, 21, 48, 9, 35, 16, 68];
const liveries = [0xf32124, 0x188eff, 0xfebe12, 0x0bca93, 0xfe5e15, 0xad69ff, 0xe0eaf8, 0xff4282,
    0x19d8e7, 0xf1ea49, 0x831ae4, 0x25b441, 0xe23855, 0x3840eb,
    0xfb9024];

function grid(n) {
    if (!Number.isInteger(n) || n < 0 || n >= gridSize)
        throw new RangeError('Invalid rival count');
    const shuffledNames = [...driverNames];
    for (let i = shuffledNames.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffledNames[i], shuffledNames[j]] = [shuffledNames[j], shuffledNames[i]];
    }
    names = ['You', ...shuffledNames.slice(0, gridSize - 1)];
    createWorld();
    cars = [];
    elapsed = 0;
    finishers = [];
    for (let i = 0; i <= n; i++) {
        const { s, d } = gridSlot(i === 0 ? n : i - 1), [x, z] = pos(s, d);
        cars.push({ i, x, z, startOffset: d, pass: 0, backing: 0, h: at(s).h, s, d, u: 0, v: 0, w: 0, steer: 0, rpm: 1700, gear: 1, shift: 0, shiftTime: -5, shiftDir: 0, leftPedal: 0, rightPedal: 0, gas: 0, brake: 0, lap: 0, start: 0, times: [], last: -99, impact: 0, stuck: 0, lane: d, off: false, slip: 0, help: 0, penalty: 0 });
        addKart(cars[i]);
    }
}

function recover(c) {
    let s = floor(c.s) - 1;
    for (let j = 0; j < 15 && cars.some(a => a !== c && abs(a.s - s) < 3); j++)
        s -= 3;
    [c.x, c.z] = pos(s);
    Object.assign(c, { h: at(s).h, s, d: 0, v: 0, w: 0, u: 0, steer: 0, stuck: 0, lane: 0, pass: 0, backing: 0, impact: 0 });
    resetMotion(c);
    if (!c.i)
        c.penalty += 2;
}

function locate(c) {
    let i = Math.round(c.s), iBest = i, m = 1e6;
    for (let j = i - 5; j <= i + 5; j++) {
        let a = at(j), r = (a.x - c.x) ** 2 + (a.z - c.z) ** 2;
        if (r < m) {
            m = r;
            iBest = j;
        }
    }
    let p = at(iBest), dx = c.x - p.x, dz = c.z - p.z;
    c.s = iBest + clamp(dx * p.m - dz * p.n, -.6, .6);
    c.d = dx * p.n + dz * p.m;
}

// Traffic distances are signed along the lap, even across the timing line.
function separation(a,b) {
    const diff=b.s-a.s;
    return abs(diff)<L*.5 ? diff : diff-Math.round(diff/L)*L;
}

function robot(c, dt) {
    const s=c.s, u=max(0,c.u), lead=clamp(3+u*.32,4,11);
    const pace=c.i===0?.869:[.73,.845,.938][difficulty]-(c.i%4)*.021;
    let speed=at(s+1).limit*pace;
    const line=clamp(-at(s+13).k*22+at(s+4).k*10,-1.4,1.4)+sin(c.i*9+s*.013)*.31;
    // Merge over the length of the straight, reserving space in grid
    // order before turning in. No crossing between columns off the line.
    const merge=clamp((s-65)/118,0,1);
    let lane=mix(c.startOffset,line,merge*merge*(3-2*merge));
    let ahead=null, gap=32, left=-3.45, right=3.45, rearClear=true;
    const launch=s<turns[1]+15;
    for(const b of cars){
        if(b===c)continue;
        const ds=separation(c,b);
        if(ds < -9 || ds>32)continue;
        const lat=b.d-c.d;
        if(ds<0 && abs(lat)<2.1)rearClear=false;
        // Leave room for a kart alongside and predict lateral overlap.
        if(abs(ds)<4.5 && abs(lat)>1.15 && !launch){
            if(lat>0)right=min(right,b.d-2.2);
            else left=max(left,b.d+2.2);
        }
        if(ds>0 && ds<gap && (launch || abs(lat)<2.1 || abs(b.d-lane)<1.95)){
            ahead=b;
            gap=ds;
        }
    }
    // Attempt passes on clear straights only. Hold the chosen line through
    // the manoeuvre instead of changing sides on every physics step.
    const blocked=ahead && ahead.u<1 && gap<11;
    if(!launch && ahead && !c.pass && (blocked ||
        (gap<16 && gap>5 && u-ahead.u>.8 && at(s+90).limit>24 && at(s+45).limit>24 && at(s).limit>24 && abs(c.d)<1.8))){
        const target=ahead.d>0?-2.95:2.95;
        if(cars.every(b=>b===c || abs(separation(c,b))>22 || (abs(b.d-target)>2.35 && b.pass!==target)))
            c.pass=target;
    }
    if(c.pass){
        const occupied=cars.some(b=>b!==c && abs(separation(c,b))<8 && abs(b.d-c.pass)>1.5);
        if(!occupied && !blocked && (!ahead || at(s+60).limit<24))c.pass=0;
        else lane=c.pass;
    }
    if(left<=right)lane=clamp(lane,left,right);
    if(ahead && (launch || abs(ahead.d-c.d)<2.22 || abs(ahead.d-lane)<2.1)){
        const closing=max(0,u-ahead.u);
        const space=3.25+.20*u+closing*closing/15;
        const follow=max(0,ahead.u+1.02*(gap-space));
        speed=min(speed,follow);
    }
    // Keep tyre load in reserve when running off the normal racing line.
    const bend=max(abs(at(s+5).k),abs(at(s+12).k));
    if(bend>.003 && abs(c.d)>1.75)
        speed=min(speed,sqrt(8.25*max(.59,1-bend*abs(c.d))/bend));
    const change=dt*(u>16?1.3:1.9);
    c.lane+=clamp(lane-c.lane,-change,change);
    let [x, z] = pos(s + lead, clamp(c.lane, -3.55, 3.55)), err = wrap(atan2(x - c.x, c.z - z) - c.h);
    let steer = atan2(2 * 1.052 * sin(err), lead) * 1.25 - .018 * c.w;
    if (abs(err) > 1)
        steer = Math.sign(err) * .4;
    speed *= clamp(1 - abs(err) * .23, .46, 1);
    if(c.i){
        // A blocked rival backs out locally. Never warp it into live traffic.
        c.stuck=!c.backing && u<.85 && (speed>1.3 || c.off) ? c.stuck+dt : 0;
        if(c.stuck>1.25 && rearClear && !c.backing){
            c.backing=1.15;
            c.stuck=0;
        }
        if(c.backing>0){
            c.backing=max(0,c.backing-dt);
            if(!rearClear)c.backing=0;
            else return [-Math.sign(err)*.42,0,1];
        }
        if(c.off)speed=min(speed,6);

    }
    const loaded=max(abs(c.ay)/11,abs(c.w*c.u)/12);
    const grip=clamp((.98-loaded)*3,0,1)*clamp(2.2-abs(c.v)*1.4,0,1);
    return [clamp(steer, -.47, .47), min(grip,clamp((speed-c.u)*.7,0,1)), clamp((c.u-speed)*.55,0,1)];
}

function brakeAssist(c) {
    const limit=at(c.s).limit;
    return limit<29 && c.u>limit ? clamp((c.u-limit)*.55,0,1) : 0;
}

function drive(c,input,dt) {
    if (c.remote) return;
    const ai=c.i!==0||c.finished;
    let [steer,gas,brake]=ai?robot(c,dt):input;
    c.help=0;
    if(!ai){
        const speed=abs(c.u);
        const travel=.49/(1+.019*speed*speed);
        const rate=abs(steer)<abs(c.steerInput)?9:4.6;
        c.steerInput+=clamp(steer-c.steerInput,-dt*rate,dt*rate);
        steer=c.steerInput*travel;
        if(tractionControl){
            const threshold=assisted ? .09 : .16;
            const strength=assisted ? 3.8 : 3.0;
            gas*=1-clamp((c.driveSlip-threshold)*strength,0,assisted ? .9 : .8);
        }
        if(assisted && c.u>1){
            const slowing=brakeAssist(c);
            c.help=slowing;
            brake=max(brake,slowing);
        }
    }
    c.steer=mix(c.steer,clamp(steer,-.49,.49),1-exp(-dt*(ai?18:23)));
    c.gas=gas;c.brake=brake;
    c.leftPedal=mix(c.leftPedal,brake,1-exp(-dt*24));
    c.rightPedal=mix(c.rightPedal,gas,1-exp(-dt*20));
    c.reverseHold=ai ? (c.backing>0 && c.u<.18 ? 1 : 0)
        : (brake>.3 && gas===0 && c.u<.18 ? c.reverseHold+dt : 0);
    const reverse=c.reverseHold>.45;
    const motor=powertrain(c,dt,reverse);
    applyTires(c,dt,motor,reverse?0:c.leftPedal);
    c.impact=max(0,c.impact-dt*2.5);
}

function step(dt,input) {
    elapsed+=dt;
    for(const c of cars)drive(c,input,dt);
    world.step(dt,8,3);
    for(const c of cars){
        if(c.remote)continue;
        readMotion(c);
        locate(c);
        if (c.finished)
            continue;
        if (c.s >= c.lap * L) {
            if (c.lap > 0) {
                c.times.push(elapsed - c.start);
                c.last = elapsed;
            }
            c.start = elapsed;
            c.lap++;
            if (c.lap > laps) {
                c.finished = elapsed + c.penalty;
                finishers.push(c);
            }
        }
    }
}

function order() { return cars.filter(car => !car.expired).sort((a, b) => a.finished && b.finished ? a.finished - b.finished : a.finished ? -1 : b.finished ? 1 : b.s - a.s); }
