// All GLSL for the pond. Everything is tileable over an L x L patch of water, so one
// height field and one caustic map light the whole dive.
export const L = 14;
export const WAVES = (() => {                       // integer wave numbers keep the patch seamless
  const n = [[1, 2], [3, -1], [-2, 4], [5, 2], [4, -5], [-1, 7], [7, 3], [-6, 5], [3, 8], [8, -4], [-9, -2], [2, -10], [10, 5], [-7, 9], [12, -1], [-4, -12], [9, 10], [-13, 6]];
  return n.map(([x, z], i) => { const k = Math.hypot(x, z) * 2 * Math.PI / L; return { x: x * 2 * Math.PI / L, z: z * 2 * Math.PI / L, a: .068 * Math.pow(k, .35) / (k * k) / (1 + k * .10), w: Math.sqrt(3.4 * k) * .62, p: i * 2.4 + i * i }; });
})();
const waveGLSL = WAVES.map(w => `w(vec2(${w.x.toFixed(5)},${w.z.toFixed(5)}),${w.a.toFixed(5)},${w.w.toFixed(4)},${w.p.toFixed(2)});`).join('\n');

export const quadVert = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;

// --- water simulation (r = height, g = velocity) ---
export const simFrag = `
precision highp float; varying vec2 vUv; uniform sampler2D tS; uniform float uPx; uniform vec4 uDrop[8]; uniform vec2 uDropR[8]; uniform float uDamp;
void main(){
  vec4 s=texture2D(tS,vUv);
  float a=.25*(texture2D(tS,vUv+vec2(uPx,0.)).r+texture2D(tS,vUv-vec2(uPx,0.)).r+texture2D(tS,vUv+vec2(0.,uPx)).r+texture2D(tS,vUv-vec2(0.,uPx)).r);
  s.g+=(a-s.r)*1.7; s.g*=uDamp; s.r+=s.g; s.r*=.9985;
  for(int i=0;i<8;i++){ if(uDropR[i].y==0.) continue;
    vec2 p=vUv-uDrop[i].xy; p-=floor(p+.5); vec2 d=uDrop[i].zw; float h=clamp(dot(p,d)/max(dot(d,d),1e-9),0.,1.); float r=length(p-d*h)/uDropR[i].x;
    s.r+=uDropR[i].y*(exp(-r*r)-.35*exp(-r*r*.35)); }
  gl_FragColor=vec4(clamp(s.rg,-.6,.6),0.,1.);
}`;
// --- height + slope, simulation and ambient swell together ---
export const heightFrag = `
precision highp float; varying vec2 vUv; uniform sampler2D tS; uniform float uPx,uT,uAmb;
float H; vec2 G; void w(vec2 k,float a,float o,float p){ float f=dot(k,vUv*${L.toFixed(1)})-o*uT+p; float s=sin(f),c=cos(f); H+=a*s; G+=a*k*c; }
void main(){ H=0.;G=vec2(0.); ${waveGLSL} H*=uAmb; G*=uAmb;
  float l=texture2D(tS,vUv-vec2(uPx,0.)).r,r=texture2D(tS,vUv+vec2(uPx,0.)).r,d=texture2D(tS,vUv-vec2(0.,uPx)).r,u=texture2D(tS,vUv+vec2(0.,uPx)).r;
  float sc=1./(2.*uPx*${L.toFixed(1)});
  gl_FragColor=vec4(H+texture2D(tS,vUv).r, G+vec2(r-l,u-d)*sc,1.); }`;
// --- caustics: push a light grid through the surface, brightness = how much it bunches up ---
export const causVert = `
precision highp float; uniform sampler2D tH; varying vec2 vO;
void main(){ vO=position.xy; vec4 h=texture2DLodEXT_(tH,vO); vec2 g=h.yz; g/=1.+.5*length(g);
  vec2 q=vO-g*.25*9.0/${L.toFixed(1)}; gl_Position=vec4(q*2.-1.,0.,1.); }`.replace('texture2DLodEXT_(tH,vO)', 'textureLod(tH,vO,0.)');
export const causFrag = `
precision highp float; varying vec2 vO; uniform float uN;
void main(){ vec2 a=dFdx(vO),b=dFdy(vO); float d=abs(a.x*b.y-a.y*b.x)*uN*uN; gl_FragColor=vec4(vec3(min(d,7.)),1.); }`;

