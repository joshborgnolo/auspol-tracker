/* group-tables.mjs: The vote by group as pollsters print it. */
import fs from "node:fs";
import path from "node:path";
import {
  DEMO_SETS, DEMO_SHARE, harmonize as harmonizeRaw, ageStandardise, INCOME_GRIDS, INCOME_STD_BANDS, INCOME_POOL_BASES, incomeQuantiles,
  incomeFit,
} from "../newtracker/demo-groups.mjs";
import { ROOT, JUR, POLLS, reusesWaves, noAggPoll, mx, ymOf, dayOf, r1, fwLabel } from "./polls.mjs";
import { rowN, midMs } from "./averages.mjs";

/* ---- 5c. the vote by group: the tables ---------------------------------------
   data/demographics.json (.build/demographics.mjs) – each house's groups, per
   wave, as published. The figures built from them are §7g: they anchor on
   the current primaries (§7e), so they are assembled after those. */
export const DEMOGRAPHICS = (() => {
  if (JUR) return null;   // federal side data – absent for another jurisdiction
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, "data", "demographics.json"), "utf8")); }
  catch { return null; }
})();
/* the national census income histograms the income tab standardises
   through (§7g-income; built by .build/extract-income-dist.mjs) */
export const INCOME_DIST = (() => {
  if (JUR) return null;   // federal side data – absent for another jurisdiction
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, "data", "income-dist.json"), "utf8")); }
  catch { return null; }
})();
/* adults by single year of age, along which a house's age bands are read
   at the common 18–34 / 35–54 / 55+ it doesn't print (§7g-age; built by
   .build/extract-age-dist.mjs). Every harmonize here reads through it, so
   the pools, the group-view dots, the export and the roster agree. */
export const AGE_DIST = (() => {
  if (JUR) return null;   // federal side data – absent for another jurisdiction
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, "data", "age-dist.json"), "utf8")); }
  catch { return null; }
})();
export const harmonize = (w) => harmonizeRaw(w, { ageDist: AGE_DIST });
// the wave's poll row: its own date, or – Resolve's series date sits a day or
// so off its polls.json row – the nearest row of that house within four days
const demoPollCache = new Map();   // POLLS is immutable for this generation
export const demoPollOf = (w) => {
  const key = w.pollster + "|" + w.date;
  if (demoPollCache.has(key)) return demoPollCache.get(key);
  const ms = Date.parse(w.date);
  const poll = POLLS.filter((q) => q.pollster === w.pollster && Math.abs(Date.parse(q.date) - ms) <= 4 * 86400000)
    .sort((a, b) => Math.abs(Date.parse(a.date) - ms) - Math.abs(Date.parse(b.date) - ms))[0] || null;
  demoPollCache.set(key, poll);
  return poll;
};
/* Pooled releases (Newspoll's ~75-day quarterly tables, n≈5,000; Roy
   Morgan's seven-month country-of-birth pool, n≈26,000) combine a house's
   regular waves, so none reads as one fieldwork wave: dated at its end, a
   quarter would sit in its last month as if freshly polled. The "(pooled)"
   label marks them, not the fieldwork's length: a single long survey – the
   MRPs, 37–49 days for DemosAU's – is one reading, placed exactly as the
   headline places every poll (midpoint for the window, end month for the
   line, rowN), and counts in §7g as it does there (ruling 2026-10-11; the
   35-day span test that kept the MRPs out went with it).
   A "(pooled)" release is the house's own regular waves inside its dates,
   their tables combined – each of Newspoll's five so far is exactly its
   three or four fortnightly waves, samples summing to the pool's n – so
   §7g reads it AS those waves: each carries the pool's group gaps at its
   own dates, weighted as that wave is in the headline (rowN of the wave,
   not a share of the pool's n, which SAMPLE_CAP would cut). Only its tables are
   used this way; its vote figures stay out of the aggregates (NO_AGG_HOUSES),
   since those waves' own figures are already in them. A long wave whose
   parts can't be found or don't sum to its sample has none (null), and
   sits out of §7g altogether. (Ruling 2026-10-11.) */
