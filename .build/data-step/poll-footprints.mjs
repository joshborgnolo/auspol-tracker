/* poll-footprints.mjs: Each poll against the averages: what it moves, and how far it sits from the polls around it. */
import { kalmanRun } from "../newtracker/kalman.mjs";
import { POLLS, noAggPoll, ALT_BY, r1, r2, mean, LATEST_ISO, refNow } from "./polls.mjs";
import {
  HE_WINDOW, midMs, ddays, HL_WINDOW, HEADLINE_K, tppRows, impFields, tppRowsSynth, tppRowsSynthOn, heV, weightedWithSe, nowcastAdj,
  monthWithSe, houseEffect, synthEffect, KF, kfDay, KF_T1, KF_NOW, kfAt, synthOnEffect, PRIMARY_KEYS, primaryVal, primaryRows, primaryHE,
  pmDay, PRIMM, altAON, alt2pp, TPM,
} from "./averages.mjs";

/* ---- 3b. each poll's footprint on the aggregates (leave-one-out) ---------
   The expanded tables answer "how much did THIS poll move the figure the
   reader sees up top?": the aggregate WITHOUT the poll, paired with the
   aggregate as it stands. House effects are NOT re-estimated inside the
   leave-one-out – a lean is a property of the whole cross-house consensus
   and the headline itself only relearns one slowly; what moves when one wave
   drops out is the weighting of the numbers it sat beside.
   Payload key `eff`, per poll, series key → { lo, hi, w[, m] }:
     lo  – the aggregate recomputed without this poll (ALP share, 0.1)
     hi  – the standing aggregate, identically rounded (so hi−lo is the move)
     w   – the poll sits inside the aggregation's window: without it, a zero
           move reads "before the window", not "no pull"
     t   – ONLY when w is 0: the same leave-one-out re-run at the poll's own
           publication day, so a wave that has since fallen out of the window
           can still say what it did when it was in one. Everything else is
           held identical - same rows, same house-effect curve, just read at
           `ref = this poll's date` instead of at the newest poll's, which is
           all `nowcastAdj` needs to see the window that closed on it
     m   – the ALP-v-ON line was measured against its MONTHLY mean (the
           series is too thin to nowcast), so w speaks about that month
   Series: `lnp` for a poll with a published classic pair; `imp` for every
   implied-eligible poll – a paired wave's primaries still pull the implied
   aggregate, which is the headline's default basis and is now reported
   beside the published-pair move; `onimp`, the same leave-one-out on the
   ALP-v-ON modelled-flow series; and `onp` additionally wherever the wave
   printed an ALP-v-ON head-to-head.
   Keys are absent (not null) wherever the poll has no row in that series. An
   empty 21-day window for the classic/implied nowcast emits nothing rather
   than mixing bases against the monthly-fallback the headline would show. */