// --- shared by everything in the scene ---
export const common = `
precision highp float;
uniform float uT,uDepth,uHI,uHS,uFloorY,uSunUp; uniform sampler2D tH,tC,tBg; uniform vec3 uCam,uHP; uniform vec2 uRes; uniform float uAbove;
const vec3 SUN=vec3(-.30,.80,.52);
// the way down: turquoise, bottle green among the weed, ultramarine between the stones, violet, almost nothing
vec3 waterCol(float y){ float d=clamp(-y/uDepth,0.,1.);
  vec3 c=mix(vec3(.022,.60,.63),vec3(.004,.40,.46),smoothstep(0.,.08,d));
  c=mix(c,vec3(.0,.058,.055),smoothstep(.066,.140,d));
  c=mix(c,vec3(.0,.062,.140),smoothstep(.30,.40,d));
  c=mix(c,vec3(.004,.052,.310),smoothstep(.40,.52,d));
  c=mix(c,vec3(.026,.016,.185),smoothstep(.54,.68,d));
  c=mix(c,vec3(.022,.005,.075),smoothstep(.68,.84,d));
  return mix(c,vec3(.0052,.0012,.019),smoothstep(.84,1.,d)); }
float sunAt(float y){ float d=-y/uDepth; return exp(-d*2.3)*(1.-smoothstep(.42,.72,d)); }
// lily pads lying on the surface: xz and radius
const vec4 PADS[7]=vec4[7](vec4(-3.6,-4.6,1.75,.4),vec4(3.5,-3.7,1.35,2.6),vec4(5.6,-8.2,2.5,4.),vec4(-7.4,-9.6,3.,1.2),vec4(.9,-11.5,2.1,5.2),vec4(-2.2,-15.5,2.6,3.3),vec4(9.,-14.,3.2,.2));
float padAt(vec2 p,float soft){ float k=0.; for(int i=0;i<7;i++){ vec2 q=p-PADS[i].xy; float r=length(q); k=max(k,1.-smoothstep(PADS[i].z-soft,PADS[i].z+soft*.4,r)); } return k; }
vec2 sunUV(vec3 p){ return (p.xz-SUN.xz/SUN.y*p.y)/${L.toFixed(1)}; }
vec3 caus3(vec2 q,float lod){ return vec3(textureLod(tC,q+vec2(.0011),lod).r,textureLod(tC,q,lod).r,textureLod(tC,q-vec2(.0013),lod).r); }
vec3 rainbow(float t){ return .5+.5*cos(6.28318*(t+vec3(0.,.33,.67))); }
// light coming off the foil: the same caustic map, folded round the card, each colour bent a little differently
vec3 holo(vec3 p,float lod){ vec3 v=p-uHP; float r=length(v); vec3 d=v/max(r,1e-3);
  vec2 q=d.xy/(1.05+abs(d.z)); q=mat2(.86,.5,-.5,.86)*q+vec2(uT*.006,-uT*.004);
  vec3 c=vec3(textureLod(tC,q*.60,lod).r,textureLod(tC,q*.617+.003,lod).r,textureLod(tC,q*.634+.006,lod).r);
  c=c*c*.62+c*.10;
  vec3 hue=mix(vec3(1.),rainbow(dot(d.xy,vec2(.55,.8))+r*.10-uT*.035)*.92+.44,uHS);
  float far=smoothstep(5.,15.,r); return c*hue*uHI*(1.35/(1.+r*r*.14)+far*.85/(1.+r*r*.0085)); }
`;

// --- the open water: colour by depth with light shafts marched through the caustic map ---
export const bgFrag = common + `
varying vec2 vUv; uniform mat4 uInvVP; uniform float uSteps;
float hash(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
void main(){
  vec4 f=uInvVP*vec4(vUv*2.-1.,1.,1.); vec3 d=normalize(f.xyz/f.w-uCam);
  float t0=uCam.y>0.?min(-uCam.y/min(d.y,-.02),40.):0.;
  vec3 col=waterCol(min(uCam.y,0.)+d.y*7.);
  col*=1.+.28*smoothstep(-.2,1.,d.y);
  float far=15.; if(d.y>0.) far=min(far,-uCam.y/d.y);
  float j=hash(gl_FragCoord.xy); vec3 acc=vec3(0.),ha=vec3(0.); float dt=far/uSteps; float g=pow(max(dot(d,normalize(vec3(-.24,.72,-.62))),0.),2.);
  float si=sunAt(uCam.y);
  for(float i=0.;i<28.;i++){ if(i>=uSteps) break; float t=(i+j)*dt+.4; vec3 p=uCam+d*(t+t0);
    vec2 su=sunUV(p); float s=textureLod(tC,su,1.3+min(-p.y*.035,2.2)).r*.65+textureLod(tC,su*.31+.2,1.).r*.55;
    s*=1.-.9*padAt(su*14.,.5+min(-p.y*.03,.8)); acc+=pow(max(s-.86,0.),1.25)*1.75*exp(-t*.13)*dt;
    if(uHI>.001 && p.y>uFloorY) { vec3 hh=max(holo(p,2.0)-.10,0.); float rr=dot(p-uHP,p-uHP); ha+=(hh*hh/(1.+.05*rr)+hh*smoothstep(40.,260.,rr)*1.7)*exp(-t*.05)*dt; } }
  vec3 shaft=mix(vec3(.55,1.,.92),vec3(.42,.95,.72),smoothstep(.06,.16,-uCam.y/uDepth)); shaft=mix(shaft,vec3(.20,.62,1.),smoothstep(.3,.45,-uCam.y/uDepth));
  if(uAbove<.5) acc=acc/(1.+acc*.16); col+=shaft*acc*si*mix(1.,.42,smoothstep(.07,.14,-uCam.y/uDepth))*(.10+.34*g)*(.5+.5*smoothstep(-.9,-.3,d.y));
  ha*=.0125; col+=ha/(1.+.9*max(ha.r,max(ha.g,ha.b)));
  gl_FragColor=vec4(col,1.); }`;
