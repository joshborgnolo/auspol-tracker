/* decidedness.mjs: Undecided voters, soft votes, and how firm each party's support is. */
import fs from "node:fs";
import path from "node:path";
import { outOfNationalScope } from "../cycle-scope.mjs";
import { fitUndecided, mean as pmMean, quant as pmQuant } from "../newtracker/primary-model.mjs";
import { ROOT, JUR, ELECTIONS, POLLS, noAggPoll, cyclePolls, mx, dx, ymOf, r1, r2, ELECTION, LATEST_ISO, refNow, MONTHS, fwLabel } from "./polls.mjs";
import { HL_DEFF, rowN, midMs, ddays, AGE_SHARE, SPARSE_K, currentReading, pmDay } from "./averages.mjs";
import { creditHouses } from "./leaders.mjs";
import { undecidedOf } from "./poll-parts.mjs";

/* ---- 5c. undecided ------------------------------------------------------
   The share who say they can't say who they'd vote for. It is published
   BESIDE the primaries, not inside them – a Roy Morgan wave reading 27/27/21
   has already set these people aside, which is why its shares sum to 100 –
   so the tracker was dropping the one number that says how much of the
   electorate is not yet in the figures above. Soft support is what a third
   party surging is made of, so this is worth its own line.

   One house asks it weekly, which is a series, not an aggregate: no house
   effect is estimable against a single publisher, so this is a plain monthly
   mean of published readings and the panel says whose. A wave that published
   no figure is absent rather than zero. */
/* The panel's five lines, three undecided questions on one chart and two
   pollsters' soft shares on the other. Each line is ONE question, never an
   average of two:
     first   "Asked once": can't say, and the pollster asks no follow-up
             (Roy Morgan, Spectre)
     leaner  "After a follow-up": still can't say after being asked which
             party they lean to (Newspoll, RedBridge, DemosAU, Essential,
             Fox & Hedgehog)
     tpp     "After preferences": won't choose between Labor and the
             Coalition when asked which they'd put higher (Spectre) – it also
             counts minor-party voters who won't rank the two majors
     soft    Resolve's soft share: named a party but not firm in it
     softRB  RedBridge's soft plus very soft: not solid
   Until 2026-11-23 the soft chart drew ONE monthly average of Resolve (about
   26%) and RedBridge (about 50%): two questions twenty-five points apart, so
   the line fell to Resolve's level in every month RedBridge skipped (July
   and August 2025, September 2026) and climbed back when it reported – dips
   the voters never made, and a "risen significantly" verdict built on them.
   After preferences was the same kind of average, of Spectre (11–13%) and
   Essential (4–7%), so it leapt to 13 in any month only Spectre reported.
   Essential's two-party shortfall stays in its own poll's detail: it is its
   primary undecided again (within a point every month, already on the
   follow-up line), not an answer to a preference question. Each line
   carries its own colour token, so no two lines are told apart by a dash. */
