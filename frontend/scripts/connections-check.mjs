// Use APP_URL pointing at a preview backed by an isolated fixture database.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
const executablePath=process.env.BROWSER_PATH||['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/chromium'].find(existsSync);
assert(executablePath,'Set BROWSER_PATH to an installed Chromium browser.');
const browser=await chromium.launch({executablePath,headless:true,args:['--enable-unsafe-swiftshader']});
// Keep the complete scene and route strip visible so screenshots do not scroll
// away from the hover under test and therefore legitimately clear its focus.
const page=await browser.newPage({viewport:{width:1440,height:1400},reducedMotion:'no-preference'});
const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/shader|THREE|WebGL/i.test(m.text()))errors.push(m.text());});
try{
 const response=page.waitForResponse(r=>r.url().includes('/api/dashboard?')&&r.status()===200);
 await page.goto(process.env.APP_URL||'http://localhost:5174');const dashboard=await (await response).json();
 assert(dashboard.routes.length>1,'The fixture must contain several configured connections');
 await page.locator('.atlas-experience[data-ready=true]').waitFor({timeout:60000});
 await page.locator('.departure-loader').waitFor({state:'detached',timeout:30000});
 await page.waitForFunction(()=>document.querySelector('.atlas-host')?.dataset.sceneState==='assembled');
 const first=dashboard.routes[0],button=page.locator(`.atlas-route-bar [data-route="${first.route}"]`);
 await button.hover();
 await page.waitForFunction(code=>document.querySelector('.atlas-host')?.dataset.focusedRoute===code&&Number(document.querySelector('.atlas-host')?.dataset.focusStrength)>.99,first.route);
 assert.deepEqual((await page.locator('.atlas-airports [data-focused=true]').evaluateAll(nodes=>nodes.map(n=>n.dataset.airport))).sort(),[first.origin,first.destination].sort(),'Focus marks only the actual connection endpoints');
 // Pause without moving the pointer away from the route whose hover is under test.
 await page.getByRole('button',{name:'Pause site animations',exact:true}).evaluate(button=>button.click());await page.waitForTimeout(300);
 const frozen=await page.locator('.atlas-host').getAttribute('data-frame');await page.waitForTimeout(350);
 assert.equal(await page.locator('.atlas-host').getAttribute('data-frame'),frozen,'Focus optics share the stopped renderer clock');
 const focusedPixels=await page.locator('.atlas-canvas').screenshot();
 await page.mouse.move(10,10);await page.waitForFunction(()=>Number(document.querySelector('.atlas-host')?.dataset.focusStrength)===0);
 const idlePixels=await page.locator('.atlas-canvas').screenshot();
 const changed=await page.evaluate(async sources=>{
  const frames=await Promise.all(sources.map(async source=>{const bytes=Uint8Array.from(atob(source),c=>c.charCodeAt(0));const bitmap=await createImageBitmap(new Blob([bytes],{type:'image/png'}));const c=document.createElement('canvas');c.width=bitmap.width;c.height=bitmap.height;const context=c.getContext('2d');context.drawImage(bitmap,0,0);bitmap.close();return context.getImageData(0,0,c.width,c.height).data;}));
  let count=0;for(let i=0;i<frames[0].length;i+=4)if([0,1,2].some(channel=>Math.abs(frames[0][i+channel]-frames[1][i+channel])>2))count++;return count;
 },[focusedPixels.toString('base64'),idlePixels.toString('base64')]);
 assert(changed>200,`Focused endpoints and lighting change actual GPU pixels on a stationary, paused scene (${changed} changed pixels)`);
 await page.getByRole('button',{name:'Resume site animations',exact:true}).evaluate(button=>button.click());
 await page.locator('.desktop-navigation').getByRole('link',{name:'Route explorer',exact:true}).click();
 await page.locator('.finder-studies-toggle').click();
 const portals=page.locator('.route-portals');await portals.scrollIntoViewIfNeeded();
 const studies=portals.locator('.route-study');assert.equal(await studies.count(),dashboard.routes.length);
 const outline=await page.locator('.atlas-loading-schematic>path').first().getAttribute('d');
 assert((await studies.locator('.study-land').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('d')))).every(d=>d===outline),'Supporting studies preserve the complete shared India silhouette');
 const paths=await studies.locator('.study-connection').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('d')));
 assert.equal(new Set(paths).size,paths.length,'Each configured connection has its own path');
 await page.waitForTimeout(900);assert(await studies.first().evaluate(el=>el.getAnimations({subtree:true}).length)>0,'Visible studies animate');
 await page.setViewportSize({width:1440,height:600});await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));await page.waitForTimeout(300);
 assert(await studies.first().evaluate(el=>el.getAnimations({subtree:true}).every(a=>a.playState==='paused')),'Offscreen route studies suspend their animation');
 await page.setViewportSize({width:1440,height:1100});await portals.locator('.route-portal').first().scrollIntoViewIfNeeded();
 const portal=page.locator('.route-portal').first();const inspectedCode=await portal.locator('.route-study').getAttribute('data-route-study');
 await portal.click();
 const ticket=page.locator('dialog[open] .route-study');assert.equal(await ticket.getAttribute('data-route-study'),inspectedCode,'Quote inspection retains the clicked connection');
 const ids=await page.locator('.route-study defs [id]').evaluateAll(nodes=>nodes.map(n=>n.id));assert.equal(new Set(ids).size,ids.length,'Dialog/card gradients never share duplicate IDs');
 await page.keyboard.press('Escape');await page.locator('dialog[open]').waitFor({state:'hidden'});
 assert(await portal.evaluate(el=>el===document.activeElement),'Ticket closes and restores route-card focus');
 await page.emulateMedia({reducedMotion:'reduce'});await page.waitForTimeout(500);
 assert.equal(await page.evaluate(()=>document.getAnimations().length),0,'Reduced motion leaves no ambient CSS or transition animation');
 for(const width of [1440,1280,1024,768,430,390,360,320]){
  await page.setViewportSize({width,height:1000});await portals.scrollIntoViewIfNeeded();
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`Studies fit at ${width}px`);
  await portal.click();assert(await page.locator('dialog[open]').evaluate(el=>el.scrollWidth<=el.clientWidth+1),`Ticket fits at ${width}px`);await page.keyboard.press('Escape');await page.locator('dialog[open]').waitFor({state:'hidden'});
 }
 await page.setViewportSize({width:1440,height:1100});
 const missing={...dashboard,routes:dashboard.routes.map((route,i)=>i?route:{...route,fare:null,index:null,available:false})};
 await page.route('**/api/dashboard?**',route=>route.fulfill({json:missing}));
 await page.getByRole('button',{name:'Refresh data',exact:true}).click();
 const unavailable=page.locator(`.route-study[data-route-study="${first.route}"][data-available=false]`);await unavailable.waitFor();
 assert.equal(await unavailable.locator('.study-signal').count(),0,'Unavailable fares have no illuminated traveling signal');
 assert(!(await page.locator('.route-portal').first().textContent()).includes('â‚¹0'),'Missing fare is never replaced by zero');
 assert.deepEqual(errors,[]);console.log('PASS: endpoint focus, shared geography, distinct paths, unique gradients, motion suspension, accessible tickets, responsive fitting and unavailable fares.');
}finally{await browser.close();}
