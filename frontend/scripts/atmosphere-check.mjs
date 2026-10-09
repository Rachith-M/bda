// Isolated native/software gradient regression. No app, API, or datastore.
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright-core';
const executablePath=['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/chromium'].find(existsSync);
const browser=await chromium.launch({executablePath,headless:true,args:process.env.GPU_MODE==='software'?['--use-gl=angle','--use-angle=swiftshader']:[]});
try {
 const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/__atmosphere-check',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html><body></body></html>'}));
 await page.goto(`${process.env.APP_URL||'http://localhost:5174'}/__atmosphere-check`);
 const result=await page.evaluate(async()=>{
  const THREE=await import('/node_modules/.vite/deps/three.js'),{createAtmosphere}=await import('/src/Atmosphere.ts');
  const renderer=new THREE.WebGLRenderer({antialias:false});renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.1;
  const gl=renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');const backend=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);
  const scene=new THREE.Scene(),atmosphere=createAtmosphere(scene),camera=new THREE.Camera(),cases=[];
  for(const [width,height] of [[1358,605],[350,720]]){
   renderer.setSize(width,height);atmosphere.resize(width,height);
   for(const time of [0,3,12,30]){
    atmosphere.update(time,0,0,'overview',1,.05,true);renderer.render(scene,camera);
    const pixels=new Uint8Array(width*height*4);gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    let maxJump=0,hardEdges=0;
    for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++)for(let c=0;c<3;c++){
     const i=(y*width+x)*4+c;
     maxJump=Math.max(maxJump,Math.abs(pixels[i]-pixels[i+4]),Math.abs(pixels[i]-pixels[i+width*4]));
     if(Math.abs(pixels[i-4]-2*pixels[i]+pixels[i+4])>4||Math.abs(pixels[i-width*4]-2*pixels[i]+pixels[i+width*4])>4)hardEdges++;
    }
    cases.push({width,height,time,maxJump,hardEdges});
   }
  }
  atmosphere.dispose();renderer.render(scene,camera);const textures=renderer.info.memory.textures;const glError=gl.getError();renderer.dispose();return {backend,cases,textures,glError};
 });
 console.log(JSON.stringify(result));assert.deepEqual(errors,[]);assert.equal(result.glError,0);assert.equal(result.textures,0,'Atmospheric texture is disposed');
 assert(result.cases.every(c=>c.maxJump<=4&&c.hardEdges===0),'Atmospheric gradients contain no hard cell seams');
 console.log('PASS: smooth desktop/mobile atmospheric gradients at four clocks, texture disposal and no GL errors.');
} finally {await browser.close();}
