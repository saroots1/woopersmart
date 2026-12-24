// GLSL for the shop. Almost everything is drawn with one material: baked light in, a little sheen on top.
const NOISE = /* glsl */`
float h11(float n){return fract(sin(n*127.1)*43758.5453);}
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+17.;a*=.5;}return s;}
`;
// The same noise as a tile, 32 units across, made in a worker. Written out in every material it cost each shader up to half a second to link.
const TILE = /* glsl */`
uniform sampler2D uNoise;
float h11(float n){return fract(sin(n*127.1)*43758.5453);}
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float fbm(vec2 p){return textureLod(uNoise,p*.03125,0.).r;}
float vn(vec2 p){return textureLod(uNoise,p*.03125,0.).g;}
`;
const PK = /* glsl */`vec3 pk(vec3 c){return c/(1.+.6*max(c.r,max(c.g,c.b)));} vec3 upk(vec3 c){return c/max(1.-.6*max(c.r,max(c.g,c.b)),.03);}
`;
const SKY = /* glsl */`
vec3 skyCol(vec3 d){
  float h=clamp(d.y+.035,0.,1.);
  vec3 c=mix(vec3(.93,.47,.30),vec3(.62,.32,.40),smoothstep(0.,.075,h));
  c=mix(c,vec3(.235,.205,.42),smoothstep(.045,.25,h));
  c=mix(c,vec3(.062,.085,.225),smoothstep(.24,.85,h));
  return mix(c,vec3(.27,.185,.33),smoothstep(.01,-.10,d.y));
}
`;
const COMMON = /* glsl */`
uniform sampler2D uLm, uLmB, uPrint; uniform samplerCube uEnvIn, uEnvOut;
uniform vec3 uSky, uFog; uniform float uLamp, uSign, uTime, uEnvOn, uDim, uMix, uOpen; uniform vec4 uSpot, uCar; uniform float uHaze;
varying vec3 vW, vL, vN, vCol; varying vec2 vLm, vUv; varying vec4 vLight, vFace; flat varying vec4 vMat;
${TILE}${PK}
vec3 irradiance(){ vec4 l = vLm.x < -.5 ? vLight : mix(texture2D(uLm, vLm), texture2D(uLmB, vLm), uMix); l*=l; return l.rgb*4.*uLamp + l.a*2.*uSky; }
float insideShop(){ return max(step(vW.z,-.02)*step(abs(vW.x),2.8)*step(vW.y,2.98), step(.01,uOpen)*step(vW.z,-.3)*step(abs(vW.x),9.)*step(.02,vW.y)*step(vW.y,9.4)); }
// the house lights go down around the glass case
float hush(){ vec3 d=vW-uSpot.xyz; float a=exp(-dot(d,d)*.95); return mix(1.,.07+1.15*a,uSpot.w); }
// headlights going by, somewhere behind you
vec3 passing(vec3 N){ float x=vW.x-uCar.x; return vec3(1.,.80,.56)*uCar.y*max(N.z,0.)*step(-.3,vW.z)*exp(-x*x*.11)*exp(-vW.y*.28); }
vec3 env(vec3 r,float rough){ float l=rough*6.; return upk(mix(textureLod(uEnvOut,r,l).rgb,textureLod(uEnvIn,r,l).rgb,insideShop()))*uEnvOn; }
vec3 fogged(vec3 c){ float d=distance(vW,cameraPosition); return mix(c,uFog,(1.-exp(-max(d-uHaze,0.)*.052))*(1.-.5*insideShop())); }
void faceBasis(vec3 N,out vec3 T,out vec3 B){ vec3 px=dFdx(vW),py=dFdy(vW); vec2 a=dFdx(vFace.xy),b=dFdy(vFace.xy); float dt=a.x*b.y-a.y*b.x; T=(px*b.y-py*a.y)*sign(dt); T=normalize(T+N*1e-5); B=cross(N,T); }
// rounds off the edges of boxes: returns the bent normal, and how close to an edge we are
vec3 rounded(vec3 N,float r,out float edge){ edge=0.; if(vFace.z<=0.) return N; vec3 T,B; faceBasis(N,T,B);
  vec2 q=vFace.zw-vFace.xy; float px=max(length(fwidth(vFace.xy)),1e-5); r=max(r,px*1.1);
  vec2 lo=smoothstep(vec2(r),vec2(0.),vFace.xy),hi=smoothstep(vec2(r),vec2(0.),q); vec2 d=hi-lo; edge=max(max(lo.x,lo.y),max(hi.x,hi.y))*clamp(.02/px,0.,1.);
  return normalize(N+(T*d.x+B*d.y)*.75); }
`;
export const VERT = /* glsl */`
attribute vec3 aCol; attribute vec2 aLm, aUv; attribute vec4 aLight, aLightB, aFace, aMat; uniform float uMix;
varying vec3 vW, vL, vN, vCol; varying vec2 vLm, vUv; varying vec4 vLight, vFace; flat varying vec4 vMat;
void main(){ vec3 p=position; vec4 w=modelMatrix*vec4(p,1.); vL=p; vW=w.xyz; vN=mat3(modelMatrix)*normal; vCol=aCol; vLm=aLm; vUv=aUv; vLight=mix(aLight,aLightB,uMix); vFace=aFace; vMat=aMat; gl_Position=projectionMatrix*viewMatrix*w; }
`;
// patterns: 0 paint 1 wood 2 glazed tile 3 grooved boards 4 roof tile 5 printed 6 lit (glows) 7 awning cloth 8 lit print 9 leaf 10 chrome/brass 11 plaster
export const SHOP = /* glsl */`
${COMMON}
void main(){
  vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N;
  vec3 V=normalize(cameraPosition-vW), alb=vCol; float rough=vMat.y, spec=1., edge; int m=int(vMat.x+.5);
  vec2 pc=abs(N.x)>.6?vL.zy:abs(N.y)>.6?vL.xz:vL.xy; float foot=max(length(dFdx(pc)),length(dFdy(pc)));
  vec3 emit=vec3(0.);
  vec3 G=N; N=rounded(N,.014,edge);
  if(m==1){ vec2 q=vFace.z>vFace.w?vFace.xy:vFace.yx; q+=vCol.r*7.+floor(vL.y*3.); float g=fbm(vec2(q.x*2.2,q.y*34.)), k=vn(vec2(q.x*.9,q.y*7.)); alb*=mix(.78,1.16,g)*mix(.9,1.08,k); rough+=.12*(g-.5); }
  else if(m==2){ float s=vMat.w; vec2 q=pc/s,id=floor(q),f=fract(q); vec2 fw=vec2(foot/s)+.004; vec2 e=smoothstep(vec2(.04)-fw,vec2(.04)+fw,f)*smoothstep(vec2(.04)-fw,vec2(.04)+fw,1.-f);
    float t=mix(e.x*e.y,.86,clamp(foot/s*2.2-.3,0.,1.)); float r=h21(id+3.); alb*=mix(vec3(.62,.6,.64),vec3(.9+.18*r),t); N=normalize(N+(vec3(h21(id),h21(id+9.),h21(id+5.))-.5)*.05*t); rough=mix(.85,rough,t); }
  else if(m==3){ float s=vMat.w; float q=pc.x/s,f=fract(q),fw=foot/s+.01; float t=smoothstep(.05-fw,.05+fw,f)*smoothstep(.05-fw,.05+fw,1.-f); t=mix(t,.9,clamp(foot/s*3.-.4,0.,1.)); alb*=mix(.5,.97+.06*h11(floor(q)),t); }
  else if(m==4){ vec2 q=vUv; float row=floor(q.y); q.x+=mod(row,2.)*.5; vec2 f=fract(q); float c=length(vec2(f.x-.5,(f.y-.62)*.8)); float t=smoothstep(.02,.35,f.y); alb*=mix(.55,1.08,t)*(.86+.28*h21(floor(q)+2.)); rough=.42; N=normalize(N+vec3((f.x-.5)*.5,.0,0.)); }
  else if(m==5||m==8||m==12){ vec4 t=texture2D(uPrint,vUv); if(t.a<.35) discard; alb=t.rgb/max(t.a,.01)*(m==8?vec3(1.):vCol); if(m==8){ emit=alb*vMat.z*uSign*(.86+.14*sin(vFace.x*3.)); alb*=.5; } spec=.5; }
  else if(m==6){ emit=vCol*vMat.z*mix(1.,uSign,step(.5,vMat.w))*mix(uLamp,1.,step(1.5,vMat.w)); alb*=.4; spec=0.; }
  else if(m==7){ float s=vMat.w; float q=vUv.x/s, fw=fwidth(q)*.75; float t=smoothstep(.5-fw,.5+fw,abs(fract(q*.5)-.5)*2.); alb=mix(vec3(.93,.86,.80),vCol,t); alb*=.93+.09*fbm(vL.xz*vec2(90.,20.)); alb*=.94+.1*vn(vL.xz*3.); }
  else if(m==9){ alb*=.8+.4*vn(vL.xy*22.+vL.z*9.); }
  else if(m==10){ alb*=.25; spec=9.; }
  else if(m==11){ alb*=.93+.12*fbm(pc*3.); rough=.9; }
  else { alb*=.955+.075*fbm(pc*vec2(5.,2.)); }
  vec3 E=irradiance(); if(m==12) E=mix(E,vec3(.99,.96,.92)*uLamp*1.02+uSky*.12,.84); // tickets are fresh paper, they always catch the light
  E+=vec3(.42,.37,.33)*uOpen*uLamp*insideShop()*clamp(1.-dot(E,vec3(.7)),0.,1.); // once the walls are open the dark corners get the room's light
  float hs=hush(); E*=(1.+.55*(N.y-G.y)+.22*edge)*hs; E+=passing(N); emit*=mix(1.,min(1.,hs+.10),step(.001,uSpot.w)*step(m==6&&vMat.w>2.5?1.:0.,.5));
  vec3 c=alb*E;
  float nv=clamp(dot(N,V),0.,1.), F=(.035+.75*pow(1.-nv,5.)*(1.-rough*.8))*spec; float occ=clamp(dot(E,vec3(.6)),0.05,1.);
  vec3 sp=env(reflect(-V,N),rough)*F*occ; if(m==10) sp*=vCol*2.4;
  c+=sp+emit;
  c=fogged(c)*uDim;
  gl_FragColor=vec4(pk(c),-(viewMatrix*vec4(vW,1.)).z);
}
`;
// Stock: boxes, die-cut standees, the card. aMat.x: 0 front 1 side 2 back 3 spine 4 card front 5 cut edge
export const STOCK = /* glsl */`
${COMMON}
uniform sampler2D map, uSpine; uniform float uHand, uHover, uReady, uSweep; uniform vec4 uSticker, uTagUv; uniform vec3 uPal, uUnWB;
vec3 studio(vec3 N){ // soft light for whatever is in your hand
  vec3 r=normalize(cameraPosition-vW), x=normalize(cross(vec3(0,1,0),r)), u=cross(r,x);
  float k=max(dot(N,normalize(r*.75+u*.75-x*.6)),0.), f=max(dot(N,normalize(r*.7+x*.8)),0.), t=max(dot(N,u),0.);
  return (vec3(1.03,.98,.92)*k*.86+vec3(.44,.45,.52)*f*.42+vec3(.265,.255,.27)+vec3(.2)*t)*uUnWB; }
void main(){
  vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N; vec3 V=normalize(cameraPosition-vW), G=N; float edge; int m=int(vMat.x+.5);
  N=rounded(N,.007,edge);
  vec3 alb; float rough=.2, spec=1.35, foil=0.; vec3 add=vec3(0.);
  if(m==0){ alb=texture2D(map,vUv).rgb; }
  else if(m==1){ vec3 s=textureLod(map,vUv,6.5).rgb; alb=mix(vCol,s,.5); alb*=.93; }
  else if(m==3){ alb=texture2D(uSpine,vUv).rgb; }
  else if(m==2){ alb=mix(vCol,uPal,.25)*.92; vec2 q=vFace.xy-vec2(vFace.z-.17,.05); vec2 sz=vec2(.13,.065); if(vMat.w>.5){ vec2 u=q/sz; if(u.x>0.&&u.y>0.&&u.x<1.&&u.y<1.){ vec4 t=texture2D(uPrint,mix(uTagUv.xy,uTagUv.zw,u)); if(t.a>.4) alb=t.rgb; }
      vec2 w=(vFace.xy-vec2(.045))/vec2(.09); if(w.x>0.&&w.y>0.&&w.x<1.&&w.y<1.){ vec4 t=texture2D(uPrint,mix(uSticker.xy,uSticker.zw,w)); alb=mix(alb,t.rgb/max(t.a,.01),t.a);} } }
  else if(m==5){ alb=vec3(.92,.9,.88); rough=.6; }
  else if(m==9){ alb=vec3(.92,.9,.88); rough=.6; vec2 q=vec2(-vL.x,vL.y), k=(q-vec2(0.,.035))/.17+.5, u=(q+vec2(0.,.095))/vec2(.17,.085)+.5;
    if(k.x>0.&&k.y>0.&&k.x<1.&&k.y<1.){ vec4 t=texture2D(uPrint,mix(uSticker.xy,uSticker.zw,k)); alb=mix(alb,t.rgb/max(t.a,.01),t.a); }
    if(u.x>0.&&u.y>0.&&u.x<1.&&u.y<1.){ vec4 t=texture2D(uPrint,mix(uTagUv.xy,uTagUv.zw,u)); if(t.a>.4) alb=t.rgb; } }
  else if(m==7||m==6){ vec4 t=texture2D(map,vUv); if(t.a<.5) discard; alb=vec3(.9); if(m==6){ vec2 b=min(vFace.xy,vFace.zw-vFace.xy); alb=mix(vec3(.93,.91,.88),vCol*(.85+.3*vn(vFace.xy*30.)),step(.02,min(b.x,b.y))); vec2 w=(vFace.xy-vFace.zw*.5)/vec2(vFace.z*.5)+.5; if(w.x>0.&&w.y>0.&&w.x<1.&&w.y<1.){ vec4 k=texture2D(uPrint,mix(uSticker.xy,uSticker.zw,w)); alb=mix(alb,k.rgb/max(k.a,.01),k.a);} } }
  else { vec4 t=texture2D(map,vUv); float a=smoothstep(.55,.95,t.a); alb=mix(vec3(.94,.925,.91),t.rgb,a); if(m==4){ if(t.a<.5) discard; alb=t.rgb/max(t.a,.001); foil=1.; } rough=.32; spec=1.; }
  alb=mix(uPal,alb,uReady);
  if(m<4) { float w=fbm(vL.xy*9.+vL.z*7.); N=normalize(N+(vec3(w,fbm(vL.yx*8.+3.),w)-.47)*.07); } // shrink wrap is never flat
  vec3 E=irradiance()*hush()*(m==4?1.12:1.); vec3 H=studio(N); E=mix(E*(1.+.3*uHover),H,uHand);
  if(foil>.5){ vec3 T,B; faceBasis(G,T,B); float ax=dot(V,T), ay=dot(V,B);
    float n=fbm(vUv*vec2(5.,7.)), lum=dot(alb,vec3(.3,.55,.15));
    float ph=ax*2.6+ay*1.7+vUv.x*.9+vUv.y*1.25+n*.35;
    vec3 rb=.5+.5*cos(6.2831*(ph+vec3(0.,.33,.67))); rb=mix(vec3(dot(rb,vec3(.33))),rb,1.25);
    float band=pow(.5+.5*sin((vUv.x*.8+vUv.y)*5.5+ax*13.+ay*9.),4.);
    vec2 cell=vUv*vec2(70.,98.), ci=floor(cell); float hs=h21(ci), sp=pow(max(0.,sin(hs*60.+ax*40.*(hs+.4)+ay*30.)),24.)*step(.72,hs)*smoothstep(.5,.1,length(fract(cell)-.5));
    float lines=.8+.2*sin((vUv.x*1.4-vUv.y)*420.);
    float mask=smoothstep(.02,.55,lum)*.8+.2; add+=rb*(band*.5*lines+.05)*mask*(alb*1.5+.05)*max(dot(E,vec3(.33)),.2)*1.25+rb*sp*1.2*max(dot(E,vec3(.33)),.2); }
  E*=1.+.45*(N.y-G.y)+.25*edge;
  vec3 c=alb*E+add;
  float nv=clamp(dot(N,V),0.,1.), F=(.04+.8*pow(1.-nv,5.)*(1.-rough))*spec, occ=mix(clamp(dot(E,vec3(.6)),0.,1.),1.,uHand);
  c+=env(reflect(-V,N),rough)*F*occ;
  c+=vec3(1.,.8,.5)*uHover*.18*pow(1.-nv,2.);
  { float d=vL.x+vL.y*.55-uSweep; c+=vec3(1.,.97,.92)*(exp(-d*d*150.)*.34+exp(-d*d*16.)*.10)*uHand; } // a gleam runs over it as it lands in your hand
  c=fogged(c)*mix(uDim,1.,uHand);
  gl_FragColor=vec4(pk(c),-(viewMatrix*vec4(vW,1.)).z);
}
`;
// Wet street outside, polished tiles inside. Both share one mirrored render of the shop.
export const GROUND = /* glsl */`
${COMMON}
uniform sampler2D uRefl; uniform mat4 uReflM; uniform vec4 uDrops[8]; uniform float uReflOn;
void main(){
  vec3 V=normalize(cameraPosition-vW), alb; float dist=distance(cameraPosition,vW), foot=max(length(dFdx(vW.xz)),length(dFdy(vW.xz)));
  bool shop=vMat.x>.5; vec2 p=vW.xz, bend=vec2(0.); float lod,F,wet=0.; vec3 E=irradiance(); float nv=max(V.y,0.02);
  if(shop){ float s=.36; vec2 q=(p+vec2(.02,.1))/s, id=floor(q), f=fract(q); float chk=mod(id.x+id.y,2.); vec2 fw=vec2(foot/s)+.003, e=smoothstep(vec2(.012)-fw,vec2(.012)+fw,f)*smoothstep(vec2(.012)-fw,vec2(.012)+fw,1.-f); float t=mix(e.x*e.y,.94,clamp(foot/s*3.,0.,1.));
    alb=mix(vec3(.80,.76,.72),vec3(.60,.20,.235),chk)*(.9+.14*h21(id))*mix(.55,1.,t); alb*=.92+.12*fbm(p*4.+id*3.);
    bend=(vec2(h21(id),h21(id+7.))-.5)*.004; lod=2.2; F=.05+.55*pow(1.-nv,4.); }
  else {
    float kerb=smoothstep(3.02,3.0,p.y), road=1.-kerb; // paving up to the kerb, then road
    vec2 q=p/vec2(.92,.62); q.x+=mod(floor(q.y),2.)*.5; vec2 id=floor(q),f=fract(q),fw=vec2(foot)*1.6+.004; vec2 e=smoothstep(vec2(.018)-fw,vec2(.018)+fw,f)*smoothstep(vec2(.018)-fw,vec2(.018)+fw,1.-f); float joint=mix(e.x*e.y,.94,clamp(foot*4.,0.,1.));
    float grit=fbm(p*26.), big=fbm(p*.55+3.7), mid=fbm(p*2.1+9.);
    vec3 pave=vec3(.265,.235,.285)*(.82+.3*h21(id))*mix(.45,1.,joint)*(.85+.3*grit), tar=vec3(.085,.085,.125)*(.7+.7*grit);
    alb=mix(pave,tar,road);
    float lip=smoothstep(.10,.0,abs(p.y-2.92)); alb=mix(alb,vec3(.40,.35,.40)*(.8+.3*grit),lip);
    wet=smoothstep(.44,.56,big*.72+mid*.30+road*.05-(1.-joint)*-.08); // puddles
    vec2 dn=vec2(fbm(p*7.+uTime*.05)-.47,fbm(p.yx*7.-uTime*.04)-.47);
    bend=mix((vec2(grit,fbm(p.yx*26.))-.5)*.05,dn*.006,wet);
    for(int i=0;i<8;i++){ vec4 d=uDrops[i]; vec2 r=p-d.xy; float l=length(r), a=d.z; if(a>0.&&a<1.6&&l<.6){ float w=sin((l-a*.36)*62.)*exp(-abs(l-a*.36)*16.)*(1.-a/1.6); bend+=r/max(l,.01)*w*.022*(.35+wet); } }
    lod=mix(3.4,.2,wet); F=mix(.10,.16,wet)+mix(.55,.84,wet)*pow(1.-nv,mix(3.2,3.6,wet)); alb*=mix(.8,.32,wet);
  }
  vec4 rp=uReflM*vec4(vW,1.); vec2 ruv=rp.xy/rp.w; vec3 R=vec3(0.); float st=shop?.010:mix(.022,.003,wet);
  for(int i=-3;i<=3;i++){ float k=float(i)+h21(gl_FragCoord.xy+float(i))-.5; R+=textureLod(uRefl,ruv+bend+vec2(k*.12*st,k*st),lod).rgb; } R=upk(R/7.);
  R=min(R,vec3(shop?2.2:6.));
  float hs=hush(); vec3 c=(alb*E+R*F*uReflOn)*hs;
  if(!shop){
    float x=p.x-uCar.x-uCar.z*2.2, z=p.y-6.4; vec3 hl=vec3(1.,.74,.44); // passing headlights on the wet road
    c+=hl*uCar.y*exp(-x*x*.13-z*z*.32)*(alb*2.4+.022+.05*wet);
    for(int i=0;i<2;i++){ float s=p.x-uCar.x-(i==0?.32:-.32); c+=hl*uCar.y*exp(-s*s*22.)*smoothstep(3.2,5.4,p.y)*smoothstep(13.,7.,p.y)*(.16+.55*wet)*pow(1.-nv,1.5); }
    float s=p.x-uCar.x+uCar.z*3.1; c+=vec3(1.,.10,.07)*uCar.y*exp(-s*s*9.)*smoothstep(3.6,5.6,p.y)*smoothstep(13.,7.,p.y)*(.10+.30*wet)*pow(1.-nv,1.5);
    float w=abs(p.x)-4.6; c+=vec3(1.,.62,.36)*uOpen*exp(-w*w*.16)*smoothstep(-7.5,-4.6,p.y)*smoothstep(.6,-3.,p.y)*(alb*1.5+.035); // light spilling off the opened walls
  }
  if(!shop){ float d=length((vW.xz-vec2(0.,-1.))*vec2(.8,1.)); c=mix(c,uFog*.82,smoothstep(9.+uOpen*3.,26.,d)); }
  gl_FragColor=vec4(pk(c*uDim),-(viewMatrix*vec4(vW,1.)).z);
}
`;
export const GLASS = /* glsl */`
${COMMON}
uniform float uGlassOut;
void main(){ vec3 N=normalize(vN); vec3 V=normalize(cameraPosition-vW); if(dot(N,V)<0.) N=-N; float nv=dot(N,V);
  vec3 r=reflect(-V,N); float F=.03+.9*pow(1.-nv,4.); vec3 c=env(r,.05)*F; 
  float a=F*.5; vec2 q=vFace.xy;
  if(vMat.x>.5){ // rain on the street side
    vec2 g=q*vec2(17.,13.), id=floor(g); float h=h21(id+4.); vec2 o=vec2(h21(id+1.),h21(id+2.))*.6+.2; float rr=.05+.17*h*h, l=length((fract(g)-o)*vec2(1.,.8)); float d=smoothstep(rr,rr*.6,l)*step(.45,h);
    vec2 b=(fract(g)-o)/rr; c+=d*(vec3(.55,.42,.5)*smoothstep(-.6,1.,b.y)*.35+vec3(1.,.75,.45)*uLamp*.55*smoothstep(.2,-.9,b.y)); a=max(a,d*.25);
    float sheen=smoothstep(.0,.6,sin(q.x*1.9+q.y*1.5+.6)); c+=vec3(.55,.42,.52)*.035*sheen; }
  vec2 e2=min(vFace.xy,vFace.zw-vFace.xy); c+=vec3(.6,.8,.8)*.10*smoothstep(.012,0.,min(e2.x,e2.y));
  gl_FragColor=vec4(pk(c*uDim),a); }
`;
export const SKYV = /* glsl */`varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; }`;
export const SKYF = /* glsl */`
varying vec3 vD; uniform float uTime,uDim; ${NOISE}${PK}${SKY}
void main(){ vec3 d=normalize(vD); vec3 c=skyCol(d); float h=max(d.y,.0);
  vec2 p=d.xz/(h+.22); float n=fbm(p*vec2(1.1,2.2)+uTime*.004), n2=fbm(p*vec2(2.6,5.)+4.-uTime*.006);
  float cl=smoothstep(.42,.72,n*.75+n2*.35)*smoothstep(.0,.07,h);
  vec3 under=mix(vec3(.95,.46,.36),vec3(.20,.17,.33),smoothstep(.05,.42,h)); c=mix(c,under*.92,cl*.6);
  c+=vec3(.9,.9,1.)*step(.9972,h21(floor(d.xy*vec2(260.)/max(.3,abs(d.z)))))*smoothstep(.35,.7,h)*(1.-cl)*.35;
  gl_FragColor=vec4(pk(c*uDim),60.); }
`;
export const GLOWF = /* glsl */`
varying vec2 vUv; varying vec4 vC; void main(){ float d=length(vUv-.5)*2.; float a=pow(max(0.,1.-d),2.6); gl_FragColor=vec4(vC.rgb*a*vC.a,0.); }`;
export const GLOWV = /* glsl */`
attribute vec4 aC; attribute vec2 aS; varying vec2 vUv; varying vec4 vC; uniform float uLamp,uSign,uDim; uniform vec4 uSpot;
void main(){ vUv=uv; vC=vec4(aC.rgb,aC.a*(aS.y>1.5?uLamp*(.35+1.5*uSpot.w):(aS.y>.5?uSign:uLamp)*(1.-.85*uSpot.w))*uDim); vec4 c=viewMatrix*modelMatrix*vec4(position,1.); c.xy+=(uv-.5)*aS.x; c.z+=.12; gl_Position=projectionMatrix*c; }`;