const FOOTPRINT_THIN = 3, footprintThin = new Set(); // see the footprint guard below
export const effByKey = (() => {
  /* federal (§2t): every poll is in the model (w 1); its footprint is
     today's figure without it, through the smoother (the primary model's
     for the implied pairs, the published fit's for the published pair) */
  if (TPM) {
    const out = new Map();
    const has = { lnp: new Set(tppRows.map((r) => r.key)), imp: new Set(tppRowsSynth.map((r) => r.key)), onimp: new Set(tppRowsSynthOn.map((r) => r.key)), onp: new Set(altAON.rows.map((r) => r.key)) };
    const series = [["lnp", TPM.pub, TPM.pub && TPM.pub.now], ["imp", TPM.imp, TPM.imp.now], ["onimp", TPM.on, TPM.on.now], ["onp", TPM.onpub, TPM.onpub && TPM.onpub.now]].filter(([, m]) => m);
    for (const p of POLLS) {
      if (noAggPoll(p)) continue;
      const key = p.date + "|" + p.pollster, eff = {};
      for (const [k, m, now] of series) {
        if (!has[k].has(key)) continue;
        const y = m.yard(key);
        if (!y) continue;
        eff[k] = { lo: r1(now.v - y.dNow), hi: r1(now.v), w: 1 };
      }
      if (Object.keys(eff).length) out.set(key, eff);
    }
    return out;
  }
  /* /vic/: every poll sits in the trend (w is always 1), so its footprint
     is today's trend without it, rerun through the filter */
  if (KF) {
    const out = new Map();
    const series = [["lnp", KF_NOW.tpp], ["imp", KF_NOW.imp], ["onimp", KF_NOW.on]].filter(([, kf]) => kf);
    for (const p of POLLS) {
      if (noAggPoll(p)) continue;
      const key = p.date + "|" + p.pollster, eff = {};
      for (const [k, kf] of series) {
        if (!kf.obs.some((o) => o.key === key)) continue;
        const lo = kalmanRun(kf.obs.filter((o) => o.key !== key), { ...kf.opts, smooth: false }).final.mu;
        eff[k] = { lo: r1(lo), hi: r1(kf.final.mu), w: 1 };
      }
      if (Object.keys(eff).length) out.set(key, eff);
    }
    return out;
  }
  const ref = new Date(LATEST_ISO).getTime();
  const cur2pp = nowcastAdj(tppRows, houseEffect, ref);
  const curSynth = nowcastAdj(tppRowsSynth, synthEffect, ref);
  const synthKeys = new Set(tppRowsSynth.map((r) => r.key));
  const curSynthOn = nowcastAdj(tppRowsSynthOn, synthOnEffect, ref);
  const synthOnKeys = new Set(tppRowsSynthOn.map((r) => r.key));
  const inWin = (rows, key) => rows.some((r) => r.key === key
    && ddays(ref, r.mid) >= 0 && ddays(ref, r.mid) <= HL_WINDOW);
  /* how many OTHER waves the window holds beside `key`: with fewer than
     FOOTPRINT_THIN, one wave can honestly move a sparse series (the ALP-v-ON
     head-to-head) by more than the guard below allows */
  const others = (rows, key) => rows.filter((r) => r.key !== key
    && ddays(ref, r.mid) >= 0 && ddays(ref, r.mid) <= HL_WINDOW).length;
  const loo = (rows, he, key) => { const r = nowcastAdj(rows.filter((q) => q.key !== key), he, ref); return r ? r.v : null; };
  /* The same pair read at the poll's OWN day. nowcastAdj already drops rows
     with ddays < 0, so passing that day restricts the window to the polls
     that existed then - no separate filtering, and no risk of the two halves
     disagreeing about which rows are in scope. Null when the wave cannot be
     estimated on its own day (a lone poll leaves nothing to compare). */
  const thenPair = (rows, he, key, iso) => {
    const at = new Date(iso).getTime();
    const hi = nowcastAdj(rows, he, at);
    const lo = nowcastAdj(rows.filter((q) => q.key !== key), he, at);
    return hi && lo ? { lo: r1(lo.v), hi: r1(hi.v) } : null;
  };
  /* the ON matchup's CURRENT basis, mirroring altNowcast's gate: a nowcast
     where the series supports one, else the last monthly point it draws */
  const onpNow = altAON.adjusted ? nowcastAdj(altAON.rows, altAON.he, ref) : null;
  const onpMonth = alt2pp.alp_on.length ? alt2pp.alp_on[alt2pp.alp_on.length - 1] : null;
  const out = new Map();
  for (const p of POLLS) {
    if (noAggPoll(p)) continue;
    const key = p.date + "|" + p.pollster;
    const eff = {};
    if (p.tpp_alp != null && cur2pp) {
      const lo = loo(tppRows, houseEffect, key);
      if (lo != null) {
        eff.lnp = { lo: r1(lo), hi: r1(cur2pp.v), w: inWin(tppRows, key) ? 1 : 0 };
        if (!eff.lnp.w) { const t = thenPair(tppRows, houseEffect, key, p.date); if (t) eff.lnp.t = t; }
      }
    }
    /* not an `else`: a paired wave's primaries sit in the implied series too,
       so it moves BOTH aggregates and the row reports each move on its own
       basis (implied is the headline default) */
    if (synthKeys.has(key) && curSynth) {
      const lo = loo(tppRowsSynth, synthEffect, key);
      if (lo != null) {
        eff.imp = { lo: r1(lo), hi: r1(curSynth.v), w: inWin(tppRowsSynth, key) ? 1 : 0 };
        if (!eff.imp.w) { const t = thenPair(tppRowsSynth, synthEffect, key, p.date); if (t) eff.imp.t = t; }
      }
    }
    /* the ALP-v-ON pairing's implied series takes the same waves (impOk is
       its gate too), so every wave above also moves THAT aggregate */
    if (synthOnKeys.has(key) && curSynthOn) {
      const lo = loo(tppRowsSynthOn, synthOnEffect, key);
      if (lo != null) {
        eff.onimp = { lo: r1(lo), hi: r1(curSynthOn.v), w: inWin(tppRowsSynthOn, key) ? 1 : 0 };
        if (!eff.onimp.w) { const t = thenPair(tppRowsSynthOn, synthOnEffect, key, p.date); if (t) eff.onimp.t = t; }
      }
    }
    const ao = ALT_BY.get(key) && ALT_BY.get(key).ao;
    if (ao != null) {
      if (onpNow) {
        const r = nowcastAdj(altAON.rows.filter((q) => q.key !== key), altAON.he, ref);
        if (r) {
          eff.onp = { lo: r1(r.v), hi: r1(onpNow.v), w: inWin(altAON.rows, key) ? 1 : 0 };
          if (!eff.onp.w) { const t = thenPair(altAON.rows, altAON.he, key, p.date); if (t) eff.onp.t = t; }
        }
      } else if (onpMonth) {
        const rest = altAON.rows.filter((q) => q.key !== key && q.ym === onpMonth.ym);
        const est = altAON.adjusted ? monthWithSe(rest, altAON.he, onpMonth.ym) : null;
        const lo = est ? est.v : (rest.length ? mean(rest.map((q) => q.x)) : null);
        if (lo != null) eff.onp = { lo: r1(lo), hi: r1(onpMonth.a), w: inWin(altAON.rows, key) ? 1 : 0, m: 1 };
      }
    }
    const basisRows = { lnp: tppRows, imp: tppRowsSynth, onimp: tppRowsSynthOn, onp: altAON.rows };
    for (const b of Object.keys(eff)) {
      const n = eff[b].m ? altAON.rows.filter((q) => q.key !== key && q.ym === onpMonth.ym).length : others(basisRows[b], key);
      if (n < FOOTPRINT_THIN) footprintThin.add(key + "|" + b);
    }
    if (Object.keys(eff).length) out.set(key, eff);
  }
  return out;
})();
/* guard the estimator's own arithmetic: one wave may lean a weighted
   aggregate a point or so (the window carries ~ten), anything past that is a
   bug in this file, not data – measured moves run ±0.1–1pp */
