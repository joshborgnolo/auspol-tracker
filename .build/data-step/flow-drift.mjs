/* flow-drift.mjs: How pollsters' own two-party figures drift from fixed preference flows, and what voters say
   when forced to choose. */
import fs from "node:fs";
import path from "node:path";
import {
  FLOW as FLOW_FED, FLOW_HISTORY, FLOW_HISTORY_SENATE, FLOW_HISTORY_SENATE_ON, FLOW_HISTORY_SENATE_CON, FLOW_HISTORY_NSW_LC,
  FLOW_HISTORY_NSW_LC_ON, FLOW_HISTORY_NSW_LC_CON,
} from "../newtracker/flows.mjs";
import { ROOT, D, JUR, FLOW_TABLE, noAggPoll, ALT_BY, mx, dx, ymOf, r1, r2, ELECTION, refNow, MONTHS, fwLabel, fmidIso } from "./polls.mjs";
import {
  rowN, midMs, ddays, tppRows, impOk, impliedOn, tppRowsSynth, nowcastAdj, monthWithSe, POLL_BY_KEY, altAON, altLON, TPM,
} from "./averages.mjs";
import { prefFlowsOut } from "./group-tables.mjs";
import { HAND_SPLIT_ON } from "./poll-rows.mjs";

/* ---- 7c. flow-drift residual tracker -------------------------------------
   How far published 2PPs are running from what the SAME polls' primaries
   would imply under the flow table (flows.mjs). Both row sets already exist
   keyed date|pollster, so the residual is a join, not a new estimator. A
   house's residual carries a fixed method offset (its allocation basis;
   Essential's undecided-inclusive pair was already rebased inside share2pp,
   so what remains is its own convention), so drift is identified only from
   CHANGE WITHIN a house: subtract the firm's own election-anchored
   baseline, then pool the anomalies across houses through the standing
   monthly/nowcast machinery with NULL house effects – the firm baselines
   ARE the debias. If the table's flows still held and methods were stable
   the series sits at zero; movement reads as industry-wide drift. It is a
   diagnostic and adjusts no other figure on the page, and only houses that
   publish a 2PP can appear: a wave that prints none (much of Newspoll's
   and Resolve's output) carries no residual either way. Each residual row
   carries the published pair's OWN sampling variance (pq from the rebased
   share) as its floor term – a share scale does not transfer to a
   difference series, whose mean can sit at zero and leave p(1−p) negative
   if it were measured off the anomaly mean. */
const FLOW_BASE_DAYS = 180;   // baseline anchor window after the election
const FLOW_BASE_MIN = 3;      // min residuals to locate a house's baseline
/* The published pair's own percent of preferences flowing to Labor,
   recovered per wave from the primary votes the wave also filed:
   (published ALP share − ALP primary) over the non-major share. The
   published side is the house's allocation as filed (respondent-allocated
   basis – share2pp has already rebased undecided-inclusive pairs to 100
   before this point, so no rebase is needed here either). Carried into the
   drift chart's hover tips so a reader can see WHERE preferences went, not
   only that the pair wandered (user request 2026-10-05); the same helper
   serves the ALP-v-ON pairing with onp as the other primary. */
const flowToAlp = (pairA, own, other) => {
  const prefs = 100 - own - other;
  return prefs > 0.5 ? ((pairA - own) / prefs) * 100 : null;
};
const driftSynthByKey = new Map(tppRowsSynth.map((r) => [r.key, r.x]));
const driftResid = [];
for (const r of tppRows) {
  const imp = driftSynthByKey.get(r.key);
  if (imp == null) continue;
  const p = POLL_BY_KEY.get(r.key);
  const fl = p && p.alp != null && p.lnp != null ? flowToAlp(r.x, p.alp, p.lnp) : null;
  driftResid.push({ ...r, pq: (r.x / 100) * (1 - r.x / 100) * 1e4, x: r.x - imp, fl });
}
const driftByFirm = new Map();
for (const r of driftResid) {
  if (!driftByFirm.has(r.firm)) driftByFirm.set(r.firm, []);
  driftByFirm.get(r.firm).push(r);
}
/* A firm's method offset is read at the election – the one moment the
   electorate's actual flows are known. A house whose coverage starts late
   (Fox & Hedgehog began Jan 2026) has no window to read, so it anchors on
   its own first waves and its series can only speak about drift SINCE it
   started; meta.baseFrom says which anchor each firm got. */
const FLOW_BASE_FROM = {};
{
  const elecMs = new Date(ELECTION.date).getTime();
  for (const [firm, rows] of driftByFirm) {
    rows.sort((a, b) => a.mid - b.mid);
    const win = rows.filter((r) => ddays(r.mid, elecMs) >= 0 && ddays(r.mid, elecMs) <= FLOW_BASE_DAYS);
    const anchored = win.length >= FLOW_BASE_MIN;
    const src = anchored ? win : rows.slice(0, FLOW_BASE_MIN);
    if (src.length < FLOW_BASE_MIN) continue;
    FLOW_BASE_FROM[firm] = {
      base: src.reduce((s, r) => s + r.n * r.x, 0) / src.reduce((s, r) => s + r.n, 0),
      from: anchored ? ELECTION.date : src[src.length - 1].key.split("|")[0],
    };
  }
}
const driftAnom = driftResid
  .filter((r) => FLOW_BASE_FROM[r.firm])
  .map((r) => ({ ym: r.ym, mid: r.mid, x: r.x - FLOW_BASE_FROM[r.firm].base, n: r.n, pq: r.pq, firm: r.firm, key: r.key,
                 fl: r.fl ?? null }));
/* The per-house implied-flow fit is deleted (2026-09-19). It asked whether
   each house's allocation could be recovered from its own published 2PP and
   primary swings, and the numbers answered no: the ridge's own standard
   errors ran +/-4 to +/-9.5 on shares whose whole range of interest is
   perhaps fifteen points, and tested against the election row exactly two of
   fifteen fitted cells cleared 1.96*se -- both Roy Morgan's. On the
   Labor-v-One-Nation pairing not one of six cleared it. The flows are not
   derivable at this signal-to-noise, so the table that presented them as if
   they were is gone, and so is the machinery behind it.

   The drift diagnostic this section still emits is untouched, and is the part
   that always worked: it measures each house's published-minus-implied gap
   against that house's OWN baseline, which needs no per-bucket split and
   carries no such error. What is gone is only the attempt to say which bucket
   a house's gap came from. Recoverable from git if enough houses ever publish
   enough waves to make the fit identifiable.
 */
const driftMonths = MONTHS.map((ym) => {
  const r = monthWithSe(driftAnom, null, ym);
  return r && { ym, x: mx(ym), v: r1(r.v), ci95: r1(1.96 * r.se), k: r.n };
}).filter(Boolean);
const driftNow = nowcastAdj(driftAnom, null, refNow);
export const flowDrift = {
  months: driftMonths,
  now: driftNow && { v: driftNow.v, ci95: driftNow.ci95, n: driftNow.n, nEff: driftNow.nEff },
  /* per-house anomaly series for the faint background lines – same ragged
     {ym, v} shape houseLean carries, plain n-weighted monthly means;
     fl is the same n-weighted mean of the respondent flow to Labor over the
     waves that carry one */
  houses: Object.fromEntries(Object.keys(FLOW_BASE_FROM).sort().map((f) => [f,
    MONTHS.map((ym) => {
      const rs = driftAnom.filter((r) => r.firm === f && r.ym === ym);
      if (!rs.length) return null;
      const w = rs.reduce((s, r) => s + r.n, 0);
      const fs = rs.filter((r) => r.fl != null), fw = fs.reduce((s, r) => s + r.n, 0);
      return { ym, v: r1(rs.reduce((s, r) => s + r.n * r.x, 0) / w),
               ...(fs.length ? { fl: r1(fs.reduce((s, r) => s + r.n * r.fl, 0) / fw) } : {}) };
    }).filter(Boolean),
  ])),
  meta: {
    table: FLOW_TABLE,
    baseDays: FLOW_BASE_DAYS,
    anchor: ELECTION.date,
    baseFrom: Object.fromEntries(Object.entries(FLOW_BASE_FROM).map(([f, b]) => [f, b.from])),
    houses: Object.keys(FLOW_BASE_FROM).sort(),
  },
  /* one dot per published wave, so the drift chart's poll cloud can report a
     wave's own gap on hover like every other chart's – the anomaly the
     houses' lines average, in the scatter shape the other poll clouds carry.
     Display-only: the estimator inputs are driftAnom above. */
  polls: driftAnom.map((r) => {
    const p = POLL_BY_KEY.get(r.key);
    return p && { x: dx(p.date), v: r1(r.x), pollster: r.firm,
                  dateLabel: fwLabel(p.dateStart, p.date), released: p.date,
                  sample: p.sample ?? null,
                  ...(r.fl != null ? { fl: r1(r.fl) } : {}) };
  }).filter(Boolean).sort((a, b) => a.x - b.x || a.pollster.localeCompare(b.pollster)),
};

