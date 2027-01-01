/* levels.mjs: where preferences stand now.

   One Nation voters, Labor over the Coalition: one national level in log-odds, moving as a random walk, read by
     - every federal count since 2016 (the nation's and each state's),
     - every state count since 2017 with 4,000 or more counted ballots,
     - the pollsters who publish how their One Nation respondents would direct preferences (RedBridge, DemosAU),
       who may share an error and each carry their own.
   A state keeps a steady offset from the nation. The drift (0.32 a year^0.5) and the state counts' own noise
   (0.14) maximise the likelihood of the counts alone. Solved exactly as a Gaussian process.

   Labor and Greens voters, the Coalition over One Nation: too few counts for a line, so the level is midway (in
   log-odds) between DemosAU's newest wave and Victoria's November 2026 count, to the nearest point. */
import fs from "node:fs";
const at = (f) => new URL("../../" + f, import.meta.url), J = (f) => JSON.parse(fs.readFileSync(at(f), "utf8"));
const lg = (p) => Math.log(p / (1 - p)), il = (x) => 1 / (1 + Math.exp(-x));
export const yearOf = (iso) => { const y = +iso.slice(0, 4), a = Date.UTC(y, 0, 1); return y + (Date.parse(iso + "T00:00:00Z") - a) / (Date.UTC(y + 1, 0, 1) - a); };
const FED = { 2016: "2016-07-02", 2019: "2019-05-18", 2022: "2022-05-21", 2025: "2025-05-03" };
const STATE = { "qld 2017": "2017-11-25", "qld 2020": "2020-10-31", "qld 2024": "2024-10-26", "wa 2017": "2017-03-11", "wa 2021": "2021-03-13", "wa 2025": "2025-03-08",
  "nsw 2019": "2019-03-23", "nsw 2023": "2023-03-25", "sa 2022": "2022-03-19", "sa 2026": "2026-03-21", "vic 2022": "2022-11-26", "vic 2026": "2026-11-28" };
const NAME = { qld: "Queensland", wa: "Western Australia", nsw: "New South Wales", sa: "South Australia", vic: "Victoria" };
const SIG = 0.32, TAU = 0.14, OFFSET = 0.12, SHARED = 0.2, HOUSE = 0.1, DESIGN = 1.25;

export function evidence() {
  const F = J("data/fed-state-flows.json"), P = J("data/polls.json"), V = J("data/vic-polls.json").polls, out = [];
  const nat = { 2016: 0.4953, 2019: 0.3478, 2022: 0.357, 2025: 0.255 };   // the AEC's national counts
  for (const [y, d] of Object.entries(FED)) out.push({ kind: "federal", d, v: nat[y], e: 0.02, label: "Federal " + y });
  for (const [s, r] of Object.entries(F.states)) {
    if (s === "act" || s === "nt") continue;
    F.years.forEach((y, i) => { const x = r.onp[i], n = (r.votes.onp[i] || []).reduce((a, b) => a + b, 0); if (FED[y] && x != null && n > 2000) out.push({ kind: "fedstate", d: FED[y], v: x / 100, st: s, e: 0.08 }); });
  }
  const [head, ...rows] = fs.readFileSync(at("data/state-flows-est.csv"), "utf8").trim().split("\n").map((l) => l.split(",")), col = (r, k) => r[head.indexOf(k)];
  for (const r of rows) {
    const k = col(r, "jurisdiction") + " " + col(r, "year"); if (col(r, "party") !== "onp" || !STATE[k]) continue;
    const n = +col(r, "est_alp_votes") + +col(r, "est_coal_votes"); if (!(n >= 4000)) continue;
    out.push({ kind: "state", d: STATE[k], v: +col(r, "est_flow_to_alp"), st: k.split(" ")[0], n: Math.round(n), e: Math.hypot(TAU, n > 1e5 ? 0 : 0.1), label: NAME[k.split(" ")[0]] + " " + k.split(" ")[1] });
  }
  for (const p of P.polls) {
    const v = /RedBridge/.test(p.pollster) ? p.tpp_split?.onp : p.pref_flows?.onp_alp_lnp; if (v == null || p.onp == null || p.date < "2026") continue;
    const n = (p.sample || 1000) * p.onp / 100, q = v / 100;
    out.push({ kind: "survey", d: p.date, v: q, n: Math.round(n), firm: /RedBridge/.test(p.pollster) ? "RedBridge" : "DemosAU", e: DESIGN / Math.sqrt(n * q * (1 - q)) });
  }
  return out;
}
/* the Victorian respondents' readings, pooled over the campaign (vic-inputs.mjs reads the same waves) */
export async function vicSurvey(vicRespondents) { const r = vicRespondents(); return r?.on ? { kind: "survey", d: r.to, v: r.on.share, st: "vic", firm: "RedBridge", vic: true, e: 0.1 } : null; }

export function solve(Q, T) {
  const t0 = 2014, V0 = 1, t = Q.map((q) => yearOf(q.d)), n = Q.length, rw = (a, b) => V0 + SIG * SIG * (Math.min(a, b) - t0);
  const K = Q.map((p, i) => Q.map((q, j) => { let c = rw(t[i], t[j]); if (p.st && p.st === q.st) c += OFFSET ** 2; if (p.kind === "survey" && q.kind === "survey") c += SHARED ** 2 + (p.firm === q.firm ? HOUSE ** 2 : 0); return i === j ? c + p.e ** 2 + 1e-6 : c; }));
  const L = Array.from({ length: n }, () => new Float64Array(n));
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) { let s = K[i][j]; for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k]; L[i][j] = i === j ? Math.sqrt(Math.max(s, 1e-12)) : s / L[j][j]; }
  const fs_ = (v) => { const o = []; for (let i = 0; i < n; i++) { let s = v[i]; for (let k = 0; k < i; k++) s -= L[i][k] * o[k]; o.push(s / L[i][i]); } return o; };
  const a = fs_(Q.map((q) => lg(q.v) - lg(0.35)));
  return (Array.isArray(T) ? T : [T]).map((x) => { const c = fs_(t.map((s) => rw(x, s))), mu = lg(0.35) + a.reduce((s, v, i) => s + v * c[i], 0), sd = Math.sqrt(Math.max(rw(x, x) - c.reduce((s, v) => s + v * v, 0), 0)); return { x, v: il(mu), lo: il(mu - sd), hi: il(mu + sd), lo95: il(mu - 1.96 * sd), hi95: il(mu + 1.96 * sd), sd }; });
}
/* the 2026 counts' own readings of those choices */
export const counted = () => J(".build/model2/counted.json");
/* DemosAU's waves: the Coalition over One Nation among one party's voters, averaged over its three kinds of seat */
export const demosOver = (party) => J("data/polls.json").polls.filter((p) => p.pref_flows?.lnp_onp && p.date >= "2026").map((p) => ({ d: p.date, v: il(["inner", "outer", "regional"].reduce((s, k) => s + lg(p.pref_flows.lnp_onp[k][party] / 100), 0) / 3), by: ["inner", "outer", "regional"].map((k) => p.pref_flows.lnp_onp[k][party]) })).sort((a, b) => a.d.localeCompare(b.d));
export const midway = (a, b) => Math.round(100 * il((lg(a) + lg(b)) / 2)) / 100;
export { lg, il, FED };
