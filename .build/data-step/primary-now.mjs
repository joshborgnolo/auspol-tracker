/* primary-now.mjs: The current primary votes, and what each poll does to them. */
import { kalmanRun } from "../newtracker/kalman.mjs";
import { unpack as pmUnpack, PARTIES as PM_PARTIES } from "../newtracker/primary-model.mjs";
import { JUR, POLLS, noAggPoll, r1, r2, mean, refNow } from "./polls.mjs";
import {
  HE_WINDOW, SHRINK_K, SAMPLE_CAP, HL_DEFF, ddays, HL_WINDOW, HL_HALF, HL_TAPER, HE_HALF, weightedWithSe, nowcastPts, KF, kfDay, KF_NOW,
  kfAt, PRIMARY_KEYS, primaryVal, primaryRows, primaryHE, PRIM_JUMPS, pmDay, PRIMM, LEAN_STALE_DAYS,
} from "./averages.mjs";
import { pmYard } from "./poll-footprints.mjs";
import { individualPolls } from "./poll-rows.mjs";

/* ---- 7e. current primary = the 21-day nowcast, per party -----------------
   The reader-facing "current primary" is the headline construction itself –
   trailing 21d, 7d half-life, per-party house effects, sqrt-wave deflation –
   NOT the calendar month-to-date mean: early in a month that mean is a
   two-poll, shock-pure panel and runs points off every smoothed comparator
   in fast moves (2026-09-09 audit, .matilda/divergence-vs-bonham-bludger-2026-09.md,
   advisory A1). aggPrimary STAYS monthly – that series draws the charts and
   feeds the prediction history; this object is the point estimate the site
   quotes. The five-party check is aggPrimary's own, applied to the window:
   debiased per party, plain-window total alongside, renormalised only if the
   totals disagree by more than half a point. */
export const primaryNowAt = (ref, skip = null) => {
  /* federal: the model's posterior mean at that day (today or a month ago,
     the days §2m drew); n is the polls in the 21 days to it */
  if (PRIMM && skip == null) {
    const day = pmDay(new Date(ref).toISOString()), a = PRIMM.at.get(day);
    if (!a) throw new Error(`primaryNowAt: the model drew no shares for ${new Date(ref).toISOString().slice(0, 10)}`);
    const out = Object.fromEntries(PRIMARY_KEYS.map((k) => [k, r1(a[k].v)]));
    const n = PRIMM.readings.filter((r) => r.day <= day && day - r.day <= HL_WINDOW).length;
    return { ...out, n, parties: {}, plainTotal: null, adjTotal: null, rescaled: false, model: true };
  }
  if (KF) {   // /vic/: each party's trend at that day (§1a); null before a party's first reading
    const per = KF_NOW.primary || {}, out = {};
    for (const k of PRIMARY_KEYS) {
      const kf = per[k], day = kfDay(ref);
      if (!kf || day < kf.t0) return null;
      out[k] = r1(kfAt(kf, day).mu);
    }
    return { ...out, n: Math.max(...PRIMARY_KEYS.map((k) => per[k].obs.length)), parties: {}, plainTotal: null, adjTotal: null, rescaled: false };
  }
  const rowsOf = (k) => (skip ? primaryRows[k].filter((r) => r.key !== skip) : primaryRows[k]);
  const win = (k) => rowsOf(k).filter((r) => { const d = ddays(ref, r.mid); return d >= 0 && d <= HL_WINDOW; });
  const adj = {}, parties = {};
  let plainTotal = 0, adjTotal = 0, n = 0;
  for (const k of PRIMARY_KEYS) {
    const rows = win(k);
    if (!rows.length) return null;
    const est = weightedWithSe(nowcastPts(rowsOf(k), primaryHE[k], ref));
    adj[k] = est.v;
    const plain = mean(rows.map((r) => r.x));
    parties[k] = { plain: r2(plain), adj: r2(est.v) };
    plainTotal += plain; adjTotal += est.v;
    n = Math.max(n, est.n);
  }
  const rescaled = Math.abs(adjTotal - plainTotal) > 0.5;
  const out = {};
  for (const k of PRIMARY_KEYS) out[k] = r1(rescaled ? adj[k] * (plainTotal / adjTotal) : adj[k]);
  return { ...out, n, parties, plainTotal, adjTotal, rescaled };
};
export const primaryNow = primaryNowAt(refNow);
/* Each primary's month-on-month move, tested as the 2PP's is (synthChg,
   §7b): the party's nowcast now against the same thirty days earlier, two
   independent windows, the margin their root-sum-square. Unrescaled - the
   five-party renormalisation above is a display check, not a reading. The
   change log's findings read it (§8d); null on /vic/, whose lines are the
   Kalman trend. */
