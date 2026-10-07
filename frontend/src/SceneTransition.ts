import * as THREE from "three";

/** A snapshot of the previous GPU composition; no DOM/data screenshots or new context. */
export function createSceneTransition(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
  const uniforms = { uFrame: { value: null as THREE.Texture | null }, uProgress: { value: 1 } };
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `uniform sampler2D uFrame;uniform float uProgress;varying vec2 vUv;
      void main(){float field=vUv.x*.76+(1.-vUv.y)*.24;
        float reveal=smoothstep(field-.12,field+.12,uProgress*1.24-.12);
        vec3 previous=texture2D(uFrame,vUv).rgb;
        gl_FragColor=vec4(previous,1.-reveal);}`,
  });
  const curtain = new THREE.Mesh(new THREE.PlaneGeometry(2,2), material);
  curtain.frustumCulled=false;curtain.renderOrder=1000;curtain.visible=false;scene.add(curtain);
  const size = new THREE.Vector2();
  let texture: THREE.FramebufferTexture | null = null;
  return {
    capture(camera: THREE.Camera) {
      renderer.getDrawingBufferSize(size);
      if(!texture || texture.image.width!==size.x || texture.image.height!==size.y){
        curtain.visible=false;texture?.dispose();texture=new THREE.FramebufferTexture(size.x,size.y);
        texture.minFilter=texture.magFilter=THREE.LinearFilter;
      }
      // Capture after rendering, before the default framebuffer is discarded.
      // An interrupted wipe is composited first, so rapid navigation stays continuous.
      renderer.render(scene,camera);renderer.copyFramebufferToTexture(texture);
      uniforms.uFrame.value=texture;uniforms.uProgress.value=0;curtain.visible=true;
    },
    update(dt:number,motion:boolean){
      uniforms.uProgress.value=motion?Math.min(1,uniforms.uProgress.value+dt/.85):1;
      curtain.visible=uniforms.uProgress.value<1;
      return uniforms.uProgress.value;
    },
    finish(){uniforms.uProgress.value=1;curtain.visible=false;},
    resize(){uniforms.uProgress.value=1;curtain.visible=false;texture?.dispose();texture=null;uniforms.uFrame.value=null;},
    dispose(){texture?.dispose();curtain.geometry.dispose();material.dispose();scene.remove(curtain);},
  };
}
