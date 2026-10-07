import { useEffect, useRef } from "react";
import { useMotionEnabled } from "./motion";

export type FlightVisualMode = "airflow" | "signal" | "archive" | "radar" | "process";
type Point = [number, number, number];
const TAU = Math.PI * 2;

/** Procedural motion sculpture. Decorative geometry never represents observations. */
export default function FlightVisual({ mode = "airflow", className = "" }: { mode?: FlightVisualMode; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const pose = useRef({clock:0,x:0,y:0,progress:0});
  const enabled = useMotionEnabled();
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const canvas = element;
    const context = canvas.getContext("2d", { alpha: true });
    if (!context) return;
    const ctx = context;
    let width = 1, height = 1, ratio = 1, raf = 0, last = 0, clock = pose.current.clock, visible = false;
    let pointerX = pose.current.x, pointerY = pose.current.y, targetX = pointerX, targetY = pointerY, progress = pose.current.progress;
    const parent = canvas.parentElement!;
    const amber = mode === "archive", green = mode === "radar";
    const ink = amber ? "237,191,132" : green ? "154,220,192" : "168,205,255";
    let cosYaw=1,sinYaw=0,cosPitch=1,sinPitch=0,scale=1;
    const project = ([x,y,z]: Point): [number, number, number] => {
      const xx = x * cosYaw + z * sinYaw, zz = -x * sinYaw + z * cosYaw;
      const yy = y * cosPitch - zz * sinPitch, depth = y * sinPitch + zz * cosPitch;
      const perspective = 4.4 / (4.4 + depth);
      return [width * .5 + xx * scale * perspective, height * .5 + yy * scale * perspective, perspective];
    };
    function line(points: Point[], opacity: number, weight = .7) {
      ctx.beginPath();
      points.forEach((p,i) => { const [x,y] = project(p); if (i) ctx.lineTo(x,y); else ctx.moveTo(x,y); });
      ctx.strokeStyle = `rgba(${ink},${opacity})`; ctx.lineWidth = weight; ctx.stroke();
    }
    function geometry(t: number, ring: number): Point {
      const a = t * TAU;
      if (mode === "airflow") {
        const v = ring / 27 * TAU, ripple = .1 * Math.sin(a * 3 + clock * .65 + v * 2);
        const r = 1.1 + .28 * Math.cos(v) + ripple;
        return [Math.cos(a) * r * 1.35, .45 * Math.sin(v) + .18 * Math.sin(a * 2 + clock * .3), Math.sin(a) * r];
      }
      if (mode === "signal" || mode === "radar") {
        const lat = ring / 24 * Math.PI, r = Math.sin(lat);
        return [Math.cos(a) * r * 1.18, Math.cos(lat) * 1.18, Math.sin(a) * r * 1.18];
      }
      if (mode === "archive") {
        const r = .52 + ring * .035, bend = Math.sin(a * 3 + clock * .3) * .035;
        return [Math.cos(a) * (r + bend), Math.sin(a) * (r + bend), (ring - 15) * .025 + .12 * Math.cos(a * 2)];
      }
      const v = ring / 27 * TAU, r = .6 + .21 * Math.cos(v);
      return [Math.cos(a) * r + .55 * Math.cos(a * 2 + clock * .3), Math.sin(a) * r, .4 * Math.sin(v) + .45 * Math.sin(a * 2 + clock * .3)];
    }
    function draw(now: number) {
      raf = 0;
      const delta = last ? Math.min((now - last) / 1000, .06) : 0; last = now;
      if (enabled) clock += delta;
      const damping = enabled ? 1 - Math.exp(-delta * 5) : 1;
      pointerX += (targetX - pointerX) * damping; pointerY += (targetY - pointerY) * damping;
      const yaw=-.35+pointerX*.3+(mode==="airflow"?clock*.035:clock*.07)+progress*.2,pitch=-.5+pointerY*.2;
      cosYaw=Math.cos(yaw);sinYaw=Math.sin(yaw);cosPitch=Math.cos(pitch);sinPitch=Math.sin(pitch);
      scale=Math.min(width,height)*(mode==="airflow"?.37:.35);
      ctx.setTransform(ratio,0,0,ratio,0,0); ctx.clearRect(0,0,width,height);
      const rings = mode === "signal" || mode === "radar" ? 24 : 28;
      ctx.globalCompositeOperation = "source-over";
      for (let ring = 1; ring < rings; ring++) {
        const points = Array.from({length:97},(_,i) => geometry(i / 96,ring));
        line(points, .13 + .12 * Math.sin(ring / rings * Math.PI));
        // Travelling bright segments give the sculpture a liquid light response.
        const start = (clock * .06 + ring * .029) % 1;
        line(Array.from({length:17},(_,i) => geometry((start + i * .002) % 1,ring)), .5, 1.1);
      }
      if (mode === "signal" || mode === "radar") {
        for (let lon = 0; lon < 12; lon++) {
          const a = lon / 12 * TAU;
          line(Array.from({length:49},(_,i) => {const lat=i/48*Math.PI;return [Math.cos(a)*Math.sin(lat)*1.18,Math.cos(lat)*1.18,Math.sin(a)*Math.sin(lat)*1.18] as Point;}),.15);
        }
      }
      // Point cloud follows the same mathematical surface, never random each frame.
      for (let i = 0; i < 96; i++) {
        const t = (i * .6180339 + clock * .018) % 1, ring = 1 + i % (rings - 1);
        const [x,y,depth] = project(geometry(t,ring));
        ctx.beginPath(); ctx.arc(x,y,Math.max(.65,depth * (i % 7 === 0 ? 2.1 : 1)),0,TAU);
        ctx.fillStyle = `rgba(${ink},${i % 7 === 0 ? .9 : .35})`; ctx.fill();
      }
      canvas.dataset.visualFrame = String(Number(canvas.dataset.visualFrame || 0) + 1);
      if (enabled && visible && !document.hidden) raf = requestAnimationFrame(draw);
    }
    function wake() { if (!raf && visible && !document.hidden) { last=0;raf=requestAnimationFrame(draw); } }
    function size() {
      const rect=canvas.getBoundingClientRect();width=rect.width;height=rect.height;
      ratio=Math.min(devicePixelRatio,1.5);canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);wake();
    }
    function move(e: PointerEvent) {
      if (!enabled || e.pointerType === "touch") return;
      const rect=parent.getBoundingClientRect();targetX=(e.clientX-rect.left)/rect.width-.5;targetY=(e.clientY-rect.top)/rect.height-.5;wake();
    }
    function leave() {targetX=0;targetY=0;wake();}
    function scroll() { if (!enabled) return;progress=Math.max(-1,Math.min(1,-canvas.getBoundingClientRect().top/innerHeight)); }
    function visibility() {if(document.hidden){cancelAnimationFrame(raf);raf=0;}else wake();}
    const intersection=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;if(visible)wake();else{cancelAnimationFrame(raf);raf=0;}},{rootMargin:"30px"});intersection.observe(canvas);
    const resize=new ResizeObserver(size);resize.observe(canvas);size();
    parent.addEventListener("pointermove",move,{passive:true});parent.addEventListener("pointerleave",leave);
    window.addEventListener("scroll",scroll,{passive:true});document.addEventListener("visibilitychange",visibility);
    return () => {pose.current={clock,x:pointerX,y:pointerY,progress};cancelAnimationFrame(raf);intersection.disconnect();resize.disconnect();parent.removeEventListener("pointermove",move);parent.removeEventListener("pointerleave",leave);window.removeEventListener("scroll",scroll);document.removeEventListener("visibilitychange",visibility);};
  }, [mode, enabled]);
  return <canvas ref={ref} className={`flight-visual flight-visual-${mode} ${className}`} aria-hidden="true"/>;
}
