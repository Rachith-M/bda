import { useEffect, useRef } from "react";
import { useMotionEnabled } from "./motion";

type Point = { x:number; y:number; z:number; wx:number; wy:number };
/** Projected optical bands and airflow threads. Decorative, never research data. */
export default function LightStudy({ tone="silver", variant="knot" }: {tone?:"silver"|"amber";variant?:"knot"|"lens"|"stream"}) {
  const ref=useRef<HTMLCanvasElement>(null),clock=useRef(0),pose=useRef({x:0,y:0}),enabled=useMotionEnabled();
  useEffect(()=>{
    const canvas=ref.current,ctx=canvas?.getContext("2d");if(!canvas||!ctx)return;
    let frame=0,time=clock.current,last=0,visible=false,width=0,height=0,drawn=Number(canvas.dataset.studyFrame||0);
    const strands=16,samples=96,parent=variant==="stream"?canvas.closest<HTMLElement>(".cinematic-heading")||canvas.parentElement:canvas.parentElement;
    let targetX=pose.current.x,targetY=pose.current.y;
    const palette=Array.from({length:32},(_,i)=>{
      const light=i/31;
      return tone==="amber"?`rgb(${Math.round(40+215*light)},${Math.round(31+206*light)},${Math.round(22+188*light)})`:`rgb(${Math.round(30+210*light)},${Math.round(42+205*light)},${Math.round(64+185*light)})`;
    });
    let phase=0,cy=1,sy=0,cx=1,sx=0;
    const project=(u:number,v:number):Point=>{
      const twist=u*2+phase;
      const radius=variant==="knot"?1.8+.12*Math.cos(u*2):1.9+.1*Math.cos(u*3);
      let x=radius*Math.cos(u)+Math.cos(twist)*v*.3;
      let y=radius*Math.sin(u)+Math.sin(twist)*v*.3;
      let z=variant==="knot"?.28*Math.sin(u*2)+v*.3:.18*Math.sin(u*3)+v*.45;
      if(variant==="stream"){x=(u/Math.PI-1)*3.6;y=Math.sin(u*.9+phase+v*1.4)*.6+v*.4;z=Math.cos(u*1.2+phase+v)*.4;}
      const rotated=x*cy+z*sy;z=-x*sy+z*cy;x=rotated;
      const vertical=y*cx-z*sx;z=y*sx+z*cx;y=vertical;
      const scale=Math.min(width/(variant==="stream"?7.8:5.8),height/(variant==="stream"?2.3:3.6))*(5/(5-z*.24));
      return{x:width/2+x*scale,y:height/2+y*scale,z,wx:x,wy:y};
    };
    const draw=()=>{
      if(width<2||height<2)return;
      ctx.clearRect(0,0,width,height);
      phase=time*.055;
      const yaw=variant==="stream"?.12+pose.current.x*.2:phase+.4+pose.current.x*.3;
      cy=Math.cos(yaw);sy=Math.sin(yaw);cx=Math.cos(.85+pose.current.y*.18);sx=Math.sin(.85+pose.current.y*.18);
      // Adjacent faces share their projected vertices and one rotation basis.
      // Preserve the full tessellation while avoiding duplicate trigonometry.
      const grid=Array.from({length:strands+1},(_,strand)=>Array.from({length:samples+1},(_,i)=>project(i/samples*Math.PI*2,strand/strands*2-1)));
      const faces:Array<{a:Point;b:Point;c:Point;d:Point;light:number;edge:boolean;flow:number}>=[];
      for(let strand=0;strand<strands;strand++){
        let a=grid[strand][0],d=grid[strand+1][0];
        for(let i=1;i<=samples;i++){
          const u=i/samples*Math.PI*2,b=grid[strand][i],c=grid[strand+1][i];
          const tx=b.wx-a.wx,ty=b.wy-a.wy,tz=b.z-a.z,sx=d.wx-a.wx,sy=d.wy-a.wy,sz=d.z-a.z;
          let nx=ty*sz-tz*sy,ny=tz*sx-tx*sz,nz=tx*sy-ty*sx;const length=Math.hypot(nx,ny,nz)||1;nx/=length;ny/=length;nz/=length;
          const diffuse=Math.abs(nx*-.35+ny*-.55+nz*.75),specular=Math.pow(Math.abs(nx*-.15+ny*-.35+nz*.92),18.);
          const light=Math.max(0,Math.min(31,Math.round((.14+diffuse*.42+specular*.44)*31)));
          const flow=Math.pow(.5+.5*Math.cos(u-time*.22),24.);
          faces.push({a,b,c,d,light,edge:strand===0||strand===strands-1,flow});a=b;d=c;
        }
      }
      faces.sort((a,b)=>(a.a.z+a.b.z+a.c.z+a.d.z)-(b.a.z+b.b.z+b.c.z+b.d.z));
      ctx.lineWidth=.45;ctx.lineJoin="round";
      for(const {a,b,c,d,light,edge,flow} of faces){
        if(variant==="stream"){ctx.lineWidth=.7;ctx.strokeStyle=flow>.65?"#e8c495":palette[Math.min(31,light+6)];ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();}
        // The filled surface carries the material. Stroking every internal face
        // adds a dense grid and expensive Canvas raster work; contour light below
        // retains the useful edge detail without changing the tessellation.
        else{ctx.fillStyle=palette[light];ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.lineTo(c.x,c.y);ctx.lineTo(d.x,d.y);ctx.closePath();ctx.fill();}
        if(edge&&variant!=="stream"&&flow>.35){ctx.lineWidth=.8;ctx.strokeStyle=`rgba(239,197,141,${flow*.75})`;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();}
      }
      canvas.dataset.studyFrame=String(++drawn);
    };
    const tick=(now:number)=>{
      frame=0;if(!visible||document.hidden||!enabled)return;
      if(now-last>=1000/30){const dt=Math.min(.05,(now-last)/1000||.033);time+=dt;clock.current=time;last=now;const damping=1-Math.exp(-dt*7);pose.current.x+=(targetX-pose.current.x)*damping;pose.current.y+=(targetY-pose.current.y)*damping;draw();}
      frame=requestAnimationFrame(tick);
    };
    const wake=()=>{if(visible&&!document.hidden&&enabled&&!frame){last=performance.now();frame=requestAnimationFrame(tick);}};
    const resize=new ResizeObserver(()=>{
      const box=canvas.getBoundingClientRect();width=box.width;height=box.height;
      const ratio=Math.min(devicePixelRatio,1.25);canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);ctx.setTransform(ratio,0,0,ratio,0,0);draw();wake();
    });resize.observe(canvas);
    // A clipped sliver retains its last picture; animate once the study can
    // actually be read. This avoids competing with the main scene at the fold.
    const observer=new IntersectionObserver(([entry])=>{visible=entry.intersectionRatio>=.35;if(entry.isIntersecting)draw();if(visible)wake();else{cancelAnimationFrame(frame);frame=0;}},{threshold:[0,.35]});observer.observe(canvas);
    const visibility=()=>{if(document.hidden){cancelAnimationFrame(frame);frame=0;}else wake();};document.addEventListener("visibilitychange",visibility);
    const pointer=(event:PointerEvent)=>{if(!enabled||event.pointerType==="touch"||!parent)return;const rect=parent.getBoundingClientRect();targetX=(event.clientX-rect.left)/rect.width-.5;targetY=(event.clientY-rect.top)/rect.height-.5;};
    const leave=()=>{targetX=0;targetY=0;};if(enabled){parent?.addEventListener("pointermove",pointer,{passive:true});parent?.addEventListener("pointerleave",leave);}
    return()=>{cancelAnimationFrame(frame);observer.disconnect();resize.disconnect();document.removeEventListener("visibilitychange",visibility);parent?.removeEventListener("pointermove",pointer);parent?.removeEventListener("pointerleave",leave);};
  },[enabled,tone,variant]);
  return <canvas className={`light-study light-study-${tone}`} ref={ref} aria-hidden="true"/>;
}
