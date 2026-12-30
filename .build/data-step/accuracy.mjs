/* accuracy.mjs: How final polls have done against results, each pollster's lean, and past terms' two-party
   votes. */
import { outOfNationalScope } from "../cycle-scope.mjs";
import { FLOW_ERAS, FLOW_LEF, impliedEraAlp2pp, impliedLefAlp2pp, tppIsOurs } from "../newtracker/flows.mjs";
import { D, ELECTIONS, ppmAgg as ppm, apprAgg, cyclePolls, cycleAppr, metricOf, r1, r2, LATEST_ISO, fillSeries } from "./polls.mjs";
import { share2pp, ddays, houseEffectsFor, heV, eraOf, agg2ppSynth, agg2ppSynthOn, aggPrimary } from "./averages.mjs";
import { ppmN, leaderNow, ppmMarginNow, ppmHMarginNow } from "./leaders.mjs";
import { synthNow } from "./latest.mjs";
import { primaryNow } from "./primary-now.mjs";
import { onImp, rivalLead, rivalByYm, rivalWhyByYm } from "./headline.mjs";
import { MS_MONTH, monthsSince, cycleSeries, CYC_META } from "./cycles.mjs";
import { LDM } from "./leader-model.mjs";
import { eraSeries, splIsos, ppmPairName, ppmErasFor, sparseSeries } from "./economy.mjs";

/* ---- how the final polls have done, cycle by cycle --------------------
   The page's own caveat is that no aggregate can measure error shared across
   the whole industry about ITSELF. This is the only place that error is
   visible: every past election with a dated final poll, each with a result
   to check that poll against, and the honest answer of how far out they were.

   The rule, stated once here so the number is reproducible: every house's LAST
   poll with a 2PP in the 14 days before polling day, one per house, equally
   weighted. Not sample-weighted - each house is a separate attempt at the same
   question and the interesting quantity is how many of them missed the same
   way, not how many people they rang. Exit polls are excluded: they measure
   voters leaving a booth, not an electorate deciding, and would flatter the
   record they belong to. Pre-1993 the 2PP scored is IMPLIED last-election-
   flows on F2F Morgan primaries (FLOW_ERAS; see the CYC_META note), so a
   single-house era's miss folds poll error and flow-constant drift into one
   figure. Essential's undecided-inclusive pair is normalised
   first, the same way the trend series normalises it, or its 48/47 would score
   as a 4-point miss that is really an arithmetic difference. A 1977 window
   override once lived here: the aeforecasts mirror ends at Morgan's
   20 November wave, twenty days out, and the cycle scored it at 21 days.
   The campaign's actual final wave (fieldwork 26/27 Nov, printed in The
   Bulletin's election-day issue) is restored in the data and lands 13 days
   out, so 1977 is scored under the standard window like every other
   election. One wave never reaches the board: an ACC_EXCLUDED row
   (YouGov MRP's 2025 modelled wave) is a seat model's national readout,
   not a poll answering the question the field was asked - and the same
   firm fielded a later conventional poll, which stands as its final word.
   It is drawn nowhere and counted nowhere here. */
const ACC_WINDOW_DAYS = 14;
/* Same operation, renamed on the letterhead. Only renames go in here - Galaxy
   and YouGov are NOT merged, because merging houses to build one longer record
   is a claim about continuity of method that this table is in no position to
   make. */
const ACC_CANON = {
  "Morgan": "Roy Morgan", "Newspoll-YouGov": "Newspoll",
  "Resolve Strategic": "Resolve", "Freshwater Strategy": "Freshwater",
  "RedBridge/Accent": "RedBridge", "Spectre Strategy": "Spectre",
  // Roy Morgan's second interview mode, 1987-2004 (see ACC_EXCLUDED): a series of the same house
  "Morgan (second series)": "Roy Morgan (second series)",
};
const accCanon = (f) => ACC_CANON[f] || f;
/* Left off the board entirely: a modelled wave is not a poll, and where the
   same firm also filed a later conventional final poll the model is not
   even its freshest word - one attempt per house is the rule, and two name
   strings do not make two houses. The fixture test pins the exclusion.
   User call 2026-11-04. */
/* Roy Morgan's second interview mode in 1987-2004 ("Morgan (second series)", filed beside the series held as "Morgan" by
   assimilate-morgan-both-modes.mjs) is a series of the same house, not
   another house: the board keeps the one final poll per house it has always
   scored, so these rows never reach it. */
export const ACC_EXCLUDED = new Set(["YouGov MRP", "Morgan (second series)", "Roy Morgan (second series)"]);
/* The one exception, user call 2026-12-10: the second series' 1998 final poll is on the board as
   "Roy Morgan (second series)", which the results page prints as "Roy Morgan (face-to-face)". It is Morgan's poll of
   26-27 September 1998, its last face-to-face one before that election (Finding 3134, 5 Oct 1998). The 3 October row once
   scored here was the 19-20 September poll again and is held out (21 Dec 2026). The other second-series finals stay off: the sourced 2001 final
   (Finding 3467, face-to-face) matches the row held as plain Morgan; the 1996 row is an earlier wave of
   the same telephone series; and the 2001 and 2004 second-series rows were copies of telephone waves
   with an unverified Coalition column and are held out (data/morgan-f2f-quarantine.json). The leans and term lines still never read them. */
