/* latest.mjs: Other sites' averages, each pollster's latest poll, and the headline two-party vote. */
import fs from "node:fs";
import path from "node:path";
import { bonhamReplica } from "../newtracker/bonham-replica.mjs";
import { tppNowOut, tppChgOut } from "../newtracker/primary-model.mjs";
import { fieldTbcUrl } from "../newtracker/field-tbc.mjs";
import { clientLabel } from "../poll-client.mjs";
import {
  ROOT, JUR, POLLS, NO_AGG_HOUSES, reusesWaves, noAggPoll, noAggNoteFor, monthName, mx, ymOf, dayOf, r1, r2, LATEST_ISO, refNow,
  LATEST_PUB_ISO, MONTHS, fwLabel,
} from "./polls.mjs";
import {
  tppRows, impFields, tppRowsSynth, whoAt, nowcastAdj, houseEffect, synthEffect, KF, KF_NOW, kfNow, kfChgOf, agg2pp, tppLin, TPM,
} from "./averages.mjs";
import { effByKey } from "./poll-footprints.mjs";
import { buildAppr } from "./leaders.mjs";
import { DIR_BY, directionOnlyPolls } from "./direction.mjs";
import { ISS_BY } from "./issue-waves.mjs";
import { buildPpm, buildAlt, build3cp, primaryOf, RELEASE_HUB, undecidedOf, chgByKey } from "./poll-parts.mjs";
import { linksOf, HAND_SPLIT_ON, seatsOut } from "./poll-rows.mjs";

/* ---- 6b. external aggregates — the comparator lines the hero can draw ----
   Two other public 2PP aggregates cover this term, and a reader who lands on
   the front page reasonably asks "what do they say?" – so the hero can
   overlay both, each drawn from the figures its author published.
   BludgerTrack's arrives machine-ready: the dated outliers-excluded trend
   values its own page draws as the trend line and prints as its headline
   2PP (ALP2out, fixed from ALP2in 2026-10-02,
   .matilda/bt-line-accuracy-2026-10.md), mirrored to
   data/bludgertrack-2pp.json by .build/extract-bludgertrack.mjs. Kevin
   Bonham publishes only his CURRENT figures, in his blog's sidebar, but every
   page of the blog carries them, so the archive's captures of the whole site
   recover his record (.build/bonham-wayback-backfill.mjs) and the sidebar
   scraper grows it forward (.build/extract-bonham-sidebar.mjs), both into
   data/bonham-2pp.json.
   Until 2026-10-05 his Coalition line was instead a rebuild of his method
   over our polls (.build/newtracker/bonham-replica.mjs), sampled on the 15th
   of each month. Against 104 of his published figures it ran a mean 0.44
   high and swung harder than he did, so the chart showed him half a point
   kinder to Labor than BludgerTrack, where his own figures sit level with
   it, and zig-zagged from February to May 2026
   (.matilda/outside-estimates-review-2026-10-05.md). The rebuild stays as a
   check: .build/check-bonham-replica.mjs, and the line gen-data logs below
   when run on its own.
   Both are ALP's share of a two-party contest, exactly the lines the hero
   itself draws; the view adds the credit
   and the links. */
const readDataJson = (name) => {
  if (JUR) return null;   // federal side data – absent for another jurisdiction
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, "data", name), "utf8")); }
  catch { return null; }
};
const BTRACK = readDataJson("bludgertrack-2pp.json");
const KBONHAM = readDataJson("bonham-2pp.json");
const xOfIso = (iso) => mx(ymOf(iso)) + (dayOf(iso) - 15) / 365;   // the individualPolls day convention
/* BludgerTrack arrives as the same ~weekly-keyed trend lattice his own page
   draws (ALP2out since 2026-10-02 — before that the extractor mirrored
   ALP2in, his per-release dot series, which rendered as jitter, user
   2026-10-02: "way too bumpy"). The month-anchor lattice it is sampled to
   below tracks the genuine smooth trend within 0.03/0.17pts (mean/max over
   the term); sampling kept for lattice-consistency with every other line
   here — linear interpolation to each mid-month anchor, plus one live tail
   vertex. 2out back-casts (old values drift as polls land), so the mirror
   refreshes on schedule via pollbludger-updater.sh. */
