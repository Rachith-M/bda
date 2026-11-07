import { useEffect, useRef, useState } from "react";
import Dialog from "./Dialog";
import Icon from "./Icon";
import RouteExplorer from "./RouteExplorer";
import RouteFinder, { RouteComparison } from "./RouteFinder";
import FlightSearch from "./FlightSearch";
import RouteExperience from "./RouteExperience";
import { SAVED_EVENT } from "./fareSearchEngine";
import { API_BASE, airlineName, dateLabel, getJson, money, quoteMoney, sourceName } from "./lib";
import { DEFAULT_FINDER, validBudget, type FinderFilters } from "./routeDiscovery";
import type { DashboardData } from "./types";
import "./route-finder.css";

type Airport = {code:string;city:string;name:string};
type Directory = {airports:Airport[];airport_count:number;candidate_pairs:number;source:string;source_url:string;retrieved_at:string};
type DomesticRow = {route:string;origin:string;destination:string;origin_name:string;destination_name:string;origin_airport:string;destination_airport:string;lowest_fare:number|null;fare:number|null;available:boolean;airlines:string[];collection_state:string;snapshot_date:string|null;last_attempt_date:string|null;outcomes:string[]};
type Result = {items:DomesticRow[];total:number;offset:number;limit:number;snapshot_date:string|null;data_mode:DashboardData["data_mode"];available_airlines:string[]};
type Quote = {source_id:string;observed_at:string;airline:string;flight_number:string|null;departure_date:string;total_fare:string|null;status:string;is_demo:boolean};
const states:Record<string,string>={OBSERVED:"Quoted on this date",NO_QUOTE:"Collected, no quote",NOT_COLLECTED:"Not collected",NOT_OBSERVED_ON_DATE:"Not collected on this date"};

function readFilters():FinderFilters {
  const p=new URLSearchParams(location.search),read=(k:string)=>p.get(`domestic_${k}`)||"";
  return {...DEFAULT_FINDER,search:read("search"),from:read("from"),to:read("to"),budget:read("budget"),savedOnly:read("savedOnly")==="true",
    sort:["route","quote-asc","fare-asc","fare-desc"].includes(read("sort"))?read("sort"):"route",
    availability:["all","observed","missing","uncollected"].includes(read("availability"))?read("availability"):"all"};
}
function readSaved():string[] {try {const v:unknown=JSON.parse(localStorage.getItem("aerostat-saved-routes")||"[]");return Array.isArray(v)?v.filter((s):s is string=>typeof s==="string"&&/^[A-Z]{3}-[A-Z]{3}$/.test(s)).slice(0,500):[];}catch{return [];}}

