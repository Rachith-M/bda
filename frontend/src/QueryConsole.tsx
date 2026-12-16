import { useEffect, useMemo, useRef, useState } from "react";
import Icon from "./Icon";
import { API_BASE, downloadCsv, getJson } from "./lib";
import { FONT, GRID, INK, SERIES, axisText, tooltip, useChart } from "./chartKit";

type Schema = { tables: Array<{ name: string; columns: Array<{ name: string; type: string }> }>; examples: Array<{ title: string; sql: string }>; spark_available: boolean; max_rows: number };
type Result = { engine: "spark" | "sqlite"; columns: string[]; rows: Array<Array<string | number | null>>; truncated: boolean; elapsed_ms: number };
type Engine = "auto" | "spark" | "sqlite";
const TABLE_NOTES: Record<string, string> = {
  observations: "Every recorded search result, one row per flight. Missing fares have no total_fare.",
  daily_fares: "One row per collection day, route and booking window, with the median and lowest live fare.",
  status_counts: "How many results of each outcome every collection day produced.",
  festivals: "The festival calendar used on the Insights page.",
};

async function runQuery(sql: string, engine: Engine, signal: AbortSignal): Promise<Result> {
  const response = await fetch(`${API_BASE}/api/query`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sql, engine, limit: 1000 }), signal });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof body.detail === "string" ? body.detail : "The query could not run.");
  return body as Result;
}

function ResultChart({ result }: { result: Result }) {
  const numeric = result.columns.map((_, i) => result.rows.length > 0 && result.rows.every(r => r[i] == null || typeof r[i] === "number"));
  const label = numeric.findIndex(n => !n), x = label >= 0 ? label : 0;
  const values = numeric.map((n, i) => n && i !== x ? i : -1).filter(i => i >= 0).slice(-3);
  const usable = values.length > 0 && result.rows.length > 1 && result.rows.length <= 200;
  const option = useMemo(() => usable ? ({
    animation: false, grid: { left: 70, right: 20, top: 16, bottom: 70 },
    tooltip: { ...tooltip, trigger: "axis" },
    xAxis: { type: "category", data: result.rows.map(r => String(r[x])), axisLabel: { ...axisText, rotate: result.rows.length > 12 ? 40 : 0, hideOverlap: true }, axisTick: { show: false }, axisLine: { lineStyle: { color: GRID } } },
    yAxis: { type: "value", axisLabel: axisText, splitLine: { lineStyle: { color: GRID, type: "dashed" } } },
    series: values.map((v, k) => ({ name: result.columns[v], type: "bar", barMaxWidth: 28, barGap: "8%", data: result.rows.map(r => r[v]), itemStyle: { color: SERIES[k], borderRadius: [4, 4, 0, 0] } })),
    textStyle: { fontFamily: FONT, color: INK },
  }) : null, [result, usable, values, x]);
  const ref = useChart(option, 320);
  if (!usable) return <p className="insight-empty">A chart needs a label column and at least one number column, with 2 to 200 rows. Up to three number columns are drawn.</p>;
  return <>{values.length > 1 && <div className="insight-key">{values.map((v, k) => <span key={v}><i style={{ background: SERIES[k] }}/>{result.columns[v]}</span>)}</div>}
    <div ref={ref} className="insight-chart" style={{ height: 320 }} role="img" aria-label={`Bar chart of ${values.map(v => result.columns[v]).join(" and ")} by ${result.columns[x]}`}/></>;
}