export const bgDraw = common + `varying vec2 vUv; void main(){ gl_FragColor=vec4(texture2D(tBg,vUv).rgb,1.); }`;

export const worldVert = `varying vec3 vW; varying vec2 vUv; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;

// shadows of whatever floats above, for the lettering and the pond bed
const shade = `
uniform vec4 uSh[10]; uniform vec4 uShS[10];
float shadow(vec3 p,float soft){ float k=0.; for(int i=0;i<10;i++){ if(uShS[i].z<=0.) continue; vec2 q=p.xz-(uSh[i].xy+(-SUN.xz/SUN.y)*(uSh[i].w-p.y)*.75); float c=cos(uSh[i].z),s=sin(uSh[i].z); q=mat2(c,s,-s,c)*q;
  vec2 e=abs(q)-uShS[i].xy+soft*.4; float dd=length(max(e,0.))+min(max(e.x,e.y),0.); k=max(k,(1.-smoothstep(-soft*.5,soft,dd))*uShS[i].z); } return k; }`;

// pale bed just under the surface: this is what makes the first screen turquoise and sunlit
export const bedFrag = common + shade + `
varying vec3 vW; uniform float uFade,uLs; uniform sampler2D tL; uniform vec4 uLP;
void main(){ vec2 q=sunUV(vW); vec3 c=caus3(q,0.);
  float far=length(vW.xz)*.05;
  vec3 base=mix(vec3(.035,.60,.60),vec3(.004,.36,.52),clamp(far*far*2.2+(-vW.z)*.028,0.,1.));
  vec2 lq=(vW.xz+SUN.xz/SUN.y*(uLP.y-vW.y)*.45-uLP.xz)/vec2(uLP.w,uLP.w*.5); float ls=texture2D(tL,vec2(lq.x+.5,.5-lq.y),3.2).a*step(abs(lq.x),.5)*step(abs(lq.y),.5);
  float sh=max(shadow(vW,.55)*.62,ls*.62*uLs);
  vec3 col=base*(.70+.44*pow(c,vec3(1.3))*(1.-sh*.85))*(1.-sh*vec3(.75,.42,.30));
  gl_FragColor=vec4(col,uFade); }`;

// lettering lying in the water, bent by it
export const typeVert = `
precision highp float; uniform sampler2D tH; uniform float uWob; varying vec3 vW; varying vec2 vUv;
void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vec4 h=textureLod(tH,w.xz/14.+w.yy*.05,0.); w.xyz+=vec3(h.y,h.x*2.,h.z)*uWob; vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
export const typeFrag = common + shade + `
varying vec3 vW; varying vec2 vUv; uniform sampler2D tL; uniform float uFade,uClip,uLie; uniform vec3 uTint;
void main(){ vec2 u=vUv; if(uLie<.5){ vec4 h=texture2D(tH,vW.xy*.09+vec2(0.,uT*.01)); u+=h.yz*.010; }
  float a=texture2D(tL,u).a; a=smoothstep(.36,.62,a); if(a<.004) discard;
  vec3 c=caus3(sunUV(vW),0.); float sh=uLie>.5?shadow(vW,.26):0.;
  vec3 col=uTint*(uLie>.5?.60+.34*min(c,vec3(2.2)):.70+.25*min(c,vec3(2.2)))*(1.-sh*vec3(.62,.36,.28));
  gl_FragColor=vec4(col,a*uFade); }`;

