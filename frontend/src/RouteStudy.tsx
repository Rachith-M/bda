import { useId } from "react";
import { airportPosition, INDIA_PATH, INDIA_VIEWBOX } from "./atlasGeometry";
import type { RouteRow } from "./types";

/** A miniature of the same calibrated geography, never a second route dataset. */
export default function RouteStudy({ route }: { route: RouteRow }) {
  const id = useId().replace(/:/g, "");
  const origin = airportPosition(route.origin, route.origin_xy);
  const destination = airportPosition(route.destination, route.destination_xy);
  const curve = `M${origin.join(" ")} Q${(origin[0] + destination[0]) / 2 + 9} ${(origin[1] + destination[1]) / 2 - 11} ${destination.join(" ")}`;
  return <span className="route-study" data-route-study={route.route} data-available={route.available} aria-hidden="true">
    <svg viewBox={INDIA_VIEWBOX}>
      <defs>
        <pattern id={`${id}-finish`} width="2.6" height="2.6" patternUnits="userSpaceOnUse" patternTransform="rotate(-18)">
          <path d="M0 0H2.6" stroke="#cbd6e1" strokeWidth=".12" opacity=".12"/>
        </pattern>
        <clipPath id={`${id}-contour`}><path d={INDIA_PATH}/></clipPath>
        <linearGradient id={`${id}-land`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#7292b4"/><stop offset=".45" stopColor="#263f5b"/><stop offset="1" stopColor="#101e32"/>
        </linearGradient>
        <linearGradient id={`${id}-route`} x1="0" y1="0" x2="1" y2="0">
          <stop stopColor="#fff0d3"/><stop offset="1" stopColor="#d0a470"/>
        </linearGradient>
      </defs>
      <g className="study-instrument">
        <rect x="5" y="2" width="91" height="97" rx="4.5" fill="#090f1a" stroke="#526274" strokeWidth=".6"/>
        <rect x="6.5" y="3.5" width="88" height="94" rx="3.5" fill="none" stroke="#98acbf" strokeWidth=".15"/>
        {[9,92].flatMap(y=>[9,92].map(x=><circle key={`${x}-${y}`} cx={x} cy={y} r=".65" fill="#79899b"/>))}
      </g>
      <g className="study-depth"><path d={INDIA_PATH} transform="translate(0 5)"/><path d={INDIA_PATH} transform="translate(0 2.5)"/></g>
      <g className="study-surface">
        <path className="study-land" d={INDIA_PATH} fill={`url(#${id}-land)`}/>
        <rect x="0" y="0" width="100" height="104" clipPath={`url(#${id}-contour)`} fill={`url(#${id}-finish)`}/>
        <path className="study-connection" d={curve} stroke={`url(#${id}-route)`}/>
        {route.available && <path className="study-signal" d={curve} pathLength="100"/>}
        {[origin, destination].map((point, i) => <g key={i} transform={`translate(${point.join(" ")})`}>
          <circle className="study-aperture" r="4.1"/><circle className="study-airport" r="1.3"/>
        </g>)}
      </g>
    </svg>
    <span className="study-rule"/><span className="study-caption">INDIA / {route.origin}—{route.destination}</span>
  </span>;
}
