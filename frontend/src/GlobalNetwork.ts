import * as THREE from "three";
import { LAND, AIRPORTS } from "./globeGeography";
import type { RouteRow } from "./types";

const RADIUS = 4.1;
export function geographicPosition(code: string, radius = RADIUS) {
  const location = AIRPORTS[code];
  if (!location) return null;
  const [lon, lat] = location.map(THREE.MathUtils.degToRad);
  return new THREE.Vector3(Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon)).multiplyScalar(radius);
}

/** A geographic context for configured routes. It never creates observation data. */
export function createGlobalNetwork(world: THREE.Group) {
  const root = new THREE.Group(); world.add(root); root.visible = false;
  // Face India toward the same oblique photographic camera used by the atlas.
  root.rotation.y = 3.4;
  const mask = document.createElement("canvas"); mask.width = 2048; mask.height = 1024;
  const ctx = mask.getContext("2d")!; ctx.fillStyle = "#000"; ctx.fillRect(0, 0, mask.width, mask.height); ctx.fillStyle = "#fff";
  for (const polygon of LAND) {
    ctx.beginPath();
    for (const ring of polygon) { ring.forEach(([lon, lat], i) => { const x = (lon + 180) / 360 * mask.width, y = (90 - lat) / 180 * mask.height; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.closePath(); }
    ctx.fill("evenodd");
  }
  const texture = new THREE.CanvasTexture(mask); texture.anisotropy = 4;
  const material = new THREE.MeshPhysicalMaterial({ color: "#718da9", metalness: .6, roughness: .45, clearcoat: .45, clearcoatRoughness: .4, envMapIntensity: .7 });
  material.onBeforeCompile = shader => {
    shader.uniforms.uLand = { value: texture };
    shader.vertexShader = "varying vec2 vGlobeUv;\n" + shader.vertexShader.replace("#include <uv_vertex>", "#include <uv_vertex>\nvGlobeUv=uv;");
    shader.fragmentShader = "uniform sampler2D uLand;varying vec2 vGlobeUv;\n" + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
      float land=texture2D(uLand,vGlobeUv).r;
      vec2 gridPhase=vGlobeUv*vec2(24.,12.);
      vec2 grid=abs(fract(gridPhase+.5)-.5),footprint=max(fwidth(gridPhase),vec2(.001));
      vec2 lines=(1.-smoothstep(vec2(.006)-footprint*.5,vec2(.006)+footprint*.5,grid))*(1.-smoothstep(vec2(.06),vec2(.25),footprint));
      float ink=max(lines.x,lines.y);
      diffuseColor.rgb=mix(vec3(.018,.036,.068),diffuseColor.rgb,land*.82);
      diffuseColor.rgb+=vec3(.10,.14,.18)*ink*.35;
    `);
    shader.fragmentShader = shader.fragmentShader.replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor=mix(.56,.42,texture2D(uLand,vGlobeUv).r);");
  };
  const earth = new THREE.Mesh(new THREE.SphereGeometry(RADIUS, 96, 64), material); root.add(earth);
  const atmosphere = new THREE.Mesh(new THREE.SphereGeometry(RADIUS * 1.025, 64, 40), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending,
    vertexShader: "varying vec3 vNormal,vView;void main(){vec4 p=modelViewMatrix*vec4(position,1.);vNormal=normalize(normalMatrix*normal);vView=normalize(-p.xyz);gl_Position=projectionMatrix*p;}",
    fragmentShader: "varying vec3 vNormal,vView;void main(){float rim=pow(1.-abs(dot(normalize(vNormal),normalize(vView))),4.);gl_FragColor=vec4(vec3(.22,.42,.64),rim*.3);}",
  })); root.add(atmosphere);
  const connections = new THREE.Group(); root.add(connections);
  const haloClock={value:0},haloStrength={value:0};
  const haloMaterial=new THREE.ShaderMaterial({
    uniforms:{uTime:haloClock,uStrength:haloStrength},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    vertexShader:'varying vec2 vPoint;void main(){vPoint=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 vPoint;uniform float uTime,uStrength;
      void main(){float r=length(vPoint),aa=max(fwidth(r),.004);
        float ring=1.-smoothstep(.018-aa,.018+aa,abs(r-.72));
        float halo=exp(-r*r*6.)*.12;
        float light=(ring*.6+halo)*uStrength*(.86+.14*sin(uTime*.7));
        gl_FragColor=vec4(vec3(1.,.78,.46),light);}`,
  });
  const haloGeometry=new THREE.PlaneGeometry(.6,.6);
  const halos=[new THREE.Mesh(haloGeometry,haloMaterial),new THREE.Mesh(haloGeometry,haloMaterial)];
  halos.forEach(halo=>{halo.visible=false;root.add(halo);});
  const arcs: { route: RouteRow; line: THREE.Line; bead: THREE.Mesh; curve: THREE.CatmullRomCurve3; emphasis:number }[] = [];
  const hits: THREE.Object3D[] = [];
  const disposeTree = (group: THREE.Object3D) => group.traverse(o => { if (o instanceof THREE.Mesh || o instanceof THREE.Line) { o.geometry.dispose(); (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose()); } });
  let routeKey = "", focused = "";
  const baseColor=new THREE.Color(),focusColor=new THREE.Color('#ffe4b5');
  const focus = () => {
    const route=arcs.find(a=>a.route.route===focused)?.route;
    if(route)[route.origin,route.destination].forEach((code,i)=>{
      const normal=geographicPosition(code,1)!;
      halos[i].position.copy(normal).multiplyScalar(RADIUS+.085);
      halos[i].quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),normal);
    });
  };
  return {
    visible(value: boolean) { root.visible = value; },
    routes(routes: RouteRow[]) {
      const key = routes.map(r => `${r.route}:${r.available}`).join(); if (key === routeKey) return; routeKey = key;
      disposeTree(connections); connections.clear(); arcs.length = hits.length = 0;
      const airports = new Set<string>();
      for (const route of routes) {
        const a = geographicPosition(route.origin, 1), b = geographicPosition(route.destination, 1); if (!a || !b) continue;
        airports.add(route.origin); airports.add(route.destination);
        const points = Array.from({ length: 49 }, (_, i) => a.clone().lerp(b, i / 48).normalize().multiplyScalar(RADIUS + .065 + Math.sin(i / 48 * Math.PI) * .38));
        const curve = new THREE.CatmullRomCurve3(points);
        const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), route.available ? new THREE.LineBasicMaterial({ color: "#c3d5e5", transparent: true }) : new THREE.LineDashedMaterial({ color: "#728298", transparent: true, dashSize: .045, gapSize: .035 })); line.computeLineDistances(); connections.add(line);
        const bead = new THREE.Mesh(new THREE.SphereGeometry(.033, 8, 6), new THREE.MeshBasicMaterial({ color: "#ffe4b5" })); connections.add(bead);
        const hit = new THREE.Mesh(new THREE.TubeGeometry(curve, 32, .07, 4, false), new THREE.MeshBasicMaterial({ visible: false })); hit.userData.route = route.route; connections.add(hit); hits.push(hit);
        arcs.push({ route, line, bead, curve, emphasis:0 });
      }
      for (const code of airports) { const beacon = new THREE.Mesh(new THREE.SphereGeometry(.047, 12, 8), new THREE.MeshBasicMaterial({ color: "#f3d2a3" })); beacon.position.copy(geographicPosition(code, RADIUS + .065)!); connections.add(beacon); }
      focus();
    },
    focus(code: string) { focused = code; focus(); },
    update(time: number, damping:number) {
      const hasFocus=arcs.some(a=>a.route.route===focused);
      haloClock.value=time;haloStrength.value+=((hasFocus?1:0)-haloStrength.value)*damping;
      halos.forEach(h=>{h.visible=haloStrength.value>.002;});
      arcs.forEach((a,i)=>{
        a.emphasis+=((a.route.route===focused?1:0)-a.emphasis)*damping;
        const material=a.line.material as THREE.LineBasicMaterial;
        baseColor.set(a.route.available?'#c3d5e5':'#728298');material.color.copy(baseColor).lerp(focusColor,a.emphasis);
        const opacity=hasFocus?THREE.MathUtils.lerp(.24,a.route.available?1:.65,a.emphasis):a.route.available?.95:.42;
        material.opacity+=(opacity-material.opacity)*damping;
        a.bead.visible=a.route.available;
        (a.bead.material as THREE.MeshBasicMaterial).color.copy(baseColor).lerp(focusColor,hasFocus?a.emphasis:1);
        a.bead.scale.setScalar(1+a.emphasis*.45);
        // The shared clock freezes in place on pause; never jump to the midpoint.
        a.curve.getPoint((time*.075+i*.19)%1,a.bead.position);
      });
    },
    hits: () => hits,
    pick(raycaster:THREE.Raycaster) { const hit=raycaster.intersectObjects(hits,false)[0],planet=raycaster.intersectObject(earth,false)[0];return hit&&(!planet||hit.distance<=planet.distance+.08)?hit:undefined; },
    positions(camera:THREE.Camera) { root.updateMatrixWorld(true);const center=root.getWorldPosition(new THREE.Vector3());return new Map([...new Set(arcs.flatMap(a => [a.route.origin, a.route.destination]))].flatMap(code=>{const point=geographicPosition(code,RADIUS+.1)!.applyMatrix4(root.matrixWorld);return point.clone().sub(center).dot(camera.position.clone().sub(point))>0?[[code,point] as const]:[];})); },
    dispose() { disposeTree(root); texture.dispose(); mask.width = mask.height = 1; world.remove(root); },
  };
}
