'use strict';
// The Planck plane is (world X, world Z). Forward is local -Y.
// All dynamics use SI units. CG, inertia, grip and gearing are tuneable estimates.
const kart = Object.freeze({
    mass:178, inertia:56, wb:1.052, front:.578, halfTrack:.635, cg:.265,
    radius:[.127,.127,.145,.145], ratios:[13.8,10.2,8.15,6.9,5.95,5.23],
    gravity:9.81, grip:1.36, aero:.398, brakeTorque:268, bias:.59
});
let world;
function createWorld() {
    if (world) {
        for (const c of cars) world.destroyBody(c.body);
        return;
    }
    world = new planck.World(planck.Vec2(0,0));
    const walls=world.createBody();
    for (const side of [-1,1]) {
        const points=road.map((p,i)=>{
            const d=edge(i,side);
            return planck.Vec2(p.x+p.n*d,p.z+p.m*d);
        });
        if(side===1)points.reverse();
        walls.createFixture(planck.Chain(points,true),{friction:.42,restitution:.11});
    }
    world.on('post-solve',(contact,impulse)=>{
        const intensity=clamp(impulse.normalImpulses[0]/1000,0,1);
        for(const f of [contact.getFixtureA(),contact.getFixtureB()]){
            const c=f.getBody().getUserData();
            if(c)c.impact=max(c.impact,intensity);
        }
    });
}
function addKart(c){
    const b=world.createDynamicBody({position:planck.Vec2(c.x,c.z),angle:c.h,
        userData:c,allowSleep:false,bullet:true});
    const hull=[[-.49,-.96],[.49,-.96],[.708,-.72],[.708,.68],
        [.50,.84],[-.50,.84],[-.708,.68],[-.708,-.72]].map(([x,y])=>planck.Vec2(x,y));
    b.createFixture(planck.Polygon(hull),{density:1,friction:.44,restitution:.15});
    b.setMassData({mass:kart.mass,center:planck.Vec2(),I:kart.inertia});
    c.body=b;
    c.wheels=Array.from({length:4},(_,i)=>({
        right:i%2?kart.halfTrack:-kart.halfTrack, forward:i<2?kart.front:kart.front-kart.wb,
        angle:0,spin:0,omega:0,load:0,slip:0
    }));
    resetMotion(c);
}
function resetMotion(c){
    c.body.setTransform(planck.Vec2(c.x,c.z),c.h);
    c.body.setLinearVelocity(planck.Vec2());
    c.body.setAngularVelocity(0);
    Object.assign(c,{ax:0,ay:0,reverseHold:0,gear:1,shift:0,shiftTime:-5,steerInput:0,
        slip:0,driveSlip:0,rpm:1700,leftPedal:0,rightPedal:0});
    resetBalance(c);
    for(const w of c.wheels)w.omega=w.angle=w.slip=0;
}
function readMotion(c){
    const b=c.body,p=b.getPosition(),vel=b.getLinearVelocity();
    c.x=p.x;c.z=p.y;c.h=wrap(b.getAngle());c.w=b.getAngularVelocity();
    c.u=vel.x*sin(c.h)-vel.y*cos(c.h);
    c.v=vel.x*cos(c.h)+vel.y*sin(c.h);
}

// Rear shaft torque. Soft clutch at launch, torque cut and rev matching on shifts.
function powertrain(c,dt,reverse){
    const axleSpeed=abs(c.wheels[2].omega);
    const old=c.gear;
    let rpm=axleSpeed*kart.ratios[old-1]*60/(2*PI);
    c.shift=max(0,c.shift-dt);
    if(!c.shift && !reverse && (c.slip<.24 || abs(c.u)<3)){
        if(rpm>10400 && old<6 && c.gas>.1 && c.slip<.20)c.gear++;
        else if(rpm<6200 && old>1)c.gear--;
    }
    if(old!==c.gear){
        c.shiftDir=Math.sign(c.gear-old);
        c.shiftTime=elapsed;c.shift=old<c.gear?.112:.085;
    }
    const ratio=kart.ratios[c.gear-1];
    rpm*=ratio/kart.ratios[old-1];
    const target=max(1700+3400*c.gas,min(11500,rpm));
    c.rpm=mix(c.rpm,target,1-exp(-dt*23));
    if(reverse)return -67*clamp((4.4+c.u)*1.2,0,1);
    if(c.shift)return 0;
    const torque=max(0,14.4*(1-.26*((max(4300,c.rpm)-8300)/4400)**2));
    const limiter=clamp((11200-c.rpm)/340,0,1);
    const drag=clamp((rpm-2500)/5200,0,1)*(1-c.gas)*2.1;
    return (c.gas*torque*limiter-drag)*ratio*.91;
}

