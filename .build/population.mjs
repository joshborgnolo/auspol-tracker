/* population.mjs – builds data/population.json: Australia's estimated resident population each
   quarter with its two sources of growth, and the new homes completed and approved, behind the two
   population charts on Dawn's economy page. Three pulls of the ABS data API, never hand-entered:
     population – ERP_COMP_Q (National, state and territory population, cat 3101.0), from the June
                  quarter 1981; before that the ABS publishes annual figures only.
     completed  – BUILDING_ACTIVITY (cat 8752.0), dwelling units completed in new building work,
                  all sectors, Australia, original, quarterly from 1955.
     approved   – BA_GCCSA (Building Approvals, cat 8731.0), dwelling units approved in new building
                  work, all sectors, Australia, original, monthly from 1956, added into quarters
                  (only whole ones file).
     apartments – the flats, units and apartments among the approved (building type 130, so not
                  townhouses), from the September quarter 1991, the first the data API splits out.
                  Its completions split houses from all other homes only.
     privateCompleted – the completed homes built for private-sector owners (sector 1), from the
                  September quarter 1955. The rest were built for the public sector. It is taken as
                  total less private because the API's own public series (sector 5) prints 0 up to the
                  June quarter 1969, when the two others show the public homes were there.
     stock      – RES_DWELL_ST (Total value of dwellings, cat 6432.0), the number of residential
                  dwellings standing at each quarter's end, Australia, from the September quarter
                  2011, the first it is published for. Filed in thousands, as printed.
   "New" building work is the one basis both run on back to the 1950s; it leaves out the dwellings
   made by altering or converting a building (under 1% in recent years). Neither counts demolitions.

   Natural increase (births less deaths) and net overseas migration do NOT add up to the change in
   the population in every quarter. Between censuses the ABS spreads the intercensal difference (the
   gap between its running estimate and the next census) back over the quarters, so up to the last
   census applied the published change holds it too. The one-off arrivals in the count of the other
   territories (September 1993) and Norfolk Island (June 2016) also sit in that gap. Nothing here
   fills or shares it out: the three published series are filed as printed.

   The migration outlook is a separate store, data/nom-outlook.json, sourced from the ABS's Leading
   Indicator article and Treasury's Budget Appendix A (PDF through pdftotext). Those modelled and
   forecast records never enter the observed rows above.

   Run by the daily crosstabs pass (.build/crosstabs-updater.sh). Every run re-reads the whole series
   (the ABS revises it) and writes only on a change.
   - exit 0 success; last line `POPULATION_STATUS {json}`; exit 1 fetch/parse; exit 2 guard
   - --check never writes; --fixture-dir <dir> reads population.csv, completed.csv, approved.csv,
     apartments.csv, privateCompleted.csv and stock.csv there instead of the API, with the migration
     outlook read from abs-nom-leading.html and treasury-nom.txt in the same directory */
import { readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { TRACKER_UA, FETCH_TRIES, FETCH_TIMEOUT_MS, clean, writeAtomic } from "./extract-common.mjs";

const OUT = "data/population.json";
export const NOM_OUTLOOK_OUT = "data/nom-outlook.json";
export const ABS_NOM_URL = "https://www.abs.gov.au/articles/introducing-leading-indicator-net-overseas-migration";
export const TREASURY_NOM_URL = "https://budget.gov.au/content/bp3/download/bp3_14_appendix_a.pdf";
const API = "https://data.api.abs.gov.au/rest/data/ABS,";
const URLS = {
  population: API + "ERP_COMP_Q,1.0.0/3+9+10.AUS.Q",
  completed: API + "BUILDING_ACTIVITY/M7.AUS..1.9.100.10.Q",
  approved: API + "BA_GCCSA/1.1.9.1.100.10.AUS.M",
  apartments: API + "BA_GCCSA/1.1.9.1.130.10.AUS.M",
  privateCompleted: API + "BUILDING_ACTIVITY/M7.AUS..1.1.100.10.Q",
};
/* each homes series: where it starts, the fewest quarters it may have, a plausible quarter, and how
   old its newest quarter may grow (completions come a quarter and a half after it ends, approvals
   a month after its last month) */
export const HOMES = {
  completed: { first: "1955-03-31", min: 280, lo: 10000, hi: 80000, stale: 220 },
  approved: { first: "1956-03-31", min: 280, lo: 10000, hi: 90000, stale: 160 },
  apartments: { first: "1991-09-30", min: 135, lo: 1000, hi: 45000, stale: 160 },
  privateCompleted: { first: "1955-09-30", min: 280, lo: 9000, hi: 80000, stale: 220 },
};
const FIRST = "1981-06-30";
const STOCK_URL = API + "RES_DWELL_ST/4.AUS.Q";
export const STOCK = { first: "2011-09-30", min: 60, lo: 8500, hi: 20000, stale: 250 };
/* the June quarter's figures arrive in mid-December, about five and a half months on */
const STALE_DAYS = 290;
const END = { Q1: "03-31", Q2: "06-30", Q3: "09-30", Q4: "12-31" };

/* SDMX CSV → [[quarter end, population, natural increase, net overseas migration]], thousands */
export function populationRows(csv) {
  const [head, ...lines] = csv.trim().split(/\r?\n/);
  const col = head.split(",");
  const at = (n) => { const i = col.indexOf(n); if (i < 0) throw new Error("no column " + n); return i; };
  const [m, r, t, v, u] = ["MEASURE", "REGION", "TIME_PERIOD", "OBS_VALUE", "UNIT_MULT"].map(at);
  const by = new Map();
  for (const line of lines) {
    const c = line.split(",");
    if (c[r] !== "AUS" || c[v] === "") continue;
    if (c[u] !== "3") throw new Error("not in thousands: " + line);
    const q = /^(\d{4})-(Q[1-4])$/.exec(c[t]);
    if (!q) throw new Error("not a quarter: " + c[t]);
    const date = q[1] + "-" + END[q[2]];
    if (!by.has(date)) by.set(date, {});
    by.get(date)[c[m]] = Number(c[v]);
  }
  return [...by.keys()].sort().map((date) => {
    const q = by.get(date), row = [date, q["10"], q["3"], q["9"]];
    if (!row.slice(1).every(Number.isFinite)) throw new Error(date + " is missing a series");
    return row;
  });
}

/* SDMX CSV of one homes series → [[quarter end, dwellings]]; months are added into whole quarters */
export function homeRows(csv) {
  const [head, ...lines] = csv.trim().split(/\r?\n/);
  const col = head.split(",");
  const at = (n) => { const i = col.indexOf(n); if (i < 0) throw new Error("no column " + n); return i; };
  const [t, v, u] = ["TIME_PERIOD", "OBS_VALUE", "UNIT_MULT"].map(at);
  const by = new Map(), seen = new Set();
  for (const line of lines) {
    const c = line.split(",");
    if (c[v] === "") continue;
    if (c[u] !== "" && c[u] !== "0") throw new Error("not a count of dwellings: " + line);
    if (seen.has(c[t])) throw new Error("two series in one pull at " + c[t]);
    seen.add(c[t]);
    const q = /^(\d{4})-(Q[1-4])$/.exec(c[t]), m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(c[t]);
    if (!q && !m) throw new Error("not a quarter or a month: " + c[t]);
    const date = q ? q[1] + "-" + END[q[2]] : m[1] + "-" + END["Q" + Math.ceil(+m[2] / 3)];
    const have = by.get(date) || { n: 0, parts: 0, want: q ? 1 : 3 };
    have.n += Number(c[v]);
    have.parts += 1;
    by.set(date, have);
  }
  return [...by.keys()].sort().filter((d) => by.get(d).parts === by.get(d).want).map((d) => [d, by.get(d).n]);
}

/* SDMX CSV of the standing stock → [[quarter end, dwellings in thousands]] */
export function stockRows(csv) {
  const [head, ...lines] = csv.trim().split(/\r?\n/);
  const col = head.split(",");
  const at = (n) => { const i = col.indexOf(n); if (i < 0) throw new Error("no column " + n); return i; };
  const [m, r, t, v, u] = ["MEASURE", "REGION", "TIME_PERIOD", "OBS_VALUE", "UNIT_MULT"].map(at);
  return lines.map((l) => l.split(",")).filter((c) => c[v] !== "").map((c) => {
    const q = /^(\d{4})-(Q[1-4])$/.exec(c[t]);
    if (!q || c[m] !== "4" || c[r] !== "AUS" || c[u] !== "3") throw new Error("not Australia's dwellings in thousands: " + c.join(","));
    return [q[1] + "-" + END[q[2]], Number(c[v])];
  }).sort((a, b) => a[0].localeCompare(b[0]));
}
export function stockGuard(rows, before = []) {
  const bad = [];
  if (!rows.length || rows[0][0] !== STOCK.first) bad.push("stock: no longer starts at " + STOCK.first);
  if (rows.length < Math.max(STOCK.min, before.length)) bad.push(`stock: only ${rows.length} quarters (had ${before.length})`);
  rows.forEach(([date, n], i) => {
    if (!(n > STOCK.lo && n < STOCK.hi)) bad.push(`stock ${date}: ${n} thousand dwellings`);
    if (i && !nextQuarter(rows[i - 1][0], date)) bad.push(`stock ${rows[i - 1][0]} → ${date}: not the next quarter`);
  });
  return bad;
}

const nextQuarter = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + +b.slice(5, 7) - +a.slice(5, 7) === 3;
export function homesGuard(id, rows, before = []) {
  const s = HOMES[id], bad = [];
  if (!rows.length || rows[0][0] !== s.first) bad.push(`${id}: no longer starts at ${s.first}`);
  if (rows.length < Math.max(s.min, before.length)) bad.push(`${id}: only ${rows.length} quarters (had ${before.length})`);
  rows.forEach(([date, n], i) => {
    if (!(n > s.lo && n < s.hi)) bad.push(`${id} ${date}: ${n} dwellings`);
    if (i && !nextQuarter(rows[i - 1][0], date)) bad.push(`${id} ${rows[i - 1][0]} → ${date}: not the next quarter`);
  });
  return bad;
}

/* what the pull must look like before it may replace the file */
export function populationGuard(rows, before = []) {
  const bad = [];
  if (!rows.length || rows[0][0] !== FIRST) bad.push("series no longer starts at " + FIRST);
  if (rows.length < Math.max(180, before.length)) bad.push(`only ${rows.length} quarters (had ${before.length})`);
  rows.forEach(([date, pop, ni, nom], i) => {
    if (!(pop > 14000 && pop < 45000)) bad.push(`${date}: population ${pop}`);
    if (!(ni > 0 && ni < 80)) bad.push(`${date}: natural increase ${ni}`);
    if (!(nom > -150 && nom < 300)) bad.push(`${date}: migration ${nom}`);
    if (!i) return;
    const p = rows[i - 1];
    if (!nextQuarter(p[0], date)) bad.push(`${p[0]} → ${date}: not the next quarter`);
    /* the widest gap on record is 7,000 (2010–11) */
    if (Math.abs(pop - p[1] - ni - nom) > 12) bad.push(`${date}: the change is ${(pop - p[1]).toFixed(1)}k, its two sources ${(ni + nom).toFixed(1)}k`);
  });
  return bad;
}

async function pull(id) {
  const i = process.argv.indexOf("--fixture-dir");
  if (i >= 0) return readFileSync(process.argv[i + 1] + "/" + id + ".csv", "utf8");
  let last;
  for (let n = 0; n < FETCH_TRIES; n++) {
    try {
      const res = await fetch(URLS[id] || STOCK_URL, { headers: { "user-agent": TRACKER_UA, accept: "application/vnd.sdmx.data+csv" }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
      if (!res.ok) throw Object.assign(new Error("HTTP " + res.status), { httpStatus: res.status, sourceUrl: URLS[id] || STOCK_URL });
      return await res.text();
    } catch (e) { last = e; }
  }
  throw Object.assign(new Error("ABS " + id + ": " + last.message), { httpStatus: last?.httpStatus, sourceUrl: last?.sourceUrl });
}

/* ---- NOM outlook: sourced model/forecast records, never observed rows ---- */
const QEND = { Mar: "03-31", Jun: "06-30", Sep: "09-30", Dec: "12-31" };
const MONTHS = { january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12 };
const isoDay = (y, m, d) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
function outlookQuarter(label) {
  const q = /^(Mar|Jun|Sep|Dec)[ -](\d{4}|\d{2})$/.exec(label.trim());
  if (!q) throw new Error("NOM outlook: not a named quarter: " + label);
  const year = q[2].length === 2 ? 2000 + Number(q[2]) : Number(q[2]);
  return `${year}-${QEND[q[1]]}`;
}
const sourceNumber = (v, what) => {
  const printed = String(v).trim();
  if (!/^-?[\d,]+(?:\.\d+)?$/.test(printed)) throw new Error("NOM outlook: non-finite " + what);
  const n = Number(printed.replaceAll(",", ""));
  if (!Number.isFinite(n)) throw new Error("NOM outlook: non-finite " + what);
  return n;
};
const chartJson = (s) => JSON.parse(s.replaceAll("&quot;", '"').replaceAll("&amp;", "&"));

/* Each chart's own caption, headers and embedded arrays identify the series. No chart relies on
   its position on the article, nor on a browser-generated CSV. */
export function absNomCharts(html) {
  return [...html.matchAll(/<pre class="chart-caption">([\s\S]*?)<\/pre>\s*<pre class="chart-headers">([\s\S]*?)<\/pre>\s*<pre class="chart-data">([\s\S]*?)<\/pre>/g)]
    .map((m) => ({ caption: clean(m[1]), headers: chartJson(m[2]), data: chartJson(m[3]) }));
}
function absChartRows(chart, seriesName) {
  const [labels, ...series] = chart.data, index = chart.headers.indexOf(seriesName);
  if (chart.headers[0] !== "" || index < 1 || series.length !== chart.headers.length - 1) {
    throw new Error(`ABS NOM outlook: ${seriesName}: missing chart column`);
  }
  if (!labels.every((d) => typeof d === "string")) throw new Error("ABS NOM outlook: no quarter labels");
  for (const row of series) if (row.length !== labels.length) throw new Error("ABS NOM outlook: shifted chart column");
  return labels.map((label, i) => ({ label, nomPeople: series[index - 1][i]?.[0] }))
    .filter((r) => r.nomPeople != null).map((r) => ({ date: outlookQuarter(r.label), nomPeople: sourceNumber(r.nomPeople, chart.caption) }));
}
function absRevisionRow(html) {
  for (const table of html.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/g)) {
    const rows = [...table[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)].map((r) =>
      [...r[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/g)].map((c) => clean(c[1])));
    const head = rows[0] || [];
    if (!["Measure released", "Reference quarter", "Revision Status", "Estimate"].every((h) => head.includes(h))) continue;
    const at = (name) => head.indexOf(name), row = rows.slice(1).find((r) => r[at("Measure released")] === "Leading Indicator of NOM");
    if (!row) throw new Error("ABS NOM outlook: no leading row in the revision table");
    const date = outlookQuarter(row[at("Reference quarter")]), revisionStatus = row[at("Revision Status")];
    const release = /released on (\d{1,2}) ([A-Za-z]+) (\d{4})/.exec(revisionStatus);
    if (!release || !MONTHS[release[2].toLowerCase()]) throw new Error("ABS NOM outlook: no preliminary release date in its revision status");
    return { date, nomPeople: sourceNumber(row[at("Estimate")], "ABS quarterly leading indicator"), revisionStatus,
      preliminaryReleaseDate: isoDay(Number(release[3]), MONTHS[release[2].toLowerCase()], Number(release[1])) };
  }
  throw new Error("ABS NOM outlook: revision-status table not found");
}

/* Raw ABS records only: the annual flow and the separate quarter amount are deliberately not
   interchangeable. The page's method wording is checked because an article replaced by a generic
   landing page must not publish a stale-looking number. */
export function parseAbsNomOutlook(html) {
  const article = clean(html);
  for (const phrase of ["does not replace official NOM estimates", "only one month of extra data", "usual four months"])
    if (!article.toLowerCase().includes(phrase.toLowerCase())) throw new Error("ABS NOM outlook: method wording missing: " + phrase);
  const charts = absNomCharts(html), annualChart = charts.find((c) => /\(annual\)/.test(c.caption));
  if (!annualChart) throw new Error("ABS NOM outlook: annual graph not found");
  const annual = absChartRows(annualChart, "Leading Indicator of NOM").at(-1);
  if (!annual) throw new Error("ABS NOM outlook: annual leading series is empty");
  const comparison = charts.find((c) => /comparison with initial estimate/.test(c.caption));
  if (!comparison) throw new Error("ABS NOM outlook: quarterly leading graph not found");
  const comparisonRows = absChartRows(comparison, "Leading Indicator of NOM"), quarter = absRevisionRow(html);
  const chartQuarter = comparisonRows.find((r) => r.date === quarter.date)?.nomPeople;
  if (chartQuarter !== quarter.nomPeople) throw new Error("ABS NOM outlook: quarterly graph and revision-status table disagree");
  if (annual.date !== quarter.date) throw new Error("ABS NOM outlook: annual and quarterly leading periods differ");
  const label = Object.keys(QEND)[Number(quarter.date.slice(5, 7)) / 3 - 1] + " " + quarter.date.slice(0, 4);
  return {
    name: "ABS Leading Indicator of NOM", source: ABS_NOM_URL, kind: "early modelled leading indicator",
    method: "The ABS's earliest modelled indication, using one month of extra data rather than the usual four for preliminary NOM modelling; it does not replace the official NOM estimates.",
    annual: { ...annual, period: "12 months to " + label, periodMonths: 12, revisionStatus: "Leading Indicator of NOM" },
    quarterly: { ...quarter, period: label, periodMonths: 3 },
  };
}

function fiscalDate(financialYear) {
  const m = /^(\d{4})-(\d{2})$/.exec(financialYear);
  if (!m || Number(m[2]) !== Number(m[1].slice(2)) + 1) throw new Error("Treasury NOM: not a financial year: " + financialYear);
  return `${Number(m[1]) + 1}-06-30`;
}

/* Treasury Appendix A, as pdftotext -layout. Table A.2's rightmost Australia column, not its
   states-only Total(a), supplies population; million becomes thousands explicitly. Table A.5's
   unmarked financial years are forecasts, while its (a) estimate is retained only in the source
   table and never made a forecast. */
export function parseTreasuryNomOutlook(text) {
  const edition = /Budget Paper No\. 1, (Budget Strategy and Outlook (\d{4}–\d{2}))/.exec(text);
  if (!edition) throw new Error("Treasury NOM: Budget edition not identified");
  if (!/The Centre forecasts net overseas migration/.test(text)) throw new Error("Treasury NOM: forecast wording not found");
  const popPart = text.split(/Table A\.2: Population by state, at 30 June \(million\)/)[1]?.split(/\n\s*Fertility\s*\n/)[0];
  if (!popPart || !/Total\(a\)\s+Australia/.test(popPart)) throw new Error("Treasury NOM: Table A.2 million/Australia headings not found");
  const population = [];
  for (const line of popPart.split(/\r?\n/)) {
    const m = /^\s*((?:\d{4}-\d{2})(?:\([a-z]\))?)\s+(.+)$/.exec(line);
    if (!m) continue;
    const financialYear = m[1].slice(0, 7), values = m[2].trim().split(/\s+/).map((v) => sourceNumber(v, "Treasury population"));
    if (values.length !== 10) throw new Error("Treasury NOM: Table A.2 column count changed at " + financialYear);
    population.push({ financialYear, date: fiscalDate(financialYear), populationThousands: values.at(-1) * 1000,
      revisionStatus: m[1].includes("(b)") ? "estimate" : "forecast" });
  }
  const nomPart = text.split(/Table A\.5: Net overseas migration, for years ending 30 June/)[1]?.split(/\n\s*Interstate migration\s*\n/)[0];
  if (!nomPart) throw new Error("Treasury NOM: Table A.5 heading not found");
  const header = nomPart.split(/\r?\n/).find((l) => /\d{4}-\d{2}/.test(l));
  const periods = header ? [...header.matchAll(/(\d{4}-\d{2})(?:\s*\(([a-z])\))?/g)].map((m) => ({ financialYear: m[1], estimate: !!m[2] })) : [];
  const nomLine = nomPart.split(/\r?\n/).find((l) => /Net overseas migration, Australia/.test(l));
  if (!nomLine || !periods.length) throw new Error("Treasury NOM: Table A.5 period or Australia row missing");
  const amounts = nomLine.split(/Net overseas migration, Australia/)[1].trim().split(/\s+/).map((v) => sourceNumber(v, "Treasury NOM"));
  if (amounts.length !== periods.length) throw new Error("Treasury NOM: Table A.5 columns shifted");
  const forecasts = periods.map((p, i) => ({ financialYear: p.financialYear, date: fiscalDate(p.financialYear), nomPeople: amounts[i], revisionStatus: p.estimate ? "estimate" : "forecast" }))
    .filter((r) => r.revisionStatus === "forecast");
  const out = { name: `Treasury ${edition[2]} Budget NOM forecasts`, publication: edition[1], edition: edition[2], source: TREASURY_NOM_URL,
    kind: "Budget forecasts, not targets", period: "financial years ending 30 June", populationTable: "Table A.2, rightmost Australia column, million converted to thousands",
    population, forecasts };
  treasuryNomRecords(out); // every forecast, its same-year row and its preceding-year denominator
  return out;
}

/* Match each forecast's denominator from its own source table. Shares derived later must never reuse
   one old population for the whole forecast horizon. */
export function treasuryNomRecords(treasury) {
  if (!treasury?.population?.length || !treasury?.forecasts?.length) throw new Error("Treasury NOM: empty population or forecast table");
  const at = new Map(treasury.population.map((r) => [r.date, r.populationThousands]));
  return treasury.forecasts.map((r) => {
    const denominatorDate = `${Number(r.date.slice(0, 4)) - 1}-06-30`, denominatorThousands = at.get(denominatorDate), populationThousands = at.get(r.date);
    if (![r.nomPeople, denominatorThousands, populationThousands].every(Number.isFinite)) throw new Error(`Treasury NOM: no matching population for ${r.financialYear}`);
    const sharePct = r.nomPeople / 1000 / denominatorThousands * 100;
    if (!Number.isFinite(sharePct) || Math.abs(sharePct) > 20) throw new Error(`Treasury NOM: implausible derived share for ${r.financialYear}`);
    return { ...r, populationThousands, denominatorDate, denominatorThousands, sharePct };
  });
}

export function makeNomOutlook(absHtml, treasuryText) {
  const abs = parseAbsNomOutlook(absHtml), treasury = parseTreasuryNomOutlook(treasuryText);
  const out = {
    _about: "Raw migration-outlook records for Dawn's NOM overlays, generated by .build/population.mjs; never hand-edit. ABS annual.nomPeople is the flow over the stated 12 months and quarterly.nomPeople is the separate September-quarter amount, both people. Treasury nomPeople are whole people and populationThousands are thousands of people from Table A.2's Australia column (million multiplied by 1000). These are modelled/forecast records, not observed NOM results and not policy targets. Derived percentage shares are calculated in .build/dawn/economy-data.mjs against population at the preceding period end.",
    abs, treasury,
  };
  for (const r of [abs.annual, abs.quarterly, ...treasury.forecasts]) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.date) || !Number.isFinite(r.nomPeople) || Math.abs(r.nomPeople) > 1000000)
      throw new Error("NOM outlook: shifted date or non-finite/implausible NOM record");
  }
  if (new Set(treasury.forecasts.map((r) => r.date)).size !== treasury.forecasts.length || treasury.forecasts.some((r, i, a) => i && r.date <= a[i - 1].date))
    throw new Error("Treasury NOM: duplicate or shifted financial years");
  treasuryNomRecords(treasury);
  return out;
}

