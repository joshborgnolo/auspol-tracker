/* leaders.mjs: Leader ratings and preferred prime minister: the months, the current readings, each wave's
   gaps. */
import { D, JUR, NO_AGG_HOUSES, ppm as ppmInput, apprAgg, metricOf, APPR_BY, mx, ymOf, r1, r2, refNow, MONTHS } from "./polls.mjs";
import {
  rowN, midMs, HEADLINE_K, SPARSE_K, heV, houseEffectsStrat, eraOf, holderOf, curOf, whoAt, weightedWithSe, currentReading, ymMidMs, KF_T1,
  POLL_BY_KEY,
} from "./averages.mjs";
import { YARD_STEP, trimPatch, aroundPts } from "./poll-footprints.mjs";

const ppm = ppmInput.filter((p) => !NO_AGG_HOUSES.has(p.firm));

/* ---- 4. leadership monthly – gap-aware (no interpolation) --------------
   Rows exist only for months with at least one published leadership reading;
   a leader not polled that month carries null. The panels filter nulls, so
   lines connect real readings instead of inventing a monthly path across
   the source data's gaps (e.g. Jan–Mar 2026). */
// aggregates carry one decimal, as every other figure the site quotes does;
// null-safe, since a leader not polled that month is null, not zero
const r1n = (v) => (v == null ? null : r1(v));
/* House effects on leader NET ratings. Estimated within strata – a firm's
   neighbours must share its metric (approval vs favourability are different
   questions) and, for the opposition slot, its leader era (Ley and Taylor are
   different people). Without that stratification the Feb 2026 handover and the
   metric mix would be booked as house lean.

   These are the largest house effects in the archive: Resolve runs +7.8 on the
   opposition leader where Newspoll runs −7.0, a ~15pp span. Applying them is
   defensible because a net is a difference of two proportions and so already
   scale-free – unlike preferred PM, which is deliberately NOT adjusted (see
   the note there). */
export const APPR_SLOTS = [["alb", "alb"], ["opp", "opp"], ["han", "han"]];
export const apprHE = {};
for (const [prop, lk] of APPR_SLOTS) {
  const rows = apprAgg.filter((p) => p[prop] != null).map((p) => ({
    firm: p.firm, mid: midMs({ date: p.date }), n: rowN(POLL_BY_KEY.get(p.date + "|" + p.firm)),
    x: p[prop],
    strat: metricOf(p.firm, lk, p.date) + "|" + (lk === "opp" ? eraOf(p.date) : "-"),
  }));
  apprHE[lk] = houseEffectsStrat(rows);
}

/* A preferred-PM reading as a share of those who NAMED someone, rather than of
   all respondents. The denominator is that poll's own contest, so a two-way is
   divided by two names and a three-way by three – which is what makes houses
   with very different "uncommitted" shares (16% to 50% here) comparable at all. */
const prefShare = (p, k) => {
  const den = (p.alb || 0) + (p.opp || 0) + (p.han || 0);
  return den > 0 && p[k] != null ? (p[k] / den) * 100 : null;
};

/* Sampling variance of ONE net reading, in points². A net is a DIFFERENCE of
   two proportions drawn from the same sample, so it does not carry p(1−p):
     Var(a − d) = (a + d − (a−d)²) / n,  i.e. pq = 100·(app+dis) − net²
   which is why this cannot reuse the share floor the 2PP and the primaries
   use – on a −19 net with a 36/57 split it is roughly twice as wide.
   Where the house published no split we assume no don't-knows, the widest
   that floor can be: an interval too generous is the smaller sin. */
const netPq = (net, sp) => {
  const sum = (sp && sp.app != null && sp.dis != null) ? sp.app + sp.dis : 100;
  return Math.max(0, 100 * sum - net * net);
};
/* Preferred PM's monthly means get the monthly construction every vote
   series gets – sample-weighted, a house's repeat waves in the month counted
   as sqrt(m) – but no house adjustment (the note in leaderMonths below says
   why). They were plain means, which let a house that asked twice in a month
   count twice. */
