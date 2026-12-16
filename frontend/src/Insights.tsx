import { useEffect, useMemo, useState, type ReactNode } from "react";
import { airlineName, dateLabel, getJson } from "./lib";
import type { Insights as Data } from "./insightsTypes";
import { DIVERGING, FONT, GRID, INK, MUTED, SERIES, axisText, pct, rupees, shortDate, tooltip, useChart, useNarrow } from "./chartKit";

const AHEAD: Record<number, string> = { 1: "1 day", 7: "7 days", 15: "15 days", 30: "30 days", 45: "45 days" };
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const DAY_NAME: Record<string, string> = { Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday", Sat: "Saturday", Sun: "Sunday" };
type Props = { data: Data; route: string; horizon: number };
type Row = Array<string | number>;
type RouteOption = { origin: string; destination: string; origin_name: string; destination_name: string };

const mean = (values: number[]) => values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
const hour = (h: number) => `${String(h).padStart(2, "0")}:00`;
const routeLabel = (data: Data, code: string) => { const r = data.routes.find(x => x.route === code); return r ? `${r.origin_name} → ${r.destination_name}` : code; };
const kilo = (v: number) => `₹${(v / 1000).toFixed(0)}k`;
// Dark ink on pale cells, white on the two strongest steps either side.
const cell = (value: [number, number, number], strong: number) => ({ value, label: { color: Math.abs(value[2]) >= strong ? "#fff" : INK } });
const rolling = (values: Array<number | null>) => values.map((_, i) => {
  const near = values.slice(Math.max(0, i - 1), i + 2).filter((v): v is number => v != null);
  return values[i] == null || near.length < 2 ? null : Number((near.reduce((a, b) => a + b, 0) / near.length).toFixed(1));
});

function Figure({ title, lead, note, children, table }: { title: string; lead: ReactNode; note?: ReactNode; children: ReactNode; table?: { head: string[]; rows: Row[] } }) {
  return <section className="insight">
    <header><h2>{title}</h2><p>{lead}</p></header>
    {children}
    {note && <p className="insight-note">{note}</p>}
    {table && table.rows.length > 0 && <details className="insight-table"><summary>Show the numbers</summary><div><table>
      <thead><tr>{table.head.map(h => <th key={h} scope="col">{h}</th>)}</tr></thead>
      <tbody>{table.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody></table></div></details>}
  </section>;
}

function Chart({ option, height, label }: { option: object | null; height: number; label: string }) {
  const ref = useChart(option, height);
  return <div ref={ref} className="insight-chart" style={{ height }} role="img" aria-label={label}/>;
}

function Scale() {
  return <div className="insight-scale" aria-hidden="true"><span>Cheaper</span>{DIVERGING.map(c => <i key={c} style={{ background: c }}/>)}<span>Dearer than usual</span></div>;
}

function Headlines({ data, horizon }: { data: Data; horizon: number }) {
  const top = data.premiums.filter(p => p.horizon === horizon).sort((a, b) => b.premium - a.premium)[0];
  const fest = top && data.festivals.find(f => f.id === top.festival);
  const savings = data.routes.map(r => {
    const at = (h: number) => data.curve.find(c => c.route === r.route && c.horizon === h)?.median;
    const late = at(1), early = at(30); return late && early ? 100 * (1 - early / late) : null;
  }).filter((v): v is number => v != null);
  const days = DAYS.map(d => ({ d, v: mean(data.weekdays.filter(w => w.weekday === d).map(w => w.vs_typical)) ?? 0 })).sort((a, b) => a.v - b.v);
  const shares = new Map<string, number[]>();
  data.airlines.forEach(a => shares.set(a.airline, [...(shares.get(a.airline) || []), a.cheapest_share]));
  const winner = [...shares].map(([a, v]) => ({ a, v: mean(v)!, n: v.length })).filter(x => x.n >= 2).sort((x, y) => y.v - x.v)[0];
  const tiles = [
    top && fest ? { k: "Steepest festival jump", v: pct(top.premium), t: `${fest.name}, ${routeLabel(data, top.route)}, booked ${AHEAD[horizon]} ahead` } : null,
    savings.length ? { k: "Booking a month ahead", v: `${Math.round(mean(savings)!)}% less`, t: "than booking the day before, averaged over the five routes" } : null,
    days.length ? { k: "Cheapest day to fly", v: DAY_NAME[days[0].d], t: `${pct(days[0].v, 1)} against a typical day. ${DAY_NAME[days.at(-1)!.d]} is dearest, at ${pct(days.at(-1)!.v, 1)}.` } : null,
    winner ? { k: "Most often the cheapest", v: airlineName(winner.a), t: `lowest fare on ${Math.round(winner.v)}% of the days it flew a route` } : null,
  ].filter(Boolean) as Array<{ k: string; v: string; t: string }>;
  return <div className="insight-headlines">{tiles.map(t => <div key={t.k}><span>{t.k}</span><strong>{t.v}</strong><p>{t.t}</p></div>)}</div>;
}

function FestivalWave({ data, route, horizon }: Props) {
  const lines = useMemo(() => data.festivals.map((f, i) => ({ f, i, points: Array.from({ length: 29 }, (_, k) => k - 14).map(offset => {
    const values = data.waves.filter(w => w.festival === f.id && w.horizon === horizon && w.offset === offset && (route === "ALL" || w.route === route)).map(w => w.vs_baseline);
    return values.length ? Number(mean(values)!.toFixed(1)) : null;
  }) })).map(l => ({ ...l, points: rolling(l.points) })).filter(l => l.points.filter(v => v != null).length >= 6), [data, route, horizon]);
  const narrow = useNarrow();
  const option = useMemo(() => ({
    animation: false, grid: { left: 48, right: narrow ? 16 : 160, top: 20, bottom: 40 },
    tooltip: { ...tooltip, trigger: "axis", formatter: (items: Array<{ seriesName: string; value: number | null; axisValue: string }>) => {
      const o = Number(items[0]?.axisValue);
      return `${o === 0 ? "Festival day" : `${Math.abs(o)} days ${o < 0 ? "before" : "after"}`}\n` + items.filter(i => i.value != null).map(i => `${i.seriesName}: ${pct(i.value, 1)}`).join("\n");
    } },
    xAxis: { type: "category", data: Array.from({ length: 29 }, (_, k) => String(k - 14)), boundaryGap: false, axisTick: { show: false }, axisLine: { lineStyle: { color: GRID } },
      axisLabel: { ...axisText, interval: 6, formatter: (v: string) => v === "0" ? "Festival" : `${Number(v) > 0 ? "+" : "−"}${Math.abs(Number(v))} days` } },
    yAxis: { type: "value", axisLabel: { ...axisText, formatter: (v: number) => pct(v) }, splitLine: { lineStyle: { color: GRID, type: "dashed" } } },
    series: lines.map(({ f, i, points }, n) => ({ name: f.name, type: "line", data: points, connectNulls: false, showSymbol: false,
      lineStyle: { width: 2, color: SERIES[i] }, itemStyle: { color: SERIES[i] }, emphasis: { focus: "series" },
      endLabel: { show: !narrow, formatter: f.name, color: INK, fontFamily: FONT, fontSize: 12, distance: 8 },
      markLine: n === 0 ? { silent: true, symbol: "none", label: { show: false }, data: [{ xAxis: "0", lineStyle: { color: MUTED, type: "solid", width: 1 } }, { yAxis: 0, lineStyle: { color: "#8996a4", type: "dashed", width: 1 } }] } : undefined })),
  }), [lines, narrow]);
  return <Figure title="The festival wave"
    lead={<>How fares move in the four weeks around each festival, against the same route’s fares on ordinary dates nearby. Booked {AHEAD[horizon]} ahead, {route === "ALL" ? "averaged over the five routes" : `for ${routeLabel(data, route)}`}.</>}
    note="Each point is a three-day average, to calm day-to-day noise. The horizontal axis is the departure date counted from the festival. Diwali fares dip on the day itself and peak on the return journeys a week later, which also fall in the Chhath window. Zero on the vertical axis is the typical fare for departures two to five weeks away that fall outside every festival window. Festivals with fewer than six observed days at this booking window are left out."
    table={{ head: ["Festival", "Days from festival", "Against ordinary dates"], rows: lines.flatMap(l => l.points.flatMap((v, k) => v == null ? [] : [[l.f.name, k - 14, pct(v, 1)]])) }}>
    {narrow && <div className="insight-key">{lines.map(l => <span key={l.f.id}><i style={{ background: SERIES[l.i] }}/>{l.f.name}</span>)}</div>}
    {lines.length ? <Chart option={option} height={360} label={`Fares around ${lines.map(l => l.f.name).join(", ")} against ordinary dates`}/> : <p className="insight-empty">No festival has enough observed departures at this booking window yet.</p>}
  </Figure>;
}

function PremiumMatrix({ data, horizon }: { data: Data; horizon: number }) {
  const cells = useMemo(() => data.premiums.filter(p => p.horizon === horizon), [data, horizon]);
  const fest = useMemo(() => data.festivals.filter(f => cells.some(c => c.festival === f.id)), [data, cells]);
  const narrow = useNarrow();
  const option = useMemo(() => ({
    animation: false, grid: { left: narrow ? 86 : 200, right: narrow ? 4 : 16, top: 8, bottom: 32 },
    tooltip: { ...tooltip, formatter: (p: { value: [number, number, number] }) => {
      const c = cells.find(x => x.route === data.routes[p.value[0]].route && x.festival === fest[p.value[1]].id)!;
      return `${fest[p.value[1]].name}, ${routeLabel(data, c.route)}\n${pct(c.premium, 1)}: ${rupees(c.window_median)} against ${rupees(c.baseline_median)}\nDearest departure ${shortDate(c.peak_departure)}, at ${pct(c.peak_premium)}\n${c.window_days} of ${c.window_size} festival days observed`;
    } },
    xAxis: { type: "category", data: data.routes.map(r => r.route), axisLabel: { ...axisText, color: INK, interval: 0, fontSize: narrow ? 9 : 12 }, axisTick: { show: false }, axisLine: { show: false } },
    yAxis: { type: "category", data: fest.map(f => f.name), axisLabel: { ...axisText, color: INK, fontSize: narrow ? 11 : 13, width: narrow ? 80 : 190, overflow: "break" }, axisTick: { show: false }, axisLine: { show: false } },
    visualMap: { show: false, min: -40, max: 40, inRange: { color: DIVERGING } },
    series: [{ type: "heatmap", data: cells.map(c => cell([data.routes.findIndex(r => r.route === c.route), fest.findIndex(f => f.id === c.festival), c.premium], 25)),
      label: { show: true, formatter: (p: { value: number[] }) => pct(p.value[2]), fontFamily: FONT, fontSize: narrow ? 10 : 13, fontWeight: 600 },
      itemStyle: { borderColor: "#fff", borderWidth: narrow ? 2 : 3, borderRadius: 4 } }],
  }), [cells, fest, data, narrow]);
  return <Figure title="Festival premium by route"
    lead={<>The typical fare for departures inside each festival window, against nearby ordinary dates, booked {AHEAD[horizon]} ahead. Red is dearer, blue is cheaper.</>}
    note="Windows overlap in meaning: the Chhath window (13 to 16 November) also carries the return rush after Diwali, so its premium is not Chhath travel alone. A missing cell means fewer than half the festival days were observed, or too few ordinary dates nearby. These premiums describe one season, 2026–27. They do not show what caused the difference."
    table={{ head: ["Festival", "Route", "Premium", "Festival fare", "Ordinary fare", "Festival days observed"], rows: cells.map(c => [data.festivals.find(f => f.id === c.festival)!.name, c.route, pct(c.premium, 1), rupees(c.window_median), rupees(c.baseline_median), `${c.window_days} of ${c.window_size}`]) }}>
    <Scale/>
    {cells.length ? <Chart option={option} height={Math.max(140, 40 + fest.length * 56)} label="Festival premium for each route and festival"/> : <p className="insight-empty">No festival premium can be measured at this booking window yet.</p>}
  </Figure>;
}

function Runway({ data, route }: { data: Data; route: string }) {
  const code = route === "ALL" ? data.routes[0].route : route;
  const cells = useMemo(() => data.runway.filter(c => c.route === code), [data, code]);
  const dates = useMemo(() => {
    const sorted = cells.map(c => c.departure).sort(), out: string[] = [];
    if (!sorted.length) return out;
    const d = new Date(`${sorted[0]}T12:00:00Z`);
    while (d.toISOString().slice(0, 10) <= sorted.at(-1)! && out.length < 400) { out.push(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() + 1); }
    return out;
  }, [cells]);
  const rows = useMemo(() => [45, 30, 15, 7, 1].filter(h => data.horizons.includes(h)), [data]);
  const narrow = useNarrow();
  const option = useMemo(() => ({
    animation: false, grid: { left: narrow ? 58 : 76, right: narrow ? 6 : 16, top: 30, bottom: 34 },
    tooltip: { ...tooltip, formatter: (p: { data: [number, number, number] }) => {
      const c = cells.find(x => x.departure === dates[p.data[0]] && x.horizon === rows[p.data[1]]);
      return c ? `Departs ${dateLabel(c.departure)}, seen ${AHEAD[c.horizon]} ahead\nTypical ${rupees(c.median)}, lowest ${rupees(c.lowest)}\n${pct(c.vs_typical)} against this route’s usual fare · ${c.flights} flights` : "";
    } },
    xAxis: { type: "category", data: dates, axisTick: { show: false }, axisLine: { show: false },
      axisLabel: { ...axisText, interval: (i: number) => (narrow ? /-01$/ : /-(01|15)$/).test(dates[i] || ""), formatter: shortDate } },
    yAxis: { type: "category", inverse: true, data: rows.map(h => AHEAD[h]), axisLabel: axisText, axisTick: { show: false }, axisLine: { show: false } },
    visualMap: { show: false, min: -50, max: 50, inRange: { color: DIVERGING } },
    series: [{ type: "heatmap", data: cells.map(c => [dates.indexOf(c.departure), rows.indexOf(c.horizon), c.vs_typical]), itemStyle: { borderColor: "#fff", borderWidth: 1 },
      markArea: { silent: true, itemStyle: { color: "transparent", borderColor: INK, borderWidth: 1, borderType: "dashed" },
        label: { show: !narrow, color: INK, fontFamily: FONT, fontSize: 12, position: "top", distance: 3 },
        data: dates.length ? data.festivals.filter(f => f.end >= dates[0] && f.start <= dates.at(-1)!).map(f => [
          { name: f.name.split(" and ")[0], xAxis: f.start < dates[0] ? dates[0] : f.start }, { xAxis: f.end > dates.at(-1)! ? dates.at(-1)! : f.end }]) : [] } }],
  }), [cells, dates, rows, data.festivals, narrow]);
  return <Figure title="Fare runway"
    lead={<>Every departure date for {routeLabel(data, code)}{route === "ALL" ? " (choose another route above)" : ""}, seen from 45 days out down to the day before. Each square is that day’s typical fare against the route’s usual fare. Dashed boxes mark festivals.</>}
    note="Read across for the season and down for booking time: the bottom row reddens as departure nears. Blank squares were not collected or returned no fares."
    table={{ head: ["Departure", "Seen ahead", "Typical fare", "Lowest fare", "Against usual"], rows: cells.map(c => [c.departure, AHEAD[c.horizon], rupees(c.median), rupees(c.lowest), pct(c.vs_typical)]) }}>
    <Scale/>
    <Chart option={option} height={290} label={`Fare by departure date and booking time for ${routeLabel(data, code)}`}/>
  </Figure>;
}

function BookingCurve({ data }: { data: Data }) {
  const order = [45, 30, 15, 7, 1];
  const option = useMemo(() => ({
    animation: false, grid: { left: 64, right: 28, top: 16, bottom: 52 },
    tooltip: { ...tooltip, trigger: "axis", formatter: (items: Array<{ seriesName: string; value: number | null; axisValue: string }>) => `Booked ${items[0].axisValue} ahead\n` + items.filter(i => i.value != null).map(i => `${i.seriesName}: ${rupees(i.value)}`).join("\n") },
    xAxis: { type: "category", data: order.map(h => AHEAD[h]), boundaryGap: false, axisLabel: axisText, axisTick: { show: false }, axisLine: { lineStyle: { color: GRID } },
      name: "Booked ahead", nameLocation: "middle", nameGap: 32, nameTextStyle: axisText },
    yAxis: { type: "value", axisLabel: { ...axisText, formatter: kilo }, splitLine: { lineStyle: { color: GRID, type: "dashed" } } },
    series: data.routes.map((r, i) => ({ name: routeLabel(data, r.route), type: "line", symbolSize: 8, data: order.map(h => data.curve.find(c => c.route === r.route && c.horizon === h)?.median ?? null),
      lineStyle: { width: 2, color: SERIES[i] }, itemStyle: { color: SERIES[i], borderColor: "#fff", borderWidth: 2 }, emphasis: { focus: "series" },
    })),
  }), [data]);
  const spans = Object.values(data.curve_window).filter(Boolean) as Array<[string, string, number]>;
  return <Figure title="The cost of waiting"
    lead="Typical fare by how far ahead it was booked. Each route uses only departure dates seen at every booking window, so the curve shows booking time, not the season."
    note={spans.length ? <>Based on {Math.min(...spans.map(s => s[2]))} to {Math.max(...spans.map(s => s[2]))} shared departure dates per route, between {shortDate(spans.map(s => s[0]).sort()[0])} and {shortDate(spans.map(s => s[1]).sort().at(-1)!)}. More dates join as collection continues.</> : undefined}
    table={{ head: ["Route", "Booked ahead", "Typical fare", "Middle half"], rows: data.curve.map(c => [c.route, AHEAD[c.horizon], rupees(c.median), c.p25 != null ? `${rupees(c.p25)} to ${rupees(c.p75)}` : "—"]) }}>
    <div className="insight-key">{data.routes.map((r, i) => <span key={r.route}><i style={{ background: SERIES[i] }}/>{routeLabel(data, r.route)}</span>)}</div>
    <Chart option={option} height={340} label="Typical fare by days booked ahead for each route"/>
  </Figure>;
}

function WeekRhythm({ data }: { data: Data }) {
  const narrow = useNarrow();
  const option = useMemo(() => ({
    animation: false, grid: { left: narrow ? 64 : 200, right: narrow ? 2 : 16, top: 8, bottom: 28 },
    tooltip: { ...tooltip, formatter: (p: { value: [number, number, number] }) => {
      const w = data.weekdays.find(x => x.weekday === DAYS[p.value[0]] && x.route === data.routes[p.value[1]].route)!;
      return `${routeLabel(data, w.route)}, ${DAY_NAME[w.weekday]}\n${pct(w.vs_typical, 1)} against a typical day · ${w.departures} departures`;
    } },
    xAxis: { type: "category", data: DAYS, axisLabel: { ...axisText, color: INK }, axisTick: { show: false }, axisLine: { show: false } },
    yAxis: { type: "category", data: data.routes.map(r => narrow ? r.route : routeLabel(data, r.route)), axisLabel: { ...axisText, color: INK, fontSize: narrow ? 10 : 12 }, axisTick: { show: false }, axisLine: { show: false } },
    visualMap: { show: false, min: -20, max: 20, inRange: { color: DIVERGING } },
    series: [{ type: "heatmap", data: data.weekdays.map(w => cell([DAYS.indexOf(w.weekday), data.routes.findIndex(r => r.route === w.route), w.vs_typical], 13)),
      label: { show: true, formatter: (p: { value: number[] }) => narrow ? `${p.value[2] > 0 ? "+" : p.value[2] < 0 ? "−" : ""}${Math.abs(Math.round(p.value[2]))}` : pct(p.value[2]), fontFamily: FONT, fontSize: narrow ? 10 : 12 },
      itemStyle: { borderColor: "#fff", borderWidth: narrow ? 2 : 3, borderRadius: 4 } }],
  }), [data, narrow]);
  return <Figure title="Week rhythm" lead="Fares by the day of the week you fly, against a typical day on the same route and booking window. Festival weeks are left out."
    table={{ head: ["Route", "Day", "Against typical", "Departures"], rows: data.weekdays.map(w => [w.route, DAY_NAME[w.weekday], pct(w.vs_typical, 1), w.departures]) }}>
    <Scale/>
    <Chart option={option} height={290} label="Fare by departure weekday for each route"/>
  </Figure>;
}

function FareClock({ data }: { data: Data }) {
  const hours = data.clock, narrow = useNarrow();
  const option = useMemo(() => ({
    animation: false, polar: { radius: narrow ? ["14%", "66%"] : ["16%", "80%"] },
    angleAxis: { type: "category", data: hours.map(h => hour(h.hour)), startAngle: 90, clockwise: true, axisLabel: { ...axisText, interval: 2 }, axisLine: { lineStyle: { color: GRID } }, axisTick: { show: false }, splitLine: { show: false } },
    radiusAxis: { min: 70, max: Math.max(110, ...hours.map(h => 100 + (h.vs_typical ?? 0))) + 2, axisLabel: { show: false }, axisLine: { show: false }, axisTick: { show: false }, splitLine: { show: false } },
    tooltip: { ...tooltip, formatter: (p: { dataIndex: number }) => { const h = hours[p.dataIndex]; return h.flights ? `Leaving ${hour(h.hour)} to ${String(h.hour).padStart(2, "0")}:59\n${pct(h.vs_typical, 1)} against the day’s median flight · ${h.flights} flights` : "No flights recorded in this hour"; } },
    series: [{ type: "line", coordinateSystem: "polar", data: [...hours.map(() => 100), 100], showSymbol: false, silent: true, lineStyle: { color: MUTED, type: "dashed", width: 1 }, z: 3 },
      { type: "bar", coordinateSystem: "polar", barCategoryGap: "16%", z: 2,
      markLine: undefined,
      data: hours.map(h => ({ value: h.vs_typical == null ? null : 100 + h.vs_typical, itemStyle: { color: h.vs_typical == null ? "transparent" : h.vs_typical < 0 ? DIVERGING[1] : h.vs_typical > 0 ? DIVERGING[5] : "#c4ccd3" } })) }],
  }), [hours, narrow]);
  const ranked = hours.filter(h => h.flights >= 10 && h.vs_typical != null).sort((a, b) => a.vs_typical! - b.vs_typical!);
  return <Figure title="The fare clock"
    lead={<>Fares by the hour a flight leaves, against the median flight on the same route and day. Longer bars are dearer: blue hours are cheaper than the median flight, red hours dearer, and the dashed ring is the median.{ranked.length ? ` So far the cheapest hour is ${hour(ranked[0].hour)} (${pct(ranked[0].vs_typical, 1)}) and the dearest is ${hour(ranked.at(-1)!.hour)} (${pct(ranked.at(-1)!.vs_typical, 1)}).` : ""}</>}
    note={<>Only SerpApi reports departure times, so this rests on {data.coverage.timed_days} collection day{data.coverage.timed_days === 1 ? "" : "s"}. It fills in as the daily job runs. Hours with fewer than ten flights are too thin to rank.</>}
    table={{ head: ["Departure hour", "Against median flight", "Flights"], rows: hours.filter(h => h.flights).map(h => [hour(h.hour), pct(h.vs_typical, 1), h.flights]) }}>
    {hours.some(h => h.flights) ? <Chart option={option} height={narrow ? 340 : 400} label="Fare against the day's median flight by departure hour"/> : <p className="insight-empty">No departure times recorded yet.</p>}
  </Figure>;
}

function Airlines({ data, route }: { data: Data; route: string }) {
  const code = route === "ALL" ? data.routes[0].route : route;
  const rows = useMemo(() => data.airlines.filter(a => a.route === code).sort((a, b) => a.vs_route - b.vs_route), [data, code]);
  const narrow = useNarrow();
  const option = useMemo(() => ({
    animation: false, grid: { left: narrow ? 104 : 150, right: narrow ? 56 : 170, top: 8, bottom: 28 },
    tooltip: { ...tooltip, formatter: (p: { dataIndex: number }) => { const a = rows[p.dataIndex]; return `${airlineName(a.airline)} on ${code}\n${pct(a.vs_route, 1)} against the median flight that day\nCheapest on ${a.cheapest_share}% of the days it flew · ${a.fares.toLocaleString("en-IN")} fares`; } },
    xAxis: { type: "value", axisLabel: { ...axisText, formatter: (v: number) => pct(v) }, splitLine: { lineStyle: { color: GRID, type: "dashed" } } },
    yAxis: { type: "category", data: rows.map(a => airlineName(a.airline)), inverse: true, axisLabel: { ...axisText, color: INK, fontSize: 13 }, axisTick: { show: false }, axisLine: { lineStyle: { color: MUTED } } },
    series: [{ type: "bar", barWidth: 18,
      data: rows.map(a => ({ value: a.vs_route, itemStyle: { color: a.vs_route < 0 ? DIVERGING[1] : a.vs_route > 0 ? DIVERGING[5] : "#c4ccd3", borderRadius: a.vs_route < 0 ? [4, 0, 0, 4] : [0, 4, 4, 0] } })),
      label: { show: true, position: "right", formatter: (p: { dataIndex: number }) => narrow ? pct(rows[p.dataIndex].vs_route, 1) : `${pct(rows[p.dataIndex].vs_route, 1)} · cheapest ${Math.round(rows[p.dataIndex].cheapest_share)}%`, color: INK, fontFamily: FONT, fontSize: 12 } }],
  }), [rows, code, narrow]);
  return <Figure title="Who undercuts whom"
    lead={<>Each airline’s fares on {routeLabel(data, code)}{route === "ALL" ? " (choose another route above)" : ""} against the median flight on the same day and booking window. The share is how often it had the lowest fare on a day it flew.</>}
    note="Airlines with fewer than 30 recorded fares on the route are left out. Each flight’s fare is the lowest shown for it, with baggage and refund terms unknown."
    table={{ head: ["Airline", "Against median flight", "Cheapest on", "Fares"], rows: rows.map(a => [airlineName(a.airline), pct(a.vs_route, 1), `${a.cheapest_share}% of days`, a.fares]) }}>
    <Chart option={option} height={Math.max(140, 40 + rows.length * 40)} label={`Airline fares against the median flight on ${code}`}/>
  </Figure>;
}

function Corridor({ data, route, horizon }: Props) {
  const code = route === "ALL" ? data.routes[0].route : route;
  const rows = useMemo(() => data.spread.filter(s => s.route === code && s.horizon === horizon), [data, code, horizon]);
  const option = useMemo(() => ({
    animation: false, grid: { left: 64, right: 20, top: 16, bottom: 36 },
    tooltip: { ...tooltip, trigger: "axis", formatter: (items: Array<{ dataIndex: number }>) => { const s = rows[items[0].dataIndex]; return `Seen ${dateLabel(s.observed)} · ${s.flights} flights\nLowest ${rupees(s.min)}\nMiddle half ${rupees(s.p25)} to ${rupees(s.p75)}\nMedian ${rupees(s.median)}\nHighest ${rupees(s.max)}`; } },
    xAxis: { type: "category", data: rows.map(s => s.observed), boundaryGap: false, axisLabel: { ...axisText, formatter: shortDate, hideOverlap: true }, axisTick: { show: false }, axisLine: { lineStyle: { color: GRID } } },
    yAxis: { type: "value", axisLabel: { ...axisText, formatter: kilo }, splitLine: { lineStyle: { color: GRID, type: "dashed" } } },
    series: [
      { name: "base", type: "line", stack: "band", data: rows.map(s => s.p25), lineStyle: { opacity: 0 }, showSymbol: false, silent: true },
      { name: "Middle half", type: "line", stack: "band", data: rows.map(s => s.p75 - s.p25), lineStyle: { opacity: 0 }, showSymbol: false, areaStyle: { color: "#257de033" }, silent: true },
      { name: "Lowest", type: "line", data: rows.map(s => s.min), showSymbol: false, lineStyle: { color: SERIES[0], width: 2, type: "dashed" } },
      { name: "Median", type: "line", data: rows.map(s => s.median), showSymbol: false, lineStyle: { color: INK, width: 2 } },
    ],
  }), [rows]);
  return <Figure title="The fare corridor"
    lead={<>The spread of fares offered for {routeLabel(data, code)} on each collection day, booked {AHEAD[horizon]} ahead. The band holds the middle half of flights; the dashed line is the cheapest seat.</>}
    note="A wide band means the cheapest and the typical flight are far apart: comparing flights pays most on those days."
    table={{ head: ["Seen on", "Lowest", "25th percentile", "Median", "75th percentile", "Highest", "Flights"], rows: rows.map(s => [s.observed, rupees(s.min), rupees(s.p25), rupees(s.median), rupees(s.p75), rupees(s.max), s.flights]) }}>
    <div className="insight-key"><span><i style={{ background: "#257de033" }}/>Middle half of fares</span><span><i style={{ background: INK, height: 2 }}/>Median</span><span><i style={{ borderTop: `2px dashed ${SERIES[0]}`, height: 0 }}/>Lowest</span></div>
    {rows.length > 1 ? <Chart option={option} height={320} label={`Fare spread over time for ${code}`}/> : <p className="insight-empty">Not enough collection days for this route and booking window.</p>}
  </Figure>;
}

export default function Insights({ routes }: { routes: RouteOption[] }) {
  const [data, setData] = useState<Data | null>(null), [error, setError] = useState("");
  const [route, setRoute] = useState("ALL"), [horizon, setHorizon] = useState(7);
  useEffect(() => {
    const c = new AbortController();
    getJson<Data>("/api/insights", c.signal).then(v => { if (!c.signal.aborted) setData(v); }).catch(e => { if (!c.signal.aborted) setError(e.message); });
    return () => c.abort();
  }, []);
  if (error) return <div className="alert" role="alert"><p><strong>Insights didn’t load.</strong> {error}</p></div>;
  if (!data) return <div className="page-loading" role="status"><span className="skeleton"/><span className="skeleton"/><span className="sr-only">Analysing recorded fares</span></div>;
  if (data.empty) return <div className="empty-state"><h3>No live fares yet</h3><p>Insights appear once collections have recorded fares.</p></div>;
  const props = { data, route, horizon };
  return <div className="insights">
    <p className="insight-scope">{data.coverage.fares.toLocaleString("en-IN")} flight fares from {data.coverage.days} collection days, {dateLabel(data.coverage.first_observed)} to {dateLabel(data.coverage.last_observed)}, for departures up to {dateLabel(data.coverage.last_departure)}. One season of public search quotes: these are patterns, not forecasts.</p>
    <Headlines data={data} horizon={horizon}/>
    <section className="filter-strip insight-filters" aria-label="Insight filters">
      <label><span>Route</span><select value={route} onChange={e => setRoute(e.target.value)}><option value="ALL">All five routes</option>{routes.map(r => <option key={`${r.origin}-${r.destination}`} value={`${r.origin}-${r.destination}`}>{r.origin_name} to {r.destination_name}</option>)}</select></label>
      <div className="filter-window"><span>Days before departure</span><div className="segmented" role="group" aria-label="Booking window">{data.horizons.map(h => <button key={h} type="button" aria-pressed={h === horizon} onClick={() => setHorizon(h)}>{h}</button>)}</div></div>
    </section>
    <h2 className="insight-chapter">Festivals</h2>
    <FestivalWave {...props}/>
    <PremiumMatrix data={data} horizon={horizon}/>
    <Runway data={data} route={route}/>
    <h2 className="insight-chapter">When to book and fly</h2>
    <BookingCurve data={data}/>
    <WeekRhythm data={data}/>
    <FareClock data={data}/>
    <h2 className="insight-chapter">The market</h2>
    <Airlines data={data} route={route}/>
    <Corridor {...props}/>
    <p className="insight-sources">Festival dates: {data.festivals.map((f, i) => <span key={f.id}>{i ? ", " : ""}<a href={f.source} target="_blank" rel="noreferrer">{f.name}</a> ({shortDate(f.date)})</span>)}. Departure windows include the usual travel days around each festival.</p>
  </div>;
}