export default function RouteWorkspace({data,onSelect,onPreview,onBrowseAll}:{data:DashboardData;onSelect:(code:string)=>void;onPreview:(code:string|null)=>void;onBrowseAll:()=>void}) {
  const readMode=()=>{const p=new URLSearchParams(location.search),value=p.get("network");return value==="search"||value==="sample"||value==="catalogue"?value:!value&&[...p.keys()].some(k=>k.startsWith("finder_"))?"sample":"explore";};
  const [mode,setMode]=useState(readMode);
  const [directory,setDirectory]=useState<Directory|null>(null),[error,setError]=useState(""),[retry,setRetry]=useState(0);
  useEffect(()=>{const c=new AbortController();setError("");getJson<Directory>("/api/domestic/config",c.signal).then(d=>{if(!c.signal.aborted)setDirectory(d);}).catch(e=>{if(!c.signal.aborted)setError(e.message);});return()=>c.abort();},[retry]);
  useEffect(()=>{const restore=()=>setMode(readMode());window.addEventListener("popstate",restore);return()=>window.removeEventListener("popstate",restore);},[]);
  useEffect(()=>{const dismiss=(event:Event)=>{const menu=document.querySelector<HTMLDetailsElement>(".route-tools");if(!menu?.open)return;if(event instanceof KeyboardEvent&&event.key==="Escape"){menu.open=false;menu.querySelector<HTMLElement>("summary")?.focus();}else if(event.type==="pointerdown"&&!menu.contains(event.target as Node))menu.open=false;};document.addEventListener("keydown",dismiss);document.addEventListener("pointerdown",dismiss);return()=>{document.removeEventListener("keydown",dismiss);document.removeEventListener("pointerdown",dismiss);};},[]);
  const choose=(value:string)=>{setMode(value);onPreview(null);const u=new URL(location.href);u.searchParams.set("network",value==="explore"?"domestic":value);history.replaceState(null,"",u);document.querySelector<HTMLDetailsElement>(".route-tools")?.removeAttribute("open");};
  const tools=[{value:"search",title:"Exact fare search & baskets",description:"Pinned dates, fare conditions and repeatable multi-route searches."},{value:"sample",title:"Research index table",description:"Route medians, index values and the fixed research sample."},{value:"catalogue",title:"Full airport catalogue",description:"Every candidate pair, collection gaps and full data exports."}];
  return <><div className="route-workspace-nav">{mode==="explore"?<span><Icon name="route" size={15}/>ROUTE EXPLORER</span>:<button className="route-workspace-back" onClick={()=>choose("explore")}><Icon name="arrow" size={16}/>Back to explore</button>}<details className="route-tools"><summary><Icon name="layers" size={16}/>Research tools<Icon name="chevron" size={12}/></summary><div>{tools.map(t=><button key={t.value} onClick={()=>choose(t.value)} aria-current={mode===t.value?"page":undefined}>{t.title}<small>{t.description}</small></button>)}</div></details></div>
    {mode==="sample"?<RouteExplorer data={data} onSelect={onSelect} onPreview={onPreview} onBrowseAll={onBrowseAll}/>:directory?mode==="search"?<FlightSearch airports={directory.airports}/>:mode==="catalogue"?<DomesticExplorer data={data} directory={directory}/>:<RouteExperience data={data} directory={directory} onResearch={()=>choose("search")}/>:<div className="surface empty-state" role={error?"alert":"status"}><p>{error||"Getting the airport directory readyâ€¦"}</p>{error&&<button className="button button-white" onClick={()=>setRetry(n=>n+1)}>Retry directory</button>}</div>}</>;
}

