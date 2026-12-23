/* ====================================================================
   pv-agg.js - the Primary tab's "All pollsters" recompute.

   The primary-vote panel's pollster menu answers "what do the primary
   figures say if ONLY these houses' polls exist?" by re-running §2's
   estimator in the browser over the selected subset. Lives in the PLAIN
   layer (after engine.js sets window.AP, before any component) so there is
   ONE implementation in the client: the panel calls it from rd-panels.jsx,
   the parity test (test-pv-recompute.mjs) evals this same file in a vm
   context against the data bundle. It is a MIRROR of gen-data.mjs's
   weightedWithSe / nowcastPts / monthWithSe / houseEffectsFor and §2's
   aggPrimary + primaryNowAt - the constants it runs on all arrive in
   D.aggSpec (gen-data's comment beside aggSpec is the drift rule), so a
   server constant change tracks automatically and the parity test is the
   net that catches a logic divergence.

   Semantics of the subset, by construction (identical by calling the same
   functions on the filtered rows):
   - house effects are re-measured on the SUBSET, so a consensus window
     that drops below houseEffectsFor's 3-neighbour floor contributes no
     lean - the subset is a different estimator, not the published one
     minus houses;
   - the five-party debias rescale (adj vs plain totals, > 0.5) re-fires
     on the subset's own totals;
   - refNow is the newest fieldwork-end across the WHOLE emitted set,
     matching server's LATEST_ISO (never recomputed over the subset);
   - rows the server excludes carry noAgg on the emitted row (NO_AGG,
     per-row noAgg and reusesWaves all baked in server-side) - the client
     never re-derives eligibility itself.

   Row mapping from an emitted individualPolls row to the estimator's
   input: ym -> row.ym, mid -> row.mid (the exact midMs; a row with no
   fieldwork window carries none and its mid is its released day - NEVER
   the truncated fmid date: odd-length windows land on half-days and the
   lean-neighbour windows read the half-day), n -> sampleEff*deff where
   published else min(sample, cap) with the server's 1200 fallback,
   x -> row.pp[k] where the row carries one (a house that keeps its
   undecided in the base, rescaled to 100 server-side - row.p is then the
   printed table), else row.p[k] (p.oth is ALREADY ind+oth combined).

   Wrapped in an IIFE so nothing lands in the shared top-level lexical
   scope (the plain-layer hazard np-project.js's banner calls out).
   ==================================================================== */
