// Isolated demo API only: reads the real airport directory, never requests live fares.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
const executablePath=process.env.BROWSER_PATH||['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/chromium'].find(existsSync);
const base=process.env.APP_URL||'http://localhost:5174',api=process.env.API_URL||'http://127.0.0.1:8001';
const browser=await chromium.launch({executablePath,headless:true,args:['--enable-unsafe-swiftshader']});
const page=await browser.newPage({reducedMotion:'reduce',viewport:{width:1440,height:1100}}),errors=[];
page.on('pageerror',e=>errors.push(e.message));
const root=()=>page.getByRole('region',{name:'Domestic route catalogue',exact:true});
const rows=()=>root().locator('[data-domestic-route]');
const settle=async()=>{await root().getByText('Searching domestic airport pairsâ€¦',{exact:true}).waitFor({state:'hidden'});};
const reset=async()=>{const b=page.getByRole('button',{name:'Reset finder',exact:true});if(await b.count())await b.click();await settle();};
await mkdir('../.preview/domestic',{recursive:true});
try {
 const config=await(await page.request.get(api+'/api/domestic/config')).json();
 assert(config.airport_count>=100);assert.equal(config.candidate_pairs,config.airport_count*(config.airport_count-1));
 await page.goto(base+'/?network=catalogue#routes');await page.locator('.departure-loader').waitFor({state:'detached',timeout:30000});await rows().first().waitFor();
 assert.equal(await rows().count(),12);assert(await page.getByRole('region',{name:'Domestic route catalogue',exact:true}).isVisible());
 await page.getByLabel('Search domestic routes').fill('Bangalore to Delhi');await settle();assert.equal(await rows().count(),1);assert.equal(await rows().first().getAttribute('data-domestic-route'),'BLR-DEL');assert.match(await rows().first().innerText(),/Not collected/);assert.equal(await rows().first().locator('.lowest-quote').innerText(),'â€”');
 await reset();await page.getByLabel('Departure city or airport').fill('DEL');await page.getByLabel('Arrival city or airport').fill('BLR');await settle();assert.equal(await rows().first().getAttribute('data-domestic-route'),'DEL-BLR');assert.match(await rows().first().innerText(),/Quoted on this date/);
 await page.getByRole('button',{name:'Swap origin and destination'}).click();await settle();assert.equal(await rows().first().getAttribute('data-domestic-route'),'BLR-DEL');
 await page.getByRole('button',{name:'Inspect BLR-DEL',exact:true}).click();await page.getByText('No recorded quotes for this snapshot',{exact:true}).waitFor();await page.keyboard.press('Escape');
 await reset();await page.getByRole('button',{name:/Find lower fares/}).click();await settle();assert.equal(await rows().count(),5);assert((await rows().locator('.lowest-quote').allTextContents()).every(v=>v!=='â€”'));
 await page.getByLabel('Maximum quoted fare').fill('0');await settle();assert.equal(await rows().count(),0);await reset();
 const first=await rows().first().getAttribute('data-domestic-route');await page.getByRole('button',{name:`Save ${first}`,exact:true}).click();await page.getByRole('button',{name:/^Saved routes/}).click();await settle();assert.equal(await rows().count(),1);
 await page.reload();await rows().first().waitFor();assert.equal(await rows().count(),1);await reset();
 for(const checkbox of await root().getByRole('checkbox').all().then(xs=>xs.slice(0,3)))await checkbox.check();
 assert.equal(await root().locator('.comparison-cards article').count(),3);await page.getByRole('button',{name:'Clear comparison',exact:true}).click();
 const event=page.waitForEvent('download');await page.getByRole('button',{name:'Export matching pairs',exact:true}).click();const download=await event;
 const csv=await readFile(await download.path(),'utf8');assert.equal(csv.trim().split('\r\n').length,config.candidate_pairs+1);assert(csv.includes('BLR-DEL'));assert(csv.includes('DEL-BLR'));
 await page.getByRole('button',{name:'Next',exact:true}).click();await settle();assert.match(await root().getByRole('navigation',{name:'Domestic result pages'}).innerText(),/Page 2/);
 await page.getByLabel('Departure city or airport').fill('Mumbai');await settle();assert.match(await root().getByRole('navigation',{name:'Domestic result pages'}).innerText(),/Page 1/);await page.waitForURL(/domestic_from=Mumbai/);await page.reload();await rows().first().waitFor();assert.equal(await page.getByLabel('Departure city or airport').inputValue(),'Mumbai');await reset();
 for(const width of [320,390,768,1440]){
   await page.setViewportSize({width,height:1100});await page.evaluate(()=>scrollTo(0,0));assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`No page overflow at ${width}`);
   await page.addScriptTag({path:'node_modules/axe-core/axe.min.js'});const audit=await page.evaluate(()=>axe.run({runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}}));assert.deepEqual(audit.violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)})),[]);
   await page.screenshot({path:`../.preview/domestic/catalogue-${width}.png`,fullPage:true});
 }
 const strategies=[['all pairs',''],['exact directed pair','q=BLR-DEL'],['city to anywhere','origin=Delhi'],['lowest observed','availability=observed&sort=quote-asc'],['budget','max_fare=10000&sort=quote-asc'],['never collected','availability=uncollected']];
 const measurements=[];
 for(const [strategy,query]of strategies){const start=performance.now();const response=await page.request.get(api+'/api/domestic/routes?'+query);assert(response.ok());const payload=await response.json();measurements.push({strategy,matches:payload.total,returned:payload.items.length,response_ms:Math.round(performance.now()-start)});}
 await writeFile('../.preview/domestic/search-strategies.json',JSON.stringify(measurements,null,2));console.log(JSON.stringify(measurements));
 await page.route('**/api/domestic/routes?**',r=>r.abort());await page.getByLabel('Search domestic routes').fill('test');await root().getByRole('alert').waitFor();assert.equal(await rows().count(),0,'Failed queries do not retain stale priced results');await page.unroute('**/api/domestic/routes?**');await page.getByRole('button',{name:'Retry search',exact:true}).click();await settle();
 assert.deepEqual(errors,[]);console.log('PASS: nationwide pairs, both directions, honest uncollected states, quote ranking, saves/comparison, full export, pagination/URLs, WCAG/mobile, failure recovery and six measured strategies.');
} finally {await browser.close();}
