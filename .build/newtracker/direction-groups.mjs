/* National direction by group of voters (data-step/direction-groups.mjs calls this; pinned by
   .build/test-mood-direction-groups.mjs). Pure: the stores and the model's readings in, gaps out.

   WHAT IT ESTIMATES. For each group, how far it sits from all voters in the same polls, on the two scales the
   national model works on (direction-model.mjs):
     balance    log(right / wrong), the group's less all voters'
     undecided  logit(unsure), the group's less all voters'
   A pollster's lean on the level cancels in the gap, and so does most of the difference between questions. Each scale is
   fitted on its own by leader-groups.mjs's gap model: a slow walk, a reading of its own for each pollster, and settings
   shared by every gap. A group's shares are then all voters' with both gaps added, so right, wrong and unsure always make
   100 and none can leave its range.

   VOTERS BY PARTY are read the same way, with settings of their own, because their gaps are many times any other
   group's. A party's voters are the people who told that poll they would vote for it, so they change as people change
   sides; people sorted by how they voted at the last election are someone else and never join them (Freshwater's tables to
   January 2026). Roy Morgan prints right and wrong for Labor's voters and wrong alone for the other parties': their balance is
   then read off wrong and the unsure share the other pollsters give them, the doubt about that share counted in. */
import { DEFF } from "./direction-model.mjs";
import { DEMO_SHARE } from "./demo-groups.mjs";
import { MAX_SPLIT, MIN_HOUSES, SETS as COMMON, apart, fit, gaps, groupsOf } from "./leader-groups.mjs";

/* a gap of 0.1 on the balance is about 2 points of either share at today's level, so p0 lets a gap start anywhere within
   about 30 points; the drift is a day's */
export const GRIDS = {
  balance: { w: [0, 0.002, 0.004, 0.007, 0.011], s: [0.03, 0.05, 0.08, 0.12, 0.17, 0.24], tau: [0, 0.04, 0.08, 0.12], p0: 0.75 },
  undecided: { w: [0, 0.002, 0.004, 0.007, 0.011], s: [0.01, 0.02, 0.04, 0.07, 0.12, 0.2], tau: [0, 0.03, 0.06, 0.1, 0.16], p0: 0.75 },
};
/* the parties' gaps start anywhere: One Nation's voters stand 2 below all voters on the balance and Labor's 1.7 above */
export const PARTY_GRIDS = { balance: { ...GRIDS.balance, p0: 3 }, undecided: { ...GRIDS.undecided, p0: 1.5 } };
export const SCALES = Object.keys(GRIDS);
/* each party's voters, with the party's own key in polls.json. "Other" is a different mix in every poll, so it is no group */
export const PARTY_VOTERS = { "Labor voters": "alp", "Coalition voters": "lnp", "One Nation voters": "onp", "Greens voters": "grn" };
export const SETS = [...COMMON, { id: "vote", label: "By vote", groups: Object.keys(PARTY_VOTERS) }];
/* a group is offered when two pollsters have asked it, its share is known to within this many points of all voters' on
   either answer at its own level, and the pollsters don't plainly disagree (MAX_SPLIT) */
export const MAX_HALF = 4.5;
export { MAX_SPLIT, MIN_HOUSES };

const logit = (p) => Math.log(p / (100 - p)), DIRS = { ownership: "housing", generation: "Generation" };
const pick = (dims, f) => Object.fromEntries(Object.entries(dims).map(([d, gs]) => [DIRS[d] || d, Object.fromEntries(Object.entries(gs).filter(([, c]) => c.r != null && c.w != null).map(([g, c]) => [g, f(c)]))]));
/* a poll's cells ({ r, w, u }, printed) at the site's own groups: { set: { group: { R, W, U } } } */
export function cellsOf(dims) {
  const rw = groupsOf(pick(dims, (c) => ({ approve: c.r, disapprove: c.w }))), u = groupsOf(pick(dims, (c) => ({ net: c.u ?? 100 - c.r - c.w })));
  return Object.fromEntries(Object.entries(rw).map(([set, gs]) => [set, Object.fromEntries(Object.entries(gs).map(([g, c]) => [g, { R: c.R, W: c.W, U: u[set][g].net }]))]));
}
/* the labels each pollster's table by vote has carried, on the parties. null: known, and not one party's voters today */
const VOTE = {
  Labor: "Labor voters", ALP: "Labor voters", "Labor Party": "Labor voters",
  Coalition: "Coalition voters", "L-NP": "Coalition voters", "Liberals & Nationals": "Coalition voters", Liberal: "Lib", "CLP/LNP/Nat": "Nat",
  "One Nation": "One Nation voters", Greens: "Greens voters", "The Greens": "Greens voters",
  Other: null, Independent: null, "Other parties and candidates": null, "Undecided / will not vote": null,
};
const lastTime = (label) => /^Voted .+ \d{4}$/.test(label);
/* a heading nobody has placed: the daily update reports it, and the poll joins without it */
export const strangeVotes = (vote) => Object.keys(vote || {}).filter((l) => !(l in VOTE) && !lastTime(l));
/* RedBridge printed the Coalition in two rows to May 2026. They join at the poll's own split of the vote, or, where it prints
   none, at the 13 to 6 of its January and February 2026 polls */