for (const [k, eff] of effByKey) {
  for (const [b, e] of Object.entries(eff)) {
    if (!Number.isFinite(e.lo) || !Number.isFinite(e.hi))
      throw new Error(`poll footprint not finite (${k} ${b}): ${JSON.stringify(e)}`);
    // a thin window's big move is data, not arithmetic (2026-10-21: YouGov's
    // 20 Oct 50-50 ALP-v-ON against 53-55 readings moved the head-to-head
    // 4.8pp once the window held little else, and the build threw)
    if (Math.abs(e.hi - e.lo) > 4 && !footprintThin.has(k + "|" + b))
      throw new Error(`poll footprint out of range (${k} ${b}): ${JSON.stringify(e)}`);
  }
}

/* ---- 3c. each poll against the polls around it ---------------------------
   What an opened poll's "How it counts" holds it against, and the line its
   chart draws. It used to be the calendar month's average of the month the
   fieldwork ENDED in, which (a) early in a month rests on one or two polls -
   on 6 Oct 2026 October's was RedBridge's 2 Oct wave alone, so that wave was
   compared with itself and its "lean" was its own house lean back - and
   (b) put a wave fielded across a month's end against the wrong month.
   Now it is the headline's own estimator (sample weights, recency weights
   with the taper, sqrt(m) repeat deflation, each house's lean as of the
   day) read AT the wave's fieldwork midpoint with the window open both
   ways, so a past wave meets the polls either side of it and the newest
   meets the polls before it - at the latest poll the line is exactly the
   headline nowcast, so the chart ends on today's figure.
     yd[k]: { v, he, n } - v the estimate from the OTHER polls (the wave
            left out, as §3b's footprint leaves it out), he this house's lean
            at the midpoint (what the aggregate takes out of the wave), n how
            many other polls v rests on. Absent where none sits in the window.
     yardLine[k]: [[iso, v], ...] every 4 days plus the newest poll's day,
            every poll in; v null where the window holds none.
   /vic/ (KF): the trend is the Kalman smoother's path, so v is the path
   rerun without the wave and the line the path itself; he the filter's lean. */