export const isPooledRelease = (r) => / \(pooled\)$/.test(r.pollster || "");
export const pooledParts = (p) => {
  const house = p && p.sample ? p.pollster.replace(/ \(pooled\)$/, "") : null;
  if (!house || house === p.pollster) return null;
  const parts = POLLS.filter((q) => q.pollster === house && q.sample && (q.dateStart || q.date) >= p.dateStart && q.date <= p.date);
  const sum = parts.reduce((a, q) => a + q.sample, 0);
  return parts.length && Math.abs(sum - p.sample) <= 0.01 * p.sample ? parts : null;
};
/* A table's shares taken to 100 (DEMO_KEYS order: §7g's), and a wave's own
   all-voters figure: the table's where it prints one, else the published
   primaries. A printed zero stays 0 but an ABSENT key stays null – an
   unprinted party (RedBridge Jul 2025's Others folds One Nation in) is
   never read as a zero share by any pool downstream. */
export const DEMO_KEYS = ["alp", "lnp", "onp", "grn", "oth"];
export const demoNorm = (s) => {
  const t = DEMO_KEYS.reduce((a, k) => a + (+s[k] || 0), 0);
  return t > 0 ? Object.fromEntries(DEMO_KEYS.map((k) => [k, s[k] == null ? null : 100 * (+s[k] || 0) / t])) : null;
};
/* a shares-map's own five-party total – the group tables' and the income
   bands' common normaliser beside demoNorm */
export const total = (s) => DEMO_KEYS.reduce((a, k) => a + s[k], 0);
/* An all-voters row that leaves out a party its own tables print is already in shares of all voters, so it stays as
   printed: taken to 100 over the parties it names, Resolve's 27, 24 and 25 of December 2026 would read 36, 32 and 33. */
const partTotal = (w) => DEMO_KEYS.some((k) => w.total[k] == null && Object.values(w.dims || {}).some((d) => Object.values(d || {}).some((g) => g?.[k] != null)));
export const demoTotalOf = (w, p) => (w.total && Object.keys(w.total).length ? (partTotal(w) ? Object.fromEntries(DEMO_KEYS.map((k) => [k, w.total[k] ?? null])) : demoNorm(w.total))
  : p && p.alp != null ? demoNorm({ alp: p.alp, lnp: p.lnp, onp: p.onp ?? 0, grn: p.grn ?? 0, oth: (p.ind ?? 0) + (p.oth ?? 0) }) : null);
/* Each wave's figures for the common groups – exactly what §7g pools – keyed
   onto its poll row, so the archive's CSV export carries them. `v` follows
   DEMO_GROUPS (null where the poll didn't ask), each [alp, lnp, grn, onp,
   oth] as published (RedBridge's two school rows merged, as the pooling
   merges them; an unprinted party is null, never a zero – RedBridge Jul
   2025 has no One Nation cut at all); `r` is how the figures were read;
   `t` is the wave's own all-voters figure in the same order, taken to 100,
   so the panel can plot each poll's gap from it as §7g pools it. `d` is
   the wave's table exactly
   as the house printed it – every cut but RedBridge's vote firmness, each
   group [label, [alp, lnp, grn, onp, oth]] in the house's own order – for
   the All-polls demographics facet: its rows compare two of these groups
   (YouGov's 65+ and DemosAU's regional-or-rural voters join no common
   group, so `v` alone can't serve them) and an opened poll shows the lot. */
export const DEMO_GROUPS = DEMO_SETS.flatMap((st) => st.groups)
  /* the two standardised income bands close the list – appended LAST so
     every common group's slot keeps its place: the primary chart's group
     views (and the CSV export) find a wave's income reads by this index */
  .concat(INCOME_STD_BANDS.map((b) => b.group));
const DEMO_RAW_DIMS = ["gender", "age", "generation", "education", "income", "working", "occupation", "country", "state", "location", "housing", "language", "religion", "children", "class", "stress", "electorate"];
export const DEMO_BY_POLL = new Map();