export const primaryChg = KF ? null : PRIMM ? Object.fromEntries(PRIMARY_KEYS.map((k) => {
  const c = PRIMM.chg[k];
  return [k, { chg: c.chg, changeCi95: c.changeCi95, changeSig: c.changeSig, lo: c.lo, hi: c.hi, pUp: c.pUp }];
})) : Object.fromEntries(PRIMARY_KEYS.map((k) => {
  const nw = weightedWithSe(nowcastPts(primaryRows[k], primaryHE[k], refNow));
  const pv = weightedWithSe(nowcastPts(primaryRows[k], primaryHE[k], refNow - 30 * 86400000));
  if (!nw || !pv) return [k, null];
  const seChg = Math.sqrt(nw.se ** 2 + pv.se ** 2);
  return [k, { chg: r1(nw.v - pv.v), changeCi95: r1(1.96 * seChg), changeSig: Math.abs(nw.v - pv.v) > 1.96 * seChg }];
}));

/* The constants the Primary tab's ALL POLLSTERS menu recompute reads (the
   client engine in pv-agg.js): one emission, exactly the DEFF comment's
   rule, so the two engines can't drift apart. The client mirrors §2's
   construction (weightedWithSe/nowcastPts/monthWithSe/houseEffectsFor)
   over the emitted individualPolls - whose noAgg flag already bakes in
   every eligibility decision made above - fed the same rows. */
export const aggSpec = { window: HL_WINDOW, half: HL_HALF, taper: HL_TAPER, deff: HL_DEFF,
                  sampleCap: SAMPLE_CAP, heWindow: HE_WINDOW, heHalf: HE_HALF, shrinkK: SHRINK_K,
                  // the leans panel's staleness cut (houseLean), which the flow editor re-draws
                  leanStaleDays: LEAN_STALE_DAYS };
/* the menu's ticks: every house that feeds the term's aggregates, in
   first-appearance order (a stopped house stays - its months still count) */
export const pvHouses = [...new Set(POLLS.filter((p) => !noAggPoll(p)).map((p) => p.pollster))];
/* federal: what the menu's browser copy of the model (pm-engine.js, generated
   from primary-model.mjs) needs to re-run it on the ticked houses – the
   settings at their mode, each house's noise, the election-day prior, the
   jump days, the month days and the polls as the model reads them. With
   every house ticked the menu shows the build's own figures (latest.primary
   and prev, a month ago); a subset is the model at these settings. */
export const primModel = PRIMM ? (() => {
  const S = PRIMM.fit.settings, th = pmUnpack(S.mode, PM_PARTIES.length, PRIMM.fit.ctx.prior.names);
  const an = PRIMM.fit.ctx.anchor;
  return { t0: PRIMM.t0, t1: PRIMM.t1, months: PRIMM.months.map((m) => [m.ym, m.day]), window: HL_WINDOW,
    th: { w: Array.from(th.w, (v) => +v.toPrecision(6)), ...Object.fromEntries(["d", "s", "J", "nu", "tau"].map((k) => [k, +th[k].toPrecision(6)])) },
    kappa: Object.fromEntries([...S.kappa].map(([h, k]) => [h, k])), anchor: { mean: Array.from(an.mean, (v) => +v.toPrecision(8)), cov: Array.from(an.cov, (v) => +v.toPrecision(8)) },
    jumps: PRIM_JUMPS.map(pmDay), minCore: 4,
    obs: PRIMM.readings.map((r) => [r.house, r.day, r2(r.n), r.step, r.cats, r.vals]),
    prev: Object.fromEntries(PRIMARY_KEYS.map((k) => [k, r1(PRIMM.prev[k].v)])),
    /* a state build's line has no One Nation before a poll printed it apart
       (aggPrimary's rule); a subset's line keeps the same day */
    onFirst: JUR && PRIMM.onFirst != null ? PRIMM.onFirst : null,
    /* and carries its line through a month with no poll (§2m's months) */
    carry: !!JUR };
})() : null;

