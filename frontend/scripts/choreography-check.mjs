// Run against APP_URL backed by the isolated demo fixture API.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
const executablePath=process.env.BROWSER_PATH||['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/chromium'].find(existsSync);
assert(executablePath,'Set BROWSER_PATH to an installed Chromium browser.');
const browser=await chromium.launch({executablePath,headless:true,args:['--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:1400},reducedMotion:'no-preference'});
const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/shader|THREE|WebGL/i.test(m.text()))errors.push(m.text());});
const ready=()=>page.locator('.atlas-experience[data-ready=true]').waitFor({timeout:60000});
const stage=page.locator('.atlas-host');
const settled=()=>page.waitForFunction(()=>Number(document.querySelector('.atlas-host')?.dataset.chapterProgress)===1);
try{
 await page.addInitScript(()=>{window.openingPhases=[];const sample=()=>{const phase=document.querySelector('.atlas-host')?.dataset.openingPhase;if(phase&&!(phase==='ready'&&!window.openingPhases.length)&&window.openingPhases.at(-1)!==phase)window.openingPhases.push(phase);requestAnimationFrame(sample);};requestAnimationFrame(sample);});
 await page.goto(process.env.APP_URL||'http://localhost:5173');await ready();
 await page.locator('.departure-loader').waitFor({state:'detached'});
 assert.equal(await stage.getAttribute('data-opening-phase'),'ready','Page boot opens the settled map');
 await page.evaluate(()=>window.openingPhases=[]);
 await page.getByRole('button',{name:'Replay scene',exact:true}).evaluate(b=>b.click());
 await page.waitForFunction(()=>document.querySelector('.atlas-host')?.dataset.openingPhase==='runway');
 await page.waitForFunction(()=>document.querySelector('.atlas-host')?.dataset.openingPhase==='ready');
 await page.waitForFunction(()=>window.openingPhases.includes('ready'));
 assert.deepEqual(await page.evaluate(()=>window.openingPhases.slice(0,6)),['runway','lift','coast','surface','routes','ready'],'Opening follows its complete sequence');
 const canvas=await page.locator('.atlas-canvas').elementHandle();
 await page.getByRole('button',{name:'Replay scene',exact:true}).evaluate(b=>b.click());
 await page.waitForFunction(()=>document.querySelector('.atlas-host')?.dataset.openingPhase==='surface');
 await page.getByRole('button',{name:'Pause animation',exact:true}).evaluate(b=>b.click());await page.waitForTimeout(1300);
 const frozen=await stage.getAttribute('data-frame'),phase=await stage.getAttribute('data-opening-phase');await page.waitForTimeout(300);
 assert.equal(await stage.getAttribute('data-frame'),frozen,'Pause freezes the opening clock');
 assert.equal(await stage.getAttribute('data-opening-phase'),phase,'Pause preserves the current opening stage');
 await page.getByRole('button',{name:'Explore layers',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('.atlas-host')?.dataset.openingPhase==='ready');
 assert.equal(await stage.getAttribute('data-opening-phase'),'ready','Explicit controls bypass the unfinished entrance');
 await page.getByRole('button',{name:'Replay scene',exact:true}).evaluate(b=>b.click());
 await page.waitForFunction(()=>document.querySelector('.atlas-host')?.dataset.openingPhase==='ready');
 assert.equal(await page.getByRole('button',{name:'01 Atlas',exact:true}).getAttribute('aria-pressed'),'true','Replay restores the default perspective');
 const first=page.locator('.atlas-route-bar button').first();await first.hover();await page.waitForTimeout(500);
 assert(await stage.evaluate(h=>JSON.parse(h.dataset.cameraCue).every(n=>Math.abs(n)<.01)),'Hover preserves the camera for stable exploration');
 await first.click();await page.waitForFunction(()=>document.querySelectorAll('.route-table tbody tr').length===1);
 await page.waitForFunction(()=>JSON.parse(document.querySelector('.atlas-host').dataset.cameraCue).some(n=>Math.abs(n)>.5));
 assert.equal(await stage.getAttribute('data-opening-phase'),'ready','Selection does not restart the entrance');
 const rect=await page.locator('.atlas-canvas').boundingBox();await page.mouse.move(rect.x+rect.width*.7,rect.y+rect.height*.5);await page.mouse.down();await page.mouse.move(rect.x+rect.width*.77,rect.y+rect.height*.47,{steps:8});await page.mouse.up();
 await page.waitForFunction(()=>JSON.parse(document.querySelector('.atlas-host').dataset.cameraCue).every(n=>Math.abs(n)<.03));
 assert(await canvas.evaluate(c=>c===document.querySelector('.atlas-canvas')),'Manual orbit retains the canvas and releases camera choreography');
 await page.locator('.desktop-navigation').getByRole('link',{name:'Data quality',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('.atlas-host')?.dataset.chapter==='quality'&&Number(document.querySelector('.atlas-host')?.dataset.chapterProgress)<1);
 assert(await page.getByText('The quality of this snapshot',{exact:true}).isVisible(),'Navigation updates the useful UI during the GPU transition');
 assert.equal(await page.evaluate(()=>document.documentElement.dataset.transitionKind||''),'','Navigation uses the live GPU transition rather than a frozen page snapshot');
 await settled();
 // Rapid navigation must resolve to the latest view without replacing the renderer.
 for(const name of ['Historical benchmark','Methodology','Overview'])await page.locator('.desktop-navigation').getByRole('link',{name,exact:true}).evaluate(link=>link.click());
 await page.waitForFunction(()=>document.querySelector('.atlas-host')?.dataset.chapter==='overview');await settled();
 assert(await canvas.evaluate(c=>c.isConnected&&c===document.querySelector('.atlas-canvas')),'Interrupted transitions reuse the original GPU context');
 await page.getByRole('button',{name:'Reset filters',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('.route-table tbody tr').length>1);
 await page.emulateMedia({reducedMotion:'reduce'});await page.waitForTimeout(350);
 for(const width of [1440,1280,1024,768,430,390,360,320]){
  await page.setViewportSize({width,height:1100});
  await page.locator('.atlas-route-bar button').first().evaluate(b=>b.click());
  await page.waitForFunction(()=>document.querySelectorAll('.route-table tbody tr').length===1);
  await page.waitForFunction(()=>{const h=document.querySelector('.atlas-host'),b=JSON.parse(h.dataset.mapBounds);return b.width===h.clientWidth&&b.left>=8&&b.right<=h.clientWidth-8&&b.top>=0&&b.bottom<=h.clientHeight-16;});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`Selected-route composition fits at ${width}px`);
  await page.getByRole('button',{name:'Reset filters',exact:true}).evaluate(b=>b.click());await page.waitForFunction(()=>document.querySelectorAll('.route-table tbody tr').length>1);
 }
 await page.setViewportSize({width:1440,height:1400});await page.locator('.desktop-navigation').getByRole('link',{name:'Methodology',exact:true}).click();await settled();
 assert.equal(await stage.getAttribute('data-opening-phase'),'ready','Reduced motion skips entrance stages');
 assert.equal(await page.evaluate(()=>document.getAnimations().length),0,'Reduced motion leaves no interface animations');
 const staticFrame=await stage.getAttribute('data-frame');await page.waitForTimeout(350);assert.equal(await stage.getAttribute('data-frame'),staticFrame,'Reduced motion settles to a static chapter');
 assert.deepEqual(errors,[]);console.log('PASS: ordered opening, frozen/replayed stages, immediate controls, stable hover, selected camera, manual orbit, live/rapid chapter transitions and 320–1440px reduced-motion fitting.');
}finally{await browser.close();}
