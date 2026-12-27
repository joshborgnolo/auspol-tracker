/* group-model.mjs: The vote by group on the model. */
import { voteHistoryStamp } from "../past-undecided.mjs";
import fs from "node:fs";
import path from "node:path";
import { gapMargins, partCorr } from "../newtracker/group-gaps.mjs";
import { fitSpan, gapReading, countReading, nestCats, nestCoords, nestShares, drawMix, makeRng as gsRng } from "../newtracker/group-span.mjs";
import { drawsAt, mean as pmMean, quant as pmQuant, PARTIES as PM_PARTIES, primaryRank } from "../newtracker/primary-model.mjs";
import {
  DEMO_TABS, DEMO_SETS, DEMO_SHARE, ageStandardise, INCOME_GRIDS, INCOME_STD_BANDS, INCOME_POOL_BASES, incomeEdge,
} from "../newtracker/demo-groups.mjs";
import { buildDemographicLossRankings, DEMO_LOSS_RECENT_DATE } from "../newtracker/demographic-loss-rankings.mjs";
import { ROOT, D, JUR, ELECTIONS, reusesWaves, lastOut, mx, dx, ymOf, r1, r2, ELECTION, refNow, MONTHS, fwLabel } from "./polls.mjs";
import { HL_DEFF, rowN, midMs, ddays, SPARSE_K, weightedWithSe, nowcastPts, monthWithSe, pmDay, PRIMM, aggPrimary } from "./averages.mjs";
import { creditHouses } from "./leaders.mjs";
import {
  DEMOGRAPHICS, INCOME_DIST, AGE_DIST, harmonize, demoPollOf, isPooledRelease, pooledParts, DEMO_KEYS, demoNorm, total, demoTotalOf,
  incomeStandardise,
} from "./group-tables.mjs";
import { primaryNow } from "./primary-now.mjs";

/* ---- 7g. the vote by group (age, gender, education, place, home) -------------

  Election marks for the By-state small multiples: each group's 2025 first
  preference result, per panel party in DEMO_KEYS order. From the AEC's
  per-state first-prefs-by-vote-type pages (event 31496,
  HouseStateFirstPrefsByPartyByVoteType-31496-<state>.htm); Coalition rows
  summed (Liberal + The Nationals; + Liberal National Party of Queensland in
  Qld, + Country Liberal in the NT). Non-NSW/Vic/Qld = national less
  NSW+Vic+Qld (the panel's non-eastern-mainland group pools SA/WA/Tas/ACT/NT;
  SA's and WA's marks come from their own state pages); the trio's is the
  TAS, ACT and NT pages vote-summed (763,586 formal votes; One Nation ran no
  ACT lower-house candidates). x is the
  election's mid-month mark, as aggPrimary's election row carries. Nat is
  the national share, so the All-voters line can be led back to its own
  election point in the guide tip (no ring - it draws no panel of its
  own). */
export const DEMO_STATE_ELECTION = {

  /* polling day itself, where the all-voters ring sits: the group lines
     (§7gm) start in the election month, and a dotted lead-in joins them */
  x: JUR ? mx("2025-05") : dx(ELECTION.date),
  groups: {
    "Nat": [34.56, 31.82, 6.4, 12.2, 15.01],
    "NSW": [35.2, 31.53, 6.02, 11.06, 16.19],
    "Vic": [33.95, 32.2, 5.79, 13.59, 14.48],
    "Qld": [30.98, 34.91, 7.84, 11.76, 14.5],
    "SA": [38.31, 28.45, 6.15, 13.42, 13.68],
    "WA": [35.59, 31.55, 7.61, 11.97, 13.28],
    "ACT/NT/Tas": [40.95, 24.52, 3.97, 12.49, 18.07],
    "Non-NSW/Vic/Qld": [37.64, 29.01, 6.34, 12.55, 14.45],
  },
};

/* The same marks for the By-location lines: each classification's 2025
   first-preference result, computed from the AEC's 150 division pages
   (event 31496 HouseDivisionPage-*) summed over the divisions the divisional
   classifications page (HouseDivisionClassifications-31496-NAT) puts in
   each demographic class, party bucketing as the state marks'. Sums and
   bucket shares: .matilda/aec-loc-election.mjs; its national column
   reproduces the early-rounded Nat row [34.56, 31.82, 6.4, 12.2, 15.01]
   within 0.07, so Nat stays that official row for consistency with every
   other election display. Keys are the location set's group labels. */
export const DEMO_LOC_ELECTION = {

  /* polling day itself, where the all-voters ring sits: the group lines
     (§7gm) start in the election month, and a dotted lead-in joins them */
  x: JUR ? mx("2025-05") : dx(ELECTION.date),
  groups: {
    "Nat": [34.56, 31.82, 6.4, 12.2, 15.01],
    "Inner metro": [38.35, 27.98, 3.49, 16.5, 13.68],
    "Outer metro": [39.28, 30.21, 6.18, 11.87, 12.45],
    "Provincial": [35.2, 32.6, 8.01, 11.22, 12.97],
    "Rural": [24.41, 37.68, 8.94, 8.41, 20.56],
  },
};

/* The Australian Election Study 2025 (ANU/Griffith; post-election
   self-completion survey, 2,070 respondents, GREG-weighted to the
   electorate): each group's House first preference at the 3 May 2025
   election, computed from the AES's own respondent file (ADA 100279,
   general release) by .build/extract-aes-2025.py into
   data/aes-2025-groups.json – weighted, out of formal first preferences,
   One Nation coded apart. The respondent file is the ADA's and is not
   committed; its header has the coding. Shares computed this way sit within
   about 1 point of the AES report's printed gender figures (Women
   36/28/17, report 36/28/18) and 0.5–2.5 points of a few of its generation
   figures (Millennials Labor 34.9, report 37) – the report's own vote
   variable and adjustment aren't published with the general file.
   Charts with a group the AES measures the same way get it: gender, age,
   generation, education, housing, work status. State and location keep the
   AEC's counted result instead.

   Election-time marks, as the By-state and By-location election rings are
   (user ruling 2026-11-02: plotted like a poll, kept out of the pools).
   Each point is placed as a poll dot is: the group's gap from the AES's own
   all-respondents figure, added to the 2025 result (DEMO_STATE_ELECTION's
   Nat row), so the survey's own lean drops out and the diamond sits on the
   lines' scale; the tip quotes the AES's share and the respondents behind
   it. Never in a pooled figure, a monthly line or §7gb's trend test: one
   recalled-vote survey at the head of a series would steer the slope tests
   by its method, not by any change. */
export const DEMO_AES = (() => {
  if (JUR) return null;
  let src;
  try { src = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "aes-2025-groups.json"), "utf8")); }
  catch { return null; }
  const nat = DEMO_STATE_ELECTION.groups.Nat;
  const elec = Object.fromEntries(DEMO_KEYS.map((k, i) => [k, nat[i]]));
  const all = src.all;
  const sets = {};
  for (const [id, groups] of Object.entries(src.sets)) {
    sets[id] = { groups: Object.fromEntries(Object.entries(groups).map(([g, v]) => [g, {
      n: v.n,
      /* per party: [the AES's share, plotted y = the result + the gap from
         the AES's own figure, that gap's 95% margin (the extractor's
         gap_ci: GREG weights' effective n, group and rest independent)] -
         the margin is the baseline's own error wherever a figure is read
         "since the election" off it (rdPrimary's stat rows and faller,
         §7gb's election test) */
      ...Object.fromEntries(DEMO_KEYS.map((k) => [k, [v[k], r1(Math.max(0, elec[k] + (v[k] - all[k]))), v.ci ? v.ci[k] : null]])),
    }])) };
  }
  // all: the AES's own all-respondents shares, each group's gap measured from them
  // (DEMO_RESOLVE_BETA, below, is the same-house check §7gb's election test reads)
  return { x: DEMO_STATE_ELECTION.x, respondents: src.respondents, src: src.source, elec,
           all: Object.fromEntries(DEMO_KEYS.map((k) => [k, all[k]])), sets };
})();
/* Resolve's same-house differential swings since the election, from the
   seat model's vote layer (data/seat-vote-layer.json β: each age and gender
   cell's movement less the national, Resolve's recent waves against its
   2025-05-03 election-day wave, self-centred; party keys alp/lnp/on/grn/oth).
   The check §7gb's election test runs a claim against; null where the file
   is absent (a clone without the model's outputs builds the test without
   the check). */