/* ---- 7eb. each poll's footprint on the current primaries -----------------
   §3b's leave-one-out on the five-party nowcast, for the Primary tab's How it
   counts: the current primaries recomputed without the wave (the same rows,
   house effects and rescale rule - only the wave's own rows drop), beside
   the standing figures, identically rounded. Compact, as pyd: peff =
   { w: 1, <party>: [lo, hi] } for a wave inside the 21-day window, or
   { w: 0, t: { <party>: [lo, hi] } } for one outside it - the same pair read
   at the wave's own publication day (t absent where that day can't be
   estimated). /vic/: today's trend without the wave, rerun through each
   party's filter (every poll sits in the trend, so w is 1). */
const primEffByKey = (() => {
  const out = new Map();
  if (!primaryNow) return out;
  /* federal: every poll is in the model, so each has a footprint (w 1): the
     current primaries without the wave, through the smoother's
     cross-covariance (rank-one leave-one-out, settings at their mode) */
  if (PRIMM) {
    for (const r of PRIMM.readings) {
      const y = pmYard.get(r.key);
      if (!y) continue;
      const p = POLLS[r.idx], eff = { w: 1 };
      PRIMARY_KEYS.forEach((k, q) => { if (primaryVal(p, k) != null) eff[k] = [r1(primaryNow[k] - 100 * y.dNow[q]), primaryNow[k]]; });
      out.set(r.key, eff);
    }
    for (const [k, eff] of out) for (const [party, e] of Object.entries(eff)) {
      if (!Array.isArray(e)) continue;
      if (!Number.isFinite(e[0]) || Math.abs(e[1] - e[0]) > 4) throw new Error(`primary footprint out of range (${k} ${party}): ${JSON.stringify(e)}`);
    }
    return out;
  }
  const KFP = KF ? (KF_NOW.primary || {}) : null;
  const hiNow = primaryNow;
  for (const p of POLLS) {
    if (noAggPoll(p)) continue;
    const key = p.date + "|" + p.pollster;
    if (KF) {
      const eff = { w: 1 };
      for (const k of PRIMARY_KEYS) {
        const kf = KFP[k];
        if (!kf || !kf.obs.some((o) => o.key === key)) continue;
        const lo = kalmanRun(kf.obs.filter((o) => o.key !== key), { ...kf.opts, smooth: false }).final.mu;
        eff[k] = [r1(lo), r1(kf.final.mu)];
      }
      if (Object.keys(eff).length > 1) out.set(key, eff);
      continue;
    }
    const has = PRIMARY_KEYS.filter((k) => primaryRows[k].some((r) => r.key === key));
    if (!has.length) continue;
    const mid = primaryRows[has[0]].find((r) => r.key === key).mid;
    if (ddays(refNow, mid) >= 0 && ddays(refNow, mid) <= HL_WINDOW) {
      const lo = primaryNowAt(refNow, key);
      if (!lo) continue;
      const eff = { w: 1 };
      for (const k of has) eff[k] = [lo[k], hiNow[k]];
      out.set(key, eff);
    } else {
      /* outside today's window: the move it made on its own day, read with
         the rows that existed then (nowcastPts drops later ones) */
      const at = new Date(p.date).getTime();
      const hi = primaryNowAt(at), lo = primaryNowAt(at, key);
      const t = hi && lo ? Object.fromEntries(has.map((k) => [k, [lo[k], hi[k]]])) : null;
      out.set(key, { w: 0, ...(t ? { t } : {}) });
    }
  }
  // one wave moving a party's nowcast past four points is a bug in this file
  for (const [k, eff] of out) for (const [party, e] of Object.entries({ ...eff, ...(eff.t || {}) })) {
    if (!Array.isArray(e)) continue;
    if (!Number.isFinite(e[0]) || !Number.isFinite(e[1]) || Math.abs(e[1] - e[0]) > 4)
      throw new Error(`primary footprint out of range (${k} ${party}): ${JSON.stringify(e)}`);
  }
  return out;
})();
for (const r of individualPolls) {
  const e = primEffByKey.get(r.released + "|" + r.pollster);
  if (e) r.peff = e;
}
