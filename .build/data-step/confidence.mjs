/* confidence.mjs: Business and consumer confidence. */
import { monthName, mx, dx, ymOf, dayOf, r1, ELECTION, fwLabel, fmidIso } from "./polls.mjs";
import { CONF_FILE } from "./issue-waves.mjs";

/* ---- 5j. economic sentiment – business and consumer confidence ---------
   Four published sentiment gauges on one plot (data/confidence.json, built
   by .build/confidence.mjs from each house's own releases): the ANZ-Roy
   Morgan Consumer Confidence weekly reading and Westpac–Melbourne
   Institute's monthly Consumer Sentiment; Roy Morgan's monthly Business
   Confidence and the NAB Monthly Business Survey. The first three are
   index series with 100 as neutral; NAB prints a NET BALANCE (share
   optimistic minus pessimistic, 0 = neutral) – its rows stay true
   published figures and the PANEL shifts the line +100 so the shared
   neutral line holds. Conditions (cond/condChg) ride the NAB rows for
   the read-row text. Like the undecided lines these are each house's own
   series, not an aggregate – no house effect is estimable against a
   single publisher, and no election-result anchor exists to adjust
   toward. The panel draws the published series; the current reading is
   the latest release, with the change it printed. */
/* A row's fieldwork label: the consumer lanes print their survey window,
   a business release its one survey month; what wasn't printed stays a
   release date. One law for the panel dots and the archive rows below. */
const confFieldLabel = (r) => (r.fwStart ? fwLabel(r.fwStart, r.fwEnd || r.date)
  : r.fwm ? monthName(+r.fwm.slice(5, 7))
  : fwLabel(null, r.date));
export const confidence = CONF_FILE ? Object.fromEntries(["consumer", "westpacConsumer", "business", "nabBusiness", "demosauConsumer"].map((k) => {
  const s = CONF_FILE[k];
  if (!s) return [k, null];   // a lane added to the file later never breaks an older checkout
  const polls = s.rows.map((r) => ({ x: dx(r.date), ym: ymOf(r.date), released: r.date, v: r.v, chg: r.chg ?? null, url: r.url, dateLabel: confFieldLabel(r),
    ...(k === "nabBusiness" ? { cond: r.cond, condChg: r.condChg ?? null } : {}) }))
    .filter((r) => r.x >= dx("2019-08-13"))   // the feed's dense coverage begins here (later lanes start later)
    .sort((a, b) => a.x - b.x);
  const last = polls[polls.length - 1];
  return [k, {
    label: s.label, base: s.base,
    polls,
    latest: last ? { v: last.v, chg: last.chg, released: last.released, url: last.url,
      ...(k === "nabBusiness" ? { cond: last.cond, condChg: last.condChg } : {}) } : null,
  }];
})) : null;

/* The four confidence gauges as ARCHIVE RELEASES for the All-polls table's
   confidence facet: one row per release in the term so far, shaped like
   directionOnlyPolls with its empty p / appr stubs, so a release never
   counts as a poll and the other facets never see these rows. The lane's
   product sits where a poll row's client sits; the figure and its printed
   change are the release's own, and `vs` is the lane's neutral print (NAB
   is the odd one out at 0 – drawn +100 only where a shared neutral line
   is plotted; here it keeps the figure the survey printed). */
/* Lane tuple: [confidence key, byline client, product line, neutral anchor,
   constant sample fallback]. The sample law is per-release provenance: a
   row's cell is the release's OWN printed figure (confidence.json row.n,
   read off its release by .build/confidence.mjs), the lane constant
   standing in where a house prints one (Westpac–MI's every bulletin:
   "conducted by OZINFO & DYNATA… based on 1200 adults"), else an honest
   em‑dash – never an invented constant. The fieldwork column is the
   release's own
   window (fwLabel of row.fwStart–row.fwEnd); a business release's one‑date
   survey month (row.fwm) prints as its month label; what wasn't printed
   stays a release date. Any sort of the table appends the fieldwork
   year's 'YY suffix, so `year` rides every row – String(undefined) would
   print "’de". */
export const CONF_LANES = [
  ["consumer", "ANZ–Roy Morgan", "Consumer confidence", 100, null],
  ["westpacConsumer", "Westpac–MI", "Consumer sentiment", 100, 1200],
  ["demosauConsumer", "DemosAU", "Consumer sentiment", 50, null],
  ["business", "Roy Morgan", "Business confidence", 100, null],
  ["nabBusiness", "NAB", "Business confidence", 0, null],
];
export const confidenceOnlyPolls = (() => {
  if (!CONF_FILE) return [];
  const out = [], eX = dx(ELECTION.date);
  for (const [k, by, product, vs, sample] of CONF_LANES) {
    const s = CONF_FILE[k];
    if (!s) continue;
    // `first` rides the conf payload because a null chg is two different
    // events - the lane's first release of the term, or the house printed
    // no numeric change (Roy Morgan's "virtually unchanged" waves). The
    // phone card's null-change line can only tell them apart with this flag.
    let first = true;
    let prevV = null;
    for (const r of s.rows) {
      if (dx(r.date) < eX) continue;
      const ym = ymOf(r.date);
      const field = confFieldLabel(r);
      out.push({
        ym, x: mx(ym) + (dayOf(r.date) - 15) / 365, day: dayOf(r.date),
        pollster: by, field, dateLabel: field, released: r.date,
        // the release date IS these waves' publication date (the extractor
        // stamps a date, never a clock time — the date-only Ipsos precedent);
        // the header sentence and the row cell's "released X" sub both read
        // p.published, so without this key a confidence release never said
        // when it came out
        published: r.date,
        sample: r.n ?? sample,
        ...(r.fwStart ? { fmid: fmidIso(r.fwStart, r.fwEnd || r.date) } : {}),
        // the field cell prints the survey month (business lane) — the
        // printed year must be that month's own year, or a January
        // release covering December renders "Dec '26"
        year: r.fwm && !r.fwStart ? +r.fwm.slice(0, 4) : +r.date.slice(0, 4),
        ...(r.url ? { url: r.url } : {}),
        client: product,
        p: {}, appr: {}, chg: null,
        conf: { k, lab: product, v: r.v, chg: r.chg ?? null, vs,
          ...(first ? { first: true } : {}),
          // printed change absent (a "virtually unchanged" verdict wave):
          // back it with the measured move on the lane's previous term
          // release, flagged chgCalc so the render can mark it calculated
          // and never pass it off as the house's print
          ...(r.chg == null && prevV != null ? { chgCalc: r1(r.v - prevV) } : {}),
          ...(k === "nabBusiness" && r.cond != null ? { cond: r.cond, condChg: r.condChg ?? null } : {}) },
      });
      first = false;
      prevV = r.v;
    }
  }
  return out.sort((a, b) => a.x - b.x || a.released.localeCompare(b.released));
})();