const ACC_BOARD_SHOWN = new Set(["1998|Roy Morgan (second series)"]);
/* an average of tenths can land on a tie (55.15 less 53.2 is 1.95, held as 1.9499999…): it rounds away from zero, as the
   Polls vs results page rounds it, so the two never print different misses */
const tenth = (v) => (v == null ? null : Math.sign(v) * Math.round(+(Math.abs(v) * 10).toFixed(6)) / 10 + 0);
/* One value per house per election: both Roy Morgan series are one house, so the election's mean takes
   the average of the two as Morgan's single reading. Each series keeps its own row and ranking line. */
const accGroup = (f) => (/^Roy Morgan( |$)/.test(f) ? "Roy Morgan" : f);
const accGroupMean = (rows, f) => {
  const g = new Map();
  for (const h of rows) (g.get(accGroup(h.firm)) || g.set(accGroup(h.firm), []).get(accGroup(h.firm))).push(f(h));
  return [...g.values()].reduce((t, v) => t + v.reduce((a, b) => a + b, 0) / v.length, 0) / g.size;
};
const accuracyCycles = CYC_META.filter((c) => !c.current && c.src).map((c) => {
  const e = ELECTIONS["e" + c.src];
  const eMs = new Date(e.date).getTime();
  const winDays = ACC_WINDOW_DAYS;
  const inWindow = (cyclePolls[c.src] || []).filter((p) => {
    if (p.firm === "Election" || /exit/i.test(p.firm) || outOfNationalScope(p)) return false;
    // Only an explicitly sourced primary-only wave can join without 2PP.
    if (p.tpp_alp == null && p.primaryOnly !== true) return false;
    // a mirror date that only names the month (dateApprox) can't be placed
    // inside a 14-day window: "May 1954" may have been fielded on the 2nd
    // ("final" is different: the last poll before this election, its day unknown)
    if (p.dateApprox && p.dateApprox !== "final") return false;
    const d = ddays(eMs, new Date(p.date).getTime());
    return d >= 0 && d <= winDays;
  });
  const byHouse = new Map();
  for (const p of [...inWindow].sort((a, b) => a.date.localeCompare(b.date)))
    byHouse.set(accCanon(p.firm), p);
  /* Raw error kept beside the display pair: the sign test below must read
     the unrounded figure – a +0.04 miss displays as 0.0 but is still a miss
     on the Coalition's side, and rounding it before the sign test would
     silently flip one-sidedness on a dead-heat display. The imp side re-reads
     the same poll through the implied basis: its primaries put through ONE
     flow table, the one counted at the election that opened the term
     (FLOW_LEF) – the eve-of-poll-fair normaliser, which takes each house's
     own allocation method out of its score. Era rows (tppEra, FLOW_ERAS) hold an
     implied figure already, so for them both bases are the one number, except
     the few that keep the figure their pollster printed (tppPrinted). */
  const raw = [...byHouse.entries()]
    .filter(([firm]) => !ACC_EXCLUDED.has(firm) || ACC_BOARD_SHOWN.has(c.src + "|" + firm))
    .map(([firm, p]) => {
      const primaryOnly = p.primaryOnly === true && p.tpp_alp == null;
      const alp = primaryOnly ? null : share2pp(p);
      const imp = primaryOnly ? null : tppIsOurs(p) ? alp : p.tppEra != null ? impliedEraAlp2pp(FLOW_ERAS[p.tppEra], p) : impliedLefAlp2pp(FLOW_LEF[c.year], p);
      return { firm, date: p.date, alp, imp, primaryOnly, errRaw: alp == null ? null : alp - e.tpp_alp };
    });
  if (!raw.length) return null;
  const houses = raw.map((h) => ({
    firm: h.firm, ...(accGroup(h.firm) !== h.firm ? { group: accGroup(h.firm) } : {}), date: h.date, primaryOnly: h.primaryOnly,
    alp2pp: h.alp == null ? null : r1(h.alp), err: h.errRaw == null ? null : r1(h.errRaw),
    alp2ppImp: h.imp == null ? null : r1(h.imp),
    errImp: h.imp == null ? null : r1(h.imp - e.tpp_alp),
  })).sort((a, b) => (a.err == null ? Infinity : Math.abs(a.err)) - (b.err == null ? Infinity : Math.abs(b.err)));
  const meanPoll = raw.some((h) => h.alp == null) ? null : accGroupMean(houses, (h) => h.alp2pp);
  const err = meanPoll == null ? null : meanPoll - e.tpp_alp;
  const impHouses = houses.filter((h) => h.errImp != null);
  const impRaw = raw.filter((h) => h.imp != null).map((h) => h.imp - e.tpp_alp);
  const impMean = impHouses.length ? accGroupMean(impHouses, (h) => h.alp2ppImp) : null;
  return {
    // labelled by the election being CALLED, which is the one a reader
    // remembers – not the election that started the term
    year: c.src, eDate: e.date, result: e.tpp_alp,
    primaryOnly: raw.some((h) => h.primaryOnly),
    mean: tenth(meanPoll),
    err: tenth(err), absErr: err == null ? null : tenth(Math.abs(err)),
    houses, n: houses.length,
    // did they all miss the same way? one-sided error is the signature of a
    // problem in the industry rather than noise in a house. It takes two
    // houses to agree: a lone house always "misses one way", which flagged
    // every single-poll election of the 1970s and 80s as an industry failure
    sameSide: raw.every((h) => h.errRaw != null) && raw.length >= 2 && (raw.every((h) => h.errRaw > 0) || raw.every((h) => h.errRaw < 0)),
    worst: meanPoll == null ? null : r1(Math.max(...houses.map((h) => Math.abs(h.err)))),
    // the implied-flows reckoning of the same row (see the raw note); the
    // mean mirrors the published side's arithmetic – a mean OF the rounded
    // display values – so the card and the dots never disagree
    meanImp: tenth(impMean),
    errImp: impMean == null ? null : tenth(impMean - e.tpp_alp),
    absErrImp: impMean == null ? null : tenth(Math.abs(impMean - e.tpp_alp)),
    sameSideImp: impRaw.length >= 2 && (impRaw.every((v) => v > 0) || impRaw.every((v) => v < 0)),
    worstImp: impHouses.length ? r1(Math.max(...impHouses.map((h) => Math.abs(h.errImp)))) : null,
  };
}).filter(Boolean);
export const accuracy = accuracyCycles.length ? (() => {
  const firmsFor = (errOf) => {
    const byFirm = new Map();
    for (const c of accuracyCycles)
      for (const h of c.houses) {
        const err = errOf(h);
        if (err == null) continue;
        const e = byFirm.get(h.firm) || { firm: h.firm, cycles: [] };
        e.cycles.push({ year: c.year, err });
        byFirm.set(h.firm, e);
      }
    return [...byFirm.values()].map((f) => ({
      firm: f.firm, n: f.cycles.length, cycles: f.cycles,
      meanErr: r1(f.cycles.reduce((t, c) => t + c.err, 0) / f.cycles.length),
      meanAbs: r1(f.cycles.reduce((t, c) => t + Math.abs(c.err), 0) / f.cycles.length),
    })).sort((a, b) => b.n - a.n || a.meanAbs - b.meanAbs);
  };
  const abs = accuracyCycles.filter((c) => c.absErr != null).map((c) => c.absErr);
  const absImp = accuracyCycles.filter((c) => c.absErrImp != null).map((c) => c.absErrImp);
  return {
    windowDays: ACC_WINDOW_DAYS, cycles: accuracyCycles,
    firms: firmsFor((h) => h.err),
    firmsImp: firmsFor((h) => h.errImp),
    meanAbs: r1(abs.reduce((t, v) => t + v, 0) / abs.length),
    meanAbsImp: absImp.length ? r1(absImp.reduce((t, v) => t + v, 0) / absImp.length) : null,
    worstCycle: accuracyCycles.reduce((w, c) => (c.absErr > w.absErr ? c : w)),
  };
})() : null;