(() => {
  "use strict";
  const PK = ["alp", "lnp", "grn", "onp", "oth"];
  const DAY = 86400000;
  const LN2 = Math.log(2);
  const r1 = (v) => Math.round(v * 10) / 10;
  const ddays = (a, b) => (a - b) / DAY;
  const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const isoMs = (iso) => Date.parse(iso + "T00:00:00Z");

  /* gen-data: weightedWithSe - one construction for the nowcast and the
     monthly points alike (its comment is the contract; pts are
     { w, x, n }). */
  function weightedWithSe(pts, spec) {
    let sw = 0, sw2 = 0, swx = 0;
    for (const p of pts) { sw += p.w; sw2 += p.w * p.w; swx += p.w * p.x; }
    if (!sw) return null;
    const m = swx / sw;
    const nEff = (sw * sw) / sw2;
    const wVar = pts.reduce((t, p) => t + p.w * (p.x - m) ** 2, 0) / sw;
    const seSpread = nEff > 1 ? Math.sqrt(wVar / (nEff - 1)) : Infinity;
    const pqOf = (p) => (p.pq != null ? p.pq : (m / 100) * (1 - m / 100) * 1e4);
    const seFloor = Math.sqrt(pts.reduce((t, p) => t + p.w * p.w * spec.deff * pqOf(p) / p.n, 0)) / sw;
    const se = Math.max(Number.isFinite(seSpread) ? seSpread : 0, seFloor);
    return { v: m, n: pts.length, se, nEff };
  }

  /* gen-data: houseEffectsFor - lean against OTHER houses' consensus within
     ±heWindow days, >= 3 neighbours, pooled with the heHalf half-life and
     shrunk by shrinkK; read at the time a figure is taken. Only `at` is
     needed here (no emitted snapshots in the recompute). */
  function houseEffectsFor(rows, spec) {
    const devs = [];
    for (const a of rows) {
      let sw = 0, swx = 0, k = 0;
      for (const b of rows) {
        if (b === a || Math.abs(ddays(b.mid, a.mid)) > spec.heWindow) continue;
        if (b.firm === a.firm) continue;
        sw += b.n; swx += b.n * b.x; k++;
      }
      if (k < 3) continue;
      devs.push({ firm: a.firm, mid: a.mid, dev: a.x - swx / sw });
    }
    const byFirm = Object.create(null);
    for (const d of devs) (byFirm[d.firm] || (byFirm[d.firm] = [])).push(d);
    const at = (firm, t) => {
      let sw = 0, swx = 0;
      for (const d of byFirm[firm] || []) {
        if (d.mid > t) continue;
        const w = Number.isFinite(t) ? Math.exp(-LN2 * ddays(t, d.mid) / spec.heHalf) : 1;
        sw += w; swx += w * d.dev;
      }
      if (!sw) return 0;
      return (sw / (sw + spec.shrinkK)) * (swx / sw);
    };
    const evidenceN = {}, evidenceFrom = {}, evidenceLast = {};
    for (const d of devs) {
      evidenceN[d.firm] = (evidenceN[d.firm] || 0) + 1;
      if (evidenceFrom[d.firm] == null || d.mid < evidenceFrom[d.firm]) evidenceFrom[d.firm] = d.mid;
      if (evidenceLast[d.firm] == null || d.mid > evidenceLast[d.firm]) evidenceLast[d.firm] = d.mid;
    }
    return { at, evidenceN, evidenceFrom, evidenceLast, estimable: devs.length > 0 };
  }
  const heV = (he, firm, t) => (he && typeof he.at === "function" ? he.at(firm, t) : 0);

  /* gen-data: nowcastPts at the headline window - recency decay (half-life
     = spec.half day half-life of e-folding) times the half-cosine taper
     from spec.taper days to the spec.window edge, a house's m window waves
     counting for sqrt(m). */
  function nowcastPts(rows, he, ref, spec) {
    const taperW = (d) => (d <= spec.taper ? 1 : 0.5 * (1 + Math.cos(Math.PI * (d - spec.taper) / (spec.window - spec.taper))));
    const pts = [];
    const waves = new Map();
    for (let i = 0; i < rows.length; i++) {
      const a = rows[i];
      const d = ddays(ref, a.mid);
      if (d < 0 || d > spec.window) continue;
      waves.set(a.firm, (waves.get(a.firm) || 0) + 1);
      const w = (a.w0 != null ? a.w0 : a.n) * Math.exp(-LN2 * d / spec.half) * taperW(d);
      pts.push({ ri: i, w, x: a.x - heV(he, a.firm, ref), n: a.n, firm: a.firm, ...(a.pq != null ? { pq: a.pq } : {}) });
    }
    for (const p of pts) p.w /= Math.sqrt(waves.get(p.firm));
    return pts;
  }

  /* gen-data: monthWithSe - one calendar month, sample-weighted only,
     same sqrt(m) deflation and the lean read at the month's midpoint. */
  function monthWithSe(rows, he, ym, spec) {
    const rs = rows.filter((r) => r.ym === ym);
    const waves = new Map();
    for (const r of rs) waves.set(r.firm, (waves.get(r.firm) || 0) + 1);
    return weightedWithSe(rs.map((r) => ({
      w: r.n / Math.sqrt(waves.get(r.firm)),
      x: r.x - heV(he, r.firm, isoMs(ym + "-15")),
      n: r.n,
      ...(r.pq != null ? { pq: r.pq } : {}),
    })), spec);
  }

  /* The emitted rows as the estimator sees them, house-filtered. houses is
     an array of canonical house names, or null for every house. Returns
     { rows, refNow } where rows[i] = { ym, mid, n, firm, x:{alp..oth} }
     and refNow mirrors server's LATEST_ISO over the UNFILTERED set. */
  function rowsFor(houses) {
    const D = window.AP.D, spec = D.aggSpec;
    const all = D.individualPolls || [];
    const keep = houses ? new Set(houses) : null;
    let refNow = 0;
    for (const q of all) { const t = isoMs(q.released); if (t > refNow) refNow = t; }
    const rows = [];
    for (const q of all) {
      if (q.noAgg) continue;
      if (keep && !keep.has(q.pollster)) continue;
      if (!(q.pp || q.p)) continue;
      const mid = q.mid != null ? q.mid : isoMs(q.released);
      rows.push({
        ym: q.ym, mid, firm: q.pollster,
        n: q.sampleEff != null ? q.sampleEff * spec.deff : Math.min(q.sample || 1200, spec.sampleCap),
        x: q.pp || q.p,
      });
    }
    return { rows, refNow };
  }

  /* window.AP.pvAgg(houses) -> {
       months:  aggPrimary-shaped rows [{ ym, x, alp..oth, ci:{...} }] -
                no election row (the panel splices D.aggPrimary[0] itself);
       now:     primaryNowAt's headline { alp..oth, n } or null when any
                party has nothing inside the window;
       monthsOk: months that have any emitted poll in the house set (the
                node-existence rule keys off all rows, noAgg included);
     } */
  window.AP = window.AP || {};
  /* federal: the primary model (gen-data §2m) re-run on the ticked houses
     by its browser copy (pm-engine.js, generated from primary-model.mjs) at
     the build's settings (D.primModel) – the regular houses among them set
     the zero, each counting once. With every aggregating house ticked it is
     the build's own figures (the published draws' summaries), exactly; the
     subset's band is the smoother's, carried to the shares by the delta
     method. opts.engine forces the re-run (the parity test's check that the
     browser copy reproduces the build). */
  const pmAgg = (houses, opts) => {
    const D = window.AP.D, M = D.primModel, E = window.AP.pmEngine, DAY0 = 86400000;
    const { refNow } = rowsFor(houses);
    const sel = houses ? new Set(houses) : null;
    /* nothing of the set in the archive: the panel's dry state */
    if (!(D.individualPolls || []).some((q) => (!sel || sel.has(q.pollster)) && !q.noAgg && q.p))
      return { months: [], now: null, refNow, nowAt: () => null };
    const everyHouse = !sel || D.pvHouses.every((h) => sel.has(h));
    if (everyHouse && !(opts && opts.engine)) {
      const now = D.latest.primary ? { ...D.latest.primary, n: M.obs.filter((o) => M.t1 - o[1] >= 0 && M.t1 - o[1] <= M.window).length } : null;
      return { months: D.aggPrimary.slice(1).map((m) => ({ ...m, ci: { ...m.ci } })), now, refNow,
               nowAt: (ref) => { const d = Math.floor(ref / DAY0); return d === M.t1 ? now : d === M.t1 - 30 ? { ...M.prev } : null; } };
    }
    const readings = M.obs.filter((o) => !sel || sel.has(o[0])).map((o, idx) => ({ house: o[0], day: o[1], n: o[2], step: o[3], cats: o[4], vals: o[5], idx }));
    if (!readings.length) return { months: [], now: null, refNow, nowAt: () => null };
    const prep = E.prepare(readings, { t0: M.t0, t1: M.t1, minCore: M.minCore, trend: true });
    const jumps = new Set(M.jumps.filter((d) => d > M.t0 && d <= M.t1));
    const events = [...new Set([M.t0, ...prep.obs.map((o) => o.day), ...M.months.map((m) => m[1]), M.t1, M.t1 - 30, ...jumps])].filter((d) => d >= M.t0 && d <= M.t1).sort((a, b) => a - b);
    const th = { ...M.th, w: Float64Array.from(M.th.w) };
    const kappa = new Map(Object.entries(M.kappa));
    const anchor = { mean: Float64Array.from(M.anchor.mean), cov: Float64Array.from(M.anchor.cov) };
    const { sm } = E.filterSmooth(prep.obs, prep.L, events, th, { anchor, jumps, kappa, lone: prep.L.lone });
    const N = prep.L.N, Dd = prep.L.D, ev = new Map(events.map((d, i) => [d, i]));
    const sharesAt = (day) => {
      const k = ev.get(day);
      if (k == null) return null;
      const eta = sm.xs.subarray(k * N, k * N + Dd), p = E.softmaxAlr(eta), o = { ci: {} };
      /* the delta method on a sum of shares (weights c over the five) */
      const band = (c) => {
        let v = 0;
        for (let i = 0; i < Dd; i++) for (let j = 0; j < Dd; j++) {
          let ji = 0, jj = 0;
          for (let a = 0; a < c.length; a++) if (c[a]) { ji += c[a] * p[a] * ((a === i ? 1 : 0) - p[i]); jj += c[a] * p[a] * ((a === j ? 1 : 0) - p[j]); }
          v += ji * sm.Ps[k * N * N + i * N + j] * jj;
        }
        return r1(196 * Math.sqrt(v));
      };
      PK.forEach((key, a) => { o[key] = r1(100 * p[a]); o.ci[key] = band(PK.map((_, b) => (b === a ? 1 : 0))); });
      /* a state build: before One Nation's first separate reading, others
         includes it and One Nation has no line (the build's own rule) */
      if (M.onFirst != null && day < M.onFirst) {
        const qo = PK.indexOf("onp"), qx = PK.indexOf("oth");
        o.oth = r1(100 * (p[qo] + p[qx])); o.ci.oth = band(PK.map((_, b) => (b === qo || b === qx ? 1 : 0)));
        o.onp = null; delete o.ci.onp;
      }
      return o;
    };
    const live = (day) => readings.filter((r) => day - r.day >= 0 && day - r.day <= M.window).length;
    const have = new Set();
    for (const q of D.individualPolls || []) if (!sel || sel.has(q.pollster)) have.add(q.ym);
    /* federally the months the ticked houses polled in; a state build's line
       carries on through empty months from the set's first poll (M.carry) */
    const firstYm = [...have].sort()[0];
    const months = M.months.filter(([ym]) => (M.carry ? ym >= firstYm : have.has(ym))).map(([ym, day]) => { const o = sharesAt(day); return { ym, x: D.mx(ym), ...o }; });
    const nowS = live(M.t1) ? sharesAt(M.t1) : null;
    const now = nowS ? { ...Object.fromEntries(PK.map((k) => [k, nowS[k]])), n: live(M.t1) } : null;
    const nowAt = (ref) => {
      const d = Math.floor(ref / DAY0);
      if (d === M.t1) return now;
      if (d === M.t1 - 30 && live(d)) { const o = sharesAt(d); return Object.fromEntries(PK.map((k) => [k, o[k]])); }
      return null;
    };
    return { months, now, refNow, nowAt };
  };
  window.AP.pvAgg = (houses, opts) => {
    if (window.AP.D.primModel && window.AP.pmEngine) return pmAgg(houses, opts);
    const D = window.AP.D, spec = D.aggSpec;
    const { rows, refNow } = rowsFor(houses);
    const rowsK = {};
    for (const k of PK) {
      rowsK[k] = [];
      for (const r of rows) if (r.x[k] != null) rowsK[k].push({ ym: r.ym, mid: r.mid, x: r.x[k], n: r.n, firm: r.firm });
    }
    const he = {};
    for (const k of PK) he[k] = houseEffectsFor(rowsK[k], spec);

    /* primaryNowAt: the window per party, debiased on the subset's own
       leans, renormalised only when the debiased total drifts past 0.5
       from the plain total. */
    const nowAt = (ref) => {
      const adj = {};
      let plainTotal = 0, adjTotal = 0, n = 0;
      for (const k of PK) {
        const win = rowsK[k].filter((r) => { const d = ddays(ref, r.mid); return d >= 0 && d <= spec.window; });
        if (!win.length) return null;
        const est = weightedWithSe(nowcastPts(rowsK[k], he[k], ref, spec), spec);
        adj[k] = est.v;
        plainTotal += mean(win.map((r) => r.x));
        adjTotal += est.v;
        n = Math.max(n, est.n);
      }
      const rescaled = Math.abs(adjTotal - plainTotal) > 0.5;
      const out = {};
      for (const k of PK) out[k] = r1(rescaled ? adj[k] * (plainTotal / adjTotal) : adj[k]);
      out.n = n;
      return out;
    };
    const now = nowAt(refNow);

    /* aggPrimary: one node per month the house SET saw any poll at all
       (server keys existence off its full POLLS the same way); per party
       the month-with-SE estimate or null (null, never 0 - a party the set
       didn't measure that month draws a gap, not a floor). */
    const have = new Set();
    for (const q of D.individualPolls || []) {
      if (houses && !new Set(houses).has(q.pollster)) continue;
      have.add(q.ym);
    }
    const months = [];
    for (const ym of D.MONTHS) {
      if (!have.has(ym)) continue;
      const o = { ym, x: D.mx(ym), ci: {} };
      let plainTotal = 0;
      for (const k of PK) {
        const rs = rowsK[k].filter((r) => r.ym === ym);
        if (!rs.length) { o[k] = null; continue; }
        const est = monthWithSe(rowsK[k], he[k], ym, spec);
        o[k] = est.v;
        o.ci[k] = r1(1.96 * est.se);
        plainTotal += mean(rs.map((r) => r.x));
      }
      const adjTotal = PK.reduce((s, k) => s + (o[k] == null ? 0 : o[k]), 0);
      if (adjTotal > 0 && Math.abs(adjTotal - plainTotal) > 0.5)
        for (const k of PK) if (o[k] != null) o[k] *= plainTotal / adjTotal;
      for (const k of PK) if (o[k] != null) o[k] = r1(o[k]);
      months.push(o);
    }
    return { months, now, refNow, nowAt };
  };

  /* ==================================================================
     window.AP.flowAgg(T) - the More menu's flow editor. The reader types
     their own shares into the explainer row's two flow tables and the
     implied two-party figures are read again through them, by gen-data's
     own constructions (the comments there are the contract):
       §1b  agg2ppSynth -> synth2pp      (monthly, Labor v Coalition, the
                                          election row re-read too)
       §1c  synthBand   -> flowSens      (the 2022 One Nation cell's edge)
       §1d  agg2ppSynthOn -> synthOn     (monthly, Labor v One Nation)
       §7b  synthNow/synth1mo/synthChg -> synthLatest
       §7f  onImp       -> latest.onImp  (current primaries, a month ago's
                                          from the same primaryNowAt)
       §8   rivalEvidence/rivalWalk -> rivalWalk, latest.rivalLead
     plus each poll's own alpImp / alpOnImp (impFields).
     T = { lnp: {grn, onp, oth}, onp: {lnp, grn, oth}, onBand, cnr, onp22 },
     shares of each group reaching Labor - D.flowTables' shape. Every
     series is linear in the table, so nothing else in the estimator moves:
     the same waves (noAgg / impOut, the server's flags), the same weights,
     house effects re-measured on the re-read rows as the server measures
     them. test-pv-recompute.mjs runs this at the site's own table and holds
     it to the build's figures. Null where the lines are a Kalman trend
     (/vic/), which this mirror does not carry. ================== */
  /* federal (gen-data §2t): the implied two-party figures are linear reads
     of the primary model, D.tppLin, through a table - the reader's here -
     by the build's own function (tppRead, primary-model.mjs, shipped in
     pm-engine.js), so at the site's table every figure is the build's to
     the last digit. Each poll's own implied pair is arithmetic on its
     primaries, as before */
  const flowAggModel = (T) => {
    const D = window.AP.D, L = D.tppLin, E = window.AP.pmEngine, spec = D.aggSpec;
    const r2 = (v) => Math.round(v * 100) / 100;
    const C = T.lnp, O = T.onp, B = T.onBand, cnr = T.cnr || 0;
    const n0 = (v) => (v == null ? 0 : v);
    const impC = (p) => p.alp + C.grn * n0(p.grn) + C.onp * n0(p.onp) + C.oth * n0(p.oth) + cnr;
    const impO = (p) => p.alp + p.lnp * O.lnp + p.grn * O.grn + n0(p.oth) * O.oth;
    const onpOptional = !!(window.JUR && window.JUR.onpOptional);
    let refNow = 0;
    for (const q of D.individualPolls) { const t = isoMs(q.released); if (t > refNow) refNow = t; }
    const rowsC = [], rowsO = [];
    for (const q of D.individualPolls) {
      const p = q.pp || q.p;
      if (q.noAgg || q.impOut || !p || p.alp == null || p.lnp == null || p.grn == null) continue;
      if (p.onp == null && !(onpOptional && p.oth != null)) continue;
      const base = { q, key: q.released + "|" + q.pollster, ym: q.ym, mid: q.mid != null ? q.mid : isoMs(q.released), firm: q.pollster, p };
      rowsC.push(base);
      if (p.onp != null) rowsO.push(base);
    }
    const vec = (o) => E.PARTIES.map((k) => o[k] ?? 0);
    const F_IMP = vec({ alp: 1, grn: C.grn, onp: C.onp, oth: C.oth }), F_ON = vec({ alp: 1, lnp: O.lnp, grn: O.grn, oth: O.oth });
    const BAND = vec({ lnp: B.lnp, grn: B.grn, oth: B.oth });
    const imp = E.tppRead(L, F_IMP, cnr), on = E.tppRead(L, F_ON, 0);
    const gap = E.tppRead(L, F_IMP.map((v, q) => v - F_ON[q]), cnr);
    const kOf = (rows, ym) => rows.filter((r) => r.ym === ym).length;
    const El = D.aggPrimary && D.aggPrimary[0] && D.aggPrimary[0].election ? D.aggPrimary[0] : null;

    /* §1b, §7b */
    const synth2pp = imp.months.map((m) => ({ ym: m.ym, x: D.mx(m.ym), alp: r1(m.v), lnp: r1(100 - m.v), ci95: r1(m.ci), k: kOf(rowsC, m.ym) }));
    if (El) synth2pp.unshift({ ym: El.ym, x: El.x, alp: r1(impC(El)), lnp: r1(100 - impC(El)), ci95: 0, k: 0, election: true });
    const sNow = E.tppNowOut(imp, L.n);
    const synthLatest = { ...sNow, ...E.tppChgOut(imp), lnp: r1(100 - sNow.alp), prev: r1(imp.prev.v) };

    /* §1c */
    let flowSens = null;
    if (T.onp22 != null) {
      const s22 = E.tppRead(L, vec({ alp: 1, grn: C.grn, onp: T.onp22, oth: C.oth }), cnr);
      flowSens = [];
      if (El) { const a = r1(impC(El)), b = r1(impC(El) + (T.onp22 - C.onp) * n0(El.onp)); flowSens.push({ ym: El.ym, x: El.x, lo: Math.min(a, b), hi: Math.max(a, b) }); }
      imp.months.forEach((m, i) => { const e = s22.months[i]; flowSens.push({ ym: m.ym, x: D.mx(m.ym), lo: r1(Math.min(m.v, e.v)), hi: r1(Math.max(m.v, e.v)) }); });
    }

    /* §1d */
    const synthOn = on.months.map((m) => {
      const cs = m.ci, cf = on.band(m.day, BAND);
      return { ym: m.ym, x: D.mx(m.ym), a: r1(m.v), b: r1(100 - m.v), ci95: r1(Math.hypot(cs, cf)), cs: r1(cs), cf: r1(cf), k: kOf(rowsO, m.ym) };
    });

    /* §7f */
    const P = D.latest.primary;
    let onImp = D.latest.onImp;
    if (P && onImp) {
      const fp = (q) => q.alp + q.lnp * O.lnp + q.grn * O.grn + q.oth * O.oth;
      const a = fp(P), band = P.lnp * B.lnp + P.grn * B.grn + P.oth * B.oth;
      const prevP = window.AP.pvAgg ? window.AP.pvAgg(null).nowAt(refNow - 30 * DAY) : null;
      const cs = E.tppNowOut(on, L.n).ci95;
      onImp = { a: r1(a), b: r1(100 - a), band: r1(band), cs: r1(cs), ci95: r1(Math.hypot(cs, band)),
        n: onImp.n, aPrev: prevP ? r1(fp(prevP)) : null, ...E.tppChgOut(on) };
    }

    /* §8 */
    const rivalWalk = synth2pp.map((d) => {
      const i = d.election ? -1 : gap.months.findIndex((m) => m.ym === d.ym);
      const g = i < 0 ? null : gap.months[i];
      const e = g && { gap: g.v, gapM: Math.hypot(g.ci, on.band(g.day, BAND) || 0) };
      if (e && e.gap > e.gapM) return { ym: d.ym, who: "alp_on", why: "2pp" };
      return { ym: d.ym, who: "alp_lnp", why: e && e.gap < -e.gapM ? "2pp" : "default" };
    });

    /* §3b, §3c */
    const dayOf = (mid) => Math.min(L.t1, Math.max(L.t0 + 1, Math.round(mid / DAY)));
    const yardOf = (rows, m) => {
      const at = new Map();
      for (const r of rows) { const y = m.yard(r.key); if (y) at.set(r.q, { v: r2(y.v), he: y.he == null ? null : r2(y.he), n: m.keys.size - 1 }); }
      const outside = (mid, firm) => {
        const d = dayOf(mid), v = m.levelAt(d);
        const he = m.houses.includes(firm) && !m.lone.has(firm) ? m.leanAt(firm, d) : null;
        return v == null ? null : { v: r2(v), he: he == null ? null : r2(he), n: m.keys.size };
      };
      const eff = new Map();
      for (const r of rows) { const y = m.yard(r.key); if (y) eff.set(r.q, { lo: r1(m.now.v - y.dNow), hi: r1(m.now.v), w: 1 }); }
      return { at, outside, eff, member: new Set(at.keys()) };
    };
    const yC = yardOf(rowsC, imp), yO = yardOf(rowsO, on);
    const inC = new Set(rowsC.map((r) => r.q)), inO = new Set(rowsO.map((r) => r.q));
    const twin = new Map(D.individualPolls.map((q) => [q.released + "|" + q.pollster, q]));
    const pollYard = (q0) => {
      const q = inC.has(q0) || inO.has(q0) ? q0 : twin.get(q0.released + "|" + q0.pollster) || q0;
      const y = {}, f = {}, mid = q.mid != null ? q.mid : isoMs(q.released);
      const im = yC.at.has(q) ? yC.at.get(q) : !yC.member.has(q) && q.alpImp != null ? yC.outside(mid, q.pollster) : null;
      const o = yO.at.has(q) ? yO.at.get(q) : !yO.member.has(q) && q.alpOnImp != null ? yO.outside(mid, q.pollster) : null;
      if (im) y.imp = im;
      if (o) y.onimp = o;
      if (yC.eff.has(q)) f.imp = yC.eff.get(q);
      if (yO.eff.has(q)) f.onimp = yO.eff.get(q);
      return { yd: y, eff: f };
    };

    /* §3: the leans, as gen-data §2t emits them */
    const ordered = (keep, obj) => {
      const out = {};
      for (const k of Object.keys(keep || {})) if (k in obj) out[k] = obj[k];
      for (const k of Object.keys(obj)) if (!(k in out)) out[k] = obj[k];
      return out;
    };
    const leanOf = (m, rows, keep) => {
      const by = new Map();
      for (const r of rows) { const d = Math.round(r.mid / DAY), o = by.get(r.firm) || { n: 0, first: d, last: d }; o.n++; o.first = Math.min(o.first, d); o.last = Math.max(o.last, d); by.set(r.firm, o); }
      const out = {};
      for (const h of m.houses) {
        const o = by.get(h);
        if (m.lone.has(h) || !o || o.n < 3 || L.t1 - o.last >= spec.leanStaleDays) continue;
        const lm = m.leanMonths(h);
        out[h] = L.months.map(([ym], i) => ({ ym, v: lm[i] }))
          .filter((x, i) => x.v != null && Math.floor(Date.parse(L.months[i][0] + "-28T00:00:00Z") / DAY) >= o.first).map((x) => ({ ym: x.ym, v: r1(x.v) }));
      }
      return ordered(keep, out);
    };
    const snapOf = (m, keep) => ordered(keep, Object.fromEntries(m.houses.filter((h) => !m.lone.has(h)).map((h) => { const l = m.lean(h); return [h, { v: l ? r1(l.v) : 0, n: m.cnt[h] }]; })));
    const HL = D.houseLean || {}, HE = D.houseEffects || {};
    const houseLean = spec.leanStaleDays != null ? { imp: leanOf(imp, rowsC, HL.imp), onimp: leanOf(on, rowsO, HL.onimp) } : null;
    const houseEffects = { synth: snapOf(imp, HE.synth), synthOn: snapOf(on, HE.synthOn) };

    const pollImp = (q) => {
      const p = q.pp || q.p;
      if (!p || q.alpImp == null) return null;
      const s = PK.reduce((t, k) => t + n0(p[k]), 0);
      const f = Math.abs(s - 100) <= 2 ? 1 : 100 / s;
      const sc = {};
      for (const k of PK) if (p[k] != null) sc[k] = p[k] * f;
      return { alpImp: r1(impC(sc)), ...(q.alpOnImp != null && sc.onp != null ? { alpOnImp: r1(impO(sc)) } : {}) };
    };

    return { synth2pp, synthLatest, flowSens, synthOn, onImp, rivalWalk,
             rivalLead: rivalWalk.length ? rivalWalk[rivalWalk.length - 1].who : "alp_lnp", pollImp, pollYard,
             yardLine: { imp: imp.line(), onimp: on.line() }, houseLean, houseEffects };
  };
  window.AP.flowAgg = (T) => {
    const D = window.AP.D, spec = D.aggSpec;
    if (!spec || !D.individualPolls || (D.latest.method && D.latest.method.kind === "kalman")) return null;
    if (D.tppLin && window.AP.pmEngine && window.AP.pmEngine.tppRead) return flowAggModel(T);
    const r2 = (v) => Math.round(v * 100) / 100;
    const C = T.lnp, O = T.onp, B = T.onBand, cnr = T.cnr || 0;
    const n0 = (v) => (v == null ? 0 : v);
    const impC = (p) => p.alp + C.grn * n0(p.grn) + C.onp * n0(p.onp) + C.oth * n0(p.oth) + cnr;
    const impO = (p) => p.alp + p.lnp * O.lnp + p.grn * O.grn + n0(p.oth) * O.oth;
    const onpOptional = !!(window.JUR && window.JUR.onpOptional);
    let refNow = 0;
    for (const q of D.individualPolls) { const t = isoMs(q.released); if (t > refNow) refNow = t; }
    const rowsC = [], rowsO = [];
    for (const q of D.individualPolls) {
      const p = q.pp || q.p;
      if (q.noAgg || q.impOut || !p || p.alp == null || p.lnp == null || p.grn == null) continue;
      if (p.onp == null && !(onpOptional && p.oth != null)) continue;
      const base = { q, ym: q.ym, mid: q.mid != null ? q.mid : isoMs(q.released), firm: q.pollster, p,
        n: q.sampleEff != null ? q.sampleEff * spec.deff : Math.min(q.sample || 1200, spec.sampleCap) };
      const c = { ...base, x: impC(p) };
      rowsC.push(c);
      if (p.onp != null) { const o = { ...base, x: impO(p), bn: p.lnp * B.lnp + p.grn * B.grn + n0(p.oth) * B.oth }; c.on = o; rowsO.push(o); }
    }
    const memberC = new Set(rowsC.map((r) => r.q)), memberO = new Set(rowsO.map((r) => r.q));
    const nowcast = (rows, he, ref) => {
      const r = weightedWithSe(nowcastPts(rows, he, ref, spec), spec);
      return r && { v: r1(r.v), n: r.n, se: r2(r.se), nEff: r1(r.nEff), ci95: r1(1.96 * r.se) };
    };
    const E = D.aggPrimary && D.aggPrimary[0] && D.aggPrimary[0].election ? D.aggPrimary[0] : null;
    const monthsOf = (rows, he, elecV) => {
      const out = [];
      for (const ym of D.MONTHS) {
        const r = monthWithSe(rows, he, ym, spec);
        if (r) out.push({ ym, x: D.mx(ym), alp: r1(r.v), lnp: r1(100 - r.v), ci95: r1(1.96 * r.se), k: r.n });
      }
      if (E && elecV != null) out.unshift({ ym: E.ym, x: E.x, alp: r1(elecV), lnp: r1(100 - elecV), ci95: 0, k: 0, election: true });
      return out;
    };

    /* §1b, §7b */
    const heC = houseEffectsFor(rowsC, spec);
    const synth2pp = monthsOf(rowsC, heC, E ? impC(E) : null);
    const sNow = nowcast(rowsC, heC, refNow), s1 = nowcast(rowsC, heC, refNow - 30 * DAY);
    const synthLatest = sNow && {
      alp: sNow.v, n: sNow.n, se: sNow.se, nEff: sNow.nEff, ci95: sNow.ci95,
      ...(s1 && sNow.se != null && s1.se != null ? (() => {
        const seChg = Math.sqrt(sNow.se ** 2 + s1.se ** 2);
        return { changeSe: r1(seChg), changeCi95: r1(1.96 * seChg), changeSig: Math.abs(sNow.v - s1.v) > 1.96 * seChg };
      })() : {}),
      lnp: r1(100 - sNow.v), prev: s1 ? s1.v : null,
    };

    /* §1c: the same rows with the One Nation cell at 2022's share */
    let flowSens = null;
    if (T.onp22 != null) {
      const d22 = T.onp22 - C.onp;
      const rows22 = rowsC.map((r) => ({ ...r, x: r.x + d22 * n0(r.p.onp) }));
      const alt = monthsOf(rows22, houseEffectsFor(rows22, spec), E ? impC(E) + d22 * n0(E.onp) : null);
      flowSens = synth2pp.map((m) => {
        const a = alt.find((q) => q.ym === m.ym);
        return a ? { ym: m.ym, x: m.x, lo: Math.min(m.alp, a.alp), hi: Math.max(m.alp, a.alp) } : null;
      }).filter(Boolean);
    }

    /* §1d */
    const heO = houseEffectsFor(rowsO, spec);
    const synthOn = [];
    for (const ym of D.MONTHS) {
      const r = monthWithSe(rowsO, heO, ym, spec);
      if (!r) continue;
      let bnSum = 0, nSum = 0;
      for (const q of rowsO) if (q.ym === ym) { bnSum += q.n * q.bn; nSum += q.n; }
      const cs = 1.96 * r.se, cf = bnSum / nSum;
      synthOn.push({ ym, x: D.mx(ym), a: r1(r.v), b: r1(100 - r.v), ci95: r1(Math.hypot(cs, cf)), cs: r1(cs), cf: r1(cf), k: r.n });
    }

    /* §7f: the current primaries (and a month ago's) through the table */
    const P = D.latest.primary;
    let onImp = D.latest.onImp;
    if (P && onImp) {
      const fp = (q) => q.alp + q.lnp * O.lnp + q.grn * O.grn + q.oth * O.oth;
      const a = fp(P), band = P.lnp * B.lnp + P.grn * B.grn + P.oth * B.oth;
      const nw = nowcast(rowsO, heO, refNow), pv = nowcast(rowsO, heO, refNow - 30 * DAY);
      const prevP = window.AP.pvAgg ? window.AP.pvAgg(null).nowAt(refNow - 30 * DAY) : null;
      const cs = nw ? nw.ci95 : null;
      onImp = { a: r1(a), b: r1(100 - a), band: r1(band),
        ...(cs != null ? { cs: r1(cs), ci95: r1(Math.hypot(cs, band)) } : { ci95: r1(band) }),
        n: onImp.n, aPrev: prevP ? r1(fp(prevP)) : null,
        ...(nw && pv && nw.se != null && pv.se != null ? (() => {
          const seChg = Math.sqrt(nw.se ** 2 + pv.se ** 2);
          return { changeSe: r1(seChg), changeCi95: r1(1.96 * seChg), changeSig: Math.abs(nw.v - pv.v) > 1.96 * seChg };
        })() : {}) };
    }

    /* §8: the rival ruling - the poll-by-poll gap between the two implied
       figures, its margin adding the One Nation table's own range */
    const dGap = { alp: 0, lnp: -100 * O.lnp, grn: 100 * (C.grn - O.grn), onp: 100 * C.onp, oth: 100 * (C.oth - O.oth) };
    const gapRows = [];
    for (const r of rowsC) {
      if (!r.on) continue;
      const p = r.p, t = n0(p.alp) + n0(p.lnp) + n0(p.grn) + n0(p.onp) + n0(p.oth);
      if (!t) continue;
      let m1 = 0, m2 = 0;
      for (const k of Object.keys(dGap)) { const s = n0(p[k]) / t; m1 += s * dGap[k]; m2 += s * dGap[k] ** 2; }
      gapRows.push({ ...r, x: r.x - r.on.x, pq: Math.max(m2 - m1 * m1, 1) });
    }
    const gapHE = houseEffectsFor(gapRows, spec);
    const cfBy = Object.fromEntries(synthOn.map((d) => [d.ym, d.cf]));
    const rivalWalk = synth2pp.map((d) => {
      const g = d.election ? null : monthWithSe(gapRows, gapHE, d.ym, spec);
      const gapM = g ? Math.hypot(1.96 * g.se, cfBy[d.ym] || 0) : 0;
      if (g && g.v > gapM) return { ym: d.ym, who: "alp_on", why: "2pp" };
      return { ym: d.ym, who: "alp_lnp", why: g && g.v < -gapM ? "2pp" : "default" };
    });

    /* §3b and §3c for the two implied series: each wave's pull on today's
       figure (eff: the nowcast without it, w whether it sits in the window,
       t the same pair on its own day when it doesn't) and its yardstick (yd:
       the polls around its midpoint, window open both ways, the wave left
       out; yardLine the same every four days with every poll in; p the
       stretch of line redrawn without it). gen-data's effByKey and
       yardSeries are the contract */
    const DAY_ = DAY, isoOf = (d) => new Date(d * DAY_).toISOString().slice(0, 10);
    const taperW = (d) => (d <= spec.taper ? 1 : 0.5 * (1 + Math.cos(Math.PI * (d - spec.taper) / (spec.window - spec.taper))));
    const kW = (d) => Math.exp(-LN2 * d / spec.half) * taperW(d);
    const aroundPts = (rows, he, ref, skip) => {
      const pts = [], waves = new Map();
      for (const a of rows) {
        if (skip && a === skip) continue;
        const d = Math.abs(ddays(ref, a.mid));
        if (d > spec.window) continue;
        waves.set(a.firm, (waves.get(a.firm) || 0) + 1);
        pts.push({ w: a.n * kW(d), x: a.x - heV(he, a.firm, ref), n: a.n, firm: a.firm });
      }
      for (const p of pts) p.w /= Math.sqrt(waves.get(p.firm));
      return pts;
    };
    const T1 = Math.round(refNow / DAY_);
    const yardSeries = (rows, he) => {
      const at = new Map();
      if (!rows.length) return { at, line: [], outside: () => null };
      const g = [];
      for (let d = Math.floor(Math.min(...rows.map((r) => r.mid)) / DAY_); d < T1; d += 4) g.push(d);
      g.push(T1);
      const est = (t, skip) => { const e = weightedWithSe(aroundPts(rows, he, t, skip), spec); return e ? e.v : null; };
      const patch = (valAt, mid) => {
        const idx = g.map((d, i) => (Math.abs(d * DAY_ - mid) <= spec.window * DAY_ ? i : -1)).filter((i) => i >= 0);
        return idx.length ? { i: idx[0], v: idx.map((i) => { const v = valAt(g[i]); return v == null ? null : r1(v); }) } : null;
      };
      for (const r of rows) {
        const e = weightedWithSe(aroundPts(rows, he, r.mid, r), spec);
        if (e) at.set(r.q, { v: r2(e.v), he: r2(heV(he, r.firm, r.mid)), n: e.n,
                             p: patch((d) => est(Math.min(d * DAY_, refNow), r), r.mid) });
      }
      const line = g.map((d) => { const v = est(Math.min(d * DAY_, refNow), null); return [isoOf(d), v == null ? null : r1(v)]; });
      for (const y of at.values()) {
        const pp = y.p;
        let t = null;
        if (pp) {
          const same = (j) => pp.v[j] === line[pp.i + j][1];
          let a = 0, b = pp.v.length - 1;
          while (a <= b && same(a)) a++;
          while (b >= a && same(b)) b--;
          t = a > b ? null : { i: pp.i + a, v: pp.v.slice(a, b + 1) };
        }
        if (t) y.p = t; else delete y.p;
      }
      const outside = (mid, firm) => {
        const e = weightedWithSe(aroundPts(rows, he, mid, null), spec);
        const hv = he && he.evidenceN && he.evidenceN[firm] != null ? r2(heV(he, firm, mid)) : null;
        return e ? { v: r2(e.v), he: hv, n: e.n } : null;
      };
      return { at, line, outside };
    };
    const yardImp = yardSeries(rowsC, heC), yardOn = yardSeries(rowsO, heO);
    const effOf = (rows, he) => {
      const cur = nowcast(rows, he, refNow), out = new Map();
      if (!cur) return out;
      for (const r of rows) {
        const rest = rows.filter((q) => q !== r);
        const lo = nowcast(rest, he, refNow);
        if (!lo) continue;
        const dd = ddays(refNow, r.mid);
        const e = { lo: lo.v, hi: cur.v, w: dd >= 0 && dd <= spec.window ? 1 : 0 };
        if (!e.w) {
          const t0 = isoMs(r.q.released), hi = nowcast(rows, he, t0), l2 = nowcast(rest, he, t0);
          if (hi && l2) e.t = { lo: l2.v, hi: hi.v };
        }
        out.set(r.q, e);
      }
      return out;
    };
    const effImp = effOf(rowsC, heC), effOn = effOf(rowsO, heO);
    /* the Latest table's rows are their own objects: read through the
       archive row of the same wave */
    const twin = new Map(D.individualPolls.map((q) => [q.released + "|" + q.pollster, q]));
    const pollYard = (q0) => {
      const q = memberC.has(q0) || memberO.has(q0) ? q0 : twin.get(q0.released + "|" + q0.pollster) || q0;
      const y = {}, f = {};
      const im = yardImp.at.has(q) ? yardImp.at.get(q) : !memberC.has(q) && q.alpImp != null ? yardImp.outside(q.mid != null ? q.mid : isoMs(q.released), q.pollster) : null;
      const on = yardOn.at.has(q) ? yardOn.at.get(q) : !memberO.has(q) && q.alpOnImp != null ? yardOn.outside(q.mid != null ? q.mid : isoMs(q.released), q.pollster) : null;
      if (im) y.imp = im;
      if (on) y.onimp = on;
      if (effImp.has(q)) f.imp = effImp.get(q);
      if (effOn.has(q)) f.onimp = effOn.get(q);
      return { yd: y, eff: f };
    };

    /* §3 houseLean.imp / .onimp (each house's lean on the implied series,
       month by month, while it is fresh) and houseEffects.synth / .synthOn
       (the undecayed snapshot) - the estimators above, read as gen-data
       reads them; keys in the build's order where it had them */
    const ordered = (keep, obj) => {
      const out = {};
      for (const k of Object.keys(keep || {})) if (k in obj) out[k] = obj[k];
      for (const k of Object.keys(obj)) if (!(k in out)) out[k] = obj[k];
      return out;
    };
    const leanOf = (he, keep) => {
      const out = {};
      for (const [firm, n] of Object.entries(he.evidenceN)) {
        if (n < 3 || ddays(refNow, he.evidenceLast[firm]) >= spec.leanStaleDays) continue;
        out[firm] = D.MONTHS.filter((ym) => isoMs(ym + "-15") >= he.evidenceFrom[firm])
          .map((ym) => ({ ym, v: r1(he.at(firm, isoMs(ym + "-15"))) }));
      }
      return ordered(keep, out);
    };
    const snapOf = (he, keep) => ordered(keep, Object.fromEntries(Object.keys(he.evidenceN)
      .map((f) => [f, { v: r1(he.at(f, Infinity)), n: he.evidenceN[f] }])));
    const HL = D.houseLean || {}, HE = D.houseEffects || {};
    const houseLean = spec.leanStaleDays != null ? { imp: leanOf(heC, HL.imp), onimp: leanOf(heO, HL.onimp) } : null;
    const houseEffects = { synth: snapOf(heC, HE.synth), synthOn: snapOf(heO, HE.synthOn) };

    /* each poll's own figures (impFields: a set off 100 by more than two
       points - a documented anomaly - is read on the 100-point base) */
    const pollImp = (q) => {
      const p = q.pp || q.p;
      if (!p || q.alpImp == null) return null;
      const s = PK.reduce((t, k) => t + n0(p[k]), 0);
      const f = Math.abs(s - 100) <= 2 ? 1 : 100 / s;
      const sc = {};
      for (const k of PK) if (p[k] != null) sc[k] = p[k] * f;
      return { alpImp: r1(impC(sc)), ...(q.alpOnImp != null && sc.onp != null ? { alpOnImp: r1(impO(sc)) } : {}) };
    };

    return { synth2pp, synthLatest, flowSens, synthOn, onImp, rivalWalk,
             rivalLead: rivalWalk.length ? rivalWalk[rivalWalk.length - 1].who : "alp_lnp", pollImp, pollYard,
             yardLine: { imp: yardImp.line, onimp: yardOn.line }, houseLean, houseEffects };
  };

  /* window.AP.setFlows(cells | null) - puts a reader's table into the
     page. cells = { lnp: {grn, onp, oth}, onp: {lnp, grn, oth} } (shares;
     a cell left out keeps the site's value), null for the site's own.
     The build's figures are kept aside the first time, so a reset puts
     back exactly what was built; the recomputed ones replace them in the
     data object every component reads. Then "ap:flows" tells the page:
     App remounts the views and the menu re-reads its lines. Held in
     memory only - a reload is always the site's own table. Returns false
     where the editor can't run (flowAgg null), changing nothing. */
  let kept = null;
  const sameCells = (a, b) => ["grn", "onp", "oth", "lnp"].every((k) => a[k] === b[k]);
  window.AP.flowsUser = null;
  window.AP.flowsSite = () => (kept ? kept.flowTables : window.AP.D.flowTables);
  window.AP.flowsEditable = () => !!(window.AP.D.aggSpec && window.AP.D.individualPolls
    && !(window.AP.D.latest.method && window.AP.D.latest.method.kind === "kalman") && window.AP.D.flowTables
    && window.AP.D.flowTables.lnp && window.AP.D.flowTables.onp);
  window.AP.setFlows = (cells) => {
    const D = window.AP.D;
    if (!window.AP.flowsEditable()) return false;
    const rowsOf = () => [...(D.individualPolls || []), ...(D.pollsterTable || [])];
    if (!kept) kept = {
      flowTables: D.flowTables, synth2pp: D.synth2pp, synthLatest: D.synthLatest, flowSens: D.flowSens,
      synthOn: D.synthOn, onImp: D.latest.onImp, rivalWalk: D.rivalWalk, rivalLead: D.latest.rivalLead,
      polls: new Map(rowsOf().map((q) => [q, { alpImp: q.alpImp, alpOnImp: q.alpOnImp, yd: q.yd, eff: q.eff }])),
      yardLine: D.yardLine, houseLean: D.houseLean, houseEffects: D.houseEffects,
    };
    const site = kept.flowTables;
    const T = cells && {
      ...site,
      lnp: { ...site.lnp, ...(cells.lnp || {}) },
      onp: { ...site.onp, ...(cells.onp || {}) },
    };
    const custom = !!T && !(sameCells(T.lnp, site.lnp) && sameCells(T.onp, site.onp));
    const prevLead = D.latest.rivalLead;
    if (!custom) {
      Object.assign(D, { flowTables: kept.flowTables, synth2pp: kept.synth2pp, synthLatest: kept.synthLatest,
                         flowSens: kept.flowSens, synthOn: kept.synthOn, rivalWalk: kept.rivalWalk });
      D.latest.onImp = kept.onImp; D.latest.rivalLead = kept.rivalLead;
      for (const [q, v] of kept.polls) {
        for (const f of ["alpImp", "alpOnImp", "yd", "eff"]) { if (v[f] === undefined) delete q[f]; else q[f] = v[f]; }
      }
      D.yardLine = kept.yardLine; D.houseLean = kept.houseLean; D.houseEffects = kept.houseEffects;
      window.AP.flowsUser = null;
    } else {
      const o = window.AP.flowAgg(T);
      if (!o) return false;
      Object.assign(D, { flowTables: T, synth2pp: o.synth2pp, synthLatest: o.synthLatest,
                         flowSens: o.flowSens, synthOn: o.synthOn, rivalWalk: o.rivalWalk });
      D.latest.onImp = o.onImp; D.latest.rivalLead = o.rivalLead;
      /* the poll's own pair, and its implied yardsticks and pulls - new
         objects over the kept ones (the published series' entries carried
         across), so a reset hands back the originals untouched */
      /* only the entries the build emitted: which waves have one turns on
         windows and sample sizes, never on the table */
      const swap = (orig, fresh) => {
        if (!orig) return orig;
        const out = { ...orig };
        for (const k of ["imp", "onimp"]) if (orig[k] && fresh[k]) out[k] = fresh[k];
        return out;
      };
      for (const [q, v] of kept.polls) {
        const r = o.pollImp(q);
        if (r) { q.alpImp = r.alpImp; if (r.alpOnImp != null) q.alpOnImp = r.alpOnImp; }
        const y = o.pollYard(q);
        if (v.yd) q.yd = swap(v.yd, y.yd);
        if (v.eff) q.eff = swap(v.eff, y.eff);
      }
      D.yardLine = { ...kept.yardLine, ...o.yardLine };
      if (o.houseLean) D.houseLean = { ...kept.houseLean, ...o.houseLean };
      D.houseEffects = { ...kept.houseEffects, ...o.houseEffects };
      window.AP.flowsUser = { lnp: T.lnp, onp: T.onp };
    }
    /* Poll disagreement reads the implied lines just swapped */
    if (window.AP.resetDiscord) window.AP.resetDiscord();
    if (typeof window.dispatchEvent === "function")
      window.dispatchEvent(new CustomEvent("ap:flows", { detail: { custom, prevLead, lead: D.latest.rivalLead } }));
    return true;
  };
})();
