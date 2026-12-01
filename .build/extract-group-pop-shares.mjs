#!/usr/bin/env node
/* extract-group-pop-shares.mjs – build data/group-pop-shares.json: what share
   of Australia's residents aged 18 and over each vote group makes up, drawn
   faint on the Dawn page's group chart.
     node .build/extract-group-pop-shares.mjs

   ONLY groups with a true 18-and-over figure are here. Over time (30 June
   each year from the first the API serves, then the latest quarter), from the ABS Estimated
   Resident Population (ERP_Q, data API; CC BY 4.0):
   - age and gender: persons, and males and females, by single year of age;
   - generation: the same single years, cut at the birth years the site uses
     for the polls' generation labels (Pew's: Boomers 1946–64, Gen X 1965–80,
     Millennials 1981–96, Gen Z 1997–2012). Someone aged a on 30 June of year
     y was born in the twelve months to 30 June of y − a, so half of that age
     falls in each calendar year;
   - state: persons by single year of age by state.
   One figure, today's frame:
   - seat type: 2021 Census residents by electorate on 2025 boundaries
     (data/census-2021-divisions-2025.json; of the 15–19 band, the two years
     18 and 19), by the AEC's 2025 class of each seat
     (data/division-classifications.json);
   - income: the two groups are defined as slices of adults by income, so
     their shares are the definition.
   NOT HERE – education, language at home, housing and work status: the
   figures held are for people 15 and over, all ages, or dwellings, not
   adults. No line is drawn for them rather than an estimate. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { writeAtomic } from "./atomic-write.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const API = "https://data.api.abs.gov.au/rest/data/ABS,ERP_Q,1.0.0/";
async function erp(key, query) {
  const res = await fetch(API + key + query, { headers: { Accept: "application/vnd.sdmx.data+csv" } });
  if (!res.ok) throw new Error(`ABS data API ${res.status} for ${key}`);
  const [head, ...rows] = (await res.text()).trim().split(/\r?\n/).map((l) => l.split(","));
  const at = (n) => head.indexOf(n);
  return rows.map((r) => ({ sex: r[at("SEX")], age: r[at("AGE")], region: r[head.findIndex((h) => /^(REGION|STATE|ASGS_2011)$/.test(h))], q: r[at("TIME_PERIOD")], n: +r[at("OBS_VALUE")] }));
}
const since = "?startPeriod=1981-Q2";
const national = await erp("1.1+2+3..AUS.Q", since);
const states = await erp("1.3..1+2+3+4+5+6+7+8.Q", since);
const latest = national.map((r) => r.q).sort().at(-1);
const quarters = [...new Set(national.map((r) => r.q))].filter((q) => q.endsWith("-Q2") || q === latest).sort();
const MONTH_END = { Q1: 3, Q2: 6, Q3: 9, Q4: 12 };
const xOf = (q) => +(+q.slice(0, 4) + MONTH_END[q.slice(5)] / 12).toFixed(4);

/* "sex|region|quarter" → counts by age 18…100 (100 the ERP's 100-and-over) */
const table = new Map();
for (const r of [...national, ...states.map((s) => ({ ...s, sex: "3" }))]) {
  /* single years only: the API also codes bands as numbers ("8599" is 85–99) */
  if (!/^\d+$/.test(r.age) || +r.age < 18 || +r.age > 100) continue;
  const k = r.sex + "|" + r.region + "|" + r.q;
  (table.get(k) || table.set(k, new Map()).get(k)).set(+r.age, r.n);
}
const cells = (sex, region, q) => {
  const m = table.get(sex + "|" + region + "|" + q);
  if (!m || m.size !== 83) throw new Error(`ERP: ${sex}|${region}|${q} has ${m ? m.size : 0} single years of 18–100`);
  return m;
};
const total = (m, keep = () => 1) => [...m].reduce((s, [a, n]) => s + n * keep(a), 0);

