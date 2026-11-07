import { useEffect, useRef, useState } from "react";
import type { AtlasController } from "./AtlasRenderer";
import type { DashboardData, RouteRow } from "./types";
import type { WorldChapter, SpatialPoint } from "./SpatialWorld";
import RouteMap from "./RouteMap";
import FlightVisual from "./FlightVisual";
import Icon from "./Icon";
import { money, number, dateLabel } from "./lib";
import "./atlas.css";
import "./spatial.css";
import "./departure.css";
import { useMotionEnabled } from "./motion";
import { INDIA_PATH, INDIA_VIEWBOX, airportPosition } from "./atlasGeometry";

function preference(key: string) { try { return sessionStorage.getItem(`aerostat-atlas-${key}`); } catch { return null; } }
function remember(key: string, value: string) { try { sessionStorage.setItem(`aerostat-atlas-${key}`, value); } catch { /* Storage is optional. */ } }
const chapters = {
  overview: ["INDIA / AIRFARE OBSERVATORY", "Airfare,", "in perspective.", "A measured view of the routes behind the daily signal."],
  routes: ["CONNECTIONS / IN MOTION", "Distance becomes", "a connection.", "Follow a route. Inspect the fares that give it context."],
  history: ["THE ARCHIVE / MOSPI", "Move through", "the years.", "Published monthly airfare CPI, with a perspective across time."],
  quality: ["THE OBSERVATORY / COVERAGE", "Every signal", "has a source.", "Each node represents a configured route in this scope. Coverage stays visible."],
  method: ["THE COMPARABILITY ENGINE", "An observation.", "A measured signal.", "Follow the journey from a source quote to a comparable index."],
} as const;
const phases = ["Atlas", "Connections", "Depth"];
type Props = { externalHighlight?:string|null; routes: RouteRow[]; selected: string; onSelect: (route: string) => void; pending?: boolean; chapter?: WorldChapter; data?: DashboardData | null; history?: SpatialPoint[]; historyDate?:string|null; onSettled?: () => void; covered?: boolean; observation?: DashboardData["trend"][number] | null; coverageFocus?:"all"|"available"|"unavailable"; methodStep?:number; onMethodStep?:(step:number)=>void };