// --- water surface from above ---
export const topFrag = common + `
varying vec3 vW; uniform sampler2D tA; uniform mat4 uVP; uniform float uGlint;
vec2 proj(vec3 p){ vec4 c=uVP*vec4(p,1.); return c.xy/c.w*.5+.5; }
void main(){ vec4 h=texture2D(tH,vW.xz/${L.toFixed(1)}); vec3 n=normalize(vec3(-h.y,1.,-h.z)); vec3 v=normalize(vW-uCam);
  vec3 r0=refract(v,vec3(0.,1.,0.),.75),r1=refract(v,normalize(vec3(-h.y*1.5,1.,-h.z*1.5)),.75); float dep=1.5;
  vec2 o=proj(vW+r1*dep)-proj(vW+r0*dep); vec2 suv=gl_FragCoord.xy/uRes;
  float da=texture2D(tA,suv).a; o*=texture2D(tA,suv+o*da).a; vec3 col=vec3(texture2D(tA,suv+o*.94).r,texture2D(tA,suv+o).g,texture2D(tA,suv+o*1.07).b);
  float fr=.02+.98*pow(1.-max(dot(-v,n),0.),5.); vec3 rf=reflect(v,n);
  float sky=smoothstep(.55,1.,rf.y+rf.x*.25); col=mix(col,vec3(.80,.97,1.),clamp(fr*1.1+ .05*sky,0.,1.));
  // sheen along slopes that face the sun, and hard sparkles on the crests
  float slope=dot(vec2(h.y,h.z),normalize(SUN.xz)); col+=vec3(.75,1.,.96)*max(-slope,0.)*.16; col*=1.-max(slope,0.)*vec3(.34,.16,.12);
  vec3 hv=normalize(normalize(vec3(-.52,.80,-.42))-v); float sp=pow(max(dot(n,hv),0.),2600.); col+=vec3(1.,1.,.96)*sp*uGlint*smoothstep(1.2,3.,texture2D(tC,vW.xz*.45).r);
  gl_FragColor=vec4(col,1.); }`;
// --- and from below: a window of sky inside a ring of mirror ---
export const underFrag = common + `
varying vec3 vW;
void main(){ vec4 h=texture2D(tH,vW.xz/${L.toFixed(1)}); vec3 v=normalize(vW-uCam); float dist=length(vW-uCam); float s=2.1/(1.+dist*.05);
  vec3 n=normalize(vec3(h.y*s,-1.,h.z*s)); vec3 r=refract(v,n,1.33); vec3 col;
  vec3 m=waterCol(-1.2)*(.8+.5*textureLod(tC,vW.xz/${L.toFixed(1)}*.7,1.5).r);
  if(dot(r,r)<.01) col=m; else { float up=clamp(r.y,0.,1.); vec3 sky=mix(vec3(.62,.93,1.),vec3(.24,.70,.98),up); float sun=pow(max(dot(r,normalize(vec3(-.24,.72,-.62))),0.),60.); sky+=vec3(1.,.97,.85)*(sun*5.+pow(max(dot(r,normalize(vec3(-.24,.72,-.62))),0.),6.)*.55);
    float f=pow(1.-max(dot(v,-n),0.),4.); col=mix(sky,m,clamp(f*1.3,0.,1.)); }
  for(int i=0;i<7;i++){ vec2 q=vW.xz+h.yz*.5-PADS[i].xy; float r=length(q)/PADS[i].z,an=atan(q.y,q.x)-PADS[i].w; an=abs(atan(sin(an),cos(an)));
    float e=(1.-smoothstep(.985,1.,r+.012*sin(an*9.)))*smoothstep(.0,.03,an-.16*min(r*1.4,1.)); if(e<=0.) continue;
    float vein=pow(abs(cos(an*7.)),18.)*smoothstep(.08,.3,r); float c=textureLod(tC,vW.xz/14.,1.).r;
    vec3 leaf=mix(vec3(.045,.23,.085),vec3(.17,.46,.10),smoothstep(.2,1.,r))*(.62+.42*c)*(1.-.45*vein)+vec3(.16,.05,.05)*smoothstep(.93,1.,r); col=mix(col,leaf,e); }
  float T=exp(-dist*.05)*(1.-smoothstep(24.,42.,dist)); col=mix(texture2D(tBg,gl_FragCoord.xy/uRes).rgb,col,T); gl_FragColor=vec4(col,1.); }`;

