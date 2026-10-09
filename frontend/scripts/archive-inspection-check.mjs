import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright-core';
const executablePath=['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/chromium'].find(existsSync);
const browser=await chromium.launch({executablePath,headless:true});
const base=process.env.APP_URL||'http://localhost:5174';
const folder=new URL('../../.preview/final-review/',import.meta.url);await mkdir(folder,{recursive:true});
const file=name=>new URL(name,folder).pathname.replace(/^\/([A-Z]:)/,'$1');
try {
 const page=await browser.newPage({viewport:{width:1440,height:1100}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 const response=page.waitForResponse(r=>r.url().includes('/api/benchmark/mospi-airfare')&&r.status()===200);
 await page.goto(`${base}/#history`);const data=await (await response).json();
 await page.locator('.atlas-experience[data-ready=true]').waitFor({timeout:60000});await page.keyboard.press('Escape');await page.locator('.departure-loader').waitFor({state:'detached',timeout:30000});
 const slider=page.getByRole('slider',{name:'Inspect published month',exact:true});await slider.focus();await page.keyboard.press('Home');
 await page.waitForFunction(date=>document.querySelector('.atlas-host')?.dataset.historyDate===date,data.points[0].date);
 assert.equal(await page.locator('.archive-reading time').getAttribute('datetime'),data.points[0].date);
 assert.equal(Number((await page.locator('.archive-reading strong').innerText()).replace(/,/g,'')),data.points[0].index);
 // Paused scenery still responds to inspection without inventing intermediate values.
 await page.getByRole('button',{name:'Pause animation',exact:true}).click();await page.waitForTimeout(1400);
 const mask=await page.addStyleTag({content:'.atlas-viewport > :not(.atlas-host){visibility:hidden!important}'});
 const before=await page.locator('.atlas-canvas').screenshot();
 await page.getByRole('button',{name:'Inspect 2025',exact:true}).click();await page.waitForTimeout(1400);
 const after=await page.locator('.atlas-canvas').screenshot();assert(!before.equals(after),'Published inspection changes actual paused GPU pixels');
 const chosen=data.points.find(p=>p.date.startsWith('2025'));assert.equal(await page.locator('.atlas-host').getAttribute('data-history-date'),chosen.date);
 await mask.evaluate(s=>s.remove());await page.evaluate(()=>{document.activeElement?.blur();window.scrollTo({top:0,behavior:'instant'});});
 await page.screenshot({path:file('archive-inspected-1440.png'),fullPage:true});
 await page.getByRole('button',{name:'Inspect 2014',exact:true}).click();
 await page.getByRole('button',{name:'1Y',exact:true}).click();await page.waitForFunction(()=>document.querySelector('.atlas-host')?.dataset.historyDate==='none');
 assert.equal(await page.locator('.archive-reading').count(),0,'Changing range clears an excluded month');
 await page.getByRole('button',{name:'Clear highlight',exact:true}).isDisabled().then(v=>assert(v));
 await page.evaluate(()=>{location.hash='method';window.scrollTo({top:0,behavior:'instant'});});await page.waitForFunction(()=>document.querySelector('.atlas-host')?.dataset.chapter==='method');
 for(const width of [1440,1280,1024,768,430,390,360]){
  await page.setViewportSize({width,height:1100});await page.locator('.atlas-viewport').scrollIntoViewIfNeeded();await page.waitForTimeout(1400);
  const bounds=JSON.parse(await page.locator('.atlas-host').getAttribute('data-method-bounds'));
  assert(bounds.left>=0&&bounds.right<=bounds.width&&bounds.top>=0&&bounds.bottom<=bounds.height,`Pipeline fitted at ${width}`);
  const [note,tabs]=await page.locator('.spatial-scene-note,.method-inspection-tabs').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom};}));
  assert(note.right<=tabs.left||tabs.right<=note.left||note.bottom<=tabs.top||tabs.bottom<=note.top,`Method note and controls separate at ${width}`);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  if(width===390){await page.evaluate(()=>{document.activeElement?.blur();window.scrollTo({top:0,behavior:'instant'});});await page.screenshot({path:file('method-refined-390.png'),fullPage:true});}
 }
 await page.emulateMedia({reducedMotion:'reduce'});await page.evaluate(()=>{location.hash='history';window.scrollTo({top:0,behavior:'instant'});});await page.getByRole('slider',{name:'Inspect published month'}).waitFor();
 await page.getByRole('slider',{name:'Inspect published month'}).focus();await page.keyboard.press('Home');
 assert.equal(await page.locator('.archive-inspection').getAttribute('data-inspected-date'),data.points[0].date,'Manual inspection works with reduced motion');
 assert.deepEqual(errors,[]);console.log('PASS: exact published-month inspection, paused GPU response, excluded-date reset, reduced motion, complete pipeline and non-overlapping controls at seven widths.');
} finally {await browser.close();}