export const DEMO_RESOLVE_BETA = (() => {
  if (JUR) return null;
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, "data", "seat-vote-layer.json"), "utf8")).beta.dims; }
  catch { return null; }
})();
/* The polls at the election (user call 2026-11-03, after
   .build/analysis/group-poll-error-2025): each group's figure in the six
   weeks before the 3 May 2025 election, from the houses' own published
   tables (data/demographics-2025-election.json, written by
   .build/extract-demographics-2025-election.mjs from BludgerTrack's record
   of every release's crosstabs). It is built exactly as each group's
   current figure is:
   - every poll's gap from its own all-voters figure, pooled over the
     six-week window with the same recency and sample weights;
   - a house's repeat waves as sqrt(m), a pooled release read as its own
     waves;
   - but the window ends on election day, anchored on the 2025 result.
   "Since the election" is measured from this wherever a house cut the
   group before the election (gender, age, education, housing, work status,
   language at home), so both ends are the same instruments and a
   difference is movement. The AES (DEMO_AES) stays on the charts as its
   own reading. Before the election it differed from these polls by more
   than both margins on several gaps (Labor's and the Greens' gender gaps,
   the Coalition among the young and the retired), and the polls' readings
   held all term, so measured against the AES, part of the "change" was
   the two instruments. Generations keep the AES baseline: no house cut
   them before the election.
   A table that never printed One Nation (RedBridge's crosstabs) keeps it
   and others null, and its printed shares, already decided voters'
   percentages, are taken as printed rather than rescaled over three
   parties. Null on /vic/ and where the file is absent. */
/* ---- 7gm. the vote-by-group model (federal; group-span.mjs fitSpan) --------
   Each group's gap from all voters – the group's shares against the same
   poll's all-voters shares, on nested log-ratios, so the poll's lean on the
   level cancels as it always has – is ONE slow random walk from the group's
   first reading (the Australian Election Study 1987, the count 1993 for the
   states, 1996 for the AEC seat types) to today, so it has one value on each
   polling day, read from both sides of it. Each pollster has its own
   reading of the gap (a house that finds young voters greener than the
   others do), fixed while it keeps publishing the cut and shrunk to the
   average house's; the AES is one more house. Where the count cuts the
   group (each state's and each AEC seat type's result against the nation's)
   the gap is the counted one on polling day, and the polls' shared offset
   from the count is a walk of its own: measured at each election, carried
   into the term, drifting until the next count. The settings are shared by
   a set's groups and integrated over a grid.
   A group's figures are the all-voters figures moved by its gap, draw by
   draw: this term's from the national model (§2m), each past term's from
   its line as the vote charts draw it (§8v, through the counts), so a
   group's line meets the next term's on polling day and, where the count
   cuts the group, passes through the count. The readings: every crosstab
   of the past terms (data/group-history-waves.json, 2006–25, which holds
   the tables of the six weeks before the 2025 election too), this term's
   (§7g's: harmonize, pooled releases as their parts, models reusing waves
   left out), the AES at every election (data/aes-groups-history.json;
   2025 from its respondent file, data/aes-2025-groups.json) and the counts
   (data/group-counts.json from the AEC results in map/data; 2025 as the
   charts' own rings). */
