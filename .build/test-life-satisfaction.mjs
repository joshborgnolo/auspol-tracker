// data/life-satisfaction.json and its older-surveys file — every published mean is separately sourced
import fs from "node:fs";
import assert from "node:assert/strict";
import { lifeStaleness } from "./check-life-satisfaction.mjs";
const d = JSON.parse(fs.readFileSync(new URL("../data/life-satisfaction.json", import.meta.url), "utf8"));
const S = d.series;
assert.ok(Array.isArray(S) && S.length >= 4, "ANUpoll, HILDA, GSS and Scanlon series");
for (const id of ["anupoll", "hilda", "abs-gss", "scanlon"]) assert.ok(S.some((s) => s.id === id), id + " series");
const ids = new Set();
for (const s of S) {
  assert.ok(s.id && !ids.has(s.id), "unique id " + s.id); ids.add(s.id);
  for (const key of ["house", "question", "answers", "method", "source"]) assert.ok(s[key], s.id + " has " + key);
  assert.match(s.source, /^https:\/\//, s.id + " source URL");
  assert.equal(s.scaleMax, 10, s.id + " is a mean on the 0–10 scale");
  assert.ok(["line", "dot"].includes(s.role), s.id + " role");
  assert.ok(s.readings.length, s.id + " has readings");
  let last = "";
  const dates = new Set();
  const panelIds = new Set((s.panels || []).map((p) => p.id));
  for (const r of s.readings) {
    assert.match(r.date, /^\d{4}(?:-(?:0[1-9]|1[0-2]))?(?:-(?:0[1-9]|[12]\d|3[01]))?$/, s.id + " date " + r.date);
    assert.ok(r.date >= last, s.id + " readings ordered at " + r.date); last = r.date;
    assert.ok(!dates.has(r.date), s.id + " dates unique at " + r.date); dates.add(r.date);
    assert.ok(typeof r.v === "number" && r.v >= 0 && r.v <= s.scaleMax, s.id + " score " + r.date);
    if (r.n != null) assert.ok(Number.isInteger(r.n) && r.n >= 100 && r.n < 100000, s.id + " sample " + r.date);
    if (s.panels) assert.ok(panelIds.has(r.panel), s.id + " declares panel " + r.panel);
    assert.match(r.source, /^https:\/\//, s.id + " reading source " + r.date);
    // the proof: a table row must pair this year with this figure; prose must
    // name the year and carry the figure to every decimal on file. A bare
    // "figure appears somewhere" let a quote holding two years' figures pass.
    const row = r.quote.match(/^(\d{4}) \| (\d+(?:\.\d+)?)$/);
    if (row) assert.deepEqual([row[1], +row[2]], [r.date.slice(0, 4), r.v], s.id + " table row proves " + r.date);
    else {
      assert.ok(r.quote && r.quote.includes(r.date.slice(0, 4)), s.id + " verbatim proof names " + r.date);
      const figures = (r.quote.match(/\d+\.\d+/g) || []).map(Number);
      assert.ok(figures.includes(r.v), s.id + " " + r.date + " quote contains " + r.v + ": " + r.quote);
    }
  }
}
for (const s of S.filter((s) => s.role === "line")) assert.ok(s.readings.length >= 4, s.id + " has enough points for a line");
const H = S.find((s) => s.id === "hilda").readings.map((r) => +r.date);
H.forEach((y, i) => assert.equal(y, H[0] + i, "HILDA has no missing year before " + y));
assert.ok(S.find((s) => s.id === "anupoll").panels.length >= 2, "ANUpoll's panel break is declared");
assert.ok(!S.some((s) => s.id.startsWith("demosau")), "DemosAU's 0–100 index stays out of the 0–10 series");
const jsx = fs.readFileSync(new URL("./newtracker/assets/rd-panels.jsx", import.meta.url), "utf8");
assert.match(jsx, /id: "life", label: "Life satisfaction"/);
assert.match(jsx, /function RdLifeSatisfaction\(\)/);
assert.match(jsx, /Not in the line: it is scored out of 100/, "DemosAU never joins the 0–10 line");
assert.match(jsx, /s\.paraphrase \? s\.question/, "a paraphrase is never rendered in quotation marks");
const info = fs.readFileSync(new URL("./newtracker/assets/d1a1d215-370c-4ebc-878b-7eeea9ad8102.js", import.meta.url), "utf8");
assert.match(info, /id: "life-satisfaction", term: "Life satisfaction"/);
const demos = JSON.parse(fs.readFileSync(new URL("../data/demosau-one-offs.json", import.meta.url), "utf8")).one_offs.find((e) => e.id === "life-satisfaction");
const all = demos.data.tables.find((t) => t.name === "All Respondents");
assert.ok(Math.abs(all.rows.reduce((sum, r) => sum + +r[1], 0) - 100) < 0.001, "DemosAU distribution sums to 100");
assert.equal(demos.data.tables.find((t) => t.name === "Index scores").rows.find((r) => r[0] === "Life Satisfaction Score")[1], "61.5");
const asset = fs.readFileSync(new URL("./newtracker/assets/9f09dca2-bd46-49a8-8ae1-51847608cf92.js", import.meta.url), "utf8");
const at = asset.indexOf("  const lifeSat = ");
const built = JSON.parse(asset.slice(at + "  const lifeSat = ".length, asset.indexOf("\n", at) - 1));
const M = built.model;
assert.ok(M, "the build carries the model");
assert.deepEqual([...M.inModel].sort(), ["abs-gss", "anupoll"], "HILDA and one-reading surveys stay out of the line");
assert.equal(M.readings, S.filter((s) => M.inModel.includes(s.id)).reduce((a, s) => a + s.readings.length, 0),
  "the built model read every reading on file (rebuild after filing one)");
for (const m of M.months) assert.ok(m.lo <= m.v && m.v <= m.hi && m.v > 4 && m.v < 10, "model month " + m.ym);
const lastAnu = S.find((s) => s.id === "anupoll").readings.at(-1);
assert.equal(M.now.ym, lastAnu.date.slice(0, 7) > M.now.ym ? lastAnu.date.slice(0, 7) : M.now.ym, "the line reaches ANUpoll's latest wave");
assert.ok(Math.abs(M.now.v - lastAnu.v) < 0.3, "today's estimate sits near ANUpoll's latest print");
// the older surveys (data/life-satisfaction-history.json, listed on Dawn): each reading carries its source's words
const history = JSON.parse(fs.readFileSync(new URL("../data/life-satisfaction-history.json", import.meta.url), "utf8"));
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
let older = 0;
assert.match(history.checked, /^\d{4}-\d{2}-\d{2}$/, "the older file records when it was last checked");
for (const s of history.series) {
  const who = s.house + " " + s.readings[0][0];
  for (const key of ["key", "house", "question", "scale"]) assert.ok(s[key], who + " has " + key);
  assert.match(s.source, /^https:\/\//, who + " source URL");
  assert.ok(["archive", "wvs", "phone", "online"].includes(s.key), who + ": a printed series (nothing read off a chart)");
  assert.deepEqual(Object.keys(s.proof).sort(), s.readings.map((r) => r[0]).sort(), who + ": one proof a reading, and none spare");
  const top = +s.scale.split("–")[1];
  for (const [date, value, converted] of s.readings) {
    const p = s.proof[date], at = who + " " + date, year = date.slice(0, 4);
    assert.ok(value >= +s.scale.split("–")[0] && value <= top, at + " is on its scale");
    if (converted != null) assert.ok(converted >= 0 && converted <= 10, at + " converted value");
    if (p.url) assert.match(p.url, /^https:\/\//, at + " proof URL");
    if (p.n != null) assert.ok(Number.isInteger(p.n) && p.n >= 100 && p.n < 100000, at + " sample");
    // the quote carries the figure (and the archive's conversion) as whole numbers, not as part of another
    const figures = (p.quote.match(/(?<![\d,.])\d+(?:\.\d+)?(?![\d,]|\.\d)/g) || []).map(Number);
    assert.ok(figures.includes(value), at + " quote contains " + value + ": " + p.quote);
    if (converted != null) assert.ok(figures.includes(converted), at + " quote contains " + converted);
    if (p.survey) {
      // an undated table row: its survey number ties it to the transcribed chart label that dates it
      const [, k, mon, y] = p.survey.match(/^S(\d+) ([A-Z][a-z]+) (\d{4})$/);
      assert.ok(p.quote.startsWith("Survey " + k + " " + p.n + " "), at + " row, survey and sample agree");
      assert.equal(y + "-" + String(MONTHS.indexOf(mon.slice(0, 3)) + 1).padStart(2, "0"), date, at + " date is its label's");
      assert.ok(s.datesSource && s.datesNote, who + " says where its dates come from");
    } else assert.ok(p.quote.includes(year), at + " quote names " + year);
    older++;
  }
}
// the freshness watchdog: quiet when just checked, loud as the sources age
const checked = [d.checked, history.checked].sort().at(-1);
assert.deepEqual(lifeStaleness(d, history, checked), [], "fresh on the day it was checked");
const late = lifeStaleness(d, history, "2028-08-01").join("\n");
for (const want of [/ANUpoll/, /HILDA/, /Australian Unity: newest year/, /life-satisfaction\.json last checked/, /life-satisfaction-history\.json last checked/]) assert.match(late, want, "stale in 2028: " + want);
assert.ok(!lifeStaleness(d, history, "2027-11-30").some((s) => s.startsWith("Australian Unity")), "next year's report isn't due before December");
assert.ok(lifeStaleness(d, history, "2027-12-01").some((s) => s.startsWith("Australian Unity")), "and is from December");
console.log("life-satisfaction: ok (" + S.length + " series, " + S.reduce((n, s) => n + s.readings.length, 0) + " quoted means, " + older + " older ones + DemosAU 61.5/100 snapshot)");
