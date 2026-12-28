import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import Icon from "./Icon";
import Dialog from "./Dialog";
import Sky from "./Sky";
import Flight from "./Flight";
import RouteWorkspace from "./DomesticExplorer";
import { Quality, Methodology } from "./ResearchViews";
import { airlineName, dateLabel, exportIndex, getJson, seriesName, type MonthlyPoint } from "./lib";
import type { DashboardData, RouteRow } from "./types";
import type { World } from "./world/World";
import { isMotionEnabled, setMotionPaused, useMotionEnabled } from "./motion";
import { matchesRoute } from "./routeDiscovery";

const HistoricalBenchmark = lazy(() => import("./HistoricalBenchmark"));
const Insights = lazy(() => import("./Insights"));
const QueryConsole = lazy(() => import("./QueryConsole"));
const views = [
  { id: "overview", label: "Overview", title: "", text: "" },
  { id: "routes", label: "Find a fare", title: "Where to?", text: "Fares recorded between Indian airports. Nothing here is a booking." },
  { id: "insights", label: "Insights", title: "What moves a fare", text: "Festivals, booking time, weekdays and airlines, measured on every fare recorded so far." },
  { id: "history", label: "Official history", title: "Airfare CPI since 2014", text: "Published monthly by MoSPI, on a 2012 base. A separate series from the Aerostat index." },
  { id: "quality", label: "Data quality", title: "Collected and missed", text: "Every attempt in the latest collection, including the ones that came back empty." },
  { id: "method", label: "Method", title: "How a fare becomes an index", text: "Four steps, from a search result to one comparable number." },
  { id: "query", label: "Query", title: "Ask the data", text: "Read-only SQL over every recorded fare, with Spark SQL when it is installed." },
] as const;
type View = typeof views[number]["id"];
type Config = { horizons: number[]; routes: Array<Pick<RouteRow, "origin" | "destination" | "origin_name" | "destination_name">> };
const knownView = (value: string): View => views.some(v => v.id === value) ? value as View : "overview";
const params = new URLSearchParams(window.location.search);
const initialHorizon = Number(params.get("horizon") || 7);
const NIGHT = new Set<View>(["history"]);