// --- products ---
export const prodVert = `
varying vec3 vW,vN,vL,vNL; varying vec2 vUv; varying float vLayer; attribute float layer; uniform vec3 uSize;
void main(){ vUv=uv; vLayer=layer; vL=position; vNL=normal; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`;
export const prodFrag = common + `
varying vec3 vW,vN,vL,vNL; varying vec2 vUv; varying float vLayer;
uniform sampler2D tMap,tSpine; uniform vec3 uEdge[4]; uniform mat4 MM; uniform vec3 uSize,uPal; uniform float uHas,uAct,uClip,uHover,uLit,uSolid;
vec3 sideTex(vec2 u,vec2 d){ return (textureLod(tMap,u,5.).rgb*2.+textureLod(tMap,u+d,5.).rgb+textureLod(tMap,u-d,5.).rgb+textureLod(tMap,u+d*2.,5.).rgb+textureLod(tMap,u-d*2.,5.).rgb)/6.; }
void main(){
  float hh=texture2D(tH,vW.xz/${L.toFixed(1)}).r; float wl=vW.y-hh;
  if(uClip>.5&&wl>0.) discard; if(uClip<-.5&&wl<=0.) discard;
  vec3 n=normalize(vN),v=normalize(uCam-vW),alb; float alpha=1.,gloss=1.; 
#ifdef BOX
  vec3 q=vL/uSize+.5; vec3 an=abs(vNL); vec2 fuv; vec2 e;
  if(vNL.z>.5){ alb=texture2D(tMap,q.xy).rgb; e=min(q.xy,1.-q.xy)*uSize.xy; }
  else if(vNL.z<-.5){ alb=mix((uEdge[0]+uEdge[1])*.5,textureLod(tMap,vec2(1.-q.x,q.y),6.5).rgb,.35)*.9; e=min(q.xy,1.-q.xy)*uSize.xy; }
  else if(an.x>.5){ int k=vNL.x<0.?0:1; vec3 ed=k==0?uEdge[0]:uEdge[1]; float ex=k==0?.02:.98; e=min(q.zy,1.-q.zy)*uSize.zy;
    #ifdef SPINE
    if(k==0) alb=texture2D(tSpine,q.zy).rgb; else
    #endif
    alb=mix(ed,sideTex(vec2(ex,q.y),vec2(0.,.05)),.6)*(.93+.07*q.z); }
  else { int k=vNL.y>0.?2:3; vec3 ed=k==2?uEdge[2]:uEdge[3]; float ey=k==2?.98:.02; e=min(q.xz,1.-q.xz)*uSize.xz; alb=mix(ed,sideTex(vec2(q.x,ey),vec2(.05,0.)),.6)*(.93+.07*q.z); }
  alb=mix(uPal,alb,uHas);
  // softened corners: lean the normal outward close to an edge
  float r=.030; float ed=min(e.x,e.y); float bev=1.-smoothstep(0.,r,ed); vec3 outw=normalize(vL/uSize*2.*pow(abs(vL/uSize*2.),vec3(8.))+1e-4); 
  n=normalize(n+normalize(mat3(MM)*outw)*bev*.8);
#else
  vec4 tx=texture2D(tMap,vUv); float w=max(fwidth(tx.a),.02); alpha=clamp((tx.a-.5)/w+.5,0.,1.)*uHas; if(alpha<(uSolid>.5?.5:.02)) discard;
  if(!gl_FrontFacing) n=-n; 
  float soft=textureLod(tMap,vUv,4.).a; vec2 gr=vec2(textureLod(tMap,vUv+vec2(.02,0.),4.).a-textureLod(tMap,vUv-vec2(.02,0.),4.).a,textureLod(tMap,vUv+vec2(0.,.02),4.).a-textureLod(tMap,vUv-vec2(0.,.02),4.).a);
  alb=tx.rgb/max(tx.a,.2);
  #ifdef CARD
  if(vLayer>.01) alb=vec3(.80,.82,.86);
  #else
  if(vLayer>.01) alb=mix(alb,uPal,.4)*.62; else n=normalize(n+mat3(MM)*vec3(-gr,0.)*1.1/length(MM[0].xyz));
  #endif
#endif
  float water=smoothstep(-.02,.02,-wl);                       // 1 = this bit is under
  vec3 S=normalize(SUN); float dif=max(dot(n,S),0.); vec3 c=caus3(sunUV(vW),clamp(-vW.y*.03,0.,2.)); 
  float si=vW.y<0.?sunAt(vW.y):1.; float depthMix=clamp(-vW.y/uDepth,0.,1.);
  vec3 wc=waterCol(vW.y);
  vec3 dry=vec3(.52,.60,.62)+vec3(1.,.97,.9)*dif*.62;
  vec3 sunC=mix(vec3(1.,1.,.94),vec3(.55,.85,1.),smoothstep(0.,.3,depthMix));
  float face=max(dot(n,v),0.);
  vec3 wet=wc*.55+vec3(.10,.13,.15)*(1.-depthMix)+sunC*si*(.20+dif*(.26+.62*c));
  vec3 lamp=vec3(1.)*(.17+(.76-.24*si)*face)+sunC*(.05+.80*si)*pow(c,vec3(1.35))*(.35+.65*dif);
  wet=mix(wet,lamp,uAct); vec3 lit=mix(dry,wet,water);
  vec3 toH=uHP-vW; vec3 hl=holo(vW,.6); float hd=max(dot(n,normalize(toH)),0.)*.8+.2; lit+=hl*hd*uLit;
#ifdef CARD
  lit+=.96*clamp(uHI/1.7,0.,1.);
#endif
  vec3 col=alb*lit;
  // shrink-wrap: a wavering reflection of the light above
  vec3 R=reflect(-v,n); float fr=.04+.55*pow(1.-face,4.); float env=textureLod(tC,R.xy*.22+vW.xy*.025+vec2(uT*.004),1.2).r;
  float sheen=smoothstep(1.1,3.2,env)*smoothstep(-.2,.9,R.y+.35);
  col+=mix(vec3(.8,1.,1.),sunC,.5)*(sheen*mix(.05,.17,uAct)+fr*.22)*mix(si+.10,.34,uAct)*water*gloss;
  col+=hl*fr*uLit*.7;
  float sp=pow(max(dot(n,normalize(S+v)),0.),70.); col+=vec3(1.)*sp*(1.-water)*.35;
#ifdef BOX
  col+=alb*bev*.22*lit;
#endif
#ifdef CARD
  if(vLayer<.01){ // thin film: colour depends on the angle you see it from
    float lum=dot(alb,vec3(.3,.6,.1)); vec2 fu=vUv; float ang=dot(R,vec3(.7,.9,.2));
    float tex=textureLod(tC,fu*vec2(.55,.75)+R.xy*.10,.4).r; float line=.5+.5*sin((fu.x*.72+fu.y)*46.+ang*7.);
    vec3 film=rainbow(ang*1.25+fu.y*.75+fu.x*.35+tex*.10); float band=pow(.5+.5*cos((fu.x+fu.y*.8)*5.2-ang*6.5-uT*.25),3.);
    float edge=smoothstep(.0,.03,min(min(fu.x,1.-fu.x)-.035,min(fu.y,1.-fu.y)-.025));
    float glowy=mix(.30,1.,uHI>0.?clamp(uHI/1.8,0.,1.):0.);
    vec3 foil=film*(.05+.46*band+.20*smoothstep(1.2,3.,tex)+.10*line*band)*(.18+1.05*lum)*mix(.55,1.,edge);
    col=col*(1.+.18*glowy)+foil*glowy*.95; vec2 gq=fu*vec2(150.,206.); vec2 gi=floor(gq); float gh=fract(sin(dot(gi,vec2(12.98,78.23)))*43758.5); float gl=step(.982,gh)*pow(max(cos(gh*900.+ang*30.),0.),14.)*(1.-smoothstep(.1,.5,length(fract(gq)-.5))); col+=gl*rainbow(gh*7.)*1.8*glowy; }
#endif
  col+=alb*uHover*.16;
  // the waterline round anything that floats
  col=mix(col,vec3(.90,1.,.98),(1.-smoothstep(0.,.022,abs(wl)))*.75*step(abs(vW.y),.5)*(1.-smoothstep(.45,.9,abs(n.y))));
  if(uAbove<.5){ float dist=length(vW-uCam); float T=exp(-max(dist-2.5,0.)*mix(.085,.06,smoothstep(.8,1.,depthMix))); T=mix(T,1.,uAct); col=mix(texture2D(tBg,gl_FragCoord.xy/uRes).rgb,col,T); }
  else if(vW.y<hh) col=mix(vec3(.05,.62,.66),col,max(exp((vW.y-hh)*.55),uAct));
  if(uClip>.5) alpha=clamp((hh-vW.y)/1.5,0.,1.); gl_FragColor=vec4(col,alpha); }`;

