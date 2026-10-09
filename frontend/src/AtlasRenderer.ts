import * as THREE from "three";
import { createOpticalPass } from "./OpticalPass";
import { createGlobalNetwork } from "./GlobalNetwork";
import { createRouteConnection } from "./RouteConnection";
import { createAtmosphere } from "./Atmosphere";
import { createRouteFocus } from "./RouteFocus";
import { createRoutePortrait } from "./RoutePortrait";
import { createAtlasEnvironment } from "./InstrumentEnvironment";
import { createSceneTransition } from "./SceneTransition";
import { createNightDeparture, DEPARTURE_DURATION } from "./NightDeparture";
import { INDIA_POINTS, airportPosition, schematicPosition, easeOutCubic } from "./atlasGeometry";
import { createLiquidSurface } from "./LiquidSurface";
import { isMotionEnabled, MOTION_EVENT } from "./motion";
import type { DashboardData, RouteRow } from "./types";
import { createSpatialWorld, type WorldChapter, type SpatialPoint } from "./SpatialWorld";

type Options = {
  routes: RouteRow[];
  selected: string;
  paused: boolean;
  chapter?: WorldChapter;
  data?: DashboardData | null;
  history?: SpatialPoint[];
  onHover: (route: string | null) => void;
  onSelect: (route: string) => void;
  onReady: () => void;
  onFailure: () => void;
  opening: boolean;
  onOpeningChange: (active: boolean) => void;
};
type RouteArt = { route: RouteRow; curve: THREE.CubicBezierCurve3; connection:ReturnType<typeof createRouteConnection>; hit: THREE.Mesh; tracer: THREE.Group; selection:{value:number}; focus:number };
const clamp = THREE.MathUtils.clamp;

