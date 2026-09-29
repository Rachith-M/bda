import { useEffect, useRef } from "react";
import * as echarts from "echarts/core";
import { LineChart } from "echarts/charts";
import { GridComponent, MarkLineComponent, TooltipComponent } from "echarts/components";
import { SVGRenderer } from "echarts/renderers";
import "./trend-chart.css";

echarts.use([LineChart, GridComponent, MarkLineComponent, TooltipComponent, SVGRenderer]);

type Point = { date: string; index: number };

export default function TrendChart({ points }: { points: Point[] }) {
  const element = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (points.length < 2 || !element.current) return;
    const chart = echarts.init(element.current, undefined, { renderer: "svg" });
    const min = points.length ? Math.floor(Math.min(...points.map(p => p.index)) - 2) : 90;
    const max = points.length ? Math.ceil(Math.max(...points.map(p => p.index)) + 2) : 110;
    chart.setOption({
      animationDuration: 700,
      grid: { left: 34, right: 12, top: 18, bottom: 27 },
      tooltip: {
        trigger: "axis",
        backgroundColor: "#111b2b",
        borderColor: "#2c5064",
        textStyle: { color: "#f0f7fb", fontFamily: "DM Sans" },
        formatter: (items: unknown) => {
          const first = (items as Array<{ axisValue: string; value: number }>)[0];
          return first ? `${first.axisValue}<br/><strong>APIx ${Number(first.value).toFixed(1)}</strong>` : "";
        },
      },
      xAxis: {
        type: "category", boundaryGap: false, data: points.map(p => p.date.slice(5)),
        axisLine: { lineStyle: { color: "#263446" } }, axisTick: { show: false },
        axisLabel: { color: "#778ca0", fontFamily: "DM Mono", interval: Math.max(0, Math.floor(points.length / 6) - 1) },
      },
      yAxis: {
        type: "value", min, max, splitNumber: 4,
        splitLine: { lineStyle: { color: "#1a2a3c", type: "dashed" } },
        axisLabel: { color: "#778ca0", fontFamily: "DM Mono" },
      },
      series: [{
        name: "Airfare index", type: "line", smooth: 0.38, showSymbol: false,
        data: points.map(p => p.index), lineStyle: { color: "#75ebdd", width: 3 },
        itemStyle: { color: "#75ebdd" },
        areaStyle: { color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
          { offset: 0, color: "rgba(67, 216, 201, .30)" },
          { offset: 1, color: "rgba(67, 216, 201, .005)" },
        ]) },
        markLine: { silent: true, symbol: "none", label: { show: false }, lineStyle: { color: "#41516a", type: "dashed" }, data: [{ yAxis: 100 }] },
      }],
    });
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(element.current);
    return () => { observer.disconnect(); chart.dispose(); };
  }, [points]);

  if (points.length === 1) {
    return <div className="trend-chart trend-chart-single" role="img" aria-label={`Index baseline ${points[0].index.toFixed(1)} on ${points[0].date}; one observed day`}>
      <div className="trend-single-reference">
        <span className="trend-single-value">APIx {points[0].index.toFixed(1)}</span>
        <span className="trend-single-line" />
        <span className="trend-single-dot" />
        <time className="trend-single-date" dateTime={points[0].date}>{points[0].date}</time>
      </div>
      <p className="trend-single-note">REFERENCE LINE · ONE OBSERVED DAY. THE TRAJECTORY EXTENDS WHEN THE NEXT DAY IS COLLECTED.</p>
    </div>;
  }

  if (points.length === 0) {
    return <div className="trend-chart trend-chart-empty" role="status">
      <div className="trend-empty-copy">
        <strong>No index observations yet</strong>
        <p>Collect a valid fare snapshot to establish the index baseline.</p>
      </div>
    </div>;
  }

  return <div ref={element} className="trend-chart" role="img" aria-label="Airfare index trend over time" />;
}
