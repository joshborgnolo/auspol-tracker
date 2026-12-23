/* averages.mjs: House effects, and the monthly and trailing averages of the two-party and primary votes, on the
   poll averages and on the model. */
import { FLOW_3CNR, FP_ON, FP_ON_BAND } from "../newtracker/flows.mjs";
import { kalmanRun, kalmanFit } from "../newtracker/kalman.mjs";
import {
  tppRead, fitPrimary, anchorFrom, categoriesOf as pmCategories, stepOf as pmStep, PRIM_MISS, mean as pmMean, quant as pmQuant,
  PARTIES as PM_PARTIES,
} from "../newtracker/primary-model.mjs";
import { JUR, FLOW, impliedAlp2pp, POLLS, noAggPoll, ALT_BY, mx, dx, ymOf, r1, r2, mean, ELECTION, LATEST_ISO, refNow, MONTHS } from "./polls.mjs";

/* ---- house effects (shrunk mean deviation from local consensus) -------- */
export const HE_WINDOW = 28, SHRINK_K = 1.5, SAMPLE_CAP = 3000, LN2 = Math.log(2);
/* Design effect for a live national sample – the one value both engines
   use. The node estimator consumes it directly (rowN, seFloor); the page's
   discord engine reads it from latest.method.deff in the data asset so
   there is no hand-mirrored copy to drift. */
export const HL_DEFF = 1.6;
/* A poll's n on the derived scale. Where the house files a published
   effective sample size (polls.json `sampleEff` – Newspoll, YouGov,
   Essential, DemosAU, RedBridge/Accent and Fox & Hedgehog via APC methodology
   statements), that figure is
   already deflated by the house's own design effect; scale it back up by
   HL_DEFF so published and derived rows sit on the one convention, and the
   seFloor formula's `HL_DEFF * pq / p.n` reduces to pq/eff for a published
   row. Otherwise the standing convention: raw sample capped at 3000. */
export const rowN = (p) => (p && p.sampleEff != null)
  ? p.sampleEff * HL_DEFF
  : Math.min((p && p.sample) || 1200, SAMPLE_CAP);
export const midMs = (p) => (new Date(p.dateStart || p.date).getTime() + new Date(p.date).getTime()) / 2;
export const share2pp = (p) => (p.tpp_lnp != null && p.tpp_alp + p.tpp_lnp > 0) ? (p.tpp_alp / (p.tpp_alp + p.tpp_lnp)) * 100 : p.tpp_alp;
export const ddays = (a, b) => (a - b) / 86400000;
export const HL_WINDOW = 21, HL_HALF = 7, HL_TAPER = 14;
/* Adults' shares by age band and sex (ABS 2021 Census, those 18 and over):
   a subgroup's base when a house prints its cut but not the count behind
   it is the wave's effective sample times the group's share – the
   weighting the sample is drawn to. Undecided's By age view and the
   direction panel's group bands both size their margins this way. */
export const AGE_SHARE = { "18-34": 0.295, "35-54": 0.334, "55+": 0.371 };
export const SEX_SHARE = { Men: 0.49, Women: 0.51 };
/* Highway: recency decay alone would step from ~14% weight to nothing at the
   window's edge, so a big poll exiting overnight used to move the estimate
   discontinuously. Taper (half-cosine) runs from HL_TAPER days to zero at
   HL_WINDOW, so the edge fades instead of stepping. Shared by nowcastPts and
   the §8b show-working tables - one formula, one home. */
const taperW = (d) => (d <= HL_TAPER ? 1 : 0.5 * (1 + Math.cos(Math.PI * (d - HL_TAPER) / (HL_WINDOW - HL_TAPER))));
export const recencyW = (d) => Math.exp(-LN2 * d / HL_HALF) * taperW(d);
/* The two windows every current figure is read through. HEADLINE_K is the
   2PP's own. SPARSE_K doubles its window, half-life and taper for a measure
   polled about once a week or less – preferred PM, the One Nation split, the
   vote by group – where three weeks often holds one poll and sometimes none
   (the vote by group's 18–34 band, Apr–Sep 2026: no poll in the three weeks
   before 18 days of 176; in the six weeks before, none empty), so the same
   estimator still rests on several polls. Same shape, same taper; only the
   time scale differs. */
export const HEADLINE_K = { window: HL_WINDOW, weight: recencyW, label: "three weeks" };
const SPARSE_WINDOW = 2 * HL_WINDOW, SPARSE_HALF = 2 * HL_HALF, SPARSE_TAPER = 2 * HL_TAPER;
export const SPARSE_K = {
  window: SPARSE_WINDOW, label: "six weeks",
  weight: (d) => Math.exp(-LN2 * d / SPARSE_HALF)
    * (d <= SPARSE_TAPER ? 1 : 0.5 * (1 + Math.cos(Math.PI * (d - SPARSE_TAPER) / (SPARSE_WINDOW - SPARSE_TAPER)))),
};
export const tppRows = POLLS.filter((p) => p.tpp_alp != null && !noAggPoll(p)).map((p) => ({ ym: ymOf(p.date), mid: midMs(p), x: share2pp(p), n: rowN(p), firm: p.pollster, key: p.date + "|" + p.pollster }));
/* Implied 2PP eligibility for the AGGREGATE: a poll's primaries can only be
   read into the standing implied series through the flow table when it
   files a full primary set with no documented anomaly (sumNote) – a set
   that doesn't total ~100 can't be read through a 100-point flow table.
   One aggregate predicate, hoisted, because every consumer of the implied
   series (the rows below, the flow-drift join) must agree on which waves
   have one. The per-poll DISPLAY rule is wider – see impShow below. */
const onpOk = (p) => p.onp != null || !!(JUR && JUR.onpOptional && (p.ind != null || p.oth != null));
export const impOk = (p) => p.alp != null && p.lnp != null && p.grn != null && onpOk(p) && !p.sumNote;
/* Per-poll DISPLAY eligibility, wider than impOk (user calls 2026-10-03):
   a wave whose primaries miss 100 ONLY through a documented anomaly
   (sumNote – YouGov's
   undecided-inclusive OTH wave) still shows an implied 2PP in the tables:
   the anomaly is a publish-out artefact, not missing data. An UNDOCUMENTED
   sum failure still suppresses the figure – any other row whose primaries
   miss 100 is a bad row, and rdApFig keeps its "primaries don't add to
   100" tripwire for exactly that case. impShow gates ONLY the per-poll
   alpImp/alpOnImp fields; the aggregate stays impOk-strict, so anomalous
   waves never join the standing implied series. */
const PRIM_SUM_KEYS = ["alp", "lnp", "grn", "onp", "ind", "oth"];
const primSum = (p) => PRIM_SUM_KEYS.reduce((a, k) => a + (p[k] || 0), 0);
const impShow = (p) =>
  p.alp != null && p.lnp != null && p.grn != null && onpOk(p)
  && (!!p.sumNote || Math.abs(primSum(p) - 100) <= 2);
/* The rebase behind impShow: a documented-anomaly set (the only kind that
   fails the ±2 check and still displays) is scaled onto the 100-pt base
   first, so its implied figure sits on the whole-electorate scale –
   consistent with share2pp rescaling undecided-inclusive published pairs
   (Essential 48/47 → 50.5). */
const impShowRow = (p) => {
  const s = primSum(p);
  if (Math.abs(s - 100) <= 2) return p;
  const r = { ...p };
  PRIM_SUM_KEYS.forEach((k) => { if (p[k] != null) r[k] = p[k] * 100 / s; });
  return r;
};
/* One shared per-poll emitter: the archive individualPolls row and the
   Latest pollsterTable row must agree on which waves carry alpImp/alpOnImp,
   so both spread this helper. */
export const impFields = (p) => {
  /* impOut: a wave kept out of the standing implied series (impOk fails).
     The More menu's flow editor (pv-agg.js flowAgg) re-runs that series in
     the browser and must leave out exactly the waves the server does - a
     shown figure (impShow) is no test of that */
  const out = impOk(p) ? {} : { impOut: true };
  if (!impShow(p)) return out;
  const q = impShowRow(p);
  // the ALP-v-ON reading needs One Nation as a column of its own: folded into
  // "others" (onpOptional waves), its voters would be read as preferencing
  return { alpImp: r1(impliedAlp2pp(q)), ...(p.onp != null ? { alpOnImp: r1(impliedOn(q)) } : {}), ...out };
};
/* The frozen flow table for the ALP-v-ON PAIRING, in ALP-shares, with the
   set's own ± range: FP_ON / FP_ON_BAND, imported from flows.mjs, where the
   cells' provenance lives (built, not counted - no House count of an
   ALP-v-ON final pairing has ever run nationally; revised 2026-10-11).
       implied ALP v ON = alp + lnp·f_lnp + grn·f_grn + (ind+oth)·f_oth
   impliedOn is hoisted here beside impOk/impShow – the §1d SERIES takes
   impOk's waves, the per-poll chart cloud impShow's (impliedOn reads the
   same primary set) – because §1d and the individualPolls emitter run
   before §7d needs it. */
export const impliedOn = (p) =>
  p.alp + (p.lnp * FP_ON.lnp + p.grn * FP_ON.grn + ((p.ind || 0) + (p.oth || 0)) * FP_ON.oth);
/* Implied 2PP rows: each poll's primaries read through the single measured
   flow table in flows.mjs (AEC 2025, Event 31496). This series answers a
   different question than the published 2PP above – "what do these
   primaries mean at the flows the 2025 count actually observed?" – and on
   the page it is the DEFAULT basis: SINCE this term began the houses'
   published 2PPs split across allocation bases (previous-election,
   respondent-allocated, proprietary) whose industry mix doesn't move when
   real preference behaviour does, while reading every poll on ONE fixed
   table at least puts the level the flow table's own counted flows support
   next to every wave, comparably house to house and wave to wave. The
   published series stays complete beside it (tppRows → agg2pp →
   latest.alp2pp), the two bases are quoted side by side, and the toggle
   between them is the reader's. What a fixed table still cannot do is
   TRACK drift in real preference behaviour after 2025 – drift's home is
   §7c, and stale flows read as level error, not movement. The row carries
   its own ONP primary so §1c can re-price that one conversion cell per row
   (§1b's estimator never reads it). */
