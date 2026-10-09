import * as THREE from "three";

/** Thin optical foil following an actual connection. Width encodes no quantity. */
export function createRouteRibbon(curve:THREE.Curve<THREE.Vector3>,time:{value:number},phase:number,ribbonWidth=.25) {
  const segments=96,across=8,positions:number[]=[],uvs:number[]=[],indices:number[]=[];
  const frames=curve.computeFrenetFrames(segments,false),point=new THREE.Vector3();
  for(let i=0;i<=segments;i++){
    const u=i/segments,width=Math.pow(Math.sin(Math.PI*u),.65)*ribbonWidth;
    for(let j=0;j<=across;j++){
      curve.getPoint(u,point);const offset=(j/across-.5)*width;
      point.addScaledVector(frames.normals[i],offset*Math.cos(u*Math.PI*1.5+phase));
      point.addScaledVector(frames.binormals[i],offset*Math.sin(u*Math.PI*1.5+phase));
      positions.push(point.x,point.y,point.z);uvs.push(u,j/across);
      if(i<segments&&j<across){const a=i*(across+1)+j,b=a+across+1;indices.push(a,b,a+1,b,b+1,a+1);}
    }
  }
  const geometry=new THREE.BufferGeometry();geometry.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute("uv",new THREE.Float32BufferAttribute(uvs,2));geometry.setIndex(indices);geometry.computeVertexNormals();
  const material=new THREE.MeshPhysicalMaterial({color:"#b5c8de",metalness:.86,roughness:.31,clearcoat:.7,clearcoatRoughness:.25,side:THREE.DoubleSide,transparent:true,opacity:.62,depthWrite:false,envMapIntensity:1.25});
  material.onBeforeCompile=shader=>{
    shader.uniforms.uSignalTime=time;shader.uniforms.uSignalPhase={value:phase};
    shader.vertexShader="varying vec2 vSignalUv;\n"+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\nvSignalUv=uv;");
    shader.fragmentShader="uniform float uSignalTime;uniform float uSignalPhase;varying vec2 vSignalUv;\n"+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace("#include <color_fragment>",`#include <color_fragment>
      float seam=pow(abs(vSignalUv.y-.5)*2.,8.);
      float weavePhase=vSignalUv.y*75.+vSignalUv.x*20.;
      float weave=.5+.5*sin(weavePhase)*(1.-smoothstep(1.,3.141593,fwidth(weavePhase)));
      diffuseColor.a*=.45+seam*.55;diffuseColor.rgb*=.75+weave*.25;`);
    shader.fragmentShader=shader.fragmentShader.replace("#include <opaque_fragment>",`float sweep=pow(.5+.5*cos((vSignalUv.x-uSignalTime*.12-uSignalPhase)*6.283),18.);
      outgoingLight+=vec3(.6,.46,.28)*sweep*(.15+seam*.8);
      #include <opaque_fragment>`);
  };
  return new THREE.Mesh(geometry,material);
}