export const ppmN = (r) => rowN(POLL_BY_KEY.get(r.date + "|" + r.firm));
const wMeanOf = (rows, f) => {
  const pts = rows.map((r) => ({ r, v: f(r) })).filter((d) => d.v != null);
  if (!pts.length) return null;
  const waves = new Map();
  for (const d of pts) waves.set(d.r.firm, (waves.get(d.r.firm) || 0) + 1);
  let sw = 0, swx = 0;
  for (const d of pts) { const w = ppmN(d.r) / Math.sqrt(waves.get(d.r.firm)); sw += w; swx += w * d.v; }
  return swx / sw;
};

/* ...and their 95% intervals, taken the way net approval's are
   (weightedWithSe: the larger of the houses' spread and the sampling floor)
   on the same weights. The spread term is what makes an interval honest
   here: preferred PM's house differences are question format, not lean,
   so a three-way Albanese read by Resolve (35% uncommitted) and by Newspoll
   (16%) disagree by far more than sampling - and the interval says so
   rather than a line pretending to a precision the houses don't share.
   `pq` is a lead's own variance where the reading is a margin (netPq: the
   difference of two shares of one sample), a share's p(1-p) otherwise. */
const wCiOf = (rows, f, pqf) => {
  const waves = new Map();
  const kept = rows.map((r) => ({ r, v: f(r) })).filter((d) => d.v != null);
  if (!kept.length) return null;
  for (const d of kept) waves.set(d.r.firm, (waves.get(d.r.firm) || 0) + 1);
  const pts = kept.map((d) => ({ w: ppmN(d.r) / Math.sqrt(waves.get(d.r.firm)), x: d.v, n: ppmN(d.r),
    ...(pqf ? { pq: pqf(d.r, d.v) } : {}) }));
  const r = weightedWithSe(pts);
  return r ? { v: r1n(r.v), ci: r1(1.96 * r.se) } : null;
};
const leadOf = (a, b) => (r) => (r[a] != null && r[b] != null ? r[a] - r[b] : null);
const leadPq = (a, b) => (r, lead) => netPq(lead, { app: r[a], dis: r[b] });
const ciOf = (e) => (e ? e.ci : null);

