// Read-only UI checks against the disposable fixture API; no collection/store writes.
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright-core';
const executablePath=process.env.BROWSER_PATH||['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/chromium'].find(existsSync);
const browser=await chromium.launch({executablePath,headless:true,args:['--enable-unsafe-swiftshader']});
const base=process.env.APP_URL||'http://localhost:5174';
const images=new URL('../../.preview/',import.meta.url);await mkdir(images,{recursive:true});
const path=name=>new URL(name,images).pathname.replace(/^\/([A-Z]:)/,'$1');
const errors=[];
try {
 const page=await browser.newPage({viewport:{width:1440,height:1200}});
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/shader|THREE|WebGL/i.test(m.text()))errors.push(m.text());});
 const response=page.waitForResponse(r=>r.url().includes('/api/dashboard?')&&r.status()===200);
 await page.goto(base);const data=await (await response).json();
 await page.locator('.atlas-experience[data-ready=true]').waitFor({timeout:60000});
 // The film holds its own stable terminal atlas; the ready workspace stays in
 // its real layout rather than flying a screenshot toward a below-fold canvas.
 const startupCanvas=await page.locator('.atlas-canvas').elementHandle();
 await page.waitForFunction(()=>Number(document.querySelector('.departure-cinema')?.dataset.cinemaTime)>=9.15);
 await page.screenshot({path:path('observatory-handoff.png')});
 await page.locator('.departure-loader').waitFor({state:'detached',timeout:30000});
 assert(await startupCanvas.evaluate(c=>c===document.querySelector('.atlas-canvas')),'Startup retains the original settled GPU workspace');
 assert.equal(await page.locator('.atlas-host').getAttribute('data-optics'),'hdr-diffusion');
 await page.screenshot({path:path('observatory-india-desktop.png')});
 const canvas=await page.locator('.atlas-canvas').elementHandle();
 await page.getByRole('button',{name:'Globe, international coverage planned',exact:true}).click();
 await page.waitForFunction(()=>Number(document.querySelector('.atlas-host')?.dataset.chapterProgress)<1);
 await page.waitForFunction(()=>document.querySelector('.atlas-host')?.dataset.perspective==='globe');
 await page.waitForFunction(()=>document.querySelector('.atlas-host')?.dataset.chapterProgress==='1.000');
 assert(await canvas.evaluate(c=>c===document.querySelector('.atlas-canvas')),'Globe reuses the existing WebGL context');
 assert.match(await page.locator('.global-outlook-note').innerText(),/International collection is planned/);
 assert.equal(await page.locator('.atlas-route-bar button').count(),data.routes.length,'Only API-configured routes are offered');
 await page.screenshot({path:path('observatory-globe-desktop.png')});
 const scene=page.locator('.atlas-canvas');
 await page.getByRole('button',{name:'Pause animation',exact:true}).click();await page.waitForTimeout(1500);
 const frozen=await scene.screenshot();await page.waitForTimeout(250);assert(frozen.equals(await scene.screenshot()),'Globe is static when locally paused');
 // Keyboard inspection changes actual globe pixels while its geographic clock is frozen.
 // Hide DOM overlays for this comparison so labels/inspector cannot satisfy it.
 const overlayMask=await page.addStyleTag({content:'.atlas-viewport > :not(.atlas-host){visibility:hidden!important}'});
 const neutralGpu=await scene.screenshot();
 const first=data.routes[0];
 await page.locator(`.atlas-route-bar [data-route="${first.route}"]`).focus();
 await page.waitForFunction(code=>document.querySelector('.atlas-host')?.dataset.focusedRoute===code&&Number(document.querySelector('.atlas-host')?.dataset.focusStrength)>.99,first.route);
 await page.waitForTimeout(1300);
 const focused=await scene.screenshot();
 const focusedChanges=await page.evaluate(async sources=>{
  const frames=await Promise.all(sources.map(async source=>{const bytes=Uint8Array.from(atob(source),c=>c.charCodeAt(0));const bitmap=await createImageBitmap(new Blob([bytes],{type:'image/png'}));const canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;const context=canvas.getContext('2d');context.drawImage(bitmap,0,0);bitmap.close();return context.getImageData(0,0,canvas.width,canvas.height).data;}));
  let changed=0;for(let i=0;i<frames[0].length;i+=4)if([0,1,2].some(c=>Math.abs(frames[0][i+c]-frames[1][i+c])>2))changed++;return changed;
 },[neutralGpu.toString('base64'),focused.toString('base64')]);
 assert(focusedChanges>200,'Geographic endpoint apertures and route emphasis change actual paused globe pixels');
 assert.deepEqual((await page.locator('.atlas-airports [data-focused=true]').evaluateAll(nodes=>nodes.map(n=>n.dataset.airport))).sort(),[first.origin,first.destination].sort(),'Globe focus uses the actual configured endpoints');
 await overlayMask.evaluate(style=>style.remove());
 await page.screenshot({path:path('observatory-globe-focus.png')});
 await page.locator('.atlas-route-bar button').first().evaluate(button=>button.blur());
 await page.getByRole('button',{name:'India atlas',exact:true}).click();await page.waitForTimeout(1400);
 assert.equal(await page.locator('.atlas-host').getAttribute('data-chapter-progress'),'1.000','Paused perspective changes settle without a wipe');
 const memory=()=>page.locator('.atlas-host').evaluate(h=>[h.dataset.gpuGeometries,h.dataset.gpuTextures]);
 const before=await memory();
 for(let i=0;i<3;i++){await page.getByRole('button',{name:'Globe, international coverage planned',exact:true}).click();await page.waitForTimeout(150);await page.getByRole('button',{name:'India atlas',exact:true}).click();await page.waitForTimeout(150);}
 assert.deepEqual(await memory(),before,'Perspective changes do not accumulate GPU resources');
 const slider=page.getByRole('slider',{name:/Observation date/});await slider.scrollIntoViewIfNeeded();
 if(data.trend.length>1){
  const latestFare=await page.locator('.metric-card').first().innerText();
  await slider.focus();await page.keyboard.press('Home');
  await page.waitForFunction(date=>document.querySelector('.observation-playback')?.dataset.observationDate===date,data.trend[0].date);
  assert.equal(await page.locator('.trend-chart').getAttribute('data-selected-date'),data.trend[0].date);
  assert.match(await page.locator('.signal-number h2').innerText(),/Observed/);
  assert.equal(await page.locator('.metric-card').first().innerText(),latestFare,'Historical replay never fabricates historical route fares');
  assert.match(await page.locator('.observation-playback').innerText(),/Route fares remain the latest snapshot/);
  await page.screenshot({path:path('observatory-playback.png')});
  await page.getByRole('button',{name:'Return to latest',exact:true}).click();assert.equal(await page.locator('.trend-chart').getAttribute('data-selected-date'),'latest');
  await page.getByRole('button',{name:'Play observation playback',exact:true}).click();
  await page.getByRole('button',{name:'Pause site animations',exact:true}).evaluate(b=>b.click());
  await page.waitForTimeout(200);assert.equal(await page.getByRole('button',{name:'Pause observation playback',exact:true}).count(),0,'Site pause stops observation autoplay');
 }
 await page.locator('.desktop-navigation').getByRole('link',{name:'Methodology',exact:true}).click();
 await page.getByRole('button',{name:'Inspect match stage',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('.atlas-host')?.dataset.methodStep==='2');
 assert.equal(await page.locator('.method-step.inspected h3').innerText(),'Match');
 assert.equal(await page.locator('.method-inspection-tabs button[aria-pressed=true]').innerText(),'03\nMatch');
 await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));await page.waitForTimeout(350);
 await page.screenshot({path:path('observatory-method.png')});
 await page.locator('.desktop-navigation').getByRole('link',{name:'Data quality',exact:true}).click();
 await page.getByRole('button',{name:/Without fares/}).click();
 await page.waitForFunction(()=>document.querySelector('.atlas-host')?.dataset.coverageFocus==='unavailable');
 const emptyCount=data.routes.filter(r=>!r.available).length;
 assert.equal(await page.locator('.availability-register .unavailable').count(),emptyCount,'Coverage inspection uses actual route availability');
 if(!emptyCount)assert.match(await page.locator('.availability-register').innerText(),/No routes/);
 await page.getByRole('button',{name:/With fares/}).click();
 assert.equal(await page.locator('.availability-register .available').count(),data.routes.filter(r=>r.available).length);
 await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));await page.waitForTimeout(300);
 await page.screenshot({path:path('observatory-quality.png')});
 // Check the new overlays and globe fitting at all requested widths.
 await page.locator('.desktop-navigation').getByRole('link',{name:'Overview',exact:true}).click();
 for(const width of [1440,1280,1024,768,430,390,360]){
  await page.setViewportSize({width,height:1100});await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
  await page.getByRole('button',{name:'Globe, international coverage planned',exact:true}).click();await page.waitForTimeout(1400);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`No horizontal overflow at ${width}`);
  const bounds=JSON.parse(await page.locator('.atlas-host').getAttribute('data-map-bounds'));
  assert(bounds.left>=0&&bounds.right<=bounds.width+1&&bounds.top>=0&&bounds.bottom<=bounds.height+1,`Complete globe fitted at ${width}`);
  if(width===390){
   const labels=await page.locator('.atlas-airports [data-leader=true]').evaluateAll(nodes=>nodes.filter(n=>getComputedStyle(n).opacity!=='0').map(n=>{const r=n.getBoundingClientRect();return {top:r.top,bottom:r.bottom};}).sort((a,b)=>a.top-b.top));
   assert(labels.every((r,i)=>!i||r.top>=labels[i-1].bottom),'Mobile geographic labels remain legible without overlap');
   await page.screenshot({path:path('observatory-globe-mobile.png')});
  }
  await page.getByRole('button',{name:'India atlas',exact:true}).click();
 }
 await page.getByRole('button',{name:'2D map',exact:true}).click();assert.equal(await page.locator('.atlas-canvas').count(),0);
 assert.equal(await page.locator('.network-perspective').count(),0,'Fallback does not claim a globe is visible');
 await page.context().close();
 assert.deepEqual(errors,[],'No runtime or shader errors');
 console.log('PASS: settled startup handoff, shared-context globe, configured routes, pause/resource lifecycle, dated playback, truthful fares, linked method/coverage inspection and seven responsive widths.');
} finally { await browser.close(); }
