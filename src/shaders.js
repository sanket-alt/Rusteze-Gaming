'use strict';
// Both passes must project to identical texels, including the far bowl.
const sunProjection = `vec2 projectShadow(vec3 p,vec2 slope){
 return (p.xz-p.y*slope-vec2(-20.,-16.))/vec2(400.,960.);
}`;
const vertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 P;
layout(location=1) in vec3 N;
layout(location=2) in vec3 C;
layout(location=3) in vec3 UV;
uniform vec3 eye,base,pivot,tint;
uniform vec4 cam,rot,cascade;
uniform vec2 lightSlope;
uniform bool fixedWorld;
uniform float breeze;
uniform vec2 proj;
uniform float roll,steering;
// Axle roll, pitch and ride displacement in loaded chassis coordinates.
uniform vec4 framePose;
uniform vec3 bodyPose;
uniform vec2 tyrePose;
uniform vec4 joints[24];
uniform vec2 offsetView;
out vec3 col,n,w,uv,objectPoint; flat out int material;
vec3 turn(vec3 v,vec2 a){return vec3(v.x*a.x-v.z*a.y,v.y,v.x*a.y+v.z*a.x);}
vec2 rotate2(vec2 v,float a){return mat2(cos(a),sin(a),-sin(a),cos(a))*v;}
vec3 part(vec3 v){v.yz=rotate2(v.yz,roll);return turn(v,rot.zw);}
vec3 torso(vec3 v){
 v.yz=rotate2(v.yz,-bodyPose.y);
 v.xy=rotate2(v.xy,bodyPose.x);
 return v;
}
void main(){
 objectPoint=P;uv=UV; material=int(UV.z+.5); col=C; if(material!=21 && C.r>.91&&C.g<.13&&C.b<.148)col=tint;
 if(UV.z==9.){gl_Position=vec4(P.xy,.99999,1.);vec2 q=(P.xy-offsetView)/proj;w=turn(vec3(q.x,q.y*cam.z+cam.w,q.y*cam.w-cam.z),cam.xy);n=N;return;}
 #ifndef CAST_KART
 if(fixedWorld){
   w=P;n=N;
   if(material==11){
     float gust=sin(.91*breeze+.071*P.z+.14*P.x);
     float rustle=sin(2.4*breeze+.68*P.x+.37*P.z+P.y);
     float flex=clamp(P.y*.018,0.,.18)+.03*smoothstep(.0,.35,P.y);
     w.xz+=vec2(.78,.36)*flex*(.70*gust+.26*rustle);
   }
   vec3 q=turn(w-eye,vec2(cam.x,-cam.y));
   float depth=-q.z*cam.z+q.y*cam.w;
   gl_Position=vec4(q.x*proj.x,(q.y*cam.z+q.z*cam.w)*proj.y,depth*1.000065-.12,depth);
   gl_Position.xy+=depth*offsetView;
   return;
 }
 #endif
 vec3 pt=P-pivot,norm=N;
 if(material==10){
   int j=int(UV.x+.5)*2;
   vec3 a=joints[j].xyz,b=joints[j+1].xyz;
   vec3 v=normalize(b-a),u=normalize(cross(v,abs(v.z)<.95?vec3(0.,0.,1.):vec3(1.,0.,0.)));
   vec3 k=cross(u,v);
   pt=mix(a,b,P.y)+u*P.x+k*P.z;
   norm=mat3(u,v,k)*norm;material=19;
 }
 if(steering!=0.){
   vec3 axis=normalize(vec3(-.112,.675,.731));float c=cos(steering),s=sin(steering);
   pt=pt*c+cross(axis,pt)*s+axis*dot(axis,pt)*(1.-c);
   norm=norm*c+cross(axis,norm)*s+axis*dot(axis,norm)*(1.-c);
 }
 vec3 local=part(pt),normal=part(norm);
 if(bodyPose.z!=0.){
   local.xy=rotate2(local.xy,bodyPose.z);
   normal.xy=rotate2(normal.xy,bodyPose.z);
 }
 local+=pivot;
 if(bodyPose.x!=0. || bodyPose.y!=0.){
   vec3 hip=vec3(-.05,.185,.075);
   local=hip+torso(local-hip);
   normal=torso(normal);
 }
 if(tyrePose.x>0.){
   // Keep the bottom of the rolling tyre on its own contact patch.
   float lower=clamp((pivot.y-local.y)/tyrePose.x,0.,1.);
   local.y+=lower*lower*tyrePose.y;
 }
 if(any(notEqual(framePose,vec4(0.)))){
   float f=clamp(.5-local.z/1.052,0.,1.);
   float bank=mix(framePose.y,framePose.x,f);
   local.xy=rotate2(local.xy,bank);
   local.yz=rotate2(local.yz,framePose.z);
   local.y+=framePose.w;
   normal.xy=rotate2(normal.xy,bank);
   normal.yz=rotate2(normal.yz,framePose.z);
 }
 w=turn(local,rot.xy)+base;n=turn(normal,rot.xy);
 #ifdef CAST_KART
 gl_Position=vec4((w.xz-lightSlope*w.y-cascade.xy)*(2.*cascade.z),.5-w.y,1.);
 return;
 #endif
 vec3 r=turn(w-eye,vec2(cam.x,-cam.y));float d=-r.z*cam.z+r.y*cam.w;
 if(material==14){
   r.x+=UV.x*2.68;
   r.y+=UV.y*cam.z*2.68;
   r.z+=UV.y*cam.w*2.68;
   d-=.42;
 }
 gl_Position=vec4(r.x*proj.x,(r.y*cam.z+r.z*cam.w)*proj.y,d*1.000065-.12,d);gl_Position.xy+=d*offsetView;
}`;
const fragment = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 col,n,w,uv,objectPoint; flat in int material;
out vec4 frag;
uniform vec3 eye,sun,horizon,zenith,direct,ambient;
uniform float breeze;
uniform vec2 viewport;
uniform float night,hasShade,detail,studio;
uniform vec4 cars[${gridSize}];
uniform int contactCount;
uniform sampler2D atlas,grain,wearMap;
uniform sampler2DShadow treeDepth,kartDepth;
uniform vec4 cascade;
float movingShade(vec3 pt,vec3 normal, out float influence){
 influence=0.;
 if(cascade.z==0. || pt.y>1.45)return 1.;
 vec2 q=(pt.xz-pt.y*sun.xz/sun.y-cascade.xy)*cascade.z;
 influence=1.-smoothstep(.38,.485,max(abs(q.x),abs(q.y)));
 if(influence<=0.)return 1.;
 vec2 uv=(q+.5)*cascade.w;
 float dz=.003+.005*(1.-abs(dot(normal,sun)));
 float z=.75-.5*pt.y-dz;
 vec2 d=.68/vec2(textureSize(kartDepth,0));
 if(cascade.w<.5)return mix(1.,texture(kartDepth,vec3(uv,z)),influence);
 float light=texture(kartDepth,vec3(uv+d,z)) + texture(kartDepth,vec3(uv-d,z))
            +texture(kartDepth,vec3(uv+vec2(-d.x,d.y),z))+texture(kartDepth,vec3(uv+vec2(d.x,-d.y),z));
 return mix(1.,light*.25,influence);
}
// Filtered environment for small curved surfaces. Horizon Fresnel and the
// solar glint follow the camera independently of the base pigment.
vec3 skyReflection(vec3 r) {
 float h=smoothstep(-.03,.09,r.y);
 vec3 sky=mix(horizon,zenith,smoothstep(.03,.85,r.y));
 vec3 ground=vec3(.24,.217,.194)*(.55+ambient);
 float line=texture(grain,vec2(r.x+r.z*.53,r.y*.1)).g;
 float ridge=smoothstep(.012,.035,abs(r.y-.042)-.064*(line-.5));
 return mix(ground,sky,h)*mix(.31,1.,ridge)*(1.-night*.64);
}
float fields(vec2 p){return texture(grain,p).g;}
float sq(float t){return t*t;}
vec3 finishColor(vec3 c){
 // Gentle highlight rolloff, softened blacks, subtle lens falloff.
 vec2 p=gl_FragCoord.xy/viewport-.5;
 c*=1.052-.38*dot(p,p)-.163*smoothstep(.27,.5,p.y);
 vec3 toe=vec3(.026,.032,.045);
 c=mix(c,1.11*c-.043,smoothstep(.035,.37,c));
 c+=toe*(1.-smoothstep(.03,.52,c));
 c=mix(c,vec3(dot(c,vec3(.26,.62,.12))),.115);
 vec3 excess=max(c-.765,0.);
 return vec3(.003,.003,.004)+min(c,vec3(.765))+excess/(1.+4.38*excess);
}
${sunProjection}
uniform sampler2D skyAccess;
${noise3D}
float visibility(vec3 pt){
 if(hasShade<.5||night>.5)return 1.;
 vec2 xy=projectShadow(pt,sun.xz/sun.y)+.5;
 if(any(greaterThan(abs(xy-.5),vec2(.498)))) return 1.;
 // Bilinear depth comparison. The bias is measured in world metres.
 float z=(56.-pt.y-.093)/60.;
 if(detail<.91||distance(eye,pt)>28.)return texture(treeDepth,vec3(xy,z));
 vec2 d=.49/vec2(textureSize(treeDepth,0));
 return .25*(texture(treeDepth,vec3(xy+d,z))+texture(treeDepth,vec3(xy-d,z))+
             texture(treeDepth,vec3(xy+vec2(-d.x,d.y),z))+texture(treeDepth,vec3(xy+vec2(d.x,-d.y),z)));
}
vec3 atmosphere(vec3 ray){
 float h=max(0.,ray.y),mu=clamp(dot(ray,sun),0.,1.);
 vec3 sky=mix(horizon,zenith,1.-exp(-h*4.12));
 vec2 q=ray.xz/(h+.085)*.079+vec2(.72,.21)+vec2(.00051,.00017)*breeze;
 float high=fields(q*vec2(.61,2.3)+.124);
 sky+=vec3(.115,.117,.131)*smoothstep(.52,.81,high)*smoothstep(.0,.29,h)*(1.-night);
 vec3 field=texture(grain,q).gba;
 float cloud=field.x*.56+fields(q*2.2+.51)*.27+fields(q*5.35)*.13+field.z*.04;
 if(detail>.82)cloud+=.066*snoise(vec3(q*28.,.5))+.029*snoise(vec3(q*71.,.27));
 float mass=smoothstep(.492,.648,cloud)*smoothstep(.018,.142,h);
 float edge=fields(q+sun.xz*.009)-field.x;
 float rim=smoothstep(.02,.32,-edge)*smoothstep(.4,.6,cloud);
 vec3 lit=mix(vec3(.99,.938,.87),vec3(.19,.223,.31),night);
 vec3 grey=mix(vec3(.59,.608,.661),vec3(.078,.096,.16),night);
 vec3 vapour=mix(lit,grey,smoothstep(.496,.825,cloud)*.77+.13*(1.-mu));
 vapour+=direct*rim*.42;
 float gold=(1.-smoothstep(.20,.54,sun.y))*(1.-night);
 vapour=mix(vapour,vapour*vec3(1.1,.83,.76)+vec3(.055,.008,.018),gold);
 vapour+=gold*vec3(.24,.098,.038)*pow(mu,5.)*(1.-smoothstep(.5,.72,cloud));
 sky=mix(sky,vapour,mass*.98);
 sky+=direct*.075*pow(mu,3.)*exp(-h*3.);
 float lowSun=1.-smoothstep(.18,.64,sun.y);
 sky+=direct*(.13*pow(mu,7.)+.31*pow(mu,64.)+.68*pow(mu,580.)+3.*smoothstep(.99988,.99999,mu))*(1.-.71*mass);
 sky+=lowSun*direct*vec3(.21,.092,.036)*pow(mu,16.)*(1.-.55*mass);
 sky*=1.-.12*lowSun*smoothstep(.125,.51,h);
 return sky;
}
void main(){
 int kind=material;
 if(kind==14){
   float u=dot(uv.xy,uv.xy);
   float halo=.28*exp(-u*7.5)+.53*exp(-u*108.);
   frag=vec4(col*halo*exp(-length(eye-w)*.006),1.);
   return;
 }
 if(kind==9){frag=vec4(finishColor(atmosphere(normalize(w))),1.);return;}
 vec3 v=eye-w;float dist=max(.01,length(v));v/=dist;
 if(kind==21){
   // Cool distant ridges, sunlit rock, and a brighter haze at valley level.
   float depth=col.r;
   float light=clamp(.45+col.g*.46+dot(-v,sun)*.14,0.,1.);
   float dust=.46+.28*depth+.18*(1.-smoothstep(.2,1.,uv.y));
   float glow=pow(max(0.,dot(-v,sun)),6.);
   vec3 ridge=mix(vec3(.19,.24,.233),vec3(.34,.38,.47),depth);
   ridge*=ambient+light*.53*direct;
   vec3 air=mix(horizon,zenith,.29-.16*glow);
   vec3 mountain=mix(ridge,air,dust)+direct*glow*.078;
   frag=vec4(finishColor(mountain),1.);
   return;
 }
 vec3 N=normalize(n),albedo=col;
 vec2 p=w.xz;
 float gloss=0.,ao=1.,reflection=0.;vec3 sheen=vec3(0.);
 if(kind==1||kind==5||kind==6||kind==11){
  vec4 t=texture(atlas,uv.xy);if(t.a<(kind==11?.32:.46))discard;
  albedo*=t.rgb;
 }
 float diffuse=max(0.,dot(N,sun));
 float influence;
 float shade=visibility(w+N*.042)*movingShade(w,N,influence);
 if(kind==2){
  // Aggregate at three scales plus longitudinal streaks and wear in the racing line.
  vec4 fine=texture(grain,p*.38);
  vec4 bed=texture(grain,p*.0625);
  vec4 bands=texture(grain,vec2(uv.x*.105,uv.y*.009));
  float grit=(fine.r-.5)*.155+(bed.r-.5)*.088+(bed.b-.5)*.042;
  float patchy=(bed.g-.5)*.10+(fields(p*.013)-.5)*.119;
  float turn=clamp(mix(col.r,col.g,fract(uv.y))*30.,-1.,1.);
  float track=uv.x-2.22*turn-.42*sin(uv.y*.037)-.35*(bands.g-.5);
  float rubber=exp(-sq((abs(track)-.77)*1.98))*(.019+(.044+.085*abs(turn))*bands.b);
  float dust=smoothstep(${(half-1.47).toFixed(2)},${(half+.05).toFixed(2)},abs(uv.x))*(.025+.049*bed.g);
  albedo=vec3(.392,.383,.379)+.96*grit+.92*patchy-rubber+dust+(bands.b-.5)*.026;
  albedo*=.79+.21*bed.a;
  float seam=abs(fract((uv.x+.06*bed.g)/3.58)-.5);
  albedo*=1.-.08*(1.-smoothstep(.001,.007+fwidth(seam),seam));
  float deposits=texture(wearMap,vec2(uv.x/${trackWidth.toFixed(1)}+.5,uv.y/2300.)).r;
  albedo-=.038*abs(turn)*exp(-.37*track*track);
  albedo*=1.-deposits*(.31+.21*bed.b);
  if(detail>.8 && dist<41.){
    vec2 slope=vec2(fine.r,texture(grain,p*.38+vec2(.006,.003)).r)-.5;
    N=normalize(N+vec3(slope.x,0.,slope.y)*.21*(1.-smoothstep(12.,41.,dist)));
    diffuse=max(0.,dot(N,sun));
  }
  float facing=max(0.,dot(reflect(-v,N),sun));
  reflection=(.052+.26*pow(facing,8.0))*(.53+.47*bed.b)*pow(1.-max(0.,v.y),2.);
  ao*=1.-.18*smoothstep(${(half-.65).toFixed(2)},${half.toFixed(2)},abs(uv.x));
 }else if(kind==3){
  vec4 g=texture(grain,p*.079);
  if(detail>.82)g.g+=.17*snoise(vec3(p*.118,.4));
  float dry=smoothstep(.33,.69,g.g*.48+fields(p*.012)*.52);
  float patches=smoothstep(.32,.68,fields(p*.025+vec2(.41,.2)));
  albedo=mix(mix(vec3(.244,.31,.137),vec3(.50,.488,.212),patches),vec3(.663,.476,.289),dry);
  albedo=mix(albedo,vec3(.646,.474,.337),smoothstep(.0,.97,uv.x)*.68);
  albedo*=.67+g.b*.39+g.r*.22+(texture(grain,p*.38).r-.5)*.22;
 }else if(kind==12){
  // Three galvanized corrugations. Gloss follows the profile of each rib.
  float phase=uv.y*18.84956;
  float slope=sin(phase);
  vec3 rib=normalize(N+vec3(0.,slope*.89,0.));
  diffuse=max(0.,dot(rib,sun));
  float seam=1.-smoothstep(.0,.012,abs(fract(uv.x/3.)-.5));
  albedo*=.66+.14*cos(phase)+.23*uv.y-.22*seam;
  gloss=.29*pow(max(0.,dot(rib,normalize(v+sun))),23.);
  ao=.65+.35*smoothstep(.01,.28,uv.y);
 }else if(kind==13){
  vec3 r=reflect(-v,N);
  vec3 glass=mix(horizon,zenith,smoothstep(-.12,.37,r.y));
  albedo=mix(albedo,glass,.23+.46*pow(1.-abs(dot(v,N)),3.));
  gloss=pow(max(0.,dot(r,sun)),40.);
 }else if(kind==7){
  // Moulded barrier panel, top bevel and recessed joins.
  vec2 a=vec2(fract(uv.x*.5),uv.y);
  float seam=min(a.x,1.-a.x);
  float joint=1.-smoothstep(.006,.019,seam);
  float groove=1.-smoothstep(.012,.026,abs(a.y-.16));
  vec3 weather=texture(grain,uv.xy*vec2(.051,.088)).rgb;
  float dirt=smoothstep(.04,.43,a.y);
  albedo*=.73+.21*dirt+.085*weather.g+(weather.b-.5)*.11+(weather.r-.5)*.064;
  albedo*=1.-joint*.52-.11*groove;
  albedo+=vec3(.052)*smoothstep(.91,.98,a.y)+.028*(1.-smoothstep(.002,.008,abs(a.x-.022)));
  ao*=.68+.32*smoothstep(.0,.24,a.y);
 }else if(kind==8){
  vec3 wear=texture(grain,p*.15).rgb;
  float abrasion=dist<28.?texture(grain,p*.92).r:wear.r;
  float loss=smoothstep(.65,.93,abrasion*.47+wear.b*.53);
  albedo=mix(albedo,vec3(.35,.34,.33),loss*.83);
  albedo*=.78+.21*wear.b+.18*(wear.r-.5);
 }else if(kind==11){
  // Vary light across a whole canopy instead of lighting flat cards.
  float backlight=pow(max(0.,dot(-v,sun)),4.);
  float crown=smoothstep(.3,9.,w.y);
  float mottling=texture(grain,p*.038+w.y*.014).g;
  float top=smoothstep(.16,.55,albedo.g);
  diffuse=.18+.27*sun.y+.31*top+.27*backlight;
  albedo*=mix(vec3(.82,.95,.78),vec3(1.10,1.16,.97),crown);
  albedo+=vec3(.145,.106,.024)*backlight*top;
  shade=.38+.62*shade;
  ao=(.60+.40*smoothstep(.0,1.85,w.y))*(.76+.45*mottling);
 }else if(kind>=15){
   vec3 R=reflect(-v,N);
   float edge=pow(1.-clamp(abs(dot(N,v)),0.,1.),4.);
   float glint=max(0.,dot(R,sun));
   vec3 env=skyReflection(R);
   ao=.68+.32*smoothstep(.015,.48,w.y);
   if(kind==17){
      float tread=1.-smoothstep(.4,.87,abs(N.y));
      vec2 strip=objectPoint.xy+objectPoint.z*vec2(.72,.48);
      float rubber=texture(grain,strip*vec2(3.2,.51)).r;
      albedo*=.76+.28*rubber+.048*tread;
      gloss=.145*pow(glint,9.);
      sheen=env*(.034+.11*edge);
   }else if(kind==19){
      float grainVal=texture(grain,objectPoint.xy*1.6).r;
      albedo*=.904+.12*grainVal;
      sheen=horizon*edge*.096;
      gloss=.042*pow(glint,9.);
   }else if(kind==18){
      albedo=vec3(.026,.032,.044);
      sheen=env*mix(vec3(.31,.51,.59),vec3(.84,.51,.24),edge);
      gloss=1.45*pow(glint,128.)+.22*pow(glint,12.);
   }else if(kind==16){
      sheen=env*(.28+.46*edge)*(.44+albedo);
      albedo*=.64;
      gloss=pow(glint,65.)*.9+.145*pow(glint,6.);
   }else{
      if(kind==20){
        vec3 D=objectPoint-vec3(-.05,.681,.065);
        float stripe=abs(D.x+.01*D.y);
        float width=.037+.021*D.y;
        float band=abs(stripe-width);
        if(band<.015)albedo=vec3(.029,.032,.048);
        if(band<.0038)albedo=vec3(1.,.62,.046);
        if(D.y<-.086&&D.y>-.099)albedo=vec3(.042,.044,.058);
      }
      sheen=env*(.082+.35*edge);
      gloss=.72*pow(glint,128.)+.117*pow(glint,12.);
   }
 }else if(kind==0){
  float spec=max(dot(N,normalize(sun+v)),.0);
  gloss=pow(spec,32.)*.27+pow(1.-abs(dot(N,v)),3.)*.047;
  if(dist<48.)albedo*=.972+.055*texture(grain,(p+vec2(.54,1.)*w.y)*.33).r;
  ao=.77+.23*smoothstep(.01,.46,w.y);
 }
 // Ray-traced sky visibility stored on the ground plane.
 float openness=w.y>=2.7 ? 1.:texture(skyAccess,(w.xz-vec2(-20.,-16.))/vec2(400.,960.)+.5).r;
 float occlusion=(1.-openness)*(1.-smoothstep(.04,2.7,w.y));
 ao*=1.-.50*occlusion;
 vec3 lighting=ambient*(.84+.16*N.y)+direct*(.045+diffuse*shade);
 if(kind==11)lighting=ambient*.89+direct*diffuse*shade;
 if(kind==5)lighting=ambient+direct*.19*shade;
 if(night>.5){
  float pool=pow(max(.0,.5+.5*cos(.17952*uv.y)),2.);
  lighting+=vec3(.66,.645,.59)*(.37+.63*max(0.,N.y))*(kind==2?.33+.67*pool:.59);
 }
 vec3 radiance=albedo*lighting*ao+direct*shade*(gloss+reflection)+sheen*(.47+.53*shade)*ao;
 if(studio>.5 && dist<5.0 && kind>=15){
    float key=max(0.,dot(N,normalize(v+vec3(.56,.76,.04))));
    radiance+=vec3(.34,.315,.29)*albedo*(.32+.68*key)+.10*sheen;
 }
 if(kind==4)radiance=col*(1.16+night*.55);
 if(kind==6){
   float soil=1.-smoothstep(.0,.25,w.y);
   float streak=fields((p+vec2(.0,w.y*.27))*.06);
   radiance=albedo*(.65+.31*shade-.23*soil+.085*(streak-.5)-.23*night);
  radiance*=mix(vec3(1.),vec3(1.06,.93,.84),1.-smoothstep(.2,.58,sun.y));
 }
 if(w.y<.065&&dist<42.&&kind!=5){
  float contact=0.;
  vec2 s=sun.xz/max(.21,sun.y);
  for(int i=0;i<contactCount;i++){
   vec2 d=p-cars[i].xy;if(dot(d,d)>15.)continue;
   vec2 f=cars[i].zw;
   vec2 a=vec2(dot(d,f),dot(d,vec2(-f.y,f.x)));

   vec2 delta=vec2(dot(s,f),dot(s,vec2(-f.y,f.x)))*(1.-night);
   vec2 axle=abs(a)-vec2(.625,.51);
   float tire=1.-smoothstep(.077,.215,length(axle));
   float belly=1.-smoothstep(.44,1.04,length(a*vec2(1.32,.91)));
   float closeShade=max(.67*tire+.17*belly,.46*belly);
   if(influence>=.999 || night>.5) {
      contact=max(contact,closeShade);
      continue;
   }
   float chassisShade=1.-smoothstep(.57,.83,length((a+.22*delta)*vec2(1.23,.87)));
   float head=1.-smoothstep(.12,.24,length(a+vec2(.05,-.06)+.697*delta));
   float body=1.-smoothstep(.19,.335,length(a+vec2(.05,-.1)+.437*delta));
   contact=max(contact,max(.67*tire+.17*belly,.46*belly+.39*max(chassisShade,max(body,head))*shade*(1.-influence)));
  }
  radiance*=1.-contact;
 }
 float facingSun=pow(max(0.,dot(-v,sun)),7.);
 float low=(1.-smoothstep(.19,.6,sun.y))*(1.-night);
 float valley=exp(-.09*max(0.,w.y));
 float density=.00081+.00124*facingSun+.0005*valley+low*.00065;
 float fog=1.-exp(-.0000058*dist*dist-density*dist);
 fog=mix(fog,1.,smoothstep(415.,571.,dist));
 vec3 haze=mix(horizon,zenith,.30-.21*facingSun);
 haze+=direct*(.032+.10*low)*facingSun*valley;
 vec3 color=mix(radiance,haze,fog);
 color+=.051*direct*pow(max(0.,dot(-v,sun)),8.);
 frag=vec4(finishColor(color),1.);
}
`;
