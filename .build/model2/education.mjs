/* education.mjs: does the Coalition's vote tilt with education when One Nation moves? At each election, every
   seat's Coalition vote is moved uniformly (in log-odds, within its state) from the last result to this one; what
   is left over is set against the seat's share of degree-holders, in standard deviations. One slope an election,
   against One Nation's change. Leftovers are capped at 0.6 so a few contests with strong independents don't steer it. */
import fs from "node:fs";
const lg = (p) => Math.log(p / (1 - p)), il = (x) => 1 / (1 + Math.exp(-x)), sum = (a) => a.reduce((x, y) => x + y, 0);
// election, date, One Nation's share at the election before, the file to take that election's seats from where the printed swing is missing
const EL = [
  ["1996", "1996-03-02", 0], ["1998", "1998-10-03", 0], ["2001", "2001-11-10", 8.4], ["2004", "2004-10-09", 4.3], ["2007", "2007-11-24", 1.2], ["2010", "2010-08-21", 0.3], ["2013", "2013-09-07", 0.2],
  ["2016", "2016-07-02", 0.2], ["2019", "2019-05-18", 1.3], ["2022", "2022-05-21", 3.1], ["2025", "2025-05-03", 5.0],
  ["nsw19", "2019-03-23", 0, "nsw15"], ["nsw23", "2023-03-25", 1.1], ["vic18", "2018-11-24", 0, "vic14"], ["vic22", "2022-11-26", 0], ["vic26", "2026-11-28", 0.2, "vic22"],
  ["qld17", "2017-11-25", 0.9], ["qld20", "2020-10-31", 13.7, "qld17"], ["qld24", "2024-10-26", 7.1, "qld20"], ["sa18", "2018-03-17", 0], ["sa22", "2022-03-19", 0], ["sa26", "2026-03-21", 2.6],
  ["wa17", "2017-03-11", 0], ["wa21", "2021-03-13", 4.9], ["wa25", "2025-03-08", 1.3]];
const ST = { nsw: "NSW", vic: "Victoria", qld: "Queensland", sa: "SA", wa: "WA" };
const label = (f) => (/^\d/.test(f) ? "Federal " + f : ST[f.replace(/\d+/, "")] + " 20" + f.match(/\d+/)[0]);
const divs = (f) => JSON.parse(fs.readFileSync(`map/data/res-${f}.json`, "utf8")).divs;
function one([f, date, was, prev]) {
  const P = prev ? Object.fromEntries(divs(prev).map((d) => [d.n, d])) : null, R = []; let T = 0, on = 0;
  for (const v of divs(f)) {
    const t = sum(v.c.map((c) => c[4])), own = v.c.filter((c) => c[3] === "lnp"); T += t; on += sum(v.c.filter((c) => c[3] === "onp").map((c) => c[4])); if (!own.length) continue;
    const sh = sum(own.map((c) => c[4])) / t; let base;
    if (P) { const q = P[v.n]; if (!q) continue; base = sum(q.c.filter((c) => c[3] === "lnp").map((c) => c[4])) / sum(q.c.map((c) => c[4])); }
    else { if (own.some((c) => c[5] == null)) continue; base = sh - sum(own.map((c) => c[5])) / 100; }
    const u = v.demo?.uni; if (sh < 0.01 || base < 0.01 || u == null) continue;
    R.push({ st: v.st, w: t, base, sh, u });
  }
  if (R.length < 20) return null;
  const e = R.map(() => 0);
  for (const s of new Set(R.map((r) => r.st))) {
    const I = R.map((r, i) => (r.st === s ? i : -1)).filter((i) => i >= 0); if (I.length < 4) continue;
    const W = sum(I.map((i) => R[i].w)), want = sum(I.map((i) => R[i].w * R[i].sh)) / W; let lo = -6, hi = 6;
    for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; if (sum(I.map((i) => R[i].w * il(lg(R[i].base) + m))) / W < want) lo = m; else hi = m; }
    for (const i of I) e[i] = lg(R[i].sh) - lg(R[i].base) - (lo + hi) / 2;
  }
  const m = sum(R.map((r) => r.u)) / R.length, sd = Math.sqrt(sum(R.map((r) => (r.u - m) ** 2)) / R.length), me = sum(e) / e.length, z = R.map((r) => (r.u - m) / sd), clip = (v) => Math.max(-0.6, Math.min(0.6, v - me));
  return { id: f, label: label(f), date, on: 100 * on / T - was, slope: sum(e.map((v, i) => clip(v) * z[i])) / sum(z.map((v) => v * v)), seats: R.length, e: e.map((v) => v - me), z };
}
export const slopeOf = (rows) => sum(rows.map((r) => r.on * r.slope)) / sum(rows.map((r) => r.on ** 2));
export function education() {
  const rows = EL.map(one).filter(Boolean), mx = sum(rows.map((r) => r.on)) / rows.length, my = sum(rows.map((r) => r.slope)) / rows.length;
  const r = sum(rows.map((q) => (q.on - mx) * (q.slope - my))) / Math.sqrt(sum(rows.map((q) => (q.on - mx) ** 2)) * sum(rows.map((q) => (q.slope - my) ** 2)));
  /* each election predicted from the others, where One Nation moved 2.5 points or more */
  const big = rows.filter((q) => Math.abs(q.on) >= 2.5), rms = (v) => Math.sqrt(sum(v.map((x) => x * x)) / v.length); let better = 0; const a = [], b = [];
  for (const q of big) { const k = slopeOf(rows.filter((x) => x !== q)), adj = q.e.map((v, i) => v - k * q.on * q.z[i]); if (rms(adj) < rms(q.e)) better++; a.push(...q.e); b.push(...adj); }
  const thin = ({ e, z, ...q }) => q;
  return { rows: rows.map(thin), r, tilt: slopeOf(rows), held: { elections: big.length, better, before: rms(a), after: rms(b) }, before: (date) => slopeOf(rows.filter((q) => q.date < date)) };
}
