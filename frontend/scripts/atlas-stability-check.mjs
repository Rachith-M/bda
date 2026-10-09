// Isolated rendering regression. Run against a Vite dev server; no API/store access.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
const executablePath=process.env.BROWSER_PATH||['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/chromium'].find(existsSync);
const browser=await chromium.launch({executablePath,headless:true,args:['--enable-unsafe-swiftshader']});
const page=await browser.newPage();
const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
try {
 await page.route('**/__atlas-stability',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><html><body></body></html>'}));
 await page.goto((process.env.APP_URL||'http://localhost:5173')+'/__atlas-stability');
 const result=await page.evaluate(async()=>{
  const THREE=await import('/node_modules/.vite/deps/three.js');
  const {createLiquidSurface}=await import('/src/LiquidSurface.ts');
  const {createOpticalPass}=await import('/src/OpticalPass.ts');
  const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  renderer.setSize(960,720);renderer.setPixelRatio(1.5);renderer.setClearColor('#080d18');renderer.toneMapping=THREE.ACESFilmicToneMapping;
  const scene=new THREE.Scene(),world=new THREE.Group();scene.add(world);
  scene.add(new THREE.HemisphereLight('#cbdaf0','#0b1630',.95));
  const light=new THREE.DirectionalLight('#faf0dd',2.1);light.position.set(-7,15,7);scene.add(light);
  const surface=createLiquidSurface(world),optical=createOpticalPass(renderer);optical.resize(960,720);
  const camera=new THREE.PerspectiveCamera(39,960/720,.1,90);camera.position.set(0,12,12);camera.lookAt(0,0,0);camera.updateMatrixWorld();
  const gl=renderer.getContext(),size=new THREE.Vector2();renderer.getDrawingBufferSize(size);
  const point=new THREE.Vector3(-.69,.082,1.035).project(camera),cx=Math.round((point.x*.5+.5)*size.x),cy=Math.round((point.y*.5+.5)*size.y),half=45;
  const frames=[],detail=[];
  for(let i=0;i<12;i++){
   // Tiny camera-relative motion exposes unresolved dots and etched lines.
   world.rotation.y=-.12+i*.001;surface.update(8+i*.08,1,0);optical.render(scene,camera);
   const pixels=new Uint8Array(half*2*half*2*4);gl.readPixels(cx-half,cy-half,half*2,half*2,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
   const luminance=Array.from({length:half*2*half*2},(_,j)=>pixels[j*4]*.2126+pixels[j*4+1]*.7152+pixels[j*4+2]*.0722);
   const high=[],w=half*2;let pinpoints=0,total=0;
   for(let y=1;y<w-1;y++)for(let x=1;x<w-1;x++){
    const p=y*w+x,neighbors=(luminance[p-1]+luminance[p+1]+luminance[p-w]+luminance[p+w])/4;
    const residual=luminance[p]-neighbors;high.push(residual);if(residual>3)pinpoints++;total+=luminance[p];
   }
   frames.push(high);detail.push({pinpoints,brightness:total/high.length});
  }
  let energy=0;for(let i=1;i<frames.length;i++)for(let j=0;j<frames[i].length;j++)energy+=Math.abs(frames[i][j]-frames[i-1][j]);
  const temporalDetail=energy/((frames.length-1)*frames[0].length);
  // Check actual transformed contour geometry against the entire deformed rim.
  const clearances=[];
  for(const separation of [0,.09,.15,.4,1]){
   surface.update(8,1,separation);optical.render(scene,camera);world.updateMatrixWorld(true);
   const outlines=[];world.traverse(o=>{if(o.isLineSegments&&o.material.isLineBasicMaterial&&o.visible&&o.parent.visible)outlines.push(o);});
   clearances.push({separation,count:outlines.length,highest:outlines.length?Math.max(...outlines.map(o=>o.getWorldPosition(new THREE.Vector3()).y)):null});
  }
  const particles=[];world.traverse(o=>{if(o.isPoints&&o.visible)particles.push(o);});
  const settledParticles=particles.length;
  surface.update(8,.45,0);optical.render(scene,camera);
  const formingParticles=[];world.traverse(o=>{if(o.isPoints&&o.visible)formingParticles.push(o);});
  const forming=formingParticles.length;
  const gpuError=gl.getError();
  optical.dispose();surface.dispose();world.traverse(o=>{o.geometry?.dispose();if(o.material)(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>m.dispose());});renderer.dispose();
  return {detail,temporalDetail,clearances,settledParticles,forming,gpuError};
 });
 console.log(JSON.stringify(result));
 if(!process.argv.includes('--measure')){
  assert(result.detail.every(f=>f.brightness>40),'Filtering preserves visible surface contrast');
  assert(result.detail.every(f=>f.pinpoints<12),'Finished membrane has no unresolved glitter field');
  assert(result.temporalDetail<.12,'Fine-detail variation stays below the shimmer threshold under fractional motion');
  assert.equal(result.clearances[0].count,0,'Assembled view has no intersecting contour stack');
  assert(result.clearances.filter(c=>c.highest!==null).every(c=>c.highest<-.602),'Every visible contour clears the lowest deformed rim including its bevel');
  assert.equal(result.settledParticles,0,'Particles retire after formation');
  assert(result.forming>0,'Formation retains its particle choreography');
  assert.equal(result.gpuError,0);assert.deepEqual(errors,[]);
  console.log('PASS: actual membrane pixels remain smooth under fractional motion, particles retire, formation remains, separated contours clear the rim, no GPU errors.');
 }
}finally{await browser.close();}