export const YARD_STEP = 4;
/* a patch keeps only the stretch where leaving the wave out changes the
   line as printed (one decimal) - its ends usually don't */
export const trimPatch = (p, line) => {
  if (!p) return null;
  const same = (j) => p.v[j] === line[p.i + j][1];
  let a = 0, b = p.v.length - 1;
  while (a <= b && same(a)) a++;
  while (b >= a && same(b)) b--;
  return a > b ? null : { i: p.i + a, v: p.v.slice(a, b + 1) };
};
export function aroundPts(rows, he, ref, skip, k = HEADLINE_K) {
  const pts = [], waves = new Map();
  for (const a of rows) {
    if (skip && a.key === skip) continue;
    const d = Math.abs(ddays(ref, a.mid));
    if (d > k.window) continue;
    waves.set(a.firm, (waves.get(a.firm) || 0) + 1);
    pts.push({ w: (a.w0 ?? a.n) * k.weight(d), x: a.x - heV(he, a.firm, ref), n: a.n, firm: a.firm, ...(a.pq != null ? { pq: a.pq } : {}) });
  }
  for (const p of pts) p.w /= Math.sqrt(waves.get(p.firm));
  return pts;
}
function yardSeries(rows, he, kf, bare = false) {
  const at = new Map();                          // key -> { v, he, n, p }
  const DAY = 86400000, isoOf = (d) => new Date(d * DAY).toISOString().slice(0, 10);
  /* the grid: whole days, every YARD_STEP from the first poll, and the
     newest poll's day; the line is the estimate at each */
  const grid = (d0) => { const g = []; for (let d = d0; d < KF_T1; d += YARD_STEP) g.push(d); g.push(KF_T1); return g; };
  /* p: the stretch of line this wave sits in, redrawn WITHOUT it - the grid
     points within the window either side ({ i: first index, v: [...] }) - so
     the opened poll's chart draws the line its comparison was made against
     and the gap a reader sees is the gap the sentence states */
  const patch = (g, valAt, mid, win) => {
    const idx = g.map((d, i) => (Math.abs(d * DAY - mid) <= win * DAY ? i : -1)).filter((i) => i >= 0);
    return idx.length ? { i: idx[0], v: idx.map((i) => { const v = valAt(g[i]); return v == null ? null : r1(v); }) } : null;
  };
  if (kf) {
    const day = (ms) => Math.min(KF_T1, kfDay(ms));
    const pathAt = (run, d) => (d >= KF_T1 ? run.final.mu : run.path[Math.max(0, d - kf.t0)].mu);
    const g = grid(kf.t0 + 1);
    for (const r of rows) {
      const o = kf.obs.find((q) => q.key === r.key);
      if (!o) continue;
      const rest = kf.obs.filter((q) => q !== o);
      if (!rest.length) continue;
      const run = kalmanRun(rest, { ...kf.opts, smooth: true });
      /* a wave reaches the whole smoothed path, but past ~two months either
         side its pull is under a hundredth of a point */
      at.set(r.key, { v: r2(pathAt(run, day(r.mid))), he: r2(kf.leans[r.firm] || 0), n: rest.length,
                      ...(bare ? {} : { p: patch(g, (d) => pathAt(run, d), r.mid, 60) }) });
    }
    const line = bare ? [] : g.map((d) => [isoOf(d), r1(kfAt(kf, d).mu)]);
    for (const y of at.values()) { const t = trimPatch(y.p, line); if (t) y.p = t; else delete y.p; }
    return { at, line, member: new Set(kf.obs.map((o) => o.key)), outside: (mid, firm) => ({ v: r2(kfAt(kf, day(mid)).mu), he: kf.leans[firm] != null ? r2(kf.leans[firm]) : null, n: kf.obs.length }) };
  }
  if (!rows.length) return { at, line: [], member: new Set(), outside: () => null };
  const g = grid(Math.floor(Math.min(...rows.map((r) => r.mid)) / DAY));
  const est = (t, skip) => { const e = weightedWithSe(aroundPts(rows, he, t, skip)); return e ? e.v : null; };
  for (const r of rows) {
    const e = weightedWithSe(aroundPts(rows, he, r.mid, r.key));
    if (e) at.set(r.key, { v: r2(e.v), he: r2(heV(he, r.firm, r.mid)), n: e.n,
                           ...(bare ? {} : { p: patch(g, (d) => est(Math.min(d * DAY, refNow), r.key), r.mid, HEADLINE_K.window) }) });
  }
  const line = bare ? [] : g.map((d) => { const v = est(Math.min(d * DAY, refNow), null); return [isoOf(d), v == null ? null : r1(v)]; });
  for (const y of at.values()) { const t = trimPatch(y.p, line); if (t) y.p = t; else delete y.p; }
  /* a wave the series never took - an SMS poll (NO_AGG_HOUSES), or one whose
     primaries show rebased under a documented anomaly but stay out of the
     implied aggregate - still meets the polls around it, all of them in;
     he is its house's lean where the series measured one, else null */
  const outside = (mid, firm) => {
    const e = weightedWithSe(aroundPts(rows, he, mid, null));
    const hv = he && he.evidenceN && he.evidenceN[firm] != null ? r2(heV(he, firm, mid)) : null;
    return e ? { v: r2(e.v), he: hv, n: e.n } : null;
  };
  return { at, line, member: new Set(rows.map((r) => r.key)), outside };
}
/* federal (§2t): the yardstick is the model's line at the wave's fieldwork
   estimated without it (rank-one leave-one-out), he the house's lean then,
   the line the model's own through every poll */