export const leaderMonths = MONTHS.map((ym) => {
  const pp = ppm.filter((p) => ymOf(p.date) === ym);
  // a three-way prompt is a different question, never averaged with a two-way
  const pp2 = pp.filter((p) => p.han == null);
  const pp3 = pp.filter((p) => p.han != null);
  // …and the opposition slot is two PEOPLE: Ley's readings and Taylor's never
  // share a mean, or the Feb 2026 handover reads as a move in one man's
  // numbers. Feb 2026 holds both, so that month carries both key families.
  const pp2L = pp2.filter((p) => eraOf(p.date) === "ley"), pp2T = pp2.filter((p) => eraOf(p.date) === "taylor");
  const pp3L = pp3.filter((p) => eraOf(p.date) === "ley"), pp3T = pp3.filter((p) => eraOf(p.date) === "taylor");
  // …and Albanese v Hanson is a third question again, asked with the opposition
  // leader's name absent, so it lives in its own array and its own series
  const ppH = D.ppmHeadToHead.filter((r) => ymOf(r.date) === ym);
  const rows = apprAgg.filter((p) => ymOf(p.date) === ym);
  if (!pp.length && !rows.length && !ppH.length) return null;
  // approval and favourability are different questions – routed PER LEADER by
  // that leader's metric at the firm, never pooled into one mean
  const apprN = (p) => rowN(POLL_BY_KEY.get(p.date + "|" + p.firm));
  const split = (prop, lk, pool = rows) => {
    const ap = [], fv = [];
    const deb = (p, v) => v - heV(apprHE[lk] || {}, p.firm, ymMidMs(ym));   // debias on this leader's own house effects, as of this month
    pool.forEach((p) => {
      const n = apprN(p);
      if (p[prop] != null) {
        // houses are equally weighted here, not samples: this is a handful of
        // houses answering the same question, not one pooled sample
        const pt = { w: 1, x: deb(p, p[prop]), n, pq: netPq(p[prop], p.splits ? p.splits[lk] : null), firm: p.firm };
        (metricOf(p.firm, lk, p.date) === "fav" ? fv : ap).push(pt);
      }
      // a firm that published BOTH measures contributes its second reading to
      // the other line, rather than having it quietly dropped
      const alt = p.splits && p.splits.fav ? p.splits.fav[lk] : null;
      if (alt != null && metricOf(p.firm, lk, p.date) !== "fav")
        fv.push({ w: 1, x: deb(p, alt), n, pq: netPq(alt, null), firm: p.firm });
    });
    const est = (arr) => {
      if (!arr.length) return { v: null, ci: null };
      // ...and a house that answered m times this month counts for sqrt(m),
      // not m - the same deflation the monthly vote estimates apply
      const waves = new Map();
      for (const p of arr) waves.set(p.firm, (waves.get(p.firm) || 0) + 1);
      for (const p of arr) p.w /= Math.sqrt(waves.get(p.firm));
      const r = weightedWithSe(arr);
      return { v: r1n(r.v), ci: r1(1.96 * r.se) };
    };
    const a = est(ap), f = est(fv);
    return { net: a.v, fav: f.v, netCi: a.ci, favCi: f.ci };
  };
  const A = split("alb", "alb"), H = split("han", "han");
  // the opposition office, per era – the same measurement, run once over the
  // readings of each person who held it
  const OL = split("opp", "opp", rows.filter((p) => eraOf(p.date) === "ley"));
  const OT = split("opp", "opp", rows.filter((p) => eraOf(p.date) === "taylor"));
  return {
    ym, x: mx(ym),
    /* Preferred PM is deliberately NOT house-effect-adjusted. Its apparent
       house effects are large (Newspoll +4.1 on Albanese, Resolve −4.6) but
       they are SAME-SIGNED across both leaders in 7 of 8 houses – a house that
       runs Albanese high runs the opposition leader high too. That is the
       signature of a format difference, not partisan lean: Resolve leaves ~35%
       uncommitted where Newspoll leaves ~16%, so every share it reports is
       lower. Subtracting a constant would shift the level without restoring
       comparability; the correct fix for that is normalising to the decided
       share, which changes what the number MEANS and so isn't done silently.
       So it is offered as a SECOND series (…_prefN) behind a labelled toggle,
       never as a replacement: _pref stays exactly what pollsters published.
       Note the normalised view removes the undecided-share difference but NOT
       the contest-size one – a leader's share among the decided is naturally
       lower in a three-way than a two-way. */
    /* …and split by QUESTION FORMAT, because a three-way question mechanically
       depresses both majors: a leader's share is naturally lower when the
       prompt offers three names. Blending the two put a hole in the line
       exactly where three-way polling arrived — June 2026 reads 37.3 blended
       against 42.5 among two-way polls alone, a trough that is question design
       rather than opinion, and about 2pp of the cycle's apparent decline is
       the same artefact. Two-way runs the whole cycle (54 polls, all 14
       months); three-way is recent and partial (15 polls, 7 months). */
    alb_pref: r1n(wMeanOf(pp2, (p) => p.alb)),
    /* ley_* / taylor_*: the one opposition series keyed by who was asked. A
       pre-handover month carries ley_* only, a month since carries taylor_*,
       and Feb 2026 – where both were measured – carries both, so neither
       person's line borrows the other's readings. */
    ley_pref: r1n(wMeanOf(pp2L, (p) => p.opp)), taylor_pref: r1n(wMeanOf(pp2T, (p) => p.opp)),
    hanson_pref: null,
    alb_prefN: r1n(wMeanOf(pp2, (p) => prefShare(p, "alb"))),
    ley_prefN: r1n(wMeanOf(pp2L, (p) => prefShare(p, "opp"))),
    taylor_prefN: r1n(wMeanOf(pp2T, (p) => prefShare(p, "opp"))),
    hanson_prefN: null,
    alb_pref3: r1n(wMeanOf(pp3, (p) => p.alb)),
    ley_pref3: r1n(wMeanOf(pp3L, (p) => p.opp)), taylor_pref3: r1n(wMeanOf(pp3T, (p) => p.opp)),
    hanson_pref3: r1n(wMeanOf(pp3, (p) => p.han)),
    alb_prefN3: r1n(wMeanOf(pp3, (p) => prefShare(p, "alb"))),
    ley_prefN3: r1n(wMeanOf(pp3L, (p) => prefShare(p, "opp"))),
    taylor_prefN3: r1n(wMeanOf(pp3T, (p) => prefShare(p, "opp"))),
    hanson_prefN3: r1n(wMeanOf(pp3, (p) => prefShare(p, "han"))),
    /* Albanese v Hanson, head to head. Not a slice of either line above: it is
       asked as its own contest, Albanese runs ~7pp higher against Hanson than
       against the opposition leader, and only some houses ask it (11 polls,
       Apr 2026 on), so it is a third series rather than a filter on the first. */
    alb_prefH: r1n(wMeanOf(ppH, (r) => r.alb)), hanson_prefH: r1n(wMeanOf(ppH, (r) => r.han)), taylor_prefH: null, ley_prefH: null,
    alb_prefCi: ciOf(wCiOf(pp2, (p) => p.alb)),
    ley_prefCi: ciOf(wCiOf(pp2L, (p) => p.opp)), taylor_prefCi: ciOf(wCiOf(pp2T, (p) => p.opp)),
    alb_pref3Ci: ciOf(wCiOf(pp3, (p) => p.alb)),
    ley_pref3Ci: ciOf(wCiOf(pp3L, (p) => p.opp)), taylor_pref3Ci: ciOf(wCiOf(pp3T, (p) => p.opp)),
    hanson_pref3Ci: ciOf(wCiOf(pp3, (p) => p.han)),
    alb_prefHCi: ciOf(wCiOf(ppH, (r) => r.alb)), hanson_prefHCi: ciOf(wCiOf(ppH, (r) => r.han)),
    /* Albanese's lead in each head-to-head, taken POLL BY POLL (each poll's
       own margin, then the month's mean) so its interval carries a margin's
       variance - not two shares' intervals added as if independent, when
       both come out of one sample and move against each other */
    ...(() => {
      const o = {};
      for (const [k, pool, b] of [["ley", pp2L, "opp"], ["taylor", pp2T, "opp"], ["hanson", ppH, "han"]]) {
        const e = wCiOf(pool, leadOf("alb", b), leadPq("alb", b));
        o["lead_" + k] = e ? e.v : null;
        o["lead_" + k + "Ci"] = e ? e.ci : null;
      }
      return o;
    })(),
    alb_net: A.net, ley_net: OL.net, taylor_net: OT.net, hanson_net: H.net,
    alb_fav: A.fav, ley_fav: OL.fav, taylor_fav: OT.fav, hanson_fav: H.fav,
    alb_netCi: A.netCi, ley_netCi: OL.netCi, taylor_netCi: OT.netCi, hanson_netCi: H.netCi,
    alb_favCi: A.favCi, ley_favCi: OL.favCi, taylor_favCi: OT.favCi, hanson_favCi: H.favCi,
    /* JUR: the month's holder of each multi-holder key, read off its
       readings' dates. A month whose readings straddle a change would
       average two people into one figure, so it is flagged here (none
       does yet: every change fell between two months' polls) */
    ...(JUR ? (() => {
      const o = {};
      const name = (slot, dates) => {
        const ns = [...new Set(dates.map((d) => holderOf(slot, d)).filter(Boolean))];
        if (ns.length > 1) console.warn(`  leadership ${ym}: the ${slot} readings straddle ${ns.join(" → ")} – the month averages both`);
        return ns.length ? ns[ns.length - 1] : null;
      };
      const albD = pp.concat(ppH).map((p) => p.date).concat(rows.filter((p) => p.alb != null).map((p) => p.date));
      const leyD = pp2L.concat(pp3L).filter((p) => p.opp != null).map((p) => p.date)
        .concat(rows.filter((p) => p.opp != null && eraOf(p.date) === "ley").map((p) => p.date));
      const hanD = pp3.concat(ppH).map((p) => p.date).concat(rows.filter((p) => p.han != null).map((p) => p.date));
      if (albD.length) o.alb_who = name("alb", albD);
      if (leyD.length) o.ley_who = name("opp", leyD);
      if (hanD.length) o.hanson_who = name("han", hanD);
      return o;
    })() : {}),
  };
}).filter(Boolean);

