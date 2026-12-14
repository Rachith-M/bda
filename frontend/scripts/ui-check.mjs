// The flight, its states and its fallbacks. Uses the disposable fixture API only:
//   python frontend/scripts/fixture-api.py        (port 8001, temporary database)
//   VITE_API_BASE_URL=http://127.0.0.1:8001 npx vite --port 5174
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
const executablePath = process.env.BROWSER_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/chromium'].find(existsSync);
assert(executablePath, 'Set BROWSER_PATH to an installed Chromium browser');
const base = process.env.APP_URL || 'http://localhost:5174', out = '../.preview/ui';
await mkdir(out, { recursive: true });
const errors = [], barriers = [], gpu = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ executablePath, headless: true, args: process.platform === 'win32' ? gpu : ['--enable-unsafe-swiftshader'] });
const watch = page => { page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' && /THREE|shader|WebGL|React/i.test(m.text())) errors.push(m.text()); }); return page; };
const open = async (options = {}, path = '/') => { const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...options }), page = watch(await context.newPage()); await page.goto(base + path); await page.locator('.boot[data-done=true]').waitFor({ state: 'attached', timeout: 30000 }); return page; };
const audit = async (page, name) => {
  await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' });
  const found = await page.evaluate(() => axe.run({ runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] } }));
  barriers.push(...found.violations.map(v => ({ where: name, id: v.id, nodes: v.nodes.map(n => `${n.target} ${n.any[0]?.message || ''}`.slice(0, 220)) })));
};
const fits = async (page, name) => assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${name} overflows`);
const chapter = async (page, index, settle = 2600) => {
  await page.evaluate(i => { const s = document.querySelectorAll('[data-chapter]')[i]; scrollTo({ top: s.offsetTop + (i ? innerHeight * .3 : 0), behavior: 'instant' }); }, index);
  await page.locator(`.chapter-${index}[data-on=true]`).waitFor(); await page.waitForTimeout(settle);
};
const pixels = page => page.screenshot({ clip: { x: 700, y: 200, width: 500, height: 400 } });

try {
  // Every value in the flight comes from the API response.
  const page = await open(); await page.locator('html[data-gl=on]').waitFor();
  const data = await (await page.request.get((process.env.API_URL || 'http://127.0.0.1:8001') + '/api/dashboard?horizon=7&route=ALL&airline=ALL')).json();
  const last = data.trend.at(-1), one = value => value.toFixed(1), rupees = value => `₹${Math.round(value).toLocaleString('en-IN')}`;
  assert.match(await page.locator('.chapter-0').innerText(), new RegExp(one(last.index).replace('.', '\\.')));
  await page.waitForTimeout(2500); const a = await pixels(page); await page.waitForTimeout(500); assert(!a.equals(await pixels(page)), 'The sky moves');

  await chapter(page, 1);
  const listed = await page.locator('.route-list button').allInnerTexts(); assert.equal(listed.length, data.routes.length);
  data.routes.forEach((r, i) => assert(listed[i].includes(r.available ? rupees(r.fare) : 'No fare'), `${r.route} shows its own fare`));
  assert.equal(await page.locator('.fare-tag').count(), data.routes.length);

  await chapter(page, 2);
  const slider = page.getByRole('slider', { name: /Inspect a day/ }); await slider.focus(); await page.keyboard.press('Home');
  assert.equal(await page.locator('.reading strong').innerText(), one(data.trend[0].index)); assert.equal(await page.locator('.day-flag b').innerText(), one(data.trend[0].index));
  await page.waitForTimeout(400); assert.equal(await page.locator('.day-flag').evaluate(e => getComputedStyle(e).visibility), 'visible', 'The chosen day is marked on the ridge');
  await page.getByRole('button', { name: 'See the data', exact: true }).click(); await page.locator('dialog[open] .trend-chart :is(svg, canvas)').waitFor();
  assert.equal(await page.locator('dialog[open] tbody tr').count(), data.trend.length); await audit(page, 'Data dialog'); await page.keyboard.press('Escape');

  await chapter(page, 3);
  assert.equal(await page.locator('.window-foot button').count(), data.horizons.length);
  const [tops, feet] = await page.evaluate(() => ['.window-fare', '.window-foot'].map(s => [...document.querySelectorAll(s)].map(e => e.getBoundingClientRect().y)));
  const priced = data.horizons.map((h, i) => ({ fare: h.fare, tall: feet[i] - tops[i] })).filter(h => h.fare !== null), high = priced.reduce((x, y) => y.fare > x.fare ? y : x), low = priced.reduce((x, y) => y.fare < x.fare ? y : x);
  if (high.fare / low.fare > 1.15) assert(high.tall > low.tall, 'A dearer window is a taller column');
  const answer = page.waitForResponse(r => r.url().includes('horizon=15') && r.url().includes('/api/dashboard')); await page.locator('[data-foot="15"] button').click(); await answer;
  await page.locator('[data-foot="15"] button[aria-pressed=true]').waitFor(); assert.match(page.url(), /horizon=15/);
  await page.locator('[data-foot="7"] button').click(); await page.locator('[data-foot="7"] button[aria-pressed=true]').waitFor();
  await chapter(page, 4); assert.match(await page.locator('.chapter-4').innerText(), /separate series/);

  for (let i = 0; i < 5; i++) { await chapter(page, i, 1600); await audit(page, `Chapter ${i}`); await page.screenshot({ path: `${out}/chapter-${i}.png` }); }

  // Frame cadence while the page is being scrolled.
  const cadence = await page.evaluate(async () => {
    const times = [], top = document.body.scrollHeight - innerHeight; scrollTo(0, 0); await new Promise(r => setTimeout(r, 800));
    const start = performance.now(); await new Promise(done => { const step = now => { times.push(now); scrollTo(0, Math.min(1, (now - start) / 9000) * top); if (now - start < 9000) requestAnimationFrame(step); else done(); }; requestAnimationFrame(step); });
    const gaps = times.slice(1).map((t, i) => t - times[i]).sort((x, y) => x - y); return { frames: gaps.length, median: +gaps[gaps.length >> 1].toFixed(1), p95: +gaps[Math.floor(gaps.length * .95)].toFixed(1), worst: +gaps.at(-1).toFixed(1) };
  });
  console.log('Scroll cadence (ms per frame):', JSON.stringify(cadence));

  // Pause freezes the picture, and the choice survives a reload.
  await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(1500); await page.getByRole('button', { name: 'Pause motion' }).click(); await page.waitForTimeout(700);
  const still = await pixels(page); await page.waitForTimeout(600); assert(still.equals(await pixels(page)), 'Pause stops the sky');
  await page.reload(); await page.getByRole('button', { name: 'Resume motion' }).waitFor(); await page.getByRole('button', { name: 'Resume motion' }).click();

  // Pages, navigation and the opaque sheet.
  const titles = { routes: 'Where to?', history: 'Airfare CPI since 2014', quality: 'Collected and missed', method: 'How a fare becomes an index' };
  for (const [id, title] of Object.entries(titles)) {
    await page.locator(`.masthead-nav a[href="#${id}"]`).click(); await page.getByRole('heading', { level: 1, name: title, exact: true }).waitFor(); assert.equal(await page.locator('h1').count(), 1);
    await page.waitForTimeout(2300); await audit(page, id); await page.screenshot({ path: `${out}/${id}.png`, fullPage: true });
    await page.evaluate(() => scrollTo(0, innerHeight)); await page.waitForTimeout(300); assert.equal(await page.locator('html').getAttribute('data-sheet'), 'above'); await audit(page, `${id} scrolled`);
  }
  await page.goBack(); await page.getByRole('heading', { level: 1, name: titles.quality }).waitFor();
  const download = page.waitForEvent('download'); await page.getByRole('button', { name: 'Export index' }).click();
  assert.equal((await readFile(await (await download).path(), 'utf8')).trim().split(/\r?\n/).length, data.trend.length + 1);
  await page.keyboard.press('Control+k'); await page.getByLabel('Search pages and routes').fill('quality'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await page.locator('dialog[open]').waitFor({ state: 'detached' }).catch(() => {});
  assert.equal(await page.locator('dialog[open]').count(), 0);
  const memory = await page.evaluate(() => performance.memory?.usedJSHeapSize);
  for (let i = 0; i < 8; i++) for (const id of ['routes', 'method']) { await page.locator(`.masthead-nav a[href="#${id}"]`).click(); await page.waitForTimeout(120); }
  assert.equal(await page.locator('.sky canvas').count(), 1, 'One canvas serves every page'); if (memory) console.log('Heap before rapid navigation:', Math.round(memory / 1e6), 'MB');
  await page.context().close();

  // Small screens.
  for (const width of [320, 390, 768, 1024]) {
    const small = await open({ viewport: { width, height: width < 500 ? 740 : 1000 }, hasTouch: true, isMobile: width < 500 });
    for (let i = 0; i < 5; i++) {
      await chapter(small, i, 1500); await fits(small, `Chapter ${i} at ${width}`);
      const clipped = await small.evaluate(n => { const stage = document.querySelector(`.chapter-${n} .stage`); return [...stage.querySelectorAll('.copy')].some(e => e.getBoundingClientRect().bottom > innerHeight + 1 || e.getBoundingClientRect().top < 40 || [...e.querySelectorAll('*')].some(c => c.getBoundingClientRect().right > innerWidth + 1)); }, i);
      assert(!clipped, `Chapter ${i} copy fits at ${width}`); await small.screenshot({ path: `${out}/w${width}-${i}.png` });
    }
    await small.getByRole('button', { name: 'Open navigation' }).click(); await small.getByRole('navigation', { name: 'Mobile navigation' }).getByRole('link', { name: 'Data quality' }).click();
    await small.getByRole('heading', { level: 1, name: titles.quality }).waitFor(); await small.waitForTimeout(1200); await fits(small, `Quality at ${width}`); await audit(small, `Quality at ${width}`); await small.context().close();
  }

  // Reduced motion shows finished chapters and never animates.
  const calm = await open({ reducedMotion: 'reduce' }); assert(await calm.getByRole('button', { name: 'Resume motion' }).isDisabled()); await chapter(calm, 2, 600);
  const held = await pixels(calm); await calm.waitForTimeout(500); assert(held.equals(await pixels(calm)), 'Reduced motion is still'); await calm.screenshot({ path: `${out}/reduced-motion.png` }); await calm.context().close();

  // Without WebGL, all chapters and controls remain in the document.
  const plainContext = await browser.newContext({ viewport: { width: 1440, height: 900 } }); await plainContext.addInitScript(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (type, ...rest) { return /webgl/.test(type) ? null : get.call(this, type, ...rest); }; });
  const plain = await plainContext.newPage(); plain.on('pageerror', e => errors.push(e.message)); await plain.goto(base); await plain.locator('html[data-gl=off] .boot[data-done=true]').waitFor({ state: 'attached', timeout: 30000 }); await plain.waitForTimeout(800);
  assert(await plain.locator('.window-fallback button').first().isVisible()); assert.equal(await plain.locator('.route-list button').count(), data.routes.length); await fits(plain, 'No WebGL'); await plain.screenshot({ path: `${out}/no-webgl.png`, fullPage: true });
  await plain.goto(base + '/#history'); await plain.getByRole('heading', { level: 1, name: titles.history }).waitFor(); await plainContext.close();

  // Losing the GPU mid-visit falls back to the same page.
  const lost = await open(); await lost.locator('html[data-gl=on]').waitFor(); await lost.evaluate(() => document.querySelector('.sky canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
  await lost.locator('html[data-gl=off]').waitFor(); assert(await lost.getByRole('heading', { level: 1 }).isVisible()); await lost.context().close();

  // A failed service is stated plainly and can be retried.
  const brokenContext = await browser.newContext({ viewport: { width: 1440, height: 900 } }), broken = watch(await brokenContext.newPage()); await broken.route('**/api/dashboard?**', r => r.abort()); await broken.goto(base);
  await broken.getByRole('alert').waitFor(); await broken.locator('.boot[data-done=true]').waitFor({ state: 'attached', timeout: 30000 }); await broken.waitForTimeout(1500); assert.doesNotMatch(await broken.locator('main').innerText(), /₹/, 'No fare is shown without data'); await broken.screenshot({ path: `${out}/service-error.png` });
  await broken.unroute('**/api/dashboard?**'); await broken.getByRole('button', { name: 'Retry', exact: true }).click(); await broken.getByRole('alert').waitFor({ state: 'detached' }); await brokenContext.close();

  assert.deepEqual(barriers, [], 'WCAG A and AA'); assert.deepEqual(errors, []);
  console.log('PASS: sourced chapter values, linked day and window controls, motion pause, reduced motion, no-WebGL and lost-GPU fallbacks, pages, export, search, 320 to 1440px, WCAG A/AA, service failure and retry.');
} finally { await browser.close(); }