/* DemosAU MRP preference flows, all regions. The reports print each contest's
   flows by region only (Inner Metro, Outer Metro, Regional/Rural); `all` is
   the site's weighting of those cells, carried beside them as pf.all. Each
   cohort's region weight is the region's 2025 enrolment (AEC demographic
   classification, data/aec-2025-division-class.json; Regional = provincial +
   rural) times that cohort's share of the vote there in the same MRP
   (demographics.json's location table), so a region counts by how many of
   that cohort's voters live in it. Whole numbers, as the regions print. */
const AEC_CLASS = (() => {
  if (JUR) return null;
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, "data", "aec-2025-division-class.json"), "utf8")); }
  catch { return null; }
})();
const PF_REGION_ENROL = AEC_CLASS ? AEC_CLASS.divisions.reduce((o, d) => {
  const k = d.class === "provincial" || d.class === "rural" ? "regional" : d.class;
  o[k] = (o[k] || 0) + d.enrolment;
  return o;
}, {}) : null;
const PF_LOC = { inner: "Inner metro", outer: "Outer metro", regional: "Reg & Rur" };
export function prefFlowsOut(p) {
  const pf = p.pref_flows;
  const w = (DEMOGRAPHICS?.waves || []).find((x) => x.pollster === p.pollster && x.date === p.date);
  const loc = w && w.dims && w.dims.location;
  if (!PF_REGION_ENROL || !loc || !Object.values(PF_LOC).every((l) => loc[l])) return pf;
  const one = (t, ks) => {
    if (!t || !["inner", "outer", "regional"].every((r) => t[r])) return null;
    const o = {};
    for (const k of ks) {
      let num = 0, den = 0;
      for (const r of ["inner", "outer", "regional"]) {
        const wt = PF_REGION_ENROL[r] * (loc[PF_LOC[r]][k] || 0);
        num += wt * t[r][k]; den += wt;
      }
      if (den > 0) o[k] = Math.round(num / den);
    }
    return o;
  };
  const all = { alp_onp: one(pf.alp_onp, ["lnp", "grn", "oth"]), lnp_onp: one(pf.lnp_onp, ["alp", "grn", "oth"]) };
  return all.alp_onp || all.lnp_onp ? { ...pf, all } : pf;
}
for (const w of (Array.isArray(DEMOGRAPHICS?.waves) ? DEMOGRAPHICS.waves : [])) {
  const p = demoPollOf(w);
  if (!p) continue;
  const h = harmonize(w);
  /* a model taken to reuse its house's own waves (reusesWaves) joins no
     group, so it carries none – no group-view dot, no export columns – and
     `x` tells the facet why; its printed table still shows (d) */
  const reuse = reusesWaves(p);
  /* the wave's standardised income reads fill the two band slots at v's
     tail. No house prints those bands, so the slot IS §7g's pooled figure
     for the wave (the fitted line's read, normalised the pool's way) – a
     group-view dot or CSV cell then matches exactly what the pools saw */
  const inc = reuse ? null : incomeStandardise(w.pollster, w.dims && w.dims.income, midMs(p));
  const v = DEMO_GROUPS.map((g) => {
    if (reuse) return null;
    if (INCOME_STD_BANDS.some((b) => b.group === g)) {
      const sh = inc && inc.shares[g] && demoNorm(inc.shares[g]);
      return sh ? ["alp", "lnp", "grn", "onp", "oth"].map((k) => (sh[k] == null ? null : r1(sh[k]))) : null;
    }
    const st = DEMO_SETS.find((x) => x.groups.includes(g));
    const sh = h[st.id] && h[st.id][g];
    return sh ? ["alp", "lnp", "grn", "onp", "oth"].map((k) => (sh[k] == null ? null : r1(sh[k]))) : null;
  });
  /* estimate a subgroup size only where this wave discloses an overall sample */
  const n = !p?.samplePending && (p?.sample != null || p?.sampleEff != null)
    ? DEMO_GROUPS.map((g) => Math.round(rowN(p) * DEMO_SHARE[g]))
    : Array(DEMO_GROUPS.length).fill(null);
  while (v.length && v[v.length - 1] == null) { v.pop(); n.pop(); }
  const tot = demoTotalOf(w, p);
  /* the age groups read off the house's own bands rather than printed
     (§7g-age): the facet keeps to printed pairs and the opened poll says
     which of its groups count as estimates */
  const ag = reuse ? null : ageStandardise(w.dims && w.dims.age, AGE_DIST);
  const ar = ag ? ag.read.filter((g) => v[DEMO_GROUPS.indexOf(g)]) : [];
  const d = Object.fromEntries(DEMO_RAW_DIMS.filter((k) => w.dims && w.dims[k]).map((k) => [k,
    Object.entries(w.dims[k]).map(([g, s]) => [g, ["alp", "lnp", "grn", "onp", "oth"].map((q) => (s[q] != null ? r1(+s[q]) : null))])]));
  /* a pooled release's parts (pooledParts), where its groups reach the
     charts as §7g pools them: one group-view dot per part, each at the
     part's own date (x as individualPolls places a row) and anchored on
     the part's month, `k` its weighting n over the release's (so the
     group's n × k is the part's, as §7g sizes it), `l` its fieldwork –
     never one dot at the release's end month */
  const pp = v.some(Boolean) && isPooledRelease(p) ? pooledParts(p) : null;
  // a wave everything harmonised out of (the pooled birth-country release
  // joins no common group) still carries its raw cuts to the facet
  if (v.some(Boolean) || Object.keys(d).length) DEMO_BY_POLL.set(p.date + "|" + p.pollster,
    { r: w.read, v, d, n, ...(reuse ? { x: "reuse" } : {}), ...(ar.length ? { ar } : {}), ...(tot ? { t: ["alp", "lnp", "grn", "onp", "oth"].map((k) => (tot[k] == null ? null : r1(tot[k]))) } : {}),
      ...(w.onp2025 ? { onp2025: w.onp2025 } : {}),
      /* the house's own crossed cuts (demographics.json `subgroups`), for
         the opened poll's "The vote by subgroup" tables only – never pooled:
         sg.c is one crossing per table, rows [groupA, groupB, shares] in
         the order printed, shares in alp/lnp/grn/onp/oth order */
      ...(Array.isArray(w.subgroups) && w.subgroups.length ? { sg: { src: w.subgroupSource || w.source || null,
        c: w.subgroups.map((x) => ({ by: x.by, t: x.table || null, rows: Object.entries(x.cells).flatMap(([a, inner]) =>
          Object.entries(inner).map(([b, sh]) => [a, b, ["alp", "lnp", "grn", "onp", "oth"].map((q) => (sh[q] != null ? r1(+sh[q]) : null))])) })) } } : {}),
      ...(pp ? { sp: pp.map((q) => ({ x: mx(ymOf(q.date)) + (dayOf(q.date) - 15) / 365, ym: ymOf(q.date), k: rowN(q) / rowN(p), l: fwLabel(q.dateStart, q.date) })) } : {}) });
}
/* Solo single-territory readings for the ACT/NT/Tas group. Displayed on the
   trio's view (open dots, flagged solo) and NEVER pooled, lined or counted
   in any aggregate: a cut of one territory is not the trio's people. Two
   sources, every figure the house's own print in DEMO_KEYS order:
   - the crosstabs' Tas/ACT/NT state cuts (Roy Morgan's Tas-only cut;
     DemosAU (MRP)'s three rows), from the same demographics.json dims the
     common groups are harmonised from;
   - a no-aggregate "(Tas)" state house (today EMRS): the whole poll IS the
     territory, so the row's own primaries are the printed reading – the
     suffix is parsed, so any future "(ACT)"/"(NT)" house flows in the same
     way. */
