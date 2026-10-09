import { useEffect, useMemo, useRef, useState } from "react";
import Dialog from "./Dialog";
import Icon from "./Icon";
import { airlineName, dateLabel, downloadCsv, getJson, money, number, sourceName } from "./lib";
import type { DashboardData, RouteRow } from "./types";
import { useRowMotion } from "./MotionSystem";
import { RoutePortals } from "./CinematicUI";
import { transition } from "./transitions";
import RouteStudy from "./RouteStudy";

type Observation = { source_id: string; observed_at: string; departure_date: string; airline: string; flight_number: string | null; total_fare: string | number | null; status: string; is_demo: boolean };
export default function RouteExplorer({ data, onSelect, onPreview, compact = false }: { data: DashboardData; onSelect: (route: string) => void; onPreview?:(route:string|null)=>void; compact?: boolean }) {
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("route");
  const [selected, setSelected] = useState<RouteRow | null>(null);
  const [quotes, setQuotes] = useState<Observation[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const source = useRef<HTMLElement | null>(null);
  const openRoute = (row: RouteRow | null, element: HTMLElement) => { source.current=element;transition(()=>setSelected(row),element); };
  const closeRoute = () => transition(()=>setSelected(null),source.current,true);
  const rows = useMemo(() => {
    const term = search.toLowerCase().trim();
    return data.routes.filter(r => `${r.route} ${r.origin_name} ${r.destination_name} ${r.airlines.map(airlineName).join(" ")}`.toLowerCase().includes(term)).sort((a, b) => {
      if (sort === "fare-asc") return (a.fare ?? Infinity) - (b.fare ?? Infinity);
      if (sort === "fare-desc") return (b.fare ?? -Infinity) - (a.fare ?? -Infinity);
      if (sort === "index-desc") return (b.index ?? -Infinity) - (a.index ?? -Infinity);
      return a.route.localeCompare(b.route);
    });
  }, [data.routes, search, sort]);
  const body = useRef<HTMLTableSectionElement>(null);
  useRowMotion(body, rows);
  useEffect(() => { setSelected(null); }, [data.route, data.airline, data.horizon]);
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
  const exportRoutes = () => downloadCsv(`aerostat-routes-t${data.horizon}-${data.latest_date || "empty"}.csv`, [["date", "route", "airlines", "representative_fare_inr", "route_index", "horizon_days", "data_mode"], ...rows.map(r => [data.latest_date, r.route, r.airlines.join(" | "), r.fare, r.index, data.horizon, data.data_mode])]);
  return <section className="surface route-explorer" aria-label="Route explorer">
    <div className="panel-heading"><div><span className="eyebrow">THE NETWORK, IN NUMBERS</span><h2>{compact ? "Routes at a glance" : "Explore every connection"}</h2></div><button className="button button-quiet" type="button" aria-label="Export routes" title="Export routes" onClick={exportRoutes} disabled={!rows.length}><Icon name="download" size={16}/><span>Export routes</span></button></div>
    {!compact && <RoutePortals routes={data.routes} onPreview={onPreview} onSelect={(route,element)=>openRoute(data.routes.find(r=>r.route===route)||null,element)}/>}
    <div className="table-toolbar"><label className="search-field"><Icon name="search" size={17}/><input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search cities, routes or airlines" aria-label="Search routes"/></label><label className="sort-field"><Icon name="sort" size={16}/><select aria-label="Sort routes" value={sort} onChange={e => setSort(e.target.value)}><option value="route">Route A–Z</option><option value="fare-asc">Lowest fare first</option><option value="fare-desc">Highest fare first</option><option value="index-desc">Highest index first</option></select></label></div>
    <div className="table-scroll"><table className="route-table" role="table"><caption className="sr-only">Observed routes for T+{data.horizon} on {dateLabel(data.latest_date)}</caption><thead role="rowgroup"><tr role="row"><th scope="col">Connection</th><th scope="col">Observed carriers</th><th scope="col" className="align-right">Representative fare</th><th scope="col" className="align-right">Route index</th><th scope="col">Coverage</th><th scope="col"><span className="sr-only">Inspect route</span></th></tr></thead><tbody role="rowgroup" ref={body}>{rows.map((r, i) => <tr role="row" key={r.route} data-connection={r.route} onPointerEnter={()=>onPreview?.(r.route)} onPointerLeave={()=>onPreview?.(null)} onFocus={()=>onPreview?.(r.route)} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))onPreview?.(null);}}>
      <td role="cell"><div className="connection"><span className="route-glyph"><Icon name="plane" size={17}/></span><div><button type="button" className="route-title" onClick={e => openRoute(r,e.currentTarget)}>{r.origin}<span>→</span>{r.destination}</button><small>{r.origin_name} to {r.destination_name}</small></div><span className="row-no">{String(i + 1).padStart(2, "0")}</span></div></td>
      <td role="cell" data-label="Observed carriers"><div className="carrier-stack">{r.airlines.length ? r.airlines.map(code => <span key={code} className={`carrier carrier-${code}`} title={airlineName(code)} aria-label={airlineName(code)}>{code}</span>) : <span className="muted">No carriers</span>}</div></td>
      <td role="cell" data-label="Representative fare" className="align-right fare-cell">{money(r.fare)}<small>Median · T+{data.horizon}</small></td><td role="cell" data-label="Route index" className="align-right index-cell">{number(r.index)}<small>Reference = 100</small></td>
      <td role="cell"><span className={`badge ${r.available ? "badge-green" : "badge-neutral"}`}><span className="status-dot"/>{r.available ? "Observed" : "No quote"}</span></td><td role="cell"><button type="button" className="icon-button" aria-label={`Inspect ${r.route}`} onClick={e => openRoute(r,e.currentTarget)}><Icon name="up" size={17}/></button></td>
    </tr>)}</tbody></table></div>
    {!rows.length && <div className="empty-state small"><Icon name="search" size={28}/><h3>No matching routes</h3><p>Try a city name, airport code or airline.</p><button className="button button-quiet" onClick={() => setSearch("")}>Clear search</button></div>}
    <div className="panel-footer"><span>{rows.length} of {data.routes.length} routes · {dateLabel(data.latest_date)}</span><span>One-way · Adult economy · Nonstop</span></div>
    <Dialog open={selected !== null} onClose={closeRoute} title={selected ? `${selected.origin_name} → ${selected.destination_name}` : "Route details"} className="route-dialog">
      {selected && <><div className="route-ticket"><div><span className="eyebrow">ORIGIN</span><strong>{selected.origin}</strong><span>{selected.origin_name}</span></div><div className="ticket-flight"><RouteStudy route={selected}/><span>Nonstop · T+{data.horizon}</span></div><div><span className="eyebrow">DESTINATION</span><strong>{selected.destination}</strong><span>{selected.destination_name}</span></div></div>
        <div className="drawer-stats"><div><span>Representative fare</span><strong>{money(selected.fare)}</strong></div><div><span>Route index</span><strong>{number(selected.index)}</strong></div><div><span>Snapshot</span><strong>{dateLabel(data.latest_date)}</strong></div></div>
        <div className="drawer-section-head"><div><h3>Behind the fare</h3><p>Observed search quotes for this snapshot. Final booking prices may differ.</p></div><button type="button" className="button button-dark" onClick={() => { onSelect(selected.route); setSelected(null); }}>Focus route<Icon name="arrow" size={16}/></button></div>
        {pending ? <div className="loading-line" role="status">Loading fare observations…</div> : error ? <div className="inline-error" role="alert">{error}<button type="button" onClick={() => setRetry(v => v + 1)}>Retry</button></div> : quotes.length ? <div className="quote-list">{quotes.map((q, i) => <article className="quote" key={`${q.source_id}-${q.observed_at}-${q.flight_number}-${i}`}><span className={`carrier carrier-${q.airline}`}>{q.airline}</span><div><strong>{airlineName(q.airline)}</strong><small>{q.flight_number || "Flight number unavailable"} · Departs {dateLabel(q.departure_date)}</small></div><div className="quote-price"><strong>{money(q.total_fare == null ? null : Number(q.total_fare))}</strong><small>{q.status === "LIVE" ? sourceName(q.source_id) : q.status.replaceAll("_", " ")}</small></div></article>)}</div> : <div className="empty-state small"><h3>No matching quote records</h3><p>No returned records match this date and the active filters.</p></div>}
        <p className="drawer-note">{data.data_mode === "demo" ? "Simulated observations. " : ""}Showing {quotes.length} matching records from up to 1,000 retrieved observations. Airline coverage reflects this source’s search results.</p>
      </>}
    </Dialog>
  </section>;
}