export const tppRowsSynth = POLLS
  .filter((p) => impOk(p) && !noAggPoll(p))
  .map((p) => ({ ym: ymOf(p.date), mid: midMs(p), x: impliedAlp2pp(p), n: rowN(p), firm: p.pollster, onp: p.onp, key: p.date + "|" + p.pollster }));
/* Implied ALP–ON rows: the same waves re-read under the ALP-v-ON frozen
   table (FP_ON, above) instead of the AEC count's. Like the classic implied
   series this answers a single fixed question – "what do these primaries
   mean at THE flow set the page quotes this pairing on?" – and on the page
   it is the pairing's DEFAULT basis, since no count exists to discipline
   the houses' uncoordinated allocations. The row also carries its own
   flow-table range bn: the set's ± uncertainties are LINEAR in the
   primaries (primaries·FP_ON_BAND), so a weighted monthly mean's range is
   just the n-weighted mean of its rows' ranges, which §1d lifts directly –
   no ratio, no simulation. */
export const tppRowsSynthOn = POLLS
  .filter((p) => impOk(p) && p.onp != null && !noAggPoll(p))
  .map((p) => ({ ym: ymOf(p.date), mid: midMs(p), x: impliedOn(p),
                 bn: p.lnp * FP_ON_BAND.lnp + p.grn * FP_ON_BAND.grn
                     + ((p.ind || 0) + (p.oth || 0)) * FP_ON_BAND.oth,
                 n: rowN(p), firm: p.pollster, key: p.date + "|" + p.pollster }));

/* A house effect is that pollster's lean AWAY FROM the cross-house consensus
   on that measure – never borrowed between measures, because a firm that
   leans Labor on the classic 2PP has no reason to lean the same way on an
   ALP-v-ON head-to-head or on a primary share. Each poll's deviation is
   measured against the n-weighted consensus of OTHER HOUSES' polls around it
   in time (±HE_WINDOW days, at least 3, same-stratum only). Those deviations are
   pooled with recency decay (HE_HALF-day half-life) and shrunk toward zero by
   SHRINK_K on the decayed count – as if the house's polls were joined by
   SHRINK_K more that sat exactly on the consensus. SHRINK_K was 8 until
   2026-09-28, when predicting each poll from the polls before it (Sep 2025 on,
   ~149 polls a measure) put the best value at 1–1.5 on the implied 2PP, every
   primary and the One Nation–Coalition gap: 1.5 cut the error 5–7% against 8.
   At 8 a house with five recent polls kept under 40% of its measured lean,
   and houses that poll often kept far more than those that don't, which
   reordered them. The lean is READ at the time it is
   applied: he.at(firm, t) is the house's lean as of t. A house whose method
   changes mid-cycle therefore settles on the new lean in a couple of months
   rather than being averaged with its old method forever – the all-time
   pooled constant this replaced was measurably wrong for exactly that
   (Essential −1.96 pooled vs −1.3 recent, Sep 2026) – and a stopped house's
   lean decays back toward zero as its evidence ages. estimable=false when
   nothing was measurable (a measure only two houses ask), so the caller falls
   back to a plain mean rather than a fabricated adjustment. */
export const HE_HALF = 90;                              // lean pooling half-life, days
export function houseEffectsFor(rows) {
  const devs = [];                               // { firm, mid, dev }
  for (const a of rows) {
    let sw = 0, swx = 0, k = 0;
    for (const b of rows) {
      if (b === a || Math.abs(ddays(b.mid, a.mid)) > HE_WINDOW) continue;
      // the consensus a poll is measured against is OTHER HOUSES' polls only
      // – a weekly house ringing three times in a window would otherwise
      // outvote everyone else, read its own level as consensus, and have its
      // measured lean shrunk toward zero by construction
      if (b.firm === a.firm) continue;
      // a stratified row only compares against its own stratum, so a different
      // question (approval vs favourability) or a different person in the same
      // office never enters the consensus it is measured against
      if (a.strat != null && b.strat !== a.strat) continue;
      sw += b.n; swx += b.n * b.x; k++;
    }
    if (k < 3) continue;                       // too few neighbours to define a consensus
    devs.push({ firm: a.firm, mid: a.mid, dev: a.x - swx / sw });
  }
  // n = how many of that firm's readings fed the estimate at all, so the UI
  // can distinguish "no lean" from "not enough polls to say"
  const evidenceN = {};
  const evidenceFrom = {};
  // devs grouped per firm once (push order preserved = the flat list's
  // filtered order): at() is queried per row by aroundPts/heV across every
  // series and used to re-scan this whole list for its firm each time
  const evidenceLast = {};
  const devsByFirm = Object.create(null);
  for (const d of devs) {
    evidenceN[d.firm] = (evidenceN[d.firm] || 0) + 1;
    if (evidenceFrom[d.firm] == null || d.mid < evidenceFrom[d.firm]) evidenceFrom[d.firm] = d.mid;
    if (evidenceLast[d.firm] == null || d.mid > evidenceLast[d.firm]) evidenceLast[d.firm] = d.mid;
    (devsByFirm[d.firm] || (devsByFirm[d.firm] = [])).push(d);
  }
  const at = (firm, t) => {
    let sw = 0, swx = 0;
    for (const d of devsByFirm[firm] || []) {
      if (d.mid > t) continue;
      // t = Infinity reads the whole history undecayed: equal weights, shrink
      // on the raw count – the all-time pooled constant this page always
      // showed, used for the emitted {v, n} snapshots
      const w = Number.isFinite(t) ? Math.exp(-LN2 * ddays(t, d.mid) / HE_HALF) : 1;
      sw += w; swx += w * d.dev;
    }
    if (!sw) return 0;
    return (sw / (sw + SHRINK_K)) * (swx / sw);
  };
  /* snapshot(t): the {firm: {v, n}} map the data asset emits and the page
     labels read – v rounded to 0.1 as it always was, n the evidence count. */
  const snapshot = (t) => Object.fromEntries(
    Object.keys(evidenceN).map((f) => [f, { v: r1(at(f, t)), n: evidenceN[f] }])
  );
  return { at, evidenceN, evidenceFrom, evidenceLast, snapshot, estimable: devs.length > 0 };
}
/* Two pollsters asking different questions about one thing – RedBridge's
   and Ipsos's top three issues (§7h) – sit a steady distance apart, set by
   the wording rather than by sampling. houseEffectsFor can't measure that:
   it wants three polls from other houses around each one, and with two
   houses "the others" are the other house, so each would be charged the
   whole gap. Here each poll's gap from the other house's polls within
   HE_WINDOW days (sample-weighted) is pooled with the headline's recency
   decay and read at t, as houseEffectsFor reads its leans; each house then
   leans HALF the gap, one either side of the pair's middle – two houses
   can't say which of them is right. Not shrunk: a gap in wording, measured
   poll after poll, isn't the noise SHRINK_K guards against, and a shrunk
   lean would hand back most of the swing it exists to remove (Ipsos files
   about three weeks after fieldwork, so its poll is in a six-week window for
   only part of each month, and an unadjusted pool jumps between the two
   houses' levels as it comes and goes – health between 27 and 38 over
   2026). Fewer than PAIR_MIN measured gaps: nothing is removed. */
const PAIR_MIN = 4;
export function pairLeanFor(rows) {
  const firms = [...new Set(rows.map((r) => r.firm))];
  if (firms.length !== 2) return { at: () => 0, estimable: false, firms, gapAt: () => null };
  const devs = [];                               // { mid, gap: firms[0] minus firms[1] }
  for (const a of rows) {
    let sw = 0, swx = 0;
    for (const b of rows) {
      if (b.firm === a.firm || Math.abs(ddays(b.mid, a.mid)) > HE_WINDOW) continue;
      sw += b.n; swx += b.n * b.x;
    }
    if (sw) devs.push({ mid: a.mid, gap: a.firm === firms[0] ? a.x - swx / sw : swx / sw - a.x });
  }
  const gapAt = (t) => {
    let sw = 0, swx = 0, k = 0;
    for (const d of devs) {
      if (d.mid > t) continue;
      const w = Number.isFinite(t) ? Math.exp(-LN2 * ddays(t, d.mid) / HE_HALF) : 1;
      sw += w; swx += w * d.gap; k++;
    }
    return k >= PAIR_MIN ? swx / sw : null;
  };
  const at = (firm, t) => {
    const g = gapAt(t);
    return g == null ? 0 : firm === firms[0] ? g / 2 : firm === firms[1] ? -g / 2 : 0;
  };
  return { at, gapAt, firms, estimable: devs.length >= PAIR_MIN };
}
/* t = the reference time the lean is read at – the nowcast's ref for the
   current estimate, the month's midpoint for monthly points – so every
   displayed figure is debiased by what each house's lean was AT the time the
   figure describes, not by an all-time pooled constant. */
export const heV = (he, firm, t) => (he && typeof he.at === "function" ? he.at(firm, t) : 0);
export const houseEffectsStrat = houseEffectsFor;   // same estimator; rows carry `strat`
export const OPP_SPLICE_ISO = "2026-02-13";         // Taylor replaces Ley – a different person
/* Which opposition-leader era a reading belongs to. Ley's last published
   reading is Resolve's 8–12 Feb 2026 poll; Taylor's first is 14 Feb – so the
   13th is the first Taylor-only day, and every date falls one side of it. */
/* Another jurisdiction (JUR) names its own leaders in jurisdiction.eras, a
   list per office. The slot keeps the federal page's keys – "taylor" the
   opposition's holder now, "ley" everyone before – and the leadership views
   split a key's line wherever its holder changes: /vic/'s Premier slot runs
   Andrews → Allan → Carroll inside alb_*, so each monthly row names the
   month's holders (alb_who, ley_who, hanson_who; leaderMonths). */
