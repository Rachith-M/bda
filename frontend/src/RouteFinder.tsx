import { useId } from "react";
import Icon from "./Icon";
import { dateLabel, money, quoteMoney } from "./lib";
import type { DashboardData, RouteRow } from "./types";
import { DEFAULT_FINDER, validBudget, quoted, type FinderFilters } from "./routeDiscovery";

type Props = { data:DashboardData; filters:FinderFilters; onChange:(filters:FinderFilters)=>void; savedCount:number; onBrowseAll?:()=>void; airports?:Array<{code:string;city:string}>; national?:boolean };
export default function RouteFinder({data,filters,onChange,savedCount,onBrowseAll,airports:directory,national=false}:Props) {
  const listId=useId(),helpId=useId(),budgetError=useId();
  const airports=new Map<string,string>();
  data.routes.forEach(r=>{airports.set(r.origin,r.origin_name);airports.set(r.destination,r.destination_name);});
  directory?.forEach(a=>airports.set(a.code,a.city));
  const update=(change:Partial<FinderFilters>)=>onChange({...filters,...change});
  const active=JSON.stringify(filters)!==JSON.stringify(DEFAULT_FINDER);
  return <div className="route-finder">
    <div className="finder-heading"><div><span className="eyebrow">ROUTE FINDER / INDIA</span><h2>Where would you like to look?</h2><p>One connection in mind, or somewhere within reach.</p></div><span className="finder-snapshot"><Icon name="clock" size={14}/>{dateLabel(data.latest_date)}<b>T+{data.horizon}</b></span></div>
    <div className="finder-fields">
      <label><span>FROM</span><input aria-label="Departure city or airport" list={listId} value={filters.from} placeholder="Any origin" onChange={e=>update({from:e.target.value})} autoComplete="off"/></label>
      <button className="finder-swap" aria-label="Swap origin and destination" disabled={!filters.from&&!filters.to} onClick={()=>update({from:filters.to,to:filters.from})}><Icon name="sort" size={18}/></button>
      <label><span>TO</span><input aria-label="Arrival city or airport" list={listId} value={filters.to} placeholder="Anywhere in this network" onChange={e=>update({to:e.target.value})} autoComplete="off"/></label>
      <label><span>MAXIMUM QUOTED FARE / â‚¹</span><input aria-label="Maximum quoted fare" type="number" min="0" step="any" inputMode="decimal" value={filters.budget} placeholder="Any budget" onChange={e=>update({budget:e.target.value})} aria-invalid={!validBudget(filters.budget)||undefined} aria-describedby={!validBudget(filters.budget)?budgetError:helpId}/></label>
      <datalist id={listId}>{[...airports].sort((a,b)=>a[1].localeCompare(b[1])).map(([code,city])=><option key={code} value={code}>{city}</option>)}</datalist>
    </div>
    {!validBudget(filters.budget)&&<p id={budgetError} className="finder-error" role="alert">Enter a budget of zero or more.</p>}
    <div className="finder-shortcuts" role="group" aria-label="Route discovery shortcuts">
      <button aria-pressed={filters.sort==="quote-asc"&&filters.availability==="observed"} onClick={()=>update({sort:"quote-asc",availability:"observed"})}><Icon name="spark" size={15}/>Lowest quoted fares</button>
      <button aria-pressed={filters.savedOnly} onClick={()=>update({savedOnly:!filters.savedOnly})}><Icon name="book" size={15}/>Saved routes<span>{savedCount}</span></button>
      <label className="finder-availability"><span>Show</span><select aria-label="Route availability" value={filters.availability} onChange={e=>update({availability:e.target.value})}><option value="all">{national?"All candidate pairs":"All routes"}</option><option value="observed">With quotes</option><option value="missing">Without quotes</option>{national&&<option value="uncollected">Never collected</option>}</select></label>
      {active&&<button className="finder-reset" onClick={()=>onChange({...DEFAULT_FINDER})}><Icon name="close" size={14}/>Reset finder</button>}
    </div>
    <p id={helpId} className="finder-note">Budget and lowest-fare discovery use the lowest observed quote in this snapshot. Route medians and the research index stay separate. Search prices may differ at checkout.</p>
    {data.route!=="ALL"&&<div className="finder-scope"><Icon name="filter" size={15}/><span>Searching {data.route} only, within the active airline and booking window.</span>{onBrowseAll&&<button onClick={onBrowseAll}>Browse all routes<Icon name="arrow" size={14}/></button>}</div>}
  </div>;
}

export function RouteComparison<T extends Pick<RouteRow,"route"|"origin"|"destination"|"origin_name"|"destination_name"|"lowest_fare"|"fare"|"airlines"|"available">>({routes,data,onRemove,onClear,onInspect}:{routes:T[];data:DashboardData;onRemove:(code:string)=>void;onClear:()=>void;onInspect:(route:T,element:HTMLElement)=>void}) {
  return <section className="route-comparison" aria-label="Route comparison">
    <div className="comparison-heading"><div><span className="eyebrow">SIDE BY SIDE / {routes.length} OF 3</span><h3>Compare the connections.</h3></div><button className="text-button" onClick={onClear}>Clear comparison<Icon name="close" size={14}/></button></div>
    <p>Same snapshot Â· {dateLabel(data.latest_date)} Â· T+{data.horizon} Â· {data.airline==="ALL"?"All observed airlines":data.airline}</p>
    <div className="comparison-cards">{routes.map(r=><article key={r.route}><div><button className="comparison-route" onClick={e=>onInspect(r,e.currentTarget)}>{r.origin}<Icon name="arrow" size={14}/>{r.destination}</button><button className="icon-button" aria-label={`Remove ${r.route} from comparison`} onClick={()=>onRemove(r.route)}><Icon name="close" size={14}/></button></div><span>{r.origin_name} to {r.destination_name}</span><dl><div><dt>Lowest quote</dt><dd>{quoteMoney(quoted(r)?r.lowest_fare:null)}</dd></div><div><dt>Route median</dt><dd>{money(r.fare)}</dd></div><div><dt>Observed airlines</dt><dd>{r.airlines.length}</dd></div></dl>{!quoted(r)&&<small>No quote available in this snapshot.</small>}</article>)}</div>
  </section>;
}
