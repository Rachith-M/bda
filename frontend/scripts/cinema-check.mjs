// Cinematic bootstrap checks against a disposable fixture API only.
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright-core';
const executablePath=process.env.BROWSER_PATH||['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/chromium'].find(existsSync);
const browser=await chromium.launch({executablePath,headless:true,args:['--enable-unsafe-swiftshader']});
const base=process.env.APP_URL||'http://localhost:5174';
const images=new URL('../../.preview/',import.meta.url);await mkdir(images,{recursive:true});
const errors=[];
const make=async(viewport,threeD=false)=>{const context=await browser.newContext({viewport,reducedMotion:'no-preference'});const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.addInitScript(mode=>{if(mode)sessionStorage.removeItem('aerostat-atlas-mode');else sessionStorage.setItem('aerostat-atlas-mode','2d');window.filmStages=[];const sample=()=>{const c=document.querySelector('.departure-cinema'),s=c?.dataset.cinemaStage;if(c)window.lastFilmTime=Number(c.dataset.cinemaTime);if(s&&window.filmStages.at(-1)!==s)window.filmStages.push(s);requestAnimationFrame(sample);};requestAnimationFrame(sample);},threeD);return page;};
const pause=page=>page.getByRole('button',{name:'Pause loading animation',exact:true}).click();
const resume=page=>page.getByRole('button',{name:'Resume loading animation',exact:true}).click();
const waitTime=(page,time)=>page.waitForFunction(value=>Number(document.querySelector('.departure-cinema')?.dataset.cinemaTime)>=value,time);
const snap=(page,name)=>page.screenshot({path:new URL('cinema-'+name+'.png',images).pathname.replace(/^\/([A-Z]:)/,'$1')});
const pixels=page=>page.locator('.departure-cinema').evaluate(c=>c.toDataURL());
try{
 const page=await make({width:1440,height:1000});await page.goto(base);
 const hashes=[];
 for(const [phase,t] of [['ignition',.45],['acceleration',1.9],['ascent',4.4],['atlas',6.85],['signature',8.9]]){
  await waitTime(page,t);await pause(page);await page.waitForTimeout(150);
  assert.equal(await page.locator('.departure-loader').getAttribute('data-stage'),phase);
  const frozen=await pixels(page);await page.waitForTimeout(200);assert.equal(await pixels(page),frozen,'Pause freezes actual scene pixels');
  hashes.push(createHash('sha256').update(frozen).digest('hex'));
  if(phase==='signature')await page.waitForTimeout(900);
  await snap(page,phase);await resume(page);
 }
 assert.equal(new Set(hashes).size,5,'Five stages have distinct actual rendered compositions');
 await page.locator('.departure-loader').waitFor({state:'detached',timeout:30000});
 assert.deepEqual(await page.evaluate(()=>window.filmStages),['ignition','acceleration','ascent','atlas','signature']);
 assert.equal(await page.evaluate(()=>window.lastFilmTime),9.4,'The frame-rate cap always commits the exact terminal frame');
 await page.waitForFunction(()=>document.activeElement.id==='main-content');
 assert.equal(await page.locator('.departure-cinema').count(),0,'Canvas is disposed on handoff');
 await page.context().close();
 // Pause/resume and resize retain active time. Simulate hidden-document events.
 const mobile=await make({width:390,height:850});await mobile.addInitScript(()=>Object.defineProperty(document,'hidden',{configurable:true,get:()=>window.testHidden||false}));
 await mobile.goto(base);await waitTime(mobile,1.8);await pause(mobile);await mobile.waitForTimeout(100);
 const stamp=await mobile.locator('.departure-cinema').getAttribute('data-cinema-time');
 await mobile.setViewportSize({width:360,height:850});await mobile.waitForTimeout(120);
 assert.equal(await mobile.locator('.departure-cinema').getAttribute('data-cinema-time'),stamp,'Resize does not reset the story');
 const rect=await mobile.getByRole('button',{name:'Enter workspace',exact:true}).boundingBox();assert(rect.width>=44&&rect.height>=44&&rect.x+rect.width<=360);
 await snap(mobile,'mobile-runway');await resume(mobile);
 await mobile.evaluate(()=>{window.testHidden=true;document.dispatchEvent(new Event('visibilitychange'));});
 const hidden=await mobile.locator('.departure-cinema').getAttribute('data-cinema-frame');await mobile.waitForTimeout(300);
 assert.equal(await mobile.locator('.departure-cinema').getAttribute('data-cinema-frame'),hidden,'Hidden-document event suspends draw calls');
 await mobile.evaluate(()=>{window.testHidden=false;document.dispatchEvent(new Event('visibilitychange'));});
 await waitTime(mobile,6.85);await pause(mobile);await snap(mobile,'mobile-atlas');
 assert(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Mobile film has no horizontal overflow');
 await mobile.emulateMedia({reducedMotion:'reduce'});await mobile.locator('.departure-loader').waitFor({state:'detached'});await mobile.context().close();
 const fallback=await make({width:390,height:850});await fallback.addInitScript(()=>{const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='2d'?null:get.call(this,type,...args);};});
 await fallback.goto(base);await fallback.locator('.departure-loader').waitFor({state:'detached',timeout:20000});assert(await fallback.locator('.app-shell').isVisible(),'Unavailable Canvas does not trap the workspace');await fallback.context().close();
 const gpu=await make({width:1440,height:1000},true);
 await gpu.goto(base);await pause(gpu);await gpu.locator('.atlas-experience[data-ready=true]').waitFor({timeout:60000});await gpu.waitForTimeout(1500);
 const gpuFrame=await gpu.locator('.atlas-host').getAttribute('data-frame');await gpu.waitForTimeout(350);
 assert.equal(await gpu.locator('.atlas-host').getAttribute('data-frame'),gpuFrame,'Covered dashboard GPU settles while the film owns the screen');
 await gpu.getByRole('button',{name:'Enter workspace',exact:true}).click();await gpu.locator('.departure-loader').waitFor({state:'detached'});await gpu.waitForTimeout(300);
 assert(Number(await gpu.locator('.atlas-host').getAttribute('data-frame'))>Number(gpuFrame),'Dashboard animation resumes on handoff');await gpu.context().close();
 assert.deepEqual(errors,[]);console.log('PASS: full five-stage film, distinct rendered pixels, pause/resize/hidden lifecycle, 9.4-second active clock, desktop/mobile captures, reduced-motion handoff, canvas disposal and unavailable-canvas recovery.');
}finally{await browser.close();}
