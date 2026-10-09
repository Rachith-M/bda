import { useEffect, useRef } from "react";
import { useMotionEnabled } from "./motion";
import { money } from "./lib";
import type { RouteRow } from "./types";
import Icon from "./Icon";
import RouteStudy from "./RouteStudy";

export function KineticTitle({ children }: {children:string}) {
  const root = useRef<HTMLHeadingElement>(null);
  const enabled = useMotionEnabled();
  useEffect(()=> {
    if (!enabled || !root.current) return;
    const animations=Array.from(root.current.querySelectorAll(".title-word")).map((el,i)=>el.animate([
      {transform:"translate3d(0,110%,0) rotate(5deg)",opacity:0},
      {transform:"translate3d(0,0,0) rotate(0)",opacity:1},
    ],{duration:1000,delay:i*90,easing:"cubic-bezier(.16,1,.3,1)",fill:"backwards"}));
    return()=>animations.forEach(a=>a.cancel());
  },[children,enabled]);
  return <h1 ref={root} aria-label={children}>{children.split(" ").map((word,i)=><span className="title-mask" key={i}><span className="title-word">{word}{i<children.split(" ").length-1?"\u00a0":""}</span></span>)}</h1>;
}

export function RoutePortals({routes,onSelect,onPreview}: {routes:RouteRow[];onSelect:(route:string,source:HTMLElement)=>void;onPreview?:(route:string|null)=>void}) {
  return <div className="route-portals" aria-label="Route connections">{routes.map((route,i)=><button key={route.route} className="route-portal" onPointerEnter={()=>onPreview?.(route.route)} onPointerLeave={()=>onPreview?.(null)} onFocus={()=>onPreview?.(route.route)} onBlur={()=>onPreview?.(null)} onClick={e=>onSelect(route.route,e.currentTarget)} style={{"--portal-phase":`${i*-.8}s`} as React.CSSProperties} aria-label={`Inspect connection ${route.origin_name} to ${route.destination_name}`}>
    <span className="portal-header"><span>CONNECTION / {String(i+1).padStart(2,"0")}</span><Icon name="up" size={16}/></span>
    <RouteStudy route={route}/>
    <span className="portal-codes">{route.origin}<span>→</span>{route.destination}</span><span className="portal-cities">{route.origin_name} / {route.destination_name}</span>
    <span className="portal-fare"><strong>{money(route.fare)}</strong><span>{route.available?"Observed median":"No fare observed"}</span></span>
  </button>)}</div>;
}

