#!/usr/bin/env node
/* OECD Trust Survey's Australia and named OECD-average rows. The CSO results
   page publishes the same named cohort as a tagged chart, which is a fail-
   closed fallback when the full REST endpoint is temporarily unavailable.
   Values always come from the published series, never a local country mean. */

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "data", "trust-government.json");
export const CSO_RESULTS = "https://www.cso.ie/en/releasesandpublications/ep/p-trsic/trustsurvey2025internationalcomparisons/results/";
export const CSO_DATASET = "https://ws.cso.ie/public/api.restful/PxStat.Data.Cube_API.ReadDataset/TRA312/JSON-stat/2.0/en";
const APSC = "https://www.apsc.gov.au/initiatives-and-programs/workforce-information/research-analysis-and-publications/state-service/state-service-report-2025-26/trusted-and-accountable-aps/public-trust-aps";

function position(category, id) {
  if (!category) throw new Error("dataset is missing its category map");
  if (Array.isArray(category.index)) return category.index.indexOf(id);
  const value = category.index?.[id];
  if (value == null) throw new Error("dataset is missing category " + id);
  return value;
}

function rowValue(dataset, categoryId, id, year = null) {
  const dimensions = dataset.id || Object.keys(dataset.dimension);
  if (!Array.isArray(dataset.size) || dimensions.length !== dataset.size.length)
    throw new Error("dataset has inconsistent dimension sizes");
  const ids = dataset.dimension[categoryId]?.category;
  if (position(ids, id) < 0) throw new Error("unknown dataset category " + id);
  let offset = 0;
  dimensions.forEach((key, i) => {
    const category = dataset.dimension[key]?.category;
    let at = 0;
    if (key === categoryId) at = position(category, id);
    else if (key === "TLIST(A1)" && year != null) at = position(category, String(year));
    if (at < 0) throw new Error("missing coordinate " + key);
    offset += at * dataset.size.slice(i + 1).reduce((a, n) => a * n, 1);
  });
  const v = dataset.value?.[offset];
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

export function fieldworkOf(text) {
  const m = String(text).replace(/\s+/g, " ").match(/\b(10 September)\D+(5 November) (2025)\b/i);
  return m && /fieldwork|survey|collected|data collection/i.test(text)
    ? `${m[1]} – ${m[2]} ${m[3]}` : null;
}

export function readChart(data) {
  const dataset = data.dataset || data;
  if (!dataset.dimension || !Array.isArray(dataset.value)) return null;
  const time = dataset.dimension["TLIST(A1)"];
  if (time?.label !== "Year") return null;
  const country = dataset.dimension.C03846V04596;
  const institution = dataset.dimension.C03920V04672;
  const statistic = dataset.dimension.STATISTIC;
  const includes = (category, id) => Array.isArray(category?.index)
    ? category.index.includes(id) : category?.index?.[id] != null;
  if (country?.category?.label?.XX1 !== "OECD average" || country.category?.label?.AU !== "Australia") return null;
  if (!includes(statistic?.category, "TRA312C01") || !includes(institution?.category, "910")) return null;
  if (!/trust in people and institutions/i.test(institution?.label || "")
    || institution.category?.label?.["910"] !== "National Government (OECD)") return null;
  if (statistic?.category?.label?.TRA312C01 !== "Percentage of People") return null;
  const years = (Array.isArray(time.category.index) ? time.category.index : Object.keys(time.category.index))
    .filter((y) => /^20\d\d$/.test(y)).sort();
  const year = years.at(-1);
  if (!year) throw new Error("the national-government data has no survey year");
  const au = rowValue(dataset, "C03846V04596", "AU", year);
  const average = rowValue(dataset, "C03846V04596", "XX1", year);
  if (au == null || average == null || au < 0 || au > 100 || average < 0 || average > 100)
    throw new Error("published national-government means are missing or outside 0–100");
  const geo = country.category.index;
  const countries = (Array.isArray(geo) ? geo : Object.keys(geo))
    .filter((id) => id !== "XX1" && rowValue(dataset, "C03846V04596", id, year) != null).length;
  if (!countries) throw new Error("cohort is missing its published country count");
  return { year, au, average, countries, statistic: statistic.category.label.TRA312C01,
    institution: institution.category.label["910"],
    cohort: country.category.label.XX1 };
}

function jsonObjectAt(source, start) {
  let depth = 0, quote = false, escape = false;
  for (let i = start; i < source.length; i++) {
    const char = source[i];
    if (quote) {
      if (escape) escape = false;
      else if (char === "\\") escape = true;
      else if (char === '"') quote = false;
      continue;
    }
    if (char === '"') { quote = true; continue; }
    if (char === "{") depth++;
    if (char === "}" && --depth === 0) return { text: source.slice(start, i + 1), end: i + 1 };
  }
  return null;
}

export function readResultsPage(html) {
  const candidates = [];
  for (const match of html.matchAll(/["']?response["']?\s*:\s*/g)) {
    const start = html.slice(match.index).indexOf("{") + match.index;
    const object = jsonObjectAt(html, start);
    if (!object) throw new Error("a CSO chart's JSON response is incomplete");
    candidates.push(JSON.parse(object.text));
  }
  if (!candidates.length && /"dimension"\s*:/.test(html)) {
    try { candidates.push(JSON.parse(html)); } catch { /* embedded source is the expected shape */ }
  }
  const readings = candidates.map(readChart).filter(Boolean);
  if (!readings.length) throw new Error("no National Government chart is embedded in the CSO results page");
  readings.sort((a, b) => a.year.localeCompare(b.year));
  return { reading: readings.at(-1), source: CSO_RESULTS };
}

async function fetchBody(url, request = null) {
  try {
    const response = await fetch(url, {
      method: request ? "POST" : "GET",
      ...(request ? { body: JSON.stringify(request) } : {}),
      signal: AbortSignal.timeout(25000),
      headers: { "user-agent": "auspol-tracker/1.0 (OECD trust reader)", accept: "application/json, text/html", ...(request ? { "content-type": "application/json" } : {}) },
    });
    if (!response.ok) throw new Error(response.status + " " + url);
    return Buffer.from(await response.arrayBuffer());
  } catch (fetchFailure) {
    try {
      return execFileSync("curl", ["--fail", "--silent", "--show-error", "--location", "--max-time", "25", ...(request ? ["-H", "Content-Type: application/json", "--data-binary", JSON.stringify(request)] : []), url], { maxBuffer: 30 * 1024 * 1024, timeout: 30000 });
    } catch {
      throw new Error(`source cannot be read (${url}); ${fetchFailure.message}`);
    }
  }
}

async function getApsFieldwork(reader) {
  const text = (await reader(APSC)).toString().replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  return fieldworkOf(text);
}

export function applyWave(store, reading, source, field) {
  const au = store.series.find((s) => s.id === "oecd-au");
  const avg = store.series.find((s) => s.id === "oecd-avg");
  const oldAu = au?.readings.at(-1), oldAvg = avg?.readings.at(-1);
  if (!oldAu || !oldAvg) throw new Error("both OECD source series must exist");
  if (reading.year < oldAu.date.slice(0, 4) || reading.year !== oldAvg.date.slice(0, 4) && reading.year < oldAvg.date.slice(0, 4))
    throw new Error("OECD release would move the cohort backwards");
  const sameYear = reading.year === oldAvg.date.slice(0, 4);
  if (sameYear && (reading.average !== oldAvg.v || reading.countries !== oldAvg.countries ||
    reading.au !== oldAu.v || reading.year !== oldAu.date.slice(0, 4)))
    throw new Error(`published ${reading.year} figures do not match filed values: avg ${reading.average}/${oldAvg.v}, countries ${reading.countries}/${oldAvg.countries}, AU ${reading.au}/${oldAu.v}`);
  if (!sameYear && reading.year < oldAu.date.slice(0, 4)) throw new Error("new OECD and Australian waves are not aligned");
  const nextAvg = { ...oldAvg, ...(sameYear ? {} : {
    date: `${reading.year}-${oldAvg.date.slice(5)}`, v: reading.average, countries: reading.countries,
  }), approxDate: true };
  if (!sameYear) delete nextAvg.source;
  const nextAu = sameYear ? { ...oldAu } : {
    date: `${reading.year}-${oldAu.date.slice(5)}`, v: reading.au,
  };
  if (field) { nextAu.field = field; delete nextAu.approxDate; }
  else if (!sameYear) nextAu.approxDate = true;
  /* A wave already on file is only checked: the same figures leave its source and
     note as written. Rewriting them put a raw data address where the OECD's page
     was, dropped the earlier waves' notes, and read as a new wave every day. */
  if (sameYear) return { ...store, series: store.series.map((s) =>
    s.id === "oecd-avg" ? { ...s, readings: [...s.readings.slice(0, -1), nextAvg] }
    : s.id === "oecd-au" ? { ...s, readings: [...s.readings.slice(0, -1), nextAu] }
    : s) };
  return { ...store, series: store.series.map((s) => s.id === "oecd-average" ? s :
    s.id === "oecd-avg" ? { ...s, source, note: "Published named OECD cohort average; never recomputed from the country rows. November is only an approximate chart-placement month for annual releases.",
      readings: [...s.readings, nextAvg] }
    : s.id === "oecd-au" ? { ...s, source,
      readings: [...s.readings, nextAu] }
    : s) };
}

export function requestsFromResults(html) {
  const decoded = html.replace(/&quot;|&#34;/g, '"').replace(/&amp;/g, "&").replace(/&#0*39;|&apos;/g, "'");
  return [...decoded.matchAll(/pxWidget\.queue\(/g)].flatMap((match) => {
    const object = jsonObjectAt(decoded, decoded.indexOf("{", match.index));
    if (!object) return [];
    let spec;
    try { spec = JSON.parse(object.text); }
    catch { return []; } // unrelated comments/examples on the page are not chart data
    return spec.data?.datasets || [];
  }).map((dataset) => dataset.api?.query).filter(Boolean);
}

export async function readFromResultQuery(html, reader = fetchBody) {
  const queries = requestsFromResults(html).filter((q) =>
    q.data?.params?.dimension?.C03920V04672?.category?.index?.[0] === "910");
  const readings = [];
  for (const q of queries) {
    const origin = new URL(q.url);
    if (origin.protocol !== "https:" || !["www.cso.ie", "ws.cso.ie"].includes(origin.hostname)) continue;
    if (q.data?.method !== "PxStat.Data.Cube_API.ReadPreDataset") continue;
    const raw = await reader(q.url, q.data);
    let body;
    try { body = JSON.parse(raw); }
    catch { throw new Error("CSO chart query did not return JSON: " + raw.toString().slice(0, 220)); }
    const reading = readChart(body.dataset || body);
    if (reading) readings.push(reading);
  }
  if (!readings.length) throw new Error("none of the CSO chart queries supplies a named National Government reading");
  readings.sort((a, b) => a.year.localeCompare(b.year));
  return { reading: readings.at(-1), source: CSO_RESULTS };
}

async function oneRetry(action) {
  try { return await action(); }
  catch (error) {
    if (!/source cannot be read/.test(error.message)) throw error;
    await new Promise((resolve) => setTimeout(resolve, 3000));
    return action();
  }
}

export async function readLatestOecd(store = JSON.parse(fs.readFileSync(OUT, "utf8")), reader = fetchBody) {
  let record;
  try {
    const dataset = JSON.parse(await reader(CSO_DATASET));
    record = { reading: readChart(dataset), source: CSO_DATASET };
    if (!record.reading) throw new Error("full CSO dataset has no National Government reading");
  } catch {
    const html = (await reader(CSO_RESULTS)).toString();
    try { record = readResultsPage(html); }
    catch { record = await oneRetry(() => readFromResultQuery(html, reader)); }
  }
  let field = null;
  if (record.reading.year === "2025") field = await getApsFieldwork(reader);
  const storeNext = applyWave(store, record.reading, record.source, field);
  const changed = JSON.stringify(storeNext) !== JSON.stringify(store);
  return { store: storeNext, changed, ...record.reading, source: record.source, field };
}

if (import.meta.url === pathToFileURL(path.resolve(process.argv[1] || "")).href) {
  const check = process.argv.includes("--check");
  try {
    const result = await readLatestOecd();
    if (result.changed && !check) {
      const tmp = OUT + ".tmp";
      fs.writeFileSync(tmp, JSON.stringify(result.store, null, 2) + "\n");
      fs.renameSync(tmp, OUT);
    }
    console.log("OECD_TRUST_STATUS " + JSON.stringify({ ...result, store: undefined, check }));
  } catch (error) {
    console.log("OECD_TRUST_STATUS " + JSON.stringify({ changed: false, guard: true, error: error.message }));
    process.exitCode = 3;
  }
}
