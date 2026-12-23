// Usage: node fix-driver-face.js yourfile.js   ->  writes yourfile.fixed.js
const fs = require('fs');
const file = process.argv[2];
if (!file) throw Error('Pass the path of the driver source file');
let src = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
function edit(re, fn) {
    if (!re.test(src)) throw Error('Not found: ' + re);
    src = src.replace(re, fn);
}
const after = (re, code) => edit(re, m => m + code);
const before = (re, code) => edit(re, m => code + m);

// One skin tone, taken from both cheeks of the photo, shared by face and neck
after(/bool second=alternate==1;/, `
 vec3 cheekTone=.5*(textureLod(faceTex,vec2(.67,.625),4.).rgb+textureLod(faceTex,vec2(.29,.625),4.).rgb);`);

// Side smear: pick front or side photo by which way the surface faces
after(/float weight=smoothstep\(85\.,244\.,z\);/, `
  if(piece==0&&!second){
    vec3 gn=normalize(cross(dFdx(local),dFdy(local)));
    weight=max(smoothstep(.38,.72,abs(gn.z))*smoothstep(60.,190.,z),smoothstep(200.,290.,z));
  }`);
before(/float beard=smoothstep\(741\.,848\.,y\);/, `if(piece==0&&!second){
    float seam=1.-abs(2.*weight-1.);
    base=mix(base,cheekTone,.7*seam*smoothstep(520.,600.,y)*(1.-smoothstep(760.,820.,y)));
   }
   `);
edit(/if\(!second\)base=mix\(base,skin,\.78\*smoothstep\(796\.,869\.,y\)\);/,
    () => 'if(!second)base=mix(base,cheekTone*vec3(.95,.92,.91),.85*smoothstep(770.,865.,y));');

// Neck: match the face, add jaw shadow, throat and side muscles
edit(/(piece==2\)\{\s*)base=skin;/, (m, a) => a + 'base=second?skin:cheekTone*vec3(.95,.92,.91);');
before(/\}else\{\s*if\(piece==1\)weight=0\.;/, `  if(!second){
      float front=smoothstep(0.,120.,z);
      darken*=1.-.28*front*(1.-smoothstep(775.,865.,y));
      float line=abs(x-mix(112.,28.,clamp((y-720.)/230.,0.,1.)));
      darken*=1.+front*(.10*exp(-line*line/280.)-.08*exp(-(line-34.)*(line-34.)/280.));
      darken*=1.+.09*exp(-x*x/350.-(y-865.)*(y-865.)/500.)*front;
    }
  `);

// Hair: strands instead of clay lumps, ragged hem
after(/base\*=\.87;/, `
    float ang=atan(local.x,local.z);
    float st=sin(ang*140.+sin(y*.045)*4.)*sin(ang*63.-y*.021+sin(ang*9.)*3.);
    base*=1.+.42*st*(1.-smoothstep(.6,1.6,fwidth(ang)*140.));`);
edit(/r = d \* 13 \+/, () => 'r = d * 7 +');
edit(/\+ d \* 16\);/, () => '+ d * 8);');
edit(/y \+= d \* 11 \+ down \* \(/, () => 'y += d * 6 + down * (9 * sin(a * 47) * sin(a * 29) + ');

const out = file.replace(/(\.js)?$/, '.fixed.js');
fs.writeFileSync(out, src);
console.log('Wrote ' + out);