// --- the floor, only ever lit by the foil ---
export const floorFrag = common + `
varying vec3 vW; uniform vec4 uSpot[48]; uniform float uFade;
void main(){ vec2 p=vW.xz; float rip=sin(p.y*5.2+sin(p.x*.9)*1.6+sin(p.x*2.3+p.y)*.5); float rx=cos(p.y*5.2+sin(p.x*.9)*1.6+sin(p.x*2.3+p.y)*.5);
  vec3 n=normalize(vec3(-.05*sin(p.x*3.),1.,-.24*rx)); vec3 l=normalize(uHP-vW); float d=max(dot(n,l),0.);
  vec3 alb=vec3(.60,.56,.66)*(.9+.1*rip); float ao=1.;
  for(int i=0;i<48;i++){ if(uSpot[i].w<=0.) break; vec2 q=p-uSpot[i].xy; vec2 o=normalize(uSpot[i].xy-uHP.xz+1e-3); float al=dot(q,o),ac=dot(q,vec2(-o.y,o.x)); float w=uSpot[i].z*(1.+max(al,0.)*.22);
    float s=(1.-smoothstep(w*.55,w*1.15,abs(ac)))*smoothstep(-.30,.12,al)*exp(-max(al,0.)*.55); ao*=1.-s*.86*uSpot[i].w; }
  vec3 col=alb*(holo(vW,.3)*(d*.85+.1)*ao*1.25+waterCol(vW.y)*.6);
  float dist=length(vW-uCam); col=mix(texture2D(tBg,gl_FragCoord.xy/uRes).rgb,col,exp(-max(dist-3.,0.)*.075)*uFade); gl_FragColor=vec4(col,1.); }`;

