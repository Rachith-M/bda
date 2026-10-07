import { lazy, Suspense } from "react";
import Icon from "./Icon";
import LightStudy from "./LightStudy";
import RouteExplorer from "./RouteExplorer";
import BookingWindows from "./BookingWindows";
import { dateLabel, money, number, sourceName } from "./lib";
import type { DashboardData } from "./types";

const TrendChart = lazy(() => import("./TrendChart"));

type Props = {
  data: DashboardData;
  loading: boolean;
  points: DashboardData["trend"];
  range: number | null;
  onRange: (range: number | null) => void;
  onRoute: (route: string) => void;
  onHorizon: (horizon: number) => void;
  onNavigate: (view: "history" | "quality" | "method") => void;
};

export default function Overview({ data, loading, points, range, onRange, onRoute, onHorizon, onNavigate }: Props) {
  const fares = data.routes.filter(r => r.fare !== null);
  const representative = fares.length ? fares.reduce((sum, r) => sum + r.fare!, 0) / fares.length : null;
  const carriers = new Set(data.routes.flatMap(r => r.airlines));
  const change = data.summary.change_points;
  return <div className={`view-content ${loading ? "refreshing" : ""}`} aria-busy={loading}>
    <div className="monitor-stage">
      <section className="signal-panel" aria-label="Daily research airfare index">
        <div className="signal-heading"><span className="eyebrow">01 / THE DAILY SIGNAL</span><span className="signal-scope">{data.route === "ALL" ? "Route basket" : data.route}<span>·</span>T+{data.horizon}</span></div>
        <div className="signal-main">
          <div className="signal-number"><h2>Research airfare index</h2><div className="index-display">{number(data.summary.index)}<span>INDEX</span></div><div className="index-change"><span className={`change-pill ${change != null && change < 0 ? "lower" : ""}`}><Icon name={change != null && change < 0 ? "down" : "up"} size={14}/>{change === null ? "Reference day" : `${change > 0 ? "+" : ""}${number(change)} pts`}</span><span>{change === null ? "First comparable observation" : "vs previous observation"}</span></div><div className="metric-base">{dateLabel(data.reference_date)} = 100</div></div>
          <div className="trajectory-panel"><div className="signal-chart-heading"><h3>Index trajectory</h3><div className="segmented" role="group" aria-label="Index time range">{[{label:"7D",value:7},{label:"30D",value:30},{label:"All",value:null}].map(r => <button key={r.label} aria-pressed={range === r.value} className={range === r.value ? "active" : ""} onClick={() => onRange(r.value)}>{r.label}</button>)}</div></div><Suspense fallback={<div className="chart-loading" role="status">Loading the measured trajectory…</div>}><TrendChart points={points} tone="dark"/></Suspense><div className="signal-chart-footer"><span><i/>Measured index</span><span>{points.length} observed days</span></div></div>
        </div>
        <section className="metric-grid" aria-label="Snapshot metrics"><article className="metric-card"><div className="metric-label">Representative fare<Icon name="plane" size={16}/></div><div className="metric-value">{money(representative)}</div><p>Average of observed route medians</p></article><article className="metric-card"><div className="metric-label">Matched route coverage<Icon name="route" size={16}/></div><div className="metric-value">{data.summary.coverage}<span> / {data.summary.total_routes}</span></div><p>Routes comparable to their reference</p></article><article className="metric-card"><div className="metric-label">Valid observations<Icon name="shield" size={16}/></div><div className="metric-value">{data.summary.valid_quotes.toLocaleString("en-IN")}</div><p>{carriers.size} observed airlines · {data.summary.observations} records</p></article></section>
        <details className="chart-values"><summary>Inspect the exact index values<Icon name="chevron" size={14}/></summary><div className="values-scroll"><table><thead><tr><th>Date</th><th>Index</th><th>Matched routes</th></tr></thead><tbody>{points.map(p => <tr key={p.date}><td>{dateLabel(p.date)}</td><td>{number(p.index)}</td><td>{p.coverage} / {p.total_routes}</td></tr>)}</tbody></table></div></details>
      </section>
    </div>
    <div className="section-heading"><span className="eyebrow">02 / FARE STRUCTURE</span><span>Different windows. Separate comparisons.</span></div>
    <div className="secondary-grid"><BookingWindows data={data} onSelect={onHorizon}/><section className="insight-panel"><div className="insight-top"><span className="eyebrow">THE LONGER VIEW</span><Icon name="history" size={22}/></div><h2>A daily signal.<br/>A decade of context.</h2><p>Step back with the official monthly airfare CPI. Explore published values, time periods and gaps.</p><div className="benchmark-identity"><LightStudy tone="amber"/><span>MoSPI</span><span>MONTHLY CPI<br/>2012 = 100</span></div><button className="button button-dark" onClick={() => onNavigate("history")}>Explore historical benchmark<Icon name="arrow" size={16}/></button><small>Independent of the daily research index</small></section></div>
    <div className="section-heading"><span className="eyebrow">03 / ROUTE INTELLIGENCE</span><span>From the network to the individual fare.</span></div>
    <RouteExplorer data={data} onSelect={onRoute} compact/>
    <div className="scope-note"><Icon name="info" size={17}/><p>{data.source_ids.map(sourceName).join(", ")} · Search quotes from a configured domestic sample. Equal route weights. This is a research index, not an official CPI release.</p><button onClick={() => onNavigate("method")}>Read the method<Icon name="arrow" size={15}/></button></div>
  </div>;
}