/* ---- each pollster's historical lean on the election result ------------
   The primary-vote leans panel's second reading (user call 2026-11-20):
   besides each pollster's gap to the others polling beside it, its record
   against the count. The final-polls rule, applied to each party's primary:
   every house's LAST poll within ACC_WINDOW_DAYS of polling day, one poll
   per house, ACC_CANON renames, ACC_EXCLUDED and exit polls out, an
   approximate (month-only) date out. Its primaries are scaled to sum to 100
   first, so a house that prints undecided voters (Essential 2022, 93) is
   scored on decided voters as the count is. A party is scored only where
   both poll and count name it; "others" is everyone else, so where the
   count folds One Nation into the others (2004-2016) the poll's One Nation
   joins its others too, and a poll without One Nation beside a count with
   it scores neither. Elections since 1987, the start of the primaries
   backtest, before which the houses' methods share nothing with today's.
   Per party, per house: one row per election, {year, poll, result, err}. */
const ELECTION_LEAN_FROM = 1987;
const ELECTION_LEAN_REST = ["oth", "dem", "dlp"];
export const electionLean = (() => {
  const parties = ["alp", "lnp", "grn", "onp", "oth"];
  const out = Object.fromEntries(parties.map((k) => [k, {}]));
  const years = [];
  for (const c of CYC_META.filter((c) => !c.current && c.src && Number(c.src) >= ELECTION_LEAN_FROM)) {
    const e = ELECTIONS["e" + c.src];
    if (!e) continue;
    const eMs = new Date(e.date).getTime();
    const byHouse = new Map();
    for (const p of [...(cyclePolls[c.src] || [])].sort((a, b) => a.date.localeCompare(b.date))) {
      if (p.firm === "Election" || /exit/i.test(p.firm) || p.dateApprox || outOfNationalScope(p) || p.alp == null || p.lnp == null) continue;
      const d = ddays(eMs, new Date(p.date).getTime());
      if (d < 0 || d > ACC_WINDOW_DAYS) continue;
      byHouse.set(accCanon(p.firm), p);
    }
    let any = false;
    for (const [firm, p] of byHouse) {
      if (ACC_EXCLUDED.has(firm)) continue;
      /* the other parties, by name: a row carries numbers that are not votes
         too (sample, sampleEff, Resolve's soft share) */
      const restOf = (o) => ELECTION_LEAN_REST.reduce((t, k) => t + (o[k] || 0), 0);
      const tot = ["alp", "lnp", "grn", "onp"].reduce((t, k) => t + (p[k] || 0), 0) + restOf(p);
      if (!(tot > 50)) continue;
      const sc = (v) => (v * 100) / tot;
      const foldOn = e.onp == null;
      const cell = {
        alp: [sc(p.alp), e.alp], lnp: [sc(p.lnp), e.lnp],
        grn: p.grn != null && e.grn != null ? [sc(p.grn), e.grn] : null,
        onp: p.onp != null && e.onp != null ? [sc(p.onp), e.onp] : null,
        oth: e.oth == null ? null
          : foldOn ? [sc(restOf(p) + (p.onp || 0)), e.oth]
          : p.onp != null ? [sc(restOf(p)), e.oth] : null,
      };
      for (const k of parties) {
        if (!cell[k] || cell[k][1] == null) continue;
        any = true;
        (out[k][firm] ||= []).push({ year: c.src, poll: r1(cell[k][0]), result: r1(cell[k][1]), err: r2(cell[k][0] - cell[k][1]) });
      }
    }
    if (any) years.push(c.src);
  }
  return years.length ? { from: ELECTION_LEAN_FROM, windowDays: ACC_WINDOW_DAYS, years, canon: ACC_CANON, parties: out } : null;
})();

