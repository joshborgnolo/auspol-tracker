/* test-respondent-flows.mjs - preferences as respondents allocated them, against last-election
   flows and the counts (.build/dawn/respondent-data.mjs): which polls go in, what the two Dawn
   panels are told, and the rules their headlines are written on. Run: node .build/test-respondent-flows.mjs */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { respondentSeries, overTime, overTimeHead, finalErrors, finalHead, newspollLine, onFlow } from "./dawn/respondent-data.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const text = (f) => fs.readFileSync(path.join(ROOT, "data", f), "utf8");
const json = (f) => JSON.parse(text(f));
const P = json("polls.json"), L = json("flow-lef.json");
const S = respondentSeries({ polls: P, lef: L, morganPrimary: text("roymorgan-primary-vote.csv"), morganTpp: text("roymorgan-two-party-preferred.csv"),
  acnielsen: text("acnielsen-polls.csv"), history: json("history-polls-2004-2025.json") });

/* the waves: three houses, each a flow that can be a share */
const houses = new Set(S.waves.map((w) => w.h));
assert.deepEqual([...houses].sort(), ["ACNielsen", "Ipsos", "Roy Morgan"]);
assert.ok(S.waves.length >= 900, "the Roy Morgan run since 1996: " + S.waves.length);
assert.ok(S.waves.every((w) => w.f > 20 && w.f < 100 && w.lf > 20 && w.lf < 100 && w.d > P.elections.e1993.date), "every flow is a share, from 1993 on");
assert.ok(S.waves.filter((w) => w.d < P.elections.e1996.date).length >= 70, "Roy Morgan’s 1993–96 polls");
/* Morgan's respondents are not its last-election figures: mid-2012 they sent Labor far fewer */
const mid2012 = S.waves.filter((w) => w.h === "Roy Morgan" && w.d >= "2012-04-01" && w.d < "2012-07-01");
const gaps = mid2012.map((w) => w.f - w.lf).sort((a, b) => a - b);
assert.ok(gaps.length >= 5 && gaps[gaps.length >> 1] < -10, "respondent column, not the flows column");

/* each election: the flow counted, the last-election miss as flow-lef.json backtests it, a respondent reading */
const years = S.elections.map((e) => e.year);
assert.deepEqual(years, [1996, 1998, 2001, 2004, 2007, 2010, 2013, 2016, 2019, 2022, 2025]);
S.elections.forEach((e, i) => {
  const c = P.elections["e" + e.year];
  assert.ok(Math.abs(e.flow - (c.tpp_alp - c.alp) / (100 - c.alp - c.lnp) * 100) <= .06, e.year + ": counted flow");
  assert.equal(e.lefErr, L[[1993, ...years][i]].backtest.err, e.year + ": last-election miss");
  assert.ok(e.resp != null && e.by.length, e.year + ": a final poll with respondent preferences");
});
assert.deepEqual(S.elections.filter((e) => e.newspoll != null).map((e) => e.year), [2019, 2025], "Newspoll's own flow, twice");

/* over time: quarters in order, each count drawn over the term it closed */
const O = overTime(S);
assert.ok(O.q.every((q, i) => !i || q.x > O.q[i - 1].x), "quarters in order");
assert.equal(O.q.reduce((t, q) => t + q.n, 0), S.waves.length, "every wave in one quarter");
assert.equal(O.dots.length, S.waves.length);
assert.equal(O.counted.length, S.elections.length);
assert.equal(O.counted[0].from, P.elections.e1993.date, "the first count covers the 1993 term");
assert.ok(O.counted.every((c) => c.from < c.to), "a count covers its term");
assert.match(O.head, /^Respondents’ preferences have strayed up to \d+ points from last-election flows$/);
assert.equal(overTimeHead(null), "Respondents’ preferences have stayed close to last-election flows");
assert.equal(overTimeHead({ gap: -15.4 }), "Respondents’ preferences have strayed up to 15 points from last-election flows");

