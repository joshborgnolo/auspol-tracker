/* headline.mjs: Labor against One Nation, the headline readings, and the rows that show their working. */
import { FP_ON, FP_ON_BAND } from "../newtracker/flows.mjs";
import { PRIM_MISS, quant as pmQuant, PARTIES as PM_PARTIES } from "../newtracker/primary-model.mjs";
import { fieldTbcUrl } from "../newtracker/field-tbc.mjs";
import { pollsterLabel } from "../dawn/poll-heading.mjs";
import { FLOW, NEXT_ELECTION, POLLS, noAggPoll, MN, MNF, r1, r2, LATEST_ISO, refNow, LATEST_PUB_ISO, MONTHS, fwLabel } from "./polls.mjs";
import {
  SHRINK_K, HL_DEFF, rowN, midMs, ddays, HL_WINDOW, HL_HALF, HL_TAPER, recencyW, tppRows, tppRowsSynth, tppRowsSynthOn, houseEffectsFor,
  heV, nowcastAdj, monthWithSe, houseEffect, KF, KF_NOW, kfNow, kfChgOf, agg2pp, agg2ppSynth, synthOnEffect, agg2ppSynthOn, PRIMARY_KEYS,
  primaryHE, PRIMM, aggPrimary, POLL_BY_KEY, tppLin, TPM,
} from "./averages.mjs";
import { pmYard } from "./poll-footprints.mjs";
import { individualPolls } from "./poll-rows.mjs";
import { headlineTpp, tpmNow, tpmChg, hlNow, hl1mo } from "./latest.mjs";
import { primaryNowAt, primaryNow } from "./primary-now.mjs";

/* ---- 7f. ALP–ON current figure: primaries through the first-principles
   flow set ---------------------------------------------------------------
   No election count of an ALP-v-ON pairing exists, and by mid-2026 the
   industry was quoting that pairing three points apart house to house under
   uncoordinated respondent allocations. The figure this page QUOTES for the
   pairing therefore comes from one uniform flow set applied to the §7e
   current primaries. The set itself is FP_ON (flows.mjs, where the
   provenance lives). The pollsters' published head-to-heads are demoted to
   corroboration: they remain the alt2pp/altLatest series and the
   flowDriftOn monitor's input.

   The level is quoted with BOTH its doubts: band, the table's own range
   (linear stack, share scale), and cs, the polls' 95% sampling interval on
   the same figure, combined in quadrature as ci95 - the margin every
   reader-facing ± and "too close to call" verdict reads. Until 2026-10-11
   the level carried band alone, on the argument that a sampling interval
   would be false precision with no count to check the table against. That
   left the sampling error out rather than the table's doubt in: the hero
   called Labor "ahead" on a 4.0-point lead against a ±2.6 flow range when
   the same polls' sampling error alone was ±3.8 on the lead. */
