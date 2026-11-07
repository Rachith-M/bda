import type { RouteRow } from "./types.ts";

export type RouteIdentity = Pick<RouteRow, "origin" | "destination" | "origin_name" | "destination_name">;
export type FinderFilters = { search: string; from: string; to: string; budget: string; availability: string; sort: string; savedOnly: boolean };
export const DEFAULT_FINDER: FinderFilters = { search:"", from:"", to:"", budget:"", availability:"all", sort:"route", savedOnly:false };
export const PAGE_SIZE = 12;
export const SCENE_ROUTE_LIMIT = 24;
export function sceneRoutes(routes:RouteRow[], focus:string|null) {
  if(routes.length<=SCENE_ROUTE_LIMIT)return routes;
  const sample=routes.slice(0,SCENE_ROUTE_LIMIT);
  const chosen=routes.find(r=>r.route===focus);
  if(chosen&&!sample.some(r=>r.route===chosen.route))sample[sample.length-1]=chosen;
  return sample;
}
const aliases: Record<string,string> = { bangalore:"bengaluru", bombay:"mumbai", calcutta:"kolkata", "new delhi":"delhi" };
const carriers: Record<string,string> = {"6E":"IndiGo",AI:"Air India",IX:"Air India Express",QP:"Akasa Air",SG:"SpiceJet",S5:"Star Air"};
export function normalize(value:string):string {
  let text=value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  for(const [alias,name] of Object.entries(aliases)) text=text.replace(new RegExp(`\\b${alias}\\b`,"g"),name);
  return text.replace(/[^a-z0-9]+/g," ").trim();
}
export function matchesAirport(code:string, city:string, query:string) {
  const terms=normalize(query).split(/\s+/).filter(Boolean);
  const text=normalize(`${code} ${city}`);
  return terms.every(term=>text.includes(term));
}
export function matchesRoute(route:RouteIdentity & {airlines?:string[]}, query:string):boolean {
  // An explicit separator means a directed connection. Unordered words search all fields.
  const directed=query.trim().replace(/^from\s+/i,"").split(/\s+to\s+|\s*[â†’â€“â€”>-]+\s*/i);
  if(directed.length===2 && directed.every(s=>s.trim()))
    return matchesAirport(route.origin,route.origin_name,directed[0]) && matchesAirport(route.destination,route.destination_name,directed[1]);
  if(/^from\s+/i.test(query))return matchesAirport(route.origin,route.origin_name,query.replace(/^from\s+/i,""));
  if(/^to\s+/i.test(query))return matchesAirport(route.destination,route.destination_name,query.replace(/^to\s+/i,""));
  const text=normalize(`${route.origin} ${route.destination} ${route.origin_name} ${route.destination_name} ${(route.airlines||[]).map(code=>`${code} ${carriers[code]||""}`).join(" ")}`);
  return normalize(query).split(/\s+/).filter(Boolean).every(term=>carriers[term.toUpperCase()]?
    (route.airlines||[]).some(airline=>airline.toUpperCase()===term.toUpperCase()||normalize(airline)===normalize(carriers[term.toUpperCase()])):text.includes(term));
}
export const quoted = (route:Pick<RouteRow,"available"|"lowest_fare">) => route.available && route.lowest_fare != null && Number.isFinite(route.lowest_fare) && route.lowest_fare>0;
export function validBudget(value:string) { return !value.trim() || (Number.isFinite(Number(value)) && Number(value)>=0); }
export function findRoutes(routes:RouteRow[], filters:FinderFilters, saved:string[]=[]) {
  if(!validBudget(filters.budget))return [];
  return routes.filter(r=>matchesRoute(r,filters.search)
    && matchesAirport(r.origin,r.origin_name,filters.from) && matchesAirport(r.destination,r.destination_name,filters.to)
    && (!filters.savedOnly||saved.includes(r.route))
    && (filters.availability==="all" || (filters.availability==="observed"?quoted(r):!quoted(r)))
    && (!filters.budget.trim()||(quoted(r)&&r.lowest_fare!<=Number(filters.budget))))
    .sort((a,b)=>{
      const fare=(r:RouteRow)=>filters.sort==="quote-asc"?(quoted(r)?r.lowest_fare!:Infinity):r.fare??Infinity;
      let delta=0;
      if(filters.sort==="quote-asc"||filters.sort==="fare-asc")delta=fare(a)-fare(b);
      if(filters.sort==="fare-desc")delta=(b.fare??-Infinity)-(a.fare??-Infinity);
      if(filters.sort==="index-desc")delta=(b.index??-Infinity)-(a.index??-Infinity);
      return (Number.isNaN(delta)?0:delta)||`${a.origin}-${a.destination}`.localeCompare(`${b.origin}-${b.destination}`);
    });
}
export function readFinder(params:URLSearchParams):FinderFilters {
  const sort=params.get("finder_sort")||"route",availability=params.get("finder_availability")||"all";
  return {search:params.get("finder_search")||"",from:params.get("finder_from")||"",to:params.get("finder_to")||"",budget:params.get("finder_budget")||"",
    savedOnly:params.get("finder_savedOnly")==="true",sort:["route","quote-asc","fare-asc","fare-desc","index-desc"].includes(sort)?sort:"route",
    availability:["all","observed","missing"].includes(availability)?availability:"all"};
}
export function writeFinder(params:URLSearchParams, filters:FinderFilters) {
  for(const key of Object.keys(DEFAULT_FINDER) as (keyof FinderFilters)[]){
    const value=filters[key];
    if(value===DEFAULT_FINDER[key])params.delete(`finder_${key}`);else params.set(`finder_${key}`,String(value));
  }
  return params;
}
