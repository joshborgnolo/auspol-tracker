/* issues-model.mjs: What matters to voters and which party they trust with it, on the model. */
import {
  buildSeries as imBuildSeries, fitFamily as imFit, drawSeries as imDrawSeries, lineMoments as imMoments, salObs as imSalObs,
  ownObs as imOwnObs, expit as imExpit, quant as imQuant, WIDE_SAL as IM_WIDE_SAL, WIDE_OWN as IM_WIDE_OWN,
} from "../newtracker/issue-model.mjs";
import { buildReadings as buildIssueReadings } from "../newtracker/issue-readings.mjs";
import { fitIssueGroups, fitIssueTrust, TRUST_PARTIES } from "../newtracker/issue-groups.mjs";
import { DEMO_SHARE } from "../newtracker/demo-groups.mjs";
import { ROOT, POLLS, dx, ymOf, r1, r2, ELECTION, LATEST_ISO, refNow, fwLabel } from "./polls.mjs";
import { PRIMM, rowN, midMs, ddays, SPARSE_K, weightedWithSe, nowcastPts, currentReading } from "./averages.mjs";
import { creditHouses } from "./leaders.mjs";
import { DEMOGRAPHICS } from "./group-tables.mjs";
import { ISSUES_FILE, ISSUE_SHARED, ISS_BY } from "./issue-waves.mjs";

/* ---- 7h. the issues: what matters, and who is trusted with it --------------
   data/issues.json (.build/issues.mjs) – each house's issue questions, per
   wave, as published. Three figures come out of it, each built as the
   headline is (the six-week window: a house or two asks each month, so the
   headline's three weeks would often hold one poll or none).
   Who is best on each issue (ownership). Resolve, RedBridge and Ipsos ask
   which party is best on an issue every month, YouGov (Aug 2026) and
   DemosAU (Feb 2026) once each, SEC Newgate the best party to manage the
   cost of living every two months, and they offer different options:
   Resolve no Greens and, until July 2026, no One Nation; Ipsos no One
   Nation until June 2026; RedBridge "all about equal" and the Liberals and
   Nationals apart; YouGov and DemosAU a single don't-know; SEC Newgate
   One Nation and the Greens only from May 2026, "neither" and "can't say"
   not shown separately from then. DemosAU's February poll
   has too few other houses' polls around it for a lean to be measured, so
   it pools as published. The part every current
   question shares is the choice between Labor, the Coalition and One
   Nation, so each wave is read as those three's shares of the voters who
   named one of them, and only those waves pool – the questions match there
   and nowhere else. Pooled in the six-week window (sample- and recency-
   weighted, a house's repeat waves as sqrt(m)), less each house's lean on
   each party's share (houseEffectsFor: with three regular houses there are
   neighbours enough to measure one; each party's leans sum to zero across
   a house's three shares, so the pooled shares still make 100). Few polls
   have offered all three parties, so the shrunk leans are small yet – about
   a point of Ipsos's eight-point Labor lean in Sep 2026. Ipsos asks only
   its month's five top issues. `leadSig` says whether the leader's margin
   over the runner-up clears its own 95% margin, the difference of two
   shares of one sample carrying its own variance, as the leader nets do.
   Where it doesn't, `pairSig` says whether the runner-up's margin over the
   third clears ITS margin: two parties the polls can't separate, both
   clearly ahead of the one left behind.
   What matters (salience): the share putting each issue in their top three.
   RedBridge asks which issues matter most to your vote (rank three of 14),
   Ipsos which are the most important facing Australia (pick three of 19);
   both monthly. The wording sets them a steady distance apart – RedBridge
   about 14 points higher on health, 7 lower on housing (Sep 2026) – so each wave is
   moved half that distance toward the other (pairLeanFor) and pooled in the
   same window. DemosAU (an open question, one answer, coded by AI into
   categories that change month to month) and Spectre (every three months,
   bundled categories) aren't pooled; the Info entry cites them as checks.
   And by group: RedBridge's table for each issue by vote, generation,
   gender, place, education and home, the group's sample taken as the
   poll's times the group's rough share of voters (only its sampling floor
   depends on that share), beside RedBridge's own all-voters figure – the
   groups are its alone, so the row above them must be too. ISSUES_FILE and
   ISSUE_SHARED are read and keyed up in §5i, which hangs each wave on its
   archive row before the pooling below runs. */
export const OWN3 = ["alp", "lnp", "onp"];
const ISSUE_GROUP_SETS = [
  { id: "vote", label: "Vote" }, { id: "generation", label: "Age" }, { id: "gender", label: "Gender" },
  { id: "education", label: "Education" }, { id: "location", label: "Place" }, { id: "housing", label: "Home" },
];
/* Each group's rough share of a poll's respondents: it sizes that group's
   sampling-error floor and nothing else. Vote groups from the poll's own
   primaries, less the eight per cent RedBridge reports can't or won't say
   (its "Undecided / will not vote"); its Liberal and Nationals-side voters
   split the Coalition about 65:35, their 2025 shares of the Coalition vote. */
const issueGroupShare = (set, g, p) => {
  if (set === "vote") {
    const d = 0.92, lnp = (p && p.lnp) || 0;
    return { Labor: (p?.alp || 0) / 100 * d, Coalition: lnp / 100 * d, Liberal: 0.65 * lnp / 100 * d,
             "Nationals, LNP and CLP": 0.35 * lnp / 100 * d, "One Nation": (p?.onp || 0) / 100 * d,
             Greens: (p?.grn || 0) / 100 * d, Others: (((p?.ind || 0) + (p?.oth || 0)) / 100) * d, Undecided: 0.08 }[g] || null;
  }
  if (set === "education") return { "Below Year 12": 0.156, "Year 12": 0.244, "TAFE or trade": 0.31, University: 0.29 }[g] || null;
  if (set === "housing") return { "Own outright": 0.32, Mortgage: 0.36, "Renting and other": 0.32 }[g] || null;
  return DEMO_SHARE[g] || null;
};
/* What matters to whom on the live site (issue-groups.mjs says how): every
   RedBridge table by group since the election, set about today's estimate for
   all voters. The previous design's table, further down, keeps its own six
   weeks of RedBridge's figures. Its Liberal and Nationals voters, printed
   apart until November 2026, are one Coalition group here, at the split
   above; its Others and Undecided, under a tenth of a poll each, are left
   out. */