function yardModel(rows, m) {
  const at = new Map();
  for (const r of rows) {
    const y = m.yard(r.key);
    if (y) at.set(r.key, { v: r2(y.v), he: y.he == null ? null : r2(y.he), n: m.keys.size - 1 });
  }
  const dayOf = (mid) => Math.min(PRIMM.t1, Math.max(PRIMM.t0 + 1, Math.round(mid / 86400000)));
  return { at, line: m.line(), member: new Set(rows.filter((r) => at.has(r.key)).map((r) => r.key)),
    outside: (mid, firm) => {
      const d = dayOf(mid), v = m.levelAt(d) ?? (() => { const e = m.months.reduce((b, q) => (Math.abs(q.day - d) < Math.abs(b.day - d) ? q : b), m.months[0]); return e ? e.v : null; })();
      const he = m.houses.includes(firm) && !m.lone.has(firm) ? m.leanAt(firm, d) : null;
      return v == null ? null : { v: r2(v), he: he == null ? null : r2(he), n: m.keys.size };
    } };
}
const yardBy = {
  lnp: TPM && TPM.pub ? yardModel(tppRows, TPM.pub) : yardSeries(tppRows, houseEffect, KF ? KF_NOW.tpp : null),
  imp: TPM ? yardModel(tppRowsSynth, TPM.imp) : yardSeries(tppRowsSynth, synthEffect, KF ? KF_NOW.imp : null),
  onimp: TPM ? yardModel(tppRowsSynthOn, TPM.on) : yardSeries(tppRowsSynthOn, synthOnEffect, KF ? KF_NOW.on : null),
  onp: TPM && TPM.onpub ? yardModel(altAON.rows, TPM.onpub) : yardSeries(altAON.rows, altAON.adjusted ? altAON.he : null, null),
};
export const yardLine = Object.fromEntries(Object.entries(yardBy).map(([k, s]) => [k, s.line]));
// which waves have a figure on each series (an SMS wave's yardstick is only
// worth carrying where it has a figure to hold against it)
const YARD_HAS = { lnp: (p) => p.tpp_alp != null, imp: (p) => impFields(p).alpImp != null, onimp: (p) => impFields(p).alpOnImp != null,
                   onp: (p) => !!(ALT_BY.get(p.date + "|" + p.pollster) || {}).ao };