export default function App() {
  const [view, setView] = useState<View>(() => knownView(window.location.hash.slice(1)));
  const [horizon, setHorizon] = useState([1, 7, 15, 30, 45].includes(initialHorizon) ? initialHorizon : 7);
  const [route, setRoute] = useState(params.get("route") || "ALL"), [airline, setAirline] = useState(params.get("airline") || "ALL");
  const [source, setSource] = useState(params.get("source") || "PRIMARY");
  const [data, setData] = useState<DashboardData | null>(null), [config, setConfig] = useState<Config | null>(null), [history, setHistory] = useState<MonthlyPoint[]>([]);
  const [loading, setLoading] = useState(true), [error, setError] = useState(""), [refresh, setRefresh] = useState(0);
  const [world, setWorld] = useState<World | null>(null), [skyReady, setSkyReady] = useState(false), [entered, setEntered] = useState(false);
  const [menu, setMenu] = useState(false), [search, setSearch] = useState(false), [query, setQuery] = useState("");
  const [notice, setNotice] = useState(""), [offline, setOffline] = useState(!navigator.onLine), [month, setMonth] = useState<string | null>(null);
  const motion = useMotionEnabled(), reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches, sheet = useRef<HTMLDivElement>(null);
  const settled = useCallback(() => setSkyReady(true), []);
  const current = views.find(v => v.id === view)!;
  // Filters never relabel old numbers: scoped views wait for matching data.
  const scoped = data && data.route === route && data.airline === airline && data.horizon === horizon && (source === "PRIMARY" || data.source === source) ? data : null;
  const routes = config?.routes || data?.routes || [], horizons = config?.horizons || [1, 7, 15, 30, 45];

  useEffect(() => { const c = new AbortController(); getJson<Config>("/api/config", c.signal).then(v => { if (!c.signal.aborted) setConfig(v); }).catch(() => {}); return () => c.abort(); }, [refresh]);
  useEffect(() => { const c = new AbortController(); getJson<{ points: MonthlyPoint[] }>("/api/benchmark/mospi-airfare", c.signal).then(v => { if (!c.signal.aborted) setHistory(v.points); }).catch(() => {}); return () => c.abort(); }, [refresh]);
  useEffect(() => {
    const c = new AbortController(), q = new URLSearchParams({ horizon: String(horizon), route, airline, source }); setLoading(true); setError("");
    getJson<DashboardData>(`/api/dashboard?${q}`, c.signal).then(v => { if (!c.signal.aborted) setData(v); }).catch(e => { if (!c.signal.aborted) setError(e.message || "The data service could not be reached."); }).finally(() => { if (!c.signal.aborted) setLoading(false); });
    const url = new URL(window.location.href); q.forEach((value, key) => url.searchParams.set(key, value)); window.history.replaceState(null, "", url);
    return () => c.abort();
  }, [horizon, route, airline, source, refresh]);
  // Enter when both the sky and the first response have settled; a stalled service never traps the visitor.
  useEffect(() => { if (skyReady && !loading) setEntered(true); }, [skyReady, loading]);
  useEffect(() => { const id = setTimeout(() => setEntered(true), 9000); return () => clearTimeout(id); }, []);
  useEffect(() => { const handler = () => { setView(knownView(window.location.hash.slice(1))); setMenu(false); }; addEventListener("hashchange", handler); return () => removeEventListener("hashchange", handler); }, []);
  useEffect(() => {
    document.title = view === "overview" ? "Aerostat, the price of flying in India" : `${current.label} · Aerostat`;
    document.documentElement.dataset.view = view; if (view !== "overview") document.documentElement.dataset.tone = NIGHT.has(view) ? "night" : "day";
  }, [view, current.label]);
  useEffect(() => { const update = () => setOffline(!navigator.onLine); addEventListener("online", update); addEventListener("offline", update); return () => { removeEventListener("online", update); removeEventListener("offline", update); }; }, []);
  useEffect(() => { const handler = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setMenu(false); setQuery(""); setSearch(open => !open); } }; addEventListener("keydown", handler); return () => removeEventListener("keydown", handler); }, []);
  useEffect(() => { if (!notice) return; const id = setTimeout(() => setNotice(""), 3500); return () => clearTimeout(id); }, [notice]);
  // The sheet is opaque, so the sky stops drawing once it is fully covered.
  useEffect(() => {
    if (view === "overview") { world?.setCovered(false); document.documentElement.dataset.sheet = "below"; return; }
    const update = () => { const top = sheet.current?.getBoundingClientRect().top ?? 1; world?.setCovered(top <= 0); document.documentElement.dataset.sheet = top < 64 ? "above" : "below"; };
    update(); addEventListener("scroll", update, { passive: true }); return () => removeEventListener("scroll", update);
  }, [world, view]);

  function navigate(next: View) {
    setMenu(false); setSearch(false); if (next === view) { scrollTo({ top: 0, behavior: isMotionEnabled() ? "smooth" : "instant" }); return; }
    setView(next); window.location.hash = next; scrollTo({ top: 0, behavior: "instant" });
    setTimeout(() => document.getElementById("main-content")?.focus({ preventScroll: true }), 0);
  }
  const selectRoute = (value: string) => { setRoute(value); setAirline("ALL"); };
  const selectHorizon = (value: number) => { setHorizon(value); setAirline("ALL"); };
  const selectSource = (value: string) => { setSource(value); setAirline("ALL"); };
  const reset = () => { setRoute("ALL"); setAirline("ALL"); setHorizon(7); setSource("PRIMARY"); };
  function openFinder() {
    const url = new URL(location.href); url.searchParams.set("network", "domestic"); url.searchParams.set("domestic_search", query);
    for (const key of ["from", "to", "budget", "savedOnly", "availability"]) url.searchParams.delete(`domestic_${key}`);
    window.history.replaceState(null, "", url); dispatchEvent(new PopStateEvent("popstate")); selectRoute("ALL"); navigate("routes");
  }
  const needle = query.trim().toLowerCase(), foundViews = views.filter(v => `${v.label} ${v.title}`.toLowerCase().includes(needle)), foundRoutes = routes.filter(r => matchesRoute(r, query));
  const status = offline ? "Offline" : error ? "Data unavailable" : !data ? "Loading" : data.data_mode === "demo" ? "Simulated data" : data.data_mode === "empty" ? "No fares yet" : dateLabel(data.latest_date);
  const alert = offline ? <div className="alert" role="status"><Icon name="info"/><p><strong>You’re offline.</strong> Fares already loaded stay available.</p></div>
    : error ? <div className="alert" role="alert"><Icon name="info"/><p><strong>The latest fares didn’t load.</strong> {error}{data ? " You’re seeing the last view that loaded." : ""}</p><button className="button button-line" onClick={() => setRefresh(v => v + 1)}>Retry</button>{(route !== "ALL" || airline !== "ALL" || horizon !== 7 || source !== "PRIMARY") && <button className="button button-line" onClick={reset}>Reset filters</button>}</div> : null;
  const link = (v: typeof views[number]) => <a key={v.id} href={`#${v.id}`} aria-current={view === v.id ? "page" : undefined} onClick={e => { e.preventDefault(); navigate(v.id); }}>{v.label}</a>;

  return <>
    <Sky view={view} data={data} history={history} month={view === "history" ? month : null} entered={entered} onWorld={setWorld} onSettled={settled}/>
    <div className="boot" data-done={entered} aria-hidden={entered} role="status"><span>Aerostat</span><i data-data={!loading} data-sky={skyReady}/><em className="sr-only">Loading recorded fares</em></div>
    <div className="app" data-entered={entered}>
      <a className="skip-link" href="#main-content" onClick={e => { e.preventDefault(); document.getElementById("main-content")?.focus(); }}>Skip to content</a>
      <header className="masthead">
        <a className="brand" href="#overview" aria-label="Aerostat home" onClick={e => { e.preventDefault(); navigate("overview"); }}><svg viewBox="0 0 28 28" aria-hidden="true"><path d="M14 2c6 0 9.5 4.2 9.5 9.3 0 4.7-4 8.2-6.4 10.7h-6.2C8.500 19.500 4.500 16 4.500 11.300 4.500 6.200 8 2 14 2Z" fill="currentColor"/><path d="M11 24h6v2.500h-6z" fill="var(--signal)"/></svg>Aerostat</a>
        <nav className="masthead-nav" aria-label="Primary navigation">{views.slice(1).map(link)}</nav>
        <div className="masthead-tools"><span className="status" data-problem={offline || !!error}>{status}</span>
          <button className="icon-button" aria-label={motion ? "Pause motion" : "Resume motion"} aria-pressed={!motion} disabled={reduced} title={reduced ? "Your device asks for reduced motion" : undefined} onClick={() => setMotionPaused(motion)}><Icon name={motion ? "pause" : "play"} size={17}/></button>
          <button className="icon-button" aria-label="Search" title="Search (Ctrl K)" onClick={() => { setQuery(""); setSearch(true); }}><Icon name="search" size={18}/></button>
          <button className="icon-button menu-button" aria-label="Open navigation" aria-expanded={menu} onClick={() => setMenu(true)}><Icon name="menu" size={20}/></button></div>
      </header>

      <main id="main-content" tabIndex={-1}>
        {view === "overview" ? <>{alert && <div className="floating-alert">{alert}</div>}
          <Flight data={data} history={history} world={world} loading={loading} entered={entered} routeOptions={routes} route={route} airline={airline} horizon={horizon} onRoute={selectRoute} onAirline={setAirline} onHorizon={selectHorizon} onSource={selectSource} onNavigate={navigate} onNotice={setNotice}/></>
          : <div className="page" data-page={view} key={view}>
            <header className="page-head"><h1>{current.title}</h1><p>{current.text}</p></header>
            <div className="sheet" ref={sheet}><div className="sheet-inner">
              {alert}
              {data?.data_mode === "demo" && !["history", "method", "insights", "query"].includes(view) && <p className="demo-notice"><Icon name="info" size={17}/>Demonstration data. Every fare and index value here is simulated.</p>}
              {(view === "quality" || view === "routes") && <section className="filter-strip" aria-label="Filters">
                <label><span>Route</span><select aria-label="Route" value={route} onChange={e => selectRoute(e.target.value)}><option value="ALL">All routes</option>{routes.map(r => <option key={`${r.origin}-${r.destination}`} value={`${r.origin}-${r.destination}`}>{r.origin_name} to {r.destination_name}</option>)}</select></label>
                <label><span>Airline</span><select aria-label="Airline" value={airline} onChange={e => setAirline(e.target.value)}><option value="ALL">All airlines</option>{(data?.available_airlines || []).map(code => <option value={code} key={code}>{airlineName(code)}</option>)}</select></label>
                {(data?.index_sources.length || 0) > 1 && <label><span>Index series</span><select aria-label="Index series" value={data?.source || ""} onChange={e => selectSource(e.target.value)}>{data!.index_sources.map(id => <option key={id} value={id}>{seriesName(id)}</option>)}</select></label>}
                <div className="filter-window"><span>Days before departure</span><div className="segmented" role="group" aria-label="Booking window">{horizons.map(h => <button key={h} type="button" aria-label={`T+${h}`} aria-pressed={h === horizon} onClick={() => selectHorizon(h)}>{h}</button>)}</div></div>
                {(route !== "ALL" || airline !== "ALL" || horizon !== 7) && <button className="text-button" onClick={reset}>Reset filters</button>}
                <div className="filter-actions"><button className="button button-quiet" onClick={() => setRefresh(v => v + 1)} disabled={loading} aria-label="Refresh data"><Icon name="refresh" size={16}/>Refresh</button>{scoped && scoped.trend.length > 0 && <button className="button button-quiet" onClick={() => { exportIndex(scoped); setNotice("Index CSV downloaded with the active filters."); }}><Icon name="download" size={16}/>Export index</button>}</div>
              </section>}
              {view === "quality" && scoped?.latest_collection_has_no_index && <div className="alert"><Icon name="clock"/><p><strong>The latest collection produced no index.</strong> It ran on {dateLabel(scoped.collection_date)}; the index shown is from {dateLabel(scoped.latest_date)}.</p></div>}
              {view === "quality" && !!scoped?.missing_airlines.length && <div className="alert" role="status"><Icon name="info"/><p><strong>{scoped.missing_airlines.map(airlineName).join(" and ")} had no fares on {dateLabel(scoped.latest_date)}.</strong> The airline was a regular part of the previous week, so treat the latest index as provisional.</p></div>}
              {(view === "quality" || view === "routes") && !scoped && loading && <div className="page-loading" role="status"><span className="skeleton"/><span className="skeleton"/><span className="sr-only">Loading recorded fares</span></div>}
              {view === "routes" && scoped && <RouteWorkspace data={scoped} onBrowseAll={() => selectRoute("ALL")} onPreview={code => world?.setHover(code)} onSelect={code => { selectRoute(code); navigate("overview"); }}/>}
              {view === "quality" && scoped && (scoped.data_mode === "empty" ? <div className="empty-state"><h3>No fares recorded yet</h3><p>Run a collection, then refresh. The official history is available in the meantime.</p><button className="button button-solid" onClick={() => navigate("history")}>Open the official history</button></div> : <Quality data={scoped}/>)}
              {view === "history" && <Suspense fallback={<div className="page-loading" role="status"><span className="skeleton"/><span className="sr-only">Loading the official series</span></div>}><HistoricalBenchmark key={refresh} selectedDate={month} onInspect={setMonth}/></Suspense>}
              {view === "method" && <Methodology/>}
              {(view === "insights" || view === "query") && <Suspense fallback={<div className="page-loading" role="status"><span className="skeleton"/><span className="sr-only">Loading</span></div>}>
                {view === "insights" ? <Insights key={refresh} routes={routes}/> : <QueryConsole/>}</Suspense>}
            </div>
            <footer className="foot"><p>Aerostat is a research index, not an official CPI release. Quotes can differ at checkout.</p><nav aria-label="Footer">{views.map(link)}</nav></footer></div>
          </div>}
      </main>

      <Dialog open={menu} onClose={() => setMenu(false)} title="Aerostat" className="menu-dialog"><nav aria-label="Mobile navigation">{views.map(link)}</nav></Dialog>
      <Dialog open={search} onClose={() => setSearch(false)} title="Search" className="search-dialog">
        <label className="command-search"><Icon name="search"/><input autoFocus type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="A city, airport code or page" aria-label="Search pages and routes" onKeyDown={e => { if (e.key === "ArrowDown") { e.preventDefault(); e.currentTarget.closest("dialog")?.querySelector<HTMLButtonElement>(".command-results button")?.focus(); } }}/></label>
        <div className="command-results" onKeyDown={e => { if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return; e.preventDefault(); const buttons = [...e.currentTarget.querySelectorAll<HTMLButtonElement>("button")], at = buttons.indexOf(document.activeElement as HTMLButtonElement); buttons[(at + (e.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length]?.focus(); }}>
          {foundViews.map(v => <button key={v.id} onClick={() => navigate(v.id)}><span>{v.label}</span><small>Page</small></button>)}
          {foundRoutes.slice(0, 8).map(r => <button key={`${r.origin}-${r.destination}`} onClick={() => { selectRoute(`${r.origin}-${r.destination}`); navigate("overview"); }}><span>{r.origin_name} to {r.destination_name}</span><small>{r.origin} {r.destination}</small></button>)}
          {!foundViews.length && !foundRoutes.length && <p>No page or index route matches. The fare search covers every airport.</p>}
        </div>
        <button className="command-open-finder" onClick={openFinder}><span>{query.trim() ? `Search recorded fares for “${query.trim()}”` : "Search recorded fares"}</span><Icon name="arrow" size={18}/></button>
      </Dialog>
      {notice && <div className="toast" role="status"><Icon name="check" size={17}/>{notice}</div>}
    </div>
  </>;
}
