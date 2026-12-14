// Isolated demo API only. No scraper, API credential or research-store write.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
const executablePath=process.env.BROWSER_PATH||['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/chromium'].find(existsSync);
const base=process.env.APP_URL||'http://localhost:5174';
const browser=await chromium.launch({executablePath,headless:true,args:['--enable-unsafe-swiftshader']});
const page=await browser.newPage({reducedMotion:'reduce',viewport:{width:1440,height:1000}}),errors=[];
page.on('pageerror',e=>errors.push(e.message));
const root=()=>page.getByRole('region',{name:'Guided fare search',exact:true});
const run=async()=>{await root().getByRole('button',{name:/^Search (recorded fares|saved basket)/}).click();await root().getByText('Search complete. Recorded fares are snapshots, not booking confirmations.',{exact:true}).waitFor();};
await mkdir('../.preview/fare-search',{recursive:true});
try {
  await page.goto(base+'/?network=search#routes');await page.locator('.boot[data-done=true]').waitFor({state:'attached',timeout:30000});
  await root().getByRole('button',{name:'Search recorded fares',exact:true}).waitFor({state:'visible'});
  await root().getByLabel('Route in plain language').fill('Delhi to Mumbai');
  await root().getByLabel('Route in plain language').press('Enter');
  await root().locator('.flight-offer').first().waitFor();
  assert.match(await root().locator('.flight-results').innerText(),/SIMULATED DATA/);
  assert.match(await root().locator('.flight-offer').first().innerText(),/Observed .* IST/);
  await root().getByRole('button',{name:'Add selected route'}).click();
  await root().getByLabel('Route in plain language').fill('Bangalore to Delhi');
  await root().getByRole('button',{name:'Add selected route'}).click();
  await root().getByRole('button',{name:'Saved basket (2)',exact:true}).click();await run();
  assert.equal(await root().locator('.flight-result').count(),2);
  assert.equal(await root().getByText('No recorded fare for these conditions',{exact:true}).count(),1);
  assert.match(await root().locator('.flight-preview').innerText(),/1 adult.*Economy.*One-way.*Nonstop.*INR/);
  await root().getByText('Research settings & source access',{exact:true}).click();
  await root().getByLabel('Fare search booking lead time').selectOption('21');await run();
  assert.equal(await root().locator('.flight-offer').count(),0);
  assert.equal(await root().getByText('No recorded fare for these conditions',{exact:true}).count(),2);
  const downloaded=page.waitForEvent('download');await root().getByRole('button',{name:'Download collection plan',exact:true}).click();
  const plan=JSON.parse(await readFile(await(await downloaded).path(),'utf8'));
  assert.deepEqual(plan.routes,['DEL-BOM','BLR-DEL']);assert.equal(plan.horizon,21);assert.equal(plan.stops,0);
  const csvDownload=page.waitForEvent('download');await root().getByRole('button',{name:'Export observations',exact:true}).click();
  assert.match(await readFile(await(await csvDownload).path(),'utf8'),/NOT_COLLECTED/);
  await page.reload();await root().getByRole('button',{name:'Saved basket (2)',exact:true}).waitFor();
  // Existing finder saves and the new basket share one identity set immediately.
  await page.getByRole('button',{name:'Back to explore',exact:true}).click();
  await page.getByRole('button',{name:'Save DEL-BLR',exact:true}).click();
  await page.locator('.route-tools>summary').click();await page.getByRole('button',{name:/Exact fare search & baskets/}).click();
  await root().getByRole('button',{name:'Saved basket (3)',exact:true}).waitFor();
  await root().getByRole('button',{name:'Remove DEL-BLR from search basket',exact:true}).click();
  await page.getByRole('button',{name:'Saved basket (2)',exact:true}).waitFor();
  await root().getByLabel('Route in plain language').fill('Delhi to Delhi');
  await root().getByRole('button',{name:'Search recorded fares',exact:true}).click();assert.match(await root().getByRole('alert').innerText(),/different airports/);
  await root().getByLabel('Route in plain language').fill('Delhi to Mumbai');
  await page.route('**/api/search/quotes?**',r=>r.abort());await run();
  assert.equal(await root().locator('.flight-offer').count(),0);assert.match(await root().locator('.flight-result').innerText(),/Run the search again/);
  await page.unroute('**/api/search/quotes?**');await run();assert(await root().locator('.flight-offer').count()>0);
  // Loading/cancel states use real delayed responses, never simulated prices.
  await page.route('**/api/search/quotes?**',async r=>{await new Promise(resolve=>setTimeout(resolve,800));await r.continue().catch(()=>{});});
  await root().getByRole('button',{name:'Search recorded fares',exact:true}).click();
  await root().getByRole('button',{name:'Stop search',exact:true}).click();
  await root().getByText('Search stopped. Completed routes remain below.',{exact:true}).waitFor();
  await page.unroute('**/api/search/quotes?**');
  await root().getByText('Research settings & source access',{exact:true}).click();
  for(const width of [320,390,768,1440]){
    await page.setViewportSize({width,height:1000});await page.evaluate(()=>scrollTo(0,0));
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`No overflow at ${width}`);
    await page.addScriptTag({path:'node_modules/axe-core/axe.min.js'});
    const audit=await page.evaluate(()=>axe.run(document.querySelector('.flight-search'),{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}}));
    assert.deepEqual(audit.violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)})),[]);
    await page.screenshot({path:`../.preview/fare-search/search-${width}.png`,fullPage:true});
  }
  await root().getByText('Or choose exact airports',{exact:true}).click();
  await page.getByLabel('Fare search origin').focus();await page.keyboard.press('Tab');
  assert.equal(await page.getByRole('button',{name:'Reverse fare search direction'}).evaluate(el=>el===document.activeElement),true);
  assert.deepEqual(errors,[]);
  console.log('PASS: plain-language search, real demo responses, exact unavailable states, shared basket persistence, 21-day isolation, executable plan and CSV export, failure/retry, loading/cancel, keyboard, WCAG and 320–1440px fitting.');
} finally {await browser.close();}