const impliedOnFp = (p) => p.alp + p.lnp * FP_ON.lnp + p.grn * FP_ON.grn + p.oth * FP_ON.oth;
export const onImp = primaryNow && (() => {
  const a = impliedOnFp(primaryNow);
  const band = primaryNow.lnp * FP_ON_BAND.lnp + primaryNow.grn * FP_ON_BAND.grn
             + primaryNow.oth * FP_ON_BAND.oth;   // linear worst-case stack, share scale
  const prev = primaryNowAt(refNow - 30 * 86400000);
  /* The month-on-month significance, which the BAND above cannot supply.

     The table is frozen, so it is the same table at both dates and its
     error enters the difference scaled by the primary MOVES rather than the
     primary LEVELS - 0.02 points a month against ~1.3 on the level, a
     factor of ~70. What is left driving the change is ordinary sampling
     error, and that is estimable - the same sampling error the level's cs
     carries.

     Taken from the row-level series rather than by propagating primaryNow's
     per-party SEs through impliedOnFp: the primaries are shares summing to
     100 and are negatively correlated, so combining their SEs as if they
     were independent would overstate the error. Each tppRowsSynthOn row is
     already one scalar, which sidesteps the covariance entirely. It is the
     same quantity by either route - the row nowcast reads 51.2/51.9 against
     the aggregate-primaries 51.2/52.0 - so the SE belongs to the figure.

     Same RSS rule as synthChg (§1b) and altNowcast (§6): three of the four
     basis x contest cells made this call already, the PUBLISHED ALP-v-ON
     among them. */
  const nw = KF || TPM ? null : nowcastAdj(tppRowsSynthOn, synthOnEffect, refNow);
  const pv = KF || TPM ? null : nowcastAdj(tppRowsSynthOn, synthOnEffect, refNow - 30 * 86400000);
  const chg = KF ? kfChgOf(KF_NOW.on) : TPM ? tpmChg(TPM.on) : (nw && pv && nw.se != null && pv.se != null)
    ? (() => {
        const seChg = Math.sqrt(nw.se ** 2 + pv.se ** 2);
        return { changeSe: r1(seChg), changeCi95: r1(1.96 * seChg),
                 changeSig: Math.abs(nw.v - pv.v) > 1.96 * seChg };
      })()
    : {};
  // the level's sampling interval: the nowcast's own (or the trend's, /vic/),
  // the interval synthLatest quotes on the classic pairing
  const lvl = KF ? kfNow(KF_NOW.on) : TPM ? tpmNow(TPM.on, tppLin.n) : nw;
  const cs = lvl && lvl.ci95 != null ? lvl.ci95 : null;
  return { a: r1(a), b: r1(100 - a), band: r1(band),
           ...(cs != null ? { cs: r1(cs), ci95: r1(Math.hypot(cs, band)) } : { ci95: r1(band) }),
           n: primaryNow.n, aPrev: prev ? r1(impliedOnFp(prev)) : null, ...chg };
})();

/* ---- 8. headline readings ---------------------------------------------- */
/* The reader-facing count. Products stay distinct series everywhere above –
   an (MRP) release is its own schedule, its own house effect – but this
   number says POLLSTERS, and "YouGov (MRP)" is YouGov. */
const houses = new Set(POLLS.map((p) => p.pollster.replace(/ \((MRP|SMS|pooled)\)$/, "")));
const fmtDate = (iso) => { const [y, m, d] = iso.split("-").map(Number); return `${d} ${MNF[m - 1]} ${y}`; };
/* Which rival leads the board: Labor's main rival goes first, in the hero
   and in every legend that lists the two contests.

   Ranked on the IMPLIED basis, always, whatever the hero's own toggle says.
   That is not a shortcut: the two contests are only comparable when they are
   read through one frozen table, because the published ALP-v-ON figures are
   each house's private allocation and the published ALP-v-L/NP figures are a
   different private allocation again.

   The ruling is one margin test, month by month (a pure function of the
   data, so every build reproduces it). One Nation takes the spot only in a
   month it runs Labor closer AFTER PREFERENCES by more than the gap's own
   margin; every other month the Coalition holds it. The gap is read poll by
   poll (the two implied figures come from the same primaries, so most of
   their sampling error cancels in it: per respondent the variance is that of
   the flow difference between the two tables) and its margin adds the One
   Nation table's own range, which no number of polls can narrow.

   The Coalition is the default because Labor v Coalition is the two-party
   figure every pollster publishes, it has an election count to anchor it,
   and it carries no assumed flow table, so its margin is the tighter one.
   Until 2026-10-13 a tie went to the rival clearly ahead on FIRST
   preferences, which handed One Nation the spot from February 2026 on a 2PP
   gap no month ever cleared (never more than 1.2 points, against a margin
   near 1.45); the user's call was that the default contest should be the
   2PP one. Before 2026-10-11 a fixed one-point deadband decided it. Each
   month's ruling records why (why: "2pp" when the gap decided it,
   "default" otherwise). */
/* federal (§2t): the same two tests on the model's draws, month by month -
   the gap between the two implied pairs (its 95% interval with the ALP-v-ON
   table's range added) and One Nation's primary less the Coalition's */