const UNDECIDED_BASES = [
  { id: "first", kind: "und", label: "Asked once", color: "var(--dec-once)",
    note: "can’t say who they would vote for, and the pollster asks no follow-up – set aside before the shares are reported" },
  { id: "leaner", kind: "und", label: "After a follow-up", color: "var(--dec-leaner)",
    note: "still can’t say after a follow-up asking which party they lean to – treatment in the published vote figures varies by house" },
  { id: "tpp", kind: "und", house: "Spectre Strategy", label: "After preferences", color: "var(--dec-pref)",
    note: "won’t choose between Labor and the Coalition when asked which they would put higher, including some who named a minor party" },
  { id: "soft", kind: "soft", house: "Resolve", label: "Resolve", color: "var(--dec-resolve)",
    note: "named a party but call their vote soft, not firm (Resolve asks everyone; no undecided option)" },
  { id: "softRB", kind: "soft", house: "RedBridge/Accent", label: "RedBridge", color: "var(--dec-redbridge)",
    note: "named a party or a lean but call their vote soft or very soft, not solid" },
];
const decidedHistoryPolls = JUR ? [] : Object.entries(cyclePolls).flatMap(([term, rows]) => rows.filter((p) => !outOfNationalScope(p)).map((p) => ({
  ...p,
  pollster: p.firm === "Resolve Strategic" ? "Resolve" : p.firm === "RedBridge Group" ? "RedBridge/Accent" : p.firm,
  decidedTerm: +term,
})));
const undecidedRowsFor = (rows) => rows.flatMap((p) => [
  /* undecidedOf's "tpp" basis (Essential's two-party shortfall) stays in the
     poll's own detail: it is the same undecided voters as its primary */
  ...(undecidedOf(p) && undecidedOf(p).basis !== "tpp" ? [{ p, u: undecidedOf(p) }] : []),
  ...(p.undecidedLeaner != null ? [{ p, u: { v: p.undecidedLeaner, basis: "leaner" } }] : []),
  ...(p.pollster === "Essential" && p.undecidedIn != null
    ? [{ p, u: { v: p.undecidedIn, basis: "leaner" } }] : []),
  /* Spectre's undecided on its Labor-v-Coalition preference question.
     `lnponp` is a legacy key name: it holds the FIRST contest Spectre prints,
     Labor v Coalition (extract-spectre.mjs; the ledger labels it so), not
     Coalition v One Nation; alponp, its Labor-v-One Nation contest, stays in
     the poll detail. */
  ...(p.tpp_undecided?.lnponp != null
    ? [{ p, u: { v: p.tpp_undecided.lnponp, basis: "tpp" } }] : []),
  /* RedBridge's non-solid share of its decided-plus-leaner vote intention,
     its own line (softRB). Spectre's two-way soft share also includes
     unresolved undecideds, so it stays out; this adds to the panel series,
     never the per-poll ledger. */
  ...(p.pollster === "RedBridge/Accent" && Number.isFinite(p.firmness?.all?.[1]) && Number.isFinite(p.firmness?.all?.[2])
    ? [{ p, u: { v: p.firmness.all[1] + p.firmness.all[2], basis: "softRB" } }] : []),
]).filter((r) => !noAggPoll(r.p));
const undecidedRows = undecidedRowsFor(POLLS);
const makeUndecidedSeries = (b, rows) => {
  const rs = rows || undecidedRows.filter((r) => r.u.basis === b.id);
  if (!rs.length) return null;
  const polls = rs.map(({ p, u }) => ({
    x: dx(p.date), ym: ymOf(p.date), pollster: p.pollster,
    dateLabel: fwLabel(p.dateStart, p.date), released: p.date,
    sample: p.sample ?? null,
    /* rowN's effective-sample rule must see sampleEff on the mapped row too:
       without it the monthly means below weight a sampleEff wave (Essential
       files one) by its raw sample while the panel's nowcast weighs the same
       wave by sampleEff×HL_DEFF - one measure, two weights */
    ...(p.sampleEff != null ? { sampleEff: p.sampleEff } : {}),
    v: u.v, basis: b.id,
  })).sort((a, b2) => a.x - b2.x);
  const monthly = MONTHS.map((ym) => {
    const m = polls.filter((d) => d.ym === ym);
    if (!m.length) return null;
    let sw = 0, swx = 0;
    for (const r of m) { const n = rowN(r); sw += n; swx += n * r.v; }
    return { ym, x: mx(ym), v: r1(swx / sw), k: m.length };
  }).filter(Boolean);
  const last = polls[polls.length - 1];
  const prev = [...polls].reverse().find((d) => d.pollster === last.pollster && d.x < last.x);
  const vals = polls.map((d) => d.v);
  /* The figure the tile quotes, built as the headline is: the six-week
     nowcast (a sparse measure, with different houses on different bases), and
     the same a month earlier. It used to be the newest single poll, which put
     one DemosAU wave's "1%" beside a line sitting near 4.5. No house
     adjustment: each house's undecided share is its own question's answer,
     not a lean on a shared one. Null when the window holds no poll. */
  const now = currentReading(rs.map(({ p, u }) => ({ mid: midMs(p), x: u.v, n: rowN(p), firm: p.pollster })),
                             null, SPARSE_K);
  return {
    id: b.id, kind: b.kind, label: b.label, note: b.note, color: b.color, ...(b.house ? { house: b.house } : {}),
    houses: creditHouses(polls, (d) => d.pollster, (d) => Date.parse(d.released)),
    polls, monthly, n: polls.length,
    lo: Math.min(...vals), hi: Math.max(...vals),
    latest: { v: last.v, firm: last.pollster, released: last.released, field: last.dateLabel,
              chg: prev ? r1(last.v - prev.v) : null, refDate: prev ? prev.released : null },
    now,
  };
};
const undecidedSeries = UNDECIDED_BASES.map((b) => makeUndecidedSeries(b)).filter(Boolean);
const decidedHistoryGroups = (keep, mapWave) => {
  const groups = new Map();
  for (const p of decidedHistoryPolls) {
    if (!keep(p)) continue;
    if (!groups.has(p.decidedTerm)) groups.set(p.decidedTerm, []);
    groups.get(p.decidedTerm).push(mapWave(p));
  }
  return [...groups.entries()].map(([year, waves]) => ({ year, waves: waves.sort((a, b) => a.x - b.x) })).sort((a, b) => a.year - b.year);
};
/* the past terms' soft lines, one per house and term, fitted like today's
   (fitSoftLine below; past polls do not change, so the fits are cheap and
   stable). Each term's line runs from its house's first poll to its last. */