const GROUP_INSTR = 1.5;
const GROUP_HOUSE = { "Resolve Strategic": "Resolve" };
export const GROUP_SPAN = JUR || !PRIMM || !DEMOGRAPHICS || !Array.isArray(DEMOGRAPHICS.waves) ? null : (() => {
  const tStart = Date.now();
  const rdJ = (f) => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, "data", f), "utf8")); } catch { return null; } };
  const GHW = rdJ("group-history-waves.json"), AESH = rdJ("aes-groups-history.json"), AES25 = rdJ("aes-2025-groups.json"), CNT = rdJ("group-counts.json");
  const VHM = rdJ("vote-history-model.json");
  const vhmInput = (() => { try { return voteHistoryStamp(D, ROOT); } catch { return null; } })();
  const vhmOK = !!(VHM && VHM.input === vhmInput && VHM.terms.some((t) => t.nest));
  if (!vhmOK) console.warn("group model: data/vote-history-model.json is stale or lacks the nested moments (run node .build/build-vote-history.mjs) – no past terms by group");
  const t0E = pmDay(ELECTION.date);
  const raw = [];
  /* each past crosstab's own reading of each group, for the dots under the
     past terms' lines: the group's share less that poll's own all-voters
     share, in points, per party (DEMO_KEYS order), with the printed share
     beside it for the tip. The chart lifts the offset onto the term's
     all-voters line at the poll's month, as this term's dots are lifted. */
  const dotRaw = [];
  const dayMid = (q) => Math.round((pmDay(q.dateStart || q.date) + pmDay(q.date)) / 2);
  const read = (src, set, group, house, g, t, reads) => {
    const from = raw.length;
    for (const r of reads) {
      const q = gapReading({ g, t, n: r.n * DEMO_SHARE[group], s: DEMO_SHARE[group] });
      if (q) raw.push({ src, set, group, house: GROUP_HOUSE[house] || house, day: r.day, ...q });
    }
    return raw.length > from;   // whether the model took anything from it
  };
  const harmSets = (w, norm) => {
    const h = harmonize(w), out = [];
    for (const set of DEMO_SETS) for (const group of set.groups) { const g = h[set.id] && h[set.id][group] && norm(h[set.id][group]); if (g) out.push([set.id, group, g]); }
    return out;
  };
  const normE = (o) => (o && DEMO_KEYS.every((k) => o[k] != null) ? demoNorm(o) : o && o.alp != null ? demoNorm(o) : null);
  /* the past terms' crosstabs (to the 2025 election) */
  if (GHW) for (const [waveId, w] of GHW.waves.entries()) {
    if (!w.dims || !w.date || w.date >= ELECTION.date) continue;
    const tot = normE(w.total);
    if (!tot) continue;
    const reads = (w.parts && w.parts.length ? w.parts : [w]).map((q) => ({ day: dayMid(q.dateStart ? q : { date: q.date, dateStart: w.dateStart }), n: rowN({ sample: q.sample || w.sample }) / HL_DEFF }));
    const wParts = w.parts && w.parts.length ? w.parts : [w];
    for (const [setId, group, g] of harmSets(w, normE)) {
      read("poll", setId, group, w.pollster, g, tot, reads);
      for (const q of wParts) {
        const end = q.date || w.date;
        if (!end) continue;
        dotRaw.push({ set: setId, group, house: GROUP_HOUSE[w.pollster] || w.pollster, end, start: q.dateStart || w.dateStart || null,
          sample: q.sample || w.sample || null, pooled: !!(w.parts && w.parts.length), waveId, source: q.source || w.source || null, parties: DEMO_KEYS,
          ...(q !== w && w.dateStart ? { release: [w.dateStart, w.date] } : {}),   // one part of a release that ran this long
          off: DEMO_KEYS.map((k) => (g[k] != null && tot[k] != null ? r1(g[k] - tot[k]) : null)), pr: DEMO_KEYS.map((k) => (g[k] != null ? r1(g[k]) : null)) });
      }
    }
  }
  /* this term's (§7g's reading). `last`: for each group, the release that came
     out last among those read here, which the primaries page names */
  const last = new Map();
  for (const w of DEMOGRAPHICS.waves) {
    const p = demoPollOf(w), tot = demoTotalOf(w, p);
    if (!tot || (p && reusesWaves(p))) continue;
    const parts = isPooledRelease(w) ? pooledParts(p) : null;
    if (isPooledRelease(w) && !parts) continue;
    const r0 = p || w, n = rowN(p || { sample: w.sample });
    const reads = (parts || [r0]).map((q) => ({ day: dayMid(q), n: (parts ? rowN(q) : n) / HL_DEFF }));
    const feed = (setId, group, g) => {
      const k = setId + "|" + group;
      if (read("poll", setId, group, w.pollster, g, tot, reads) && p) last.set(k, lastOut([last.get(k), p].filter(Boolean)));
    };
    for (const [setId, group, g] of harmSets(w, demoNorm)) feed(setId, group, g);
    const inc = incomeStandardise(w.pollster, w.dims && w.dims.income, midMs(r0));
    if (inc) for (const b of INCOME_STD_BANDS) { const g = inc.shares[b.group] && demoNorm(inc.shares[b.group]); if (g) feed("income", b.group, g); }
  }
  /* the AES at every election: each group against the AES's own total, on
     polling day (weighted samples: design effect ~1.5, else 1.2) */
  const aesYears = [];
  for (const [yr, A] of Object.entries((AESH && AESH.elections) || {})) {
    const useA = yr === "2025" && AES25 && AES25.all ? { ...AES25, weighted: true, date: ELECTION.date } : A;
    if (!useA || !useA.all || !useA.date) continue;
    const tot = useA.all, d = pmDay(useA.date);
    aesYears.push(yr);
    for (const set of DEMO_SETS) for (const group of set.groups) {
      const c = useA.sets && useA.sets[set.id] && useA.sets[set.id][group];
      if (!c || !(c.n >= 30)) continue;
      read("aes", set.id, group, "AES", c, tot, [{ day: d, n: c.n / (useA.weighted ? 1.5 : 1.2) / DEMO_SHARE[group] }]);
    }
  }
  /* the counts: each state's and AEC seat type's result against the
     nation's, on polling day; 2025 as the charts' rings (DEMO_*_ELECTION) */
  const asObj = (arr) => Object.fromEntries(DEMO_KEYS.map((k, i) => [k, arr[i]]));
  const counted = new Map();          // "set|group" → Map(election day → the group's counted shares)
  const addCount = (setId, group, day, g, t) => {
    const q = countReading(g, t);
    raw.push({ src: "count", set: setId, group, house: "Count", day, ...q });
    const k = setId + "|" + group; (counted.get(k) || counted.set(k, new Map()).get(k)).set(day, { g, t });
  };
  for (const [yr, E] of Object.entries((CNT && CNT.elections) || {})) {
    if (yr >= ELECTION.date.slice(0, 4)) continue;
    const d = pmDay(E.date), nat = asObj(E.Nat.pct);
    for (const setId of ["state", "location"]) for (const [group, c] of Object.entries(E[setId] || {})) addCount(setId, group, d, asObj(c.pct), nat);
  }
  for (const [Eg, setId] of [[DEMO_STATE_ELECTION, "state"], [DEMO_LOC_ELECTION, "location"]]) for (const [group, arr] of Object.entries(Eg.groups)) {
    if (group === "Nat" || !DEMO_SETS.some((st) => st.id === setId && st.groups.includes(group))) continue;
    addCount(setId, group, t0E, asObj(arr), asObj(Eg.groups.Nat));
  }
  /* the days asked for: this term's months (from the election month's
     middle) and today, and every past term's months and polling days */
  const { t1, months: monthsP, emDay } = PRIMM, P = PM_PARTIES.length;
  const emYm = ELECTION.date.slice(0, 7);
  const months = [{ ym: emYm, day: emDay }, ...monthsP.filter((m) => m.ym !== emYm)];
  const vhTerms = vhmOK ? VHM.terms.filter((t) => t.nest && t.days && t.days[1] <= t0E) : [];
  const lossDay = pmDay(DEMO_LOSS_RECENT_DATE), hasLossDay = lossDay > t0E && lossDay <= t1;
  const days = [...new Set([...months.map((m) => m.day), t1, t0E, ...(hasLossDay ? [lossDay] : []), ...vhTerms.flatMap((t) => [...t.days, ...t.nest.map((r) => r[0])])])].sort((a, b) => a - b);
  /* this term's national draws on the nested scale */
  const natNest = new Map([...months.map((m) => m.day), t1].map((d) => {
    const sh = PRIMM.fit.shares(d), n = sh.length / P;
    return [d, Array.from({ length: n }, (_, i) => nestCoords(Array.from(sh.subarray(i * P, i * P + P))))];
  }));
  /* Extra draws use the fit's auxiliary path: adding an ordinary fit day
     would consume random numbers and move all of the published estimates. */
  const recentNatNest = !hasLossDay ? null : (() => {
    const sh = drawsAt(PRIMM.fit, [lossDay]).get(lossDay), n = sh.length / P;
    return Array.from({ length: n }, (_, i) => nestCoords(Array.from(sh.subarray(i * P, i * P + P))));
  })();
  const resNest = nestCoords(nestCats(asObj(DEMO_STATE_ELECTION.groups.Nat), 4));
  const resSh = nestShares(resNest, 4);
  const lvlOf = (lanes) => 2 + (lanes.includes("grn") ? 1 : 0) + (lanes.includes("onp") ? 1 : 0);
  const keyIdx = (lanes) => { const L = lanes.filter((k) => k !== "tpp"); return DEMO_KEYS.map((k) => L.indexOf(k)); };
  /* a column's mean and 95% half-width, sorted once */
  const mci = (c) => { const s = Float64Array.from(c).sort(), q = (p) => { const i = (s.length - 1) * p, lo = Math.floor(i); return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo); }; return { v: pmMean(c), ci: (q(0.975) - q(0.025)) / 2 }; };
  const sumCols = (cols) => cols.map((c) => (c ? mci(c) : null));
  /* ranks use the same paired shares as the group's estimates, not its
     marginal intervals independently combined; a tied group's leader is
     marked as tied too, exactly as the national primary ranking does. */
  const rankShares = (cols) => primaryRank(cols.map(pmMean), (a, b) => {
    let ahead = 0;
    for (let i = 0; i < cols[a].length; i++) if (cols[a][i] > cols[b][i]) ahead++;
    return r2(ahead / cols[a].length);
  });
  const NG = 600;
  const cur = new Map(), hist = new Map(), settings = {}, predErr = [], gapSets = {};
  for (const setId of [...new Set(raw.map((r) => r.set))]) {
    const useMu = setId === "state" || setId === "location";
    const fit = fitSpan(raw.filter((r) => r.set === setId), { days, pair: [t0E, t1], useMu, predFrom: t0E });
    settings[setId] = fit.settings[0];
    /* the margin on the gap between each two groups, today and by month
       (group-gaps.mjs; the pooled smaller states overlap the rest, so pair with none): [month, …points in DEMO_KEYS order], the last row today's */
    const inSet = [...fit.groups.keys()].filter((g) => g !== "Non-NSW/Vic/Qld"), pairs = gapSets[setId] = {};
    for (const [x, a] of inSet.entries()) for (const b of inSet.slice(x + 1)) {
      const on = (d) => { const A = fit.groups.get(a).at.get(d), B = fit.groups.get(b).at.get(d); return A && B ? gapMargins(A, B, natNest.get(d), partCorr(DEMO_SHARE[a], DEMO_SHARE[b]), { seed: d * 31 + x * 7919 + inSet.indexOf(b) * 104729 }) : null; };
      const row = (ym, m) => [ym, ...DEMO_KEYS.map((k) => r2(m[PM_PARTIES.indexOf(k)]))];
      const now = on(t1);
      if (now) pairs[a + "|" + b] = [...months.map((m) => [m.ym, on(m.day)]).filter(([, m]) => m).map(([ym, m]) => row(ym, m)), row("now", now)];
    }
    for (const [group, g] of fit.groups) {
      for (const e of g.pred) predErr.push(...e);
      const rng = gsRng(20261125 + group.length * 7919 + setId.length);
      /* one set of gap draws per day and count, all four coordinates (a term
         drawing fewer parties apart reads the first of them), so the two
         terms meeting on a polling day read the very same draws there */
      const gdCache = new Map();
      const gapDraws = (d, n) => {
        const k = d + "|" + n;
        if (!gdCache.has(k)) { const mix = g.at.get(d); gdCache.set(k, mix ? drawMix(mix, n, gsRng(d * 31 + group.length * 7919 + setId.length), 4) : null); }
        return gdCache.get(k);
      };
      /* this term: the national model's draws moved by the gap's */
      const sumAt = (d, natFn, n) => {
        const gd = gapDraws(d, n);
        if (!gd) return null;
        const cols = PM_PARTIES.map(() => new Float64Array(gd.length));
        for (let i = 0; i < gd.length; i++) { const base = natFn(i), sh = nestShares(base.map((v, k) => v + gd[i][k]), 4); for (let q = 0; q < P; q++) cols[q][i] = 100 * sh[q]; }
        return { ...Object.fromEntries(PM_PARTIES.map((k, q) => [k, mci(cols[q])])), rank: rankShares(cols) };
      };
      const firstTerm = Math.max(g.first, emDay);
      const nN = natNest.get(t1).length;
      const since = (() => {
        const pd = g.pair.length ? drawMix(g.pair, nN, rng, 8) : null;
        if (!pd) return null;
        const nd = natNest.get(t1), n = pd.length;
        const cols = PM_PARTIES.map(() => ({ gap: new Float64Array(n), lr: new Float64Array(n), g0: 0, g1: 0, a1: 0 }));
        for (let i = 0; i < n; i++) {
          const g0 = nestShares(resNest.map((v, k) => v + pd[i][k]), 4), g1 = nestShares(nd[i].map((v, k) => v + pd[i][4 + k]), 4), a1 = nestShares(nd[i], 4);
          for (let q = 0; q < P; q++) {
            const c = cols[q];
            c.gap[i] = 100 * ((g1[q] - a1[q]) - (g0[q] - resSh[q]));
            c.lr[i] = Math.log(g1[q] / a1[q]) - Math.log(g0[q] / resSh[q]);
            c.g0 += 100 * g0[q] / n; c.g1 += 100 * g1[q] / n; c.a1 += 100 * a1[q] / n;
          }
        }
        const sm = (a) => { const m = pmMean(a), lo = pmQuant(a, 0.025), hi = pmQuant(a, 0.975), sd = (hi - lo) / 3.92; return { v: m, lo, hi, z: sd > 0 ? m / sd : 0 }; };
        return Object.fromEntries(PM_PARTIES.map((k, q) => [k, { gap: sm(cols[q].gap), lr: sm(cols[q].lr), g0: cols[q].g0, g1: cols[q].g1, a0: 100 * resSh[q], a1: cols[q].a1 }]));
      })();
      /* where the count cuts the group, the polls' shared offset from it
         (μ), month by month, in points per party: what a poll's own reading
         of the group is moved by to sit on the line's footing (the dots) */
      const muOff = useMu ? months.filter((m) => m.day >= firstTerm - 15).map((m) => {
        const mix = g.at.get(m.day);
        if (!mix || !mix[0].mu) return null;
        const nd = natNest.get(m.day), nb = [0, 1, 2, 3].map((k) => nd.reduce((a, e) => a + e[k], 0) / nd.length);
        const gb = [0, 1, 2, 3].map((k) => mix.reduce((a, c) => a + c.w * c.m[k], 0)), mb = [0, 1, 2, 3].map((k) => mix.reduce((a, c) => a + c.w * c.mu[k], 0));
        const s0 = nestShares(nb.map((v, k) => v + gb[k]), 4), s1 = nestShares(nb.map((v, k) => v + gb[k] + mb[k]), 4);
        return [m.ym, ...DEMO_KEYS.map((k) => { const q = PM_PARTIES.indexOf(k); return r2(100 * (s1[q] - s0[q])); })];
      }).filter(Boolean) : null;
      cur.set(setId + "|" + group, {
        since, muOff,
        now: sumAt(t1, (i) => natNest.get(t1)[i], nN),
        recent: recentNatNest ? sumAt(lossDay, (i) => recentNatNest[i], recentNatNest.length) : null,
        election: g.first <= t0E ? sumAt(t0E, () => resNest, nN) : null,
        monthly: months.filter((m) => m.day >= firstTerm - 15).map((m) => ({ ym: m.ym, s: sumAt(m.day, (i) => natNest.get(m.day)[i], nN) })).filter((m) => m.s),
        sources: g.sources, houses: g.houses, beta: g.beta,
      });
      /* the past terms: each month's all-voters line (§8v's, drawn through
         the counts) moved by the gap, and both polling days on the counts */
      const cset = counted.get(setId + "|" + group) || new Map();
      /* a counted end whose term folds the Greens or One Nation into others
         (as the all-voters history does where its count lists the party):
         the folded party's own count, for the ring's centre dot */
      const incAt = (d, yr, lanes) => {
        const g0 = cset.has(d) ? cset.get(d).g : null, E = ELECTIONS["e" + yr];
        if (!g0 || !E) return null;
        const ks = ["grn", "onp"].filter((k) => !lanes.includes(k) && E[k] > 0 && g0[k] != null);
        return ks.length ? Object.fromEntries(ks.map((k) => [k, r1(g0[k])])) : null;
      };
      const terms = [];
      for (const t of vhTerms) {
        if (g.first > t.days[1]) continue;
        const lanes = t.lanes.filter((k) => k !== "tpp"), lev = lvlOf(lanes), ki = keyIdx(t.lanes);
        const row = (draws) => { const s = sumCols(lanes.map((_, q) => Float64Array.from(draws.map((sh) => 100 * sh[q])))); return [...ki.map((i) => (i < 0 ? null : r1(s[i].v))), ...ki.map((i) => (i < 0 ? null : r1(s[i].ci)))]; };
        const curEl = cur.get(setId + "|" + group).election;
        const end = (d, cnt) => {
          if (d < g.first) return null;
          /* the 2025 election: this term's polling-day estimate itself, so the
             two terms meet on one figure */
          if (d === t0E && lev === 4 && curEl) return [...DEMO_KEYS.map((k) => r1(curEl[k].v)), ...DEMO_KEYS.map((k) => r1(curEl[k].ci))];
          /* a counted polling day: the count itself, as the all-voters line
             ends on its own – the vote charts' count moved by the group's
             counted gap (like with like: the AEC's group against the AEC's
             nation), the band shut */
          if (cset.has(d)) {
            const { g: gc, t: tc } = cset.get(d);
            const fold = (o) => ({ alp: o.alp, lnp: o.lnp, grn: lanes.includes("grn") ? o.grn : null, onp: lanes.includes("onp") ? o.onp : null,
              oth: (o.oth || 0) + (lanes.includes("onp") ? 0 : o.onp || 0) + (lanes.includes("grn") ? 0 : o.grn || 0) });
            const nat = nestCoords(nestCats(Object.fromEntries(lanes.map((k) => [k, cnt[k]])), lev, 0.005));
            const zg = nestCoords(nestCats(fold(gc), lev, 0.05)), zt = nestCoords(nestCats(fold(tc), lev, 0.05));
            const sh = nestShares(nat.map((v, k) => v + zg[k] - zt[k]), lev);
            return [...ki.map((i) => (i < 0 ? null : r1(100 * sh[i]))), ...ki.map((i) => (i < 0 ? null : 0))];
          }
          const nat = nestCoords(nestCats(Object.fromEntries(lanes.map((k) => [k, cnt[k]])), lev, 0.005));
          const gd = gapDraws(d, NG);
          return gd ? row(gd.map((e) => nestShares(nat.map((v, k) => v + e[k]), lev))) : null;
        };
        const ms = [];
        t.nest.forEach((r, j) => {
          const d = r[0];
          if (d < g.first - 15) return;
          const m = r.slice(1, 1 + lev), C = new Float64Array(lev * lev);
          let u = 1 + lev;
          for (let a = 0; a < lev; a++) for (let b = a; b < lev; b++) { C[a * lev + b] = r[u]; C[b * lev + a] = r[u]; u++; }
          const gd = gapDraws(d, NG);
          if (!gd) return;
          const nd = drawMix([{ w: 1, m: Float64Array.from(m), C }], NG, rng, lev);
          ms.push([+t.series.alp[j][0].toFixed(3), ...row(gd.map((e, i) => nestShares(nd[i].map((v, k) => v + e[k]), lev)))]);
        });
        const open = end(t.days[0], t.open), close = end(t.days[1], t.close);
        if (ms.length + (open ? 1 : 0) + (close ? 1 : 0) < 2) continue;
        const inc = [incAt(t.days[0], t.year, lanes), incAt(t.days[1], t.src, lanes)];
        terms.push({ year: t.year, open, close, counted: [cset.has(t.days[0]), cset.has(t.days[1])], months: ms, ...(inc[0] || inc[1] ? { inc } : {}) });
      }
      if (terms.length) hist.set(setId + "|" + group, { terms, houses: g.houses, n: g.n });
    }
  }
  /* the one-step test (Info's "How it's built"): this term's polls, each
     predicted from the readings before it */
  const predMae = predErr.length ? predErr.reduce((a, b) => a + b, 0) / predErr.length : null;
  console.log(`group model one-step test: this term's polls' group figures missed by ${predMae == null ? "–" : predMae.toFixed(2)} points on average (${predErr.length} party figures)`);
  console.log(`group model: ${raw.length} readings (${raw.filter((r) => r.src === "aes").length} AES, ${raw.filter((r) => r.src === "count").length} counts), ${cur.size} groups, past terms for ${hist.size} in ${((Date.now() - tStart) / 1000).toFixed(1)}s | settings ${JSON.stringify(settings)}`);
  if (process.env.GS_DUMP) fs.writeFileSync(process.env.GS_DUMP, JSON.stringify({ cur: Object.fromEntries(cur), hist: Object.fromEntries(hist) }));
  const nationalMeans = (nd) => {
    const means = PM_PARTIES.map(() => 0);
    for (const z of nd) { const sh = nestShares(Array.from(z), 4); for (let q = 0; q < P; q++) means[q] += 100 * sh[q] / nd.length; }
    return Object.fromEntries(PM_PARTIES.map((k, q) => [k, means[q]]));
  };
  const lossNational = {
    recent: recentNatNest ? nationalMeans(recentNatNest) : null,
    term: Object.fromEntries(PM_PARTIES.map((k, q) => [k, 100 * resSh[q]])),
    current: nationalMeans(natNest.get(t1)),
  };
  return { gapSets, cur, hist, last, vhTerms, aesYears, dotRaw, lossNational };
})();
export const DEMOGRAPHIC_LOSS_RANKINGS = GROUP_SPAN ? buildDemographicLossRankings({
  cur: GROUP_SPAN.cur, sets: DEMO_SETS,
  asOf: new Date(PRIMM.t1 * 864e5).toISOString().slice(0, 10), termDate: ELECTION.date,
  nationalRecent: GROUP_SPAN.lossNational.recent,
  nationalTerm: GROUP_SPAN.lossNational.term,
  nationalCurrent: GROUP_SPAN.lossNational.current,
}) : null;
export const GROUPM = GROUP_SPAN ? GROUP_SPAN.cur : null;
/* the past terms by group (§7gm), shipped as build.mjs's lazily fetched
   group-history file: per term its polling days and lanes, and per group
   each month's [x, Labor, Coalition, One Nation, Greens, others, then each
   one's 95% half-width] (null where the term folds the party into
   others), its two polling days the same way, and which of them the count
   cut (the line passes through a count there; elsewhere the polling-day
   figure is the model's estimate) */