export default function AtlasExperience({ externalHighlight=null, routes, selected, onSelect, pending = false, chapter = "overview", data = null, history = [], historyDate=null, onSettled, covered = false, observation=null, methodStep=-1, onMethodStep, coverageFocus="all" }: Props) {
  const host = useRef<HTMLDivElement>(null), labels = useRef<HTMLDivElement>(null);
  const section = useRef<HTMLElement>(null);
  const routeFocus = useRef<{ code: string; element: Element } | null>(null);
  const controller = useRef<AtlasController | null>(null);
  const siteMotion = useMotionEnabled();
  const current = useRef({ routes, selected, onSelect, chapter, data, history });
  current.current = { routes, selected, onSelect, chapter, data, history };
  const [mode, updateMode] = useState<"3d" | "2d">(() => preference("mode") === "2d" ? "2d" : "3d");
  const setMode = (value: "3d" | "2d") => { if(value==="2d")controller.current?.skipOpening();remember("mode", value); updateMode(value); };
  const [ready, setReady] = useState(false), [failed, setFailed] = useState(false);
  useEffect(() => { if (mode === "2d" || ready || failed) onSettled?.(); }, [mode, ready, failed, onSettled]);
  const [reduced, setReduced] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [paused, setPaused] = useState(() => reduced || preference("paused") === "true"), [expanded, setExpanded] = useState(false);
  useEffect(() => { if(ready)controller.current?.pause(paused || covered); }, [ready, paused, covered]);
  const [phase, setPhase] = useState(0), [hovered, setHovered] = useState<string | null>(null);
  const [globalPerspective,setGlobalPerspective]=useState(false);
  const [portraitRoute,setPortraitRoute]=useState<string|null>(null);
  const [archiveApproach,setArchiveApproach]=useState(false);
  useEffect(()=>{controller.current?.approachHistory(archiveApproach);},[archiveApproach,ready]);
  useEffect(()=>{if(!historyDate||!history.some(p=>p.date===historyDate))setArchiveApproach(false);},[historyDate,history]);
  useEffect(()=>{controller.current?.inspectRoute(portraitRoute);},[portraitRoute,ready]);
  useEffect(()=>{if(portraitRoute&&!routes.some(route=>route.route===portraitRoute))setPortraitRoute(null);},[routes,portraitRoute]);
  useEffect(()=>{setPortraitRoute(null);setArchiveApproach(false);},[chapter,mode]);
  useEffect(()=>{if(ready){controller.current?.globe(globalPerspective);}},[globalPerspective,ready]);
  useEffect(()=>{controller.current?.inspectCoverage(coverageFocus);},[coverageFocus,ready]);
  useEffect(()=>{controller.current?.inspectStep(methodStep);},[methodStep,ready]);
  const [opening, setOpening] = useState(false);
  const skipButton = useRef<HTMLButtonElement>(null), resetButton = useRef<HTMLButtonElement>(null);
  useEffect(()=>{controller.current?.hover(externalHighlight || hovered);},[externalHighlight,hovered,ready]);
  const preview = routes.find(route => route.route === portraitRoute) || routes.find(route => route.route === (externalHighlight || hovered)) || routes.find(route => route.route === selected) || routes[0];
  const previewIndex=preview?routes.indexOf(preview):-1;
  const cyclePortrait=(direction:number)=>{if(routes.length)setPortraitRoute(routes[(previewIndex+direction+routes.length)%routes.length].route);};
  const inspector = useRef<HTMLDivElement>(null);
  const airports = [...new Set(routes.flatMap(route => [route.origin, route.destination]))];
  const requestSelect = (route: string) => {
    const active = document.activeElement, code = active?.getAttribute("data-route");
    if (active && code && (code === route || route === "ALL")) routeFocus.current = { code, element: active };
    current.current.onSelect(route);
  };
  useEffect(() => {
    const pendingFocus = routeFocus.current;
    if (!pendingFocus || !routes.length) return;
    if (document.activeElement === document.body || document.activeElement === pendingFocus.element) section.current?.querySelector<HTMLElement>(`[data-route="${pendingFocus.code}"]`)?.focus({ preventScroll: true });
    routeFocus.current = null;
  }, [routes]);
  useEffect(() => {
    const query = matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => { setReduced(query.matches); if (query.matches) { setPaused(true); controller.current?.pause(true); } };
    query.addEventListener("change", change); return () => query.removeEventListener("change", change);
  }, []);
  useEffect(() => {
    if (mode !== "3d") return;
    let disposed = false;
    setReady(false); setExpanded(false);setOpening(false);
    import("./AtlasRenderer").then(({ createAtlas }) => {
      if (disposed || !host.current || !labels.current) return;
      controller.current = createAtlas(host.current, labels.current, {
        routes: current.current.routes, selected: current.current.selected, paused:paused || covered, chapter: current.current.chapter, data: current.current.data, history: current.current.history,
        onHover: setHovered, onSelect: requestSelect,
        onReady: () => { if (!disposed) setReady(true); },
        onFailure: () => { if (!disposed) { setFailed(true); setMode("2d"); } },
        opening:false,
        onOpeningChange:(active)=>{if(disposed)return;if(!active&&document.activeElement===skipButton.current)resetButton.current?.focus({preventScroll:true});setOpening(active);},
      });
    }).catch(() => { if (!disposed) { setFailed(true); setMode("2d"); } });
    return () => { disposed = true; controller.current?.dispose(); controller.current = null; };
    // Viewing-mode changes replace the renderer. Navigation reuses the GPU world.
  }, [mode]);
  useEffect(() => { controller.current?.update(routes, selected); setHovered(null); }, [routes, selected]);
  useEffect(() => { controller.current?.chapter(chapter); setPhase(0); setExpanded(false); controller.current?.journey(0); }, [chapter]);
  useEffect(() => { controller.current?.data(data); }, [data]);
  useEffect(() => { controller.current?.history(history); }, [history]);
  useEffect(() => { controller.current?.inspectHistory(historyDate); }, [historyDate,ready]);
  useEffect(()=>{
    if(!ready||!siteMotion||paused||reduced)return;
    const elements=section.current?.querySelectorAll(".atlas-editorial>.eyebrow,.atlas-editorial>h2,.atlas-editorial>p")||[];
    const animations=Array.from(elements).map((element,i)=>element.animate([
      {opacity:.6,transform:"translate3d(0,16px,0)"},{opacity:1,transform:"translate3d(0,0,0)"},
    ],{duration:650,delay:i*70,easing:"cubic-bezier(.22,1,.36,1)",fill:"backwards"}));
    return()=>animations.forEach(animation=>animation.cancel());
  },[chapter,ready,siteMotion,paused,reduced]);
  useEffect(()=>{
    if(!ready||!siteMotion||paused||reduced||!inspector.current)return;
    const animation=inspector.current.animate([
      {opacity:.65,transform:"translate3d(12px,0,0)"},{opacity:1,transform:"translate3d(0,0,0)"},
    ],{duration:460,easing:"cubic-bezier(.22,1,.36,1)"});
    return()=>animation.cancel();
  },[preview?.route,chapter,ready,siteMotion,paused,reduced]);
  function selectPhase(index: number) {
    setPhase(index); setExpanded(index === 2);
    controller.current?.journey(index / 2); controller.current?.explode(index === 2);
  }
  const hover = (route: string | null) => { setHovered(route); controller.current?.hover(route); };
  const togglePause = () => { const next = !paused; remember("paused", String(next)); setPaused(next); controller.current?.pause(next); };
  const replay = () => { setPortraitRoute(null);setArchiveApproach(false);setGlobalPerspective(false); remember("paused", "false"); setPaused(false); setExpanded(false);setPhase(0); controller.current?.pause(false); controller.current?.replay(); };
  const copy = chapters[chapter];
  const network = chapter === "overview" || chapter === "routes";
  return <section ref={section} className={`atlas-experience spatial-experience spatial-${chapter}`} aria-label={chapter === "overview" ? "Interactive domestic route network" : `${chapter} spatial introduction`} data-ready={ready} data-phase={phase} data-opening={opening} data-paused={paused || reduced || !siteMotion} data-portrait={!!portraitRoute} data-perspective={globalPerspective?"globe":"domestic"} aria-busy={pending} onKeyDown={e=>{if(e.key==="Escape"&&portraitRoute){setPortraitRoute(null);e.stopPropagation();}}}>
    {mode === "3d" ? <div className="atlas-travel"><div className="atlas-viewport network-panel">
      <div className="atlas-host" ref={host}/>
      <svg className="atlas-loading-schematic" viewBox={INDIA_VIEWBOX} aria-hidden="true"><path d={INDIA_PATH} fill="var(--surface-raised)" stroke="var(--accent-border)" strokeWidth=".5"/>{routes.map(route => { const a = airportPosition(route.origin, route.origin_xy), b = airportPosition(route.destination, route.destination_xy); return <path key={route.route} d={`M${a.join(" ")} Q${(a[0] + b[0]) / 2 + 6} ${(a[1] + b[1]) / 2 - 8} ${b.join(" ")}`} fill="none" stroke="var(--accent)" strokeWidth=".6" opacity={route.available ? .75 : .3}/>; })}</svg>
      <div className="atlas-airports" ref={labels} aria-hidden="true">
        {airports.map(code => <span key={code} data-airport={code}>{code}</span>)}
        {chapter === "method" && ["observe", "standardize", "match", "measure"].map((key, i) => <span className="spatial-label" data-spatial-label={key} key={key}>{String(i + 1).padStart(2, "0")} / {key.toUpperCase()}</span>)}
        {chapter === "history" && [...new Set(history.map(p => p.date.slice(0, 4)))].map(year => <span className="spatial-label" data-spatial-label={year} key={year}>{year}</span>)}
      </div>
      <div className="atlas-editorial" key={chapter}><span className="eyebrow">{copy[0]}</span><h2>{copy[1]} <span>{copy[2]}</span></h2><p>{copy[3]}</p>
        {chapter === "overview" && <div className="atlas-index"><span>RESEARCH PRICE INDEX / T+{data?.horizon ?? "\u2014"}</span><strong>{number(observation?.index ?? data?.summary.index ?? null)}</strong><p>{observation ? `Observed ${dateLabel(observation.date)} / ${observation.coverage}/${observation.total_routes} matched` : data?.summary.change_points == null ? "Reference observation" : `${data.summary.change_points > 0 ? "+" : ""}${number(data.summary.change_points)} points`}<span>{data ? `${dateLabel(data.reference_date)} = 100` : "Loading the selected scope"}</span></p></div>}
        {chapter === "routes" && <div className="atlas-count"><strong>{routes.length ? String(routes.filter(route => route.available).length).padStart(2, "0") : "\u2014"}</strong><span>routes with<br/>observed fares</span></div>}
        {chapter === "history" && <div className="atlas-count"><strong>{history.length || "\u2014"}</strong><span>published months<br/>in the selected range</span></div>}
        {chapter === "quality" && <div className="atlas-count"><strong>{data?.summary.coverage ?? "\u2014"}<small> / {data?.summary.total_routes ?? "\u2014"}</small></strong><span>matched route<br/>coverage</span></div>}
      </div>
      {network&&<div className="network-perspective" role="group" aria-label="Network perspective"><button aria-pressed={!globalPerspective} onClick={()=>setGlobalPerspective(false)}>India atlas</button><button aria-label="Globe, international coverage planned" aria-pressed={globalPerspective} onClick={()=>setGlobalPerspective(true)}><Icon name="globe" size={14}/>Globe<span>International planned</span></button></div>}
      {chapter==="method"&&<div className="method-inspection-tabs" role="group" aria-label="Inspect pipeline stage">{["Observe","Standardize","Match","Measure"].map((step,i)=><button key={step} aria-pressed={methodStep===i} onClick={()=>onMethodStep?.(methodStep===i?-1:i)}><span>0{i+1}</span>{step}</button>)}</div>}
      {chapter==="history"&&history.some(p=>p.date===historyDate)&&<div className="archive-reading"><span>PUBLISHED MONTH / 2012 = 100</span><strong>{number(history.find(p=>p.date===historyDate)?.index)}</strong><time dateTime={historyDate!}>{dateLabel(historyDate!,true)}</time><button className="optical-inspect-button" aria-pressed={archiveApproach} onClick={()=>setArchiveApproach(!archiveApproach)}>{archiveApproach?"Return to archive":"Approach this month"}<Icon name="arrow" size={14}/></button></div>}
      {chapter === "overview" && !globalPerspective && !portraitRoute && <div className="journey-navigation" role="group" aria-label="Spatial journey chapters">{phases.map((label,i)=><button key={label} aria-pressed={phase===i} onClick={()=>selectPhase(i)}><span>{String(i+1).padStart(2,"0")}</span>{label}<i/></button>)}</div>}
      {chapter !== "overview" && <div className="spatial-scene-note"><span>{chapter === "routes" ? "CONNECTIONS / INDIA" : chapter === "history" ? "TIME / PRICE / PERSPECTIVE" : chapter === "method" ? "01 SOURCE â†’ 04 SIGNAL" : "GREEN / OBSERVED Â· AMBER / UNAVAILABLE"}</span><p>{chapter === "routes" ? "Select a connection below to open its observation record." : chapter === "history" ? "The illuminated trace uses published CPI. Missing calendar months remain gaps." : chapter === "method" ? "A conceptual view of the pipeline. Explore every calculation below." : "Route nodes reflect fare availability. Matched coverage is reported separately."}</p></div>}
      <div className="atlas-scene-controls" role="group" aria-label="3D scene controls">
        <button disabled={!ready || reduced || !siteMotion} onClick={togglePause} aria-label={paused ? "Resume animation" : "Pause animation"} title={reduced || !siteMotion ? "Animation follows your site motion preference" : paused ? "Resume animation" : "Pause animation"}><Icon name={paused ? "play" : "pause"} size={16}/></button>
        <button disabled={!ready || reduced || !siteMotion} onClick={replay} aria-label="Replay scene" title="Replay scene"><Icon name="refresh" size={16}/></button>
        <button ref={resetButton} disabled={!ready} onClick={() => {setPortraitRoute(null);setArchiveApproach(false);controller.current?.resetView();}} aria-label="Reset 3D view" title="Reset view"><Icon name="globe" size={16}/></button>
        {chapter === "overview" && phase === 0 && !globalPerspective && !portraitRoute && <button disabled={!ready} className="atlas-layers" aria-label={expanded?"Reassemble layers":"Explore layers"} title={expanded?"Reassemble layers":"Explore layers"} aria-pressed={expanded} onClick={() => { setExpanded(!expanded); controller.current?.explode(!expanded); }}><Icon name="layers" size={16}/><span>{expanded ? "Reassemble" : "Explore layers"}</span></button>}
      </div>
      {opening&&<div className="departure-controls"><span aria-hidden="true">NIGHT DEPARTURE <i/> RUNWAY TO ROUTE</span><button ref={skipButton} onClick={()=>controller.current?.skipOpening()}>Skip intro<Icon name="arrow" size={14}/></button></div>}
      <div className="atlas-bottomline"><span>{reduced ? "Reduced motion enabled" : !siteMotion ? "Site animations paused" : paused ? "Animation paused" : chapter === "overview" ? "Select a perspective / Drag to orbit" : "Move your pointer to explore the scene"}</span><button onClick={() => { setGlobalPerspective(false); setMode("2d"); setHovered(null); }}>{network ? "2D map" : "Simple view"}<Icon name="arrow" size={14}/></button></div>
      {!ready && <div className="atlas-loading" role="status"><span className="atlas-loading-line"/>{network ? "Preparing the route scene..." : "Preparing the spatial scene..."}<button onClick={() => setMode("2d")}>{network ? "Use the 2D map" : "Use the simple view"}</button></div>}
      {preview && network && <div ref={inspector} className="network-route-preview atlas-connection" aria-live="polite"><small>{portraitRoute?"CONNECTION PORTRAIT":preview.route === selected ? "FOCUSED CONNECTION" : "CONNECTION PREVIEW"} / T+{data?.horizon ?? "\u2014"}</small><div className="inspection-identity" aria-hidden="true"><b>{preview.origin}</b><svg viewBox="0 0 120 30"><path d="M4 24Q60-17 116 24"/><path className={preview.available?"inspection-flow":""} d="M4 24Q60-17 116 24" pathLength="100"/><circle cx="4" cy="24" r="2"/><circle cx="116" cy="24" r="2"/></svg><b>{preview.destination}</b></div><span>{preview.origin_name}<Icon name="arrow" size={15}/>{preview.destination_name}</span><strong>{money(preview.fare)}</strong><small>{preview.available ? "Latest observed median fare" : "No fare observed"}{data&&<span className="preview-date">{dateLabel(data.latest_date)}</span>}</small><div className="portrait-action-row">{portraitRoute&&<button className="portrait-cycle" aria-label="Previous connection portrait" disabled={routes.length<2||pending} onClick={()=>cyclePortrait(-1)}><Icon name="arrow" size={14}/></button>}<button className="optical-inspect-button" disabled={!ready||pending} aria-pressed={!!portraitRoute} onClick={()=>{if(portraitRoute)setPortraitRoute(null);else{setGlobalPerspective(false);setExpanded(false);setPhase(0);setPortraitRoute(preview.route);}}}>{portraitRoute?"Return to network":"Inspect connection"}<Icon name="arrow" size={14}/></button>{portraitRoute&&<button className="portrait-cycle" aria-label="Next connection portrait" disabled={routes.length<2||pending} onClick={()=>cyclePortrait(1)}><Icon name="arrow" size={14}/></button>}</div></div>}
    </div></div> : <div className="atlas-fallback"><div className="atlas-fallback-toolbar"><span role="status">{failed ? network ? "3D is unavailable on this device. The route map is ready below." : "3D is unavailable on this device. A simplified view is ready below." : network ? "Domestic route network / 2D view" : "Spatial introduction / simplified view"}</span><button onClick={() => { setFailed(false); setMode("3d"); }}>{failed ? "Retry 3D" : "Explore in 3D"}<Icon name="arrow" size={14}/></button></div>{network ? <RouteMap routes={routes} selected={selected} onSelect={requestSelect}/> : <div className="spatial-static"><FlightVisual mode={chapter === "history" ? "archive" : chapter === "quality" ? "radar" : "process"}/><h2>{copy[1]} {copy[2]}</h2><p>{copy[3]}</p></div>}</div>}
    {mode === "3d" && network && <div className="atlas-route-bar" role="group" aria-label="Select a route from the 3D network">{!routes.length && <span className="atlas-route-status" role="status">{pending ? "Loading observed routes for the selected filters..." : "No route data is available for this scope."}</span>}{routes.map(route => <button key={route.route} data-route={route.route} aria-label={`Select ${route.origin_name} to ${route.destination_name}${route.available ? "" : ", no fare observed"}`} aria-pressed={selected === route.route} onMouseEnter={() => hover(route.route)} onMouseLeave={() => hover(null)} onFocus={() => hover(route.route)} onBlur={() => hover(null)} onClick={() => requestSelect(selected === route.route ? "ALL" : route.route)}><span>{route.origin}<Icon name="arrow" size={12}/>{route.destination}</span><strong>{money(route.fare)}</strong></button>)}</div>}
      {globalPerspective&&network&&<div className="global-outlook-note"><span>DOMESTIC / GLOBAL CONTEXT</span><p>{routes.length} configured connections. International collection is planned.</p></div>}
    <p className="atlas-caption">{network&&data&&data.routes.length>routes.length&&<strong>Showing {routes.length} of {data.routes.length} routes. Use the route finder for the full network; previewing a result brings it into this scene. </strong>}{globalPerspective&&network ? "Geographic globe / Natural Earth / OurAirports. Configured domestic routes only. Moving lights illustrate connections, not live aircraft. International coverage is planned." : chapter === "overview" ? "Reference-shaped India schematic. Surface motion and route highlights are illustrative, not terrain or live flight tracking. All values come from the selected observation scope." : chapter === "history" ? "Published MoSPI airfare CPI in a spatial composition. Use the chart below for exact values, dates and gaps." : "Illustrative spatial study. Research values and observation records are available below."}</p>
  </section>;
}