export const eraOf = JUR
  ? (iso) => { const eras = JUR.eras.opp; return iso >= eras[eras.length - 1].from ? "taylor" : "ley"; }
  : (iso) => (iso < OPP_SPLICE_ISO ? "ley" : "taylor");
// who held an office on a date (JUR only) – "alb", "opp" or "han"
export const holderOf = (slot, iso) => { let n = null; for (const e of JUR.eras[slot]) if (iso >= e.from) n = e.name; return n; };
// a reading is the office's CURRENT holder's: a current reading pools only
// these, so Carroll's window never reaches back into Allan's polls (federally
// Albanese and Hanson held theirs all term – every reading passes)
export const curOf = (slot) => (JUR ? (p) => p.date >= JUR.eras[slot][JUR.eras[slot].length - 1].from : () => true);
// JUR: who held each office on a poll's date, stamped on the poll (and its
// approval figures) so every view names the right people – /vic/'s Premier
// was Andrews, Allan or Carroll depending on the poll
export const whoAt = (iso) => ({ alb: holderOf("alb", iso), opp: holderOf("opp", iso), han: holderOf("han", iso) });
// sample-weighted, house-effect-adjusted monthly mean of a row set - the
// plain-value twin of monthWithSe, so one construction carries both and no
// series can drift onto its own weighting rule again
export function monthlyAdj(rows, he) {
  return MONTHS.map((ym) => {
    const r = monthWithSe(rows, he, ym);
    return r && { ym, x: mx(ym), v: r.v, k: r.n };
  }).filter(Boolean);
}
// trailing recency-weighted nowcast (same window/half-life as the headline 2PP)
/* Weighted nowcast over the trailing window, WITH its uncertainty. Two
   estimates, larger wins:
     seSpread – how far the polls in the window disagree about the weighted
                mean. Var(mean) = sigma^2/nEff with nEff = Kish's effective
                count; the weighted DOF correction reduces it to
                sqrt(wVar / (nEff - 1)).
     seFloor  – what sampling error alone would give even if every house
                agreed exactly. Carries the estimate when nEff <= 1.
   seSpread already contains sampling noise, house residue and real movement
   inside the window, so it is usually the binding one. Neither can see error
   shared across the whole industry – no aggregate can measure that about
   itself, which is why the copy says so rather than implying otherwise. */
/* The estimator itself, over an already-weighted set of readings. ONE
   implementation, because the headline nowcast and the monthly points on the
   chart behind it must not disagree about what an interval means: the nowcast
   weights by recency as well as sample size, a monthly mean drops the recency
   term, and both deflate a house's repeat waves to the square root of their
   number - from there the two are the same arithmetic. */
export function weightedWithSe(pts) {                 // pts: [{ w, x, n }]
  let sw = 0, sw2 = 0, swx = 0;
  for (const p of pts) { sw += p.w; sw2 += p.w * p.w; swx += p.w * p.x; }
  if (!sw) return null;
  const mean = swx / sw;
  const nEff = (sw * sw) / sw2;
  const wVar = pts.reduce((t, p) => t + p.w * (p.x - mean) ** 2, 0) / sw;
  const seSpread = nEff > 1 ? Math.sqrt(wVar / (nEff - 1)) : Infinity;
  /* Sampling variance of ONE reading, in points², before dividing by its
     sample. A share carries p(1−p); a measure that is not a share carries its
     own `pq` and says so at the point it is built (see the leader nets, where
     a difference of two proportions has a different variance entirely). */
  const pqOf = (p) => (p.pq != null ? p.pq : (mean / 100) * (1 - mean / 100) * 1e4);
  const seFloor = Math.sqrt(pts.reduce((t, p) => t + p.w * p.w * HL_DEFF * pqOf(p) / p.n, 0)) / sw;
  const se = Math.max(Number.isFinite(seSpread) ? seSpread : 0, seFloor);
  return { v: mean, n: pts.length, se, nEff };
}
/* The window's weighted points, split out so an estimate can be taken
   UNROUNDED (the five-party primary check totals the debiased shares before
   any r1 touches them). nowcastAdj stays the rounded public face. */
/* k: the window (HEADLINE_K unless the measure is sparse). A row's base
   weight is its sample, or `w0` where a measure weights houses equally (the
   leader nets); n still sizes its sampling-error floor either way. */
export function nowcastPts(rows, he, ref, k = HEADLINE_K) {
  const pts = [];
  const waves = new Map();                    // firm -> wave count inside the window
  for (let i = 0; i < rows.length; i++) {
    const a = rows[i];
    const d = ddays(ref, a.mid);
    if (d < 0 || d > k.window) continue;
    waves.set(a.firm, (waves.get(a.firm) || 0) + 1);
    // ri ties a point back to its source row so the change-SE maths
    // (changeSeOf) can match the same reading across two overlapping windows
    pts.push({ ri: i, w: (a.w0 ?? a.n) * k.weight(d), x: a.x - heV(he, a.firm, ref), n: a.n, firm: a.firm, ...(a.pq != null ? { pq: a.pq } : {}) });
  }
  /* A house with m waves in the window has not measured the electorate m
     independent times - same method, same house-effect residue - so its
     m readings count for sqrt(m), the midpoint between "independent" (m)
     and "one reading" (1). Weekly Morgan still outweighs monthly everyone
     else for genuinely measuring more often, ~1.7x rather than 3x - it
     just can't be half the sample by showing up three times. */
  for (const p of pts) p.w /= Math.sqrt(waves.get(p.firm));
  return pts;
}
export function nowcastAdj(rows, he, ref) {
  const r = weightedWithSe(nowcastPts(rows, he, ref));
  return r && { v: r1(r.v), n: r.n, se: r2(r.se), nEff: r1(r.nEff), ci95: r1(1.96 * r.se) };
}
/* Sampling variance of ONE window point, mirroring weightedWithSe's floor: a
   share carries p(1−p) at the window's mean, a non-share carries its pq. */
const pointSampV = (p, mean) => HL_DEFF * (p.pq != null ? p.pq : (mean / 100) * (1 - mean / 100) * 1e4) / p.n;
/* The SE of the 30-day change. Root-sum-square of the two windows' own SEs
   assumes they share no reading – true of the three-week headline window
   (two 21-day windows 30 days apart cannot overlap) but false of the
   six-week sparse window, whose pair overlaps by 12 days. A reading in the
   shared band lands in BOTH means with different weights, so its sampling
   error multiplies by (a−b)² in the difference, not a²+b² – plain RSS
   overstated the change SE and filed conservative "not significant"
   verdicts on every sparse measure (Hanson/favourability, ppm margins,
   undecided, salience, the vote-switching rates). Subtract the shared-poll
   covariance, floored at the difference's exact sampling variance. With no
   shared band the formula is the old RSS exactly, so the headline's own
   change figure is untouched. */
function changeSeOf(pNow, mNow, pPrev, mPrev) {
  const swN = pNow.reduce((t, p) => t + p.w, 0), swP = pPrev.reduce((t, p) => t + p.w, 0);
  const prevByRi = new Map(pPrev.map((p) => [p.ri, p]));
  let cov = 0, floor = 0;
  for (const p of pNow) {
    const a = p.w / swN, v = pointSampV(p, mNow.v);
    const q = prevByRi.get(p.ri);
    if (!q) { floor += a * a * v; continue; }
    const b = q.w / swP;
    cov += a * b * v;
    floor += (a - b) * (a - b) * v;
    prevByRi.delete(p.ri);
  }
  for (const [, q] of prevByRi) { const b = q.w / swP; floor += b * b * pointSampV(q, mPrev.v); }
  return Math.sqrt(Math.max(mNow.se ** 2 + mPrev.se ** 2 - 2 * cov, floor));
}
/* A panel's current reading, built as the headline is: the nowcast at the
   newest poll, the same a month earlier, and whether the move clears the
   change's own margin (changeSeOf). Null when the window holds no poll. */
export function currentReading(rows, he, k = HEADLINE_K, ref = refNow) {
  const pNow = nowcastPts(rows, he, ref, k);
  const now = weightedWithSe(pNow);
  if (!now) return null;
  const out = { v: r1(now.v), se: r2(now.se), ci95: r1(1.96 * now.se), n: now.n, nEff: r1(now.nEff) };
  const pPrev = nowcastPts(rows, he, ref - 30 * 86400000, k);
  const prev = weightedWithSe(pPrev);
  if (prev) {
    const seChg = changeSeOf(pNow, now, pPrev, prev);
    Object.assign(out, { prev: r1(prev.v), chg: r1(now.v - prev.v), changeCi95: r1(1.96 * seChg),
                         changeSig: Math.abs(now.v - prev.v) > 1.96 * seChg });
  }
  return out;
}
/* The same estimate for ONE calendar month, weighted by sample size only.
   This is what the trend line is drawn from, so it is also what the shaded
   interval behind the trend line has to be drawn from. A month carried by a
   single poll has no spread to measure, so its floor - sampling error alone -
   is what shows, which is the honest answer rather than a hairline.
   One deflation is shared with the nowcast, not optional: a house with m
   waves in the month has not measured the electorate m independent times -
   same method, same residue - so its waves count for sqrt(m), here exactly
   as in the window (see nowcastAdj). The point weights deflate; the raw n
   still feeds the sampling-error floor, again mirroring the nowcast. */
export const ymMidMs = (ym) => Date.parse(ym + "-15T00:00:00Z");  // month's midpoint in ms
export function monthWithSe(rows, he, ym) {
  const rs = rows.filter((r) => r.ym === ym);
  const waves = new Map();
  for (const r of rs) waves.set(r.firm, (waves.get(r.firm) || 0) + 1);
  return weightedWithSe(rs.map((r) => ({ w: r.n / Math.sqrt(waves.get(r.firm)),
                                         x: r.x - heV(he, r.firm, ymMidMs(ym)), n: r.n, ...(r.pq != null ? { pq: r.pq } : {}) })));
}

export const houseEffect = houseEffectsFor(tppRows);
/* The synthetic series gets its OWN house effects, measured against its own
   consensus – a house whose primaries run ALP-high is a different bias from
   the same house's published-2PP lean, and the comment on houseEffectsFor
   (never borrow between measures) applies doubly here. */
