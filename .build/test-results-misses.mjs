#!/usr/bin/env node
/* Polls vs results: a final poll with no two-party figure is missing, never a miss of zero.
   In 1974, 1984 and 1990 some final polls gave primary votes only. The average was held back as null, the page's
   rounding read null as 0, and the chart drew all three elections dead on the result, though in 1984 every
   two-party figure was more than four points too high on Labor (found and corrected 23 Dec 2026).
   This works each election's average out again from data/polls.json's own figures, then draws the page's chart,
   with and without a blank planted in it. Plain node, no browser. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { reading, pollAverage, recordHead, resultsMarkup } from "./dawn/results-data.mjs";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
let n = 0;
const ok = (v, m) => { assert.ok(v, m); n++; }, eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };
const mean = (a) => a.reduce((t, v) => t + v, 0) / a.length, r1 = (v) => Math.round(v * 10) / 10;

const page = read("polls-vs-results/index.html");
const DATA = JSON.parse(page.match(/<script id="dawn-data" type="application\/json">(.*?)<\/script>/s)[1]);
const { elections, cyclePolls } = JSON.parse(read("data/polls.json"));

/* ---- 1. every election's average is the average of the polls beside it, on both readings ---- */
for (const [b, R] of Object.entries(DATA.readings)) {
  ok(R.cycles.length >= 30, `${b}: every election is on the chart`);
  for (const c of R.cycles) {
    const at = `${b} ${c.year}`;
    eq(c.result, elections["e" + c.year].tpp_alp, `${at}: scored against that election's count`);
    ok(c.houses.length && c.houses.every((h) => Number.isFinite(h.alp) && Number.isFinite(h.err)), `${at}: only polls with a two-party figure are scored`);
    ok(c.houses.every((h) => Math.abs(h.alp - c.result - h.err) < 0.11), `${at}: each miss is the poll less the count`);
    const by = new Map();
    for (const h of c.houses) by.set(h.group, [...(by.get(h.group) || []), h.alp]);
    const avg = mean([...by.values()].map(mean));
    ok(Number.isFinite(c.mean) && Math.abs(c.mean - avg) < 0.051 && Math.abs(c.err - (avg - c.result)) < 0.051, `${at}: average ${c.mean} (${c.err}), and its polls average ${avg.toFixed(2)} (${(avg - c.result).toFixed(2)})`);
    /* an average can only sit outside its polls if it was not made from them */
    const es = c.houses.map((h) => h.err);
    ok(c.err >= Math.min(...es) - 0.051 && c.err <= Math.max(...es) + 0.051, `${at}: the average lies among its polls`);
    eq(c.oneWay, es.length > 1 && (es.every((e) => e > 0) || es.every((e) => e < 0)), `${at}: marked one way only when they all were`);
    for (const f of c.without || []) ok(!c.houses.some((h) => (h.label || h.firm) === f), `${at}: ${f} is either scored or named as giving no figure`);
  }
  eq(R.meanAbs, r1(mean(R.cycles.map((c) => Math.abs(c.err)))), `${b}: the headline is the size of every election's average miss`);
}
const year = (b, y) => DATA.readings[b].cycles.find((c) => c.year === y);
eq([1974, 1984, 1990].map((y) => year("pub", y).err), [1.1, 5.1, 3.7], "the three that read as zero");
eq([1974, 1984, 1990].map((y) => [...(year("pub", y).without || [])].sort()), [[], ["Spectrum"], ["AGB McNair", "Newspoll", "Roy Morgan"]], "and the final polls behind each blank, none now in 1974");
/* a true zero stays: Gallup's final poll of 1972 was on the result to the tenth, ANOP's a point under */
eq([year("pub", 1972).houses.map((h) => [h.firm, h.err]).sort(), year("pub", 1972).err], [[["ANOP", -1], ["Roy Morgan", 0]], -0.5], "1972: a real zero");
ok(cyclePolls[1972].some((p) => p.date === "1972-11-26" && p.tpp_alp === 52.7), "1972: from a poll that has a figure");
/* 1974 had one federal election, on 18 May */
eq(elections.e1974.date, "1974-05-18", "1974: the May election");

/* ---- 2. a blank handed to the page's figures comes out blank ---- */
eq(pollAverage([], 50), { mean: null, err: null, oneWay: false }, "no polls, no average");
eq(pollAverage([{ firm: "A", alp: null, err: null }], 50), { mean: null, err: null, oneWay: false }, "no two-party figure, no average");
eq(pollAverage([{ firm: "A", alp: 52, err: 2 }, { firm: "B", alp: null, err: null }], 50), { mean: 52, err: 2, oneWay: false }, "a poll with no figure doesn't pull the average towards zero");
eq(pollAverage([{ firm: "A", alp: 52, err: 2 }, { firm: "B", alp: 48, err: -2 }], 50), { mean: 50, err: 0, oneWay: false }, "misses either side do cancel");
const poll = (firm, v, res = 50) => ({ firm, date: "2000-01-01", alp2pp: v, err: v == null ? null : v - res, alp2ppImp: v, errImp: v == null ? null : v - res });
const made = reading({ cycles: [
  { year: 2001, eDate: "2001-01-08", result: 50, mean: null, err: null, houses: [poll("A", 53), poll("B", 51), poll("C", null)] },
  { year: 1998, eDate: "1998-01-08", result: 50, mean: null, err: null, houses: [poll("A", null), poll("B", null)] },
], firms: [{ firm: "A" }, { firm: "B" }] }, "pub");
eq(made.cycles.map((c) => [c.year, c.mean, c.err, c.oneWay, c.without]), [[2001, 52, 2, true, ["C"]]], "an election is averaged on the figures it has, and one with none is not on the chart");
eq(made.meanAbs, 2, "nor counted in the headline as a miss of zero");
assert.throws(() => recordHead({ meanAbs: null, cycles: [] }), /missing figure/, "a missing figure can't be printed"); n++;
assert.throws(() => resultsMarkup({ windowDays: 14, readings: { pub: { ...made, meanAbs: null } } }), /missing figure/, "on the opening panel either"); n++;

