import * as THREE from "three";

/** A smooth, twisted metal band; an illustration rather than a data mark. */
export function ribbonGeometry(radius:number,width:number,twists=3,segments=240) {
  const positions:number[]=[],uvs:number[]=[],indices:number[]=[],across=8;
  for(let i=0;i<=segments;i++){
    const u=i/segments*Math.PI*2;
    for(let j=0;j<=across;j++){
      const v=(j/across-.5)*width,angle=u*twists;
      const r=radius+v*Math.cos(angle);
      positions.push(r*Math.cos(u),r*Math.sin(u),v*Math.sin(angle));uvs.push(i/segments,j/across);
      if(i<segments&&j<across){const a=i*(across+1)+j,b=a+across+1;indices.push(a,b,a+1,b,b+1,a+1);}
    }
  }
  const geometry=new THREE.BufferGeometry();geometry.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute("uv",new THREE.Float32BufferAttribute(uvs,2));geometry.setIndex(indices);geometry.computeVertexNormals();return geometry;
}