export const synthEffect = houseEffectsFor(tppRowsSynth);

/* ---- 1a. /vic/'s trend lines: a Kalman smoother (kalman.mjs) ------------
   Victoria polls ~1.3 times a month, so the calendar-month average below
   rests on one or two polls a point and its lines jump by sampling error
   alone. There (JUR.kalman) every 2PP and primary line is instead the
   smoothed trend through every poll: each series' monthly rows keep their
   shape ({ym, x, value, ci95, k}), sampled at mid-month from the series'
   first polled month, the current month's point at the newest poll so the
   line ends on the headline; each current figure is the filter's own
   estimate, and its change on a month ago is tested against the posterior
   uncertainty of the trend's move (kalman.mjs's frozen copy), not two
   independent windows. Smoothness per series is a fixed setting
   (JUR.kalman.series, the maximum-likelihood fit on Victoria's own polls);
   kfLog reports the current fit beside it, a refit being a hand call.
   Federally none of this runs: KF is null. */
export const KF = JUR && JUR.kalman && !JUR.model ? JUR.kalman : null;   // /vic/ moved to the model 2026-11-23 (JUR.model)
export const kfDay = (ms) => Math.round(ms / 86400000);
export const KF_T0 = kfDay(Date.parse(ELECTION.date + "T00:00:00Z")), KF_T1 = kfDay(refNow);
// a change of Premier or Opposition Leader may move every series at once
const KF_JUMPS = KF ? ["alb", "opp"].flatMap((slot) => JUR.eras[slot].slice(1)
  .map((e) => ({ t: kfDay(Date.parse(e.from + "T00:00:00Z")), v: KF.jumpSd ** 2 }))) : [];
export const KF_NOW = {}, kfLog = [];
function kfSeries(rows, key, mu0) {
  const obs = rows.map((r) => ({ t: kfDay(r.mid), y: r.x, n: r.n, house: r.firm, key: r.key, ym: r.ym }))
    .filter((o) => o.t <= KF_T1).sort((a, b) => a.t - b.t || (a.house < b.house ? -1 : a.house > b.house ? 1 : 0));
  if (!obs.length) return null;
  // a series first reported long after the election (One Nation, counted
  // among others until 2026) starts at its first reading, not the count
  const late = mu0 == null || obs[0].t - KF_T0 > 180;
  const t0 = late ? obs[0].t - 1 : KF_T0;
  const set = KF.series[key];
  const opts = { s: set.s, tau: set.tau, sh: KF.leanSd, deff: HL_DEFF, mu0: late ? obs[0].y : mu0, sd0: late ? 5 : 0.5,
                 t0, t1: KF_T1, jumps: KF_JUMPS.filter((j) => j.t > t0) };
  const sm = kalmanRun(obs, { ...opts, smooth: true });
  const ch = KF_T1 - 30 >= t0 ? kalmanRun(obs, { ...opts, snapAt: KF_T1 - 30 }).change : null;
  const fit = kalmanFit(obs, opts);
  kfLog.push(`${key}: ${obs.length} polls, drift ${set.s}/day tau ${set.tau}; a refit today says ${fit.s}, ${fit.tau}`);
  return { key, obs, t0, opts, path: sm.path, final: sm.final, change: ch, leans: sm.leans };
}
// the trend at a day (the path's), or the filter's own at the newest poll
export const kfAt = (kf, day) => (day >= KF_T1 ? kf.final : kf.path[Math.max(0, day - kf.t0)]);
// the monthly rows the charts read: mid-month from the first polled month,
// the current month's point at the newest poll
function kfMonths(kf, firstYm = kf.obs[0].ym) {
  const ms = MONTHS.filter((ym) => ym >= firstYm);
  return ms.map((ym, i) => {
    const last = i === ms.length - 1, p = kfAt(kf, last ? KF_T1 : kfDay(ymMidMs(ym)));
    return { ym, x: last ? dx(LATEST_ISO) : mx(ym), v: p.mu, ci: 1.96 * p.sd, k: kf.obs.filter((o) => o.ym === ym).length };
  });
}
export const kfNow = (kf) => kf && { alp: r1(kf.final.mu), n: kf.obs.length, se: r2(kf.final.sd), nEff: kf.obs.length, ci95: r1(1.96 * kf.final.sd) };
export const kfChgOf = (kf) => (kf && kf.change
  ? { changeSe: r1(kf.change.sd), changeCi95: r1(1.96 * kf.change.sd), changeSig: Math.abs(kf.change.chg) > 1.96 * kf.change.sd }
  : {});

/* ---- 1. monthly 2PP (weighted, debiased) + election-day anchor --------- */
/* Each month carries its own 95% interval. The hero draws it as a ribbon
   around the line: the headline already refuses to call a move real unless it
   clears its interval, and a chart that drew a hairline under that sentence
   was contradicting it. `k` is how many polls the month rests on. */
export const agg2pp = MONTHS.map((ym) => {
  const r = monthWithSe(tppRows, houseEffect, ym);
  if (!r) return null;
  return { ym, x: mx(ym), alp: r1(r.v), lnp: r1(100 - r.v), ci95: r1(1.96 * r.se), k: r.n };
}).filter(Boolean);
// the election is a COUNT, not an estimate, so its interval is zero and the
// ribbon pinches shut on it - the one point on the chart that is simply known
agg2pp.unshift({ ym: ymOf(ELECTION.date), x: dx(ELECTION.date), alp: ELECTION.tpp_alp, lnp: ELECTION.tpp_lnp, ci95: 0, k: 0, election: true });
if (KF) {                                   // /vic/: the trend (§1a)
  const kf = KF_NOW.tpp = kfSeries(tppRows, "tpp", ELECTION.tpp_alp);
  if (kf) agg2pp.splice(1, Infinity, ...kfMonths(kf).map((m) => ({ ym: m.ym, x: m.x, alp: r1(m.v), lnp: r1(100 - m.v), ci95: r1(m.ci), k: m.k })));
}

/* ---- 1b. monthly synthetic 2PP (same estimator, flows.mjs table) ---------
   Same monthly machinery as the published series above, run on the synthetic
   rows and their own house effects. Its election "anchor" is the IMPLIED
   value – with the TPP table that is the count itself by construction (the
   table was built from that count: every ballot redistributed ALP v
   Coalition), so the anchor matching 55.2 proves internal consistency only,
   not current-term accuracy. The kept-visible shortfall the old TCP-anchor
   comment described (implied 54.2 vs count 55.2) was a property of the TCP
   majors-only renormalisation, not of flow tables in general. */
export const agg2ppSynth = MONTHS.map((ym) => {
  const r = monthWithSe(tppRowsSynth, synthEffect, ym);
  if (!r) return null;
  return { ym, x: mx(ym), alp: r1(r.v), lnp: r1(100 - r.v), ci95: r1(1.96 * r.se), k: r.n };
}).filter(Boolean);
// computed from the data, never hardcoded – flows.mjs changes, this moves
agg2ppSynth.unshift({ ym: ymOf(ELECTION.date), x: dx(ELECTION.date), alp: r1(impliedAlp2pp(ELECTION)), lnp: r1(100 - impliedAlp2pp(ELECTION)), ci95: 0, k: 0, election: true });
if (KF) {
  const kf = KF_NOW.imp = kfSeries(tppRowsSynth, "imp", impliedAlp2pp(ELECTION));
  if (kf) agg2ppSynth.splice(1, Infinity, ...kfMonths(kf).map((m) => ({ ym: m.ym, x: m.x, alp: r1(m.v), lnp: r1(100 - m.v), ci95: r1(m.ci), k: m.k })));
}

/* ---- 1c. flow-sensitivity band --------------------------------------------
   The conversion cell that actually moves between elections is One Nation's:
   the 2022 table (TPP cut, Event 24310) sent 35.7% of ON preferences to
   Labor; the shipped 2025 table sends 25.5%. Re-price THAT ONE CELL on the
   same polls: implied 2PP is linear in the share, so each alt row is the
   same row plus (2022 − 2025)·its ONP primary, and the alt series runs
   §1b's full machinery (own house effects, monthly estimator) rather than a
   blanket per-month offset – a house whose ONP primary runs high shouldn't
   drag the band edge as if it were every house's reading. Paired with the
   shipped series, the bracket between the two is what the ONP conversion is
   worth at each month's ONP primary (~0.7pt at the election's 6%, ~2.8pt at
   the current ~27%). Both edges are COUNTED tables, so this is a
   sensitivity read, not an interval: it brackets the last two elections and
   claims nothing about the next one. */
/* The 2022-flow edge below IS the federal §1c read: 0.3570 is the federal
   count, and a jurisdiction build has swapped FLOW to its own 2022 flows
   (FLOW at the top), so the pair would bracket a foreign constant against
   the local one. On a JUR build flowSens is null instead, and the client –
   which guards on D.flowSens's length – draws no band. */
export const ONP_FLOW_2022 = 0.3570;
export const synthBand = JUR ? null : (() => {
  const tppRowsSynth22 = tppRowsSynth.map((r) => ({ ...r, x: r.x + (ONP_FLOW_2022 - FLOW.onp) * r.onp }));
  const synth22Effect = houseEffectsFor(tppRowsSynth22);
  const agg2ppSynth22 = MONTHS.map((ym) => {
    const r = monthWithSe(tppRowsSynth22, synth22Effect, ym);
    if (!r) return null;
    return { ym, x: mx(ym), alp: r1(r.v), lnp: r1(100 - r.v), ci95: r1(1.96 * r.se), k: r.n };
  }).filter(Boolean);
  const sensElec22 = impliedAlp2pp(ELECTION) + (ONP_FLOW_2022 - FLOW.onp) * ELECTION.onp;
  agg2ppSynth22.unshift({ ym: ymOf(ELECTION.date), x: dx(ELECTION.date), alp: r1(sensElec22), lnp: r1(100 - sensElec22), ci95: 0, k: 0, election: true });
  if (KF) {                                 // the sensitivity edge, built as the line it brackets
    const kf = kfSeries(tppRowsSynth22, "imp", sensElec22);
    if (kf) agg2ppSynth22.splice(1, Infinity, ...kfMonths(kf).map((m) => ({ ym: m.ym, x: m.x, alp: r1(m.v), lnp: r1(100 - m.v), ci95: r1(m.ci), k: m.k })));
  }
  // lo/hi per month; the 2022 share sends ONP further ALP-side, so 22 ≥ 25
  // month for month and min/max only guards a rounding tie
  return agg2ppSynth.map((m) => {
    const alt = agg2ppSynth22.find((a) => a.ym === m.ym);
    return alt ? { ym: m.ym, x: m.x, lo: Math.min(m.alp, alt.alp), hi: Math.max(m.alp, alt.alp) } : null;
  }).filter(Boolean);
})();

