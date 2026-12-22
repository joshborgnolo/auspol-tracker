#!/usr/bin/env node
/* run.mjs: the /model2/ model's runs and the page's data, from the stores the seat model already keeps.
     model2/data/inputs.json    what the page's worker rebuilds the seats from (model/data/inputs.json with this model's
                                levels and settings), so a reader's run is the same model
     model2/data/results.json   the official runs (20,000 elections each: held now, and in 2028), the changes added one at a
                                time, and the sensitivity to One Nation's preferences
     model2/data/evidence.json  the preference readings and their line, the education slopes, the final polls' misses
   Each run is its own process, up to six at once. DRAWS and SMALL override the sizes. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { rankingsFrom } from "../analysis/seat-model/senate-flows.mjs";
import { buildSeatsFrom, solveLevel, leverLevels } from "../analysis/seat-model/seat-build.mjs";
import { runMany, projectOnce, bucketOf, KEYS } from "../analysis/seat-model/model-sim.mjs";
import { vicRespondents } from "../analysis/seat-model/vic-inputs.mjs";
import { RULES, settings2, withTilt, onChange } from "./model.mjs";
import { evidence, vicSurvey, solve, yearOf, demosOver, counted, midway, lg, il } from "./levels.mjs";
import { education } from "./education.mjs";

const J = (f) => JSON.parse(fs.readFileSync(f, "utf8")), SEED = 20261101, DRAWS = +(process.env.DRAWS || 20000), SMALL = +(process.env.SMALL || 8000);
const r1 = (x) => Math.round(x * 10) / 10, r4 = (x) => Math.round(x * 1e4) / 1e4;
const base = J("model/data/inputs.json"), SEN = rankingsFrom(J("data/senate-rankings-2025.json"));
const WAS = { "COAL|AO": base.build.ST.targets?.["COAL|AO"] ?? base.leverLevels["COAL|AO"], "ON|AC": base.build.ST.targets?.["ON|AC"] ?? base.leverLevels["ON|AC"], "ALP|CO": base.leverLevels["ALP|CO"] };
/* One Nation's level is set by hand, inside the line's 68% range (evidence.json carries both, and the test compares them) */
const ON_LEVEL = 0.15, over = { alp: demosOver("alp"), grn: demosOver("grn") }, CT = counted();
export const TARGETS = { "ON|AC": ON_LEVEL, "ALP|CO": midway(over.alp.at(-1).v, CT.alp.at(-1).v), "GRN|CO": midway(over.grn.at(-1).v, CT.grn.at(-1).v) };

const delta = {};
export function build(targets) {
  const ST = JSON.parse(JSON.stringify(base.build.ST)); ST.targets = { ...(ST.targets || {}) };
  for (const [k, t] of Object.entries(targets)) { const id = k + t; ST.delta[k] = delta[id] ??= solveLevel({ seats: base.seats, SEN, ST, hist: base.build.hist }, k, t); ST.targets[k] = t; }
  return ST;
}
const seatsOf = (ST) => buildSeatsFrom({ seats: base.seats, hist: base.build.hist, comp: base.build.comp, ST, SEN, pre: base.pre }, { composition: true });
const S0 = (mode) => ({ ...base.settings[mode], ind: base.build.ind, uncertainty: true, polErrMult: 1, seatNoiseMult: 1, flowNoiseMult: 1, ...(mode === "nowcast" ? { fade: null } : {}) });
const half = (k, t) => il((lg(WAS[k] ?? t) + lg(t)) / 2);
const GRN_WAS = (() => { const s = seatsOf(base.build.ST); let a = 0, w = 0; for (const q of s) for (const c of q.cands) if (c.cls === "GRN" && SEN.state[q.st]?.ON) { const v = q.w * c.base; let x = 0, y = 0; c.table.forEach((p, i) => { const pt = SEN.pat[i], ix = pt.indexOf(1), iy = pt.indexOf(3); if (ix < 0 && iy < 0) return; if (iy < 0 || (ix >= 0 && ix < iy)) x += p; else y += p; }); a += v * x / (x + y); w += v; } return a / w; })();
WAS["GRN|CO"] = GRN_WAS;
const NO = { tilt: 0, kFall: null, onPoll: null, flowOn: null, flowAlp: null };
const PREF = { ...NO, flowOn: RULES.flowOn, flowAlp: RULES.flowAlp };
const JOBS = {
  nowcast: { mode: "nowcast", t: TARGETS, R: RULES, draws: DRAWS, full: true },
  forecast: { mode: "forecast", t: TARGETS, R: RULES, draws: DRAWS, full: true },
  "step-0": { mode: "nowcast", t: {}, R: NO }, "step-1": { mode: "nowcast", t: TARGETS, R: PREF },
  "step-2": { mode: "nowcast", t: TARGETS, R: { ...PREF, tilt: RULES.tilt } }, "step-3": { mode: "nowcast", t: TARGETS, R: { ...PREF, tilt: RULES.tilt, onPoll: RULES.onPoll } },
  ...Object.fromEntries([10, 20, 25.5].map((p) => ["on-" + p, { mode: "nowcast", t: { ...TARGETS, "ON|AC": p / 100 }, R: RULES }])),
};
function job(id) {
  const q = JOBS[id], S = settings2(S0(q.mode), q.mode, q.R), raw = seatsOf(build(q.t)), seats = withTilt(raw, S, q.R), r = runMany(seats, S, { draws: q.draws || SMALL, seed: SEED });
  if (!q.full) return { expected: r.expectedSeats, most: r.mostSeats, majority: r.majority, range: Object.fromEntries(KEYS.map((k) => [k, [r.seatDistribution[k].p05, r.seatDistribution[k].p95]])), fav: Object.fromEntries(r.seats.map((s) => [s.name, Object.keys(s.win)[0]])) };
  return { ...r, central: projectOnce(seats, S), onChange: onChange(S) };
}
if (process.argv[2] === "--job") { fs.writeFileSync(process.argv[4], JSON.stringify(job(process.argv[3]))); process.exit(0); }