const rivalEvidence = TPM ? Object.fromEntries(MONTHS.map((ym) => {
  const i = TPM.gap.months.findIndex((m) => m.ym === ym);
  if (i < 0) return [ym, null];
  const g = TPM.gap.months[i], q = TPM.prim.months[i];
  return [ym, { gap: g.v, gapM: Math.hypot(g.ci, TPM.cf.get(g.day) || 0), prim: q.v, primM: q.ci }];
})) : (() => {
  const onBy = new Map(tppRowsSynthOn.map((r) => [r.key, r]));
  const share = (p) => {
    const q = { alp: p.alp || 0, lnp: p.lnp || 0, grn: p.grn || 0, onp: p.onp || 0, oth: (p.ind || 0) + (p.oth || 0) };
    const t = q.alp + q.lnp + q.grn + q.onp + q.oth;
    return t ? Object.fromEntries(Object.entries(q).map(([k, v]) => [k, v / t])) : null;
  };
  // each respondent's flow to Labor against the Coalition minus against One
  // Nation, in points: the 2PP gap's per-respondent spread (pq)
  const dGap = { alp: 0, lnp: -100 * FP_ON.lnp, grn: 100 * (FLOW.grn - FP_ON.grn),
                 onp: 100 * FLOW.onp, oth: 100 * (FLOW.oth - FP_ON.oth) };
  const gapRows = [], primRows = [];
  for (const r of tppRowsSynth) {
    const o = onBy.get(r.key), p = POLL_BY_KEY.get(r.key), q = p && share(p);
    if (!o || !q) continue;
    const m1 = Object.keys(dGap).reduce((t, k) => t + q[k] * dGap[k], 0);
    const m2 = Object.keys(dGap).reduce((t, k) => t + q[k] * dGap[k] ** 2, 0);
    gapRows.push({ ...r, x: r.x - o.x, pq: Math.max(m2 - m1 * m1, 1) });
    primRows.push({ ...r, x: p.onp - p.lnp, pq: Math.max(1e4 * ((q.onp + q.lnp) - (q.onp - q.lnp) ** 2), 1) });
  }
  const gapHE = houseEffectsFor(gapRows), primHE = houseEffectsFor(primRows);
  const cfBy = Object.fromEntries(agg2ppSynthOn.map((d) => [d.ym, d.cf]));
  return Object.fromEntries(MONTHS.map((ym) => {
    const g = monthWithSe(gapRows, gapHE, ym), q = monthWithSe(primRows, primHE, ym);
    return [ym, g && {
      gap: g.v, gapM: Math.hypot(1.96 * g.se, cfBy[ym] || 0),
      prim: q ? q.v : null, primM: q ? 1.96 * q.se : null,
    }];
  }));
})();
/* The walk is kept month by month, not just its end: Past cycles draws the
   sitting term's 2PP against whichever rival held the spot in each month, so
   that line and the hero can never disagree about who Labor was facing. */
export const rivalWalk = (() => {
  return agg2ppSynth.map((d) => {
    const e = d.election ? null : rivalEvidence[d.ym];
    if (e && e.gap > e.gapM) return { ym: d.ym, who: "alp_on", why: "2pp" };    // One Nation clearly closer
    return { ym: d.ym, who: "alp_lnp", why: e && e.gap < -e.gapM ? "2pp" : "default" };
  });
})();
export const rivalLead = rivalWalk.length ? rivalWalk[rivalWalk.length - 1].who : "alp_lnp";
export const rivalByYm = Object.fromEntries(rivalWalk.map((r) => [r.ym, r.who]));
export const rivalWhyByYm = Object.fromEntries(rivalWalk.map((r) => [r.ym, r.why]));

/* The primary-vote facet's column order, shared by the Latest and All-polls
   tables. Highest aggregate sits leftmost – but the ALP/ON/LNP primaries have
   crossed and recrossed this term on 0.2-0.5-point monthly differences, and a
   naive "rank this month's numbers" rule would shuffle the columns on moves
   the page would not otherwise call real. A fixed deadband (the rival ruling
   used the same one until 2026-10-11, when it moved to margin tests):
   a party overtakes the one above it only when its aggregate leads by more
   than PRIMARY_DEADBAND, and then holds the slot until the reverse happens.
   Walked forward monthly from the election anchor rather than stored, so the
   order is a pure function of the data and every build reproduces it.
   Since 2026-10-03 the All-polls house-lean tab row, the Latest-and-
   next primary facet AND the redesign All-polls tab's primary facet ride
   the SAME emission (rd-allpolls.jsx hlViews and prims, rd-polls.jsx
   plParties) alongside the Latest/All-polls table columns – as do, from
   the same day, the redesign tab's expanded-poll primary ladder, its
   modelled-seats sentence, its row primary dots and its issues
   ownership dots (RdApDetail prim/seats + the row strip's rd-ap-dots,
   all rd-allpolls.jsx). Change the walk here and every surface moves
   together. */
