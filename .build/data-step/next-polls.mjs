/* next-polls.mjs: Each pollster's publishing rhythm, for the next expected polls. */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { HERE, ROOT, D, POLLS, NO_AGG_HOUSES, medianOf } from "./polls.mjs";
import { CONF_FILE } from "./issue-waves.mjs";

/* ---- publication cadence, for "next expected polls" ---------------------
   Two quantities per house, both measured rather than assumed:

   cadence – the median gap between its own consecutive fieldwork-end dates
     over the last 8 waves. The regulars are extremely regular: Roy Morgan's
     last eight gaps are 7,7,7,7,7,7,7,7 and YouGov's are 14 except one 13.

   lag – days from fieldwork close to publication, taken from the poll's own
     `published` date where one is recorded, and otherwise read out of release
     URLs that carry their own date (roymorgan.com/findings/...-august-17-2026,
     essentialreport.com.au/reports/25-march-2026). 38 Roy Morgan releases give
     a median of 1 day, range 0-2, which is where the global default comes from.
     A house with neither still falls back to that default - so the way to make
     a house's prediction its own rather than the field's average is to record
     `published` on its polls.

   Only houses on a genuine cadence are published: at least 4 waves, a spread
   small relative to the interval, and not declared stopped. Silence alone
   does not remove one - an unrecorded release keeps its house on the
   projection, the slot itself rolling after a short grace, until the wave
   is recorded. A house that has broken its own pattern is not "expected"
   and is left out rather than given a made-up date. */
const CAD_DEFAULT_LAG = 1;
/* npMonthEndSlot, taken from the SHIPPED np-project.js (a classic browser
   script, so run in a vm rather than imported): the month-end rule's record
   below is measured with the same function the page projects with. */
const CAD_ME_BREAK = 14;       // days off the month-end slot that mean another month-end, not a slip
const CAD_ME_MAX_BREAKS = 2;   // of the last eight, before the rule is judged not to hold
const NP_MONTH_END_SLOT = (() => {
  const ctx = { window: { AP: {} } };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(HERE, "../shared/np-project.js"), "utf8"), ctx);
  return ctx.window.AP.npMonthEndSlot;
})();
/* The weekday, the hour and the spread are all read off a RECENT window, not
   the whole record - the same eight-wave window the cadence itself uses, plus
   a little slack so a house does not lose its habit to one sample. A house's
   schedule is a current fact about it, and its early record is often a
   different house: Roy Morgan's release slugs are Monday in only two thirds of
   the full run, because the 2025 ones are named for the fieldwork end, and
   Monday in eleven of the last twelve. Judging it on all 39 hid the schedule
   it actually keeps. */
export const CAD_RECENT = 12;
// timed releases needed before the hour span drops its single earliest and latest
const CAD_TRIM_MIN = 8;
/* How many recent releases the panel LISTS when a row is opened. Deliberately
   fewer than the window the estimate is taken over: five is what a reader will
   actually read down, and the row says how many intervals the median really
   covers rather than letting the list imply it. */
const CAD_SHOW = 5;
/* Intervals are measured between RELEASES where a house has recorded enough of
   them, and between fieldwork ends only where it has not.

   The panel forecasts a publication, so a publication is the thing whose
   rhythm it should be extrapolating - and fieldwork ends are a much noisier
   proxy for it than they look. Newspoll's last eight fieldwork gaps run
   18,28,21,31,18,21,21,22, which reads as a house that wanders between two
   and four and a half weeks; its last eight PUBLICATION gaps are
   21,28,21,28,21,21,21,21. It goes out three weeks apart, six times in eight,
   and the wobble was entirely in when its fieldwork happened to close. That
   noise was being carried into the projection and then into a ± that called a
   metronomic house give-or-take a week.

   The run has to be UNBROKEN back from the newest release, not merely long: an
   undated release between two dated ones makes a "gap" two waves wide, which
   would poison the median far worse than the fieldwork dates ever did. */
const CAD_PUB_MIN = 4;         // publication intervals before that basis is used
const CAD_DOW_MIN = 5;         // dated releases before a weekday can be a habit
const CAD_DOW_SHARE = 0.8;     // and the share of them that must share it
const CAD_MIN_POLLS = 4;
/* One further gate, learned the hard way from Fox & Hedgehog: 86 days
   silent on a 44-day cycle, and a window of ±15 days – and it still sorted
   ABOVE metronomic Roy Morgan, because a wide window can centre on an early
   date. So the window must be tight relative to the interval: "some time in
   a 30-day range" is not a forecast, and printing one next to a house that
   really is weekly devalues both.

   A silence cliff used to sit beside it: past 1.5 intervals unpublished a
   house was judged to have stopped and dropped from the projection. That
   turned a blown slot into a vanished one – exactly when a reader most
   needs to see it. Silence is not evidence of stoppage any more: an
   unrecorded release keeps its HOUSE on the list (the dated slot itself
   rolls on after a short grace; a window holds its seat) until the wave is
   recorded, and a house that has genuinely stopped (Fox & Hedgehog among
   them) is removed by hand instead, via pollsterRules.stopped. */
