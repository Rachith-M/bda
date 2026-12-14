import { dateLabel, sourceName } from "./lib";
import type { DashboardData } from "./types";

const outcomes: Record<string, string> = {
  LIVE: "Fare recorded", MISSING: "No fare returned", SOLD_OUT: "Sold out", PARSER_ERROR: "Result could not be read", SOURCE_UNAVAILABLE: "Source unavailable",
  ACCESS_RESTRICTED: "Access restricted", INVALID: "Failed validation", OUTLIER: "Flagged as an outlier", STALE: "Out of date",
};

export function Quality({ data }: { data: DashboardData }) {
  const statuses = Object.entries(data.collection_statuses || {}).sort((a, b) => b[1] - a[1]), total = statuses.reduce((sum, [, count]) => sum + count, 0);
  return <div className="quality">
    <section className="quality-lead"><h2>{data.summary.coverage} of {data.summary.total_routes} routes matched their first day</h2>
      <p>A route counts towards the index only when the same airline, cabin and fare type was also seen on its reference day.</p>
      <ul className="coverage-routes">{data.routes.map(r => <li key={r.route} data-available={r.available}><span>{r.origin_name} to {r.destination_name}</span><b>{r.available ? "Fare recorded" : "No fare"}</b></li>)}</ul></section>
    <section className="quality-outcomes"><h2>{total.toLocaleString("en-IN")} results on {dateLabel(data.collection_date)}</h2>
      <p>All airlines in the selected routes and booking window. A missing fare stays missing. It is never stored as zero.</p>
      {statuses.length ? <dl>{statuses.map(([status, count]) => <div key={status} data-good={status === "LIVE"}><dt>{outcomes[status] || status.toLowerCase().replaceAll("_", " ")}</dt><dd>{count.toLocaleString("en-IN")}</dd><i aria-hidden="true"><b style={{ width: `${total ? Math.max(.6, count / total * 100) : 0}%` }}/></i></div>)}</dl> : <p>No collection results are available.</p>}</section>
    <section className="quality-facts"><h2>About this snapshot</h2><dl>
      <div><dt>Latest attempt</dt><dd>{dateLabel(data.collection_date)}</dd></div><div><dt>Latest index</dt><dd>{dateLabel(data.latest_date)}</dd></div>
      <div><dt>Days in the index</dt><dd>{data.trend.length}</dd></div><div><dt>Source</dt><dd>{data.source_ids.map(sourceName).join(", ") || "None"}</dd></div>
      <div><dt>Kind of data</dt><dd>{data.data_mode === "demo" ? "Simulated" : "Public search quotes"}</dd></div></dl>
      <p>Coverage is limited to these routes and to the flights each source returns. Search quotes can differ from the checkout price. Equal route weights and a short history limit what this says about the wider market.</p></section>
  </div>;
}

const steps = [
  ["Observe", "Record the source, airline, route, departure date and fare at the moment of collection, along with the version of the parser that read it."],
  ["Standardise", "Keep one-way, adult, economy, nonstop fares in rupees. Fares seen 1, 7, 15, 30 and 45 days ahead stay in separate series."],
  ["Match", "Take the median fare for each source, airline, cabin and fare type. Compare it with the same group on the route’s first day."],
  ["Measure", "Take the geometric mean of the matched price changes, then average the routes with equal weights."],
];
const questions = [
  ["What does 108.5 mean?", "Prices are 8.5% above the reference day, which is set to 100. A move of 8.5 points from any other value is not an 8.5% change."],
  ["How are routes weighted?", "Every matched route counts equally. When the set of matched routes changes from one day to the next, the index can move for that reason alone, so read it alongside coverage."],
  ["Why keep booking windows apart?", "A fare seen a week ahead and a fare seen the day before are different products. Mixing them would add booking-time effects to the price change."],
  ["What happens when data is missing?", "Unavailable, restricted, invalid and sold-out results each have their own label. None become a zero fare, and days without an index stay blank."],
  ["How does the MoSPI series relate?", "It is the official monthly airfare CPI, where 2012 is 100. The Aerostat index has its own reference day. The two are shown separately and never combined."],
  ["Is this an official CPI, or a booking site?", "Neither. It is a research prototype. The fares are search quotes that have not been checked at payment."],
];
export function Methodology() {
  return <div className="method">
    <ol className="method-steps">{steps.map(([title, text]) => <li key={title}><h2>{title}</h2><p>{text}</p></li>)}</ol>
    <figure className="formula"><div role="math" aria-label="Route index equals 100 times the geometric mean of fare today divided by fare on the reference day, over matched groups">
      <span>Route index</span><b>=</b><span>100</span><b>×</b><em>geometric<br/>mean</em><span className="fraction"><i>fare today</i><i>fare on the first day</i></span></div><figcaption>Calculated over matched groups only. The first day of each series is 100.</figcaption></figure>
    <section className="questions"><h2>Reading the number</h2><div>{questions.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div></section>
  </div>;
}