/* ---- the past terms' 2PP, on the implied basis ----------------------------
   Every term's line reads its polls the way the sitting term's implied 2PP
   does: primaries through ONE flow table, the one counted at the election
   that opened the term (FLOW_LEF in flows.mjs – last-election flows, the
   only table anyone inside the term could have used). So a line moves when
   voting intentions moved, never because the houses' allocation methods
   changed, and every term back to 1987 is on the same footing as today's.
   The rows before July 1987 already carry this figure (tppEra, FLOW_ERAS),
   but for the few whose pollster printed its own (tppPrinted).
   The election row is the count itself and stays so. The houses' own
   published 2PPs are untouched in the data and still score the final polls
   (accuracyCycles), because there the question is what the pollsters said. */
export const cycleTppImp = (p, c) => {
  const pub = p["tpp_" + c.gov] ?? null;
  if (p.firm === "Election" || tppIsOurs(p) || p.primaryOnly) return pub;
  const t = FLOW_LEF[c.year];
  if (!t && p.tppEra == null) return pub;
  const a = p.tppEra != null ? impliedEraAlp2pp(FLOW_ERAS[p.tppEra], p) : impliedLefAlp2pp(t, p);
  if (a == null) return null;
  return r2(c.gov === "alp" ? a : 100 - a);
};
/* The sitting term's contest eras: one run per stretch of months against the
   same rival, named for it. Null while the term has only ever had one. */
const RIVAL_NAME = { alp_lnp: "v Coalition", alp_on: "v One Nation" };
function rivalEras(pts, c, cap) {
  const segs = [];
  for (const p of pts) {
    if (!segs.length || segs[segs.length - 1].who !== p.who) segs.push({ who: p.who, from: p.iso, why: p.why, pts: [] });
    segs[segs.length - 1].pts.push(p);
  }
  if (segs.length < 2) return null;
  // why: what handed over the spot ("2pp": the gap cleared its margin; "default": it didn't)
  return segs.map((s, i) => ({ name: c.lead + " " + RIVAL_NAME[s.who], rival: s.who, from: i ? s.from : null,
                               ...(i && s.why ? { why: s.why } : {}),
                               ...cycleSeries(s.pts, i === 0 ? c.eTpp : null, cap) }));
}
/* Each term's readings debiased as the site's live series are: house effects
   measured within the term against its own consensus (houseEffectsFor – a
   lean belongs to a house at a time, so it is never carried across terms),
   each reading corrected by its house's lean as of its date. Until Newspoll
   joined it in August 1987 Morgan polled alone, so there is no consensus to
   measure against and nothing moves. The election rows some archives end on
   are results, not a house, so they never enter the estimate. `strat` keeps
   a measure's people apart (a leader net's era), as the live panel does. */
const debiasTerm = (pts, strat) => {
  const he = houseEffectsFor(pts.filter((p) => p.v != null && p.firm && p.firm !== "Election")
    .map((p) => ({ firm: p.firm, mid: p.t, x: p.v, n: p.n || 1200, ...(strat ? { strat: strat(p) } : {}) })));
  return pts.map((p) => (p.v == null || !p.firm ? p : { ...p, v: p.v - heV(he, p.firm, p.t) }));
};
const eraIndex = (spl) => (p) => splIsos(spl).filter((b) => b <= p.iso).length;

/* Past cycles' leader lines on the leadership model (§4m), so a term reads
   here as it does on the leadership chart. Month m of a term is read off the
   model's line for whoever held the office on that day (a rating series is a
   person in an office, a preferred-PM series a PM–opposition-leader
   pairing), evaluated on that day (§4m's CYC_DAYS); a series has no value
   more than half a month before its first reading or after its last. Preferred PM is the lead among those who
   chose one of the two, the leadership chart's basis. Each person (pairing)
   is its own run, and a term with two or more is split into them (the eras
   the charts draw); the pooled line under them, which fits the domain, the
   change-since base and the peer average, joins the runs across a handover
   gap and holds its last value to the term's end, as cycleSeries' lines do.
   obs: a reading of the run's series landed in the month. */
