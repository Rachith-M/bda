import * as THREE from "three";
import { createOpticalInstrument } from "./OpticalInstrument";
import { machinedMetal } from "./InstrumentMaterials";

/** Close inspection of the existing calibrated arc; never substitutes geography. */
export function createRoutePortrait(parent: THREE.Group) {
  const root=new THREE.Group();parent.add(root);root.visible=false;
  const mounts=[createOpticalInstrument(.48,true),createOpticalInstrument(.48,true)];
  mounts.forEach(mount=>{mount.rotation.x=-Math.PI/2;root.add(mount);});
  const pedestals=mounts.map(()=>{
    const mesh=new THREE.Mesh(new THREE.CylinderGeometry(.32,.36,.26,48),machinedMetal("#354557",.42));
    root.add(mesh);return mesh;
  });
  const samples=Array.from({length:49},()=>new THREE.Vector3());
  const worldPoints=Array.from({length:49},()=>new THREE.Vector3());
  const endpointPoints=Array.from({length:16},()=>new THREE.Vector3()),endpointWorld=endpointPoints.map(()=>new THREE.Vector3());
  const center=new THREE.Vector3(),targetCenter=new THREE.Vector3(),eye=new THREE.Vector3();
  const candidate=new THREE.PerspectiveCamera(),test=new THREE.Vector3();
  const quaternion=new THREE.Quaternion(),baseEye=new THREE.Vector3(),baseQuaternion=new THREE.Quaternion();
  const lastEye=new THREE.Vector3(),switchEye=new THREE.Vector3(),lastQuaternion=new THREE.Quaternion(),switchQuaternion=new THREE.Quaternion();
  const lastOffset=new THREE.Vector2(),switchOffset=new THREE.Vector2();
  let switchBlend=1;
  let curve:THREE.CubicBezierCurve3|null=null,requested=false,blend=0;
  return {
    request(value:THREE.CubicBezierCurve3|null) {
      requested=!!value;
      if(value){
        if(curve&&curve!==value&&blend>.001){switchEye.copy(lastEye);switchQuaternion.copy(lastQuaternion);switchOffset.copy(lastOffset);switchBlend=0;}
        curve=value;
        value.getPoints(48).forEach((p,i)=>samples[i].copy(p));
        mounts[0].position.copy(value.v0);mounts[1].position.copy(value.v3);
        mounts.forEach(mount=>{mount.position.y=.39;});
        pedestals.forEach((mount,i)=>{mount.position.copy(i?value.v3:value.v0);mount.position.y=.24;});
        endpointPoints.forEach((p,i)=>{const endpoint=i<8?value.v0:value.v3,j=i%8;p.set(endpoint.x+(j%2?1:-1)*.62,j<4?.1:.66,endpoint.z+(Math.floor(j/2)%2?1:-1)*.62);});
      }
    },
    active(){return requested;},
    update(camera:THREE.PerspectiveCamera,width:number,height:number,damping:number,inspectorTop:number) {
      blend=THREE.MathUtils.lerp(blend,requested?1:0,damping);
      if(Math.abs(blend-(requested?1:0))<.001)blend=requested?1:0;
      root.visible=blend>.001;
      if(!curve||blend===0)return {blend,bounds:null};
      parent.updateWorldMatrix(true,false);
      samples.forEach((p,i)=>worldPoints[i].copy(p).applyMatrix4(parent.matrixWorld));
      endpointPoints.forEach((p,i)=>endpointWorld[i].copy(p).applyMatrix4(parent.matrixWorld));
      targetCenter.copy(worldPoints[0]).add(worldPoints[48]).multiplyScalar(.5);
      targetCenter.y+=.55;
      center.copy(targetCenter);
      const narrow=width<700;
      const safe={left:narrow?32:width*.41,right:width-(narrow?32:46),top:narrow?246:116,bottom:narrow?Math.max(300,inspectorTop-24):height-96};
      const bounds={left:Infinity,right:-Infinity,top:Infinity,bottom:-Infinity};
      candidate.fov=camera.fov;candidate.aspect=camera.aspect;candidate.near=camera.near;candidate.far=camera.far;candidate.updateProjectionMatrix();
      const measure=()=>{
        bounds.left=bounds.top=Infinity;bounds.right=bounds.bottom=-Infinity;
        // Include the endpoint mounts, not only the path centreline.
        const include=(p:THREE.Vector3)=>{
          test.copy(p).project(candidate);
          const x=(test.x*.5+.5)*width,y=(-test.y*.5+.5)*height;
          const margin=4;
          bounds.left=Math.min(bounds.left,x-margin);bounds.right=Math.max(bounds.right,x+margin);
          bounds.top=Math.min(bounds.top,y-margin);bounds.bottom=Math.max(bounds.bottom,y+margin);
        };
        worldPoints.forEach(include);endpointWorld.forEach(include);
      };
      const project=(distance:number)=>{
        // The bearing of the actual connection authors its close-up angle.
        const bearing=Math.atan2(curve!.v3.x-curve!.v0.x,curve!.v3.z-curve!.v0.z);
        candidate.clearViewOffset();eye.set(2.2+Math.cos(bearing)*1.2,5.6,7.6+Math.sin(bearing)*.8).normalize().multiplyScalar(distance).add(center);
        candidate.position.copy(eye);candidate.lookAt(center);candidate.updateMatrixWorld(true);measure();
        return bounds.right-bounds.left<=safe.right-safe.left&&bounds.bottom-bounds.top<=safe.bottom-safe.top;
      };
      let low=2,high=65;
      for(let i=0;i<10;i++){const mid=(low+high)/2;if(project(mid))high=mid;else low=mid;}
      project(high*1.04);
      const dx=(bounds.left+bounds.right-safe.left-safe.right)/2,dy=(bounds.top+bounds.bottom-safe.top-safe.bottom)/2;
      candidate.setViewOffset(width,height,dx,dy,width,height);measure();
      baseEye.copy(camera.position);baseQuaternion.copy(camera.quaternion);quaternion.copy(candidate.quaternion);
      const baseX=camera.view?.offsetX||0,baseY=camera.view?.offsetY||0;
      camera.position.copy(baseEye).lerp(candidate.position,blend);
      camera.quaternion.copy(baseQuaternion).slerp(quaternion,blend);
      let viewX=THREE.MathUtils.lerp(baseX,dx,blend),viewY=THREE.MathUtils.lerp(baseY,dy,blend);
      switchBlend=THREE.MathUtils.lerp(switchBlend,1,damping);
      if(switchBlend>.999)switchBlend=1;
      if(switchBlend<1){
        camera.position.lerpVectors(switchEye,camera.position,switchBlend);
        quaternion.copy(camera.quaternion);camera.quaternion.slerpQuaternions(switchQuaternion,quaternion,switchBlend);
        viewX=THREE.MathUtils.lerp(switchOffset.x,viewX,switchBlend);viewY=THREE.MathUtils.lerp(switchOffset.y,viewY,switchBlend);
      }
      camera.setViewOffset(width,height,viewX,viewY,width,height);
      camera.updateMatrixWorld(true);
      lastEye.copy(camera.position);lastQuaternion.copy(camera.quaternion);lastOffset.set(viewX,viewY);
      return {blend,bounds:{...bounds,width,height}};
    },
  };
}
