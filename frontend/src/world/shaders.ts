export const SKY = /* glsl */`
uniform vec3 uZenith, uHorizon, uSun, uShade; uniform vec3 uSunDir; uniform float uNight;
float hash13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
vec3 skyColor(vec3 d){
  float h=clamp(d.y*1.15+.04,0.,1.);
  vec3 c=mix(uHorizon,uZenith,1.-pow(1.-h,2.6));
  c=mix(c,mix(uShade,uHorizon,.45),smoothstep(0.,-.35,d.y));
  float s=max(dot(d,uSunDir),0.);
  c+=uSun*(pow(s,6.)*.16+pow(s,48.)*.32+pow(s,900.)*2.4)*(1.-uNight*.55);
  return c;
}
float stars(vec3 d,float t){
  vec3 p=d*190.,i=floor(p),f=fract(p)-.5;float h=hash13(i);
  return step(.9965,h)*smoothstep(.42,.0,length(f))*(.55+.45*sin(t*1.4+h*900.))*smoothstep(.0,.35,d.y);
}`;

export const FULLSCREEN = /* glsl */`out vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;

export const SKY_VERTEX = /* glsl */`out vec3 vDir;uniform mat4 uInverse;void main(){vec4 a=uInverse*vec4(position.xy,1.,1.);vDir=a.xyz/a.w-cameraPosition;gl_Position=vec4(position.xy,.99999,1.);}`;
export const SKY_FRAGMENT = /* glsl */`precision highp float;in vec3 vDir;out vec4 o;uniform float uTime;${SKY}
void main(){vec3 d=normalize(vDir);o=vec4(skyColor(d)+vec3(.8,.88,1.)*stars(d,uTime)*uNight*1.6,1.);}`;

export const GRAIN_VERTEX = /* glsl */`
in vec4 aPosA,aPosB,aNormA,aNormB;in float aSeed;
uniform float uMorph,uTime,uSize,uScale,uAccentA,uAccentB,uScatter;uniform vec3 uRayO,uRayD;uniform float uPush;
out vec3 vNormal;out float vAccent;out vec3 vWorld;out float vHeat;
vec3 flow(vec3 p){return vec3(sin(p.y*1.7+uTime*.5)+cos(p.z*1.3),sin(p.z*1.5-uTime*.4)+cos(p.x*1.6),sin(p.x*1.4+uTime*.3)+cos(p.y*1.2))*.5;}
vec3 stream(vec4 p,float s,out float fade){
  fade=1.;if(p.w>=0.)return p.xyz;
  float life=fract(s*17.+uTime*(.05+.07*-p.w)),d=life*life*15.*-p.w;fade=(1.-life)*smoothstep(0.,.03,life);
  return p.xyz+vec3(sin(d*1.1+s*40.)*.05*d,cos(d*.9+s*60.)*.045*d,-d);
}
void main(){
  float t=smoothstep(aSeed*.45,aSeed*.45+.55,uMorph),fa,fb;
  vec3 a=stream(aPosA,aSeed,fa),b=stream(aPosB,aSeed,fb);
  float mid=4.*t*(1.-t);
  vec3 p=mix(a,b,t);
  float c=cos(mid*.9),s=sin(mid*.9);
  p.xz=mix(p.xz,mat2(c,-s,s,c)*p.xz,mid);
  p+=flow(p*.55+aSeed*3.)*mid*(1.3+aSeed*1.7);p.y+=mid*(aSeed-.35)*1.6;
  vec3 away=normalize(flow(vec3(aSeed*91.,aSeed*57.,aSeed*33.))+vec3(0.,.15,0.));
  p+=away*uScatter*(2.+aSeed*9.);
  vec4 w=modelMatrix*vec4(p,1.);
  vec3 rel=w.xyz-uRayO;vec3 off=rel-uRayD*dot(rel,uRayD);float r=length(off);
  float push=uPush*exp(-r*r*2.2);
  w.xyz+=normalize(off+vec3(1e-4))*push*(.35+aSeed*.6);
  vec4 v=viewMatrix*w;gl_Position=projectionMatrix*v;
  float size=mix(aNormA.w*fa,aNormB.w*fb,t)*(.72+.56*fract(aSeed*71.))*(1.+mid*.15)*(1.-uScatter*.4);
  gl_PointSize=max(size>.02?1.2:0.,size*uSize*uScale/max(.1,-v.z));
  if(size<=.02)gl_Position=vec4(2.,2.,2.,1.);
  vNormal=normalize(mat3(modelMatrix)*normalize(mix(aNormA.xyz,aNormB.xyz,t)+1e-4));
  vAccent=mix(max(aPosA.w,0.)*uAccentA,max(aPosB.w,0.)*uAccentB,t);
  vHeat=mid*(.4+.6*aSeed)+push*.9;vWorld=w.xyz;
}`;
export const GRAIN_FRAGMENT = /* glsl */`precision highp float;
in vec3 vNormal;in float vAccent;in vec3 vWorld;in float vHeat;out vec4 o;
uniform vec3 uBody,uAccent;uniform float uFog,uGlow;${SKY}
void main(){
  vec2 q=gl_PointCoord*2.-1.;q.y=-q.y;float r=dot(q,q);if(r>1.)discard;
  vec3 view=normalize(cameraPosition-vWorld);
  vec3 right=normalize(cross(vec3(0.,1.,0.),view)),up=cross(view,right);
  vec3 ball=right*q.x+up*q.y+view*sqrt(1.-r);
  vec3 n=normalize(vNormal*1.35+ball);
  // The sky's sun often sits behind the subject; the key light comes round to model it.
  vec3 key=normalize(uSunDir+vec3(0.,.22,.62));
  float lit=max(dot(n,key),0.),wrap=max(dot(n,key)*.5+.5,0.);
  vec3 ambient=mix(uShade*.82,mix(uZenith,uHorizon,.6),n.y*.5+.5);
  vec3 base=mix(uBody,uAccent,clamp(vAccent,0.,1.));
  vec3 c=base*(ambient*(.2+.5*wrap)+uSun*lit*lit*1.15);
  float rim=pow(1.-max(dot(normalize(vNormal+.35*ball),view),0.),3.);
  c+=mix(uHorizon,uSun,.5)*rim*.28;
  c+=uAccent*clamp(vAccent,0.,1.)*uGlow;
  c+=mix(uSun,uAccent,.45)*vHeat*.35;
  float dist=length(cameraPosition-vWorld);
  c=mix(c,skyColor(-view),1.-exp(-pow(dist*uFog,2.)));
  o=vec4(c,1.);
}`;

export const LINE_VERTEX = /* glsl */`out vec2 vUv;out vec3 vWorld;void main(){vUv=uv;vec4 w=modelMatrix*vec4(position,1.);vWorld=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
export const LINE_FRAGMENT = /* glsl */`precision highp float;in vec2 vUv;in vec3 vWorld;out vec4 o;
uniform vec3 uColor;uniform float uShow,uTime,uDash,uFlow,uGain;
void main(){
  if(vUv.x>uShow||uShow<.002)discard;
  if(uDash>0.&&fract(vUv.x*uDash)>.45)discard;
  float head=uFlow>0.?pow(fract(vUv.x-uTime*uFlow),14.):0.;
  float tip=smoothstep(.06,0.,uShow-vUv.x)*step(uShow,.995);
  o=vec4(uColor*(uGain+head*2.8+tip*3.),1.);
}`;

/** Low-resolution raymarch of one cloud deck, clipped by the scene's depth. */
export const CLOUD_FRAGMENT = /* glsl */`precision highp float;precision highp sampler3D;
in vec2 vUv;out vec4 o;uniform sampler3D uNoise;uniform sampler2D uDepth;uniform mat4 uInverse;uniform vec3 uEye;
uniform float uTime,uBase,uTop,uCover,uDrift;uniform int uSteps;${SKY}
float density(vec3 p,bool fine){
  float h=(p.y-uBase)/(uTop-uBase);if(h<0.||h>1.)return 0.;
  vec3 q=p+vec3(uTime*.16,0.,-uDrift);
  float n=texture(uNoise,q*vec3(.034,.07,.034)).r;
  float shape=smoothstep(0.,.18,h)*smoothstep(1.,.35,h);
  float d=n*.72+texture(uNoise,q*vec3(.11,.14,.11)+.37).r*.36;
  if(fine)d-=(1.-texture(uNoise,q*.42).r)*.17;
  return clamp((d*(.55+.45*shape)-(1.-uCover))*3.6,0.,1.)*shape;
}
void main(){
  float z=texture(uDepth,vUv).r;vec4 f=uInverse*vec4(vUv*2.-1.,1.,1.);vec3 d=normalize(f.xyz/f.w-uEye);
  float limit=70.;if(z<.99998){vec4 w=uInverse*vec4(vec3(vUv,z)*2.-1.,1.);limit=length(w.xyz/w.w-uEye);}
  float a=(uBase-uEye.y)/d.y,b=(uTop-uEye.y)/d.y,near=min(a,b),far=max(a,b);
  if(abs(d.y)<1e-4){near=0.;far=(uEye.y>uBase&&uEye.y<uTop)?limit:-1.;}
  near=max(near,0.);far=min(far,limit);
  if(far<=near){o=vec4(0.);return;}
  far=min(far,near+44.);
  float n=float(uSteps),step_=(far-near)/n,j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  vec3 c=vec3(0.);float T=1.;vec3 lightStep=uSunDir*.75+vec3(0.,.25,0.);
  for(int i=0;i<uSteps;i++){
    float t=near+(float(i)+j)*step_;vec3 p=uEye+d*t;float s=density(p,true);
    if(s>.004){
      float shade=density(p+lightStep,false)*.65+density(p+lightStep*2.4,false)*.35;
      float light=exp(-shade*3.4),powder=.55+.45*(1.-exp(-s*5.));
      float high=clamp((p.y-uBase)/(uTop-uBase),0.,1.);
      vec3 k=mix(uShade*.8,mix(uHorizon,uZenith,.3),.12+.5*high+.25*light)*.9+uSun*light*powder*(.5+.5*high)*.62;
      k+=uSun*pow(max(dot(d,uSunDir),0.),10.)*.35*(1.-s);
      k=mix(k,skyColor(normalize(vec3(d.x,max(d.y,.015),d.z))),1.-exp(-t*t*.00062));
      float al=1.-exp(-s*step_*1.5);c+=T*al*k;T*=1.-al;if(T<.015)break;
    }
  }
  o=vec4(c,1.-T);
}`;

export const BRIGHT_FRAGMENT = /* glsl */`precision highp float;in vec2 vUv;out vec4 o;uniform sampler2D uMap;uniform vec2 uTexel;uniform float uKnee;
void main(){vec3 c=vec3(0.);for(int x=0;x<2;x++)for(int y=0;y<2;y++)c+=min(texture(uMap,vUv+(vec2(x,y)-.5)*uTexel*2.).rgb,vec3(6.));c*=.25;float l=max(c.r,max(c.g,c.b));o=vec4(c*smoothstep(uKnee,uKnee+.7,l),1.);}`;
export const BLUR_FRAGMENT = /* glsl */`precision highp float;in vec2 vUv;out vec4 o;uniform sampler2D uMap;uniform vec2 uStep;
void main(){vec3 c=texture(uMap,vUv).rgb*.227;c+=(texture(uMap,vUv+uStep*1.385).rgb+texture(uMap,vUv-uStep*1.385).rgb)*.316;c+=(texture(uMap,vUv+uStep*3.231).rgb+texture(uMap,vUv-uStep*3.231).rgb)*.0703;o=vec4(c,1.);}`;

export const FINAL_FRAGMENT = /* glsl */`precision highp float;in vec2 vUv;out vec4 o;
uniform sampler2D uScene,uClouds,uBloom,uWide;uniform vec2 uCloudTexel;uniform float uRush,uTime,uGlowMix;uniform vec2 uLens;uniform float uLensPower,uAspect;
vec3 world(vec2 uv){
  vec4 c=texture(uClouds,uv)*.36;vec2 t=uCloudTexel;
  c+=(texture(uClouds,uv+vec2(t.x,t.y)*.8)+texture(uClouds,uv+vec2(-t.x,t.y)*.8)+texture(uClouds,uv+vec2(t.x,-t.y)*.8)+texture(uClouds,uv-vec2(t.x,t.y)*.8))*.16;
  return texture(uScene,uv).rgb*(1.-c.a)+c.rgb;
}
float n2(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){
  vec2 c=vUv-.5;float r=dot(c,c);
  // Scroll speed pulls the frame through a wide lens; the pointer carries a small one.
  vec2 l=(vUv-uLens)*vec2(uAspect,1.);float lens=exp(-dot(l,l)*26.)*uLensPower;
  vec2 uv=vUv-c*r*uRush*.35-l*lens*.14/vec2(uAspect,1.);
  float ca=(r*(.004+uRush*.06)+lens*.012);vec2 dir=normalize(c+1e-5);
  vec3 col;
  if(uRush>.02){col=vec3(0.);for(int i=0;i<5;i++){float k=float(i)/4.;vec2 s=uv-c*uRush*.07*k;vec3 w=world(s+dir*ca*(1.-k)),v=world(s-dir*ca*(1.-k));col+=vec3(w.r,(w.g+v.g)*.5,v.b);}col*=.2;}
  else{vec3 w=world(uv);col=vec3(world(uv+dir*ca).r,w.g,world(uv-dir*ca).b);}
  col+=(texture(uBloom,uv).rgb*.55+texture(uWide,uv).rgb*.5)*uGlowMix;
  col*=1.-r*.28;
  col=mix(col,.82+.18*(1.-exp(-(col-.82)/.18)),step(.82,col));
  col=mix(col*12.92,1.055*pow(max(col,0.),vec3(1./2.4))-.055,step(.0031308,col));
  col+=(n2(vUv*917.+fract(uTime*7.))-.5)*.022;
  o=vec4(col,1.);
}`;
