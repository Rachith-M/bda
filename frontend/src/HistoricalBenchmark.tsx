import { useEffect, useMemo, useRef, useState } from "react";
import * as echarts from "echarts/core";
import { LineChart } from "echarts/charts";
import { GridComponent, TooltipComponent } from "echarts/components";
import { SVGRenderer } from "echarts/renderers";
import "./historical-benchmark.css";

echarts.use([LineChart, GridComponent, TooltipComponent, SVGRenderer]);

type Point = { date: string; index: number; status: string | null };
type Benchmark = {
  source: string;
  source_url: string;
  item: string;
  base_year: string;
  frequency: string;
  points: Point[];
};
type Range = "1Y" | "5Y" | "ALL";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000";
const displayDate = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", { month: "short", year: "numeric" });

function monthlySeries(points: Point[], count: number | null): Array<[string, number | null]> {
  if (!points.length) return [];
  const first = count === null ? points[0].date : points[Math.max(0, points.length - count)].date;
  const values = new Map(points.map(point => [point.date, point.index]));
  const current = new Date(`${first}T00:00:00Z`);
  const last = points[points.length - 1].date;
  const result: Array<[string, number | null]> = [];
  while (current.toISOString().slice(0, 10) <= last) {
    const date = current.toISOString().slice(0, 10);
    result.push([date, values.get(date) ?? null]);
    current.setUTCMonth(current.getUTCMonth() + 1);
  }
  return result;
}

export default function HistoricalBenchmark() {
  const [benchmark, setBenchmark] = useState<Benchmark | null>(null);
  const [range, setRange] = useState<Range>("ALL");
  const [error, setError] = useState(false);
  const element = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API_BASE}/api/benchmark/mospi-airfare`, { signal: controller.signal })
      .then(response => { if (!response.ok) throw new Error(String(response.status)); return response.json() as Promise<Benchmark>; })
      .then(data => { setBenchmark(data); setError(false); })
      .catch(reason => { if (reason.name !== "AbortError") setError(true); });
    return () => controller.abort();
  }, []);

  const series = useMemo(() => monthlySeries(benchmark?.points || [], range === "1Y" ? 12 : range === "5Y" ? 60 : null), [benchmark, range]);
  const visible = series.filter(([, value]) => value !== null);
  const first = visible[0];
  const last = visible[visible.length - 1];
  const change = first && last ? ((last[1]! / first[1]!) - 1) * 100 : null;

  useEffect(() => {
    if (!element.current || !series.length) return;
    const chart = echarts.init(element.current, undefined, { renderer: "svg" });
    const values = visible.map(([, value]) => value as number);
    const lower = Math.floor(Math.min(...values) / 10) * 10 - 5;
    const upper = Math.ceil(Math.max(...values) / 10) * 10 + 5;
    chart.setOption({
      animationDuration: 650,
      grid: { left: 52, right: 20, top: 20, bottom: 38 },
      tooltip: {
        trigger: "axis",
        backgroundColor: "#111b2b", borderColor: "#596067",
        textStyle: { color: "#f0f7fb", fontFamily: "DM Sans" },
        formatter: (items: unknown) => {
          const item = (items as Array<{ axisValue: string; value: number | string | null }>)[0];
          if (!item) return "";
          const date = item.axisValue;
          const value = Number(item.value);
          return `${displayDate(date)}<br/><strong>${item.value === null || !Number.isFinite(value) ? "No published index" : `MoSPI ${value.toFixed(1)}`}</strong>`;
        },
      },
      xAxis: {
        type: "category", boundaryGap: false, data: series.map(([date]) => date),
        axisLine: { lineStyle: { color: "#354456" } }, axisTick: { show: false },
        axisLabel: { color: "#8b9ba9", fontFamily: "DM Mono", interval: Math.max(0, Math.floor(series.length / 7) - 1), formatter: (value: string) => displayDate(value) },
      },
      yAxis: {
        type: "value", min: lower, max: upper, splitNumber: 4,
        splitLine: { lineStyle: { color: "#243247", type: "dashed" } },
        axisLabel: { color: "#8b9ba9", fontFamily: "DM Mono" },
      },
      series: [{
        name: "MoSPI airfare CPI", type: "line", smooth: 0.2, showSymbol: false, connectNulls: false,
        data: series.map(([, value]) => value),
        lineStyle: { color: "#efb978", width: 2.5 }, itemStyle: { color: "#efb978" },
        areaStyle: { color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
          { offset: 0, color: "rgba(239,185,120,.26)" }, { offset: 1, color: "rgba(239,185,120,.005)" },
        ]) },
      }],
    });
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(element.current);
    return () => { observer.disconnect(); chart.dispose(); };
  }, [series]);

  return <section className="historical-section" id="history">
    <div className="historical-topline"><span>OFFICIAL BENCHMARK / 003</span><span>INDIA · MONTHLY</span></div>
    <div className="historical-header">
      <div><h2>A longer view<span className="accent-dot">.</span></h2><p>India’s published airfare CPI, shown separately from our daily route index.</p></div>
      <div className="historical-range" role="group" aria-label="Historical chart range">{(["1Y", "5Y", "ALL"] as Range[]).map(option => <button key={option} type="button" className={range === option ? "active" : ""} aria-pressed={range === option} onClick={() => setRange(option)}>{option}</button>)}</div>
    </div>
    {error ? <div className="historical-state">Official benchmark is unavailable. The live airfare index remains separate.</div> : !benchmark ? <div className="historical-state">Loading official monthly history…</div> : <>
      <div className="historical-stats"><div><span>LATEST PUBLISHED</span><strong>{last ? Number(last[1]).toFixed(1) : "—"}</strong><small>{last ? displayDate(last[0]) : ""}</small></div><div><span>VISIBLE CHANGE</span><strong className={change !== null && change < 0 ? "negative" : ""}>{change === null ? "—" : `${change >= 0 ? "+" : ""}${change.toFixed(1)}%`}</strong><small>{first && last ? `${displayDate(first[0])} to ${displayDate(last[0])}` : ""}</small></div><div><span>OBSERVED MONTHS</span><strong>{visible.length}</strong><small>2012 = 100 · All India</small></div></div>
      <div ref={element} className="historical-chart" role="img" aria-label={`MoSPI airfare CPI from ${first?.[0]} to ${last?.[0]}; 2012 base year`} />
      <div className="historical-foot"><span>Source: <a href="https://cpi.mospi.gov.in/" target="_blank" rel="noreferrer">MoSPI CPI</a> · Air fare (normal), economy class (adult) · Base 2012=100</span><span>Missing months are gaps · This series does not supply our index baseline</span></div>
    </>}
  </section>;
}
