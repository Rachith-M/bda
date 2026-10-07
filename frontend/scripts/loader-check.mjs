// Run against the disposable fixture preview/API. No research store writes.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
const executablePath = process.env.BROWSER_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/chromium'].find(existsSync);
const browser = await chromium.launch({ executablePath, headless:true, args:['--enable-unsafe-swiftshader'] });
const base = process.env.APP_URL || 'http://localhost:5174';
const images = new URL('../../.preview/', import.meta.url);
await mkdir(images, {recursive:true});
const axe = await readFile(new URL('../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
const errors=[];
const pageFor = async options => {
  const context=await browser.newContext({viewport:{width:1440,height:1000}, reducedMotion:'no-preference', ...options});
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));return page;
};
const gone = page => page.locator('.departure-loader').waitFor({state:'detached',timeout:30000});
try {
  const data = await (await (await browser.newContext()).request.get((process.env.API_URL || 'http://127.0.0.1:8001')+'/api/dashboard?horizon=7&route=ALL&airline=ALL')).json();
  const page=await pageFor();
  await page.addInitScript(()=>sessionStorage.setItem('aerostat-atlas-mode','2d'));
  let release;const gate=new Promise(resolve=>{release=resolve;});
  await page.route('**/api/dashboard?**',async route=>{await gate;await route.fulfill({json:data});});
  await page.goto(base);
  await page.getByRole('status').filter({hasText:'Connecting to observations'}).waitFor();
  assert(await page.locator('.app-shell').evaluate(el=>el.inert),'Dashboard is inert while loading');
  assert.equal(await page.locator('.app-shell').getAttribute('aria-hidden'),'true');
  await page.keyboard.press('Control+k');
  assert.equal(await page.locator('dialog[open]').count(),0,'Dashboard shortcuts stay inactive behind the loading screen');
  await page.waitForTimeout(800);await page.screenshot({path:new URL('loader-desktop.png',images).pathname.replace(/^\/([A-Z]:)/,'$1')});
  await page.addScriptTag({content:axe});
  const audit=await page.evaluate(()=>axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}}));
  assert.deepEqual(audit.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)})),[], 'Loading screen accessibility');
  await page.getByRole('button',{name:'Pause loading animation',exact:true}).click();
  assert.equal(await page.locator('.departure-loader').getAttribute('data-paused'),'true');
  await page.getByRole('button',{name:'Resume loading animation',exact:true}).click();
  release();await gone(page);
  await page.waitForFunction(()=>document.activeElement.id==='main-content');
  assert.equal(await page.locator('.app-shell').evaluate(el=>el.inert),false);
  await page.getByRole('button',{name:'Refresh data',exact:true}).click();
  assert.equal(await page.locator('.departure-loader').count(),0,'Refreshing data never reopens bootstrap');
  await page.context().close();

  for(const width of [768,430,390,360,320]){
    const mobile=await pageFor({viewport:{width,height:850},reducedMotion:'reduce'});
    await mobile.addInitScript(()=>sessionStorage.setItem('aerostat-atlas-mode','2d'));
    await mobile.route('**/api/dashboard?**',()=>{});
    await mobile.goto(base);
    const enter=mobile.getByRole('button',{name:'Enter workspace',exact:true});await enter.waitFor();
    const rect=await enter.boundingBox();assert(rect.width>=44&&rect.height>=44&&rect.x>=0&&rect.x+rect.width<=width);
    assert(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'No overflow at '+width);
    assert.equal(await mobile.evaluate(()=>document.getAnimations().length),0,'Reduced motion has no running animations');
    if(width===390)await mobile.screenshot({path:new URL('loader-mobile.png',images).pathname.replace(/^\/([A-Z]:)/,'$1')});
    await mobile.keyboard.press('Escape');await gone(mobile);
    await mobile.waitForFunction(()=>document.activeElement.id==='main-content');
    assert(await mobile.getByRole('status',{name:'Loading dashboard'}).isVisible(),'Continue reveals honest pending state');
    await mobile.context().close();
  }
  // Hold the real graphics module: data can be ready before the scene.
  const graphics=await pageFor();let releaseScene;const sceneGate=new Promise(resolve=>{releaseScene=resolve;});
  await graphics.route('**/src/AtlasRenderer.ts*',async route=>{await sceneGate;await route.continue();});
  await graphics.goto(base);await graphics.getByRole('status').filter({hasText:'Preparing the spatial view'}).waitFor();
  await graphics.getByRole('button',{name:'Enter workspace',exact:true}).click();await gone(graphics);
  releaseScene();await graphics.locator('.atlas-experience[data-ready=true]').waitFor({timeout:60000});
  assert.equal(await graphics.locator('.atlas-host').getAttribute('data-opening-phase'),'ready','Automatic map choreography is disabled');
  await graphics.context().close();

  const failed=await pageFor({reducedMotion:'reduce'});
  await failed.route('**/api/dashboard?**',route=>route.fulfill({status:503,json:{detail:'Test service unavailable'}}));
  await failed.goto(base);await gone(failed);assert(await failed.getByRole('alert').isVisible(),'Errors open the actionable dashboard');await failed.context().close();
  const timeout=await pageFor({reducedMotion:'reduce'});
  await timeout.route('**/api/dashboard?**',()=>{});await timeout.goto(base);await gone(timeout);
  assert(await timeout.getByRole('alert').isVisible(),'Request timeout releases the screen into actionable retry controls');await timeout.context().close();
  assert.deepEqual(errors,[]);
  console.log('PASS: fullscreen loader, actual data/scene readiness, accessibility, focus/ESC/continue, pause, 320–1440px fit, reduced motion, errors, timeout and no automatic map intro.');
} finally { await browser.close(); }
