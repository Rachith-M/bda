import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_FINDER, findRoutes, matchesRoute, readFinder, writeFinder, sceneRoutes, PAGE_SIZE } from '../src/routeDiscovery.ts';

const route=(origin,destination,origin_name,destination_name,lowest_fare,fare,airlines=['AI'])=>({route:`${origin}-${destination}`,origin,destination,origin_name,destination_name,lowest_fare,fare,airlines,index:100,available:fare!==null,origin_xy:[0,0],destination_xy:[0,0]});
const routes=[route('DEL','BOM','Delhi','Mumbai',5000,7000),route('BOM','DEL','Mumbai','Delhi',4000,8000),route('BLR','DEL','Bengaluru','Delhi',3000,9000,['6E']),route('BOM','BLR','Mumbai','Bengaluru',null,null),route('HYD','BLR','Hyderabad','Bengaluru',6000,6500)];
const find=(filters={})=>findRoutes(routes,{...DEFAULT_FINDER,...filters});
test('city aliases, multiple words, direction and carrier codes',()=>{
 assert.equal(find({search:'Delhi to Bombay'})[0].route,'DEL-BOM');
 assert.equal(find({search:'DEL-BOM'})[0].route,'DEL-BOM');
 assert.equal(find({search:'Mumbai â†’ New Delhi'})[0].route,'BOM-DEL');
 assert.equal(find({search:'Bangalore Delhi'})[0].route,'BLR-DEL');
 assert.equal(find({search:'from bangalore'})[0].route,'BLR-DEL');
 assert.equal(find({search:'to delhi'}).length,2);
 assert.equal(find({search:'6E'})[0].route,'BLR-DEL');
 assert.equal(find({search:'AI'}).some(r=>r.airlines.includes('6E')),false);
 assert(matchesRoute(routes[0],'air india'));
 assert(matchesRoute({...routes[0],airlines:['Air India']},'AI'));
 assert(matchesRoute({...routes[0],airlines:['IndiGo']},'6E'));
 assert.equal(find({search:'DEL to HYD'}).length,0);
});
test('budget is inclusive and never turns missing into zero',()=>{
 assert.deepEqual(find({budget:'4000',sort:'quote-asc'}).map(r=>r.route),['BLR-DEL','BOM-DEL']);
 assert.equal(find({budget:'0'}).length,0);
 assert.equal(find({budget:'-1'}).length,0);
 assert.equal(find({budget:'nonsense'}).length,0);
 assert.equal(find({budget:'Infinity'}).length,0);
 assert.equal(find({availability:'missing'})[0].route,'BOM-BLR');
});
test('lowest-quote and median rankings are distinct, with nulls last',()=>{
 assert.equal(find({sort:'quote-asc'})[0].route,'BLR-DEL');
 assert.equal(find({sort:'fare-asc'})[0].route,'HYD-BLR');
 assert.equal(find({sort:'quote-asc'}).at(-1).route,'BOM-BLR');
 assert.equal(find({sort:'fare-desc'}).at(-1).route,'BOM-BLR');
 const before=routes.map(r=>r.route);find({sort:'quote-asc'});assert.deepEqual(routes.map(r=>r.route),before);
});
test('saved routes intersect all active filters',()=>{
 assert.deepEqual(findRoutes(routes,{...DEFAULT_FINDER,savedOnly:true},['DEL-BOM']).map(r=>r.route),['DEL-BOM']);
 assert.equal(findRoutes(routes,{...DEFAULT_FINDER,savedOnly:true,budget:'2000'},['DEL-BOM']).length,0);
});
test('finder URLs retain research scope and validate unknown enums',()=>{
 const query=new URLSearchParams('horizon=15&route=ALL&airline=6E');
 const filters={...DEFAULT_FINDER,search:'Delhi to Mumbai',from:'DEL',budget:'5000',sort:'quote-asc',savedOnly:true};
 writeFinder(query,filters);assert.deepEqual(readFinder(query),filters);assert.equal(query.get('horizon'),'15');
 writeFinder(query,DEFAULT_FINDER);assert.equal([...query.keys()].some(k=>k.startsWith('finder_')),false);
 assert.equal(readFinder(new URLSearchParams('finder_sort=invented')).sort,'route');
});
test('large networks sort predictably without changing scope',()=>{
 const many=Array.from({length:1000},(_,i)=>({...routes[0],route:`route-${i}`,lowest_fare:1000+i}));
 const result=findRoutes(many,{...DEFAULT_FINDER,budget:'1500',sort:'quote-asc'});
 assert.equal(result.length,501);assert.equal(result[0].lowest_fare,1000);assert.equal(result.at(-1).lowest_fare,1500);
 assert.equal(result.slice(0,PAGE_SIZE).length,12);
});
test('scene sampling includes an inspected route without losing finder results',()=>{
 const many=Array.from({length:100},(_,i)=>({...routes[0],route:`route-${i}`}));
 const sample=sceneRoutes(many,'route-99');assert.equal(sample.length,24);assert(sample.some(r=>r.route==='route-99'));
 assert.equal(many.length,100);assert.equal(findRoutes(many,DEFAULT_FINDER).length,100);
});