const btMidMonth = (ym) => {
  const t = Date.parse(ym + "-15T00:00:00Z");
  let prev = null, next = null;
  for (const [iso, alp] of BTRACK.series) {
    const at = Date.parse(iso + "T00:00:00Z");
    if (at <= t) prev = [at, alp]; else if (!next) { next = [at, alp]; break; }
  }
  if (!prev || !next) return null;                 // never extrapolate
  if (next[0] === t) return next[1];
  const w = (t - prev[0]) / (next[0] - prev[0]);
  return prev[1] + w * (next[1] - prev[1]);
};
/* Bonham's figures are a daily index he updates every few days, so the
   figure on show on any day is his latest stamp. His lines are drawn as ours
   is: each complete calendar month's average of the figure on show each
   day, at mid-month. A one-day reading per month aliased his three-to-
   four-week poll cycle into a zig-zag (eight changes of direction in ten
   months; six for monthly averages, his own rhythm). Each line starts at
   his first figure (the aggregate's launch, the shadow's introduction) and
   ends on his current one, the figure the hero's key quotes, drawn no later
   than the newest poll's fieldwork end. A month
   counts as complete once the data (the newest poll's release or his
   newest stamp) has reached its last day: data dates, never the wall
   clock, as everywhere else here. */
const KB_ASOF = [LATEST_PUB_ISO, KBONHAM?.series?.at(-1)?.[0], KBONHAM?.shadow?.at(-1)?.[0]]
  .filter(Boolean).sort().at(-1);
function publishedMonthly(rows) {
  const DAY = 86400000;
  const sums = new Map();                          // ym -> [sum, days]
  let k = 0, cur = null;
  for (let t = Date.parse(rows[0][0] + "T00:00:00Z"), end = Date.parse(KB_ASOF + "T00:00:00Z"); t <= end; t += DAY) {
    const iso = new Date(t).toISOString().slice(0, 10);
    while (k < rows.length && rows[k][0] <= iso) cur = rows[k++][1];
    const s = sums.get(ymOf(iso)) || [0, 0];
    s[0] += cur; s[1] += 1;
    sums.set(ymOf(iso), s);
  }
  const pts = [{ x: xOfIso(rows[0][0]), y: rows[0][1] }];
  for (const [ym, [sum, n]] of sums) {
    const [y, m] = ym.split("-").map(Number);
    if (n < new Date(Date.UTC(y, m, 0)).getUTCDate()) continue;   // the first month, or one still running
    pts.push({ x: mx(ym), y: r2(sum / n) });
  }
  /* his current figure is dated by the day he posted it, which can run past every poll in it: the
     line ends on the newest poll's fieldwork end (the instant our own line is read at) when his stamp
     is later, so the three 2PP lines run on one clock. The date is ours, not one he publishes. */
  const [lastIso, lastAlp] = rows[rows.length - 1];
  const tx = xOfIso(lastIso > LATEST_ISO ? LATEST_ISO : lastIso);
  while (pts.length > 1 && pts[pts.length - 1].x > tx) pts.pop();
  if (tx > pts[pts.length - 1].x + 0.002) pts.push({ x: tx, y: lastAlp });
  return pts;
}
export const extAgg = {
  bt: BTRACK && BTRACK.series?.length
    ? {
        points: (() => {
          const pts = MONTHS.map((ym) => {
            const y = btMidMonth(ym);
            return y == null ? null : { x: mx(ym), y };
          }).filter(Boolean);
          const [iso, alp] = BTRACK.series[BTRACK.series.length - 1];
          const tx = xOfIso(iso);
          if (!pts.length || tx > pts[pts.length - 1].x + 0.002) pts.push({ x: tx, y: alp });
          return pts;
        })(),
        feed: "www.pollbludger.net/fed2028/bludgertrack",
      }
    : null,
  bonham: KBONHAM && KBONHAM.series?.length
    ? {
        line: publishedMonthly(KBONHAM.series),
        /* his One Nation shadow-2PP: primary-derived off his own
           2025-preference estimates and pooled as the latest ten polls
           (≤2 a house), so no comparability claim with our frozen-flow
           implied line; the hero draws it only on the Labor v One Nation
           contest */
        shadow: KBONHAM.shadow?.length ? publishedMonthly(KBONHAM.shadow) : null,
        /* ?m=0 pins Blogspot's desktop template so the link opens his
           sidebar (where the figure lives) even on a phone */
        site: "kevinbonham.blogspot.com/?m=0",
      }
    : null,
};
/* the rebuild of his method, kept as a check on his figures: its reading
   on the day of his newest stamp, beside the stamp */
if (KBONHAM?.series?.length) {
  const [kbIso, kbAlp] = KBONHAM.series[KBONHAM.series.length - 1];
  const reb = bonhamReplica(POLLS, kbIso).daily.at(-1);
  console.log("bonham: as published", kbAlp, "on", kbIso, "| his method rebuilt over our polls", reb ? reb.sm : null,
    "|", KBONHAM.series.length, "stamps,", KBONHAM.shadow?.length || 0, "shadow change points");
}

