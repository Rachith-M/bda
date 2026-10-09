// Read-only WebGL integration checks. No collectors or datastore writes.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
const executablePath = process.env.BROWSER_PATH || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/chromium', '/usr/bin/google-chrome',
].find(existsSync);
assert(executablePath, 'Set BROWSER_PATH to an installed Chromium browser.');
const base = process.env.APP_URL || 'http://localhost:5173';
const output = new URL('../../.preview/', import.meta.url);
await mkdir(output, { recursive: true });
// Explicit software WebGL enables real rendering in GPU-less headless CI.
const browser = await chromium.launch({ executablePath, headless: true, args: ['--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 }, reducedMotion: 'no-preference' });
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const scene = page.locator('.atlas-host');
const frame = async () => Number(await scene.getAttribute('data-frame'));
const screenshot = async name => {
  // An element screenshot of an extended sticky section changes the viewport and
  // scrolls past its active canvas. Capture the visible stage without that side effect.
  let rect=await page.locator('.atlas-viewport').boundingBox();const viewport=page.viewportSize();
  if(rect.y<0||rect.y+rect.height>viewport.height){await page.evaluate(()=>{const el=document.querySelector('.atlas-travel');const top=Number.parseFloat(getComputedStyle(document.querySelector('.atlas-experience')).getPropertyValue('--journey-top'));window.scrollTo({top:scrollY+el.getBoundingClientRect().top-top,behavior:'instant'});});rect=await page.locator('.atlas-viewport').boundingBox();}
  await page.screenshot({path:new URL(name+'.png',output).pathname.replace(/^\/(.:\/)/,'$1'),clip:{x:rect.x,y:Math.max(0,rect.y),width:rect.width,height:Math.min(rect.height,viewport.height-Math.max(0,rect.y))}});
};
const ready = async () => {await page.locator('.atlas-experience[data-ready="true"]').waitFor({ timeout: 60000 });await page.locator('.departure-loader').waitFor({state:'detached',timeout:30000});};
try {
  await page.goto(base); await ready();
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme), 'dark', 'Native forms use the dark theme');
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor), 'rgb(8, 13, 24)', 'Stratosphere uses the midnight navy foundation');
  assert(Number(await scene.getAttribute('data-surface-vertices')) > 20000, 'Scene has a continuous subdivided surface');
  await page.waitForFunction(() => document.querySelector('.atlas-host')?.dataset.sceneState === 'assembled');
  const first = await frame(); await page.waitForTimeout(250);
  assert(await frame() > first, 'Autoplay draws changing WebGL frames');
  await screenshot('motion-assembled');
  await page.getByRole('button', { name: 'Pause site animations', exact: true }).click();
  await page.waitForTimeout(250);
  const siteStopped = await frame(); await page.waitForTimeout(300);
  assert.equal(await frame(), siteStopped, 'Site-wide pause stops WebGL as well as UI motion');
  assert.equal(await page.evaluate(() => document.getAnimations().length), 0, 'Site-wide pause leaves no CSS/WAAPI motion');
  await page.getByRole('button', { name: 'Resume site animations', exact: true }).click();
  await page.getByRole('button', { name: 'Pause animation', exact: true }).click();
  await page.mouse.move(10, 10); await page.waitForTimeout(1400);
  const stopped = await frame(); await page.waitForTimeout(300);
  assert.equal(await frame(), stopped, 'Paused scene stops requesting animation frames');
  await page.getByRole('button', { name: 'Replay scene', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.atlas-host')?.dataset.sceneState === 'assembling');
  await screenshot('motion-assembly');
  await page.waitForFunction(() => document.querySelector('.atlas-host')?.dataset.sceneState === 'assembled');
  await page.getByRole('button', { name: 'Explore layers', exact: true }).click();
  await page.waitForTimeout(1400);
  assert.equal(await scene.getAttribute('data-scene-state'), 'exploded');
  await screenshot('motion-separated');
  await page.getByRole('button', { name: 'Reassemble layers', exact: true }).click();
  await page.waitForTimeout(1200);
  const label = page.locator('[data-airport="DEL"]');
  const before = await label.getAttribute('style');
  const rect = await page.locator('.atlas-canvas').boundingBox();
  await page.mouse.move(rect.x + rect.width * .72, rect.y + rect.height * .72);
  await page.mouse.down(); await page.mouse.move(rect.x + rect.width * .84, rect.y + rect.height * .64, { steps: 12 }); await page.mouse.up();
  await page.waitForTimeout(600);
  assert.notEqual(await label.getAttribute('style'), before, 'Dragging changes camera-projected labels');
  await page.getByRole('button', { name: 'Reset 3D view', exact: true }).click();
  for (const width of [1920, 1440, 1280, 1024, 768, 430, 390, 360, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `No overflow at ${width}px`);
    await page.waitForFunction(() => {
      const host = document.querySelector('.atlas-host');
      if (!host?.dataset.mapBounds) return false;
      const bounds = JSON.parse(host.dataset.mapBounds);
      return bounds.width === host.clientWidth && bounds.left >= 8 && bounds.right <= host.clientWidth-8 && bounds.top >= 0 && bounds.bottom <= host.clientHeight-16;
    }, { timeout: 5000 });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await screenshot('motion-mobile');
  // Touch cancellation must never select a route or fetch a different scope.
  const url = page.url();
  const mobileRect = await page.locator('.atlas-canvas').boundingBox();
  await page.mouse.move(mobileRect.x + mobileRect.width * .7, mobileRect.y + mobileRect.height * .65);
  await page.mouse.down();
  await page.locator('.atlas-canvas').dispatchEvent('pointercancel', { pointerId: 1, button: 0, pointerType: 'touch' });
  await page.mouse.up();
  assert.equal(page.url(), url);
  await page.setViewportSize({ width: 1440, height: 1100 });
  const canvas = await page.locator('.atlas-canvas').elementHandle();
  const routeCount = await page.locator('.route-table tbody tr').count();
  // A slow scope change must preserve the GPU scene without exposing old fares.
  await page.route('**/api/dashboard?**', async request => {
    await new Promise(resolve => setTimeout(resolve, 450)); await request.continue();
  });
  await page.getByLabel('Route', { exact: true }).selectOption('DEL-BOM');
  await page.getByText('UPDATING SCOPE', { exact: true }).waitFor();
  assert.equal(await page.locator('.atlas-route-bar strong').count(), 0, 'No mismatched fares during scope loading');
  assert.equal(await page.locator('.metric-grid').count(), 0, 'No mismatched index during scope loading');
  assert(await canvas.evaluate(node => node.isConnected && node===document.querySelector('.atlas-canvas')), 'Canvas survives a scope change');
  await page.waitForFunction(() => document.querySelectorAll('.route-table tbody tr').length===1);
  assert.equal(await scene.getAttribute('data-scene-state'), 'assembled', 'Filtering does not restart map assembly');
  await page.unroute('**/api/dashboard?**');
  await page.getByRole('button', { name: 'Reset filters', exact: true }).click();
  await page.waitForFunction(count => document.querySelectorAll('.route-table tbody tr').length===count, routeCount);
  assert(await canvas.evaluate(node => node.isConnected), 'Canvas is retained when restoring the basket');
  // Context loss has a useful, fully interactive static fallback.
  await page.locator('.atlas-canvas').evaluate(canvas => canvas.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
  await page.getByText('3D is unavailable on this device. The route map is ready below.', { exact: true }).waitFor();
  assert.equal(await page.locator('.atlas-canvas').count(), 0);
  await page.getByRole('button', { name: /^Select Delhi to Mumbai/ }).focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelectorAll('.route-table tbody tr').length === 1);
  assert.match(page.url(), /route=DEL-BOM/);
  await page.waitForFunction(() => document.activeElement?.getAttribute('data-route')==='DEL-BOM');
  await page.getByRole('button', { name: 'Reset filters', exact: true }).click();
  await page.getByRole('button', { name: 'Retry 3D', exact: true }).click(); await ready();
  // Device preference is honored before any animated introduction.
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.reload(); await ready();
  await page.waitForTimeout(250);
  const reducedFrame = await frame(); await page.waitForTimeout(300);
  assert.equal(await frame(), reducedFrame, 'Reduced motion renders a static scene');
  assert(await page.getByRole('button', { name: 'Resume animation', exact: true }).isDisabled());
  await page.getByRole('button', { name: '2D map', exact: true }).click();
  assert.equal(await page.locator('.atlas-canvas').count(), 0, 'Changing mode disposes the canvas');
  await page.getByRole('button', { name: /^Select Delhi to Mumbai/ }).focus(); await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelectorAll('.route-table tbody tr').length === 1);
  await page.getByRole('button', { name: 'Reset filters', exact: true }).click();
  await page.waitForFunction(count => document.querySelectorAll('.route-table tbody tr').length===count, routeCount);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.getByRole('link', { name: 'Route explorer', exact: true }).click();
  await page.locator('.route-page-summary').waitFor();
  await page.getByLabel('Search routes', { exact: true }).focus();
  assert.equal(await page.locator('.route-explorer').evaluate(panel => panel.getAnimations().length), 0, 'Keyboard focus cancels panel entrances so controls are immediately visible');
  await page.waitForTimeout(700);
  await page.getByRole('button',{name:'Inspect connection Delhi to Mumbai',exact:true}).click();
  await page.getByRole('button',{name:'Focus route',exact:true}).waitFor();
  await page.keyboard.press('Escape');
  await page.getByLabel('Sort routes', { exact: true }).selectOption('fare-desc');
  assert(await page.locator('.route-table tbody').evaluate(body => [...body.children].some(row => row.getAnimations().length>0)), 'Sorting animates row positions');
  await page.locator('.route-table').getByRole('button', { name: /^Inspect / }).first().click();
  assert(await page.locator('dialog[open]').evaluate(dialog => dialog.getAnimations().length>0), 'Dialog uses a spatial entrance');
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: 'Data quality', exact: true }).click();
  await page.locator('.coverage-meter').scrollIntoViewIfNeeded();
  await page.locator('.coverage-meter[data-revealed="true"]').waitFor();
  await page.waitForTimeout(1100);
  await page.screenshot({path:new URL('dark-quality.png',output).pathname.replace(/^\/(.:\/)/,'$1'),fullPage:true});
  await page.getByRole('link', { name: 'Historical benchmark', exact: true }).click();
  await page.locator('.historical-chart svg').waitFor();await page.waitForTimeout(1000);
  await page.screenshot({path:new URL('dark-history.png',output).pathname.replace(/^\/(.:\/)/,'$1'),fullPage:true});
  await page.getByRole('link', { name: 'Methodology', exact: true }).click();
  await page.waitForTimeout(1000);
  await page.getByText('Why separate booking windows?', { exact: true }).click();
  await page.locator('.methodology-notes details[open]>p[data-motion-entrance="true"]').waitFor();
  const accordionDurations=await page.locator('.methodology-notes details[open]>p').evaluate(p=>p.getAnimations().map(animation=>animation.effect.getTiming().duration));
  assert(accordionDurations.every(duration=>typeof duration==='number'&&duration<=300),'Accordion entrance is limited to 300 ms');
  await page.waitForFunction(()=>document.querySelector('.methodology-notes details[open]>p')?.getAnimations().length===0,{},{timeout:3000});
  assert.equal(await page.locator('.methodology-notes details[open]>p').evaluate(p => p.getAnimations().length),0,'Accordion entrance finishes promptly');
  await page.screenshot({path:new URL('dark-methodology.png',output).pathname.replace(/^\/(.:\/)/,'$1'),fullPage:true});
  assert.deepEqual(errors, [], 'No uncaught browser errors');
  console.log('PASS: dark theme, WebGL assembly/replay, local and site-wide pause, coast fitting at 320–1920px, persistent scope changes without stale fares, orbit/reset, touch cancellation, context-loss recovery, keyboard focus, reduced motion, row sorting, dialogs, coverage, charts and accordions.');
} finally { await browser.close(); }
