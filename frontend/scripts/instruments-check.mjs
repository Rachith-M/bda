// Actual render, linked inspection, real-value and lifecycle checks against the disposable fixture API.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import {existsSync} from 'node:fs';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright-core';
const executablePath=process.env.BROWSER_PATH||['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/chromium'].find(existsSync);
const browser=await chromium.launch({executablePath,headless:true});
const base=process.env.APP_URL||'http://localhost:5174';
const folder=new URL('../../.preview/instruments/',import.meta.url);await mkdir(folder,{recursive:true});
const file=name=>fileURLToPath(new URL(name,folder));
try {
 const page=await browser.newPage({viewport:{width:1440,height:1100}}),errors=[];let requests=0;
 page.on('pageerror',error=>errors.push(error.message));page.on('console',message=>{if(message.type()==='error'&&/shader|THREE|WebGL/i.test(message.text()))errors.push(message.text());});
 page.on('request',request=>{if(request.url().includes('/api/dashboard?'))requests++;});
 const response=page.waitForResponse(r=>r.url().includes('/api/dashboard?')&&r.status()===200);
 await page.goto(base);const dashboard=await(await response).json();
 await page.locator('.atlas-experience[data-ready=true]').waitFor({timeout:60000});await page.keyboard.press('Escape');await page.locator('.departure-loader').waitFor({state:'detached'});
 const canvas=await page.locator('.atlas-canvas').elementHandle();
 await page.getByRole('button',{name:'Pause animation',exact:true}).click();
 await page.locator('.atlas-viewport').scrollIntoViewIfNeeded();await page.waitForTimeout(1300);
 assert.equal(await page.locator('.atlas-host').getAttribute('data-instrument-bed'),'graphite-recess');
 const beforeRequests=requests,url=page.url(),route=dashboard.routes.at(-1);
 // Focus a semantic table control without scrolling away from the rendered map.
 await page.getByRole('button',{name:`Inspect ${route.route}`,exact:true}).evaluate(button=>button.focus({preventScroll:true}));
 await page.waitForFunction(code=>document.querySelector('.atlas-host')?.dataset.focusedRoute===code,route.route);
 assert.equal(await page.locator('.atlas-connection strong').innerText(),new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0}).format(route.fare));
 assert.equal(requests,beforeRequests,'Keyboard preview makes no data request');assert.equal(page.url(),url,'Preview does not change filters');
 await page.locator('.atlas-experience').screenshot({path:file('atlas-1440.png')});
 await page.getByRole('button',{name:'Inspect connection',exact:true}).click();await page.waitForFunction(()=>document.querySelector('.atlas-host')?.dataset.portraitBlend==='1.000');
 await page.locator('.atlas-experience').screenshot({path:file('portrait-1440.png')});
 await page.getByRole('button',{name:'Return to network',exact:true}).click();await page.waitForFunction(()=>document.querySelector('.atlas-host')?.dataset.portraitBlend==='0.000');
 for(const width of [1440,1280,1024,768,430,390,360,320]){
  await page.setViewportSize({width,height:1100});await page.locator('.atlas-viewport').scrollIntoViewIfNeeded();await page.waitForTimeout(220);
  const bounds=JSON.parse(await page.locator('.atlas-host').getAttribute('data-map-bounds'));
  assert(bounds.left>=0&&bounds.right<=bounds.width&&bounds.top>=0&&bounds.bottom<=bounds.height,`Complete housing and India fit at ${width}`);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`No overflow at ${width}`);
  if(width===390)await page.locator('.atlas-experience').screenshot({path:file('atlas-390.png')});
 }
 await page.setViewportSize({width:1440,height:1100});
 await page.locator('.trend-chart').scrollIntoViewIfNeeded();
 await page.waitForFunction(()=>document.querySelector('.trend-chart')?.dataset.trace==='drawing');
 const trace=await page.locator('.trend-chart').evaluate(host=>[...host.querySelectorAll('path')].filter(path=>path.getAttribute('stroke')==='#d8e4ef').map(path=>({d:path.getAttribute('d'),animations:path.getAnimations().length,offset:getComputedStyle(path).strokeDashoffset})));
 assert(trace.some(path=>path.animations>0),'Visible actual measured stroke is traced');
 await page.getByRole('button',{name:'Pause site animations',exact:true}).evaluate(button=>button.click());
 await page.waitForTimeout(100);
 const settled=await page.locator('.trend-chart').evaluate(host=>[...host.querySelectorAll('path')].filter(path=>path.getAttribute('stroke')==='#d8e4ef').map(path=>({d:path.getAttribute('d'),animations:path.getAnimations().length,offset:getComputedStyle(path).strokeDashoffset})));
 assert.deepEqual(settled.map(path=>path.d),trace.map(path=>path.d),'Pausing preserves the measured path geometry');assert(settled.every(path=>path.animations===0),'Pause settles the complete line immediately');
 const slider=page.getByRole('slider',{name:/Observation date/});await slider.focus();await page.keyboard.press('Home');
 assert.equal(await page.locator('.playback-reading strong').innerText(),dashboard.trend[0].index.toFixed(1),'Inspection retains exact first index');
 await page.locator('.signal-panel').screenshot({path:file('analysis-1440.png')});
 for(const chapter of ['routes','history','quality','method']){
  await page.evaluate(chapter=>{location.hash=chapter;window.scrollTo({top:0,behavior:'instant'});},chapter);
  await page.locator(`.atlas-experience.spatial-${chapter}`).waitFor();
  await page.locator('.atlas-viewport').scrollIntoViewIfNeeded();
  await page.waitForFunction(chapter=>document.querySelector('.atlas-host')?.dataset.chapter===chapter,chapter);
  await page.waitForTimeout(250);
  assert(await canvas.evaluate(c=>c===document.querySelector('.atlas-canvas')),'Every chapter keeps the same canvas');
  await page.locator('.atlas-experience').screenshot({path:file(`${chapter}-1440.png`)});
 }
 // Render the housing independently: compare actual pixels with and without it,
 // then verify releasing the scene returns its GPU allocations to zero.
 await page.route('**/__instrument-check',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><html><body></body></html>'}));await page.goto(base+'/__instrument-check');
 const physical=await page.evaluate(async()=>{
  const THREE=await import('/node_modules/.vite/deps/three.js');const {createInstrumentBed}=await import('/src/InstrumentEnvironment.ts');
  const renderer=new THREE.WebGLRenderer({antialias:true});renderer.setSize(600,500);renderer.setClearColor('#080d18');renderer.toneMapping=THREE.ACESFilmicToneMapping;
  const scene=new THREE.Scene(),root=new THREE.Group();scene.add(root);const bed=createInstrumentBed(root,10,11);
  const room=new THREE.Scene();room.background=new THREE.Color('#899bb0');const pmrem=new THREE.PMREMGenerator(renderer),environment=pmrem.fromScene(room,.05);scene.environment=environment.texture;pmrem.dispose();
  scene.add(new THREE.HemisphereLight('#d5e0ee','#142032',2));const key=new THREE.DirectionalLight('#faf0dd',3);key.position.set(-5,10,8);scene.add(key);
  const camera=new THREE.PerspectiveCamera(40,1.2,.1,90);camera.position.set(8,13,14);camera.lookAt(0,0,0);
  const target=new THREE.WebGLRenderTarget(600,500),before=new Uint8Array(600*500*4),after=before.slice();
  renderer.setRenderTarget(target);bed.visible=false;renderer.render(scene,camera);renderer.readRenderTargetPixels(target,0,0,600,500,before);
  const baseline=renderer.info.memory.geometries;
  bed.visible=true;renderer.render(scene,camera);renderer.readRenderTargetPixels(target,0,0,600,500,after);
  let changed=0;for(let i=0;i<after.length;i+=4)if(Math.abs(before[i]-after[i])+Math.abs(before[i+1]-after[i+1])+Math.abs(before[i+2]-after[i+2])>12)changed++;
  const allocated=renderer.info.memory.geometries;
  root.traverse(object=>{if(object.geometry)object.geometry.dispose();if(object.material)(Array.isArray(object.material)?object.material:[object.material]).forEach(material=>material.dispose());if(object.isInstancedMesh)object.dispose();});
  const released=renderer.info.memory.geometries;environment.dispose();target.dispose();renderer.dispose();return{changed,allocated:allocated-baseline,released:released-baseline};
 });
 assert(physical.changed>10000,'Housing creates a substantial actual rendered environment');assert(physical.allocated>=6,'Physical recess uses independent geometry');assert.equal(physical.released,0,'Geometry/instancing resources release');
 assert.deepEqual(errors,[]);console.log('PASS: recessed housing actual pixels/disposal, exact values, linked keyboard preview without requests, eight-width fitting, persistent chapters and measured SVG trace/pause.');
} finally {await browser.close();}