const LIB_NAT = [13, 6];
export function votersOf(vote, split = null) {
  const out = {}, two = {};
  for (const [label, c] of Object.entries(vote || {})) { const g = VOTE[label]; if (g === "Lib" || g === "Nat") two[g] = c; else if (g && c.w != null) out[g] = { R: c.r ?? null, W: c.w, U: c.r == null ? null : c.u ?? 100 - c.r - c.w }; }
  if (two.Lib && two.Nat) {
    const [lib, nat] = split ? [split.Lib, Object.entries(split).reduce((a, [k, v]) => a + (k === "Lib" ? 0 : v), 0)] : LIB_NAT, at = (k) => (lib * two.Lib[k] + nat * two.Nat[k]) / (lib + nat);
    out["Coalition voters"] = { R: at("r"), W: at("w"), U: at("u") };
  }
  return out;
}
/* the stores, as polls: [{ house, date (the poll's own in polls.json), total, dims, vote }]. Roy Morgan's store has no all-voters
   cell, which is then the poll's row, and Essential's keeps its groups beside its total */
export function pollsOf({ essential, roymorgan, redbridge, freshwater }) {
  const out = [];
  for (const [date, w] of Object.entries(essential?.waves || {})) out.push({ house: "Essential", date: w.dirRow || date, total: w.total, dims: { gender: { Men: w.Men, Women: w.Women }, age: { "18–34": w["18–34"], "35–54": w["35–54"], "55+": w["55+"] } } });
  for (const [date, w] of Object.entries(roymorgan?.waves || {})) if (w.gender || w.vote) out.push({ house: "Roy Morgan", date, total: null, dims: w.gender ? { gender: w.gender } : {}, vote: w.vote });
  for (const [house, store] of [["RedBridge/Accent", redbridge], ["Freshwater", freshwater]]) for (const [date, w] of Object.entries(store?.waves || {})) out.push({ house, date, total: w.total, dims: w.dims, vote: w.dims.vote });
  return out;
}
/* every group reading of the polls the national model reads since `from`: [{ set, group, house, date, day, R, W, U, total,
   balance: { y, v }, undecided: { y, v } | null }]. read: the model's own readings (house, end, mid, n, R, W, U); primary(house,
   date): the poll's own first preferences, { alp, lnp, onp, grn, lnpSplit }, which size its party groups. A party group with
   wrong alone has R, U and balance null until fitAll reads them */