/* ---- 4b. leaders' current readings ----------------------------------------
   What each leader readout quotes – built as the headline is
   (currentReading), not the last calendar month, which early in a month is
   one or two houses. Nets: debiased on the same stratified house effects as
   the monthly lines and, as there, houses weighted equally; Albanese's and
   Taylor's approval on the headline's three-week window, the thinner
   measures on six weeks. Preferred PM: the six-week window (a handful of houses
   ask each format), sample-weighted, not house-adjusted (see leaderMonths).
   The opposition slot reads Taylor's era only – the office's holder now.
   Keyed as the monthly series are (alb_net, taylor_pref3…); integers, as the
   monthly readings are. A key with no poll in its window is absent, and the
   panel falls back to the latest monthly reading. */
export const leaderNow = (() => {
  const out = {};
  const put = (key, r) => { if (r) out[key] = { ...r, v: r1n(r.v), prev: r.prev != null ? r1n(r.prev) : null }; };
  const taylorEra = (p) => eraOf(p.date) === "taylor";
  for (const [prop, lk, id, pool] of [["alb", "alb", "alb", apprAgg.filter(curOf("alb"))], ["opp", "opp", "taylor", apprAgg.filter(taylorEra)], ["han", "han", "hanson", apprAgg.filter(curOf("han"))]]) {
    for (const metric of ["net", "fav"]) {
      const rows = [];
      for (const p of pool) {
        const n = rowN(POLL_BY_KEY.get(p.date + "|" + p.firm)), mid = midMs({ date: p.date });
        const own = metricOf(p.firm, lk, p.date) === "fav" ? "fav" : "net";
        if (p[prop] != null && own === metric) rows.push({ firm: p.firm, mid, x: p[prop], n, w0: 1, pq: netPq(p[prop], p.splits ? p.splits[lk] : null) });
        // a firm that published both measures lends its second reading to the other line, as the monthly lines do
        const alt = p.splits && p.splits.fav ? p.splits.fav[lk] : null;
        if (metric === "fav" && alt != null && own !== "fav") rows.push({ firm: p.firm, mid, x: alt, n, w0: 1, pq: netPq(alt, null) });
      }
      // approval of the two majors' leaders is asked by four or five houses
      // every three weeks; favourability, and Hanson's approval, by two or so
      // (Apr–Sep 2026: a single house in the three weeks before 40 of 176
      // days), so those read the six-week window
      // (/vic/'s pollsters ask every leader measure only now and then, so
      // all of them read the six-week window there)
      put(id + "_" + metric, currentReading(rows, apprHE[lk], metric === "net" && id !== "hanson" && !JUR ? HEADLINE_K : SPARSE_K));
    }
  }
  const ppRows = (pool, f) => pool.map((p) => ({ firm: p.firm, mid: midMs({ date: p.date }), x: f(p), n: ppmN(p) }))
    .filter((r) => r.x != null);
  const pp2 = ppm.filter((p) => p.han == null), pp3 = ppm.filter((p) => p.han != null);
  // a contest is its current PAIRING's: both sides from polls under the
  // sitting holders (curOf passes every federal reading)
  const cur2 = pp2.filter(curOf("alb")), cur3 = pp3.filter(curOf("alb")).filter(curOf("han"));
  const curH = D.ppmHeadToHead.filter(curOf("alb")).filter(curOf("han"));
  const sets = {
    alb_pref: ppRows(cur2, (p) => p.alb), taylor_pref: ppRows(cur2.filter(taylorEra), (p) => p.opp),
    alb_pref3: ppRows(cur3, (p) => p.alb), taylor_pref3: ppRows(cur3.filter(taylorEra), (p) => p.opp),
    hanson_pref3: ppRows(cur3, (p) => p.han),
    alb_prefH: ppRows(curH, (r) => r.alb), hanson_prefH: ppRows(curH, (r) => r.han),
  };
  for (const [key, rows] of Object.entries(sets)) put(key, currentReading(rows, null, SPARSE_K));
  return out;
})();

