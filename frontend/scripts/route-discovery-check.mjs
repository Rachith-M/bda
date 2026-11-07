// Read-only checks against the disposable fixture API. Large networks are browser-only mocks.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
const executablePath=process.env.BROWSER_PATH||['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/chromium'].find(existsSync);
assert(executablePath,'Set BROWSER_PATH to an installed Chromium browser');
const base=process.env.APP_URL||'http://localhost:5174';
const browser=await chromium.launch({executablePath,headless:true,args:['--enable-unsafe-swiftshader']});
const context=await browser.newContext({viewport:{width:1440,height:1100},reducedMotion:'reduce'});
const page=await context.newPage(),errors=[];
page.on('pageerror',e=>errors.push(e.message));
const rows=()=>page.locator('.route-table tbody tr');
const ready=async()=>{await page.locator('.departure-loader').waitFor({state:'detached',timeout:30000});await rows().first().waitFor();};
const reset=async()=>{const button=page.getByRole('button',{name:'Reset finder',exact:true});if(await button.count())await button.click();};
const audit=async()=>{await page.addScriptTag({path:'node_modules/axe-core/axe.min.js'});const result=await page.evaluate(()=>axe.run({runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}}));assert.deepEqual(result.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)})),[]);};
await mkdir('../.preview/route-finder',{recursive:true});
try {
 const response=page.waitForResponse(r=>r.url().includes('/api/dashboard?')&&r.status()===200);
 await page.goto(base+'/?network=sample#routes');const data=await(await response).json();await ready();
 assert.equal(await rows().count(),data.routes.length);
 assert.equal(await page.locator('.flight-search').count(),0,'Research tools are separate workflows, not stacked forms');
 assert(await page.locator('.route-finder').evaluate(el=>el.getBoundingClientRect().top<document.querySelector('.atlas-experience').getBoundingClientRect().top),'Existing finder remains before scene');
 await page.getByLabel('Search routes',{exact:true}).fill('Delhi to Bombay');assert.equal(await rows().count(),1);assert.equal(await rows().first().getAttribute('data-connection'),'DEL-BOM');
 await page.getByLabel('Search routes',{exact:true}).fill('');
 await page.getByLabel('Departure city or airport').fill('Bangalore');assert(await rows().count()>0);assert((await rows().getAttribute('data-connection')).startsWith('BLR-'));
 await page.getByRole('button',{name:'Swap origin and destination'}).click();assert((await rows().first().getAttribute('data-connection')).endsWith('-BLR'));
 await reset();await page.getByRole('button',{name:'Lowest quoted fares',exact:true}).click();
 const expected=data.routes.filter(r=>r.lowest_fare!=null).sort((a,b)=>a.lowest_fare-b.lowest_fare)[0];assert.equal(await rows().first().getAttribute('data-connection'),expected.route);
 await page.getByLabel('Maximum quoted fare').fill(String(expected.lowest_fare));assert((await rows().count())>=1);
 await page.getByLabel('Maximum quoted fare').fill('0');assert.equal(await rows().count(),0);await reset();
 const saved=data.routes[0].route;await page.getByRole('button',{name:`Save ${saved}`,exact:true}).click();
 await page.getByRole('button',{name:/^Saved routes/}).click();assert.equal(await rows().count(),1);assert.equal(await rows().first().getAttribute('data-connection'),saved);
 await page.reload();await ready();assert.equal(await rows().count(),1);await reset();
 for(const r of data.routes.slice(0,3))await page.getByLabel(`Compare ${r.route}`,{exact:true}).check();
 assert.equal(await page.locator('.comparison-cards article').count(),3);assert(await page.getByLabel(`Compare ${data.routes[3].route}`,{exact:true}).isDisabled());
 await page.getByRole('button',{name:'Clear comparison',exact:true}).click();
 const inspect=page.getByRole('button',{name:`Inspect ${saved}`,exact:true});await inspect.click();await page.locator('.quote').first().waitFor();await page.keyboard.press('Escape');assert(await inspect.evaluate(e=>e===document.activeElement));
 await page.getByLabel('Departure city or airport').fill('DEL');await page.waitForURL(/finder_from=DEL/);const url=page.url();await page.reload();await ready();assert.equal(await page.getByLabel('Departure city or airport').inputValue(),'DEL');assert.equal(page.url(),url);
 await reset();await page.locator('.finder-studies-toggle').click();
 const preview=page.locator('.route-portal').first();await preview.hover();await page.setViewportSize({width:1440,height:900});
 assert(await page.locator('.finder-studies-toggle').evaluate(e=>e.getAttribute('aria-expanded')==='true'),'Optional studies retain their open state across preview and resize');
 await preview.click();await page.locator('dialog[open]').waitFor();await page.keyboard.press('Escape');await page.locator('.finder-studies-toggle').click();
 for(const width of [320,390,768,1024,1440]){
   await page.setViewportSize({width,height:1100});await page.evaluate(()=>scrollTo(0,0));
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`No page overflow at ${width}`);
   await audit();await page.screenshot({path:`../.preview/route-finder/finder-${width}.png`,fullPage:true});
 }
 // Command search uses directed matching and passes its query into the finder.
 await page.setViewportSize({width:1440,height:1100});await page.keyboard.press('Control+k');await page.getByLabel('Search workspace').fill('DEL to BOM');
 await page.getByRole('button',{name:/Open route finder/}).click();await page.locator('[data-explore-route]').first().waitFor();assert.equal(await page.locator('[data-explore-route]').count(),1);assert.equal(await page.getByLabel('Explore routes',{exact:true}).inputValue(),'DEL to BOM');
 // Exercise a growing network without changing configurations or research stores.
 const large=await context.newPage();large.on('pageerror',e=>errors.push(e.message));
 const airports=Array.from({length:18},(_,i)=>({code:`A${String.fromCharCode(65+Math.floor(i/26))}${String.fromCharCode(65+i%26)}`,name:`Test city ${i}`}));
 const network=airports.flatMap((a,i)=>airports.filter((b,j)=>j!==i).map(b=>({...data.routes[0],route:`${a.code}-${b.code}`,origin:a.code,destination:b.code,origin_name:a.name,destination_name:b.name,lowest_fare:1000+i*100,fare:2000+i*100,airlines:['AI']})));
 network[0]={...network[0],lowest_fare:null,fare:null,index:null,available:false};
 await large.route('**/api/dashboard?**',r=>r.fulfill({json:{...data,routes:network}}));
 await large.route('**/api/config',r=>r.fulfill({json:{routes:network,horizons:[1,7,15,30,45]}}));
 await large.goto(base+'/?network=sample#routes');await large.locator('.departure-loader').waitFor({state:'detached',timeout:30000});await large.locator('.route-table tbody tr').first().waitFor();
 assert.equal(await large.locator('.route-table tbody tr').count(),12);assert.equal(await large.locator('.route-portal').count(),6);assert.equal(await large.locator('.atlas-route-bar button').count(),24);
 await large.getByRole('button',{name:'Next',exact:true}).click();assert.match(await large.locator('.finder-pagination').innerText(),/Page 2/);
 const event=large.waitForEvent('download');await large.getByRole('button',{name:'Export routes',exact:true}).click();const download=await event;const csv=await readFile(await download.path(),'utf8');assert.equal(csv.trim().split('\r\n').length,network.length+1,'Export covers all filtered results, not just page');
 await large.getByLabel('Departure city or airport').fill(airports[17].code);assert.equal(await large.locator('.route-table tbody tr').count(),12);assert.match(await large.locator('.finder-pagination').innerText(),/Page 1/);
 await large.getByRole('button',{name:'Next',exact:true}).click();assert.equal(await large.locator('.route-table tbody tr').count(),5);
 await large.locator('.route-table tbody tr').last().getByRole('button',{name:/^Inspect /}).focus();
 const focused=await large.locator('.route-table tbody tr').last().getAttribute('data-connection');await large.locator('.atlas-experience').scrollIntoViewIfNeeded();await large.waitForFunction(code=>document.querySelector('.atlas-host')?.dataset.focusedRoute===code,focused);
 assert.equal(await large.locator('.atlas-route-bar button').count(),24);
 const blocked=await context.newPage();blocked.on('pageerror',e=>errors.push(e.message));
 await blocked.addInitScript(()=>{Storage.prototype.getItem=()=>{throw new Error('Storage unavailable');};Storage.prototype.setItem=()=>{throw new Error('Storage unavailable');};});
 await blocked.goto(base+'/?network=sample#routes');await blocked.locator('.departure-loader').waitFor({state:'detached',timeout:30000});
 await blocked.getByRole('button',{name:`Save ${saved}`,exact:true}).click();await blocked.getByText('Saved for this visit. This browser could not keep your saved routes.').waitFor();
 await blocked.getByRole('button',{name:/^Saved routes/}).click();assert.equal(await blocked.locator('.route-table tbody tr').count(),1,'Blocked storage still supports saved routes for this visit');
 assert.deepEqual(errors,[]);console.log('PASS: route intent, aliases, budget, lowest quotes, saved routes, comparison, exact inspection, URLs, command search, WCAG, mobile fit and 306-route pagination/export/bounded scene.');
} finally {await browser.close();}
