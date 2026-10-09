// Actual-render and UI regressions using the disposable fixture API.
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright-core';
const executablePath=process.env.BROWSER_PATH||['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/chromium'].find(existsSync);
const browser=await chromium.launch({executablePath,headless:true});
const base=process.env.APP_URL||'http://localhost:5174';
const folder=new URL('../../.preview/oryzo-pass/',import.meta.url);await mkdir(folder,{recursive:true});
const file=name=>new URL(name,folder).pathname.replace(/^\/([A-Z]:)/,'$1');
try {
 const page=await browser.newPage({viewport:{width:1440,height:1100}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/shader|THREE|WebGL/i.test(m.text()))errors.push(m.text());});
 const response=page.waitForResponse(r=>r.url().includes('/api/dashboard?')&&r.status()===200);
 await page.goto(base);const dashboard=await (await response).json();
 await page.locator('.atlas-experience[data-ready=true]').waitFor({timeout:60000});await page.keyboard.press('Escape');await page.locator('.departure-loader').waitFor({state:'detached',timeout:30000});
 const canvas=await page.locator('.atlas-canvas').elementHandle();
 await page.getByRole('button',{name:'Pause animation',exact:true}).click();await page.waitForTimeout(1300);
 const originalUrl=page.url(),preview=await page.locator('.atlas-connection strong').innerText();
 const mask=await page.addStyleTag({content:'.atlas-viewport > :not(.atlas-host){visibility:hidden!important}'});
 const before=await page.locator('.atlas-canvas').screenshot();
 await page.locator('.atlas-connection .optical-inspect-button').evaluate(b=>b.click());
 await page.waitForFunction(()=>document.querySelector('.atlas-host')?.dataset.portraitBlend==='1.000');
 const after=await page.locator('.atlas-canvas').screenshot();assert(!before.equals(after),'Portrait changes actual GPU pixels while paused');await mask.evaluate(s=>s.remove());
 assert.equal(page.url(),originalUrl,'Visual inspection preserves API scope/URL filters');assert.equal(await page.locator('.atlas-connection strong').innerText(),preview,'Portrait keeps the actual fare');
 assert(await canvas.evaluate(c=>c===document.querySelector('.atlas-canvas')),'One persistent renderer');
 const initialMemory=await page.locator('.atlas-host').evaluate(h=>[h.dataset.gpuGeometries,h.dataset.gpuTextures]);
 for(let i=1;i<=dashboard.routes.length;i++){
  await page.getByRole('button',{name:'Next connection portrait',exact:true}).click();
  await page.waitForFunction(code=>document.querySelector('.atlas-host')?.dataset.portraitRoute===code,dashboard.routes[i%dashboard.routes.length].route);
  assert.equal(page.url(),originalUrl,'Cycling portraits keeps filters');
  const route=dashboard.routes[i%dashboard.routes.length];
  assert.equal(await page.locator('.atlas-connection strong').innerText(),new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0}).format(route.fare),'Every portrait uses its actual median fare');
  const b=JSON.parse(await page.locator('.atlas-host').getAttribute('data-portrait-bounds'));assert(b.left>=0&&b.right<=b.width&&b.top>=0&&b.bottom<=b.height,'Each calibrated route and mount fits');
 }
 assert.deepEqual(await page.locator('.atlas-host').evaluate(h=>[h.dataset.gpuGeometries,h.dataset.gpuTextures]),initialMemory,'Cycling reuses portrait resources');
 for(const width of [1440,1280,1024,768,430,390,360,320]){
  await page.setViewportSize({width,height:1100});await page.locator('.atlas-viewport').scrollIntoViewIfNeeded();await page.waitForTimeout(200);
  const b=JSON.parse(await page.locator('.atlas-host').getAttribute('data-portrait-bounds'));
  assert(b.left>=0&&b.right<=b.width&&b.top>=0&&b.bottom<=b.height,`Both endpoints and arc fit at ${width}`);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`No overflow at ${width}`);
  const inspector=await page.locator('.atlas-connection').boundingBox(),host=await page.locator('.atlas-host').boundingBox();
  assert(b.bottom<inspector.y-host.y||b.left>inspector.x+inspector.width-host.x,`Arc clears inspector at ${width}`);
  const labels=await page.locator('.atlas-airports [data-focused=true]').evaluateAll(nodes=>nodes.map(n=>n.dataset.airport));
  assert.deepEqual(labels.sort(),[dashboard.routes[0].origin,dashboard.routes[0].destination].sort(),'Original calibrated city identities');
  if(width===1440||width===390){await page.evaluate(()=>document.activeElement?.blur());await page.locator('.atlas-experience').screenshot({path:file(`portrait-${width}.png`)});}
 }
 const button=page.getByRole('button',{name:'Return to network',exact:true});await button.focus();await page.keyboard.press('Escape');
 try { await page.waitForFunction(()=>document.querySelector('.atlas-host')?.dataset.portraitBlend==='0.000'); }
 catch(error){console.log('Portrait return diagnostic',await page.locator('.atlas-host').evaluate(h=>({state:{...h.dataset},rect:h.getBoundingClientRect().toJSON(),scrollY,hidden:document.hidden,active:document.activeElement?.outerHTML})));await page.screenshot({path:file('portrait-return-failure.png')});throw error;}
 assert(await page.getByRole('button',{name:'Inspect connection',exact:true}).evaluate(b=>b===document.activeElement),'Escape retains control focus');
 const bounds=JSON.parse(await page.locator('.atlas-host').getAttribute('data-map-bounds'));assert(bounds.left>=0&&bounds.right<=bounds.width,'Return restores complete India fitting');
 await page.emulateMedia({reducedMotion:'reduce'});await page.getByRole('button',{name:'Inspect connection',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('.atlas-host')?.dataset.portraitBlend==='1.000');await page.getByRole('button',{name:'Return to network',exact:true}).click();
 await page.setViewportSize({width:1440,height:1100});await page.evaluate(()=>{location.hash='history';window.scrollTo({top:0,behavior:'instant'});});
 const slider=page.getByRole('slider',{name:'Inspect published month',exact:true});await slider.focus();await page.keyboard.press('Home');
 await page.getByRole('button',{name:'Approach this month',exact:true}).click();await page.locator('.atlas-viewport').scrollIntoViewIfNeeded();
 await page.waitForFunction(()=>document.querySelector('.atlas-host')?.dataset.archiveBlend==='1.000');
 const month=await page.locator('.archive-reading time').getAttribute('datetime');assert.equal(await page.locator('.atlas-host').getAttribute('data-history-date'),month);
 await page.locator('.atlas-experience').screenshot({path:file('archive-approach-1440.png')});
 await page.setViewportSize({width:390,height:1100});await page.waitForTimeout(250);await page.locator('.atlas-experience').screenshot({path:file('archive-approach-390.png')});
 const archiveReading=await page.locator('.archive-reading').boundingBox(),sceneHost=await page.locator('.atlas-host').boundingBox();
 assert(archiveReading.y-sceneHost.y>=510,'Mobile archive readout is below its graphic region');
 await page.getByRole('button',{name:'Return to archive',exact:true}).click();await page.waitForFunction(()=>document.querySelector('.atlas-host')?.dataset.archiveBlend==='0.000');
 for(const chapter of ['quality','method']){await page.evaluate(chapter=>{location.hash=chapter;window.scrollTo({top:0,behavior:'instant'});},chapter);await page.waitForFunction(chapter=>document.querySelector('.atlas-host')?.dataset.chapter===chapter,chapter);await page.waitForTimeout(250);await page.locator('.atlas-experience').screenshot({path:file(`${chapter}-390.png`)});await page.setViewportSize({width:1440,height:1100});await page.waitForTimeout(250);await page.locator('.atlas-experience').screenshot({path:file(`${chapter}-1440.png`)});await page.setViewportSize({width:390,height:1100});}
 assert.deepEqual(errors,[]);console.log('PASS: actual portrait pixels, preserved fares/filters, original endpoints, eight-width framing, Escape/focus, reduced motion, exact archive date and shared-context chapter inspections.');
} finally {await browser.close();}
