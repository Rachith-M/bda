import * as THREE from "three";
import type { DashboardData } from "./types";
import type { MonthlyPoint } from "./lib";
import { ribbonGeometry } from "./ribbonGeometry";
import { createRouteRibbon } from "./routeRibbon";
import { createOpticalInstrument,combineStaticInstruments } from "./OpticalInstrument";
import { createInstrumentBed } from "./InstrumentEnvironment";

export type WorldChapter = "overview" | "routes" | "history" | "quality" | "method";
export type SpatialPoint = Pick<MonthlyPoint,"date"|"index">;
const TAU = Math.PI * 2;
const metal = (color: string, roughness = .2) => new THREE.MeshPhysicalMaterial({color,metalness:.82,roughness,clearcoat:1,clearcoatRoughness:.15});

/** One persistent GPU world. Chapter changes reuse its renderer and resources. */
export function createSpatialWorld(scene: THREE.Scene) {
  const root=new THREE.Group();scene.add(root);
  const archive=new THREE.Group(),observatory=new THREE.Group(),machine=new THREE.Group();
  root.add(archive,observatory,machine);
  const coverageBed=createInstrumentBed(observatory,7.2,5.5);coverageBed.position.set(1.8,-.6,0);
  const methodBed=createInstrumentBed(machine,9.6,3.35);methodBed.position.set(.6,-.4,0);
  const archiveBed=createInstrumentBed(archive,9.2,43);archiveBed.position.set(1.9,-1.7,-17);

  // A shader-lit floor replaces a flat grid with flowing reflected light.
  const floorMaterial=new THREE.ShaderMaterial({
    uniforms:{uTime:{value:0},uPointer:{value:new THREE.Vector2()},uInk:{value:new THREE.Color("#7397bb")},uReveal:{value:1}},
    vertexShader:`varying vec3 vWorld;void main(){vec4 p=modelMatrix*vec4(position,1.0);vWorld=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader:`uniform float uTime,uReveal;uniform vec2 uPointer;uniform vec3 uInk;varying vec3 vWorld;
      void main(){vec2 p=vWorld.xz-vec2(1.2,0.);float falloff=1.-smoothstep(.2,1.2,length(p/vec2(6.8,5.6)));
      float fold=sin(p.x*.65+sin(p.y*.7+uTime*.14))+sin(p.y*.8+sin(p.x*.4-uTime*.2));
      float caustic=pow(.5+.5*cos(fold*3.2),18.);
      float light=.01+caustic*.1+exp(-length(p-uPointer*5.)*.5)*.015;
      gl_FragColor=vec4(uInk*light,falloff*.22*uReveal);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
    side:THREE.DoubleSide,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
  });
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(100,100),floorMaterial);floor.rotation.x=-Math.PI/2;floor.position.y=-.565;root.add(floor);

  const gates:THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>[]=[];
  const ticks=new THREE.InstancedMesh(new THREE.BoxGeometry(.015,.1,.025),new THREE.MeshBasicMaterial({color:"#d7b68a",transparent:true,opacity:.55}),192);
  const tickPose=new THREE.Object3D();archive.add(ticks);
  for(let i=0;i<16;i++){
    const gateMaterial=new THREE.MeshPhysicalMaterial({color:"#d1a975",emissive:"#82532b",emissiveIntensity:.2,metalness:.82,roughness:.2,clearcoat:1,side:THREE.DoubleSide,transparent:true,opacity:1-i*.042});
    const gate=new THREE.Mesh(i%4===0?ribbonGeometry(3.8,.16,1,180):new THREE.TorusGeometry(3.8,.025,6,96),gateMaterial);
    gate.position.set(1.9,2.4,-i*2.6);gate.rotation.z=i*.075;archive.add(gate);gates.push(gate);
    for(let j=0;j<12;j++){tickPose.position.set(1.9+Math.sin(j/12*TAU)*3.8,2.4+Math.cos(j/12*TAU)*3.8,-i*2.6);tickPose.rotation.z=-j/12*TAU;tickPose.updateMatrix();ticks.setMatrixAt(i*12+j,tickPose.matrix);}
  }
  const historyGraph=new THREE.Group();archive.add(historyGraph);
  const historyNodes=new Map<string,THREE.Vector3>();
  const historyPositions=new Map<string,THREE.Vector3>();
  const archiveCursor=new THREE.Group();archive.add(archiveCursor);archiveCursor.visible=false;
  const cursorRing=new THREE.Mesh(new THREE.TorusGeometry(.22,.018,8,48),new THREE.MeshBasicMaterial({color:"#fff0d2",transparent:true,opacity:.9,depthWrite:false}));
  const cursorDot=new THREE.Mesh(new THREE.SphereGeometry(.06,12,8),new THREE.MeshBasicMaterial({color:"#fff0d2"}));archiveCursor.add(cursorRing,cursorDot);
  const archiveAperture=new THREE.Mesh(new THREE.RingGeometry(3.76,3.80,96),new THREE.MeshBasicMaterial({color:"#ffe1ae",side:THREE.DoubleSide,transparent:true,opacity:.65,depthWrite:false}));archive.add(archiveAperture);archiveAperture.visible=false;
  const archiveHousing=createOpticalInstrument(3.95,true);archiveHousing.position.set(1.9,2.4,0);archive.add(archiveHousing);archiveHousing.visible=false;
  let inspectedMonth:string|null=null;
  const cursorTarget=new THREE.Vector3();

  const lens=new THREE.Mesh(new THREE.SphereGeometry(2.25,64,40),new THREE.MeshPhysicalMaterial({color:"#b3c4da",metalness:.05,roughness:.12,transmission:.65,thickness:2.1,ior:1.35,attenuationColor:"#718aac",attenuationDistance:5.5,side:THREE.FrontSide,clearcoat:1,envMapIntensity:1.15}));
  lens.position.set(1.8,2.4,0);observatory.add(lens);
  const latitudes:number[]=[];
  for(let i=1;i<14;i++){const phi=i/14*Math.PI,r=Math.sin(phi)*2.27,y=Math.cos(phi)*2.27;for(let j=0;j<80;j++){for(const phase of [j/80*TAU,(j+1)/80*TAU])latitudes.push(Math.cos(phase)*r,y,Math.sin(phase)*r);}}
  const cageGeometry=new THREE.BufferGeometry();cageGeometry.setAttribute("position",new THREE.Float32BufferAttribute(latitudes,3));
  const cage=new THREE.LineSegments(cageGeometry,new THREE.LineBasicMaterial({color:"#b6d9d0",transparent:true,opacity:.15}));cage.position.copy(lens.position);observatory.add(cage);
  const scanner=new THREE.Mesh(new THREE.TorusGeometry(2.35,.018,8,100),new THREE.MeshBasicMaterial({color:"#b6f3d4",transparent:true,opacity:.8}));scanner.position.copy(lens.position);scanner.rotation.x=Math.PI/2;observatory.add(scanner);
  const orbitalBands:THREE.Mesh[]=[];
  for(let i=0;i<3;i++){
    const material=metal(i===1?"#d7b58c":"#a2b4ce",.25);material.side=THREE.DoubleSide;material.envMapIntensity=1.25;
    const band=new THREE.Mesh(ribbonGeometry(2.42+i*.12,.22+i*.04,2+i),material);
    band.position.copy(lens.position);observatory.add(band);orbitalBands.push(band);
  }
  let coverageFocus:"all"|"available"|"unavailable"="all";
  const statusNodes=new THREE.Group();observatory.add(statusNodes);
  const coverageHousing=createOpticalInstrument(2.92);coverageHousing.position.copy(lens.position);coverageHousing.position.z=1.55;observatory.add(coverageHousing);

  const processNodes=new Map<string,THREE.Vector3>();
  const stations: THREE.Group[]=[];
  const methodInstruments:THREE.Group[]=[];
  const methodPoints=Array.from({length:64},()=>new THREE.Vector3());
  let inspectedStep=-1;
  ["observe","standardize","match","measure"].forEach((key,i)=>{
    const station=new THREE.Group();station.position.set((i-1.5)*2.15+.6,1.3,-(i%2)*.45);
    station.rotation.y=-.18;machine.add(station);stations.push(station);
    processNodes.set(key,new THREE.Vector3(station.position.x,2.65,station.position.z));
    const sigil=ribbonGeometry(.39,.22,2+i%2,160);
    const coreMaterial=metal("#c0cbdc",.24);coreMaterial.side=THREE.DoubleSide;
    const core=new THREE.Mesh(sigil,coreMaterial);core.position.y=.08;station.add(core);station.userData.core=core;
    const instrument=createOpticalInstrument(.99,i===3);instrument.position.z=.16;station.add(instrument);methodInstruments.push(instrument);
    const sectionMaterial=metal("#ffffff",.4);sectionMaterial.side=THREE.DoubleSide;
    const sections=new THREE.InstancedMesh(new THREE.RingGeometry(1,1.12,64),sectionMaterial,3);station.add(sections);station.userData.sections=sections;
    const sectionPose=new THREE.Object3D();
    for(let layer=0;layer<3;layer++){
      sectionPose.position.z=-.1-layer*.11;sectionPose.scale.setScalar(.45+layer*.08);sectionPose.updateMatrix();sections.setMatrixAt(layer,sectionPose.matrix);sections.setColorAt(layer,new THREE.Color(layer===1?"#ad9476":"#62788e"));
    }
    station.userData.sectionDepths=[-.1,-.21,-.32];
  });
  machine.add(combineStaticInstruments(methodInstruments));
  const connectorCurve=new THREE.CatmullRomCurve3(stations.map(s=>s.position.clone().add(new THREE.Vector3(0,.2,0))));
  const connector=new THREE.Mesh(new THREE.TubeGeometry(connectorCurve,90,.013,6,false),new THREE.MeshBasicMaterial({color:"#d6c09f"}));machine.add(connector);
  const processClock={value:0},processRibbon=createRouteRibbon(connectorCurve,processClock,0,.7);machine.add(processRibbon);
  const packets=new THREE.InstancedMesh(new THREE.SphereGeometry(.035,8,6),new THREE.MeshBasicMaterial({color:"#efd7b2"}),32);machine.add(packets);

  // GPU particle morph: globe → flowing wing → archival corridor → process gates.
  const count=720,positions=new Float32Array(count*3),seeds=new Float32Array(count);
  for(let i=0;i<count;i++){const theta=i*2.399963,yy=1-i/count*2,r=Math.sqrt(1-yy*yy);positions.set([Math.cos(theta)*r,yy,Math.sin(theta)*r],i*3);seeds[i]=i/count;}
  const particlesGeometry=new THREE.BufferGeometry();particlesGeometry.setAttribute("position",new THREE.BufferAttribute(positions,3));particlesGeometry.setAttribute("aSeed",new THREE.BufferAttribute(seeds,1));
  const particleMaterial=new THREE.ShaderMaterial({uniforms:{uTime:{value:0},uMorph:{value:0},uColor:{value:new THREE.Color("#aad6ff")},uOpacity:{value:1}},
    vertexShader:`attribute float aSeed;uniform float uTime;uniform float uMorph;varying float vAlpha;
      void main(){vec3 globe=position*3.;float phase=aSeed*6.283+uTime*.08;vec3 wing=vec3(sin(phase)*4.,sin(phase*2.)*.7,cos(phase)*3.5);
      vec3 corridor=vec3(position.xy*4.,-aSeed*35.);vec3 pipeline=vec3(aSeed*8.-4.,sin(aSeed*32.+uTime*.4)*.35,cos(aSeed*32.+uTime*.4)*.35);
      vec3 p=mix(globe,wing,clamp(uMorph,0.,1.));p=mix(p,corridor,clamp(uMorph-1.,0.,1.));p=mix(p,pipeline,clamp(uMorph-2.,0.,1.));p.x+=1.5;p.y+=2.4;
      vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp(21./-mv.z,1.,3.);vAlpha=.2+.6*aSeed;}`,
    fragmentShader:`uniform vec3 uColor;uniform float uOpacity;varying float vAlpha;void main(){float d=length(gl_PointCoord-.5);float alpha=(1.-smoothstep(.15,.5,d))*vAlpha*uOpacity;gl_FragColor=vec4(uColor,alpha);}`,
    transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
  });
  const particles=new THREE.Points(particlesGeometry,particleMaterial);particles.frustumCulled=false;root.add(particles);
  let chapter:WorldChapter="overview",morph=0,chapterAge=3,lastData:DashboardData|null=null,history:SpatialPoint[]=[];
  const dummy=new THREE.Object3D(),point=new THREE.Vector3(),color=new THREE.Color();
  function disposeTree(group:THREE.Object3D){group.traverse(o=>{if(o instanceof THREE.Mesh||o instanceof THREE.Line||o instanceof THREE.Points){o.geometry.dispose();(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>m.dispose());}});}
  return {
    inspectHistory(date:string|null){inspectedMonth=date;},
    archiveCenter(target:THREE.Vector3){const p=inspectedMonth?historyPositions.get(inspectedMonth):null;if(!p)return false;archive.updateWorldMatrix(true,false);target.set(1.9,2.4,p.z).applyMatrix4(archive.matrixWorld);return true;},
    methodFitPoints(){machine.updateWorldMatrix(true,false);stations.forEach((s,i)=>{for(let j=0;j<16;j++)methodPoints[i*16+j].set(s.position.x+Math.cos(j/16*TAU)*1.15,s.position.y+Math.sin(j/16*TAU)*1.15,s.position.z).applyMatrix4(machine.matrixWorld);});return methodPoints;},
    inspectCoverage(value:"all"|"available"|"unavailable"){coverageFocus=value;},
    inspectStep(value:number){inspectedStep=value;},
    chapter(next:WorldChapter){if(next!==chapter){chapter=next;chapterAge=0;}},
    replay(){chapterAge=0;},
    data(data:DashboardData|null){
      if(data===lastData)return;lastData=data;disposeTree(statusNodes);statusNodes.clear();
      data?.routes.forEach((row,i)=>{const a=i/Math.max(1,data.routes.length)*TAU;
        const node=new THREE.Mesh(new THREE.SphereGeometry(.07,16,12),metal(row.available?"#b6edd4":"#e2b582"));node.position.set(1.8+Math.cos(a)*2.6,2.4+Math.sin(a)*1.8,Math.sin(a)*1.3);node.userData.available=row.available;node.material.transparent=true;statusNodes.add(node);
        const segment=new THREE.Mesh(new THREE.RingGeometry(2.57,2.62,48,1,a+.05,TAU/Math.max(1,data.routes.length)-.1),new THREE.MeshBasicMaterial({color:row.available?"#b6edd4":"#e2b582",side:THREE.DoubleSide,transparent:true,opacity:.7}));
        segment.position.set(1.8,2.4,1.59);segment.userData.available=row.available;segment.userData.segment=true;statusNodes.add(segment);
      });
    },
    history(points:SpatialPoint[]){
      if(points===history)return;history=points;disposeTree(historyGraph);historyGraph.clear();historyNodes.clear();historyPositions.clear();
      if(!points.length)return;
      const values=points.map(p=>p.index),low=Math.min(...values),high=Math.max(...values),span=Math.max(10,high-low);
      // Preserve calendar gaps: each published segment ends before a missing month.
      let segment:THREE.Vector3[]=[];
      const flush=()=>{if(segment.length>1){const geometry=new THREE.BufferGeometry().setFromPoints(segment);historyGraph.add(new THREE.Line(geometry,new THREE.LineBasicMaterial({color:"#ffda9e",transparent:true,opacity:.9})));}segment=[];};
      const monthIndex=(date:string)=>Number(date.slice(0,4))*12+Number(date.slice(5,7));
      const start=monthIndex(points[0].date),length=Math.max(1,monthIndex(points[points.length-1].date)-start);
      points.forEach((p,i)=>{if(i&&monthIndex(p.date)-monthIndex(points[i-1].date)>1)flush();
        const pos=new THREE.Vector3(1.9+(p.index-low)/span*2.-1.,1.1+(p.index-low)/span*2.4,-(monthIndex(p.date)-start)/length*32);
        segment.push(pos);historyPositions.set(p.date,pos);if(!historyNodes.has(p.date.slice(0,4)))historyNodes.set(p.date.slice(0,4),new THREE.Vector3(5.4,2.4,pos.z));
      });flush();
    },
    update(time:number,dt:number,pointerX:number,pointerY:number,motion:boolean,reveal=1){
      const damping=motion?1-Math.exp(-dt*4):1;chapterAge=motion?Math.min(2,chapterAge+dt):2;
      const entry=1-Math.min(1,chapterAge/1.2);
      const targetMorph=chapter==="method"?3:chapter==="history"?2:chapter==="quality"?0:1;
      morph+=(targetMorph-morph)*damping;particleMaterial.uniforms.uMorph.value=morph;particleMaterial.uniforms.uTime.value=time;
      const ink=chapter==="history"?"#e3bc96":"#b6c8e1";
      color.set(ink);particleMaterial.uniforms.uColor.value.copy(color);floorMaterial.uniforms.uInk.value.copy(color);floorMaterial.uniforms.uTime.value=time;floorMaterial.uniforms.uPointer.value.set(pointerX,pointerY);
      archive.visible=chapter==="history";observatory.visible=chapter==="quality";machine.visible=chapter==="method";
      archive.position.z=entry*-6;archive.rotation.z=pointerX*.015;
      if(archive.visible)gates.forEach((gate,i)=>{gate.rotation.z=i*.075+Math.sin(time*.08+i*.12)*.1;gate.scale.setScalar(1+Math.sin(time*.22+i*.4)*.015);});
      const selectedPoint=inspectedMonth?historyPositions.get(inspectedMonth):null;
      archiveCursor.visible=archive.visible&&!!selectedPoint;
      archiveAperture.visible=archiveCursor.visible;
      archiveHousing.visible=archiveCursor.visible;
      if(selectedPoint){cursorTarget.copy(selectedPoint);archiveCursor.position.copy(cursorTarget);archiveAperture.position.set(1.9,2.4,selectedPoint.z);archiveHousing.position.z=selectedPoint.z-.03;cursorRing.rotation.z=time*.12;cursorRing.scale.setScalar(1+Math.sin(time*1.6)*.06);}
      if(observatory.visible){cage.rotation.set(0,time*.055+pointerX*.1,.12+Math.sin(time*.15)*.08);scanner.rotation.set(Math.PI/2+Math.sin(time*.23)*.4,time*.16,.2);orbitalBands.forEach((band,i)=>band.rotation.set(.5+i*.8+Math.sin(time*.09)*.15,time*.06+i*.7,time*.04+i));}
      if(observatory.visible)statusNodes.children.forEach(child=>{const node=child as THREE.Mesh<THREE.BufferGeometry,THREE.Material>;const active=coverageFocus==="all" || node.userData.available===(coverageFocus==="available");node.material.opacity=THREE.MathUtils.lerp(node.material.opacity,active?1:.16,damping);if(node.material instanceof THREE.MeshPhysicalMaterial){node.material.emissive.set(active&&coverageFocus!=="all"?"#6b8979":"#000000");node.material.emissiveIntensity=.6;}if(!node.userData.segment)node.scale.setScalar(THREE.MathUtils.lerp(node.scale.x,active&&coverageFocus!=="all"?1.5:1,damping));});
      observatory.position.y=entry*-2;machine.position.y=entry*-2;
      if(machine.visible){processClock.value=time;stations.forEach((s,i)=>{s.position.y=1.3+Math.sin(time*.5+i*.8)*.07;const core=s.userData.core as THREE.Mesh;core.rotation.set(time*.15+i,time*.2+i,.2);const material=core.material as THREE.MeshStandardMaterial;material.emissive.set(i===inspectedStep?"#a98452":"#000000");material.emissiveIntensity=.55;s.scale.setScalar(THREE.MathUtils.lerp(s.scale.x,i===inspectedStep?1.12:1,damping));const sections=s.userData.sections as THREE.InstancedMesh,depths=s.userData.sectionDepths as number[];for(let j=0;j<3;j++){const z=-.1-j*.11-(i===inspectedStep?(j+1)*.16:0);depths[j]=THREE.MathUtils.lerp(depths[j],z,damping);dummy.position.set(0,0,depths[j]);dummy.rotation.set(0,0,0);dummy.scale.setScalar(.45+j*.08);dummy.updateMatrix();sections.setMatrixAt(j,dummy.matrix);}sections.instanceMatrix.needsUpdate=true;});
        for(let i=0;i<32;i++){connectorCurve.getPoint((time*.075+i/32)%1,point);dummy.position.copy(point);dummy.scale.setScalar(1);dummy.rotation.set(0,time,0);dummy.updateMatrix();packets.setMatrixAt(i,dummy.matrix);}packets.instanceMatrix.needsUpdate=true;}
      particleMaterial.uniforms.uOpacity.value=((chapter==="overview"||chapter==="routes")?.06:.45)*reveal;
      floorMaterial.uniforms.uReveal.value=reveal;floor.visible=reveal>.001;
      root.rotation.y=pointerX*.045;root.rotation.x=pointerY*.025;
    },
    labels(camera:THREE.Camera,host:HTMLElement,labels:HTMLElement){
      const nodes=chapter==="method"?processNodes:chapter==="history"?historyNodes:new Map<string,THREE.Vector3>();
      root.updateMatrixWorld(true);
      const occupied:Array<[number,number]>=[];
      nodes.forEach((position,key)=>{const el=labels.querySelector<HTMLElement>(`[data-spatial-label="${key}"]`);if(!el)return;point.copy(position).applyMatrix4(root.matrixWorld).project(camera);
        const x=(point.x*.5+.5)*host.clientWidth,y=(-point.y*.5+.5)*host.clientHeight;
        const crowded=chapter==="history"&&occupied.some(([px,py])=>Math.abs(px-x)<45&&Math.abs(py-y)<24);
        const visible=point.z<=1&&x>=0&&x<=host.clientWidth&&y>=30&&y<=host.clientHeight-50&&!crowded;
        if(visible)occupied.push([x,y]);el.style.transform=`translate3d(${x}px,${y}px,0)`;el.style.opacity=visible?"1":"0";
      });
    },
    dispose(){disposeTree(root);scene.remove(root);},
  };
}
