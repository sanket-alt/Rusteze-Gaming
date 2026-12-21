'use strict';
// Four vertical modes about the loaded ride height. Positive pitch raises
// the nose and positive roll raises the right side. No suspension links.
// The frame stiffness is the team's design target, not a measured rate.
const setup = Object.freeze({
    torsion: 620 * 180 / PI, torsionDamping: 124,
    frontRate: 80500, rearRate: 94000, tyreDamping: 1050,
    frontRollInertia: 8.6, rearRollInertia: 13.9, pitchInertia: 33,
    caster: 17 * PI / 180, scrub: .145, upperMass: 39, upperArm: .29
});
let playerBias = kart.bias;
function resetBalance(c) {
    Object.assign(c, {
        rise:0, riseRate:0, pitch:0, pitchRate:0,
        frontRoll:0, rearRoll:0, frontRate:0, rearRate:0,
        lean:0, leanRate:0, bow:0, bowRate:0, gaze:0, nod:0,
        bump:0, off:false, kerb:false, gas:0, brake:0
    });
    for (let i=0;i<4;i++) {
        const w=c.wheels[i], front=i<2;
        const load=kart.mass*kart.gravity*.5*(front ? 1-kart.front/kart.wb : kart.front/kart.wb);
        Object.assign(w,{rest:load,load,stiffness:front?setup.frontRate:setup.rearRate,
            roadY:0,jack:0,gap:0,relaxed:0,compression:0,spin:0,usage:0});
    }
}

// A braced torso lags the cornering force. The driver looks through the
// bend while the back and neck absorb brake dive and a gear change.
function moveDriver(c,dt) {
    const speed=clamp(abs(c.u)/5,0,1);
    const g=kart.gravity, lateral=c.ay/g, longitudinal=c.ax/g;
    const target=clamp(lateral*(.098+.007*(c.i%4))+.031*c.w*speed,-.195,.195);
    const forward=clamp(-longitudinal*.102,-.055,.137);
    c.leanRate+=(196*(target-c.lean)-23*c.leanRate)*dt;
    c.lean+=c.leanRate*dt;
    c.bowRate+=(256*(forward-c.bow)-25*c.bowRate)*dt;
    c.bow+=c.bowRate*dt;
    const look=clamp(.285*c.w+1.22*c.steer,-.53,.53)*speed;
    c.gaze+= (look-c.gaze)*(1-exp(-dt*10));
    c.nod+=(clamp(c.bow*.43-c.pitchRate*.016+(c.shift?.044:0),-.065,.099)-c.nod)*(1-exp(-dt*21));
}

// Sample the same strip as the mesh at each contact patch, including
// reversed travel. Filter the step at the kerb over a tyre footprint.
function roadContact(c,w,along,d,dt) {
    const s=c.s+along, side=Math.sign(d);
    const band=abs(d)-half;
    const kerb=band>0 && band<kerbWidth && hasKerb(at(floor(s)),side,floor(s));
    const dirt=band>0 && !kerb && !(side>0 && isApron(s));
    w.dirt=dirt; w.kerb=kerb;
    const verge=dirt ? -.008+.004*sin(5.8*s+3*d)+.002*sin(19*s-1.7*d) : 0;
    const height=kerb?.034:verge;
    const rate=1-exp(-dt*(29+abs(c.u)*3));
    w.roadY+=(height-w.roadY)*rate;
}

// Newton-Euler balance with two axle roll coordinates coupled by a torsion
// spring. Integrate short substeps to resolve stiff rubber and wheel lift.
// Tyres are unilateral contacts: an unloaded wheel cannot pull the road up.
function solveBalance(c,dt) {
    const weight=kart.mass*kart.gravity;
    const arm=setup.upperMass*setup.upperArm;
    const turnMoment=kart.mass*kart.cg*c.ay+arm*kart.gravity*sin(c.lean);
    const pitchMoment=kart.mass*kart.cg*c.ax-arm*kart.gravity*sin(c.bow);
    const h=dt/4;
    let peak=0;
    c.normalImpulse=0;
    for (let k=0;k<4;k++){
        const twist=setup.torsion*(c.frontRoll-c.rearRoll)+setup.torsionDamping*(c.frontRate-c.rearRate);
        let front=.405*turnMoment-twist, rear=.595*turnMoment+twist;
        let pitch=pitchMoment, vertical=-weight;
        for (let i=0;i<4;i++){
            const w=c.wheels[i];
            const roll=i<2?c.frontRoll:c.rearRoll, rate=i<2?c.frontRate:c.rearRate;
            const y=c.rise+c.pitch*w.forward+roll*w.right-w.jack;
            const v=c.riseRate+c.pitchRate*w.forward+rate*w.right;
            const squash=w.rest/w.stiffness+w.roadY-y;
            w.gap=max(0,-squash);
            w.compression=max(0,squash)-w.rest/w.stiffness;
            w.load=squash<=0?0:max(0,w.stiffness*squash-setup.tyreDamping*v);
            vertical+=w.load;
            pitch+=w.forward*w.load;
            if(i<2)front+=w.right*w.load;
            else rear+=w.right*w.load;
        }
        peak=max(peak,abs(vertical)/weight);
        c.normalImpulse+=(vertical+weight)*h;
        c.riseRate+=h*vertical/kart.mass;
        c.pitchRate+=h*pitch/setup.pitchInertia;
        c.frontRate+=h*front/setup.frontRollInertia;
        c.rearRate+=h*rear/setup.rearRollInertia;
        c.rise+=h*c.riseRate; c.pitch+=h*c.pitchRate;
        c.frontRoll+=h*c.frontRate; c.rearRoll+=h*c.rearRate;
    }
    c.bump=max(c.bump*exp(-dt*15),clamp(peak-.09,0,1));
}
