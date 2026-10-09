import { useEffect, useRef } from "react";
import * as echarts from "echarts/core";
import { LineChart } from "echarts/charts";
import { GridComponent, MarkLineComponent, TooltipComponent } from "echarts/components";
import { SVGRenderer } from "echarts/renderers";
import { dateLabel } from "./lib";
import type { DashboardData } from "./types";
import { useMotionEnabled } from "./motion";
import { traceMeasuredSeries } from "./chartTrace";
echarts.use([LineChart, GridComponent, MarkLineComponent, TooltipComponent, SVGRenderer]);

export default function TrendChart({ points, tone = "light", selectedDate=null }: { points: DashboardData["trend"]; tone?: "light" | "dark"; selectedDate?:string|null }) {
  const element = useRef<HTMLDivElement>(null);
  const instance=useRef<echarts.EChartsType|null>(null);
  const motionEnabled = useMotionEnabled();
  useEffect(() => {
    if (points.length < 2 || !element.current) return;
    const chart = echarts.init(element.current, undefined, { renderer: "svg" });
    instance.current=chart;
    const lookup = new Map(points.map(p => [p.date, p]));
    const dates: string[] = [];
    const cursor = new Date(`${points[0].date}T12:00:00Z`), end = points[points.length-1].date;
    while (cursor.toISOString().slice(0,10) <= end && dates.length < 10000) { dates.push(cursor.toISOString().slice(0,10)); cursor.setUTCDate(cursor.getUTCDate()+1); }
    const low = Math.min(100,...points.map(p => p.index)), high = Math.max(100,...points.map(p => p.index));
    const padding = Math.max(2,(high-low)*.25);
    const dark = tone === "dark";
    const text = dark ? "#b7c3d3" : "#59677b";
    chart.setOption({
      animation: false,
      grid: { left: 42, right: 20, top: 32, bottom: 34 },
      tooltip: { trigger: "axis", renderMode: "richText", backgroundColor: "#18263a", borderWidth: 0, padding: 12, textStyle: { color: "#f3f1e9", fontFamily: "DM Sans, Segoe UI, sans-serif", fontSize: 12 },
        formatter: (items: unknown) => { const item = (items as { axisValue: string }[])[0]; const p = item && lookup.get(item.axisValue); return item ? `${dateLabel(item.axisValue)}\n${p ? `Index ${p.index.toFixed(1)} · ${p.coverage}/${p.total_routes} routes` : "No observation on this date"}` : ""; } },
      xAxis: { type: "category", boundaryGap: false, data: dates, axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: text, fontFamily: "DM Mono, Consolas, monospace", fontSize: 10, hideOverlap: true, margin: 18, formatter: (v: string) => new Date(`${v}T12:00:00Z`).toLocaleDateString("en-IN", { day:"2-digit",month:"short",timeZone:"UTC" }) } },
      yAxis: { type: "value", min: Math.floor(low-padding), max: Math.ceil(high+padding), splitNumber: 4, axisLabel: { color: text, fontFamily: "DM Mono, Consolas, monospace", fontSize: 10 }, splitLine: { lineStyle: { color: dark ? "#344359" : "#e0e6ef", type:"dashed" } } },
      series: [{ type: "line", name: "Research airfare index", smooth: false, connectNulls: false, symbolSize: 8, showSymbol: points.length < 12,
        data: dates.map(d => lookup.get(d)?.index ?? null), lineStyle: { color: dark ? "#d8e4ef" : "#315bd6", width: 2.5 }, itemStyle: { color:dark ? "#f4efe3" : "#315bd6",borderColor:dark ? "#101927" : "#fff",borderWidth:2 },
        areaStyle: { color: new echarts.graphic.LinearGradient(0,0,0,1,[{offset:0,color:dark ? "rgba(167,188,216,.18)" : "rgba(49,91,214,.14)"},{offset:1,color:"rgba(167,188,216,0)"}]) },
        markLine: { silent:true,symbol:"none",lineStyle:{color:dark ? "#8098b6" : "#a3b2ca",type:"dashed",width:1},label:{formatter:"BASE 100",position:"insideEndTop",fontFamily:"DM Mono, Consolas, monospace",fontSize:8,color:text},data:[{yAxis:100}] },
      }],
    });
    const releaseTrace=traceMeasuredSeries(element.current,dark?"#d8e4ef":"#315bd6",motionEnabled);
    const observer = new ResizeObserver(() => chart.resize()); observer.observe(element.current);
    return () => { releaseTrace();observer.disconnect(); chart.dispose();instance.current=null; };
  }, [points, tone, motionEnabled]);
  useEffect(()=>{instance.current?.setOption({series:[{markLine:{data:[{yAxis:100},...(selectedDate?[{xAxis:selectedDate,lineStyle:{color:"#efc58d",type:"solid",width:1},label:{show:false}}]:[])]}}]});},[selectedDate,points,tone,motionEnabled]);
  if (!points.length) return <div key="empty" className="chart-empty"><span className="chart-empty-orbit"/><strong>No measured index yet</strong><p>A valid collection establishes the reference point.</p></div>;
  if (points.length === 1) return <div key="single" className="single-point" role="img" aria-label={`One observed index point: ${points[0].index} on ${points[0].date}`}><div className="single-value">{points[0].index.toFixed(1)}<span>OBSERVED INDEX</span></div><div className="single-rule"><i/></div><time>{dateLabel(points[0].date)}</time><p>One observed day in this range. Expand the range or return after another collection.</p></div>;
  return <div key="chart" ref={element} className="trend-chart" data-selected-date={selectedDate || "latest"} role="img" aria-label={`Research airfare index, ${points.length} observed days, from ${points[0].index} to ${points[points.length-1].index}. Use the values table below for exact data.`}/>;
}
