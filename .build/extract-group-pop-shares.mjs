#!/usr/bin/env node
/* extract-group-pop-shares.mjs – build data/group-pop-shares.json: what share
   of ENROLLED VOTERS aged 18 and over each vote group makes up, drawn faint
   on the Dawn page's group chart.
     node .build/extract-group-pop-shares.mjs            from the cached counts
     node .build/extract-group-pop-shares.mjs --fetch    first re-read the AEC
       and ABS into .build/group-pop-src/ (needs `pdftotext` for 2010–2014)
   A new year: add its file to SNAPSHOTS and run with --fetch.

   THE ROLL. The AEC's "Elector count by division, age group and gender"
   (aec.gov.au/Enrolling_to_vote/Enrolment_stats/elector_count/; CC BY 4.0,
   © Commonwealth of Australia): one count a year – the close of the 2010
   election's rolls, then each 30 June – and the latest quarter. PDFs to
   2014, CSVs from 2015. Enrolled 16- and 17-year-olds are left out. Every
   row's age bands must add to its printed total, and every state's divisions
   to its printed state row, or the build stops.
   - age (18–34, 35–54, 55+): the roll's own bands;
   - gender: its Male and Female rows over all enrolled (a few are filed as
     indeterminate or unknown, so the two fall just short of 100);
   - state: each division's state;
   - seat type: each division's AEC demographic class
     (data/division-classifications.json) at the election whose divisions the
     count uses, an odd renamed one from the nearest election that has it;
   - generation: AN ESTIMATE. The roll prints five-year bands (70 and over
     together), which cut across the birth years the site uses (Pew's:
     Boomers 1946–64, Gen X 1965–80, Millennials 1981–96, Gen Z 1997–2012).
     Each band is divided as the ABS's residents of those single years of age
     are (ERP_Q, that June; CC BY 4.0). Someone aged a at a month m of year y
     was born in the year to then: m/12 of them in y − a, the rest in
     y − a − 1.
   - income: the two groups are slices of adults by income, so their shares
     are the definition.
   NOT HERE – education, language at home, housing and work status: the roll
   does not record them. No line is drawn rather than an estimate.
   Lines start at the first count, 2010; before it nothing is drawn. */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { writeAtomic } from "./atomic-write.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(ROOT, ".build", "group-pop-src", "rolls.json");
const AEC = "https://www.aec.gov.au/Enrolling_to_vote/Enrolment_stats/elector_count/";
/* [year-month of the count, the AEC's file] */
const SNAPSHOTS = [
  ["2010-07", "2010/elector-count-election-2010.pdf"],
  ["2011-06", "2011/elector-count-06-2011.pdf"], ["2012-06", "2012/elector-count-06-2012.pdf"],
  ["2013-06", "2013/elector-count-6-2013.pdf"], ["2014-06", "2014/elector-count-6-2014.pdf"],
  ...[2015, 2016, 2017].map((y) => [`${y}-06`, `${y}/elector-count-6-${y}.csv`]),
  ...[2018, 2019, 2020, 2021, 2022, 2023].map((y) => [`${y}-06`, `${y}/elector-count-jun-${y}.csv`]),
  ["2024-06", "2024/Elector Count Jun 2024.csv"], ["2025-06", "2025/Elector-Count-Jun-2025.csv"],
  ["2026-06", "2026/Elector-Count-Jun-2026.csv"], ["2026-09", "2026/Elector-Count-Sep-2026.csv"],
];
/* the youngest age of each band from 18; the last is open */
const BANDS = [18, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70];
const STATES = ["NSW", "VIC", "QLD", "WA", "SA", "TAS", "ACT", "NT"];