const WHOM_SETS = [
  { id: "generation", groups: ["Gen Z", "Millennials", "Gen X", "Boomers"] },
  { id: "gender", groups: ["Women", "Men"] },
  { id: "education", groups: ["Below Year 12", "Year 12", "TAFE or trade", "University"] },
  { id: "housing", groups: ["Own outright", "Mortgage", "Renting and other"] },
  { id: "location", groups: ["Inner metro", "Outer metro", "Provincial", "Rural"] },
  { id: "vote", groups: ["Labor", "Coalition", "One Nation", "Greens"] },
];
function issuesByGroup(F, pollOf, list) {
  const base = Object.fromEntries(list.filter((it) => it.imp).map((it) => [it.id, it.imp]));
  const waves = (F.salienceGroups || []).filter((w) => w.date > ELECTION.date).flatMap((w) => {
    const p = pollOf(w), whole = F.salience.find((s) => s.pollster === w.pollster && s.date === w.date);
    if (!p || !whole) return [];
    const sets = {};
    for (const [issue, dims] of Object.entries(w.issues)) for (const { id: set, groups } of WHOM_SETS) for (const g of groups) {
      const t = dims[set] || {}, top = (k) => (t[k] ? 100 - t[k].not : null);
      let x = top(g);
      if (x == null && g === "Coalition" && t.Liberal && t["Nationals, LNP and CLP"]) x = 0.65 * top("Liberal") + 0.35 * top("Nationals, LNP and CLP");
      const share = issueGroupShare(set, g, p);
      if (x == null || !share) continue;
      ((sets[set] ||= {})[g] ||= { share, issues: {} }).issues[issue] = x;
    }
    return [{ date: w.date, dateStart: w.dateStart, house: w.pollster, n: w.sampleEff || 0.78 * w.sample, sets,
              all: Object.fromEntries(Object.entries(whole.issues).map(([k, v]) => [k, v.top3])) }];
  }).sort((a, b) => (a.date < b.date ? -1 : 1));
  const sets = fitIssueGroups({ waves, base, sets: WHOM_SETS }).filter((s) => s.rows.length)
    .map(({ phi, ...s }) => ({ ...s, rows: s.rows.map((r) => ({ ...r, cells: r.cells.map((c) => ({ v: r1(c.v), lo: r1(c.lo), hi: r1(c.hi) })),
      pairs: r.pairs.map((t) => ({ hi: t.hi, lo: t.lo, gap: r1(t.gap), padj: +t.padj.toPrecision(2) })) })) }));
  return sets.length ? { house: waves.at(-1).house.replace("/Accent", ""), polls: waves.length, from: waves[0].dateStart, to: waves.at(-1).date, sets } : null;
}
/* Who each group trusts against how it votes (fitIssueTrust says how): the
   best-party tables by group, and the same polls' vote by group. Vote groups
   are left out: each would only be measured against its own party. */
function trustByGroup(F, pollOf, list) {
  if (!PRIMM || !DEMOGRAPHICS) return null;
  const Q = TRUST_PARTIES, sum = Q.reduce((a, q) => a + PRIMM.now[q].v, 0);
  const base = {
    vote: Object.fromEntries(Q.map((q) => [q, Object.fromEntries(["v", "lo", "hi"].map((f) => [f, 100 * PRIMM.now[q][f] / sum]))])),
    trust: Object.fromEntries(list.filter((it) => it.own4).map((it) => [it.id, Object.fromEntries(Q.map((q) => [q, { v: it.own4.v[q], lo: it.own4.lo[q], hi: it.own4.hi[q] }]))])),
  };
  const SETS = WHOM_SETS.filter((s) => s.id !== "vote");
  const waves = (F.ownershipGroups || []).filter((w) => w.date > ELECTION.date).flatMap((w) => {
    const p = pollOf(w), same = (o) => o.pollster === w.pollster && o.date === w.date;
    const whole = F.ownership.find(same), votes = DEMOGRAPHICS.waves.find(same);
    if (!p || !whole) return [];
    const sets = {};
    for (const { id: set, groups } of SETS) for (const g of groups) {
      const share = issueGroupShare(set, g, p);
      if (share) (sets[set] ||= {})[g] = { share, vote: votes?.dims?.[set]?.[g] || null,
        trust: Object.fromEntries(Object.entries(w.issues).filter(([, d]) => d[set]?.[g]).map(([k, d]) => [k, d[set][g]])) };
    }
    return [{ date: w.date, dateStart: w.dateStart, house: w.pollster, n: w.sampleEff || 0.78 * w.sample, sets, all: { vote: votes?.total || null, trust: whole.issues } }];
  });
  const sets = fitIssueTrust({ waves, base, sets: SETS }).filter((s) => s.rows.length).map(({ phi, ...s }) => ({ ...s,
    rows: s.rows.map((r) => ({ ...r, from: waves.find((w) => w.date === r.from).dateStart || r.from,
      // each party's trust and its interval, its vote, and whether the two differ
      groups: r.groups.map((g) => Q.map((q) => [r1(g[q].v), r1(g[q].lo), r1(g[q].hi), r1(g[q].vote), g[q].sig ? 1 : 0])) })) }));
  return sets.length ? { house: waves.at(-1).house.replace("/Accent", ""), parties: Q, sets } : null;
}
/* ---- 7hm. the issues model (issue-model.mjs; readings from every issue
   store by issue-readings.mjs) -------------------------------------------
   What matters: one line per issue, the share who would put it in their top
   three, on the scale of the average regular top-three pollster (RedBridge
   and Ipsos, each counting once). Every other way of asking – the one most
   important issue (AES, ANUpoll), pick five (JWS Research), an open question
   (SEC Newgate), Ipsos's other list (What Worries the World), Freshwater's
   and Spectre Strategy's up-to-three – reads the same line through a lean of its own per issue. The
   line follows Ipsos's question through time (Ipsos's "environment" for
   climate change: Ipsos asks no climate item), and today's level is the two
   regular pollsters' average: the line moved by half the gap between them
   measured today, one constant for every month.
   Who is best: Labor v the Coalition (d = log of Labor's to the Coalition's
   share) and One Nation v the two (o), each its own line, the three shares
   read off both; d follows Ipsos's question through time (Resolve's for
   immigration, national security and climate change, which Ipsos seldom
   asks), o RedBridge's; today's level is the average of the three regular
   pollsters, RedBridge, Resolve and Ipsos. Settings on a grid, κ per house;
   figures are summaries of 1,000 seeded draws per line. Backtest (each poll
   predicted from those fielded before it, 2008–2026): Ipsos's top three 2.0
   points v 2.2 for its own previous reading, 95% intervals covering 95%;
   this term's RedBridge and Ipsos 1.90 v 1.90 for the six-week pool it
   replaced; Labor v Coalition 2.6–2.8 v 2.9–3.1. */
