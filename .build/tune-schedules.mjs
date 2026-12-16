#!/usr/bin/env node
/* Schedule tuner — rewrites the poll updaters' cron windows from the houses'
   own recorded release times.

   Each house's caller workflow (.github/workflows/<house>-update.yml) used to
   carry a hand-written cron block, tuned once from whatever the release habit
   looked like the day it was written. Habits drift: Roy Morgan filed at
   16:17–16:30 when its block was written and 15:56 on 2026-09-21; the block
   didn't move, so the first check after that release was 40 minutes late. This
   script measures the habit afresh from data/polls.json — the `published`
   clock times the extractors stamp on every wave — and regenerates the block,
   so the schedule follows the house instead of the other way round.

   What it reads, per house (the same rules gen-data's "Next expected polls"
   uses, so the site and the scheduler never disagree about a house's habit):
     * weekday habit — a weekday that took >= CAD_DOW_SHARE of the last
       CAD_RECENT dated releases, over at least CAD_DOW_MIN of them; a declared
       pollsterRules.<house>.release.dow overrides the measurement, as it does
       on the site
     * release hours — the clock times of the last RECENT_TIMED releases on
       that weekday (all recent releases, for a house with no weekday). Two
       rows that share a publication minute are one release, not two.
     * pollsterRules.<house>.stopped — a stopped house keeps only a daily sweep

   What it writes, per workflow, between the two marker comments
   `# tune-schedules:begin` / `# tune-schedules:end` inside `on.schedule:`
   (everything outside the markers is hand-authored and left alone — the
   Essential skip-confirm slot, the DemosAU hourly pending gate):
     * release window (dense mode) — every DENSE_STEP minutes from PRE_ROLL
       before the EARLIEST recent release to TAIL after the latest habitual one
       (the single latest is set aside once there are enough samples, but the
       window still reaches 20 min past it). GitHub's scheduler runs late
       under load and skips the odd slot outright (it dropped the whole
       2026-09-14 Roy Morgan window), so the window is a comb, not a point.
     * sparse mode — the same window as three checks (start, +30 min past the
       end, +2.5 h past it), for a house whose EXTRACTOR lags the release:
       Newspoll's reads free secondary coverage, which trails the embargo by
       hours to days, so a 10-minute comb at the embargo would find nothing.
     * follow-ups — on the hour for FOLLOW_HOURS after the window, then a late-
       evening backstop; next day at the sweep hour and 19:00; and a daily sweep
       at the house's long-standing morning hour for off-pattern releases.
     * no weekday habit (DemosAU's calendar-month rhythm, Spectre's quarterly)
       — three daily checks bracketing the recent release hours, plus the sweep.

   Cron is UTC and the habit is eastern (Australia/Sydney, DST-observing), so
   the offset in force when the script runs is what converts them. That drifts
   by an hour at each DST change; schedule-tune.yml re-runs weekly for exactly
   that reason, and the header comment it writes records the offset used.

   The same slots also go to .build/dispatch-clock/schedule.json in eastern
   wall-clock time (plus FIXED_SLOTS, the daily ledgers that have no release
   habit), for the external clock (.build/dispatch-clock/): GitHub's
   own scheduler ran these combs 2–5 hours late at the median in Sep 2026 and
   dropped the whole Roy Morgan window on both 14 and 21 Sep, while a
   workflow_dispatch starts within seconds. The cron blocks stay as the
   backup. The table carries no UTC offset, so DST never changes it.

   Usage:
     node .build/tune-schedules.mjs            dry run — print each block + diff status
     node .build/tune-schedules.mjs --apply    rewrite the blocks and the dispatch table
     node .build/tune-schedules.mjs --check    exit 1 if a block or the table is out of date
     POLLS_JSON=<path>  read another dataset (tests); WORKFLOWS_DIR and
     DISPATCH_TABLE likewise.
     TUNE_NOW=<ISO instant>  pin the clock (tests: the offset and the header). */

import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";

// ---- policy ---------------------------------------------------------------
const CAD_RECENT = 12;        // dated releases the weekday habit is judged over
const CAD_DOW_MIN = 5;        // ...at least this many before a weekday can be a habit
const CAD_DOW_SHARE = 0.8;    // ...and the share of them that must share it
const RECENT_TIMED = 8;       // timed releases the hour window is measured over
const TRIM_MIN = 6;           // ...set the single latest aside once there are this many
const PRE_ROLL = 10;          // minutes before the earliest recent release the comb starts
const TAIL = 60;              // minutes past the trimmed-latest release it keeps combing
const RAW_TAIL = 20;          // ...and never less than this past the untrimmed latest
const DENSE_STEP = 10;        // comb spacing, minutes (GitHub's floor is 5)
const DENSE_MAX = 20;         // comb slots before the spacing widens
const FOLLOW_HOURS = 3;       // hourly follow-ups after the window
const LATE_BACKSTOP = "22:30";// evening backstop after the follow-ups
const NEXT_DAY_EVENING = "19:00";
const SPARSE_OFFSETS = [30, 150]; // minutes past the window end, sparse mode