export const GROUP_HIST = GROUP_SPAN && GROUP_SPAN.hist.size ? (() => {
  const terms = GROUP_SPAN.vhTerms.map((t) => {
    const sets = {};
    const from = new Date(t.days[0] * 864e5).toISOString().slice(0, 10), to = new Date(t.days[1] * 864e5).toISOString().slice(0, 10);
    for (const [key, h] of GROUP_SPAN.hist) {
      const T = h.terms.find((q) => q.year === t.year);
      if (!T) continue;
      const [setId, group] = key.split("|");
      /* the term's crosstabs: [end, start, house, sample, pooled, then the
         five parties' offsets from the poll's all-voters share and printed
         shares], dated inside the term. An optional trailing identity/source
         preserves the exact table without becoming another party field. */
      const dots = GROUP_SPAN.dotRaw.filter((r) => r.set === setId && r.group === group && r.end > from && r.end <= to)
        .sort((p, q) => (p.end < q.end ? -1 : p.end > q.end ? 1 : 0))
        .map((r) => [r.end, r.start && r.start !== r.end ? r.start : null, r.house, r.sample, r.pooled ? 1 : 0, ...r.off, ...r.pr,
          ...(r.waveId != null ? [{ id: r.waveId, ...(r.source ? { source: r.source } : {}), ...(r.release ? { release: r.release } : {}), parties: r.parties }] : [])]);
      (sets[setId] ||= {})[group] = { open: T.open, close: T.close, counted: T.counted, months: T.months, ...(T.inc ? { inc: T.inc } : {}), ...(dots.length ? { dots } : {}) };
    }
    return { year: t.year, src: t.src, from, to,
             a: t.a, b: t.b, lanes: t.lanes.filter((k) => k !== "tpp"), sets };
  }).filter((t) => Object.keys(t.sets).length);
  return { _about: "Generated by gen-data §7gm (group-span.mjs) – each past term's primary vote by group: the vote charts' all-voters line (§8v) moved by the group's modelled gap from all voters; rows [x, alp, lnp, onp, grn, oth, then each one's 95% half-width].", aes: GROUP_SPAN.aesYears, terms };
})() : null;
export const DEMO_ELECTION = (() => {
  if (JUR) return null;
  let src;
  try { src = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "demographics-2025-election.json"), "utf8")); }
  catch { return null; }
  const nat = DEMO_STATE_ELECTION.groups.Nat;
  const ELEC = Object.fromEntries(DEMO_KEYS.map((k, i) => [k, nat[i]]));
  const ELEC_T = total(ELEC);
  const ref = Date.parse(src.election + "T00:00:00Z");
  const norm = (s) => (s && DEMO_KEYS.every((k) => s[k] != null) ? demoNorm(s) : s);
  const rows = {};
  for (const w of src.waves) {
    const tot = norm(w.total);
    if (!tot) continue;
    // a pooled release reads as its own waves, each at its own dates and sample
    const reads = (w.parts || [w]).map((q) => ({ mid: midMs(q), n: rowN(q) }));
    const h = harmonize(w);
    for (const set of DEMO_SETS) for (const group of set.groups) {
      const g = h[set.id] && h[set.id][group] && norm(h[set.id][group]);
      if (!g) continue;
      for (const { mid, n } of reads) for (const k of DEMO_KEYS) {
        if (g[k] == null || tot[k] == null) continue;
        (rows[set.id + "|" + group + "|" + k] ||= []).push({ mid, x: ELEC[k] + (g[k] - tot[k]), n: n * DEMO_SHARE[group], firm: w.pollster, rel: w.date });
      }
    }
  }
  const inW = (r) => { const d = ddays(ref, r.mid); return d >= 0 && d <= SPARSE_K.window; };
  const sets = {};
  for (const set of DEMO_SETS) for (const group of set.groups) {
    const key = (k) => set.id + "|" + group + "|" + k;
    const est = Object.fromEntries(DEMO_KEYS.map((k) => [k, weightedWithSe(nowcastPts(rows[key(k)] || [], null, ref, SPARSE_K))]));
    if (DEMO_KEYS.some((k) => !est[k])) continue;
    const raw = Object.fromEntries(DEMO_KEYS.map((k) => [k, Math.max(0, est[k].v)]));
    const t = DEMO_KEYS.reduce((a, k) => a + raw[k], 0);
    // polls, not rows: a pooled release's waves count once
    const inRows = (rows[key("alp")] || []).filter(inW);
    /* federal: the group model's figure on election day (the count moved by
       the group's gap then), its 95% interval as the margin */
    const gm = GROUPM && GROUPM.get(set.id + "|" + group), ge = gm && gm.election;
    (sets[set.id] ||= { groups: {} }).groups[group] = {
      n: new Set(inRows.map((r) => r.firm + "|" + r.rel)).size,
      houses: [...new Set(inRows.map((r) => r.firm))],

      /* per party: [the group's figure on the result's scale (the 2025
         result plus the pooled gap: where the chart marks it), its 95%
         margin] - the gap itself is the first less elec */
      ...Object.fromEntries(DEMO_KEYS.map((k) => [k, [r1(ELEC_T * raw[k] / t), r1(1.96 * est[k].se)]])),
      ...(ge ? Object.fromEntries(DEMO_KEYS.map((k) => [k, [r1(ELEC_T * ge[k].v / 100), r1(ge[k].ci)]])) : {}),
      ...(ge ? { model: true } : {}),
    };
  }
  if (!Object.keys(sets).length) return null;
  return { x: DEMO_STATE_ELECTION.x, window: SPARSE_K.label, src: src.source, elec: ELEC, sets, ...(GROUPM ? { model: true } : {}) };
})();
/* How each group voted at the 2025 election: ONE estimate from the two
   election-time readings (user call 2026-11-10: "proceed as you recommend").
   No ballot records a voter's age or sex, so the polls before the election
   (DEMO_ELECTION) and the Australian Election Study after it (DEMO_AES) are
   each an instrument, and neither is the truth. Where the count does settle
   it - each state's and each AEC region class's gap from the nation, 37
   cells - the two missed by about the same amount beyond their sampling
   error (polls 1.7 points a cell, the AES 1.6), their misses were unrelated
   (r +0.08), and a weighted mean beat either alone (typical miss 1.7 points,
   against the polls' 2.3 and the AES's 3.1). On the demographic cells the
   two disagree beyond sampling by the same 2.2 points as on the counted
   cells. At 2013-2022 (76 state cells, backtest-2013-22.py) the mean again
   beat both: 2.0 points against the polls' 2.5 and the AES's 2.8.
   (.build/analysis/group-poll-error-2025/combine-test.py and README s6.)
   So each cell is the 2025 result plus a weighted mean of the two GAPS from
   all voters - a gap, because each source's own miss on the level cancels
   in it and the count supplies the level exactly:
   - each source's weight is 1 / (its sampling variance + DEMO_INSTR²), the
     instrument error counted once for each, which leaves the polls about
     60-65% and the AES 35-40%;
   - a group only one source cut (the generations: AES; language at home:
     polls) keeps that source, its margin widened by the same DEMO_INSTR;
   - an AES cell resting on fewer than DEMO_VOTE_MIN respondents for the
     party (One Nation in most groups: 38 in the whole file) sits out where
     the polls cut the group - its binomial margin at a share near zero is
     too narrow to weigh by.
   A group is then taken to the result's total, as DEMO_ELECTION's is.
   This is the mark the charts draw at the election. It is NOT what "since
   the election" is measured from: that stays the polls' own reading
   (DEMO_ELECTION; the AES for generations), the same instruments at both
   ends - measured from this, about 40% of the two instruments' difference
   would read as change. Per party: [the estimate, its 95% margin, the
   polls' figure or null, the AES's or null - both on the result's scale]. */