export const ydOf = (p) => {
  const key = p.date + "|" + p.pollster, o = {};
  for (const [k, s] of Object.entries(yardBy)) {
    // a member with no other poll in reach has nothing to be held against
    const y = s.at.has(key) ? s.at.get(key) : !s.member.has(key) && YARD_HAS[k](p) ? s.outside(midMs(p), p.pollster) : null;
    if (y) o[k] = y;
  }
  return Object.keys(o).length ? o : null;
};
// a two-party share outside 20-80 is arithmetic gone wrong, not data (a
// null lean is the model's one-off house: none measured, none taken out)
for (const [k, s] of Object.entries(yardBy)) {
  for (const [key, y] of s.at) {
    if (!Number.isFinite(y.v) || !(Number.isFinite(y.he) || y.he === null) || y.v < 20 || y.v > 80)
      throw new Error(`poll yardstick out of range (${k} ${key}): ${JSON.stringify(y)}`);
  }
}
/* The same for each party's primary, for the Primary tab's How it counts:
   the headline primary estimator (§7e's nowcast construction, each party on
   its own house effects) read at the wave's fieldwork midpoint, window open
   both ways, the wave left out. Compact, at the one decimal the rail prints
   (so its sums check down the column): pyd = { n, <party>: [v, he] } - v the
   other polls' estimate, he this house's lean on the party then (null where
   none is measured), n the most other polls any party's estimate rests on.
   No line or patch: that rail draws one strip per party, not a chart. A
   wave the aggregate never takes (an SMS poll) still meets the polls around
   it, all of them in, as ydOf's outsiders do. */
const primYardBy = PRIMM ? {} : Object.fromEntries(PRIMARY_KEYS.map((k) => [k, yardSeries(primaryRows[k], primaryHE[k], KF ? ((KF_NOW.primary || {})[k] || null) : null, true)]));
/* federal: the model's – the average pollster at the wave's fieldwork
   midpoint estimated without it (leave-one-out), and the house's lean then;
   n the other polls within four weeks either side. A wave the model never
   takes meets the line with every poll in. */
export const pmYard = PRIMM ? (() => {
  const out = new Map();
  for (const r of PRIMM.readings) {
    const inf = PRIMM.fit.influence(r.idx);
    if (!inf) continue;
    const n = PRIMM.readings.filter((q) => q !== r && Math.abs(q.day - r.day) <= HE_WINDOW).length;
    out.set(r.key, { level: inf.level, he: inf.he, dNow: inf.dNow, n });
  }
  return out;
})() : null;
export const pydOf = (p) => {
  if (PRIMM) {
    const key = p.date + "|" + p.pollster, y = pmYard.get(key), o = {};
    if (y) {
      PRIMARY_KEYS.forEach((k, q) => { if (primaryVal(p, k) != null) o[k] = [r1(100 * y.level[q]), y.he ? r1(100 * y.he[q]) : null]; });
      return Object.keys(o).length ? { n: y.n, ...o } : null;
    }
    const day = Math.round((pmDay(p.dateStart || p.date) + pmDay(p.date)) / 2), lv = PRIMM.fit.levelAt(day);
    if (!lv) return null;
    const lean = PRIMM.fit.L.coef.has(p.pollster) && !PRIMM.fit.L.lone.has(p.pollster) ? PRIMM.fit.leanPath(p.pollster, [day])[0] : null;
    PRIMARY_KEYS.forEach((k, q) => { if (primaryVal(p, k) != null) o[k] = [r1(100 * lv[q]), lean ? r1(100 * lean[q]) : null]; });
    return Object.keys(o).length ? { n: PRIMM.readings.filter((q) => Math.abs(q.day - day) <= HE_WINDOW).length, ...o } : null;
  }
  const key = p.date + "|" + p.pollster, o = {};
  let n = 0;
  for (const k of PRIMARY_KEYS) {
    const s = primYardBy[k];
    const y = s.at.has(key) ? s.at.get(key) : !s.member.has(key) && primaryVal(p, k) != null ? s.outside(midMs(p), p.pollster) : null;
    if (y) { o[k] = [r1(y.v), y.he == null ? null : r1(y.he)]; n = Math.max(n, y.n); }
  }
  return Object.keys(o).length ? { n, ...o } : null;
};
// a primary share past 0-70 is arithmetic gone wrong, not data
for (const [k, s] of Object.entries(primYardBy)) {
  for (const [key, y] of s.at) {
    if (!Number.isFinite(y.v) || !Number.isFinite(y.he) || y.v < 0 || y.v > 70)
      throw new Error(`primary yardstick out of range (${k} ${key}): ${JSON.stringify(y)}`);
  }
}