/* ---- 7d. flow-drift, Labor-vs-One-Nation pairing --------------------------
   The §7c diagnostic re-run on the ALP-v-ON head-to-head totals instead of
   the classic 2PP. Same estimator end to end — published-vs-implied
   residuals rebased to each house's own baseline, pooled with NULL house
   effects — with two differences forced by the data:

   1. The published total is an altTpp row (alpVsOnp_alp, already an ALP
      share of the pairing), joined date|firm to the poll row for its
      primaries. The implied side reads those primaries through a frozen
      flow table for THIS pairing:
          implied = alp + lnp·f_lnp + grn·f_grn + (ind+oth)·f_oth
      — and no election count of an ALP-v-ON pairing exists, so the frozen
      table cannot be election-anchored like §7c's. It is BUILT: the 2025
      Senate ballots' ranking of Labor against One Nation, read through the
      lower-house counts of that pairing, each set beside the Senate ballots
      of the same places (Hunter 2025, SA 2026, Secret Harbour 2026,
      Queensland 2017/2020). Cells and provenance live with FP_ON in
      flows.mjs: 27 / 91 / 55 to Labor, ± 4 / 2.5 / 4 (Coalition cell
      revised 2026-11-03 from 30 ± 3; 2026-10-11 from 31.5 / 89 / 53,
      ± 2.5 / 3 / 3; the Coalition cell came down from 72% to One Nation on
      2026-09-11).
      This is the
      table the page QUOTES the pairing on (§7f), and it was chosen over
      RedBridge/Accent's respondent-allocated splits (tpp_split_on — the
      only published per-cohort allocation of the pairing, kept below as
      the panel's measured RedBridge row) because revealed ballots beat a
      stated allocation with no count to anchor, and respondents answer
      without the how-to-vote card that close to half of Coalition voters
      copy; the
      published head-to-heads themselves stay the corroboration this panel
      monitors. meta.anchor says null and the copy says so. (The drift
      series is baseline-subtracted per house anyway, so a level offset in
      the table costs nothing; only a table whose cohort mixes drift from
      the industry's would.)

   2. No house's residual can be read at the election (no pairing totals
      are published this soon after it in-sample either — the earliest
      ALP-v-ON row is eight months in), so every firm anchors on its own
      first FLOW_ON_BASE_MIN residuals and meta.baseFrom records which date
      each series can speak from. */
/* Constants for the block above: the frozen table (FP_ON, FP_ON_BAND) lives
   in flows.mjs and impliedOn() is hoisted to §0 beside impOk – the implied-basis
   chart series (§1d) and the per-wave alpOnImp dots are parked in front of
   this section – and its eligibility rule IS impOk (identical predicate),
   so fullPrimOn stays impOk. With no published ALP-v-ON totals at all the
   block collapses to empty payload cells and flowDriftOn is emitted null. */
const FLOW_ON_BASE_MIN = 3;
const driftOnResid = [];
for (const [key, v] of ALT_BY.entries()) {
  if (v.ao == null) continue;
  const p = POLL_BY_KEY.get(key);
  if (!p || noAggPoll(p) || !impOk(p)) continue;
  const x = v.ao;                          // published ALP share of the pairing (0-100)
  driftOnResid.push({ ym: ymOf(p.date), mid: midMs(p), n: rowN(p), firm: key.split("|")[1], key,
                      pq: (x / 100) * (1 - x / 100) * 1e4, x: x - impliedOn(p),
                      fl: flowToAlp(x, p.alp, p.onp) });
}
const driftOnByFirm = new Map();
for (const r of driftOnResid) {
  if (!driftOnByFirm.has(r.firm)) driftOnByFirm.set(r.firm, []);
  driftOnByFirm.get(r.firm).push(r);
}
const FLOW_ON_BASE_FROM = {};
for (const [firm, rows] of driftOnByFirm) {
  rows.sort((a, b) => a.mid - b.mid);
  const src = rows.slice(0, FLOW_ON_BASE_MIN);
  if (src.length < FLOW_ON_BASE_MIN) continue;
  FLOW_ON_BASE_FROM[firm] = {
    base: src.reduce((s, r) => s + r.n * r.x, 0) / src.reduce((s, r) => s + r.n, 0),
    from: src[src.length - 1].key.split("|")[0],
  };
}
const driftOnAnom = driftOnResid
  .filter((r) => FLOW_ON_BASE_FROM[r.firm])
  .map((r) => ({ ym: r.ym, mid: r.mid, x: r.x - FLOW_ON_BASE_FROM[r.firm].base, n: r.n, pq: r.pq, firm: r.firm, key: r.key,
                 fl: r.fl ?? null }));
const driftOnMonths = MONTHS.map((ym) => {
  const r = monthWithSe(driftOnAnom, null, ym);
  return r && { ym, x: mx(ym), v: r1(r.v), ci95: r1(1.96 * r.se), k: r.n };
}).filter(Boolean);
const driftOnNow = nowcastAdj(driftOnAnom, null, refNow);
export const flowDriftOn = driftOnAnom.length ? {
  months: driftOnMonths,
  now: driftOnNow && { v: driftOnNow.v, ci95: driftOnNow.ci95, n: driftOnNow.n, nEff: driftOnNow.nEff },
  /* per-house anomaly series for the faint background lines — same ragged
     {ym, v} shape §7c's houses carry; fl is the n-weighted mean respondent
     flow to Labor over the waves that carry one */
  houses: Object.fromEntries(Object.keys(FLOW_ON_BASE_FROM).sort().map((f) => [f,
    MONTHS.map((ym) => {
      const rs = driftOnAnom.filter((r) => r.firm === f && r.ym === ym);
      if (!rs.length) return null;
      const w = rs.reduce((s, r) => s + r.n, 0);
      const fs = rs.filter((r) => r.fl != null), fw = fs.reduce((s, r) => s + r.n, 0);
      return { ym, v: r1(rs.reduce((s, r) => s + r.n * r.x, 0) / w),
               ...(fs.length ? { fl: r1(fs.reduce((s, r) => s + r.n * r.fl, 0) / fw) } : {}) };
    }).filter(Boolean),
  ])),
  meta: {
    /* anchor null: no count of this pairing exists, so there is no election
       date for the copy to measure a baseline from. */
    anchor: null,
    baseFrom: Object.fromEntries(Object.entries(FLOW_ON_BASE_FROM).map(([f, b]) => [f, b.from])),
    houses: Object.keys(FLOW_ON_BASE_FROM).sort(),
  },
  // display-only per-wave dots, §7c-parity: the anomaly behind each hover
  polls: driftOnAnom.map((r) => {
    const p = POLL_BY_KEY.get(r.key);
    return p && { x: dx(p.date), v: r1(r.x), pollster: r.firm,
                  dateLabel: fwLabel(p.dateStart, p.date), released: p.date,
                  sample: p.sample ?? null,
                  ...(r.fl != null ? { fl: r1(r.fl) } : {}) };
  }).filter(Boolean).sort((a, b) => a.x - b.x || a.pollster.localeCompare(b.pollster)),
} : null;

/* ---- 7db. "forced to choose" respondent splits, as lines ------------------
   The data under what was /preference-flows/' #forced section until
   2026-10-10, moved into the All-polls flow-drift section: RedBridge/Accent
   is the one house printing a respondent-allocated two-party BY FIRST
   PREFERENCE every month — tpp_split_on (the Labor-v-One Nation choice, by
   Coalition/Greens/other voters) and tpp_split (the Labor-v-Coalition
   choice, by Greens/One Nation/other voters). The panel draws two pairs of
   lines from them: what Coalition voters pick when pushed to Labor-or-ON
   (coal) and what One Nation voters pick when pushed to Labor-or-Coalition
   (on). a is the named cohort's share to Labor, b its complement to the
   rival. Jun 2026's coal row is the hand-derived 36/64 documented in
   polls.schema.json's tpp_split_on note. Passthrough display data, noAgg
   rows included: nothing here feeds an estimator. */