/* ------------------------------------------------------------- reading a count */
const csvCells = (line) => [...line.matchAll(/("(?:[^"]|"")*"|[^,]*)(,|$)/g)].map((m) => m[1].replace(/^"|"$/g, "").trim());
const figure = (t) => (t === "" || t === "-" ? 0 : +t.replace(/,/g, ""));
/* one row of a count: its label and every figure after it, a dash or a blank being nought */
function rowsOf(text, isCsv) {
  if (isCsv) return text.split(/\r?\n/).map(csvCells).map(([label, ...rest]) => ({ label: label || "", figs: rest }));
  return text.split("\n").map((line) => {
    const m = line.trim().match(/^([A-Za-z][A-Za-z'’\-. /]*?)\s+((?:(?:\d[\d,]*|-)(?:\s+|$))+)$/);
    return m ? { label: m[1].trim(), figs: m[2].trim().split(/\s+/) } : { label: "", figs: [] };
  });
}
function parseCount(text, isCsv, when) {
  /* a column before 18–19 ("16-17", or 2011's "17" alone) is the under-18s: left out */
  const young = /(16\s*-\s*17|(^|[\s,])17)["\s,]+18\s*-\s*19/m.test(text), n = BANDS.length + (young ? 1 : 0) + 1; // the figures a full row carries, total last
  const divisions = {}, printed = {};
  let state = null, current = null;
  for (const { label, figs } of rowsOf(text, isCsv)) {
    const name = label.trim(), values = (isCsv ? figs.slice(0, n) : figs).map(figure);
    if (values.length !== n || values.some((v) => !Number.isFinite(v))) continue;
    const total = values[n - 1];
    if (/^indeterminate|^unknown/i.test(name)) continue;                    // not used: the genders are read from their own rows
    /* a state's row is "NSW", or in the 2010 count "VIC Total"; the national row is not used */
    const asState = name.replace(/\s+total$/i, "");
    if (!total || (/total/i.test(name) && !STATES.includes(asState))) continue;
    const bands = values.slice(young ? 1 : 0, n - 1), sum = values.slice(0, n - 1).reduce((a, b) => a + b, 0);
    if (sum !== total) throw new Error(`${when}: ${name}'s age bands add to ${sum}, not its printed ${total}`);
    if (STATES.includes(asState)) { state = asState; printed[state] = bands; current = null; continue; }
    if (/^(female|male)$/i.test(name)) {
      if (current) divisions[current][name[0].toLowerCase() === "f" ? "f" : "m"] = bands.reduce((a, b) => a + b, 0);
      continue;
    }
    if (!state) continue;
    current = name.toLowerCase().replace(/’/g, "'");
    if (divisions[current]) throw new Error(`${when}: ${name} is printed twice`);
    divisions[current] = { s: state, b: bands };
  }
  for (const s of STATES) {
    const of = Object.values(divisions).filter((d) => d.s === s);
    if (!printed[s] || !of.length) throw new Error(`${when}: no ${s}`);
    BANDS.forEach((_, i) => {
      const sum = of.reduce((a, d) => a + d.b[i], 0);
      if (sum !== printed[s][i]) throw new Error(`${when}: ${s}'s divisions add to ${sum} in band ${BANDS[i]}, its row says ${printed[s][i]}`);
    });
  }
  const count = Object.keys(divisions).length;
  if (count < 148 || count > 152) throw new Error(`${when}: ${count} divisions`);
  for (const [d, v] of Object.entries(divisions)) if (!(v.f > 0 && v.m > 0)) throw new Error(`${when}: ${d} lacks its Female or Male row`);
  return divisions;
}

async function fetchSources() {
  const tmp = mkdtempSync(path.join(os.tmpdir(), "elector-count-")), rolls = [];
  for (const [when, file] of SNAPSHOTS) {
    const res = await fetch(AEC + encodeURI(file), { headers: { "User-Agent": "auspol-tracker" } });
    if (!res.ok) throw new Error(`AEC ${res.status} for ${file}`);
    const bytes = Buffer.from(await res.arrayBuffer()), isCsv = file.endsWith(".csv");
    let text = bytes.toString("latin1");
    if (!isCsv) {
      const pdf = path.join(tmp, when + ".pdf");
      writeFileSync(pdf, bytes);
      text = execFileSync("pdftotext", ["-layout", pdf, "-"], { encoding: "utf8", maxBuffer: 64e6 });
    }
    rolls.push({ when, file, divisions: parseCount(text, isCsv, when) });
    await new Promise((r) => setTimeout(r, 1200));
  }
  /* the ABS's residents by single year of age at each June, to divide the roll's bands by birth year */
  const url = "https://data.api.abs.gov.au/rest/data/ABS,ERP_Q,1.0.0/1.3..AUS.Q?startPeriod=2010-Q2";
  const res = await fetch(url, { headers: { Accept: "application/vnd.sdmx.data+csv" } });
  if (!res.ok) throw new Error(`ABS data API ${res.status}`);
  const [head, ...lines] = (await res.text()).trim().split(/\r?\n/).map((l) => l.split(","));
  const at = (k) => head.indexOf(k), erp = {};
  for (const r of lines) {
    const age = r[at("AGE")], q = r[at("TIME_PERIOD")];
    /* single years only: the API also codes bands as numbers ("8599" is 85–99) */
    if (!/^\d+$/.test(age) || +age < 18 || +age > 100) continue;
    (erp[q] ||= Array(83).fill(null))[+age - 18] = +r[at("OBS_VALUE")];
  }
  const latest = Object.keys(erp).sort().at(-1), ages = {};
  for (const { when } of rolls) {
    const q = when.slice(0, 4) + "-Q2", use = erp[q] ? q : latest;
    if (erp[use].some((v) => v == null)) throw new Error(`ERP ${use}: a single year is missing`);
    ages[when] = { quarter: use, byAge: erp[use] };
  }
  writeFileSync(SRC, JSON.stringify({ _about: "Built by .build/extract-group-pop-shares.mjs --fetch: the AEC's elector counts (per division: state, enrolled by age band from 18, women, men) and ABS residents by single year of age 18–100.", bands: BANDS, rolls, ages }) + "\n");
}

/* ------------------------------------------------------------- the shares */
const read = (f) => JSON.parse(readFileSync(path.join(ROOT, "data", f), "utf8"));
const SEAT = { "Inner Metropolitan": "Inner metro", "Outer Metropolitan": "Outer metro", Provincial: "Provincial", Rural: "Rural" };
export function shares(src, classes) {
  const BORN = { "Gen Z": [1997, 2012], Millennials: [1981, 1996], "Gen X": [1965, 1980], Boomers: [1946, 1964] };
  const AGE = { "18–34": [18, 34], "35–54": [35, 54], "55+": [55, 200] };
  const STATE = { NSW: ["NSW"], Vic: ["VIC"], Qld: ["QLD"], SA: ["SA"], WA: ["WA"], "ACT/NT/Tas": ["ACT", "NT", "TAS"], "Non-NSW/Vic/Qld": ["SA", "WA", "TAS", "ACT", "NT"] };
  const series = {}, used = [];
  for (const roll of src.rolls) {
    const y = +roll.when.slice(0, 4), m = +roll.when.slice(5), x = +(y + m / 12).toFixed(4);
    const divs = Object.entries(roll.divisions), sum = (keep, get) => divs.reduce((a, [n, d]) => a + (keep(n, d) ? get(d) : 0), 0);
    const all = (d) => d.b.reduce((a, b) => a + b, 0), N = sum(() => true, all);
    const push = (g, v) => (series[g] ||= []).push([x, +(100 * v / N).toFixed(1)]);
    const band = BANDS.map((_, i) => sum(() => true, (d) => d.b[i]));
    for (const [g, [lo, hi]] of Object.entries(AGE)) push(g, band.reduce((a, v, i) => a + (BANDS[i] >= lo && BANDS[i] <= hi ? v : 0), 0));
    push("Women", sum(() => true, (d) => d.f));
    push("Men", sum(() => true, (d) => d.m));
    for (const [g, list] of Object.entries(STATE)) push(g, sum((_, d) => list.includes(d.s), all));
    /* seat type: each division's class from the nearest election that has it. The main table is the one
       naming most of the count's divisions; a count taken between redistributions (Clark in June 2018)
       borrows the odd one from the nearest other */
    const tables = Object.entries(classes).map(([year, table]) => {
      const names = new Map(Object.entries(table).filter(([k]) => !k.startsWith("_")).map(([k, v]) => [k.toLowerCase().replace(/’/g, "'"), v.classification]));
      return { year: +year, names, missing: divs.filter(([n]) => !names.has(n)).length };
    });
    const order = [...tables].sort((a, b) => a.missing - b.missing || Math.abs(a.year - x) - Math.abs(b.year - x));
    const main = order[0], near = [main, ...order.slice(1).sort((a, b) => Math.abs(a.year - x) - Math.abs(b.year - x))];
    const classOf = new Map(), borrowed = [];
    for (const [n] of divs) {
      const from = near.find((t) => t.names.has(n));
      if (!from || !SEAT[from.names.get(n)]) throw new Error(`${roll.when}: no AEC seat class for ${n}`);
      classOf.set(n, from.names.get(n));
      if (from !== main) borrowed.push(`${n} (${from.year})`);
    }
    if (borrowed.length > 6) throw new Error(`${roll.when}: ${borrowed.length} divisions are not in the ${main.year} classes: ${borrowed.join(", ")}`);
    used.push([roll.when, main.year + (borrowed.length ? " + " + borrowed.join(", ") : "")]);
    for (const [cls, g] of Object.entries(SEAT)) push(g, sum((n) => classOf.get(n) === cls, all));
    const byAge = src.ages[roll.when].byAge;
    for (const [g, [first, last]] of Object.entries(BORN)) {
      const inside = (yr) => (yr >= first && yr <= last ? 1 : 0);
      push(g, band.reduce((total, v, i) => {
        const lo = BANDS[i], hi = i + 1 < BANDS.length ? BANDS[i + 1] - 1 : 100;
        let weight = 0, born = 0;
        for (let a = lo; a <= hi; a++) { const w = byAge[a - 18]; weight += w; born += w * ((m / 12) * inside(y - a) + (1 - m / 12) * inside(y - a - 1)); }
        return total + v * born / weight;
      }, 0));
    }
  }
  /* a generation's line starts once it is worth a reading */
  for (const g of Object.keys(BORN)) series[g] = series[g].slice(series[g].findIndex((p) => p[1] >= 0.5));
  const fixed = { "Lower earners (bottom 50%)": { share: 50, basis: "by definition" }, "Higher earners (top 15%)": { share: 15, basis: "by definition" } };
  return { latest: src.rolls.at(-1).when, series, fixed, estimated: Object.keys(BORN), classYears: used };
}
export function build() {
  const out = shares(JSON.parse(readFileSync(SRC, "utf8")), read("division-classifications.json").elections);
  return JSON.stringify({
    _about: "Each vote group's share (%) of enrolled voters aged 18 and over. Built by .build/extract-group-pop-shares.mjs, whose header gives the sources, how generations are estimated, and what is deliberately absent. series: [year as a decimal at the count's month, share]; fixed: the income groups, by definition. AEC elector counts, CC BY 4.0; ABS Estimated Resident Population, CC BY 4.0.",
    ...out,
  }) + "\n";
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes("--fetch")) await fetchSources();
  const text = build(), out = JSON.parse(text);
  writeAtomic(path.join(ROOT, "data", "group-pop-shares.json"), text);
  console.log(`group-pop-shares: ${Object.keys(out.series).length} series from the roll to ${out.latest}`);
  console.log("  seat classes used:", out.classYears.map((c) => c.join("→")).join("  "));
  for (const [g, s] of Object.entries(out.series)) console.log(`  ${g.padEnd(16)} ${String(s[0][1]).padStart(5)} (${s[0][0]}) … ${s.at(-1)[1]}`);
}