export default function QueryConsole() {
  const [schema, setSchema] = useState<Schema | null>(null), [schemaError, setSchemaError] = useState("");
  const [sql, setSql] = useState(""), [engine, setEngine] = useState<Engine>("auto");
  const [result, setResult] = useState<Result | null>(null), [error, setError] = useState(""), [running, setRunning] = useState(false), [chart, setChart] = useState(false);
  const editor = useRef<HTMLTextAreaElement>(null), pending = useRef<AbortController | null>(null);
  useEffect(() => {
    const c = new AbortController();
    getJson<Schema>("/api/query/schema", c.signal).then(s => { if (c.signal.aborted) return; setSchema(s); setSql(v => v || s.examples[0]?.sql || ""); }).catch(e => { if (!c.signal.aborted) setSchemaError(e.message); });
    return () => { c.abort(); pending.current?.abort(); };
  }, []);
  async function run() {
    if (!sql.trim() || running) return;
    pending.current?.abort(); const c = new AbortController(); pending.current = c;
    setRunning(true); setError("");
    try { setResult(await runQuery(sql, engine, c.signal)); }
    catch (e) { if (!c.signal.aborted) { setResult(null); setError(e instanceof TypeError ? "Couldn’t reach the data service. Check that it is running." : (e as Error).message); } }
    finally { if (!c.signal.aborted) setRunning(false); }
  }
  function insert(text: string) {
    const el = editor.current; if (!el) return;
    const start = el.selectionStart, end = el.selectionEnd, next = sql.slice(0, start) + text + sql.slice(end);
    setSql(next); requestAnimationFrame(() => { el.focus(); el.selectionStart = el.selectionEnd = start + text.length; });
  }
  if (schemaError) return <div className="alert" role="alert"><p><strong>The query service didn’t load.</strong> {schemaError}</p></div>;
  if (!schema) return <div className="page-loading" role="status"><span className="skeleton"/><span className="sr-only">Loading the tables</span></div>;
  return <div className="query">
    <aside className="query-schema" aria-label="Tables">
      <h2>Tables</h2>
      {schema.tables.map(t => <details key={t.name} open={t.name === "observations"}><summary><button type="button" className="query-token" onClick={e => { e.preventDefault(); insert(t.name); }}>{t.name}</button></summary>
        <p>{TABLE_NOTES[t.name]}</p>
        <ul>{t.columns.map(c => <li key={c.name}><button type="button" className="query-token" onClick={() => insert(c.name)}>{c.name}</button><span>{c.type}</span></li>)}</ul></details>)}
      <h2>Examples</h2>
      <ul className="query-examples">{schema.examples.map(e => <li key={e.title}><button type="button" onClick={() => { setSql(e.sql); setResult(null); setError(""); editor.current?.focus(); }}>{e.title}</button></li>)}</ul>
    </aside>
    <section className="query-main" aria-label="SQL query">
      <div className="query-editor">
        <label htmlFor="query-sql" className="sr-only">SQL query</label>
        <textarea id="query-sql" ref={editor} value={sql} spellCheck={false} onChange={e => setSql(e.target.value)} rows={9}
          onKeyDown={e => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); run(); } }}/>
        <div className="query-bar">
          <label><span>Engine</span><select value={engine} onChange={e => setEngine(e.target.value as Engine)}>
            <option value="auto">Automatic</option><option value="spark" disabled={!schema.spark_available}>Spark SQL{schema.spark_available ? "" : " (not installed)"}</option><option value="sqlite">SQLite</option></select></label>
          <p>{schema.spark_available ? "Spark SQL is available. Its first query takes a few seconds to start." : "Spark isn’t installed on this computer, so queries run on SQLite. The tables and most SQL are the same."}</p>
          <button type="button" className="button button-solid" onClick={run} disabled={running || !sql.trim()}>{running ? "Running…" : "Run query"}<kbd>Ctrl Enter</kbd></button>
        </div>
      </div>
      <p className="query-rules">Read only: one SELECT or WITH statement, up to {schema.max_rows.toLocaleString("en-IN")} rows. Nothing you run can change the data.</p>
      {error && <div className="alert" role="alert"><Icon name="info"/><p><strong>The query didn’t run.</strong> {error}</p></div>}
      {result && <div className="query-result" aria-live="polite">
        <div className="query-result-head">
          <p><strong>{result.rows.length.toLocaleString("en-IN")} row{result.rows.length === 1 ? "" : "s"}</strong>{result.truncated ? `, the first ${schema.max_rows.toLocaleString("en-IN")} shown` : ""} · {result.engine === "spark" ? "Spark SQL" : "SQLite"} · {result.elapsed_ms.toLocaleString("en-IN")} ms</p>
          <div className="segmented" role="group" aria-label="Result view"><button type="button" aria-pressed={!chart} onClick={() => setChart(false)}>Table</button><button type="button" aria-pressed={chart} onClick={() => setChart(true)}>Chart</button></div>
          <button type="button" className="button button-quiet" onClick={() => downloadCsv("aerostat-query.csv", [result.columns, ...result.rows])} disabled={!result.rows.length}><Icon name="download" size={16}/>CSV</button>
        </div>
        {chart ? <ResultChart result={result}/> : result.rows.length ? <div className="query-table"><table>
          <thead><tr>{result.columns.map((c, i) => <th key={i} scope="col">{c}</th>)}</tr></thead>
          <tbody>{result.rows.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} data-number={typeof v === "number"}>{v == null ? <span className="query-null">null</span> : typeof v === "number" ? v.toLocaleString("en-IN") : v}</td>)}</tr>)}</tbody></table></div>
          : <p className="insight-empty">The query ran and returned no rows.</p>}
      </div>}
    </section>
  </div>;
}