const SOFT_HIST_BASES = UNDECIDED_BASES.filter((b) => b.kind === "soft");
const decidedSoftHistory = (() => {
  const terms = [];
  const elections = Object.values(ELECTIONS).filter((e) => e && e.date).map((e) => e.date).sort();
  const rows = undecidedRowsFor(decidedHistoryPolls).filter((r) => SOFT_HIST_BASES.some((b) => b.id === r.u.basis));
  for (const year of [...new Set(rows.map((r) => r.p.decidedTerm))].sort()) {
    const to = elections.find((d) => +d.slice(0, 4) === year), from = elections[elections.indexOf(to) - 1];
    if (!to || !from) continue;
    for (const b of SOFT_HIST_BASES) {
      const rs = rows.filter((r) => r.p.decidedTerm === year && r.u.basis === b.id && r.p.date > from && r.p.date < to);
      if (!rs.length) continue;
      const polls = rs.map(({ p, u }) => ({
        x: dx(p.date), ym: ymOf(p.date), pollster: p.pollster,
        dateLabel: fwLabel(p.dateStart, p.date), released: p.date,
        sample: p.sample ?? null, ...(p.sampleEff != null ? { sampleEff: p.sampleEff } : {}),
        v: u.v, basis: b.id,
      })).sort((q, r) => q.x - r.x);
      /* fewer than four polls make no line (RedBridge's three before the
         2025 election): they stay on the chart as dots */
      const fit = rs.length >= 4 ? fitSoftLine(rs, { from, to, seed: 20261123 + year + (b.id === "soft" ? 0 : 1), first: true }) : null;
      terms.push({ year, id: b.id, house: b.house, label: b.label, color: b.color, houses: [b.house], polls,
        monthly: fit ? fit.months.map((m) => ({ ym: m.ym, x: mx(m.ym), v: r1(m.v), lo: r1(m.lo), hi: r1(m.hi) })) : [] });
    }
  }
  return { terms };
})();
/* Resolve's "not firm" share by age band (polls.json `softAge`), for the
   Undecided panel's By age view: every wave, the pooled current figure (its
   last SOFT_AGE_POOL waves) and the same pool over the term's first waves,
   which the change sentence compares against. Resolve files no age-band
   counts, so each band's base is the wave's effective sample times the
   band's share of adults (ABS 2021 Census: 18–34 29.5%, 35–54 33.4%, 55+
   37.1% of those 18 and over) – the weighting Resolve's sample is drawn to.
   The 95% margin is binomial on the pooled base. */