/* ---- 4c. each wave's leader gaps against the waves around it -----------
   §3c for the leadership rail: Albanese's net minus a rival's, on the one
   question a wave put to both (approval with approval, favourability with
   favourability), held against the same gap from the OTHER waves around its
   fieldwork midpoint. Each side is leaderNow's reading - houses weighted
   equally, the stratified leans taken out, the same window (three weeks for
   the majors' approval federally, six otherwise) - read with the window open
   both ways, among readings of the SAME office-holder (Ley and Taylor are
   different people; on /vic/ so are Andrews, Allan and Carroll).
     ldYd["opp|net" | "opp|fav" | "han|net" | "han|fav"]: { v, he, n, p }
       v the other waves' gap, he this house's lean on the gap then (its
       Albanese lean minus its rival lean), p the line without this wave.
     ldYardLine[combo]: [[iso, v]] the gap line every 4 days to the newest
       poll, null where either side has no reading in reach. */
export const ldYard = (() => {
  const MONTH_SET = new Set(MONTHS);
  const DAY = 86400000;
  const holderAt = (slot, iso) => (JUR ? holderOf(slot, iso) : slot === "opp" ? eraOf(iso) : slot);
  const K = (slot, metric) => (metric === "net" && slot !== "han" && !JUR ? HEADLINE_K : SPARSE_K);
  const rows = {};                                // slot|metric -> rows with holder
  for (const slot of ["alb", "opp", "han"]) {
    for (const metric of ["net", "fav"]) {
      const out = rows[slot + "|" + metric] = [];
      for (const a of apprAgg) {
        const P = POLL_BY_KEY.get(a.date + "|" + a.firm);
        const base = { key: a.date + "|" + a.firm, firm: a.firm, mid: P ? midMs(P) : midMs({ date: a.date }), n: rowN(P), w0: 1, holder: holderAt(slot, a.date) };
        const own = metricOf(a.firm, slot, a.date) === "fav" ? "fav" : "net";
        if (a[slot] != null && own === metric) out.push({ ...base, x: a[slot], pq: netPq(a[slot], a.splits ? a.splits[slot] : null) });
        const alt = a.splits && a.splits.fav ? a.splits.fav[slot] : null;
        if (metric === "fav" && alt != null && own !== "fav") out.push({ ...base, x: alt, pq: netPq(alt, null) });
      }
    }
  }
  const side = (slot, metric, t, skip) => {
    const holder = holderAt(slot, new Date(t).toISOString().slice(0, 10));
    const rs = rows[slot + "|" + metric].filter((r) => r.holder === holder);
    const e = weightedWithSe(aroundPts(rs, apprHE[slot], t, skip, K(slot, metric)));
    return e;
  };
  const gapAt = (riv, metric, t, skip) => {
    const A = side("alb", metric, t, skip), R = side(riv, metric, t, skip);
    return A && R ? { v: A.v - R.v, n: Math.min(A.n, R.n) } : null;
  };
  const first = apprAgg.length ? Math.min(...apprAgg.filter((a) => MONTH_SET.has(ymOf(a.date))).map((a) => midMs({ date: a.date }))) : null;
  const g = [];
  if (first != null && Number.isFinite(first)) { for (let d = Math.floor(first / DAY); d < KF_T1; d += YARD_STEP) g.push(d); g.push(KF_T1); }
  const line = {}, at = new Map(), breaks = {};
  for (const riv of ["opp", "han"]) {
    for (const metric of ["net", "fav"]) {
      const combo = riv + "|" + metric;
      const vAt = (d, skip) => { const e = gapAt(riv, metric, Math.min(d * DAY, refNow), skip); return e ? r1(e.v) : null; };
      line[combo] = g.map((d) => [new Date(d * DAY).toISOString().slice(0, 10), vAt(d, null)]);
      /* where either office changes hands the gap is between other people:
         the first grid day under the new holders, so the line breaks there */
      const who = (d) => { const iso = new Date(d * DAY).toISOString().slice(0, 10); return holderAt("alb", iso) + "|" + holderAt(riv, iso); };
      breaks[combo] = g.filter((d, i) => i > 0 && who(d) !== who(g[i - 1])).map((d) => new Date(d * DAY).toISOString().slice(0, 10));
      const has = (r) => rows["alb|" + metric].some((q) => q.key === r.key) && rows[riv + "|" + metric].some((q) => q.key === r.key);
      for (const r of rows[riv + "|" + metric]) {
        if (!MONTH_SET.has(ymOf(r.key.slice(0, 10))) || !has(r)) continue;
        const e = gapAt(riv, metric, r.mid, r.key);
        if (!e) continue;
        const win = Math.max(K("alb", metric).window, K(riv, metric).window);
        const idx = g.map((d, i) => (Math.abs(d * DAY - r.mid) <= win * DAY ? i : -1)).filter((i) => i >= 0);
        const o = at.get(r.key) || {};
        o[combo] = { v: r2(e.v), he: r2(heV(apprHE.alb, r.firm, r.mid) - heV(apprHE[riv], r.firm, r.mid)), n: e.n,
                     ...(idx.length ? { p: { i: idx[0], v: idx.map((i) => vAt(g[i], r.key)) } } : {}) };
        at.set(r.key, o);
      }
    }
  }
  for (const o of at.values()) for (const [c, y] of Object.entries(o)) { const t = trimPatch(y.p, line[c]); if (t) y.p = t; else delete y.p; }
  // drop a combo no wave was ever asked on, so the payload carries no empty line
  for (const c of Object.keys(line)) if (line[c].every((r) => r[1] == null)) delete line[c];
  for (const c of Object.keys(breaks)) if (!line[c] || !breaks[c].length) delete breaks[c];
  return { at, line, breaks };
})();