function ldCycleLines(c, months) {
  if (!LDM) return null;
  const e0 = Date.parse(c.eDate) / 86400000;
  const dayOf = (k) => Math.round(e0 + k * MS_MONTH);      // = §4m's CYC_DAYS
  const isoOf = (d) => new Date(d * 86400000).toISOString().slice(0, 10);
  const atSt = (list, iso) => list.find((x) => iso >= x.from && iso < x.to) || null;
  const rById = new Map(LDM.rSeries.map((x) => [x.S.id, x])), pById = new Map(LDM.pSeries.map((x) => [x.S.id, x]));
  const han = LDM.rSeries.find((x) => x.S.role === "han") || null, h2h = LDM.pSeries.find((x) => x.S.contest === "alb-han") || null;
  const seriesAt = (kind, iso) => {
    const P = atSt(LDM.PM_ST, iso), O = atSt(LDM.OPP_ST, iso);
    if (kind === "pm") return P ? rById.get("pm:" + P.person + ":" + P.from) : null;
    if (kind === "opp") return O ? rById.get("opp:" + O.person + ":" + O.from) : null;
    if (kind === "ppm") return P && O ? pById.get("pm-opp:" + P.person + ":" + P.from + ":" + O.person + ":" + O.from) : null;
    return kind === "han" ? han : h2h;
  };
  const nameOf = (X) => (X.S.contest ? X.S.pm + " v " + X.S.opp : X.S.person);
  const fromOf = (X) => (X.S.contest ? X.S.id.split(":").filter((q) => /^\d{4}-\d\d-\d\d$/.test(q)).sort().pop() : X.S.from);
  const grid = (kind) => {
    const runs = new Map();
    const raw = months.map((k, i) => {
      const d = dayOf(k), X = seriesAt(kind, isoOf(d));
      if (!X) return null;
      const v = X.cyc.get(d);
      if (v == null) return null;
      if (!runs.has(X.S.id)) {
        const seen = new Set(X.S.obs.map((o) => Math.round(monthsSince(o.raw.date, c.eDate))));
        runs.set(X.S.id, { X, vals: months.map(() => null), obs: months.map((m) => seen.has(m)), first: i });
      }
      runs.get(X.S.id).vals[i] = r1(v);
      return { v, id: X.S.id };
    });
    const known = {}; raw.forEach((r, i) => { if (r) known[i] = r.v; });
    const ks = Object.keys(known).map(Number);
    const filled = fillSeries(known, months.map((_, i) => i));
    const vals = months.map((_, i) => (!ks.length || i < ks[0] ? null : r1(filled[i])));
    const obs = months.map((_, i) => !!raw[i] && runs.get(raw[i].id).obs[i]);
    const rs = [...runs.values()].sort((a, b) => a.first - b.first);
    for (const r of rs) r.obs = r.obs.map((b, i) => b && r.vals[i] != null);
    const eras = rs.length > 1 ? rs.map((r, j) => ({ name: nameOf(r.X), from: j ? fromOf(r.X) : null, months, vals: r.vals, obs: r.obs })) : null;
    return { vals, obs, eras, first: rs.length ? nameOf(rs[0].X) : null };
  };
  return { pm: grid("pm"), opp: grid("opp"), ppm: grid("ppm"), han: grid("han"), ppmh: grid("ppmh") };
}

