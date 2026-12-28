import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Dialog from "./Dialog";
import Icon from "./Icon";
import { airlineName, baseLabel, dateLabel, exportIndex, money, number, routesRead, seriesName, sourceName } from "./lib";
import { isMotionEnabled } from "./motion";
import type { DashboardData, RouteRow } from "./types";
import type { IndexPoint } from "./world/shapes";
import type { Anchor, World } from "./world/World";

const TrendChart = lazy(() => import("./TrendChart"));
export const CHAPTER_NAMES = ["Take-off", "Routes", "Index", "Booking window", "Since 2014"];
const IDS = ["take-off", "network", "index", "window", "since-2014"];
type Destination = "routes" | "history" | "quality" | "method";
type Props = {
  data: DashboardData | null; history: IndexPoint[]; world: World | null; loading: boolean; entered: boolean;
  routeOptions: Array<Pick<RouteRow, "origin" | "destination" | "origin_name" | "destination_name">>;
  route: string; airline: string; horizon: number;
  onRoute: (route: string) => void; onAirline: (airline: string) => void; onHorizon: (horizon: number) => void; onSource: (source: string) => void;
  onNavigate: (view: Destination) => void; onNotice: (text: string) => void;
};

/** Words rise out of a mask. Assistive technology receives one plain string. */
function Rise({ children }: { children: string }) {
  return <><span className="sr-only">{children}</span><span className="rise" aria-hidden="true">{children.split(" ").map((word, i) => <span key={`${word}-${i}`}><i style={{ transitionDelay: `${i * 55}ms` }}>{word}</i></span>)}</span></>;
}

