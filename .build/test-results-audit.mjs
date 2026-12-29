#!/usr/bin/env node
/* Polls vs results: the figures audited on 24 Dec 2026, so none slips back.
   Every official primary vote and two-party count was checked against the Parliamentary Library's and the AEC's tables,
   and every final poll against its own report or a dated table of the day. What was wrong, and is pinned here:
   - the Greens' 1996 and 1998 results left out the state Greens parties; One Nation's 2004 result was blank;
   - Other was up to 0.12 out from 2001 to 2016, and the Greens' 2022 result (12.25) had been cut to 12.2;
   - Essential 2010 and ARS 1998 were scored on the wave before their last;
   - six old two-party figures handed the undecided to the Coalition, which put Gallup's 1954 poll on the wrong side;
   - two polls that printed only Labor and the Coalition showed an Other of 0.0 and an undecided share nobody gave.
   Plain node, no browser. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FLOW_ERAS, impliedEraAlp2pp } from "./newtracker/flows.mjs";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
let n = 0;
const ok = (v, m) => { assert.ok(v, m); n++; }, eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };
const { elections, cyclePolls } = JSON.parse(read("data/polls.json"));
const DATA = JSON.parse(read("polls-vs-results/index.html").match(/<script id="dawn-data" type="application\/json">(.*?)<\/script>/s)[1]);
const PRIM = ["alp", "lnp", "grn", "onp", "oth"], f1 = (v) => (Math.round(Math.abs(v) * 10) / 10).toFixed(1);

/* ---- 1. the counts: all five party shares, null where the count has no line for it, then Labor's two-party ---- */
const COUNT = {
  2025: [34.56, 31.82, 12.2, 6.4, 15, 55.2], 2022: [32.58, 35.7, 12.25, 4.96, 14.51, 52.1], 2019: [33.34, 41.44, 10.4, 3.08, 11.74, 48.5], 2016: [34.73, 42.04, 10.23, 1.29, 11.7, 49.6],
  2013: [33.38, 45.55, 8.65, null, 12.42, 46.5], 2010: [37.99, 43.61, 11.76, null, 6.64, 50.1], 2007: [43.38, 42.09, 7.79, null, 6.74, 52.7], 2004: [37.63, 46.71, 7.19, 1.19, 7.28, 47.3],
  2001: [37.84, 43.01, 4.96, 4.34, 9.85, 49], 1998: [40.1, 39.51, 2.62, 8.43, 9.34, 51], 1996: [38.75, 47.25, 2.92, null, 11.08, 46.4], 1993: [44.92, 44.27, 1.87, null, 8.9, 51.4],
};
for (const [y, [alp, lnp, grn, onp, oth, tpp]] of Object.entries(COUNT)) {
  const c = DATA.primaries.find((q) => String(q.year) === y), want = { alp, lnp, grn, onp, oth };
  for (const k of Object.keys(want)) ok(want[k] == null ? c.result[k] == null : Math.abs(c.result[k] - want[k]) < 0.051, `${y} ${k}: ${c.result[k]} on the page, ${want[k]} in the count`);
  ok(Math.abs(c.tpp - tpp) < 0.051, `${y}: the two-party count, ${c.tpp} on the page and ${tpp} official`);
}
for (const c of [...DATA.primaries, ...Object.values(DATA.statePrimaries)]) {
  const sum = (v, ks) => ks.reduce((t, k) => t + (v[k] || 0), 0);
  ok(Math.abs(sum(c.result, PRIM) - 100) < 0.06 && Math.abs(sum(c.shown, c.parties) - 100) < 0.06, `${c.id}: the result adds up, before and after folding`);
  /* a party no poll named is inside Other on the page, and said to be */
  ok(c.folded.every((k) => !c.parties.includes(k) && c.rows.every((r) => r.v[k] == null)) && Math.abs(c.shown.oth - c.result.oth - c.folded.reduce((t, k) => t + c.result[k], 0)) < 0.011, `${c.id}: folded parties are counted in Other`);
}
/* the state counts come from the commissions' own vote totals */
for (const e of JSON.parse(read("data/state-final-elections.json")).elections || Object.values(JSON.parse(read("data/state-final-elections.json")))) {
  const v = e && e.resultVotes; if (!v) continue;
  eq(PRIM.reduce((t, k) => t + v[k], 0), v.formal, `${e.label}: the parties' votes are every formal vote`);
}