export const CYCLE_DEFS = CYC_META.map((c) => {
  let primPts, tppPts, netPts, oppPts, hanPts, oppPrimPts, onpPts, ppmPts, ppmhPts = [];
  if (c.current) {
    primPts = aggPrimary.map((d) => ({ m: monthsSince(d.ym + "-15", c.eDate), v: d.alp }));
    /* The sitting term is drawn on the site's default basis, the implied 2PP,
       and against the rival the hero's own ruling names in each month
       (rivalWalk): Labor v Coalition until One Nation took the spot, Labor v
       One Nation after. Every past term had one rival throughout – the other
       party of government – so only this line can change contest, and it
       carries its eras (tppEras below) so the chart can mark where it did.
       The election row is the count, which is month 0's base either way. */
    const onBy = Object.fromEntries(agg2ppSynthOn.map((d) => [d.ym, d]));
    tppPts = agg2ppSynth.filter((d) => !d.election).map((d) => {
      const who = rivalByYm[d.ym] === "alp_on" && onBy[d.ym] ? "alp_on" : "alp_lnp";
      return { m: monthsSince(d.ym + "-15", c.eDate), v: who === "alp_on" ? onBy[d.ym].a : d.alp,
               who, why: rivalWhyByYm[d.ym], iso: d.ym + "-01" };
    });
    /* The opposition chart reads the SAME term from the other side of the
       ballot box: same polls, same months, the losing party's column. Anchors
       come from the election that started the term (ELECTIONS carries every
       party's result per election, so no CYC_META constants are needed). No
       opposition-2PP series exists: 2PP sums to 100, so it would be an exact
       mirror of the government line. */
    oppPrimPts = aggPrimary.map((d) => ({ m: monthsSince(d.ym + "-15", c.eDate), v: d[c.opp] }));
    onpPts = aggPrimary.map((d) => ({ m: monthsSince(d.ym + "-15", c.eDate), v: d.onp }));
    // approval-metric readings only – the historical cycle series are
    // approve−disapprove, so favourability rows would contaminate them
    const apprOnly = apprAgg.filter((a) => metricOf(a.firm, "alb") !== "fav");   // PM approval only, not favourability
    const leaderPt = (a, v) => ({ m: monthsSince(a.date, c.eDate), v, iso: a.date, firm: a.firm, t: Date.parse(a.date), w0: 1 });
    netPts = debiasTerm(apprOnly.map((a) => leaderPt(a, a.alb)));
    oppPts = debiasTerm(apprOnly.map((a) => leaderPt(a, a.opp)), (p) => eraOf(p.iso));
    // current-term ppm readings are the live ppm table's per-wave margin –
    // sample-weighted, never house-adjusted, as the live panel is; TWO-WAY
    // rows only: a three-way prompt (han != null) is a different question
    // (Albanese 31, Taylor 15) that read the margin +9.6 against the
    // two-way +2 in Oct 2026; its own lead is ppmHMarginNow's pool
    ppmPts = ppm.filter((p) => p.han == null && p.alb != null && p.opp != null)
      .map((p) => ({ m: monthsSince(p.date, c.eDate), v: p.alb - p.opp, iso: p.date, firm: p.firm, t: Date.parse(p.date), n: ppmN(p) }));
    // Albanese v Hanson on the same per-wave margin basis: a third question
    // asked as its own contest this term only (ppH above), so it takes the
    // live panel's treatment too – never house-adjusted, sparse months
    ppmhPts = D.ppmHeadToHead.filter((r) => r.alb != null && r.han != null)
      .map((r) => ({ m: monthsSince(r.date, c.eDate), v: r.alb - r.han, iso: r.date, firm: r.firm, t: Date.parse(r.date), n: ppmN(r) }));
    // Hanson's metric is filtered per row and per DATE – Resolve rated her on
    // likeability until the 6-11 Jul 2026 wave and on performance after it, so
    // an unbounded firm test would put favourability on an approval line.
    hanPts = debiasTerm(apprAgg.filter((a) => metricOf(a.firm, "han", a.date) !== "fav").map((a) => leaderPt(a, a.han)));
  } else {
    const ps = (cyclePolls[c.src] || []).filter((p) => !/exit/i.test(p.firm || "") && !outOfNationalScope(p));
    const as = cycleAppr[c.appr].filter((r) => !outOfNationalScope(r));
    const pollPt = (p, v) => ({ m: monthsSince(p.date, c.eDate), v, iso: p.date, firm: p.firm, t: Date.parse(p.date) });
    primPts = debiasTerm(ps.map((p) => pollPt(p, p[c.gov])));
    tppPts = debiasTerm(ps.map((p) => pollPt(p, cycleTppImp(p, c))));
    oppPrimPts = debiasTerm(ps.map((p) => pollPt(p, p[c.opp])));
    onpPts = debiasTerm(ps.map((p) => pollPt(p, p.onp)));
    // same rule as the current cycle: these lines are approve−disapprove, so a
    // favourability net never enters them. Historical rows may name the metric
    // in a 5th element; otherwise the firm decides. Matters most for the 2022
    // cycle, where Freshwater and RedBridge report favourability.
    const apprRows = as.filter((r) => (r.metric || metricOf(r.firm, "alb")) !== "fav");
    const netPt = (r, v) => ({ m: monthsSince(r.date, c.eDate), v, iso: r.date, firm: r.firm, t: Date.parse(r.date), w0: 1 });
    netPts = debiasTerm(apprRows.map((r) => netPt(r, r.pmNet)), eraIndex(c.pmSpl));
    oppPts = debiasTerm(apprRows.map((r) => netPt(r, r.oppNet)), eraIndex(c.oppSpl));
    // preferred-PM rides the same approval waves: margin per wave, PM minus
    // opponent. Pairing-neutral number, so it filters ALL rows, not the
    // favourability-safe apprRows – Freshwater reports approval as
    // favourability but its ppm readings stand independently
    ppmPts = as.filter((r) => r.pmPpm != null && r.oppPpm != null)
      .map((r) => ({ m: monthsSince(r.date, c.eDate), v: r.pmPpm - r.oppPpm, iso: r.date, firm: r.firm, t: Date.parse(r.date) }));
    // no past cycle rated Hanson: cycleApproval carries pmNet and oppNet only
    hanPts = [];
    // and none asked the Albanese–Hanson pair, a 2026 question
    ppmhPts = [];
  }
  /* The month cap is the term's own length, not a flat 36: 1998, 2004 and
     2010 ran 36.5-37.5 months, and the flat cap silently dropped their
     closing weeks from the drawn lines while endRes ringed the closing
     election ~1.5 months past where the line stopped. cyclePolls is keyed
     by the term, so a longer cap can never pull in a neighbouring term's
     readings - it only stopped cutting real ones off. */
  const cap = c.current ? Math.max(1, Math.round(monthsSince(LATEST_ISO, c.eDate)))
    : (ELECTIONS["e" + c.src] ? Math.round(monthsSince(ELECTIONS["e" + c.src].date, c.eDate)) : 36);
  const prim = cycleSeries(primPts, c.ePrim, cap);
  const tpp = cycleSeries(tppPts, c.eTpp, cap);
  const eOpp = ELECTIONS["e" + c.year];             // the election that STARTED the term
  // and the one that ENDED it, for the past-cycles election rings: the vote
  // cards ring both counts against each drawn term's line - the 2PP card its
  // two-party share, and the two primary cards each side's first preferences
  // (primary/oppr name the CARD, so primary is the government's figure and
  // oppr the opposition's, whoever held which office). The sitting term has
  // none - its result is uncounted.
  const eClose = c.current ? null : ELECTIONS["e" + c.src];
  const endRes = eClose && eClose["tpp_" + c.gov] != null
    ? { x: +monthsSince(eClose.date, c.eDate).toFixed(3), tpp: eClose["tpp_" + c.gov],
        primary: eClose[c.gov], oppr: eClose[c.opp] }
    : null;
  const oppr = cycleSeries(oppPrimPts, eOpp[c.opp], cap);
  /* One Nation's overlay keeps the vote-series machinery but its history has
     a hole: houses didn't report it separately before 2016, and the elections
     table records `onp: null` for 2010/2013. cycleSeries on an empty list
     degrades to zero rows, so those terms emit a null-padding grid and simply
     draw nothing when the overlay is on. */
  const onp = cycleSeries(onpPts, eOpp.onp, cap);
  const net = cycleSeries(netPts, null, cap);
  const opp = cycleSeries(oppPts, null, cap);
  const ppmm = cycleSeries(ppmPts, null, cap);
  const months = prim.months;
  // trailing months beyond a measure's range hold its last value; leading
  // nulls stay null (see cycleSeries)
  const align = (s) => months.map((m) => {
    const i = s.months.indexOf(m);
    if (i >= 0) return s.vals[i];
    return m < s.months[0] ? null : s.vals[s.vals.length - 1];
  });
  /* Same alignment for the observed flags, with one difference: `align` HOLDS
     a measure's last value across months past its range, and a held value is
     not a reading. Anything outside the measure's own months is false. */
  const alignObs = (s) => months.map((m) => {
    const i = s.months.indexOf(m);
    return i >= 0 ? s.obs[i] : false;
  });
  /* The PM's net approval LEAD over his strongest rival, as a series in
     its own right - the summary table's "PM net approval, lead" measure
     promoted to a Past-cycles line (user call 2026-10-17): per month,
     net approval less the higher of the opposition leader's and Hanson's
     net, computed ON the aligned month grids so the card's line and
     every summary cell are the same arithmetic everywhere on the page.
     Hanson joins where her sparse series read her; no past term rated
     her, so every past term's rival is its opposition leader alone. A
     held leg (a month the leader went unrated) still pairs, exactly as
     the other aligned grids hold their values. The per-wave dots beside
     the line are one wave's own pair difference and can sit off it in a
     mixed-house month - the usual dots-vs-line split, not a bug. */
  /* federal: the leader lines are the leadership model's (ldCycleLines) */
  const LC = ldCycleLines(c, months);
  const netA = LC ? LC.pm.vals : align(net), oppA = LC ? LC.opp.vals : align(opp);
  const hanA = LC ? LC.han.vals : sparseSeries(hanPts, months, cap);
  const leadGrid = months.map((m, i) => {
    const n = netA[i], o = oppA[i], h = hanA[i];
    const rival = Math.max(o != null ? o : -Infinity, h != null ? h : -Infinity);
    return n != null && rival !== -Infinity ? +(n - rival).toFixed(2) : null;
  });
  /* a lead month was polled when both legs were - where either flag is
     missing the "measured" gate fails. The pairing eras and single-pair
     name ride one pseudo point per measured month (ppmErasFor buckets
     points by month and eras splice on the union of both offices'
     handover dates, like preferred PM's), and its iso need only invert
     monthsSince - a boundary month's pairing is whoever held office on
     the month's nominal date. */
  const netO = LC ? LC.pm.obs : alignObs(net), oppO = LC ? LC.opp.obs : alignObs(opp);
  const leadObs = netO.map((b, i) => b && oppO[i]);
  const monthIso = (m) => new Date(Date.parse(c.eDate) + m * MS_MONTH * 86400000).toISOString().slice(0, 10);
  const leadPts = months.map((m, i) =>
    leadGrid[i] != null && leadObs[i] ? { m, v: leadGrid[i], iso: monthIso(m), n: 1, obs: true } : null).filter(Boolean);
  return {
    year: c.year, gov: c.gov, opp: c.opp, pm: c.pm, lead: c.lead, oppLead: c.oppLead, current: !!c.current,
    eDate: c.eDate,
    ...(c.pmSpl ? { pmSpl: c.pmSpl } : {}), ...(c.oppSpl ? { oppSpl: c.oppSpl } : {}),   // the leaders' handovers, for the polls table's leader names
    ...(endRes ? { endRes } : {}),
    months, primary: prim.vals, tpp: tpp.vals, net: netA, oppnet: oppA,
    oppr: oppr.vals,
    ppmm: LC ? LC.ppm.vals : align(ppmm),
    pmlead: leadGrid,
    // the null-padded form align() can't produce alone: with no ONP readings
    // on record (2010/13), s.months is empty and align has nothing to index
    onp: onp.months.length ? align(onp) : months.map(() => null),
    obs: { primary: prim.obs, tpp: tpp.obs, net: netO, oppnet: oppO,
           oppr: oppr.obs, onp: alignObs(onp), ppmm: LC ? LC.ppm.obs : alignObs(ppmm), pmlead: leadObs },
    han: hanA,
    // like Hanson's: this-term-only readings, sparse over the month grid
    ppmh: LC ? LC.ppmh.vals : sparseSeries(ppmhPts, months, cap),
    netEras: LC ? LC.pm.eras : eraSeries(netPts, c.pmSpl, cap), oppEras: LC ? LC.opp.eras : eraSeries(oppPts, c.oppSpl, cap),
    tppEras: c.current ? rivalEras(tppPts, c, cap) : null,
    ppmEras: LC ? LC.ppm.eras : ppmErasFor(c, ppmPts, cap),
    // pairing name for the single-line legend when the pairing never
    // changed inside the measured window (e.g. "Albanese v Dutton")
    ppmPair: LC ? LC.ppm.first : ppmPts.length ? ppmPairName(c, ppmPts[0].iso) : null,
    // the lead's own pairing splice and name, on the same union-of-splices
    // grid as preferred PM's (the pairing changes when EITHER office does)
    pmleadEras: ppmErasFor(c, leadPts, cap),
    pmleadPair: leadPts.length ? ppmPairName(c, leadPts[0].iso) : null,
  };
});