const TZ = "Australia/Sydney";
const MARK_BEGIN = "# tune-schedules:begin";
const MARK_END = "# tune-schedules:end";
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/* One entry per caller workflow. `houses` are pollster names exactly as
   data/polls.json spells them (an MRP series is a different name and is
   deliberately not listed: a quarterly MRP would drag a monthly house's
   window). `sweep` is the house's long-standing daily morning check, kept as
   the catch-all; `mode` picks the window shape (see header); `step` widens
   the comb for an extractor whose run is expensive; `chaseOutliers: false`
   ends the comb at the trimmed-latest release instead of reaching past the
   single latest one; `phase` shifts every weekday slot by that many minutes.

   WHY PHASES: until 2026-09-25 every writer shared one GitHub concurrency
   group (main-writers), and GitHub keeps at most ONE job waiting in a group
   — a third arrival CANCELS the older waiting one ("Canceling since a
   higher priority waiting request for main-writers exists"). Writers now
   queue per house, so shared minutes no longer cost runs, but the phases
   stay: they spread the load, and the audit below still refuses a schedule
   in which three runs of any ONE group share a minute. */
const TARGETS = [
  // `slip`: a lighter comb (every N min) over the same hours on the day after
  // the habit day. Roy Morgan's 2026-09-29 release came on a Tuesday (15:25)
  // and waited 3.7 h for the next-day 19:00 check; ~1 release in 16 slips a
  // day for these two, and a slip-day comb is a handful of 30-second runs.
  { workflow: "roymorgan-update.yml", houses: ["Roy Morgan"], mode: "dense", sweep: "06:00", phase: 0, slip: 20 },
  { workflow: "resolve-update.yml", houses: ["Resolve"], mode: "dense", sweep: "07:00", phase: 0, slip: 20 },
  // Until 2026-10-05 each run was a ~10-minute full crawl of
  // essentialreport.com.au, so the comb was coarse (every 30 min). The crawl
  // is incremental now (seconds for a quiet or release-night run; a full
  // crawl weekly), so it combs like the rest. It still stops at the habitual
  // hour; the hourly follow-ups cover the occasional late file. Its daily
  // sweep sits AFTER the morning cluster (a long holder of the writers queue
  // in the middle of it once got np-score cancelled). Its report page can
  // trail the charts by hours, so a late-morning comb covers that second drop.
  { workflow: "essential-update.yml", houses: ["Essential"], mode: "dense", sweep: "07:45",
    chaseOutliers: false, phase: 0, lateReport: { window: ["08:00", "12:00"], step: 30 } },
  // shares its Sunday evening with Resolve: phased 5 min off Resolve's comb
  { workflow: "redbridge-update.yml", houses: ["RedBridge/Accent"], mode: "dense", sweep: "07:20",
    // evening PDF drops — the standing second daily check
    extraDaily: ["18:15"], phase: 5 },
  // secondary coverage lags the Sunday-evening embargo by hours to days
  { workflow: "newspoll-update.yml", houses: ["Newspoll"], mode: "sparse", sweep: "06:10", phase: 2 },
  // The Infogram watchdog: DETECTS a wave from the anonymous slug at the
  // embargo itself (a 10-second job), so it combs the habitual hour itself
  // — figures land through the extractor, not here.
  { workflow: "newspoll-watch.yml", houses: ["Newspoll"], mode: "watch", phase: 4 },
  // fortnightly Wednesday ~05:00 on the STAMP; the wave itself is readable
  // from ~9pm TUESDAY (News24 shows a 21:00 byline, then its CMS rewrites it
  // overnight to next-morning 5:00AM — the canon stamp). `eve` combs the
  // drop evening: the Wednesday comb stays as the post-rewrite net, and
  // extract-news24.mjs's restamp leg turns any provisional 9pm stamp the eve
  // files back into the final byline once it lands. Essential's Wednesday
  // comb ends by ~02:00.
  { workflow: "news24-update.yml", houses: ["YouGov"], mode: "dense", sweep: "06:20", phase: 3,
    // `at`: exact minutes straight after the 9pm byline, unphased, so a wave is
    // read within minutes of landing rather than at the next 20-minute slot
    eve: { window: ["20:50", "23:30"], step: 20, at: ["21:01", "21:03", "21:05", "21:08"] } },
  // the daily 07:05 sweep stays hand-authored in the file (the run gate
  // names its cron string), so the tuner adds the bracketing checks only
  // `medianComb`: a house with no weekday still has a habitual HOUR — Capital
  // Brief's DemosAU articles land 08:30–08:51 — and since 2026-10-05 the wave
  // files from that article (extract-demosau.mjs), so the hour gets a daily
  // 10-minute comb [median-10, median+60] beside the bracketing checks.
  { workflow: "demosau-update.yml", houses: ["DemosAU"], mode: "dense", medianComb: [-10, 60] },
  { workflow: "spectre-update.yml", houses: ["Spectre Strategy"], mode: "dense", sweep: "06:50" },
  { workflow: "foxhedgehog-update.yml", houses: ["Fox & Hedgehog"], mode: "dense", sweep: "06:35" },
  // The two houses with no voting intention, combed through their weekday
  // office hours (mode "weekdays"): until 2026-10-06 each had one evening
  // cron line, which GitHub ran 4–9 hours late, so a report up at 4pm sat
  // until the small hours. Each quiet run ends at its probe in seconds
  // (poll-agent.yml's `probe`), so a 20-minute comb is cheap.
  // SEC Newgate's hours are measured from the upload stamps on its direction
  // rows (rows: "direction"): Mon–Wed so far, 11:16–17:24.
  { workflow: "secnewgate-update.yml", houses: ["SEC Newgate"], rows: "direction", mode: "weekdays", step: 20 },
  // Ipsos keeps no publication stamp (nothing in data/ dates a report), so
  // its hours are declared: the national reports' first-upload Last-Modified
  // stamps in 2026 read 11:43–16:34 Sydney, every one on a weekday (Feb–Sep;
  // June's re-uploaded v4 set aside). Recheck them when the comb misses.
  { workflow: "ipsos-update.yml", houses: ["Ipsos"], window: ["11:43", "16:34"], mode: "weekdays", step: 20 },
  // EMRS only dates its reports (both 2026 waves carry a date, no clock
  // time), so like Ipsos its hours are declared: a Hobart business posts in
  // office hours. The caller's hand-authored evening line covers a release
  // landing on a weekend (both 2026 waves did — a Friday and a Saturday).
  { workflow: "emrs-update.yml", houses: ["EMRS (Tas)"], window: ["09:00", "17:30"], mode: "weekdays", step: 20 },
];

