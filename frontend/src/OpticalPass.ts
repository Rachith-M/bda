import * as THREE from "three";

/** HDR light diffusion in the existing context. DOM text never enters this pass. */
export function createOpticalPass(renderer: THREE.WebGLRenderer) {
  const supported = renderer.extensions.has("EXT_color_buffer_float");
  const picture = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 2 });
  const horizontal = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  const vertical = horizontal.clone();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  const screen = new THREE.Scene(); screen.add(quad);
  const camera = new THREE.Camera();
  const vertexShader = "varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}";
  const diffusion = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, toneMapped: false, vertexShader,
    uniforms: { uPicture: { value: picture.texture }, uStep: { value: new THREE.Vector2() }, uThreshold: { value: 1 } },
    fragmentShader: `varying vec2 vUv;uniform sampler2D uPicture;uniform vec2 uStep;uniform float uThreshold;
      vec3 light(vec2 p){vec3 c=texture2D(uPicture,p).rgb;float l=max(max(c.r,c.g),c.b);
        return c*mix(1.,smoothstep(.78,1.8,l),uThreshold);}
      void main(){vec3 c=light(vUv)*.227027;
        c+=(light(vUv+uStep*1.384615)+light(vUv-uStep*1.384615))*.316216;
        c+=(light(vUv+uStep*3.230769)+light(vUv-uStep*3.230769))*.070270;
        gl_FragColor=vec4(c,1.);}`,
  });
  const finish = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, vertexShader,
    uniforms: { uPicture: { value: picture.texture }, uLight: { value: vertical.texture } },
    fragmentShader: `varying vec2 vUv;uniform sampler2D uPicture,uLight;
      void main(){vec3 c=texture2D(uPicture,vUv).rgb;
        c+=texture2D(uLight,vUv).rgb*.19;
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  let enabled = false;
  return {
    resize(width: number, height: number) {
      // Phones retain the direct path: fewer buffers and no extra fill-rate cost.
      enabled = supported && width >= 900;
      const ratio = renderer.getPixelRatio();
      picture.setSize(enabled ? Math.round(width * ratio) : 1, enabled ? Math.round(height * ratio) : 1);
      horizontal.setSize(enabled ? Math.max(1, Math.round(width * ratio / 4)) : 1, enabled ? Math.max(1, Math.round(height * ratio / 4)) : 1);
      vertical.setSize(horizontal.width, horizontal.height);
    },
    render(scene: THREE.Scene, view: THREE.Camera, diffuse = true) {
      if (!enabled || !diffuse) { renderer.setRenderTarget(null); renderer.render(scene, view); return; }
      renderer.setRenderTarget(picture); renderer.render(scene, view);
      quad.material = diffusion; diffusion.uniforms.uPicture.value = picture.texture;
      diffusion.uniforms.uThreshold.value = 1; diffusion.uniforms.uStep.value.set(2 / picture.width, 0);
      renderer.setRenderTarget(horizontal); renderer.render(screen, camera);
      diffusion.uniforms.uPicture.value = horizontal.texture; diffusion.uniforms.uThreshold.value = 0;
      diffusion.uniforms.uStep.value.set(0, 1 / horizontal.height);
      renderer.setRenderTarget(vertical); renderer.render(screen, camera);
      quad.material = finish; renderer.setRenderTarget(null); renderer.render(screen, camera);
    },
    enabled: () => enabled,
    dispose() { picture.dispose(); horizontal.dispose(); vertical.dispose(); quad.geometry.dispose(); diffusion.dispose(); finish.dispose(); },
  };
}