export const flowForced = (() => {
  const rows = D.polls.filter((p) => p.pollster === "RedBridge/Accent" && (p.tpp_split || p.tpp_split_on))
                    .sort((a, b) => (a.date < b.date ? -1 : 1));
  if (!rows.length) return null;
  /* ym rides the FIELDWORK window (dateStart), matching the wave label
     convention the section ships with (a late-month wave filed at the next
     month's start still reads as its fieldwork month – Sep 2026's is
     date 2026-10-02 fw 2026-09-28 → "2026-09"). Each wave carries every
     cohort's Labor share on the one date, so the two charts group by
     QUESTION (Labor v One Nation / Labor v the Coalition) with one line
     per cohort, rather than by voter cohort as before. */
  const wave = (p) => {
    const mid = fmidIso(p.dateStart || p.date, p.date), y = +mid.slice(0, 4), mo = +mid.slice(5, 7), dy = +mid.slice(8);
    const dim = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    return { date: p.date, ym: ymOf(p.dateStart || p.date),
             xm: Math.round((y * 12 + mo - 1 + (dy - 1) / dim) * 1e4) / 1e4,
             win: fwLabel(p.dateStart, p.date) + " " + y,
             n: p.sample ?? null, url: p.releaseUrl || p.url || null };
  };
  const vsOn = [], vsCoal = [];
  for (const p of rows) {
    /* HAND_SPLIT_ON lives with the emitters: estCohort names exactly which
       cohort's figure is derived (June 2026's Coalition split combines the
       printed CLP/LNP/Nat and Liberal rows); every other cell is verbatim. */
    if (p.tpp_split_on) {
      const w = wave(p);
      for (const ck of ["lnp", "grn", "oth"]) if (p.tpp_split_on[ck] != null) w[ck === "lnp" ? "coal" : ck] = p.tpp_split_on[ck];
      if (HAND_SPLIT_ON.has(p.date)) w.estCohort = "coal";
      if (w.coal != null || w.grn != null || w.oth != null) vsOn.push(w);
    }
    if (p.tpp_split) {
      const w = wave(p);
      for (const ck of ["grn", "onp", "oth"]) if (p.tpp_split[ck] != null) w[ck] = p.tpp_split[ck];
      if (w.grn != null || w.onp != null || w.oth != null) vsCoal.push(w);
    }
  }
  /* the 2025 election's OWN reading of the Labor-v-Coalition question. ALL
     FOUR carriers are the AEC's counted flows in the 115 CLASSIC seats
     (final pair Labor v Coalition), typed from
     `node .build/aec-2025-region-tpp-flows.mjs`'s output, which sums the
     vendored HouseTcpFlowByDivision file (where each candidate's own
     first-preference ballots finished; in a classic seat that is the
     two-party flow, ballot by ballot). The three region carriers are each
     class's classic seats (inner 25/43, outer 40/45, regional+rural
     50/62) and `all` is the same 115 seats whole, so the parts
     ballot-weight to the whole exactly (2026-10-19 reader report: the
     regions had been shown against the all-150-seat national figure).
     The AEC publishes TPP flows by party nationally and by state only, so
     the 35 non-classic seats can't join a seat-class cut. Its all-150-seat
     figures (FLOW_FED, 88.19/25.50/54.55) stay the estimator's constants
     in flows.mjs and ride `all` as `nat` for the footnote: GRN and ON sit
     within a point of them, Others ~6 points lower without the teal and
     independent seats. Until 2026-10-19 (1f337e42 and before) these were a
     replay of the distribution of preferences that blended origins in
     cascaded piles (GRN 80.45, ON 33.02) — never go back to it.
     xm is the election DAY on the waves' month-index scale
     (year·12 + month−1 + the day's share of its month), derived from the
     date: a hand-typed 24314.0645 put the rings ten months late, in
     March 2026, beside the first wave */
  const elec2025r = (() => {
    const d = "2025-05-03", y = +d.slice(0, 4), mo = +d.slice(5, 7), dy = +d.slice(8);
    const dim = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    const xm = Math.round((y * 12 + mo - 1 + (dy - 1) / dim) * 1e4) / 1e4;
    /* scopeTtl leads the tip's title, scopeNote names the seats and their
       classic-seat coverage (cov) */
    const counted = (ttl, of, cov, grn, onp, oth) => ({ date: d, xm, win: "as counted", der: true, cov,
      scopeTtl: ttl, scopeNote: of + " (their " + cov + " seats that finished Labor v Coalition — the AEC publishes its two-party flows nationally and by state only)",
      grn, onp, oth });
    const pc = (v) => Math.round(v * 1e4) / 100;
    return { all: { ...counted("Labor-v-Coalition seats", "every seat that finished Labor v Coalition", "115 of 150", 87.46, 25.86, 48.33),
                    nat: { grn: pc(FLOW_FED.grn), onp: pc(FLOW_FED.onp), oth: pc(FLOW_FED.oth) } },
      inner: counted("Inner metro seats", "the seats classed inner metro", "25 of 43", 90.29, 25.99, 51.57),
      outer: counted("Outer metro seats", "the seats classed outer metro", "40 of 45", 86.95, 27.65, 48.88),
      regional: counted("Regional or rural seats", "the seats classed regional or rural", "50 of 62", 85.76, 24.76, 47.19) };
  })();
  /* the counts that MEASURED the Labor-v-One-Nation choice the second
     chart asks: crosses on the chart's own day, joined to no line (user
     2026-10-13; Farrer's four Coalition reads were removed the same day —
     its runners were Liberal-v-Nationals and Liberal/One Nation
     INDEPENDENT contests, and an independent-national count can't speak
     to One Nation voters' choices). Figures and labels as the
     preference-flows explainer's readings table — Hunter is the AEC's own
     count in the one 2025 seat One Nation ran Labor to the final pair,
     typed from the vendored TCP flow-by-division file
     (data/aec-2025-tcp-flow-by-division.csv: Nationals 3,461 of 20,290
     to Labor; Greens 7,241 of 8,286; the five minor-party piles — Legalise
     Cannabis, Animal Justice, Family First, Shooters, Trumpet of Patriots —
     6,642 of 16,503; no Liberal stood, so its Coalition cell is Nationals-
     only). SA is THIS SITE's estimate from the published distributions
     (.build/estimate-state-flows.py's 25 Labor v One Nation finals, the
     state commission's own flows due late 2026), with its tested 90%
     misses (err) and Bonham's figures beside it (alt) - user 2026-10-21:
     a cross with no range hid that the two estimates differ; its Others
     are ALL other voters (the table's "All other voters", like Hunter's
     five minor parties), not Bonham's independents-only figure. Secret
     Harbour is Green's count of the early voting centre, 47% of the votes
     (part: drawn hollow) - Green and Bonham both put the whole seat's
     Liberal flow a little more Labor's way. kind: "count" | "est" | "part". */
  /* Secret Harbour (user 2026-10-22: "data for all polling booths"): no
     whole-seat count by party exists, but the early polling place's count
     sheets (47% of the votes) plus the rest of the seat's first preferences
     and two-candidate total pin it down - .build/secret-harbour-flows.py,
     data/secret-harbour-flows.json. range: the spread over ways of dividing
     the rest's known total between parties, not a tested 90% error. */
  const shf = (() => {
    try { return JSON.parse(fs.readFileSync(path.join(ROOT, "data", "secret-harbour-flows.json"), "utf8")); } catch { return null; }
  })();
  const saC = (() => {
    try { return JSON.parse(fs.readFileSync(path.join(ROOT, "data", "state-flows-backtest.json"), "utf8")).contests["sa-2026-alp-onp"]; } catch { return null; }
  })();
  const byX = (d) => {
    const y = +d.slice(0, 4), mo = +d.slice(5, 7), dy = +d.slice(8);
    const dim = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    return Math.round((y * 12 + mo - 1 + (dy - 1) / dim) * 1e4) / 1e4;
  };
  const bys = [
    { key: "hunter", date: "2025-05-03", xm: byX("2025-05-03"), label: "Hunter 2025", win: "3 May 2025",
      kind: "count", coal: 17.06, grn: 87.39, oth: 40.25, lbl: { coal: "Nationals", oth: "five minor parties" },
      sub: "The AEC’s count of the full distribution of preferences" },
    ...(saC && saC.model && saC.err90 ? [{ key: "sa2026", date: "2026-03-21", xm: byX("2026-03-21"), label: "South Australia 2026", win: "21 Mar 2026",
      kind: "est", coal: Math.round(saC.model.lib * 10) / 10, grn: Math.round(saC.model.grn * 10) / 10, oth: Math.round(saC.model.oth * 10) / 10,
      err: { coal: saC.err90.lib, grn: saC.err90.grn, oth: saC.err90.oth },
      alt: { coal: "Bonham 33.9", grn: "Bonham 84.8", oth: "independents " + saC.model.ind.toFixed(1) + ", Bonham 55.9" },
      lbl: { coal: "Liberal", oth: "all others" },
      sub: "This site’s estimate from the published distributions, " + saC.seats + " seats" }] : []),
    shf ? { key: "harbour", date: "2026-08-29", xm: byX("2026-08-29"), label: "Secret Harbour by-election", win: "29 Aug 2026",
      kind: "est", coal: Math.round(shf.estimate.lib * 10) / 10, grn: Math.round(shf.estimate.grn * 10) / 10, oth: Math.round(shf.estimate.oth * 10) / 10,
      range: { coal: shf.range.lib, grn: shf.range.grn, oth: shf.range.oth },
      alt: { coal: "early voting centre counted " + shf.early_polling_place.lib.toFixed(1), grn: "early voting centre counted " + shf.early_polling_place.grn.toFixed(1),
             oth: "early voting centre counted " + shf.early_polling_place.oth.toFixed(1) },
      lbl: { coal: "Liberal", oth: "all others" },
      sub: "This site’s estimate: the early voting centre’s count (" + Math.round(shf.early_share) + "% of the votes) plus the rest of the seat’s totals" }
    : { key: "harbour", date: "2026-08-29", xm: byX("2026-08-29"), label: "Secret Harbour by-election", win: "29 Aug 2026",
      kind: "part", coal: 29.8, grn: 90.0, lbl: { coal: "Liberal" },
      sub: "Green’s count of the early voting centre: 47% of the votes" },
  ];
  /* DemosAU's MRP reports print national respondent flows beside
     RedBridge's: each cohort's share reaching Labor in Labor-v-Coalition
     contests (from full five-option rankings over the MRP sample). Every
     report prints One Nation's; Q4 2026 adds Greens and Others as all three
     flows become respondent-allocated. They ride as MRP marks, never survey
     points inferred from the primaries or a national 2PP. */
  /* xm/win for the DemosAU marks, shared by the ledger's contests. An MRP
     spans six to seven weeks, so its triangle sits at the window's TRUE
     midpoint on the ledger lines' month-index axis – xm is year·12 +
     (month−1) + the day-of-month's share of its own month, the scale
     RdFlowSpark anchors every mark to (a house wave rides its own Mon→Mon midpoint off-slot
     too, since 2026-10-13's fleet anchoring). win hands the tooltip the
     printed window itself ("4 Aug–19 Sep 2026"): a midpoint sits between
     the whole-month ticks. */
  const mrpX = (p) => {
    const mid = fmidIso(p.dateStart || p.date, p.date);
    const y = +mid.slice(0, 4), mo = +mid.slice(5, 7), dy = +mid.slice(8);
    const dim = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    return { xm: Math.round((y * 12 + mo - 1 + (dy - 1) / dim) * 1e4) / 1e4,
             win: fwLabel(p.dateStart, p.date) + " " + y };
  };
  const demos = D.polls.filter((p) => p.pollster === "DemosAU (MRP)" && p.pref_flows && p.pref_flows.onp_alp_lnp != null)
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .map((p) => ({ date: p.date, ...mrpX(p), n: p.sample ?? null,
                   onp: p.pref_flows.onp_alp_lnp,
                   ...(p.pref_flows.grn_alp_lnp != null ? { grn: p.pref_flows.grn_alp_lnp } : {}),
                   ...(p.pref_flows.oth_alp_lnp != null ? { oth: p.pref_flows.oth_alp_lnp } : {}) }));
  /* national-only, no region cells (the MRP reports' Labor-v-Coalition
     split is never regional), so a named menu region drops these triangles
     with RedBridge's waves (user 2026-10-13) */
  /* The same reports' regional Labor-v-One-Nation tables make the pair's
     other chart too – one diamond per cohort per MRP wave, at the same
     true-midpoint x as demos. The figures are carried four ways, like lnpOn
     below: inner/outer/regional as printed (the reports' lnp key renames
     to coal) and `all` as prefFlowsOut's enrolment-and-vote weighting of
     them – computable, but our arithmetic, not a figure the report adds
     up for you, so the page marks it wt wherever the region select's
     "All voters" option shows. The select rekeys a wave, never recomputes. */
  const demosOn = D.polls.filter((p) => p.pollster === "DemosAU (MRP)" && p.pref_flows && p.pref_flows.alp_onp)
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .map((p) => {
      const all = prefFlowsOut(p).all;
      if (!all || !all.alp_onp || all.alp_onp.lnp == null || all.alp_onp.grn == null || all.alp_onp.oth == null) return null;
      const out = { date: p.date, ...mrpX(p), n: p.sample ?? null,
                    all: { coal: all.alp_onp.lnp, grn: all.alp_onp.grn, oth: all.alp_onp.oth } };
      for (const r of ["inner", "outer", "regional"]) {
        const t = p.pref_flows.alp_onp[r];
        out[r] = t && t.lnp != null && t.grn != null && t.oth != null ? { coal: t.lnp, grn: t.grn, oth: t.oth } : null;
      }
      return out;
    }).filter(Boolean);
  /* The reports' other printed pairing, Coalition-v-One-Nation: each cohort's
     share reaching the Coalition, by region (pref_flows.lnp_onp). It powers
     the section's third, DemosAU-only chart. Each wave carries the figures
     four ways – inner/outer/regional as printed, `all` as prefFlowsOut's
     enrolment-and-vote weighting of them (the site's arithmetic, marked wt
     wherever the region filter's "All voters" option shows them) – so the
     page's region select only rekeys a wave, never recomputes it. */
  const lnpOn = D.polls.filter((p) => p.pollster === "DemosAU (MRP)" && p.pref_flows && p.pref_flows.lnp_onp)
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .map((p) => {
      const all = prefFlowsOut(p).all;
      if (!all || !all.lnp_onp || !["alp", "grn", "oth"].every((k) => all.lnp_onp[k] != null)) return null;
      const out = { date: p.date, ym: ymOf(p.dateStart || p.date), ...mrpX(p), n: p.sample ?? null, url: p.releaseUrl || p.url || null,
                    house: "DemosAU (MRP)", all: all.lnp_onp };
      for (const r of ["inner", "outer", "regional"]) out[r] = p.pref_flows.lnp_onp[r] || null;
      return out;
    }).filter(Boolean);
  return vsOn.length && vsCoal.length ? { house: "RedBridge/Accent", vsOn, vsCoal, elec2025r, bys, ...(demos.length ? { demos } : {}), ...(demosOn.length ? { demosOn } : {}), ...(lnpOn.length ? { lnpOn } : {}) } : null;
})();