// ---- helpers --------------------------------------------------------------
const hm = (mins) => `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
const toMins = (s) => { const [h, m] = s.split(":").map(Number); return h * 60 + m; };
const medianOf = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null;
};
const floorTo = (m, step) => Math.floor(m / step) * step;
const ceilTo = (m, step) => Math.ceil(m / step) * step;

/* Eastern offset (minutes east of UTC) in force at `now`. Intl is the only
   DST table node ships; the parts round-trip below is how a wall clock is
   read out of it without a date library. */
function easternOffsetMinutes(now) {
  const f = new Intl.DateTimeFormat("en", {
    timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  });
  const p = Object.fromEntries(f.formatToParts(now).map((x) => [x.type, x.value]));
  const local = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return Math.round((local - now.getTime()) / 60000);
}

// ---- measure the habit ----------------------------------------------------
function measure(data, house, rows = "polls") {
  const rules = data.pollsterRules?.[house] || {};
  // one release per publication minute (see gen-data's byHouse collapse)
  const seen = new Set();
  const releases = [];
  for (const p of data[rows] || []) {
    if (p.pollster !== house || !p.published) continue;
    if (seen.has(p.published)) continue;
    seen.add(p.published);
    const clock = /T(\d{2}):(\d{2})/.exec(p.published);
    releases.push({
      pub: p.published,
      date: p.published.slice(0, 10),
      dow: new Date(p.published.slice(0, 10) + "T00:00:00Z").getUTCDay(),
      mins: clock ? +clock[1] * 60 + +clock[2] : null,
    });
  }
  releases.sort((a, b) => (a.pub < b.pub ? -1 : a.pub > b.pub ? 1 : 0));

  const decl = rules.release || null;
  const recentDated = releases.slice(-CAD_RECENT);
  const tally = {};
  for (const r of recentDated) tally[r.dow] = (tally[r.dow] || 0) + 1;
  const top = Object.entries(tally).sort((a, b) => b[1] - a[1])[0];
  const measuredDow = recentDated.length >= CAD_DOW_MIN && top && top[1] / recentDated.length >= CAD_DOW_SHARE
    ? Number(top[0]) : null;
  const calMonth = !!decl?.month;
  const dow = calMonth ? null : (decl && decl.dow != null ? decl.dow : measuredDow);
  const dowEvidence = dow == null ? null
    : decl && decl.dow != null ? "declared in pollsterRules"
    : `${top[1]}/${recentDated.length} recent dated releases`;

  // the hour window: recent timed releases on the habit weekday (all of them
  // where there is no weekday to keep)
  const timedPool = releases.filter((r) => r.mins != null && (dow == null || r.dow === dow));
  const timed = timedPool.slice(-RECENT_TIMED);
  const declMins = decl && /^\d{1,2}:\d{2}$/.test(decl.time || "") ? toMins(decl.time) : null;
  let from = null, to = null, rawTo = null, span = null;
  if (timed.length) {
    const ms = timed.map((r) => r.mins).sort((a, b) => a - b);
    const trim = ms.length >= TRIM_MIN;
    /* The comb's start is the EARLIEST recent release, untrimmed: an early
       file is exactly what a schedule exists to catch, and one no-op slot is
       all a stray early reading costs. The end sets the single latest aside
       once there are enough samples. A house with no weekday to keep is
       bracketed daily, so there the start is trimmed too — DemosAU's record
       holds a midnight and an 8.30pm that would otherwise stretch three
       daily checks across the whole day. */
    from = trim && dow == null ? ms[1] : ms[0];
    rawTo = ms[ms.length - 1];
    to = trim ? ms[ms.length - 2] : rawTo;
    span = [ms[0], rawTo];
  } else if (declMins != null) {
    from = to = rawTo = declMins;
    span = [declMins, declMins];
  }
  return {
    house, stopped: !!rules.stopped, calMonth, dow, dowEvidence,
    from, to, rawTo, span, timedN: timed.length,
    timedFrom: timed.length ? timed[0].pub : null,
    timedTo: timed.length ? timed[timed.length - 1].pub : null,
    hourEvidence: timed.length ? `last ${timed.length} timed releases` : declMins != null ? "declared in pollsterRules" : null,
    median: timed.length ? medianOf(timed.map((r) => r.mins)) : declMins,
  };
}

/* A house whose release hours are declared on its TARGETS entry (`window`:
   [earliest, latest]), not measured: nothing in data/ stamps its releases. */
function declared(house, [a, b]) {
  const from = toMins(a), to = toMins(b);
  return { house, stopped: false, calMonth: false, dow: null, dowEvidence: null,
    from, to, rawTo: to, span: [from, to], timedN: 0, timedFrom: null, timedTo: null,
    hourEvidence: "declared in tune-schedules TARGETS", median: medianOf([from, to]) };
}

// ---- lay out slots (eastern local) ----------------------------------------
/* A slot is { dow: 0-6 | null (daily), mins, label }. Labels are what the
   generated comments say; the same label on adjacent slots merges them. */
function layout(target, m) {
  const slots = [];
  const add = (dow, mins, label) => {
    if (mins < 0 || mins >= 1440) return; // fell off the day — the next-day/daily checks cover it
    slots.push({ dow, mins, label });
  };
  const daily = (hhmm, label) => add(null, toMins(hhmm), label);
  const notes = [];

  if (target.sweep) daily(target.sweep, "daily sweep");
  for (const t of target.extraDaily || []) daily(t, "daily sweep");

  if (m.stopped) {
    notes.push(`${m.house} is declared stopped (pollsterRules.stopped): daily sweep only`);
    return { slots, notes };
  }
  if (m.from == null) {
    notes.push(`${m.house}: no timed releases recorded and no declared hour — sweep only`);
    return { slots, notes };
  }

  if (target.mode === "weekdays") {
    // Mon–Fri, every `step` minutes from PRE_ROLL before the earliest release
    // to RAW_TAIL past the latest (untrimmed: the record is short and an
    // outlier hour is exactly the one to catch), then two hourly follow-ups
    // and the late backstop; the daily sweep covers a weekend upload
    const step = target.step || DENSE_STEP;
    const lo = floorTo(m.span[0] - PRE_ROLL, step), hi = ceilTo(m.span[1] + RAW_TAIL, step);
    const firstHour = ceilTo(hi + 1, 60);
    for (let d = 1; d <= 5; d++) {
      for (let t = lo; t <= hi; t += step) add(d, t, `weekday release hours, every ${step} min`);
      for (let i = 0; i < 2; i++) add(d, firstHour + i * 60, "follow-up");
      if (toMins(LATE_BACKSTOP) > firstHour + 60) add(d, toMins(LATE_BACKSTOP), "late backstop");
    }
    return { slots, notes };
  }

  const start = Math.max(0, floorTo(m.from - PRE_ROLL, DENSE_STEP));
  const chase = target.chaseOutliers !== false && m.dow != null;
  const end = Math.min(1439, ceilTo(chase ? Math.max(m.to + TAIL, m.rawTo + RAW_TAIL) : m.to + TAIL, DENSE_STEP));

  if (m.dow == null) {
    // no weekday: bracket the recent hours every day of the week
    add(null, start, "release hours (no weekday habit)");
    add(null, floorTo(m.median, DENSE_STEP), "release hours (no weekday habit)");
    add(null, end, "release hours (no weekday habit)");
    if (target.medianComb) {
      const [lo, hi] = target.medianComb;
      for (let t = floorTo(m.median + lo, DENSE_STEP); t <= ceilTo(m.median + hi, DENSE_STEP); t += DENSE_STEP)
        add(null, t, "the habitual hour, every 10 min");
    }
    notes.push(`${m.house}: no weekday habit${m.calMonth ? " (calendar-month rhythm)" : ""} — daily checks at ${hm(start)}, ${hm(floorTo(m.median, DENSE_STEP))}, ${hm(end)}`);
    return { slots, notes };
  }

  const d = m.dow, next = (d + 1) % 7;
  const ph = target.phase || 0;
  const add0 = add;
  // every weekday slot from here on carries the workflow's phase
  const addP = (dow, mins, label) => add0(dow, mins + ph, label);
  if (target.mode === "watch") {
    // a detector, not an extractor: a 10-second job, so it can afford to sit
    // on the embargo itself and re-check every 20 min until just past the
    // latest habitual hour — nothing after that, the daily catch-all covers it
    for (let t = m.from; t <= m.to + 30; t += 20) addP(d, t, "watch: the habitual hour, every 20 min");
    return { slots, notes };
  }
  let lastSlot = start;
  if (target.mode === "dense") {
    let step = target.step || DENSE_STEP;
    while ((end - start) / step + 1 > DENSE_MAX) step += 5;
    for (let t = start; t <= end; t += step) { addP(d, t, `release window, every ${step} min`); lastSlot = t; }
  } else {
    addP(d, start, "release window (sparse: the extractor lags the release)");
    for (const off of SPARSE_OFFSETS) { lastSlot = ceilTo(end + off, DENSE_STEP); addP(d, lastSlot, "release window (sparse: the extractor lags the release)"); }
  }
  // the slip day: the same hours, a lighter comb (see `slip` on TARGETS)
  if (target.slip && target.mode === "dense")
    for (let t = start; t <= end; t += target.slip) addP(next, t, `slip day (a release a day late), every ${target.slip} min`);
  // the drop eve (`eve` on TARGETS): the release is readable the EVENING
  // BEFORE its stamped date (YouGov's wave drops ~9pm Tuesday; News24's CMS
  // rewrites the byline to the stamped 5:00AM overnight, which is what the
  // Wednesday habit measurement keeps seeing). Comb the eve on a declared
  // window; canon stamps stay the final byline via extract-news24.mjs's
  // restamp leg, so the habit measurement is never polluted by them.
  if (target.eve?.window && target.mode === "dense") {
    const eve = (d + 6) % 7;
    for (let t = toMins(target.eve.window[0]); t <= toMins(target.eve.window[1]); t += target.eve.step)
      addP(eve, t, `drop eve (files ~9pm the evening before its stamped date), every ${target.eve.step} min`);
    for (const t of target.eve.at || []) add0(eve, toMins(t), "drop eve, straight after the 9pm byline");
  }
  if (target.lateReport?.window) {
    for (let t = toMins(target.lateReport.window[0]); t <= toMins(target.lateReport.window[1]); t += target.lateReport.step)
      addP(d, t, `late report page, every ${target.lateReport.step} min`);
  }
  // follow-ups on the hour from the last comb slot, then the evening backstop
  const firstHour = ceilTo(lastSlot + 1, 60);
  for (let i = 0; i < FOLLOW_HOURS; i++) addP(d, firstHour + i * 60, "follow-up");
  const late = toMins(LATE_BACKSTOP);
  if (late > firstHour + (FOLLOW_HOURS - 1) * 60) addP(d, late, "late backstop");
  // next day — the morning check is the daily sweep's own minute (unphased,
  // so it folds into it), the evening one carries the phase
  add0(next, toMins(target.sweep || "06:00"), "next-day");
  addP(next, toMins(NEXT_DAY_EVENING), "next-day");
  return { slots, notes };
}

// ---- local slots → UTC cron lines ----------------------------------------
function toCron(slots, offset) {
  // de-dupe on (dow, mins), earliest label wins; drop weekday slots that a
  // daily slot already covers
  const dailyMins = new Set(slots.filter((s) => s.dow == null).map((s) => s.mins));
  const uniq = new Map();
  for (const s of slots) {
    if (s.dow != null && dailyMins.has(s.mins)) continue;
    const k = `${s.dow ?? "*"}|${s.mins}`;
    if (!uniq.has(k)) uniq.set(k, s);
  }
  // group by (utc hour, label) → minutes per dow-set
  const groups = new Map();
  for (const s of uniq.values()) {
    let u = s.mins - offset, dow = s.dow;
    if (u < 0) { u += 1440; if (dow != null) dow = (dow + 6) % 7; }
    if (u >= 1440) { u -= 1440; if (dow != null) dow = (dow + 1) % 7; }
    const hour = Math.floor(u / 60), min = u % 60;
    const key = `${dow ?? "*"}|${hour}|${s.label}`;
    const g = groups.get(key) || { dow, hour, label: s.label, mins: [], local: [] };
    g.mins.push(min);
    g.local.push({ dow: s.dow, mins: s.mins });
    groups.set(key, g);
  }
  // merge identical (hour, minutes, label) across weekdays into one line
  const merged = new Map();
  for (const g of groups.values()) {
    g.mins.sort((a, b) => a - b);
    const key = `${g.hour}|${g.mins.join(",")}|${g.label}`;
    const mg = merged.get(key) || { ...g, dows: [], local: [] };
    if (g.dow != null) mg.dows.push(g.dow);
    mg.local.push(...g.local);
    merged.set(key, mg);
  }
  const lines = [...merged.values()]
    .map((g) => {
      g.local.sort((a, b) => ((a.dow ?? -1) - (b.dow ?? -1)) || (a.mins - b.mins));
      const first = g.local[0], last = g.local[g.local.length - 1];
      const localDows = [...new Set(g.local.map((l) => l.dow))];
      const when = localDows[0] == null ? "daily"
        : localDows.map((x) => DOW[x]).join("/");
      const range = first.mins === last.mins ? hm(first.mins) : `${hm(first.mins)}–${hm(last.mins)}`;
      const dowField = g.dow == null ? "*" : g.dows.sort((a, b) => a - b).join(",");
      return {
        sortKey: [(localDows[0] ?? -1), first.mins],
        text: `- cron: '${g.mins.join(",")} ${g.hour} * * ${dowField}'`,
        comment: `${when} ${range} — ${g.label}`,
      };
    })
    .sort((a, b) => (a.sortKey[0] - b.sortKey[0]) || (a.sortKey[1] - b.sortKey[1]));
  const width = Math.max(...lines.map((l) => l.text.length)) + 1;
  return lines.map((l) => l.text.padEnd(width) + "# " + l.comment);
}

// ---- assemble a block -------------------------------------------------------
function blockFor(target, data, now) {
  const offset = easternOffsetMinutes(now);
  const offLabel = `UTC${offset >= 0 ? "+" : "-"}${Math.floor(Math.abs(offset) / 60)}${offset % 60 ? ":" + String(Math.abs(offset) % 60).padStart(2, "0") : ""}`;
  const ms = target.houses.map((h) => target.window ? declared(h, target.window) : measure(data, h, target.rows));
  const slots = [], notes = [];
  for (const m of ms) { const l = layout(target, m); slots.push(...l.slots); notes.push(...l.notes); }
  const header = [
    `${MARK_BEGIN} — generated by .build/tune-schedules.mjs; edit the recipe there,`,
    `# or add hand-authored slots after the end marker. Eastern ${offLabel} at generation.`,
  ];
  for (const m of ms) {
    const bits = [];
    if (m.stopped) bits.push("declared stopped");
    else {
      bits.push(m.dow == null ? (m.calMonth ? "no weekday (calendar-month rhythm)" : "no weekday habit")
        : `${DOW[m.dow]} habit (${m.dowEvidence})`);
      if (m.span) bits.push(`files ${hm(m.span[0])}–${hm(m.span[1])} eastern (${m.hourEvidence}${m.timedTo ? `, newest ${m.timedTo}` : ""})`);
      else bits.push("no timed releases");
    }
    header.push(`# ${m.house}: ${bits.join("; ")}`);
  }
  const lines = toCron(slots, offset);
  return { lines: [...header, ...lines, MARK_END], notes, measured: ms, offset, slots: localSlots(slots) };
}

