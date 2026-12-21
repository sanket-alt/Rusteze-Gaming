'use strict';
// World-space buckets keep the majority of the alpha-cut trees off the GPU
// when the camera is looking away. Leave the infield and marshal zones open.

function scenery() {
    const groves = new Map();
    for (let i = 0; i < 2450; i++) {
        let x = rnd() * 570 - 275, z = rnd() * 1100 - 560;
        if (i > 1510) {
            const row = i % 5;
            const column = floor((i - 1511) / 5);
            if (column < 95) {
                x = -218 + column * 4.8 + rnd() * 3;
                z = -448 - row * 8 - rnd() * 5;
            }
            else if (column < 145) {
                x = 148 + row * 8 + rnd() * 4;
                z = -245 + (column - 95) * 7.5 + rnd() * 3;
            }
            else {
                x = -144 - row * 6 + rnd() * 3;
                z = -220 + (column - 145) * 9 + rnd() * 4;
            }
        }
        if (x > -32 && x < 78 && z > -110 && z < 99)
            continue;
        if (i <= 1510 && z > -424 && z < 401 && x > -158 && x < 118 && i % 11)
            continue;
        if (z > 248 && abs(x) < 143 && i % 4)
            continue;
        let near = 1e8;
        for (let j = 0; j < L; j += 8) {
            const p = at(j);
            near = min(near, (x - p.x) ** 2 + (z - p.z) ** 2);
            if (near < 494)
                break;
        }
        if (near < 494)
            continue;
        const k = (i > 1510 ? rnd() < .84 : rnd() < .35) ? 2 : (i % 2 ? 1 : 3);
        const h = k === 2 ? 9 + rnd() * 8 : 4.1 + rnd() * 8.2, r = h * (k === 2 ? .294 : .471);
        const key = floor(x / 88) + 100 * floor(z / 88);
        if (!groves.has(key))
            groves.set(key, []);
        data = groves.get(key);
        const a = rnd() * PI;
        for (const v of [[r * cos(a), 0, r * sin(a)], [-r * sin(a), 0, r * cos(a)]])
            sign(sub([x, -.14, z], v), add([x, -.14, z], v), h, 'tree' + k, 11);
    }
    // Near the circuit, use branching limbs, bent trunks and individual
    // fronds. More distant plantations share the atlas silhouettes above.
    const zone=(x,z)=>{
        const key=floor(x/88)+100*floor(z/88);
        if(!groves.has(key))groves.set(key,[]);
        data=groves.get(key);
    };
    function clear(x,z,margin){
        if(x>-21 && x<32 && z>-110 && z<107)return false;
        for(let j=0;j<L;j+=4){
            const p=at(j);
            if((p.x-x)**2+(p.z-z)**2<(max(p.left,p.right)+margin)**2)return false;
        }
        return true;
    }
    seed=31047;
    for(const side of [-1,1]){
        for(let i=0;i<L;i+=5+floor(rnd()*7)){
            const cover=.45+.32*sin(i*.034+side)+.26*cos(i*.013);
            if(cover<.09 && !isApron(i))continue;
            const pit=isApron(i), gap=pit?(side===1?28:14):6+15*rnd();
            const [x,z]=pos(i,edge(i,side)+side*gap);
            if(!clear(x,z,4.8))continue;
            zone(x,z);
            if(pit && i%3 || rnd()<.31) coconut(x,z,8+rnd()*7);
            else shadeTree(x,z,5+rnd()*7);
        }
        for(let i=0;i<L;i+=3+floor(4*rnd())){
            const apron=isApron(i);
            const [x,z]=pos(i,edge(i,side)+side*(2.8+rnd()*7+(apron?12:0)));
            if(!clear(x,z,2.2))continue;
            zone(x,z);
            const h=.83+1.9*rnd(), r=h*(.68+.6*rnd());
            const tint=[0xc7d9ad,0xbab882,0xe1d599,0xe9f2ce][i%4];
            for(let j=0;j<3;j++){
                const a=j*PI/3+.37,x1=x+.6*j,z1=z+sin(i+j);
                plant(x1,z1,a,r,h*(.65+.55*rnd()),'brush',tint);
            }
        }
    }
    for (const batch of groves.values()) {
        data = batch;
        sector();
    }
    // Raised white marshal stations and a red timing pylon on the back section.
    for (const [s, side] of [[165, -1], [382, 1], [616, 1], [898, -1], [1110, 1], [1365, -1], [1614, 1], [1910, -1], [2113, 1]]) {
        let [x, z] = pos(s, edge(s, side) + side * 4);
        box(x, 1.35, z, 2.2, 2.7, 2.2, 0xd8d2be);
        box(x, 3.94, z, 3.12, .19, 3.12, 0x394a56);
        for (let u of [-1, 1])
            for (let v of [-1, 1])
                box(x + u, 3.33, z + v, .074, 1.33, .074, metal);
        person(x, 2.34, z);
        sector();
    }
    let [x, z] = pos(1125, edge(1125, -1) - 5);
    box(x, 6, z, 2.45, 12, 2.45, 0xb92a2b);
    for (let y of [1.42, 11.55])
        box(x, y, z, 2.57, 1.5, 2.57, white);
    sector();
}