const PRIMARY_DEADBAND = 1.0;
const primaryOrder = (() => {
  const order = [...PRIMARY_KEYS];
  for (const m of aggPrimary) {
    if (PRIMARY_KEYS.some((k) => m[k] == null)) continue;
    let moved = true;
    while (moved) {
      moved = false;
      for (let i = order.length - 2; i >= 0; i--) {
        if (m[order[i + 1]] > m[order[i]] + PRIMARY_DEADBAND) {
          [order[i], order[i + 1]] = [order[i + 1], order[i]];
          moved = true;
        }
      }
    }
  }
  return order;
})();

/* The release the masthead names as its "Latest poll": the newest by
   PUBLICATION among every poll LATEST_PUB_ISO reads, so the name and the
   "published …" stamp beside it always come from the same row. It used to
   be the newest row of the Latest polls table, which leaves out releases
   that join no aggregate. On 12 Oct 2026 DemosAU's quarterly MRP,
   published that morning, set the stamp to "today" while the name stayed
   on the Newspoll from the night before. */
/* The >= tie-break keeps the LAST same-day row (POLLS walks oldest first),
   not the first: two houses publishing together, the masthead names the
   one with the fresher fieldwork rather than an arbitrary earlier entry. */
export const NEWEST_PUB = POLLS.reduce((b, p) => ((p.published || p.date) >= (b ? b.published || b.date : "") ? p : b), null);

