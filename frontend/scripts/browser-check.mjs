// Read-only integration checks. Start the API and Vite first; no collector is invoked.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { mkdir, readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const executablePath = process.env.BROWSER_PATH || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/chromium', '/usr/bin/google-chrome',
].find(existsSync);
assert(executablePath, 'Set BROWSER_PATH to an installed Chromium browser.');
const base = process.env.APP_URL || 'http://localhost:5174';
const screenshots = new URL('../../.preview/', import.meta.url);
await mkdir(screenshots, { recursive: true });
const browser = await chromium.launch({ executablePath, headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 }, reducedMotion: 'reduce' });
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const visible = async locator => { await locator.waitFor({ state: 'visible' }); };
const noOverflow = async () => assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Page must not overflow horizontally');
const accessibility = async () => {
  await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' });
  const result = await page.evaluate(() => axe.run({ runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] } }));
  assert.deepEqual(result.violations.map(v => ({ id: v.id, targets: v.nodes.map(n => n.target) })), [], 'Automated accessibility checks');
};
const navigate = async name => page.getByRole('link', { name, exact: true }).click();
const snapshot = async name => {
  // Full-page captures place fixed navigation at the current scroll offset.
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.screenshot({ path: fileURLToPath(new URL(name + '.png', screenshots)), fullPage: true });
};
try {
  await page.goto(base);
  await visible(page.locator('.route-table tbody tr').first());
  const initialRows = await page.locator('.route-table tbody tr').count();
  assert(initialRows > 0, 'Integration checks require a populated research store.');
  await noOverflow();
  await accessibility();
  await snapshot('revamp-desktop');
  assert.equal(await page.locator('.sidebar').count(), 0, 'The redesigned workspace uses horizontal navigation');
  assert(await page.locator('.signal-panel .metric-grid').isVisible(), 'Index, trajectory and metrics form one analytical stage');
  assert(await page.locator('.signal-panel').evaluate(panel => panel.clientWidth >= panel.parentElement.clientWidth - 3), 'Analytical stage fills its available width');
  await page.getByRole('button', { name: /^Select / }).first().hover();
  await visible(page.locator('.network-route-preview'));
  await page.locator('.network-panel').screenshot({ path: fileURLToPath(new URL('revamp-network-detail.png', screenshots)) });
  await page.locator('h1').hover();
  assert(await page.locator('.network-route-preview').isVisible(), 'Connection inspector retains a useful route when the pointer leaves');
  const downloadEvent = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export index', exact: true }).click();
  const download = await downloadEvent;
  assert.match(await readFile(await download.path(), 'utf8'), /"horizon_days","data_mode","reference_date"/);
  await page.getByLabel('Search routes', { exact: true }).fill('no-such-airport');
  await visible(page.getByText('No matching routes', { exact: true }));
  await page.getByRole('button', { name: 'Clear search', exact: true }).click();
  assert.equal(await page.locator('.route-table tbody tr').count(), initialRows);
  await page.getByLabel('Sort routes', { exact: true }).selectOption('fare-asc');
  const fares = await page.locator('.fare-cell').allTextContents();
  const amounts = fares.map(s => Number(s.split('Median')[0].replace(/[^0-9]/g, '')));
  assert.deepEqual(amounts, [...amounts].sort((a, b) => a - b));
  const inspect = page.locator('.route-table').getByRole('button', { name: /^Inspect / }).first();
  await inspect.click();
  await visible(page.locator('.quote').first());
  await snapshot('revamp-route-dialog');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('dialog[open]').count(), 0);
  assert(await inspect.evaluate(e => e === document.activeElement), 'Dialog restores keyboard focus');
  await page.getByLabel('Route', { exact: true }).selectOption('DEL-BOM');
  await page.waitForFunction(() => document.querySelectorAll('.route-table tbody tr').length === 1);
  await page.getByRole('group', { name: 'Booking window', exact: true }).getByRole('button', { name: 'T+15', exact: true }).click();
  await visible(page.locator('.fare-cell small').filter({ hasText: 'T+15' }));
  const carrier = await page.getByLabel('Airline', { exact: true }).locator('option').evaluateAll(options => options.find(o=>o.value==='6E')?.value || options.find(o=>o.value!=='ALL')?.value);
  assert(carrier, 'The fixture must have at least one observed carrier');
  await page.getByLabel('Airline', { exact: true }).selectOption(carrier);
  await page.waitForFunction(code => document.querySelector('.metric-base') && new URLSearchParams(location.search).get('airline')===code && !document.querySelector('[aria-label="Loading dashboard"]'), carrier);
  await page.getByRole('button', { name: 'Reset filters', exact: true }).click();
  await page.waitForFunction(count => document.querySelectorAll('.route-table tbody tr').length === count, initialRows);
  await page.keyboard.press('Control+k');
  await page.getByLabel('Search workspace').fill('quality');
  await page.getByRole('dialog').getByRole('button', { name: /Data quality/ }).click();
  await visible(page.getByText('The quality of this snapshot', { exact: true }));
  await snapshot('revamp-quality');
  await navigate('Methodology');
  await page.getByText('Why separate booking windows?', { exact: true }).click();
  await visible(page.getByText(/A T\+7 fare is observed seven days/));
  await snapshot('revamp-methodology');
  await accessibility();
  // The skip link moves focus without changing the active hash-addressed view.
  await page.locator('.skip-link').focus();
  await page.keyboard.press('Enter');
  assert.equal(new URL(page.url()).hash, '#method');
  assert(await page.locator('main').evaluate(e => e === document.activeElement));
  await navigate('Historical benchmark');
  await visible(page.locator('.historical-chart svg').first());
  await accessibility();
  await snapshot('revamp-history');
  await page.getByRole('button', { name: '1Y', exact: true }).click();
  assert.match(await page.locator('.history-stats').innerText(), /12\s*\/ 12/);
  await page.getByLabel('Historical start month').fill('2020-03');
  await page.getByLabel('Historical end month').fill('2020-05');
  await visible(page.getByText('No values in this interval', { exact: true }));
  await page.getByLabel('Historical end month').fill('2020-06');
  await visible(page.locator('.history-stats strong').filter({ hasText: '203.9' }));
  await page.getByText('View monthly values', { exact: true }).click();
  assert.equal(await page.locator('.values-scroll tbody tr').count(), 4);
  await page.getByLabel('Historical start month').fill('2021-01');
  await visible(page.getByRole('alert').filter({ hasText: 'Choose a start month' }));
  await page.getByRole('button', { name: 'All history', exact: true }).click();
  for (const width of [1440, 1280, 1024, 768, 430, 390, 360, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await noOverflow();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await snapshot('revamp-history-mobile');
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await navigate('Overview');
  await visible(page.locator('.route-table tbody tr').first());
  await noOverflow();
  await snapshot('revamp-mobile');
  assert.equal(await page.getByRole('link', { name: 'Methodology', exact: true }).isVisible(), false, 'Closed mobile navigation is hidden');
  await accessibility();
  // Mobile routes retain every data field and fit without a scrollable desktop table.
  for (const width of [1440, 1280, 1024, 768, 430, 390, 360, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await noOverflow();
    if (width <= 760) {
      assert(await page.locator('.route-table').evaluate(e => e.scrollWidth <= e.clientWidth + 1));
      assert(await page.locator('.fare-cell').first().isVisible());
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const menu = page.getByRole('button', { name: 'Open navigation' });
  await menu.click();
  const mobileDialog = page.getByRole('dialog', { name: 'Your workspace' });
  await visible(mobileDialog);
  await accessibility();
  for (let i = 0; i < 9; i++) {
    await page.keyboard.press('Tab');
    assert(await mobileDialog.evaluate(e => e.contains(document.activeElement)), 'Mobile navigation traps focus');
  }
  await mobileDialog.getByRole('button', { name: 'Close dialog', exact: true }).focus();
  await page.keyboard.press('Shift+Tab');
  assert(await mobileDialog.getByRole('link', { name: 'Methodology', exact: true }).evaluate(e => e === document.activeElement), 'Shift+Tab cycles to the final navigation link');
  await page.keyboard.press('Escape');
  assert(await menu.evaluate(e => e === document.activeElement), 'Mobile navigation restores focus');
  await menu.click();
  await navigate('Data quality');
  await accessibility();
  await noOverflow();
  await menu.click();
  await navigate('Methodology');
  await accessibility();
  await noOverflow();
  await menu.click();
  await navigate('Route explorer');
  await accessibility();
  await noOverflow();
  await snapshot('revamp-routes-mobile');
  await menu.click();
  await navigate('Overview');
  // Native offline events retain a loaded snapshot and explain recovery.
  await visible(page.locator('.metric-grid'));
  await page.context().setOffline(true);
  await visible(page.getByText('Youâ€™re offline.', { exact: true }));
  assert(await page.locator('.metric-grid').isVisible());
  await page.context().setOffline(false);
  await page.getByText('Youâ€™re offline.', { exact: true }).waitFor({ state: 'hidden' });
  await page.keyboard.press('Control+k');
  await page.getByLabel('Search workspace').fill('quality');
  await page.keyboard.press('ArrowDown');
  assert(await page.locator('.command-results button').first().evaluate(e => e === document.activeElement));
  await page.keyboard.press('Enter');
  await visible(page.getByText('The quality of this snapshot', { exact: true }));
  await page.setViewportSize({ width: 1440, height: 1100 });
  await navigate('Overview');
  // Controlled failure states use browser interception, never a research datastore mutation.
  const dashboard = await page.evaluate(async base => (await fetch(`${base}/api/dashboard?horizon=7&route=ALL&airline=ALL`)).json(), process.env.API_URL || 'http://127.0.0.1:8001');
  // A partial snapshot must keep unavailable prices explicit on every layout.
  const firstRoute = dashboard.routes.map(r => r.route).sort()[0];
  await page.route('**/api/dashboard?**', route => route.fulfill({ json: {
    ...dashboard,
    routes: dashboard.routes.map(r => r.route === firstRoute ? { ...r, fare: null, index: null, available: false, airlines: [] } : r),
  } }));
  await page.reload();
  await visible(page.locator('.fare-cell').first());
  assert.match(await page.locator('.fare-cell').first().innerText(), /â€”/);
  assert.match(await page.locator('.index-cell').first().innerText(), /â€”/);
  assert(await page.getByText('No quote', { exact: true }).isVisible());
  await accessibility();
  await page.unroute('**/api/dashboard?**');
  await page.route('**/api/dashboard?**', route => route.fulfill({ status: 503, body: 'Unavailable' }));
  await page.reload();
  await visible(page.getByRole('alert'));
  assert.equal(await page.locator('.metric-grid').count(), 0, 'Initial failure must not show fabricated metrics');
  await snapshot('revamp-error');
  await page.unroute('**/api/dashboard?**');
  await page.getByRole('button', { name: 'Retry', exact: true }).click();
  await visible(page.locator('.metric-grid'));
  await page.route('**/api/dashboard?**', route => route.fulfill({ status: 503, body: 'Unavailable' }));
  await page.getByRole('button', { name: 'Refresh data', exact: true }).click();
  await visible(page.getByRole('alert'));
  assert(await page.locator('.metric-grid').isVisible(), 'A refresh failure retains its matching snapshot');
  await visible(page.getByText(/Showing the last successfully loaded snapshot/));
  await page.unroute('**/api/dashboard?**');
  await page.route('**/api/dashboard?**', route => route.fulfill({ json: { ...dashboard, data_mode: 'empty', trend: [], routes: [] } }));
  await page.reload();
  await visible(page.getByText('The first observation starts here.', { exact: true }));
  await page.unroute('**/api/dashboard?**');
  await page.route('**/api/dashboard?**', route => route.fulfill({ json: { ...dashboard, latest_collection_has_no_index: true, collection_date: '2026-10-01', collection_statuses: { SOURCE_UNAVAILABLE: 5 } } }));
  await page.reload();
  await visible(page.getByText('The latest collection has no comparable index point.', { exact: true }));
  await page.unroute('**/api/dashboard?**');
  await page.route('**/api/benchmark/mospi-airfare', route => route.fulfill({ status: 503, body: 'Unavailable' }));
  await navigate('Historical benchmark');
  await visible(page.getByText('History is temporarily unavailable', { exact: true }));
  await page.unroute('**/api/benchmark/mospi-airfare');
  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await visible(page.locator('.historical-chart svg').first());
  assert.deepEqual(errors, [], 'No uncaught browser errors');
  console.log('PASS: navigation, filters, sorting, quote dialog, focus, CSV, historical gaps, 320â€“1440px layouts, WCAG checks, mobile focus trap, skip link, command keyboard controls, offline, empty and failure states.');
} finally { await browser.close(); }