/* The slots in eastern wall-clock time, deduplicated the way toCron does it:
   a weekday slot on a daily slot's minute is dropped, and each (day, minute)
   appears once, earliest label winning. */
function localSlots(slots) {
  const dailyMins = new Set(slots.filter((s) => s.dow == null).map((s) => s.mins));
  const uniq = new Map();
  for (const s of slots) {
    if (s.dow != null && dailyMins.has(s.mins)) continue;
    const k = `${s.dow ?? "*"}|${s.mins}`;
    if (!uniq.has(k)) uniq.set(k, s);
  }
  return [...uniq.values()];
}

// ---- the dispatch table for the external clock ------------------------------------
export const TABLE_ABOUT = "Dispatch table for the external clock (.build/dispatch-clock/worker.mjs). GENERATED by .build/tune-schedules.mjs from the houses' recorded release times; edit the recipe there. Times are Australia/Sydney wall-clock; day is a weekday or \"daily\".";
/* Slots the clock starts that no release habit sets: the two daily ledgers,
   whose missed day stays missing. prediction-refresh keeps one model record
   per Sydney date and np-score logs that day's bets, and each had only its
   one cron line, while GitHub dropped whole release windows on 14 and 21 Sep
   2026. The clock gives each a second, on-time trigger. Their cron lines
   stay, and a second run in a day is a no-op for both: the if-due gate, and
   a ledger that appends only what moved. */