/* The preferred-PM margin now – PM minus two-way opponent, as Past cycles
   draws it – for the sitting term's latest point there (§10) and for the
   Leadership panel's head. TWO-WAY rows only: a three-way prompt (Hanson
   offered: Albanese 31, Taylor 15) is a different contest, a mixed pool
   read the margin +9.6 against the two-way +2 in Oct 2026; her own lead
   is ppmHMarginNow's pool. Taylor's era; sample-weighted, never
   house-adjusted, the six-week window, as the preferred-PM readings are.
   A margin is a difference of two shares, so it carries a net's sampling
   variance. */
export const ppmMarginNow = currentReading(ppm.filter((p) => p.han == null && p.alb != null && p.opp != null && eraOf(p.date) === "taylor" && curOf("alb")(p))
  .map((p) => ({ firm: p.firm, mid: midMs({ date: p.date }), x: p.alb - p.opp, n: ppmN(p),
                 pq: Math.max(0, 100 * (p.alb + p.opp) - (p.alb - p.opp) ** 2) })), null, SPARSE_K);
/* Albanese-over-Hanson preferred-PM margin now, for the sitting term's
   latest point in Past cycles: the H2H pair's own pool (its waves all sit
   in the Taylor era, so no era filter is needed), the same six-week
   window and sample weighting as ppmMarginNow. */
