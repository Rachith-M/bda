// Actual isolated route pixels through Vite modules; no API/datastore access.
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright-core';
const executablePath=process.env.BROWSER_PATH||['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/chromium'].find(existsSync);
const browser=await chromium.launch({executablePath,headless:true,args:process.env.GPU_MODE==='hardware'?[]:['--use-gl=angle','--use-angle=swiftshader']});
const page=await browser.newPage(),errors=[];
page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
try {
 await page.route('**/__route-lighting',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><html><body></body></html>'}));
 await page.goto((process.env.APP_URL||'http://localhost:5174')+'/__route-lighting');
 const results=await page.evaluate(async()=>{
  const THREE=await import('/node_modules/.vite/deps/three.js');
  const {createRouteConnection}=await import('/src/RouteConnection.ts');
  const {createOpticalPass}=await import('/src/OpticalPass.ts');
  const {AIRPORT_POSITIONS,schematicPosition}=await import('/src/atlasGeometry.ts');
  const results=[];
  for(const [width,height,ratio] of [[960,640,1.5],[390,640,1.25]]){
   const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setPixelRatio(ratio);renderer.setSize(width,height);renderer.setClearColor('#080d18');renderer.toneMapping=THREE.ACESFilmicToneMapping;
   const scene=new THREE.Scene(),clock={value:3},optical=createOpticalPass(renderer);optical.resize(width,height);
   const a=schematicPosition(AIRPORT_POSITIONS.DEL),b=schematicPosition(AIRPORT_POSITIONS.BOM);
   const start=new THREE.Vector3(a[0],.53,a[1]),end=new THREE.Vector3(b[0],.53,b[1]),elevation=.9+start.distanceTo(end)*.3;
   const curve=new THREE.CubicBezierCurve3(start,new THREE.Vector3(start.x+(end.x-start.x)*.28,elevation,start.z+(end.z-start.z)*.28),new THREE.Vector3(start.x+(end.x-start.x)*.72,elevation,start.z+(end.z-start.z)*.72),end);
   const connection=createRouteConnection(curve,clock,0);connection.resize(width,height,ratio);connection.update(true,0,1,1,2);scene.add(connection.mesh);
   const camera=new THREE.PerspectiveCamera(39,width/height,.1,90);camera.position.set(5,width<700?19:10,width<700?25:12);camera.lookAt(-2,1,1);camera.updateMatrixWorld();
   const light=new THREE.PointLight('#ffffff',50);light.position.set(0,3,3);scene.add(light);
   const gl=renderer.getContext(),size=new THREE.Vector2();renderer.getDrawingBufferSize(size);
   const render=()=>{optical.render(scene,camera);const data=new Uint8Array(size.x*size.y*4);gl.readPixels(0,0,size.x,size.y,gl.RGBA,gl.UNSIGNED_BYTE,data);return data;};
   const differences=(a,b)=>{let count=0;for(let i=0;i<a.length;i+=4)if([0,1,2].some(c=>Math.abs(a[i+c]-b[i+c])>1))count++;return count;};
   const baseline=render(),samples=[];
   for(let i=2;i<127;i++){
    const p=curve.getPoint(i/128).project(camera),x=Math.round((p.x*.5+.5)*size.x),y=Math.round((p.y*.5+.5)*size.y);let peak=0;
    for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){const offset=((y+dy)*size.x+x+dx)*4;peak=Math.max(peak,baseline[offset]*.2126+baseline[offset+1]*.7152+baseline[offset+2]*.0722);}
    samples.push(peak);
   }
   let lightingChanges=0;for(const position of [[-8,7,4],[3,12,-9],[8,-4,7]]){light.position.set(...position);lightingChanges+=differences(baseline,render());}
   clock.value=(1-.0001)/.12;const ending=render();clock.value=(1+.0001)/.12;const beginning=render();const wrapChanges=differences(ending,beginning);
   connection.update(false,0,.8,1,2);clock.value=2;const missingA=render();clock.value=5;const missingB=render();const missingChanges=differences(missingA,missingB);
   const extension=gl.getExtension('WEBGL_debug_renderer_info');
   results.push({width,ratio,optics:optical.enabled()?'hdr':'direct',minimumPathBrightness:Math.min(...samples),lightingChanges,wrapChanges,missingChanges,gpuError:gl.getError(),renderer:extension?gl.getParameter(extension.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER)});
   optical.dispose();connection.mesh.geometry.dispose();connection.mesh.material.dispose();renderer.dispose();
  }
  return results;
 });
 for(const result of results){
  assert(result.minimumPathBrightness>35,`Continuous city-to-city route pixels at ${result.width}px (${result.minimumPathBrightness})`);
  assert.equal(result.lightingChanges,0,'Studio light movement cannot break route illumination');
  assert.equal(result.wrapChanges,0,'Light passage fades seamlessly across its endpoint wrap');
  assert.equal(result.missingChanges,0,'Unavailable routes have no traveling light');
  assert.equal(result.gpuError,0);
 }
 assert.deepEqual(errors,[]);console.log(JSON.stringify(results));
 console.log('PASS: continuous actual route pixels on HDR/direct paths, stable studio-light response, seamless light passage, static unavailable routes and no GPU errors.');
}finally{await browser.close();}