/* The sitting term's latest point is the figure the site quotes now, not the
   current month so far: early in a month that month rests on a poll or two,
   the weakness that moved the headline itself to the nowcast (§7e). The 2PP
   is the hero's own – the implied figure against the rival it names (§7b,
   §7f) – the primaries are §7e's, the leader lines the current readings
   (§4b). Every other point, and every past term's, is a whole month's; this
   is the one the page's sentence ("16 months in, …") compares. The era run
   that ends there ends on the same figure. */
{
  const cur = CYCLE_DEFS.find((c) => c.current);
  if (cur && cur.months.length) {
    const i = cur.months.length - 1, m = cur.months[i];
    const now = {
      tpp: rivalLead === "alp_on" ? (onImp ? onImp.a : null) : (synthNow ? synthNow.alp : null),
      primary: primaryNow ? primaryNow[cur.gov] : null, oppr: primaryNow ? primaryNow[cur.opp] : null,
      onp: primaryNow ? primaryNow.onp : null,
      net: leaderNow.alb_net ? leaderNow.alb_net.v : null, oppnet: leaderNow.taylor_net ? leaderNow.taylor_net.v : null,
      han: leaderNow.hanson_net ? leaderNow.hanson_net.v : null,
      /* preferred PM on the model's basis where it runs: the lead among
         those who chose, read off the shares the leadership panel's bars print */
      ppmm: LDM ? (LDM.pnow.taylor ? r1(2 * LDM.pnow.taylor.share.v - 100) : null) : ppmMarginNow ? ppmMarginNow.v : null,
      ppmh: LDM ? (LDM.pnow.hanson ? r1(2 * LDM.pnow.hanson.share.v - 100) : null) : ppmHMarginNow ? ppmHMarginNow.v : null,
      /* the figure its chart opens on - the live pools' lead over the
         stronger of the leader of the opposition and Hanson */
      pmlead: leaderNow.alb_net && leaderNow.taylor_net
        ? r1(leaderNow.alb_net.v - Math.max(leaderNow.taylor_net.v, leaderNow.hanson_net ? leaderNow.hanson_net.v : -Infinity))
        : null,
    };
    /* Era runs are bucketed poll by poll, so a reading from the last days of
       a month can land one month past the term's latest (months since the
       election round up): no run draws past it, and the last run ends on the
       same current figure as the line it belongs to. A split that trimming
       leaves with one run is no split, as eraSeries rules. */
    const endRuns = (key, v) => {
      const eras = cur[key];
      if (!eras) return;
      for (const e of eras) {
        const cut = e.months.findIndex((x) => x > m);
        if (cut >= 0) { e.months = e.months.slice(0, cut); e.vals = e.vals.slice(0, cut); if (e.obs) e.obs = e.obs.slice(0, cut); }
      }
      const kept = eras.filter((e) => e.vals.some((x) => x != null));
      const e = kept[kept.length - 1], j = e ? e.months.indexOf(m) : -1;
      if (j >= 0 && v != null) { e.vals[j] = r1(v); if (e.obs) e.obs[j] = true; }
      cur[key] = kept.length > 1 ? kept : null;
    };
    for (const [k, v] of Object.entries(now)) {
      if (v == null || !Number.isFinite(v) || !cur[k]) continue;
      cur[k][i] = r1(v);
      if (cur.obs[k]) cur.obs[k][i] = true;
    }
    endRuns("tppEras", now.tpp);
    endRuns("oppEras", now.oppnet);
    endRuns("netEras", now.net);
    endRuns("ppmEras", now.ppmm);
    endRuns("pmleadEras", now.pmlead);
  }
}