const SOFT_AGE_POOL = 3;
const softAgeWaveOf = (p) => ({
  x: dx(p.date), ym: ymOf(p.date), released: p.date, dateLabel: fwLabel(p.dateStart, p.date),
  pollster: p.pollster, sample: p.sample ?? null,
  soft: { ...p.softAge },
  n: Object.fromEntries(Object.keys(AGE_SHARE).map((k) => [k, Math.round(rowN(p) / HL_DEFF * AGE_SHARE[k])])),
});
const softAgeWaves = POLLS.filter((p) => p.softAge).sort((a, b) => (a.date < b.date ? -1 : 1)).map(softAgeWaveOf);
const decidedAgeHistory = decidedHistoryGroups((p) => p.softAge, softAgeWaveOf);
const softAgePooled = (ws) => Object.fromEntries(Object.keys(AGE_SHARE).map((k) => {
  let sn = 0, snv = 0;
  for (const w of ws) { sn += w.n[k]; snv += w.n[k] * w.soft[k]; }
  if (!sn) return [k, { v: null, ci95: null, n: 0 }];
  const v = snv / sn, q = v / 100;
  return [k, { v: r1(v), ci95: r1(196 * Math.sqrt(q * (1 - q) / sn)), n: Math.round(sn) }];
}));
const softAge = softAgeWaves.length >= 2 * SOFT_AGE_POOL ? (() => {
  const last = softAgeWaves.slice(-SOFT_AGE_POOL), first = softAgeWaves.slice(0, SOFT_AGE_POOL);
  return {
    houses: creditHouses(softAgeWaves, (w) => w.pollster, (w) => Date.parse(w.released)),
    waves: softAgeWaves,
    pool: SOFT_AGE_POOL,
    now: { from: last[0].dateLabel, to: last[SOFT_AGE_POOL - 1].dateLabel, ...softAgePooled(last) },
    base: { from: first[0].dateLabel, to: first[SOFT_AGE_POOL - 1].dateLabel, ...softAgePooled(first) },
  };
})() : null;
/* ---- 5bm. the decidedness lines on the model (federal) -------------------
   Every line is the primary model with two categories (primary-model.mjs
   fitUndecided). The two undecided questions pool their pollsters: each
   pollster's lean on the question (its own wording) drifts, the regular
   pollsters average zero, each counting once, and the band is the
   posterior's. This replaced a monthly average whose level jumped with
   whichever pollsters reported that month (RedBridge reads 1.6 above the
   average pollster after its leaner, Fox & Hedgehog 2.0 below). After
   preferences and the two soft lines are one house each, so the same model
   there is a smoother of that
   house's own polls with no lean: each poll is a sample (its effective
   size, its rounding), the share drifts a little a day, and a month with no
   poll is interpolated, never a jump. Each tile's figure, its change on a
   month and since the term's first month come from the same draws. Past
   terms' undecided lines are fitted the same way, term by term, by
   .build/build-undecided-history.mjs into data/undecided-history-model.json
   (their polls do not change), read here for the panel's window; past soft
   lines are fitted here (decidedSoftHistory). */
function termMonths(from, to) {
  const t0 = pmDay(from), t1 = pmDay(to), out = [];
  for (let d = new Date(from.slice(0, 7) + "-01T00:00:00Z"); ; d.setUTCMonth(d.getUTCMonth() + 1)) {
    const ym = d.toISOString().slice(0, 7);
    if (pmDay(ym + "-01") > t1) break;
    const mid = Math.min(pmDay(ym + "-15"), t1);
    if (mid > t0) out.push({ ym, day: mid });
  }
  return out;
}
function fitSoftLine(rows, { from, to, seed, pairs = [], first = false, nDraw = 2000 }) {
  const readings = rows.map(({ p, u }, i) => {
    const s0 = pmDay(p.dateStart || p.date), e = pmDay(p.date);
    return { house: p.pollster, day: Math.round((s0 + e) / 2), n: rowN(p) / HL_DEFF, und: u.v, idx: i };
  }).sort((a, b) => a.day - b.day);
  if (readings.length < 4) return null;
  let months = termMonths(from, to);
  /* a past term's line spans its house's polls only */
  if (first) months = months.filter((m) => m.day >= readings[0].day - 15 && m.day <= readings[readings.length - 1].day + 15);
  return fitUndecided(readings, { t0: pmDay(from), t1: pmDay(to), months, pairs: pairs.length ? pairs : [], seed, max: 100, nDraw });
}
const UNDM = JUR ? null : (() => {
  const tStart = Date.now();
  const t0 = pmDay(ELECTION.date), t1 = pmDay(LATEST_ISO);
  const months = MONTHS.map((ym) => ({ ym, day: ym === LATEST_ISO.slice(0, 7) ? t1 : Math.min(pmDay(ym + "-15"), t1) })).filter((m) => m.day > t0);
  const out = {};
  UNDECIDED_BASES.forEach((b, bi) => {
    const id = b.id;
    const readings = undecidedRows.filter((r) => r.u.basis === id && !/^EMRS/.test(r.p.pollster)).map(({ p, u }, i) => {
      const s = pmDay(p.dateStart || p.date), e = pmDay(p.date);
      return { house: p.pollster, day: Math.round((s + e) / 2), n: rowN(p) / HL_DEFF, und: u.v, idx: i };
    }).sort((a, b2) => a.day - b2.day);
    if (readings.length < 4) return;
    const firstMonth = months.find((m) => m.day >= readings[0].day) || months[0];
    const fit = fitUndecided(readings, { t0, t1, months, pairs: [[t1, t1 - 30], [t1, firstMonth.day]],
      seed: 20261126 + bi, max: b.kind === "soft" ? 100 : 50 });
    if (fit) out[id] = { ...fit, firstYm: firstMonth.ym };
  });
  console.log(`decidedness model: ${Object.entries(out).map(([id, f]) => `${id} ${r1(f.now.v)} [${r1(f.now.lo)}, ${r1(f.now.hi)}] (${f.n} polls, zero ${f.core.join("/") || "–"})`).join(" | ")} in ${((Date.now() - tStart) / 1000).toFixed(1)}s`);
  return out;
})();
for (const s of undecidedSeries) {
  const f = UNDM && UNDM[s.id];
  if (!f) continue;
  const [mo, since] = f.pairs;
  s.monthly = f.months.map((m) => ({ ym: m.ym, x: mx(m.ym), v: r1(m.v), lo: r1(m.lo), hi: r1(m.hi), ci: r1(m.ci),
    k: s.polls.filter((d) => d.ym === m.ym).length }));
  s.now = { v: r1(f.now.v), ci95: r1(f.now.ci), lo: r1(f.now.lo), hi: r1(f.now.hi), n: s.polls.filter((d) => ddays(refNow, Date.parse(d.released)) <= SPARSE_K.window).length,
    chg: r1(mo.v), changeCi95: r1(mo.ci), changeSig: mo.lo > 0 || mo.hi < 0, pUp: r2(mo.pUp),
    since: { from: f.firstYm, chg: r1(since.v), lo: r1(since.lo), hi: r1(since.hi), sig: since.lo > 0 || since.hi < 0, pUp: r2(since.pUp) },
    model: true };
  /* a one-house line has no lean to report: its pollster IS its zero */
  if (!s.house) {
    s.leans = Object.fromEntries(Object.entries(f.leans).map(([h, l]) => [h, { v: r1(l.v), lo: r1(l.lo), hi: r1(l.hi) }]));
    s.zero = f.core;
  }
  s.model = true;
}
/* The gaps between the undecided lines today, from the fits' draws paired
   at random (the fits are independent), each significant when its 95%
   interval excludes zero:
     tpp − first     after preferences over asked once: the voters who can
                     name a party but won't rank Labor against the Coalition
                     (Spectre asks both of the same voters, and its lean on
                     asked once is about zero)
     first − leaner  asked once over after a follow-up: a follow-up can only
                     shrink a pollster's own undecided share, but different
                     pollsters ask each way, so this gap also carries how
                     differently they poll – the panel says so */