function prepareTires(c,dt){
    moveDriver(c,dt);
    const heading=c.h-at(c.s).h, co=cos(heading), si=sin(heading);
    const tangent=Math.tan(c.steer);
    let dirt=0,kerb=0;
    for(let i=0;i<4;i++){
        const w=c.wheels[i],steered=i<2;
        w.angle=steered?Math.atan(kart.wb*tangent/(kart.wb-w.right*tangent)):0;
        w.co=cos(w.angle);w.si=sin(w.angle);
        // Inside front spindle moves down, twisting the frame diagonally.
        w.jack=steered?Math.sign(w.right)*setup.scrub*sin(setup.caster)*w.si:0;
        const along=c.u-c.w*w.right,across=c.v+c.w*w.forward;
        w.speed=along*w.co+across*w.si;
        w.sideSpeed=across*w.co-along*w.si;
        roadContact(c,w,w.forward*co-w.right*si,c.d+w.right*co+w.forward*si,dt);
        if(w.dirt)dirt++;
        if(w.kerb)kerb++;
    }
    c.off=dirt>=2;c.kerb=kerb>0;
    solveBalance(c,dt);
    for(let i=0;i<4;i++) {
        const w=c.wheels[i];
        const mu=w.dirt?.74:w.kerb?1.0:kart.grip*(i<2?.968:1.027);
        w.capacity=w.load*mu*clamp(1.0-.105*(w.load/435-1),.72,1.11);
        w.roll=(w.dirt?.15:w.kerb?.04:.016)*w.load*clamp(w.speed*2,-1,1);
        // Lateral deformation builds over a rolling distance. Fade at low
        // speed to avoid a stationary steering oscillation.
        const speed=abs(w.speed);
        const lag=exp(-dt*max(5,speed)/(i<2?.116:.143))*clamp(speed/5,0,1);
        w.relaxed=w.load>0?mix(-w.sideSpeed/max(2.7,speed),w.relaxed,lag):0;
    }
}

// Combined-slip tyre law. Peak force falls away into sliding friction.
// Two front wheels rotate independently, rear wheels share one angular velocity.
function applyTires(c,dt,driveTorque,brake){
    prepareTires(c,dt);
    const bias=c.i?kart.bias:playerBias;
    const torque=kart.brakeTorque*brake;
    const rearInertia=.21+.003*kart.ratios[c.gear-1]**2;
    const steps=abs(c.u)<6?6:3,h=dt/steps;
    let fx=0,fy=0,moment=0,slip=0,driveSlip=0;
    for(let j=0;j<steps;j++){
        let reaction=0;
        for(let i=0;i<4;i++){
            const w=c.wheels[i],r=kart.radius[i];
            const denom=max(2.7,abs(w.speed));
            const sx=(w.omega*r-w.speed)/denom, sy=w.relaxed;
            const a=sx*11.1,b=sy*(i<2?7.6:9.65),q=sqrt(a*a+b*b);
            const traction=w.capacity*(q<.0001?1.54:sin(1.54*Math.atan(q))/q);
            const longitudinal=traction*a, lateral=traction*b;
            const forceX=(longitudinal-w.roll)*w.co-lateral*w.si;
            const forceY=lateral*w.co+(longitudinal-w.roll)*w.si;
            fx+=forceX;fy+=forceY;moment+=forceY*w.forward-forceX*w.right;
            w.slip=sqrt(sx*sx+sy*sy);
            if(i>=2)driveSlip=max(driveSlip,max(0,sx));
            w.usage=w.load>0?traction*q/w.capacity:0;
            slip=max(slip,min(2,w.slip)*clamp(w.load/160,0,1));
            if(i<2){
                const free=w.omega-longitudinal*r*h/.047;
                w.omega=Math.sign(free)*max(0,abs(free)-torque*bias*.5*h/.047);
            }else reaction+=longitudinal*r;
        }
        const free=c.wheels[2].omega+(driveTorque-reaction)*h/rearInertia;
        const rear=Math.sign(free)*max(0,abs(free)-torque*(1-bias)*h/rearInertia);
        c.wheels[2].omega=c.wheels[3].omega=rear;
    }
    for(const w of c.wheels)w.spin+=dt*w.omega;
    fx=fx/steps-kart.aero*abs(c.u)*c.u;
    fy/=steps;moment/=steps;
    c.slip=mix(c.slip,slip*min(1,abs(c.u)*.27),.25);
    c.driveSlip=mix(c.driveSlip,driveSlip,.35);
    c.ax=mix(c.ax,fx/kart.mass,.16);
    c.ay=mix(c.ay,fy/kart.mass,.16);
    const s=sin(c.h),n=cos(c.h);
    c.body.applyForceToCenter(planck.Vec2(fx*s+fy*n,-fx*n+fy*s),true);
    c.body.applyTorque(moment,true);
}

