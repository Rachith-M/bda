import * as THREE from "three";

/** A snapshot of the previous GPU composition; no DOM/data screenshots or new context. */
export function createSceneTransition(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
  const uniforms = { uFrame: { value: null as THREE.Texture | null }, uProgress: { value: 1 },uCenter:{value:new THREE.Vector2(.5,.5)},uAperture:{value:0},uAspect:{value:1} };
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `uniform sampler2D uFrame;uniform float uProgress,uAperture,uAspect;uniform vec2 uCenter;varying vec2 vUv;
      void main(){float field=vUv.x*.76+(1.-vUv.y)*.24;
        vec2 delta=(vUv-uCenter)*vec2(uAspect,1.);
        float radius=length(delta),reach=length(vec2(max(uCenter.x,1.-uCenter.x)*uAspect,max(uCenter.y,1.-uCenter.y)));
        field=mix(field,radius/max(.01,reach),uAperture);
        float clock=uProgress*uProgress*(3.-2.*uProgress);
        float reveal=smoothstep(field-.18,field+.18,clock*1.36-.18);
        vec3 previous=texture2D(uFrame,vUv).rgb;
        gl_FragColor=vec4(previous,1.-reveal);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  });
  const curtain = new THREE.Mesh(new THREE.PlaneGeometry(2,2), material);
  curtain.frustumCulled=false;curtain.renderOrder=1000;curtain.visible=false;scene.add(curtain);
  const size = new THREE.Vector2();
  let targets:THREE.WebGLRenderTarget[] = [],current=0;
  const release=()=>{targets.forEach(t=>t.dispose());targets=[];uniforms.uFrame.value=null;};
  return {
    capture(camera: THREE.Camera, center?:THREE.Vector2) {
      renderer.getDrawingBufferSize(size);
      uniforms.uAspect.value=size.x/size.y;uniforms.uAperture.value=center?1:0;
      if(center)uniforms.uCenter.value.copy(center);
      if(!targets.length || targets[0].width!==size.x || targets[0].height!==size.y){
        curtain.visible=false;release();
        const type=renderer.extensions.has("EXT_color_buffer_float")?THREE.HalfFloatType:THREE.UnsignedByteType;
        targets=[new THREE.WebGLRenderTarget(size.x,size.y,{type}),new THREE.WebGLRenderTarget(size.x,size.y,{type})];
      }
      // Ping-pong avoids reading from the active target during interrupted wipes.
      current=1-current;renderer.setRenderTarget(targets[current]);renderer.render(scene,camera);renderer.setRenderTarget(null);
      uniforms.uFrame.value=targets[current].texture;uniforms.uProgress.value=0;curtain.visible=true;
    },
    update(dt:number,motion:boolean){
      uniforms.uProgress.value=motion?Math.min(1,uniforms.uProgress.value+dt/.85):1;
      curtain.visible=uniforms.uProgress.value<1;
      return uniforms.uProgress.value;
    },
    finish(){uniforms.uProgress.value=1;curtain.visible=false;},
    progress(){return uniforms.uProgress.value;},
    resize(){uniforms.uProgress.value=1;curtain.visible=false;release();},
    dispose(){release();curtain.geometry.dispose();material.dispose();scene.remove(curtain);},
  };
}
