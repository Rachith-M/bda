import { getHandoff } from "./SceneHandoff";
import { INDIA_PATH, airportPosition } from "./atlasGeometry";
import type { RouteRow } from "./types";

export const CINEMA_DURATION = 9.4;
const FRAME_INTERVAL = 1000 / 60;
export const cinemaStage = (t: number) => t < .9 ? "ignition" : t < 3.2 ? "acceleration" : t < 5.6 ? "ascent" : t < 7.6 ? "atlas" : "signature";
const clamp = (x:number) => Math.max(0, Math.min(1,x));
const ease = (a:number,b:number,t:number) => { const v=clamp((t-a)/(b-a));return v*v*(3-2*v); };
const random = (i:number) => { const v=Math.sin(i*127.1+311.7)*43758.5453;return v-Math.floor(v); };

/** Perspective film rendered immediately, independent of the dashboard's lazy WebGL context. */
export function createDepartureCinema(canvas:HTMLCanvasElement, onFrame:(time:number)=>void, getRoutes:()=>RouteRow[]) {
  const context=canvas.getContext("2d",{alpha:false});
  if(!context)throw new Error("Canvas is unavailable");
  const ctx=context;
  let width=1,height=1,ratio=1,time=0,frame=0,last=0,lastDraw=0,paused=false,motion=true,disposed=false;
  const outline=new Path2D(INDIA_PATH);
  const sprite=document.createElement("canvas");sprite.width=256;sprite.height=128;
  const light=sprite.getContext("2d")!;
  const halo=light.createRadialGradient(128,64,0,128,64,64);halo.addColorStop(0,"#fff8e8");halo.addColorStop(.04,"#fff2d4");halo.addColorStop(.12,"#efc58d90");halo.addColorStop(.42,"#d9a56c18");halo.addColorStop(1,"#d9a56c00");
  light.fillStyle=halo;light.fillRect(0,0,256,128);
  light.fillStyle="#fffbeccc";light.fillRect(89,63.5,78,1);light.fillRect(127.5,51,1,26);
  const clouds=Array.from({length:4},(_,seed)=>{
    const cloud=document.createElement("canvas");cloud.width=512;cloud.height=256;const c=cloud.getContext("2d")!;
    for(let i=0;i<22;i++){const x=random(seed*37+i)*512,y=70+random(seed*83+i)*110,r=30+random(seed*17+i)*100;
      const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,"#a6bbcf13");g.addColorStop(.45,"#708ba414");g.addColorStop(1,"#26394a00");c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
    }
    c.globalCompositeOperation="destination-in";c.setTransform(1,0,0,.5,0,0);
    const feather=c.createRadialGradient(256,256,30,256,256,250);feather.addColorStop(0,"#fff");feather.addColorStop(.45,"#fff");feather.addColorStop(1,"#ffffff00");c.fillStyle=feather;c.fillRect(0,0,512,512);
    return cloud;
  });
  const haze=document.createElement("canvas");haze.width=256;haze.height=256;const hc=haze.getContext("2d")!;
  const hg=hc.createRadialGradient(128,128,0,128,128,128);hg.addColorStop(0,"#f8deab80");hg.addColorStop(.14,"#dba96332");hg.addColorStop(.5,"#9bafcc0b");hg.addColorStop(1,"#111a2400");hc.fillStyle=hg;hc.fillRect(0,0,256,256);
  const lens=(x:number,y:number,size:number,alpha=1)=>{ctx.globalAlpha=alpha;ctx.drawImage(sprite,x-size,y-size*.5,size*2,size);ctx.globalAlpha=1;};

  function draw(t:number) {
    const lift=ease(3,5.7,t),atlas=ease(5.5,7.3,t),signature=ease(7.5,9.2,t),ignite=ease(0,.75,t);
    const horizon=height*(.43+lift*.33), cx=width*.5;
    ctx.setTransform(ratio,0,0,ratio,0,0);ctx.globalAlpha=1;ctx.globalCompositeOperation="source-over";
    const sky=ctx.createLinearGradient(0,0,0,height);sky.addColorStop(0,"#02060e");sky.addColorStop(.48,"#081320");sky.addColorStop(.76,"#192c41");sky.addColorStop(1,"#030911");ctx.fillStyle=sky;ctx.fillRect(0,0,width,height);
    ctx.globalAlpha=.35+lift*.25;ctx.drawImage(haze,cx-width*.52,horizon-width*.33,width*1.04,width*.66);ctx.globalAlpha=1;
    // A curved atmospheric limb replaces the runway's horizon as the camera climbs.
    for(let band=4;band>=0;band--){ctx.beginPath();ctx.moveTo(-width*.1,horizon+height*.08);ctx.quadraticCurveTo(cx,horizon-height*(.04+lift*.07),width*1.1,horizon+height*.08);ctx.strokeStyle=`rgba(137,177,213,${(.02+lift*.045)*(1-band*.15)})`;ctx.lineWidth=1+band*9;ctx.stroke();}
    ctx.beginPath();ctx.moveTo(-width*.1,height);ctx.lineTo(-width*.1,horizon+height*.08);ctx.quadraticCurveTo(cx,horizon-height*(.04+lift*.07),width*1.1,horizon+height*.08);ctx.lineTo(width*1.1,height);ctx.closePath();
    const earth=ctx.createLinearGradient(0,horizon,0,height);earth.addColorStop(0,"#0c1929");earth.addColorStop(1,"#02070e");ctx.fillStyle=earth;ctx.fill();
    // Fixed stars and a distant airfield are illustrative scenery, never observations.
    for(let i=0;i<180;i++){const x=random(i+20)*width,y=random(i+501)*height*.7;if(y>horizon-12)continue;ctx.fillStyle=`rgba(195,213,231,${(.06+lift*.32)*random(i+91)})`;ctx.fillRect(x,y,random(i+2)>.93?1.8:1,1);}
    const runwayAlpha=(1-ease(3.6,5.3,t))*ignite;
    if(runwayAlpha>.001){
      ctx.save();ctx.globalAlpha=runwayAlpha;
      const focal=Math.max(width*.73,height*.65),altitude=8.2+lift*55,travel=t*t*(13+t*3.5);
      const project=(x:number,z:number)=>{const s=focal/(z+18);return [cx+x*s,horizon+altitude*s,s];};
      const far=project(11,1800),near=project(11,-17.5);
      ctx.beginPath();ctx.moveTo(cx-(far[0]-cx),far[1]);ctx.lineTo(far[0],far[1]);ctx.lineTo(near[0],near[1]);ctx.lineTo(cx-(near[0]-cx),near[1]);ctx.closePath();
      const ground=ctx.createLinearGradient(0,horizon,0,height);ground.addColorStop(0,"#070d13");ground.addColorStop(.7,"#060c12");ground.addColorStop(1,"#12202c");ctx.fillStyle=ground;ctx.fill();
      for(let i=70;i>=0;i--){const z=i*28-(travel%28)+8;if(z<1)continue;
        const [x,y,s]=project(11,z);if(y>height*1.3)continue;
        const size=Math.min(55,2+s*.95), intensity=runwayAlpha*(.45+clamp(s/12)*.55);
        lens(x,y,size,intensity);lens(cx-(x-cx),y,size,intensity);
        ctx.globalAlpha=runwayAlpha*.08;ctx.drawImage(sprite,x-size*.3,y,size*.6,size*4);ctx.drawImage(sprite,cx-(x-cx)-size*.3,y,size*.6,size*4);
        const mid=project(0,z);ctx.globalAlpha=runwayAlpha*.72;ctx.fillStyle="#f8edda";ctx.fillRect(mid[0]-Math.max(.5,s*.06),mid[1],Math.max(1,s*.12),Math.min(95,s*(1+t*.45)));
        // Parallel taxiway lamps and touchdown strips widen the perceived depth.
        if(i%3===0){for(const side of [-1,1]){const [tx,ty,ts]=project(side*28,z);ctx.fillStyle="#5d9aca";ctx.globalAlpha=runwayAlpha*.38;ctx.beginPath();ctx.arc(tx,ty,Math.min(2.5,ts*.15),0,Math.PI*2);ctx.fill();}}
        if(i%9===0){ctx.globalAlpha=runwayAlpha*.3;ctx.fillStyle="#d9e1e6";for(const side of [-1,1])for(let n=2;n<7;n++){const [mx,my,ms]=project(side*n*.9,z);ctx.fillRect(mx,my,Math.max(.8,ms*.32),Math.min(90,ms*3));}}
      }
      ctx.restore();
    }
    // Camera-space cloud volumes grow past the lens rather than sliding as a backdrop.
    const cloudOpacity=ease(2.7,4.2,t)*(1-ease(5.2,6.7,t));
    if(cloudOpacity>.001){for(let i=18;i>=0;i--){const depth=((i/19+(t-3)*.17)%1+1)%1;const zoom=1/(.13+depth);const side=random(i+42)*2-1;const x=cx+side*width*.27*zoom;const y=height*.48+(random(i+912)-.45)*height*.18*zoom;const size=width*.22*zoom;ctx.globalAlpha=cloudOpacity*.8*(1-ease(.82,1,1-depth));ctx.drawImage(clouds[i%4],x-size*.5,y-size*.25,size,size*.5);}ctx.globalAlpha=1;}
    // A long-exposure light thread climbs with the camera, into the geographic study.
    const thread=ease(3.1,4.2,t)*(1-ease(7.2,8.4,t));
    if(thread>.001){ctx.save();ctx.globalAlpha=thread;ctx.strokeStyle="#e9d3a1";ctx.lineWidth=1;ctx.shadowColor="#e7be7c";ctx.shadowBlur=9;ctx.beginPath();ctx.moveTo(width*.18,height*1.08);ctx.bezierCurveTo(width*.77,height*.65,width*.13,height*.16,width*.62,height*.37);ctx.stroke();ctx.shadowBlur=0;ctx.globalAlpha=thread*.2;ctx.translate(5,7);ctx.stroke();ctx.restore();}
    if(atlas>.001){
      const scale=Math.min(width*(width<700?.72:.34),height*.5)/102;
      ctx.save();ctx.globalAlpha=atlas*(1-signature*.85);ctx.translate(cx,height*(.53-signature*.04));ctx.rotate((1-atlas)*-.22);ctx.transform(scale,scale*(1-atlas)*.12,0,scale*(.65+atlas*.35),-52*scale,-51*scale);
      ctx.shadowColor="#9ab4c9";ctx.shadowBlur=18;ctx.strokeStyle="#b9cad7";ctx.lineWidth=.45;ctx.stroke(outline);ctx.shadowBlur=0;
      const foil=ctx.createLinearGradient(10,0,95,100);foil.addColorStop(0,"#91a4b324");foil.addColorStop(.45,"#0e203baa");foil.addColorStop(.7,"#7698b166");foil.addColorStop(1,"#10253c44");ctx.fillStyle=foil;ctx.fill(outline);
      ctx.save();ctx.clip(outline);ctx.lineWidth=.13;ctx.strokeStyle="#8dafcc55";
      for(let i=-10;i<140;i+=3){ctx.beginPath();ctx.moveTo(0,i);ctx.lineTo(104,i-25);ctx.stroke();}
      const scan=(t-5.5)*42;const sg=ctx.createLinearGradient(0,scan-14,0,scan+14);sg.addColorStop(0,"#d8e7f000");sg.addColorStop(.5,"#d8e7f03b");sg.addColorStop(1,"#d8e7f000");ctx.fillStyle=sg;ctx.fillRect(0,scan-14,104,28);ctx.restore();
      // Only configured API routes are used, with unavailable connections kept dashed.
      const routes=getRoutes();ctx.lineWidth=.35;
      for(const route of routes){const a=airportPosition(route.origin,route.origin_xy),b=airportPosition(route.destination,route.destination_xy);ctx.strokeStyle=route.available?"#efc58dc9":"#b7c3d350";ctx.setLineDash(route.available?[]:[1,1]);ctx.beginPath();ctx.moveTo(...a);ctx.quadraticCurveTo((a[0]+b[0])/2+7,(a[1]+b[1])/2-8,...b);ctx.stroke();ctx.setLineDash([]);
        for(const p of [a,b]){ctx.fillStyle=route.available?"#fff3d3":"#718397";ctx.beginPath();ctx.arc(p[0],p[1],.55,0,Math.PI*2);ctx.fill();}}
      ctx.restore();
      // Orbital measuring rings frame the reference silhouette without cropping it.
      ctx.save();ctx.globalAlpha=atlas*(1-signature);ctx.translate(cx,height*.53);ctx.strokeStyle="#779ab138";ctx.lineWidth=.7;
      for(const r of [1,1.18,1.32]){ctx.beginPath();ctx.ellipse(0,0,scale*57*r,scale*47*r,-.2+t*.025,0,Math.PI*2);ctx.stroke();}
      for(let i=0;i<60;i++){const a=i*Math.PI/30;ctx.beginPath();ctx.moveTo(Math.cos(a)*scale*76,Math.sin(a)*scale*62);ctx.lineTo(Math.cos(a)*scale*(i%5===0?79:77),Math.sin(a)*scale*(i%5===0?65:63));ctx.stroke();}ctx.restore();
    }
    // Optical veil and subtle vignette: no screen flash or strobing.
    // Twelve machined iris blades uncover the runway; the readiness status remains real.
    const iris=ease(0,1.35,t);
    if(iris<1){
      const outer=Math.hypot(width,height),inner=outer*(.012+iris*.7),angleOffset=(1-iris)*.19;
      ctx.save();ctx.translate(cx,height*.46);ctx.rotate(angleOffset);
      for(let i=0;i<12;i++){
        const a=i/12*Math.PI*2,b=(i+1)/12*Math.PI*2;
        const edge=a+.095*(1-iris),x=Math.cos(edge)*inner,y=Math.sin(edge)*inner;
        ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(Math.cos((a+b)/2)*inner*.94,Math.sin((a+b)/2)*inner*.94,Math.cos(b+.095*(1-iris))*inner,Math.sin(b+.095*(1-iris))*inner);
        ctx.lineTo(Math.cos(b+.15)*outer,Math.sin(b+.15)*outer);ctx.lineTo(Math.cos(a-.15)*outer,Math.sin(a-.15)*outer);ctx.closePath();
        const brushed=ctx.createLinearGradient(x,y,Math.cos(a)*outer*.35,Math.sin(a)*outer*.35);
        brushed.addColorStop(0,"#172536");brushed.addColorStop(.06,"#0d1825");brushed.addColorStop(1,"#030810");ctx.fillStyle=brushed;ctx.fill();
        ctx.strokeStyle=`rgba(177,197,212,${(1-iris)*.18})`;ctx.lineWidth=.65;ctx.stroke();
      }
      ctx.strokeStyle=`rgba(237,205,159,${(1-iris)*.36})`;ctx.lineWidth=.8;ctx.beginPath();ctx.arc(0,0,inner*1.035,0,Math.PI*2);ctx.stroke();
      ctx.restore();
    }
    const veil=ease(3.3,4.15,t)*(1-ease(4.15,4.9,t));ctx.fillStyle=`rgba(181,202,218,${veil*.055})`;ctx.fillRect(0,0,width,height);
    const vignette=ctx.createRadialGradient(cx,height*.46,height*.14,cx,height*.5,Math.max(width,height)*.72);vignette.addColorStop(0,"#01050b00");vignette.addColorStop(1,"#01050be6");ctx.fillStyle=vignette;ctx.fillRect(0,0,width,height);
    const handoff=getHandoff(),blend=ease(8.45,9.4,t);
    if(handoff&&blend>0){
      const r=handoff.rect;
      ctx.fillStyle=`rgba(8,13,24,${blend})`;ctx.fillRect(0,0,width,height);
      ctx.globalAlpha=blend;
      const x=cx+(r.left+r.width/2-cx)*blend,y=height*.5+(r.top+r.height/2-height*.5)*blend;
      const scale=.86+.14*blend;
      ctx.drawImage(handoff.image,x-r.width*scale/2,y-r.height*scale/2,r.width*scale,r.height*scale);ctx.globalAlpha=1;
      canvas.dataset.handoff="workspace";
    }
    canvas.dataset.cinemaTime=t.toFixed(3);canvas.dataset.cinemaStage=cinemaStage(t);canvas.dataset.cinemaFrame=String(++frame);onFrame(t);
  }
  function tick(now:number) {
    if(disposed)return;
    if(!paused&&motion&&!document.hidden) {
      if(last)time=Math.min(CINEMA_DURATION,time+Math.min((now-last)/1000,.1));
      const elapsed=now-lastDraw;
      // Retain the fractional interval on high-refresh displays; always commit the ending.
      if(elapsed>=FRAME_INTERVAL-.25||time>=CINEMA_DURATION) {
        draw(time);lastDraw=now-(elapsed>=FRAME_INTERVAL?elapsed%FRAME_INTERVAL:0);
      }
    }
    last=now;
    if(time<CINEMA_DURATION&&!paused&&motion&&!document.hidden)raf=requestAnimationFrame(tick);else raf=0;
  }
  let raf=0;
  const wake=()=>{last=0;if(!raf&&!disposed&&motion&&!paused&&!document.hidden&&time<CINEMA_DURATION)raf=requestAnimationFrame(tick);};
  const resize=()=>{if(disposed)return;const rect=canvas.getBoundingClientRect();width=Math.max(1,rect.width);height=Math.max(1,rect.height);ratio=Math.min(devicePixelRatio,1.5);canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);draw(motion?time:7);};
  const visibility=()=>{if(document.hidden){cancelAnimationFrame(raf);raf=0;last=0;}else wake();};
  resize();const observer=new ResizeObserver(resize);observer.observe(canvas);document.addEventListener("visibilitychange",visibility);wake();
  return {
    pause(value:boolean){paused=value;cancelAnimationFrame(raf);raf=0;last=0;if(value)draw(motion?time:7);wake();},
    motion(value:boolean){motion=value;cancelAnimationFrame(raf);raf=0;last=0;if(!value)draw(7);else wake();},
    dispose(){disposed=true;cancelAnimationFrame(raf);observer.disconnect();document.removeEventListener("visibilitychange",visibility);canvas.width=canvas.height=1;clouds.forEach(c=>{c.width=c.height=1;});sprite.width=sprite.height=haze.width=haze.height=1;},
  };
}