/* the final polls' head names a winner only on a significant paired difference */
const E = (lef, resp) => lef.map((v, i) => ({ year: 1990 + i, lefErr: v, resp: resp[i] }));
const same = "No significant difference between asking voters and last-election flows";
assert.equal(finalHead(E([.5, -.4, .6, -.3], [.4, -.5, .5, -.4])), same);
assert.equal(finalHead(E([1.5, -1.4, 1.6, -1.5], [.1, -.2, .2, -.1])), "Asking voters has significantly beaten last-election flows");
assert.equal(finalHead(E([.1, -.2, .2, -.1], [1.5, -1.4, 1.6, -1.5])), "Last-election flows have significantly beaten asking voters");

/* Newspoll's line: what it says follows which way each year went, and why only where the counts show it */
const np = (year, lefErr, newspoll, moved) => ({ year, lefErr, newspoll, ...(moved ? { moved } : {}) });
assert.equal(newspollLine([np(2019, .8, -.1), np(2025, -.4, -.8, { onp: -.6, rest: 1 })]),
  "Newspoll’s own One Nation flow beat last-election flows in 2019 and lost to them in 2025, when the Greens’ and others’ preferences moved towards Labor by more than One Nation’s moved away.");
assert.equal(newspollLine([np(2019, .8, -.1), np(2025, -.4, -.8, { onp: -.6, rest: .2 })]),
  "Newspoll’s own One Nation flow beat last-election flows in 2019 and lost to them in 2025.");
assert.equal(newspollLine([np(2025, -.4, -.8)]), "Newspoll’s own One Nation flow lost to last-election flows in 2025.");
assert.equal(newspollLine([np(2019, .5, -.5)]), "", "a dead heat says nothing");
assert.equal(newspollLine([]), "");

/* the panel's figures: newest election first, the dek's averages the rows' own */
const F = finalErrors(S);
assert.deepEqual(F.rows.map((r) => r.year), [...years].reverse());
const avg = (a) => (a.reduce((t, v) => t + Math.abs(v), 0) / a.length).toFixed(1);
const [resp, lef] = [avg(F.rows.map((r) => r.resp)), avg(F.rows.map((r) => r.lef))];
assert.ok(F.dek.endsWith(resp === lef ? `both average ${lef}` : `respondents average ${resp}, last-election flows ${lef}`), F.dek);

/* One Nation's line: the file's readings, and a head that gives a figure only when the site's lies outside the interval */
const EV = JSON.parse(fs.readFileSync(path.join(ROOT, "model2", "data", "evidence.json"), "utf8"));
const N = onFlow(EV, .255);
assert.equal(N.points.length, EV.onPoints.length);
assert.equal(N.line.at(-1)[1], Math.round(EV.onNow.all.v * 1000) / 10);
assert.ok(N.line.every(([, v, lo, hi]) => lo <= v && v <= hi), "the estimate inside its interval");
const flat = (v, lo, hi) => ({ onLine: [{ x: 2026, v, lo, hi }], onPoints: [], onNow: { counts: { v } } });
assert.equal(onFlow(flat(.14, .12, .16), .255).head, "About 14 in 100 One Nation voters now put Labor ahead of the Coalition");
assert.equal(onFlow(flat(.24, .2, .29), .255).head, "No significant change since 2025 in how One Nation voters split their preferences");

/* the surveys from before the model's are drawn among its readings and move nothing else */
const PAST = JSON.parse(fs.readFileSync(new URL("../data/onp-flow-past.json", import.meta.url), "utf8")).readings;
assert(PAST.every((q) => /^20(1\d|2[0-5])-\d\d-\d\d$/.test(q.d) && q.toLabor > 0 && q.toLabor < 100 && /^https:\/\//.test(q.url) && q.pollster));
const W = onFlow(EV, .255, PAST);
assert.equal(W.points.length, EV.onPoints.length + PAST.length);
assert.equal(W.points.filter((q) => q.old).length, PAST.length);
assert.deepEqual(W.points.map((q) => q.d), [...W.points.map((q) => q.d)].sort());
assert.deepEqual(W.line, N.line);
assert.equal(W.head, N.head);

console.log(`respondent flows OK: ${S.waves.length} waves, ${S.elections.length} elections`);
