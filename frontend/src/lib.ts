import type { DashboardData } from "./types";

export const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? "http://127.0.0.1:8000").replace(/\/$/, "");
export const AIRLINES: Record<string, string> = { "6E": "IndiGo", AI: "Air India", IX: "Air India Express", QP: "Akasa Air", SG: "SpiceJet", S5: "Star Air", "9I": "Alliance Air" };
export const airlineName = (code: string) => AIRLINES[code] || code;
const fareFormatter = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const quoteFormatter = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 0, maximumFractionDigits: 2 });
export const quoteMoney = (value: number | null | undefined) => value == null ? "—" : quoteFormatter.format(value);
export const money = (value: number | null | undefined) => value == null ? "—" : fareFormatter.format(value);
export const number = (value: number | null | undefined, digits = 1) => value == null ? "—" : value.toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const dateLabel = (value: string | null | undefined, monthOnly = false) => value ? new Date(`${value.slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-IN", { ...(monthOnly ? {} : { day: "2-digit" as const }), month: "short", year: "numeric", timeZone: "UTC" }) : "No observation";
export const sourceName = (source: string) => ({ "google-flights": "Google Flights", "serpapi-google-flights": "Google Flights via SerpApi", "demo-simulator": "Demo simulator", aeronpay: "AeronPay" }[source] || source);

/** The period set to 100: one day, or a full week. */
export const baseLabel = (data: Pick<DashboardData, "base_start" | "base_end"> | null | undefined) => !data?.base_start ? "No observation"
  : data.base_end === data.base_start ? dateLabel(data.base_start)
  : `${data.base_start.slice(0, 7) === data.base_end?.slice(0, 7) ? Number(data.base_start.slice(8)) : dateLabel(data.base_start)} to ${dateLabel(data.base_end)}`;
export const seriesName = (source: string) => ({ "serpapi-google-flights": "Current, from 18 Dec", "google-flights": "Earlier, from 29 Sep" }[source] || sourceName(source));
export const routesRead = (p: DashboardData["trend"][number]) => `${p.coverage} of ${p.total_routes} routes matched${p.estimated ? `, ${p.estimated} estimated` : ""}`;

export async function getJson<T>(path: string, signal: AbortSignal): Promise<T> {
  try {
    const response = await fetch(`${API_BASE}${path}`, { signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]) });
    if (!response.ok) throw new Error(response.status === 422 ? "This combination of filters is unavailable. Reset the filters to try again." : "The data service could not complete this request. Please try again.");
    return await response.json() as T;
  } catch (error) {
    if (signal.aborted) throw error;
    if (error instanceof DOMException && error.name === "TimeoutError") throw new Error("The data service took too long to respond. Try refreshing this view.");
    if (error instanceof TypeError) throw new Error("Couldn’t connect to the data service. Check your connection and that the API is running, then try again.");
    if (error instanceof SyntaxError) throw new Error("The data service returned an unreadable response. Please try again.");
    throw error;
  }
}

export function csvCell(value: string | number | null | undefined): string {
  let text = value == null ? "" : String(value);
  if (typeof value === "string" && /^[=+@\-\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}
export function downloadCsv(name: string, rows: Array<Array<string | number | null | undefined>>) {
  const url = URL.createObjectURL(new Blob(["\uFEFF", rows.map(row => row.map(csvCell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url; link.download = name; document.body.appendChild(link); link.click(); link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function exportIndex(data: DashboardData) {
  downloadCsv(`aerostat-index-${data.route}-${data.airline}-t${data.horizon}.csv`, [
    ["date", "index", "matched_routes", "estimated_routes", "total_routes", "route", "airline", "horizon_days", "data_mode", "source", "base_start", "base_end"],
    ...data.trend.map(p => [p.date, p.index, p.coverage, p.estimated, p.total_routes, data.route, data.airline, data.horizon, data.data_mode, data.source, data.base_start, data.base_end]),
  ]);
}
export type MonthlyPoint = { date: string; index: number; status: string | null };
export function monthlySeries(points: MonthlyPoint[], from: string, to: string): Array<{ date: string; index: number | null }> {
  if (!points.length || !/^\d{4}-\d{2}$/.test(from) || !/^\d{4}-\d{2}$/.test(to) || from > to) return [];
  const values = new Map(points.map(p => [p.date.slice(0, 7), p.index]));
  const cursor = new Date(`${from}-01T12:00:00Z`), last = `${to}-01`;
  const result = [];
  while (cursor.toISOString().slice(0, 10) <= last && result.length < 2400) {
    const date = cursor.toISOString().slice(0, 10);
    result.push({ date, index: values.get(date.slice(0, 7)) ?? null }); cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  return result;
}
export function trendWindow(points: DashboardData["trend"], days: number | null) {
  if (!days || !points.length) return points;
  const end = new Date(`${points[points.length - 1].date}T12:00:00Z`);
  end.setUTCDate(end.getUTCDate() - days + 1);
  return points.filter(p => p.date >= end.toISOString().slice(0, 10));
}