export const latest = {
  alp2pp: hlNow.alp, lnp2pp: r1(100 - hlNow.alp),
  alp2ppPrev: hl1mo ? hl1mo.alp : agg2pp[agg2pp.length - 2].alp,
  /* Uncertainty on the headline, and on the month-on-month change. The change
     is a difference of two independent windows (21d apart, no shared polls),
     so its SE is the root-sum-square. changeSig says whether the movement
     clears its own 95% interval – the arrow is qualified when it doesn't. */
  alp2ppSe: hlNow.se ?? null,
  alp2ppCi95: hlNow.ci95 ?? null,
  alp2ppNEff: hlNow.nEff ?? null,
  ...(KF ? kfChgOf(KF_NOW.tpp) : TPM && TPM.pub ? tpmChg(TPM.pub) : hl1mo && hlNow.se != null ? (() => {
    const seChg = Math.sqrt(hlNow.se ** 2 + hl1mo.se ** 2);
    const chg = hlNow.alp - hl1mo.alp;
    return { changeSe: r1(seChg), changeCi95: r1(1.96 * seChg), changeSig: Math.abs(chg) > 1.96 * seChg };
  })() : {}),
  /* The quoted "current primary" – the §7e nowcast, NOT aggPrimary's last
     monthly point (that stays the chart series). Shares only; the window
     count rides as primaryNow's own n where a reader needs it. */
  primary: primaryNow && Object.fromEntries(PRIMARY_KEYS.map((k) => [k, primaryNow[k]])),
  /* federal: the model's view of the same figures – each share's 95%
     interval, its change on a month (the posterior of the difference: sig
     when the interval excludes zero, pUp the chance it rose), the chance
     each party is ahead of each other, and where the count would land if
     the polls missed as they have at past elections (each share less the
     2007–2025 average miss, that miss's spread added) */
  primaryModel: PRIMM ? (() => {
    const N = PRIMM.fit.nDraw, P = PM_PARTIES.length, nowD = PRIMM.fit.shares(PRIMM.t1), rng = (() => { let x = 20261124; return () => { x = (x * 1103515245 + 12345) >>> 0; return x / 4294967296; }; })();
    const gauss = () => { let u = 0, v = 0; while (!u) u = rng(); v = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    const elec = Object.fromEntries(PM_PARTIES.map((k, q) => {
      const c = Array.from({ length: N }, (_, i) => 100 * nowD[i * P + q] - PRIM_MISS[k][0] + PRIM_MISS[k][1] * gauss());
      return [k, [r1(pmQuant(c, 0.025)), r1(pmQuant(c, 0.975))]];
    }));
    return {
      method: "bayes", draws: N, ...Object.fromEntries(["lo", "hi", "ci"].map((f) => [f, Object.fromEntries(PRIMARY_KEYS.map((k) => [k, r1(PRIMM.now[k][f])]))])),
      chg: PRIMM.chg, pAhead: PRIMM.pAhead, electionBand: elec, miss: PRIM_MISS,
      houses: PRIMM.fit.L.houses.length + PRIMM.fit.L.lone.size, zeroHouses: PRIMM.fit.L.core,
    };
  })() : null,
  /* The ALP–ON pairing's ONLY quoted level: the §7f implied figure (uniform
     first-principles flow set on the §7e primaries). ci95 is its margin -
     the sampling interval (cs) and the flow table's range (band) added in
     quadrature. Pollsters' published head-to-heads stay in altLatest as
     corroboration. */
  onImp,
  updated: fmtDate(LATEST_ISO), updatedISO: LATEST_ISO,
  published: fmtDate(LATEST_PUB_ISO), publishedISO: LATEST_PUB_ISO,
  /* the masthead's "Latest poll" (see NEWEST_PUB): pollster and fieldwork,
     linked to the release – the pollster's own page over a media citation */
  newest: NEWEST_PUB && {
    pollster: NEWEST_PUB.pollster, label: pollsterLabel(NEWEST_PUB.pollster, NEWEST_PUB.date, NEWEST_PUB.dateStart), field: fwLabel(NEWEST_PUB.dateStart, NEWEST_PUB.date),
    ...(NEWEST_PUB.fieldworkPending ? { fieldPending: true, fieldUrl: fieldTbcUrl(NEWEST_PUB.pollster) } : {}),
    url: NEWEST_PUB.releaseUrl || NEWEST_PUB.url || null,
  },
  /* the id the hero opens on, and the order every legend listing the
     two Labor contests should use */
  rivalLead,
  /* the primary-vote facet's column order in the poll tables – highest
     aggregate leftmost, an overtake only once a full point clears */
  primaryOrder,
  /* the masthead's "Next election" fact: the federal term's latest legal
     date, or another jurisdiction's own (Victoria's is fixed by law) */
  nextElectionDue: NEXT_ELECTION.label,
  nextElectionISO: NEXT_ELECTION.date, nextElectionFixed: NEXT_ELECTION.announced,
  pollsTracked: individualPolls.length, housesTracked: houses.size,
  /* deff rides in the payload so the page's discord engine reads the SAME
     constant the node estimator used (it lives in an untransformed asset and
     used to mirror 1.6 by hand, free to drift). */
  /* recipeAlp2pp: the three-week window's published 2PP, kept beside the
     model's (§2t) as the parity control deff-backtest.mjs holds its copy of
     the window recipe to */
  method: { kind: KF ? "kalman" : TPM ? "model" : "weighted house-effect-adjusted mean",
    ...(TPM ? { recipeAlp2pp: (() => { const h = headlineTpp(refNow); return h ? r1(h.alp) : null; })() } : {}), windowDays: HL_WINDOW, halfLifeDays: HL_HALF, taperDays: HL_TAPER, shrinkK: SHRINK_K, nPolls: hlNow.n, deff: HL_DEFF },
};

/* ---- 8b. show-your-working: the rows behind the two headline estimates ---
   The glossary's weighted-aggregate entry prints the headline as tables of
   its own inputs, so a reader can reproduce the number from data/polls.json
   by hand rather than take a formula on trust. Built line-for-line from
   nowcastAdj (the 21-day 2PP window) and primaryNow (the §7e 21-day
   ALP-primary nowcast) – same helpers, same weights – so each
   table's Σwᵢxᵢ ÷ Σwᵢ line reproduces the figure in the hero. The console
   lines at the end compare these sums against the estimates themselves, so
   estimator drift that an emitted table would now contradict shows in the
   build log. */
const dayMon = (ms) => { const t = new Date(ms); return `${t.getUTCDate()} ${MN[t.getUTCMonth()]}`; };
/* a wave's fieldwork as it fits the table – "10–16 Aug" in-month, so the
   range columns stay narrow; the window and month these tables describe are
   days-to-weeks old, the year is never in doubt at view time */
const fwText = (p) => {
  if (!p.dateStart || p.dateStart === p.date) return dayMon(new Date(p.date).getTime());
  const s = new Date(p.dateStart), e = new Date(p.date);
  return s.getUTCMonth() === e.getUTCMonth()
    ? `${s.getUTCDate()}–${dayMon(e.getTime())}`
    : `${dayMon(s.getTime())} – ${dayMon(e.getTime())}`;
};
export const showWorking = KF ? {} : (() => {   // /vic/'s figures are the trend's: no 21-day tables
  // 2PP: polls whose fieldwork mid falls inside the trailing window – the
  /* federal (§2t): the published pair's model has no window of weights;
     its working is each recent published figure, the house's lean then, the
     figure less the lean, the line at its fieldwork without it, and its pull */
  let tppModelWork = null;
  if (TPM && TPM.pub) {
    const rows = tppRows.filter((a) => { const d = ddays(refNow, a.mid); return d >= 0 && d <= HL_WINDOW; }).sort((a, b) => a.mid - b.mid).map((a) => {
      const p = POLL_BY_KEY.get(a.key), y = TPM.pub.yard(a.key);
      return { firm: a.firm, fw: fwText(p), mid: dayMon(a.mid), pair: p.tpp_lnp != null ? `${p.tpp_alp}–${p.tpp_lnp}` : `${p.tpp_alp}`,
               x: r2(a.x), lean: y && y.he != null ? r2(y.he) : null, adj: y && y.he != null ? r2(a.x - y.he) : null,
               level: y ? r2(y.v) : null, pull: y ? r2(y.dNow) : null };
    });
    tppModelWork = { model: true, rows, k: rows.length, ref: dayMon(refNow), v: hlNow.alp, lo: r1(TPM.pub.now.lo), hi: r1(TPM.pub.now.hi),
      polls: TPM.pub.n, houses: TPM.pub.houses.length + TPM.pub.lone.size };
  }
  // filter is nowcastAdj's own predicate, ref and constants included
  const tppRowsIn = TPM && TPM.pub ? [] : tppRows.filter((a) => { const d = ddays(refNow, a.mid); return d >= 0 && d <= HL_WINDOW; });
  tppRowsIn.sort((a, b) => a.mid - b.mid);
  let tpp = null;
  if (tppRowsIn.length) {
    const waves = new Map();
    for (const a of tppRowsIn) waves.set(a.firm, (waves.get(a.firm) || 0) + 1);
    let sw = 0, swx = 0;
    const rows = tppRowsIn.map((a) => {
      const p = POLL_BY_KEY.get(a.key);
      const d = ddays(refNow, a.mid);
      const w = a.n * recencyW(d) / Math.sqrt(waves.get(a.firm));
      const lean = heV(houseEffect, a.firm, refNow);
      const adj = a.x - lean;
      sw += w; swx += adj * w;
      return { firm: a.firm, fw: fwText(p), mid: dayMon(a.mid), d: r1(d),
               pair: p.tpp_lnp != null ? `${p.tpp_alp}–${p.tpp_lnp}` : `${p.tpp_alp}`,
               x: r2(a.x), lean: r2(lean), adj: r2(adj),
               n: Math.round(a.n), m: waves.get(a.firm), w: r2(w) };
    });
    tpp = { rows, k: tppRowsIn.length, sw: r2(sw), swx: r2(swx), mean: r2(swx / sw), v: r1(swx / sw) };
  }
  /* ALP primary: the §7e nowcast window – rebuilt from POLLS only so each
     row can name its fieldwork; the wave counts, weights and lean calls are
     the estimator's own. The five-party check rides from primaryNow itself
     (ONE source for it); the Σ of THIS table's rows must reproduce it,
     which the guard below enforces. */
  let primary = null;
  /* federal: the model has no window of weights. Its working is each recent
     poll (fieldwork midpoint in the 21 days to the newest) with its printed
     Labor share, the house's lean then, the share less the lean, and its
     pull – how far today's Labor figure would move without it */
  if (PRIMM && primaryNow) {
    const rows = PRIMM.readings.filter((r) => r.day <= PRIMM.t1 && PRIMM.t1 - r.day <= HL_WINDOW).map((r) => {
      const p = POLLS[r.idx], y = pmYard.get(r.key), lean = y && y.he ? 100 * y.he[0] : null;
      return { firm: p.pollster, fw: fwText(p), mid: dayMon(midMs(p)), x: r2(p.alp), lean: lean == null ? null : r2(lean),
               adj: lean == null ? null : r2(p.alp - lean), level: y ? r2(100 * y.level[0]) : null, pull: y ? r2(100 * y.dNow[0]) : null };
    });
    primary = { model: true, rows, k: rows.length, ref: dayMon(refNow), v: primaryNow.alp,
                lo: r1(PRIMM.now.alp.lo), hi: r1(PRIMM.now.alp.hi), polls: PRIMM.readings.length,
                houses: PRIMM.fit.L.houses.length + PRIMM.fit.L.lone.size, zero: PRIMM.fit.L.core.length };
  }
  else if (primaryNow) {
    const wPolls = POLLS.filter((p) => { if (p.alp == null) return false; if (noAggPoll(p)) return false; const d = ddays(refNow, midMs(p)); return d >= 0 && d <= HL_WINDOW; });
    wPolls.sort((a, b) => midMs(a) - midMs(b));
    const waves = new Map();
    for (const p of wPolls) waves.set(p.pollster, (waves.get(p.pollster) || 0) + 1);
    let sw = 0, swx = 0;
    const rows = wPolls.map((p) => {
      const n = rowN(p);
      const d = ddays(refNow, midMs(p));
      const w = n * recencyW(d) / Math.sqrt(waves.get(p.pollster));
      const lean = heV(primaryHE.alp, p.pollster, refNow);
      const adj = p.alp - lean;
      sw += w; swx += adj * w;
      return { firm: p.pollster, fw: fwText(p), mid: dayMon(midMs(p)), d: r1(d),
               x: r2(p.alp), lean: r2(lean), adj: r2(adj),
               n: Math.round(n), m: waves.get(p.pollster), w: r2(w) };
    });
    primary = { rows, k: wPolls.length, ref: dayMon(refNow),
                sw: r2(sw), swx: r2(swx), mean: r2(swx / sw),
                parties: primaryNow.parties,
                plainTotal: r2(primaryNow.plainTotal), adjTotal: r2(primaryNow.adjTotal),
                rescaled: primaryNow.rescaled,
                v: r1(primaryNow.rescaled ? (swx / sw) * (primaryNow.plainTotal / primaryNow.adjTotal) : swx / sw) };
  }
  return { tpp: tppModelWork || tpp, primary };
})();
/* The tables must say what the estimates say – drift here means an emitted
   table contradicts the hero it claims to explain. Fail the build, don't
   warn-and-ship a page that disagrees with itself. */
if (showWorking.tpp && showWorking.tpp.v !== hlNow.alp)
  throw new Error(`show-working 2pp ${showWorking.tpp.v} != headline ${hlNow.alp} – emitted table would contradict the hero`);
if (!KF && showWorking.primary && showWorking.primary.v !== primaryNow.alp)
  throw new Error(`show-working primary ${showWorking.primary.v} != primaryNow ${primaryNow.alp} – emitted table would contradict the hero`);
console.log("showWorking:",
  showWorking.tpp ? `2pp mean ${showWorking.tpp.mean}% over ${showWorking.tpp.k} polls` : "2pp window empty",
  "|",
  showWorking.primary ? `primary mean ${showWorking.primary.mean}% (21d to ${showWorking.primary.ref})` : "primary nowcast window empty");