const CAD_MAX_REL_SPREAD = 0.30;
/* The spread is half the RANGE of a house's recent intervals with the single
   most extreme at each end set aside - not a robust SD off the MAD, which is
   what this used to be. The MAD is zero whenever more than half the gaps are
   identical, and more than half of them ARE identical here, because these
   houses are on schedules. Newspoll's last eight gaps are 18,28,21,31,18,21,
   21,22: six sit within a day of three weeks and two are a month, and the MAD
   read that as +/- 3 days, which the weekday snap then rounded away to a flat
   date. A house that goes an extra week between polls a quarter of the time
   does not have a flat date - and Newspoll, Resolve and Essential all do.

   The trim is what keeps it from being the plain range, which any single freak
   gap would own: DemosAU took six months off between its first two federal
   waves, and untrimmed that one 184-day gap alone made its window wider than
   its own interval and dropped it off the panel. Set aside one value at each
   end and its remaining six gaps run 20 to 53 days, which is the house.

   But only a FREAK is set aside - an end gap more than half an interval off
   the cadence (CAD_TRIM_FREAK). The trim used to drop both ends
   unconditionally, and for a weekday house the single most extreme gap is
   usually its one week-late slip: Newspoll's 21,28,21,21,21,21,21,21 lost
   the 28, read ±0, and the panel claimed an exact Sunday with no
   alternative. The walk-forward backtest (.build/newtracker/np-backtest.mjs,
   last 14 releases per house) had exact-day claims hitting 25 of 30 - 11 of
   16 outside Roy Morgan, the misses a week off. Trimming only freaks took it
   from 61/77 to 66/77 with the dates unchanged (exact-day claims 18/19):
   the week slip the record shows is now the "or the Sunday after" the row
   names. DemosAU's 184-day gap is still a freak. */
const CAD_SPREAD_TRIM = 4;     // gaps needed before an end value can be spared
const CAD_TRIM_FREAK = 0.5;    // an end is spared only this far (x cadence) off the cadence
/* …and beyond THIS there is no rhythm to state at all: a window wider than
   three quarters of the interval says only "some time in the next couple of
   cycles", which is not worth a reader's attention. Between the two, a house
   gets a window instead of a day. */
const CAD_LOOSE_MAX_REL_SPREAD = 0.75;
/* A house that keeps a weekday publishes in SLOTS, so a gap of two slots is
   a release it skipped, not a slow one. Roy Morgan missed the week of 5 Oct
   2026 (29 Sep -> 12 Oct, 13 days) and then 19 Oct: measured raw, the second
   long gap alone took its spread to 3 on a 7-day interval, demoting a
   house with eleven Mondays in its last twelve releases to a window that
   reached a Thursday - and every further fortnight dragged the median
   through 7.5 and 10.5, intervals it never once kept. So for a weekday
   house a gap within CAD_SLOT_TOL of a whole number of intervals counts as
   that many slots, the last of them a normal one (13 -> 6, 14 -> 7), and
   the panel says how many releases that sets aside.

   But a skipped slot repeated is a new rhythm. When the newest
   CAD_RHYTHM_RUN gaps or more agree with each other and sit at a multiple
   of the interval before them (or it at a multiple of theirs), the house
   has changed schedule: the run alone is its interval and its spread, from
   the first gap of it - no blend of the old and the new. Two fortnights in
   a row is still a house that skipped twice; the third makes it
   fortnightly. */
const CAD_SLOT_TOL = 2;        // days a gap may sit off a whole number of slots
const CAD_RHYTHM_RUN = 3;      // like gaps in a row before a new interval is believed
const slotMultiple = (gap, unit) => {
  const k = Math.round(gap / unit);
  return k >= 2 && Math.abs(gap - k * unit) <= CAD_SLOT_TOL ? k : 0;
};
function slotRhythm(gaps, rawCadence) {
  const newest = gaps[gaps.length - 1];
  let n = 0;
  while (n < gaps.length && Math.abs(gaps[gaps.length - 1 - n] - newest) <= CAD_SLOT_TOL) n++;
  const run = gaps.slice(gaps.length - n);
  const before = gaps.slice(0, gaps.length - n).slice(-8);
  const m = medianOf(run.slice(-8)), u = before.length ? medianOf(before) : null;
  if (u && (slotMultiple(m, u) || slotMultiple(u, m))) {
    if (n >= CAD_RHYTHM_RUN) return { cadence: m, gaps: run, rhythmFrom: u, runLen: n };
    // a short run of long gaps: skipped slots on the old interval
    if (slotMultiple(m, u)) return { cadence: u, gaps };
  }
  return { cadence: rawCadence, gaps };
}
const MONTH_NAMES_L = { january: 1, february: 2, march: 3, april: 4, may: 5, june: 6,
                        july: 7, august: 8, september: 9, october: 10, november: 11, december: 12 };
function pubDateFromUrl(url) {
  if (!url) return null;
  let m = url.match(/([a-z]+)-(\d{1,2})-(\d{4})/i);                    // ...-august-17-2026
  if (m && MONTH_NAMES_L[m[1].toLowerCase()])
    return `${m[3]}-${String(MONTH_NAMES_L[m[1].toLowerCase()]).padStart(2, "0")}-${String(m[2]).padStart(2, "0")}`;
  m = url.match(/\/(\d{1,2})-([a-z]+)-(\d{4})/i);                      // .../25-march-2026
  if (m && MONTH_NAMES_L[m[2].toLowerCase()])
    return `${m[3]}-${String(MONTH_NAMES_L[m[2].toLowerCase()]).padStart(2, "0")}-${String(m[1]).padStart(2, "0")}`;
  return null;
}