/* ---- 1d. monthly implied ALP–ON (same estimator, the ALP-v-ON table) ----
   §1b's machinery once more, on tppRowsSynthOn and its own house effects –
   one frozen table, one series, so the implied-basis chart under the ALP v
   ON hero is the pairing's polls treated the way the classic implied 2PP
   treats ALP v L/NP. Two structural differences, both forced by there being
   no election count of the pairing:
   - No anchor row can be unshifted: there is simply nothing to anchor.
   - The level carries two doubts, and ci95 adds them in quadrature as
     independent errors: cs, the month's own 95% sampling interval (as the
     classic series carries), and cf, the frozen table's own range (§0's
     FP_ON_BAND, stacked linearly at the month's primaries via each row's
     bn). cf is a range, not a sampling interval, so the combined figure is
     called a margin, never a "95% interval". Until 2026-10-11 ci95 was cf
     alone, which judged the pairing as if its polls had no sampling error. */
export const synthOnEffect = houseEffectsFor(tppRowsSynthOn);
const onMargin = (cs, cf) => ({ ci95: r1(Math.hypot(cs, cf)), cs: r1(cs), cf: r1(cf) });
export const agg2ppSynthOn = MONTHS.map((ym) => {
  const r = monthWithSe(tppRowsSynthOn, synthOnEffect, ym);
  if (!r) return null;
  let bnSum = 0, nSum = 0;
  for (const q of tppRowsSynthOn) {
    if (q.ym !== ym) continue;
    bnSum += q.n * q.bn; nSum += q.n;
  }
  return { ym, x: mx(ym), a: r1(r.v), b: r1(100 - r.v), ...onMargin(1.96 * r.se, bnSum / nSum), k: r.n };
}).filter(Boolean);
if (KF) {   // /vic/: the trend's line; the flow range is carried through a month with no poll
  const kf = KF_NOW.on = kfSeries(tppRowsSynthOn, "on", null);
  if (kf) {
    let band = null;
    agg2ppSynthOn.splice(0, Infinity, ...kfMonths(kf).map((m) => {
      const rs = tppRowsSynthOn.filter((q) => q.ym === m.ym);
      if (rs.length) band = rs.reduce((t, q) => t + q.n * q.bn, 0) / rs.reduce((t, q) => t + q.n, 0);
      return { ym: m.ym, x: m.x, a: r1(m.v), b: r1(100 - m.v), ...onMargin(m.ci, band), k: m.k };
    }));
  }
}

/* ---- 2. monthly primary vote + election-day anchor --------------------- */
/* Primaries get the SAME treatment as the monthly 2PP – sample-weighted and
   house-effect-adjusted, per party, through the same monthWithSe
   construction. This matters more here than on the 2PP:
   the houses diverge measurably further on primary shares (One Nation's spread
   is ~2pp beyond sampling error), so a plain mean of houses that disagree
   inherits whichever houses happened to poll that month. Each party is debiased
   on its OWN house effects; the residual sum is renormalised only if it drifts
   more than half a point from the plain mean's total, so a genuine
   undecided-driven shortfall isn't papered over. */
export const PRIMARY_KEYS = ["alp", "lnp", "grn", "onp", "oth"];
export const primaryVal = (p, k) => (k === "oth" ? ((p.ind ?? null) === null && (p.oth ?? null) === null ? null : (p.ind ?? 0) + (p.oth ?? 0)) : p[k]);
export const primaryRows = {}, primaryHE = {};
for (const k of PRIMARY_KEYS) {
  primaryRows[k] = POLLS.filter((p) => primaryVal(p, k) != null && !noAggPoll(p))
    .map((p) => ({ ym: ymOf(p.date), mid: midMs(p), x: primaryVal(p, k), n: rowN(p), firm: p.pollster, key: p.date + "|" + p.pollster }));
  primaryHE[k] = houseEffectsFor(primaryRows[k]);
}
/* ---- 2m. the primary-vote model (federal; .build/newtracker/primary-model.mjs)
   Every federal primary figure – the current shares, the monthly line and
   its band, the change on a month, each house's lean, each poll's footprint
   and yardstick – comes from one state-space model of the five shares
   together (the module's header has the construction; the prototype,
   backtests and review are in .build/analysis/primary-bayes/). /vic/ keeps
   its Kalman trend (§1a); PRIMM is null there and the recipe below runs.
   PRIM_MISS: the polls' final consensus (this model, election eve) minus the
   count at the 2007–2025 elections, mean and spread in points (spread =
   sd·√(1 + 1/n), the mean's own uncertainty included; One Nation from the
   three elections it was polled apart) – the prior on the term's first day
   is the count moved by it.
   PRIM_JUMPS: changes of prime minister or opposition leader this term,
   where the shares may step. */
// PRIM_MISS lives in primary-model.mjs (one copy for this file and build-vote-history.mjs)
/* the days a new leader can move the vote at once: federally Ley, then
   Taylor, lead the Liberals; a state build's each change of head of
   government or opposition leader since its election (JUR.eras) */
export const PRIM_JUMPS = JUR ? ["alb", "opp"].flatMap((slot) => ((JUR.eras || {})[slot] || []).slice(1).map((e) => e.from))
  .filter((d) => d > ELECTION.date).sort() : ["2025-05-13", "2026-02-12"];
/* the D-base houses (POLL_BASES, §5b: undecided set aside, no leaner) – a
   printed undecided share there is out of the shares' base */