const DEMO_INSTR = GROUP_INSTR;
const DEMO_VOTE_MIN = 10;
export const DEMO_VOTE = (() => {
  if (!DEMO_ELECTION && !DEMO_AES) return null;
  const E = DEMO_ELECTION || DEMO_AES;
  const ELEC = E.elec, ELEC_T = total(ELEC), T2 = DEMO_INSTR * DEMO_INSTR;
  const sets = {};
  for (const set of DEMO_SETS) for (const group of set.groups) {
    const pg = DEMO_ELECTION && DEMO_ELECTION.sets[set.id] && DEMO_ELECTION.sets[set.id].groups[group];
    const ag = DEMO_AES && DEMO_AES.sets[set.id] && DEMO_AES.sets[set.id].groups[group];
    if (!pg && !ag) continue;
    const cell = {}; let both = false;
    for (const k of DEMO_KEYS) {
      const p = pg && pg[k], a = ag && ag[k] && ag[k][2] != null ? ag[k] : null;
      const aUse = a && !(p && ag.n * a[0] / 100 < DEMO_VOTE_MIN);
      const parts = [];
      if (p) parts.push([p[0] - ELEC[k], (p[1] / 1.96) ** 2 + T2]);
      if (aUse) parts.push([a[0] - DEMO_AES.all[k], (a[2] / 1.96) ** 2 + T2]);
      if (!parts.length) { cell[k] = null; continue; }
      if (parts.length === 2) both = true;
      const w = parts.reduce((s, q) => s + 1 / q[1], 0);
      cell[k] = { v: Math.max(0, ELEC[k] + parts.reduce((s, q) => s + q[0] / q[1], 0) / w), ci: 1.96 * Math.sqrt(1 / w),
                  p: p ? p[0] : null, a: aUse ? a[1] : null };
    }
    if (DEMO_KEYS.some((k) => !cell[k])) continue;
    const t = DEMO_KEYS.reduce((s, k) => s + cell[k].v, 0);
    (sets[set.id] ||= { groups: {} }).groups[group] = {
      src: both ? "both" : pg ? "polls" : "aes",
      polls: pg ? { n: pg.n, houses: pg.houses } : null, aesN: ag ? ag.n : null,
      ...Object.fromEntries(DEMO_KEYS.map((k) => [k, [r1(ELEC_T * cell[k].v / t), r1(cell[k].ci), cell[k].p, cell[k].a]])),
    };
  }
  if (!Object.keys(sets).length) return null;
  /* federal: the mark is the group model's estimate for polling day (§7gm),
     which already weighs the polls before and after it, the AES and the
     count; the polls' and the AES's own figures stay on the tip */
  if (GROUPM) for (const [setId, st] of Object.entries(sets)) for (const [group, cell] of Object.entries(st.groups)) {
    const gm = GROUPM.get(setId + "|" + group), ge = gm && gm.election;
    if (!ge) continue;
    for (const k of DEMO_KEYS) if (cell[k]) cell[k] = [r1(ELEC_T * ge[k].v / 100), r1(ge[k].ci), cell[k][2], cell[k][3]];
    cell.model = true;
  }
  return { x: E.x, elec: ELEC, instr: DEMO_INSTR, aesSrc: DEMO_AES ? DEMO_AES.src : null, sets, ...(GROUPM ? { model: true } : {}) };
})();