function DomesticExplorer({data,directory}:{data:DashboardData;directory:Directory}) {
  const [filters,setFilters]=useState(readFilters),[page,setPage]=useState(0),[saved,setSaved]=useState(readSaved);
  const [airline,setAirline]=useState(()=>new URLSearchParams(location.search).get("domestic_airline")||"ALL");
  const [response,setResponse]=useState<(Result & {requestKey:string})|null>(null),[pending,setPending]=useState(true),[error,setError]=useState(""),[refresh,setRefresh]=useState(0);
  const [notice,setNotice]=useState(""),[exporting,setExporting]=useState(false),[comparison,setComparison]=useState<DomesticRow[]>([]);
  const [selected,setSelected]=useState<DomesticRow|null>(null),[quotes,setQuotes]=useState<Quote[]>([]),[quoteError,setQuoteError]=useState(""),[quotePending,setQuotePending]=useState(false),[quoteRetry,setQuoteRetry]=useState(0);
  const pinnedDate=useRef<string|null>(null),heading=useRef<HTMLDivElement>(null);
  useEffect(()=>{const sync=(e:Event)=>setSaved(e instanceof CustomEvent?e.detail:readSaved());window.addEventListener(SAVED_EVENT,sync);window.addEventListener("storage",sync);return()=>{window.removeEventListener(SAVED_EVENT,sync);window.removeEventListener("storage",sync);};},[]);
  const valid=validBudget(filters.budget);
  const requestKey=JSON.stringify({filters,page,horizon:data.horizon,airline,saved,refresh});
  const result=response?.requestKey===requestKey?response:null;
  const searching=valid&&(pending||(!result&&!error));
  const update=(value:FinderFilters)=>{setFilters(value);setPage(0);};
  useEffect(()=>{pinnedDate.current=null;setComparison([]);setSelected(null);setPage(0);},[data.horizon,airline,refresh]);
  useEffect(()=>{
    const u=new URL(location.href);for(const [key,value] of Object.entries(filters)){if(value===DEFAULT_FINDER[key as keyof FinderFilters])u.searchParams.delete(`domestic_${key}`);else u.searchParams.set(`domestic_${key}`,String(value));}
    if(airline==="ALL")u.searchParams.delete("domestic_airline");else u.searchParams.set("domestic_airline",airline);history.replaceState(null,"",u);
  },[filters,airline]);
  const query=()=>{
    const p=new URLSearchParams({horizon:String(data.horizon),q:filters.search,origin:filters.from,destination:filters.to,availability:filters.availability,sort:filters.sort,airline,offset:String(page*12),limit:"12"});
    if(filters.budget.trim())p.set("max_fare",filters.budget);if(filters.savedOnly)p.set("saved",saved.filter(code=>{const[a,b]=code.split("-");return directory.airports.some(x=>x.code===a)&&directory.airports.some(x=>x.code===b);}).join(","));
    if(pinnedDate.current)p.set("snapshot",pinnedDate.current);return p;
  };
  useEffect(()=>{
    const controller=new AbortController();setPending(true);setError("");setResponse(null);
    if(!valid){setPending(false);return()=>controller.abort();}
    const timer=setTimeout(()=>getJson<Result>(`/api/domestic/routes?${query()}`,controller.signal).then(r=>{if(controller.signal.aborted)return;pinnedDate.current=r.snapshot_date;setResponse({...r,requestKey});if(page>0&&page*12>=r.total)setPage(Math.max(0,Math.ceil(r.total/12)-1));}).catch(e=>{if(!controller.signal.aborted)setError(e.message);}).finally(()=>{if(!controller.signal.aborted)setPending(false);}),250);
    return()=>{clearTimeout(timer);controller.abort();};
  },[filters,page,data.horizon,airline,saved,refresh,valid]);
  useEffect(()=>{const restore=()=>{setFilters(readFilters());setPage(0);};window.addEventListener("popstate",restore);return()=>window.removeEventListener("popstate",restore);},[]);
  useEffect(()=>{
    if(!selected)return;const c=new AbortController();setQuotes([]);setQuoteError("");setQuotePending(true);
    if(!selected.snapshot_date){setQuotePending(false);return()=>c.abort();}
    const p=new URLSearchParams({route:selected.route,horizon:String(data.horizon),limit:"1000",observed_date:selected.snapshot_date});
    getJson<{items:Quote[]}>(`/api/observations?${p}`,c.signal).then(r=>{if(!c.signal.aborted)setQuotes(r.items.filter(q=>q.is_demo===(result?.data_mode==="demo")&&(airline==="ALL"||q.airline===airline)));}).catch(e=>{if(!c.signal.aborted)setQuoteError(e.message);}).finally(()=>{if(!c.signal.aborted)setQuotePending(false);});
    return()=>c.abort();
  },[selected,data.horizon,airline,quoteRetry]);
  const save=(code:string)=>{const next=saved.includes(code)?saved.filter(s=>s!==code):[...saved,code].slice(-500);setSaved(next);window.dispatchEvent(new CustomEvent(SAVED_EVENT,{detail:next}));try{localStorage.setItem("aerostat-saved-routes",JSON.stringify(next));setNotice("");}catch{setNotice("Saved for this visit. Browser storage is unavailable.");}};
  const compare=(row:DomesticRow)=>setComparison(current=>current.some(r=>r.route===row.route)?current.filter(r=>r.route!==row.route):current.length<3?[...current,row]:current);
  const scope:DashboardData={...data,route:"ALL",airline,latest_date:result?.snapshot_date||pinnedDate.current,routes:[],data_mode:result?.data_mode||data.data_mode};
  const exportResults=async()=>{
    setExporting(true);setNotice("");const c=new AbortController();
    try{const p=query();p.set("export","true");const response=await fetch(`${API_BASE}/api/domestic/routes?${p}`,{signal:AbortSignal.timeout(20000)});if(!response.ok)throw new Error("Export is temporarily unavailable. Try again.");
      const url=URL.createObjectURL(await response.blob()),link=document.createElement("a");link.href=url;link.download="domestic-route-search.csv";link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    }catch(e){if(!c.signal.aborted)setNotice(e instanceof Error?e.message:"Unable to export results.");}finally{setExporting(false);}
  };
  const goPage=(value:number)=>{setPage(value);heading.current?.focus({preventScroll:true});heading.current?.scrollIntoView({block:"start",behavior:"instant"});};
  return <section className="surface domestic-explorer" aria-label="Domestic route catalogue">
    <div className="domestic-directory-note"><Icon name="globe"/><div><strong>{directory.airport_count} airports Â· {directory.candidate_pairs.toLocaleString("en-IN")} directed search pairs</strong><p>Both directions are included. These are airport pairs to investigate, not a verified list of nonstop services. Uncollected pairs have no price. The research-index basket stays separate.</p><a href={directory.source_url} target="_blank" rel="noreferrer">{directory.source} directory Â· retrieved {dateLabel(directory.retrieved_at)}</a></div></div>
    <RouteFinder data={scope} filters={filters} onChange={update} savedCount={saved.length} airports={directory.airports} national/>
    <aside className="domestic-search-guide" aria-label="Recommended domestic search strategies"><span className="eyebrow">START WITH AN INTENT</span><div><button onClick={()=>update({...filters,availability:"observed",sort:"quote-asc"})}><Icon name="spark" size={16}/><span>Find lower fares<small>Quoted pairs, ranked by lowest observed fare</small></span></button><button onClick={()=>update({...DEFAULT_FINDER,availability:"uncollected"})}><Icon name="globe" size={16}/><span>Explore collection gaps<small>Candidate pairs that have never been collected</small></span></button></div><p>For a specific connection, use From + To or â€œDelhi to Bengaluru.â€ For anywhere from a city, leave To blank. Use Swap for the reverse direction, then compare up to three pairs within the same snapshot.</p></aside>
    <div className="panel-heading" ref={heading} tabIndex={-1}><div><span className="eyebrow">NATIONWIDE / IN BOTH DIRECTIONS</span><h2>{searching?"Searching the directoryâ€¦":`${result?.total.toLocaleString("en-IN")||0} matching pairs`}</h2></div><button className="button button-quiet" onClick={exportResults} disabled={searching||exporting||!result?.total}><Icon name="download" size={16}/>{exporting?"Preparing exportâ€¦":"Export matching pairs"}</button></div>
    <div className="table-toolbar"><label className="search-field"><Icon name="search" size={17}/><input aria-label="Search domestic routes" type="search" placeholder="Delhi to Bengaluru, MAA or an airport name" value={filters.search} maxLength={120} onChange={e=>update({...filters,search:e.target.value})}/></label><label className="sort-field"><span>Rank by</span><select aria-label="Sort domestic routes" value={filters.sort} onChange={e=>update({...filters,sort:e.target.value})}><option value="route">Airport pair Aâ€“Z</option><option value="quote-asc">Lowest quoted fare</option><option value="fare-asc">Lowest median</option><option value="fare-desc">Highest median</option></select></label><label className="sort-field"><span>Airline</span><select aria-label="Domestic airline" value={airline} onChange={e=>{setAirline(e.target.value);setPage(0);}}><option value="ALL">All observed airlines</option>{(result?.available_airlines||[]).map(c=><option key={c} value={c}>{airlineName(c)}</option>)}</select></label></div>
    <p className="finder-result-note">{result?.data_mode==="demo"?"Simulated quote data. ":""}Snapshot: {dateLabel(result?.snapshot_date)} Â· T+{data.horizon}. Rankings use only this date and booking window. â€œNot collectedâ€ does not mean â€œno flight.â€</p>
    {notice&&<p role="status" className="finder-result-note">{notice}</p>}
    {error&&<div className="inline-error" role="alert">{error}<button className="button button-quiet" onClick={()=>setRefresh(v=>v+1)}>Retry search</button></div>}
    {comparison.length>0&&<RouteComparison routes={comparison} data={scope} onRemove={code=>setComparison(v=>v.filter(r=>r.route!==code))} onClear={()=>setComparison([])} onInspect={r=>setSelected(r)}/>}
    {searching?<div className="loading-line" role="status">Searching domestic airport pairsâ€¦</div>:!result?.items.length?<div className="empty-state small"><h3>No matching domestic pairs</h3><p>Try a city or airport code, remove the budget, or include pairs without quotes.</p></div>:<div className="table-scroll"><table className="route-table" aria-label="Domestic airport pair results"><thead><tr><th>Connection</th><th>Collection</th><th>Lowest quote</th><th>Route median</th><th>Observed airlines</th><th>Save / compare / inspect</th></tr></thead><tbody>{result.items.map(r=><tr key={r.route} data-domestic-route={r.route}><td><button className="route-title" onClick={()=>setSelected(r)}>{r.origin}<Icon name="arrow" size={12}/>{r.destination}</button><small className="domestic-cities">{r.origin_name} to {r.destination_name}</small></td><td data-label="Collection"><span className={`badge ${r.available?"badge-green":"badge-neutral"}`}>{states[r.collection_state]}</span></td><td className="lowest-quote" data-label="Lowest quote">{quoteMoney(r.lowest_fare)}</td><td data-label="Route median">{money(r.fare)}</td><td data-label="Airlines">{r.airlines.map(airlineName).join(", ")||"â€”"}</td><td><div className="route-row-actions"><button className="icon-button" aria-label={`${saved.includes(r.route)?"Unsave":"Save"} ${r.route}`} aria-pressed={saved.includes(r.route)} onClick={()=>save(r.route)}><Icon name="book" size={16}/></button><label className="compare-route"><input type="checkbox" aria-label={`Compare ${r.route}`} checked={comparison.some(c=>c.route===r.route)} disabled={comparison.length>=3&&!comparison.some(c=>c.route===r.route)} onChange={()=>compare(r)}/><span>Compare</span></label><button className="icon-button" aria-label={`Inspect ${r.route}`} onClick={()=>setSelected(r)}><Icon name="up" size={16}/></button></div></td></tr>)}</tbody></table></div>}
    {result&&result.total>12&&<nav className="finder-pagination" aria-label="Domestic result pages"><button className="button button-quiet" disabled={page===0||searching} onClick={()=>goPage(page-1)}>Previous</button><span>Page {page+1} of {Math.ceil(result.total/12).toLocaleString("en-IN")}</span><button className="button button-quiet" disabled={(page+1)*12>=result.total||searching} onClick={()=>goPage(page+1)}>Next</button></nav>}
    <Dialog open={!!selected} onClose={()=>setSelected(null)} title={selected?`${selected.origin_name} â†’ ${selected.destination_name}`:"Domestic pair details"} className="route-dialog">
      {selected&&<><div className="domestic-detail"><span className="eyebrow">DOMESTIC CANDIDATE / T+{data.horizon}</span><h3>{selected.origin} â†’ {selected.destination}</h3><p>{selected.origin_airport}<br/>{selected.destination_airport}</p><span className="badge badge-neutral">{states[selected.collection_state]}</span></div><div className="drawer-stats"><div><span>Lowest quote</span><strong>{quoteMoney(selected.lowest_fare)}</strong></div><div><span>Route median</span><strong>{money(selected.fare)}</strong></div><div><span>Quote snapshot</span><strong>{dateLabel(selected.snapshot_date)}</strong></div><div><span>Last recorded attempt</span><strong>{dateLabel(selected.last_attempt_date)}</strong></div></div>
      {quotePending?<div className="loading-line" role="status">Loading recorded observationsâ€¦</div>:quoteError?<div className="inline-error" role="alert">{quoteError}<button onClick={()=>setQuoteRetry(v=>v+1)}>Retry observations</button></div>:quotes.length?<div className="quote-list">{quotes.map((q,i)=><article className="quote" key={i}><div><strong>{airlineName(q.airline)}</strong><small>{q.flight_number||q.status} Â· Departs {dateLabel(q.departure_date)}</small></div><div className="quote-price"><strong>{quoteMoney(q.total_fare==null?null:Number(q.total_fare))}</strong><small>{q.status} Â· {sourceName(q.source_id)}</small></div></article>)}</div>:<div className="empty-state small"><h3>No recorded quotes for this snapshot</h3><p>This directory entry does not assert that a nonstop service operates. Opening it does not send a fare request.</p></div>}
      <p className="drawer-note">Observed quotes may differ at checkout. National discovery does not change the fixed research index.</p></>}
    </Dialog>
  </section>;
}