const PRIM_UND_ASIDE = new Set(["Roy Morgan", "Spectre Strategy", "YouGov"]);
export const pmDay = (iso) => Math.floor(Date.parse(String(iso).slice(0, 10) + "T00:00:00Z") / 86400000);
export const PRIMM = (() => {
  if (JUR && !JUR.model) return null;
  const tStart = Date.now();
  const readings = [];
  POLLS.forEach((p, idx) => {
    if (noAggPoll(p)) return;
    const y = Object.fromEntries(PRIMARY_KEYS.map((k) => [k, primaryVal(p, k)]));
    const c = pmCategories(y);
    if (!c) return;
    const und = p.undecidedIn ?? (PRIM_UND_ASIDE.has(p.pollster) ? p.undecided : null) ?? 0;
    const s = pmDay(p.dateStart || p.date), e = pmDay(p.date);
    readings.push({ key: p.date + "|" + p.pollster, house: p.pollster, idx, start: s, end: e, day: Math.round((s + e) / 2),
      n: (rowN(p) / HL_DEFF) * (1 - und / 100), und, cats: c.cats, vals: c.vals, full: c.full, step: pmStep(c.vals),
      pub: p.published ? pmDay(p.published) : e });
  });
  readings.sort((a, b) => a.day - b.day || a.idx - b.idx);
  const t0 = pmDay(ELECTION.date), t1 = pmDay(LATEST_ISO);
  /* the days the panel prints: mid-month (the current month at the newest
     poll, so the line ends on the headline), and a month ago */
  const pollYm = MONTHS.filter((ym) => POLLS.some((p) => ymOf(p.date) === ym));   // months with polls, as the line always had
  /* a state build polls a month or two apart: its line carries on through a
     month with no poll from the first month with one (as the Kalman trend it
     replaced did), its interval widening until the next */
  const months = (JUR ? MONTHS.filter((ym) => ym >= pollYm[0]) : pollYm)
    .map((ym) => ({ ym, day: ym === LATEST_ISO.slice(0, 7) ? t1 : Math.min(pmDay(ym + "-15"), t1) })).filter((m) => m.day > t0);
  const anchor = anchorFrom(ELECTION, PRIM_MISS);
  const jumps = new Set(PRIM_JUMPS.map(pmDay));
  const eventDays = POLLS.map((p) => Math.round((pmDay(p.dateStart || p.date) + pmDay(p.date)) / 2));
  const emDay = Math.min(pmDay(ELECTION.date.slice(0, 7) + "-15"), t1);   // the election month's middle (§7gm's lines start there)
  const fit = fitPrimary(readings, { t0, t1, anchor, jumps, days: [...months.map((m) => m.day), t1 - 30, emDay], pairs: [[t1, t1 - 30]], eventDays,
    trend: true, nDraw: +(process.env.PRIM_NDRAW || 2000), seed: 20261123 });
  const P = PM_PARTIES.length;
  const colOf = (draws, q) => { const n = draws.length / P, o = new Float64Array(n); for (let i = 0; i < n; i++) o[i] = 100 * draws[i * P + q]; return o; };
  const sum = (draws) => Object.fromEntries(PM_PARTIES.map((k, q) => {
    const c = colOf(draws, q), lo = pmQuant(c, 0.025), hi = pmQuant(c, 0.975);
    return [k, { v: pmMean(c), lo, hi, ci: (hi - lo) / 2 }];
  }));
  const at = new Map([...months.map((m) => m.day), t1, t1 - 30].map((d) => [d, sum(fit.shares(d))]));
  const now = at.get(t1), prev = at.get(t1 - 30);
  const pd = fit.pair(t1, t1 - 30);
  const chg = Object.fromEntries(PM_PARTIES.map((k, q) => {
    const c = colOf(pd, q), lo = pmQuant(c, 0.025), hi = pmQuant(c, 0.975);
    return [k, { chg: r1(pmMean(c)), lo: r1(lo), hi: r1(hi), changeCi95: r1((hi - lo) / 2), changeSig: lo > 0 || hi < 0, pUp: r2(pmMean(c.map((v) => (v > 0 ? 1 : 0)))) }];
  }));
  /* the chance each party is ahead of each other, today */
  const nowD = fit.shares(t1), nD = nowD.length / P;
  const pAhead = {};
  for (let a = 0; a < P; a++) for (let b = 0; b < P; b++) if (a !== b) {
    let w = 0; for (let i = 0; i < nD; i++) if (nowD[i * P + a] > nowD[i * P + b]) w++;
    pAhead[PM_PARTIES[a] + ">" + PM_PARTIES[b]] = r2(w / nD);
  }
  /* each house's lean today (printed share minus the average pollster's) */
  const leanNow = {};
  for (const h of fit.L.houses) {
    const d = fit.lean(h);
    leanNow[h] = Object.fromEntries(PM_PARTIES.map((k, q) => { const c = colOf(d, q); return [k, { v: pmMean(c), lo: pmQuant(c, 0.025), hi: pmQuant(c, 0.975) }]; }));
  }
  /* the same month by month, at the settings' mode (the leans panel's lines) */
  const leanMonths = Object.fromEntries(fit.L.houses.map((h) => [h, fit.leanPath(h, months.map((m) => m.day))]));
  if (process.env.PRIM_DEBUG) for (const r of readings) { const lv = fit.levelAt(r.day); if (lv) console.log("DBG", new Date(r.day*864e5).toISOString().slice(0,10), r.house, "vals", JSON.stringify(r.vals.map((v)=>+v.toFixed(1))), "cats", JSON.stringify(r.cats), "line", PM_PARTIES.map((k,q)=>k+" "+(100*lv[q]).toFixed(1)).join(" "), "n", r.n.toFixed(0)); }
  const s = fit.settings, th = s.comps[0];
  console.log(`primary model: ${readings.length} polls (${fit.L.houses.length} houses in the state, ${fit.L.core.length} set the zero, ${fit.L.lone.size} one-off) in ${((Date.now() - tStart) / 1000).toFixed(1)}s`
    + ` | now ${PM_PARTIES.map((k) => `${k} ${r1(now[k].v)} ±${r1(now[k].ci)}`).join(" ")}`
    + ` | ESS ${fit.ctx.laplace ? fit.ctx.laplace.ess.toFixed(1) : "-"} of ${s.comps.length}`
    + ` | κ ${JSON.stringify(Object.fromEntries([...s.kappa].filter(([h]) => !fit.L.lone.has(h))))}`);
  /* the first day a poll printed One Nation apart (a state build's line
     carries none before it) */
  const qOn = PM_PARTIES.indexOf("onp");
  const onDays = readings.filter((r) => r.cats.some((c) => c.length === 1 && c[0] === qOn)).map((r) => r.day);
  const onFirst = onDays.length ? Math.min(...onDays) : null;
  return { fit, readings, t0, t1, months, emDay, at, now, prev, chg, pAhead, leanNow, leanMonths, onFirst,
    byKey: new Map(readings.map((r) => [r.key, r])) };
})();
export const aggPrimary = MONTHS.map((ym) => {
  const rows = POLLS.filter((p) => ymOf(p.date) === ym);
  if (!rows.length) return null;
  // per party, since the houses disagree by different amounts about different
  // parties – One Nation's spread is the widest on the board and the reason
  // this chart needed intervals more than the 2PP did
  const o = { ym, x: mx(ym), ci: {} };
  let plainTotal = 0;
  for (const k of PRIMARY_KEYS) {
    const rs = primaryRows[k].filter((r) => r.ym === ym);
    // a party no poll that month reported: /vic/'s One Nation before 2026,
    // folded into others (null, never 0 – it was polled, just not apart);
    // federally every month carries all five
    if (!rs.length) { o[k] = JUR ? null : 0; continue; }
    const est = monthWithSe(primaryRows[k], primaryHE[k], ym);
    o[k] = est.v;
    o.ci[k] = r1(1.96 * est.se);
    plainTotal += mean(rs.map((r) => r.x));
  }
  const adjTotal = PRIMARY_KEYS.reduce((s, k) => s + (o[k] ?? 0), 0);
  if (adjTotal > 0 && Math.abs(adjTotal - plainTotal) > 0.5) {
    for (const k of PRIMARY_KEYS) if (o[k] != null) o[k] *= plainTotal / adjTotal;
  }
  for (const k of PRIMARY_KEYS) if (o[k] != null) o[k] = r1(o[k]);
  return o;
}).filter(Boolean);
aggPrimary.unshift({
  ym: ymOf(ELECTION.date), x: dx(ELECTION.date), election: true, ci: {},
  alp: ELECTION.alp, lnp: ELECTION.lnp, grn: ELECTION.grn,
  onp: ELECTION.onp ?? 0, oth: r1(ELECTION.oth ?? 0),
});
/* the federal line: the model at each month's middle (the current month at
   the newest poll), its 95% interval as ci – half its width */
if (PRIMM) aggPrimary.splice(1, Infinity, ...PRIMM.months.map(({ ym, day }) => {
  const a = PRIMM.at.get(day), o = { ym, x: mx(ym), ci: {} };
  for (const k of PRIMARY_KEYS) { o[k] = r1(a[k].v); o.ci[k] = r1(a[k].ci); }
  /* a state build's houses folded One Nation into others until it surged:
     before the month any poll printed it apart, the line shows no One Nation
     and others as the polls meant them, One Nation included (the two summed
     draw by draw), as the published figures read */
  if (JUR && PRIMM.onFirst != null && day < PRIMM.onFirst) {
    const dr = PRIMM.fit.shares(day), P = PM_PARTIES.length, qo = PM_PARTIES.indexOf("onp"), qx = PM_PARTIES.indexOf("oth");
    const c = Array.from({ length: dr.length / P }, (_, i) => 100 * (dr[i * P + qo] + dr[i * P + qx]));
    const lo = pmQuant(c, 0.025), hi = pmQuant(c, 0.975);
    o.oth = r1(pmMean(c)); o.ci.oth = r1((hi - lo) / 2); o.onp = null; delete o.ci.onp;
  }
  return o;
}));
if (KF) {   // /vic/: each party's trend (§1a); a party first reported late is null before it
  const per = KF_NOW.primary = {};
  for (const k of PRIMARY_KEYS) { const kf = kfSeries(primaryRows[k], k, ELECTION[k] ?? 0); if (kf) per[k] = kf; }
  const firstYm = Object.values(per).map((kf) => kf.obs[0].ym).sort()[0];
  const ms = MONTHS.filter((ym) => ym >= firstYm);
  aggPrimary.splice(1, Infinity, ...ms.map((ym, i) => {
    const last = i === ms.length - 1, o = { ym, x: last ? dx(LATEST_ISO) : mx(ym), ci: {} };
    for (const k of PRIMARY_KEYS) {
      const kf = per[k];
      if (!kf || ym < kf.obs[0].ym) { o[k] = null; continue; }
      const p = kfAt(kf, last ? KF_T1 : Math.max(kf.t0, kfDay(ymMidMs(ym))));
      o[k] = r1(p.mu); o.ci[k] = r1(1.96 * p.sd);
    }
    return o;
  }));
}

/* ---- 3. alt head-to-head 2PP (ALP v ON, L/NP v ON) --------------------- */
/* The ON head-to-heads are published figures, so they get the same weighted,
   debiased treatment as the classic 2PP WHEREVER it's estimable. It is for
   ALP v ON (40 polls, 9 houses); it is not for L/NP v ON (5 polls, 2 houses –
   no reading has 3 neighbours, so houseEffectsFor finds nothing estimable and
   no poll falls in the nowcast window). That series therefore stays an honest
   plain mean and reports no nowcast, rather than pretending to a precision
   it can't support. */
export const POLL_BY_KEY = new Map(POLLS.map((p) => [p.date + "|" + p.pollster, p]));
function altRowsFor(field) {
  const out = [];
  for (const [key, v] of ALT_BY.entries()) {
    if (v[field] == null) continue;
    const p = POLL_BY_KEY.get(key);
    if (noAggPoll(p || { pollster: key.split("|")[1] })) continue;
    const date = key.split("|")[0];
    out.push({ ym: ymOf(date), mid: p ? midMs(p) : new Date(date).getTime(),
               x: v[field], n: rowN(p), firm: key.split("|")[1], key });
  }
  return out;
}
function altSeries(field) {
  const rows = altRowsFor(field);
  const he = houseEffectsFor(rows);
  const adjusted = he.estimable;
  /* Only the adjusted branch carries an interval, for the same reason it is
     the only branch that gets a trend line at all: a series too thin to
     debias is too thin to say how well it is known. */
  const monthly = adjusted
    ? monthlyAdj(rows, he).map((d) => {
        const r = monthWithSe(rows, he, d.ym);
        return { ym: d.ym, x: d.x, a: r1(d.v), b: r1(100 - d.v), ci95: r1(1.96 * r.se), k: r.n };
      })
    : MONTHS.map((ym) => {
        const rs = rows.filter((r) => r.ym === ym);
        if (!rs.length) return null;
        const v = mean(rs.map((r) => r.x));
        return { ym, x: mx(ym), a: r1(v), b: r1(100 - v) };
      }).filter(Boolean);
  return { monthly, rows, he, adjusted };
}
export const altAON = altSeries("ao"), altLON = altSeries("lo");
export const alt2pp = { alp_on: altAON.monthly, lnp_on: altLON.monthly };

/* Moved down from §1e: it now also reads altAON.he, the published
   ALP-v-ON estimator, which is not built until the line above. */
/* houseLean reads the SAME estimators as time series – each firm's decayed
   lean sampled at every month's midpoint from the month its first evidence
   poll lands, so the House-lean chart under Poll disagreement draws how a
   house's lean has walked, not just where it stands. Keyed by measure –
   the 2PP plus the five primaries (ALP / L/NP / ON since the panel began;
   the GRN and OTH read-offs joined 2026-10-02 for the panel's wide-screen
   tabs; lives after primaryHE exists). A firm under 3 evidence
   polls on a measure is absent from that measure's map, never drawn flat. */