export function createAtlas(host: HTMLDivElement, labels: HTMLDivElement, options: Options) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
  renderer.domElement.setAttribute("aria-hidden", "true");
  renderer.domElement.className = "atlas-canvas";
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, innerWidth < 700 ? 1.25 : 1.5));
  renderer.setClearColor("#080d18");
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.shadowMap.enabled = false;
  host.appendChild(renderer.domElement);

  const optical = createOpticalPass(renderer);
  renderer.info.autoReset=false;
  let globalPerspective=false;
  const scene = new THREE.Scene();
  const atmosphere = createAtmosphere(scene);
  const spatial = createSpatialWorld(scene);
  const sceneTransition = createSceneTransition(renderer,scene);
  const departure = createNightDeparture(scene);
  let chapter = options.chapter || "overview", journey = 0, targetJourney = 0;
  
  spatial.chapter(chapter);spatial.data(options.data || null);spatial.history(options.history || []);
  // Responsive fitting can place the camera farther away on phones. Distance
  // fog would fade the geographic surface instead of preserving its contrast.
  const camera = new THREE.PerspectiveCamera(39, 1, .1, 90);
  const world = new THREE.Group();
  scene.add(world);
  const globe=createGlobalNetwork(world);globe.routes(options.routes);
  const environments = new THREE.PMREMGenerator(renderer);
  const room = new THREE.Scene();room.background=new THREE.Color("#080f1c");
  // A dark photographic studio: narrow softboxes, rich reflections, no white walls.
  for(const [x,y,z,width,height,color,power] of [[-5,7,3,1.4,12,"#e7effa",4],[5,7,-2,1,10,"#9dbce5",3],[0,5,-8,10,.65,"#f2c58a",3]] as const){
    const strip=new THREE.Mesh(new THREE.PlaneGeometry(width,height),new THREE.MeshBasicMaterial({color:new THREE.Color(color).multiplyScalar(power),side:THREE.DoubleSide}));
    strip.position.set(x,y,z);strip.lookAt(0,0,0);room.add(strip);
  }
  const environment = environments.fromScene(room, .04);
  scene.environment = environment.texture;
  scene.environmentIntensity = 1;
  room.traverse(child=>{if(child instanceof THREE.Mesh){child.geometry.dispose();child.material.dispose();}});
  environments.dispose();
  scene.add(new THREE.HemisphereLight("#cbdaf0", "#0b1630", .95));
  const key = new THREE.DirectionalLight("#faf0dd", 2.1);
  key.position.set(-7, 15, 7);
  scene.add(key);
  const rim = new THREE.DirectionalLight("#94bce8", 3.2);
  rim.position.set(7, 4, -9); scene.add(rim);
  const movingLight=new THREE.PointLight("#cfddf0",6,18,2);movingLight.position.set(-2,4,2);scene.add(movingLight);
  const routeClock={value:0};
  const beaconImage=document.createElement("canvas");beaconImage.width=beaconImage.height=64;
  const beaconContext=beaconImage.getContext("2d")!;
  const beaconGlow=beaconContext.createRadialGradient(32,32,0,32,32,32);
  beaconGlow.addColorStop(0,"rgba(255,248,229,1)");beaconGlow.addColorStop(.13,"rgba(255,209,139,.65)");beaconGlow.addColorStop(.4,"rgba(239,173,91,.14)");beaconGlow.addColorStop(1,"rgba(239,173,91,0)");
  beaconContext.fillStyle=beaconGlow;beaconContext.fillRect(0,0,64,64);
  const beaconTexture=new THREE.CanvasTexture(beaconImage);

  const liquid = createLiquidSurface(world);
  const atlasEnvironment = createAtlasEnvironment(world);
  host.dataset.artDirection = "liquid-atlas";
  host.dataset.surfaceVertices = String(liquid.vertices);

  const routesGroup = new THREE.Group(); world.add(routesGroup);
  const routeFocus = createRouteFocus(world);
  const portrait = createRoutePortrait(world);
  let portraitCode="";
  let arts: RouteArt[] = [];
  const projection = new THREE.Vector3();
  const trailPoint=new THREE.Vector3(),trailSize={value:1};
  let trailPositions:THREE.BufferAttribute|undefined,trailAlphas:THREE.BufferAttribute|undefined;
  const reducedQuery = matchMedia("(prefers-reduced-motion: reduce)");
  let reduced = reducedQuery.matches, paused = options.paused, siteMotion = isMotionEnabled();
  let stopped = false, inView = true, ready = false, compiled = false, raf = 0, lastFrame = 0, lastTime = 0;
  let departureActive = options.opening && chapter === "overview" && !reduced && !paused && siteMotion;
  let openingAnnounced = false;
  let time = 0, intro = departureActive ? 0 : 4, expanded = false, explosion = 0;
  let routeIntro = 0, hasRouteData = true;
  let activeUntil = 0, selected = options.selected, hovered: string | null = null;
  let yaw = -.12, targetYaw = -.12, pitch = 0, targetPitch = 0, pointerX = 0, pointerY = 0;
  let down: {x:number;y:number;id:number} | null = null, dragged = false, scrollProgress = 0;
  let targetPointerX = 0, targetPointerY = 0;
  let cameraDistance = 0;
  let methodDistance=0;
  let portraitInspectorTop=0;
  const cameraCue=new THREE.Vector3(),targetCameraCue=new THREE.Vector3();
  let archiveApproach=false,archiveBlend=0;
  const archiveCenter=new THREE.Vector3(),archiveEye=new THREE.Vector3(),archiveLook=new THREE.Vector3();
  let manualCamera=false,selectionAge=2;
  const fitPoint = new THREE.Vector3();
  const lightingColor = new THREE.Color(), lightingRim = new THREE.Color();
  const coastalPoints = INDIA_POINTS.map(point => { const [x,z] = schematicPosition(point); return new THREE.Vector3(x,.55,z); });
  const networkFitPoints = [...coastalPoints, ...atlasEnvironment.fitPoints];
  const globeFitPoints=Array.from({length:96},(_,i)=>{const lat=Math.acos(1-2*(i+.5)/96),lon=i*2.399963;return new THREE.Vector3(Math.sin(lat)*Math.cos(lon),Math.cos(lat),Math.sin(lat)*Math.sin(lon)).multiplyScalar(4.55);});
  const raycaster = new THREE.Raycaster(), pointer = new THREE.Vector2();
  const labelElements = new Map<string, HTMLElement>();
  const labelPositions = new Map<string, THREE.Vector3>();
  const airportRings: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>[] = [];
  const airportArt: THREE.Object3D[]=[];
  let lastWidth = 0, lastHeight = 0;

  function finishOpening() {
    intro=4;departureActive=false;
    if(openingAnnounced){openingAnnounced=false;options.onOpeningChange(false);}
  }
  function departureRoute() {
    const lead=arts.find(art=>art.route.route===selected&&art.route.available)||arts.find(art=>art.route.available);
    departure.route(lead?.route.route||"",lead?.curve);
  }

  function inspectRoute(code:string|null) {
    const art=arts.find(item=>item.route.route===code);
    portraitCode=art?.route.route||"";portrait.request(art?.curve||null);
    portraitInspectorTop=host.parentElement?.querySelector<HTMLElement>(".atlas-connection")?.offsetTop??host.clientHeight-240;
    host.dataset.portraitRoute=portraitCode||"none";
    if(art){finishOpening();expanded=false;targetJourney=0;targetYaw=-.12;targetPitch=0;}
    highlight();wake();
  }

  function disposeObject(object: THREE.Object3D) {
    object.traverse(child => {
      if (child instanceof THREE.Mesh || child instanceof THREE.Line || child instanceof THREE.Points) {
        child.geometry.dispose();
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        materials.forEach(material => material.dispose());
      }
      if(child instanceof THREE.Sprite)child.material.dispose();
    });
  }
  function buildRoutes(routes: RouteRow[]) {
    routeIntro = reduced || paused || !siteMotion ? 2 : 0;
    hasRouteData = routes.length > 0;
    selectionAge=selected!=="ALL"?0:2;
    disposeObject(routesGroup); routesGroup.clear(); arts = []; airportRings.length = 0;airportArt.length=0; labelElements.clear(); labelPositions.clear();
    const airports = new Map<string,[number,number]>();
    routes.forEach(route => { airports.set(route.origin,airportPosition(route.origin,route.origin_xy)); airports.set(route.destination,airportPosition(route.destination,route.destination_xy)); });
    airports.forEach((xy,code) => {
      const [x,z] = schematicPosition(xy), point = new THREE.Vector3(x,.53,z);
      labelPositions.set(code, new THREE.Vector3(x,.72,z));
      const label = labels.querySelector<HTMLElement>(`[data-airport="${code}"]`); if (label) labelElements.set(code,label);
      const node = new THREE.Mesh(new THREE.SphereGeometry(.055,16,12), new THREE.MeshStandardMaterial({ color:"#f0d1a3", emissive:"#c59150", emissiveIntensity:.4, roughness:.25, metalness:.45 }));
      node.position.copy(point); routesGroup.add(node);
      const beacon=new THREE.Sprite(new THREE.SpriteMaterial({map:beaconTexture,transparent:true,opacity:.75,depthWrite:false,blending:THREE.AdditiveBlending}));
      beacon.position.copy(point);beacon.scale.set(.65,.65,1);routesGroup.add(beacon);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(.11,.009,6,40), new THREE.MeshBasicMaterial({ color:"#e6be89", transparent:true, opacity:.6 }));
      ring.rotation.x = Math.PI / 2; ring.position.copy(point).add(new THREE.Vector3(0,-.13,0)); routesGroup.add(ring); airportRings.push(ring);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(.008,.008,.35,8), new THREE.MeshStandardMaterial({color:"#a6b4c7",metalness:.5,roughness:.3}));
      stem.position.set(x,.355,z); routesGroup.add(stem);
      airportArt.push(node,beacon,ring,stem);
      for(const object of [node,beacon,ring,stem])object.userData.introScale=object.scale.clone();
    });
    routes.forEach((route,i) => {
      const [x1,z1] = schematicPosition(airportPosition(route.origin,route.origin_xy)), [x2,z2] = schematicPosition(airportPosition(route.destination,route.destination_xy));
      const start = new THREE.Vector3(x1,.53,z1), end = new THREE.Vector3(x2,.53,z2);
      const distance = start.distanceTo(end), height = .9 + distance * .3;
      const curve = new THREE.CubicBezierCurve3(start, new THREE.Vector3(x1+(x2-x1)*.28,height,z1+(z2-z1)*.28), new THREE.Vector3(x1+(x2-x1)*.72,height,z1+(z2-z1)*.72), end);
      const selection={value:0};
      const connection=createRouteConnection(curve,routeClock,i*.17);
      connection.resize(host.clientWidth,host.clientHeight,renderer.getPixelRatio());routesGroup.add(connection.mesh);
      const hit = new THREE.Mesh(new THREE.TubeGeometry(curve,32,.17,4,false), new THREE.MeshBasicMaterial());
      hit.visible = false; hit.userData.route = route.route; routesGroup.add(hit);
      const tracer = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(.037,12,8), new THREE.MeshBasicMaterial({color:"#f6d9b0",transparent:true,depthWrite:false}));
      tracer.add(body); routesGroup.add(tracer);
      arts.push({route,curve,connection,hit,tracer,selection,focus:0});
    });
    // One dynamic point buffer replaces seven individual meshes per connection.
    trailPositions=new THREE.BufferAttribute(new Float32Array(routes.length*7*3),3).setUsage(THREE.DynamicDrawUsage);
    trailAlphas=new THREE.BufferAttribute(new Float32Array(routes.length*7),1).setUsage(THREE.DynamicDrawUsage);
    const ages=Float32Array.from({length:routes.length*7},(_,i)=>i%7);
    const trailGeometry=new THREE.BufferGeometry();trailGeometry.setAttribute("position",trailPositions);trailGeometry.setAttribute("aAlpha",trailAlphas);trailGeometry.setAttribute("aAge",new THREE.BufferAttribute(ages,1));
    const trailMaterial=new THREE.ShaderMaterial({uniforms:{uViewport:trailSize},vertexShader:`uniform float uViewport;attribute float aAlpha;attribute float aAge;varying float vAlpha;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp((.04-aAge*.003)*uViewport/-mv.z,1.,3.);vAlpha=aAlpha;}`,fragmentShader:`varying float vAlpha;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(.94,.77,.53,(1.-smoothstep(.12,.5,d))*vAlpha);}`,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
    const trails=new THREE.Points(trailGeometry,trailMaterial);trails.frustumCulled=false;routesGroup.add(trails);
    routesGroup.visible = true;
    departureRoute();highlight(); wake();
  }
  function highlight() {
    const focusCode=portraitCode || hovered || selected;
    globe.focus(focusCode === "ALL" ? "" : focusCode);
    const focused = arts.find(art => art.route.route === focusCode)?.route;
    routeFocus.focus(focused?.route || "", focused ? schematicPosition(airportPosition(focused.origin, focused.origin_xy)) : undefined, focused ? schematicPosition(airportPosition(focused.destination, focused.destination_xy)) : undefined);
    labelElements.forEach((label, code) => { label.dataset.focused = String(code === focused?.origin || code === focused?.destination); });
    const chosen=arts.find(art=>art.route.route===selected);
    if(chosen&&!manualCamera&&!globalPerspective){const a=chosen.curve.v0,b=chosen.curve.v3;targetCameraCue.set(clamp((a.x+b.x)*.45,-1.75,1.75),-1.5,clamp((a.z+b.z)*.22,-1.2,1.2));}
    else targetCameraCue.set(0,0,0);
    arts.forEach(art => {
      const active = portraitCode ? art.route.route === portraitCode : art.route.route === selected || art.route.route === hovered;
      art.focus=active?1:0;
    });
  }
  function size() {
    const width = host.clientWidth, height = host.clientHeight;
    if (!width || !height) return;
    if(lastWidth&&(lastWidth!==width||lastHeight!==height))finishOpening();
    lastWidth=width;lastHeight=height;
    methodDistance=0;
    portraitInspectorTop=host.parentElement?.querySelector<HTMLElement>(".atlas-connection")?.offsetTop??height-240;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio,width<700?1.25:1.5));
    renderer.setSize(width,height,false); camera.aspect = width/height; camera.updateProjectionMatrix(); wake();
    atmosphere.resize(width,height);
    departure.resize(width,height);
    sceneTransition.resize();
    optical.resize(width,height);host.dataset.optics=optical.enabled()?"hdr-diffusion":"direct";
    trailSize.value=height*renderer.getPixelRatio()/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)));
    arts.forEach(art=>art.connection.resize(width,height,renderer.getPixelRatio()));
  }
  function updateLabels() {
    const globePositions=globalPerspective?globe.positions(camera):null;
    const spread=new Map<string,{x:number;y:number;sourceX:number;sourceY:number}>();
    if(globePositions&&host.clientWidth<700){
      const positions=[...globePositions].map(([code,p])=>{const projected=p.clone().project(camera);return {code,x:(projected.x*.5+.5)*host.clientWidth,y:(-projected.y*.5+.5)*host.clientHeight};}).sort((a,b)=>a.y-b.y);
      const x=Math.min(host.clientWidth-55,Math.max(0,...positions.map(p=>p.x))+24),middle=positions.reduce((sum,p)=>sum+p.y,0)/Math.max(1,positions.length);
      positions.forEach((p,i)=>spread.set(p.code,{x,y:middle+(i-(positions.length-1)/2)*24,sourceX:p.x,sourceY:p.y}));
    }
    labelPositions.forEach((position,code) => {
      const label = labelElements.get(code); if (!label) return;
      if(globePositions){const globePoint=globePositions.get(code);if(!globePoint){label.style.opacity="0";return;}projection.copy(globePoint).project(camera);}else projection.copy(position).applyMatrix4(world.matrixWorld).project(camera);
      const x = (projection.x*.5+.5)*host.clientWidth, y = (-projection.y*.5+.5)*host.clientHeight;
      const slot=spread.get(code);label.dataset.leader=String(!!slot);
      if(slot){const dx=slot.x+8-slot.sourceX,dy=slot.y+3-slot.sourceY;label.style.setProperty("--leader-width",`${Math.hypot(dx,dy)}px`);label.style.setProperty("--leader-angle",`${Math.atan2(dy,dx)}rad`);}
      label.style.transform = `translate3d(${slot?.x ?? x}px,${slot?.y ?? y}px,0)`;
      const portraitEndpoint=!portraitCode||label.dataset.focused==="true";
      label.style.opacity = !portraitEndpoint || projection.z > 1 || explosion > .5 ? "0" : String(THREE.MathUtils.smoothstep(intro,2,2.65));
    });
  }
  function fitCoast(narrow: boolean, initialDistance: number, entry: number, damping: number) {
    const width=host.clientWidth,height=host.clientHeight;
    const safe={left:narrow?22:width*.38,right:width-(narrow?22:40),top:narrow?234:82,bottom:narrow?Math.min(455,height-465):height-76};
    let left=0,right=0,top=0,bottom=0;
    const measure=()=>{
      left=Infinity;right=-Infinity;top=Infinity;bottom=-Infinity;
      const lowerLayer=Math.min(-liquid.layerDepth(),-.72);
      const points=globalPerspective?globeFitPoints:networkFitPoints;
      points.forEach((point,index)=>{
        // Fit separated contour layers too, including the southern island group.
        const geographic=!globalPerspective&&index<coastalPoints.length;
        for(let layer=0;layer<(geographic?2:1);layer++){
          fitPoint.copy(point);if(geographic)fitPoint.y=layer?lowerLayer:.55;fitPoint.applyMatrix4(world.matrixWorld).project(camera);
          const x=(fitPoint.x*.5+.5)*width,y=(-fitPoint.y*.5+.5)*height;left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
        }
      });
    };
    const project=(distance:number)=>{
      camera.clearViewOffset();
      const approach=(1-sceneTransition.progress())*2;
      camera.position.set((4.8+entry*7-Math.sin(journey*Math.PI)*6+journey*3+cameraCue.x+approach)*distance,(16-entry*7-journey*6+cameraCue.y)*distance,(11.5+entry*8+journey*3+cameraCue.z+approach)*distance);
      if(globalPerspective)camera.position.set(4.8*distance,8*distance,16*distance);
      camera.lookAt(0,0,0);camera.updateMatrixWorld(true);measure();
      return right-left<=safe.right-safe.left && bottom-top<=safe.bottom-safe.top;
    };
    let desired=initialDistance;
    if(!project(desired)){let low=desired,high=desired*4;for(let i=0;i<10;i++){const middle=(low+high)/2;if(project(middle))high=middle;else low=middle;}desired=high;}
    cameraDistance=cameraDistance?cameraDistance+(desired-cameraDistance)*damping:desired;
    if(!project(cameraDistance)){cameraDistance=desired;project(desired);}
    // Fit dimensions first, then place the complete silhouette in its responsive region.
    // Off-center projection keeps perspective and ray casting correct without cropping.
    const dx=(left+right-safe.left-safe.right)/2,dy=(top+bottom-safe.top-safe.bottom)/2;
    camera.setViewOffset(width,height,dx,dy,width,height);measure();
    host.dataset.mapBounds=JSON.stringify({left,right,top,bottom,width,height});
  }
  function render(now: number) {
    raf = 0;
    if (stopped || !compiled || !inView || document.hidden) return;
    // Keep the fractional frame remainder; exact 16.67ms comparisons can halve 60Hz rendering.
    const frameInterval = 1000/60, elapsed = now-lastFrame;
    if (elapsed < frameInterval-1) { raf=requestAnimationFrame(render); return; }
    const dt = Math.min(.05,(now-lastTime)/1000 || .016); lastTime=now;
    lastFrame=now-(elapsed%frameInterval);
    const moving = !paused && !reduced && siteMotion;
    if (moving) { time += dt; intro = Math.min(4,intro+dt);routeIntro=Math.min(2,routeIntro+dt);selectionAge=Math.min(2,selectionAge+dt); }
    if(departureActive&&intro>=DEPARTURE_DURATION)finishOpening();
    if(departureActive&&!openingAnnounced){openingAnnounced=true;options.onOpeningChange(true);}
    routeClock.value=time;movingLight.position.set(Math.sin(time*.17)*4,4.5,Math.cos(time*.13)*3);
    const damping = reduced || !siteMotion ? 1 : 1-Math.exp(-dt*7);
    cameraCue.lerp(targetCameraCue,damping);
    const chapterProgress=sceneTransition.update(dt,moving);
    host.dataset.chapterProgress=chapterProgress.toFixed(3);
    host.dataset.cameraCue=JSON.stringify(cameraCue.toArray());
    const focusState = routeFocus.update(time, damping);
    liquid.focus(focusState.origin, focusState.destination, globalPerspective?0:focusState.strength);
    liquid.visible(!globalPerspective);globe.update(time,damping);routeFocus.visible(!globalPerspective);
    host.dataset.focusedRoute = focusState.code;
    host.dataset.focusStrength = focusState.strength.toFixed(3);
    journey += (targetJourney-journey)*damping;
    world.visible=(chapter==="overview" || chapter==="routes")&&(!departureActive||intro>1.05);
    globe.visible(globalPerspective&&world.visible);
    explosion += ((expanded ? 1 : 0)-explosion)*damping;
    yaw += (targetYaw-yaw)*damping; pitch += (targetPitch-pitch)*damping;
    pointerX += (targetPointerX-pointerX)*damping; pointerY += (targetPointerY-pointerY)*damping;
    movingLight.position.x+=pointerX*5;movingLight.position.z+=pointerY*4;
    const inputWeight=departureActive?THREE.MathUtils.smoothstep(intro,2.75,DEPARTURE_DURATION):1;
    const float = reduced ? 0 : Math.sin(time*.4)*.025;
    world.position.y = float;
    world.rotation.y = yaw + (reduced ? 0 : Math.sin(time*.12)*.035) + (reduced || !siteMotion ? 0 : (pointerX*.045 + scrollProgress*.15)*inputWeight);
    world.rotation.x = pitch + (reduced || !siteMotion ? 0 : (pointerY*.025 + scrollProgress*.05)*inputWeight);
    const assembly = easeOutCubic((intro-1.1)/1.85);
    const coast = easeOutCubic((intro-1.05)/1.15);
    const openingLayers = Math.sin(clamp((intro-1.05)/2.15,0,1)*Math.PI)*.45;
    const airportReveal = THREE.MathUtils.smoothstep(intro,1.9,2.6);
    liquid.update(time,assembly,Math.max(openingLayers,explosion,THREE.MathUtils.smoothstep(journey,.6,1)),coast,clamp((intro-1.1)/1.85,0,1));
    atlasEnvironment.update(world.visible&&!globalPerspective, liquid.layerDepth(), portrait.active()?1:0);
    host.dataset.instrumentBed=world.visible&&!globalPerspective?"graphite-recess":"hidden";
    key.position.set(8-15*assembly,6+9*assembly,-4+11*assembly);
    // Broad photographic lighting follows the same chapter clock as the camera reveal.
    lightingColor.set(chapter==="history"?"#ffe0b2":chapter==="quality"?"#dbefe7":"#faf0dd");
    lightingRim.set(chapter==="history"?"#abbcd7":chapter==="quality"?"#9fcebf":"#94bce8");
    key.color.lerp(lightingColor,moving?damping:1);rim.color.lerp(lightingRim,moving?damping:1);
    scene.environmentIntensity=THREE.MathUtils.lerp(scene.environmentIntensity,portrait.active()?1.16:chapter==="method"?.85:1,moving?damping:1);
    host.dataset.openingPhase=intro<.65?"runway":intro<1.45?"lift":intro<2?"coast":intro<2.45?"surface":intro<DEPARTURE_DURATION?"routes":"ready";
    host.dataset.openingTime=intro.toFixed(3);
    host.dataset.airportReveal=airportReveal.toFixed(3);
    airportArt.forEach(object=>{object.visible=airportReveal>.01;object.scale.copy(object.userData.introScale).multiplyScalar(.3+.7*airportReveal);});
    routesGroup.visible = world.visible && hasRouteData && !globalPerspective;
    if(routesGroup.visible)arts.forEach((art,i) => {
      const growth = reduced || !siteMotion ? 1 : Math.min(easeOutCubic((intro-2.05-i*.1)/.75),easeOutCubic((routeIntro-i*.1)/.7));
      art.selection.value+=(art.focus-art.selection.value)*damping;
      const active=art.selection.value;
      const opacity=THREE.MathUtils.lerp(portraitCode?.09:selected!=="ALL"?.25:art.route.available?.8:.3,1,active);
      art.connection.update(art.route.available,active,opacity,growth,selectionAge);
      const phase = (time*.12 + i*.17)%1;
      const passage=THREE.MathUtils.smoothstep(phase,0,.05)*(1-THREE.MathUtils.smoothstep(phase,.95,1));
      art.tracer.visible = art.route.available && growth >= 1 && !reduced && passage>.002;
      (art.tracer.children[0] as THREE.Mesh<THREE.SphereGeometry,THREE.MeshBasicMaterial>).material.opacity=passage*opacity;
      art.curve.getPoint(phase,art.tracer.position);
      for(let j=0;j<7;j++){
        const index=i*7+j,tailPhase=phase-(j+1)*.014;art.curve.getPoint(Math.max(0,tailPhase),trailPoint);
        trailPositions?.setXYZ(index,trailPoint.x,trailPoint.y,trailPoint.z);
        trailAlphas?.setX(index,art.tracer.visible&&tailPhase>0?(.55-j*.065)*opacity*passage:0);
      }
    });
    if(routesGroup.visible&&trailPositions&&trailAlphas){trailPositions.needsUpdate=true;trailAlphas.needsUpdate=true;}
    if(routesGroup.visible)airportRings.forEach((ring,i) => { ring.scale.setScalar((1+Math.sin(time*.35+i)*.07)*(.3+.7*airportReveal)); ring.material.opacity=.45*airportReveal; });
    const narrow = host.clientWidth < 700;
    const distance = (narrow ? 1.05 : .62) + explosion*.07;
    const entry = 1-assembly;
    spatial.update(time,dt,pointerX,pointerY,moving,departureActive?THREE.MathUtils.smoothstep(intro,1.45,2.6):1);
    atmosphere.update(time,pointerX,pointerY,chapter,assembly,dt,moving);
    world.updateMatrixWorld(true);
    if(chapter==="overview"||chapter==="routes"){
      fitCoast(narrow,distance,entry,damping);
      if(!globalPerspective){
        const state=portrait.update(camera,host.clientWidth,host.clientHeight,paused||reduced||!siteMotion?1:1-Math.exp(-dt*4.8),portraitInspectorTop);
        host.dataset.portraitBlend=state.blend.toFixed(3);
        if(state.bounds)host.dataset.portraitBounds=JSON.stringify(state.bounds);
      }
    }
    else if(chapter==="method") {
      // Fit the complete pipeline in its own region, above the inspection controls.
      const width=host.clientWidth,height=host.clientHeight,points=spatial.methodFitPoints();
      const safe={left:narrow?22:width*.42,right:width-28,top:narrow?200:130,bottom:height-(narrow?340:160)};
      const bounds={left:Infinity,right:-Infinity,top:Infinity,bottom:-Infinity};
      const measure=()=>{
        bounds.left=bounds.top=Infinity;bounds.right=bounds.bottom=-Infinity;
        points.forEach(p=>{fitPoint.copy(p).project(camera);const x=(fitPoint.x*.5+.5)*width,y=(-fitPoint.y*.5+.5)*height;bounds.left=Math.min(bounds.left,x);bounds.right=Math.max(bounds.right,x);bounds.top=Math.min(bounds.top,y);bounds.bottom=Math.max(bounds.bottom,y);});
      };
      const project=(distance:number)=>{
        camera.clearViewOffset();camera.position.set((5+(1-chapterProgress)*1.2)*distance,3.4*distance+1.4,12*distance);camera.lookAt(.6,1.4,0);camera.updateMatrixWorld(true);measure();
        return bounds.right-bounds.left<=safe.right-safe.left&&bounds.bottom-bounds.top<=safe.bottom-safe.top;
      };
      // Reuse the fit while it remains safe; moving sculpture bounds still get
      // checked every frame, without ten repeated camera solves per draw.
      if(!methodDistance||!project(methodDistance)){
        let low=.5,high=10;for(let i=0;i<10;i++){const distance=(low+high)/2;if(project(distance))high=distance;else low=distance;}
        methodDistance=high*1.03;project(methodDistance);
      }
      const dx=(bounds.left+bounds.right-safe.left-safe.right)/2,dy=(bounds.top+bounds.bottom-safe.top-safe.bottom)/2;
      camera.setViewOffset(width,height,dx,dy,width,height);measure();
      host.dataset.methodBounds=JSON.stringify({...bounds,width,height});
    } else {
      camera.clearViewOffset();
      const target=chapter==="history"?new THREE.Vector3(-.6,4.3,12-scrollProgress*4):new THREE.Vector3(6,7,12);
      if(narrow)target.multiplyScalar(1.2);
      archiveLook.set(chapter==="history"?1.9:narrow?0:-1.8,chapter==="history"?2.2:1.6,chapter==="history"?-9:0);
      const hasMonth=chapter==="history"&&spatial.archiveCenter(archiveCenter);
      const cameraDamping=paused||reduced||!siteMotion?1:damping;
      archiveBlend=THREE.MathUtils.lerp(archiveBlend,archiveApproach&&hasMonth?1:0,cameraDamping);
      if(hasMonth&&archiveBlend>.001){
        const width=host.clientWidth,height=host.clientHeight;
        const safe={left:narrow?28:width*.4,right:width-28,top:narrow?224:100,bottom:height-(narrow?410:110)};
        const tangent=Math.tan(THREE.MathUtils.degToRad(camera.fov/2));
        const distance=Math.max(4.15/tangent*height/(safe.bottom-safe.top),4.15/tangent/camera.aspect*width/(safe.right-safe.left))*1.07;
        archiveEye.copy(archiveCenter).add(new THREE.Vector3(.6,.5,distance));
        target.lerp(archiveEye,archiveBlend);archiveLook.lerp(archiveCenter,archiveBlend);
        camera.setViewOffset(width,height,(width-safe.left-safe.right)/2*archiveBlend,(height-safe.top-safe.bottom)/2*archiveBlend,width,height);
      }
      camera.position.lerp(target,cameraDamping);camera.lookAt(archiveLook);camera.updateMatrixWorld(true);
      host.dataset.archiveApproach=String(archiveApproach&&hasMonth);host.dataset.archiveBlend=archiveBlend.toFixed(3);
    }
    departure.update(intro,departureActive&&chapter==="overview",world.matrixWorld);
    host.dataset.departureRoute=departure.routeCode();host.dataset.departureMorph=departure.morph().toFixed(3);
    labelElements.forEach(label=>label.style.visibility=world.visible?"visible":"hidden");
    // The compact sectioned machine uses crisp material lighting. Reserve the
    // full-resolution HDR diffusion chain for the expansive network/optical scenes.
    const diffuse=chapter!=="method";
    host.dataset.optics=optical.enabled()&&diffuse?"hdr-diffusion":"direct";
    updateLabels();spatial.labels(camera,host,labels);renderer.info.reset();optical.render(scene,camera,diffuse);
    if(world.visible){projection.set(-.69,.082,1.035).applyMatrix4(world.matrixWorld).project(camera);host.dataset.surfaceSample=JSON.stringify({x:(projection.x*.5+.5)*host.clientWidth,y:(-projection.y*.5+.5)*host.clientHeight});}
    host.dataset.layerDepth=liquid.layerDepth().toFixed(3);host.dataset.chapter=chapter;host.dataset.journey=journey.toFixed(3);host.dataset.drawCalls=String(renderer.info.render.calls);
    host.dataset.gpuGeometries=String(renderer.info.memory.geometries);host.dataset.gpuTextures=String(renderer.info.memory.textures);
    host.dataset.frame = String(Number(host.dataset.frame || 0)+1);
    host.dataset.sceneState = expanded ? "exploded" : departureActive ? "assembling" : "assembled";
    if (!ready) { ready=true; options.onReady(); }
    if (moving || now < activeUntil || Math.abs(explosion-(expanded?1:0))>.002) raf=requestAnimationFrame(render);
  }
  function wake() {
    if (stopped) return;
    activeUntil=performance.now()+(reduced || !siteMotion ? 0 : 1100);
    if (!raf && inView && !document.hidden) { lastFrame=performance.now()-20;lastTime=performance.now()-16;raf=requestAnimationFrame(render); }
  }
  function pick(event: PointerEvent) {
    if ((chapter!=="overview" && chapter!=="routes") || !hasRouteData) return;
    const rect=renderer.domElement.getBoundingClientRect();
    pointer.set((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1);
    raycaster.setFromCamera(pointer,camera);
    const hit=globalPerspective?globe.pick(raycaster):raycaster.intersectObjects(arts.map(art=>art.hit),false)[0];
    return hit?.object.userData.route as string | undefined;
  }
  function pointerMove(event: PointerEvent) {
    const rect=renderer.domElement.getBoundingClientRect();
    if (down) {
      const dx=event.clientX-down.x, dy=event.clientY-down.y;
      if (Math.abs(dx)+Math.abs(dy)>5) dragged=true;
      targetYaw=clamp(targetYaw+dx*.004,globalPerspective?-Math.PI:-1.3,globalPerspective?Math.PI:1.3); targetPitch=clamp(targetPitch+dy*.002,globalPerspective?-.8:-.15,globalPerspective?.8:.2);
      down.x=event.clientX; down.y=event.clientY;
    } else {
      targetPointerX=(event.clientX-rect.left)/rect.width-.5; targetPointerY=(event.clientY-rect.top)/rect.height-.5;
      const next=pick(event)||null;
      if (next!==hovered) { hovered=next; options.onHover(next); highlight(); }
      renderer.domElement.style.cursor=hovered ? "pointer" : "grab";
    }
    wake();
  }
  function pointerDown(event: PointerEvent) {
    if (event.button!==0) return;
    finishOpening();manualCamera=true;targetCameraCue.set(0,0,0);
    down={x:event.clientX,y:event.clientY,id:event.pointerId}; dragged=false;
    renderer.domElement.setPointerCapture(event.pointerId); renderer.domElement.style.cursor="grabbing";
  }
  function pointerUp(event: PointerEvent) {
    if (!down) return;
    if (!dragged) { const route=pick(event); if (route) options.onSelect(route===selected ? "ALL" : route); }
    if (renderer.domElement.hasPointerCapture(event.pointerId)) renderer.domElement.releasePointerCapture(event.pointerId);
    down=null; renderer.domElement.style.cursor="grab"; wake();
  }
  function pointerLeave() { if (!down) { targetPointerX=0;targetPointerY=0;hovered=null;options.onHover(null);highlight();wake(); } }
  function pointerCancel() { down=null;dragged=false;renderer.domElement.style.cursor="grab";wake(); }
  function scroll() { const rect=host.getBoundingClientRect(); scrollProgress=clamp(-rect.top/innerHeight,-.15,1); wake(); }
  function visibility() { if (document.hidden) { cancelAnimationFrame(raf);raf=0; } else wake(); }
  function preference() { reduced=reducedQuery.matches;siteMotion=isMotionEnabled();if(reduced)finishOpening();wake(); }
  function contextLost(event: Event) { event.preventDefault(); options.onFailure(); }
  renderer.domElement.addEventListener("pointermove",pointerMove);
  renderer.domElement.addEventListener("pointerdown",pointerDown);
  renderer.domElement.addEventListener("pointerup",pointerUp);
  renderer.domElement.addEventListener("pointercancel",pointerCancel);
  renderer.domElement.addEventListener("pointerleave",pointerLeave);
  renderer.domElement.addEventListener("webglcontextlost",contextLost);
  window.addEventListener("scroll",scroll,{passive:true});window.addEventListener(MOTION_EVENT,preference); document.addEventListener("visibilitychange",visibility); reducedQuery.addEventListener("change",preference);
  const resize=new ResizeObserver(size);resize.observe(host);
  const intersection=new IntersectionObserver(entries=>{inView=entries[0].isIntersecting;if(inView)wake();else{cancelAnimationFrame(raf);raf=0;}},{rootMargin:"80px"});intersection.observe(host);
  buildRoutes(options.routes);size();
  // Precompile physical materials without blocking the first visible animation frame.
  camera.position.set(7,14,14); camera.lookAt(0,0,0); camera.updateMatrixWorld(true);
  renderer.compileAsync(scene,camera).then(() => { if (!stopped) { compiled=true;wake(); } }).catch(() => { if (!stopped) options.onFailure(); });
  return {
    update(routes: RouteRow[], route: string) {
      if(route!==selected){manualCamera=false;finishOpening();}
      selected=route;globe.routes(routes);
      if(portraitCode&&!routes.some(row=>row.route===portraitCode)){portraitCode="";portrait.request(null);host.dataset.portraitRoute="none";}
      if (!routes.length) { if(arts.length)finishOpening();hasRouteData=false;routesGroup.visible=false;routeFocus.clear();departure.route("");targetCameraCue.set(0,0,0);wake();return; }
      hasRouteData=true;
      const sameTopology = routes.length===arts.length && routes.every((row,i) => row.route===arts[i].route.route && row.origin_xy.join()===arts[i].route.origin_xy.join() && row.destination_xy.join()===arts[i].route.destination_xy.join());
      if (!sameTopology) { buildRoutes(routes);return; }
      arts.forEach((art,i) => { art.route=routes[i]; });
      labelElements.clear();
      labelPositions.forEach((_,code) => { const label=labels.querySelector<HTMLElement>(`[data-airport="${code}"]`);if(label)labelElements.set(code,label); });
      routeIntro=reduced || paused || !siteMotion?2:0;selectionAge=selected!=="ALL"?0:2;departureRoute();highlight();wake();
    },
    hover(route: string|null) { hovered=route;highlight();wake(); },
    inspectRoute,
    chapter(value:WorldChapter) { if(value===chapter)return;finishOpening();departure.update(4,false,world.matrixWorld);if(ready&&compiled&&inView&&!document.hidden&&!paused&&!reduced&&siteMotion)sceneTransition.capture(camera);else sceneTransition.finish();chapter=value;spatial.chapter(value);expanded=false;targetYaw=-.12;targetPitch=0;wake(); },
    globe(value:boolean) { if(value===globalPerspective){host.dataset.perspective=value?"globe":"domestic";return;}finishOpening();
      const focusCode=portraitCode||hovered||selected,art=arts.find(a=>a.route.route===focusCode);
      const focal=new THREE.Vector2(.64,.5);
      if(art){
        if(globalPerspective){const positions=globe.positions(camera),a=positions.get(art.route.origin),b=positions.get(art.route.destination);if(a&&b)projection.copy(a).add(b).multiplyScalar(.5).project(camera);else projection.set(0,0,0);}
        else art.curve.getPoint(.5,projection).applyMatrix4(world.matrixWorld).project(camera);
        focal.set(clamp(projection.x*.5+.5,.1,.9),clamp(projection.y*.5+.5,.1,.9));
      }
      if(ready&&compiled&&inView&&!document.hidden&&!paused&&!reduced&&siteMotion)sceneTransition.capture(camera,focal);else sceneTransition.finish();globalPerspective=value;host.dataset.perspective=value?"globe":"domestic";manualCamera=true;targetCameraCue.set(0,0,0);targetYaw=-.12;targetPitch=0;cameraDistance=0;highlight();wake(); },
    inspectCoverage(value:"all"|"available"|"unavailable") { spatial.inspectCoverage(value);host.dataset.coverageFocus=value;wake(); },
    inspectStep(value:number) { spatial.inspectStep(value);host.dataset.methodStep=String(value);wake(); },
    inspectHistory(value:string|null) { spatial.inspectHistory(value);host.dataset.historyDate=value||"none";wake(); },
    approachHistory(value:boolean) { archiveApproach=value;wake(); },
    journey(value:number) { finishOpening();targetJourney=clamp(value,0,1);wake(); },
    data(value:DashboardData|null) { spatial.data(value);wake(); },
    history(points:SpatialPoint[]) { spatial.history(points);host.dataset.historyPoints=String(points.length);wake(); },
    pause(value: boolean) { paused=value;wake(); },
    explode(value: boolean) { finishOpening();expanded=value;if(reduced || !siteMotion)explosion=value?1:0;wake(); },
    skipOpening() { finishOpening();wake(); },
    replay() { sceneTransition.finish();spatial.replay();departureActive=chapter==="overview"&&!reduced&&siteMotion;intro=departureActive?0:4;time=0;expanded=false;explosion=0;journey=targetJourney=0;targetYaw=-.12;targetPitch=0;wake(); },
    resetView() { finishOpening();manualCamera=true;targetCameraCue.set(0,0,0);targetYaw=-.12;targetPitch=0;pointerX=0;pointerY=0;targetPointerX=0;targetPointerY=0;wake(); },
    dispose() {
      stopped=true;cancelAnimationFrame(raf);resize.disconnect();intersection.disconnect();
      window.removeEventListener("scroll",scroll);window.removeEventListener(MOTION_EVENT,preference);document.removeEventListener("visibilitychange",visibility);reducedQuery.removeEventListener("change",preference);
      renderer.domElement.removeEventListener("pointermove",pointerMove);renderer.domElement.removeEventListener("pointerdown",pointerDown);renderer.domElement.removeEventListener("pointerup",pointerUp);renderer.domElement.removeEventListener("pointercancel",pointerCancel);renderer.domElement.removeEventListener("pointerleave",pointerLeave);renderer.domElement.removeEventListener("webglcontextlost",contextLost);
      globe.dispose();optical.dispose();departure.dispose();sceneTransition.dispose();atmosphere.dispose();beaconTexture.dispose();liquid.dispose();disposeObject(scene);environment.dispose();renderer.dispose();renderer.domElement.remove();
    },
  };
}

export type AtlasController = ReturnType<typeof createAtlas>;