export const ppmHMarginNow = currentReading(D.ppmHeadToHead.filter((r) => r.alb != null && r.han != null)
  .map((r) => ({ firm: r.firm, mid: midMs({ date: r.date }), x: r.alb - r.han, n: ppmN(r),
                 pq: Math.max(0, 100 * (r.alb + r.han) - (r.alb - r.han) ** 2) })), null, SPARSE_K);
/* Both leads for the Leadership panel's head, which says "leads" only where
   the lead clears its own margin: each poll's lead pooled, its variance the
   difference of two shares of ONE sample (the shares move against each
   other, so the lead's margin is wider than the two shares' margins
   combined would suggest). The opposition lead is the TWO-WAY question's
   only, as the panel's bars and leaderNow.alb_pref are – ppmMarginNow
   above takes exactly that basis; the Hanson lead is its own
   head-to-head pool, two-way already. */
export const leaderLead = {
  taylor: ppmMarginNow ? { v: ppmMarginNow.v, ci95: ppmMarginNow.ci95 } : null,
  hanson: ppmHMarginNow ? { v: ppmHMarginNow.v, ci95: ppmHMarginNow.ci95 } : null,
};

/* A card's house credit-list names only houses still ASKING the question:
   anyone with a reading in the six months before the series' own newest.
   Deriving rather than writing names into copy isn't enough on its own -
   scoped to the chart's whole span, the derivation kept crediting Freshwater
   on the direction panel long after it stopped asking it (its last reading
   is Oct 2025; it polled voting intention into May 2026). Ordering is
   most-readings-first inside the window, ties alphabetical. */