const FS = /* glsl */`varying vec2 vUv; ${PK}`;
export const QUADV = /* glsl */`varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
export const COC = FS + /* glsl */`
uniform sampler2D t; uniform float uFocus,uAper; uniform vec2 px;
float coc(float z){ return clamp((z-uFocus)/max(z,.05)*uAper,-1.,1.); }
void main(){ vec4 s=vec4(0.); float m=0.; for(int i=0;i<4;i++){ vec2 o=(vec2(i&1,i>>1)-.5)*px; vec4 c=texture2D(t,vUv+o); c.rgb=upk(c.rgb); float w=1./(1.+max(c.r,max(c.g,c.b))); s+=vec4(min(c.rgb,vec3(14.)),1.)*w; float k=coc(c.a); if(abs(k)>abs(m)) m=k; } gl_FragColor=vec4(s.rgb/s.a,m); }`;
export const BOKEH = FS + /* glsl */`
uniform sampler2D t; uniform vec2 px; uniform float uMax;
void main(){ vec4 c=texture2D(t,vUv); vec3 s=c.rgb; float w=1.; float R=uMax; 
  for(int i=1;i<TAPS;i++){ float f=sqrt(float(i)/float(TAPS)), a=float(i)*2.39996; vec2 o=vec2(cos(a),sin(a))*f*R; vec4 q=texture2D(t,vUv+o*px);
    float rad=abs(q.a)*R; if(q.a>c.a) rad=min(rad,abs(c.a)*R*1.2); float k=smoothstep(f*R-1.,f*R+1.,rad); s+=q.rgb*k; w+=k; }
  gl_FragColor=vec4(s/w,c.a); }`;
export const DOWN = FS + /* glsl */`
uniform sampler2D t; uniform vec2 px; uniform float uKnee;
void main(){ vec3 s=texture2D(t,vUv).rgb*4.; for(int i=0;i<4;i++){ vec2 o=(vec2(i&1,i>>1)*2.-1.)*px; s+=texture2D(t,vUv+o).rgb; } s/=8.; if(uKnee>0.){ s=upk(s); float l=max(s.r,max(s.g,s.b)); s*=smoothstep(uKnee,uKnee*3.,l); s=min(s,vec3(8.)); } gl_FragColor=vec4(s,1.); }`;
export const UP = FS + /* glsl */`
uniform sampler2D t; uniform vec2 px; uniform float uKnee;
void main(){ vec3 s=vec3(0.); for(int i=0;i<4;i++){ vec2 o=(vec2(i&1,i>>1)*2.-1.)*px; s+=texture2D(t,vUv+o).rgb*2.; vec2 a=i<2?vec2(i*2-1,0):vec2(0,i*2-5); s+=texture2D(t,vUv+a*px*2.).rgb; } gl_FragColor=vec4(s/12.,1.); }`;
export const FINAL = FS + /* glsl */`
uniform sampler2D t,tb,tg; uniform vec2 px; uniform float uTime,uFocus,uAper,uExp,uAspect,uDof; uniform vec3 uWB;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec3 neutral(vec3 c){ float s=.8-.04,d=.15; float x=min(c.r,min(c.g,c.b)); float o=x<.08?x-6.25*x*x:.04; c-=o; float p=max(c.r,max(c.g,c.b)); if(p<s) return c; float k=1.-s; float np=1.-k*k/(p+k-s); c*=np/p; float g=1.-1./(d*(p-np)+1.); return mix(c,vec3(np),g); }
void main(){ vec4 a=texture2D(t,vUv); vec3 c=upk(a.rgb);
  if(uDof>.5){ vec4 b=texture2D(tb,vUv); float k=max(abs(b.a),abs(clamp((a.a-uFocus)/max(a.a,.05)*uAper,-1.,1.))); c=mix(c,b.rgb,smoothstep(.09,.3,k)); }
  c+=texture2D(tg,vUv).rgb*.085;
  vec2 q=(vUv-.5)*vec2(min(uAspect,1.6)*.72,1.); c*=1.-.42*smoothstep(.25,1.05,length(q));
  c*=uExp*uWB; c=neutral(c);
  float l=dot(c,vec3(.25,.6,.15)); c=mix(c,c*vec3(.93,.98,1.12),(1.-l)*.45); c=mix(c,c*vec3(1.03,1.,.95),l*.5);
  c=mix(vec3(l),c,1.07);
  c=mix(c*12.92,1.055*pow(max(c,vec3(0.)),vec3(1./2.4))-.055,step(.0031308,c));
  c+=(h(gl_FragCoord.xy+fract(uTime)*61.)-.5)*.022;
  gl_FragColor=vec4(c,1.); }`;