const gapOf = (a, b) => {
  const A = UNDM && UNDM[a], B = UNDM && UNDM[b];
  if (!A || !B || !A.nowDraws || !B.nowDraws) return null;
  const n = Math.min(A.nowDraws.length, B.nowDraws.length), d = new Float64Array(n);
  for (let i = 0; i < n; i++) d[i] = A.nowDraws[i] - B.nowDraws[(i * 7919) % n];
  const lo = pmQuant(d, 0.025), hi = pmQuant(d, 0.975), v = pmMean(d);
  return { a, b, v: r1(v), lo: r1(lo), hi: r1(hi), sig: lo > 0 || hi < 0 };
};
const undecidedGaps = [gapOf("tpp", "first"), gapOf("first", "leaner")].filter(Boolean);
/* the past terms' modelled lines (build-undecided-history.mjs) and the polls
   behind them, for the panel's window; federal only */
const undecidedHistory = JUR ? null : (() => {
  let M = null, W = null;
  try { M = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "undecided-history-model.json"), "utf8")); } catch { return null; }
  try { W = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "undecided-history.json"), "utf8")); } catch { return null; }
  const polls = W.waves.filter((w) => w.und > 0 && (w.basis === "first" || w.basis === "leaner") && w.end < ELECTION.date)
    .map((w) => ({ x: dx(w.end), v: w.und, basis: w.basis, pollster: w.house, dateLabel: fwLabel(w.start, w.end), released: w.end, sample: w.n ?? null }));
  return { terms: M.terms, polls, built: M.built, src: M.src || null };
})();
export const undecided = undecidedSeries.length ? {
  series: undecidedSeries,
  ...(undecidedHistory ? { history: undecidedHistory } : {}),
  ...(undecidedGaps.length ? { gaps: undecidedGaps } : {}),
  softAge,
  n: undecidedRows.length,
  houses: creditHouses(undecidedRows, (r) => r.p.pollster, (r) => Date.parse(r.p.date)),
} : null;