const SOLO_TERMS = ["Tas", "ACT", "NT"];
export const SOLO_BY_POLL = new Map();
for (const w of (Array.isArray(DEMOGRAPHICS?.waves) ? DEMOGRAPHICS.waves : [])) {
  const st = w.dims && w.dims.state;
  const cuts = st ? SOLO_TERMS.filter((t) => st[t] && Object.keys(st[t]).length) : [];
  if (!cuts.length) continue;
  const p = demoPollOf(w);
  if (!p) continue;
  const list = cuts.map((t) => ({ terr: t, ...Object.fromEntries(DEMO_KEYS.map((k) => [k, st[t][k] == null ? null : +st[t][k]])) }));
  SOLO_BY_POLL.set(p.date + "|" + p.pollster, (SOLO_BY_POLL.get(p.date + "|" + p.pollster) || []).concat(list));
}
for (const p of POLLS) {
  const m = /\((Tas|ACT|NT)\)$/.exec(p.pollster || "");
  if (!m || !noAggPoll(p) || p.alp == null) continue;
  // whole: the whole poll IS the territory – drawn at its raw printed share
  SOLO_BY_POLL.set(p.date + "|" + p.pollster,
    [{ terr: m[1], whole: true, alp: p.alp ?? null, lnp: p.lnp ?? null, onp: p.onp ?? null, grn: p.grn ?? null,
       oth: p.ind != null || p.oth != null ? (p.ind ?? 0) + (p.oth ?? 0) : null }]);
}

