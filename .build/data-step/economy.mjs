/* economy.mjs: Confidence against past terms, and the inflation and growth series. */
import { r1 } from "./polls.mjs";
import { CONF_HISTORY_FILE, MACRO_FILE } from "./issue-waves.mjs";
import { monthOfReadings, cycleSeries, CYC_META } from "./cycles.mjs";

/* ---- 5k. confidence against past terms ---------------------------------
   The confidence panel's month-since-election reframe, past-cycles style:
   this term's gauge line over the middle half and middle 80% of the past
   terms the deep history (data/confidence-history.json, CONF_HISTORY_FILE)
   reaches. Each view's PRIMARY gauge bands (the ANZ–Roy Morgan consumer
   and Roy Morgan business index series): Westpac–MI's file now runs
   1974 → (§5l carries it), but the band stays the two MAIN gauges — a
   whole-point-rounded pre-2010 lane has no business pooling beside the
   fifty-year ANZ–RM decimal run — and NAB's deep series is a conditions
   DEVIATION, not a confidence figure, so neither lanes in. Westpac–MI's
   TERMS still ship (bandless): the panel's draw-a-past-term lifts the
   other house's same term as a dotted twin beside the main gauge's line,
   each in its own lane colour, never blended in. A term joins its lane's pool
   only when interpolation reaches its election month (the consumer
   history opens March 1973, inside the already-running 1972 term, so
   that term never bands); quarterly-era months fill straight-line
   between anchors, as the past-cycles charts do. Values are per survey
   month on the election-relative month grid (0 = the term's election
   month), the band is over every month 0..36 with three or more terms
   standing, and `n` travels with each row so the renderer can PALER the
   stretches built from few terms (long parliaments outlive short ones,
   exactly as the past-cycles ribbon thins). */
const CONF_HIST_MAXM = 36;
/* Which of the shipped lanes pool a past-terms BAND. The alt lane draws
   its terms only (the renderer's dotted twin); a band of whole-point
   mirror years never pools beside the main gauges' decimals. */
const CONF_HIST_BAND = new Set(["consumer", "business"]);
/* rd-panels' kernel smooth (symmetric half-life, weights under 0.02
   dropped), over a term's month grid; a month with no value stays null */
