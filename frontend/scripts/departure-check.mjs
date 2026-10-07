// Use the isolated fixture API/preview. No collection or research-store writes.
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright-core';
const executablePath=process.env.BROWSER_PATH||['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/chromium'].find(existsSync);
assert(executablePath,'Set BROWSER_PATH to an installed Chromium browser.');
const browser=await chromium.launch({executablePath,headless:true,args:['--enable-unsafe-swiftshader']});
const base=process.env.APP_URL||'http://localhost:5173';
const errors=[];
const observe=page=>{page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/shader|WebGL|THREE/i.test(m.text()))errors.push(m.text());});};
const ready=page=>page.locator('.atlas-experience[data-ready=true]').waitFor({timeout:60000});
const complete=page=>page.waitForFunction(()=>document.querySelector('.atlas-host')?.dataset.openingPhase==='ready');
const pause=page=>page.getByRole('button',{name:'Pause animation',exact:true}).evaluate(b=>b.click());
const replay=async page=>{await page.getByRole('button',{name:'Replay scene',exact:true}).evaluate(b=>b.click());await page.waitForFunction(()=>document.querySelector('.atlas-host')?.dataset.openingPhase==='runway');};
const stage=page=>page.locator('.atlas-host');
const memory=page=>stage(page).evaluate(h=>[h.dataset.gpuGeometries,h.dataset.gpuTextures]);
const makePage=async options=>{const context=await browser.newContext({viewport:{width:1440,height:1200},reducedMotion:'no-preference',...options});const page=await context.newPage();observe(page);return page;};
try{
 const page=await makePage();await page.goto(base);await ready(page);await complete(page);
 await page.locator('.departure-loader').waitFor({state:'detached'});
 const data=await (await page.request.get(new URL('/api/dashboard?horizon=7&route=ALL&airline=ALL',process.env.API_URL||'http://127.0.0.1:8001').href)).json();
 assert(data.routes.some(r=>r.available), 'Fixture has observed routes');
 assert.equal(await stage(page).getAttribute('data-departure-route'),data.routes.find(r=>r.available).route,'Thread uses an available configured route');
 assert.equal(await page.getByRole('button',{name:'Skip intro',exact:true}).count(),0);
 await page.reload();await ready(page);await page.locator('.departure-loader').waitFor({state:'detached'});
 const canvas=await page.locator('.atlas-canvas').elementHandle();
 assert.equal(await stage(page).getAttribute('data-opening-phase'),'ready','Startup and refresh leave the map complete');
 await replay(page);await page.waitForFunction(()=>Number(document.querySelector('.atlas-host').dataset.openingTime)>.3);await pause(page);
 assert.equal(await stage(page).getAttribute('data-opening-phase'),'runway');
 const pixels=await page.locator('.atlas-canvas').screenshot();
 const whitePixels=await page.evaluate(async bytes=>{
   const image=await createImageBitmap(new Blob([new Uint8Array(bytes)],{type:'image/png'}));
   const c=document.createElement('canvas');c.width=image.width;c.height=image.height;const ctx=c.getContext('2d');ctx.drawImage(image,0,0);image.close();
   const region=ctx.getImageData(Math.floor(c.width*.42),Math.floor(c.height*.28),Math.floor(c.width*.53),Math.floor(c.height*.34)).data;
   let bright=0;for(let i=0;i<region.length;i+=4)if(region[i]>160&&region[i+1]>160&&region[i+2]>160)bright++;return bright;
 },Array.from(pixels));
 assert(whitePixels>15,'Runway lights produce visible white cores in the actual rendered image');
 const frozen=await stage(page).getAttribute('data-opening-time');await page.waitForTimeout(350);assert.equal(await stage(page).getAttribute('data-opening-time'),frozen,'Pause preserves the runway stage');
 const skip=page.getByRole('button',{name:'Skip intro',exact:true});await skip.focus();await page.keyboard.press('Enter');await complete(page);
 assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('aria-label')),'Reset 3D view','Removing focused Skip restores focus to a stable control');
 await replay(page);await complete(page);await pause(page);const baseline=await memory(page);
 // Every stage can be skipped; reuse existing buffers over repeated replays.
 for(const phase of ['runway','lift','coast','surface','routes']){
   await replay(page);await page.waitForFunction(value=>document.querySelector('.atlas-host').dataset.openingPhase===value,phase);
   await pause(page);await page.getByRole('button',{name:'Skip intro',exact:true}).evaluate(b=>b.click());await complete(page);
   assert.deepEqual(await memory(page),baseline,'Replay/skip does not accumulate GPU geometry or textures');
   assert(await canvas.evaluate(c=>c===document.querySelector('.atlas-canvas')),'Replay retains the existing canvas');
 }
 await replay(page);await page.waitForFunction(()=>document.querySelector('.atlas-host').dataset.openingPhase==='lift');
 await page.locator('.desktop-navigation').getByRole('link',{name:'Methodology',exact:true}).evaluate(link=>link.click());
 await page.waitForFunction(()=>document.querySelector('.atlas-host').dataset.chapter==='method');assert.equal(await page.getByRole('button',{name:'Skip intro',exact:true}).count(),0,'Navigation exits the opening');
 await page.evaluate(()=>location.hash='overview');await complete(page);
 await replay(page);await page.setViewportSize({width:390,height:1100});await complete(page);
 assert.equal(await page.getByRole('button',{name:'Skip intro',exact:true}).count(),0,'Resize settles directly into a complete fitted composition');
 for(const width of [430,390,360,320]){
   await page.setViewportSize({width,height:1100});
   await page.waitForFunction(()=>{const h=document.querySelector('.atlas-host'),b=JSON.parse(h.dataset.mapBounds);return b.width===h.clientWidth&&b.height===h.clientHeight;});
   await replay(page);await page.waitForFunction(()=>document.querySelector('.atlas-host').dataset.openingPhase==='runway');await pause(page);
   const rect=await page.getByRole('button',{name:'Skip intro',exact:true}).boundingBox();assert(rect.width>=44&&rect.height>=44&&rect.x>=0&&rect.x+rect.width<=width,'Mobile Skip fits with a comfortable target at '+width);
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Opening creates no horizontal overflow at '+width);
   await page.getByRole('button',{name:'Skip intro',exact:true}).evaluate(b=>b.click());await complete(page);
 }
 await replay(page);await page.emulateMedia({reducedMotion:'reduce'});await complete(page);await page.waitForTimeout(350);
 const reduced=await stage(page).getAttribute('data-frame');await page.waitForTimeout(350);assert.equal(await stage(page).getAttribute('data-frame'),reduced,'Changing to reduced motion settles the opening without continued frames');
 await page.context().close();

 const delayed=await makePage();let release;
 const gate=new Promise(resolve=>{release=resolve;});
 await delayed.route('**/api/dashboard?**',async route=>{await gate;await route.continue();});
 await delayed.goto(base);await ready(delayed);await complete(delayed);
 assert.equal(await stage(delayed).getAttribute('data-departure-route'),'','A delayed response creates no invented route');
 release();await delayed.locator('.route-table tbody tr').first().waitFor();
 assert.equal(await stage(delayed).getAttribute('data-opening-phase'),'ready','Late data does not replay the opening');await delayed.context().close();

 const missing=await makePage();await missing.route('**/api/dashboard?**',async route=>{
   const response=await route.fetch(),body=await response.json();body.routes.forEach(r=>{r.available=false;r.fare=null;});await route.fulfill({response,json:body});
 });
 await missing.goto(base);await ready(missing);await complete(missing);assert.equal(await stage(missing).getAttribute('data-departure-route'),'','Unavailable quotes have no route light thread');await missing.context().close();

 const storage=await makePage();await storage.addInitScript(()=>{Storage.prototype.getItem=()=>{throw new Error('Storage unavailable');};Storage.prototype.setItem=()=>{throw new Error('Storage unavailable');};});
 await storage.goto(base);await ready(storage);await complete(storage);assert(await storage.locator('.route-table tbody tr').count()>0,'Unavailable session storage preserves the application');await storage.context().close();
 const direct=await makePage();await direct.goto(base+'/#method');await ready(direct);assert.equal(await stage(direct).getAttribute('data-opening-phase'),'ready','Direct links to other views bypass the runway');await direct.context().close();
 assert.deepEqual(errors,[]);console.log('PASS: visible runway pixels, actual route handoff, settled startup, keyboard Skip, all-stage exits, stable GPU resources, live navigation, mobile targets, reduced motion, delayed/missing data and unavailable storage.');
}finally{await browser.close();}