export const FIXED_SLOTS = [
  { workflow: "external-models-update.yml", day: "daily", time: "00:00", label: "daily external seat models (twin of its cron line)" },
  { workflow: "np-score.yml", day: "daily", time: "07:15", label: "daily score (twin of its cron line)" },
  { workflow: "prediction-refresh.yml", day: "daily", time: "13:00", label: "daily model read (twin of its cron line)" },
  { workflow: "seat-model-refresh.yml", day: "daily", time: "06:30", label: "daily election model run (twin of its cron line)" },
  // after Roy Morgan's Tuesday consumer confidence post (about 10am) and the
  // ABS's 11:30 releases; GitHub ran the cron line alone 8-10 hours late
  { workflow: "crosstabs-update.yml", day: "daily", time: "11:40", label: "daily crosstabs, confidence and ABS pass (twin of its cron line)" },
];
export function dispatchTable(blocks, { previous = null, now = new Date() } = {}) {
  const slots = [];
  for (const { target, slots: ss } of blocks)
    for (const s of ss) slots.push({ workflow: target.workflow, day: s.dow == null ? "daily" : DOW[s.dow], time: hm(s.mins), label: s.label, _k: [s.dow ?? -1, s.mins] });
  for (const f of FIXED_SLOTS) slots.push({ ...f, _k: [f.day === "daily" ? -1 : DOW.indexOf(f.day), toMins(f.time)] });
  slots.sort((a, b) => a.workflow.localeCompare(b.workflow) || (a._k[0] - b._k[0]) || (a._k[1] - b._k[1]));
  const clean = slots.map(({ _k, ...rest }) => rest);
  /* generatedAt stamps when the SLOT LIST last changed, preserved across
     regeneration: served.mjs's heartbeat judges only the instants this
     table could have served, so a retune that adds or moves slots doesn't
     read yesterday as a day of misses. */
  const preserved = previous && previous.generatedAt && JSON.stringify(previous.slots) === JSON.stringify(clean);
  return { about: TABLE_ABOUT, timezone: TZ, generatedAt: preserved ? previous.generatedAt : now.toISOString(), slots: clean };
}
// one slot per line, so a retune diffs as the slots that moved
export const tableJson = (t) => "{\n" +
  ` "about": ${JSON.stringify(t.about)},\n` +
  ` "timezone": ${JSON.stringify(t.timezone)},\n` +
  ` "generatedAt": ${JSON.stringify(t.generatedAt)},\n` +
  ` "slots": [\n${t.slots.map((x) => "  " + JSON.stringify(x)).join(",\n")}\n ]\n}\n`;

