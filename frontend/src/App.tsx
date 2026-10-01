import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import RouteMap from "./RouteMap";
import type { DashboardData } from "./types";

const TrendChart = lazy(() => import("./TrendChart"));
const HistoricalBenchmark = lazy(() => import("./HistoricalBenchmark"));

const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000";
const ROUTES = [
  { value: "ALL", label: "All routes" },
  { value: "DEL-BOM", label: "Delhi → Mumbai" },
  { value: "DEL-BLR", label: "Delhi → Bengaluru" },
  { value: "BOM-BLR", label: "Mumbai → Bengaluru" },
  { value: "DEL-CCU", label: "Delhi → Kolkata" },
  { value: "BLR-HYD", label: "Bengaluru → Hyderabad" },
];
const HORIZONS = [1, 7, 15, 30, 45];
const AIRLINE_NAMES: Record<string, string> = {
  "6E": "IndiGo", AI: "Air India", IX: "Air India Express",
  QP: "Akasa Air", SG: "SpiceJet", S5: "Star Air",
};
const airlineLabel = (code: string) => AIRLINE_NAMES[code] ? `${AIRLINE_NAMES[code]} (${code})` : code;
const rupees = (value: number | null) => value === null ? "—" : `₹${Math.round(value).toLocaleString("en-IN")}`;
const indexText = (value: number | null) => value === null ? "—" : value.toFixed(1);
const dateText = (value: string | null) => value ? new Date(`${value}T00:00:00`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "No data";

function Icon({ name, size = 18 }: { name: "arrow" | "flight" | "crosshair" | "download"; size?: number }) {
  if (name === "flight") return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="m21 3-7.5 18-2.9-7.6L3 10.5 21 3Z"/><path d="m21 3-10.4 10.4"/></svg>;
  if (name === "crosshair") return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2"/><path d="M12 1v3M12 20v3M1 12h3M20 12h3"/></svg>;
  if (name === "download") return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M12 3v12m-4-4 4 4 4-4M4 17v4h16v-4"/></svg>;
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M5 19 19 5M8 5h11v11"/></svg>;
}

function exportSnapshot(data: DashboardData) {
  const rows = ["date,index,coverage,total_routes", ...data.trend.map(p => `${p.date},${p.index},${p.coverage},${p.total_routes}`)];
  const url = URL.createObjectURL(new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `aerostat-${data.route.toLowerCase()}-${data.airline.toLowerCase()}-t${data.horizon}-${data.latest_date || "empty"}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export default function App() {
  const [horizon, setHorizon] = useState(7);
  const [route, setRoute] = useState("ALL");
  const [airline, setAirline] = useState("ALL");
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    fetch(`${API_BASE}/api/dashboard?horizon=${horizon}&route=${route}&airline=${encodeURIComponent(airline)}`, { signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error(`API returned ${response.status}`);
        return response.json() as Promise<DashboardData>;
      })
      .then(result => { setData(result); setError(""); setLoading(false); })
      .catch(reason => {
        if (reason.name !== "AbortError") {
          setError("Could not reach the airfare API. Start the backend and seed the demo dataset.");
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [horizon, route, airline]);

  const positive = (data?.summary.change_points ?? 0) >= 0;
  const latestFare = useMemo(() => {
    const fares = (data?.routes || []).map(item => item.fare).filter((fare): fare is number => fare !== null);
    return fares.length ? Math.round(fares.reduce((a, b) => a + b, 0) / fares.length) : null;
  }, [data]);

  const chooseRoute = (nextRoute: string) => {
    if (nextRoute !== "ALL" && airline !== "ALL" && !data?.routes.find(item => item.route === nextRoute)?.airlines.includes(airline)) {
      setAirline("ALL");
    }
    setRoute(nextRoute);
  };

  return <div className="app-shell">
    <div className="noise-layer" />
    <div className="site-width">
      <header className="header">
        <a href="#top" className="brand" aria-label="Aerostat home">
          <span className="brand-mark"><span /></span>
          <span className="brand-word">AERO<span>STAT</span><small>INDIA / AIRFARE INTELLIGENCE</small></span>
        </a>
        <nav className="nav" aria-label="Main navigation">
          <a className="nav-active" href="#overview">Overview</a>
          <a href="#routes">Routes</a>
          <a href="#history">History</a>
          <a href="#method">Methodology</a>
        </nav>
        <div className="header-right"><span className="pulse-dot"/><span>RESEARCH SYSTEM</span><span className="header-code">SIH / 26056</span></div>
      </header>

      <main id="top">
        <section className="hero" id="overview">
          <div className="hero-copy">
            <div className="eyebrow"><span className="eyebrow-rule"/> THE PRICE OF MOVEMENT <span className="eyebrow-index">01 / 04</span></div>
            <h1>Every fare<br/>tells a <em>story.</em></h1>
            <p className="hero-description">A new lens on how India moves. Tracking airfare pressure across routes, carriers and booking windows.</p>
            <div className="hero-actions">
              <a className="primary-button" href="#analytics">Explore the index <Icon name="arrow" size={17}/></a>
              <span className="hero-micro"><Icon name="crosshair" size={15}/> 05 ROUTES · 05 WINDOWS · 01 SIGNAL</span>
            </div>
          </div>
          <div className="hero-map-wrap">
            <div className="hero-map-top"><span>FIG 01 — ROUTE INTELLIGENCE</span><span>IND / DOMESTIC</span></div>
            <RouteMap routes={data?.routes || []} selected={route}/>
          </div>
        </section>

        <div className="data-banner"><span className="banner-symbol">✦</span><strong>{data?.data_mode === "live" ? "LIVE SEARCH OBSERVATIONS" : "DEMO DATA — SIMULATED FARES"}</strong><span>{data?.data_mode === "live" ? `Source: ${data.source_ids.join(", ")}. Quotes are grouped by the airlines shown below.` : "Prototype index for research and demonstration. No demo fare was collected from an airline."}</span></div>

        {data?.latest_collection_has_no_index && <div className="collection-warning" role="status">Collection on {dateText(data.collection_date)} produced no comparable index point. The latest priced index is from {dateText(data.latest_date)}. Statuses: {Object.entries(data.collection_statuses).map(([status, count]) => `${status} ${count}`).join(", ")}.</div>}

        <section className="control-bar" aria-label="Index filters">
          <div className="control-heading"><span className="section-number">02 / INDEX MONITOR</span><h2>Airfare pulse<span className="accent-dot">.</span></h2></div>
          <div className="filters">
            <label className="route-select"><span>ROUTE</span><select value={route} onChange={event => chooseRoute(event.target.value)}>{ROUTES.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
            <label className="route-select"><span>AIRLINE</span><select value={airline} onChange={event => setAirline(event.target.value)}><option value="ALL">All observed airlines</option>{(data?.available_airlines || []).map(code => <option key={code} value={code}>{airlineLabel(code)}</option>)}</select></label>
            <div className="horizon-filter"><span>BOOKING WINDOW</span><div className="horizon-buttons">{HORIZONS.map(day => <button key={day} type="button" className={horizon === day ? "selected" : ""} onClick={() => { setHorizon(day); setAirline("ALL"); }}>T+{day}</button>)}</div></div>
          </div>
        </section>

        {error && <div className="state-message error-message">{error}<code>python -m app.seed_demo · python -m uvicorn app.api:app --reload</code></div>}
        {!error && loading && !data && <div className="state-message">Connecting to the index engine…</div>}
        {!error && data?.data_mode === "empty" && <div className="state-message">No observations yet. Run <code>python -m app.seed_demo</code> to load the labeled demo dataset.</div>}

        {data && data.data_mode !== "empty" && <>
          <section className="metric-grid" aria-label="Key metrics">
            <article className="metric-card lead-metric">
              <div className="metric-head"><span>SAMPLE AIRFARE INDEX</span><span className="metric-icon">↗</span></div>
              <div className="lead-value">{indexText(data.summary.index)}<span className="value-orbit"/></div>
              <div className="metric-bottom"><span className={`change-tag ${positive ? "up" : "down"}`}>{positive ? "↗" : "↘"} {data.summary.change_points === null ? "—" : `${Math.abs(data.summary.change_points).toFixed(1)} pts`}</span><span>vs previous observation</span></div>
            </article>
            <article className="metric-card"><div className="metric-head"><span>REPRESENTATIVE FARE</span><span className="metric-icon">₹</span></div><div className="metric-value">{rupees(latestFare)}</div><div className="metric-bottom muted">{airline === "ALL" ? "All observed airlines" : airlineLabel(airline)} · T+{horizon} window</div></article>
            <article className="metric-card"><div className="metric-head"><span>ROUTE COVERAGE</span><span className="metric-icon">⌁</span></div><div className="metric-value">{String(data.summary.coverage).padStart(2, "0")}<span className="metric-unit"> / {String(data.summary.total_routes).padStart(2, "0")}</span></div><div className="metric-bottom muted">Routes with matched valid fares</div></article>
            <article className="metric-card"><div className="metric-head"><span>LATEST SNAPSHOT</span><span className="metric-icon">◷</span></div><div className="metric-value date-value">{dateText(data.latest_date)}</div><div className="metric-bottom muted">{data.summary.valid_quotes} valid / {data.summary.observations} observations</div></article>
          </section>

          <section className="analytics-grid" id="analytics">
            <article className="panel trend-panel">
              <div className="panel-head"><div><span className="panel-kicker">SIGNAL / 001</span><h3>Index trajectory</h3><p>{data.trend.length < 2 ? "Daily movement appears after a second observed day." : "Movement against the first observed day, set to 100."}</p></div><div className="chart-key"><span/> APIx · T+{horizon}</div></div>
              <Suspense fallback={<div className="trend-chart" style={{ display: "grid", placeItems: "center", color: "#789ba9" }}>Loading trajectory…</div>}><TrendChart points={data.trend}/></Suspense>
              <div className="panel-foot"><span>REFERENCE · {dateText(data.reference_date)}</span><span>LAST UPDATE · {dateText(data.latest_date)}</span></div>
            </article>
            <article className="panel horizon-panel">
              <div className="panel-head"><div><span className="panel-kicker">SIGNAL / 002</span><h3>The booking curve</h3><p>How far ahead changes the fare.</p></div></div>
              <div className="horizon-graphic">
                {data.horizons.map((item, index) => {
                  const maxFare = Math.max(1, ...data.horizons.map(row => row.fare || 0));
                  return <div className={`horizon-row ${item.horizon === horizon ? "active" : ""}`} key={item.horizon} style={{ animationDelay: `${index * 70}ms` }}>
                    <span className="horizon-name">T+{String(item.horizon).padStart(2, "0")}</span>
                    <div className="bar-track"><div className="bar-fill" style={{ width: `${((item.fare || 0) / maxFare) * 100}%` }}/></div>
                    <span className="horizon-fare">{rupees(item.fare)}</span>
                  </div>;
                })}
              </div>
              <div className="panel-foot"><span>AVERAGE ROUTE REPRESENTATIVE FARE</span><span>INR</span></div>
            </article>
          </section>

          <Suspense fallback={<div className="state-message">Loading historical benchmark…</div>}><HistoricalBenchmark/></Suspense>

          <section className="routes-section" id="routes">
            <div className="section-heading"><div><span className="section-number">03 / ROUTE EXPLORER</span><h2>Inside the network<span className="accent-dot">.</span></h2></div><button className="text-button" type="button" onClick={() => exportSnapshot(data)}><Icon name="download" size={16}/> EXPORT INDEX CSV</button></div>
            <div className="route-table-wrap"><table className="route-table"><thead><tr><th>ROUTE</th><th>CITY PAIR</th><th>OBSERVED AIRLINES</th><th>REP. FARE</th><th>ROUTE INDEX</th><th>STATUS</th><th aria-label="Select route"/></tr></thead><tbody>{data.routes.map((item, index) => <tr key={item.route} onClick={() => { chooseRoute(item.route); document.getElementById("overview")?.scrollIntoView({ behavior: "smooth" }); }}><td><span className="route-number">0{index + 1}</span><strong>{item.route}</strong></td><td>{item.origin_name} <span className="city-arrow">→</span> {item.destination_name}</td><td><div className="airline-tags">{item.airlines.length ? item.airlines.map(code => <span key={code} title={airlineLabel(code)}>{code}</span>) : "—"}</div></td><td className="table-number">{rupees(item.fare)}</td><td className="table-number">{indexText(item.index)}</td><td><span className={`status-chip ${item.available ? "good" : "bad"}`}><span/>{item.available ? "OBSERVED" : "NO QUOTE"}</span></td><td><Icon name="arrow" size={16}/></td></tr>)}</tbody></table></div>
            <p className="table-caption">Airline codes identify carriers found in each route's current search results. Select an airline above to isolate its fares and index. Prices are simulated in demo mode.</p>
          </section>

          <section className="method-section" id="method">
            <div className="method-intro"><span className="section-number">04 / UNDER THE HOOD</span><h2>Trust the<br/><em>signal.</em></h2><p>Every index point is traceable to its route coverage, booking window, and underlying observation status.</p></div>
            <div className="method-cards">
              <div className="method-card"><span className="method-step">01 — COLLECT</span><h4>Observe the market</h4><p>Capture route, travel date, airline, fare breakdown, source, and collection time.</p></div>
              <div className="method-card"><span className="method-step">02 — STANDARDIZE</span><h4>Compare like with like</h4><p>Separate booking windows, validate payable fares, and exclude unavailable quotes from price calculations.</p></div>
              <div className="method-card"><span className="method-step">03 — INDEX</span><h4>Measure the change</h4><p>Match comparable carrier and fare categories with a declared reference day.</p></div>
            </div>
          </section>
        </>}
        {data?.data_mode === "empty" && <Suspense fallback={<div className="state-message">Loading historical benchmark…</div>}><HistoricalBenchmark/></Suspense>}
      </main>
      <footer className="footer"><div className="footer-brand">AEROSTAT<span> / INDIA</span></div><p>SIH26056 · Research prototype for airfare price observation</p><span>BUILT TO MAKE MOVEMENT MEASURABLE</span></footer>
    </div>
  </div>;
}