/* ---- 3. the page's own chart, table and readout ---- */
const from = page.indexOf("function electionChart("), to = page.indexOf("/* ---------- each final poll", from);
ok(from > 0 && to > from, "the chart's script is on the page");
const line = (start) => { const i = page.indexOf(start); ok(i > 0, `the page has ${start}`); return page.slice(i, page.indexOf("\n", i)); };
function draw(readings) {
  const els = {}, el = (id) => (els[id] ||= { id, style: {}, dataset: {}, className: "", innerHTML: "", textContent: "", clientWidth: 900, clientHeight: 420, on: {}, addEventListener(k, f) { this.on[k] = f; }, contains: () => false, getBoundingClientRect: () => ({ left: 0 }) });
  const ctx = vm.createContext({ Math, String, document: { addEventListener() {} }, ResizeObserver: class { observe() {} }, matchMedia: () => ({ matches: false }), tw: (s) => 7 * s.length,
    $: (q) => el(q), $$: () => [], DATA: { readings, heads: DATA.heads }, basis: "pub" });
  vm.runInContext([line("const RT="), line("const r1="), line("const f1="), line("const sgn="), line("const P1="), line("const esc="), line("const R=DATA.readings"), line("const dirC="), page.slice(from, to), "electionChart(()=>{});"].join("\n"), ctx);
  return { ctx, svg: els["#elections-svg"], table: els["#elections-table"].innerHTML, src: els["#elections-src"].innerHTML, tip: els[".tip"] };
}
const columns = (svg) => svg.innerHTML.split('<g class="col"').slice(1).map((g) => {
  const a = /<circle class="avg" cx="[^"]*" cy="([^"]*)"/.exec(g);
  return { avg: a ? +a[1] : null, polls: [...g.matchAll(/class="poll"[^>]*cy="([^"]*)"/g)].map((m) => +m[1]), text: g };
});
const live = draw(DATA.readings), cols = columns(live.svg), years = [...DATA.readings.pub.cycles].reverse();
eq(vm.runInContext("PT(-0.25)", live.ctx), "-0.3", "the client rounds a negative half-tie away from zero");
eq(vm.runInContext("SIGN(-0.25)", live.ctx), "−0.3", "with its sign, not Math.round's negative zero");
eq(vm.runInContext("PT(0.05)", live.ctx), "0.1", "and the positive side follows the same rule");
eq(cols.length, years.length, "a column an election");
/* the zero line is where Gallup's true zero of 1972 is drawn; no average that missed may sit on it */
const at72 = years.findIndex((c) => c.year === 1972), zero = cols[at72].polls[years[at72].houses.findIndex((h) => h.err === 0)];
ok(Number.isFinite(zero), "1972: Gallup's zero is drawn");
years.forEach((c, i) => ok(Math.abs(c.err) < 0.05 ? cols[i].avg === zero : c.err > 0 ? cols[i].avg < zero : cols[i].avg > zero, `${c.year}: ${c.err} is drawn ${c.err > 0 ? "above" : c.err < 0 ? "below" : "on"} the line`));
for (const [y, s] of [[1974, "+1.1"], [1984, "+5.1"], [1990, "+3.7"]]) ok(live.table.includes(`<td>${y}</td>`) && live.table.split(`<td>${y}</td>`)[1].split("</tr>")[0].includes(`<td>${s}</td>`), `${y}: the table says ${s}`);
ok(/primary votes only \(some in 1984 and 1990\) are left out/.test(live.src), "the note names the elections with blanks");
/* the same page handed an election with no average, which must draw no average */
const blank = structuredClone(DATA.readings), hit = blank.pub.cycles.find((c) => c.year === 1984);
hit.mean = null; hit.err = null; hit.houses[0].alp = null; hit.houses[0].err = null;
const dead = draw(blank), gone = columns(dead.svg)[years.findIndex((c) => c.year === 1984)], row = dead.table.split("<td>1984</td>")[1].split("</tr>")[0];
eq([gone.avg, gone.polls.length], [null, 2], "a missing average is not drawn, and nor is a poll with no figure");
ok(!/<line/.test(gone.text) && !gone.polls.includes(zero), "nor any mark at zero");
ok(!/\b0\.0\b/.test(row) && row.includes("<td>–</td>"), `the table shows a dash, not a zero: ${row}`);
dead.svg.on.keydown({ key: "ArrowLeft", preventDefault() {} });
for (let i = years.length - 1; i > years.findIndex((c) => c.year === 1984); i--) dead.svg.on.keydown({ key: "ArrowLeft", preventDefault() {} });
ok(dead.tip.innerHTML.includes("<b>1984</b>") && /average – \(<b>–<\/b>\)/.test(dead.tip.innerHTML) && !/\b0\.0\b/.test(dead.tip.innerHTML), `and so does the readout: ${dead.tip.innerHTML}`);
console.log(`polls vs results, no blank drawn as zero: ${n} checks passed`);