// --- finishing ---
export const brightFrag = `precision highp float; varying vec2 vUv; uniform sampler2D tA; uniform vec2 uD; uniform float uTh;
void main(){ vec3 c=vec3(0.); for(int x=-1;x<2;x+=2)for(int y=-1;y<2;y+=2) c+=min(texture2D(tA,vUv+vec2(x,y)*uD).rgb,vec3(6.)); c*=.25; float l=max(c.r,max(c.g,c.b)); gl_FragColor=vec4(c*max(l-uTh,0.)/max(l,1e-4),1.); }`;
export const blurFrag = `precision highp float; varying vec2 vUv; uniform sampler2D tA; uniform vec2 uD;
void main(){ vec3 c=texture2D(tA,vUv).rgb*.1964; c+=(texture2D(tA,vUv+uD*1.41).rgb+texture2D(tA,vUv-uD*1.41).rgb)*.2969; c+=(texture2D(tA,vUv+uD*3.29).rgb+texture2D(tA,vUv-uD*3.29).rgb)*.0945; c+=(texture2D(tA,vUv+uD*5.18).rgb+texture2D(tA,vUv-uD*5.18).rgb)*.0104; gl_FragColor=vec4(c,1.); }`;
export const finalFrag = `precision highp float; varying vec2 vUv; uniform sampler2D tA,tB,tH; uniform float uCross,uUnder,uAsp,uT,uBloom,uDeep;
void main(){ vec2 u=vUv; vec4 h=texture2D(tH,vec2(vUv.x*uAsp,vUv.y)*.42+.1); u+=h.yz*(.0042*uUnder+.075*uCross);
  vec2 c=vUv-.5; u-=c*uCross*.16*(1.-dot(c,c));
  vec3 col=vec3(texture2D(tA,u+c*uCross*.02).r,texture2D(tA,u).g,texture2D(tA,u-c*uCross*.02).b)+texture2D(tB,u).rgb*uBloom;
  col=mix(col,vec3(.55,.98,.95),uCross*.38*smoothstep(-.02,.10,h.x+length(c)*.12));
  col*=1.-uDeep*dot(c,c)*.5;
  col=mix(col,1.-(1.-.8)*exp(-(col-.8)/.2),step(.8,col));
  col=mix(col*12.92,1.055*pow(max(col,vec3(0.)),vec3(1./2.4))-.055,step(.0031308,col));
  float g=fract(sin(dot(gl_FragCoord.xy+fract(uT)*61.,vec2(12.9898,78.233)))*43758.5453); col+=(g-.5)/170.;
  gl_FragColor=vec4(col,1.); }`;

export const moteVert = common + `attribute float seed; varying vec3 vC; varying float vA; uniform float uPR;
void main(){ vec3 p=position; vec3 box=vec3(13.,8.,11.); p.y+=sin(uT*.2+seed*40.)*.3; p.x+=sin(uT*.13+seed*70.)*.4; vec3 c=uCam+vec3(0.,0.,-5.8); p=c+(fract((p-c)/box+.5)-.5)*box;
  vec4 v=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; float s=textureLod(tC,sunUV(p),1.).r; float si=sunAt(p.y);
  float big=step(.93,seed); vC=mix(vec3(.75,1.,.90),vec3(.5,.8,1.),smoothstep(.25,.5,-p.y/uDepth))*(si*(.10+.55*s)+.07)*mix(1.,.30,big)+(uHI>.001?holo(p,1.)*mix(2.2,.6,big):vec3(0.));
  vA=(1.-smoothstep(7.,12.,-v.z))*smoothstep(.4,1.4,-v.z)*step(p.y,-.1)*step(uFloorY,p.y); gl_PointSize=uPR*(5.+13.*seed*seed+70.*big)/max(-v.z,.9); }`;