/* ---- 7. latest polls – the most recent reading from each ACTIVE house ----
   This was a flat three-week window, which is a rule about weekly houses. It
   silently dropped every monthly one, so it became adaptive: half again the
   house's OWN median interval. That fixed the monthly houses and granted the
   irregular ones unbounded courtesy - Spectre Strategy polled every three to
   five months and so earned a seven-MONTH stay on a table headed "the most
   recent poll from each active pollster".

   Now a flat seven weeks. Every regularly publishing house polls inside six
   (the slowest observed non-hiatus gap was DemosAU, 53 days), so the window
   covers one missed wave for any of them and drops a house that has actually
   stopped, whatever its history says. Silence is measured against the dataset
   clock - LATEST_ISO, not the wall clock - so a universal pause (everyone
   stops over Christmas) doesn't count against any house. The projections
   panel answers a different question with a different rule: a house's slot
   there holds, overdue, until its release is recorded, so only a hand-
   declared stop (pollsterRules.stopped) takes one off it. */
const LATEST_WINDOW_DAYS = 49;
const canon = (n) => n.replace(/\s*\(.*?\)\s*/g, "").replace(/\s*\/\s*Accent.*$/i, "").trim();
const latestMs = Date.parse(LATEST_ISO);
/* a NO_AGG release never takes the "latest" seat: the seat answers "each
   house's newest current reading", and a ten-week pooled average (or an SMS
   one-off) is not one. canon() otherwise lets a quarterly pool steal its
   parent house's seat whenever its window END is the freshest date in the
   house — Newspoll's 18 Sep quarter sat over its 17 Sep wave — while the
   projection's fallback put the parent back as a SECOND row, so the table
   carried the house twice. Their waves display in the archive instead.
   One exception (user call 2026-10-12): a house's MRP takes a row of its
   OWN, beside the house's regular poll rather than in its seat. A model
   taken to reuse the house's waves (reusesWaves) is outside the aggregates,
   but it is a new release with a new seat projection, and the masthead
   names it when it is the newest; a pooled re-cut of waves already in the
   table is neither. Its row carries the outside-the-aggregates note. */
const isMrp = (p) => /\(MRP\)$/.test(p.pollster || "");
const recent = POLLS.filter((p) => (!noAggPoll(p) || (isMrp(p) && reusesWaves(p) && p.noAgg == null && !NO_AGG_HOUSES.has(p.pollster)))
  && (latestMs - Date.parse(p.date)) / 86400000 <= LATEST_WINDOW_DAYS);
