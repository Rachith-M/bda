import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { machinedMetal } from "./InstrumentMaterials";

/** Authored instrument detail, deliberately independent of research values. */
export function createOpticalInstrument(radius: number, warm = false) {
  const group = new THREE.Group();
  const metal = machinedMetal(warm ? "#998064" : "#7c8e9e");
  const shape = new THREE.Shape(); shape.absarc(0, 0, radius, 0, Math.PI * 2, false);
  const hole = new THREE.Path(); hole.absarc(0, 0, radius * .89, 0, Math.PI * 2, true); shape.holes.push(hole);
  const housing = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, {
    depth: radius * .045, bevelEnabled: true, bevelSize: radius * .007,
    bevelThickness: radius * .008, bevelSegments: 2, curveSegments: 48,
  }), metal);
  group.add(housing);
  const inset = new THREE.Mesh(new THREE.RingGeometry(radius * .81, radius * .865, 96),
    new THREE.MeshStandardMaterial({color:"#111b25", metalness:.64, roughness:.5, side:THREE.DoubleSide}));
  inset.position.z = radius * .045 + .012; group.add(inset);
  const geometry = new THREE.BufferGeometry(), vertices: number[] = [];
  for (let i = 0; i < 72; i++) {
    const angle = i / 72 * Math.PI * 2;
    for (const r of [radius * (i % 6 === 0 ? .895 : .935), radius * .979])
      vertices.push(Math.cos(angle) * r, Math.sin(angle) * r, radius * .045 + .017);
  }
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  group.add(new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({color:warm?"#efcd9d":"#b7cadb", transparent:true, opacity:.65})));
  const screws = new THREE.InstancedMesh(new THREE.CircleGeometry(radius * .015, 12),
    new THREE.MeshStandardMaterial({color:"#25313d", metalness:.85, roughness:.4, side:THREE.DoubleSide}), 6);
  const pose = new THREE.Object3D();
  for(let i=0;i<6;i++) {
    const angle=(i+.5)/6*Math.PI*2;
    pose.position.set(Math.cos(angle)*radius*.915,Math.sin(angle)*radius*.915,radius*.045+.019);
    pose.updateMatrix(); screws.setMatrixAt(i,pose.matrix);
  }
  group.add(screws);
  return group; // Its parent owns geometry and materials, with no external assets.
}

/** Batch stationary method housings; moving cores/sections keep their own parents. */
export function combineStaticInstruments(instruments:THREE.Group[]) {
  const result=new THREE.Group();
  instruments.forEach(group=>group.updateWorldMatrix(true,true));
  for(const slot of [0,1,2]){
    const geometries=instruments.map(group=>{
      const object=group.children[slot] as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
      const geometry=object.geometry.clone().applyMatrix4(object.matrixWorld);
      const count=geometry.attributes.position.count,colors=new Float32Array(count*3);
      for(let i=0;i<count;i++)object.material.color.toArray(colors,i*3);
      geometry.setAttribute("color",new THREE.BufferAttribute(colors,3));return geometry;
    });
    const geometry=mergeGeometries(geometries)!;geometries.forEach(g=>g.dispose());
    const source=instruments[0].children[slot] as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
    const material=slot===0?machinedMetal("#ffffff",.36):source.material.clone();material.color.set("#ffffff");material.vertexColors=true;
    result.add(slot===2?new THREE.LineSegments(geometry,material):new THREE.Mesh(geometry,material));
  }
  const source=instruments[0].children[3] as THREE.InstancedMesh;
  const screws=new THREE.InstancedMesh(source.geometry.clone(),(source.material as THREE.Material).clone(),instruments.length*6);
  const matrix=new THREE.Matrix4();
  instruments.forEach((group,i)=>{const object=group.children[3] as THREE.InstancedMesh;for(let j=0;j<6;j++){object.getMatrixAt(j,matrix);matrix.premultiply(object.matrixWorld);screws.setMatrixAt(i*6+j,matrix);}});
  result.add(screws);
  instruments.forEach(group=>{group.removeFromParent();group.traverse(child=>{if(child instanceof THREE.Mesh||child instanceof THREE.Line){child.geometry.dispose();(Array.isArray(child.material)?child.material:[child.material]).forEach(m=>m.dispose());if(child instanceof THREE.InstancedMesh)child.dispose();}});});
  return result;
}
