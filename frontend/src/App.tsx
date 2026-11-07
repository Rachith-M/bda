import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Icon from "./Icon";
import Dialog from "./Dialog";
import Overview from "./Overview";
import AtlasExperience from "./AtlasExperience";
import RouteWorkspace from "./DomesticExplorer";
import { Quality, Methodology } from "./ResearchViews";
import { airlineName, dateLabel, exportIndex, getJson, sourceName, trendWindow } from "./lib";
import type { SpatialPoint } from "./SpatialWorld";
import { transition } from "./transitions";
import type { DashboardData, RouteRow } from "./types";
import { NavigationIndicator, useSiteMotion } from "./MotionSystem";
import { setMotionPaused, useMotionEnabled } from "./motion";
import { KineticTitle } from "./CinematicUI";
import LightStudy from "./LightStudy";
import DepartureLoader from "./DepartureLoader";
import { matchesRoute, sceneRoutes } from "./routeDiscovery";

const HistoricalBenchmark = lazy(() => import("./HistoricalBenchmark"));
const views = [
  { id:"overview", label:"Overview", icon:"grid", title:"The price of flight.", description:"A measured view of Indiaâ€™s domestic airfare prices." },
  { id:"routes", label:"Route explorer", icon:"route", title:"Explore the network.", description:"Find a connection, discover lower fares and compare the routes that matter." },
  { id:"history", label:"Historical benchmark", icon:"history", title:"The longer perspective.", description:"Official monthly airfare CPI, independent of the daily research index." },
  { id:"quality", label:"Data quality", icon:"shield", title:"Confidence in context.", description:"Collection outcomes, matched coverage and the limits of the sample." },
  { id:"method", label:"Methodology", icon:"book", title:"From fare to signal.", description:"How comparable observations become a transparent research index." },
] as const;
type View = typeof views[number]["id"];
type Config = { horizons:number[]; routes:Array<Pick<RouteRow,"origin"|"destination"|"origin_name"|"destination_name">> };
const knownView = (value:string): View => views.some(v=>v.id===value) ? value as View : "overview";
const params = new URLSearchParams(window.location.search);
const initialHorizon = Number(params.get("horizon") || 7);

function Loader() { return <div className="chart-loading" role="status"><span className="loading-orbit"/>Preparing your viewâ€¦</div>; }
function LoadingDashboard() { return <div className="dashboard-skeleton" role="status" aria-label="Loading dashboard"><div className="skeleton-metrics">{[0,1,2,3].map(n=><div key={n} className="skeleton"/>)}</div><div className="skeleton-panels"><div className="skeleton"/><div className="skeleton"/></div><span className="sr-only">Loading observed airfare data</span></div>; }