if (process.argv[1].endsWith("run.mjs")) {
  const ids = Object.keys(JOBS), out = {}, dir = fs.mkdtempSync(path.join(os.tmpdir(), "model2-"));
  await Promise.all(Array.from({ length: Math.min(6, Math.max(2, os.cpus().length - 2)) }, async () => { for (let id; (id = ids.shift()); ) { const f = path.join(dir, id + ".json"); await new Promise((ok, no) => spawn(process.execPath, [process.argv[1], "--job", id, f], { stdio: "inherit" }).on("exit", (c) => (c ? no(new Error(id)) : ok()))); out[id] = J(f); } }));
  fs.rmSync(dir, { recursive: true });
  const ST = build(TARGETS), asOf = base.asOf.pollsTo;
  /* the page's worker: the same seats, levels and settings */
  const lite = { asOf: base.asOf, vote: base.vote, settings: { nowcast: settings2(base.settings.nowcast, "nowcast"), forecast: settings2(base.settings.forecast, "forecast") }, build: { ...base.build, ST }, seats: base.seats };
  fs.writeFileSync("model2/data/inputs.json", JSON.stringify(lite));
  /* results */
  const thin = (r) => ({ draws: r.draws, expected: r.expectedSeats, dist: r.seatDistribution, histogram: r.histogram, majority: r.majority, most: r.mostSeats, vote: r.nationalVote, pairs: r.finalPairs, tpp: r.twoPartyClassic, central: r.central.seats, onChange: r1(r.onChange),
    seats: r.seats.map((s) => ({ n: s.name, st: s.state, win: Object.fromEntries(Object.entries(s.win).filter(([, v]) => v >= 0.001)), pairs: Object.entries(s.finalPairs).slice(0, 2).map(([k, v]) => [k, v, s.pairShare[k]]), primary: s.primary })) });
  const steps = [["The model at /model/", "step-0"], ["Preferences as voters give them now", "step-1"], ["The Coalition holding up in educated seats", "step-2"], ["One Nation’s polls trusted more", "step-3"], ["Less scatter for a falling party", "nowcast"]].map(([label, id]) => { const o = out[id]; return { label, id, expected: o.expectedSeats || o.expected, most: o.mostSeats || o.most }; });
  const nowFav = Object.fromEntries(out.nowcast.seats.map((s) => [s.name, Object.keys(s.win)[0]])), wasFav = out["step-0"].fav;
  const changed = Object.keys(nowFav).filter((n) => bucketOf(nowFav[n]) !== bucketOf(wasFav[n])).map((n) => ({ n, from: bucketOf(wasFav[n]), to: bucketOf(nowFav[n]) }));
  const alt = (id) => ({ expected: out[id].expectedSeats || out[id].expected, most: out[id].mostSeats || out[id].most, majority: out[id].majority });
  fs.writeFileSync("model2/data/results.json", JSON.stringify({ _about: "run.mjs: the /model2/ model's runs. Seat chances under 0.1% are left out.", asOf, now5: base.settings.nowcast.now5.map(r4), vote2025: base.settings.nowcast.nat25, seed: SEED, was: Object.fromEntries(Object.entries(WAS).map(([k, v]) => [k, r4(v)])), targets: TARGETS, rules: RULES,
    nowcast: thin(out.nowcast), forecast: thin(out.forecast), steps, changed, sensitivity: [[10, "on-10"], [15, "nowcast"], [20, "on-20"], [25.5, "on-25.5"]].map(([on, id]) => ({ on, ...alt(id) })) }));
  /* evidence */
  const E = evidence(), vs = await vicSurvey(vicRespondents), all = vs ? [...E, vs] : E, T = yearOf(asOf), grid = []; for (let x = 2016.4; x < T; x += x < 2025.3 ? 0.125 : 1 / 24) grid.push(x); grid.push(T);
  const row = (q) => ({ x: Math.round(q.x * 1e3) / 1e3, v: r4(q.v), lo: r4(q.lo), hi: r4(q.hi) }), at = (Q, t) => row(solve(Q, t)[0]);
  const eve = [2019, 2022, 2025].map((y) => { const d = { 2019: "2019-05-18", 2022: "2022-05-21", 2025: "2025-05-03" }[y]; return { y, ...at(E.filter((e) => e.kind !== "survey" && e.d < d), yearOf(d)) }; });
  const ED = education();
  fs.writeFileSync("model2/data/evidence.json", JSON.stringify({ _about: "run.mjs: the readings behind the /model2/ model's changes (levels.mjs, education.mjs, final polls).", asOf,
    onLine: solve(all, grid).map(row), onPoints: all.filter((e) => e.kind !== "fedstate").map((e) => ({ kind: e.kind, d: e.d, x: Math.round(yearOf(e.d) * 1e3) / 1e3, v: r4(e.v), label: e.label || e.firm, ...(e.st ? { st: e.st } : {}), ...(e.n ? { n: e.n } : {}) })),
    onNow: { all: at(all, T), counts: at(E.filter((e) => e.kind !== "survey"), T), surveys: at(E.filter((e) => !(e.kind === "state" && e.d > "2026")), T), y2028: at(all, 2028.38) }, eve,
    over: { alp: over.alp.map((q) => ({ ...q, v: r4(q.v) })), grn: over.grn.map((q) => ({ ...q, v: r4(q.v) })), counted: { alp: CT.alp, grn: CT.grn, lnp: CT.lnp } },
    education: { rows: ED.rows.map((q) => ({ label: q.label, d: q.date, on: r1(q.on), slope: r4(q.slope), seats: q.seats })), r: r4(ED.r), tilt: r4(ED.tilt), held: { ...ED.held, before: r4(ED.held.before), after: r4(ED.held.after) } },
    finals: finals() }));
  const e = out.nowcast.expectedSeats, f = out.forecast.expectedSeats, s = (o) => KEYS.map((k) => k + " " + o[k].toFixed(1)).join("  ");
  console.log("targets", JSON.stringify(TARGETS), "was", JSON.stringify(WAS)); for (const q of steps) console.log(q.label.padEnd(46), s(q.expected), "| most", JSON.stringify(q.most));
  console.log("2028".padEnd(46), s(f), "| most", JSON.stringify(out.forecast.mostSeats), JSON.stringify(out.forecast.majority)); console.log("now majority", JSON.stringify(out.nowcast.majority), JSON.stringify(out.nowcast.seatDistribution)); console.log("changed", changed.map((c) => `${c.n} ${c.from}>${c.to}`).join(", "));
  for (const q of [10, 20, 25.5]) console.log("on", q, s(alt("on-" + q).expected)); void leverLevels; void half;
}
/* final-month polls with One Nation on 8% or more, against the count: one average an election */
function finals() {
  const S = J("data/state-election-final-polls.json").elections, F = J("data/state-final-elections.json"), V = J("data/vic-polls.json").polls, mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, out = [];
  for (const e of S) { const p = (e.polls || []).map((q) => q?.onp).filter(Boolean); if (e.result?.onp && p.length) out.push({ label: ({ nsw: "NSW", vic: "Victoria", qld: "Queensland", sa: "SA", wa: "WA" }[e.st.toLowerCase()] || e.st) + " " + e.date.slice(0, 4), d: e.date, poll: mean(p), n: p.length, res: e.result.onp }); }
  const sa = F.sa2026, ps = sa.polls.map((p) => p.primary?.onp).filter(Boolean); if (!out.some((o) => o.d === sa.date)) out.push({ label: "SA 2026", d: sa.date, poll: mean(ps), n: ps.length, res: 100 * sa.resultVotes.onp / sa.resultVotes.formal });
  const v = F.vic2026.resultVotes, w = V.filter((p) => p.fwEnd >= "2026-10-24" && p.fwEnd <= "2026-11-28" && p.primary?.alp && p.primary?.onp).map((p) => p.primary.onp); if (!out.some((o) => o.d === "2026-11-28")) out.push({ label: "Victoria 2026", d: "2026-11-28", poll: mean(w), n: w.length, res: 100 * v.onp / v.formal });
  return out.filter((o) => o.poll >= 8).map((o) => ({ ...o, poll: r1(o.poll), res: r1(o.res), miss: r4(lg(o.res / 100) - lg(o.poll / 100)) })).sort((a, b) => a.d.localeCompare(b.d));
}