/* One figure per group and party, built as the headline is. Each poll says
   how far a group sits from that poll's own all-voters figure – One Nation
   ten points lower among 18–34s, say. Those gaps are pooled over the six-week
   window (recency- and sample-weighted, a house's repeat waves as sqrt(m);
   about one poll a week per group, so the headline's three weeks would often
   hold one poll or none) and added to the current primaries (§7e). Measuring
   each poll against its own total removes its house lean exactly – a
   group-level house effect could never be estimated from four houses – and
   puts every group on the level of the figures the site quotes. Groups pool
   only where the houses cut the population the same way (demo-groups.mjs).
   The panel's charts carry each group's MONTHLY line too, built as every
   monthly line here is (monthWithSe: sample-weighted, repeat waves as
   sqrt(m)), each month's pooled gaps added to that month's aggregate
   primaries – so a group's line sits against the all-voters line the way its
   current figure sits against the current primaries.
   The anchor is the quoted set exactly as quoted, never rescaled to 100. §7e
   and aggPrimary deliberately leave a set short of 100 (99.7, say) unless
   the house adjustment drifts, and rescaling it here read +0.1 on the
   biggest parties: an all-voters row billed as the headline's own figure
   that didn't match the hero. A poll's gaps sum to zero (its group and its
   total are both taken to 100 first), so each group sums to its anchor's
   total; a group is rescaled only when a share is clamped at zero, and then
   to that total. */
/* A pooled release (isPooledRelease, §5c) joins as the waves it pooled
   (pooledParts): each part's rows carry the release's gaps at the part's
   own mid-date and month, sized as that wave (rowN), so
   the window takes in only the parts inside it and each month's line only
   that month's parts – the house's repeat-wave sqrt(m) then counts them as
   the separate waves they were. The parts are still one poll to a reader:
   the rug draws one dot per release (its in-window parts' samples summed)
   and the group's poll count counts it once. A long wave without parts
   sits out, as every pooled wave did before 2026-10-11. */
// set|group -> the monthly rows §7gb tests (§7g's rowsT), never emitted
export const DEMO_TEST_MONTHLY = new Map();
// pooling machinery for §7g and §7g-income: one builder, two row stores
function demoBuild(rows, rowsM, setsSpec, allbyYm, ALL, ALL_T, SPARSE, SHARES) {
  const housesIn = (rs) => [...new Set(rs.filter((r) => { const d = ddays(refNow, r.mid); return d >= 0 && d <= SPARSE.window; }).map((r) => r.firm))];
  const inW = (r) => { const d = ddays(refNow, r.mid); return d >= 0 && d <= SPARSE.window; };
  return setsSpec.map((set) => {
    const groups = set.groups.map((group) => {
      const key = (k) => set.id + "|" + group + "|" + k;
      const est = Object.fromEntries(DEMO_KEYS.map((k) => [k, weightedWithSe(nowcastPts(rows[key(k)] || [], null, refNow, SPARSE))]));
      if (DEMO_KEYS.some((k) => !est[k])) return null;
      const raw = Object.fromEntries(DEMO_KEYS.map((k) => [k, Math.max(0, est[k].v)]));
      const t = DEMO_KEYS.reduce((a, k) => a + raw[k], 0);
      /* [ym, …shares in DEMO_KEYS order, …each share's 95% margin in the same
         order], months the group was polled in. The margin is monthWithSe's,
         the interval every monthly line on the site is drawn with – a month
         resting on one poll shows its sampling floor – scaled as its share
         is. The panel draws it as the band around the group's line. */
      const monthlyOf = (rs) => MONTHS.map((ym) => {
        const m = DEMO_KEYS.map((k) => monthWithSe(rs[key(k)] || [], null, ym));
        if (m.some((e) => !e)) return null;
        const mv = m.map((e) => Math.max(0, e.v)), mt = mv.reduce((a, b) => a + b, 0);
        const T = total(allbyYm.get(ym));
        return [ym, ...mv.map((v) => r1(T * v / mt)), ...m.map((e) => r1(1.96 * e.se * T / mt))];
      }).filter(Boolean);
      const monthly = monthlyOf(rowsM);
      /* the rug above the group's whisker: each wave the window holds, with
         its own reading on the display scale. The px arrays are rebuilt off
         the alp-anchored win list by wave identity (firm|release) – a wave
         that printed no such party leaves a null where its dot would be
         (WvRug draws none; before the fold case existed each key's rows
         were identical and this map was a straight filter/sort). The wave's
         release date rides each pd entry so the panel can key the dot back
         to its poll row (AP.pollRowKey) and open the poll on click. */
      const wId = (r) => r.firm + "|" + r.rel;
      // a pooled release's parts are one poll here: one dot, their samples summed
      const win = [...(rows[key("alp")] || []).filter(inW).sort((a, b) => a.mid - b.mid)
        .reduce((m, r) => { const e = m.get(wId(r)); if (e) e.n += r.n; else m.set(wId(r), { ...r }); return m; }, new Map()).values()];
      const pd = win.map((r) => ({ f: r.firm, l: r.lab, n: Math.round(r.n), r: r.rel, ...(r.out ? { o: r.out } : {}) }));   // r its fieldwork's end, o when it came out
      const px = Object.fromEntries(DEMO_KEYS.map((k) => {
        const byW = new Map((rows[key(k)] || []).filter(inW).map((r) => [wId(r), r.x]));
        return [k, win.map((r) => { const x = byW.get(wId(r)); return x == null ? null : r1(ALL_T * x / t); })];
      }));
      /* federal: the group model's figures (§7gm) – today's, on the quoted
         total, with their 95% intervals, and its monthly line – in place
         of the pooled window's; the window still decides which groups show
         and feeds the credits and the rug */
      const gm = GROUPM && GROUPM.get(set.id + "|" + group);
      if (gm && gm.now) return {
        label: group,
        v: Object.fromEntries(DEMO_KEYS.map((k) => [k, r1(ALL_T * gm.now[k].v / 100)])),
        ci: Object.fromEntries(DEMO_KEYS.map((k) => [k, r1(gm.now[k].ci)])),
        ranksNow: gm.now.rank,
        n: win.length, houses: housesIn(rows[key("alp")] || []),
        monthly: gm.monthly.map(({ ym, s }) => {
          const T = total(allbyYm.get(ym) || ALL);
          return [ym, ...DEMO_KEYS.map((k) => r1(T * s[k].v / 100)), ...DEMO_KEYS.map((k) => r1(s[k].ci))];
        }),
        ranks: gm.monthly.map(({ ym, s }) => [ym, ...s.rank]),
        /* polling day itself (the model's estimate; on the count where the
           count cuts the group), where the line starts – the past term's
           line ends on the same figure – and, where the count cuts the
           group, the polls' shared offset from it each month (muOff) */
        ...(gm.election ? { el: [...DEMO_KEYS.map((k) => r1(gm.election[k].v)), ...DEMO_KEYS.map((k) => r1(gm.election[k].ci))], elRank: gm.election.rank } : {}),
        ...(gm.muOff ? { mo: gm.muOff } : {}),
        /* the rug's readings (each wave's gap on today's all-voters figure),
           where the count cuts the group moved by today's offset of the
           polls from it, so they sit about the figure they feed */
        pd, px: gm.muOff && gm.muOff.length ? (() => { const off = gm.muOff[gm.muOff.length - 1]; return Object.fromEntries(DEMO_KEYS.map((k, j) => [k, px[k].map((x) => (x == null ? null : r1(x - off[1 + j])))])); })() : px,
        share: DEMO_SHARE[group], model: true,
      };
      return {
        label: group,
        v: Object.fromEntries(DEMO_KEYS.map((k) => [k, r1(ALL_T * raw[k] / t)])),
        ci: Object.fromEntries(DEMO_KEYS.map((k) => [k, r1(1.96 * est[k].se)])),
        // polls, not rows: a pooled release's parts count once
        n: win.length, houses: housesIn(rows[key("alp")] || []), monthly,
        pd, px,
        /* the group's rough share of adults (demo-groups' DEMO_SHARE): the
           panel's headline ranks its claims by how far each moves the make-up
           of a party's voters from the electorate's, share x (group ÷ all − 1) */
        share: DEMO_SHARE[group],
      };
    }).filter(Boolean);
    return { tab: set.tab, id: set.id, label: set.label, groups,
             houses: [...new Set(groups.flatMap((g) => g.houses))] };
  }).filter((s) => s.groups.length);
}

