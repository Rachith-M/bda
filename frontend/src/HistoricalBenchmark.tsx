import { useEffect, useMemo, useRef, useState } from "react";
import * as echarts from "echarts/core";
import { LineChart } from "echarts/charts";
import { DataZoomComponent, GridComponent, TooltipComponent, MarkLineComponent } from "echarts/components";
import { SVGRenderer } from "echarts/renderers";
import Icon from "./Icon";
import { useMotionEnabled } from "./motion";
import { traceMeasuredSeries } from "./chartTrace";
import { dateLabel, downloadCsv, getJson, monthlySeries, number, type MonthlyPoint } from "./lib";
echarts.use([LineChart, GridComponent, TooltipComponent, DataZoomComponent, MarkLineComponent, SVGRenderer]);
import type { SpatialPoint } from "./SpatialWorld";
type Benchmark = { source: string; source_url: string; item: string; base_year: string; frequency: string; points: MonthlyPoint[] };

export default function HistoricalBenchmark({onSceneData,selectedDate=null,onInspect}:{onSceneData?:(points:SpatialPoint[])=>void;selectedDate?:string|null;onInspect?:(date:string|null)=>void}) {
  const motionEnabled = useMotionEnabled();
  const [benchmark, setBenchmark] = useState<Benchmark|null>(null);
  const [from, setFrom] = useState(""); const [to, setTo] = useState("");
  const [error, setError] = useState(""); const [retry, setRetry] = useState(0);
  const [preset, setPreset] = useState("ALL"); const element = useRef<HTMLDivElement>(null);
  const instance=useRef<echarts.EChartsType|null>(null);
  useEffect(() => {
    const controller = new AbortController(); setError("");
    getJson<Benchmark>("/api/benchmark/mospi-airfare",controller.signal).then(b => { if (controller.signal.aborted) return; if (!b.points.length) throw new Error("No historical observations are available."); setBenchmark(b); setFrom(b.points[0].date.slice(0,7)); setTo(b.points[b.points.length-1].date.slice(0,7)); setPreset("ALL"); }).catch(e => { if (!controller.signal.aborted) setError(e.message || "Unable to load the historical benchmark."); });
    return () => controller.abort();
  }, [retry]);
  const series = useMemo(() => monthlySeries(benchmark?.points || [],from,to),[benchmark,from,to]);
  const visible = useMemo(() => series.filter((p): p is {date:string;index:number} => p.index !== null),[series]);
  useEffect(()=>{onSceneData?.(error?[]:visible);},[visible,error,onSceneData]);
  useEffect(()=>{if(selectedDate&&!visible.some(p=>p.date===selectedDate))onInspect?.(null);},[visible,selectedDate,onInspect]);
  const inspected=visible.find(p=>p.date===selectedDate),inspectionIndex=inspected?visible.indexOf(inspected):Math.max(0,visible.length-1);
  const first = visible[0], last = visible[visible.length-1];
  const change = first && last ? (last.index/first.index-1)*100 : null;
  const missing = series.length-visible.length;
  function selectRange(range: string) {
    if (!benchmark) return; const latest = benchmark.points[benchmark.points.length-1].date;
    const start = new Date(`${latest}T12:00:00Z`); start.setUTCMonth(start.getUTCMonth()-(range === "1Y" ? 11 : 59));
    setFrom(range === "ALL" ? benchmark.points[0].date.slice(0,7) : start.toISOString().slice(0,7)); setTo(latest.slice(0,7)); setPreset(range);
  }
  useEffect(() => {
    if (!element.current || !visible.length) return;
    const chart = echarts.init(element.current,undefined,{renderer:"svg"});instance.current=chart; const lookup = new Map(series.map(p => [p.date,p.index]));
    chart.setOption({ animation: false,
      grid:{left:44,right:20,top:22,bottom:75},
      tooltip:{trigger:"axis",renderMode:"richText",backgroundColor:"#142238",borderWidth:0,padding:12,textStyle:{color:"#fff",fontFamily:"DM Sans, Segoe UI, sans-serif",fontSize:12},formatter:(items:unknown)=>{const p=(items as {axisValue:string}[])[0];const value=p&&lookup.get(p.axisValue);return p?`${dateLabel(p.axisValue,true)}\n${value==null?"Absent from source response":`MoSPI airfare CPI · ${value.toFixed(1)}`}`:"";}},
      xAxis:{type:"category",boundaryGap:false,data:series.map(p=>p.date),axisLine:{show:false},axisTick:{show:false},axisLabel:{color:"#a6b4c7",fontFamily:"DM Mono, Consolas, monospace",fontSize:11,hideOverlap:true,formatter:(v:string)=>dateLabel(v,true)}},
      yAxis:{type:"value",min:Math.floor(Math.min(...visible.map(p=>p.index))/10)*10-5,max:Math.ceil(Math.max(...visible.map(p=>p.index))/10)*10+5,splitNumber:4,axisLabel:{color:"#a6b4c7",fontFamily:"DM Mono, Consolas, monospace",fontSize:11},splitLine:{lineStyle:{color:"#2b384a",type:"dashed"}}},
      dataZoom:[{type:"slider",bottom:8,height:24,borderColor:"#2b384a",fillerColor:"rgba(213,163,107,.15)",handleStyle:{color:"#d5a36b",borderColor:"#d5a36b"},dataBackground:{lineStyle:{color:"#8e755b"},areaStyle:{color:"#28221c"}},selectedDataBackground:{lineStyle:{color:"#d5a36b"},areaStyle:{color:"#493727"}},textStyle:{color:"#a6b4c7",fontSize:9},brushSelect:false}],
      series:[{name:"Official airfare CPI",type:"line",smooth:false,showSymbol:visible.length<15,symbolSize:5,connectNulls:false,data:series.map(p=>p.index),lineStyle:{color:"#edbf84",width:2.5,shadowBlur:9,shadowColor:"rgba(237,191,132,.3)"},itemStyle:{color:"#edbf84"},areaStyle:{color:new echarts.graphic.LinearGradient(0,0,0,1,[{offset:0,color:"rgba(213,163,107,.16)"},{offset:1,color:"rgba(188,147,94,.01)"}])}}],
    });
    const releaseTrace=traceMeasuredSeries(element.current,"#edbf84",motionEnabled);
    const observer=new ResizeObserver(()=>chart.resize()); observer.observe(element.current);return()=>{releaseTrace();observer.disconnect();chart.dispose();instance.current=null;};
  },[series,visible,motionEnabled]);
  useEffect(()=>{instance.current?.setOption({series:[{markLine:{silent:true,symbol:"none",animation:false,lineStyle:{color:"#f4d4a6",width:1,type:"solid"},label:{show:false},data:inspected?[{xAxis:inspected.date}]:[]}}]});},[inspected,series,visible,motionEnabled]);
  return <section className="surface historical-panel" aria-label="Official historical airfare benchmark">
    <div className="benchmark-banner"><span><Icon name="book" size={16}/> OFFICIAL EXTERNAL BENCHMARK</span><span>MoSPI · 2012 = 100</span></div>
    <div className="panel-heading"><div><span className="eyebrow">MOSPI · ALL INDIA COMBINED</span><h2>Official airfare CPI.</h2><p>India’s monthly airfare CPI. A separate lens on the history of air travel prices.</p></div><button className="button button-quiet" disabled={!series.length} onClick={()=>downloadCsv(`mospi-airfare-${from}-${to}.csv`,[["month","index","availability","base_year"],...series.map(p=>[p.date,p.index,p.index===null?"MISSING_FROM_RESPONSE":"PUBLISHED",benchmark?.base_year])])}><Icon name="download" size={16}/>Export history</button></div>
    {error ? <div className="empty-state" role="alert"><Icon name="history" size={32}/><h3>History is temporarily unavailable</h3><p>{error}</p><button className="button button-dark" onClick={()=>setRetry(v=>v+1)}>Try again<Icon name="refresh" size={16}/></button></div> : !benchmark ? <div className="history-skeleton" role="status"><span className="skeleton"/><span className="skeleton"/>Loading the official series…</div> : <>
      <div className="history-toolbar"><div className="segmented" role="group" aria-label="Historical range">{["1Y","5Y","ALL"].map(range=><button key={range} className={preset===range?"active":""} aria-pressed={preset===range} onClick={()=>selectRange(range)}>{range === "ALL" ? "All history" : range}</button>)}</div><div className="date-controls"><label>From<input aria-label="Historical start month" type="month" value={from} min={benchmark.points[0].date.slice(0,7)} max={benchmark.points[benchmark.points.length-1].date.slice(0,7)} onChange={e=>{setFrom(e.target.value);setPreset("CUSTOM");}}/></label><span>—</span><label>To<input aria-label="Historical end month" type="month" value={to} min={benchmark.points[0].date.slice(0,7)} max={benchmark.points[benchmark.points.length-1].date.slice(0,7)} onChange={e=>{setTo(e.target.value);setPreset("CUSTOM");}}/></label></div></div>
      {!from || !to || from>to ? <div className="inline-error" role="alert">Choose a start month on or before the end month.</div> : <><div className="history-stats"><div><span>Last in selected range</span><strong>{number(last?.index)}</strong><small>{last ? dateLabel(last.date,true) : "No available month"}</small></div><div><span>Change across range</span><strong>{change===null?"—":`${change>=0?"+":""}${number(change)}%`}</strong><small>First to last available month</small></div><div><span>Available months</span><strong>{visible.length}<em> / {series.length}</em></strong><small>{missing ? `${missing} absent from source` : "Complete selected interval"}</small></div></div>
      {visible.length ? <div key="chart" ref={element} className="historical-chart" role="img" aria-label={`Official monthly airfare CPI from ${first.date} to ${last.date}; ${missing} absent months are gaps`}/> : <div key="empty" className="chart-empty"><Icon name="history" size={30}/><strong>No values in this interval</strong><p>These months are absent from the preserved MoSPI airfare response. Try expanding the dates.</p></div>}
      {!!visible.length&&<div className="archive-inspection" data-inspected-date={inspected?.date||"none"}>
        <div className="archive-inspection-heading"><span className="eyebrow">INSPECT THE PUBLISHED ARCHIVE</span><span>{inspected?dateLabel(inspected.date,true):"Choose a month to highlight its place in the 3D archive"}</span></div>
        <div className="archive-inspection-controls"><label><span>Published month</span><input type="range" aria-label="Inspect published month" aria-valuetext={`${dateLabel(visible[inspectionIndex].date,true)}, CPI ${number(visible[inspectionIndex].index)}`} min="0" max={visible.length-1} value={inspectionIndex} disabled={visible.length<2} onChange={e=>onInspect?.(visible[Number(e.target.value)].date)}/></label><output><strong>{number((inspected||visible[inspectionIndex]).index)}</strong><span>MoSPI CPI / 2012 = 100</span></output><button className="text-button" disabled={!inspected} onClick={()=>onInspect?.(null)}>Clear highlight<Icon name="close" size={14}/></button></div>
        <div className="history-chronology" role="group" aria-label="Inspect a year in the published archive">{[...new Set(visible.map(p=>p.date.slice(0,4)))].map(year=><button aria-label={`Inspect ${year}`} aria-pressed={inspected?.date.startsWith(year)||false} key={year} onClick={()=>onInspect?.(visible.find(p=>p.date.startsWith(year))!.date)}><i/>{year}</button>)}</div><p>Highlights use published months only. Absent calendar months remain gaps.</p>
      </div>}
      <details className="chart-values"><summary>View monthly values <Icon name="chevron" size={14}/></summary><div className="values-scroll"><table><thead><tr><th>Month</th><th>MoSPI airfare CPI</th><th>Availability</th></tr></thead><tbody>{series.map(p=><tr key={p.date} className={p.date===selectedDate?"selected-observation":""}><td>{dateLabel(p.date,true)}</td><td>{number(p.index)}</td><td>{p.index===null?"Absent from response":"Available"}</td></tr>)}</tbody></table></div></details></>}
      <div className="benchmark-note"><Icon name="info" size={17}/><p>This monthly series uses a 2012 base. Route, airline and booking-window filters apply to the daily research index. Missing months remain gaps.</p><a href="https://cpi.mospi.gov.in/" target="_blank" rel="noreferrer">View source<Icon name="up" size={14}/></a></div>
    </>}
  </section>;
}
