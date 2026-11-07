import assert from 'node:assert/strict';
import test from 'node:test';
import { exploreCommand } from '../src/exploreCommand.ts';
test('directed routes remain directed',()=>assert.deepEqual(exploreCommand('Bangalore to Delhi'),{query:'Bangalore to Delhi',budget:''}));
test('anywhere and budgets become explicit facets',()=>{assert.deepEqual(exploreCommand('Delhi to anywhere under â‚¹10,000'),{query:'from Delhi',budget:'10000'});assert.deepEqual(exploreCommand('Delhi to Mumbai, under â‚¹8k'),{query:'Delhi to Mumbai',budget:'8000'});});
test('short amounts and case are supported',()=>assert.deepEqual(exploreCommand('cheapest flights from BLR below 8K'),{query:'from BLR',budget:'8000'}));
test('budget-only queries do not invent airports',()=>assert.deepEqual(exploreCommand('under â‚¹8,000'),{query:'',budget:'8000'}));
test('zero stays zero and decimals are retained',()=>{assert.equal(exploreCommand('under 0').budget,'0');assert.equal(exploreCommand('BOM-DEL up to INR 8.5k').budget,'8500');});
test('ordinary airport names pass through unchanged',()=>assert.deepEqual(exploreCommand('Port Blair'),{query:'Port Blair',budget:''}));
