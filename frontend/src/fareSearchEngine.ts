import { normalize } from "./routeDiscovery.ts";
export type Airport = { code:string; city:string; name:string };
export const SAVED_KEY = "aerostat-saved-routes";
export const SAVED_EVENT = "aerostat-saved-routes-changed";
export function readBasket():string[] {
  try {const value:unknown=JSON.parse(localStorage.getItem(SAVED_KEY)||"[]");return Array.isArray(value)?[...new Set(value.filter((s):s is string=>typeof s==="string"&&/^[A-Z]{3}-[A-Z]{3}$/.test(s)))].slice(0,500):[];}catch{return [];}
}
export function resolveAirport(value:string, airports:Airport[]):Airport|undefined {
  const text=normalize(value);if(!text)return;
  const exact=airports.find(a=>a.code.toLowerCase()===text||normalize(`${a.code} â€” ${a.city} â€” ${a.name}`)===text);
  if(exact)return exact;
  const matches=airports.filter(a=>normalize(a.city)===text||normalize(a.name)===text);
  return matches.length===1?matches[0]:undefined;
}
export function resolveRoute(plain:string, from:string, to:string, airports:Airport[]):{route:string|null;error:string} {
  let parts=[from,to];if(plain.trim())parts=plain.trim().replace(/^from\s+/i,"").split(/\s+to\s+|\s*[â†’>â€“â€”-]\s*/i);
  if(parts.length!==2)return {route:null,error:"Use Bengaluru to Delhi, or choose From and To."};
  const a=resolveAirport(parts[0],airports),b=resolveAirport(parts[1],airports);
  if(!a||!b)return {route:null,error:"Choose exact airports in From and To. Cities with several airports need an airport code."};
  if(a.code===b.code)return {route:null,error:"Choose two different airports."};
  return {route:`${a.code}-${b.code}`,error:""};
}
export function departureOn(snapshot:string,horizon:number):string {
  if(!snapshot)return "";const day=new Date(`${snapshot}T12:00:00Z`);day.setUTCDate(day.getUTCDate()+horizon);
  return Number.isNaN(day.getTime())?"":day.toISOString().slice(0,10);
}