const CONF_TERM_HL = 60;
function confTermSmooth(v) {
  const decay = Math.LN2 / (CONF_TERM_HL / 365.25);
  const pts = v.map((y, m) => (y == null ? null : { x: m / 12, y })).filter(Boolean);
  const out = v.map(() => null);
  for (const p of pts) {
    let ws = 0, wt = 0;
    for (const q of pts) {
      const w = Math.exp(-decay * Math.abs(q.x - p.x));
      if (w < 0.02) continue;
      ws += w; wt += w * q.y;
    }
    out[Math.round(p.x * 12)] = wt / ws;
  }
  return out;
}
export const confHistory = (() => {
  if (!CONF_HISTORY_FILE) return null;   // the back-history file simply isn't there (JUR, fresh clone)
  const ymIdx = (ym) => +ym.slice(0, 4) * 12 + (+ym.slice(5, 7) - 1);
  return Object.fromEntries(["consumer", "business", "westpacConsumer"].map((k) => {
    const s = CONF_HISTORY_FILE[k];
    if (!s || !Array.isArray(s.rows) || !s.rows.length) return [k, null];
    const byIdx = new Map(s.rows.map((r) => [ymIdx(r.ym), r.v]));
    const first = ymIdx(s.rows[0].ym), last = ymIdx(s.rows[s.rows.length - 1].ym);
    const terms = [];
    for (let i = 0; i + 1 < CYC_META.length; i++) {
      const c = CYC_META[i];
      const start = ymIdx(c.eDate.slice(0, 7));
      const span = Math.min(ymIdx(CYC_META[i + 1].eDate.slice(0, 7)) - start, CONF_HIST_MAXM);
      if (start < first || start > last) continue;   // the history starts mid-term (1972) or never reached it
      /* Anchor window reaches back before the term: the pre-1987 rows are
         quarterly and even later the odd month is skipped, so the term's
         election month itself usually sits BETWEEN two readings – the
         straight-line join across it is exactly what the quarterly-era
         fill below does for every other gap. What the guard demands is
         the join: a reading at or before the election month and one
         after it. */
      const anchors = [];
      for (let m = -12; m <= span; m++) { const v = byIdx.get(start + m); if (v != null) anchors.push({ m, v }); }
      if (anchors.length < 2 || anchors[0].m > 0 || anchors[anchors.length - 1].m <= 0) continue;
      const v = [];
      for (let m = 0; m <= CONF_HIST_MAXM; m++) {
        if (m > span || m > anchors[anchors.length - 1].m) { v.push(null); continue; }
        let j = 0;
        while (j < anchors.length - 1 && anchors[j + 1].m <= m) j++;
        const a = anchors[j], b = anchors[Math.min(j + 1, anchors.length - 1)];
        const t = b.m === a.m ? 0 : (m - a.m) / (b.m - a.m);
        v.push(+(a.v + (b.v - a.v) * t).toFixed(2));
      }
      terms.push({ year: c.year, span, eYm: c.eDate.slice(0, 7), v });
    }
    /* The band needs its three-term crowd, as the past-cycles ribbon
       does; below that a "band" is just the two lines' gap relabelled. */
    /* The band pools each term as the panel draws a line: through the
       same symmetric kernel smooth (CONF_TERM_HL, the panel's TERM_HL –
       the monthly gauges' half-life), run inside the term, so the band
       sits behind lines built the same way as the one in front of it.
       The shipped term rows stay unsmoothed: the panel smooths a lifted
       term itself, and the CSV carries the printed months. */
    const sm = terms.map((t) => confTermSmooth(t.v));
    const band = [];
    if (terms.length >= 3 && CONF_HIST_BAND.has(k)) {
      for (let m = 0; m <= CONF_HIST_MAXM; m++) {
        const nums = sm.map((v) => v[m]).filter((v) => v != null).sort((a, b) => a - b);
        if (nums.length < 3) continue;
        const pct = (p) => { const i = (nums.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i); return nums[lo] + (nums[hi] - nums[lo]) * (i - lo); };
        band.push({ m, n: nums.length,
          mean: +(nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(2),
          q1: +pct(0.25).toFixed(2), q3: +pct(0.75).toFixed(2),
          p10: +pct(0.1).toFixed(2), p90: +pct(0.9).toFixed(2) });
      }
    }
    return [k, { terms, band }];
  }));
})();
/* --- §5l. confidence history as a CALENDAR series ----------------------
   The past-terms payload above re-bases every term on its own election
   month; this is the same history file as-calendar, one {ym, v} point per
   survey month, so the confidence panel's time window (its ‹ › term
   stepper, span chips and strip) can reach each house's full published run
   and extend the live lines backwards. Only the lanes whose printed basis the live chart
   already draws travel: NAB's deep net-balance series (nabConfidence in
   the history file) now rides too, renamed to the payload's nabBusiness;
   the conditions DEVIATION lane (nabConditions — H3 CSV, never the printed
   net balance, the confidence-history skill's "never arithmetic-merge"
   trap) stays on disk and out of the page. */
export const confDeep = (() => {
  if (!CONF_HISTORY_FILE) return null;
  const out = {};
  for (const [src, k] of [["consumer", "consumer"], ["westpacConsumer", "westpacConsumer"], ["business", "business"], ["nabConfidence", "nabBusiness"]]) {
    const s = CONF_HISTORY_FILE[src];
    if (s && Array.isArray(s.rows) && s.rows.length) out[k] = s.rows.map((r) => ({ ym: r.ym, v: r.v }));
  }
  return Object.keys(out).length ? out : null;
})();
/* --- §5m. macro lanes for the "Inflation & growth" view ----------------
   data/macro.json (built by .build/macro.mjs off the ABS and OECD data
   APIs) passes through as-is: cpi/cpiMonthly inflation, the ausGap
   deviation-from-target derivation, gdppc real GDP per capita and rnndi
   real net national disposable income per capita, the unemp unemployment
   rate (the only lane drawn as a level, not an annual change), hhdi
   real household disposable income per capita (computed by the
   extractor from ABS figures), the gdppcLevel/rnndiLevel printed and
   hhdiLevel computed per-person dollar levels (the growth
   chart's "Actual" switch), and the OECD comparators
   (oecdCpi printed aggregate; oecdGdppc off the OECD's printed
   per-capita GDP index; oecdCpiMed and oecdCpiGap the extractor's
   member-country medians), and giniHilda/giniSih the income Gini
   coefficient from the HILDA survey and the ABS's income survey (read
   off the ABS's pages). prod real GDP per hour worked and aweReal
   real full-time weekly earnings (computed by the extractor from ABS
   figures, 2026-11-16) join the Australian lanes; aweRealLevel is the
   same joined real print in dollars a week, for the earnings panel's
   Actual switch; wpiReal / wpiRealLevel the real Wage Price Index (hourly
   rates of pay) and its index, which the economy page's Earnings chart
   leads with; prodEaLevel / prodUsLevel / prodJpLevel / prodKrLevel the
   euro area's, United States', Japan's and Korea's productivity indexes
   the Productivity chart sets beside Australia's; prodMarketLevel /
   prodNonMarketLevel Australia's value added per hour split into market
   and non-market industries (the chart's sector view). oecdGdpMed,
   oecdUnempMed, oecdProdMed, oecdProd10Med, oecdWageMed and oecdGiniMed are their
   OECD member-country medians, all computed by the extractor. The
   view reads the raw {date, v} rows and
   splices the quarterly CPI history onto the printed monthly era
   render-side. */
export const macro = (() => {
  if (!MACRO_FILE) return null;
  const out = {};
  for (const k of ["cpi", "cpiMonthly", "ausGap", "gdppc", "rnndi", "realGdpFy", "nominalGdpFy", "unemp", "youthUnemp", "underemp", "empPop", "rent", "rentLevel", "oecdHhdi", "oecdEmpMed", "oecdRentMed", "oecdWage10Med", "oecdRent10Med", "oecdRentWageMed", "oecdRentGapMed", "ausCci", "oecdCci", "ausBci", "oecdBci", "employmentGrowth", "cashRate", "cashRateSmooth", "tsyCpi", "oecdCpi", "oecdCpiMed", "oecdCpiGap", "oecdGdppc", "gdppcLevel", "rnndiLevel", "hhdi", "hhdiLevel", "giniHilda", "giniSih", "prod", "prodLevel", "aweReal", "aweRealLevel", "wpiReal", "wpiRealLevel", "wpiNominal", "wpiNominalLevel", "prodEaLevel", "prodUsLevel", "prodJpLevel", "prodKrLevel", "prodMarketLevel", "prodNonMarketLevel", "oecdGdpMed", "oecdUnempMed", "oecdProdMed", "oecdProd10Med", "oecdWageMed", "oecdGiniMed"]) {
    const lane = MACRO_FILE[k];
    if (lane && Array.isArray(lane.rows) && lane.rows.length) {
      out[k] = { label: lane.label, basis: lane.basis, rows: lane.rows.map((r) => ({ date: r.date, v: r.v })) };
      for (const p of ["asOf", "sourceName", "source", "url"]) if (lane[p]) out[k][p] = lane[p];
    }
  }
  return Object.keys(out).length ? out : null;
})();
/* A term that changed leaders mid-stream is not one line. The pooled net /
   oppnet series stay (they fit the domain, the change-since base and the
   peer average), and beside them each person gets his own monthly run, built
   from his own readings alone: the handover month – where both men's polls
   land in one bucket – then holds both readings instead of averaging two
   people into one. Null when the splice has only one side measured (e.g.
   Shorten resigned days after the 2016 term's last rating, so no Albanese
   run exists to draw there), and the chart falls back to the pooled line. */
export function eraSeries(points, spl, cap) {
  if (!spl) return null;
  /* One boundary (iso) splits a term in two; longer successions
     (Beazley → Crean → Latham) carry a whole list of handover dates. */
  const isos = spl.isos || [spl.iso];
  const eras = spl.names.map((name, i) => {
    const lo = i > 0 ? isos[i - 1] : null, hi = i < isos.length ? isos[i] : null;
    const pts = points.filter((p) => (!lo || p.iso >= lo) && (!hi || p.iso < hi));
    return pts.length ? { name, from: lo, ...cycleSeries(pts, null, cap) } : null;
  }).filter(Boolean);
  return eras.length > 1 ? eras : null;
}
/* Preferred-PM is a pairing, not an office: the pairing changes whenever
   EITHER leader changes, so its eras splice on the union of both sides'
   handover dates and name themselves "PM v Opponent" per segment. Person
   lists are the CYC_META display strings split on "→" (they agree with the
   spl names by construction); an office that changed hands but holds no
   ppm readings before the handover contributes an empty segment and the
   lines collapse – 2019's Shorten segment evaporates, leaving one
   Morrison v Albanese pairing; 2001's Beazley fortnight does the same. */
export const splIsos = (spl) => (spl ? (spl.isos || [spl.iso]) : []);
const eraNameAt = (isos, names, iso) =>
  names[Math.min(isos.filter((b) => b <= iso).length, names.length - 1)];
export const ppmPairName = (c, iso) =>
  eraNameAt(splIsos(c.pmSpl), c.pm.split(" → "), iso) + " v " +
  eraNameAt(splIsos(c.oppSpl), c.oppLead.split(" → "), iso);
export function ppmErasFor(c, points, cap) {
  const isos = [...new Set([...splIsos(c.pmSpl), ...splIsos(c.oppSpl)])].sort();
  if (!isos.length) return null;
  const segs = isos.map((b, i) => [i ? isos[i - 1] : null, b])
    .concat([[isos[isos.length - 1], null]]);
  const eras = segs.map(([lo, hi]) => {
    const pts = points.filter((p) => (!lo || p.iso >= lo) && (!hi || p.iso < hi));
    return pts.length
      ? { name: ppmPairName(c, lo ?? pts[0].iso), from: lo, ...cycleSeries(pts, null, cap) }
      : null;
  }).filter(Boolean);
  return eras.length > 1 ? eras : null;
}
/* Hanson rides on the opposition-leader chart behind a toggle. Built WITHOUT
   fillSeries, unlike every other cycle series: she has seven approval-metric
   readings across part of one term, and interpolating between them would make
   most of the line invention rather than measurement. Months nobody asked the
   question stay null, and the chart simply spans the gap. */
export function sparseSeries(points, months, cap) {
  const b = {};
  for (const p of points) {
    if (p.v == null) continue;
    const k = Math.round(p.m);
    if (k < 0 || k > cap) continue;
    (b[k] ||= []).push(p);
  }
  return months.map((m) => (b[m] ? r1(monthOfReadings(b[m])) : null));
}