const CURRENT_HOUSE_MS = 183 * 86400000;
export const creditHouses = (items, firmOf, xOf) => {
  if (!items.length) return [];
  const newest = Math.max(...items.map(xOf));
  const n = {};
  for (const it of items) {
    if (newest - xOf(it) > CURRENT_HOUSE_MS) continue;
    const f = firmOf(it);
    n[f] = (f in n) ? n[f] + 1 : 1;
  }
  return Object.keys(n).sort((a, b) => n[b] - n[a] || a.localeCompare(b));
};
/* The caption list is WIDER than the active count: a house with a declared
   stop (pollsterRules.stopped) still contributed readings to the series and
   a reader meeting its dots needs the name – but it must sit LAST and be
   labelled "(inactive)", so the list never claims a live roster. A declared
   stop caps the recency window too: whatever the six-month rule would say
   (a stopped house often sits inside it on a series it feeds), a stopped
   house is inactive. The active houses and ordering are otherwise exactly
   creditHouses'; an optional `display` canonicalises house-announcement
   sub-brands to the name the site uses. */
export const STOPPED_HOUSES = new Map(
  Object.entries(D.pollsterRules || {}).filter(([, r]) => r && r.stopped));
export const creditHousesWithStopped = (items, firmOf, xOf, display = (f) => f) => {
  const active = creditHouses(items, firmOf, xOf).filter((f) => !STOPPED_HOUSES.has(f));
  const stopped = [...new Set(items.map(firmOf))]
    .filter((f) => !active.includes(f) && STOPPED_HOUSES.has(f))
    .sort((a, b) => a.localeCompare(b))
    .map((f) => `${display(f)} (inactive)`);
  return [...active.map(display), ...stopped];
};

export function buildAppr(date, firm) {
  const a = APPR_BY.get(date + "|" + firm);
  if (!a) return { alb: null, taylor: null, hanson: null, albNet: null, taylorNet: null, hansonNet: null, oppName: null, metric: null, ...(JUR ? { who: whoAt(date) } : {}) };
  const sp = a.splits || {};
  // the SECOND measure, where a firm published both for the same leader. Skipped
  // when favourability is already that leader's primary metric at this firm, so
  // the same number never appears twice under two names.
  const favNets = sp.fav || {};
  const altOf = (srcKey) => {
    if (metricOf(firm, srcKey, date) === "fav") return null;
    const v = favNets[srcKey];
    return v == null ? null : { metric: "fav", net: v };
  };
  const alt = { alb: altOf("alb"), taylor: altOf("opp"), hanson: altOf("han") };
  const anyAlt = alt.alb || alt.taylor || alt.hanson;
  return {
    // splits render as micro bars in the detail views where published;
    // most rows are net-only, so these are usually null
    alb: sp.alb || null, taylor: sp.opp || null, hanson: sp.han || null,
    albNet: a.alb, taylorNet: a.opp ?? null, hansonNet: a.han ?? null,
    oppName: a.oppName || null,
    // per-leader metric – a poll can be approval for some, favourability for others
    metricBy: { alb: metricOf(firm, "alb", date), taylor: metricOf(firm, "opp", date), hanson: metricOf(firm, "han", date) },
    ...(anyAlt ? { alt } : {}),
    ...(JUR ? { who: whoAt(date) } : {}),
  };
}