// ---- the fixed twins: FIXED_SLOTS' own cron lines ------------------------------
/* The two daily ledgers' slots are constants, but their own cron lines (the
   backup to the clock) are UTC and drift an hour off the Sydney slot at each
   DST change, ignored by the measure-and-rewrite above (there is no habit to
   measure). Each carries a tune-fixed region holding the UTC twin of its
   FIXED_SLOTS slot, regenerated with the offset like the caller blocks. */
const FIXED_MARK_BEGIN = "# tune-fixed:begin";
const FIXED_MARK_END = "# tune-fixed:end";
export function fixedTwinBlock(slot, offset) {
  let u = toMins(slot.time) - offset;
  let dow = slot.day === "daily" ? null : DOW.indexOf(slot.day);
  if (u < 0) { u += 1440; if (dow != null) dow = (dow + 6) % 7; }
  if (u >= 1440) { u -= 1440; if (dow != null) dow = (dow + 1) % 7; }
  const when = slot.day === "daily" ? "daily" : slot.day;
  return [
    `${FIXED_MARK_BEGIN} — generated by .build/tune-schedules.mjs from FIXED_SLOTS; edit there.`,
    `# The dispatch clock fires this same slot on the Sydney minute; this cron is the backup.`,
    `- cron: '${u % 60} ${Math.floor(u / 60)} * * ${dow == null ? "*" : dow}' # ${when} ${slot.time} Sydney — twin of the dispatch-clock slot`,
    FIXED_MARK_END,
  ];
}