/* §7g-income's standardiser: a wave's income dim becomes standardised
   band shares by fitting, per party, a vote-share line over the
   quantile axis through the house's printed brackets (INCOME_GRIDS,
   mapped to quantiles via the census histograms), and reading it at
   INCOME_STD_BANDS' midpoints. The 8acacb93 naive design pooled each
   house's lowest and highest BRACKETS directly – YouGov's ~66% of
   households and DemosAU's ~46% of persons were pooled as if the same
   group of people, and the pooled bias drifted with the window's house
   mix. Here every house's brackets meet on the quantile axis instead,
   and every wave reads at the SAME two bands of the electorate.
   Each wave's dollars deflate to census dollars at the wage level of its
   own fieldwork midpoint (ms). Only INCOME_POOL_BASES houses standardise
   (both bases today): a wave of another basis returns null, so it joins no
   pool, fills no group-view slot and leaves the roster.
   Standard for one wave and group, or null (another basis, no grid variant
   the wave printed at least two cells of, or no census distribution). */
export function incomeStandardise(house, dim, ms) {
  if (!dim || !INCOME_DIST || !INCOME_GRIDS[house] || !INCOME_POOL_BASES.includes(INCOME_GRIDS[house].basis)) return null;
  const variants = incomeQuantiles(house, INCOME_DIST, ms);
  if (!variants) return null;
  /* the era's own layout: the variant the wave printed the most cells
     of – eras never share keys, so the match is unambiguous */
  const fitted = variants
    .map((v) => ({ fit: incomeFit(v.cells, dim), cells: v.cells, present: v.cells.filter((c) => dim[c.key]) }))
    .filter((x) => x.fit)
    .sort((a, b) => b.present.length - a.present.length)[0];
  if (!fitted) return null;
  const shares = {};
  for (const { group, lo, hi } of INCOME_STD_BANDS) {
    const mid = (lo + hi) / 2, sh = {};
    for (const k of DEMO_KEYS) {
      const f = fitted.fit.fits[k], sup = fitted.fit.support[k];
      /* a standard band outside the printed cells' support is never
         extrapolated (a partial YouGov row holding only its top two
         brackets reads nothing at the lower band) */
      if (f && sup && mid >= sup[0] && mid <= sup[1]) sh[k] = f.a + f.b * mid;
    }
    if (Object.keys(sh).length) shares[group] = sh;
  }
  if (!Object.keys(shares).length) return null;
  const inCells = fitted.cells.filter((c) => dim[c.key]);
  return { shares, band: [inCells[0].key, inCells[inCells.length - 1].key] };
}