export const lagSamples = {}, timeSamples = {}, dowSamples = {};
for (const p of POLLS) {
  /* A RECORDED publication date beats one parsed out of a URL slug, and until
     now only the slug was read - so the lag was measured for exactly the two
     houses whose URLs happen to carry a date, and every other house fell back
     to the global default having contributed nothing to it. `published` is in
     the schema, was being entered, and was reaching nothing. */
  const pubRaw = p.published || pubDateFromUrl(p.url);
  if (!pubRaw) continue;
  /* `published` may carry a clock time - "2026-07-15T05:00". Take the DATE
     half for the lag and never hand the whole string to Date.parse beside a
     bare date: "2026-07-15T05:00" parses as local midnight-plus-five and
     "2026-07-14" as UTC midnight, so subtracting one from the other measures
     the timezone as well as the gap. Slicing keeps both operands in the same
     frame, which is the only reason the lag stays a whole number of days. */
  const pub = pubRaw.slice(0, 10);
  const clock = /T(\d{2}):(\d{2})/.exec(pubRaw);
  if (clock) (timeSamples[p.pollster] ||= []).push(+clock[1] * 60 + +clock[2]);
  (dowSamples[p.pollster] ||= []).push(new Date(pub + "T00:00:00Z").getUTCDay());
  const d = Math.round((Date.parse(pub) - Date.parse(p.date)) / 86400000);
  // a shared or rolling release URL (Roy Morgan covers 3 waves in one post,
  // Essential cites a report index) produces a nonsense gap – drop those
  if (d < 0 || d > 30) continue;
  (lagSamples[p.pollster] ||= []).push(d);
}

/* One RELEASE per entry, not one row. Two Resolve rows carry the same
   fieldwork start, the same sample, the same 2PP, the same story URL and the
   same publication minute, differing only in a fieldwork end two days apart -
   one release recorded twice. Left in, it put a 2-day gap in a house that
   polls every four weeks and dragged the spread with it. So rows that share a
   publication date are collapsed to the last of them: a house's interval is
   the gap between the things it PUBLISHED. */
const byHouse = {};
/* A PROVISIONAL row (Poll Bludger fallback: second-hand, no `published`)
   stays out of the rhythm's measurement - left in, its missing date broke
   the unbroken published tail and flipped the house onto fieldwork gaps
   for as long as it was live, re-measuring the window (RedBridge ±1 week
   → an exact day, Spectre ±18 → ±2). It still MOVES THE ANCHOR, though:
   the page shows the wave, so the projection must not call its slot
   overdue. The newest one per house is kept aside for that. */
