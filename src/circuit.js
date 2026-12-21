'use strict';
const { sin, cos, atan2, abs, sqrt, hypot, min, max, PI, exp, floor } = Math, clamp = (x, a, b) => min(b, max(a, x)), wrap = a => atan2(sin(a), cos(a)), mix = (a, b, t) => a + (b - a) * t;
let seed = 12345;

function rnd() { seed = (Math.imul(1664525, seed) + 1013904223) >>> 0; return seed / 4294967296; }
// Reference coordinate system: 2048 x 1152. The timing stripe is station zero.
// Cubic spans follow the midpoint of the black stroke, not the outer kerb.
// Two numbers denote a straight. Six denote two controls and an endpoint.
const stripe = [1044,609];
const plan = [
    [511,697], [497,699,489,712,493,726], // 1
    [503,757], [509,774,496,790,479,790], // 2
    [401,787,329,780,265,762], [240,755,224,735,224,709], // 3
    [224,635], [224,595,280,587,290,627], // 4
    [295,649,315,661,337,654], // 5
    [599,572], [615,567,630,573,639,586], // 6
    [650,602,669,606,686,596], // 7
    [755,553], [796,528,840,507,895,495], // 8
    [1271,421], [1302,415,1324,414,1353,417], // 9
    [1499,431], [1522,434,1537,413,1530,394], // 10
    [1517,362], [1508,339,1528,317,1550,322], // 11
    [1608,335], [1635,341,1657,357,1671,380], // 12
    [1798,588], [1809,606,1813,624,1815,646], [1818,678],
    [1824,740,1771,790,1710,790], // 13
    [1495,790], [1412,790,1419,666,1499,672], // 14
    [1589,678], [1613,680,1627,676,1659,666],
    [1728,645,1731,549,1665,526], // 15
    [1642,518], [1630,514,1619,514,1606,516], stripe
];
const angleMap = Math.atan2(88,533);
const mapCos = cos(angleMap), mapSin = sin(angleMap);
// FIA circuit reference width. Kerbs and paved runoff sit outside the road.
const L = 2300, trackWidth = 11, half = trackWidth / 2, kerbWidth = .87;
const gridSize = 15;
function gridSlot(index) {
    return { s: -5 - index * 4.7, d: index % 2 ? 1.45 : -1.45 };
}
let drawingScale;
const road = buildRoad();
const at = i => road[((Math.round(i) % L) + L) % L];

function buildRoad() {
    const line = [{x:0,z:0,s:0}];
    let [u,v] = stripe;
    for (const span of plan) {
        const curve = span.length === 6;
        const [ex,ey] = span.slice(-2);
        const samples = curve ? 160 : 1;
        for (let j=1;j<=samples;j++){
            const t=j/samples, r=1-t;
            const component=(from,to,k)=>curve
                ? r*r*r*from + 3*t*r*r*span[k]+3*t*t*r*span[k+2]+t*t*t*to : to;
            const dx = component(u,ex,0)-stripe[0], dy=component(v,ey,1)-stripe[1];
            const x=-mapSin*dx-mapCos*dy, z=mapCos*dx-mapSin*dy;
            const prev=line.at(-1);
            line.push({x,z,s:prev.s+hypot(x-prev.x,z-prev.z)});
        }
        u=ex; v=ey;
    }
    const scale=drawingScale=L/line.at(-1).s;
    const points=[];
    for(let i=0,j=1;i<L;i++){
        const d=i/scale;
        while(line[j].s<d)j++;
        const a=line[j-1], b=line[j], t=(d-a.s)/(b.s-a.s);
        points.push({x:scale*mix(a.x,b.x,t),z:scale*mix(a.z,b.z,t)});
    }
    return points;
}

function planPoint(p) {
    return [mapCos*p.z-mapSin*p.x,-mapSin*p.z-mapCos*p.x];
}
const turnMarks = [[493,710],[501,777],[237,746],[253,601],[312,653],
  [613,571],[664,601],[818,518],[1310,416],[1527,419],[1525,328],[1659,364],
  [1791,753],[1436,731],[1712,594]];

const turns = turnMarks.map(([x,y])=>{
    let index=0, best=Infinity;
    road.forEach((p,i)=>{
        const [u,v]=planPoint(p);
        const d=(u-(x-stripe[0])*drawingScale)**2+(v-(y-stripe[1])*drawingScale)**2;
        if(d<best){index=i;best=d}
    });
    return index;
});
for (let i = 0; i < L; i++) {
    let a = at(i - 1), b = at(i + 1), h = atan2(b.x - a.x, a.z - b.z);
    Object.assign(at(i), { h, n: cos(h), m: sin(h) });
}
for (let i = 0; i < L; i++) {
    let p = at(i);
    p.k = wrap(at(i + 3).h - at(i - 3).h) / 6;
    p.limit = min(29, sqrt(10.6 / (abs(p.k) + .00015)));
}
for (let i = L * 2; i >= 0; i--)
    at(i).limit = min(at(i).limit, sqrt(at(i + 1).limit ** 2 + 13.5));

function pos(i, d = 0) { let a = at(floor(i)), b = at(floor(i) + 1), t = i - floor(i); return [mix(a.x + a.n * d, b.x + b.n * d, t), mix(a.z + a.m * d, b.z + b.m * d, t)]; }
const bounds = road.reduce((a, p) => ({
    left: min(a.left, p.x), right: max(a.right, p.x), near: min(a.near, p.z), far: max(a.far, p.z)
}), { left: 0, right: 0, near: 0, far: 0 });
// Vary the runoff by station. Each physics contact uses the same boundary
// as the generated mesh. Taper inward before tight inside radii.

function barrierOffset(i, side) {
    const s = ((i % L) + L) % L;
    const straight = Math.min(s, L - s);
    const open = clamp((straight - 100) / 48, 0, 1);
    const turn = at(i).k * side;
    const width = 9 + open * (5 + 2.5 * sin(s * .024) - clamp(turn * 150, -4, 4));
    return min(width, .89 / max(.001, turn));
}
for (let side of [-1, 1]) {
    let widths = road.map((_, i) => barrierOffset(i, side));
    for (let n = 0; n < 3; n++)
        widths = widths.map((w, i) => {
            let sum = 0;
            for (let j = -4; j <= 4; j++)
                sum += widths[(i + j + L) % L];
            return min(sum / 9, w + .23);
        });
    road.forEach((p, i) => { p[side > 0 ? 'right' : 'left'] = widths[i]; });
}

function edge(i, side) {
    const key = side > 0 ? 'right' : 'left', j = floor(i);
    return side * mix(at(j)[key], at(j + 1)[key], i - j);
}

function isApron(s){
    const i=((s%L)+L)%L;
    return i<104||i>=L-144;
}
function hasKerb(p,side,i){
    const bend=abs(p.k);
    return bend>.006 && side*p.k>0 || bend>.014 && abs(at(i-8).k)>bend;
}

// Grey service road on the supplied plan, closed in sprint sessions.
const servicePlan = [[1566,524],[1420,582],[1340,604],[1190,608],[741,680],
    [693,699],[650,722],[567,740],[504,774]];
