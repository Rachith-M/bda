import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
const executablePath=process.env.BROWSER_PATH||['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/chromium'].find(existsSync);
assert(executablePath,'Set BROWSER_PATH to an installed Chromium browser.');
const browser=await chromium.launch({executablePath,headless:true,args:['--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:1100},reducedMotion:'no-preference'});
const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/THREE|shader|WebGL/i.test(m.text()))errors.push(m.text());});
const output=new URL('../../.preview/',import.meta.url);await mkdir(output,{recursive:true});
const screenshot=async name=>page.locator('.atlas-viewport').screenshot({path:fileURLToPath(new URL(name+'.png',output))});
const ready=async()=>{await page.locator('.atlas-experience[data-ready=true]').waitFor({timeout:60000});await page.locator('.departure-loader').waitFor({state:'detached',timeout:30000});};
const stage=page.locator('.atlas-host');
try{
 const response=page.waitForResponse(r=>r.url().includes('/api/dashboard?')&&r.ok());
 await page.goto(process.env.APP_URL||'http://localhost:5174');const dashboard=await(await response).json();await ready();
 await page.waitForFunction(()=>document.querySelector('.atlas-host')?.dataset.sceneState==='assembled');
 assert.equal(await stage.getAttribute('data-art-direction'),'liquid-atlas');
 assert.equal(Number(await page.locator('.atlas-index>strong').textContent()),dashboard.summary.index,'Hero index comes from the selected API scope');
 assert(Number(await stage.getAttribute('data-surface-vertices'))>20000,'Continuous finely subdivided surface');
 const canvas=await page.locator('.atlas-canvas').elementHandle();await screenshot('liquid-network');
 const before=await stage.getAttribute('data-map-bounds');
 await page.getByRole('button',{name:'02 Connections',exact:true}).click();
 await page.waitForFunction(()=>Math.abs(Number(document.querySelector('.atlas-host')?.dataset.journey)-.5)<.015);
 assert.notEqual(await stage.getAttribute('data-map-bounds'),before,'Perspective changes with the selected chapter');await screenshot('liquid-connections');
 await page.getByRole('button',{name:'03 Depth',exact:true}).click();
 await page.waitForFunction(()=>Number(document.querySelector('.atlas-host')?.dataset.layerDepth)>1.13);
 await page.waitForFunction(()=>{const host=document.querySelector('.atlas-host'),b=JSON.parse(host.dataset.mapBounds);return b.left>=8&&b.right<=host.clientWidth-8&&b.top>=0&&b.bottom<=host.clientHeight-16;});
 assert.equal(await stage.getAttribute('data-scene-state'),'exploded');await screenshot('liquid-depth');
 await page.getByRole('button',{name:'01 Atlas',exact:true}).click();
 for(const [chapter,label]of[['routes','Route explorer'],['history','Historical benchmark'],['quality','Data quality'],['method','Methodology']]){
  await page.locator('.desktop-navigation').getByRole('link',{name:label,exact:true}).click();
  await page.locator('.atlas-viewport').scrollIntoViewIfNeeded();
  await page.waitForFunction(value=>document.querySelector('.atlas-host')?.dataset.chapter===value,chapter);
  assert(await canvas.evaluate(node=>node.isConnected&&node===document.querySelector('.atlas-canvas')),'Navigation preserves the original GPU canvas');
  await page.waitForTimeout(1100);await screenshot('liquid-'+chapter);
  if(chapter==='history'){
   await page.getByRole('button',{name:'1Y',exact:true}).click();
   await page.waitForFunction(()=>Number(document.querySelector('.atlas-count strong')?.textContent)<20);
   const count=Number(await page.locator('.atlas-count strong').textContent());assert.equal(Number(await stage.getAttribute('data-history-points')),count,'History geometry follows the published interval');
   await page.getByRole('button',{name:'All history',exact:true}).click();
  }
 }
 await page.locator('.desktop-navigation').getByRole('link',{name:'Route explorer',exact:true}).click();
 await page.getByRole('button',{name:'Inspect DEL-BOM',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Delhi \u2192 Mumbai',exact:true});await dialog.waitFor();
 await page.waitForFunction(()=>document.querySelector('.quote-list')||document.querySelector('.route-dialog .empty-state')||document.querySelector('.route-dialog .inline-error'));
 assert(await dialog.evaluate(el=>el.contains(document.activeElement)),'Quote inspection keeps focus inside its dialog');await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
 await page.waitForFunction(()=>!document.querySelector('[style*="view-transition-name"]'));
 assert.equal(await page.locator('[style*="view-transition-name"]').count(),0,'Shared-element names are cleaned up after the native transition finishes');
 await page.emulateMedia({reducedMotion:'reduce'});await page.evaluate(()=>location.hash='overview');await page.locator('.journey-navigation').waitFor();
 for(const width of[1440,1280,1024,768,430,390,360,320]){
  await page.setViewportSize({width,height:1000});
  await page.waitForFunction(()=>{const h=document.querySelector('.atlas-host'),b=h?.dataset.mapBounds&&JSON.parse(h.dataset.mapBounds);return b&&b.width===h.clientWidth&&b.left>=8&&b.right<=h.clientWidth-8&&b.top>=0&&b.bottom<=h.clientHeight-16;});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'No overflow at '+width);
  if(width<=430){const boxes=await page.locator('.atlas-index,.atlas-connection').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return{top:r.top,bottom:r.bottom};}));assert(boxes[0].bottom<=boxes[1].top,'Mobile index and connection do not overlap');}
 }
 // Read the actual rendered surface, excluding DOM labels. This catches distance
 // fog making a correctly fitted model invisible at small screen widths.
 const sample=JSON.parse(await stage.getAttribute('data-surface-sample'));
 const pixels=await page.locator('.atlas-canvas').screenshot();
 const brightness=await page.evaluate(async({bytes,sample})=>{
  const bitmap=await createImageBitmap(new Blob([new Uint8Array(bytes)],{type:'image/png'}));
  const canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;
  const ctx=canvas.getContext('2d');ctx.drawImage(bitmap,0,0);bitmap.close();
  const colors=ctx.getImageData(Math.round(sample.x)-3,Math.round(sample.y)-3,7,7).data;
  let sum=0;for(let i=0;i<colors.length;i+=4)sum+=colors[i]*.2126+colors[i+1]*.7152+colors[i+2]*.0722;
  return sum/(colors.length/4);
 },{bytes:Array.from(pixels),sample});
 assert(brightness>45,'Mobile surface retains visible material contrast');
 await screenshot('liquid-mobile');
 await page.getByRole('button',{name:/^(03 )?Depth$/}).click();await page.waitForFunction(()=>Number(document.querySelector('.atlas-host')?.dataset.layerDepth)>1.13);
 const frame=await stage.getAttribute('data-frame');await page.waitForTimeout(350);assert.equal(await stage.getAttribute('data-frame'),frame,'Reduced motion displays a static selected composition');
 await page.route('**/api/dashboard?**',async route=>{const response=await route.fetch(),body=await response.json();body.horizons[4].fare=null;await route.fulfill({response,json:body});});
 await page.getByRole('button',{name:'Refresh data',exact:true}).click();
 await page.waitForFunction(()=>document.querySelectorAll('.booking-column strong')[4]?.textContent==='\u2014');
 assert.equal(await page.locator('.booking-column-track>span').nth(4).evaluate(n=>n.style.height),'0%','Missing fare creates no quantitative mark');
 assert.equal(await page.locator('.booking-column-track>span').first().evaluate(n=>getComputedStyle(n,'::before').content),'none','Fare bars have no isometric decoration');
 assert(!(await page.locator('.booking-columns').textContent()).includes('\u20b90'),'Missing fare is never shown as zero');
 assert.deepEqual(errors,[]);console.log('PASS: liquid surface, real index, depth/perspective, persistent five-view world, published history, route tickets, mobile coast fitting and reduced motion.');
}finally{await browser.close();}