const provLast = {};
for (const p of POLLS) {
  // figures printed within another analysis are no release of this series
  if (p.reprint) continue;
  if (p.provisional) {
    if (!provLast[p.pollster] || p.date > provLast[p.pollster].date) provLast[p.pollster] = p;
    continue;
  }
  const r = (byHouse[p.pollster] ||= []);
  const pub = (p.published || "").slice(0, 10) || null;
  /* the clock rides along with the date, because the panel now SHOWS the
     releases it projects from and an hour is half of what a release time is.
     Recorded values only - never one parsed out of a URL slug, which is a
     date at best and, for the house that publishes three waves in one post,
     not even that */
  const cl = /T(\d{2}):(\d{2})/.exec(p.published || "");
  const mins = cl ? +cl[1] * 60 + +cl[2] : null;
  if (pub && r.length && r[r.length - 1].pub === pub) r[r.length - 1].date = p.date;
  // the release itself, so the date in the list can be the way to it. Rows
  // that collapse into one release share its URL, which is what identified
  // them as one release in the first place.
  else r.push({ date: p.date, pub, mins, url: p.url || null });
}
/* A TRACKED house files no poll row at all, yet the site tracks its releases
   for another panel - SEC Newgate's Mood of the Nation feeds national
   direction, Ipsos's Issues Monitor feeds the issues panel. pollsterRules
   marks them ("tracked": true) so the release calendar can lay their slots
   out beside the polls, labelled for what they are. The rows are minted in
   exactly the shape the poll walk above produces (and ride the same
   measurement code), tagged `tracked` so every poll-cadence consumer can
   keep them out and only the calendar lets them in - the main projections
   say what the poll schedule is, and a direction survey is not one. */
{
  const dirFirms = {};
  for (const w of D.direction || []) if (w.published) (dirFirms[w.pollster] ||= []).push(w);
  for (const firm of Object.keys(dirFirms)) {
    // a poll house's own walk already covers it; and unmarked houses stay out
    if (byHouse[firm] || (D.pollsterRules?.[firm] || {}).tracked !== true) continue;
    const ws = dirFirms[firm].slice().sort((a, b) => String(a.published).localeCompare(String(b.published)));
    const rows = ws.map((w) => {
      const pub = w.published.slice(0, 10);
      const cl = /T(\d{2}):(\d{2})/.exec(w.published);
      return { date: w.date, pub, mins: cl ? +cl[1] * 60 + +cl[2] : null, url: w.url || null };
    });
    rows.tracked = "direction";
    byHouse[firm] = rows;
  }
}
/* Ipsos's releases are PDFs, dated only by what the .build/ipsos-src sidecars
   record about when they appeared - the CDN's last-modified at first fetch
   (uploadedAt), else the PDF's own creation, else when this site's job first
   saw it. One row per release date (a re-uploaded version fetched twice under
   a renamed link shares its date and collapses); the IM_Nat_ name gate keeps
   the bound previous-year volume out, which is not a release in this rhythm. */
{
  const dir = path.join(ROOT, ".build", "ipsos-src");
  if ((D.pollsterRules?.["Ipsos"] || {}).tracked === true && !byHouse["Ipsos"] && fs.existsSync(dir)) {
    const posts = {};
    for (const f of fs.readdirSync(dir)) {
      if (!f.endsWith(".json")) continue;
      try {
        const j = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
        if (j.kind !== "report" || !/^IM_Nat_/.test(path.basename(decodeURIComponent(j.pdf || "")))) continue;
        const at = (j.uploadedAt || j.pdfCreated || j.firstSeenAt || "").slice(0, 10);
        if (at) posts[at] = j.pdf;
      } catch (e) { /* a half-written sidecar is a skip, never a build failure */ }
    }
    const days = Object.keys(posts).sort();
    if (days.length >= CAD_MIN_POLLS) {
      const rows = days.map((d) => ({ date: d, pub: d, mins: null, url: posts[d] || null }));
      rows.tracked = "issues";
      byHouse["Ipsos"] = rows;
    }
  }
}
/* The ECONOMIC-SENTIMENT gauges publish on their own rhythms too - ANZ-Roy
   Morgan consumer confidence weekly, Westpac-MI sentiment, Roy Morgan
   business confidence and NAB's business survey monthly - and the Economic
   sentiment panel's own Release calendar fold is where a reader plans
   around them (RdConfCal; the Latest-polls fold filters them back out).
   Minted like the monitors
   above from the release dates data/confidence.json records, in the same
   row shape, so the one measurement block below decides date vs window for
   them as it does for every house. The series NAME is the row's firm:
   "Roy Morgan Business Confidence" is not the Roy Morgan poll's walk, and
   pollsterRules knows no such firm, so each row also carries its
   where-it-lands-first page itself (siteUrl - the pollCadence push reads
   it in place of a pollsterRules site). No clocks are recorded, so these
   stay untimed; the weekly/monthly weekday habit is sampled like a poll
   house's all the same. */
{
  const CONF_TRACKS = {
    consumer: "ANZ–Roy Morgan Consumer Confidence",
    westpacConsumer: "Westpac–MI Consumer Sentiment",
    business: "Roy Morgan Business Confidence",
    nabBusiness: "NAB Monthly Business Survey",
  };
  const CONF_SITES = {
    consumer: "https://www.roymorgan.com/findings",
    westpacConsumer: "https://www.westpaciq.com.au/economics/",
    business: "https://www.roymorgan.com/findings",
    nabBusiness: "https://www.nab.com.au/news/economy-markets",
  };
  for (const [lane, name] of Object.entries(CONF_TRACKS)) {
    const s = CONF_FILE && CONF_FILE[lane];
    if (!s || !(s.rows || []).length) continue;
    // one release per day: a same-day re-reading keeps the last URL
    const rel = {};
    for (const w of s.rows) if (w && w.date) rel[w.date] = w.url || null;
    const days = Object.keys(rel).sort();
    if (days.length < CAD_MIN_POLLS) continue;
    const rows = days.map((d) => ({ date: d, pub: d, mins: null, url: rel[d] }));
    rows.tracked = "confidence";
    rows.siteUrl = CONF_SITES[lane] || null;
    (dowSamples[name] ||= []).push(...days.map((d) => new Date(d + "T00:00:00Z").getUTCDay()));
    byHouse[name] = rows;
  }
}
export const pollCadence = [];
/* A house's SUB-SERIES - its MRP, or a pooled re-cut of its waves - is
   measured here too, but into a list of its own (subCadence) that only the
   Latest-and-next table reads, where the series sits as a compact row under
   its parent (user call 2026-11-02). Kept out of pollCadence for the reasons
   the skip below gives: the ticker, the release calendar, the scorer and
   the skip-confirm agents all walk pollCadence, and none of them should
   see a second Newspoll- or DemosAU-branded slot.

   The measurement is the plain interval one, with no house machinery: these
   series keep no weekday or hour, are released a handful of times a year,
   and are read off the published sequence whenever every release carries
   its date (at CAD_MIN_POLLS releases the house rule's CAD_PUB_MIN would put
   DemosAU's MRP on fieldwork gaps plus a one-day default lag, when its real
   lag is three weeks). Always a window, never a dated slot: a quarterly
   product's ± is weeks, and a missed window holds its seat rather than
   rolling a whole quarter on. And no summer break: the pooled Newspoll
   quarter came out on 26 Dec 2025, from waves already in hand. */