const IM_SAL_ANCHOR = (k) => (k === "climate" ? "Ipsos (environment)" : "Ipsos");
const IM_SAL_CONV = ["RedBridge/Accent", "Ipsos"];
const IM_D_ANCHOR = (k) => (["immigration", "security", "climate"].includes(k) ? "Resolve" : "Ipsos");
const IM_OWN_CONV = ["RedBridge/Accent", "Resolve", "Ipsos"];
const IM_GRID_SAL = { w: [0.013, 0.019, 0.028], d: [0.004, 0.008, 0.016], tau: [0, 0.08], J: [0, 0.4, 0.8], s: [0.25] };
const IM_GRID_D = { w: [0.008, 0.012, 0.018], d: [0.003, 0.006, 0.012], tau: [0, 0.03], J: [0.1, 0.2, 0.4], s: [0.1] };
const IM_GRID_O = { w: [0.012, 0.018, 0.027], d: [0.0002, 0.0008, 0.003, 0.008], tau: [0, 0.03], J: [0], s: [0.1] };
const IM_NDRAW = +(process.env.IM_NDRAW || 1000);
const ISSM = (() => {
  if (!ISSUES_FILE) return null;
  const T0 = Date.now();
  const DAYn = (iso) => Math.floor(Date.parse(iso.slice(0, 10) + "T00:00:00Z") / 86400000);
  const ISOd = (d) => new Date(d * 86400000).toISOString().slice(0, 10);
  const pollOf = (w) => POLLS.find((q) => q.pollster === w.pollster && q.date === w.date) || null;
  const { sal, own } = buildIssueReadings({ root: ROOT, issuesFile: ISSUES_FILE, pollOf, rowN, keys: ISSUE_SHARED });
  const t1 = DAYn(LATEST_ISO), tPrev = t1 - 30;
  /* changes of prime minister or government, where who is trusted can turn
     at once; COVID's arrival for what matters */
  const PM_DAYS = ["2007-11-24", "2010-06-24", "2013-06-27", "2013-09-07", "2015-09-15", "2018-08-24", "2022-05-21"].map(DAYn);
  const COVID = DAYn("2020-03-15");
  /* output days: the 15th of every month from a line's first reading (the
     latest poll day in the current month), plus the latest poll day and the
     day thirty before it */
  const ymOfDay = (d) => ISOd(d).slice(0, 7);
  const monthList = (a) => {
    const out = [];
    for (let y = +ymOfDay(a).slice(0, 4), m = +ymOfDay(a).slice(5, 7); ; m === 12 ? (y++, m = 1) : m++) {
      const ym = `${y}-${String(m).padStart(2, "0")}`;
      if (ym > ymOfDay(t1)) break;
      out.push({ ym, day: Math.max(a, Math.min(DAYn(ym + "-15"), t1)) });
    }
    return out;
  };
  const outDays = (a) => [...new Set([...monthList(a).map((m) => m.day), t1, tPrev])].sort((x, y) => x - y);
  const salRows = sal.map((r, i) => { const o = imSalObs(r.p, r.n, r.step); return { day: r.day, house: r.house, issue: r.issue, y: o.y, v: o.v + (r.avg ? 0.004 : 0), i, raw: r }; });
  const dRows = [], oRows = [], gRows = [];
  own.forEach((r, i) => {
    const ob = imOwnObs(r, r.n, r.step);
    dRows.push({ day: r.day, house: r.house, issue: r.issue, ...ob.d, i, raw: r });
    if (ob.o) oRows.push({ day: r.day, house: r.house, issue: r.issue, ...ob.o, i, raw: r });
    /* Each issue's Greens series comes from waves offering that party by name,
       never a wave whose other option hides them (in particular, Resolve). */
    if (ob.g) gRows.push({ day: r.day, house: r.house, issue: r.issue, ...ob.g, i, raw: r });
  });
  const SS = imBuildSeries(salRows, { core: (k) => new Set([IM_SAL_ANCHOR(k)]), wide: IM_WIDE_SAL, p0: 1.5, minCore: 1, jumps: [COVID], outDays });
  const SD = imBuildSeries(dRows, { core: (k) => new Set([IM_D_ANCHOR(k)]), wide: IM_WIDE_OWN, p0: 1, minCore: 1, jumps: PM_DAYS, outDays });
  const SO = imBuildSeries(oRows, { core: () => new Set(["RedBridge/Accent"]), wide: IM_WIDE_OWN, p0: 1, minCore: 1, outDays });
  const SG = imBuildSeries(gRows, { core: () => new Set(["RedBridge/Accent"]), wide: IM_WIDE_OWN, p0: 1, minCore: 1, outDays });
  for (const S of [...SS, ...SD, ...SO, ...SG]) if (S.t1 < t1) S.t1 = t1;
  const stS = imFit(SS, IM_GRID_SAL), stD = imFit(SD, IM_GRID_D), stO = imFit(SO, IM_GRID_O), stG = imFit(SG, IM_GRID_D);
  const edges = [...stS.edges.map((e) => "salience " + e), ...stD.edges.map((e) => "Labor v Coalition " + e), ...stO.edges.map((e) => "One Nation " + e), ...stG.edges.map((e) => "Greens " + e)];
  if (edges.length) console.warn("issues model: settings on a grid edge –", edges.join(", "));
  const T1 = Date.now();
  /* one line's published draws: the line plus the convention houses' mean
     lean today (the anchor's lean is zero), and the smoothed lean of every
     house at each of its reading days (to move a dot onto the line) */
  const pubOf = (S, st, conv, seed) => {
    const days = outDays(S.t0);
    const dr = imDrawSeries(S, st, { nDraw: IM_NDRAW, seed, keepDays: days });
    const hs = conv.filter((h) => h === S.core[0] || dr.leans.has(h));
    const shift = new Float64Array(IM_NDRAW);
    for (const h of hs) if (h !== S.core[0]) { const a = dr.leans.get(h); for (let i = 0; i < IM_NDRAW; i++) shift[i] += a[i] / hs.length; }
    const at = (d) => { const a = dr.at(d); if (!a) return null; const o = new Float64Array(IM_NDRAW); for (let i = 0; i < IM_NDRAW; i++) o[i] = a[i] + shift[i]; return o; };
    let sMean = 0; for (const v of shift) sMean += v / IM_NDRAW;
    /* the leans today, each house's own (mean over draws, log scale) */
    const leanNow = new Map([[S.core[0], 0], ...[...dr.leans].map(([h, a]) => [h, a.reduce((x, y) => x + y, 0) / a.length])]);
    const coefs = {}, rDays = [...new Set(S.obs.map((o) => o.t))];
    for (const [h, lr] of S.lean) if (!S.lone.has(h) && h !== S.core[0]) coefs[h] = lr;
    const lm = Object.keys(coefs).length ? imMoments(S, st, rDays, coefs) : {};
    const dayIdx = new Map(rDays.map((d, j) => [d, j]));
    const leanAt = (h, d) => (h === S.core[0] ? 0 : lm[h] ? lm[h][dayIdx.get(d)].m : leanNow.get(h) ?? 0);
    return { S, days, at, sMean, leanNow, leanAt, hs, months: monthList(S.t0) };
  };
  const q3 = (a, f) => { const t = Float64Array.from(a, f); return [imQuant(t, 0.5), imQuant(t, 0.025), imQuant(t, 0.975)]; };
  const pct = (x) => 100 * imExpit(x);
  /* ---- what matters ---- */
  const salience = {};
  SS.forEach((S, si) => {
    const k = S.key, P = pubOf(S, stS, IM_SAL_CONV, 7301 + si);
    const now = P.at(t1), prev = P.at(tPrev);
    const [v, lo, hi] = q3(now, pct);
    const chgD = Float64Array.from(now, (x, i) => pct(x) - pct(prev[i]));
    const [chg, cLo, cHi] = q3(chgD, (x) => x);
    let up = 0; for (const x of chgD) if (x > 0) up++;
    /* the steady gap between the two regular pollsters today, RedBridge minus Ipsos (points) */
    const g = P.leanNow.has("RedBridge/Accent") && P.leanNow.has("Ipsos") ? (() => {
      const m = imQuant(Float64Array.from(now), 0.5) - P.sMean;
      return pct(m + P.leanNow.get("RedBridge/Accent")) - pct(m + P.leanNow.get("Ipsos"));
    })() : null;
    const months = P.months.map(({ ym, day }) => { const a = P.at(day); const [m, l, h] = q3(a, pct); return [ym, r1(m), r1(l), r1(h)]; });
    /* every reading, moved onto the line: printed log-odds less the house's
       lean that day plus today's convention shift */
    const dots = S.obs.map((o) => {
      const r = o.raw.raw || o.raw;
      const adj = pct(o.y - P.leanAt(o.house, o.t) + P.sMean);
      return [r2(dx(r.date)), o.house, r.date, r.p, Math.round(r.n), r1(adj), r.fmt, r.avg ? 1 : 0];
    });
    salience[k] = { v: r1(v), lo: r1(lo), hi: r1(hi), ci: r1((hi - lo) / 2), chg: r1(chg), chgLo: r1(cLo), chgHi: r1(cHi),
      pUp: Math.round(1000 * up / IM_NDRAW) / 1000, changeSig: cLo > 0 || cHi < 0, gap: g != null ? r1(g) : null,
      leans: Object.fromEntries([...P.leanNow].map(([h, l]) => [h, r2(l)])), houses: S.houses, months, dots };
  });
  /* ---- who is best ---- */
  const ownership = {};
  const OWN3q = ["alp", "lnp", "onp"], OWN4q = [...OWN3q, "grn"];
  const curOf = (parties, N, P) => {
    if (!N) return null;
    const v = {}, ci = {}, lo = {}, hi = {}, chg = {}, chgSig = {};
    for (const q of parties) {
      const [m, l, h] = q3(N[q], (x) => x); v[q] = r1(m); lo[q] = r1(l); hi[q] = r1(h); ci[q] = r1((h - l) / 2);
      if (P) { const c = Float64Array.from(N[q], (x, i) => x - P[q][i]); const [cm, cl, ch] = q3(c, (x) => x); chg[q] = r1(cm); chgSig[q] = cl > 0 || ch < 0; }
    }
    const order = [...parties].sort((a, b) => imQuant(N[b], 0.5) - imQuant(N[a], 0.5));
    const gapOf = (a, b) => { const gd = Float64Array.from(N[a], (x, i) => x - N[b][i]); const [m, l, h] = q3(gd, (x) => x); let pos = 0; for (const x of gd) if (x > 0) pos++; return { m, l, h, p: pos / IM_NDRAW }; };
    const G1 = gapOf(order[0], order[1]), leadSig = G1.p >= 0.975;
    const G2 = leadSig ? null : gapOf(order[1], order[2]);
    /* every pair's own test on the draws, higher-ranked first: [a, b, gap, ± half the 95% interval,
       whether a is ahead in 97.5% of draws]. The tiles name a clear loser from the last pair, and
       four-party issues draw all six */
    const tests = [];
    for (let i = 0; i < order.length; i++) for (let j = i + 1; j < order.length; j++) {
      const G = gapOf(order[i], order[j]); tests.push([order[i], order[j], r1(G.m), r1((G.h - G.l) / 2), G.p >= 0.975]);
    }
    return { v, ci, lo, hi, chg, chgSig, lead: order[0], runner: order[1], third: order[2],
      gap: r1(G1.m), gapCi: r1((G1.h - G1.l) / 2), gapLo: r1(G1.l), gapHi: r1(G1.h), pLead: Math.round(1000 * G1.p) / 1000, leadSig,
      ...(G2 ? { gap2: r1(G2.m), gap2Ci: r1((G2.h - G2.l) / 2), pairSig: G2.p >= 0.975 } : {}), tests };
  };
  SD.forEach((S, si) => {
    const k = S.key, Pd = pubOf(S, stD, IM_OWN_CONV, 7401 + si);
    const So = SO.find((x) => x.key === k), Po = So ? pubOf(So, stO, IM_OWN_CONV, 7501 + si) : null;
    const Sg = SG.find((x) => x.key === k), Pg = Sg ? pubOf(Sg, stG, ["RedBridge/Accent"], 7601 + si) : null;
    const share3 = (dd, oo) => { const on = imExpit(oo), a = (1 - on) * imExpit(dd); return { alp: 100 * a, lnp: 100 * (1 - on - a), onp: 100 * on }; };
    const draws3 = (day) => {
      const dd = Pd.at(day), oo = Po && Po.at(day);
      if (!dd || !oo) return null;
      const out = { alp: new Float64Array(IM_NDRAW), lnp: new Float64Array(IM_NDRAW), onp: new Float64Array(IM_NDRAW) };
      for (let i = 0; i < IM_NDRAW; i++) { const s3 = share3(dd[i], oo[i]); for (const q of OWN3q) out[q][i] = s3[q]; }
      return out;
    };
    /* The Greens observation is their raw share against the raw total of the
       existing three. Dividing that total by its share plus the Greens' adds
       the fourth option without reusing any wave that did not offer it. */
    const draws4 = (day) => {
      const base = draws3(day), gg = Pg && Pg.at(day);
      if (!base || !gg) return null;
      const out = Object.fromEntries(OWN4q.map((q) => [q, new Float64Array(IM_NDRAW)]));
      for (let i = 0; i < IM_NDRAW; i++) {
        const grn = 100 * imExpit(gg[i]), rest = 1 - grn / 100;
        for (const q of OWN3q) out[q][i] = base[q][i] * rest;
        out.grn[i] = grn;
      }
      return out;
    };
    const months2 = Pd.months.map(({ ym, day }) => { const [m, l, h] = q3(Pd.at(day), pct); return [ym, r1(m), r1(l), r1(h)]; });
    const monthShares = (parties, rows, draws) => rows.map(({ ym, day }) => {
      const D = draws(day); if (!D) return null;
      const b = parties.map((q) => q3(D[q], (x) => x));
      return [ym, ...b.map((x) => r1(x[0])), ...b.map((x) => r1((x[2] - x[1]) / 2))];
    }).filter(Boolean);
    const months3 = Po ? monthShares(OWN3q, Pd.months.filter((m) => m.ym >= Po.months[0].ym), draws3) : [];
    const months4 = Pg ? monthShares(OWN4q, Pd.months.filter((m) => m.ym >= Pg.months[0].ym), draws4) : [];
    const cur = curOf(OWN3q, draws3(t1), draws3(tPrev));
    const cur4 = curOf(OWN4q, draws4(t1), draws4(tPrev));
    /* a three-way share figure at a given month (the parked change view) */
    const at3 = (ym) => {
      const m = Pd.months.find((x) => x.ym === ym); if (!m) return null;
      const D3 = draws3(m.day); if (!D3) return null;
      const order = [...OWN3q].sort((a, b) => imQuant(D3[b], 0.5) - imQuant(D3[a], 0.5));
      const p = (a, b) => { let n = 0; for (let i = 0; i < IM_NDRAW; i++) if (D3[a][i] > D3[b][i]) n++; return n / IM_NDRAW; };
      const leadSig = p(order[0], order[1]) >= 0.975;
      return { lead: order[0], runner: order[1], third: order[2], leadSig, ...(leadSig ? {} : { pairSig: p(order[1], order[2]) >= 0.975 }) };
    };
    /* each house's lean on each party's share today, the leading party's
       figure as the rail quotes it: its shares at the line plus its leans,
       less the line's */
    const leanShares = (h) => {
      const dm = imQuant(Pd.at(t1), 0.5), om = Po ? imQuant(Po.at(t1), 0.5) : null;
      if (om == null) return null;
      const ld = Pd.leanNow.get(h), lo_ = Po.leanNow.get(h);
      if (ld == null) return null;
      const base = share3(dm, om), hs = share3(dm + ld - Pd.sMean, om + (lo_ ?? Po.sMean) - Po.sMean);
      return Object.fromEntries(OWN3q.map((q) => [q, r1(hs[q] - base[q])]));
    };
    const dots2 = S.obs.map((o) => { const r = o.raw.raw || o.raw; return [r2(dx(r.date)), o.house, r.date, r1(100 * r.alp / (r.alp + r.lnp))]; });
    ownership[k] = { cur, cur4, months2, months3, months4, at3, leanShares, houses: [...new Set([...S.houses, ...(So ? So.houses : [])])], dots2 };
  });
  const T2 = Date.now();
  console.log(`issues model: ${sal.length} what-matters readings (${new Set(sal.map((r) => r.house)).size} question forms), ${own.length} who-is-best; salience ${JSON.stringify(stS.best)}, d ${JSON.stringify(stD.best)}, o ${JSON.stringify(stO.best)}, Greens ${JSON.stringify(stG.best)}; fit ${T1 - T0} ms, lines ${T2 - T1} ms`);
  return { salience, ownership, t1, settings: { sal: stS.best, d: stD.best, o: stO.best, grn: stG.best },
           kappa: { sal: Object.fromEntries(stS.kappa), d: Object.fromEntries(stD.kappa), o: Object.fromEntries(stO.kappa), grn: Object.fromEntries(stG.kappa) } };
})();
export const issues = (() => {
  const F = ISSUES_FILE;
  if (!F || !Array.isArray(F.ownership) || !Array.isArray(F.salience)) return null;
  const pollOf = (w) => POLLS.find((q) => q.pollster === w.pollster && q.date === w.date) || null;
  const inWin = (mid) => { const d = ddays(refNow, mid); return d >= 0 && d <= SPARSE_K.window; };
  // ---- who is best: three-way rows per issue and party
  const own = {};                                // issue → { alp: rows, lnp: rows, onp: rows, lead pairs }
  const dots = {};                               // issue → [[x, pollster, date, alp, lnp, onp]]
  const dots4 = {};                              // issue → those readings that offered the Greens too
  const grnTop = {};                             // issue → the newest in-window reading a Greens-offering house has the Greens first in
  const wavesIn = [];
  for (const w of F.ownership) {
    const p = pollOf(w) || { date: w.date, dateStart: w.dateStart, sample: w.sample, sampleEff: w.sampleEff };
    const mid = midMs(p), n0 = rowN(p), firm = w.pollster;
    let used = false;
    for (const k of ISSUE_SHARED) {
      const sh = w.issues[k];
      if (!sh || sh.onp == null || sh.alp == null || sh.lnp == null) continue;   // not the three-way question
      const named = sh.alp + sh.lnp + sh.onp;
      if (!(named > 0)) continue;
      used = true;
      const n = n0 * named / 100, ym = ymOf(w.date);
      const s3 = Object.fromEntries(OWN3.map((q) => [q, 100 * sh[q] / named]));
      const o = (own[k] ||= { alp: [], lnp: [], onp: [] });
      for (const q of OWN3) o[q].push({ ym, mid, x: s3[q], n, firm, s3 });
      // [x, pollster, fieldwork end, …three-way shares]: the chart's dots, each one its poll's archive row
      (dots[k] ||= []).push([r2(dx(w.date)), firm, w.date, ...OWN3.map((q) => r1(s3[q]))]);
      if (sh.grn != null) {
        const named4 = named + sh.grn;
        (dots4[k] ||= []).push([r2(dx(w.date)), firm, w.date, ...[...OWN3, "grn"].map((q) => r1(100 * sh[q] / named4))]);
      }
      if (sh.grn != null && inWin(mid) && sh.grn > Math.max(sh.alp, sh.lnp, sh.onp)
          && (!grnTop[k] || grnTop[k].date < w.date)) {
        // the runner-up party on the same raw ballot: raw shares sit beside
        // the row's three-way renormalised ones, so "first (26)" only reads
        // right against the 18 the next party held on the same ballot
        // parties only: "oth" pools other, none and unsure, so it is no runner-up
        const nx = OWN3.filter((q) => sh[q] != null).sort((a, b) => sh[b] - sh[a])[0];
        grnTop[k] = { house: firm === "RedBridge/Accent" ? "RedBridge" : firm, grn: sh.grn, date: w.date, next: nx, nextV: sh[nx] };
      }
    }
    if (used && inWin(mid)) wavesIn.push({ w, p, d: ddays(refNow, mid) });
  }
  /* the Who's-trusted change view's snapshot month: November 2025, when
     RedBridge's six-issue set is the month's only three-party reading –
     crime, economy and everything else tile "Not polled" (user's call
     2026-10-10, over April 2026, which sat too close to now to show
     movement) */
  const SNAP0 = "2025-11";
  // ---- what matters: RedBridge's and Ipsos's top three, all voters
  const salRows = {}, salR1 = {};
  for (const w of F.salience) {
    const p = pollOf(w) || { date: w.date, dateStart: w.dateStart, sample: w.sample, sampleEff: w.sampleEff };
    for (const [k, v] of Object.entries(w.issues)) {
      const base = { ym: ymOf(w.date), mid: midMs(p), n: rowN(p), firm: w.pollster };
      // a null top3 must not enter as a point: x - heV coerces null to 0
      // downstream, reading the wave as 0% salience with no error anywhere
      if (v.top3 != null) (salRows[k] ||= []).push({ ...base, x: v.top3, date: w.date });
      // ranked first: RedBridge ranks its three, Ipsos doesn't
      if (v.r1 != null) (salR1[k] ||= []).push({ ...base, x: v.r1 });
    }
  }
  const houseName = (f) => (f === "RedBridge/Accent" ? "RedBridge" : f);
  /* each house's newest poll on the issue, as published, for the reader to
     see the two apart: within two months of the newest poll, so a house that
     stopped asking drops out */
  const salBy = (k) => [...new Set((salRows[k] || []).map((r) => r.firm))].map((f) => {
    const r = salRows[k].filter((x) => x.firm === f && x.mid <= refNow).sort((a, b) => b.mid - a.mid)[0];
    return r && ddays(refNow, r.mid) <= 61 ? { house: houseName(f), v: r.x, date: r.date } : null;
  }).filter(Boolean);
  /* today's figure from the issues model (§7hm): the line's median and 95%
     interval, its change on thirty days before (tested on the draws), and
     RedBridge's first-rank share as RedBridge's own (one house, no lean) */
  const salNow = (k) => {
    const m = ISSM && ISSM.salience[k];
    if (!m) return null;
    const r1v = salR1[k] && currentReading(salR1[k], null, SPARSE_K);
    return { v: m.v, ci: m.ci, lo: m.lo, hi: m.hi, r1: r1v ? r1v.v : null, by: salBy(k),
             // the steady gap between the two regular houses today, RedBridge minus Ipsos
             ...(m.gap != null ? { gap: { houses: ["RedBridge", "Ipsos"], v: m.gap } } : {}),
             chg: m.chg, changeSig: m.changeSig, chgLo: m.chgLo, chgHi: m.chgHi };
  };
  const E0 = ymOf(ELECTION.date);
  const list = ISSUE_SHARED.map((k) => {
    const o = own[k], MO = ISSM && ISSM.ownership[k], MS = ISSM && ISSM.salience[k];
    /* who is best today, from the issues model (§7hm): the three shares'
       medians and 95% intervals, the leader's margin over the runner-up
       tested on the draws (leadSig: ahead in 97.5% of them), and where it
       isn't, whether the runner-up is clear of the third (pairSig) */
    let ownNow = null;
    if (MO && MO.cur) {
      const c = MO.cur;
      ownNow = { v: c.v, ci: c.ci, lo: c.lo, hi: c.hi, chg: c.chg, chgSig: c.chgSig,
        n: o ? Math.round(o.alp.filter((r) => inWin(r.mid)).reduce((a, r) => a + r.n, 0)) : null,
        lead: c.lead, runner: c.runner, third: c.third, gap: c.gap, gapCi: c.gapCi, gapLo: c.gapLo, gapHi: c.gapHi, pLead: c.pLead, leadSig: c.leadSig,
        ...(c.gap2 != null ? { gap2: c.gap2, gap2Ci: c.gap2Ci, pairSig: c.pairSig } : {}), tests: c.tests,
        houses: o ? [...new Set(o.alp.filter((r) => inWin(r.mid)).map((r) => houseName(r.firm)))] : [] };
    }
    /* Where the Greens were offered, a four-party estimate sits alongside the
       common three-party comparison; only waves offering all four feed it. */
    const ownNow4 = MO && MO.cur4 ? MO.cur4 : null;
    /* [ym, alp, lnp, onp, ±alp, ±lnp, ±onp] – the model's month by month,
       from the first month One Nation was offered by name (the three shares
       need it); the half-widths are half the 95% interval */
    const monthly = MO ? MO.months3 : [], monthly4 = ownNow4 ? MO.months4 : [];
    /* the parked change view's snapshot month, on the model's draws */
    const snap = MO ? MO.at3(SNAP0) : null;
    /* What matters' term view: the model's months since the election as
       [ym, v, ±, lo, hi], and every reading this term moved onto the line as
       [x, house, wave date, printed share, n, moved share, question form] –
       the printed share feeds the client's within-house trend tests */
    const salM = MS ? MS.months.filter((m) => m[0] >= E0).map((m) => [m[0], m[1], r1((m[3] - m[2]) / 2), m[2], m[3]]) : [];
    const salD = MS ? MS.dots.filter((d) => d[2] >= ELECTION.date && !d[7]).map((d) => d.slice(0, 7)) : [];
    return { id: k, label: F.issues[k], imp: salNow(k), own: ownNow, own4: ownNow4, monthly, monthly4,
             ...(salM.length ? { salMonthly: salM } : {}), ...(salD.length ? { salDots: salD } : {}),
             ...(snap ? { snap } : {}),
             dots: (dots[k] || []).sort((a, b) => a[0] - b[0]),
             ...(ownNow4 ? { dots4: (dots4[k] || []).sort((a, b) => a[0] - b[0]) } : {}),
             ...(grnTop[k] ? { grnTop: grnTop[k] } : {}) };
  }).filter((it) => it.own || it.imp);
  if (!list.length) return null;
  // ordered by how many voters put the issue in their top three
  list.sort((a, b) => (b.imp?.v ?? -1) - (a.imp?.v ?? -1));
  // ---- what matters to whom: RedBridge's tables by group
  const gRows = {};                              // set|group|issue → rows
  let gHouse = null, gNewest = null;
  for (const w of F.salienceGroups || []) {
    const p = pollOf(w);
    const mid = midMs(p || w), n0 = rowN(p || { sample: w.sample, sampleEff: w.sampleEff });
    for (const [k, dims] of Object.entries(w.issues)) for (const [set, gs] of Object.entries(dims)) {
      if (!ISSUE_GROUP_SETS.some((s) => s.id === set)) continue;
      for (const [g, v] of Object.entries(gs)) {
        const share = issueGroupShare(set, g, p);
        if (!share) continue;
        (gRows[set + "|" + g + "|" + k] ||= []).push({ mid, x: v.r1 + v.r2 + v.r3, n: n0 * share, firm: w.pollster, date: w.date });
      }
    }
    if (inWin(mid)) { gHouse = w.pollster; if (!gNewest || w.date > gNewest) gNewest = w.date; }
  }
  // the trend table's window: waves touched down since election day itself
  const elect0 = new Date(ELECTION.date).getTime();
  const groupTabs = ISSUE_GROUP_SETS.map((s) => {
    const keys = Object.keys(gRows).filter((key) => key.startsWith(s.id + "|"));
    // the groups and issues the window holds, in the order the house prints them
    const inw = keys.filter((key) => gRows[key].some((r) => inWin(r.mid)));
    // the newest in-window wave's own printed order first, then anything older
    const newestW = (F.salienceGroups || []).filter((w) => inWin(midMs(pollOf(w) || w)))
      .sort((a, b) => (a.date < b.date ? 1 : -1))[0];
    const printed = newestW ? Object.keys(Object.values(newestW.issues)[0]?.[s.id] || {}) : [];
    const seenNow = new Set(inw.map((key) => key.split("|")[1]));
    const groupsSeen = [...new Set([...printed.filter((g) => seenNow.has(g)), ...seenNow])];
    const issuesSeen = list.map((it) => it.id).filter((k) => inw.some((key) => key.endsWith("|" + k)))
      .concat([...new Set(inw.map((key) => key.split("|")[2]))].filter((k) => !ISSUE_SHARED.includes(k)));
    if (!groupsSeen.length || !issuesSeen.length) return null;
    const cells = Object.fromEntries(groupsSeen.map((g) => [g, Object.fromEntries(issuesSeen.map((k) => {
      const e = gRows[s.id + "|" + g + "|" + k] && weightedWithSe(nowcastPts(gRows[s.id + "|" + g + "|" + k], null, refNow, SPARSE_K));
      return [k, e ? { v: r1(e.v), ci: r1(1.96 * e.se) } : null];
    }))]));
    /* the trend table's raw series: this house's waves since the election as
       [decimal-year x, share, effective n], per group per issue; all-voters
       takes the group house's own line, as the table's row does (never the
       pooled one above) */
    const trOf = (rs) => (rs || []).filter((r) => r.mid >= elect0).map((r) => [r2(dx(r.date)), r1(r.x), Math.round(r.n)]);
    const tr = {
      all: Object.fromEntries(issuesSeen.map((k) => [k, trOf((salRows[k] || []).filter((r) => r.firm === gHouse))])),
      g: Object.fromEntries(groupsSeen.map((g) => [g, Object.fromEntries(issuesSeen.map((k) => [k, trOf(gRows[s.id + "|" + g + "|" + k])]))])),
    };
    return { id: s.id, label: s.label, groups: groupsSeen, issues: issuesSeen, cells, tr };
  }).filter(Boolean);
  wavesIn.sort((a, b) => a.d - b.d);
  /* the group table's all-voters row: the group house's own reading, never
     the pooled one above – its groups average to its figure, not the pool's */
  const gAll = {};
  for (const k of new Set(groupTabs.flatMap((t) => t.issues))) {
    const e = salRows[k] && currentReading(salRows[k].filter((r) => r.firm === gHouse), null, SPARSE_K);
    if (e) gAll[k] = { v: e.v, ci: e.ci95 };
  }
  // the largest lean taken off a three-way share today, from a house with a poll in the window (the Info entry)
  let leanMax = null;
  for (const it of list) if (it.own && ISSM && ISSM.ownership[it.id]) for (const f of new Set(own[it.id].alp.filter((r) => inWin(r.mid)).map((r) => r.firm))) {
    const ls = ISSM.ownership[it.id].leanShares(f);
    if (ls) for (const q of OWN3) if (Math.abs(ls[q]) >= 0.05 && (!leanMax || Math.abs(ls[q]) > Math.abs(leanMax.v))) leanMax = { house: houseName(f), party: q, issue: it.id, v: ls[q] };
  }
  /* credited: the houses with a poll in the window, and each house whose
     newest poll sets the grey bars' level through its gap to the other,
     even once that poll has left the window (Ipsos's, for part of each month) */
  const salCredit = [...new Map(list.flatMap((it) => (it.imp?.gap ? it.imp.by : []).map((b) => [b.house, b]))).values()];
  /* Enrich the archive rows' iss payloads (hung on their rows in §5i) with
     what the expanded poll's "How it counts" rail quotes: whether the wave
     sits in the window today's estimate draws on, and this house's measured
     lean on the figure the rail headlines. Ownership takes the leading
     party's share lean (the ownHE estimator above); salience takes the
     pair's wording gap, oriented so this house's reading minus the other's
     is the sign (pairLeanFor splits it half each – the rail prints this
     house's half). SEC Newgate's concerns bank and every house's raw
     as-filed shares aren't pooled series, so their rows carry no lean. */
  /* …two passes, one per question family: a wave that asked both (every
     RedBridge and Ipsos wave) collects both leans onto the one plus. The w
     flag says the wave counts toward today's estimate in AT LEAST ONE
     family, mirroring the pooling above: salience waves always pool,
     ownership waves only when some issue asked the three-way figures. */
  for (const w of F.salience) {
    const iss = ISS_BY.get(w.date + "|" + w.pollster);
    if (!iss || !iss.top || !iss.sal) continue;
    const p = pollOf(w) || { date: w.date, dateStart: w.dateStart };
    const plus = iss.plus || (iss.plus = { w: inWin(midMs(p)) ? 1 : 0 });
    const g = ISSM && ISSM.salience[iss.top] ? ISSM.salience[iss.top].gap : null;
    if (g != null && (w.pollster === "RedBridge/Accent" || w.pollster === "Ipsos")) plus.pair = w.pollster === "RedBridge/Accent" ? g : r1(-g);
  }
  for (const w of F.ownership) {
    const iss = ISS_BY.get(w.date + "|" + w.pollster);
    if (!iss || !iss.own) continue;
    const p = pollOf(w) || { date: w.date, dateStart: w.dateStart };
    const used = ISSUE_SHARED.some((k) => { const s = w.issues[k];
      return s && s.alp != null && s.lnp != null && s.onp != null; });
    const plus = iss.plus || (iss.plus = { w: used && inWin(midMs(p)) ? 1 : 0 });
    const k = iss.top, sh = k && w.issues[k];
    if (sh && OWN3.every((q) => sh[q] != null)) {
      const q = OWN3.reduce((a, b) => (sh[b] > sh[a] ? b : a));
      const ls = ISSM && ISSM.ownership[k] ? ISSM.ownership[k].leanShares(w.pollster) : null;
      const v = ls ? ls[q] : 0;
      plus.lead = q;
      if (Math.abs(v) >= 0.05) plus.lean = r1(v);
    }
  }
  return {
    window: SPARSE_K.label, parties: OWN3, list, labels: F.issues, leanMax, snapYm: SNAP0,
    houses: creditHouses([...wavesIn.map((r) => ({ f: houseName(r.w.pollster), t: Date.parse(r.w.date) })),
                          ...salCredit.filter((b) => !wavesIn.some((r) => houseName(r.w.pollster) === b.house))
                            .map((b) => ({ f: b.house, t: Date.parse(b.date) }))], (r) => r.f, (r) => r.t),
    // the polls the window holds, newest first (the Info entry's working)
    polls: wavesIn.map(({ w, p }) => ({
      pollster: houseName(w.pollster),
      dateLabel: fwLabel(p.dateStart, p.date), source: w.source || null,
      options: w.options || null,
    })),
    groups: groupTabs.length ? { tabs: groupTabs, house: houseName(gHouse), all: gAll,
                                 newest: gNewest, window: SPARSE_K.label } : null,
    whom: issuesByGroup(F, pollOf, list),
    trust: trustByGroup(F, pollOf, list),
  };
})();
/* The issues' long view (build.mjs's issues-history sidecar, fetched when a
   window behind this term opens): per issue, what matters month by month as
   far back as any poll reaches, with every reading moved onto the line, and
   Labor's share of those naming Labor or the Coalition, month by month, with
   each poll's printed two-way share. */
