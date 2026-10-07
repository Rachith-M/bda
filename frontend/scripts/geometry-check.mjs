// Independent pixel silhouette fixture guards against a shared-but-wrong outline.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const dataUrl=source=>'data:text/javascript;base64,'+Buffer.from(source).toString('base64');
const compile=source=>ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const contours=compile(await readFile(new URL('../src/indiaContours.ts',import.meta.url),'utf8'));
const geometry=compile(await readFile(new URL('../src/atlasGeometry.ts',import.meta.url),'utf8')).replaceAll('"./indiaContours"',JSON.stringify(dataUrl(contours)));
const {INDIA_LANDS,INDIA_POINTS,INDIA_BOUNDS,INDIA_PATH,insideOutline,AIRPORT_POSITIONS,airportPosition}=await import(dataUrl(geometry));
const fixture=JSON.parse(await readFile(new URL('./fixtures/india-reference-mask.json',import.meta.url),'utf8'));
const bits=Buffer.from(fixture.mask,'base64');
let intersection=0,union=0;
for(let y=0;y<fixture.size;y++)for(let x=0;x<fixture.size;x++){
  const i=y*fixture.size+x;
  const expected=Boolean(bits[i>>3] & (1<<(7-(i%8))));
  const actual=insideOutline(x/fixture.size*100,y/fixture.size*100);
  if(expected&&actual)intersection++;
  if(expected||actual)union++;
}
assert(intersection/union>.99,`Reference silhouette overlap must exceed 99%; got ${(intersection/union*100).toFixed(2)}%`);
assert.equal(INDIA_LANDS.length,15,'Mainland and all 14 reference island polygons survive');
assert.equal((INDIA_PATH.match(/M/g)||[]).length,15);
assert(INDIA_BOUNDS.minX<8.2 && INDIA_BOUNDS.maxX>96,'Gujarat and the northeast are retained');
assert(INDIA_BOUNDS.minY<2 && INDIA_BOUNDS.maxY>98,'Northern and southern extent survives');
assert(INDIA_POINTS.every(([x,y])=>Number.isFinite(x)&&Number.isFinite(y)&&x>=0&&x<=100&&y>=0&&y<=100));
for(const [code,xy] of Object.entries(AIRPORT_POSITIONS)){
  assert(insideOutline(...xy),`${code} must be on land`);
  assert.deepEqual(airportPosition(code,[0,0]),xy);
}
assert.deepEqual(airportPosition('UNKNOWN',[52,47]),[52,47],'Unknown configured coordinates remain usable');
console.log(`PASS: ${(intersection/union*100).toFixed(2)}% reference silhouette overlap, Gujarat/northeast, 14 islands, calibrated airports and projection fallback.`);
