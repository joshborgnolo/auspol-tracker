/* National direction by group of voters (data-step/direction-groups.mjs calls this; pinned by
   .build/test-mood-direction-groups.mjs). Pure: the stores and the model's readings in, gaps out.

   WHAT IT ESTIMATES. For each group, how far it sits from all voters in the same polls, on the two scales the
   national model works on (direction-model.mjs):
     balance    log(right / wrong), the group's less all voters'
     undecided  logit(unsure), the group's less all voters'
   A pollster's lean on the level cancels in the gap, and so does most of the difference between questions. Each scale is
   fitted on its own by leader-groups.mjs's gap model: a slow walk, a reading of its own for each pollster, and settings
   shared by every gap. A group's shares are then all voters' with both gaps added, so right, wrong and unsure always make
   100 and none can leave its range. */
import { DEFF } from "./direction-model.mjs";
import { DEMO_SHARE } from "./demo-groups.mjs";
import { MAX_SPLIT, MIN_HOUSES, SETS, apart, fit, gaps, groupsOf } from "./leader-groups.mjs";

/* a gap of 0.1 on the balance is about 2 points of either share at today's level, so p0 lets a gap start anywhere within
   about 30 points; the drift is a day's */
export const GRIDS = {
  balance: { w: [0, 0.002, 0.004, 0.007, 0.011], s: [0.03, 0.05, 0.08, 0.12, 0.17, 0.24], tau: [0, 0.04, 0.08, 0.12], p0: 0.75 },
  undecided: { w: [0, 0.002, 0.004, 0.007, 0.011], s: [0.01, 0.02, 0.04, 0.07, 0.12, 0.2], tau: [0, 0.03, 0.06, 0.1, 0.16], p0: 0.75 },
};
export const SCALES = Object.keys(GRIDS);
/* a group is offered when two pollsters have asked it, its share is known to within this many points of all voters' on
   either answer, and the pollsters don't plainly disagree (MAX_SPLIT) */
export const MAX_HALF = 4.5;
export { MAX_SPLIT, MIN_HOUSES, SETS };

const logit = (p) => Math.log(p / (100 - p)), DIRS = { ownership: "housing", generation: "Generation" };
const pick = (dims, f) => Object.fromEntries(Object.entries(dims).map(([d, gs]) => [DIRS[d] || d, Object.fromEntries(Object.entries(gs).filter(([, c]) => c.r != null && c.w != null).map(([g, c]) => [g, f(c)]))]));
/* a poll's cells ({ r, w, u }, printed) at the site's own groups: { set: { group: { R, W, U } } } */
export function cellsOf(dims) {
  const rw = groupsOf(pick(dims, (c) => ({ approve: c.r, disapprove: c.w }))), u = groupsOf(pick(dims, (c) => ({ net: c.u ?? 100 - c.r - c.w })));
  return Object.fromEntries(Object.entries(rw).map(([set, gs]) => [set, Object.fromEntries(Object.entries(gs).map(([g, c]) => [g, { R: c.R, W: c.W, U: u[set][g].net }]))]));
}
/* the stores, as polls: [{ house, date (the poll's own in polls.json), total, dims }]. Roy Morgan's store has no all-voters
   cell, which is then the poll's row, and Essential's keeps its groups beside its total */
export function pollsOf({ essential, roymorgan, redbridge, freshwater }) {
  const out = [];
  for (const [date, w] of Object.entries(essential?.waves || {})) out.push({ house: "Essential", date: w.dirRow || date, total: w.total, dims: { gender: { Men: w.Men, Women: w.Women }, age: { "18–34": w["18–34"], "35–54": w["35–54"], "55+": w["55+"] } } });
  for (const [date, w] of Object.entries(roymorgan?.waves || {})) if (w.gender) out.push({ house: "Roy Morgan", date, total: null, dims: { gender: w.gender } });
  for (const [house, store] of [["RedBridge/Accent", redbridge], ["Freshwater", freshwater]]) for (const [date, w] of Object.entries(store?.waves || {})) out.push({ house, date, total: w.total, dims: w.dims });
  return out;
}
/* every group reading of the polls the national model reads since `from`: [{ set, group, house, date, day, R, W, U, total,
   balance: { y, v }, undecided: { y, v } | null }]. read: the model's own readings (house, end, mid, n, R, W, U) */
export function readings({ polls, read, from }) {
  const at = new Map(read.map((r) => [r.end + "|" + r.house, r])), out = [];
  for (const p of polls) {
    const row = at.get(p.date + "|" + p.house);
    if (!row || p.date < from) continue;
    const T = p.total ? { R: p.total.r, W: p.total.w, U: p.total.u } : { R: row.R, W: row.W, U: row.U };
    for (const [set, groups] of Object.entries(cellsOf(p.dims))) for (const [group, c] of Object.entries(groups)) {
      /* the group is part of the poll it is set against, so the gap varies by (1 - s) of the group's own variance */
      const s = DEMO_SHARE[group], k = DEFF * (1 - s) / (row.n * s);
      if (!(s > 0) || !(c.R > 0 && c.W > 0)) continue;
      out.push({ set, group, house: p.house, date: p.date, day: row.mid, key: row.key || null, R: c.R, W: c.W, U: c.U, total: T,
        balance: { y: Math.log(c.R / c.W) - Math.log(T.R / T.W), v: k * (100 / c.R + 100 / c.W) },
        undecided: c.U >= 0.5 && T.U >= 0.5 ? { y: logit(c.U) - logit(T.U), v: k / ((c.U / 100) * (1 - c.U / 100)) } : null });
    }
  }
  return out.sort((a, b) => a.day - b.day || a.house.localeCompare(b.house));
}
/* one scale's readings, gap by gap, as leader-groups.mjs's fit takes them */
export function seriesOf(rows, scale) {
  const m = new Map();
  for (const r of rows) if (r[scale]) { const k = r.set + "|" + r.group; (m.get(k) || m.set(k, []).get(k)).push({ house: r.house, date: r.date, day: r.day, c: 1, ...r[scale] }); }
  return m;
}
export function fitAll(rows) {
  return Object.fromEntries(SCALES.map((scale) => { const series = seriesOf(rows, scale); return [scale, { series, settings: fit(series, GRIDS[scale]) }]; }));
}
/* a share's movement, in points, for the two gaps' sds at all voters' shares R, W, U (percent) */
export function halfPoints({ R, W, U }, sdB, sdU) {
  const b = R / (R + W), u = U / 100, d = 1 - u;
  const one = (p, sign) => 196 * Math.hypot(d * b * (1 - b) * sdB, p * d * u * sdU);
  return { right: one(b), wrong: one(1 - b) };
}
export function coverage(fits, key, today, all) {
  const rs = fits.balance.series.get(key), us = fits.undecided.series.get(key), houses = {};
  for (const r of rs || []) houses[r.house] = (houses[r.house] || 0) + 1;
  if (!rs || !us) return { houses, ok: false, why: "nobody has asked" };
  const h = halfPoints(all, gaps(rs, fits.balance.settings, [today])[0].sd, gaps(us, fits.undecided.settings, [today])[0].sd), half = Math.max(h.right, h.wrong);
  const split = [apart(rs, fits.balance.settings.best.s), apart(us, fits.undecided.settings.best.s)].sort((a, b) => b.z - a.z)[0];
  const why = Object.keys(houses).length < MIN_HOUSES ? "one pollster only" : half > MAX_HALF ? "margin too wide" : split.z > MAX_SPLIT ? "pollsters disagree" : "";
  return { houses, half, apart: split, ok: !why, ...(why ? { why } : {}) };
}
