// Usage: node upgrade-driver-face.js yourfile.js   ->  writes yourfile.realistic.js
const fs = require('fs');
const file = process.argv[2];
if (!file) throw Error('Pass the path of the driver source file');
let src = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');

function swap(from, to, until) {
    const a = src.indexOf(from);
    if (a < 0) throw Error('Not found: ' + from);
    let b = a + from.length;
    if (until) {
        const c = src.indexOf(until, a);
        if (c < 0) throw Error('Not found: ' + until);
        b = c + until.length;
    }
    src = src.slice(0, a) + to + src.slice(b);
}

// 1. Helper functions for the fragment shader
swap('out vec4 color;', `out vec4 color;
float hash(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 p){
 vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
float spot(vec2 d){return exp(-dot(d,d));}
float ggx(vec3 n,vec3 l,float rough){
 vec3 h=normalize(l+vec3(0.,0.,1.));
 float a=rough*rough,a2=a*a,nh=max(0.,dot(n,h));
 float d=nh*nh*(a2-1.)+1.;
 float fres=.028+.972*pow(1.-max(0.,h.z),5.);
 return a2/(d*d)*fres*.25*max(0.,dot(n,l));
}`);

// 2. Recover fine detail from the face photo (skipped where the white driver's glasses were)
swap('float beard=smoothstep(741.,848.,y);', `if(piece==0){
    vec3 detail=texture(faceTex,clamp(F,.001,.999)).rgb-texture(faceTex,clamp(F,.001,.999),2.).rgb;
    float keep=second?smoothstep(65.,105.,abs(y-480.)):1.;
    base+=detail*.45*weight*keep;
   }
   float beard=smoothstep(741.,848.,y);`);

// 3. New lighting model
swap(' float key=max(0.,dot(n', ` bool skinPart=piece<3;
 float face=piece==0?smoothstep(150.,260.,z):0.;
 float lips=face*spot(vec2(x/52.,(y-712.)/19.));
 // Pores and fine grain. Fades out when too small on screen, so it does not shimmer.
 float freq=skinPart?.19:piece==3?.11:.16;
 float fade=1.-smoothstep(.35,1.1,length(fwidth(local))*freq);
 vec3 q=local*freq;
 if(piece==3)q*=vec3(2.2,.22,2.2);
 float h0=noise(q);
 vec3 grad=vec3(noise(q+vec3(.35,0,0)),noise(q+vec3(0,.35,0)),noise(q+vec3(0,0,.35)))-h0;
 n=normalize(n-(grad-n*dot(grad,n))*(skinPart?.32:piece==3?.6:.2)*fade);

 vec3 albedo=pow(max(base,0.),vec3(2.2));
 if(skinPart){
  float blotch=noise(local*.035)-.5;
  albedo*=1.+vec3(.10,-.04,-.05)*blotch+(h0-.5)*.07*fade;
  float flush=face*(spot(vec2((x-125.)/55.,(y-590.)/52.))*.7+spot(vec2(x/38.,(y-612.)/34.)));
  albedo*=1.+vec3(.07,-.07,-.05)*flush;
 }

 // Contact shadows in the creases
 float ao=1.;
 ao-=.20*face*spot(vec2((x-70.)/42.,(y-462.)/30.));
 ao-=.28*face*spot(vec2(x/48.,(y-650.)/17.));
 ao-=.18*face*spot(vec2((x-58.)/22.,(y-625.)/42.));
 ao-=.22*face*spot(vec2(x/55.,(y-750.)/19.));
 if(skinPart)ao-=.12*smoothstep(150.,225.,x)*(1.-smoothstep(330.,430.,y));

 vec3 L=normalize(vec3(-.55,-.50,.68));
 float nl=dot(n,L);
 // Skin lets red light bleed further past the shadow edge
 vec3 wrap=skinPart?vec3(.42,.22,.14):vec3(.08);
 vec3 diff=clamp((nl+wrap)/(1.+wrap),0.,1.);
 vec3 keyLight=vec3(1.62,1.50,1.36)*diff;
 float up=clamp(.5-.5*n.y,0.,1.);
 vec3 ambient=mix(vec3(.20,.14,.11),vec3(.34,.38,.45),up);
 vec3 fillLight=vec3(.16,.19,.25)*max(0.,dot(n,normalize(vec3(.8,-.05,.45))));
 vec3 lit=albedo*(keyLight+ambient+fillLight)*ao*mix(1.,darken,.85);

 float oil=face*max(spot(vec2(x/45.,(y-590.)/70.)),spot(vec2(x/120.,(y-390.)/55.)));
 if(skinPart){
  float rough=mix(mix(.52,.36,oil),.26,lips);
  lit+=vec3(1.,.95,.90)*(ggx(n,L,rough)*.75+ggx(n,L,.22)*.12*(oil+lips))*ao;
 }else if(piece==3){
  vec3 H=normalize(L+vec3(0.,0.,1.));
  float th=dot(normalize(vec3(0.,1.,0.)-n*n.y),H)+(noise(q*1.7)-.5)*.35;
  lit+=(albedo*2.+.012)*pow(sqrt(max(0.,1.-th*th)),60.)*max(0.,nl);
 }else{
  lit+=vec3(ggx(n,L,.62))*.25;
 }

 float edge=pow(1.-clamp(n.z,0.,1.),3.);
 lit+=vec3(1.,.48,.20)*edge*smoothstep(0.,.7,-n.x-.49*n.y)*(piece==3?.22:.14);
 lit+=vec3(.20,.34,.62)*edge*max(0.,n.x)*.16;

 // Soft highlight roll-off, then back to screen colour space
 lit=mix(lit,.8+.2*(1.-exp(-(lit-.8)*5.)),step(.8,lit));
 color=vec4(pow(max(lit,0.),vec3(1./2.2))*warmth,1.);`, 'color=vec4(lit,1.);');

// 4. Sharper textures at grazing angles and higher render resolution
swap('ok();', `const af = gl.getExtension('EXT_texture_filter_anisotropic');
                if (af) gl.texParameterf(gl.TEXTURE_2D, af.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(af.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
                ok();`);
swap('1.85, 1320 / Math.max(sw, sh), Math.sqrt(1050000 / (sw * sh))', '2, 2048 / Math.max(sw, sh), Math.sqrt(2200000 / (sw * sh))');

const out = file.replace(/(\.js)?$/, '.realistic.js');
fs.writeFileSync(out, src);
console.log('Wrote ' + out);