/* ---- 2t. the two-party figures on the model (federal) ---------------------
   (user ask 2026-11-23: "the implied 2PP from the model's draws through the
   flow table; the published 2PP with its own leans; replace the three-week
   window".)
   IMPLIED. Each of the primary model's draws read through the flow table.
   Labor's share after preferences is linear in the five shares, so the
   implied 2PP's draws are the primaries' draws mapped one by one: its
   interval, its month-on-month change (the joint draws of the two days),
   each house's lean (its leans on the primaries, mapped the same way), each
   poll's yardstick and footprint all come out of the one model, with no
   second fit and no window. The same for Labor v One Nation through the
   ALP-v-ON table, whose own range (FP_ON_BAND) no poll can narrow and is
   still added to its margin; and for the 2022 One Nation flow, the
   sensitivity band's other edge.
   PUBLISHED. The houses' own two-party figures measure something else:
   each house allocates preferences its own way. They get the same model
   with two categories, Labor and the Coalition: each pollster's drifting
   lean on its published figure, the regular pollsters averaging zero, a
   damped trend, the leader changes, the term opening on the counted 2PP
   moved by the polls' average miss at the elections 2007–2025 (TPP_MISS:
   Labor +0.8 ± 1.9 points, the vote history's implied 2PP misses).
   Every two-party figure the page prints reads these: the headline, the
   monthly lines, the change tests, the leans, each poll's yardstick and
   footprint, the working table and the rival ruling. The three-week window
   remains /vic/'s fallback and the archived recipe. */
const TPP_MISS = [0.83, 1.86];
/* the primary model's draws, summarised once for the linear reads (tppRead,
   primary-model.mjs): each printed day's mean shares and their covariance,
   the month-on-month pair's, each house's lean today, its lean at each
   month (at the settings' mode), each poll's leave-one-out vectors, and the
   line through every day the smoother kept. Shipped as D.tppLin, so the
   flow editor reads a reader's own table through the same numbers */
const R6 = (v) => Math.round(v * 1e6) / 1e6;
export const tppLin = PRIMM ? (() => {
  const { fit, months, t0, t1 } = PRIMM, P = PM_PARTIES.length;
  const vecR = (v) => Array.from(v, R6);
  const mc = (draws) => {
    const n = draws.length / P, m = new Array(P).fill(0);
    for (let i = 0; i < n; i++) for (let q = 0; q < P; q++) m[q] += draws[i * P + q] / n;
    const C = [];
    for (let a = 0; a < P; a++) for (let b = a; b < P; b++) {
      let t = 0; for (let i = 0; i < n; i++) t += (draws[i * P + a] - m[a]) * (draws[i * P + b] - m[b]);
      C.push(+(t / (n - 1)).toPrecision(6));
    }
    return [m.map(R6), C];
  };
  const daysAll = [...new Set([...months.map((m) => m.day), t1, t1 - 30])];
  const yard = {};
  for (const r of PRIMM.readings) { const f = fit.influence(r.idx); if (f) yard[r.key] = [vecR(f.level), f.he ? vecR(f.he) : null, vecR(f.dNow)]; }
  const iso = (d) => new Date(d * 86400000).toISOString().slice(0, 10);
  return {
    n: PRIMM.readings.length, t0, t1, prev: t1 - 30, months: months.map((m) => [m.ym, m.day]),
    days: Object.fromEntries(daysAll.map((d) => [d, mc(fit.shares(d))])),
    pair: mc(fit.pair(t1, t1 - 30)),
    lean: Object.fromEntries(fit.L.houses.filter((h) => fit.lean(h)).map((h) => [h, mc(fit.lean(h))])),
    leanM: Object.fromEntries(fit.L.houses.map((h) => [h, (PRIMM.leanMonths[h] || []).map((l) => (l ? vecR(l) : null))])),
    cnt: fit.cnt, houses: fit.L.houses, lone: [...fit.L.lone], yard,
    line: fit.events.filter((d) => d > t0 && d <= t1).map((d) => { const l = fit.levelAt(d); return l ? [iso(d), vecR(l)] : null; }).filter(Boolean),
  };
})() : null;
export const TPM = PRIMM ? (() => {
  const T0 = Date.now();
  const { months, t0, t1 } = PRIMM;
  const vec = (o) => PM_PARTIES.map((k) => o[k] ?? 0);
  const F_IMP = vec({ alp: 1, grn: FLOW.grn, onp: FLOW.onp, oth: FLOW.oth });
  const F_22 = vec({ alp: 1, grn: FLOW.grn, onp: ONP_FLOW_2022, oth: FLOW.oth });
  const F_ON = vec({ alp: 1, lnp: FP_ON.lnp, grn: FP_ON.grn, oth: FP_ON.oth });
  const BAND = vec({ lnp: FP_ON_BAND.lnp, grn: FP_ON_BAND.grn, oth: FP_ON_BAND.oth });
  const CNR = JUR ? (JUR.flows.threeCorner || 0) : FLOW_3CNR;
  const imp = tppRead(tppLin, F_IMP, CNR), on = tppRead(tppLin, F_ON, 0), s22 = tppRead(tppLin, F_22, CNR);
  const gap = tppRead(tppLin, F_IMP.map((v, q) => v - F_ON[q]), CNR);   // implied v Coalition less v One Nation
  const prim = tppRead(tppLin, vec({ onp: 1, lnp: -1 }), 0);                 // One Nation's primary less the Coalition's
  /* the ALP-v-ON table's own range at the shares (linear, points) */
  const cf = new Map(Object.keys(tppLin.days).map((d) => [+d, imp.band(+d, BAND)]));
  const daysAll = [...new Set([...months.map((m) => m.day), t1, t1 - 30])];
  const sm = (c) => { const lo = pmQuant(c, 0.025), hi = pmQuant(c, 0.975); return { v: pmMean(c), lo, hi, ci: (hi - lo) / 2, sd: (hi - lo) / 3.92 }; };
  const sig = (c) => ({ chg: c.v, lo: c.lo, hi: c.hi, sd: c.sd, ci: c.ci, sig: c.lo > 0 || c.hi < 0 });
  /* the nearest day the smoother kept (an event: a poll, a printed day) */
  const nearEv = (evs, d) => { let lo = 0, hi = evs.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (evs[m] <= d) lo = m; else hi = m; } return Math.abs(evs[lo] - d) <= Math.abs(evs[hi] - d) ? evs[lo] : evs[hi]; };
  /* each published pair on its own two-category fit: the classic pair, and
     (2026-11-27, user ask "update those pages to the model") the published
     Labor v One Nation figure, so its leans, its yardstick and the Poll
     disagreement line against it come out of a model as every other basis
     does. rows: altRowsFor's / tppRows' shape; field: the poll's printed
     figure, for the rounding step; aPts/sdPts: the term-opening prior on
     Labor's share, points */
  const pubFit = (rows, field, aPts, sdPts, seed) => {
    const pubRs = [];
    rows.forEach((r, i) => {
      const p = POLL_BY_KEY.get(r.key);
      if (!p || !(r.x > 0 && r.x < 100)) return;
      const s0 = pmDay(p.dateStart || p.date), e0 = pmDay(p.date);
      pubRs.push({ key: r.key, house: r.firm, idx: i, start: s0, end: e0, day: Math.round((s0 + e0) / 2), n: r.n / HL_DEFF,
        cats: [[0], [1]], vals: [r.x, 100 - r.x], full: true, step: pmStep([field(p) ?? r.x]), pub: p.published ? pmDay(p.published) : e0 });
    });
    pubRs.sort((a, b) => a.day - b.day || a.idx - b.idx);
    const a0 = aPts / 100, sdl = (sdPts / 100) * (1 / a0 + 1 / (1 - a0));
    let pf = null;
    try {
      pf = pubRs.length >= 2 ? fitPrimary(pubRs, { t0, t1, anchor: { mean: Float64Array.from([Math.log(a0 / (1 - a0))]), cov: Float64Array.from([sdl * sdl]) },
        jumps: new Set(PRIM_JUMPS.map(pmDay)), parties: ["alp", "lnp"], days: daysAll, pairs: [[t1, t1 - 30]], trend: true,
        nDraw: +(process.env.PRIM_NDRAW || 2000), seed, minCore: 4 }) : null;
    } catch (e) { console.warn(`two-party model: published fit (seed ${seed}) failed – ${e.message}`); pf = null; }
    return pf && (() => {
      const lin2 = (draws, withC) => { const n = draws.length / 2, o = new Float64Array(n); for (let i = 0; i < n; i++) o[i] = 100 * draws[i * 2]; return o; };
      const at = new Map(daysAll.map((d) => [d, sm(lin2(pf.shares(d)))]));
      const pinf = new Map(pubRs.map((r) => [r.key, pf.influence(r.idx)]).filter(([, f]) => f));
      return {
        months: months.map(({ ym, day }) => ({ ym, day, ...at.get(day) })), now: at.get(t1), prev: at.get(t1 - 30),
        chg: sig(sm(lin2(pf.pair(t1, t1 - 30)))), fit: pf,
        lean: (h) => { const d = pf.lean(h); return d ? sm(lin2(d)) : null; },
        leanMonths: (h) => pf.leanPath(h, months.map((m) => m.day)).map((l) => (l ? 100 * l[0] : null)),
        leanAt: (h, day) => { const l = pf.leanPath(h, [nearEv(pf.events, day)])[0]; return l ? 100 * l[0] : null; },
        yard: (key) => { const f = pinf.get(key); return f ? { v: 100 * f.level[0], he: f.he ? 100 * f.he[0] : null, dNow: 100 * f.dNow[0] } : null; },
        levelAt: (day) => { const l = pf.levelAt(nearEv(pf.events, day)); return l ? 100 * l[0] : null; },
        line: () => pf.events.filter((d) => d > t0 && d <= t1).map((d) => { const l = pf.levelAt(d); return l ? [new Date(d * 86400000).toISOString().slice(0, 10), r1(100 * l[0])] : null; }).filter(Boolean),
        houses: pf.L.houses, lone: pf.L.lone, cnt: pf.cnt, keys: new Set(pubRs.map((r) => r.key)), n: pubRs.length,
        kappa: Object.fromEntries([...pf.settings.kappa].filter(([h]) => !pf.L.lone.has(h))),
        ess: pf.ctx.laplace ? pf.ctx.laplace.ess : null, M: pf.settings.comps.length,
      };
    })();
  };
  const pub = pubFit(tppRows, (p) => p.tpp_alp, ELECTION.tpp_alp + TPP_MISS[0], TPP_MISS[1], 20261125);
  /* the published ALP-v-ON figure has no count to open on: the term opens on
     the implied reading's first month, loosely (±5 points), so the houses'
     own figures set the level from their first poll on */
  const onpub = JUR ? null : pubFit(altAON.rows, (p) => (ALT_BY.get(p.date + "|" + p.pollster) || {}).ao, on.months[0].v, 5, 20261127);
  const out = { imp, on, s22, gap, prim, cf, pub, onpub };
  console.log(`two-party model: implied ${r1(imp.now.v)} ±${r1(imp.now.ci)} (month ${imp.chg.chg >= 0 ? "+" : ""}${r1(imp.chg.chg)}, ${imp.chg.sig ? "significant" : "within the margin"}),`
    + ` ALP v ON ${r1(on.now.v)} ±${r1(on.now.ci)} + table ±${r1(cf.get(t1))}`
    + (pub ? `, published ${r1(pub.now.v)} ±${r1(pub.now.ci)} from ${pub.n} polls (ESS ${pub.ess ? pub.ess.toFixed(1) : "-"} of ${pub.M}; κ ${JSON.stringify(pub.kappa)})` : ", published: too few")
    + (onpub ? `, published ALP v ON ${r1(onpub.now.v)} ±${r1(onpub.now.ci)} from ${onpub.n} polls (κ ${JSON.stringify(onpub.kappa)})` : ", published ALP v ON: too few")
    + ` in ${((Date.now() - T0) / 1000).toFixed(1)}s`);
  return out;
})() : null;
/* a model lean in the house-effect interface the two-party consumers take
   (he.at(firm, ms), he.snapshot(), evidence maps for the leans panel) */
