/* site-shell.js – written by .build/newtracker/build.mjs from
   .build/site-shell.mjs on every build; edit it there. */
(function () {
  var KEY = "auspol.tweaks", root = document.documentElement;
  var mq = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  var read = function () { try { return JSON.parse(localStorage.getItem(KEY) || "null") || {}; } catch (e) { return {}; } };
  var isDark = function () { return root.classList.contains("sh-dark") || (!root.classList.contains("sh-light") && !!(mq && mq.matches)); };
  var cells = document.querySelectorAll(".sh-cell");
  var metas = document.querySelectorAll('meta[name="theme-color"]');
  var paint = function () {
    var d = isDark();
    for (var i = 0; i < cells.length; i++) cells[i].setAttribute("aria-pressed", String((cells[i].getAttribute("data-theme") === "dark") === d));
    // the browser's own bar follows an explicit choice too
    var t = root.classList.contains("sh-dark") ? "#1a1612" : root.classList.contains("sh-light") ? "#faf6f0" : null;
    for (var j = 0; j < metas.length; j++) {
      if (!metas[j].hasAttribute("data-sh-orig")) metas[j].setAttribute("data-sh-orig", metas[j].getAttribute("content"));
      metas[j].setAttribute("content", t || metas[j].getAttribute("data-sh-orig"));
    }
  };
  for (var i = 0; i < cells.length; i++) cells[i].addEventListener("click", function () {
    var theme = this.getAttribute("data-theme");
    root.classList.remove("sh-light", "sh-dark");
    root.classList.add("sh-" + theme);
    var t = read(); t.theme = theme;
    try { localStorage.setItem(KEY, JSON.stringify(t)); } catch (e) {}
    paint();
  });
  if (mq) (mq.addEventListener ? mq.addEventListener("change", paint) : mq.addListener(paint));
  paint();

  /* The lockup squares itself off only while the two words happen to MEASURE
     the same, and at 30px Source Sans 3 sets 'tracker' about 3px short of
     'auspol'. The shortfall is measured and closed, not guessed – the main
     page's Header braces its own copy of this same routine, so both lockups
     square off identically off whatever face actually rendered. The trailing
     letter-spacing unit comes back off BOTH measurements first: it widens
     the box by one unit more than it widens the ink. */
  /* re-squared too (fillCopy swaps in the main page's current words) */
  var alignWm = function () {};
  var wn = document.querySelector(".wm-name"), wt = document.querySelector(".wm-track");
  if (wn && wt) {
    var ink = function (el) {
      var ls = parseFloat(getComputedStyle(el).letterSpacing);
      return el.getBoundingClientRect().width - (isNaN(ls) ? 0 : ls);
    };
    var align = function () {
      wn.style.letterSpacing = ""; wt.style.letterSpacing = "";
      var wide = ink(wn) >= ink(wt) ? wn : wt, narrow = wide === wn ? wt : wn;
      var gaps = narrow.textContent.length - 1;
      if (gaps < 1) return;
      var base = parseFloat(getComputedStyle(narrow).letterSpacing);
      narrow.style.letterSpacing = (((isNaN(base) ? 0 : base) + (ink(wide) - ink(narrow)) / gaps)).toFixed(3) + "px";
    };
    alignWm = align;
    align();
    if (document.fonts) document.fonts.ready.then(align);
  }

  /* ---- the main page's next-poll projection (np-project.js, verbatim) ---- */
  window.AP = window.AP || {};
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

  /* ---- the tab bar pins as the main page's does (Tabs, d1a1d215…js) -------
     A zero-height sentinel marks the bar's natural place; once it scrolls
     off the top the sticky bar has caught it, and .pinned condenses the set,
     lifts the bar, docks the score and moves the countdown (all CSS). */
  var nav = document.querySelector(".sh-tabs"), sent = document.querySelector(".sh-tabs-sentinel");
  var next = document.querySelector(".sh-next");
  var fitNext = function () {};
  if (nav && sent && "IntersectionObserver" in window) {
    new IntersectionObserver(function (es) {
      nav.classList.toggle("pinned", !es[0].isIntersecting);
      fitNext(); setTimeout(fitNext, 420);
      mWake();
    }, { threshold: 0 }).observe(sent);
  }
  /* ---- the ☰ menu (the main page's Tabs menu): hangs off the button,
     arrow keys walk it, Escape or a press outside closes it ------------- */
  var mBtn = document.querySelector(".sh-menu-btn"), mPop = document.getElementById("sh-menu");
  var mWake = function () {};
  if (nav && mBtn && mPop) {
    var mAll = null, mTwo = null;
    var mItems = function () {
      var all = mPop.querySelectorAll('[role="menuitem"]'), out = [];
      for (var mi = 0; mi < all.length; mi++) if (all[mi].offsetParent !== null) out.push(all[mi]);
      return out;
    };
    /* the main page's placeMenu: the sheet from the tab's left edge, 8px
       inside the screen, ending with the tab where it comes within a
       corner's reach of it; its top edge open between the tab's sides;
       the rows scrolling inside the screen only while the bar is stuck */
    var mPlace = function () {
      var br = mBtn.getBoundingClientRect(), nr = nav.getBoundingClientRect(), vw = window.innerWidth;
      var pp = mBtn.querySelector(".sh-menu-paper"), pr = pp ? pp.getBoundingClientRect() : br;
      /* the tab through the set's pin glide - where it sat when the glide
         began (ga), where it will rest (gb), how far along (gt): the main
         page's menuGlide, which says why */
      var ga = pr, gb = pr, gt = 1, set = nav.querySelector(".sh-tabs-set");
      try {
        var runs = set.getAnimations ? set.getAnimations() : [], ks = null;
        for (var ai = 0; ai < runs.length; ai++) if (runs[ai].transitionProperty === "transform" && runs[ai].effect) ks = runs[ai].effect.getKeyframes();
        if (ks && ks.length > 1) {
          var sc = function (v) { return new DOMMatrix(v || "none").a || 1; };
          var s = sc(getComputedStyle(set).transform), sa = sc(ks[0].transform), sb = sc(ks[ks.length - 1].transform);
          if (Math.abs(sb - sa) >= 1e-4) {
            var x0 = set.getBoundingClientRect().left;
            var at = function (k) { return { left: x0 + (pr.left - x0) * k / s, right: x0 + (pr.right - x0) * k / s }; };
            ga = at(sa); gb = at(sb); gt = Math.min(1, Math.max(0, (s - sa) / (sb - sa)));
          }
        }
      } catch (e) { ga = gb = pr; gt = 1; }
      /* two columns from 1060px, as the main page's menu (2026-10-25): each
         column a sheet of its own, read down the first and then the second;
         the wider sheet keeps to the page's frame (the bar's inner box) */
      var two = vw >= 1060, list0 = mPop.querySelector(".sh-menu-list"), fin = nav.querySelector(".sh-tabs-inner");
      mPop.classList.toggle("sh-menu-two", two);
      /* the rows move between the columns only when the rung changes - mPlace
         runs every frame of the pin's glide, and a re-appended row drops focus */
      if (list0 && two !== mTwo) {
        mTwo = two;
        if (!mAll) mAll = Array.prototype.slice.call(mPop.querySelectorAll(".sh-menu-item"));
        var cols = list0.querySelectorAll(".sh-menu-col");
        if (two) {
          var c1 = cols[0], c2 = cols[1];
          if (!c1) { c1 = document.createElement("div"); c2 = document.createElement("div"); c1.className = c2.className = "sh-menu-col"; list0.appendChild(c1); list0.appendChild(c2); }
          var pages = mAll.filter(function (el) { return !el.classList.contains("sh-menu-info"); }), k = Math.ceil(pages.length / 2);
          mAll.forEach(function (el) { var at = pages.indexOf(el); (at > -1 && at < k ? c1 : c2).appendChild(el); });
        } else if (cols.length) {
          mAll.forEach(function (el) { list0.appendChild(el); });
          for (var ci = cols.length - 1; ci >= 0; ci--) list0.removeChild(cols[ci]);
        }
      }
      var fr = two && fin ? fin.getBoundingClientRect() : null, lo = fr ? fr.left : 8, hi = fr ? fr.right : vw - 8;
      var w0 = Math.min(two ? 968 : 492, vw - 16, Math.round(hi - lo));
      /* the sheet for a tab at q; through the glide its edges run from the
         seat where the glide began to the seat at rest, in step with it, so
         none overshoots (the main page's placeMenu, which says why) */
      var seatAt = function (q) {
        var L = Math.round(Math.min(Math.max(q.left, lo), hi - w0)), R = L + w0;
        var tied = q.left - L < 16, ends = R - q.right < 16;
        if (tied) L = q.left;
        if (ends) R = q.right;
        return { L: L, R: R, tied: tied, ends: ends };
      };
      var A = seatAt(ga), B = seatAt(gb);
      var L = A.L + (B.L - A.L) * gt, R = A.R + (B.R - A.R) * gt, w = R - L, tied = B.tied, ends = B.ends;
      var gA = Math.max(0, pr.left - L + 1), gB = Math.max(gA, Math.min(w, pr.right - L - 1));
      var stuck = nav.classList.contains("pinned") && getComputedStyle(nav).position === "sticky";
      mPop.style.top = Math.round(br.bottom - nr.top) + "px";
      mPop.style.left = (L - nr.left) + "px";
      mPop.style.right = "auto";
      mPop.style.width = w + "px";
      mPop.style.setProperty("--gap-a", gA + "px");
      mPop.style.setProperty("--gap-b", gB + "px");
      mPop.style.borderTopLeftRadius = tied ? "0" : "";
      mPop.style.borderTopRightRadius = ends ? "0" : "";
      var list = mPop.querySelector(".sh-menu-list");
      /* the main page's fit, chrome and all: the 12px clearance runs to the
         pop's bottom border, so its two border pixels come off the list */
      if (list) list.style.maxHeight = stuck ? Math.max(160, Math.floor(window.innerHeight - br.bottom - 12 - (mPop.offsetHeight - list.offsetHeight || 2))) + "px" : "";
    };
    /* the sheet follows the tab on every frame the tab moves (the main page's
       Tabs follow, 2026-10-27): the pin's .38s condense runs on after the
       scroll that set it off has stopped, so a scroll-only seat froze the
       sheet off the tab. A scroll, a resize, the pin or a transition in the
       bar wakes a frame loop that seats it before each paint and sleeps once
       the tab has held still for a few frames */
    var mRaf = 0, mStill = 0, mLast = "";
    var mTick = function () {
      mRaf = 0;
      if (mPop.hidden) return;
      mPlace();
      var pp = mBtn.querySelector(".sh-menu-paper") || mBtn, r = pp.getBoundingClientRect();
      var key = r.left + "," + r.right + "," + r.bottom;
      mStill = key === mLast ? mStill + 1 : 0;
      mLast = key;
      if (mStill < 4) mRaf = requestAnimationFrame(mTick);
    };
    mWake = function () {
      if (mPop.hidden) return;
      mPlace(); mStill = 0;
      if (!mRaf) mRaf = requestAnimationFrame(mTick);
    };
    var mOpen = function (at) {
      mPlace(); mPop.hidden = false; mWake(); mBtn.setAttribute("aria-expanded", "true");
      if (at != null) { var its = mItems(), el = at < 0 ? its[its.length - 1] : its[at]; if (el) el.focus(); }
    };
    var mClose = function (refocus) {
      if (mPop.hidden) return;
      mPop.hidden = true; mBtn.setAttribute("aria-expanded", "false");
      if (refocus) mBtn.focus();
    };
    mBtn.addEventListener("click", function (e) {
      if (mPop.hidden) mOpen(e.detail ? null : 0);
      else { mClose(false); if (e.detail) mBtn.blur(); }
    });
    mBtn.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown") { e.preventDefault(); mOpen(0); }
      else if (e.key === "ArrowUp") { e.preventDefault(); mOpen(-1); }
      else if (e.key === "Escape") mClose(true);
    });
    mPop.addEventListener("keydown", function (e) {
      var its = mItems(), i = its.indexOf(document.activeElement), to = null;
      if (e.key === "ArrowDown") to = its[(i + 1) % its.length];
      else if (e.key === "ArrowUp") to = its[(i - 1 + its.length) % its.length];
      else if (e.key === "Home") to = its[0];
      else if (e.key === "End") to = its[its.length - 1];
      else if (e.key === "Escape") { e.preventDefault(); mClose(true); return; }
      else if (e.key === "Tab") { mClose(false); return; }
      else if (e.key === " ") { e.preventDefault(); if (document.activeElement) document.activeElement.click(); return; }
      if (to) { e.preventDefault(); to.focus(); }
    });
    /* the ledger's numbers are keys, as on the main page: while the menu
       is open a digit follows that numbered row (its own link, so the
       satellite pages load the page for real). A modified chord (Cmd-1's
       tab switch) and a key typed into a field pass through */
    document.addEventListener("keydown", function (e) {
      if (mPop.hidden || e.metaKey || e.ctrlKey || e.altKey) return;
      if (!(e.key >= "1" && e.key <= "9")) return;
      var t = e.target;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      var el = mItems()[Number(e.key) - 1];
      if (el) { e.preventDefault(); el.click(); }
    });
    /* ...and before the sheet opens, as on the main page's bar (its
       menuDigitLive claim): a digit with the pointer resting on the bar,
       or focus held inside it, follows the page the ledger numbers for it.
       The guards are the same set, and Info joins the list only where the
       bar has hidden its tab */
    var mHover = false;
    nav.addEventListener("pointerenter", function () { mHover = true; });
    nav.addEventListener("pointerleave", function () { mHover = false; });
    document.addEventListener("keydown", function (e) {
      if (!mPop.hidden) return;
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      if (!(e.key >= "1" && e.key <= "9")) return;
      var t = e.target;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      var a = document.activeElement, inside = a && nav.contains(a);
      if (!inside) {
        if (!mHover) return;
        if (a && a.tagName !== "BODY" && a.tagName !== "HTML") return;
        var sel = window.getSelection && window.getSelection();
        if (sel && !sel.isCollapsed) return;
      }
      var infoTab = nav.querySelector(".sh-tab-pinhide");
      var infoOut = !!(infoTab && infoTab.offsetParent === null);
      var rows = mPop.querySelectorAll('[role="menuitem"]'), list = [];
      for (var mi = 0; mi < rows.length; mi++) {
        if (rows[mi].className.indexOf("sh-menu-info") >= 0 && !infoOut) continue;
        list.push(rows[mi]);
      }
      var el = list[Number(e.key) - 1];
      if (!el) return;
      e.preventDefault();
      el.click();
    });
    document.addEventListener("pointerdown", function (e) {
      if (!mPop.hidden && !mPop.contains(e.target) && !mBtn.contains(e.target)) mClose(false);
    }, true);
    window.addEventListener("resize", mWake);
    window.addEventListener("scroll", mWake, { passive: true });
    nav.addEventListener("transitionrun", mWake);
    nav.addEventListener("transitionend", mWake);
  }
  /* the pinned set's END scale, off a parked pinned bar, so the countdown's
     room is measured against where the glide is heading and the scale in
     the CSS stays the one source (pinnedSetScale on the main page) */
  var probe = null;
  var pinnedScale = function () {
    if (!probe) {
      probe = document.createElement("div");
      probe.className = "sh-tabs pinned";
      probe.setAttribute("aria-hidden", "true");
      probe.style.cssText = "position:absolute;left:-9999px;top:-9999px;visibility:hidden;pointer-events:none";
      probe.innerHTML = '<div class="sh-tabs-set"></div>';
      document.body.appendChild(probe);
    }
    var t = getComputedStyle(probe.firstChild).transform;
    if (!t || t === "none") return 1;
    return parseFloat(t.slice(t.indexOf("(") + 1)) || 1;
  };
  /* the fit pass (NextPollTicker's): as many of the roll as clear the tab
     set – right-seated unpinned, centred between the set and the docked
     score once pinned – and the rest parked, still measurable */
  fitNext = function () {
    if (!next || next.hidden || !nav) return;
    var inner = next.parentElement, innerR = inner.getBoundingClientRect();
    if (innerR.width < 1) return;
    var items = next.querySelectorAll(".sh-tn-item");
    for (var i = 0; i < items.length; i++) items[i].classList.remove("sh-tn-park");
    var setEl = inner.querySelector(".sh-tabs-set"), pinned = nav.classList.contains("pinned");
    var setRight = setEl.getBoundingClientRect().left + setEl.offsetWidth * (pinned ? pinnedScale() : 1);
    var SAFE = 56, budget;
    if (pinned) {
      var sc = inner.querySelector(".sh-score"), sr = sc && !sc.hidden ? sc.getBoundingClientRect() : null;
      var c = (innerR.left + innerR.right) / 2;
      budget = 2 * Math.max(0, Math.min(c - setRight, (sr && sr.width ? sr.left : innerR.right) - c) - SAFE);
    } else budget = innerR.right - setRight - SAFE;
    var gap = parseFloat(getComputedStyle(next).columnGap) || 0, used = next.firstElementChild.offsetWidth;
    for (var k = 0; k < items.length; k++) {
      if (used + gap + items[k].offsetWidth > budget) {
        for (var j = k; j < items.length; j++) items[j].classList.add("sh-tn-park");
        break;
      }
      used += gap + items[k].offsetWidth;
    }
  };
  var mk = function (tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  var renderNext = function (n) {
    if (!next || !n.pollCadence || !window.AP.nextPollItems) return;
    window.AP.D = { pollCadence: n.pollCadence };
    var items = window.AP.nextPollItems(window.AP.nextPolls());
    while (next.children.length > 1) next.removeChild(next.lastChild);
    for (var i = 0; i < items.length; i++) {
      var it = items[i], item = mk("span", "sh-tn-item"), firm = mk("span", "sh-tn-firm");
      if (it.site) {
        var a = mk("a", "sh-tn-link", it.firm);
        a.href = it.site; a.target = "_blank"; a.rel = "noopener noreferrer"; a.title = "Where " + it.firm + " publishes";
        var mark = mk("span", "sh-plink", "↗︎"); mark.setAttribute("aria-hidden", "true");
        a.appendChild(mark); firm.appendChild(a);
      } else firm.textContent = it.firm;
      var when = mk("span", "sh-tn-when" + (it.overdue ? " sh-tn-overdue" : ""), it.when);
      if (it.maybe) when.appendChild(mk("span", "sh-tn-maybe", " (maybe)"));
      item.appendChild(firm); item.appendChild(when); next.appendChild(item);
    }
    next.hidden = !items.length;
    fitNext();
  };
  var startNext = function (n) {
    renderNext(n);
    // the labels count down ("3 days", "any moment now"), so they refresh as the main page's do
    setInterval(function () { renderNext(n); }, 60000);
    if (next && window.ResizeObserver) new ResizeObserver(function () { fitNext(); }).observe(next.parentElement);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { fitNext(); });
  };
  /* the masthead's status block and compact line, as the
     main page's Header fills them (rd-head-meta / rd-head-compact); the
     freshness reading is its freshness() (73de0c58…js): whole Sydney
     calendar days, fresh to a week, aging to three */
  var setText = function (sel, v) {
    var els = document.querySelectorAll(sel);
    for (var i = 0; i < els.length; i++) els[i].textContent = v;
  };
  /* The header's TEXT AND the colophon's words follow every build too, not
     just the figures: the copy block build.mjs lifts out of the main page's
     own asset (mainChrome) is re-applied here, so a rename of anything the
     main masthead or footer says reaches every satellite with the next
     build, no page commits. The baked copy below the fold stays as the no-JS
     read. Words, artwork and the tab list only – structure stays the shell's
     own. Runs BEFORE fillHead, whose value pass writes into the fresh
     spans. */
  var esc = function (s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;"); };
  var TAB_HREFS = {"now":"/","cycles":"/past-cycles/","allpolls":"/polls/","disagreement":"/poll-disagreement/","leans":"/poll-disagreement/","flows":"/preference-flows/","flows-explained":"/old/flows-explained/","map":"/electoral-map/","model":"/model/","public-opinion":"/public-opinion/","changelog":"/changelog/","info":"/old/info/"};
  var TAB_EXTRAS = {"cycles":{"short":"Cycles"}};
  var fillCopy = function (cp) {
    /* the tab list, rebuilt in the main page's order with its labels (the
       short label is the shell's own extra, baked in above). The contract
       carries WORDS only – href derives from the id exactly as mainTabs
       derives it ("/" for Now, "/<id>/" otherwise; the tabs became real
       pages 2026-10-10); writing t.href wrote the string "undefined",
       and a click went to <satellite>/undefined (2026-10-03 hotfix) */
    var set = document.querySelector(".sh-tabs-set");
    if (set && cp.tabs && cp.tabs.length) {
      var act = null, as = set.querySelectorAll("a.sh-tab");
      for (var ai = 0; ai < as.length; ai++) if (as[ai].getAttribute("aria-current")) act = as[ai].getAttribute("href");
      var mbtn = set.querySelector(".sh-menu-btn");
      while (set.firstChild) set.removeChild(set.firstChild);
      for (var ti = 0; ti < cp.tabs.length; ti++) {
        var t = cp.tabs[ti], a = document.createElement("a");
        /* a menu page rides the ☰, not the bar: its label is refreshed there */
        if (t.menu) {
          var mi = document.querySelector('.sh-menu-item[data-id="' + t.id + '"] .sh-menu-t');
          if (mi) mi.textContent = t.label;
          continue;
        }
        var h = TAB_HREFS[t.id];
        if (!h) continue;
        a.className = "sh-tab" + (t.pinHide ? " sh-tab-pinhide" : "");
        a.setAttribute("href", h);
        if (act === h) { a.className += " active"; a.setAttribute("aria-current", "page"); }
        var xs = TAB_EXTRAS[t.id] || {};
        if (xs.short) {
          var l2 = document.createElement("span"); l2.className = "sh-tab-long"; l2.textContent = t.label;
          var s2 = document.createElement("span"); s2.className = "sh-tab-short"; s2.setAttribute("aria-hidden", "true"); s2.textContent = xs.short;
          a.appendChild(l2); a.appendChild(s2);
        } else a.textContent = t.label;
        set.appendChild(a);
        if (t.pinHide) {
          var mInfo = document.querySelector('.sh-menu-info .sh-menu-t');
          if (mInfo) mInfo.textContent = t.label;
        }
      }
      if (mbtn) set.appendChild(mbtn);
    }
    /* the wordmark: name, track and the screen-reader suffix, then squared
       off again off the new words */
    if (cp.wm) {
      var wnm = document.querySelector(".wm-name"), wtr = document.querySelector(".wm-track"), wsr = document.querySelector(".wm-sr");
      if (wnm) wnm.textContent = cp.wm.name;
      if (wtr) wtr.textContent = cp.wm.track;
      if (wsr) wsr.textContent = cp.wm.sr;
      alignWm();
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(alignWm);
    }
    var skip = document.querySelector(".sh-skip");
    if (skip && cp.skip) skip.textContent = cp.skip;
    var M = cp.meta || {};
    if (M.k1) {
      var mks = document.querySelectorAll(".sh-meta .sh-meta-k");
      if (mks[0]) mks[0].textContent = M.k1;
      if (mks[1]) mks[1].textContent = M.k2;
      if (mks[2]) mks[2].textContent = M.k3;
      var s0 = document.querySelector(".sh-meta .sh-meta-item:first-child .sh-meta-s");
      if (s0 && M.published) s0.innerHTML = esc(M.published) + ' <span class="sh-rel"></span>';
    }
    var comp = document.querySelector(".sh-head-compact");
    if (comp && cp.compact) {
      var cont = comp.children[comp.children.length - 1];
      if (cont && cont.tagName === "SPAN") cont.innerHTML = "<b>" + esc(cp.compact.b) + '</b> <span class="sh-latest"></span>'
        + esc(cp.compact.sep) + '<span class="sh-rel"></span>' + esc(cp.compact.sep)
        + '<span class="sh-npolls"></span> ' + esc(M.polls || "polls");
    }
    if (cp.theme) {
      var btns = document.querySelectorAll(".sh-theme .sh-cell");
      for (var bi = 0; bi < btns.length; bi++) {
        var th = cp.theme[btns[bi].getAttribute("data-theme")];
        if (!th) continue;
        btns[bi].setAttribute("aria-label", th.label);
        btns[bi].setAttribute("title", th.label);
        btns[bi].innerHTML = th.svg;
      }
    }
    if (cp.dial) {
      var wmGlyph = document.querySelector(".sh-lockup a.wm-glyph");
      if (wmGlyph) { wmGlyph.setAttribute("title", cp.dial.title); wmGlyph.setAttribute("aria-label", cp.dial.title); }
      var wact = document.getElementById("wm-action");
      if (wact) wact.textContent = cp.dial.action;
    }
    var eb = document.querySelector(".sh-score .sh-eyebrow");
    if (eb && cp.score) eb.textContent = cp.score.eyebrow;
    /* the colophon: sentences only, into the shell's own markup. The
       feedback page was baked without its own invite – its .sh-fb carries
       no .sh-fb-link, and the baked link's absence is the variant's
       witness. Archives pages were baked with no .sh-arch row at all. */
    var F = cp.footer;
    if (F) {
      var lede = document.querySelector(".sh-lede"), disc = document.querySelector(".sh-disc");
      if (lede) lede.textContent = F.lede;
      if (disc) disc.textContent = F.disc;
      var fbp = document.querySelector(".sh-fb");
      if (fbp) {
        fbp.innerHTML = esc(F.infoLead) + '<a href="/old/info/">' + esc(F.infoWord) + "</a>."
          + (fbp.querySelector(".sh-fb-link") ? " " + esc(F.spot) + ' <a class="sh-fb-link" href="/contact/">' + esc(F.linkWord) + "</a>." : "");
      }
      var arch = document.querySelector(".sh-arch");
      if (arch) arch.innerHTML = esc(F.archLead) + '<a href="' + F.archHref + '">' + esc(F.archWord) + "</a>" + esc(F.archTail);
    }
  };
  /* the menu's lines: each page's headline and the figure it stands on,
     from the main page's own findings as of this build (menu-lines.js,
     written into auspol-now.json by build.mjs); a page without one keeps
     its baked tip */
  var fillMenu = function (lines) {
    var its = document.querySelectorAll(".sh-menu-item[data-id]");
    for (var i = 0; i < its.length; i++) {
      var ln = lines[its[i].getAttribute("data-id")];
      if (!ln || !ln.head) continue;
      var txt = its[i].querySelector(".sh-menu-txt"), d = its[i].querySelector(".sh-menu-d"), f = its[i].querySelector(".sh-menu-f");
      if (!txt || !f) continue;
      if (!d) { d = mk("span", "sh-menu-d"); txt.appendChild(d); }
      d.textContent = ln.head;
      f.textContent = "";
      if (ln.chip) f.appendChild(mk("span", "sh-menu-chip", ln.chip));
      else if (ln.fig && ln.fig.rows) {
        /* the flows explainer's twin mini-rows (menu-lines.js): a trio of
           bare shares per matchup, and the item's widened figure column */
        its[i].classList.add("sh-menu-wide");
        for (var ri = 0; ri < ln.fig.rows.length; ri++) {
          var rw = ln.fig.rows[ri], fr = mk("span", "sh-menu-fr"), fv = mk("span", "sh-menu-fv");
          for (var ci = 0; ci < rw.cells.length; ci++) fv.appendChild(mk("span", "tm-" + rw.cells[ci].tone, rw.cells[ci].v));
          fr.appendChild(fv);
          fr.appendChild(mk("span", "sh-menu-fc", rw.cap));
          f.appendChild(fr);
        }
      }
      else if (ln.fig) {
        f.appendChild(mk("span", "sh-menu-v" + (ln.fig.tone ? " tm-" + ln.fig.tone : ""), ln.fig.v));
        // "RedBridge/Accent" may break after its slash
        f.appendChild(mk("span", "sh-menu-c", String(ln.fig.cap).replace("/", "/​")));
      }
    }
  };
  var fillHead = function (n) {
    var W = (n.copy && n.copy.meta) || {};
    var wPolls = W.polls || "polls", wPollsters = W.pollsters || "pollsters", wMonths = W.monthsAtMost || "months at most";
    var L = n.latest;
    if (!L) return;
    var days = Math.max(0, Math.round((easternNow().day - Date.parse(L.publishedISO)) / 86400000));
    var rel = days === 0 ? "today" : days === 1 ? "yesterday" : days < 14 ? days + " days ago"
      : days < 56 ? Math.round(days / 7) + " weeks ago" : Math.round(days / 30) + " months ago";
    var state = days <= 7 ? "fresh" : days <= 21 ? "aging" : "stale";
    /* the newest poll by its pollster and fieldwork, linked to the release
       where the dataset has one – the main page's a.mh-latest, invisible
       as a link until the pointer says otherwise */
    var fact = L.fact || L.published;
    var factEls = document.querySelectorAll(".sh-latest");
    for (var fi = 0; fi < factEls.length; fi++) {
      factEls[fi].textContent = "";
      if (L.factHouse && L.factTbcUrl) {
        /* fieldwork not yet published: the name opens the release, the TBC
           where the dates will appear – the main page's split */
        var fn = document.createElement(L.factUrl ? "a" : "span");
        if (L.factUrl) { fn.className = "mh-latest"; fn.href = L.factUrl; fn.target = "_blank"; fn.rel = "noopener noreferrer"; }
        fn.textContent = L.factHouse;
        var ft = document.createElement("a");
        ft.className = "sh-tbc"; ft.href = L.factTbcUrl; ft.target = "_blank"; ft.rel = "noopener noreferrer";
        ft.title = "Fieldwork dates not yet published for this poll";
        ft.textContent = "TBC";
        factEls[fi].appendChild(fn);
        factEls[fi].appendChild(document.createTextNode(", "));
        factEls[fi].appendChild(ft);
      } else if (L.factUrl) {
        var fa = document.createElement("a");
        fa.className = "mh-latest"; fa.href = L.factUrl;
        fa.target = "_blank"; fa.rel = "noopener noreferrer";
        fa.textContent = fact;
        factEls[fi].appendChild(fa);
      } else factEls[fi].textContent = fact;
    }
    setText(".sh-rel", rel);
    setText(".sh-tracked", L.pollsTracked + " " + wPolls);
    setText(".sh-houses", L.housesTracked + " " + wPollsters);
    setText(".sh-due", L.nextElectionDue);
    /* "N months at most" under the election date – the main page's rdDue,
       same clock and rounding, hidden when it runs out. (The backslashes
       are doubled: this JS is text built inside a template literal.) */
    var duein = "", dm = /(\d{1,2}) (\w+) (\d{4})/.exec(L.nextElectionDue || "");
    if (dm) {
      var dt = Date.parse(dm[1] + " " + dm[2] + " " + dm[3] + " UTC");
      /* a set date (an announced election, or one fixed by law) counts days, as rdDue does */
      if (L.nextElectionFixed && !isNaN(dt)) {
        var dueDays = Math.round((dt - easternNow().day) / 86400000);
        duein = dueDays > 1 ? "in " + dueDays + " days" : dueDays === 1 ? "tomorrow" : dueDays === 0 ? "today" : "";
      } else {
        var months = isNaN(dt) ? 0 : Math.round((dt - easternNow().day) / (86400000 * 30.44));
        if (months > 1) duein = months + " " + wMonths;
      }
    }
    var dueEls = document.querySelectorAll(".sh-duein");
    for (var di = 0; di < dueEls.length; di++) { dueEls[di].textContent = duein; dueEls[di].hidden = !duein; }
    setText(".sh-npolls", L.pollsTracked);
    var dots = document.querySelectorAll(".sh-fresh-dot");
    for (var i = 0; i < dots.length; i++) dots[i].className = "sh-fresh-dot " + state;
    var hid = document.querySelectorAll(".sh-meta, .sh-head-compact");
    for (var j = 0; j < hid.length; j++) hid[j].hidden = false;
  };

  // the live figure and dial: what the main page leads with, off one file
  if (!window.fetch) return;
  var score = document.querySelector(".sh-score");
  fetch("/assets/auspol-now.json", { cache: "no-cache" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (n) {
    if (!n) return;
    /* the main page's own words, lifted into the JSON by build.mjs – a
       rename there lands here with the next build, no page commit */
    if (n.copy) fillCopy(n.copy);
    if (n.menu) fillMenu(n.menu);
    if (score && n.a != null && n.b != null) {
      var snapLab = "Now";
      if (n.copy && n.copy.tabs) for (var sl = 0; sl < n.copy.tabs.length; sl++) {
        if (n.copy.tabs[sl].id === "now") { snapLab = n.copy.tabs[sl].label; break; }
      }
      score.querySelector(".sh-num-a").textContent = n.a.toFixed(1);
      score.querySelector(".sh-num-a").style.color = "var(--alp)";
      score.querySelector(".sh-num-b").textContent = n.b.toFixed(1);
      score.querySelector(".sh-num-b").style.color = n.rival === "onp" ? "var(--onp)" : "var(--lnp)";
      score.querySelector(".sh-abbr-b").textContent = n.rival === "onp" ? "ON" : "L/NP";
      score.title = "The latest two-party preferred, Labor v " + (n.rival === "onp" ? "One Nation" : "the Coalition") + " – go to " + snapLab;
      score.hidden = false;
    }
    fillHead(n);
    startNext(n);
    /* The <img> stand-in steps aside for an inline svg drawn from the spec,
       strokes as var()s so the sheet's own theme rules colour it – the
       masthead's dial, live, not a picture of it. The settle replays too:
       needle in from vertical, graduations growing to their shares (unless
       the reader prefers reduced motion). */
    var img = document.querySelector(".wm-dial-img"), d = n.dial;
    if (!img || !d || !document.createElementNS) return;
    var NS = "http://www.w3.org/2000/svg";
    var el = function (tag, attrs) {
      var e = document.createElementNS(NS, tag);
      for (var k in attrs) e.setAttribute(k, attrs[k]);
      return e;
    };
    var rivalColor = "var(--" + d.right + ")";
    var svg = el("svg", { "class": "wm-dial", viewBox: d.vp, width: 57, height: 39.7, "aria-hidden": "true" });
    svg.appendChild(el("path", { d: d.arcL, "class": "wm-arc", fill: "none", stroke: "var(--alp)" }));
    svg.appendChild(el("path", { d: d.arcR, "class": "wm-arc", fill: "none", stroke: rivalColor }));
    var RM = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var bars = [];
    for (var bi = 0; bi < d.bars.length; bi++) {
      var b = d.bars[bi];
      var line = el("line", { "class": "wm-bar", x1: b.x1, y1: b.y1, x2: b.x2, y2: b.y2,
        stroke: "var(--" + b.id + ")", "stroke-width": 3.4, "stroke-linecap": "butt",
        "stroke-dasharray": (RM ? b.h : d.settle) + " " + d.max });
      svg.appendChild(line);
      bars.push(line);
    }
    var needleRotate = el("g", { "class": "wm-needle-g", transform: "rotate(" + (RM ? d.nd : 0) + ")" });
    needleRotate.appendChild(el("line", { "class": "wm-needle", x1: 0, y1: 0, x2: 0, y2: -8.6,
      stroke: "var(--" + d.leader + ")", "stroke-width": 1.7, "stroke-linecap": "round" }));
    needleRotate.appendChild(el("circle", { "class": "wm-needle-tip", cx: 0, cy: -8.6, r: 1.9, fill: "var(--" + d.leader + ")" }));
    var needleWrap = el("g", { transform: "translate(" + d.cx + ", " + d.cy + ")" });
    needleWrap.appendChild(needleRotate);
    svg.appendChild(needleWrap);
    svg.appendChild(el("circle", { "class": "wm-pivot", cx: d.cx, cy: d.cy, r: 1.7 }));
    img.replaceWith(svg);
    if (!RM) {
      /* first paint must carry the settle state before the goal posts land,
         or there is nothing to animate between */
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          needleRotate.setAttribute("transform", "rotate(" + d.nd + ")");
          for (var i = 0; i < bars.length; i++)
            bars[i].setAttribute("stroke-dasharray", d.bars[i].h + " " + d.max);
        });
      });
    }
  }).catch(function () {});
})();
