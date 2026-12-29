/* written by .build/dawn/build.mjs from np-project.js and next-ticker.js; edit those */
(function (doc, home, kind) {
(function (window) {
/* ====================================================================
   NEXT EXPECTED POLLS – the projection

   Sits under Latest polls and answers the obvious next question: when does
   the next one land? Each house's own recent rhythm drives it – see
   pollCadence in gen-data for how cadence and publication lag are measured.

   Lives in the PLAIN layer (ahead of every component that consumes it, and
   after engine.js sets window.AP) so there is EXACTLY ONE implementation:
   the page runs it from here, and .build/newtracker/sim-next-polls.mjs
   evals this same file against mocked Sydney clocks instead of mirroring
   it. Top-level consts of a classic script land in the shared global
   lexical scope, so the panel bundle's DAY_MS references (and 73de0c58's
   easternNow call) keep resolving from here. Never re-declare these names
   in a later script – a duplicate top-level const is a parse error for the
   whole script.

   Dates are computed here rather than at build time so the panel stays
   right as the page ages: a slot whose moment has passed without that
   release being added is marked overdue where it stands, not rolled
   forward onto a date nobody has published on the strength of a guess. The
   one bound on that is NP_ASSUME_SKIP_DAYS below: a dated slot that stays
   unrecorded past its grace is treated as one that did not happen, and the
   projection names the house's next plausible date instead. The vacated
   slot dates ride the rows as `missedSlots` so a renderer can leave a mark
   where a promised date came and went; publisher-confirmed absences stay
   unrecorded, as before.
   ==================================================================== */
const DAY_MS = 86400000;
const NP_HORIZON_DAYS = 28;   // how far out a house's 2nd, 3rd… slots reach
/* A poll CAN run a day or two late (Roy Morgan files the odd Tuesday after
   its Monday), so two full days of grace: a dated slot still unrecorded
   three mornings on is treated as skipped - the house's next plausible date
   takes the row, rolled to exactly as a publisher-confirmed absence rolls
   it (the walk's skip step). The bar shows "1 day overdue", then "2 days
   overdue", and on the third morning the slot is gone rather than counting
   red forever. Only a DATE can break a promise this way: a loose window
   (a calendar-month bracket, the summer resumption) has no single day to
   miss and keeps its seat until the wave is recorded. */
const NP_ASSUME_SKIP_DAYS = 2;
/* A house nobody has timed keeps its whole day: with no hour recorded there is
   no moment to say has passed, so the row stays "today" until today is over
   rather than being rolled off the list by an hour we invented for it. */
const NP_UNTIMED_MINS = 24 * 60;
/* A TIMED house counts to its measured mid-hour while its recorded clock
   times span no more than two hours - Resolve's 6pm, Morgan's 4pm-ish,
   Newspoll's 7-9pm mid-8pm, RedBridge's 6-or-8pm, YouGov's 5-6am all fit.
   A span past that keeps no one hour: Essential files somewhere across
   1:00-4:36am (216 minutes), and counting the slot down to any single hour
   of that morning is a claim the record doesn't make. (The Next-expected
   panel's inHours has always counted releaseMins for every timed house;
   this gate is what grants the ticker the same count.) */
const NP_COUNT_SPAN = 2 * 60;
/* "Now", in the frame this schedule is written in.

   Every date on this page is an Australian calendar date and every release
   hour is an eastern one, so "today" has to be Sydney's today - not the
   reader's. A reader in London at 11pm on the 25th is looking at a schedule
   that is already on the 26th, and was being told a poll due in four hours
   was "tomorrow". The day comes back as UTC midnight, which is the frame
   Date.parse("YYYY-MM-DD") produces and the frame everything here compares
   in, and the clock as minutes past it. */
/* one formatter, made once: building an Intl formatter is the slow part of
   asking the time, and every render of the tab bar and the polls table asks */
let npEastFmt = null;
function easternNow() {
  const d = new Date();
  try {
    const p = {};
    npEastFmt = npEastFmt || new Intl.DateTimeFormat("en-AU", {
      timeZone: "Australia/Sydney", year: "numeric", month: "2-digit",
      day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    });
    for (const x of npEastFmt.formatToParts(d)) p[x.type] = x.value;
    // some engines still render midnight as hour 24 rather than 0
    return { day: Date.UTC(+p.year, +p.month - 1, +p.day), mins: (+p.hour % 24) * 60 + +p.minute };
  } catch (e) {
    return { day: Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()),
             mins: d.getHours() * 60 + d.getMinutes() };
  }
}

/* THE SUMMER BREAK. Nobody publishes federal voting intention between
   Christmas and the second week of January: across the 22 summers since
   2004/05 in the record, at most one poll per summer closed fieldwork
   between 22 Dec and 5 Jan, and in 2025/26 not one house published between
   23 Dec and 8 Jan. Where the houses come BACK is not a rhythm - last
   summer Roy Morgan on 12 Jan, Resolve 18 Jan, Newspoll 19 Jan, YouGov
   27 Jan, Essential 28 Jan, RedBridge 1 Feb. So a dated slot that falls in
   the dead zone is not a date at all: it becomes the resumption window, 9
   Jan to 1 Feb, as a loose row (every window consumer already reads that
   shape - see the calendar-month path), and the walk stops there. The
   walk-forward backtest had slots touching Dec/Jan hitting 3 of 8.
   Month-day strings, eastern calendar dates. */
const NP_SUMMER_DEAD = ["12-23", "01-08"];   // no federal release inside, inclusive
const NP_SUMMER_BACK = ["01-09", "02-01"];   // the span last summer's houses resumed across
function npInSummer(ms) {
  const md = new Date(ms).toISOString().slice(5, 10);
  return md >= NP_SUMMER_DEAD[0] || md <= NP_SUMMER_DEAD[1];
}

/* A MONTH-END rhythm (RedBridge/Accent for the AFR): one wave a month, out
   on the house's weekday nearest the month's last day - Sun 1 Mar, 29 Mar,
   3 May, 31 May, 28 Jun, 2 Aug, 30 Aug 2026, every 2026 release. Measured
   as an interval it is 28 or 35 days and a weekly-snapped ±, which drifts
   against the calendar; stated as the rule it has been exact. Declared in
   pollsterRules (release.monthEnd); the rule's own record is measured by
   gen-data, which runs THIS function (so the two cannot drift apart).

   From a release at `fromMs`, the slot is the `dow` nearest the last day of
   the month AFTER the month-end that release belonged to (the month-end
   nearest it: 1 Mar belongs to February's). Nearest in whole days, so the
   distances are 3 and 4 and never tie. UTC-midnight day stamps in and out,
   the frame everything here compares in. */
function npMonthEndSlot(fromMs, dow) {
  const d = new Date(fromMs);
  const y = d.getUTCFullYear(), m = d.getUTCMonth();
  const endPrev = Date.UTC(y, m, 0), endThis = Date.UTC(y, m + 1, 0);
  const base = new Date(fromMs - endPrev < endThis - fromMs ? endPrev : endThis);
  const target = Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 2, 0);
  let k = dow - new Date(target).getUTCDay();
  if (k > 3) k -= 7;
  if (k < -3) k += 7;
  return target + k * DAY_MS;
}

/* The window a row counts with must be the one its ± claims, and for a
   weekday house that is whole weeks, not days. Essential's gaps scatter
   ±4 days, but no Sunday or Friday filing can come of that – the only
   dates the wave can land on are this Wednesday or the ones either side,
   i.e. ±1 week. Measuring in raw days puts the window's far edge on a day
   the house cannot publish: Essential's row was counting down to a Sunday
   when the wave is really open until the Wednesday after. Houses with no
   weekday habit (and loose houses, whose raw span IS the claim) keep the
   day spread. Same +3 as the label: the snap itself can move 3 days. */
function spreadDays(c, sp) {
  return c.releaseDow != null && !c.loose ? 7 * Math.floor((sp + 3) / 7) : sp;
}

/* The projection, lifted out of the panel because the tab bar runs it too.
   Two places working out "when is the next poll" from the same cadence table
   would drift apart the moment either changed, and a countdown in the navbar
   has to be the same claim the panel makes. Moved, not rewritten.
   `nowOverride` ({day, mins}) is the sim/health-check seam: the page never
   passes it and always reads the live Sydney clock. */
/* The same minute gives the same answer, and nothing downstream edits it, so
   the page's clock keeps one projection per minute: a switch re-renders the
   tab bar and the polls table, and each used to work the schedule out afresh.
   `opts.horizonDays` widens the horizon a caller asks for (the Latest-polls
   calendar lays two months of slots out of the one projection); the memo
   keys on the pair, so the default call's cache is never poisoned by a
   wider one. `opts.includeTracked` admits gen-data's `tracked` cadence rows -
   the direction and issues monitors and the economic-confidence gauges,
   which schedule releases but file no poll; every other consumer keeps the
   default false, because a tab-bar countdown or a "next poll" that includes
   a national-mood survey or a confidence index is a mis-speak, labelled or
   not. The two calendar folds then split the tracked rows between them:
   Latest polls keeps direction/issues, Economic sentiment keeps
   confidence. */
let npProjMemo = null;
function npProject(nowOverride, opts) {
  const horizonDays = opts && opts.horizonDays != null ? opts.horizonDays : NP_HORIZON_DAYS;
  const tracked = !!(opts && opts.includeTracked);
  /* opts.cadence projects a supplied list instead of D.pollCadence - the
     Latest-and-next table's sub-rows pass D.subCadence (a house's MRP or
     pooled series), which no other consumer walks. Not memoised: one
     caller, a handful of rows */
  if (opts && opts.cadence) return npProjectAt(nowOverride || easternNow(), horizonDays, true, opts.cadence);
  if (!nowOverride) {
    const e = easternNow(), k = e.day + e.mins * 60000;
    if (npProjMemo && npProjMemo.k === k && npProjMemo.h === horizonDays && npProjMemo.t === tracked) return npProjMemo.v;
    const v = npProjectAt(e, horizonDays, tracked);
    npProjMemo = { k, h: horizonDays, t: tracked, v };
    return v;
  }
  return npProjectAt(nowOverride, horizonDays, tracked);
}
function npProjectAt(nowOverride, horizonDays, includeTracked, series) {
  const { D } = window.AP;
  const cad = (series || D.pollCadence || []).filter((c) => includeTracked || !c.tracked);
  if (!cad.length) return { rows: [], t0: 0, nowMs: 0 };
  const eNow = nowOverride || easternNow();
  const t0 = eNow.day;
  const nowMs = t0 + eNow.mins * 60000;
  const dayFloor = (ms) => {
    const d = new Date(ms);
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  };

  /* A four-week horizon rather than a fixed count: it answers "what lands this
     month" and sizes itself to how busy the field actually is. A weekly house
     appears four times inside it, a monthly one once – which is the honest
     shape of the schedule, not a repetition bug. The horizon bounds how many
     FURTHER slots of the walk show, never the first: every house holds one
     standing next slot no matter how far out it sits (Spectre Strategy's is
     ~twenty weeks away for most of the year), because a panel that stays
     silent on a slow house only pretends not to know when it lands next. */
  const rows = [];
  const horizon = t0 + (horizonDays || NP_HORIZON_DAYS) * DAY_MS;
  cad.forEach((c) => {
    /* eveningBeforeMins (gen-data, from pollsterRules.release.eveningBefore):
       the house's wave is readable the EVENING BEFORE its canon stamp -
       News24's wave drops ~9pm Tuesday while its byline, rewritten overnight,
       reads next-morning 5:00AM. Everything gen-data measures (habit day,
       releaseMins, the anchors) is read off those canon stamps, so the row
       arrives claiming a Wednesday-morning release a reader has never seen.
       Shift the projection onto the eve it can act on: the stamped
       "Wednesday 5am" becomes "Tuesday 9pm", and the walker, the overdue
       arithmetic and every label downstream then run on the true
       availability. The measured span/anchors are stamp facts and would
       contradict the shifted day, so the declared drop time replaces them. */
    if (c.eveningBeforeMins != null && c.releaseDow != null)
      c = { ...c,
        releaseDow: (c.releaseDow + 6) % 7,
        releaseMins: c.eveningBeforeMins,
        releaseFrom: c.eveningBeforeMins, releaseTo: c.eveningBeforeMins,
        releaseMid: c.eveningBeforeMins, releaseVals: null };
    /* A CALENDAR-MONTH rhythm (DemosAU) has no day to project: one wave per
       month on no particular day of it, so the slot IS the month - the
       day-of-month range the house has actually filed on (calDays, measured
       by gen-data over the published sequence; the bare month where it is
       absent) of the month after the last recorded wave. Shaped here as a
       loose window whose centre and spread are the range's own mid and
       half-span, so every window consumer (the panel's span and "open now",
       the bar's countdown, the missed count from the close) reads it
       without a special case of its own. */
    if (c.calMonth) {
      const ld = new Date(Date.parse(c.last));
      let sm = (ld.getUTCMonth() + 1) % 12;
      let sy = ld.getUTCFullYear() + (ld.getUTCMonth() === 11 ? 1 : 0);
      let open, close;
      for (;;) {
        /* A slot month named in `skippedMonths` was confirmed absent at the
           publisher by the house's agent - the month-grain counterpart of the
           dated path's `skipped` roll below, and the same off-ramp from the
           never-rolled-forward-on-a-guess rule: the slot steps one month at a
           time to the next UNVERIFIED month rather than holding red on a
           window verified never filed. */
        if (!(c.skippedMonths || []).includes(`${sy}-${String(sm + 1).padStart(2, "0")}`)) {
          const lastDay = Date.UTC(sy, sm + 1, 0); // the next month's day 0 = this slot's last day
          /* Day-of-month bounds cannot re-open a window before the shortest
             recorded interval between releases has passed. The floor follows
             the last release, not an arbitrary minimum day of this month. */
          const nextOpen = Math.max(Date.UTC(sy, sm, c.calDays ? c.calDays[0] : 1),
            Date.parse(c.last) + (c.minPubGap ?? 0) * DAY_MS);
          /* a habit reaching past the 28th is not owed a day a shorter month
             doesn't have: clamp the close to the slot month's own last day */
          const nextClose = c.calDays ? Math.min(Date.UTC(sy, sm, c.calDays[1]), lastDay) : lastDay;
          if (nextOpen <= nextClose) {
            open = nextOpen;
            close = nextClose;
            break;
          }
          /* If the interval floor falls after this month's close, roll to a
             month that can contain a positive-width window. This is a schedule
             constraint, not a claimed publisher-confirmed absence. */
        }
        sm += 1;
        if (sm > 11) { sm = 0; sy += 1; }
      }
      const calSpread = (close - open) / 2 / DAY_MS;
      const release = (open + close) / 2;
      const missed = close < t0;
      /* The next window is the house's standing claim and holds its seat
         whatever the horizon - the dated walk's i === 0 rule below - and a
         MOOT slot keeps its seat until a release moves the anchor, the
         hold-the-slot rule everything else obeys */
      rows.push({
        ...c, field: open, release, missed, ahead: 0,
        overdue: missed,
        spread: calSpread, winHalf: calSpread,
        inDays: Math.round((release - t0) / DAY_MS),
        opensIn: Math.round((open - t0) / DAY_MS),
        closesIn: Math.round((close - t0) / DAY_MS),
      });
      return;
    }
    /* A house that keeps a weekday is projected onto it. Interval alone put
       Essential on a Thursday and YouGov on a Tuesday, when between them they
       have published on a Wednesday thirteen times out of fourteen dated
       releases - the interval is a median over waves whose fieldwork has
       shifted by a day or two, and it carries that drift into the answer.
       Nudged to the NEAREST matching weekday, never more than three days, so
       this corrects a rounding error rather than overriding the cadence: a
       house whose interval says three weeks does not get moved a fortnight to
       land on a Wednesday. Uses the same getDay() the row is printed with, so
       the date shown always falls on the weekday claimed for it. */
    const snap = (ms) => {
      if (c.releaseDow == null) return ms;
      let d = c.releaseDow - new Date(ms).getUTCDay();
      if (d > 3) d -= 7;
      if (d < -3) d += 7;
      return ms + d * DAY_MS;
    };
    // the moment a projected release is expected, which is the date plus the
    // hour the house keeps – the thing that is compared against now
    const due = (rel) => rel + (c.releaseMins == null ? NP_UNTIMED_MINS : c.releaseMins) * 60000;
    const relOf = (f) => dayFloor(snap(f + c.lag * DAY_MS));

    /* The next slot after the last recorded release. A slot whose moment has
       passed without that release being added is overdue, not wrong: the
       wave may already be out and simply not entered yet, or it may be
       running late, and this page cannot tell which. Either way the honest
       row is the one the data on record actually supports, left where it is
       and marked overdue - for two days of grace, after which a DATED slot
       is reckoned a skipped one and the walk moves to the house's next
       plausible date (NP_ASSUME_SKIP_DAYS; the roll the skip lists take,
       below). A slot leaves the two ways the record can no longer back it:
       a new release moves `c.last` past it, or the sky has sat on it past
       its grace. */
    /* a month-end house steps month-end to month-end, not by interval:
       its slot IS the release day, so field and release coincide (and the
       slot-relative tails below need no weekday-snap shift) */
    const monthEnd = !!c.monthEnd && c.releaseDow != null;
    const stepFrom = (rel) => npMonthEndSlot(rel, c.releaseDow);
    let field = monthEnd ? stepFrom(Date.parse(c.last)) : Date.parse(c.last) + c.cadence * DAY_MS;
    let release = monthEnd ? field : relOf(field);
    /* A slot named in `skipped` was confirmed absent at the publisher by the
       house's agent, the morning after it passed - so it is not an open bet
       and not overdue, it just isn't coming. Roll to the house's next
       possible release date: one week on for a dated house (the only step a
       weekly-slipping house can take; Essential's 28-day cadence slips to
       35, not 56), a full cadence otherwise. The honest row then is the
       next UNVERIFIED expectation, not a "(or N days ago)" asterisk on a
       release verified never filed. */
    /* A month-end house's late step is a week too: RedBridge's record is 28
       or 35 days and nothing else (29 Mar -> 3 May, 28 Jun -> 2 Aug), so a
       confirmed-absent Sunday rolls to the Sunday after it. Skip that one as
       well and the wave is not late any more, it is gone - the slot is the
       next month-end's, stepped from the original slot. */
    let rolled = false;
    /* A summer-centred slot whose tolerance reaches a valid weekly release
       before the break must not erase that release. Essential's 23 Dec 2026
       midpoint carried a one-week window reaching its real 16 Dec wave;
       treating the midpoint alone deleted 16 Dec from the forecast. Step
       only within the measured whole-week tolerance, never month-end rules. */
    const firstSp = Math.max(1, Math.round(c.spread));
    const preSummerSlot = (rel, sp) => {
      if (c.noSummer || monthEnd || c.loose || c.releaseDow == null || !npInSummer(rel)) return null;
      let candidate = rel;
      for (let n = spreadDays(c, sp) / 7; n >= 1 && npInSummer(candidate); n--)
        candidate -= 7 * DAY_MS;
      return !npInSummer(candidate) && candidate < rel ? candidate : null;
    };
    let summerEdge = false;
    const clampPreSummer = (after = null) => {
      const early = preSummerSlot(release, firstSp);
      summerEdge = early != null && (after == null || early > after);
      if (summerEdge) release = early;
    };
    clampPreSummer();
    /* every ASSUMED skip's vacated slot, so a renderer can leave a mark
       where a promised date came and went (confirmed absentees in the
       skipped lists deliberately leave no trace) */
    const missedSlots = [];
    {
      const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);
      let meSlot = release;
      /* One roll step, shared by the confirmed absentees (skipped lists) and
         the assumed ones (a dated slot past its grace, below): a month-end
         house's first step is its measured late week, its second the next
         month-end; a dated house's is one week; anyone else's a cadence. */
      const rollOn = () => {
        rolled = true;
        const priorRelease = release;
        if (monthEnd) {
          if (release === meSlot) release = meSlot + 7 * DAY_MS;
          else release = meSlot = stepFrom(meSlot);
          field = release;
          return;
        }
        field += (c.releaseDow != null ? 7 : c.cadence) * DAY_MS;
        release = relOf(field);
        clampPreSummer(priorRelease);
      };
      while ((c.skipped || []).includes(isoDay(release))) rollOn();
      /* The assumed skip: a dated slot still unrecorded past its grace is
         one the wave did not keep, so the walk moves on to the next
         plausible date rather than counting red forever (the bar's "1 day
         overdue" / "2 days overdue" are the grace showing). Only a DATED
         promise can break this way - a loose window names no single day and
         holds its seat until the wave lands; and a slot in the summer break
         is no date to be late for (rolling it would manufacture a January
         date that reads overdue inside the resumption window), so a roll
         stops at the break and the summer branch below shapes it instead. */
      if (!c.loose)
        while (!npInSummer(release) && release + NP_ASSUME_SKIP_DAYS * DAY_MS < t0) {
          missedSlots.push(release);
          rollOn();
        }
    }
    /* A loose house earns its place when its WINDOW opens inside the horizon,
       not when its centre falls inside it: DemosAU's next centre is 30 days
       out and its window opens in 13, so testing the centre would hide a house
       that may well file next week. */
    const reaches = (rel, sp) => (c.loose ? rel - sp * DAY_MS : rel) <= horizon;
    /* i === 0 rides past the horizon on purpose: the next slot is the house's
       one standing claim, and dropping it because it sits more than four
       weeks out is how a quarterly house went unmentioned on the panel for
       most of the year. The horizon's job ends at slot two. */
    for (let i = 0; (i === 0 || reaches(release, Math.max(1, Math.round(c.spread * Math.sqrt(i + 1))))) && i < 12; i++) {
      /* Each further wave is one more interval of drift, so the window widens
         as sqrt(waves) – the second Essential is a looser bet than the first.
         A house on a fixed weekly schedule barely moves; an erratic one
         visibly fans out, which is the point. */
      const sp = Math.max(1, Math.round(c.spread * Math.sqrt(i + 1)));
      const laterPreSummer = preSummerSlot(release, sp);
      const priorRelease = rows.findLast((r) => r.pollster === c.pollster)?.release;
      const laterAllowed = laterPreSummer != null && (priorRelease == null || laterPreSummer > priorRelease);
      if (i > 0 && laterAllowed) release = laterPreSummer;
      const atSummerEdge = i === 0 ? summerEdge : laterAllowed;
      /* A slot with no valid pre-break release inside its tolerance becomes
         the resumption window. One whose tolerance reaches a pre-break date
         instead falls through as a dated, exact final pre-break slot. */
      /* (noSummer: a series that publishes from waves already in hand -
         the pooled Newspoll quarter came out on 26 Dec 2025) */
      if (!atSummerEdge && !c.noSummer && npInSummer(release)) {
        if (i === 0) {
          const d = new Date(release);
          const y = d.getUTCFullYear() + (d.getUTCMonth() === 11 ? 1 : 0);
          const at = (md) => Date.UTC(y, +md.slice(0, 2) - 1, +md.slice(3, 5));
          const open = at(NP_SUMMER_BACK[0]), close = at(NP_SUMMER_BACK[1]);
          const half = (close - open) / 2 / DAY_MS;
          const missed = close < t0;
          rows.push({
            ...c, field, release: (open + close) / 2, ahead: 0,
            loose: true, summer: true, overdue: missed, missed,
            spread: half, winHalf: half, slotEarly: null, slotLate: null, rolled: false,
            missedSlots: missedSlots.length ? missedSlots.slice() : null,
            inDays: Math.round(((open + close) / 2 - t0) / DAY_MS),
            opensIn: Math.round((open - t0) / DAY_MS),
            closesIn: Math.round((close - t0) / DAY_MS),
          });
        }
        break;
      }
      const overdue = due(release) <= nowMs;
      /* The window is measured in the units the ± states it in – whole
         weeks for a weekday house (Essential's ±4 days is a ±1 week claim),
         raw days for everyone else. A pre-break slot has already consumed
         every valid alternative: the remaining ones fall inside the break. */
      const rowSp = atSummerEdge ? 0 : sp;
      const winHalf = atSummerEdge ? 0 : spreadDays(c, sp);
      /* The tails a label names as alternatives must re-reference to THIS
         slot, not to the median interval they were measured around.
         Essential's median gap is 31.5 days with ±3.5 of scatter, but the
         projected slot snaps back 3.5 days to the 28-day Wednesday – the
         nearest end of the record – so relative to the slot the only
         alternative the record offers is the 35-day Wednesday a WEEK LATE;
         the symmetric ± it carried named a 21-day Wednesday the house has
         never filed on. slotEarly/slotLate rebase the measured tails by how
         far the weekday snap moved this slot (zero when it sits exactly a
         cadence of weeks out: tail 2+ slots stay symmetric, which is right
         – a 63-day claim's alternatives genuinely are 56 and 70). Only a
         dated house gets the pair; everyone else's tails stay as measured.
         Clamped at zero, since an alternative cannot sit off the record. */
      const slotShift = atSummerEdge ? 0 : c.releaseDow != null && !c.loose && c.spreadEarly != null
        ? (release - (field + c.lag * DAY_MS)) / DAY_MS
        : null;
      rows.push({
        ...c, field, release, overdue, ahead: i,
        spread: rowSp, winHalf,
        slotEarly: slotShift == null ? null : Math.max(0, c.spreadEarly + slotShift),
        slotLate: slotShift == null ? null : Math.max(0, c.spreadLate - slotShift),
        /* This slot already landed on the house's measured late step because
           a confirmed skip pushed it there: it IS the late alternative the
           ± would name. Flag it so the row labels don't offer a further
           +1-week date the record never shows (Essential slips 28→35, and
           the rolled 35-day slot then had 42 named as its miss) - only the
           first row of a walk can sit on it. */
        rolled: rolled && i === 0,
        missedSlots: missedSlots.length ? missedSlots.slice() : null,
        inDays: Math.round((release - t0) / DAY_MS),
        opensIn: Math.round((release - winHalf * DAY_MS - t0) / DAY_MS),
        /* Overdue is not missed while the ± window is still open: the row
           counts on toward the far edge of it, and is only red once that too
           has passed. */
        closesIn: Math.round((release + winHalf * DAY_MS - t0) / DAY_MS),
        missed: overdue && release + winHalf * DAY_MS < t0,
      });
      // an overdue slot isn't a base to project the next one from – that
      // would stack a guess on a slot nothing has confirmed yet; nor is a
      // pre-break slot, whose remaining alternatives fall inside the break
      if (atSummerEdge || overdue || c.loose) break;   // loose: one window per house, same reason
      if (monthEnd) { field = release = stepFrom(release); continue; }
      field += c.cadence * DAY_MS;
      release = dayFloor(snap(field + c.lag * DAY_MS));
    }
  });
  /* Ordered by when each entry's wave is assumed to land – for a dated row
     that is the date, for a window the day it opens. An overdue row whose
     window is still open sorts at the FAR edge, not the date just missed:
     the assumption is that its poll has not been published, and while the
     window stays open the soonest it can land is that edge – so Essential
     sits under "in 3 days" and "in 5 days", at its own "in 6 days", instead
     of claiming the top of the list with yesterday's slot. A missed row –
     edge passed, dated OR loose – drops to the foot: there is no date left
     to give it. (Loose rows used to keep their window-open date here, which
     put a house whose window closed months ago at the TOP of the list.) */
  const first = (r) => (r.missed ? Infinity
    : r.loose ? r.release - r.spread * DAY_MS
    : r.overdue ? r.release + (r.winHalf != null ? r.winHalf : r.spread) * DAY_MS
    : r.release);
  rows.sort((a, b) => first(a) - first(b));
  return { rows, t0, nowMs };
}
window.AP.nextPolls = npProject;

/* ====================================================================
   THE NEXT-POLL ROLL – what the tab bar's countdown shows

   Moved here from the main page's NextPollTicker so that every bar that
   carries the countdown – the main page's and the satellites' (site-shell.js
   runs this file) – builds the same roll from the same projection. The
   ticker keeps the fit pass (how much of the roll the bar has room for);
   the roll itself, and every phrase in it, is here.
   ==================================================================== */
const TN_DAY = 86400000;
const tnUntil = (ms) => {
  const mins = Math.max(1, Math.round(ms / 60000));
  if (mins < 60) return mins + (mins === 1 ? " min" : " mins");
  const h = Math.round(mins / 60);
  if (h < 36) return h + (h === 1 ? " hour" : " hours");
  const d = Math.round(h / 24);
  if (d < 14) return d + (d === 1 ? " day" : " days");
  const w = Math.round(d / 7);
  return w + (w === 1 ? " week" : " weeks");
};
function npTickerItems(proj) {
  const rows = proj ? proj.rows : [];
  const nowMs = proj ? proj.nowMs : 0;
  const t0 = proj ? proj.t0 : 0;
  /* A house that keeps a weekday can only publish ON that weekday, and the
     countdown has to respect that or it says something impossible. Essential
     files on Wednesdays; projected onto Wed 26 Aug and missed, its +-7 day
     window was still technically open on the Monday after, so this used to
     read "any time" - naming a moment that cannot happen until Wednesday. The
     next slot is the next Wednesday, and that is what it counts to.

     The window's EARLY edge still does the work it should: it decides which
     slot is the EARLIEST plausible one, and the answer is the first matching
     weekday on or after that. Roy Morgan, due at midnight today on a Monday
     schedule, is still today rather than a week away.

     Houses with no weekday habit keep the plain window: the earliest the wave
     could land, or "any time" once that has passed. */
  const dayFloor = (ms) => {
    const d = new Date(ms);
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  };
  const targetOf = (r) => {
    const half = r.winHalf || 0;
    if (r.releaseDow == null)
      return { at: Math.max(r.release - half * TN_DAY, nowMs), byDay: false };
    /* The window's EARLY edge is measured, not mirrored: no weekday house has
       ever filed a slot early, so counting to release - ±half names a date
       with no precedent - Resolve was counting down to Sun 6 Sep when its
       real alternatives are Sun 13 and Sun 20 Sep. spreadEarly=0 keeps the
       countdown on the projected day itself. The projection's slotEarly
       (tails rebased to the slot's own place in the record) is the same
       measure relative to the slot, and takes precedence where it exists. */
    const widen = Math.sqrt((r.ahead || 0) + 1);
    const se = r.slotEarly != null ? r.slotEarly : r.spreadEarly;
    const earlyHalf = se != null
      ? 7 * Math.floor((se * widen + 3) / 7)
      : half;
    let t = Math.max(t0, dayFloor(r.release - earlyHalf * TN_DAY));
    t += ((r.releaseDow - new Date(t).getUTCDay() + 7) % 7) * TN_DAY;
    return { at: t, byDay: true };
  };

  /* A house whose slot is a WINDOW rather than a date - DemosAU's
     calendar-month bracket - only belongs on the bar while the window is
     open: before the bracket opens, a countdown to its edge misreads a day
     range as a date; after it closes unrecorded, the panel's red row is
     where the lateness is told. While the window IS open the row reads
     "any day now" and sits at the tail of the roll - "some time in the
     next N days" is weaker information than every dated count the bar
     carries, so every slot leads it. */
  const isWindowRow = (r) => r.loose && r.releaseDow == null;
  const windowOpen = (r) => r.release - (r.winHalf || 0) * TN_DAY <= nowMs;
  const windowItems = rows
    .filter((r) => isWindowRow(r) && !r.missed && windowOpen(r))
    .map((r) => ({ firm: r.pollster, when: "any day now", maybe: false, site: r.site }));

  /* A slot whose whole tolerance has passed without its release being
     recorded leads the bar in red, counting the days it is late - the same
     claim the panel's red row makes, on the same `missed` flag. A late
     WINDOW counts from its close - and a window, having no date it could
     break, is the only lateness that can persist here; a late DAY counts
     from the day itself, matching the number the panel prints, and only
     for the two days of grace NP_ASSUME_SKIP_DAYS grants a dated slot
     before the projection treats it as skipped and moves the expectation
     on ("1 day overdue", "2 days overdue", gone on the third morning -
     never "N days" into double figures). A row leaves for a real reason
     only: the release recorded, or the slot reckoned skipped. */
  const overdueItems = rows
    .filter((r) => r.missed && !isWindowRow(r))
    .map((r) => {
      const days = Math.round(
        (t0 - (r.loose ? r.release + (r.winHalf || 0) * TN_DAY : r.release)) / TN_DAY);
      return {
        firm: r.pollster, site: r.site, overdue: true, days,
        when: days === 1 ? "1 day overdue" : days + " days overdue",
      };
    })
    .sort((a, b) => b.days - a.days);

  /* Re-sorted on the rolled target rather than left in the panel's order.
     The panel sorts a missed wave by the slot it missed, because a reader
     looking at the schedule wants to see it is late; the bar is answering
     "what lands next", and after rolling, a Monday house due today comes
     before a Wednesday one that slipped a week.

     Two slots on the SAME day break their day-floor tie on the house's
     due moment - a weekday target carries no hour of its own (it is the
     slot's midnight by design), but the houses still land in an order on
     the day: a Sunday 6pm wave before a Sunday 9pm one, rather than
     whichever came first in the cadence rows. A house nobody has timed
     keeps its 24*60 day-end default, so a vague "today" trails the
     same-day counts that can name their hour. */
  const dueOf = (it) => it.t.at + (it.t.byDay
    ? (it.r.releaseMins == null ? 24 * 60 : it.r.releaseMins) * 60000
    : 0);
  const upcomingItems = rows
    .filter((r) => !r.missed && !isWindowRow(r))
    .map((r) => ({ r, t: targetOf(r) }))
    .sort((a, b) => dueOf(a) - dueOf(b))
    /* One slot PER HOUSE, its nearest: the bar is a roll-call of what's due
       soonest from EVERY house, and a weekly house's second slot inside the
       coming week only repeats a name instead of adding another house to
       the roll. There is no count or day-window cap here - how much of the
       roll actually shows is a space decision measured live on the bar
       itself (the fit pass below). */
    .filter(((seen) => ({ r }) =>
      !seen.has(r.pollster) && !!seen.add(r.pollster))(new Set()))
    .map(({ r, t }) => {
      const half = r.winHalf || 0;
      let when;
      if (t.byDay) {
        const days = Math.round((t.at - t0) / TN_DAY);
        /* "Any moment now" starts when the publication window does - the slot
           date plus the hour the house keeps - not at the day's first minute:
           Roy Morgan files Mondays after four, and a 9am reader told the wave
           is moments away is being lied to for seven hours. An untimed house
           has no hour to open at, so it keeps its whole day (the projection's
           same 24*60 default): "today" throughout. */
        const dueMs = t.at + (r.releaseMins == null ? 24 * 60 : r.releaseMins) * 60000;
        /* The same hour that lets the slot say "any moment now" lets the wait
           before it count itself: a house with a measured (or declared) hour
           and under twelve of them to go reads "5 hours" - minutes in the
           last hour, both from tnUntil, bare like the day counts beside it
           ("2 days") - instead of the vaguer "today". A house nobody has
           timed has no hour to count to and keeps "today", and twelve hours
           plus out the day is still the honest claim. */
        const left = dueMs - nowMs;
        /* ...unless the house keeps no one hour - a recorded span past two
           hours (NP_COUNT_SPAN). Essential files somewhere across 1-4:36am,
           so its slot morning reads "any moment now" for as long as the
           wait to the EARLIEST hour is no longer than the house's own span
           of hours, and "today" before that - the span's span is the honest
           window. A two-hours-or-less habit counts to the measured MID
           instead: Newspoll's 7-9pm mid-8pm and RedBridge's 6-or-8pm used
           to sit out here beside Essential (the bar was a span of one hour
           or more), a rule that called an evening house hourless for filing
           at 7pm the once - and left the ticker vaguer than the panel,
           which has counted the same mid for every timed house all along
           (rd-polls.jsx inHours). */
        const hourless = r.releaseFrom != null && r.releaseTo - r.releaseFrom > NP_COUNT_SPAN;
        /* "Any moment now" EXPIRES when the house's own filing band shuts
           - and then the whole ITEM does: a shut band resolves the
           evening. The phrase claims the release is dropping as it
           speaks, and a house whose measured filing hours have closed is
           plainly not about to (a 9:44pm promise over Newspoll's 7-9pm
           window, 11 Oct 2026); but the rest of its evening can't offer
           "today" either - the wait is settled and there is no maybe, so
           the slot LEAVES THE BAR until its day ends rather than linger
           as "today (maybe)". The slot DAY is untouched - the row holds
           its overdue grace and the roll walk as before, and the red
           overdue items flag it from tomorrow; only the countdown item
           goes. */
        const bandShut = r.releaseTo != null && nowMs > t.at + r.releaseTo * 60000;
        if (days === 0 && bandShut) return null;
        when = days === 0 ? (dueMs <= nowMs ? "any moment now"
             : hourless ? (t.at + r.releaseFrom * 60000 - nowMs <= (r.releaseTo - r.releaseFrom) * 60000
               ? "any moment now" : "today")
             : r.releaseMins != null && Math.round(left / 3600000) < 12
             ? tnUntil(left) : "today")
             : days === 1 ? "tomorrow"
             /* exact day counts past "tomorrow" - the panel's own phrasing
                ("in 12 days") - so the bar and the panel name the same slot
                the same way; tnUntil's week rounding ("2 weeks") made them
                disagree */
             : days + " days";
      } else {
        /* No day pinned, so nothing is "moment" away - the wave is due some
           DAY inside a measured range, and the countdown says so. ("Moment"
           is the weekday houses' word above: theirs is a date with an hour.)
           Sub-day resolution only inside 36 hours; past that, the same exact
           day count the weekday houses get */
        when = t.at <= nowMs ? "any day now"
             : Math.round((t.at - nowMs) / 3600000) < 36
             ? tnUntil(t.at - nowMs)
             : Math.round((t.at - t0) / TN_DAY) + " days";
      }
      /* "(maybe)" answers "could it be some FUTURE day instead?". A weekday
         house can only file on its weekday, so every alternative date is a
         slot of its own, a week apart: the hedge belongs only while two
         slots from now on are both in play – a window wider than a week, or
         a slot rolled more than one slot-week past the projected one (a
         one-week roll is just the old window's own far edge, still this
         wave). A still-open window after a missed slot is not future doubt
         – its earlier dates are past days the wave publicly did not land
         on, so Essential rolled from a missed 26 Aug to 2 Sep reads
         "2 days", full stop. (r.overdue reads "slot moment passed" and
         fires on exactly that case – it is npProject's missed + still-open
         flag, not future doubt.) Non-weekday houses keep the day-spread
         rule. "any moment/day now" is left alone - it already says what
         the hedge would. */
      /* ...and a weekday house whose record names a LATER slot than the one
         counted - Newspoll's Sunday or the one after, Essential's Wednesday
         or the next - is hedged too: "tomorrow (maybe)", since the bar says
         the earliest date, not the only one. The late alternative is the
         panel's own (slotLate, widened by sqrt(waves), in whole weeks); a
         rolled slot already sits on it, and a count past the slot, inside
         the window, is nearer the far edge by as much. */
      const lateW = r.releaseDow != null && !r.rolled
        ? Math.floor(((r.slotLate != null ? r.slotLate : r.spreadLate || 0) * Math.sqrt((r.ahead || 0) + 1) + 3) / 7)
        : 0;
      const laterSlot = t.byDay && lateW >= 1 && t.at < r.release + lateW * 7 * TN_DAY;
      const maybe = when !== "any moment now" && when !== "any day now" &&
        (half > 7 || !!r.loose || laterSlot ||
         (r.releaseDow != null && t.at - r.release > 7 * TN_DAY) ||
         (r.releaseDow == null && half > 0));
      return { firm: r.pollster, when, maybe, site: r.site };
    })
    /* the shut-band slots nulled above are gone from the roll entirely
       (their houses' LATER slots were already evicted one-per-house) */
    .filter(Boolean);

  /* Overdue leads: an already-blown forecast is more news than any
     countdown. The tail is the fit pass's business - the candidate list is
     the whole roll (one slot per house, nearest first), and the bar shows
     as much of it as clears the neighbours. Window-house rows trail it all:
     "any day now" is weaker information than every dated count. */
  const items = [...overdueItems, ...upcomingItems, ...windowItems];
  return items;
}
window.AP.nextPollItems = npTickerItems;
window.AP.npMonthEndSlot = npMonthEndSlot;

const abs = [{"id":"cpi","name":"ABS inflation","url":"https://www.abs.gov.au/statistics/economy/price-indexes-and-inflation/consumer-price-index-australia/latest-release","releases":[{"date":"2027-01-06","title":"Consumer Price Index, Australia, November 2026"},{"date":"2027-01-27","title":"Consumer Price Index, Australia, December 2026"},{"date":"2027-02-24","title":"Consumer Price Index, Australia, January 2027"}]},{"id":"labour","name":"ABS jobs","url":"https://www.abs.gov.au/statistics/labour/employment-and-unemployment/labour-force-australia/latest-release","releases":[{"date":"2027-01-21","title":"Labour Force, Australia, December 2026"},{"date":"2027-02-18","title":"Labour Force, Australia, January 2027"},{"date":"2027-03-25","title":"Labour Force, Australia, February 2027"}]},{"id":"accounts","name":"ABS national accounts","url":"https://www.abs.gov.au/statistics/economy/national-accounts/australian-national-accounts-national-income-expenditure-and-product/latest-release","releases":[{"date":"2027-03-03","title":"Australian National Accounts: National Income, Expenditure and Product, December 2026"},{"date":"2027-06-02","title":"Australian National Accounts: National Income, Expenditure and Product, March 2027"},{"date":"2027-09-01","title":"Australian National Accounts: National Income, Expenditure and Product, June 2027"}]},{"id":"earnings","name":"ABS earnings","url":"https://www.abs.gov.au/statistics/labour/earnings-and-working-conditions/average-weekly-earnings-australia/latest-release","releases":[{"date":"2027-02-25","title":"Average Weekly Earnings, Australia, November 2026"},{"date":"2027-08-19","title":"Average Weekly Earnings, Australia, May 2027"}]},{"id":"population","name":"ABS population","url":"https://www.abs.gov.au/statistics/people/population/national-state-and-territory-population/latest-release","releases":[{"date":"2027-03-18","title":"National, state and territory population, September 2026"},{"date":"2027-06-29","title":"National, state and territory population, December 2026"},{"date":"2027-09-16","title":"National, state and territory population, March 2027"}]},{"id":"completions","name":"ABS homes completed","url":"https://www.abs.gov.au/statistics/industry/building-and-construction/building-activity-australia/latest-release","releases":[{"date":"2027-01-13","title":"Building Activity, Australia, September 2026"},{"date":"2027-04-07","title":"Building Activity, Australia, December 2026"},{"date":"2027-07-07","title":"Building Activity, Australia, March 2027"}]},{"id":"approvals","name":"ABS home approvals","url":"https://www.abs.gov.au/statistics/industry/building-and-construction/building-approvals-australia/latest-release","releases":[{"date":"2027-01-11","title":"Building Approvals, Australia, November 2026"},{"date":"2027-02-03","title":"Building Approvals, Australia, December 2026"}]}];
/* the main site's next-polls countdown (NextPollTicker, d1a1d215…js), in the /dawn/ bar.

   build.mjs wraps np-project.js, the cadence tables, the ABS release dates and this file into one sidecar,
   dawn/ticker.<hash>.js, which every dawn page loads. Inside the wrapper `window` is a private
   { AP } object, so the projection can't clobber a page's own window.AP; `doc` is the page and
   `home` the address of dawn/. The roll and every phrase in it are np-project.js's own
   (nextPollItems), so this bar and the main site's name the same houses on the same days.

   Its styles are next-ticker.css, which build.mjs puts in each page's head: the script adds no
   styles to a page already drawn.

   As on the main site it shows on wide screens only, and it seats as many houses as the gap
   between the name and the links holds, nearest first (overdue ahead of everything).

   The economy page (its script tag says data-ticker="economy") counts down the releases it
   charts instead: the ABS's publications, on the dates the Bureau has announced
   (data/abs-releases.json), among the four confidence surveys the main site's Release calendar
   projects. An ABS date goes through the same roll as a poll slot, as a day with an hour and no
   doubt about it, so the two are worded and ordered alike. */
(function () {
  const AP = window.AP;
  const nav = doc.querySelector(".nav"), links = nav && nav.querySelector(".links");
  if (!links || !AP.nextPollItems) return;
  const DAY = 86400000, ABS_MINS = 11 * 60 + 30;   // 11.30 am, Canberra time
  const SURVEYS = {
    "ANZ–Roy Morgan Consumer Confidence": "ANZ–Roy Morgan confidence",
    "Westpac–MI Consumer Sentiment": "Westpac–MI sentiment",
    "Roy Morgan Business Confidence": "Roy Morgan business",
    "NAB Monthly Business Survey": "NAB business",
  };
  const surveyRoll = () => {
    const proj = AP.nextPolls(null, { horizonDays: 62, includeTracked: true });
    const t0 = proj.t0 || 0, now = easternNow(), today = t0 || now.day;
    const nowMs = t0 ? proj.nowMs : today + now.mins * 60000;
    const rows = proj.rows.filter((r) => r.tracked === "confidence");
    const titles = {};
    /* each publication's next date: today's until it is out */
    for (const p of abs) {
      const next = p.releases.find((r) => {
        const day = Date.parse(r.date);
        return day > today || (day === today && nowMs <= day + ABS_MINS * 60000);
      });
      if (!next) continue;
      const day = Date.parse(next.date);
      titles[p.name] = next.title + " (ABS)";
      rows.push({ pollster: p.name, site: p.url, release: day, releaseDow: new Date(day).getUTCDay(),
        releaseMins: ABS_MINS, releaseFrom: ABS_MINS, releaseTo: ABS_MINS, winHalf: 0, spread: 0,
        spreadEarly: 0, spreadLate: 0, slotEarly: 0, slotLate: 0, ahead: 0, loose: false, missed: false,
        cadence: 30 });
    }
    return AP.nextPollItems({ rows, t0: today, nowMs })
      .map((it) => ({ ...it, firm: SURVEYS[it.firm] || it.firm, title: titles[it.firm] }));
  };
  const economy = kind === "economy";
  const roll = economy ? surveyRoll : () => AP.nextPollItems(AP.nextPolls());
  const el = (tag, cls, text) => {
    const e = doc.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  const box = el("div", "dnx dnx-none");
  box.title = economy
    ? "ABS dates are the ones the Bureau has announced, out at 11.30 am Canberra time. Survey dates are projected from each series' recent releases: the earliest each could land"
    : "Projected from each house's recent publication intervals – the earliest each wave could land, not the likeliest. "
      + "A dated slot that passes unrecorded counts up as overdue for two days, then the expectation moves on to the house's next plausible date";
  /* the polls have a page of their own to go to; the economy releases don't */
  const label = el(economy ? "span" : "a", "dnx-lab", economy ? "Next releases" : "Next polls");
  if (!economy) label.href = home + "next/";
  box.appendChild(label);
  nav.insertBefore(box, links);

  const fit = () => {
    const items = box.querySelectorAll(".dnx-item");
    items.forEach((it) => it.classList.remove("dnx-park"));
    const gap = parseFloat(getComputedStyle(box).columnGap) || 0;
    let used = label.offsetWidth, shown = 0;
    const widths = Array.from(items, (it) => it.offsetWidth);
    while (shown < widths.length && used + gap + widths[shown] <= box.clientWidth) used += gap + widths[shown++];
    items.forEach((it, i) => it.classList.toggle("dnx-park", i >= shown));
    /* with room for no house, the label alone would announce an empty list */
    box.classList.toggle("dnx-none", !shown);
  };
  let last = null;
  const render = () => {
    const items = roll();
    /* redrawn only when the words change, so a link under the pointer or holding focus stays */
    const key = JSON.stringify(items);
    if (key === last) return;
    last = key;
    while (box.lastChild !== label) box.removeChild(box.lastChild);
    for (const it of items) {
      const item = el("span", "dnx-item"), firm = el("span", "dnx-firm");
      if (it.site) {
        const a = el("a", null, it.firm), mark = el("span", "dnx-mark", "↗︎");
        a.href = it.site; a.target = "_blank"; a.rel = "noopener noreferrer"; a.title = it.title || "Where " + it.firm + " publishes";
        mark.setAttribute("aria-hidden", "true");
        a.appendChild(mark); firm.appendChild(a);
      } else firm.textContent = it.firm;
      item.appendChild(firm);
      item.appendChild(el("span", "dnx-when" + (it.overdue ? " dnx-late" : ""), it.when + (it.maybe ? " (maybe)" : "")));
      box.appendChild(item);
    }
    fit();
  };
  render();
  /* the words count down ("3 days", "any moment now") */
  setInterval(render, 60000);
  doc.addEventListener("visibilitychange", () => { if (!doc.hidden) render(); });
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(fit).observe(box);
  if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(fit);
})();

})({ AP: { D: { pollCadence: [{"pollster":"Roy Morgan","last":"2026-12-14","cadence":7.5,"loose":false,"spread":1,"spreadEarly":2,"spreadLate":0.5,"basis":"published","lag":0,"lagMeasured":0,"releaseFrom":956,"releaseTo":1046,"releaseMid":1010.5,"releaseTimed":12,"releaseVals":null,"releaseMins":1010.5,"releaseDow":1,"releaseDowN":0,"declared":["day"],"waves":54,"site":"https://www.roymorgan.com/findings","skipped":[],"skippedMonths":[],"recent":[{"field":"2026-10-25","pub":"2026-10-26","mins":1087,"url":"https://www.roymorgan.com/findings/10376-federal-voting-intention-october-26-2026","since":"2026-10-12","gap":14},{"field":"2026-11-08","pub":"2026-11-09","mins":1046,"url":"https://www.roymorgan.com/findings/10377-federal-voting-intention-november-9-2026","since":"2026-10-26","gap":14},{"field":"2026-11-15","pub":"2026-11-16","mins":1001,"url":"https://www.roymorgan.com/findings/10387-federal-voting-intention-november-16-2026","since":"2026-11-09","gap":7},{"field":"2026-11-29","pub":"2026-11-30","mins":1034,"url":"https://www.roymorgan.com/findings/10401-federal-voting-intention-november-30-2026","since":"2026-11-16","gap":14},{"field":"2026-12-13","pub":"2026-12-14","mins":1022,"url":"https://www.roymorgan.com/findings/10418-federal-voting-intention-december-14-2026","since":"2026-11-30","gap":14}],"gapsUsed":8,"slotsSkipped":5},{"pollster":"YouGov","last":"2026-12-16","cadence":14,"loose":false,"spread":1,"spreadEarly":1,"spreadLate":1,"basis":"published","lag":0,"lagMeasured":0,"releaseFrom":300,"releaseTo":300,"releaseMid":300,"releaseTimed":12,"releaseVals":null,"releaseMins":300,"releaseDow":3,"releaseDowN":11,"declared":["evening-before availability"],"eveningBeforeMins":1260,"waves":28,"site":"https://www.news24.com.au/politics/australian-politics","skipped":[],"skippedMonths":[],"recent":[{"field":"2026-10-20","pub":"2026-10-20","mins":1260,"url":"https://www.news24.com.au/politics/australian-politics/unclear-who-forms-government-albanese-loses-twopartypreferred-lead-as-one-nation-remains-ahead-in-primary-vote/news-story/f82666671e83cb159897d384d413ecae","since":"2026-10-07","gap":13},{"field":"2026-11-03","pub":"2026-11-04","mins":300,"url":"https://www.news24.com.au/politics/australian-politics/albaneses-poll-nightmare-deepens-as-voters-turn-on-labor-and-angus-taylor-takes-over-as-preferred-pm/news-story/756ce5bbfcc617e4c05a17856655861b","since":"2026-10-20","gap":15},{"field":"2026-11-17","pub":"2026-11-18","mins":300,"url":"https://www.news24.com.au/politics/australian-politics/labor-falls-to-jointrecord-low-primary-vote-with-just-one-in-five-voters-backing-the-government-on-its-handling-of-the-costofliving-crisis/news-story/304fb361a9e6e88a934d384edcc8fb13","since":"2026-11-04","gap":14},{"field":"2026-12-01","pub":"2026-12-02","mins":300,"url":"https://www.news24.com.au/politics/australian-politics/rock-bottom-albanese-government-crashes-as-labor-reels-from-victorian-wipeout-pms-popularity-hits-new-low/news-story/3bf86c6f6bca62f3cce464e44db0ede8","since":"2026-11-18","gap":14},{"field":"2026-12-15","pub":"2026-12-16","mins":300,"url":"https://www.news24.com.au/politics/australian-politics/labor-plunges-to-worst-ever-polling-position-in-latest-news24-pulse-as-one-nation-leads-in-the-primary-vote-for-the-first-time/news-story/8ef0f93d2f6cd4712b8ab69177adf07e","since":"2026-12-02","gap":14}],"gapsUsed":8},{"pollster":"Newspoll","last":"2026-12-13","cadence":21,"loose":false,"spread":1,"spreadEarly":0,"spreadLate":0,"basis":"published","lag":0,"lagMeasured":0,"releaseFrom":1200,"releaseTo":1260,"releaseMid":1200,"releaseTimed":12,"releaseVals":[1200,1260],"releaseMins":1200,"releaseDow":0,"releaseDowN":12,"declared":[],"waves":22,"site":"https://www.theaustralian.com.au/topics/newspoll?eafs_enabled=false","skipped":[],"skippedMonths":[],"recent":[{"field":"2026-09-17","pub":"2026-09-20","mins":1260,"url":"https://www.theaustralian.com.au/nation/politics/newspoll-support-for-labor-anthony-albanese-crashes/news-story/1a430c02f4dea76c3cc8d92e3b83e455","since":"2026-08-30","gap":21},{"field":"2026-10-08","pub":"2026-10-11","mins":1285,"url":"https://www.theaustralian.com.au/nation/politics/terrible-20s-albanese-taylor-and-hanson-all-stuck-below-30-per-cent-primary-vote-in-newspoll/news-story/70c714118c3eb262e222be862e0a1850","since":"2026-09-20","gap":21},{"field":"2026-10-29","pub":"2026-11-01","mins":1200,"url":"https://www.theaustralian.com.au/nation/politics/newspoll-labor-slumps-as-voters-mark-down-jim-chalmers/news-story/7b4064ac2f0cb1bb1944e6409216eae9","since":"2026-10-11","gap":21},{"field":"2026-11-19","pub":"2026-11-22","mins":1200,"url":"https://www.theaustralian.com.au/nation/politics/newspoll-voters-lose-faith-in-anthony-albanese-angus-taylor-now-preferred-prime-minister/news-story/90905fa4caacd9f45e3b8694cf4a197e","since":"2026-11-01","gap":21},{"field":"2026-12-10","pub":"2026-12-13","mins":1200,"url":"https://www.theaustralian.com.au/nation/politics/newspoll-anthony-albaneses-labor-hits-record-low-as-coalition-begins-major-comeback/news-story/69e925497ccdb0ac99f8d89446681fa6","since":"2026-11-22","gap":21}],"gapsUsed":8},{"pollster":"Resolve","last":"2026-12-07","cadence":28,"loose":false,"spread":4,"spreadEarly":0,"spreadLate":7,"basis":"published","lag":0,"lagMeasured":0,"releaseFrom":1070,"releaseTo":1080,"releaseMid":1080,"releaseTimed":12,"releaseVals":null,"releaseMins":1080,"releaseDow":0,"releaseDowN":11,"declared":[],"waves":19,"site":"https://www.smh.com.au/national/resolve-political-monitor-20210322-p57cvx.html","skipped":[],"skippedMonths":[],"recent":[{"field":"2026-08-15","pub":"2026-08-16","mins":1079,"url":"https://www.smh.com.au/politics/federal/labor-marked-down-on-migration-as-delayed-visa-shake-up-approaches-20260816-p60oq7.html","since":"2026-07-12","gap":35},{"field":"2026-09-12","pub":"2026-09-13","mins":1080,"url":"https://www.smh.com.au/politics/federal/debt-fears-grip-voters-as-albanese-s-approval-rating-slides-20260913-p60wv8.html","since":"2026-08-16","gap":28},{"field":"2026-10-10","pub":"2026-10-11","mins":1080,"url":"https://www.smh.com.au/politics/federal/voters-cool-on-hanson-as-albanese-wears-the-blame-for-cost-of-living-20261011-p614hp.html","since":"2026-09-13","gap":28},{"field":"2026-11-07","pub":"2026-11-08","mins":1080,"url":"https://www.smh.com.au/politics/federal/only-one-in-five-voters-trust-albanese-now-as-blame-sticks-for-cost-of-living-20261108-p61cbo.html","since":"2026-10-11","gap":28},{"field":"2026-12-05","pub":"2026-12-07","mins":300,"url":"https://www.smh.com.au/politics/federal/labor-s-primary-vote-crashes-to-its-lowest-point-this-term-20261207-p61k5c.html","since":"2026-11-08","gap":29}],"gapsUsed":8},{"pollster":"Essential","last":"2026-12-16","cadence":28,"loose":false,"spread":7,"spreadEarly":7,"spreadLate":7,"basis":"published","lag":0,"lagMeasured":0,"releaseFrom":60,"releaseTo":60,"releaseMid":60,"releaseTimed":12,"releaseVals":null,"releaseMins":60,"releaseDow":3,"releaseDowN":12,"declared":[],"waves":16,"site":"https://www.theguardian.com/australia-news/essential-poll","skipped":["2026-08-26"],"skippedMonths":[],"recent":[{"field":"2026-08-31","pub":"2026-09-02","mins":60,"url":"https://www.theguardian.com/australia-news/2026/sep/02/guardian-essential-poll-one-nation-popularity-slips-albanese-records-lowest-approval-as-prime-minister-ntwnfb","since":"2026-07-29","gap":35},{"field":"2026-09-28","pub":"2026-09-30","mins":60,"url":"https://www.theguardian.com/australia-news/2026/sep/29/guardian-essential-poll-coalitions-primary-vote-sinks-to-lowest-ever-as-majority-support-hardline-immigration-ideas","since":"2026-09-02","gap":28},{"field":"2026-10-26","pub":"2026-10-28","mins":60,"url":"https://www.theguardian.com/australia-news/2026/oct/28/guardian-essential-poll-labor-albanese-one-nation-hanson-coalition-ntwnfb","since":"2026-09-30","gap":28},{"field":"2026-11-23","pub":"2026-11-25","mins":60,"url":"https://www.theguardian.com/australia-news/2026/nov/25/guardian-essential-poll-anthony-albaneses-ai-datacentres-labor-one-nation-coalition","since":"2026-10-28","gap":28},{"field":"2026-12-14","pub":"2026-12-16","mins":60,"url":"https://www.theguardian.com/australia-news/2026/dec/16/guardian-essential-poll-australians-end-2026-pessimistic","since":"2026-11-25","gap":21}],"gapsUsed":8},{"pollster":"RedBridge/Accent","last":"2026-12-06","cadence":31.5,"loose":false,"spread":4,"spreadEarly":0,"spreadLate":7,"basis":"published","lag":0,"lagMeasured":0,"releaseFrom":1080,"releaseTo":1080,"releaseMid":1080,"releaseTimed":12,"releaseVals":null,"releaseMins":1080,"releaseDow":0,"releaseDowN":10,"declared":["month-end rhythm"],"monthEnd":true,"monthEndKept":5,"monthEndN":8,"waves":19,"site":"https://www.afr.com/topic/redbridge-accent-poll-6ikd","skipped":["2026-09-27","2026-11-01","2026-11-29"],"skippedMonths":[],"recent":[{"field":"2026-07-30","pub":"2026-08-02","mins":1080,"url":"https://www.afr.com/politics/federal/arm-wrestle-one-nation-retakes-lead-over-labor-in-latest-poll-20260802-p60kn6","since":"2026-06-28","gap":35},{"field":"2026-08-28","pub":"2026-08-30","mins":1080,"url":"https://www.afr.com/politics/federal/cost-of-living-still-king-for-voters-but-immigration-debt-on-the-rise-20260830-p60srn","since":"2026-08-02","gap":28},{"field":"2026-10-02","pub":"2026-10-04","mins":1080,"url":"https://www.afr.com/politics/federal/voters-turn-on-albanese-and-chalmers-as-economic-concerns-bite-20261004-p612n5","since":"2026-08-30","gap":35},{"field":"2026-11-06","pub":"2026-11-08","mins":1080,"url":"https://www.afr.com/politics/federal/blow-for-pm-as-coalition-closes-in-on-labor-20261108-p61cbv","since":"2026-10-04","gap":35},{"field":"2026-12-03","pub":"2026-12-06","mins":1080,"url":"https://www.afr.com/politics/federal/labor-hits-record-low-as-voters-warm-to-angus-taylor-20261206-p61k5l","since":"2026-11-08","gap":28}],"gapsUsed":8},{"pollster":"DemosAU","last":"2026-11-24","cadence":33,"loose":true,"spread":12,"spreadEarly":12,"spreadLate":12,"basis":"published","lag":0,"lagMeasured":0,"releaseFrom":300,"releaseTo":1200,"releaseMid":517,"releaseTimed":12,"releaseVals":null,"releaseMins":517,"releaseDow":null,"releaseDowN":0,"declared":["calendar-month rhythm"],"calMonth":true,"calDays":[1,27],"minPubGap":18,"waves":12,"site":"https://www.capitalbrief.com/topic/polling/","skipped":[],"skippedMonths":["2026-10"],"recent":[{"field":"2026-07-08","pub":"2026-07-13","mins":524,"url":"https://www.capitalbrief.com/newsletter/pauline-hansons-agenda-takes-a-hit-in-new-poll-701d8498-f9f1-43f6-ab7c-dd8d236dfa78/","since":"2026-06-22","gap":21},{"field":"2026-08-20","pub":"2026-08-24","mins":531,"url":"https://www.capitalbrief.com/newsletter/hanson-support-plunges-in-new-poll-7ec0e908-55c4-434a-bd91-97190dcf30ff/","since":"2026-07-13","gap":42},{"field":"2026-09-14","pub":"2026-09-17","mins":510,"url":"https://www.capitalbrief.com/newsletter/exclusive-poll-voters-back-social-media-reform-fbd908f1-a09e-4d1e-9713-9c8c02dd0d31/","since":"2026-08-24","gap":24},{"field":"2026-10-26","pub":"2026-11-01","mins":1200,"url":"https://www.capitalbrief.com/article/coalition-gets-crucial-polling-boost-ahead-of-bruising-week-for-labor-1cdc69fb-9d9a-4995-9640-6f8e3304cb8c/","since":"2026-09-17","gap":45},{"field":"2026-11-22","pub":"2026-11-24","mins":300,"url":"https://www.capitalbrief.com/article/exclusive-albanese-suffers-polling-hit-as-voters-blame-labor-for-the-economy-24fd0409-8d67-45e8-9b09-b7ce23e19ef8/","since":"2026-11-01","gap":23}],"gapsUsed":8},{"pollster":"Ipsos","tracked":"issues","last":"2026-12-07","cadence":33,"loose":false,"spread":8,"spreadEarly":5,"spreadLate":10,"basis":"published","lag":0,"lagMeasured":0,"releaseFrom":null,"releaseTo":null,"releaseMid":null,"releaseTimed":0,"releaseVals":null,"releaseMins":null,"releaseDow":null,"releaseDowN":0,"declared":[],"waves":11,"site":"https://www.ipsos.com/en-au/issuesmonitor","skipped":[],"skippedMonths":[],"recent":[{"field":"2026-08-05","pub":"2026-08-05","mins":null,"url":"https://www.ipsos.com/sites/default/files/ct/publication/documents/2026-08/IM_Nat_Jul_26_v2.pdf","since":"2026-07-23","gap":13},{"field":"2026-09-02","pub":"2026-09-02","mins":null,"url":"https://www.ipsos.com/sites/default/files/ct/publication/documents/2026-09/IM_Nat_Aug_26_v1.pdf","since":"2026-08-05","gap":28},{"field":"2026-10-09","pub":"2026-10-09","mins":null,"url":"https://www.ipsos.com/sites/default/files/IM_Nat_Sep_26_V3.pdf","since":"2026-09-02","gap":37},{"field":"2026-11-09","pub":"2026-11-09","mins":null,"url":"https://www.ipsos.com/sites/default/files/ct/publication/documents/2026-11/IM_Nat_Oct_26_v3.pdf","since":"2026-10-09","gap":31},{"field":"2026-12-07","pub":"2026-12-07","mins":null,"url":"https://www.ipsos.com/sites/default/files/IM_Nat_Nov26_v5.pdf","since":"2026-11-09","gap":28}],"gapsUsed":8},{"pollster":"SEC Newgate","tracked":"direction","last":"2026-11-27","cadence":63,"loose":true,"spread":26,"spreadEarly":16,"spreadLate":36,"basis":"published","lag":0,"lagMeasured":0,"releaseFrom":null,"releaseTo":null,"releaseMid":null,"releaseTimed":0,"releaseVals":null,"releaseMins":null,"releaseDow":null,"releaseDowN":0,"declared":[],"waves":8,"site":"https://www.secnewgate.com.au/news-views/?_category=research","skipped":[],"skippedMonths":[],"recent":[{"field":"2026-02-09","pub":"2026-02-17","mins":1011,"url":"https://www.secnewgate.com.au/wp-content/uploads/2026/02/SEC-Newgate-Mood-of-the-Nation-Report-February-2026-1.pdf","since":"2025-11-10","gap":99},{"field":"2026-05-18","pub":"2026-05-27","mins":783,"url":"https://www.secnewgate.com.au/wp-content/uploads/2026/05/SEC-Newgate-Mood-of-the-Nation-Report-May-2026-1.pdf","since":"2026-02-17","gap":99},{"field":"2026-07-13","pub":"2026-07-21","mins":1010,"url":"https://www.secnewgate.com.au/wp-content/uploads/2026/07/SEC-Newgate-Mood-of-the-Nation-Report-July-2026.pdf","since":"2026-05-27","gap":55},{"field":"2026-09-14","pub":"2026-09-22","mins":929,"url":"https://www.secnewgate.com.au/wp-content/uploads/2026/09/SEC-Newgate-Mood-of-the-Nation-September-2026-Report.pdf","since":"2026-07-21","gap":63},{"field":"2026-11-23","pub":"2026-11-27","mins":1036,"url":"https://www.secnewgate.com.au/wp-content/uploads/2026/11/SEC-Newgate-Mood-of-the-Nation-Report-Nov-2026-W28.pdf","since":"2026-09-22","gap":66}],"gapsUsed":7},{"pollster":"Spectre Strategy","last":"2026-11-09","cadence":120,"loose":false,"spread":26,"spreadEarly":21,"spreadLate":30,"basis":"published","lag":0,"lagMeasured":0,"releaseFrom":null,"releaseTo":null,"releaseMid":null,"releaseTimed":0,"releaseVals":null,"releaseMins":null,"releaseDow":null,"releaseDowN":0,"declared":[],"waves":5,"site":"https://www.spectrestrategy.com/blog-3-1","skipped":[],"skippedMonths":[],"recent":[{"field":"2025-07-01","pub":"2025-07-08","mins":675,"url":"https://www.spectrestrategy.com/blog-3-1/austalian-federal-polling-update-july-2025","since":null,"gap":null},{"field":"2025-11-17","pub":"2025-11-20","mins":null,"url":"https://www.dailytelegraph.com.au/news/nsw/spectre-strategy-poll-shows-respondents-more-concerned-about-immigration-than-climate/news-story/6fe382b1d847963086dd66f2a89e4ea8","since":"2025-07-08","gap":135},{"field":"2026-04-08","pub":"2026-04-19","mins":745,"url":"https://www.spectrestrategy.com/blog-3-1/australian-federal-political-update-april-2026","since":"2025-11-20","gap":150},{"field":"2026-07-23","pub":"2026-07-27","mins":633,"url":"https://www.spectrestrategy.com/blog-3-1/australian-federal-political-update-april-2026-lrxjw","since":"2026-04-19","gap":99},{"field":"2026-11-03","pub":"2026-11-09","mins":553,"url":"https://www.spectrestrategy.com/blog-3-1/australian-federal-political-update-november-2026-lrxjw-682xb","since":"2026-07-27","gap":105}],"gapsUsed":4},{"pollster":"ANZ–Roy Morgan Consumer Confidence","tracked":"confidence","last":"2026-12-22","cadence":7,"loose":false,"spread":1,"spreadEarly":0,"spreadLate":0,"basis":"published","lag":0,"lagMeasured":0,"releaseFrom":null,"releaseTo":null,"releaseMid":null,"releaseTimed":0,"releaseVals":null,"releaseMins":null,"releaseDow":2,"releaseDowN":12,"declared":[],"waves":359,"site":"https://www.roymorgan.com/findings","skipped":[],"skippedMonths":[],"recent":[{"field":"2026-11-24","pub":"2026-11-24","mins":null,"url":"https://www.roymorgan.com/findings/10115-anz-roy-morgan-consumer-confidence-november-24","since":"2026-11-17","gap":7},{"field":"2026-12-01","pub":"2026-12-01","mins":null,"url":"https://www.roymorgan.com/findings/10120-anz-roy-morgan-consumer-confidence-december-1","since":"2026-11-24","gap":7},{"field":"2026-12-08","pub":"2026-12-08","mins":null,"url":"https://www.roymorgan.com/findings/10125-anz-roy-morgan-consumer-confidence-december-8","since":"2026-12-01","gap":7},{"field":"2026-12-15","pub":"2026-12-15","mins":null,"url":"https://www.roymorgan.com/findings/10130-anz-roy-morgan-consumer-confidence-december-15","since":"2026-12-08","gap":7},{"field":"2026-12-22","pub":"2026-12-22","mins":null,"url":"https://www.roymorgan.com/findings/10135-anz-roy-morgan-consumer-confidence-december-22","since":"2026-12-15","gap":7}],"gapsUsed":8},{"pollster":"Roy Morgan Business Confidence","tracked":"confidence","last":"2026-12-08","cadence":28,"loose":false,"spread":7,"spreadEarly":3,"spreadLate":10,"basis":"published","lag":0,"lagMeasured":0,"releaseFrom":null,"releaseTo":null,"releaseMid":null,"releaseTimed":0,"releaseVals":null,"releaseMins":null,"releaseDow":null,"releaseDowN":0,"declared":[],"waves":87,"site":"https://www.roymorgan.com/findings","skipped":[],"skippedMonths":[],"recent":[{"field":"2026-08-04","pub":"2026-08-04","mins":null,"url":"https://www.roymorgan.com/findings/10296-roy-morgan-business-confidence-july-2026","since":"2026-07-07","gap":28},{"field":"2026-09-08","pub":"2026-09-08","mins":null,"url":"https://www.roymorgan.com/findings/10336-roy-morgan-business-confidence-august-2026","since":"2026-08-04","gap":35},{"field":"2026-10-16","pub":"2026-10-16","mins":null,"url":"https://www.roymorgan.com/findings/10356-roy-morgan-business-confidence-september-2026","since":"2026-09-08","gap":38},{"field":"2026-11-10","pub":"2026-11-10","mins":null,"url":"https://www.roymorgan.com/findings/10396-roy-morgan-business-confidence-october-2026","since":"2026-10-16","gap":25},{"field":"2026-12-08","pub":"2026-12-08","mins":null,"url":"https://www.roymorgan.com/findings/10426-roy-morgan-business-confidence-november-2026","since":"2026-11-10","gap":28}],"gapsUsed":8},{"pollster":"NAB Monthly Business Survey","tracked":"confidence","last":"2026-12-08","cadence":28,"loose":false,"spread":4,"spreadEarly":0,"spreadLate":7,"basis":"published","lag":0,"lagMeasured":0,"releaseFrom":null,"releaseTo":null,"releaseMid":null,"releaseTimed":0,"releaseVals":null,"releaseMins":null,"releaseDow":2,"releaseDowN":12,"declared":[],"waves":18,"site":"https://www.nab.com.au/news/economy-markets","skipped":[],"skippedMonths":[],"recent":[{"field":"2026-08-11","pub":"2026-08-11","mins":null,"url":"https://www.nab.com.au/news/economy-markets/nab-business-survey-july-2026","since":"2026-07-14","gap":28},{"field":"2026-09-08","pub":"2026-09-08","mins":null,"url":"https://www.nab.com.au/news/economy-markets/business-conditions-drop-into-negative-territory-business-survey-august26","since":"2026-08-11","gap":28},{"field":"2026-10-13","pub":"2026-10-13","mins":null,"url":"https://www.nab.com.au/news/economy-markets/triple-squeeze-hits-business-confidence---nab-monthly-business-s","since":"2026-09-08","gap":35},{"field":"2026-11-10","pub":"2026-11-10","mins":null,"url":"https://www.nab.com.au/news/economy-markets/nab-monthly-business-survey--order-books-thin-as-business-sentim","since":"2026-10-13","gap":28},{"field":"2026-12-08","pub":"2026-12-08","mins":null,"url":"https://www.nab.com.au/news/economy-markets/nab-monthly-business-survey--business-conditions-hit-new-low-in-","since":"2026-11-10","gap":28}],"gapsUsed":8},{"pollster":"Westpac–MI Consumer Sentiment","tracked":"confidence","last":"2026-12-15","cadence":35,"loose":false,"spread":7,"spreadEarly":14,"spreadLate":0,"basis":"published","lag":0,"lagMeasured":0,"releaseFrom":null,"releaseTo":null,"releaseMid":null,"releaseTimed":0,"releaseVals":null,"releaseMins":null,"releaseDow":2,"releaseDowN":12,"declared":[],"waves":55,"site":"https://www.westpaciq.com.au/economics/","skipped":[],"skippedMonths":[],"recent":[{"field":"2026-08-18","pub":"2026-08-18","mins":null,"url":"https://www.westpaciq.com.au/economics/2026/08/consumer-sentiment-august-2026/","since":"2026-07-14","gap":35},{"field":"2026-09-08","pub":"2026-09-08","mins":null,"url":"https://www.westpaciq.com.au/economics/2026/09/consumer-sentiment-september-2026/","since":"2026-08-18","gap":21},{"field":"2026-10-06","pub":"2026-10-06","mins":null,"url":"https://www.westpaciq.com.au/economics/2026/10/consumer-sentiment-october-2026/","since":"2026-09-08","gap":28},{"field":"2026-11-10","pub":"2026-11-10","mins":null,"url":"https://www.westpaciq.com.au/economics/2026/11/consumer-sentiment-november-2026/","since":"2026-10-06","gap":35},{"field":"2026-12-15","pub":"2026-12-15","mins":null,"url":"https://www.westpaciq.com.au/economics/2026/12/consumer-sentiment-december-2026/","since":"2026-11-10","gap":35}],"gapsUsed":8}] } } });
})(document, new URL(".", document.currentScript.src).href, document.currentScript.getAttribute("data-ticker"));