export const ISSUES_HIST = ISSM ? {
  issues: Object.fromEntries(ISSUE_SHARED.map((k) => [k, {
    sal: ISSM.salience[k] ? { months: ISSM.salience[k].months, dots: ISSM.salience[k].dots } : null,
    own: ISSM.ownership[k] ? { months: ISSM.ownership[k].months2, dots: ISSM.ownership[k].dots2 } : null,
  }])),
} : null;
if (issues) {
  // three-way shares are shares of one whole: a pooled set that doesn't make 100 is a bug
  for (const it of issues.list) if (it.own) {
    const t = OWN3.reduce((a, q) => a + it.own.v[q], 0);
    if (Math.abs(t - 100) > 0.3) throw new Error(`issues: ${it.id} three-way shares sum to ${t}`);
  }
  for (const it of issues.list) if (it.own4) {
    const t = [...OWN3, "grn"].reduce((a, q) => a + it.own4.v[q], 0);
    if (Math.abs(t - 100) > 0.3) throw new Error(`issues: ${it.id} four-way shares sum to ${t}`);
    for (const m of it.monthly4) {
      const s = m.slice(1, 5).reduce((a, v) => a + v, 0);
      if (Math.abs(s - 100) > 0.4) throw new Error(`issues: ${it.id} ${m[0]} four-way shares sum to ${s}`);
    }
  }
}
