import { useEffect, useRef, useSyncExternalStore } from "react";
import * as echarts from "echarts/core";
import { BarChart, HeatmapChart, LineChart } from "echarts/charts";
import { GridComponent, MarkAreaComponent, MarkLineComponent, PolarComponent, TooltipComponent, VisualMapComponent } from "echarts/components";
import { SVGRenderer } from "echarts/renderers";
echarts.use([BarChart, HeatmapChart, LineChart, GridComponent, MarkAreaComponent, MarkLineComponent, PolarComponent, TooltipComponent, VisualMapComponent, SVGRenderer]);

export const FONT = "B612, Segoe UI, sans-serif";
export const INK = "#101a28", MUTED = "#4c5a6c", GRID = "#dfe5ea";
// Validated categorical order (dataviz reference palette, light surface). Never cycled.
export const SERIES = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac"];
// Diverging: blue (cheaper) to red (dearer) through a neutral grey.
export const DIVERGING = ["#0f4a96", "#519ced", "#b6d5f8", "#efefef", "#f9c9c3", "#ec4647", "#a3191a"];
export const axisText = { color: MUTED, fontFamily: FONT, fontSize: 12 };
export const tooltip = { renderMode: "richText", backgroundColor: INK, borderWidth: 0, padding: 12, textStyle: { color: "#f3f1e9", fontFamily: FONT, fontSize: 12 } };
export const pct = (v: number | null | undefined, digits = 0) => v == null ? "—" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(digits)}%`;
export const rupees = (v: number | null | undefined) => v == null ? "—" : `₹${Math.round(v).toLocaleString("en-IN")}`;
export const shortDate = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

const narrowQuery = typeof window === "undefined" ? null : window.matchMedia("(max-width: 640px)");
export const useNarrow = () => useSyncExternalStore(cb => { narrowQuery?.addEventListener("change", cb); return () => narrowQuery?.removeEventListener("change", cb); }, () => !!narrowQuery?.matches);

export function useChart(option: object | null, height: number) {
  const element = useRef<HTMLDivElement>(null), chart = useRef<echarts.EChartsType | null>(null);
  useEffect(() => {
    if (!element.current) return;
    const instance = echarts.init(element.current, undefined, { renderer: "svg" });
    chart.current = instance;
    const observer = new ResizeObserver(() => instance.resize()); observer.observe(element.current);
    return () => { observer.disconnect(); instance.dispose(); chart.current = null; };
  }, [height]);
  useEffect(() => { if (option) chart.current?.setOption(option as echarts.EChartsCoreOption, true); }, [option, height]);
  return element;
}
