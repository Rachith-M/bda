import * as THREE from "three";

/** A continuous screen-width light path on the actual 3D route curve. */
export function createRouteConnection(curve:THREE.Curve<THREE.Vector3>,clock:{value:number},phase:number) {
  const segments=128,positions:number[]=[],previous:number[]=[],next:number[]=[],along:number[]=[],sides:number[]=[],indices:number[]=[];
  const points=curve.getPoints(segments);
  for(let i=0;i<=segments;i++)for(let side=0;side<2;side++){
    points[i].toArray(positions,positions.length);
    points[Math.max(0,i-1)].toArray(previous,previous.length);
    points[Math.min(segments,i+1)].toArray(next,next.length);
    along.push(i/segments);sides.push(side?1:-1);
    if(side===0&&i<segments){const a=i*2;indices.push(a,a+2,a+1,a+1,a+2,a+3);}
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('aPrevious',new THREE.Float32BufferAttribute(previous,3));
  geometry.setAttribute('aNext',new THREE.Float32BufferAttribute(next,3));
  geometry.setAttribute('aAlong',new THREE.Float32BufferAttribute(along,1));
  geometry.setAttribute('aSide',new THREE.Float32BufferAttribute(sides,1));geometry.setIndex(indices);
  const focusColor=new THREE.Color('#f0d3aa');
  const uniforms={uTime:clock,uPhase:{value:phase},uResolution:{value:new THREE.Vector2(1,1)},uWidth:{value:4.5},uColor:{value:new THREE.Color('#bfd2e9')},uOpacity:{value:.8},uAvailable:{value:1},uFocus:{value:0},uSelectionAge:{value:2}};
  const material=new THREE.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,side:THREE.DoubleSide,
    vertexShader:`attribute vec3 aPrevious,aNext;attribute float aAlong,aSide;
      uniform vec2 uResolution;uniform float uWidth;varying float vAlong,vSide;
      void main(){
        vec4 center=projectionMatrix*modelViewMatrix*vec4(position,1.);
        vec4 before=projectionMatrix*modelViewMatrix*vec4(aPrevious,1.);
        vec4 after=projectionMatrix*modelViewMatrix*vec4(aNext,1.);
        vec2 tangent=(after.xy/after.w-before.xy/before.w)*uResolution;
        float lengthSquared=dot(tangent,tangent);
        tangent=lengthSquared>.000001?tangent*inversesqrt(lengthSquared):vec2(1.,0.);
        vec2 normal=vec2(-tangent.y,tangent.x);
        center.xy+=normal*aSide*uWidth/uResolution*center.w;
        gl_Position=center;vAlong=aAlong;vSide=aSide;
      }`,
    fragmentShader:`uniform float uTime,uPhase,uOpacity,uAvailable,uFocus,uSelectionAge;
      uniform vec3 uColor;varying float vAlong,vSide;
      void main(){
        float across=abs(vSide),aa=max(fwidth(vSide),.02);
        float core=1.-smoothstep(.22-aa*.5,.22+aa*.5,across);
        float halo=exp(-across*across*5.)*(1.-smoothstep(.8,1.,across))*.16;
        float phase=fract(uTime*.12+uPhase);
        float gate=smoothstep(0.,.05,phase)*(1.-smoothstep(.95,1.,phase));
        float flow=exp(-pow((vAlong-phase)*17.,2.))*gate;
        float arrival=exp(-pow((vAlong-uSelectionAge/1.1)*14.,2.))*(1.-step(1.1,uSelectionAge))*uFocus;
        float dashPhase=vAlong*24.,dashWidth=max(fwidth(dashPhase),.01);
        float dash=1.-smoothstep(.52-dashWidth,.52+dashWidth,fract(dashPhase));
        float alpha=(core*(.55+(flow*.3+arrival*.15)*uAvailable)+halo)*uOpacity*mix(dash,1.,uAvailable);
        if(alpha<.002)discard;
        vec3 color=mix(uColor,vec3(1.,.78,.46),(flow*.45+arrival*.35)*uAvailable);
        gl_FragColor=vec4(color,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh=new THREE.Mesh(geometry,material);mesh.frustumCulled=false;
  return {
    mesh,
    resize(width:number,height:number,ratio:number){uniforms.uResolution.value.set(width*ratio,height*ratio);uniforms.uWidth.value=4.5*ratio;},
    update(available:boolean,focus:number,opacity:number,growth:number,selectionAge:number){
      uniforms.uAvailable.value=available?1:0;uniforms.uFocus.value=focus;uniforms.uOpacity.value=opacity;uniforms.uSelectionAge.value=selectionAge;
      uniforms.uColor.value.set(available?'#bfd2e9':'#63728a').lerp(focusColor,focus);
      geometry.setDrawRange(0,Math.floor(segments*THREE.MathUtils.clamp(growth,0,1))*6);
    },
  };
}