const BORN = { "Gen Z": [1997, 2012], Millennials: [1981, 1996], "Gen X": [1965, 1980], Boomers: [1946, 1964] };
const AGE = { "18–34": [18, 34], "35–54": [35, 54], "55+": [55, 200] };
const STATE = { NSW: ["1"], Vic: ["2"], Qld: ["3"], SA: ["4"], WA: ["5"], "ACT/NT/Tas": ["6", "7", "8"], "Non-NSW/Vic/Qld": ["4", "5", "6", "7", "8"] };
/* the single years must add up to the ABS's own total, every quarter used */
for (const q of quarters) {
  const of = national.filter((r) => r.sex === "3" && r.q === q), tot = of.find((r) => r.age === "TOT").n;
  const sum = of.filter((r) => /^\d+$/.test(r.age) && +r.age <= 100).reduce((s, r) => s + r.n, 0);
  if (Math.abs(sum - tot) > tot * 1e-4) throw new Error(`ERP ${q}: single years add to ${sum}, the ABS total is ${tot}`);
}
const series = {};
const push = (g, q, share) => (series[g] ||= []).push([xOf(q), +(100 * share).toFixed(1)]);
for (const q of quarters) {
  const all = cells("3", "AUS", q), N = total(all), y = +q.slice(0, 4), m = MONTH_END[q.slice(5)];
  for (const [g, [lo, hi]] of Object.entries(AGE)) push(g, q, total(all, (a) => (a >= lo && a <= hi ? 1 : 0)) / N);
  push("Men", q, total(cells("1", "AUS", q)) / N);
  push("Women", q, total(cells("2", "AUS", q)) / N);
  /* at a quarter ending month m, someone aged a was born in the year to then: m/12 of them in y − a, the rest in y − a − 1 */
  for (const [g, [first, last]] of Object.entries(BORN)) {
    const inside = (yr) => (yr >= first && yr <= last ? 1 : 0);
    push(g, q, total(all, (a) => (m / 12) * inside(y - a) + (1 - m / 12) * inside(y - a - 1)) / N);
  }
  /* the states' own sum is the base, so they and the two groupings add to 100 (the national total also counts other territories) */
  const S = ["1", "2", "3", "4", "5", "6", "7", "8"].reduce((s, r) => s + total(cells("3", r, q)), 0);
  for (const [g, codes] of Object.entries(STATE)) push(g, q, codes.reduce((s, r) => s + total(cells("3", r, q)), 0) / S);
}
/* a generation's line starts once it is worth a reading */
for (const g of Object.keys(BORN)) series[g] = series[g].slice(series[g].findIndex((p) => p[1] >= 0.5));

const read = (f) => JSON.parse(readFileSync(path.join(ROOT, "data", f), "utf8"));
const census = read("census-2021-divisions-2025.json"), classes = read("division-classifications.json").elections["2025"];
const SEAT = { "Inner Metropolitan": "Inner metro", "Outer Metropolitan": "Outer metro", Provincial: "Provincial", Rural: "Rural" };
const seat = Object.fromEntries(Object.values(SEAT).map((g) => [g, 0]));
let adults = 0;
for (const d of census.divisions) {
  const c = classes[d.name], g = c && SEAT[c.classification];
  if (!g) throw new Error(`seat type: no 2025 class for ${d.name}`);
  const a = d.ageCounts, n = (2 / 5) * a["15_19"] + a["20_24"] + a["25_34"] + a["35_44"] + a["45_54"] + a["55_64"] + a["65_74"] + a["75_84"] + a["85ov"];
  seat[g] += n; adults += n;
}
const fixed = {
  ...Object.fromEntries(Object.entries(seat).map(([g, n]) => [g, { share: +(100 * n / adults).toFixed(1), basis: "2021 Census residents, by the AEC’s 2025 seat types" }])),
  "Lower earners (bottom 50%)": { share: 50, basis: "by definition" },
  "Higher earners (top 15%)": { share: 15, basis: "by definition" },
};

writeAtomic(path.join(ROOT, "data", "group-pop-shares.json"), JSON.stringify({
  _about: "Each vote group's share (%) of Australia's residents aged 18 and over. Built by .build/extract-group-pop-shares.mjs, whose header gives the sources and what is deliberately absent. series: [year as a decimal at the quarter's end, share]; fixed: one figure with its basis. ABS Estimated Resident Population, CC BY 4.0.",
  quarter: latest,
  series,
  fixed,
}) + "\n");
console.log(`group-pop-shares: ${Object.keys(series).length} series to ${latest}, ${Object.keys(fixed).length} single figures`);
for (const [g, s] of Object.entries(series)) console.log(`  ${g.padEnd(16)} ${s[0][1]} (${s[0][0]}) … ${s.at(-1)[1]}`);
for (const [g, f] of Object.entries(fixed)) console.log(`  ${g.padEnd(28)} ${f.share}`);
