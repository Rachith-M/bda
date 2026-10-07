import { useId, useState } from "react";
import Icon from "./Icon";
import { AIRPORT_POSITIONS, INDIA_PATH, INDIA_VIEWBOX, airportPosition } from "./atlasGeometry";
import { money } from "./lib";
import type { RouteRow } from "./types";
const airports = Object.entries(AIRPORT_POSITIONS).map(([code,[x,y]]) => ({code,x,y,dx:code === "BOM" ? -10 : 3,dy:1}));
const land = INDIA_PATH;
export default function RouteMap({ routes, selected, onSelect }: { routes: RouteRow[]; selected: string; onSelect: (route: string) => void }) {
  const id = useId().replaceAll(":", "");
  const [hoveredRoute, setHovered] = useState<string | null>(null);
  const hovered = routes.find(route => route.route === hoveredRoute);
  const available = routes.filter(r => r.available).length;
  return <section className="network-panel" aria-label="Domestic route network">
    <div className="network-heading"><div><span className="eyebrow">DOMESTIC ROUTE SAMPLE</span><h2>The observed network.</h2></div><span className="network-tag"><span className="status-dot"/>INDIA</span></div>
    <div className="network-map"><div className="map-cross cross-one">+</div><div className="map-cross cross-two">+</div>
      <svg viewBox={INDIA_VIEWBOX} className="india-map" aria-label="Schematic map of the configured Indian domestic routes">
        <defs><pattern id={`${id}-dots`} width="2" height="2" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".22" fill="#6e93bd"/></pattern><linearGradient id={`${id}-land`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#405773"/><stop offset="1" stopColor="#27394f"/></linearGradient><radialGradient id={`${id}-glow`}><stop stopColor="#7093ca" stopOpacity=".14"/><stop offset="1" stopColor="#7093ca" stopOpacity="0"/></radialGradient></defs>
        <circle cx="54" cy="49" r="44" fill={`url(#${id}-glow)`}/>{[20, 32, 44].map(r => <circle key={r} cx="54" cy="49" r={r} fill="none" stroke="#6589b8" strokeOpacity=".09" strokeWidth=".25"/>)}
        <path d={land} transform="translate(0 1.2)" fill="#1d2e45" stroke="#7196bf" strokeWidth=".35"/>
        <path d={land} fill={`url(#${id}-land)`} stroke="#a2b6cf" strokeOpacity=".4" strokeWidth=".35"/><path d={land} fill={`url(#${id}-dots)`} opacity=".6"/>
        {routes.map(r => { const [x1,y1] = airportPosition(r.origin,r.origin_xy); const [x2,y2] = airportPosition(r.destination,r.destination_xy); const path = `M${x1} ${y1} Q${(x1+x2)/2+6} ${(y1+y2)/2-8} ${x2} ${y2}`; return <g key={r.route} data-route={r.route} className={`map-route ${selected === r.route ? "selected" : ""} ${r.available ? "available" : "unavailable"}`} tabIndex={0} role="button" aria-pressed={selected === r.route} aria-label={`Select ${r.origin_name} to ${r.destination_name}${r.available ? "" : ", no fare observed"}`} onMouseEnter={() => setHovered(r.route)} onMouseLeave={() => setHovered(null)} onFocus={() => setHovered(r.route)} onBlur={() => setHovered(null)} onClick={() => onSelect(selected === r.route ? "ALL" : r.route)} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(selected === r.route ? "ALL" : r.route); } }}><title>{r.origin} → {r.destination} · {r.available ? "Fare observed" : "No quote"}</title><path className="route-hitbox" d={path}/><path className="route-arc" d={path}/>{r.available && <path className="route-current" d={path} aria-hidden="true"/>}</g>; })}
        {airports.map(a => <g key={a.code} className="airport"><circle cx={a.x} cy={a.y} r="2.2" fill="#efc58d" fillOpacity=".1"/><circle cx={a.x} cy={a.y} r=".85" fill="#efc58d" stroke="#0c1729" strokeWidth=".3"/><text x={a.x+a.dx} y={a.y+a.dy} fill="#e9dbca" fontSize="2.8" fontFamily="DM Mono, Consolas, monospace">{a.code}</text></g>)}
        <path d="M22 83v-6m-1.5 2 1.5-2 1.5 2" stroke="#9cb4d2" fill="none" strokeWidth=".3"/><text x="20.9" y="75" fill="#9cb4d2" fontSize="2.5" fontFamily="DM Mono, Consolas, monospace">N</text>
      </svg><div className="map-coordinate">DOMESTIC<br/><span>NETWORK SCHEMATIC</span></div><div className="network-summary"><strong>{String(available).padStart(2,"0")}</strong><span>routes with<br/>observed fares</span><Icon name="globe" size={28}/></div>
      {hovered && <div className="network-route-preview" aria-live="polite"><span>{hovered.origin}<Icon name="arrow" size={13}/>{hovered.destination}</span><strong>{money(hovered.fare)}</strong><small>{hovered.available ? "Observed median fare" : "No fare observed"}</small></div>}
    </div><div className="network-footer"><span><i/>Click a route to focus</span><span>{routes.length} configured connections</span></div>
  </section>;
}
