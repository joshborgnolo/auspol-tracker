/* poll-horizon.mjs – how much polls a given time before a federal election
   have said about its result, for the hero's corner note (horizon-copy.js).

   For every election from FROM on, the implied Labor 2PP of each poll in the
   term (its primaries through the flows counted at the election that opened
   the term: FLOW_LEF from 1987, FLOW_ERAS before) is averaged within ±1 month
   of each whole month m before polling day. Against the result, per m:
     rSwing, pSwing  correlation of the poll's swing (poll − last result) with
                     the actual swing (result − last result), and its two-sided
                     t-test p. The swing, not the level: the level correlates
                     with the result partly through the last result, which a
                     reader already has for free.
     maeRaw          mean absolute miss of the poll average itself
     maeNaive        the same for "no change" (the last result)
     k               least-squares share of the poll's swing that lasted
                     (actual swing ≈ k × poll swing, no intercept)
   The bands are read off the table, never typed in:
     signal          the furthest m with pSwing < .05 at every month from 0 to m
     raw             the furthest m with maeRaw < maeNaive at every month 0..m
   Beyond `signal` the note says polls do not predict; from `raw`+1 to `signal`
   that they partly do, with k pooled over those months; at `raw` or nearer,
   their miss (maeRaw pooled) and the share of their swing that faded (1 − k).
   Neighbouring months share polls (±1 windows), so the bands are read as runs
   from polling day outward, never as month-by-month claims.
   FROM = 1972: before it the record holds one pollster (Morgan Gallup) every
   few months, often one poll in a window. */
import { outOfNationalScope } from "../cycle-scope.mjs";
import { FLOW_LEF, FLOW_ERAS, impliedLefAlp2pp, impliedEraAlp2pp } from "../newtracker/flows.mjs";

export const FROM = 1972, MAX_M = 24, WIN = 1, DAY = 86400000, MONTH = 30.44;

const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
function corr(x, y) {
  const mx = mean(x), my = mean(y);
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < x.length; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2; }
  return sxy / Math.sqrt(sxx * syy);
}
function lgamma(z) { // Lanczos
  const g = 7, c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - lgamma(1 - z);
  z -= 1; let a = c[0]; const t = z + g + 0.5;
  for (let i = 1; i < 9; i++) a += c[i] / (z + i);
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(a);
}
function betacf(a, b, x) {
  const qab = a + b, qap = a + 1, qam = a - 1;
  let c = 1, d = 1 - qab * x / qap; d = 1 / d; let h = d;
  for (let m = 1; m < 300; m++) {
    const m2 = 2 * m;
    let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
    d = 1 + aa * d; c = 1 + aa / c; d = 1 / d; h *= d * c;
    aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
    d = 1 + aa * d; c = 1 + aa / c; d = 1 / d; const del = d * c; h *= del;
    if (Math.abs(del - 1) < 1e-12) break;
  }
  return h;
}
/* two-sided p of a Pearson r on n pairs: the regularised incomplete beta of df/(df+t²) */
export function pOfR(r, n) {
  const df = n - 2, t2 = (r * r * df) / (1 - r * r), x = df / (df + t2), a = df / 2, b = 0.5;
  const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? bt * betacf(a, b, x) / a : 1 - bt * betacf(b, a, 1 - x) / b;
}

export function pollHorizon(P) {
  const years = Object.keys(P.elections).map((k) => +k.slice(1)).sort((a, b) => a - b);
  const res = (y) => P.elections["e" + y];
  const rows = [];
  for (const y of years) {
    if (y < FROM || !P.cyclePolls[y]) continue;
    const prev = years[years.indexOf(y) - 1], E = Date.parse(res(y).date), P0 = Date.parse(res(prev).date);
    const imp = (p) => FLOW_LEF[prev] ? impliedLefAlp2pp(FLOW_LEF[prev], p) : FLOW_ERAS[prev] ? impliedEraAlp2pp(FLOW_ERAS[prev], p) : null;
    const ps = [];
    for (const p of P.cyclePolls[y]) {
      const t = Date.parse(p.date);
      if (!(t > P0 && t < E) || p.firm === "Election Result" || outOfNationalScope(p)) continue;
      const v = imp(p);
      if (v != null && isFinite(v)) ps.push({ mo: (E - t) / DAY / MONTH, v });
    }
    rows.push({ y, ps, result: res(y).tpp_alp, last: res(prev).tpp_alp });
  }
  const months = [];
  for (let m = 0; m <= MAX_M; m++) {
    const pts = [];
    for (const r of rows) {
      const w = r.ps.filter((q) => Math.abs(q.mo - m) <= WIN);
      if (w.length) pts.push({ y: r.y, poll: mean(w.map((q) => q.v)), result: r.result, last: r.last });
    }
    const sx = pts.map((q) => q.poll - q.last), sy = pts.map((q) => q.result - q.last);
    const rSwing = corr(sx, sy);
    months.push({
      m, n: pts.length,
      rSwing: +rSwing.toFixed(3), pSwing: +pOfR(rSwing, pts.length).toFixed(4),
      k: +(sx.reduce((s, v, i) => s + v * sy[i], 0) / sx.reduce((s, v) => s + v * v, 0)).toFixed(3),
      maeRaw: +mean(pts.map((q) => Math.abs(q.poll - q.result))).toFixed(2),
      maeNaive: +mean(pts.map((q) => Math.abs(q.last - q.result))).toFixed(2),
      pts,
    });
  }
  const run = (ok) => { let m = -1; while (m + 1 <= MAX_M && ok(months[m + 1])) m++; return m; };
  const signal = run((r) => r.pSwing < 0.05), raw = run((r) => r.maeRaw < r.maeNaive);
  /* k pooled over a band: one least-squares fit over every (election, month) pair in it */
  const pooledK = (a, b) => {
    let sxy = 0, sxx = 0;
    for (const r of months.slice(a, b + 1)) for (const q of r.pts) { sxy += (q.poll - q.last) * (q.result - q.last); sxx += (q.poll - q.last) ** 2; }
    return sxx ? sxy / sxx : null;
  };
  const elections = rows.map((r) => r.y);
  return {
    from: FROM, elections: elections.length, firstYear: elections[0], lastYear: elections[elections.length - 1],
    signal, raw,
    partialK: signal > raw ? +pooledK(raw + 1, signal).toFixed(3) : null,
    closeK: raw >= 0 ? +pooledK(0, raw).toFixed(3) : null,
    closeMiss: raw >= 0 ? +mean(months.slice(0, raw + 1).map((r) => r.maeRaw)).toFixed(2) : null,
    beyond: months.slice(signal + 1, Math.min(MAX_M, 18) + 1).map((r) => ({ m: r.m, r: r.rSwing, p: r.pSwing })),
    months: months.map(({ pts, ...r }) => r),
  };
}
