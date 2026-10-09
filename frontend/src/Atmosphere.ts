import * as THREE from "three";
import type { WorldChapter } from "./SpatialWorld";

/** Screen-space atmospheric light. Decorative; not weather or observational data. */
export function createAtmosphere(scene: THREE.Scene) {
  // Fixed texels keep neighbouring noise cells identical on every GPU. A sine
  // hash can round equivalent corner expressions differently and expose tiles.
  const noiseBytes=new Uint8Array(64*64);let seed=0x61c88647;
  for(let i=0;i<noiseBytes.length;i++){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;noiseBytes[i]=seed>>>24;}
  const noiseTexture=new THREE.DataTexture(noiseBytes,64,64,THREE.RedFormat);
  noiseTexture.wrapS=noiseTexture.wrapT=THREE.RepeatWrapping;
  noiseTexture.magFilter=THREE.LinearFilter;noiseTexture.minFilter=THREE.LinearMipmapLinearFilter;
  noiseTexture.generateMipmaps=true;noiseTexture.needsUpdate=true;
  const uniforms = {
    uTime: { value: 0 }, uAspect: { value: 1 }, uEntry: { value: 1 },
    uPointer: { value: new THREE.Vector2() }, uWarmth: { value: .25 },
    uCloudNoise:{value:noiseTexture},
  };
  const material = new THREE.ShaderMaterial({
    uniforms, depthTest: false, depthWrite: false,
    vertexShader: `varying vec2 vUv;
      void main(){vUv=uv;gl_Position=vec4(position.xy,.999,1.);}`,
    fragmentShader: `varying vec2 vUv;uniform float uTime;uniform float uAspect;
      uniform float uEntry;uniform float uWarmth;uniform vec2 uPointer;
      uniform sampler2D uCloudNoise;
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return texture2D(uCloudNoise,(i+f+.5)/64.).r;}
      float cloud(vec2 p){return noise(p)*.57+noise(p*2.03)*.28+noise(p*4.07)*.15;}
      void main(){
        vec2 p=vUv;float t=uTime*.045;
        vec2 center=vec2(.72,.43)+uPointer*vec2(.035,-.025);
        vec2 q=(p-center)*vec2(uAspect,1.);
        float radius=length(q/vec2(1.15,.7));
        float horizon=exp(-pow((radius-.72)*30.,2.));
        float air=sin(q.x*3.8+t+sin(q.y*3.-t))*.035;
        float strata=exp(-pow((q.y+.19+q.x*.19+air)*18.,2.));
        float strata2=exp(-pow((q.y+.22+q.x*.19+air)*31.,2.));
        float volume=exp(-dot(q*vec2(.75,1.7),q*vec2(.75,1.7))*2.);
        float right=smoothstep(.25,.65,p.x);
        vec3 ink=mix(vec3(.003,.0045,.008),vec3(.008,.015,.025),volume*.7);
        ink+=vec3(.015,.032,.057)*horizon*right*(.5+.5*uEntry);
        ink+=mix(vec3(.008,.015,.025),vec3(.023,.015,.007),uWarmth)*
             (strata*.52+strata2*.32)*right;
        float vapor=cloud(q*3.2+vec2(t,-t*.3));
        float bank=smoothstep(.46,.72,vapor)*exp(-pow((q.y+.2)*3.,2.))*right;
        ink+=mix(vec3(.014,.024,.035),vec3(.03,.021,.013),uWarmth)*bank;
        ink*=1.-smoothstep(.15,.7,vapor)*exp(-pow((q.y+.33)*5.,2.))*.18;
        float vignette=1.-.3*smoothstep(.2,.75,length(p-.5));
        // Fine display grain prevents banding without texture downloads.
        float grain=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);
        gl_FragColor=vec4(ink*vignette+(grain-.5)*.00012,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
      }`,
  });
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  backdrop.frustumCulled = false; backdrop.renderOrder = -1000; scene.add(backdrop);
  let warmth = .25;
  return {
    resize(width: number, height: number) { uniforms.uAspect.value = width / height; },
    update(time: number, pointerX: number, pointerY: number, chapter: WorldChapter, entry: number, dt: number, moving: boolean) {
      const target = chapter === "history" ? .9 : chapter === "method" ? .55 : .25;
      warmth += (target - warmth) * (moving ? 1 - Math.exp(-dt * 3) : 1);
      uniforms.uTime.value = time; uniforms.uPointer.value.set(pointerX, pointerY);
      uniforms.uWarmth.value = warmth; uniforms.uEntry.value = entry;
    },
    dispose() { noiseTexture.dispose();backdrop.geometry.dispose(); material.dispose(); scene.remove(backdrop); },
  };
}