export const moteFrag = `precision highp float; varying vec3 vC; varying float vA; void main(){ float r=length(gl_PointCoord-.5); gl_FragColor=vec4(vC*vA*(1.-smoothstep(.1,.5,r))*.8,1.); }`;

// --- weed and lily stems: camera-facing strips, hung or rooted, moving with the water ---
export const plantVert = common + `attribute vec4 aAt; attribute vec4 aHow; varying vec3 vW; varying vec2 vUv; varying float vKind; varying float vS; uniform float uSqueeze;
void main(){ float t=uv.y; float kind=aHow.z; float seed=aHow.y; vec3 p=vec3(aAt.x*mix(uSqueeze,1.,kind),aAt.y-(1.-t)*aAt.w,aAt.z);
  float free=mix(pow(t,1.3),sin(3.14159*t),kind); float ph=p.y*.30+seed*37.; float amp=mix(1.15,.45,kind)*(aHow.w==1.?.3:1.);
  p.x+=(sin(ph-uT*.42)*.75+sin(ph*2.3-uT*.7+seed*9.)*.25)*amp*free+free*free*(1.-kind)*(seed-.5)*2.2*step(2.,aHow.w); p.z+=cos(ph*.8-uT*.33)*amp*.7*free;
  float tw=(1.-kind)*(seed*6.28+p.y*.22+sin(uT*.21+seed*20.)*.35); float w=aHow.x*(uSqueeze<.9&&aHow.w==1.?0.:1.)*mix(smoothstep(1.,.72,t)*(.15+.85*smoothstep(0.,.3,t)),1.,kind);
  p+=vec3(cos(tw),0.,sin(tw)*.8)*(uv.x-.5)*w; vW=p; vUv=uv; vKind=kind; vS=seed; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`.replace('smoothstep(1.,.72,t)','(1.-smoothstep(.72,1.,t))');
export const plantFrag = common + `varying vec3 vW; varying vec2 vUv; varying float vKind; varying float vS;
void main(){ float x=vUv.x*2.-1.; float si=sunAt(vW.y); vec3 c=caus3(sunUV(vW),.8); vec3 wc=waterCol(vW.y);
  vec3 weed=mix(vec3(.10,.50,.13),vec3(.36,.62,.10),vS); weed*=.75+.25*smoothstep(.0,.16,abs(x)); vec3 stem=vec3(.46,.25,.13)*(.55+.45*sqrt(max(1.-x*x,0.)));
  vec3 alb=mix(weed,stem,vKind); vec3 col=alb*(wc*1.1+si*(.10+.50*c)*vec3(.95,1.,.75)); if(uHI>.001) col+=alb*holo(vW,1.)*1.2;
  float dist=length(vW-uCam); float T=exp(-max(dist-1.5,0.)*.082); T*=smoothstep(1.0,3.2,dist)*.75+.25; col=mix(texture2D(tBg,gl_FragCoord.xy/uRes).rgb,col,T); gl_FragColor=vec4(col,mix(smoothstep(.0,.34,vUv.y),1.,vKind)); }`;
// --- great smooth stones: walls, and something to be small next to ---
export const stoneVert = `varying vec3 vW,vN,vO; void main(){ vO=position; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*(normal)); gl_Position=projectionMatrix*viewMatrix*w; }`;
export const stoneFrag = common + `varying vec3 vW,vN,vO;
void main(){ vec3 n=normalize(vN),v=normalize(uCam-vW); float g=textureLod(tC,vO.xy*.31+vO.z*.13,2.6).r*.6+textureLod(tC,vO.zy*.9+.3,2.).r*.4;
  vec3 alb=mix(vec3(.20,.25,.27),vec3(.42,.46,.44),smoothstep(.55,1.45,g)); alb=mix(alb,vec3(.13,.28,.12),smoothstep(.45,.95,n.y)*.65*(1.-smoothstep(.55,.8,-vW.y/uDepth)));
  float si=sunAt(vW.y); vec3 c=caus3(sunUV(vW),.9); vec3 wc=waterCol(vW.y);
  vec3 col=alb*(wc*(.9+.7*n.y)+vec3(.55,.9,1.)*si*max(dot(n,normalize(SUN)),0.)*(.22+.95*c)); vec3 l=normalize(uHP-vW); if(uHI>.001) col+=alb*holo(vW,.8)*(max(dot(n,l),0.)*1.5+.06);
  col+=wc*pow(1.-max(dot(n,v),0.),3.)*.5;
  float dist=length(vW-uCam); col=mix(texture2D(tBg,gl_FragCoord.xy/uRes).rgb,col,exp(-max(dist-3.,0.)*.058)); gl_FragColor=vec4(col,1.); }`;