// Lower foliage is built as overlapping fans, grouped with the local sector.
function plant(x,z,a,r,h,key,tint,y=-.06) {
    const dx=cos(a)*r,dz=sin(a)*r;
    quad([x-dx,y,z-dz],[x+dx,y,z+dz],[x+dx,y+h,z+dz],[x-dx,y+h,z-dz],
        tint,11,tiles[key],[0,1,0]);
}

function shadeTree(x,z,h){
    const fork=[x+.7*rnd()-.35,h*.32,z+.7*rnd()-.35];
    pipe([x,-.1,z],fork,h*.034,0x675343,6,h*.023);
    const tint=[0xd0deb4,0xcddba3,0xffedbc,0xe9f8d0][floor(rnd()*4)];
    const spin=rnd()*6.28;
    for(let j=0;j<5;j++){
        const a=spin+j*2.4,reach=h*(.15+.13*rnd());
        const u=x+cos(a)*reach, v=z+sin(a)*reach;
        const y=h*(.48+.22*rnd());
        pipe(fork,[u,y,v],.115,0x5c4935,4,.042);
        const r=h*(.205+.132*rnd());
        // Sample only the leafy top of the shared tree texture.
        const tile=tiles[j%2?'tree1':'tree3'];
        const uv=tile && tile.map(([s,t],i)=>[s,i<2?t-.132:t]);
        for(let k=0;k<2;k++){
            const theta=a+k*PI*.5;
            const dx=r*cos(theta),dz=r*sin(theta);
            const lo=y-r*.52,hi=y+r*1.34;
            quad([u-dx,lo,v-dz],[u+dx,lo,v+dz],[u+dx,hi,v+dz],[u-dx,hi,v-dz],
                tint,11,uv,[0,1,0]);
        }
    }
}

function coconut(x,z,h) {
    const angle=PI*2*rnd(), lean=h*(.06+.14*rnd());
    const stem=t=>[x+cos(angle)*lean*t*(2-t),h*t-.08,z+sin(angle)*lean*t*t];
    for(let i=0;i<5;i++)
        pipe(stem(i/5),stem((i+1)/5),.213-i*.018,0x846b4e,6,.195-i*.018);
    const crown=stem(1), uv=tiles.leaf;
    for(let j=0;j<16;j++){
        const a=angle+2.4*j, level=j/15, span=(2.35+rnd()*1.56)*(1-.35*level);
        const lift=1.78+.62*rnd(),tip=-2.6+5.2*level;
        const tint=j<3?0xc89e58:level<.55?0xa7bb89:0xedf4b5;
        function point(t,side){
            const width=.52*side;
            return [crown[0]+cos(a)*span*t-sin(a)*width,
                crown[1]+t*tip+lift*3*t*(1-t)+width*sin(a)*.42,
                crown[2]+sin(a)*span*t+cos(a)*width];
        }
        for(let k=0;k<4;k++){
            const l=k/4,r=(k+1)/4;
            const tex=(t,i)=>[mix(uv[0][0],uv[1][0],t),uv[i][1]];
            quad(point(l,-1),point(r,-1),point(r,1),point(l,1),tint,11,
                uv?[tex(l,0),tex(r,0),tex(r,2),tex(l,2)]:null);
        }
    }
}

// Three nested skylines. Keep them camera-relative so the distant hills
// have much less parallax than the trees and stay out of the shadow bake.
function foothills(){
    const ridge=(a,i)=>.048+.031*i+.021*sin(3*a+1.4*i)+.017*sin(7*a+i*5)
        +.012*cos(13*a+3*i)+.007*sin(26*a+i)+.004*cos(53*a+7*i)
        +.0025*sin(111*a+i)+.0016*cos(257*a+2*i);
    for(let layer=0;layer<3;layer++){
        const radius=770+layer*215;
        for(let i=0;i<960;i++){
            const a=i*PI/480, b=(i+1)*PI/480;
            const pt=(t,h)=>[radius*cos(t),radius*h,radius*sin(t)];
            const ha=ridge(a,layer),hb=ridge(b,layer);
            const shade=clamp(.5+(ha-hb)*66,.05,.95);
            quad(pt(a,-.034),pt(b,-.034),pt(b,hb),pt(a,ha),[layer*.5,shade,0],21,
                [[0,0],[0,0],[0,1],[0,1]]);
        }
    }
    const mesh=gpu(data);
    data=[];
    return mesh;
}
