import * as THREE from "three";
import { AIRPORT_POSITIONS, INDIA_LANDS, INDIA_PATH, schematicPosition } from "./atlasGeometry";

// A continuous reference-shaped membrane; movement is artistic, not elevation data.
const wave = `float surfaceWave(vec2 p){return sin(p.x*.9+sin(p.y*.55+uSurfaceTime*.12))*.105+cos(p.y*1.25-p.x*.35-uSurfaceTime*.1)*.055;}`;

export function createLiquidSurface(world: THREE.Group) {
  const group = new THREE.Group(); world.add(group);
  const clock = { value: 0 }, strength = { value: 1 },formation={value:1};
  const cities={value:Object.values(AIRPORT_POSITIONS).map(xy=>new THREE.Vector2(...schematicPosition(xy)))};
  const focusedAirports={value:[new THREE.Vector2(),new THREE.Vector2()]},focusIntensity={value:0};
  const coastReveal={value:1},revealScan={value:1};
  const mask = document.createElement("canvas"); mask.width = mask.height = 1024;
  const context = mask.getContext("2d")!;
  const silhouette=new Path2D(INDIA_PATH);
  context.fillStyle = "#000"; context.fillRect(0,0,1024,1024);
  context.scale(10.24,10.24); context.translate(0,1); context.fillStyle = "#fff"; context.fill(silhouette);
  const texture = new THREE.CanvasTexture(mask);
  const material = new THREE.MeshPhysicalMaterial({color:"#728798",emissive:"#334963",emissiveIntensity:.32,metalness:.86,roughness:.38,anisotropy:.5,clearcoat:.65,clearcoatRoughness:.28,envMapIntensity:1.15,alphaMap:texture,alphaTest:.5,alphaToCoverage:true,side:THREE.DoubleSide});
  material.onBeforeCompile = shader => {
    shader.uniforms.uSurfaceTime = clock; shader.uniforms.uSurfaceStrength = strength;shader.uniforms.uFormation=formation;
    shader.uniforms.uCities=cities;
    shader.uniforms.uFocusedAirports=focusedAirports;shader.uniforms.uFocusIntensity=focusIntensity;
    shader.uniforms.uRevealScan=revealScan;
    shader.vertexShader = `uniform float uSurfaceTime;uniform float uSurfaceStrength;varying vec2 vSurfacePoint;varying vec3 vStudioNormal;varying vec3 vStudioView;${wave}\n` + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>\nfloat h=surfaceWave(position.xz);objectNormal=normalize(vec3(-(surfaceWave(position.xz+vec2(.025,0.))-h)*uSurfaceStrength/.025,1.,-(surfaceWave(position.xz+vec2(0.,.025))-h)*uSurfaceStrength/.025));`);
    shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed.y+=.082+surfaceWave(transformed.xz)*uSurfaceStrength;vSurfacePoint=transformed.xz;vStudioNormal=normalize(normalMatrix*objectNormal);vStudioView=-(modelViewMatrix*vec4(transformed,1.)).xyz;");
    shader.fragmentShader = `uniform float uSurfaceTime;uniform float uFormation;uniform vec2 uCities[5];uniform vec2 uFocusedAirports[2];uniform float uFocusIntensity;uniform float uRevealScan;varying vec2 vSurfacePoint;varying vec3 vStudioNormal;varying vec3 vStudioView;${wave}\n` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
      float strata=(surfaceWave(vSurfacePoint)+.3)*24.;
      // Filter engravings in screen space before they become unresolved lines.
      float footprint=max(fwidth(strata),.001);
      float contours=(1.-smoothstep(.045-footprint*.5,.045+footprint*.5,abs(fract(strata)-.5)))*(1.-smoothstep(.12,.5,footprint));
      float sweep=pow(.5+.5*sin(vSurfacePoint.x*.65-vSurfacePoint.y*.4-uSurfaceTime*.22),12.);
      float brushedPhase=vSurfacePoint.y*180.+sin(vSurfacePoint.x*2.);
      float brushing=sin(brushedPhase)/(1.+pow(fwidth(brushedPhase),2.));
      diffuseColor.rgb*=.87+contours*.08+brushing*.018;
      // Broad machined bands survive close inspection; fine lines are footprint filtered.
      float millingPhase=vSurfacePoint.x*9.+vSurfacePoint.y*2.2;
      float milling=sin(millingPhase)/(1.+pow(fwidth(millingPhase),2.));
      diffuseColor.rgb*=1.+milling*.026;
      diffuseColor.rgb+=vec3(.025,.04,.07)*sweep;
      float latitude=(vSurfacePoint.y+5.75)/11.5;
      float form=smoothstep(latitude*.55,latitude*.55+.4,uFormation);
      diffuseColor.a*=form;diffuseColor.rgb+=vec3(.06,.1,.16)*(1.-form);`);
    shader.fragmentShader=shader.fragmentShader.replace("#include <roughnessmap_fragment>",`#include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor+milling*.025,.32,.48);`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", `
      float fresnel=pow(1.-abs(dot(normalize(vStudioNormal),normalize(vStudioView))),3.);
      float cityLight=0.;for(int city=0;city<5;city++){vec2 d=vSurfacePoint-uCities[city];cityLight+=exp(-dot(d,d)*2.4);}
      outgoingLight+=vec3(.12,.2,.32)*fresnel+vec3(.035,.06,.09)*contours*sweep+vec3(.15,.085,.028)*cityLight;
      float focalLight=0.;for(int endpoint=0;endpoint<2;endpoint++){vec2 d=vSurfacePoint-uFocusedAirports[endpoint];focalLight+=exp(-dot(d,d)*1.25);}
      outgoingLight*=mix(1.,.78,uFocusIntensity*(1.-min(1.,focalLight)));
      outgoingLight+=vec3(.24,.15,.065)*focalLight*uFocusIntensity;
      float revealLight=exp(-pow((latitude-uRevealScan)*14.,2.))*sin(uRevealScan*3.141593);
      outgoingLight+=vec3(.28,.36,.48)*revealLight;
      #include <opaque_fragment>`);
  };
  const plane = new THREE.PlaneGeometry(11.5,11.5,150,150); plane.rotateX(-Math.PI/2);
  const surface = new THREE.Mesh(plane,material); surface.frustumCulled=false; group.add(surface);
  const shadowGeometry=new THREE.PlaneGeometry(11.5,11.5);shadowGeometry.rotateX(-Math.PI/2);
  const shadow=new THREE.Mesh(shadowGeometry,new THREE.ShaderMaterial({
    uniforms:{uMask:{value:texture}},transparent:true,depthWrite:false,
    vertexShader:"varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader:`uniform sampler2D uMask;varying vec2 vUv;
      void main(){float ink=texture2D(uMask,vUv).r*.4;
        ink+=(texture2D(uMask,vUv+vec2(.006,0.)).r+texture2D(uMask,vUv-vec2(.006,0.)).r+texture2D(uMask,vUv+vec2(0.,.006)).r+texture2D(uMask,vUv-vec2(0.,.006)).r)*.15;
        if(ink<.01)discard;gl_FragColor=vec4(vec3(.001,.002,.004),ink*.36);
      }`,
  }));shadow.position.set(.06,-.62,.09);group.add(shadow);
  const outlines = INDIA_LANDS.map(land => {const shape=new THREE.Shape();land.forEach((point,i)=>{const [x,z]=schematicPosition(point);if(i)shape.lineTo(x,-z);else shape.moveTo(x,-z);});shape.closePath();return shape;});
  const edgeGeometry=new THREE.ExtrudeGeometry(outlines,{depth:.24,bevelEnabled:true,bevelSize:.015,bevelThickness:.022,bevelSegments:3});edgeGeometry.rotateX(-Math.PI/2);
  const edgeMaterial=new THREE.MeshPhysicalMaterial({color:"#43536c",metalness:.92,roughness:.25,clearcoat:1,envMapIntensity:1.2,transparent:true});
  edgeMaterial.onBeforeCompile=shader=>{shader.uniforms.uSurfaceTime=clock;shader.uniforms.uSurfaceStrength=strength;shader.uniforms.uCoastReveal=coastReveal;shader.vertexShader=`uniform float uSurfaceTime;uniform float uSurfaceStrength;varying vec2 vEdgePoint;${wave}\n`+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\ntransformed.y+=surfaceWave(transformed.xz)*uSurfaceStrength;vEdgePoint=transformed.xz;");
    shader.fragmentShader="uniform float uCoastReveal;varying vec2 vEdgePoint;\n"+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace("#include <color_fragment>","#include <color_fragment>\nfloat latitude=(vEdgePoint.y+5.75)/11.5;diffuseColor.a*=smoothstep(latitude*.7,latitude*.7+.3,uCoastReveal);");};
  // Caps are supplied by the finely subdivided membrane, avoiding intersecting triangles.
  const capMaterial=new THREE.MeshBasicMaterial({visible:false});
  const edge=new THREE.Mesh(edgeGeometry,[capMaterial,edgeMaterial]);edge.position.y=-.18;group.add(edge);
  const layers = new THREE.Group();group.add(layers);
  const lineMaterial=new THREE.LineBasicMaterial({color:"#b4c8e2",transparent:true,opacity:0,depthWrite:false});
  const coastMaterial=new THREE.ShaderMaterial({uniforms:{uSurfaceTime:clock,uCoastReveal:coastReveal},vertexShader:`uniform float uSurfaceTime;attribute float aAlong;varying float vAlong;${wave}void main(){vAlong=aAlong;vec3 p=position;p.y+=surfaceWave(p.xz);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,fragmentShader:`uniform float uSurfaceTime;uniform float uCoastReveal;varying float vAlong;void main(){float pulse=pow(.5+.5*sin(vAlong*31.-uSurfaceTime*.7),10.);float reveal=smoothstep(vAlong-.08,vAlong+.01,uCoastReveal);gl_FragColor=vec4(mix(vec3(.3,.4,.57),vec3(.95,.79,.56),pulse),(.38+pulse*.5)*reveal);}`,transparent:true,depthWrite:false});
  const contourPositions:number[]=[],coastPositions:number[]=[],along:number[]=[];
  INDIA_LANDS.forEach(land=>land.forEach((_,i)=>{
    for(const index of [i,(i+1)%land.length]){
      const [x,z]=schematicPosition(land[index]);contourPositions.push(x,0,z);coastPositions.push(x,.094,z);along.push(index===0&&i===land.length-1?1:index/land.length);
    }
  }));
  // Batch islands and coastline segments: four draws instead of sixty outline draws.
  const contourGeometry=new THREE.BufferGeometry();contourGeometry.setAttribute("position",new THREE.Float32BufferAttribute(contourPositions,3));
  // Even the highest contour clears the rim's lowest possible wave and bevel.
  for(let level=0;level<3;level++){const outline=new THREE.LineSegments(contourGeometry,lineMaterial);outline.position.y=level*.14;layers.add(outline);}
  const coastGeometry=new THREE.BufferGeometry();coastGeometry.setAttribute("position",new THREE.Float32BufferAttribute(coastPositions,3));coastGeometry.setAttribute("aAlong",new THREE.Float32BufferAttribute(along,1));
  group.add(new THREE.LineSegments(coastGeometry,coastMaterial));
  // Masked formation particles retire before the finished membrane is revealed.
  const positions:number[]=[],seeds:number[]=[];
  for(let i=0;i<8192;i++){
    const x=(i*.61803398875%1)*100,z=(i*.7548776662%1)*100;
    if(context.isPointInPath(silhouette,x*10.24,(z+1)*10.24)){
      const [px,pz]=schematicPosition([x,z]);positions.push(px,.1,pz);seeds.push(i/8192);
    }
  }
  const fleckGeometry=new THREE.BufferGeometry();fleckGeometry.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));fleckGeometry.setAttribute("aSeed",new THREE.Float32BufferAttribute(seeds,1));
  const fleckMaterial=new THREE.ShaderMaterial({uniforms:{uSurfaceTime:clock,uFormation:formation},vertexShader:`uniform float uSurfaceTime;uniform float uFormation;attribute float aSeed;varying float vLight;${wave}
    void main(){float settle=smoothstep(aSeed*.55,aSeed*.55+.4,uFormation);vec3 p=position;
      float angle=aSeed*93.+uSurfaceTime*.35;
      p.xz+=vec2(sin(angle),cos(angle))*(1.-settle)*.65;
      p.y+=surfaceWave(p.xz)+(1.-settle)*(.4+abs(sin(angle))*1.3);
      vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;
      gl_PointSize=clamp((24.+(1.-settle)*28.)/-mv.z,1.,3.);
      vLight=(.05+(1.-settle)*.7)*(1.-smoothstep(.72,.98,uFormation));}`,
    fragmentShader:`varying float vLight;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(.79,.85,.94,(1.-smoothstep(.15,.5,d))*vLight);}`,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
  const flecks=new THREE.Points(fleckGeometry,fleckMaterial);flecks.frustumCulled=false;group.add(flecks);
  return {
    visible(value:boolean){group.visible=value;},
    focus(origin:THREE.Vector2,destination:THREE.Vector2,intensity:number){focusedAirports.value[0].copy(origin);focusedAirports.value[1].copy(destination);focusIntensity.value=intensity;},
    update(time:number,reveal:number,separation:number,coast=1,scan=1){
      clock.value=time;formation.value=reveal;coastReveal.value=coast;revealScan.value=scan;strength.value=1;
      group.scale.setScalar(.96+.04*reveal);group.position.y=(1-reveal)*-.7;
      layers.position.y=-.95-separation*.8;
      shadow.position.y=separation>.075?layers.position.y-.18:-.62;
      lineMaterial.opacity=.38*THREE.MathUtils.smoothstep(separation,.08,.45)*coast;
      layers.visible=lineMaterial.opacity>.001;flecks.visible=reveal>.001&&reveal<.98;
    },
    vertices: plane.attributes.position.count,
    layerDepth: () => -layers.position.y,
    // Textures are not disposed automatically with materials.
    dispose(){texture.dispose();},
  };
}