/* Nowcasts for the alternative matchups, on the same window/half-life. Null
   where the series can't support one (no reading inside the trailing window),
   which the hero reads as "fall back to the last monthly point". */
function altNowcast(s) {
  if (!s.adjusted) return null;                       // no house effects ⇒ too thin to nowcast
  const now = nowcastAdj(s.rows, s.he, refNow), prev = nowcastAdj(s.rows, s.he, refNow - 30 * 86400000);
  if (!now) return null;
  const out = { a: now.v, b: r1(100 - now.v), n: now.n, aPrev: prev ? prev.v : null, se: now.se, ci95: now.ci95, nEff: now.nEff };
  if (prev) {
    const seChg = Math.sqrt(now.se ** 2 + prev.se ** 2);
    out.changeCi95 = r1(1.96 * seChg);
    out.changeSig = Math.abs(now.v - prev.v) > 1.96 * seChg;
  }
  return out;
}
/* federal: the published ALP-v-ON figure reads its model fit (§2t) */
const onpubNow = (m) => m && {
  a: r1(m.now.v), b: r1(100 - m.now.v), n: m.n, aPrev: r1(m.prev.v), se: r2(m.now.sd), ci95: r1(m.now.ci), nEff: m.n,
  changeCi95: r1(m.chg.ci), changeSig: m.chg.sig, model: true };
export const altLatest = { alp_on: (TPM && onpubNow(TPM.onpub)) || altNowcast(altAON), lnp_on: altNowcast(altLON) };

/* flowHistory – the preference-flow history chart's per-jurisdiction series,
   each the share of the bucket's ballots that ended with Labor at each
   election, per cent. fed is the FLOW_HISTORY display table typed in
   flows.mjs: the AEC's own counts. The states are ESTIMATES – no state
   commission publishes where each party's voters ended up – read from
   data/state-flows-est.csv, which .build/estimate-state-flows.py writes from
   the distributions of preferences with the two-class pile model (each
   excluded pile split into its own first preferences and the ballots it
   inherited). Every figure carries err90, the 90th-percentile error the
   model showed at that election's classic-seat count when run on federal
   elections whose counts are known (data/state-flows-backtest.json). The
   parsers' own flow_* columns in data/state-flows.csv blend a pile's
   inherited ballots into its party's split – the Greens 2–7 points low on
   the same test – and are never drawn.
   New South Wales is COUNTED, not estimated: its commission publishes every
   ballot's preferences, so parse-nsw-state-flows.py counts each party's
   voters exactly and the estimator passes them through (method "counted",
   no error bar; its exhausted share rides along, NSW being optional
   preferential). And the chart's NSW line is the parser's NOTIONAL cut
   (data/state-flows-nsw-allseats.json): the same ballots read as a Labor v
   Coalition contest in EVERY district, Antony Green's and the site's
   statewide two-party basis – user call 2026-10-22, "count all seats
   wherever the data allows"; its 2007 entry is the NSW Parliamentary
   Library's printed tally-sheet count (parse-nsw-2007-supplement.py),
   prepended ahead of the 2015-23 ballot-file scans. The classic-seats
   counts stay beside it from 2015 (FH.nsw.classic, null for 2007) for
   the tooltip's like-for-like with the other states;
   views still stuck on the classic cut – the other states' estimates, the
   federal 1996-2001 counts and the seat-class cut – list those years in
   hollowYears, and the chart marks those points open.
   Shown (user calls 2026-10-20): elections whose counts reached a Labor v
   Coalition final in at least STATE_MIN_CLASSIC seats (classicFrom marks
   where a counted line's classic-seats sidecar begins) – smaller counts'
   errors run wider: the Northern Territory's and South Australia's 2026
   (13 Labor v Liberal finals among 25 Labor v One Nation ones). Victoria's
   2006-18 counts, stopped once a candidate passed half the vote, run
   26-32 classic seats – under their own floor STATE_MIN_CLASSIC_JUR.vic,
   their error measured at that size under the same stopping rule (the
   estimator's vicstop band, user call 2026-10-23). One Nation's
   line (user call 2026-10-20): a COUNT is always drawn (NSW: every ballot
   counted, whatever One Nation's share); an ESTIMATE only where at least
   the backtest's onp_min_ballots One Nation ballots stand behind it – the
   smallest base the calibration tested (its draws' 5th percentile, ~39,000).
   Below it the federal back-test missed by 4-5 points, outside the bar. A
   vote-share cut (2%, 1.5%) tracked the wrong thing. A state
   counting Liberal and National piles apart has both as the Coalition, so
   the others line is the crossbench alone. fed.backtest carries the test's
   headline figures for the Info entry. Federal-only: the Vic build reads
   neither file and carries the federal series alone. */
