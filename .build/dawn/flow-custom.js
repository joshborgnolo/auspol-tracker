/* flow-custom.js – Labor's two-party vote under the reader's own preference
   flows. Plain script, inlined into the page at its FLOWCUSTOM slot and run
   by test-flow-custom in a vm.

   A two-party read is linear in the primaries, so a change of flows moves
   it by Σ (mine − default) × share: the weekly line by the model's own
   weekly primaries, a poll's dot by that poll's printed primaries (scaled to
   100, as the site reads a poll with undecided in it). With the default
   flows nothing is recomputed, so the site's own figures stand exactly.

   With the reader's flows the band is the model's sampling error alone,
   from each week's covariance of the five shares (D.tpp.cov, points
   squared, upper triangle in D.parties order): the doubt about the flows is
   what the reader has just fixed. The 2025 count's three-cornered term
   (D.flows.cnr) stays in the Coalition contest whatever the flows.

   Contest keys: 'lnp' (Labor v Coalition: Greens, One Nation, others to
   Labor) and 'on' (Labor v One Nation: Coalition, Greens, others).
   Flows are shares of each bucket reaching Labor, 0–1. */
const FC_ORDER = { lnp: ["grn", "on", "oth"], on: ["lnp", "grn", "oth"] };
const FC_PRIM = { lnp: "lnp", grn: "grn", on: "onp", oth: "oth" };
function fcDefaults(FL) {
  return { lnp: { grn: FL.lnp.grn, on: FL.lnp.onp, oth: FL.lnp.oth }, on: { lnp: FL.on.lnp, grn: FL.on.grn, oth: FL.on.oth } };
}
/* null when every flow is the default to the tenth of a point the address keeps */
function fcClean(c, mine, def) {
  if (!mine) return null;
  return FC_ORDER[c].every((k) => Math.abs(mine[k] - def[c][k]) <= 5e-4 + 1e-9) ? null : mine;
}
function fcSampling(D, c, mine, i) {
  const C = D.tpp.cov && D.tpp.cov[i - 1];
  if (!C) return c === "lnp" ? D.tpp.imp.ci[i - 1] : D.tpp.on.cs[i - 1];
  const f = D.parties.map((p) => (p === "alp" ? 1 : 0));
  for (const k of FC_ORDER[c]) f[D.parties.indexOf(FC_PRIM[k])] = mine[k];
  let s = 0, q = 0;
  for (let a = 0; a < f.length; a++) for (let b = a; b < f.length; b++) s += (a === b ? 1 : 2) * f[a] * f[b] * C[q++];
  return 1.96 * Math.sqrt(Math.max(0, s));
}
/* week i of the page's grid (0 is polling day, so the two-party arrays run from i−1) */
function fcWeek(D, c, mine, i) {
  const T = c === "lnp" ? D.tpp.imp : D.tpp.on, base = T.v[i - 1];
  if (!mine) return { v: base, ci: c === "lnp" ? T.ci[i - 1] : Math.hypot(T.cs[i - 1], T.cf[i - 1]) };
  if (base == null) return { v: null, ci: null };
  const d = fcDefaults(D.flows)[c];
  let v = base;
  for (const k of FC_ORDER[c]) v += (mine[k] - d[k]) * D.prim[FC_PRIM[k]].v[i];
  return { v, ci: fcSampling(D, c, mine, i) };
}
/* a poll's implied figure: p.i (v Coalition) or p.io (v One Nation), moved by its own primaries */
function fcPoll(D, p, c, mine) {
  const base = p[c === "lnp" ? "i" : "io"];
  if (base == null || !mine) return base;
  if (!p.p) return null;
  const d = fcDefaults(D.flows)[c], sum = p.p.reduce((t, v) => t + (v || 0), 0) || 100;
  let v = base;
  for (const k of FC_ORDER[c]) v += (mine[k] - d[k]) * (p.p[D.parties.indexOf(FC_PRIM[k])] || 0) * 100 / sum;
  return v;
}
/* the address: flows=lnp:88.2,25.5,54.6|on:27,91,55 (points, the order of FC_ORDER) */
function fcFormat(mine) {
  const r = (x) => String(Math.round(x * 1000) / 10);
  return ["lnp", "on"].filter((c) => mine[c]).map((c) => c + ":" + FC_ORDER[c].map((k) => r(mine[c][k])).join(",")).join("|");
}
function fcParse(s, def) {
  const out = { lnp: null, on: null };
  if (!s) return out;
  for (const part of String(s).split("|")) {
    const m = part.match(/^(lnp|on):([\d.]+),([\d.]+),([\d.]+)$/);
    if (!m) continue;
    const vals = m.slice(2).map(Number);
    if (vals.some((v) => !Number.isFinite(v) || v < 0 || v > 100)) continue;
    const o = {};
    FC_ORDER[m[1]].forEach((k, j) => { o[k] = Math.round(vals[j] * 10) / 1000; });
    out[m[1]] = fcClean(m[1], o, def);
  }
  return out;
}