const SUB_RE = /^(.*\S)\s+\((MRP|pooled)\)$/;
export const subCadence = [];
const subCadenceOf = (firm, rows) => {
  if (rows.length < CAD_MIN_POLLS) return null;
  const allPub = rows.every((r) => r.pub);
  const seq = allPub ? rows.map((r) => r.pub) : rows.map((r) => r.date);
  const gaps = seq.slice(1).map((d, i) => Math.round((Date.parse(d) - Date.parse(seq[i])) / 86400000));
  const g8 = gaps.slice(-8);
  const cadence = medianOf(g8);
  if (!cadence || cadence <= 0) return null;
  const trimmed = [...g8].sort((a, b) => a - b);
  if (trimmed.length >= CAD_SPREAD_TRIM) {
    if (trimmed[trimmed.length - 1] > cadence * (1 + CAD_TRIM_FREAK)) trimmed.pop();
    if (trimmed[0] < cadence * (1 - CAD_TRIM_FREAK)) trimmed.shift();
  }
  const spread = Math.max(1, Math.round((trimmed[trimmed.length - 1] - trimmed[0]) / 2));
  if (spread / cadence > CAD_LOOSE_MAX_REL_SPREAD) return null;
  const ls = lagSamples[firm] || [];
  const start = Math.max(0, rows.length - CAD_SHOW);
  const at = (r) => (r && (allPub ? r.pub : r.date)) || null;
  return {
    pollster: firm, sub: SUB_RE.exec(firm)[1],
    last: seq[seq.length - 1], cadence, loose: true, noSummer: true,
    spread, spreadEarly: Math.max(0, cadence - trimmed[0]), spreadLate: Math.max(0, trimmed[trimmed.length - 1] - cadence),
    basis: allPub ? "published" : "fieldwork",
    lag: allPub ? 0 : (ls.length >= 2 ? medianOf(ls) : CAD_DEFAULT_LAG),
    lagMeasured: allPub ? 0 : ls.length,
    releaseFrom: null, releaseTo: null, releaseMid: null, releaseTimed: 0, releaseVals: null,
    releaseMins: null, releaseDow: null, releaseDowN: 0, declared: [],
    waves: rows.length, site: (D.pollsterRules?.[firm] || {}).site || null,
    skipped: [], skippedMonths: [],
    recent: rows.slice(start).map((r, i) => {
      const from = at(rows[start + i - 1]), to = at(r);
      return { field: r.date, pub: r.pub, mins: r.mins, url: r.url, since: from,
               gap: from && to ? Math.round((Date.parse(to) - Date.parse(from)) / 86400000) : null };
    }),
    gapsUsed: g8.length,
  };
};
for (const [firm, rows] of Object.entries(byHouse)) {
  if (SUB_RE.test(firm)) {
    const c = subCadenceOf(firm, rows);
    if (c) subCadence.push(c);
  }
}
for (const [firm, rows] of Object.entries(byHouse)) {
  const dates = rows.map((r) => r.date).sort();
  /* a NO_AGG series has no "next poll" to project: the quarterly pooled
     Newspoll and its one-off siblings are demographics products, not a
     release rhythm a reader plans around, and the parent's own walk already
     answers when The Australian's polling next lands. Its slot otherwise
     rode every cadence consumer (the table's Next column, the ticker, the
     calendar fold) as a second Newspoll-branded entry. A house's MRP series
     is skipped on the same grounds: a model over months of the house's own
     polling, whose next poll the parent's walk already projects. DemosAU's
     quarterly model became measurable with its fourth release (12 Oct 2026)
     and joined the ticker as "DemosAU (MRP) 78 days (maybe)". */
  if (NO_AGG_HOUSES.has(firm) || /\(MRP\)$/.test(firm)) continue;
  if (dates.length < CAD_MIN_POLLS) continue;
  // the unbroken dated tail – see CAD_PUB_MIN
  let tail = 0;
  while (tail < rows.length && rows[rows.length - 1 - tail].pub) tail++;
  const pubDates = tail > CAD_PUB_MIN ? rows.slice(rows.length - tail).map((r) => r.pub) : null;
  const basis = pubDates ? "published" : "fieldwork";
  // the sequence the interval is measured along, and the date it is projected from
  const seq = pubDates || dates;
  const gaps = seq.slice(1).map((d, i) => Math.round((Date.parse(d) - Date.parse(seq[i])) / 86400000));
  const rawCadence = medianOf(gaps.slice(-8));
  if (!rawCadence || rawCadence <= 0) continue;
  /* Some houses keep a weekday, not just an interval. Newspoll and Resolve
     have published on a Sunday evening every one of the nine times each has
     been dated, Essential and YouGov on a Wednesday. So this is recorded where
     it is a habit rather than a tendency: a weekday that has taken at least
     four fifths of the house's recent dated releases, over at least five of
     them. A house that fails it is projected from its interval alone, which is
     right - DemosAU has published on a Monday, a Friday and a Tuesday, and no
     weekday it keeps is a thing that exists to be found. */
  const ds = (dowSamples[firm] || []).slice(-CAD_RECENT);
  const dowTally = {};
  ds.forEach((v) => (dowTally[v] = (dowTally[v] || 0) + 1));
  const dowTop = Object.entries(dowTally).sort((a, b) => b[1] - a[1])[0];
  const dowHabit = ds.length >= CAD_DOW_MIN && dowTop && dowTop[1] / ds.length >= CAD_DOW_SHARE
    ? Number(dowTop[0]) : null;
  const decl = (D.pollsterRules?.[firm] || {}).release || null;
  /* slots, for a house on a weekday interval - see CAD_SLOT_TOL. The
     month-end and calendar-month rhythms measure their own misses below. */
  const slotted = (decl && decl.dow != null ? decl.dow : dowHabit) != null && !decl?.monthEnd && !decl?.month;
  const rhythm = slotted ? slotRhythm(gaps, rawCadence) : { cadence: rawCadence, gaps };
  const cadence = rhythm.cadence;
  /* A release INSIDE a slot does not move the rhythm: a client-commissioned
     one-off beside the regular tracker (Redbridge's Australia Institute
     extra, 18 Feb 2026, published 17 and 11 days from the monthly waves
     either side) splits one slot's length across two intervals, and measured
     raw both halves read as misses. Two of them alone took RedBridge's
     spread past CAD_MAX_REL_SPREAD - demoting a named day to a window on
     evidence from a slot that never broke. So adjacent below-median gaps
     whose sum IS the median are fused back into the slot they split, and
     the recent-eight window for the spread is cut from the fused list. The
     guards are the test: only a pair BOTH below the median sums to one
     slot's length (two genuine slots sit AT it; a weekly house's pair sums
     to two slots), so a real interval is never collapsed. The interval
     itself keeps the raw-measured median - the fusion repairs the miss
     measurement, not the rhythm. */
  const fused = [];
  const rg = rhythm.gaps;
  for (let i = 0; i < rg.length; i++) {
    if (i + 1 < rg.length && rg[i] < cadence && rg[i + 1] < cadence &&
        Math.abs(rg[i] + rg[i + 1] - cadence) <= 2) {
      fused.push(rg[i] + rg[i + 1]);
      i++;
    } else fused.push(rg[i]);
  }
  // a skipped slot is the slots it spans, the last of them a normal one
  let slotsSkipped = 0;
  const slotGaps = fused.slice(-8).map((g) => {
    const k = slotted ? slotMultiple(g, cadence) : 0;
    slotsSkipped += k ? k - 1 : 0;
    return k ? g - (k - 1) * cadence : g;
  });
  let last = seq[seq.length - 1];
  /* a provisional wave newer than the record anchors the next slot: on the
     published basis at its fieldwork end plus the house's measured lag (its
     publication was never recorded), else at the fieldwork end itself */
  const prov = provLast[firm];
  const lastProvisional = !!prov && prov.date > rows[rows.length - 1].date;
  if (lastProvisional) {
    const pls = lagSamples[firm] || [];
    const plag = basis === "published" ? (pls.length ? Math.round(medianOf(pls)) : CAD_DEFAULT_LAG) : 0;
    last = new Date(Date.parse(prov.date) + plag * 86400000).toISOString().slice(0, 10);
  }
  /* The only way OFF the projection: declared stopped by hand. Silence on
     its own no longer removes a house – an unrecorded release keeps its
     house on the list (the dated slot itself rolls on after a short grace;
     a window holds its seat) until the wave is recorded (see
     CAD_MAX_REL_SPREAD above). */
  if ((D.pollsterRules?.[firm] || {}).stopped) continue;
  const ts = (timeSamples[firm] || []).slice(-CAD_RECENT);
  /* Half the range of the recent slot gaps, a freak least or greatest set
     aside - see CAD_SPREAD_TRIM. Floored at a day: even Roy Morgan's perfect
     7-day cadence still moves a day either side on publication. */
  const trimmed = [...slotGaps].sort((a, b) => a - b);
  if (trimmed.length >= CAD_SPREAD_TRIM) {
    if (trimmed[trimmed.length - 1] > cadence * (1 + CAD_TRIM_FREAK)) trimmed.pop();
    if (trimmed[0] < cadence * (1 - CAD_TRIM_FREAK)) trimmed.shift();
  }
  let spread = Math.max(1, Math.round((trimmed[trimmed.length - 1] - trimmed[0]) / 2));
  /* The misses don't fall equally either side of the interval. A house slips
     a wave LATE far more readily than it brings one forward, and in the
     current record literally so: every weekday house's off-median intervals
     are long ones, none short. Half the range cannot say that, so the two
     sides are booked separately too - the panel can then state "or the
     Sunday after" instead of pretending an early Sunday has any precedent.
     NOT floored like spread: a zero is exactly the signal being carried. */
  let spreadEarly = Math.max(0, cadence - trimmed[0]);
  let spreadLate = Math.max(0, trimmed[trimmed.length - 1] - cadence);
  /* Tight enough to name a DAY, or only a window?

     This used to be one test with one outcome: fail it and the house vanished
     from the panel entirely. DemosAU is why that was wrong. It had polled nine
     times, was active, and its own record projected the next fieldwork ending
     7 Aug ± 15 days - a window that contained the wave it actually filed on 20
     Aug. The panel knew, and threw the house away for being ±15 rather than
     ±3, so a reader saw a list that silently claimed to be the whole field.

     So the strict test now decides the FORM of the entry, not whether there is
     one. Inside it, a date. Outside it but still on a rhythm, the window the
     data actually supports - which is a real forecast, just a wider one. Past
     LOOSE_MAX there is no rhythm left to state and the house is dropped, which
     is where "we don't know" is the honest answer. */
  /* A CALENDAR-MONTH rhythm (DemosAU): one wave each month on no pattern of
     day, so the window is the month itself - measured as an interval, the
     median's ± always spills past the month's ends, which the rhythm rules
     out. Declared, not inferred: the points sit inside months well enough
     but nothing in the data marks the month as the unit. Implies loose. */
  const calMonth = !!decl?.month;
  /* ...and WHERE inside the month: the day-of-month range the house has
     actually filed on, measured over the same published sequence the
     intervals were. Nothing declares it - it re-measures itself every build
     as the record grows, so an early-January outlier widens it and a steady
     run keeps it narrow. A day-of-month window alone is not compatible with
     the recency of the last release: the next window's open also has to
     respect the shortest elapsed gap between releases in this same sequence. */
  const calDays = !calMonth ? null : (() => {
    const ds = seq.map((d) => Number(d.slice(8, 10)));
    return [Math.min(...ds), Math.max(...ds)];
  })();
  const minPubGap = calMonth ? Math.min(...gaps) : null;
  /* A MONTH-END rhythm (RedBridge/Accent): the house's weekday nearest each
     month's last day - see npMonthEndSlot in np-project.js, run here
     through NP_MONTH_END_SLOT so the rule measured is the rule projected.
     Declared (release.monthEnd), but its precision is MEASURED: the rule is
     replayed along the published sequence, each release against the slot
     the one before it named, and the ± comes from those misses. A miss of
     two weeks or more (CAD_ME_BREAK) is not imprecision in the rule but a
     wave belonging to another month-end altogether - a summer break, the
     house's pre-2026 schedule - so breaks are set aside from the ±, and more
     than CAD_ME_MAX_BREAKS of them in the last eight means the rule is not
     holding and the interval projection stands in. It also needs the
     published basis and a weekday to aim at. */
  const meDow = decl && decl.dow != null ? decl.dow : dowHabit;
  let monthEnd = !!decl?.monthEnd && !calMonth && basis === "published" && meDow != null;
  let monthEndKept = null, monthEndN = null;
  if (monthEnd) {
    /* Each release against the slot its anchor named - where the anchor is
       the last release that KEPT the rhythm. A release that falls short of
       the slot while the next one lands on it exactly is an extra inside the
       slot (the Australia Institute wave of 18 Feb 2026, filed between the
       1 Feb and 1 Mar monthlies): skipped, anchor kept - the same repair the
       interval gaps get from the fusion above. */
    const off = (d, anchor) =>
      Math.round((Date.parse(d) - NP_MONTH_END_SLOT(Date.parse(anchor), meDow)) / 86400000);
    const all = [];
    let anchor = seq[0];
    for (let i = 1; i < seq.length; i++) {
      const r = off(seq[i], anchor);
      if (r < 0 && i + 1 < seq.length && off(seq[i + 1], anchor) === 0) continue;
      all.push(r);
      anchor = seq[i];
    }
    const res = all.slice(-8);
    const kept = res.filter((r) => Math.abs(r) < CAD_ME_BREAK).sort((a, b) => a - b);
    if (res.length - kept.length > CAD_ME_MAX_BREAKS || kept.length < CAD_SPREAD_TRIM) monthEnd = false;
    else {
      monthEndKept = res.filter((r) => r === 0).length;
      monthEndN = res.length;
      spread = Math.max(1, Math.round((kept[kept.length - 1] - kept[0]) / 2));
      spreadEarly = Math.max(0, -kept[0]);
      spreadLate = Math.max(0, kept[kept.length - 1]);
    }
  }
  const rel = spread / cadence;
  const dated = rel <= CAD_MAX_REL_SPREAD && !calMonth;
  if (!dated && !calMonth && rel > CAD_LOOSE_MAX_REL_SPREAD) continue;
  const ls = lagSamples[firm] || [];
  /* A DECLARED schedule, where the data cannot measure one the house plainly
     keeps. It is not a nicer default - it is a claim entered by hand in
     pollsterRules, carried through labelled, and meant to be deleted once
     enough `published` values exist to measure the same thing. */
  const declMins = decl && /^\d{1,2}:\d{2}$/.test(decl.time || "")
    ? Number(decl.time.split(":")[0]) * 60 + Number(decl.time.split(":")[1]) : null;
  /* eveningBefore (pollsterRules.release.eveningBefore): the wave is
     readable the EVENING BEFORE its canon stamp - News24's wave drops ~9pm
     Tuesday while the byline the next morning says 5:00AM, having been
     rewritten overnight. Canon `published` stays the final byline (the
     restamp leg in extract-news24.mjs keeps that true even for a wave the
     drop-eve comb files), so everything measured here keeps saying
     Wednesday; this datum is how the projection (np-project) shows what a
     reader can actually act on - "Tuesday 9pm" - beside the canon record. */
  const eveMins = decl && /^\d{1,2}:\d{2}$/.test(decl.eveningBefore || "")
    ? Number(decl.eveningBefore.split(":")[0]) * 60 + Number(decl.eveningBefore.split(":")[1]) : null;
  const releaseDow = calMonth ? null : (decl && decl.dow != null ? decl.dow : dowHabit);
  const timed = ts.length >= 5;
  /* The SPAN is taken with one sample trimmed off each end once there are
     enough to spare. Newspoll files at 8pm ten times in twelve, 9pm twice, and
     once - a real release, 19 Jan 2026 - at 7:11am on a Monday. Taken raw the
     span is "7am-9pm", which is too wide to print, so the label fell back to
     the median and called an evening house "8 pm" as if that were the whole
     habit. Trimming one each side keeps a habit's genuine width (8-9pm) while
     a single stray, early or late, waits out its window instead of setting
     the span. The median (releaseMid/releaseMins) is left on the full set: it
     is robust already, and it is the value the panel decides on. */
  const tsSorted = ts.slice().sort((a, b) => a - b);
  const tsSpan = tsSorted.length >= CAD_TRIM_MIN ? tsSorted.slice(1, -1) : tsSorted;
  /* A scheduled house files AT a clock time, so its recorded times form a
     few tight clusters, not a spread: YouGov is 5am twelve times and 6am
     twice and never once between them, which the label must be able to say
     as "5 or 6 am" instead of a 5-6am span that claims filings that have
     never happened. An anchor has to be SEEN twice - a single observation
     at an exact time is a sample of a scattered habit (Roy Morgan's
     afternoons), not evidence of a scheduled one; Resolve's near-6pm blog
     stamps cluster the same way as jitter around one anchor, not as
     several, and are likewise excluded from the discrete form. A paragraph
     break at more than four minutes between neighbours splits a cluster;
     centres ship rounded to five minutes, the filing precision a scheduled
     release actually keeps. The label, not this row, decides whether the
     anchors displace the span. */
  const RELEASE_ANCHOR_GAP = 4;
  const clusters = [];
  for (const m of tsSpan) {
    const lastC = clusters[clusters.length - 1];
    if (lastC && m - lastC[lastC.length - 1] <= RELEASE_ANCHOR_GAP) lastC.push(m);
    else clusters.push([m]);
  }
  const releaseVals = clusters.length >= 2 && clusters.length <= 3 && clusters.every((c) => c.length >= 2)
    ? clusters.map((c) => Math.round(c.reduce((a, b) => a + b, 0) / c.length / 5) * 5)
    : null;
  pollCadence.push({
    pollster: firm,
    // a tracked-release house ("direction" | "issues"): the calendar lets it
    // in labelled, every poll projection keeps it out (np-project's gate)
    ...(rows.tracked ? { tracked: rows.tracked } : {}),
    last,
    // the anchor is a provisional wave's ESTIMATED publication, not a record
    ...(lastProvisional ? { lastProvisional: true } : {}),
    cadence,
    loose: !dated,
    spread,
    spreadEarly,
    spreadLate,
    basis,
    /* A publication-based projection is anchored on the last publication and
       steps a whole interval to the next one, so there is no lag left to add -
       it is already inside the number. Zeroed rather than special-cased in the
       view, which does the same arithmetic either way. */
    lag: basis === "published" ? 0 : (ls.length >= 5 ? medianOf(ls) : CAD_DEFAULT_LAG),
    lagMeasured: basis === "published" ? 0 : (ls.length >= 5 ? ls.length : 0),
    /* What time of day the house actually files, where enough releases have
       been timed to call it a habit - same five-sample gate the lag uses, for
       the same reason. Reported as the observed SPAN rather than an average:
       YouGov has filed at 5am and 6am and never between, and the span's
       bounds are the honest shape only where the times really do run across
       it (Roy Morgan); where they cluster on exact anchors, releaseVals
       carries those and the label says "5 or 6 am" instead. Minutes past
       midnight, house local time - which is eastern, and is not converted
       for the reader's own zone because the release schedule is a fact about
       the publisher, not about the reader. */
    releaseFrom: timed ? Math.min(...tsSpan) : declMins,
    releaseTo: timed ? Math.max(...tsSpan) : declMins,
    // the middle as well as the ends: one late release should not be allowed
    // to widen a house's stated hour into something it almost never does
    releaseMid: timed ? medianOf(ts) : declMins,
    releaseTimed: timed ? ts.length : 0,
    // 2-3 exact filing times, each observed at least twice, else null
    releaseVals: timed ? releaseVals : null,
    /* The one clock reading the panel decides ON, as opposed to the ones it
       prints: minutes past midnight, eastern, of the moment a wave is expected
       to be out. Null where the house has never been timed, and the panel then
       gives it the whole day rather than inventing an hour for it. */
    releaseMins: timed ? medianOf(ts) : declMins,
    releaseDow,
    releaseDowN: releaseDow == null ? 0 : (decl && decl.dow != null ? 0 : dowTop[1]),
    // which parts of this are stated rather than measured, so the panel can say so
    declared: decl ? [decl.dow != null && "day", declMins != null && !timed && "hour",
      calMonth && "calendar-month rhythm", monthEnd && "month-end rhythm",
      eveMins != null && "evening-before availability"].filter(Boolean) : [],
    // the wave readable the evening BEFORE its canon stamp (declared; see above)
    ...(eveMins != null ? { eveningBeforeMins: eveMins } : {}),
    /* the month-end rule and how many of the last monthEndN releases it
       named exactly - the panel's foot says so instead of quoting a median
       interval the projection no longer steps by */
    ...(monthEnd ? { monthEnd: true, monthEndKept, monthEndN } : {}),
    /* The month itself is the projection, not a median ± spread: npProject's
       window is the measured day-of-month range (calDays) of the month
       after the last wave, with the bare 1st-to-last month as its fallback.
       minPubGap keeps that day-of-month bracket compatible with the shortest
       elapsed interval between releases in the same sequence. */
    ...(calMonth ? { calMonth: true, calDays, minPubGap } : {}),
    waves: dates.length,
    // the house's own release index, so a reader can go and check - a
    // tracked confidence series carries its page on the rows themselves,
    // pollsterRules knowing no such firm
    site: rows.siteUrl || (D.pollsterRules?.[firm] || {}).site || null,
    /* Slots confirmed absent AT THE PUBLISHER by the house's skip-confirm
       agent (pollsterRules.skippedSlots), where one exists. The projection
       rolls straight past them instead of holding the slot open as
       "(or N days ago)" for a release the agent verified was never filed. */
    skipped: (D.pollsterRules?.[firm] || {}).skippedSlots || [],
    /* The month-grain counterpart for calendar-month houses
       (pollsterRules.skippedMonths, "YYYY-MM" of the SLOT month confirmed
       absent); only meaningful beside calMonth above. */
    skippedMonths: (D.pollsterRules?.[firm] || {}).skippedMonths || [],
    /* The releases behind the projection, most recent last, so the panel can
       show its working rather than asking to be believed. The interval is the
       gap between FIELDWORK ends - the same quantity the median is taken over
       - and the publication date and hour are carried beside it where the
       release recorded one. */
    recent: (() => {
      /* The interval is measured against the release BEFORE this one in the
         house's record, not the one below it in this list. Taken within the
         slice, the oldest line had no predecessor to measure from and showed
         nothing - so a list of five releases reported four intervals when a
         fifth was sitting right there, one row further back than the panel
         happens to print. `since` carries what each was measured from, which
         is the only way the bottom line's interval can be checked at all. */
      const start = Math.max(0, rows.length - CAD_SHOW);
      // measured along the same sequence the median was taken over, or the
      // column would quietly disagree with the line underneath it
      const at = (r) => (r && (basis === "published" ? r.pub : r.date)) || null;
      return rows.slice(start).map((r, i) => {
        const from = at(rows[start + i - 1]), to = at(r);
        return {
          field: r.date, pub: r.pub, mins: r.mins, url: r.url,
          since: from,
          gap: from && to ? Math.round((Date.parse(to) - Date.parse(from)) / 86400000) : null,
        };
      });
    })(),
    // how many intervals the median and the spread were actually taken over,
    // which is more than the panel shows and should not be implied otherwise
    gapsUsed: slotGaps.length,
    // releases the slot count set aside inside those gaps (CAD_SLOT_TOL)
    ...(slotsSkipped ? { slotsSkipped } : {}),
    /* a schedule change believed on a run of CAD_RHYTHM_RUN: the interval it
       left and the release the new one is measured from */
    ...(rhythm.rhythmFrom ? { rhythmFrom: rhythm.rhythmFrom, rhythmSince: seq[seq.length - 1 - rhythm.runLen] } : {}),
  });
}
pollCadence.sort((a, b) => a.cadence - b.cadence);