export default function Flight({ data, history, world, loading, entered, routeOptions, route, airline, horizon, onRoute, onAirline, onHorizon, onSource, onNavigate, onNotice }: Props) {
  const root = useRef<HTMLDivElement>(null), labels = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0), [holding, setHolding] = useState(true), [day, setDay] = useState<string | null>(null), [hovered, setHovered] = useState<string | null>(null), [table, setTable] = useState(false);
  const trend = data?.trend || [], latest = trend[trend.length - 1], reading = trend.find(p => p.date === day) || latest;
  const peak = trend.length > 1 ? trend.reduce((a, b) => b.index > a.index ? b : a) : null;
  const priced = data?.horizons.filter((h): h is { horizon: number; fare: number; date: string } => h.fare !== null) || [];
  const cheapest = priced.length > 1 ? priced.reduce((a, b) => b.fare < a.fare ? b : a) : null, dearest = priced.length > 1 ? priced.reduce((a, b) => b.fare > a.fare ? b : a) : null;
  const windowDates = new Set(priced.map(h => h.date)), bookedAhead = (h: { horizon: number; date: string }) => `booked ${h.horizon} ${h.horizon === 1 ? "day" : "days"} ahead${windowDates.size > 1 ? ` on ${dateLabel(h.date)}` : ""}`;
  const first = history[0], last = history[history.length - 1];
  const cities = useMemo(() => { const m = new Map<string, { code: string; name: string; xy: [number, number] }>(); for (const r of data?.routes || []) { m.set(r.origin, { code: r.origin, name: r.origin_name, xy: r.origin_xy }); m.set(r.destination, { code: r.destination, name: r.destination_name, xy: r.destination_xy }); } return [...m.values()]; }, [data]);

  useEffect(() => { setDay(null); setHovered(null); }, [data]);
  useEffect(() => { world?.setDay(day); }, [world, day]);
  useEffect(() => { world?.setHover(hovered); }, [world, hovered]);

  // Native scroll drives the flight. Each chapter holds, then hands over in the last screen.
  useEffect(() => {
    const update = () => {
      const sections = [...(root.current?.querySelectorAll<HTMLElement>("[data-chapter]") || [])], vh = innerHeight, y = scrollY; let value = 0;
      sections.forEach((section, i) => {
        const top = section.offsetTop, next = sections[i + 1]?.offsetTop; if (y < top - vh * .9 && i) return;
        const arrive = i ? i - .14 : 0, leave = next === undefined ? i : i + .14;
        if (y >= top || !i) {
          const handover = (next ?? top + section.offsetHeight) - vh * .95;
          value = y < handover || next === undefined ? arrive + (leave - arrive) * Math.min(1, Math.max(0, (y - top) / Math.max(1, handover - top))) : leave + (i + 1 - .14 - leave) * Math.min(1, (y - handover) / (vh * .95));
        }
      });
      world?.setScroll(value); const index = Math.round(value); setActive(index); setHolding(Math.abs(value - index) < .24);
      const landing = root.current?.querySelector(".landing"); document.documentElement.dataset.landing = String(!!landing && landing.getBoundingClientRect().top < -innerHeight * .1);
      document.documentElement.dataset.tone = value > 2.5 ? "night" : "day";
    };
    update(); addEventListener("scroll", update, { passive: true }); addEventListener("resize", update);
    return () => { removeEventListener("scroll", update); removeEventListener("resize", update); };
  }, [world, data]);

  // Labels follow projected points each frame, without a React render.
  useEffect(() => {
    if (!world) return;
    const place = (element: HTMLElement, anchor: Anchor | null, shown: number) => {
      const on = anchor && anchor.visible ? shown : 0; element.style.opacity = String(on); element.style.visibility = on > .02 ? "visible" : "hidden";
      if (anchor && on > .02) element.style.transform = `translate3d(${anchor.x.toFixed(1)}px,${anchor.y.toFixed(1)}px,0)`;
    };
    world.onFrame = w => {
      const layer = labels.current; if (!layer || !data) return;
      const strength = (chapter: number) => Math.min(1, Math.max(0, (w.presence(chapter) - .3) * 5));
      const network = strength(1), index = strength(2), windows = strength(3);
      layer.querySelectorAll<HTMLElement>("[data-city]").forEach((e, i) => cities[i] && place(e, w.cityAnchor(cities[i].code, cities[i].xy), network));
      layer.querySelectorAll<HTMLElement>("[data-arc]").forEach((e, i) => data.routes[i] && place(e, w.routeAnchor(data.routes[i]), network));
      layer.querySelectorAll<HTMLElement>("[data-top]").forEach((e, i) => place(e, w.windowAnchor(i, true), windows));
      layer.querySelectorAll<HTMLElement>("[data-foot]").forEach((e, i) => place(e, w.windowAnchor(i, false), windows));
      const marker = layer.querySelector<HTMLElement>("[data-day]"); if (marker) place(marker, day ? w.dayAnchor(day) : null, index);
      const base = layer.querySelector<HTMLElement>("[data-base]"); if (base) place(base, w.baseAnchor(), index);
    };
    return () => { world.onFrame = null; };
  }, [world, data, cities, day]);

  useEffect(() => {
    if (!world || active !== 2) return;
    const move = (event: PointerEvent) => {
      if (event.pointerType === "touch" || event.clientY < innerHeight * .32 || !(event.target instanceof Element) || event.target.closest("button,select,input,a,dialog")) return;
      const next = world.nearestDay(event.clientX); if (next) setDay(next);
    };
    addEventListener("pointermove", move, { passive: true }); return () => removeEventListener("pointermove", move);
  }, [world, active]);

  const jump = (index: number) => {
    const section = root.current?.querySelectorAll<HTMLElement>("[data-chapter]")[index]; if (!section) return;
    scrollTo({ top: section.offsetTop + (index ? innerHeight * .25 : 0), behavior: isMotionEnabled() ? "smooth" : "instant" });
  };
  const chapter = (index: number, children: ReactNode, className = "") =>
    <section id={IDS[index]} data-chapter={index} className={`chapter chapter-${index} ${className}`} data-on={entered && holding && active === index} aria-label={CHAPTER_NAMES[index]}><div className="stage">{children}</div></section>;

  const empty = data?.data_mode === "empty", demo = data?.data_mode === "demo";
  return <div className="flight" ref={root} aria-busy={loading}>
    <div className="world-labels" ref={labels}>
      {cities.map(c => <span className="city" data-city={c.code} key={c.code} aria-hidden="true">{c.name}</span>)}
      {data?.routes.map(r => <span className="fare-tag" data-arc={r.route} key={r.route} aria-hidden="true" data-dim={!!hovered && hovered !== r.route} data-none={!r.available}>{r.available ? money(r.fare) : "No fare"}</span>)}
      {data?.horizons.map(h => <span className="window-fare" data-top={h.horizon} data-on={h.horizon === data.horizon} key={`t${h.horizon}`} aria-hidden="true">{h.fare === null ? "No fare" : money(h.fare)}</span>)}
      {data?.horizons.map(h => <span className="window-foot" data-foot={h.horizon} key={`f${h.horizon}`}><button type="button" aria-pressed={horizon === h.horizon} aria-label={`${h.horizon} ${h.horizon === 1 ? "day" : "days"} before departure, ${h.fare === null ? "no fare recorded" : `average ${money(h.fare)}`}`} onClick={() => onHorizon(h.horizon)}><strong>{h.horizon}</strong> {h.horizon === 1 ? "day" : "days"}</button></span>)}
      {reading && <span className="day-flag" data-day aria-hidden="true"><b>{number(reading.index)}</b>{dateLabel(reading.date)}</span>}
      <span className="base-flag" data-base aria-hidden="true">100 {data?.base_end !== data?.base_start ? "over" : "on"} {baseLabel(data)}</span>
    </div>

    <nav className="rail" aria-label="Chapters">{CHAPTER_NAMES.map((name, i) => <button type="button" key={name} aria-current={active === i ? "step" : undefined} onClick={() => jump(i)}><span>{name}</span><i/></button>)}</nav>

    {chapter(0, <div className="copy copy-hero">
      <h1><Rise>What it costs to fly in India, every day.</Rise></h1>
      <p>{empty ? "No fares have been recorded yet. The index begins with the first collection." : data && latest ? <>Aerostat records airfares on {data.summary.total_routes === 1 ? "a major route" : `${data.summary.total_routes} major routes`} and turns them into one index. On {dateLabel(latest.date)} it read <strong>{number(latest.index)}</strong>, where {data.base_end !== data.base_start ? "the average for " : ""}{baseLabel(data)} is 100.</> : "Aerostat records airfares on major domestic routes and turns them into one daily index."}</p>
      <div className="actions"><button className="button button-solid" onClick={() => onNavigate("routes")}>Find a fare<Icon name="arrow" size={17}/></button><button className="button button-line" onClick={() => jump(1)}>Follow the flight</button></div>
      {demo && <p className="demo-flag">Demonstration data. Every fare on this page is simulated.</p>}
    </div>)}

    {chapter(1, <div className="copy copy-side">
      <h2><Rise>{data?.routes.length === 1 ? "One route, on its own." : `${["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"][data?.routes.length ?? 5] ?? data?.routes.length} routes carry the index.`}</Rise></h2>
      <p>Each arc is a route. The higher it climbs, the higher its median fare {data ? `${data.horizon} ${data.horizon === 1 ? "day" : "days"} before departure` : ""}. A dashed line had no fare recorded on {dateLabel(data?.latest_date)}.</p>
      <ul className="route-list">{data?.routes.map(r => <li key={r.route}><button type="button" aria-pressed={route === r.route} onPointerEnter={() => setHovered(r.route)} onPointerLeave={() => setHovered(null)} onFocus={() => setHovered(r.route)} onBlur={() => setHovered(null)} onClick={() => onRoute(route === r.route ? "ALL" : r.route)}><span>{r.origin_name} to {r.destination_name}</span><b>{r.available ? money(r.fare) : "No fare"}</b></button></li>)}</ul>
      <div className="actions">{route !== "ALL" ? <button className="button button-line" onClick={() => onRoute("ALL")}>Show all routes</button> : <button className="button button-line" onClick={() => onNavigate("routes")}>Search every airport<Icon name="arrow" size={17}/></button>}</div>
    </div>)}

    {chapter(2, <>
      <div className="copy copy-top"><h2><Rise>{trend.length > 1 ? `${trend.length} days of fares, as a mountain range.` : "The index starts with one day."}</Rise></h2>
        <div className="reading" aria-live="polite"><strong>{number(reading?.index)}</strong><span>{reading ? <>{dateLabel(reading.date)}<br/>{routesRead(reading)}</> : "No index recorded"}</span></div></div>
      <div className="copy copy-floor">
        {peak && <p>The summit is {number(peak.index)}, recorded on {dateLabel(peak.date)}{peak.coverage < peak.total_routes && <strong> from only {peak.coverage} of {peak.total_routes} routes, so treat it with caution</strong>}. The dashed line is 100, {data?.base_end !== data?.base_start ? "the average of the first full week" : "the first day of collection"}.{data?.missing_airlines.length ? <strong> {data.missing_airlines.map(airlineName).join(" and ")} had no fares on the latest day, so its index is provisional.</strong> : null}</p>}
        <div className={`index-controls${(data?.index_sources.length || 0) > 1 ? " with-series" : ""}`}>
          {trend.length > 1 && <label className="day-slider"><span>Inspect a day</span><input type="range" min={0} max={trend.length - 1} value={Math.max(0, trend.findIndex(p => p.date === reading?.date))} aria-valuetext={reading ? `${dateLabel(reading.date)}, index ${number(reading.index)}` : undefined} onChange={e => setDay(trend[Number(e.target.value)].date)}/></label>}
          <label><span>Route</span><select aria-label="Route" value={route} onChange={e => onRoute(e.target.value)}><option value="ALL">All routes</option>{routeOptions.map(r => <option key={`${r.origin}-${r.destination}`} value={`${r.origin}-${r.destination}`}>{r.origin_name} to {r.destination_name}</option>)}</select></label>
          <label><span>Airline</span><select aria-label="Airline" value={airline} onChange={e => onAirline(e.target.value)}><option value="ALL">All airlines</option>{(data?.available_airlines || []).map(code => <option value={code} key={code}>{airlineName(code)}</option>)}</select></label>
          {(data?.index_sources.length || 0) > 1 && <label><span>Series</span><select aria-label="Index series" value={data?.source || ""} onChange={e => onSource(e.target.value)}>{data!.index_sources.map(id => <option key={id} value={id}>{seriesName(id)}</option>)}</select></label>}
          <button className="button button-line" onClick={() => setTable(true)} disabled={!trend.length}>See the data</button>
        </div>
      </div>
    </>)}

    {chapter(3, <div className="copy copy-top copy-split">
      <h2><Rise>The same seat, five different lead times.</Rise></h2>
      <p>{cheapest && dearest ? `${windowDates.size > 1 ? "In the latest collections" : `On ${dateLabel(cheapest.date)}`}, fares averaged ${money(cheapest.fare)} ${bookedAhead(cheapest)} and ${money(dearest.fare)} ${bookedAhead(dearest)}. Each column is a different departure date, so they are never mixed. Pick one to recalculate everything.` : "Too few booking windows have fares to compare on this date."}</p>
      <div className="window-fallback">{data?.horizons.map(h => <button type="button" className="button button-line" key={h.horizon} aria-pressed={horizon === h.horizon} onClick={() => onHorizon(h.horizon)}>{h.horizon} {h.horizon === 1 ? "day" : "days"}, {money(h.fare)}</button>)}</div>
    </div>)}

    {chapter(4, <div className="copy copy-side">
      <h2><Rise>Twelve years, one turn at a time.</Rise></h2>
      <p>India’s official airfare CPI, published monthly by MoSPI. One turn is one year, and a wider ring means higher fares. {first && last ? <>It moved from <strong>{number(first.index)}</strong> in {dateLabel(first.date, true)} to <strong>{number(last.index)}</strong> in {dateLabel(last.date, true)}, where 2012 is 100.</> : null}</p>
      <p>It is a separate series from the Aerostat index. Months that were never published are left as breaks in the line.</p>
      <div className="actions"><button className="button button-line" onClick={() => onNavigate("history")}>Open the full record<Icon name="arrow" size={17}/></button></div>
    </div>)}

    <section className="landing" aria-label="Continue">
      <nav aria-label="Research pages">{([["routes", "Find a fare", "Recorded quotes between any two airports"], ["history", "Official history", "MoSPI airfare CPI, month by month"], ["quality", "Data quality", "What was collected, and what was missed"], ["method", "Method", "How a fare becomes an index"]] as const).map(([id, title, text]) => <button type="button" key={id} onClick={() => onNavigate(id)}><span>{title}</span><small>{text}</small><Icon name="arrow" size={26}/></button>)}</nav>
      <p className="colophon">{data?.source_ids.length ? `Fares from ${data.source_ids.map(sourceName).join(", ")}. ` : ""}Aerostat is a research index, not an official CPI release. Quotes can differ at checkout. The airliner and clouds are illustrative; the map relief is texture, not elevation.</p>
    </section>

    <Dialog open={table} onClose={() => setTable(false)} title="Index readings" className="data-dialog">{data && <><div className="data-dialog-head"><p>{data.route === "ALL" ? "All routes" : data.route}, {data.airline === "ALL" ? "all airlines" : airlineName(data.airline)}, {data.horizon} {data.horizon === 1 ? "day" : "days"} before departure. {data.base_end !== data.base_start ? "The average for " : ""}{baseLabel(data)} is 100.</p><button className="button button-solid" onClick={() => { exportIndex(data); onNotice("Index CSV downloaded with the active filters."); }}><Icon name="download" size={16}/>Download CSV</button></div>
      <Suspense fallback={<div className="chart-loading" role="status">Loading the chart</div>}><TrendChart points={trend} selectedDate={day}/></Suspense>
      <div className="values-scroll" tabIndex={0} role="region" aria-label="Recorded values"><table><thead><tr><th>Date</th><th>Index</th><th>Routes matched</th></tr></thead><tbody>{[...trend].reverse().map(p => <tr key={p.date} className={p.date === day ? "selected-observation" : ""}><td>{dateLabel(p.date)}</td><td>{number(p.index)}</td><td>{p.coverage} of {p.total_routes}{p.estimated ? `, ${p.estimated} estimated` : ""}</td></tr>)}</tbody></table></div></>}</Dialog>
  </div>;
}