// ---- splice into the workflow file --------------------------------------------
function splice(text, blockLines, beginMark = MARK_BEGIN, endMark = MARK_END) {
  const lines = text.split("\n");
  const b = lines.findIndex((l) => l.trim().startsWith(beginMark));
  const e = lines.findIndex((l) => l.trim() === endMark);
  if (b < 0 || e < 0 || e < b) return null;
  const indent = lines[b].match(/^\s*/)[0];
  const body = blockLines.map((l) => indent + l);
  return [...lines.slice(0, b), ...body, ...lines.slice(e + 1)].join("\n");
}

// ---- collision audit -------------------------------------------------------------
/* Every `- cron:` line in every workflow that names a LITERAL concurrency
   group, expanded to (utc weekday, hour, minute) keys and grouped by that
   group. GitHub keeps one pending run per group and cancels the older, so
   three runs of ONE group on a minute throw a run away. The writers shared
   one group (main-writers) until 2026-09-25; each house now has its own
   (poll-agent.yml's writers-${{ inputs.house }} — an expression, so not
   counted here), which makes this a guard against a shared group coming
   back. Returns those minutes, and for information the pairs. */
function expandCron(expr) {
  const [mi, hr, , , dw] = expr.trim().split(/\s+/);
  const list = (f, max) => (f === "*" ? [...Array(max).keys()] : f.split(",").flatMap((x) => {
    const r = /^(\d+)-(\d+)$/.exec(x); return r ? Array.from({ length: +r[2] - +r[1] + 1 }, (_, k) => +r[1] + k) : [+x]; }));
  const keys = [];
  for (const d of list(dw, 7)) for (const h of list(hr, 24)) for (const m of list(mi, 60)) keys.push(`${d % 7}|${h}|${m}`);
  return keys;
}
export function auditCollisions(workflowsDir, overrides = {}) {
  const byGroupKey = new Map(); // "group|key" -> Set(files)
  for (const f of readdirSync(workflowsDir).filter((x) => x.endsWith(".yml")).sort()) {
    const text = overrides[f] ?? readFileSync(join(workflowsDir, f), "utf8");
    const groups = new Set([...text.matchAll(/^\s*group:\s*([A-Za-z0-9_.-]+)\s*(?:#.*)?$/gm)].map((m) => m[1]));
    if (!groups.size) continue;
    for (const m of text.matchAll(/^\s*- cron: '([^']+)'/gm))
      for (const k of expandCron(m[1]))
        for (const g of groups) {
          const gk = `${g}|${k}`;
          (byGroupKey.get(gk) || byGroupKey.set(gk, new Set()).get(gk)).add(f);
        }
  }
  const fmt = (gk, ws) => { const [g, d, h, mi] = gk.split("|"); return `${DOW[+d]} ${String(h).padStart(2, "0")}:${String(mi).padStart(2, "0")} UTC [${g}] — ${[...ws].join(", ")}`; };
  const triples = [], pairs = [];
  for (const [gk, ws] of byGroupKey) { if (ws.size >= 3) triples.push(fmt(gk, ws)); else if (ws.size === 2) pairs.push(fmt(gk, ws)); }
  return { triples: triples.sort(), pairs: pairs.sort() };
}

// ---- main ----------------------------------------------------------------------
export function tune({ data, workflowsDir, now, apply = false, tablePath = null }) {
  const results = [];
  const proposed = {};
  for (const t of TARGETS) {
    const path = join(workflowsDir, t.workflow);
    const { lines, notes, measured, slots } = blockFor(t, data, now);
    let status = "missing";
    let before = null, after = null;
    if (existsSync(path)) {
      before = readFileSync(path, "utf8");
      after = splice(before, lines);
      if (after == null) status = "no-markers";
      else if (after === before) status = "current";
      else status = "stale";
      if (after != null) proposed[t.workflow] = after;
    }
    results.push({ target: t, path, lines, notes, measured, status, after, slots });
  }
  // the external clock's table, from the same slots (no UTC in it: DST-proof)
  let previous = null;
  if (tablePath && existsSync(tablePath)) {
    try {
      previous = JSON.parse(readFileSync(tablePath, "utf8"));
    } catch {
      previous = null; // an unreadable table is regenerated from scratch
    }
  }
  const table = dispatchTable(results, { previous, now });
  const tableText = tableJson(table);
  let tableStatus = "none";
  if (tablePath) tableStatus = previous && readFileSync(tablePath, "utf8") === tableText ? "current" : "stale";
  // FIXED_SLOTS' own cron lines (see fixedTwinBlock). A file that isn't
  // there is reported, not fatal: test fixtures and forks needn't carry it.
  const offset = easternOffsetMinutes(now);
  const fixedTwins = [];
  for (const f of FIXED_SLOTS) {
    const fpath = join(workflowsDir, f.workflow);
    let after = null, status = "no-file";
    if (existsSync(fpath)) {
      const before = readFileSync(fpath, "utf8");
      after = splice(before, fixedTwinBlock(f, offset), FIXED_MARK_BEGIN, FIXED_MARK_END);
      if (after == null) status = "no-markers";
      else if (after === before) status = "current";
      else status = "stale";
      if (after != null) proposed[f.workflow] = after;
    }
    fixedTwins.push({ slot: f, workflow: f.workflow, path: fpath, status, after });
  }
  // the schedule as it WOULD be — nothing is written while three writers
  // share a minute anywhere in it (hand-authored slots included)
  const audit = auditCollisions(workflowsDir, proposed);
  if (apply && !audit.triples.length) {
    for (const r of results) if (r.status === "stale") { writeFileSync(r.path, r.after); r.status = "updated"; }
    for (const t of fixedTwins) if (t.status === "stale") { writeFileSync(t.path, t.after); t.status = "updated"; }
    if (tableStatus === "stale") {
      mkdirSync(dirname(tablePath), { recursive: true });
      writeFileSync(tablePath, tableText);
      tableStatus = "updated";
    }
  }
  return Object.assign(results, { audit, table, tableStatus, fixedTwins });
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/^.*[\\/]/, "/"));
if (isMain) {
  const args = new Set(process.argv.slice(2));
  const apply = args.has("--apply"), check = args.has("--check");
  const data = JSON.parse(readFileSync(process.env.POLLS_JSON || "data/polls.json", "utf8"));
  const workflowsDir = process.env.WORKFLOWS_DIR || ".github/workflows";
  const now = process.env.TUNE_NOW ? new Date(process.env.TUNE_NOW) : new Date();
  const tablePath = process.env.DISPATCH_TABLE || ".build/dispatch-clock/schedule.json";
  const results = tune({ data, workflowsDir, now, apply, tablePath });
  let stale = 0, broken = 0;
  for (const r of results) {
    console.log(`\n== ${r.target.workflow}  [${r.status}]`);
    for (const n of r.notes) console.log(`   note: ${n}`);
    for (const l of r.lines) console.log("   " + l);
    if (r.status === "stale") stale++;
    if (r.status === "missing" || r.status === "no-markers") broken++;
  }
  for (const t of results.fixedTwins) {
    console.log(`\n== ${t.workflow}  [fixed twin: ${t.status}]`);
    if (t.status === "stale") stale++;
    if (t.status === "no-markers" || t.status === "no-file") broken++;
  }
  const { triples, pairs } = results.audit;
  console.log(`\n== dispatch table ${tablePath}  [${results.tableStatus}] — ${results.table.slots.length} slots`);
  console.log(`\n== runs of one concurrency group sharing a minute (GitHub keeps ONE waiting; a third cancels it)`);
  for (const t of triples) console.log(`   COLLISION ${t}`);
  for (const p of pairs) console.log(`   pair      ${p}`);
  if (!triples.length && !pairs.length) console.log("   none");
  const summary = results.map((r) => `${r.target.workflow}=${r.status}`).join(" ");
  if (results.tableStatus === "stale") stale++;
  console.log(`\nTUNE_STATUS ${JSON.stringify({ stale, broken, apply, check, collisions: triples.length, offsetMinutes: easternOffsetMinutes(now), table: results.tableStatus, results: summary, twins: results.fixedTwins.map((t) => `${t.workflow}=${t.status}`).join(" ") })}`);
  if (broken) { console.error("workflow files without tune-schedules markers — add them before running the tuner"); process.exit(2); }
  if (triples.length) { console.error(`refusing: ${triples.length} minute(s) with three or more writers scheduled — move a hand-authored slot or a phase`); process.exit(3); }
  if (check && stale) process.exit(1);
}
