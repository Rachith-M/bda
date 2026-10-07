import * as THREE from "three";

export const DEPARTURE_DURATION = 3.2;

// A perspective runway and a thread that lands on a calibrated world-space curve.
// All three draws share the existing renderer and active-time clock.
export function createNightDeparture(scene: THREE.Scene) {
  const uniforms = {
    uRegion: { value: new THREE.Vector4(.38, .14, .59, .7) },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uLift: { value: 0 }, uMorph: { value: 0 }, uTime: { value: 0 },
    uGround: { value: 0 }, uLights: { value: 0 }, uThread: { value: 0 },
    uWorld: { value: new THREE.Matrix4() },
  };
  const runway = `uniform vec4 uRegion;uniform float uLift;
    vec2 runwayPoint(float t,float side){
      float d=pow(1.-t,1.35);
      float nearY=.035+uLift*.24;float horizon=.86-uLift*.18;
      vec2 p=vec2(.5+side*(.36*d+.008),mix(horizon,nearY,d));
      return (uRegion.xy+p*uRegion.zw)*2.-1.;
    }`;
  const floorMaterial = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,.99,1.);}`,
    fragmentShader: `varying vec2 vUv;uniform vec4 uRegion;uniform float uLift,uGround,uTime;
      void main(){
        vec2 p=(vUv-uRegion.xy)/uRegion.zw;
        float nearY=.035+uLift*.24;float horizon=.86-uLift*.18;
        float d=clamp((horizon-p.y)/(horizon-nearY),0.,1.);
        float x=abs(p.x-.5);float edge=.36*d+.008;
        float lane=1.-smoothstep(edge*.7,edge*1.55+.025,x);
        float bounds=smoothstep(0.,.08,p.y)*(1.-smoothstep(.94,1.,p.y))*
          smoothstep(0.,.05,p.x)*(1.-smoothstep(.95,1.,p.x));
        float rim=exp(-pow((x-edge)*80.,2.))*d;
        float reflection=exp(-pow((x-edge*.9)*23.,2.))*d*d;
        float texture=sin(p.y*480.+sin(p.x*91.)*.8)*.5+.5;
        float center=exp(-pow(x*330.,2.))*d*
          pow(.5+.5*cos(12./max(d,.08)-uTime*.5),22.);
        float haze=exp(-pow((p.y-horizon)*22.,2.))*exp(-pow((p.x-.5)*2.,2.));
        vec3 color=vec3(.019,.03,.047)*lane;
        color+=vec3(.055,.085,.12)*haze+vec3(.15,.13,.095)*rim*.35;
        color+=vec3(.12,.095,.06)*reflection*(.5+texture*.18);
        color+=vec3(.23,.26,.29)*center*.45;
        gl_FragColor=vec4(color,bounds*uGround*(lane*.8+haze*.5));
      }`,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), floorMaterial);
  floor.frustumCulled = false; floor.renderOrder = -900; scene.add(floor);

  const lampGeometry = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(2, 2);
  lampGeometry.index = quad.index; lampGeometry.attributes = { ...quad.attributes };
  const lamps = new Float32Array(80 * 2);
  for (let i = 0; i < 80; i++) { lamps[i * 2] = (i % 40) / 40; lamps[i * 2 + 1] = i < 40 ? -1 : 1; }
  lampGeometry.setAttribute("aRunway", new THREE.InstancedBufferAttribute(lamps, 2));
  lampGeometry.instanceCount = 80;
  const lampMaterial = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthTest: false, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: `${runway}uniform vec2 uResolution;attribute vec2 aRunway;
      varying vec2 vPoint;varying float vDepth;
      void main(){vPoint=position.xy;vDepth=pow(1.-aRunway.x,1.35);
        vec2 center=runwayPoint(aRunway.x,aRunway.y);
        vec2 radius=vec2(5.+vDepth*10.,3.+vDepth*5.)*2./uResolution;
        gl_Position=vec4(center+position.xy*radius,0.,1.);}`,
    fragmentShader: `uniform float uLights;varying vec2 vPoint;varying float vDepth;
      void main(){float r=length(vPoint);float halo=exp(-r*r*5.)*.28;
        float core=exp(-dot(vPoint*vec2(2.2,3.),vPoint*vec2(2.2,3.))*2.5);
        vec3 color=vec3(.65,.47,.25)*halo+vec3(.97,.98,1.)*core;
        gl_FragColor=vec4(color,(1.-smoothstep(.7,1.,r))*uLights*(.3+vDepth*.7));}`,
  });
  const lights = new THREE.Mesh(lampGeometry, lampMaterial);
  lights.frustumCulled = false; lights.renderOrder = 100; scene.add(lights);

  const segments = 128;
  const positions = new Float32Array((segments + 1) * 2 * 3);
  const nextPositions = new Float32Array(positions.length);
  const along = new Float32Array((segments + 1) * 2);
  const sides = new Float32Array(along.length);
  const indices: number[] = [];
  for (let i = 0; i <= segments; i++) {
    for (let j = 0; j < 2; j++) { along[i * 2 + j] = i / segments; sides[i * 2 + j] = j ? 1 : -1; }
    if (i < segments) { const a = i * 2; indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const threadGeometry = new THREE.BufferGeometry();
  threadGeometry.setAttribute("position", new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  threadGeometry.setAttribute("aNext", new THREE.BufferAttribute(nextPositions, 3).setUsage(THREE.DynamicDrawUsage));
  threadGeometry.setAttribute("aAlong", new THREE.BufferAttribute(along, 1));
  threadGeometry.setAttribute("aSide", new THREE.BufferAttribute(sides, 1));
  threadGeometry.setIndex(indices);
  const threadMaterial = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthTest: false, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide,
    vertexShader: `${runway}uniform vec2 uResolution;uniform float uMorph;uniform mat4 uWorld;
      attribute vec3 aNext;attribute float aAlong,aSide;varying float vAlong,vSide;
      vec2 destination(vec3 p){vec4 clip=projectionMatrix*viewMatrix*uWorld*vec4(p,1.);return clip.xy/clip.w;}
      void main(){
        vAlong=aAlong;vSide=aSide;
        vec2 from=runwayPoint(aAlong,-1.);
        vec2 to=destination(position);
        vec2 center=mix(from,to,uMorph);
        vec2 tangent=mix(runwayPoint(min(1.,aAlong+.005),-1.)-from,destination(aNext)-to,uMorph);
        tangent=normalize(tangent*uResolution+vec2(.00001));
        vec2 normal=vec2(-tangent.y,tangent.x);
        gl_Position=vec4(center+normal*aSide*3.8*2./uResolution,0.,1.);
      }`,
    fragmentShader: `uniform float uThread,uMorph,uTime;varying float vAlong,vSide;
      void main(){float edge=exp(-vSide*vSide*4.);float core=exp(-vSide*vSide*45.);
        float passage=exp(-pow((vAlong-clamp((uTime-.3)/2.5,0.,1.))*13.,2.));
        vec3 color=mix(vec3(.5,.58,.7),vec3(.85,.65,.37),uMorph);
        color+=vec3(.5,.43,.27)*(core+passage);
        gl_FragColor=vec4(color,uThread*edge*(.45+core*.5+passage*.6));}`,
  });
  const thread = new THREE.Mesh(threadGeometry, threadMaterial);
  thread.frustumCulled = false; thread.renderOrder = 101; scene.add(thread);
  let route = "";
  const point = new THREE.Vector3();
  const smooth = THREE.MathUtils.smoothstep;
  return {
    resize(width: number, height: number) {
      uniforms.uResolution.value.set(width, height);
      const narrow = width < 700;
      const left = narrow ? 22 : width * .38, right = width - (narrow ? 22 : 40);
      const top = narrow ? 182 : 82, bottom = height - (narrow ? 385 : 76);
      uniforms.uRegion.value.set(left / width, 1 - bottom / height, (right - left) / width, (bottom - top) / height);
    },
    route(code: string, curve?: THREE.CubicBezierCurve3) {
      route = curve ? code : "";
      if (!curve) return;
      for (let i = 0; i <= segments; i++) {
        curve.getPoint(i / segments, point);
        for (let j = 0; j < 2; j++) point.toArray(positions, (i * 2 + j) * 3);
        curve.getPoint(Math.min(1, (i + 1) / segments), point);
        for (let j = 0; j < 2; j++) point.toArray(nextPositions, (i * 2 + j) * 3);
      }
      threadGeometry.attributes.position.needsUpdate = true; threadGeometry.attributes.aNext.needsUpdate = true;
    },
    update(time: number, active: boolean, matrix: THREE.Matrix4) {
      const reveal = smooth(time, 0, .3);
      uniforms.uTime.value = time; uniforms.uLift.value = smooth(time, .5, 1.7);
      uniforms.uMorph.value = smooth(time, .65, 2.55);
      uniforms.uGround.value = active ? reveal * (1 - smooth(time, 1.05, 2.1)) : 0;
      uniforms.uLights.value = active ? reveal * (1 - smooth(time, .9, 1.85)) : 0;
      uniforms.uThread.value = active && route ? smooth(time,.3,.65) * (1 - smooth(time, 2.65, DEPARTURE_DURATION))*.65 : 0;
      uniforms.uWorld.value.copy(matrix);
      floor.visible = uniforms.uGround.value > .001;
      lights.visible = uniforms.uLights.value > .001;
      thread.visible = uniforms.uThread.value > .001;
    },
    routeCode() { return route; },
    morph() { return uniforms.uMorph.value; },
    dispose() {
      for (const object of [floor, lights, thread]) { object.geometry.dispose(); object.material.dispose(); scene.remove(object); }
    },
  };
}
