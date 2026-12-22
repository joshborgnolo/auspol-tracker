#!/usr/bin/env node
/* backtest.mjs: the /model2/ changes scored on elections already counted, beside the model at /model/.
     federal 2019, 2022, 2025   backtest-chain.mjs: the seats from what was known three years earlier, given the national
                                vote; One Nation's preferences from the state counts since the last federal one, and the
                                education tilt fitted on earlier elections only
     Victoria 2026              the Victorian model given the statewide vote as counted: as it ran, and with the surveys' preferences in
                                full, the education tilt fitted on earlier elections, and the smaller spread for a falling party
   One Nation's polling error is not in any of these: the vote is given. Writes model2/data/backtest.json. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { evidence, solve, yearOf, FED } from "./levels.mjs";
import { education } from "./education.mjs";
import { RULES, withTilt } from "./model.mjs";
import { prepVic } from "../analysis/seat-model/vic-inputs.mjs";
import { buildSeatsFrom } from "../analysis/seat-model/seat-build.mjs";
import { runMany, bucketOf, KEYS } from "../analysis/seat-model/model-sim.mjs";

const J = (f) => JSON.parse(fs.readFileSync(f, "utf8")), DRAWS = +(process.env.DRAWS || 4000), r4 = (x) => Math.round(x * 1e4) / 1e4;
const ED = education(), EV = evidence(), YEARS = [2019, 2022, 2025];
const changes = Object.fromEntries(YEARS.map((y) => [y, { on: r4(solve(EV.filter((e) => e.kind !== "survey" && e.d < FED[y]), yearOf(FED[y]))[0].v), tilt: r4(ED.before(FED[y])) }]));
const child = (E, ch) => new Promise((ok, no) => {
  const out = path.join(os.tmpdir(), `m2-bt-${process.pid}-${E}-${ch ? 1 : 0}.json`);
  spawn(process.execPath, [".build/analysis/seat-model/backtest-chain.mjs"], { stdio: ["ignore", "ignore", "inherit"], env: { ...process.env, AUSPOL_BT_TESTS: String(E), AUSPOL_BT_ONLY: "full", AUSPOL_BT_DRAWS: String(DRAWS), AUSPOL_BT_OUT: out, ...(ch ? { AUSPOL_BT_CHANGES: JSON.stringify(ch) } : {}) } })
    .on("exit", (c) => { if (c) return no(new Error("backtest-chain " + E)); const r = J(out).results.find((q) => !q.stateOracle); fs.unlinkSync(out); ok({ brier: r.brier, right: r.modalRight, tcp: r.tcpMaePts, expected: r.expected, actual: r.actual }); });
});
const federal = await Promise.all(YEARS.map(async (E) => { const [was, now] = await Promise.all([child(E, null), child(E, changes)]); return { E, counted: { 2019: 34.8, 2022: 35.7, 2025: 25.5 }[E], last: { 2019: 49.5, 2022: 34.8, 2025: 35.7 }[E], ...changes[E], was, now }; }));

/* Victoria, November 2026 */
const RUN = J("data/seat-model-vic-2026.json"), RES = J("map/data/res-vic26.json").divs, five = [0, 0, 0, 0, 0]; let T = 0;
for (const d of RES) for (const c of d.c) { five[{ alp: 0, lnp: 1, onp: 2, grn: 3 }[c[3]] ?? 4] += c[4]; T += c[4]; }
const truth = Object.fromEntries(RES.map((d) => [d.n, { alp: "alp", lnp: "lnp", grn: "grn", onp: "on", ind: "member", oth: "oth" }[d.c.find((c) => c[6] === 1)[3]]]));
const actual = Object.fromEntries(KEYS.map((k) => [k, Object.values(truth).filter((v) => v === k).length]));
function vic(weight, change) {
  const V = prepVic({ vote: { nowcast: RUN.meta.nowcast }, respondentWeight: weight });
  let seats = buildSeatsFrom({ seats: V.seats, comp: null, ST: V.ST, SEN: V.SEN, pre: V.pre, hist: { bySeat: {}, mean: {} } }, { composition: true }), S = { ...V.S, now5: five.map((v) => v / T), polErrMult: 0 };
  if (change) { S.kFall = RULES.kFall; seats = withTilt(seats, S, { tilt: ED.before("2026-11-28") }); }
  const r = runMany(seats, S, { draws: DRAWS, seed: 20261128 }); let brier = 0, right = 0;
  for (const s of r.seats) { const p = Object.fromEntries(KEYS.map((k) => [k, 0])); for (const [g, v] of Object.entries(s.win)) p[bucketOf(g)] += v; const a = truth[s.name]; if (!a) throw new Error("no result for " + s.name); brier += KEYS.reduce((t, k) => t + (p[k] - (k === a ? 1 : 0)) ** 2, 0); if (KEYS.reduce((x, y) => (p[y] > p[x] ? y : x)) === a) right++; }
  return { brier: r4(brier / r.seats.length), right, expected: r.expectedSeats, range: Object.fromEntries(KEYS.map((k) => [k, [r.seatDistribution[k].p05, r.seatDistribution[k].p95]])) };
}
const victoria = { seats: 88, actual, tilt: r4(ED.before("2026-11-28")), was: vic(0.5, false), now: vic(1, true), prefsOnly: vic(1, false) };
fs.writeFileSync("model2/data/backtest.json", JSON.stringify({ _about: "backtest.mjs: /model2/'s changes on elections already counted, the vote given. was = the model at /model/, now = with the changes as they would have stood beforehand.", draws: DRAWS, federal, victoria }) + "\n");
for (const f of federal) console.log(f.E, "one nation", f.last, "->", f.on, "counted", f.counted, "| Brier", f.was.brier, "->", f.now.brier, "right", f.was.right, "->", f.now.right, "| exp", JSON.stringify(f.was.expected), JSON.stringify(f.now.expected), JSON.stringify(f.now.actual));
console.log("Victoria", JSON.stringify(victoria, null, 1));
