import assert from "node:assert/strict";
import fs from "node:fs";
import { applyWave, readChart, readLatestOecd, readResultsPage, requestsFromResults, CSO_RESULTS } from "./extract-oecd-trust.mjs";

function dataset(year, overrides = {}) {
  return JSON.parse(JSON.stringify({
    dataset: {
      id: ["STATISTIC", "TLIST(A1)", "C03846V04596", "C03920V04672"],
      size: [1, 1, 4, 1],
      dimension: {
        "TLIST(A1)": { label: "Year", category: { index: [year], label: { [year]: year } } },
        C03846V04596: { category: { index: ["IE", "XX1", "AU", "CZ"], label: { IE: "Ireland", XX1: "OECD average", AU: "Australia", CZ: "Czechia" } } },
        C03920V04672: {
          label: "Trust in people and institutions",
          category: { index: ["910"], label: { "910": "National Government (OECD)" } },
        },
        STATISTIC: { category: { index: ["TRA312C01"], label: { TRA312C01: "Percentage of People" } } },
      },
      value: [45, 40, 51, null],
    },
    ...overrides,
  }));
}

const reading = readChart(dataset("2025"));
assert.deepEqual(reading, { year: "2025", au: 51, average: 40, countries: 2,
  statistic: "Percentage of People", institution: "National Government (OECD)", cohort: "OECD average" },
  "named cohort, AU and null country cells, no locally computed mean");
assert.equal(readChart((() => { const d = dataset("2025"); d.dataset.dimension.C03920V04672.category.index = []; return d; })()), null, "an unrelated institution cannot become the cohort");
assert.throws(() => { const d = dataset("2025"); delete d.dataset.value[1]; readChart(d); }, /missing or outside/);
assert.equal(readChart((() => { const d = dataset("2025"); d.dataset.dimension.C03846V04596.category.label.XX1 = "OECD, a different method"; return d; })()), null, "a different aggregate definition is refused");

const source = { series: [
  { id: "oecd-avg", readings: [{ date: "2025-11", v: 40, countries: 2, source: "older report" }] },
  { id: "oecd-au", readings: [{ date: "2025-11", v: 51 }] },
  { id: "edelman-avg", readings: [{ date: "2025-11", v: 53, countries: 28 }] },
] };
let next = applyWave(source, reading, "cso-verified", "10 September – 5 November 2025");
assert.equal(next.series[0].readings.length, 1, "same wave replaces in place, never a duplicate");
assert.equal(next.series[0].readings[0].approxDate, true, "no common month can be inferred from the report year");
assert.equal(next.series[1].readings[0].field, "10 September – 5 November 2025");
assert.equal(next.series[1].readings[0].approxDate, undefined);
assert.deepEqual(next.series[2], source.series[2], "Edelman stays untouched");
const baseline = JSON.stringify(source);
applyWave(source, reading, "cso-verified");
assert.equal(JSON.stringify(source), baseline, "the reader never mutates the loaded store in place");
assert.throws(() => applyWave(source, { ...reading, average: 44, countries: 2 }, "same-year mismatch"), /do not match filed values/);
const future = applyWave(next, { year: "2026", au: 49, average: 41, countries: 2 }, "future-official-source", null);
assert.deepEqual(future.series.map((s) => s.readings.at(-1)), [
  { date: "2026-11", v: 41, countries: 2, approxDate: true },
  { date: "2026-11", v: 49, approxDate: true }, source.series[2].readings.at(-1),
], "a new validated future cohort advances both lines without extrapolating date/recalculating mean");

const reordered = dataset("2025");
reordered.dataset.dimension.C03846V04596.category.index = { IE: 0, XX1: 1, AU: 2, CZ: 3 };
assert.equal(readChart(reordered).average, 40, "both category index maps handle metadata ordering changes");
const embedded = `<script>let api = {response: ${JSON.stringify(dataset("2025").dataset)}};</script>`;
assert.equal(readResultsPage(embedded).reading.average, 40, "actual embedded response fallback");
const query = requestsFromResults(`<script>pxWidget.queue('map', 'id', {"data":{"datasets":[{"api":{"query":{"url":"https://ws.cso.ie/public/api.jsonrpc","data":{"jsonrpc":"2.0","method":"PxStat.Data.Cube_API.ReadPreDataset","params":{"class":"query","id":["STATISTIC"],"dimension":{"C03920V04672":{"category":{"index":["910"]}}}},"extension":{"release":"40444"}}}}}]}});</script>`)[0].data;
assert.equal(query.method, "PxStat.Data.Cube_API.ReadPreDataset");
assert.equal(query.extension.release, "40444", "the published chart supplies the request's mandatory metadata, not a hand-invented payload");

function storeFromDisk() {
  const d = JSON.parse(fs.readFileSync("data/trust-government.json", "utf8"));
  d.series.find((s) => s.id === "oecd-avg").readings.at(-1).countries = 2;
  return d;
}
const visited = [];
const reader = async (url, body) => {
  visited.push([url, body]);
  if (url === "/public/rest") throw new Error("transient REST 500");
  if (url.includes("average-representation")) throw new Error("unrelated API must not be called");
  if (url === CSO_RESULTS) return Buffer.from(embedded);
  if (url === "https://ws.cso.ie/public/api.jsonrpc") return Buffer.from(JSON.stringify(dataset("2025")));
  if (url.endsWith("/public-trust-aps")) return Buffer.from("The survey's fieldwork was conducted between 10 September and 5 November 2025.");
  throw new Error("unexpected source: " + url);
};
const current = await readLatestOecd(storeFromDisk(), reader);
assert.equal(current.value ?? current.average, 40);
assert.equal(current.countries, 2);
assert.equal(current.field, "10 September – 5 November 2025");
const repeat = await readLatestOecd(current.store, reader);
assert.equal(repeat.changed, false, "a repeated wave does not write or duplicate the reading");
assert.equal(JSON.stringify(current.store), JSON.stringify(repeat.store));
{
  const filed = JSON.parse(fs.readFileSync("data/trust-government.json", "utf8")), avg = filed.series.find((s) => s.id === "oecd-avg").readings.at(-1), au = filed.series.find((s) => s.id === "oecd-au").readings.at(-1);
  const same = { year: avg.date.slice(0, 4), au: au.v, average: avg.v, countries: avg.countries };
  assert.deepEqual(applyWave(filed, same, "https://data.example/raw.json", null), filed, "the wave on file, read again without its dates, changes nothing: not its source, its note or its fieldwork");
}
console.log("OECD trust: labelled cohort, exact AU 51/mean 40, fieldwork, REST fallback, future waves and idempotence ok");
