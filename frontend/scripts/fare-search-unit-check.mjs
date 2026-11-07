import assert from 'node:assert/strict';
import { test } from 'node:test';
import { departureOn, readBasket, resolveAirport, resolveRoute } from '../src/fareSearchEngine.ts';
const airports=[{code:'BLR',city:'Bengaluru',name:'Kempegowda'},{code:'DEL',city:'Delhi',name:'Indira Gandhi'},{code:'GOI',city:'Goa',name:'Dabolim'},{code:'GOX',city:'Goa',name:'Manohar'}];
test('plain language, aliases, exact airports and direction',()=>{
  assert.equal(resolveRoute('Bangalore to New Delhi','','',airports).route,'BLR-DEL');
  assert.equal(resolveRoute('DEL-BLR','','',airports).route,'DEL-BLR');
  assert.equal(resolveRoute('DEL â†’ BLR','','',airports).route,'DEL-BLR');
  assert.equal(resolveRoute('','BLR','DEL',airports).route,'BLR-DEL');
  assert.equal(resolveRoute('Delhi to Delhi','','',airports).route,null);
  assert.equal(resolveRoute('Delhi Mumbai','','',airports).route,null);
});
test('ambiguous city never selects a nearby airport silently',()=>{
  assert.equal(resolveAirport('Goa',airports),undefined);
  assert.equal(resolveRoute('Goa to Delhi','','',airports).route,null);
  assert.equal(resolveRoute('GOX to Delhi','','',airports).route,'GOX-DEL');
});
test('date rollover and separate horizons',()=>{
  assert.equal(departureOn('2026-12-20',21),'2027-01-10');
  assert.equal(departureOn('2026-12-20',7),'2026-12-27');
  assert.equal(departureOn('',21),'');
});
test('saved basket tolerates malformed or blocked storage',()=>{
  globalThis.localStorage={getItem:()=>JSON.stringify(['DEL-BLR','DEL-BLR','BLR-DEL',null,'invalid'])};
  assert.deepEqual(readBasket(),['DEL-BLR','BLR-DEL']);
  globalThis.localStorage={getItem:()=>'{invalid'};assert.deepEqual(readBasket(),[]);
  globalThis.localStorage={getItem:()=>{throw new Error('blocked')}};assert.deepEqual(readBasket(),[]);
  delete globalThis.localStorage;
});
