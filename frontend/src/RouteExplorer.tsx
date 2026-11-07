import { useEffect, useId, useMemo, useRef, useState } from "react";
import Dialog from "./Dialog";
import Icon from "./Icon";
import { airlineName, dateLabel, downloadCsv, getJson, money, quoteMoney, number, sourceName } from "./lib";
import type { DashboardData, RouteRow } from "./types";
import { useRowMotion } from "./MotionSystem";
import { RoutePortals } from "./CinematicUI";
import { transition } from "./transitions";
import RouteStudy from "./RouteStudy";
import RouteFinder, { RouteComparison } from "./RouteFinder";
import { DEFAULT_FINDER, findRoutes, PAGE_SIZE, quoted, readFinder, writeFinder, type FinderFilters } from "./routeDiscovery";
import "./route-finder.css";
import { SAVED_EVENT } from "./fareSearchEngine";

function savedRoutes():string[] {
  try {const values:unknown=JSON.parse(localStorage.getItem("aerostat-saved-routes")||"[]");return Array.isArray(values)?[...new Set(values.filter((v):v is string=>typeof v==="string"&&/^[A-Z]{3}-[A-Z]{3}$/.test(v)))].slice(0,500):[];}catch{return [];}
}

type Observation = { source_id: string; observed_at: string; departure_date: string; airline: string; flight_number: string | null; total_fare: string | number | null; status: string; is_demo: boolean };
export default function RouteExplorer({ data, onSelect, onPreview, compact = false, onBrowseAll }: { data: DashboardData; onSelect: (route: string) => void; onPreview?:(route:string|null)=>void; compact?: boolean; onBrowseAll?:()=>void }) {
  const [filters,setFilters]=useState<FinderFilters>(()=>compact?{...DEFAULT_FINDER}:readFinder(new URLSearchParams(location.search)));
  const [saved,setSaved]=useState(savedRoutes);
  const [storageNotice,setStorageNotice]=useState("");
  const [comparison,setComparison]=useState<string[]>([]);
  const [page,setPage]=useState(0);
  const [studiesOpen,setStudiesOpen]=useState(false);
  const studiesId=useId();
  const resultsHeading=useRef<HTMLDivElement>(null);
  const updateFilters=(value:FinderFilters)=>{setFilters(value);setPage(0);onPreview?.(null);};
  const toggleSaved=(code:string)=>{
    const next=saved.includes(code)?saved.filter(r=>r!==code):[...saved,code].slice(-500);setSaved(next);
    window.dispatchEvent(new CustomEvent(SAVED_EVENT,{detail:next}));
    try{localStorage.setItem("aerostat-saved-routes",JSON.stringify(next));setStorageNotice("");}catch{setStorageNotice("Saved for this visit. This browser could not keep your saved routes.");}
  };
  const toggleCompare=(code:string)=>setComparison(current=>current.includes(code)?current.filter(r=>r!==code):current.length<3?[...current,code]:current);
  useEffect(()=>{if(compact)return;const url=new URL(location.href);writeFinder(url.searchParams,filters);history.replaceState(null,"",url);},[filters,compact]);
  useEffect(()=>{if(compact)return;const restore=()=>{setFilters(readFinder(new URLSearchParams(location.search)));setPage(0);};window.addEventListener("popstate",restore);return()=>window.removeEventListener("popstate",restore);},[compact]);
  useEffect(()=>{const sync=(e:Event)=>setSaved(e instanceof CustomEvent?e.detail:savedRoutes());window.addEventListener("storage",sync);window.addEventListener(SAVED_EVENT,sync);return()=>{window.removeEventListener("storage",sync);window.removeEventListener(SAVED_EVENT,sync);};},[]);
  useEffect(()=>{setPage(0);setComparison([]);onPreview?.(null);},[data.route,data.airline,data.horizon]);
  const [selected, setSelected] = useState<RouteRow | null>(null);
  const [quotes, setQuotes] = useState<Observation[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const source = useRef<HTMLElement | null>(null);
  const openRoute = (row: RouteRow | null, element: HTMLElement) => { source.current=element;transition(()=>setSelected(row),element); };
  const closeRoute = () => transition(()=>setSelected(null),source.current,true);
  const rows = useMemo(()=>findRoutes(data.routes,filters,saved),[data.routes,filters,saved]);
  const pageCount=Math.max(1,Math.ceil(rows.length/PAGE_SIZE)),currentPage=Math.min(page,pageCount-1);
  const pageRows=rows.slice(currentPage*PAGE_SIZE,(currentPage+1)*PAGE_SIZE);
  const compared=data.routes.filter(r=>comparison.includes(r.route));
  const changePage=(value:number)=>{setPage(value);onPreview?.(null);resultsHeading.current?.focus({preventScroll:true});resultsHeading.current?.scrollIntoView({block:"start",behavior:"instant"});};
  const body = useRef<HTMLTableSectionElement>(null);
  useRowMotion(body, pageRows, compact);
  useEffect(() => { setSelected(null); }, [data.route, data.airline, data.horizon, data.latest_date, data.data_mode]);
  useEffect(() => {
    if (!selected) return;
    const controller = new AbortController();
    setPending(true); setError(""); setQuotes([]);
    getJson<{ items: Observation[] }>(`/api/observations?${new URLSearchParams({ horizon: String(data.horizon), route: selected.route, limit: "1000" })}`, controller.signal)
      .then(result => { if (!controller.signal.aborted) setQuotes(result.items.filter(q => q.is_demo === (data.data_mode === "demo") && q.observed_at.slice(0, 10) === data.latest_date && (data.airline === "ALL" || q.airline === data.airline)).sort((a, b) => (a.total_fare == null ? Infinity : Number(a.total_fare)) - (b.total_fare == null ? Infinity : Number(b.total_fare)))); })
      .catch(reason => { if (!controller.signal.aborted) setError(reason.message || "Unable to load observations."); })
      .finally(() => { if (!controller.signal.aborted) setPending(false); });
    return () => controller.abort();
  }, [selected, data.horizon, data.airline, data.data_mode, data.latest_date, retry]);
  const exportRoutes = () => downloadCsv(`aerostat-routes-t${data.horizon}-${data.latest_date || "empty"}.csv`, [["date", "route", "airlines", "lowest_quoted_fare_inr", "representative_fare_inr", "route_index", "horizon_days", "data_mode", "airline_scope"], ...rows.map(r => [data.latest_date, r.route, r.airlines.join(" | "), quoted(r)?r.lowest_fare:null, r.fare, r.index, data.horizon, data.data_mode,data.airline])]);
  return <section className="surface route-explorer" aria-label="Route explorer">
    {!compact&&<RouteFinder data={data} filters={filters} onChange={updateFilters} savedCount={saved.length} onBrowseAll={onBrowseAll}/>}
    <div className="panel-heading" ref={resultsHeading} tabIndex={-1}><div><span className="eyebrow">{compact?"THE NETWORK, IN NUMBERS":"YOUR CONNECTIONS"}</span><h2>{compact ? "Routes at a glance" : `${rows.length} matching ${rows.length===1?"route":"routes"}`}</h2></div><div className="finder-result-actions">{compact&&onBrowseAll&&<button className="button button-quiet" onClick={onBrowseAll}><Icon name="search" size={16}/>Open route finder</button>}<button className="button button-quiet" type="button" aria-label="Export routes" title="Export routes" onClick={exportRoutes} disabled={!rows.length}><Icon name="download" size={16}/><span>Export routes</span></button></div></div>
    <div className="table-toolbar"><label className="search-field"><Icon name="search" size={17}/><input type="search" value={filters.search} onChange={e=>updateFilters({...filters,search:e.target.value})} placeholder="Try Delhi to Mumbai, BLR or IndiGo" aria-label="Search routes"/></label><label className="sort-field"><Icon name="sort" size={16}/><select aria-label="Sort routes" value={filters.sort} onChange={e=>updateFilters({...filters,sort:e.target.value})}><option value="route">Route Aâ€“Z</option><option value="quote-asc">Lowest quoted fare</option><option value="fare-asc">Lowest median first</option><option value="fare-desc">Highest median first</option><option value="index-desc">Highest index first</option></select></label></div>
    {!compact&&<p className="finder-result-note" role="status">{rows.length} of {data.routes.length} routes match Â· Compare up to 3 connections or save them for later. Saved routes stay in this browser.</p>}
    {storageNotice&&<p className="finder-result-note" role="status">{storageNotice}</p>}
    {!compact&&compared.length>0&&<RouteComparison routes={compared} data={data} onRemove={toggleCompare} onClear={()=>setComparison([])} onInspect={openRoute}/>}
    {!compact&&rows.length>0&&<div className="finder-studies"><button className="finder-studies-toggle" aria-expanded={studiesOpen} aria-controls={studiesId} onClick={()=>setStudiesOpen(value=>!value)}>Preview these connections<Icon name="chevron" size={14}/></button><div id={studiesId} hidden={!studiesOpen}><RoutePortals routes={pageRows.slice(0,6)} onPreview={onPreview} onSelect={(route,element)=>openRoute(data.routes.find(r=>r.route===route)||null,element)}/></div></div>}
    <div className="table-scroll"><table className="route-table" role="table"><caption className="sr-only">Observed routes for T+{data.horizon} on {dateLabel(data.latest_date)}</caption><thead role="rowgroup"><tr role="row"><th scope="col">Connection</th><th scope="col">Observed carriers</th><th scope="col" className="align-right">Lowest quote</th><th scope="col" className="align-right">Route median</th><th scope="col" className="align-right">Route index</th><th scope="col">Coverage</th><th scope="col"><span className="sr-only">Inspect route</span></th></tr></thead><tbody role="rowgroup" ref={body}>{pageRows.map((r, i) => <tr role="row" key={r.route} data-connection={r.route} onPointerEnter={()=>onPreview?.(r.route)} onPointerLeave={()=>onPreview?.(null)} onFocus={()=>onPreview?.(r.route)} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))onPreview?.(null);}}>
      <td role="cell"><div className="connection"><span className="route-glyph"><Icon name="plane" size={17}/></span><div><button type="button" className="route-title" onClick={e => openRoute(r,e.currentTarget)}>{r.origin}<span>â†’</span>{r.destination}</button><small>{r.origin_name} to {r.destination_name}</small></div><span className="row-no">{String(currentPage*PAGE_SIZE + i + 1).padStart(2, "0")}</span></div></td>
      <td role="cell" data-label="Observed carriers"><div className="carrier-stack">{r.airlines.length ? r.airlines.map(code => <span key={code} className={`carrier carrier-${code}`} title={airlineName(code)} aria-label={airlineName(code)}>{code}</span>) : <span className="muted">No carriers</span>}</div></td>
      <td role="cell" data-label="Lowest quote" className="align-right lowest-quote">{quoteMoney(quoted(r)?r.lowest_fare:null)}<small>Observed Â· T+{data.horizon}</small></td><td role="cell" data-label="Representative fare" className="align-right fare-cell">{money(r.fare)}<small>Median Â· T+{data.horizon}</small></td><td role="cell" data-label="Route index" className="align-right index-cell">{number(r.index)}<small>Reference = 100</small></td>
      <td role="cell"><span className={`badge ${r.available ? "badge-green" : "badge-neutral"}`}><span className="status-dot"/>{r.available ? "Observed" : "No quote"}</span></td><td role="cell"><div className="route-row-actions">{!compact&&<><button className="icon-button save-route" aria-pressed={saved.includes(r.route)} aria-label={`${saved.includes(r.route)?"Unsave":"Save"} ${r.route}`} onClick={()=>toggleSaved(r.route)}><Icon name="book" size={16}/></button><label className="compare-route"><input type="checkbox" aria-label={`Compare ${r.route}`} checked={comparison.includes(r.route)} disabled={comparison.length>=3&&!comparison.includes(r.route)} onChange={()=>toggleCompare(r.route)}/><span>Compare</span></label></>}<button type="button" className="icon-button" aria-label={`Inspect ${r.route}`} onClick={e => openRoute(r,e.currentTarget)}><Icon name="up" size={17}/></button></div></td>
    </tr>)}</tbody></table></div>
    {!rows.length && <div className="empty-state small"><Icon name="search" size={28}/><h3>No matching routes</h3><p>Try a city name or airport code, widen your budget, or reset the finder. Only configured directions are available.</p><button className="button button-quiet" onClick={()=>updateFilters({...DEFAULT_FINDER})}>Clear search</button></div>}
    {pageCount>1&&<nav className="finder-pagination" aria-label="Route result pages"><button className="button button-quiet" disabled={currentPage===0} onClick={()=>changePage(currentPage-1)}>Previous</button><span>Page {currentPage+1} of {pageCount} Â· {currentPage*PAGE_SIZE+1}â€“{Math.min((currentPage+1)*PAGE_SIZE,rows.length)} of {rows.length}</span><button className="button button-quiet" disabled={currentPage===pageCount-1} onClick={()=>changePage(currentPage+1)}>Next</button></nav>}
    <div className="panel-footer"><span>{rows.length} of {data.routes.length} routes Â· {dateLabel(data.latest_date)}</span><span>One-way Â· Adult economy Â· Nonstop</span></div>
    <Dialog open={selected !== null} onClose={closeRoute} title={selected ? `${selected.origin_name} â†’ ${selected.destination_name}` : "Route details"} className="route-dialog">
      {selected && <><div className="route-ticket"><div><span className="eyebrow">ORIGIN</span><strong>{selected.origin}</strong><span>{selected.origin_name}</span></div><div className="ticket-flight"><RouteStudy route={selected}/><span>Nonstop Â· T+{data.horizon}</span></div><div><span className="eyebrow">DESTINATION</span><strong>{selected.destination}</strong><span>{selected.destination_name}</span></div></div>
        <div className="drawer-stats"><div><span>Lowest observed quote</span><strong>{quoteMoney(quoted(selected)?selected.lowest_fare:null)}</strong></div><div><span>Representative fare</span><strong>{money(selected.fare)}</strong></div><div><span>Route index</span><strong>{number(selected.index)}</strong></div><div><span>Snapshot</span><strong>{dateLabel(data.latest_date)}</strong></div></div>
        <div className="drawer-section-head"><div><h3>Behind the fare</h3><p>Observed search quotes for this snapshot. Final booking prices may differ.</p></div><button type="button" className="button button-dark" onClick={() => { onSelect(selected.route); setSelected(null); }}>Focus route<Icon name="arrow" size={16}/></button></div>
        {pending ? <div className="loading-line" role="status">Loading fare observationsâ€¦</div> : error ? <div className="inline-error" role="alert">{error}<button type="button" onClick={() => setRetry(v => v + 1)}>Retry</button></div> : quotes.length ? <div className="quote-list">{quotes.map((q, i) => <article className="quote" key={`${q.source_id}-${q.observed_at}-${q.flight_number}-${i}`}><span className={`carrier carrier-${q.airline}`}>{q.airline}</span><div><strong>{airlineName(q.airline)}</strong><small>{q.flight_number || "Flight number unavailable"} Â· Departs {dateLabel(q.departure_date)}</small></div><div className="quote-price"><strong>{money(q.total_fare == null ? null : Number(q.total_fare))}</strong><small>{q.status === "LIVE" ? sourceName(q.source_id) : q.status.replaceAll("_", " ")}</small></div></article>)}</div> : <div className="empty-state small"><h3>No matching quote records</h3><p>No returned records match this date and the active filters.</p></div>}
        <p className="drawer-note">{data.data_mode === "demo" ? "Simulated observations. " : ""}Showing {quotes.length} matching records from up to 1,000 retrieved observations. Airline coverage reflects this sourceâ€™s search results.</p>
      </>}
    </Dialog>
  </section>;
}
