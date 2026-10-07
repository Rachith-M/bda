import Icon from "./Icon";
import { money } from "./lib";
import type { DashboardData } from "./types";

export default function BookingWindows({ data, onSelect }: { data: DashboardData; onSelect: (horizon: number) => void }) {
  const max = Math.max(1, ...data.horizons.map(h => h.fare ?? 0));
  const available = data.horizons.filter((h): h is { horizon: number; fare: number } => h.fare !== null);
  const lowest = available.length ? available.reduce((a, b) => a.fare < b.fare ? a : b) : null;
  return <section className="surface booking-panel">
    <div className="panel-heading"><div><h2>The booking-window profile</h2><p>Average route medians in the latest snapshot.</p></div><span className="panel-icon"><Icon name="clock"/></span></div>
    <div className="booking-columns">{data.horizons.map(h => <button key={h.horizon} type="button" aria-pressed={data.horizon === h.horizon} className={`booking-column ${data.horizon === h.horizon ? "active" : ""}`} onClick={() => onSelect(h.horizon)}><span className="booking-column-label">T+{h.horizon}</span><strong>{money(h.fare)}</strong><div className="booking-column-track" aria-hidden="true"><span style={{ height: `${h.fare === null ? 0 : h.fare / max * 100}%` }}/></div><small>{h.horizon} days ahead</small>{data.horizon === h.horizon && <span className="booking-selected"><Icon name="check" size={12}/></span>}</button>)}</div>
    <div className="booking-note"><Icon name="info" size={15}/><span>{lowest ? `Lowest observed average: T+${lowest.horizon}. Each window refers to a different departure date.` : "No comparable fares in this snapshot."}</span></div>
  </section>;
}