/* ---- 2. each last poll is the last poll ---- */
const row = (y, firm) => DATA.primaries.find((c) => c.year === y).rows.find((r) => r.firm === firm);
const say = (r) => [r.date, r.v.alp, r.v.lnp, r.v.grn, r.v.onp, r.v.oth, r.tpp.pub[0]];
eq(say(row(2010, "Essential")), ["2010-08-19", 38, 43, 12, null, 7, 51], "Essential 2010: the 13–19 August report");
eq(row(2010, "Essential").n, 1077, "Essential 2010: with its own sample");
eq(say(row(1998, "ARS")), ["1998-10-01", 38, 40, 3, 7, 12, 50], "ARS 1998: the 30 September–1 October wave");
const CANON = { "Morgan": "Roy Morgan", "Morgan (second series)": "Roy Morgan (second series)", "Newspoll-YouGov": "Newspoll", "Resolve Strategic": "Resolve", "Freshwater Strategy": "Freshwater", "RedBridge/Accent": "RedBridge", "Spectre Strategy": "Spectre" };
for (const c of DATA.primaries) {
  const day = Date.parse(elections["e" + c.year].date);
  for (const r of c.rows) {
    const later = Object.values(cyclePolls).flat().filter((p) => (CANON[p.firm] || p.firm) === r.firm && !p.cycleScope && !/exit/i.test(p.kind || "") && p.tpp_alp != null && Date.parse(p.date) > Date.parse(r.date) && Date.parse(p.date) <= day);
    eq(later.map((p) => p.date), [], `${c.year} ${r.firm}: no later poll of its own before the count`);
  }
}

/* ---- 3. a worked-out two-party figure leaves the undecided out ---- */
/* these three printed their own (SMH and Canberra Times, 1980 and 1984) */
const PRINTED = new Set(["1980|Saulwick", "1980|McNair Anderson", "1984|Saulwick"]);
for (const [term, polls] of Object.entries(cyclePolls)) for (const p of polls) {
  const c = DATA.primaries.find((q) => q.year === +term || (q.rows || []).some((r) => r.date === p.date && r.firm === (p.firm === "Morgan" ? "Roy Morgan" : p.firm)));
  if (!p.tppEra || !FLOW_ERAS[p.tppEra] || !c || !c.rows.some((r) => r.date === p.date && r.firm === (p.firm === "Morgan" ? "Roy Morgan" : p.firm)) || PRINTED.has(`${c.year}|${p.firm}`)) continue;
  const total = ["alp", "lnp", "grn", "onp", "dem", "dlp", "oth"].reduce((t, k) => t + (p[k] || 0), 0);
  if (total > 98.5) continue;   // nothing left over but rounding
  const scaled = Object.fromEntries(["alp", "lnp", "grn", "onp", "dem", "dlp", "oth"].map((k) => [k, p[k] == null ? null : p[k] * 100 / total]));
  ok(Math.abs(impliedEraAlp2pp(FLOW_ERAS[p.tppEra], scaled) - p.tpp_alp) < 0.16, `${c.year} ${p.firm}: ${p.tpp_alp} from shares adding to ${total}, undecided shared out`);
}
ok(row(1954, "Roy Morgan").tpp.pub[0] > 50, "1954: the last Gallup had Labor ahead, as the count did");

/* ---- 4. a poll that printed two parties claims nothing about the rest ---- */
eq(DATA.primaries.flatMap((c) => c.rows.filter((r) => r.partial).map((r) => `${c.year} ${r.firm}`)), ["1984 Spectrum"], "the one such poll");
for (const [y, f] of [[1984, "Spectrum"]]) {
  const c = DATA.primaries.find((q) => q.year === y), r = row(y, f);
  ok(r.v.oth === null && r.miss.oth === null && r.und === null && !r.sharedOut && r.err.mis === null, `${y} ${f}: no Other, no undecided, no error over parties it left out`);
  eq([r.v.alp - c.result.alp, r.v.lnp - c.result.lnp].map(f1), [r.miss.alp, r.miss.lnp].map(f1), `${y} ${f}: scored on the shares it printed`);
  eq(c.rows.at(-1), r, `${y} ${f}: last, since it can't be ranked`);
}

/* ---- 4b. finals first filed in December 2026 from the pollsters' own record: the last poll before each election is the one scored ---- */
for (const [y, f, lnp, alp, field] of [[1958, "Roy Morgan", 46, 46, "15–16 Nov"], [1963, "Roy Morgan", 44, 49, "23 Nov"], [1972, "ANOP", 43, 49, null], [1974, "ANOP", 44, 51, null], [1974, "McNair Anderson", 43, 52, null], [1975, "McNair Anderson", 52, 42, "6–10 Dec"]]) {
  const r = row(y, f);
  eq([r.v.lnp, r.v.alp, r.field], [lnp, alp, field], `${y} ${f}: its final, with no fieldwork day claimed where no source gives one`);
}

/* ---- 5. the average row, the headline and the chart agree ---- */
for (const c of DATA.primaries) {
  if (!c.avg) { eq(c.rows.length, 1, `${c.year}: only a lone poll has no average`); continue; }
  const chart = DATA.readings.pub.cycles.find((q) => q.year === c.year);
  if (c.avg.tpp.pub[0] != null) eq([c.avg.tpp.pub[0], c.avg.tpp.pub[1]], [chart.mean, chart.err], `${c.year}: the table's two-party average is the chart's`);
  const said = /(?:by|:) (\d+\.\d) points?/.exec(c.head), way = /understated|too low/.test(c.head) ? -1 : 1;
  if (said) ok(PRIM.some((k) => c.avg.miss[k] != null && f1(c.avg.miss[k]) === said[1] && Math.sign(c.avg.miss[k]) === way), `${c.year}: "${c.head}" can be read off the average row`);
}
console.log(`polls vs results, the audited figures: ${n} checks passed`);