async function pullOutlookUrl(url, binary = false) {
  let last;
  for (let n = 0; n < FETCH_TRIES; n++) {
    try {
      const res = await fetch(url, { headers: { "user-agent": TRACKER_UA }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
      if (!res.ok) throw Object.assign(new Error("HTTP " + res.status), { httpStatus: res.status, sourceUrl: url });
      return binary ? Buffer.from(await res.arrayBuffer()) : await res.text();
    } catch (e) { last = e; }
  }
  throw Object.assign(new Error("NOM outlook source " + url + ": " + last.message), { httpStatus: last?.httpStatus, sourceUrl: last?.sourceUrl });
}
async function pullNomOutlook() {
  const i = process.argv.indexOf("--fixture-dir");
  if (i >= 0) {
    const dir = process.argv[i + 1];
    return makeNomOutlook(readFileSync(dir + "/abs-nom-leading.html", "utf8"), readFileSync(dir + "/treasury-nom.txt", "utf8"));
  }
  const absHtml = await pullOutlookUrl(ABS_NOM_URL), pdf = await pullOutlookUrl(TREASURY_NOM_URL, true);
  const treasuryText = execFileSync("pdftotext", ["-layout", "-", "-"], { input: pdf, encoding: "utf8", maxBuffer: 8 << 20 });
  return makeNomOutlook(absHtml, treasuryText);
}

const block = (key, rows) => ' "' + key + '": [\n  ' + rows.map((r) => JSON.stringify(r)).join(",\n  ") + "\n ]";

export function absOutageError(e) {
  if (e?.httpStatus !== 503 || !e.sourceUrl) return false;
  const host = new URL(e.sourceUrl).hostname;
  return host === "data.api.abs.gov.au" || host === "www.abs.gov.au";
}
function populationLaneState(series, now = Date.now()) {
  return {
    newest: Object.fromEntries(Object.entries(series).map(([k, [nowRows]]) => [k, nowRows.at(-1)[0]])),
    stale: Object.entries(series).filter(([, [nowRows, days]]) => (now - Date.parse(nowRows.at(-1)[0])) / 864e5 > days).map(([k]) => k),
  };
}
export function populationOutageStatus(old, oldOutlook, now = Date.now()) {
  const series = { population: [old.rows, STALE_DAYS], stock: [old.stock, STOCK.stale], ...Object.fromEntries(Object.keys(HOMES).map((id) => [id, [old[id], HOMES[id].stale]])) };
  return {
    changed: false,
    ...populationLaneState(series, now),
    outlook: { annual: oldOutlook.abs.annual.date, quarterly: oldOutlook.abs.quarterly.date, treasuryThrough: oldOutlook.treasury.forecasts.at(-1).date },
    blocked: ["abs"],
  };
}

async function main() {
  const rows = populationRows(await pull("population"));
  const homes = {};
  for (const id of Object.keys(HOMES)) homes[id] = homeRows(await pull(id));
  const stock = stockRows(await pull("stock"));
  const nomOutlook = await pullNomOutlook();
  const old = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : null;
  const oldOutlook = existsSync(NOM_OUTLOOK_OUT) ? JSON.parse(readFileSync(NOM_OUTLOOK_OUT, "utf8")) : null;
  const bad = [...populationGuard(rows, old?.rows || []), ...Object.keys(HOMES).flatMap((id) => homesGuard(id, homes[id], old?.[id] || []))];
  bad.push(...stockGuard(stock, old?.stock || []));
  const all = new Map(homes.approved);
  bad.push(...homes.apartments.filter(([d, n]) => !(n < all.get(d))).map(([d]) => `apartments ${d}: not fewer than all homes approved`));
  const total = new Map(homes.completed);
  bad.push(...homes.privateCompleted.filter(([d, n]) => !(n <= total.get(d) && n > total.get(d) * 0.6)).map(([d]) => `privateCompleted ${d}: not 60–100% of all homes completed`));
  if (bad.length) { console.error(bad.slice(0, 8).join("\n")); process.exit(2); }
  const about = "Behind Dawn’s two population charts. rows: Australia’s estimated resident population by quarter, [quarter end, population, natural increase in the quarter, net overseas migration in the quarter], thousands of people as printed (ABS cat 3101.0, data API ERP_COMP_Q measures 10, 3 and 9); the two sources do not add up to the change where it also holds an intercensal difference. completed and approved: [quarter end, dwellings] in new building work, all sectors, original (ABS cat 8752.0, data API BUILDING_ACTIVITY M7; cat 8731.0, BA_GCCSA, its months added into whole quarters). apartments: the flats, units and apartments among approved (BA_GCCSA building type 130). privateCompleted: the completed built for private-sector owners (BUILDING_ACTIVITY sector 1); the rest are public sector. stock: [quarter end, residential dwellings standing, thousands] (cat 6432.0, RES_DWELL_ST measure 4). Built by .build/population.mjs, never hand-edit.";
  const next = '{\n "_about": ' + JSON.stringify(about) + ",\n" + [block("rows", rows), ...Object.keys(HOMES).map((id) => block(id, homes[id])), block("stock", stock)].join(",\n") + "\n}\n";
  const series = { population: [rows, STALE_DAYS, old?.rows], stock: [stock, STOCK.stale, old?.stock], ...Object.fromEntries(Object.keys(HOMES).map((id) => [id, [homes[id], HOMES[id].stale, old?.[id]]])) };
  const populationChanged = !old || Object.values(series).some(([now, , was]) => JSON.stringify(was) !== JSON.stringify(now));
  const outlookText = JSON.stringify(nomOutlook, null, 2) + "\n", outlookChanged = JSON.stringify(oldOutlook) !== JSON.stringify(nomOutlook);
  const changed = populationChanged || outlookChanged;
  if (!process.argv.includes("--check")) {
    if (populationChanged) writeAtomic(OUT, next);
    if (outlookChanged) writeAtomic(NOM_OUTLOOK_OUT, outlookText);
  }
  console.log("POPULATION_STATUS " + JSON.stringify({ changed,
    ...populationLaneState(series),
    outlook: { annual: nomOutlook.abs.annual.date, quarterly: nomOutlook.abs.quarterly.date, treasuryThrough: nomOutlook.treasury.forecasts.at(-1).date } }));
}
if (process.argv[1] && process.argv[1].endsWith("population.mjs")) main().catch((e) => {
  if (absOutageError(e) && !process.argv.includes("--fixture-dir") && existsSync(OUT) && existsSync(NOM_OUTLOOK_OUT)) {
    console.log(`warning ABS: ${e.message}; the filed population rows and migration outlook are kept`);
    const old = JSON.parse(readFileSync(OUT, "utf8")), oldOutlook = JSON.parse(readFileSync(NOM_OUTLOOK_OUT, "utf8"));
    console.log("POPULATION_STATUS " + JSON.stringify(populationOutageStatus(old, oldOutlook)));
    return;
  }
  console.error(e.message);
  process.exit(1);
});
