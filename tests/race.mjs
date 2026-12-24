// Run with node tests/race.mjs from any directory. No browser or dependencies.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';
import { createRequire } from 'node:module';
const planck=createRequire(import.meta.url)('../vendor/planck.min.js');

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const html = read('index.html');
assert.doesNotMatch(html + read('src/game.js') + read('src/hud.js'), /driver radio|talk to driver|KeyT\b|radio\(|id="reply"/i);
const scripts = Array.from(html.matchAll(/<script src="(.+?)"/g), m => m[1]);
for (const path of scripts) {
  assert(!path.includes('://'));
  new Script(read(path), { filename: path });
}
assert.ok(read('styles/game.css').length);
const core = ['circuit','dynamics','balance','simulation','geometry','racer'].map(name => read('src/'+name+'.js')).join('\n');
const run=new Function('assert','planck',core + `
assert.equal(L,2300);
assert.equal(gridSize,15);
assert.equal(trackWidth,11);
assert.equal(driverNames.length,15);
for (const ids of [nums,names,liveries]) {
 assert.equal(ids.length,15);
 assert.equal(new Set(ids).size,15);
}
assert.deepEqual(pos(L),pos(0));
assert.equal(turns.length,15);
assert(at(turns[0]).k<0 && at(turns[1]).k>0);
assert(turns.every((v,i)=>!i||v>turns[i-1]));
const deviations=turns.map((station,i)=>{
 const [x,y]=planPoint(at(station));
 const [u,v]=turnMarks[i];
 return hypot(stripe[0]+x/drawingScale-u,stripe[1]+y/drawingScale-v);
});
assert(max(...deviations)<12);
console.log('Maximum error at 15 hand-picked diagram landmarks in pixels',max(...deviations).toFixed(2));
assert.equal(assisted,false);
for (const size of [1,4,6,8,15]) {
 grid(size-1);
 assert.equal(cars.length,size);
 assert.equal(order().at(-1),cars[0]);
}
grid(2);
cars[2].expired = true;
assert(!order().includes(cars[2]));
grid(0);
const testCar=cars[0];
for (const side of [-1,1]) {
 const tyre={roadY:0};
 roadContact(testCar,tyre,0,side*5.49,1/120);
 assert(!tyre.dirt && !tyre.kerb);
}
let elapsed60;
for(let i=0;i<840;i++){
 step(1/120,[0,1,0]);
 if(testCar.u*3.6>=60&&!elapsed60)elapsed60=elapsed;
}
assert(elapsed60>2&&elapsed60<7);
const startSpeed=testCar.u*3.6, startS=testCar.s;
while(testCar.u>.1&&elapsed<12)step(1/120,[0,0,1]);
assert(testCar.u<.11&&testCar.s-startS>15&&testCar.s-startS<45);
console.log('0-60 km/h in seconds',elapsed60.toFixed(2),'braking from',startSpeed.toFixed(1),'km/h in metres',(testCar.s-startS).toFixed(2));
grid(0);
for(let i=0;i<420;i++)step(1/120,[i>350?.4:0,1,0]);
const w=cars[0].wheels;
assert(w[1].angle>w[0].angle);
assert(w[3].load<w[2].load);
assert.equal(w[2].omega,w[3].omega);
assert(cars[0].lean>0 && cars[0].frontRoll>0);
assert(w.every(t=>t.load>=0 && t.usage<=1.0001));
// In motion, integrate the tyre reactions over the same interval as gravity.
const before=cars[0].riseRate;
step(1/120,[.4,1,0]);
assert(abs(cars[0].normalImpulse-kart.mass*(kart.gravity/120+cars[0].riseRate-before))<1e-7);
grid(0);
const rig=cars[0];
for(let k=0;k<480;k++)prepareTires(rig,1/120);
assert(abs(rig.wheels.reduce((n,t)=>n+t.load,0)-kart.mass*kart.gravity)<.01);
assert(abs(rig.rise)<1e-8 && abs(rig.pitch)<1e-8);
for (const side of [-1,1]){
 resetMotion(rig);
 Object.assign(rig,{u:9,steer:.18*side,ay:12*side,ax:-3,w:1.2*side});
 for(let k=0;k<480;k++)prepareTires(rig,1/120);
 const inner=rig.wheels[side>0?3:2];
 console.log('Loaded turn',side, 'rear gap mm', (1000*inner.gap).toFixed(2), 'loads N',rig.wheels.map(t=>Math.round(t.load)));
 assert(inner.gap>0 && inner.capacity===0 && inner.load===0);
 assert(rig.lean*side>0 && rig.pitch<0);
 assert(abs(rig.wheels.reduce((n,t)=>n+t.load,0)-kart.mass*kart.gravity)<1);
}
recover(rig);
assert(rig.lean===0 && rig.pitch===0 && rig.wheels.every(t=>t.gap===0 && t.load>0));
grid(0);
const kerbCar=cars[0];
kerbCar.s=turns[0];
kerbCar.h=at(kerbCar.s).h;
kerbCar.d=-5.10;
kerbCar.u=16;
for(let k=0;k<120;k++)prepareTires(kerbCar,1/120);
assert(kerbCar.kerb && kerbCar.wheels[0].kerb && !kerbCar.wheels[1].kerb);
assert(abs(kerbCar.rise-.017)<.001 && abs(kerbCar.frontRoll+.034/1.27)<.001);
console.log('Left kerb roll in degrees', (kerbCar.frontRoll*180/PI).toFixed(2));
const trials=[];
for(const bias of [.5,.59,.70]){
    grid(0);
    playerBias=bias;
    const kartUnderTest=cars[0];
    for(let k=0;k<840;k++)step(1/120,[0,1,0]);
    const from=kartUnderTest.s;
    for(let k=0;k<71;k++)step(1/120,[0,0,1]);
    const axle=kartUnderTest.wheels;
    assert(kartUnderTest.pitch<0&&kartUnderTest.bow>0&&axle[0].load>axle[2].load);
    trials.push([axle[0].slip,axle[2].slip]);
    while(kartUnderTest.u>.1&&elapsed<13)step(1/120,[0,0,1]);
    assert(kartUnderTest.u<=.1);
    console.log('Front bias',bias,'braking distance m',(kartUnderTest.s-from).toFixed(2));
}
assert(trials[0][1]>trials[2][1] && trials[0][0]<trials[2][0]);
playerBias=kart.bias;
grid(0);
assisted=true;
const assistCar=cars[0];
const straight=Array.from({length:L},(_,s)=>s).find(s=>abs(at(s).k)<.001&&at(s).limit===29);
assert.notEqual(straight,undefined);
Object.assign(assistCar,{s:straight,h:at(straight).h,u:31,steerInput:.2});
drive(assistCar,[.2,.75,0],1/120);
assert.equal(assistCar.brake,0,'Assist must not cap straight-line speed');
assert.equal(assistCar.gas,.75,'Assist must not limit throttle');
const expectedSteer=mix(0,.2*(.49/(1+.019*31*31)),1-exp(-(1/120)*23));
assert(abs(assistCar.steer-expectedSteer)<1e-9,'Assist must not steer');
tractionControl=false;
assisted=false;
resetMotion(assistCar);
Object.assign(assistCar,{s:straight,h:at(straight).h,u:10,driveSlip:.35});
drive(assistCar,[0,.8,0],1/120);
assert.equal(assistCar.gas,.8,'Disabled traction control must preserve throttle');
tractionControl=true;
resetMotion(assistCar);
Object.assign(assistCar,{s:straight,h:at(straight).h,u:10,driveSlip:.35});
drive(assistCar,[0,.8,0],1/120);
const regularTcGas=assistCar.gas;
assert(regularTcGas<.8,'Traction control should reduce throttle during wheelspin');
assisted=true;
resetMotion(assistCar);
Object.assign(assistCar,{s:straight,h:at(straight).h,u:10,driveSlip:.35});
drive(assistCar,[0,.8,0],1/120);
assert(assistCar.gas<regularTcGas,'Driving Assist should increase traction-control intervention');
tractionControl=false;
resetMotion(assistCar);
Object.assign(assistCar,{s:straight,h:at(straight).h,u:10,driveSlip:.35});
drive(assistCar,[0,.8,0],1/120);
assert.equal(assistCar.gas,.8,'Traction control setting should remain independently switchable');
tractionControl=true;
resetMotion(assistCar);
Object.assign(assistCar,{s:turns[0],h:at(turns[0]).h,u:27,steerInput:.2,steer:0});
drive(assistCar,[.2,.75,0],1/120);
assert(assistCar.brake>0&&assistCar.help===assistCar.brake,'Assist should brake for a corner');
assert.equal(assistCar.gas,.75,'Corner braking must leave throttle unchanged');
const expectedCornerSteer=mix(0,.2*(.49/(1+.019*27*27)),1-exp(-(1/120)*23));
assert(abs(assistCar.steer-expectedCornerSteer)<1e-9,'Corner braking must leave steering unchanged');
resetMotion(assistCar);
Object.assign(assistCar,{s:turns[0],d:7.2,h:at(turns[0]).h,u:10});
prepareTires(assistCar,1/120);
assert(assistCar.off&&assistCar.wheels.every(w=>w.dirt),'Kart should register dirt off track');
assert(assistCar.wheels.every(w=>w.capacity/w.load>.7&&w.capacity/w.load<kart.grip),
    'Off-track grip should remain reduced but usable');
assisted=false;
grid(0);
let impact=false;
for(let i=0;i<120*16;i++){
 step(1/120,[0,1,0]);
 if(cars[0].impact>.1){impact=true;break}
}
assert(impact,'Unassisted kart should hit the barrier if driven straight through turn one');
assisted=true;
for (let i=0; i<L; ++i) {
 const a=at(i), b=at(i+1);
 const [lx,lz]=pos(i,-half), [rx,rz]=pos(i,half);
 assert(abs(hypot(lx-rx,lz-rz)-11)<1e-6);
 const distance=hypot(a.x-b.x,a.z-b.z);
 assert(distance>.97 && distance<1.03);
 assert(a.left>half+1 && a.right>half+1);
 assert(Number.isFinite(a.limit) && a.limit>0);
}
// Keep contact detection live. An AI-only collision is a real solver event,
 // not merely two dots crossing on the circuit map.
let collisions=0,launchHits=0;
world.on('begin-contact',contact=>{
 const a=contact.getFixtureA().getBody().getUserData();
 const b=contact.getFixtureB().getBody().getUserData();
 if(!a?.i || !b?.i)return;
 collisions++;
 if(elapsed<27)launchHits++;
});
assert(viewTest([0,1,0],0,0,1,1,0,0)(0,1,-300,1.52));
for (difficulty of [0,1,2]) {
 collisions=launchHits=0;
 grid(14);
 assert.equal(cars.length,15);
 assert.equal(names[0],'You');
 assert(names.slice(1).every(name=>driverNames.includes(name)));
 assert.equal(new Set(names).size,15);
 assert.equal(new Set(cars.map(c=>c.s)).size,15);
 for(const c of cars){
  const slot=gridSlot(c.i===0?14:c.i-1);
  assert.equal(c.s,slot.s);
  assert.equal(c.d,slot.d);
 }
 // This section checks a fully autonomous field; manual assist behavior is tested above.
 cars[0].i=gridSize;
 laps=1;
 let shifts=0,braking=false;
 for(let n=0;n<120*210 && finishers.length<15;n++){
  const player=cars[0], gear=player.gear;
  for (const c of cars){c.oldX=c.x;c.oldZ=c.z;}
  step(1/120,[0,1,0]);
  for(const c of cars)
   assert(hypot(c.x-c.oldX,c.z-c.oldZ)<.55,'Kart changed position discontinuously');
  if(player.gear!==gear)shifts++;
  if(player.leftPedal>.35)braking=true;
  if(n%120===0){
    posture(player);
    assert(joints.every(Number.isFinite));
    assert(cars.every(c=>Number.isFinite(c.s)&&abs(c.d)<=abs(edge(Math.round(c.s),Math.sign(c.d)))+.4));
  }
 }
 assert.equal(launchHits,0);
 assert(collisions<=3,'Excessive AI contact');
 console.log('AI contact events at launch / full lap',launchHits,collisions);
 assert.equal(finishers.length,15);
 assert.equal(new Set(finishers).size,15);
 assert(cars.every(c=>c.times.length===1));
 assert.equal(cars[0].penalty,0);
 assert(shifts>6 && braking);
 console.log('Full field finished at pace',difficulty,'in',elapsed.toFixed(2),'seconds of simulation');
}
grid(0);
let driverTest=cars[0];
recover(driverTest);
assert.equal(driverTest.penalty,2);
posture(driverTest,1.05);
assert(joints.every(Number.isFinite));
console.log('Lap closure, assistance, NPCs, driver rig, shifting and recovery passed.');
`);
run(assert,planck);
