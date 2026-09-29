import type { RouteRow } from "./types";

const airports: Record<string, { x: number; y: number; label: string }> = {
  DEL: { x: 53, y: 29, label: "DEL" },
  BOM: { x: 37, y: 57, label: "BOM" },
  BLR: { x: 54, y: 77, label: "BLR" },
  CCU: { x: 78, y: 52, label: "CCU" },
  HYD: { x: 55, y: 63, label: "HYD" },
};

export default function RouteMap({ routes, selected }: { routes: RouteRow[]; selected: string }) {
  const active = selected === "ALL" ? routes : routes.filter(r => r.route === selected);
  return (
    <div className="map-stage">
      <div className="map-orbit orbit-one" />
      <div className="map-orbit orbit-two" />
      <div className="map-radar" />
      <svg className="india-map" viewBox="0 0 100 100" aria-label="Illustrative network of Indian flight routes" role="img">
        <defs>
          <linearGradient id="land" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#1b5368"/><stop offset="1" stopColor="#0b2b3d"/></linearGradient>
          <filter id="glow"><feGaussianBlur stdDeviation="1.3" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
        </defs>
        <path className="land-outline" d="M47 8 L53 11 L59 8 L65 15 L68 20 L75 20 L79 26 L75 34 L83 38 L88 44 L84 51 L79 53 L77 59 L73 57 L69 61 L63 60 L61 67 L60 74 L56 82 L53 91 L49 86 L45 80 L42 72 L39 67 L35 62 L31 59 L33 52 L29 47 L33 42 L30 36 L34 32 L33 26 L39 23 L41 16 Z" />
        <path className="land-shine" d="M47 8 L53 11 L59 8 L65 15 L68 20 L75 20 L79 26 L75 34 L83 38 L88 44 L84 51 L79 53" />
        {active.map((r, i) => {
          const [x1, y1] = r.origin_xy;
          const [x2, y2] = r.destination_xy;
          const mx = (x1 + x2) / 2;
          const my = (y1 + y2) / 2 - 6 - i * 1.4;
          return <g key={r.route}>
            <path className="flight-path-halo" d={`M${x1} ${y1} Q${mx} ${my} ${x2} ${y2}`} />
            <path className="flight-path" d={`M${x1} ${y1} Q${mx} ${my} ${x2} ${y2}`} style={{ animationDelay: `${i * 180}ms` }} />
          </g>;
        })}
        {Object.values(airports).map(a => <g key={a.label} className="airport">
          <circle className="airport-pulse" cx={a.x} cy={a.y} r="2.4" />
          <circle className="airport-core" cx={a.x} cy={a.y} r=".8" />
          <text x={a.x + 2} y={a.y - 1.4}>{a.label}</text>
        </g>)}
      </svg>
      <div className="map-corner top-left">23° 04′ N<br/>77° 12′ E</div>
      <div className="map-corner bottom-right">INDIAN AIRSPACE<br/>ROUTE NETWORK / 005</div>
      <span className="map-label">DOMESTIC FLIGHT NETWORK</span>
    </div>
  );
}