export default function App() {
  const [view,setView] = useState<View>(()=>knownView(window.location.hash.slice(1)));
  const shell = useRef<HTMLDivElement>(null);
  const overviewContent = useRef<HTMLDivElement>(null), overviewHeight = useRef(0);
  const motionEnabled = useMotionEnabled();
  useSiteMotion(shell, view);
  const [horizon,setHorizon] = useState([1,7,15,30,45].includes(initialHorizon)?initialHorizon:7);
  const [route,setRoute] = useState(params.get("route") || "ALL");
  const [airline,setAirline] = useState(params.get("airline") || "ALL");
  const [data,setData] = useState<DashboardData|null>(null);
  const [config,setConfig] = useState<Config|null>(null);
  const [loading,setLoading] = useState(true); const [error,setError] = useState("");
  const [booting,setBooting] = useState(view!=="routes"), [sceneReady,setSceneReady] = useState(false);
  const sceneSettled = useCallback(() => setSceneReady(true), []);
  const bootstrapFocus = useRef(false);
  const finishBootstrap = useCallback(() => {
    bootstrapFocus.current = !!document.activeElement?.closest(".departure-loader");
    setBooting(false);
  }, []);
  useEffect(() => {
    if (!booting && bootstrapFocus.current) {
      bootstrapFocus.current = false;
      document.getElementById("main-content")?.focus({ preventScroll:true });
    }
  }, [booting]);
  const [refresh,setRefresh] = useState(0); const [range,setRange] = useState<number|null>(null);
  const [mobileNav,setMobileNav] = useState(false); const [searchOpen,setSearchOpen] = useState(false); const [quickSearch,setQuickSearch] = useState("");
  const [notice,setNotice] = useState("");
  const [observationDate,setObservationDate]=useState<string|null>(null);
  const [coverageFocus,setCoverageFocus]=useState<"all"|"available"|"unavailable">("all");
  const [methodStep,setMethodStep]=useState(-1);
  const [routePreview,setRoutePreview]=useState<string|null>(null);
  useEffect(()=>setRoutePreview(null),[view,horizon,route,airline]);
  const [sceneHistory,setSceneHistory] = useState<SpatialPoint[]>([]);
  const [historyDate,setHistoryDate] = useState<string|null>(null);
  const [offline,setOffline] = useState(!navigator.onLine);
  const visibleData = data && data.route===route && data.airline===airline && data.horizon===horizon ? data : null;
  const atlasRoutes = useMemo(() => sceneRoutes(visibleData?.routes || [],routePreview||route), [visibleData,routePreview,route]);
  const currentView = views.find(v=>v.id===view)!;
  const configuredRoutes = config?.routes || data?.routes || [];
  const horizons = config?.horizons || data?.horizons.map(h=>h.horizon) || [1,7,15,30,45];
  const filteredTrend = useMemo(()=>trendWindow(visibleData?.trend || [],range),[visibleData,range]);
  const observation=filteredTrend.find(p=>p.date===observationDate) || null;
  useEffect(()=>setObservationDate(null),[horizon,route,airline,refresh,range]);
  const carriers = new Set(visibleData?.routes.flatMap(r=>r.airlines) || []);
  useEffect(() => {
    const content = overviewContent.current;
    if (!content || !visibleData || view!=="overview") return;
    const measure = () => { if (content.isConnected) overviewHeight.current=content.clientHeight; };
    measure(); const observer = new ResizeObserver(measure); observer.observe(content);
    return () => observer.disconnect();
  }, [visibleData, view]);

  useEffect(()=>{const controller=new AbortController();getJson<Config>("/api/config",controller.signal).then(c=>{if(!controller.signal.aborted)setConfig(c);}).catch(()=>{});return()=>controller.abort();},[refresh]);
  useEffect(()=>{
    const controller=new AbortController(); setLoading(true);setError("");
    const query=new URLSearchParams({horizon:String(horizon),route,airline});
    getJson<DashboardData>(`/api/dashboard?${query}`,controller.signal).then(result=>{if(!controller.signal.aborted)setData(result);}).catch(reason=>{if(!controller.signal.aborted)setError(reason.message || "We couldnâ€™t connect to the data service.");}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    const url=new URL(window.location.href);query.forEach((value,key)=>url.searchParams.set(key,value));window.history.replaceState(null,"",url);
    return()=>controller.abort();
  },[horizon,route,airline,refresh]);
  useEffect(()=>{const handler=()=>{setView(knownView(window.location.hash.slice(1)));setMobileNav(false);};window.addEventListener("hashchange",handler);return()=>window.removeEventListener("hashchange",handler);},[]);
  useEffect(()=>{document.title=`${currentView.label} Â· Aerostat`;},[currentView.label]);
  useEffect(()=>{
    const update=()=>setOffline(!navigator.onLine);
    window.addEventListener("online",update);window.addEventListener("offline",update);
    return()=>{window.removeEventListener("online",update);window.removeEventListener("offline",update);};
  },[]);
  useEffect(()=>{
    const desktop=window.matchMedia("(min-width: 761px)");
    const close=()=>{if(desktop.matches)setMobileNav(false);};
    desktop.addEventListener("change",close);return()=>desktop.removeEventListener("change",close);
  },[]);
  useEffect(()=>{const handler=(e:KeyboardEvent)=>{if(booting)return;if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==="k"){e.preventDefault();setMobileNav(false);setSearchOpen(open=>!open);}if(e.key==="Escape")setMobileNav(false);};window.addEventListener("keydown",handler);return()=>window.removeEventListener("keydown",handler);},[booting]);
  useEffect(()=>{if(!notice)return;const id=window.setTimeout(()=>setNotice(""),3500);return()=>clearTimeout(id);},[notice]);
  function navigate(next:View) {transition(()=>{setView(next);window.location.hash=next;setMobileNav(false);setSearchOpen(false);window.scrollTo({top:0,behavior:"instant"});window.setTimeout(()=>document.getElementById("main-content")?.focus({preventScroll:true}),0);});}
  function selectRoute(value:string) {setRoute(value);setAirline("ALL");}
  function selectHorizon(value:number) {setHorizon(value);setAirline("ALL");}
  function resetFilters(){setRoute("ALL");setAirline("ALL");setHorizon(7);}
  const modeLabel = visibleData ? visibleData.data_mode==="demo"?"Simulated data":visibleData.data_mode==="empty"?"Awaiting observations":"Observed search data" : loading?"Loading data":"Data unavailable";
  const filteredSearch=quickSearch.trim().toLowerCase();
  const quickRoutes=configuredRoutes.filter(r=>matchesRoute(r,quickSearch));
  function openFinder() {
    const url=new URL(location.href);url.searchParams.set("network","domestic");url.searchParams.set("domestic_search",quickSearch);url.searchParams.delete("domestic_from");url.searchParams.delete("domestic_to");url.searchParams.delete("domestic_budget");url.searchParams.delete("domestic_savedOnly");url.searchParams.delete("domestic_availability");history.replaceState(null,"",url);
    window.dispatchEvent(new PopStateEvent("popstate"));selectRoute("ALL");navigate("routes");
  }

  return <>{booting&&<DepartureLoader dataReady={!loading} sceneReady={sceneReady} failed={!!error} routes={atlasRoutes} onFinish={finishBootstrap}/>}<div className="app-shell" ref={shell} inert={booting} aria-hidden={booting||undefined}><a className="skip-link" href="#main-content" onClick={e=>{e.preventDefault();document.getElementById("main-content")?.focus();}}>Skip to content</a>
    
    <div className="workspace"><header className="topbar">
      <div className="masthead-brand"><button className="icon-button mobile-menu" aria-label="Open navigation" aria-expanded={mobileNav} aria-controls="mobile-navigation" onClick={()=>setMobileNav(v=>!v)}><Icon name="menu"/></button><a className="brand" aria-label="Aerostat home" href="#overview" onClick={e=>{e.preventDefault();navigate("overview");}}><span className="brand-symbol"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M6 26 16 5 26 26M10 20h12M5 13h22" fill="none" stroke="currentColor" strokeWidth="1.5"/><circle cx="16" cy="16" r="13" fill="none" stroke="currentColor" strokeWidth=".6"/></svg></span><span>aerostat<span className="brand-period">/</span></span></a></div>
      <nav className="desktop-navigation" aria-label="Primary navigation">{views.map(v=><a key={v.id} aria-label={v.label} href={`#${v.id}`} className={view===v.id?"active":""} aria-current={view===v.id?"page":undefined} onClick={e=>{e.preventDefault();navigate(v.id);}}><Icon name={v.icon} size={16}/><span>{v.label}</span></a>)}<NavigationIndicator view={view}/></nav>
      <div className="topbar-actions"><button className="icon-button site-motion-toggle" aria-label={motionEnabled ? "Pause site animations" : "Resume site animations"} aria-pressed={!motionEnabled} disabled={window.matchMedia("(prefers-reduced-motion: reduce)").matches} title={window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "Reduced motion is enabled on your device" : motionEnabled ? "Pause site animations" : "Resume site animations"} onClick={() => setMotionPaused(motionEnabled)}><Icon name={motionEnabled ? "pause" : "play"} size={16}/></button><button className="quick-search-button" onClick={()=>{setQuickSearch("");setSearchOpen(true);}} aria-label="Quick navigation"><Icon name="search" size={17}/><kbd>Ctrl K</kbd></button><span className={`mode-status ${visibleData?.data_mode==="demo"?"demo":error||offline?"unavailable":""}`}><span className="status-dot"/>{offline?"Offline":modeLabel}</span></div>
    </header>
      <main id="main-content" className={`main-content ${view==="routes"?"route-workspace-page":""}`} tabIndex={-1}>
      {offline&&<div className="alert" role="status"><Icon name="info"/><div><strong>Youâ€™re offline.</strong><p>Loaded observations remain available. Reconnect and refresh to retrieve a new snapshot.</p></div></div>}<div className={`page-heading cinematic-heading cinematic-heading-${view}`}><div className="heading-optics" aria-hidden="true"><LightStudy variant="stream" tone={view==="history"?"amber":"silver"}/></div><div className="heading-copy"><div className="eyebrow"><span className="tiny-rule"/>INDIA / AIRFARE RESEARCH</div><KineticTitle>{currentView.title}</KineticTitle><p>{currentView.description}</p></div><div className="heading-actions"><button className="button button-white" onClick={()=>setRefresh(v=>v+1)} disabled={loading} aria-label="Refresh data"><Icon name="refresh" size={16} className={loading?"spinning":""}/><span>Refresh</span></button>{view!=="history"&&view!=="method"&&<button className="button button-dark" disabled={!visibleData?.trend.length||loading} onClick={()=>{if(visibleData){exportIndex(visibleData);setNotice("Index CSV downloaded with active filters and reference date.");}}}><Icon name="download" size={16}/>Export index</button>}</div></div>
      {view!=="history"&&view!=="method"&&<><section className="filter-strip" aria-label="Dashboard filters"><span className="filter-icon"><Icon name="filter" size={18}/></span><label><span>ROUTE</span><select aria-label="Route" value={route} onChange={e=>selectRoute(e.target.value)}><option value="ALL">All configured routes</option>{configuredRoutes.map(r=><option key={`${r.origin}-${r.destination}`} value={`${r.origin}-${r.destination}`}>{r.origin_name} â†’ {r.destination_name}</option>)}</select></label><label><span>AIRLINE</span><select aria-label="Airline" value={airline} onChange={e=>setAirline(e.target.value)}><option value="ALL">All observed airlines</option>{(visibleData?.available_airlines||data?.available_airlines||[]).map(code=><option value={code} key={code}>{airlineName(code)} ({code})</option>)}</select></label><div className="horizon-control"><span>BOOKING WINDOW</span><div className="segmented" role="group" aria-label="Booking window">{horizons.map(h=><button key={h} type="button" aria-pressed={h===horizon} className={h===horizon?"active":""} onClick={()=>selectHorizon(h)}>T+{h}</button>)}</div></div>{(route!=="ALL"||airline!=="ALL"||horizon!==7)&&<button className="reset-filters" onClick={resetFilters} aria-label="Reset filters"><Icon name="close" size={14}/>Reset</button>}</section>
      {error&&<div className="alert" role="alert"><Icon name="info"/><div><strong>We couldnâ€™t load the latest view.</strong><p>{error}{visibleData?" Showing the last successfully loaded snapshot.":""}</p></div><button className="button button-white" onClick={()=>setRefresh(v=>v+1)}>Retry</button><button className="text-button" onClick={resetFilters}>Reset filters</button></div>}
      {view!=="routes"&&visibleData?.latest_collection_has_no_index&&<div className="alert"><Icon name="clock"/><div><strong>The latest collection has no comparable index point.</strong><p>Collection attempted {dateLabel(visibleData.collection_date)}. Displayed index: {dateLabel(visibleData.latest_date)}. Collection outcomes are available in Data quality.</p></div><button className="text-button" onClick={()=>navigate("quality")}>View quality<Icon name="arrow" size={15}/></button></div>}
      {visibleData?.data_mode==="demo"&&<div className="demo-notice"><Icon name="info" size={17}/>Demonstration mode Â· All fares and daily index movements in this view are simulated.</div>}
      {loading&&!visibleData&&!(view==="overview"&&data)&&<LoadingDashboard/>}
      {view!=="routes"&&!loading&&!error&&visibleData?.data_mode==="empty"&&<div className="surface empty-state"><Icon name="globe" size={36}/><h2>The first observation starts here.</h2><p>This workspace has no fare observations yet. Return after a collection or explore the official historical benchmark.</p><button className="button button-dark" onClick={()=>navigate("history")}>Explore history<Icon name="arrow" size={16}/></button></div>}
      </>}
      {view==="overview"&&data&&data.data_mode!=="empty"&&<>
        {visibleData?<div className="snapshot-strip" aria-label="Snapshot context"><span><span className="status-dot"/>{visibleData.data_mode === "demo" ? "SIMULATED SNAPSHOT" : "OBSERVATION SNAPSHOT"}</span><span><Icon name="clock" size={14}/><strong>{dateLabel(visibleData.latest_date)}</strong></span><span>{visibleData.source_ids.map(sourceName).join(", ")}</span><button onClick={() => navigate("quality")}>Data quality<Icon name="arrow" size={14}/></button></div>:<div className="snapshot-strip" role="status"><span>{loading?"UPDATING SCOPE":"SCOPE UNAVAILABLE"}</span><span>T+{horizon} / {route==="ALL"?"Route basket":route}</span></div>}
        {loading&&!visibleData&&<div style={{minHeight:overviewHeight.current||undefined}}><LoadingDashboard/></div>}
      </>}
      {visibleData&&view==="routes"&&<div className="view-content"><div className="route-page-summary"><span><Icon name="route"/> {visibleData.routes.length} research routes in view</span><span><Icon name="plane"/> {carriers.size} observed airlines</span><span><Icon name="clock"/> {dateLabel(visibleData.latest_date)}</span></div><RouteWorkspace onBrowseAll={()=>selectRoute("ALL")} data={visibleData} onPreview={setRoutePreview} onSelect={r=>{selectRoute(r);navigate("overview");}}/></div>}
      {view==="routes"&&<p className="finder-result-note">The map shows the fixed research sample. Open Research tools to inspect the full airport catalogue.</p>}
      <AtlasExperience externalHighlight={routePreview} routes={atlasRoutes} selected={route} onSelect={selectRoute} pending={loading&&!visibleData} chapter={view} data={visibleData} history={sceneHistory} historyDate={historyDate} onSettled={sceneSettled} covered={booting} observation={observation} methodStep={methodStep} onMethodStep={setMethodStep} coverageFocus={coverageFocus}/>
      {visibleData&&visibleData.data_mode!=="empty"&&view==="overview"&&<div ref={overviewContent}><Overview data={visibleData} loading={loading} points={filteredTrend} selectedDate={observation?.date || null} onObservationSelect={setObservationDate} range={range} onRange={setRange} onRoute={selectRoute} onPreview={setRoutePreview} onHorizon={selectHorizon} onNavigate={navigate}/></div>}

      {visibleData&&visibleData.data_mode!=="empty"&&view==="quality"&&<Quality data={visibleData} focus={coverageFocus} onFocus={setCoverageFocus}/>}
      {view==="history"&&<Suspense fallback={<Loader/>}><HistoricalBenchmark key={refresh} onSceneData={setSceneHistory} selectedDate={historyDate} onInspect={setHistoryDate}/></Suspense>}
      {view==="method"&&<Methodology selectedStep={methodStep} onStep={setMethodStep}/>}
      <footer className="workspace-footer"><span><span className="footer-dot"/> AEROSTAT / INDIA</span><span>Research in motion.</span><button onClick={()=>navigate("method")}>Methodology & data notes<Icon name="up" size={13}/></button></footer>
      </main>
    </div>
    <Dialog open={mobileNav} onClose={()=>setMobileNav(false)} title="Your workspace" className="mobile-nav-dialog"><nav id="mobile-navigation" className="mobile-navigation" aria-label="Mobile navigation">{views.map(v=><a key={v.id} href={`#${v.id}`} className={view===v.id?"active":""} aria-current={view===v.id?"page":undefined} onClick={e=>{e.preventDefault();navigate(v.id);}}><Icon name={v.icon}/><span>{v.label}</span>{view===v.id&&<span className="nav-active-dot"/>}</a>)}</nav><p className="mobile-nav-note">Indian domestic airfare Â· Research workspace</p></Dialog>
    <Dialog open={searchOpen} onClose={()=>setSearchOpen(false)} title="Find your next view" className="search-dialog"><label className="command-search"><Icon name="search"/><input autoFocus type="search" value={quickSearch} onChange={e=>setQuickSearch(e.target.value)} placeholder="Search views, airports or citiesâ€¦" aria-label="Search workspace" onKeyDown={e=>{if(e.key==="ArrowDown"){e.preventDefault();e.currentTarget.closest("dialog")?.querySelector<HTMLButtonElement>(".command-results button")?.focus();}}}/></label><div className="command-results" onKeyDown={e=>{if(e.key!=="ArrowDown"&&e.key!=="ArrowUp")return;e.preventDefault();const buttons=Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>("button"));const current=buttons.indexOf(document.activeElement as HTMLButtonElement);buttons[(current+(e.key==="ArrowDown"?1:-1)+buttons.length)%buttons.length]?.focus();}}>{views.filter(v=>`${v.label} ${v.description}`.toLowerCase().includes(filteredSearch)).map(v=><button key={v.id} onClick={()=>navigate(v.id)}><Icon name={v.icon}/><span>{v.label}<small>Workspace view</small></span><Icon name="arrow" size={16}/></button>)}{quickRoutes.slice(0,8).map(r=><button key={`${r.origin}-${r.destination}`} onClick={()=>{selectRoute(`${r.origin}-${r.destination}`);navigate("overview");}}><Icon name="plane"/><span>{r.origin_name} â†’ {r.destination_name}<small>{r.origin} â€“ {r.destination} Â· Focus route</small></span><Icon name="arrow" size={16}/></button>)}{!views.some(v=>`${v.label} ${v.description}`.toLowerCase().includes(filteredSearch))&&!quickRoutes.length&&<div className="empty-state small"><p>No matching views or routes.</p></div>}</div><button className="command-open-finder" onClick={openFinder}><Icon name="search" size={17}/><span>Open route finder<small>{quickRoutes.length} matching configured routes ? Origins, budgets, saved routes & comparison</small></span><Icon name="arrow" size={16}/></button><div className="command-footer"><kbd>Tab</kbd> to navigate <kbd>Enter</kbd> to select <kbd>Esc</kbd> to close</div></Dialog>
    {notice&&<div className="toast" role="status"><Icon name="check" size={17}/>{notice}</div>}
  </div></>;
}
