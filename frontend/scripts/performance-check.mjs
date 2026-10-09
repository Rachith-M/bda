// Read-only draw cadence measurements. Emulated mobile is not a physical phone.
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright-core';
const executablePath=process.env.BROWSER_PATH||['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/chromium'].find(existsSync);
const browser=await chromium.launch({executablePath,headless:true});
const base=process.env.APP_URL||'http://localhost:5174';
const folder=new URL('../../.preview/final-review/',import.meta.url);await mkdir(folder,{recursive:true});
const file=name=>new URL(name,folder).pathname.replace(/^\/([A-Z]:)/,'$1');
const results=[],errors=[];
try {
 const page=await browser.newPage({viewport:{width:1440,height:1100},deviceScaleFactor:1.5});
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base);await page.locator('.atlas-experience[data-ready=true]').waitFor({timeout:60000});
 await page.keyboard.press('Escape');await page.locator('.departure-loader').waitFor({state:'detached',timeout:30000});
 for(const width of (process.env.PERF_WIDTHS||'1440,390').split(',').map(Number)){
  await page.setViewportSize({width,height:1100});
  for(const chapter of (process.env.PERF_SCENES||'overview,portrait,globe,routes,history,archive,quality,method').split(',')){
   const view=['globe','portrait'].includes(chapter)?'overview':chapter==='archive'?'history':chapter;
   await page.evaluate(view=>{location.hash=view;window.scrollTo({top:0,behavior:'instant'});},view);
   await page.waitForFunction(view=>document.querySelector('.atlas-host')?.dataset.chapter===view,view);
   if(view==='overview')await page.getByRole('button',{name:chapter==='globe'?'Globe, international coverage planned':'India atlas',exact:true}).click();
   if(view==='routes')await page.getByRole('button',{name:'India atlas',exact:true}).click();
   if(await page.getByRole('button',{name:'Return to network',exact:true}).count())await page.getByRole('button',{name:'Return to network',exact:true}).click();
   if(chapter==='portrait')await page.getByRole('button',{name:'Inspect connection',exact:true}).click();
   if(chapter==='archive'){
    await page.getByRole('slider',{name:'Inspect published month',exact:true}).focus();await page.keyboard.press('Home');
    await page.getByRole('button',{name:'Approach this month',exact:true}).click();
   }else if(view==='history'&&await page.getByRole('button',{name:'Return to archive',exact:true}).count())await page.getByRole('button',{name:'Return to archive',exact:true}).click();
   await page.locator('.atlas-viewport').scrollIntoViewIfNeeded();await page.waitForTimeout(2500);
   {
    const measurement=await page.locator('.atlas-host').evaluate(async(host,duration)=>{
     const gl=host.querySelector('canvas').getContext('webgl2'),ext=gl.getExtension('WEBGL_debug_renderer_info');
     const renderer=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);
     const times=[],tasks=[];const observer=new MutationObserver(records=>{if(records.some(r=>r.attributeName==='data-frame'))times.push(performance.now());});
     observer.observe(host,{attributes:true,attributeFilter:['data-frame']});
     const longs=new PerformanceObserver(list=>tasks.push(...list.getEntries().map(e=>e.duration)));longs.observe({type:'longtask'});
     const start=performance.now();await new Promise(r=>setTimeout(r,duration));const elapsed=performance.now()-start;
     observer.disconnect();longs.disconnect();const intervals=times.slice(1).map((t,i)=>t-times[i]).sort((a,b)=>a-b);
     const percentile=p=>intervals[Math.min(intervals.length-1,Math.floor(intervals.length*p))]??null;
     return {renderer,perspective:host.dataset.perspective,elapsedMs:elapsed,frames:times.length,drawsPerSecond:times.length/elapsed*1000,p50Ms:percentile(.5),p95Ms:percentile(.95),p99Ms:percentile(.99),over34ms:intervals.filter(v=>v>34).length,longTasks:tasks.length,longTaskMaxMs:Math.max(0,...tasks),optics:host.dataset.optics,drawCalls:host.dataset.drawCalls,geometries:host.dataset.gpuGeometries,textures:host.dataset.gpuTextures};
    },10000);
    assert(measurement.frames>20,'Scene renders throughout the measurement window');
    results.push({width,chapter,...measurement});console.log(JSON.stringify(results.at(-1)));
   }
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`No overflow ${chapter}/${width}`);
   await page.evaluate(()=>{document.activeElement?.blur();window.scrollTo({top:0,behavior:'instant'});});
   await page.screenshot({path:file(`${chapter}-${width}.png`),fullPage:true});
  }
 }
 await page.setViewportSize({width:1440,height:1100});await page.evaluate(()=>{location.hash='overview'});
 await page.getByRole('button',{name:'Globe, international coverage planned',exact:true}).click();
 await page.locator('.atlas-viewport').scrollIntoViewIfNeeded();await page.waitForTimeout(2200);
 await page.screenshot({path:file('globe-1440.png'),fullPage:true});
 assert.deepEqual(errors,[],'No runtime errors in final visual review');
 await writeFile(file(process.env.PERF_REPORT||'performance.json'),JSON.stringify({recordedAt:new Date().toISOString(),note:'Native headless rendering cadence, including page scheduling. Not GPU timing, hosted Core Web Vitals or physical phone FPS.',results},null,2));
 console.log('PASS: five-view desktop/mobile composition, native sustained draw cadence and runtime checks.');
} finally {await browser.close();}