const perHouse = new Map();
for (const p of recent.sort((a, b) => a.date.localeCompare(b.date))) perHouse.set(isMrp(p) ? p.pollster : canon(p.pollster), p);
export const pollsterTable = [...perHouse.values()].map((p) => {
  const m = Number(p.date.slice(5, 7)), day = dayOf(p.date);
  return {
    pollster: p.pollster, client: clientLabel(p.client), ...(p.publisher ? { outlet: p.publisher } : {}),
    field: fwLabel(p.dateStart, p.date), released: p.date, releasedLabel: `${day} ${monthName(m)}`,
    ...(p.sampleNotStated ? { sampleNotStated: true } : {}),
    // fieldwork not yet published: the views say TBC (see individualPolls)
    ...(p.fieldworkPending ? { fieldPending: true, fieldUrl: fieldTbcUrl(p.pollster) } : {}),
    /* When the poll was PUBLISHED, where the cited source says so. `released`
       above is the last day of fieldwork, which is not the same thing and is
       what the "Published" column had been showing for want of anything else.
       `pubSort` is what that column sorts on, so the ordering means the same
       thing the heading does. */
    ...(p.published ? {
      published: p.published,
      publishedLabel: `${dayOf(p.published)} ${monthName(Number(p.published.slice(5, 7)))}`,
    } : {}),
    pubSort: p.published || p.date,
    sample: p.sample ?? null,
    ...(p.sampleEff != null ? { sampleEff: p.sampleEff } : {}),
    ...(undecidedOf(p) ? { undecided: undecidedOf(p).v, undecidedBasis: undecidedOf(p).basis } : {}),
    // vote-firmness pair/triple, same as the archive emitter
    ...(p.firmness && p.firmness.all ? { firmAll: p.firmness.all } : {}),
    ...(p.undecidedLeaner != null ? { undecidedLeaner: p.undecidedLeaner } : {}),
    ...(p.tpp_undecided ? { tppUndecided: p.tpp_undecided } : {}),
    ...(p.tpp_flows != null ? { tppFlows: p.tpp_flows } : {}),
    // voting consideration, same as the archive emitter above
    ...(p.consideration ? { cons: p.consideration, consBasis: p.consBasis,
      ...(p.considerationLoose ? { consLoose: p.considerationLoose } : {}),
      ...(p.considerationNot ? { consNot: p.considerationNot } : {}),
      ...(p.considerationNever ? { consNever: p.considerationNever } : {}) } : {}),
    // RedBridge/Accent's cohort forced-choice figures, same as the archive
    // emitter above (Latest-detail opens read this row set)
    ...(p.tpp_split_on && p.tpp_split_on.lnp != null
      ? { splitCoal: p.tpp_split_on.lnp, ...(HAND_SPLIT_ON.has(p.date) ? { splitCoalEst: true } : {}) }
      : {}),
    ...(p.tpp_split && p.tpp_split.onp != null ? { splitOnp: p.tpp_split.onp } : {}),
    ...(p.tpp_split && p.tpp_split.grn != null ? { splitGrn: p.tpp_split.grn } : {}),
    ...(p.tpp_split_on && p.tpp_split_on.grn != null ? { splitGrnOn: p.tpp_split_on.grn } : {}),
    ...(p.tpp_split && p.tpp_split.oth != null ? { splitOth: p.tpp_split.oth } : {}),
    ...(p.tpp_split_on && p.tpp_split_on.oth != null ? { splitOthOn: p.tpp_split_on.oth } : {}),
    // this poll's own primaries implied at the fixed 2025 flows (same
    // impShow display rule as the archive emitter above) – the implied
    // line's default basis
    ...impFields(p),
    // this poll's pull on the standing aggregates (leave-one-out, §3b) –
    // absent where the wave sits in none of the three series
    ...(effByKey.has(p.date + "|" + p.pollster) ? { eff: effByKey.get(p.date + "|" + p.pollster) } : {}),
    // same no-aggregate flag as the archive emitter (see NO_AGG_HOUSES), so a
    // no-agg wave that ever lands in the Latest window carries the note too
    ...(noAggPoll(p) ? { noAgg: true, noAggWhy: noAggNoteFor(p) } : {}),
    alp2pp: p.tpp_alp ?? null, lnp2pp: p.tpp_lnp ?? null,
    p: primaryOf(p), ...buildAlt(p.date, p.pollster), ...build3cp(p), ...buildPpm(p.date, p.pollster),
    // the pooled shares, where they differ from the printed ones (poolPrim):
    // pv-agg's in-browser recompute must read exactly what the server pooled
    ...(p.pubPrim ? { pp: { alp: p.alp, lnp: p.lnp, grn: p.grn, onp: p.onp, oth: (p.ind == null && p.oth == null) ? null : (p.ind ?? 0) + (p.oth ?? 0) } } : {}),
    appr: buildAppr(p.date, p.pollster), chg: chgByKey[p.date + "|" + p.pollster],
    ...(JUR ? { who: whoAt(p.date) } : {}),
    ...(p.url ? { url: p.url } : {}),
    // the pollster's own release page when `url` cites something else (same
    // rule as the archive emitter above — RedBridge/Accent AFR citations,
    // Capital Brief-commissioned DemosAU waves)
    ...(p.releaseUrl ? { releaseUrl: p.releaseUrl } : {}),
    // plus the rolling collection page where pollsterRules ships a releaseHub,
    // so both addresses ride under the one pointer (archive emitter above)
    ...(p.releaseUrl && RELEASE_HUB.has(p.pollster) ? { releaseHub: RELEASE_HUB.get(p.pollster) } : {}),
    // APC methodology statement link (YouGov/Newspoll only)
    ...(p.methodUrl ? { methodUrl: p.methodUrl } : {}),
    // the same named links as the archive emitter (§6a)
    links: linksOf(p),
    ...(DIR_BY.has(p.date + "|" + p.pollster) ? { dir: DIR_BY.get(p.date + "|" + p.pollster) } : {}),
    ...(ISS_BY.has(p.date + "|" + p.pollster) ? { iss: ISS_BY.get(p.date + "|" + p.pollster) } : {}),
    // a modelled chamber travels with the poll here too, not only into the
    // archive – a projection published this week belongs in Latest polls
    ...(p.seats ? { seats: seatsOut(p.seats) } : {}),
  };
}).sort((a, b) => b.released.localeCompare(a.released));

/* Leadership's Latest card may come from a report that measured no VI. It
   replaces only that measure's row; primaries and 2PP keep the latest vote
   release rather than showing a dash-only card against a newer date. */
