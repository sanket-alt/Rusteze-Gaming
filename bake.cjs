// Offline diffuse visibility. Reuse the exact browser triangle builder without a GPU.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const THREE = require('./vendor/three.min.cjs');
const { MeshBVH } = require('./vendor/three-mesh-bvh.cjs');
const files=['circuit','geometry','materials','circuit-mesh','paddock','landscape'];
const source = files.map(f=>fs.readFileSync(path.join(__dirname,'src',f+'.js'),'utf8')).join('\n');
const xyz = [];
function capture(data,index) {
    if (index) for(let j=0;j<index.length;j+=3){
        const a=index[j]*12,b=index[j+1]*12,c=index[j+2]*12;
        // Exclude transparent impostors, paint, fences and grass.
        if([5,8,11].includes(data[a+11]) || Math.max(data[a+1],data[b+1],data[c+1])<.12)continue;
        for(const i of [a,b,c])xyz.push(data[i],data[i+1],data[i+2]);
    }
    return {};
}
vm.runInNewContext(source+'\nconst lamps=[];gpu=capture;track();sector();pits();sector();paddockDetails();sector();scenery();flush();',{capture});
const mesh = new THREE.BufferGeometry();
mesh.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
const bvh=new MeshBVH(mesh);
const width=512,height=1280;
const output=Buffer.alloc(width*height,255);
const occupied=new Uint8Array(output.length);
for(let i=0;i<xyz.length;i+=9){
    const x=Math.floor(((xyz[i]+20)/400+.5)*width);
    const y=Math.floor(((xyz[i+2]+16)/960+.5)*height);
    const reach=xyz[i+1]>2?19:6;
    for(let v=Math.max(0,y-reach);v<Math.min(height,y+reach);v++)
        if(x+reach>=0&&x-reach<width)occupied.fill(1,v*width+Math.max(0,x-reach),v*width+Math.min(width,x+reach+1));
}
const count=36;
const dirs=Array.from({length:count},(_,i)=>{
    const r=Math.sqrt((i+.5)/count),a=i*2.399963;
    return new THREE.Vector3(r*Math.sin(a),Math.sqrt(1-r*r),r*Math.cos(a));
});
let rays=0,hits=0;
const ray=new THREE.Ray();
for(let i=0;i<output.length;i++){
    if(!occupied[i])continue;
    ray.origin.set(((i%width+.5)/width-.5)*400-20,.065,((Math.floor(i/width)+.5)/height-.5)*960-16);
    let sum=0;
    for(const d of dirs){
        ray.direction.copy(d);
        const hit=bvh.raycastFirst(ray,THREE.DoubleSide,0,16);
        if(hit){sum+=1-hit.distance/16;hits++}
        rays++;
    }
    output[i]=Math.round(255*(1-Math.min(1,sum/count*1.48)));
}
if(!hits)throw Error('Empty lighting bake');
console.log({triangles:xyz.length/9,rays,hits});
fs.writeFileSync(path.join(__dirname,'assets/sky-access.bin'),output);