const tpmHe = (m) => {
  if (!m) return null;
  const cache = new Map();
  const at = (firm, t) => {
    if (!m.houses.includes(firm) || m.lone.has(firm)) return 0;
    const d = Math.min(PRIMM.t1, Math.max(PRIMM.t0 + 1, Math.round(t / 86400000)));
    const k = firm + "|" + d;
    if (!cache.has(k)) { const v = m.leanAt(firm, d); cache.set(k, v == null ? 0 : v); }
    return cache.get(k);
  };
  const snapshot = () => Object.fromEntries(m.houses.filter((h) => !m.lone.has(h)).map((h) => { const l = m.lean(h); return [h, { v: l ? r1(l.v) : 0, n: m.cnt[h] }]; }));
  return { at, snapshot, model: true };
};
export const houseEffectM = TPM && TPM.pub ? tpmHe(TPM.pub) : houseEffect;
export const onpubEffectM = TPM && TPM.onpub ? tpmHe(TPM.onpub) : altAON.he;
export const synthEffectM = TPM ? tpmHe(TPM.imp) : synthEffect;
export const synthOnEffectM = TPM ? tpmHe(TPM.on) : synthOnEffect;
if (TPM) {
  const kOf = (rows, ym) => rows.filter((r) => r.ym === ym).length;
  agg2ppSynth.splice(1, Infinity, ...TPM.imp.months.map((m) => ({ ym: m.ym, x: mx(m.ym), alp: r1(m.v), lnp: r1(100 - m.v), ci95: r1(m.ci), k: kOf(tppRowsSynth, m.ym) })));
  if (TPM.pub) agg2pp.splice(1, Infinity, ...TPM.pub.months.map((m) => ({ ym: m.ym, x: mx(m.ym), alp: r1(m.v), lnp: r1(100 - m.v), ci95: r1(m.ci), k: kOf(tppRows, m.ym) })));
  /* the published ALP-v-ON line on its fit, from the month of the first poll
     that publishes the pair (before it the line would be the prior alone) */
  if (TPM.onpub) {
    const first = Math.min(...altAON.rows.map((r) => r.mid));
    alt2pp.alp_on.splice(0, Infinity, ...TPM.onpub.months.filter((m) => ymMidMs(m.ym) >= first - 15 * 86400000)
      .map((m) => ({ ym: m.ym, x: mx(m.ym), a: r1(m.v), b: r1(100 - m.v), ci95: r1(m.ci), k: kOf(altAON.rows, m.ym) })));
  }
  agg2ppSynthOn.splice(0, Infinity, ...TPM.on.months.map((m) => ({ ym: m.ym, x: mx(m.ym), a: r1(m.v), b: r1(100 - m.v), ...onMargin(m.ci, TPM.cf.get(m.day)), k: kOf(tppRowsSynthOn, m.ym) })));
  if (synthBand) synthBand.splice(1, Infinity, ...TPM.imp.months.map((m, i) => {
    const e = TPM.s22.months[i];
    return { ym: m.ym, x: mx(m.ym), lo: r1(Math.min(m.v, e.v)), hi: r1(Math.max(m.v, e.v)) };
  }));
}
/* "imp" is synthEffect, and it is here because the site's DEFAULT two-party
   figure is the implied one, which subtracts synthEffect and not houseEffect.
   The panel used to draw only the published-2PP lean while telling the reader
   it was "the same house effect the aggregates subtract" — true until the
   default basis moved under it. A house's two 2PP leans are genuinely
   different quantities (Roy Morgan runs +1.6 on its published figure and
   -0.6/-1.7 on the ALP/ON primaries that drive its implied one), so both are
   emitted and the panel names which is which. */
/* A house leaves the leans panel when its newest measurable poll is ≈3.5
   months old, and re-enters when it next polls: a lean that stale is
   history, not a reading of how the house currently runs (the estimate
   itself already decays toward zero on the HE_HALF clock; this drops the
   series entirely). The clock is the dataset's newest poll (LATEST_ISO),
   the same "now" the aggregates read at. */
export const LEAN_STALE_DAYS = 107;
export const houseLean = Object.fromEntries([
  ["imp", synthEffect], ["tpp", houseEffect],
  /* The panel offers the SAME two bases on the other Labor contest. A house's
     lean on ALP-v-ON is its own quantity — the pairing is carried by the One
     Nation primary, where a house can sit two points off the field while
     sitting on it for the 2PP — and the published version measures its own
     private allocation of a flow nobody has ever counted. Both estimators
     already existed: synthOnEffect from §1d, and altSeries("ao")'s he, which
     that function has always returned and nothing read. */
  ["onimp", synthOnEffect], ["onpub", altAON.he],
  ["alp", primaryHE.alp], ["lnp", primaryHE.lnp], ["onp", primaryHE.onp],
  ["grn", primaryHE.grn], ["oth", primaryHE.oth]]
  .map(([k, he]) => [k, Object.fromEntries(Object.entries(he.evidenceN)
    .filter(([firm, n]) => n >= 3 && ddays(Date.parse(LATEST_ISO), he.evidenceLast[firm]) < LEAN_STALE_DAYS)
    .map(([firm]) => [
      firm,
      MONTHS.filter((ym) => ymMidMs(ym) >= he.evidenceFrom[firm])
        .map((ym) => ({ ym, v: r1(he.at(firm, ymMidMs(ym))) })),
    ]))]),
);
/* federal: the two-party leans from the model (§2t) – the implied ones the
   primaries' leans read through each table, the published one its own fit's -
   at each month's middle, from the month of the house's first poll on that
   measure this term; the same staleness rule */
if (TPM) {
  const lastBy = (rows) => { const o = new Map(); for (const r of rows) { const d = Math.round(r.mid / 86400000); const q = o.get(r.firm) || { n: 0, first: d, last: d }; q.n++; q.first = Math.min(q.first, d); q.last = Math.max(q.last, d); o.set(r.firm, q); } return o; };
  const put = (key, m, rows) => {
    if (!m) return;
    const by = lastBy(rows);
    houseLean[key] = Object.fromEntries(m.houses.filter((h) => !m.lone.has(h) && by.has(h) && by.get(h).n >= 3 && PRIMM.t1 - by.get(h).last < LEAN_STALE_DAYS)
      .map((h) => { const lm = m.leanMonths(h); return [h, PRIMM.months.map((mm, i) => ({ ym: mm.ym, v: lm[i] }))
        .filter((o, i) => o.v != null && pmDay(PRIMM.months[i].ym + "-28") >= by.get(h).first).map((o) => ({ ym: o.ym, v: r1(o.v) }))]; }));
  };
  put("imp", TPM.imp, tppRowsSynth); put("onimp", TPM.on, tppRowsSynthOn); put("tpp", TPM.pub, tppRows); put("onpub", TPM.onpub, altAON.rows);
}
/* federal: each house's lean on each primary from the model – the smoothed
   lean at each month's middle (settings at their mode), from the month its
   first poll this term falls in; the same staleness rule */
if (PRIMM) {
  const days = new Map();
  for (const r of PRIMM.readings) (days.get(r.house) || days.set(r.house, []).get(r.house)).push(r.day);
  PRIMARY_KEYS.forEach((k, q) => {
    houseLean[k] = Object.fromEntries(PRIMM.fit.L.houses
      .filter((h) => (days.get(h) || []).length >= 3 && PRIMM.t1 - Math.max(...days.get(h)) < LEAN_STALE_DAYS)
      .map((h) => {
        const first = Math.min(...days.get(h));
        return [h, PRIMM.months.map((m, i) => ({ m, l: PRIMM.leanMonths[h][i] }))
          .filter(({ m, l }) => l && pmDay(m.ym + "-28") >= first)
          .map(({ m, l }) => ({ ym: m.ym, v: r1(100 * l[q]) }))];
      }));
  });
}