const hasLeadReading = (p) => ["albNet", "taylorNet", "hansonNet"].some((k) => p.appr?.[k] != null) || !!p.ppm || !!p.ppmSets;
const latestAuxLead = new Map();
for (const p of directionOnlyPolls) {
  if (!hasLeadReading(p) || (latestMs - Date.parse(p.released)) / 86400000 > LATEST_WINDOW_DAYS) continue;
  const house = canon(p.pollster), prev = latestAuxLead.get(house);
  if (!prev || prev.released < p.released) latestAuxLead.set(house, p);
}
for (const p of pollsterTable) {
  const q = latestAuxLead.get(canon(p.pollster));
  if (!q || q.released < p.released) continue;
  const date = new Date(q.released + "T00:00:00Z"), day = date.getUTCDate();
  p.leadershipLatest = {
    pollster: q.pollster, client: q.client, ...(q.outlet ? { outlet: q.outlet } : {}), field: q.field, released: q.released,
    releasedLabel: `${day} ${monthName(date.getUTCMonth() + 1)}`,
    published: q.published, pubSort: q.published || q.released,
    ...(q.published ? { publishedLabel: `${dayOf(q.published)} ${monthName(Number(q.published.slice(5, 7)))}` } : {}),
    sample: q.sample ?? null, p: {}, appr: q.appr,
    ...(q.ppm ? { ppm: q.ppm } : {}), ...(q.ppmSets ? { ppmSets: q.ppmSets } : {}),
    ...(q.dir ? { dir: q.dir } : {}), ...(q.url ? { url: q.url } : {}),
    ...(q.methodUrl ? { methodUrl: q.methodUrl } : {}), links: q.links || [], chg: null,
  };
}

/* ---- 7b. headline 2PP – trailing 21d, 7d half-life, debiased ----------- */
export const headlineTpp = (ref) => {
  const r = nowcastAdj(tppRows, houseEffect, ref);
  return r ? { alp: r.v, n: r.n, se: r.se, nEff: r.nEff, ci95: r.ci95 } : null;
};
/* federal (§2t): the model's, with its interval and its own change test */
export const tpmNow = (m, n) => m && tppNowOut(m, n);
export const tpmChg = (m) => (m ? tppChgOut(m) : {});
export const hlNow = (KF ? kfNow(KF_NOW.tpp) : TPM && TPM.pub ? tpmNow(TPM.pub, TPM.pub.n) : headlineTpp(refNow)) || { alp: agg2pp[agg2pp.length - 1].alp, n: 0 };
export const hl1mo = KF ? (KF_NOW.tpp && KF_NOW.tpp.change ? { alp: r1(KF_NOW.tpp.change.prev) } : null) : TPM && TPM.pub ? { alp: r1(TPM.pub.prev.v) } : headlineTpp(refNow - 30 * 86400000);

/* The synthetic series' nowcast, on the identical window/half-life/house-
   effect machinery as the headline. Kept next to it in the payload so the
   comparison the diagnostic makes (published vs flow-table-implied) is two
   numbers estimated the same way at the same instant – the only thing that
   differs is WHAT the rows measure. No fallback synthesis: if the window is
   empty the diagnostic has nothing to say this week. */
const synthHeadline = (ref) => {
  const r = nowcastAdj(tppRowsSynth, synthEffect, ref);
  return r ? { alp: r.v, n: r.n, se: r.se, nEff: r.nEff, ci95: r.ci95 } : null;
};
export const synthNow = KF ? kfNow(KF_NOW.imp) : TPM ? tpmNow(TPM.imp, tppLin.n) : synthHeadline(refNow);
export const synth1mo = KF ? (KF_NOW.imp && KF_NOW.imp.change ? { alp: r1(KF_NOW.imp.change.prev) } : null) : TPM ? { alp: r1(TPM.imp.prev.v) } : synthHeadline(refNow - 30 * 86400000);
/* The implied headline's month-on-month significance, on the same RSS rule
   the published headline uses (two independent 21d windows). Emitted beside
   synthLatest so the hero's "within the margin" caveat reads the implied
   basis it displays. */
export const synthChg = KF ? kfChgOf(KF_NOW.imp) : TPM ? tpmChg(TPM.imp) : (synthNow && synth1mo && synthNow.se != null && synth1mo.se != null)
  ? (() => {
      const seChg = Math.sqrt(synthNow.se ** 2 + synth1mo.se ** 2);
      return { changeSe: r1(seChg), changeCi95: r1(1.96 * seChg), changeSig: Math.abs(synthNow.alp - synth1mo.alp) > 1.96 * seChg };
    })()
  : {};