const STATE_MIN_CLASSIC = 40;
// per-jurisdiction floors (user call 2026-10-23): Victoria's 2006-18 counts
// stopped once a candidate passed half the vote, so its classic counts run
// 26-32; their error was measured under that same stopping rule (the
// estimator's vicstop band, 24-34 seats), which the random-seat grid never
// reaches down to - so vic shows at the band's own floor
const STATE_MIN_CLASSIC_JUR = { vic: 24 };
const STATE_BUCKETS = ["grn", "onp", "oth"];
export const flowHistory = (() => {
  const h = { fed: { label: "Federal", elections: "Australian federal elections", years: FLOW_HISTORY.years, grn: FLOW_HISTORY.grn, onp: FLOW_HISTORY.onp, oth: FLOW_HISTORY.oth } };
  const JURIS = {
    // short is the jurisdiction picker's chip face (user call 2026-10-20);
    // label stays full for the chart's unit line, tooltip and aria text
    vic: { label: "Victoria", short: "Vic", elections: "Victorian state elections", srcAs: "the Victorian Electoral Commission’s distributions of preferences" },
    wa: { label: "Western Australia", short: "WA", elections: "Western Australian state elections", srcAs: "the Western Australian Electoral Commission’s distributions of preferences" },
    sa: { label: "South Australia", short: "SA", elections: "South Australian state elections", srcAs: "the Electoral Commission SA’s distributions of preferences" },
    qld: { label: "Queensland", short: "Qld", elections: "Queensland state elections", srcAs: "the Electoral Commission of Queensland’s distributions of preferences" },
    nt: { label: "Northern Territory", short: "NT", elections: "Northern Territory elections", srcAs: "the NT Electoral Commission’s distributions of preferences" },
    nsw: { label: "New South Wales", short: "NSW", elections: "New South Wales state elections", srcAs: "the NSW Electoral Commission’s ballot-level preference data" },
  };
  if (JUR) return h;
  /* fed.sen: the SENATE's flows beside the House's (user 2026-10-22, the
     explainer chart's House: Upper view) — FLOW_HISTORY_SENATE in flows.mjs,
     computed from the AEC's ballot-level formal-preferences zips for the
     four elections since group voting tickets went (2016–2025; the
     committed counts sit in .build/aec-flow-src/senate-atl/). ATL ballots
     only, each draw cell the share of the family's ATL ballots naming a
     major that names Labor first; the nei arrays hold the "named neither
     major" share the Senate tooltip prints (never "exhausted" — every
     ballot is live at the count's end). A family with no ATL ballots in a
     state-year is null (One Nation: ACT in all four, NT until 2025),
     never zero. Federal-only by position: the Vic build returns above. */
  h.fed.sen = { label: "Senate", short: "Senate", senate: true, elections: "Australian Senate elections",
    years: [...FLOW_HISTORY_SENATE.years],
    grn: [...FLOW_HISTORY_SENATE.grn], grnNei: [...FLOW_HISTORY_SENATE.grnNei],
    onp: [...FLOW_HISTORY_SENATE.onp], onpNei: [...FLOW_HISTORY_SENATE.onpNei],
    oth: [...FLOW_HISTORY_SENATE.oth], othNei: [...FLOW_HISTORY_SENATE.othNei],
    states: Object.fromEntries(Object.entries(FLOW_HISTORY_SENATE.states).map(([k, s]) => [k,
      { label: s.label, short: s.short, elections: "Senate elections in " + s.label, senState: true,
        years: [...FLOW_HISTORY_SENATE.years],
        grn: [...s.grn], grnNei: [...s.grnNei],
        onp: [...s.onp], onpNei: [...s.onpNei],
        oth: [...s.oth], othNei: [...s.othNei] }])) };
  /* fed.senOn: the SAME Senate ballots cut the other way (user 2026-10-22,
     the explainer's Labor v One Nation tab under House: Upper) —
     FLOW_HISTORY_SENATE_ON in flows.mjs, from the pa blocks of the same
     committed counts (.build/aec-flow-src/senate-atl/counts.json, folded in
     by merge_pa_counts.py). Each cohort's draw cell is the share of its
     ATL ballots ranking Labor ahead of One Nation, of those naming either
     (a ballot naming only one of the pair counts its way, as the House
     cut's "naming at least one major" does); the nei triples hold its
     "named neither" share, never "exhausted". Nulls mark a state-year One
     Nation filed no Senate ticket in (the ACT: all four — the menu drops
     it). Federal-only like the rest. */
  h.fed.senOn = { label: "Senate", short: "Senate", senateOn: true, elections: "Australian Senate elections",
    years: [...FLOW_HISTORY_SENATE_ON.years],
    coal: [...FLOW_HISTORY_SENATE_ON.coal], coalNei: [...FLOW_HISTORY_SENATE_ON.coalNei],
    grn: [...FLOW_HISTORY_SENATE_ON.grn], grnNei: [...FLOW_HISTORY_SENATE_ON.grnNei],
    oth: [...FLOW_HISTORY_SENATE_ON.oth], othNei: [...FLOW_HISTORY_SENATE_ON.othNei],
    states: Object.fromEntries(Object.entries(FLOW_HISTORY_SENATE_ON.states).map(([k, s]) => [k,
      { label: s.label, short: s.short, elections: "Senate elections in " + s.label, senStateOn: true,
        years: [...FLOW_HISTORY_SENATE_ON.years],
        coal: [...s.coal], coalNei: [...s.coalNei],
        grn: [...s.grn], grnNei: [...s.grnNei],
        oth: [...s.oth], othNei: [...s.othNei] }])) };
  /* fed.senCon: the same Senate ballots' THIRD cut (user 2026-10-24, the
     explainer's Coalition v One Nation tab under House: Upper) —
     FLOW_HISTORY_SENATE_CON in flows.mjs, from the pc blocks of the same
     committed counts (.build/aec-flow-src/senate-atl/counts.json, folded
     in by merge_pc_counts.py). The Coalition is a contest side here, so
     the cohorts are Labor / Greens / others and a draw cell is the share
     ranking the COALITION ahead of One Nation, of the cohort's ATL
     ballots naming either (a ballot naming only one of the pair counts
     its way); the nei triples hold its "named neither" share. Nulls mark
     a state-year the count never saw One Nation ATL ballots in (the ACT:
     all four — the menu drops it). Federal-only like the rest. */
  h.fed.senCon = { label: "Senate", short: "Senate", senateCon: true, elections: "Australian Senate elections",
    years: [...FLOW_HISTORY_SENATE_CON.years],
    alp: [...FLOW_HISTORY_SENATE_CON.alp], alpNei: [...FLOW_HISTORY_SENATE_CON.alpNei],
    grn: [...FLOW_HISTORY_SENATE_CON.grn], grnNei: [...FLOW_HISTORY_SENATE_CON.grnNei],
    oth: [...FLOW_HISTORY_SENATE_CON.oth], othNei: [...FLOW_HISTORY_SENATE_CON.othNei],
    states: Object.fromEntries(Object.entries(FLOW_HISTORY_SENATE_CON.states).map(([k, s]) => [k,
      { label: s.label, short: s.short, elections: "Senate elections in " + s.label, senStateCon: true,
        years: [...FLOW_HISTORY_SENATE_CON.years],
        alp: [...s.alp], alpNei: [...s.alpNei],
        grn: [...s.grn], grnNei: [...s.grnNei],
        oth: [...s.oth], othNei: [...s.othNei] }])) };
  /* nsw.sen: the NSW LEGISLATIVE COUNCIL's flows beside the Assembly's —
     the one state upper house whose commission publishes the ballots (NSW
     abolished group tickets in 1999), so the explainer's Upper view shows
     it alone, no other state. FLOW_HISTORY_NSW_LC in flows.mjs, counted
     from the NSWEC's ballot-level zips (.build/nswec-lc-flow-src/), the
     four elections 2011–2023, ATL only like the Senate series. Most LC
     papers are a single "1", so oneOnly rides along for the caption.
     Federal-only by position: the Vic build returned above. Attached
     AFTER the JURIS loop below builds h.nsw from the estimate CSV — this
     spread would not survive it. */
  const NSW_SEN = { label: "NSW Legislative Council", short: "NSW LC", senate: true, lc: true, elections: "NSW Legislative Council elections",
    years: [...FLOW_HISTORY_NSW_LC.years],
    grn: [...FLOW_HISTORY_NSW_LC.grn], grnNei: [...FLOW_HISTORY_NSW_LC.grnNei],
    onp: [...FLOW_HISTORY_NSW_LC.onp], onpNei: [...FLOW_HISTORY_NSW_LC.onpNei],
    oth: [...FLOW_HISTORY_NSW_LC.oth], othNei: [...FLOW_HISTORY_NSW_LC.othNei],
    oneOnly: [...FLOW_HISTORY_NSW_LC.oneOnly] };
  /* nsw.senOn: the SAME Council ballots' Labor-v-One-Nation cut (2026-10-23,
     FLOW_HISTORY_NSW_LC_ON in flows.mjs, from the pa blocks of the same
     NSWEC counts) — the explainer's One Nation tab under Upper. 2011/2015
     are null: One Nation ran no LC group either year, a gap never a zero.
     Same position rule as NSW_SEN: declared after the JUR return (never in
     the Vic build), attached after the JURIS loop below. */
  const NSW_SEN_ON = { label: "NSW Legislative Council", short: "NSW LC", senateOn: true, lc: true, elections: "NSW Legislative Council elections",
    years: [...FLOW_HISTORY_NSW_LC_ON.years],
    coal: [...FLOW_HISTORY_NSW_LC_ON.coal], coalNei: [...FLOW_HISTORY_NSW_LC_ON.coalNei],
    grn: [...FLOW_HISTORY_NSW_LC_ON.grn], grnNei: [...FLOW_HISTORY_NSW_LC_ON.grnNei],
    oth: [...FLOW_HISTORY_NSW_LC_ON.oth], othNei: [...FLOW_HISTORY_NSW_LC_ON.othNei],
    oneOnly: [...FLOW_HISTORY_NSW_LC_ON.oneOnly] };
  /* nsw.senCon: the SAME Council ballots' Coalition-v-One-Nation cut
     (2026-10-24, FLOW_HISTORY_NSW_LC_CON in flows.mjs, from the pc blocks
     of the same NSWEC counts) — the explainer's Coalition v One Nation
     tab under Upper. 2011/2015 are null: One Nation ran no LC group
     either year, a gap never a zero. Same position rule as the rest:
     declared after the JUR return (never in the Vic build), attached
     after the JURIS loop below. */
  const NSW_SEN_CON = { label: "NSW Legislative Council", short: "NSW LC", senateCon: true, lc: true, elections: "NSW Legislative Council elections",
    years: [...FLOW_HISTORY_NSW_LC_CON.years],
    alp: [...FLOW_HISTORY_NSW_LC_CON.alp], alpNei: [...FLOW_HISTORY_NSW_LC_CON.alpNei],
    grn: [...FLOW_HISTORY_NSW_LC_CON.grn], grnNei: [...FLOW_HISTORY_NSW_LC_CON.grnNei],
    oth: [...FLOW_HISTORY_NSW_LC_CON.oth], othNei: [...FLOW_HISTORY_NSW_LC_CON.othNei],
    oneOnly: [...FLOW_HISTORY_NSW_LC_CON.oneOnly] };
  /* fed.states: the same counts split by state, for the explainer's
     Federal sub-row (user 2026-10-21): data/fed-state-flows.json, written by
     .build/fed-state-flows.py from the AEC's per-state TPP flow downloads
     (2004–2025; 1996–2001 exists only as the national classic cut). AEC
     counts like the national series — no error bars, a year One Nation
     never counted in a state is null. Guarded: a missing file drops the
     sub-row; federal-only (the Vic build returns above). */
  try {
    const fsf = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "fed-state-flows.json"), "utf8"));
    h.fed.states = Object.fromEntries(Object.entries(fsf.states).map(([k, s]) => [k,
      { label: s.label, short: s.short, elections: "federal elections in " + s.label, fedState: true,
        years: [...fsf.years], grn: [...s.grn], onp: [...s.onp], oth: [...s.oth] }]));
  } catch { /* not yet written */ }
  /* fed.classes: the same counted family split by seat type, for the
     explainer's four class views (user request 2026-10-22): data/
     fed-class-flows.json, written by .build/fed-class-flows.py from the
     AEC's per-division TCP flow tables (eleven elections 1996–2025 —
     1996–2001 from their statistics packs via aec-tcp-history.py, 2004
     on from the downloads; 1996 is now the floor on both sides, the
     classification store's 1996/1998 blocks transcribed 2026-10-22 from
     the AEC's whole-chamber "Divisional Classifications" pages — and the
     per-division flow table reaches it natively)
     grouped by the AEC's own per-election division classifications —
     the election's own table, so a recategorised seat moves classes with
     it. AEC counts like the national series — no error bars, a class-
     year a bucket's ballots never reached a classic seat there is null
     (One Nation barely stood in inner-metropolitan seats in 2010–2013).
     Guarded like fed.states: a missing file drops the four options.
     Since 2026-10-23 (user-approved plan, "don't accept 'can't be
     done'") the views SWITCH BASIS in place: before 2004 the classic
     seats are all any product reaches (ringed), from 2004 the count
     covers every seat — the TPP-by-division cut pairs Labor and the
     Coalition everywhere, and the ballots sitting on a non-classic
     final pair are recovered from the state flow table's leftovers
     (the store's allSeats block; the lump line sums the buckets so the
     three-cornered Coalition drift never touches it). Cells whose
     state's crossbench seats span seat types are the allSeats.est
     estimates (diamonds on the page) - fitted to each seat's counted
     minor-party total since 2026-10-25, so the lump line stays a count
     there (allSeats.lumpEst names the few drift-spread exceptions). The user's lumped minor line —
     the 4th line — runs 1996–2025, classic-based ahead of 2004 like
     the buckets. */
  try {
    const fcf = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "fed-class-flows.json"), "utf8"));
    const CLASS_CUT = 2004;
    /* the lane reader: the four seat types (store classes/allSeats over
       fcf.years) and the fifteen SEIFA fifths (store seifa.classes/
       seifa.allSeats over seifa.years — five per index, each record's ix
       tagging it "irsad"/"ieo"/"ier" so the menu splits its three
       optgroups and the captions name the right index — emitted into the
       SAME bank with a seifa marker so the chart captions fork on
       S.seifa; every other consumer sees one flat list of class views)
       run one mapping over their own year arrays */
    const laneClasses = (classes, all, laneYears, seifa) =>
      Object.fromEntries(Object.entries(classes).map(([k, s]) => {
        /* a SEIFA record may carry its own span (IEO and IER open at
           1998, IRSAD at 2001 - 2026-10-25) */
        const years = s.years || laneYears;
        const A = (all || {})[k] || {};
        const pick = (b) => years.map((y, i) => (y >= CLASS_CUT && A[b] ? A[b][i] : s[b][i]));
        const est = (b) => years.map((y, i) => (y >= CLASS_CUT && A.est && A.est[b] ? !!A.est[b][i] : false));
        const ballots = (b) => years.map((y, i) => (y >= CLASS_CUT ? ((A.votes || {})[b] || [])[i] || null : (s.votes || {})[b] ? s.votes[b][i] : null));
        const buckets = ["grn", "onp", "oth"];
        /* the lump is a count wherever the store says so (the 2026-10-25
           count-anchored fit honours every seat's own minor total); only a
           three-cornered drift spread across groups flags it */
        const estLump = years.map((y, i) => (y >= CLASS_CUT && A.lumpEst ? !!A.lumpEst[i] : false));
        return [k,
          { label: s.label, short: s.short,
            /* the record's own scope copy — the grouping and its index;
               every index ranks on one basis (the interpolated percentile
               inside the census window), which How it's built explains */
            elections: seifa ? "federal elections in the " + s.desc + " of seats by " + s.ix.toUpperCase()
                             : "federal elections in " + s.short + " seats",
            fedClass: true, ...(seifa ? { seifa: true, ix: s.ix } : {}),
            hollowYears: years.filter((y) => y < CLASS_CUT),
            years: [...years], grn: pick("grn"), onp: pick("onp"), oth: pick("oth"),
            lump: A.lump ? [...A.lump] : null,
            estGrn: est("grn"), estOnp: est("onp"), estOth: est("oth"), estLump,
            ballots: Object.fromEntries([...buckets, "lump"].map((b) => [b,
              b === "lump" ? (A.lumpVotes ? [...A.lumpVotes] : years.map(() => null)) : ballots(b)])) }];
      }));
    h.fed.classes = { ...laneClasses(fcf.classes, fcf.allSeats, fcf.years, false),
                      ...(fcf.seifa ? laneClasses(fcf.seifa.classes, fcf.seifa.allSeats, fcf.seifa.years, true) : {}) };
  } catch { /* not yet written */ }
  let csv = null, bt = null;
  try { csv = fs.readFileSync(path.join(ROOT, "data", "state-flows-est.csv"), "utf8"); } catch { /* not yet written */ }
  try { bt = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "state-flows-backtest.json"), "utf8")); } catch { /* ditto */ }
  if (!csv || !bt) return h;
  const onpMin = bt.onp_min_ballots || Infinity;
  /* the federal series before its counts (user 2026-10-21): the AEC
     counted no flow by party before 1996, but every seat's full
     distribution exists from 1984, so the estimator's federal_hist
     classic-seat estimates (1984-93) draw ahead of FLOW_HISTORY's counts,
     each with the calibration's 90% error at its seat count - the method
     and the bars of the state lines, tried on the ten counted federal
     elections since 1996. 1983 stays out (its counts stopped at a
     majority); 2004 is counted. One Nation by the state rule. */
  {
    const FHh = bt.federal_hist || {};
    const pre = Object.keys(FHh).map(Number).filter((y) => y < h.fed.years[0]).sort((a, b) => a - b);
    if (pre.length) {
      const cell = (y, b) => {
        const d = FHh[y][b];
        return d && d.err90 != null && (b !== "onp" || d.ballots >= onpMin) ? d : null;
      };
      const val = (b) => pre.map((y) => (cell(y, b) ? Math.round(cell(y, b).model * 10) / 10 : null));
      const err = (b) => pre.map((y) => (cell(y, b) ? Math.round(cell(y, b).err90 * 10) / 10 : null));
      const none = h.fed.years.map(() => null);
      h.fed = { ...h.fed, years: [...pre, ...h.fed.years], estYears: pre,
        grn: [...val("grn"), ...h.fed.grn], onp: [...val("onp"), ...h.fed.onp], oth: [...val("oth"), ...h.fed.oth],
        grnErr: [...err("grn"), ...none], onpErr: [...err("onp"), ...none], othErr: [...err("oth"), ...none] };
    }
  }
  // the national chart's classic-seats years (user 2026-10-22): 1996-2001's
  // counts survive only as the national classic cut (state splits start
  // 2004); the estimated 1984-93 lead-in carries its error bars instead
  h.fed.hollowYears = h.fed.years.filter((y) => y >= 1996 && y < 2004);
  const lines = csv.split(/\r?\n/).filter((ln) => ln.trim());
  const head = (lines.shift() || "").split(",");
  const ci = Object.fromEntries(head.map((x, i) => [x, i]));
  const bag = {};
  lines.forEach((ln) => {
    const c = ln.split(",");
    const jur = c[ci.jurisdiction], year = +c[ci.year], b = c[ci.party];
    const minCl = STATE_MIN_CLASSIC_JUR[jur] || STATE_MIN_CLASSIC;
    if (!JURIS[jur] || +c[ci.n_classic] < minCl || !STATE_BUCKETS.includes(b)) return;
    // NSW's rows are COUNTS (method "counted": ballot-level data) and carry
    // no error; every estimate must carry its calibrated one
    const counted = c[ci.method] === "counted";
    if (c[ci.est_flow_to_alp] === "" || (!counted && c[ci.err90] === "")) return;
    if (b === "onp" && !counted && +c[ci.est_alp_votes] + +c[ci.est_coal_votes] < onpMin) return;
    ((bag[jur] ||= {})[year] ||= {})[b] = { v: Math.round(+c[ci.est_flow_to_alp] * 1000) / 10,
      e: counted ? null : Math.round(+c[ci.err90] * 10) / 10, counted,
      // exhausted share: optional-preferential counts only (NSW, Qld to 2015)
      x: c[ci.exhausted_share] !== "" ? Math.round(+c[ci.exhausted_share] * 1000) / 10 : null };
  });
  const errs = { grn: [], onp: [], oth: [] };
  for (const [jk, meta] of Object.entries(JURIS)) {
    const years = Object.keys(bag[jk] || {}).map(Number).sort((a, b) => a - b);
    if (!years.length) continue;
    const col = (b, k) => years.map((y) => (bag[jk][y][b] ? bag[jk][y][b][k] : null));
    STATE_BUCKETS.forEach((b) => errs[b].push(...col(b, "e").filter((e) => e != null)));
    // counted (NSW) or estimated, never a mix within one jurisdiction
    const isCounted = years.every((y) => Object.values(bag[jk][y]).every((x) => x.counted));
    h[jk] = { label: meta.label, short: meta.short, elections: meta.elections, srcAs: meta.srcAs,
      estimated: !isCounted, counted: isCounted,
      // an estimate is a classic-seats figure – mark every year open (NSW
      // is the state on the all-seats basis; its marker flag clears below)
      hollowYears: isCounted ? null : [...years],
      asOf: years.length > 1 ? years[0] + "–" + years[years.length - 1] : String(years[0]),
      years, grn: col("grn", "v"), onp: col("onp", "v"), oth: col("oth", "v"),
      grnErr: col("grn", "e"), onpErr: col("onp", "e"), othErr: col("oth", "e"),
      ...(STATE_BUCKETS.some((b) => col(b, "x").some((x) => x != null))
        ? { grnExh: col("grn", "x"), onpExh: col("onp", "x"), othExh: col("oth", "x"),
            opv: years.filter((y) => Object.values(bag[jk][y]).some((x) => x.x != null)) } : null) };
  }
  /* NSW on the all-seats basis (user call 2026-10-22: "count all seats
     wherever the data allows"): the notional Labor v Coalition scan of
     every district's ballots (data/state-flows-nsw-allseats.json) draws
     the line; the classic-seats counts move beside it for the tooltip's
     like-for-like against the other states, whose data allows nothing
     else. Guarded like the other side-stores: a missing file keeps the
     classic-seats line (still marked open, hollowYears above stands). */
  try {
    const nswAll = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "state-flows-nsw-allseats.json"), "utf8"));
    if (h.nsw && nswAll && nswAll.years && nswAll.years.length) {
      const ix = Object.fromEntries(nswAll.years.map((y, i) => [y, i]));
      /* 2007's tally-sheet count (parse-nsw-2007-supplement.py) predates the
         ballot-file years the estimator rows cover – prepend it to the view:
         an all-seats count like the rest of the store, no classic sidecar
         figure (nothing counted 2007's classic seats) */
      const extra = nswAll.years.filter((y) => !h.nsw.years.includes(y)).sort((a, b) => a - b);
      if (extra.length) {
        h.nsw = { ...h.nsw, years: [...extra, ...h.nsw.years] };
        for (const k of ["grn", "onp", "oth", "grnExh", "onpExh", "othExh"])
          h.nsw[k] = [...extra.map(() => null), ...h.nsw[k]];
        h.nsw.asOf = h.nsw.years[0] + "–" + h.nsw.years[h.nsw.years.length - 1];
      }
      const pick = (k) => h.nsw.years.map((y) => (ix[y] != null && nswAll[k] ? nswAll[k][ix[y]] : null));
      /* 2007's tally sheets covered the 73 Labor-v-Coalition districts — a
         classic-coverage point, so it rings hollow like the other states */
      h.nsw = { ...h.nsw, allSeats: true, hollowYears: extra.length ? [...extra] : null,
        classic: { grn: h.nsw.grn, grnExh: h.nsw.grnExh, onp: h.nsw.onp, onpExh: h.nsw.onpExh, oth: h.nsw.oth, othExh: h.nsw.othExh },
        classicFrom: extra.length ? h.nsw.years[extra.length] : null,
        grn: pick("grn"), onp: pick("onp"), oth: pick("oth"),
        grnExh: pick("grnExh"), onpExh: pick("onpExh"), othExh: pick("othExh") };
      h.nsw.opv = h.nsw.years.filter((y, i) => h.nsw.grnExh[i] != null || h.nsw.onpExh[i] != null || h.nsw.othExh[i] != null);
    }
  } catch { /* not yet written */ }
  // NSW's Upper house rides beside its Assembly lines (declared above, after
  // the JUR return, so the Vic build never carries it; see NSW_SEN there) —
  // all three pairings (sen / senOn / senCon) in the one slot
  if (h.nsw) { h.nsw.sen = NSW_SEN; h.nsw.senOn = NSW_SEN_ON; h.nsw.senCon = NSW_SEN_CON; }
  // the back-test's headline figures: mean miss against the AEC's counts over
  // the federal elections (One Nation's from 2016, its first wide field)
  const mae = (b, k, from = 0) => {
    const v = Object.entries(bt.federal || {}).filter(([y, d]) => +y >= from && d[b]).map(([, d]) => Math.abs(d[b][k] - d[b].counted));
    return v.length ? Math.round((v.reduce((s, x) => s + x, 0) / v.length) * 10) / 10 : null;
  };
  const qld = Object.values(bt.qld_check || {}).flatMap((d) => Object.values(d).map((x) => Math.abs(x.model - x.counted)));
  // NSW, where the ballots are counted: the model's reading against the count
  const nswMax = (b) => {
    const v = Object.values(bt.nsw_check || {}).filter((d) => d[b]).map((d) => Math.abs(d[b].model - d[b].counted));
    return v.length ? Math.round(Math.max(...v) * 10) / 10 : null;
  };
  // ... and its exhausted share against the counted one, every group: the
  // test of the optional-preferential estimates (Qld to 2015)
  const nswExh = () => {
    const v = Object.values(bt.nsw_check || {}).flatMap((d) => Object.values(d))
      .filter((x) => x.exh_model != null).map((x) => Math.abs(x.exh_model - x.exh_counted));
    return v.length ? Math.round(Math.max(...v) * 10) / 10 : null;
  };
  const span = (v) => (v.length ? [Math.min(...v), Math.max(...v)] : null);
  h.fed.backtest = {
    elections: Object.keys(bt.federal || {}).length, minClassic: STATE_MIN_CLASSIC,
    fedEst: h.fed.estYears || null,
    /* vic's stop-rule band (the 2026-10-23 call's measurement): the
       estimator's vicstop block, so the Info entry can quote the error
       measured under the VEC's own stopping rule at Vic-sized counts */
    vicstop: bt.vicstop && bt.vicstop.grn ? {
      grn: bt.vicstop.grn.p90, oth: bt.vicstop.oth ? bt.vicstop.oth.p90 : null,
      onp: bt.vicstop.onp ? bt.vicstop.onp.p90 : null,
      band: (bt.vicstop.band && bt.vicstop.band.band) || null,
    } : null,
    grn: { model: mae("grn", "model"), replay: mae("grn", "replay") },
    oth: { model: mae("oth", "model"), replay: mae("oth", "replay") },
    onp: { model: mae("onp", "model", 2016), replay: mae("onp", "replay", 2016) },
    err90: { grn: span(errs.grn), onp: span(errs.onp), oth: span(errs.oth) }, onpMinBallots: bt.onp_min_ballots || null,
    qld: qld.length ? Math.round(Math.max(...qld) * 10) / 10 : null, qldSource: bt.qld_source || null,
    nsw: bt.nsw_check ? { grn: nswMax("grn"), oth: nswMax("oth"), exh: nswExh() } : null,
    /* the others estimates' lean (user 2026-10-21 review): the calibration's
       mean signed miss at the state sizes, and the model-minus-count gap in
       every NSW election - both below zero, so the Info entry says so */
    /* ... and the Greens estimates lean HIGH (2026-10-21, once 1996-2007
       joined the trials): the calibration's mean signed miss, and the
       federal elections it was largest in */
    grnLean: {
      cal: span(Object.values(bt.calibration || {}).map((t) => t.grn && t.grn.bias).filter((x) => x != null)),
      worst: Object.entries(bt.federal || {}).filter(([, d]) => d.grn && d.grn.model - d.grn.counted >= 2)
        .map(([y, d]) => ({ year: +y, miss: Math.round((d.grn.model - d.grn.counted) * 10) / 10 })) },
    othLean: {
      cal: span(Object.values(bt.calibration || {}).map((t) => t.oth && t.oth.bias).filter((x) => x != null)),
      nsw: span(Object.values(bt.nsw_check || {}).filter((d) => d.oth).map((d) => Math.round((d.oth.model - d.oth.counted) * 10) / 10)) },
    /* the Labor v One Nation contest's bars: Greens/others from the
       calibration at its seat count, the Liberal cell from the federal seats
       where Labor faced a non-Coalition finalist (largest miss of six) */
    contest: (() => {
      const c = (bt.contests || {})["sa-2026-alp-onp"];
      return c && c.err90 ? { seats: c.seats, err: c.err90, elections: Object.keys(bt.noncoal_check || {}).length } : null;
    })() };
  return h;
})();

