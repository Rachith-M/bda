import * as THREE from "three";

/** Optical apertures identify the focused connection's endpoints. No data encoding. */
export function createRouteFocus(parent: THREE.Group) {
  const uniforms = {
    uTime: { value: 0 }, uFocus: { value: 0 },
    uOrigin: { value: new THREE.Vector2() }, uDestination: { value: new THREE.Vector2() },
  };
  // Two quads in one draw; positions are updated through uniforms, without allocation.
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute([
    -1,-1,0, 1,-1,0, 1,1,0, -1,1,0, -1,-1,0, 1,-1,0, 1,1,0, -1,1,0,
  ], 3));
  geometry.setAttribute("aEndpoint", new THREE.Float32BufferAttribute([0,0,0,0,1,1,1,1], 1));
  geometry.setIndex([0,1,2,0,2,3,4,5,6,4,6,7]);
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `attribute float aEndpoint;uniform vec2 uOrigin;uniform vec2 uDestination;
      varying vec2 vPosition;varying float vEndpoint;
      void main(){vPosition=position.xy;vEndpoint=aEndpoint;
        vec2 center=mix(uOrigin,uDestination,aEndpoint);
        vec3 p=vec3(center.x+position.x*.58,.64,center.y+position.y*.58);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader: `uniform float uTime;uniform float uFocus;varying vec2 vPosition;varying float vEndpoint;
      float ring(float r,float radius,float width){return 1.-smoothstep(width,width+fwidth(r)*1.2,abs(r-radius));}
      void main(){float r=length(vPosition);float angle=atan(vPosition.y,vPosition.x);
        float ticks=step(.83,fract(angle/6.283185*32.));
        float aperture=ring(r,.63,.005)*.5+ring(r,.78,.012)*ticks*.7;
        float blades=step(.48,abs(sin(angle*2.+uTime*.12+vEndpoint)));
        aperture+=ring(r,.48,.012)*blades;
        float sweep=pow(.5+.5*cos(angle-uTime*.45-vEndpoint*3.),18.);
        float halo=exp(-pow((r-.48)*18.,2.))*.08;
        float alpha=(aperture*(.48+.52*sweep)+halo)*uFocus;
        if(alpha<.002)discard;
        gl_FragColor=vec4(mix(vec3(.68,.8,.94),vec3(1.,.8,.5),sweep),alpha);}`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false; mesh.visible = false; parent.add(mesh);
  let target = 0, focused = "";
  const state = { code: "", strength: 0, origin: uniforms.uOrigin.value, destination: uniforms.uDestination.value };
  return {
    visible(value: boolean) { if (!value) mesh.visible = false; },
    focus(code: string, origin?: [number, number], destination?: [number, number]) {
      target = origin && destination ? 1 : 0;
      if (origin && destination) {
        if (code !== focused) uniforms.uFocus.value = 0;
        uniforms.uOrigin.value.set(...origin); uniforms.uDestination.value.set(...destination);
      }
      focused = code;
    },
    clear() { target = 0; focused = ""; uniforms.uFocus.value = 0; mesh.visible = false; },
    update(time: number, damping: number) {
      uniforms.uTime.value = time;
      uniforms.uFocus.value += (target - uniforms.uFocus.value) * damping;
      mesh.visible = uniforms.uFocus.value > .002;
      state.code = focused; state.strength = uniforms.uFocus.value;
      return state;
    },
    // Geometry/material are owned by the parent renderer's disposal traversal.
  };
}