export const { demo: demographics, income: demoIncome } = (() => {
  const waves = Array.isArray(DEMOGRAPHICS?.waves) ? DEMOGRAPHICS.waves : [];
  if (!waves.length || !primaryNow) return { demo: null, income: null };
  const pick = (s) => Object.fromEntries(DEMO_KEYS.map((k) => [k, s[k]]));
  const ALL = pick(primaryNow), ALL_T = total(ALL);
  // each month's aggregate primaries as the primary chart draws them (the monthly anchor)
  const allByYm = new Map(aggPrimary.filter((d) => !d.election).map((d) => [d.ym, pick(d)]));
  const rows = {};                                // "set|group|party" -> nowcast rows
  const rowsM = {};                               // … -> monthly rows, anchored on each month's primaries
  const rowsT = {};                               // … -> the same for §7gb's trend test (a pooled release once)
  // the income tab's rows: "income|<Lower|Higher> earners|<party>" under its
  // own stores; iRowsT is §7gb's trend-test variant (a pooled release ONCE)
  const iRows = {}, iRowsM = {}, iRowsT = {};
  const inWindow = [];                            // the waves the window holds, for the credits
  const incInWindow = [];                         // the income tab's own, keeping the shares apart
  const ageEst = new Map();                       // house -> the age groups its in-window waves had read, not printed
  for (const w of waves) {
    const p = demoPollOf(w), tot = demoTotalOf(w, p);
    if (!tot) continue;
    // a model reusing the house's own waves' respondents (reusesWaves) sits out
    if (p && reusesWaves(p)) continue;
    const r0 = p || w, n = rowN(p || { sample: w.sample });
    // a pooled release reads as its parts; one without parts sits out, and so does one whose all-voters figure leaves
    // parties out, which the group model can't read (Resolve's: its monthly polls' own tables, of the same people, count)
    const parts = isPooledRelease(w) ? pooledParts(p) : null;
    if (isPooledRelease(w) && (!parts || DEMO_KEYS.some((k) => tot[k] == null))) continue;
    const reads = (parts || [r0]).map((q) => ({ mid: midMs(q), ym: ymOf(q.date), n: parts ? rowN(q) : n }));
    const h = harmonize(w);
    // the fieldwork label the Who-votes rug cites for each dot's poll
    const lab = fwLabel(r0.dateStart, r0.date);
    let used = false;
    for (const set of DEMO_SETS) for (const group of set.groups) {
      const g = h[set.id] && h[set.id][group] && demoNorm(h[set.id][group]);
      if (!g) continue;
      used = true;
      for (const { mid, ym, n } of reads) {
        const M = allByYm.get(ym);
        for (const k of DEMO_KEYS) {
          // a party the wave never printed contributes nothing – the fold
          // of its Others is not a zero share of the unprinted party
          if (g[k] == null || tot[k] == null) continue;
          (rows[set.id + "|" + group + "|" + k] ||= []).push({ mid, x: ALL[k] + (g[k] - tot[k]), n: n * DEMO_SHARE[group], firm: w.pollster, lab, rel: r0.date, out: r0.published });
          if (M) (rowsM[set.id + "|" + group + "|" + k] ||= []).push({ ym, mid, x: M[k] + (g[k] - tot[k]), n: n * DEMO_SHARE[group], firm: w.pollster });
        }
      }
      /* the trend test's rows: a wave as above, but a pooled release ONCE,
         in its midpoint's month with its parts' samples summed. Spread over
         its parts, one quarterly gap fills three or four months with the
         same figure, and §7gb's t-tests – slope against the months' own
         scatter, months − 2 degrees of freedom – read that as several
         readings that happen to agree (Newspoll's Q3-2025 University gap
         alone carried a Labor "move" at t 3.1 on 2026-10-11 data, every
         other house flat) */
      const one = parts ? { mid: midMs(r0), ym: ymOf(new Date(midMs(r0)).toISOString()), n: reads.reduce((a, r) => a + r.n, 0) } : reads[0];
      const MT = allByYm.get(one.ym);
      if (MT) for (const k of DEMO_KEYS) {
        if (g[k] == null || tot[k] == null) continue;
        (rowsT[set.id + "|" + group + "|" + k] ||= []).push({ ym: one.ym, mid: one.mid, x: MT[k] + (g[k] - tot[k]), n: one.n * DEMO_SHARE[group], firm: w.pollster });
      }
    }
    /* the wave's standardised income bands, beside the harmonized groups
       (never the SAME shared rows maps: an income wave feeds no common-
       group pool, nor would a common-group wave accidentally feed the
       income tab). incomeStandardise fits the wave's printed brackets
       and reads them at the standard bands; a wave whose layout fits
       nothing (single-cell partials, no grid variant) joins nothing. */
    const inc = incomeStandardise(w.pollster, w.dims && w.dims.income, midMs(r0));
    let iUsed = false;
    if (inc) {
      for (const { group: grp } of INCOME_STD_BANDS) {
        const g = inc.shares[grp] && demoNorm(inc.shares[grp]);
        if (!g) continue;
        iUsed = true;
        for (const { mid, ym, n } of reads) {
          for (const k of DEMO_KEYS) {
            if (g[k] == null || tot[k] == null) continue;
            (iRows["income|" + grp + "|" + k] ||= []).push({ mid, x: ALL[k] + (g[k] - tot[k]), n: n * DEMO_SHARE[grp], firm: w.pollster, lab, rel: r0.date, out: r0.published });
            const M = allByYm.get(ym);
            if (M) (iRowsM["income|" + grp + "|" + k] ||= []).push({ ym, mid, x: M[k] + (g[k] - tot[k]), n: n * DEMO_SHARE[grp], firm: w.pollster });
          }
        }
        /* the trend test's income rows: as rowsT above, a pooled release
           ONCE in its midpoint's month with its parts' samples summed –
           Newspoll's quarterly income table spread over its parts would
           read as three or four months that happen to agree */
        const one = parts ? { mid: midMs(r0), ym: ymOf(new Date(midMs(r0)).toISOString()), n: reads.reduce((a, r) => a + r.n, 0) } : reads[0];
        const MT = allByYm.get(one.ym);
        if (MT) for (const k of DEMO_KEYS) {
          if (g[k] == null || tot[k] == null) continue;
          (iRowsT["income|" + grp + "|" + k] ||= []).push({ ym: one.ym, mid: one.mid, x: MT[k] + (g[k] - tot[k]), n: one.n * DEMO_SHARE[grp], firm: w.pollster });
        }
      }
    }
    // in the window when any part is; ranked by its newest
    const ds = reads.map((r) => ddays(refNow, r.mid)).filter((d) => d >= 0 && d <= SPARSE_K.window);
    if (used && ds.length) inWindow.push({ w, p, d: Math.min(...ds) });
    /* §7g-age: a house whose age groups in the window are read off its own
       bands, and which groups – the Age tab's dek says whose are estimates */
    const agR = used && ds.length ? ageStandardise(w.dims && w.dims.age, AGE_DIST) : null;
    if (agR) for (const g of agR.read) if (h.age && h.age[g]) (ageEst.get(w.pollster) || ageEst.set(w.pollster, new Set()).get(w.pollster)).add(g);
    if (iUsed && ds.length) incInWindow.push({ w, p, d: Math.min(...ds), band: inc ? inc.band : null });
  }
  const sets = demoBuild(rows, rowsM, DEMO_SETS.map((s) => ({ tab: s.tab, id: s.id, label: s.label, groups: s.groups })), allByYm, ALL, ALL_T, SPARSE_K, DEMO_SHARE);
  // the trend test's months (rowsT for the harmonised sets, iRowsT for the
  // income bands), kept off the page
  const testMonthly = (rowsTg) => MONTHS.map((ym) => {
    const m = DEMO_KEYS.map((k) => monthWithSe(rowsTg[k] || [], null, ym));
    if (m.some((e) => !e)) return null;
    const mv = m.map((e) => Math.max(0, e.v)), mt = mv.reduce((a, b) => a + b, 0);
    const anchor = allByYm.get(ym) || {};
    const T = DEMO_KEYS.reduce((a, k) => a + (anchor[k] || 0), 0);
    return [ym, ...mv.map((v) => r1(T * v / mt)), ...m.map((e) => r1(1.96 * e.se * T / mt))];
  }).filter(Boolean);
  for (const set of DEMO_SETS) for (const group of set.groups) {
    const rowsTg = Object.fromEntries(DEMO_KEYS.map((k) => [k, rowsT[set.id + "|" + group + "|" + k] || []]));
    DEMO_TEST_MONTHLY.set(set.id + "|" + group, testMonthly(rowsTg));
  }
  for (const { group: grp } of INCOME_STD_BANDS) {
    const rowsTg = Object.fromEntries(DEMO_KEYS.map((k) => [k, iRowsT["income|" + grp + "|" + k] || []]));
    DEMO_TEST_MONTHLY.set("income|" + grp, testMonthly(rowsTg));
  }
  /* the age set's estimated figures: the houses in pooling order, the
     groups in the set's own order */
  const ageSet = sets.find((s) => s.id === "age");
  if (ageSet && ageEst.size) ageSet.est = {
    houses: ageSet.houses.filter((h) => ageEst.has(h)),
    groups: ageSet.groups.map((g) => g.label).filter((g) => [...ageEst.values()].some((x) => x.has(g))),
  };
  const tabs = DEMO_TABS.map((t) => ({ ...t, sets: sets.filter((s) => s.tab === t.id).map(({ tab, ...s }) => s) }))
    .filter((t) => t.sets.length);
  if (!tabs.length) return { demo: null, income: null };
  inWindow.sort((a, b) => a.d - b.d);
  incInWindow.sort((a, b) => a.d - b.d);
  const demo = {
    all: Object.fromEntries(DEMO_KEYS.map((k) => [k, r1(ALL[k])])),
    // the monthly lines' party order, and the all-voters line they sit against
    order: DEMO_KEYS,
    allMonthly: [...allByYm.entries()].map(([ym, a]) => [ym, ...DEMO_KEYS.map((k) => r1(a[k]))]),
    window: SPARSE_K.label, tabs, ...(GROUPM ? { model: true } : {}),
    /* every house that has ever fed each group (any party's rows, so a
       One-Nation-less fold still counts), most waves first – the Info
       entry's "which pollsters count where", derived so it can't drift from
       the pooling again. Per set, groups fed by the same houses share a line. */
    roster: tabs.flatMap((t) => t.sets.map((s) => {
      const lines = [];
      for (const g of s.groups) {
        const cnt = new Map();
        for (const k of DEMO_KEYS) for (const r of rows[s.id + "|" + g.label + "|" + k] || []) {
          const c = cnt.get(r.firm) || new Set();
          cnt.set(r.firm, c.add(r.rel));
        }
        const houses = [...cnt].sort((a, b) => b[1].size - a[1].size || (a[0] < b[0] ? -1 : 1)).map(([f]) => f);
        const same = lines.find((l) => l.houses.join("|") === houses.join("|"));
        if (same) same.groups.push(g.label); else lines.push({ groups: [g.label], houses });
      }
      return { id: s.id, label: s.label || t.label, lines };
    })),
    houses: creditHouses(inWindow, (r) => r.w.pollster, (r) => Date.parse(r.w.date)),
    // the polls the window holds, newest first (the Info entry's working)
    polls: inWindow.map(({ w, p }) => ({
      pollster: w.pollster === "RedBridge/Accent" ? "RedBridge" : w.pollster,
      dateLabel: p ? fwLabel(p.dateStart, p.date) : fwLabel(w.dateStart, w.date),
      source: w.source || null,
      // the groups it feeds on the panel: a set without a tab on the page is left out
      sets: DEMO_SETS.filter((s) => { const h = harmonize(w)[s.id]; return h && Object.keys(h).length && tabs.some((t) => t.id === s.tab); })
        .map((s) => s.id),
    })),
  };
  /* the income tab, emitted beside (never inside) D.demographics so the
     classic design's data-driven panel never sees it (repo rule 5) – its
     own houses, polls, groups and window so a house's income waves can
     leave the shared window without making the classic panel's credits
     lie. Null whenever no wave fed it (a vintage with no income printer,
     or /vic/, whose DEMOGRAPHICS load already nulls). The roster's a
     one-line entry under the panel's own working. */
  let income = null;
  /* a bracket label in the pill's compact clause form, never the house's
     spelled-out grid key: "Under $100k" → "< $100k", "$150k+"/"$3,000+
     a week"/"$100k or more" → "≥ $150k"/"≥ $3,000 a week"/"≥ $100k" */
  const bandLabel = (s) => {
    const m = String(s);
    if (/^Under\s+/i.test(m)) return "< " + m.replace(/^Under\s+/i, "");
    if (/\s+or more$/i.test(m)) return "≥ " + m.replace(/\s+or more$/i, "");
    if (/^(\$[\d,]+k?)\+(\s|$)/.test(m)) return "≥ " + m.replace(/^(\$[\d,]+k?)\+/, "$1");
    return m;
  };
  {
    const iSets = demoBuild(iRows, iRowsM, [{ id: "income", label: null, groups: INCOME_STD_BANDS.map((b) => b.group) }], allByYm, ALL, ALL_T, SPARSE_K, DEMO_SHARE);
    if (iSets.length) {
      const iHouses = creditHouses(incInWindow, (r) => r.w.pollster, (r) => Date.parse(r.w.date));
      income = {
        id: "income", label: "Income",
        houses: iHouses,
        sets: [{
          id: "income", label: null,
          /* the note the sethead pill leads with: every house fitted in
             its own brackets and READ at the same two bands of the
             electorate – the dek says so up front, the pill spells each
             house's own end brackets */
          note: "each house's own brackets, household or personal income, read at the same two bands of the electorate (bottom half, top 15%+)",
          /* each house's own end brackets as its newest in-window wave
             printed them (incInWindow rides newest-first), so a switch of
             layout era never shows the stale era's brackets – compacted
             for the clause form the pill renders (bandLabel: "Under $X"
             → "< $X", "$X+"/"$X or more" → "≥ $X"), with the house's
             income basis beside them, since a personal-income bracket
             and a household one are not the same money */
          bands: Object.fromEntries(incInWindow.filter((e) => e.band)
            .filter((e, i, a) => a.findIndex((x) => x.w.pollster === e.w.pollster) === i)
            .map((e) => [e.w.pollster, { low: [bandLabel(e.band[0])], high: [bandLabel(e.band[1])], basis: INCOME_GRIDS[e.w.pollster].basis }])),
          groups: iSets[0].groups.map((g, gi) => {
            const band = INCOME_STD_BANDS[gi];
            /* the income cut-offs behind the row label's parenthetical
               (rd-panels' RdIncomeCut): the band's outer quantile edge
               priced in each pooled basis' dollars at the build's
               reference date – one clause per basis, household first
               (INCOME_POOL_BASES' order) */
            const share = band.hi === 1 ? band.lo : band.hi;
            const cuts = INCOME_POOL_BASES.map((basis) => ({ basis, ots: incomeEdge(basis, share, INCOME_DIST, refNow) })).filter((c) => c.ots != null);
            return { ...g,
              bare: band.group.replace(/\s*\(.*\)$/, ""),
              pct: band.hi === 1 ? 0 : 1,
              cuts: cuts.length ? cuts : null };
          }),
          houses: iSets[0].houses,
        }],
        polls: incInWindow.map(({ w, p }) => ({
          pollster: w.pollster === "RedBridge/Accent" ? "RedBridge" : w.pollster,
          dateLabel: p ? fwLabel(p.dateStart, p.date) : fwLabel(w.dateStart, w.date),
          source: w.source || null,
          sets: ["income"],
        })),
        /* the roster the ledgers print: the set's houses, by their waves
           (iSets[0].houses, computed over the pooled rows isn't what a
           reader counts – the roster lists each house that HAS an income
           wave the build read, so a house's lone Oct-2025 read still shows) */
        roster: Object.keys(INCOME_GRIDS).filter((house) =>
          (DEMOGRAPHICS?.waves || []).some((w) => w.pollster === house && incomeStandardise(house, w.dims && w.dims.income, midMs(demoPollOf(w) || w)))),
        window: SPARSE_K.label,
        // the moment the earner rows' cut-offs are priced at (incomeEdge's ms)
        cutsAt: new Date(refNow).toISOString(),
      };
    }
  }
  return { demo, income };
})();
/* The all-voters row and dashed line ARE the quoted figures – the panel bills
   them as the headline's own – so a rescale creeping back in fails the build
   instead of shipping a second current figure beside the hero's. */
if (demographics) {
  const aggBy = new Map(aggPrimary.map((d) => [d.ym, d]));
  const off = [["now", demographics.all, primaryNow],
    ...demographics.allMonthly.map(([ym, ...v]) => [ym, Object.fromEntries(DEMO_KEYS.map((k, i) => [k, v[i]])), aggBy.get(ym)])]
    .filter(([, a, q]) => DEMO_KEYS.some((k) => a[k] !== q[k]));
  if (off.length) throw new Error(`vote-by-group all voters != the quoted primaries at ${off.map(([w]) => w).join(", ")} – the panel would contradict the hero and the primary chart`);
}