/* primaryHistory – behind the explainer chart's "View: Primary votes" flip
   (2026-10-23): every party family's share of the formal first-preference
   vote at each federal election since 1972, national and per state, House
   and Senate. data/primary-history.json, written by
   .build/aec-primary-history.py from the committed AEC first-preference
   downloads (.build/aec-flow-src/fpv/, 2004–2025) and its typed HISTORY
   block (1972–2001). A named minor carries its own line only where the
   view's vote reached the file's foldPt (4%) – below it the share folds
   into oth and the line gaps (a null, never a zero). Federal data by
   position: the Vic build carries it exactly like the flow history's
   federal table. Guarded like the flow side stores: a missing file drops
   the flip (the chart keeps Preference flows alone). */
export const primaryHistory = (() => {
  try {
    const { _comment, ...ph } = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "primary-history.json"), "utf8"));
    return ph;
  } catch { return null; }
})();

/* informal-history.json – the explainer chart's View: Informal votes
   flip; informal ballots as a share of ballots cast per federal
   election, national + states + House and Senate, plus federal seat
   classes and IRSAD/IEO quintiles. Same guarded-read posture: a missing
   file drops the flip, never the build. */
export const informalHistory = (() => {
  try {
    const { _comment, ...ih } = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "informal-history.json"), "utf8"));
    return ih;
  } catch { return null; }
})();

