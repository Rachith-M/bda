// Read-only rendering/lifecycle checks for the decorative studies.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
const executablePath=process.env.BROWSER_PATH||['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/chromium'].find(existsSync);
assert(executablePath,'Set BROWSER_PATH to an installed Chromium browser.');
const browser=await chromium.launch({executablePath,headless:true,args:['--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'no-preference'});
const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/shader|THREE|WebGL/i.test(m.text()))errors.push(m.text());});
// Decoded pixels allow one channel level of screenshot rounding. PNG bytes are
// too strict: fractional element edges can differ by one pixel with no redraw.
const changedPixels=(a,b)=>page.evaluate(async sources=>{
 const pixels=await Promise.all(sources.map(async source=>{
  const bytes=Uint8Array.from(atob(source),char=>char.charCodeAt(0));
  const bitmap=await createImageBitmap(new Blob([bytes],{type:'image/png'}));
  const canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;
  const ctx=canvas.getContext('2d');ctx.drawImage(bitmap,0,0);bitmap.close();
  return ctx.getImageData(0,0,canvas.width,canvas.height).data;
 }));
 if(pixels[0].length!==pixels[1].length)return Infinity;
 let changed=0;for(let i=0;i<pixels[0].length;i+=4){for(let j=0;j<4;j++){if(Math.abs(pixels[0][i+j]-pixels[1][i+j])>1){changed++;break;}}}
 return changed;
},[a.toString('base64'),b.toString('base64')]);
try{
 await page.goto(process.env.APP_URL||'http://localhost:5174');
 await page.locator('.atlas-experience[data-ready=true]').waitFor({timeout:60000});
 await page.locator('.departure-loader').waitFor({state:'detached',timeout:30000});
 await page.waitForFunction(()=>document.querySelector('.atlas-host')?.dataset.sceneState==='assembled');
 const scene=page.locator('.atlas-canvas');
 const movingPixels=await scene.screenshot();await page.waitForTimeout(350);
 assert(await changedPixels(movingPixels,await scene.screenshot())>100,'The actual atmospheric/geographic scene changes visually while playing');
 await page.getByRole('button',{name:'Pause site animations',exact:true}).evaluate(b=>b.click());
 await page.waitForTimeout(1400);const frozenPixels=await scene.screenshot();await page.waitForTimeout(350);
 assert.equal(await changedPixels(frozenPixels,await scene.screenshot()),0,'Global pause freezes actual GPU pixels, including the atmosphere and airport light');
 await page.getByRole('button',{name:'Resume site animations',exact:true}).evaluate(b=>b.click());
 await page.waitForTimeout(450);
 assert(await changedPixels(frozenPixels,await scene.screenshot())>100,'Resuming changes the scene pixels again');
 const windows=page.locator('.horizon-control .segmented');
 await windows.getByRole('button',{name:'T+15',exact:true}).click();
 await page.waitForTimeout(550);
 assert(await windows.evaluate(group=>{
  const button=group.querySelector('button.active'),pill=getComputedStyle(group,'::before'),matrix=new DOMMatrixReadOnly(pill.transform);
  return pill.content!=='none'&&Math.abs(matrix.m41-button.offsetLeft)<1&&Math.abs(parseFloat(pill.width)-button.offsetWidth)<1;
 }),'Visible selection pill aligns with the active booking window');
 await windows.getByRole('button',{name:'T+7',exact:true}).click();
 const world=await page.locator('.atlas-canvas').elementHandle();
 await page.locator('.desktop-navigation').getByRole('link',{name:'Methodology',exact:true}).click();
 const study=page.locator('.formula-art .light-study');await study.scrollIntoViewIfNeeded();
 await page.waitForFunction(()=>Number(document.querySelector('.formula-art canvas')?.dataset.studyFrame)>3);
 const rendered=await study.evaluate(c=>{const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let visible=0;for(let i=3;i<pixels.length;i+=4)if(pixels[i]>30)visible++;return visible;});
 assert(rendered>200,'The braided sculpture draws visible pixels');
 const frame=()=>study.getAttribute('data-study-frame');
 const initial=await frame();await page.waitForTimeout(250);assert.notEqual(await frame(),initial,'Visible study animates');
 assert(await world.evaluate(c=>c.isConnected&&c===document.querySelector('.atlas-canvas')),'Supporting art reuses the existing GPU world');
 await page.getByRole('button',{name:'Pause site animations',exact:true}).evaluate(b=>b.click());
 await page.waitForTimeout(350);const paused=await frame();await page.waitForTimeout(300);assert.equal(await frame(),paused,'Global pause freezes supporting canvas art');
 assert.equal(await page.evaluate(()=>document.getAnimations().length),0,'Global pause also removes CSS/WAAPI animation');
 await page.getByRole('button',{name:'Resume site animations',exact:true}).evaluate(b=>b.click());
 await page.waitForTimeout(400);const resumed=await frame();await page.waitForTimeout(250);assert.notEqual(await frame(),resumed,'Resume restarts the visible study');
 await page.setViewportSize({width:1440,height:650});await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));await page.waitForTimeout(350);
 assert((await study.boundingBox()).y>=650,'The lifecycle probe is completely offscreen');
 const offscreen=await frame();await page.waitForTimeout(350);assert.equal(await frame(),offscreen,'Offscreen study stops requesting frames');
 await page.setViewportSize({width:1440,height:1000});await study.scrollIntoViewIfNeeded();await page.waitForTimeout(400);assert.notEqual(await frame(),offscreen,'Study resumes when visible again');
 await page.emulateMedia({reducedMotion:'reduce'});await page.waitForTimeout(350);const reduced=await frame();await page.waitForTimeout(300);assert.equal(await frame(),reduced,'Reduced motion retains a static sculpture');
 await page.setViewportSize({width:390,height:900});await study.scrollIntoViewIfNeeded();await page.waitForTimeout(350);
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Art creates no mobile overflow');
 assert(await study.evaluate(c=>c.width>200&&c.height>150),'Mobile study adapts to its own panel');
 await page.evaluate(()=>location.hash='overview');await windows.waitFor();
 assert.equal(await windows.evaluate(group=>getComputedStyle(group,'::before').content),'none','Reduced motion uses the ordinary selected button, without a traveling pill');
 assert.deepEqual(errors,[]);console.log('PASS: actual scene pixels animate/freeze/resume, visible optical art, shared GPU world, selection alignment, offscreen suspension, reduced motion and mobile fitting.');
}finally{await browser.close();}