export function readings({ polls, read, from, primary = () => null }) {
  const at = new Map(read.map((r) => [r.end + "|" + r.house, r])), out = [];
  for (const p of polls) {
    const row = at.get(p.date + "|" + p.house);
    if (!row || p.date < from) continue;
    const T = p.total ? { R: p.total.r, W: p.total.w, U: p.total.u } : { R: row.R, W: row.W, U: row.U };
    const first = p.vote ? primary(p.house, p.date) : null, sets = { ...cellsOf(p.dims), ...(first ? { vote: votersOf(p.vote, first.lnpSplit) } : {}) };
    for (const [set, groups] of Object.entries(sets)) for (const [group, c] of Object.entries(groups)) {
      /* the group is part of the poll it is set against, so the gap varies by (1 - s) of the group's own variance */
      const s = set === "vote" ? first[PARTY_VOTERS[group]] / 100 : DEMO_SHARE[group], k = DEFF * (1 - s) / (row.n * s);
      if (!(s > 0) || !(c.W > 0) || (c.R != null && !(c.R > 0))) continue;
      const one = { set, group, house: p.house, date: p.date, day: row.mid, key: row.key || null, R: c.R, W: c.W, U: c.U, total: T, k };
      if (c.R == null) { out.push({ ...one, balance: null, undecided: null }); continue; }
      out.push({ ...one, balance: { y: Math.log(c.R / c.W) - Math.log(T.R / T.W), v: k * (100 / c.R + 100 / c.W) },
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
/* wrong alone, as a balance: unsure is what the group's undecided gap makes it that day, and wrong's part of the rest is
   1 - b. Where wrong takes nearly all of the rest (One Nation's voters) a point of rounding would decide the balance, so
   such a reading is left out */
const NEARLY_ALL = 0.95;
function fromWrong(r, us, settings) {
  const { best } = settings, q = gaps(us, settings, [r.day])[0], u = 1 / (1 + Math.exp(-logit(r.total.U) - q.m)), su = u * (1 - u) * Math.hypot(q.sd, best.s, best.tau);
  const w = r.W / 100, p = w / (1 - u);
  if (p >= NEARLY_ALL) return null;
  const v = (r.k * w * (1 - w)) / (1 - u) ** 2 + (w / (1 - u) ** 2) ** 2 * su * su;
  return { y: Math.log((1 - p) / p) - Math.log(r.total.R / r.total.W), v: v / (p * (1 - p)) ** 2 };
}
const fitScale = (rows, scale, g) => { const series = seriesOf(rows, scale); return { series, settings: fit(series, g[scale]) }; };
/* { balance, undecided, vote: { balance, undecided } }: every other group's fits, then the parties' own */
export function fitAll(rows) {
  const [party, others] = [true, false].map((v) => rows.filter((r) => (r.set === "vote") === v)), out = Object.fromEntries(SCALES.map((scale) => [scale, fitScale(others, scale, GRIDS)]));
  if (!party.length) return out;
  const undecided = fitScale(party, "undecided", PARTY_GRIDS);
  for (const r of party) if (r.R == null) { const us = undecided.series.get("vote|" + r.group); r.balance = us ? fromWrong(r, us, undecided.settings) : null; }
  return { ...out, vote: { undecided, balance: fitScale(party, "balance", PARTY_GRIDS) } };
}
export const fitsOf = (fits, key) => (key.startsWith("vote|") ? fits.vote || { balance: { series: new Map() }, undecided: { series: new Map() } } : fits);
/* a group's shares from all voters' and its two gaps */
export function sharesOf({ R, W, U }, balance, undecided) { const b = 1 / (1 + Math.exp(-Math.log(R / W) - balance)), d = 100 / (1 + Math.exp(logit(U) + undecided)); return { R: d * b, W: d * (1 - b), U: 100 - d }; }
/* a share's movement, in points, for the two gaps' sds at the group's shares R, W, U (percent) */
export function halfPoints({ R, W, U }, sdB, sdU) {
  const b = R / (R + W), u = U / 100, d = 1 - u;
  const one = (p, sign) => 196 * Math.hypot(d * b * (1 - b) * sdB, p * d * u * sdU);
  return { right: one(b), wrong: one(1 - b) };
}
export function coverage(every, key, today, all) {
  const fits = fitsOf(every, key);
  const rs = fits.balance.series.get(key), us = fits.undecided.series.get(key), houses = {};
  for (const r of rs || []) houses[r.house] = (houses[r.house] || 0) + 1;
  if (!rs || !us) return { houses, ok: false, why: "nobody has asked" };
  const [b, u] = [[rs, "balance"], [us, "undecided"]].map(([x, k]) => gaps(x, fits[k].settings, [today])[0]), h = halfPoints(sharesOf(all, b.m, u.m), b.sd, u.sd), half = Math.max(h.right, h.wrong);
  const split = [apart(rs, fits.balance.settings.best.s), apart(us, fits.undecided.settings.best.s)].sort((a, b) => b.z - a.z)[0];
  const why = Object.keys(houses).length < MIN_HOUSES ? "one pollster only" : half > MAX_HALF ? "margin too wide" : split.z > MAX_SPLIT ? "pollsters disagree" : "";
  return { houses, half, apart: split, ok: !why, ...(why ? { why } : {}) };
}