/* primaryHistory.stateElections – the same chart's STATE-election views
   (user 2026-10-23: "what about primary votes for state elections, lower
   and upper houses"; scope: the six jurisdictions the flow bank covers
   under Lower, plus the NSW, Vic, SA and WA Legislative Councils under
   Upper – the chambers whose official counts let the bank book every
   family's share; Tas's fifteen-by-five-member Hare-Clark Council sits
   out for the same reason the flow chart's Council note gives). The
   assemblies' first preferences come from the state flow parsers' one CSV
   (data/state-flows.csv, prim_share – the same vote figures their flows
   are estimated from); the Council's family shares ride its own NSWEC
   count bank (.build/nswec-lc-flow-src/counts.json, above-the-line papers
   like the Senate view). The Coalition view merges the Liberal and
   Nationals lines (Queensland's merger rows carry the lot under lib; the
   NT's is the CLP whole), and a named minor folds under the same 4% as
   the national views, its share joining Others. The srcLine map mirrors
   the flowHistory JURIS credits – the primary view names the commission's
   official results where the flows' srcAs names its distributions; both
   homes move together. The jurisdiction meta mirrors the JURIS map's copy
   too – the Territory's classic-seat tally sits under the flow
   estimator's floor, so it never joins the flow history's menu, but its
   first preferences stand on their own here (a primary chart needs no
   classic-seat count). Federal-only by position: the Vic build returns
   without them, as the flow history does. */