/* ---- 5c2. how firm each party's vote is ------------------------------------
   RedBridge/Accent's vote-softness table (polls.json `firmness`): for all
   voters and each party's voters, the share who are solid (certain they will
   vote that way), soft (may change) and very soft (undecided until prompted,
   or will probably change). The panel quotes the solid share – "certain of
   their vote" – per party.
   One house, monthly, so like the undecided lines this is that house's own
   series, not an aggregate. The current figure pools its last FIRM_POOL
   waves, each weighted by the party's effective respondents in it (the
   wave's effective sample times the party's primary), because one wave's
   One Nation or Greens cell rests on a hundred to three hundred people. The
   95% margin is binomial on that pooled base. The "Other" group is the row's
   independents and minor parties (RedBridge files them all under `ind`).
   Spectre's [firm, soft] pairs emit for its own poll detail, but stay out of
   this pool: its national soft share explicitly adds undecided voters and
   its chart has neither RedBridge's three categories nor an Other cohort. */
const FIRM_POOL = 3;
const FIRM_PARTIES = ["alp", "lnp", "onp", "grn", "oth"];
const firmRows = POLLS.filter((p) => p.pollster === "RedBridge/Accent" && p.firmness).sort((a, b) => (a.date < b.date ? -1 : 1));
const firmShare = (p, k) => (k === "oth" ? (p.ind ?? 0) + (p.oth ?? 0) : p[k]);
const firmWaveOf = (p) => {
  const eff = rowN(p) / HL_DEFF;
  const solid = {}, n = {};
  for (const k of ["all", ...FIRM_PARTIES]) {
    const v = p.firmness[k]?.[0];
    const share = k === "all" ? 100 : firmShare(p, k);
    if (!Number.isFinite(v) || !Number.isFinite(share) || share <= 0) continue;
    solid[k] = v;
    n[k] = Math.round(eff * share / 100);
  }
  return {
    x: dx(p.date), ym: ymOf(p.date), released: p.date, dateLabel: fwLabel(p.dateStart, p.date),
    pollster: p.pollster, sample: p.sample ?? null, solid, n,
    ...(p.firmnessNote ? { methodNote: p.firmnessNote } : {}),
    ...(p.decidedTerm && (p.firmnessSource || p.releaseUrl) ? { source: p.firmnessSource || p.releaseUrl } : {}),
  };
};
const firmWaves = firmRows.map(firmWaveOf);
const firmPooled = (ws) => Object.fromEntries(["all", ...FIRM_PARTIES].map((k) => {
  let sn = 0, snv = 0;
  for (const w of ws) {
    if (!Number.isFinite(w.solid[k]) || !(w.n[k] > 0)) continue;
    sn += w.n[k]; snv += w.n[k] * w.solid[k];
  }
  // a pool where no pooled wave filed the cohort's base (a wave can carry no
  // ind/oth at all, and "oth" derives from them) divides by zero - stay
  // absent (the usual null-for-no-figure contract) instead of printing NaN
  if (!sn) return [k, { v: null, ci95: null, n: 0 }];
  const v = snv / sn, q = v / 100;
  return [k, { v: r1(v), ci95: r1(196 * Math.sqrt(q * (1 - q) / sn)), n: Math.round(sn) }];
}));
export const firmness = firmWaves.length >= FIRM_POOL ? (() => {
  const pool = firmWaves.slice(-FIRM_POOL);
  return {
    houses: creditHouses(firmWaves, (w) => w.pollster, (w) => Date.parse(w.released)),
    waves: firmWaves,
    pool: FIRM_POOL,
    now: { from: pool[0].dateLabel, to: pool[pool.length - 1].dateLabel, ...firmPooled(pool) },
    // the term's first waves, pooled the same way, for the change sentence
    base: { from: firmWaves[0].dateLabel, to: firmWaves[FIRM_POOL - 1].dateLabel, ...firmPooled(firmWaves.slice(0, FIRM_POOL)) },
  };
})() : null;
const decidedFirmHistory = decidedHistoryGroups((p) => p.pollster === "RedBridge/Accent" && p.firmness, firmWaveOf);
export const decidednessHistory = JUR ? null : {
  soft: decidedSoftHistory,
  softAge: { pool: SOFT_AGE_POOL, terms: decidedAgeHistory },
  firmness: { pool: FIRM_POOL, terms: decidedFirmHistory },
};
