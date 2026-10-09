import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useMotionEnabled } from "./motion";
import { createDepartureCinema, cinemaStage, cinemaPresentation, CINEMA_DURATION, CINEMA_EXIT_MS } from "./DepartureCinema";
import type { RouteRow } from "./types";
import Icon from "./Icon";
import "./departure-loader.css";

type Props = { dataReady: boolean; sceneReady: boolean; failed: boolean; routes: RouteRow[]; onFinish: () => void };
const stages = ["ignition", "acceleration", "ascent", "atlas", "signature"];
const captions: Record<string, [string,string]> = {
  ignition: ["BEFORE THE WORLD WAKES", "A new perspective awaits."],
  acceleration: ["LEAVE THE ORDINARY BEHIND", "Everything begins with motion."],
  ascent: ["THROUGH THE ATMOSPHERE", "Rise above the noise."],
  atlas: ["ONE NATION. COUNTLESS CONNECTIONS.", "India, in a different light."],
  signature: ["YOUR OBSERVATORY IS IN VIEW", "The price of flight. In perspective."],
};

export default function DepartureLoader({ dataReady, sceneReady, failed, routes, onFinish }: Props) {
  const motion = useMotionEnabled();
  const [leaving, setLeaving] = useState(false), [paused, setPaused] = useState(false);
  const [stage, setStage] = useState("ignition"), [complete, setComplete] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const screen = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<ReturnType<typeof createDepartureCinema> | null>(null);
  const currentStage = useRef("ignition");
  const routeRef = useRef(routes);routeRef.current=routes;
  const started = useRef(performance.now());
  const finish = useRef(onFinish);finish.current=onFinish;
  useEffect(() => {
    if (!canvas.current) return;
    try {
      engine.current=createDepartureCinema(canvas.current, time => {
        const next=cinemaStage(time);if(currentStage.current!==next){currentStage.current=next;setStage(next);}
        screen.current?.style.setProperty("--film-progress",`${Math.min(100,time/CINEMA_DURATION*100)}%`);
        const presentation=cinemaPresentation(time);
        screen.current?.style.setProperty("--caption-opacity",String(presentation.caption));
        screen.current?.style.setProperty("--signature-opacity",String(presentation.signature));
        screen.current?.style.setProperty("--signature-time",`${Math.max(0,time-7.6)*1000}ms`);
        if(time>=CINEMA_DURATION)setComplete(true);
      },()=>routeRef.current);
    } catch {setUnavailable(true);setComplete(true);}
    return ()=>{engine.current?.dispose();engine.current=null;};
  }, []);
  useEffect(()=>{engine.current?.motion(motion);},[motion]);
  useEffect(()=>{engine.current?.pause(paused);},[paused]);
  useEffect(() => {
    if (failed || (dataReady && sceneReady && (complete || !motion || unavailable))) setLeaving(true);
  }, [dataReady, sceneReady, failed, complete, motion, unavailable]);
  useEffect(() => {
    if(dataReady&&sceneReady)return;
    const limit = window.setTimeout(() => setLeaving(true), Math.max(0,22000-(performance.now()-started.current)));
    return () => window.clearTimeout(limit);
  }, [dataReady,sceneReady]);
  useEffect(() => {
    if (!leaving) return;
    const id = window.setTimeout(() => finish.current(), motion ? CINEMA_EXIT_MS : 0);
    return () => window.clearTimeout(id);
  }, [leaving, motion]);
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    screen.current?.querySelector<HTMLButtonElement>(".departure-loader-skip")?.focus({ preventScroll: true });
    return () => { document.body.style.overflow = previousOverflow; };
  }, []);
  const status = failed ? "Opening the workspace" : !dataReady ? "Connecting to observations" : !sceneReady ? "Preparing the spatial view" : "Workspace ready";
  const copy=captions[stage],index=stages.indexOf(stage);
  return <div ref={screen} className="departure-loader" style={{"--film-exit":`${CINEMA_EXIT_MS}ms`} as CSSProperties} data-stage={stage} data-leaving={leaving} data-paused={!motion || paused} data-static={!motion || unavailable} onKeyDown={e => { if (e.key === "Escape") setLeaving(true); }} aria-label="Loading Aerostat">
    <canvas ref={canvas} className="departure-cinema" aria-hidden="true"/>
    <div className="departure-loader-grain" aria-hidden="true"/>
    <div className="departure-loader-frame" aria-hidden="true"><i/><i/><i/><i/></div>
    <div className="departure-loader-top"><span>AEROSTAT<span className="departure-loader-slash">/</span>INDIA</span><span>THE DEPARTURE SEQUENCE <i/> {String(index+1).padStart(2,"0")} / 05</span></div>
    <div className="departure-cinema-caption" aria-hidden="true"><span>{copy[0]}</span><p>{copy[1]}</p></div>
    <div className="departure-loader-signature"><span className="departure-loader-kicker">A NEW PERSPECTIVE ON FLIGHT</span><h1 aria-label="Aerostat">{"aerostat/".split("").map((letter,i)=><span key={i} aria-hidden="true" style={{"--letter":i} as CSSProperties}>{letter}</span>)}</h1><p>India’s airfare observatory.</p><span className="departure-signature-rule"/></div>
    <div className="departure-loader-bottom">
      <div className="departure-loader-readiness"><p role="status"><span className="departure-loader-beacon"/>{status}</p><div aria-hidden="true"><span data-ready={dataReady}>OBSERVATIONS {dataReady?"READY":"PENDING"}</span><i/><span data-ready={sceneReady}>SPATIAL VIEW {sceneReady?"READY":"PENDING"}</span></div></div>
      <div className="departure-loader-actions"><button disabled={!motion} onClick={() => setPaused(p => !p)} aria-label={paused ? "Resume loading animation" : "Pause loading animation"}><Icon name={paused ? "play" : "pause"} size={16}/></button><button className="departure-loader-skip" onClick={() => setLeaving(true)}>Enter workspace<Icon name="arrow" size={16}/></button></div>
    </div>
    <div className="departure-film-timeline" aria-hidden="true"><div className="departure-film-track"><i/></div><div>{stages.map((s,i)=><span key={s} data-active={i===index} data-complete={i<index}><b>{String(i+1).padStart(2,"0")}</b>{s}</span>)}</div></div>
    <span className="departure-cinema-note">ILLUSTRATIVE OPENING / {paused?"PAUSED":!motion?"STATIC VIEW":`${CINEMA_DURATION.toFixed(1)} SEC`}</span>
  </div>;
}