if (primaryHistory && !JUR) {
  const FOLD = primaryHistory.foldPt || 4;
  const r2p = (v) => Math.round(v * 100) / 100;
  const STE = [
    ["vic", "Vic", "Victoria", "Victorian state elections", "the Victorian Electoral Commission’s official results"],
    ["wa", "WA", "Western Australia", "Western Australian state elections", "the Western Australian Electoral Commission’s official results"],
    ["sa", "SA", "South Australia", "South Australian state elections", "the Electoral Commission SA’s official results"],
    ["qld", "Qld", "Queensland", "Queensland state elections", "the Electoral Commission of Queensland’s official results"],
    ["nt", "NT", "Northern Territory", "Northern Territory elections", "the NT Electoral Commission’s official results"],
    ["nsw", "NSW", "New South Wales", "New South Wales state elections", "the NSW Electoral Commission’s official results"],
  ];
  const ste = {};
  try {
    const STE_KEYS = ["alp", "lnp", "grn", "onp", "oth"];
    const csvSTE = fs.readFileSync(path.join(ROOT, "data", "state-flows.csv"), "utf8");
    const bag = {};
    csvSTE.split(/\r?\n/).slice(1).forEach((ln) => {
      if (!ln.trim()) return;
      const c = ln.split(",");
      // jurisdiction,year,party,prim_votes,prim_share,… – nat merges into lib
      ((bag[c[0]] ||= {})[+c[1]] ||= {})[c[2]] = +c[4];
    });
    for (const [jk, short, label, elections, srcLine] of STE) {
      const byYear = bag[jk];
      if (!byYear) continue;   // a jurisdiction the CSV never covers stays out
      const years = Object.keys(byYear).map(Number).sort((a, b) => a - b);
      const lines = Object.fromEntries(STE_KEYS.map((k) => [k, []]));
      years.forEach((y) => {
        const row = byYear[y];
        const cell = (k) => row[k] || 0;
        const g = cell("grn"), o = cell("onp");
        const gIn = g >= FOLD, oIn = o >= FOLD;
        lines.alp.push(r2p(cell("alp")));
        lines.lnp.push(r2p(cell("lib") + cell("nat")));
        lines.grn.push(gIn ? r2p(g) : null);   // a sub-fold family gaps, never zeroes
        lines.onp.push(oIn ? r2p(o) : null);
        lines.oth.push(r2p(cell("oth") + (gIn ? 0 : g) + (oIn ? 0 : o)));
      });
      ste[jk] = { label, short, elections, srcLine,
        years, alp: lines.alp, lnp: lines.lnp, grn: lines.grn, onp: lines.onp, oth: lines.oth };
    }
  } catch { /* no flows CSV: the national primary views still stand */ }
  /* the NSW Legislative Council view, banked beside the Assembly's exactly
     as the flow side banks FH.nsw.sen: the same committed NSWEC count
     (atlByFamily shares of the above-the-line papers). PHON ran no Council
     group before 2019 – a zero-ballot family is null, never a zero. */
  try {
    const lc = JSON.parse(fs.readFileSync(path.join(ROOT, ".build", "nswec-lc-flow-src", "counts.json"), "utf8"));
    const years = Object.keys(lc.events || {}).map(Number).sort((a, b) => a - b);
    if (ste.nsw && years.length) {
      const fam = (y, k) => ((lc.events[y].atlByFamily || {})[k] || 0) / lc.events[y].atl * 100;
      const gate = (y, k) => { const v = fam(y, k); return v >= FOLD ? r2p(v) : null; };
      ste.nsw.sen = { label: "NSW Legislative Council", short: "NSW LC", lc: true,
        elections: "NSW Legislative Council elections",
        srcLine: "the NSW Electoral Commission’s ballot-level preference files",
        years,
        alp: years.map((y) => r2p(fam(y, "ALP"))),
        lnp: years.map((y) => r2p(fam(y, "COAL"))),
        grn: years.map((y) => gate(y, "GRN")),
        onp: years.map((y) => gate(y, "PHON")),
        oth: years.map((y) => r2p(fam(y, "OTHER") + (fam(y, "GRN") < FOLD ? fam(y, "GRN") : 0) + (fam(y, "PHON") < FOLD ? fam(y, "PHON") : 0))) };
    }
  } catch { /* counts bank missing: the Council view stays out */ }
  /* the Vic, SA and WA Legislative Councils (2026-10-24, user "why only
     nsw state upper house?… yes"): full-formal banks parsed per
     commission in .build/state-lc-primaries/ (parse-<jur>-lc.py, {jur}.json
     – byFamily shares of EVERY formal first preference, so no ATL
     qualifier rides these the way NSW's ballot-paper count's does).
     WAEC party codes are year-qualified ({code}:{year}) in the parser, so
     a recycled code can never silently mis-map here. A jurisdiction the
     Assembly CSV never covered keeps no Council view either. */
  const LC_SRC = {
    vic: ["Victorian Legislative Council", "Vic LC", "the Victorian Electoral Commission’s official results"],
    sa: ["South Australian Legislative Council", "SA LC", "the Electoral Commission SA’s official results"],
    wa: ["Western Australian Legislative Council", "WA LC", "the Western Australian Electoral Commission’s official results"],
  };
  for (const [jk, [label, short, srcLine]] of Object.entries(LC_SRC)) {
    try {
      const lc = JSON.parse(fs.readFileSync(path.join(ROOT, ".build", "state-lc-primaries", `${jk}.json`), "utf8"));
      const years = Object.keys(lc.events || {}).map(Number).sort((a, b) => a - b);
      if (!ste[jk] || !years.length) continue;
      const fam = (y, k) => ((lc.events[y].byFamily || {})[k] || 0) / lc.events[y].formal * 100;
      const gate = (y, k) => { const v = fam(y, k); return v >= FOLD ? r2p(v) : null; };
      ste[jk].sen = { label, short, lc: true,
        elections: `${label} elections`,
        srcLine,
        years,
        alp: years.map((y) => r2p(fam(y, "ALP"))),
        lnp: years.map((y) => r2p(fam(y, "COAL"))),
        grn: years.map((y) => gate(y, "GRN")),
        onp: years.map((y) => gate(y, "ONP")),
        oth: years.map((y) => r2p(fam(y, "OTHER") + (fam(y, "GRN") < FOLD ? fam(y, "GRN") : 0) + (fam(y, "ONP") < FOLD ? fam(y, "ONP") : 0))) };
    } catch { /* bank missing: that Council view stays out */ }
  }
  if (Object.keys(ste).length) primaryHistory.stateElections = ste;
}

/* twoPPHistory – behind the explainer chart's "View: 2PP" flip (2026-10-23,
   the facets the user asked for beside the sibling "View: Primary votes":
   national, each state and territory, and the AEC demographic-rating seat
   classifications). data/2pp-history.json, written by .build/aec-2pp-history.py:
   Labor's and the Coalition's two-party-preferred shares at each federal
   election – national 1972–2025 (polls.json's canonical election records,
   the same figures every past-cycle panel quotes), states and the four
   seat classes 1996–2025 (the AEC's per-division notional counts summed:
   TPP-by-division downloads 2004 on, statistics-pack HTPP tables before).
   fed.sen rides the House: control's Upper (2026-10-24): the IMPLIED
   Senate two-party from the committed ATL tallies, national and the eight
   states 2016–2025 – an estimate, never a count, and no classes (the
   Senate has no divisions). nswLc rides beside it as the Upper menu's one
   banked state council (2026-10-24, user "add it"): the implied NSW
   Legislative Council two-party from the committed NSWEC ballot record,
   2011–2023 – the same implied estimation, one jurisdiction's view.
   Guarded like the primary
   lane: a missing file drops the flip. */
export const twoPPHistory = (() => {
  try {
    const { _comment, ...tp } = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "2pp-history.json"), "utf8"));
    return tp;
  } catch { return null; }
})();
