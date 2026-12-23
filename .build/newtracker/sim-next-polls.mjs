// Simulation of the "an unrecorded release holds its slot" rule, over the
// REAL pollCadence from the built data asset. Runs the SHIPPED projection
// itself - .build/newtracker/assets/np-project.js, eval'd below, is the same
// window.AP.nextPolls the page runs - and mirrors the nav countdown's item
// derivation and the panel's label rules (d1a1d215 NextPollTicker and the
// a11e1559 labels - both unbaked JSX, not eval-safe) against mocked Sydney
// clocks, so a wave going late can be watched without waiting days for it:
//
//   - slot moment passes, tolerance open: panel counts to the window's edge,
//     ticker counts to the next landing day ("tomorrow" / "any moment now")
//   - tolerance out, release still unrecorded: BOTH show it, red, as
//     "N days overdue" – for the two days of grace a poll can legitimately
//     run late; a dated slot still unrecorded on the third morning is
//     treated as skipped and the walk rolls on to the house's next
//     plausible date (NP_ASSUME_SKIP_DAYS, same roll step as a
//     publisher-confirmed skip) – so a dated row never counts red into
//     double figures. Only a DATE earns the roll: a loose window has no
//     single day to miss and holds its seat, red, until the wave lands
//   - the release gets recorded: the projection re-anchors, the red clears
//   - a loose (window) house past its window's close: same overdue state,
//     counted from the edge, sorted to the panel's foot
//   - on the BAR a window house shows only while its window is open, as the
//     trailing "any day now" row: before the window opens a countdown to
//     its edge misreads a day range as a date, and after it closes
//     unrecorded the panel's red row is where the lateness is told
//   - houses declared stopped in pollsterRules are absent from the data
//   - a slot confirmed ABSENT at the publisher (pollsterRules.skippedSlots,
//     written by .build/essential-confirm-skip.mjs after verifying the
//     publisher index the morning after) slips ONE WEEK for a dated house —
//     the only late slip Essential's record shows (28→35 days, never 56):
//     no overdue markers, no "(or N days ago)". polls.json carries a real
//     seed (Essential 2026-08-26), so S1-S4 exercise BOTH sides — the
//     slipped projection on the real row, and the pre-skip behaviour on a
//     copy with the seed stripped (cadHold).
//   - the slipped slot ALREADY is the house's measured late step (35 days),
//     so pmLabel/dayAlt name no "(or +1 week)" alternative past it: the row
//     reads "tomorrow", never "tomorrow (or 8)"
//   - a slot MONTH confirmed absent at the publisher
//     (pollsterRules.skippedMonths, written by .build/demosau-confirm-skip.mjs)
//     slips the calendar-month slot ONE MONTH per confirmed month: no red,
//     no "open now" on a window verified never filed
//
// A deliberate boundary on what was extracted: the label/ticker derivations
// mirrored below (a11e1559, d1a1d215) PRESENT the projection's rows; only
// the projection itself is a falsifiable claim, which is why it alone got
// lifted into a single source the page, this sim and np-score.mjs all run.
// A wording mirror that drifts can mislabel a row but cannot move a
// prediction, and every scenario below pins the wording shipped today. If
// the ticker derivation ever gains a second real consumer, lift it the same
// way npProject was lifted — don't leave two sources to drift.
//
// Run after a rebuild:  node .build/newtracker/build.mjs
//                       node .build/newtracker/sim-next-polls.mjs
// Exits non-zero if any expectation fails.

import { readFileSync } from "fs";

const src = readFileSync(new URL("./assets/9f09dca2-bd46-49a8-8ae1-51847608cf92.js", import.meta.url), "utf8");
global.window = {};
eval(src);
const D = window.AUSPOL;

// the shipped projection itself, eval'd like the data asset - NOT a copy.
// It reads window.AP.D at call time, so scenarios pass a mutated cadence
// table by reassigning window.AP.D for the duration of each projection.
window.AP = { D };
eval(readFileSync(new URL("../shared/np-project.js", import.meta.url), "utf8"));

const DAY = 86400000;
const NP_MAX_ROWS = 14;

// a Sydney calendar day + minutes past midnight – the app's own frame, so a
// scenario is written in wall-clock terms with no timezone arithmetic
const scen = (label, day, mins = 600) => ({
  label, t0: Date.parse(day + "T00:00:00Z"), nowMs: Date.parse(day + "T00:00:00Z") + mins * 60000,
});
const dayFloor = (ms) => {
  const d = new Date(ms);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
};

// --- the shipped projection (assets/np-project.js), with the panel-side row
// cap applied the way NextPollsPanel applies it (a11e1559 truncates rows)
function project(cad, t0, nowMs) {
  NOW = nowMs;
  window.AP.D = { ...D, pollCadence: cad };
  const { rows } = window.AP.nextPolls({ day: t0, mins: (nowMs - t0) / 60000 });
  rows.length = Math.min(rows.length, NP_MAX_ROWS);
  return rows;
}
// the clock the panel's inHours mirror reads (the shipped panel takes nowMs
// from npProject's own return; scenarios set it here on every projection)
let NOW = 0;

// --- exact label rules shipped in a11e1559 (NextPollsPanel) ---
const when = (n) => (n === -1 ? "yesterday"
  : n < 0 ? `${-n} days overdue`
  : n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`);
const ago = (n) => (n === 0 ? "earlier today"
  : n === 1 ? "yesterday" : `${n} days ago`);
// a slot-day row with a measured/declared hour counts the wait itself under
// 12h of runway ("in 5 hours", minutes in the last hour); untimed or further
// out falls back to when(inDays), clock read off the projection's NOW
const inHours = (r) => {
  if (r.inDays !== 0 || r.releaseMins == null) return null;
  const ms = r.release + r.releaseMins * 60000 - NOW;
  if (ms <= 0 || Math.round(ms / 3600000) >= 12) return null;
  const mins = Math.max(1, Math.round(ms / 60000));
  if (mins < 60) return `in ${mins} min${mins === 1 ? "" : "s"}`;
  const h = Math.round(mins / 60);
  return `in ${h} hour${h === 1 ? "" : "s"}`;
};
const panelWhen = (r) => (r.loose
  ? (r.missed ? when(r.closesIn) : r.opensIn <= 0 ? "open now" : "opens " + when(r.opensIn))
  : r.overdue && !r.missed
    ? `${when(r.closesIn)} (or ${ago(-r.inDays)})`
    : (inHours(r) || when(r.inDays)) + (dayAlt(r) || ""));
const npFmt = (ms) => {
  const d = new Date(ms);
  return `${["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"][d.getUTCDay()].slice(0, 3)} ${d.getUTCDate()} ${D.monthName(d.getUTCMonth() + 1)}`;
};
const spreadLabel = (r) => {
  if (r.releaseDow == null) return ` ± ${r.spread} day${r.spread === 1 ? "" : "s"}`;
  const weeks = Math.floor((r.spread + 3) / 7);
  return weeks === 0 ? "" : ` ± ${weeks} week${weeks === 1 ? "" : "s"}`;
};
const pmLabel = (r) => {
  if (r.rolled) return "";
  const se = r.slotEarly != null ? r.slotEarly : r.spreadEarly;
  const sl = r.slotLate != null ? r.slotLate : r.spreadLate;
  if (r.releaseDow != null && se != null) {
    const widen = Math.sqrt(r.ahead + 1);
    const earlyW = Math.floor((se * widen + 3) / 7);
    const lateW = Math.floor((sl * widen + 3) / 7);
    if (earlyW === 0 && lateW >= 1) return ` (or ${npFmt(r.release + lateW * 7 * DAY)})`;
    if (lateW === 0 && earlyW >= 1) return ` (or ${npFmt(r.release - earlyW * 7 * DAY)})`;
  }
  return spreadLabel(r);
};
const dayAlt = (r) => {
  if (r.rolled) return null;
  const se = r.slotEarly != null ? r.slotEarly : r.spreadEarly;
  const sl = r.slotLate != null ? r.slotLate : r.spreadLate;
  if (r.releaseDow != null && se != null) {
    const widen = Math.sqrt(r.ahead + 1);
    const earlyW = Math.floor((se * widen + 3) / 7);
    const lateW = Math.floor((sl * widen + 3) / 7);
    // the tail spells its unit out only where the main label drops it -
    // "today (or 7 days)" vs "in 12 days (or 19)"
    if (earlyW === 0 && lateW >= 1)
      return ` (or ${r.inDays + lateW * 7}${r.inDays < 2 && r.inDays >= 0 ? " days" : ""})`;
    if (lateW === 0 && earlyW >= 1 && r.inDays - earlyW * 7 >= 1)
      return ` (or ${r.inDays - earlyW * 7})`;
  }
  return null;
};

// --- the bar's roll: the shipped npTickerItems itself (np-project.js), so
// the sim tests what the bar says rather than a copy of it ---
const ticker = (rows, t0, nowMs) => window.AP.nextPollItems({ rows, t0, nowMs });

// ---------------------------------------------------------------------------
const cad = JSON.parse(JSON.stringify(D.pollCadence));
// The scenario world below was authored against the cadence table of the
// second week of September 2026. Waves that have landed SINCE then move a
// house's next slot forward and silently break every date-pinned scenario,
// so those houses step back to the wave that was newest at the time — each
// pinned date is that house's real previous wave, so its cadence and
// spreads still describe the row: Roy Morgan's 14 Sep wave returns to Mon
// 7 Sep, Resolve's 13 Sep to Sun 16 Aug, Newspoll's 20 Sep wave to Sun
// 30 Aug, RedBridge/Accent's 4 Oct wave (filed on the rolled Sunday, per
// the real world below) to Sun 30 Aug, and DemosAU's September wave to
// Mon 24 Aug (putting its calendar-month bracket back on the 9–27 Sep the
// scenarios count around). YouGov's tail slots (S1's "50 days", S14's
// "11 days") were written against its 6 Oct wave, landed 7 Oct; it was
// left unpinned and was re-pinned by hand each fortnight, until the 20 Oct
// wave turned the suite red. They sit a day lower each now (49, 10): the
// 3 Nov 2026 eveningBefore declaration shifts YouGov's projection onto
// the drop eve, per np-project. cadSlip/cadHold derive from this, so
// their own steps ride on top.
for (const [firm, last] of [["Roy Morgan", "2026-09-07"],
                            ["Resolve", "2026-08-16"],
                            ["Newspoll", "2026-08-30"],
                            ["RedBridge/Accent", "2026-08-30"],
                            ["DemosAU", "2026-08-24"],
                            ["YouGov", "2026-10-07"]])
  cad.find((c) => c.pollster === firm).last = last;
// Roy Morgan went fortnightly on 2026-11-09 (the 9 Nov wave made four
// fortnight releases in a row — 29 Sep, 12 & 26 Oct, 9 Nov — and the
// live row flipped to cadence 14 with rhythmFrom/rhythmSince markers).
// The world below models the WEEKLY era, so its RM row freezes the whole
// slot grammar, not just `last` (same precedent as Essential's frozen
// cadence below): cadence back to 7 and the rhythm markers off.
{
  const rm = cad.find((c) => c.pollster === "Roy Morgan");
  rm.cadence = 7;
  delete rm.rhythmFrom;
  delete rm.rhythmSince;
}
// RedBridge's 27 Sep Sunday was confirmed absent after that world was
// written; its skip scenarios (S12) seed the list themselves
cad.find((c) => c.pollster === "RedBridge/Accent").skipped = [];
// Essential's 2 Sep wave is in the real data now, so the world the skip
// scenarios exercise is rebuilt by stepping the row back one wave: last
// returns to the 29 Jul wave on the 28-day cadence that measured it, which
// puts the projected slot back on Wed 26 Aug — the confirmed-skip seed —
// and the slipped slot on Wed 2 Sep, exactly the world S1-S4b were written
// against. cadHold strips the seed instead, as before.
const cadSlip = JSON.parse(JSON.stringify(cad));
Object.assign(cadSlip.find((c) => c.pollster === "Essential"),
  { last: "2026-07-29", cadence: 28 });
const cadHold = JSON.parse(JSON.stringify(cadSlip));
cadHold.find((c) => c.pollster === "Essential").skipped = [];
const firm = (rows, name) => rows.find((r) => r.pollster === name);
const fmtT = (items) => items.map((i) =>
  `${i.firm} ${i.when}${i.maybe ? " (maybe)" : ""}${i.overdue ? " [overdue]" : ""}`).join(" | ");

let fails = 0;
function eq(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(`  ${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : `\n      got  ${JSON.stringify(got)}\n      want ${JSON.stringify(want)}`}`);
}

// the rebuilt data keeps every house bar the hand-declared stops
{
  const firms = cad.map((c) => c.pollster);
  eq("Essential is on the projection", firms.includes("Essential"), true);
  eq("Fox & Hedgehog declared stopped → absent", firms.includes("Fox & Hedgehog"), false);
  eq("Freshwater declared stopped → absent", firms.includes("Freshwater"), false);
}

// S1 – Tue 1 Sep, 2pm, in the cadSlip world. Essential's slot (Wed 26 Aug
// 1am) passed 6 days ago, unrecorded. cadHold shows what that used to mean:
// its ±1-week tolerance closes tomorrow, so the panel counts "tomorrow (or
// 6 days ago)" and the ticker counts to tomorrow. The cadSlip row carries
// the agent's confirmed skip for 26 Aug, so the projection slips the slot
// ONE WEEK to the house's measured late step — Wed 2 Sep, tomorrow —
// instead of holding 26 Aug or leaping a second cadence to 23 Sep.
{
  const { label, t0, nowMs } = scen("Tue 1 Sep", "2026-09-01", 840);
  const rows = project(cadSlip, t0, nowMs);
  const items = ticker(rows, t0, nowMs);
  console.log(`\n${label}:  ticker → ${fmtT(items)}`);
  const es = firm(rows, "Essential");
  eq("Essential not overdue, slipped to THIS week's Wed 2 Sep", [es && es.overdue, es && es.missed], [false, false]);
  eq("panel counts to tomorrow, no 'or' alternative", es && panelWhen(es), "tomorrow");
  // DemosAU's calendar-month window is the house's measured filing range,
  // opening on the 1st of the month, so on the 1st it is already open:
  // Essential's slipped slot leads, and DemosAU rides the bar's tail as
  // "any day now" with the loose-house hedge on
  eq("Essential's slipped slot leads the ticker", items[0] && [items[0].firm, items[0].when], ["Essential", "tomorrow"]);
  // the slipped slot already sits on the house's measured late step (35 days)
  // - the projection IS the alternative, so neither column may name a
  // further +1-week date (the "tomorrow (or 8)" / "(or Wed 9 Sep)" copy a
  // 42-day slot no Essential wave has ever filed on)
  eq("slipped slot rolls no further alternatives", es && [pmLabel(es), dayAlt(es)], ["", null]);
  // a house whose projection did NOT absorb a confirmed skip keeps the
  // honest one-sided tails: Resolve's slot is a week early of its measured
  // late step, so both columns still name it
  const rs = firm(rows, "Resolve");
  eq("un-rolled house still names its late alternative",
     rs && [pmLabel(rs), dayAlt(rs)], [" (or Sun 20 Sep)", " (or 19)"]);
  // the roll is every house's nearest slot, unsliced - on the live bar the
  // fit pass trims this to the room it actually has; the roll itself never
  // caps (a weekly house appears once, not twice inside the same week).
  // DemosAU's measured minimum gap is 18 days. Its 24 Aug anchor therefore
  // cannot open next month's window on 1 Sep: the next supported opening is
  // 11 Sep, so it stays off the bar on 1 Sep (window houses are bar-visible
  // only while open). YouGov and Spectre's standing slots sit past 28 days,
  // but every house still gets its first row beyond the horizon.
  eq("ticker is the full house roll, nearest slot each", items.map((i) => [i.firm, i.when]),
    [["Essential", "tomorrow"], ["Resolve", "12 days"], ["Roy Morgan", "13 days"],
     ["Newspoll", "19 days"], ["RedBridge/Accent", "26 days"], ["YouGov", "49 days"],
     ["Spectre Strategy", "163 days"]]);
  {
    const da = firm(rows, "DemosAU");
    eq("minimum gap defers the next month opening", da && panelWhen(da), "opens in 10 days");
    eq("window not open → DemosAU off the bar", items.some((i) => i.firm === "DemosAU"), false);
  }
  // the hold-the-slot rule, in force while a slot is inside its two days
  // of grace: the same seed-stripped cadHold world one day past the Wed
  // 26 Aug slot, where the wave may simply be out already or filing late
  const hold = scen("Thu 27 Aug, no skip seed", "2026-08-27", 600);
  const holdRows = project(cadHold, hold.t0, hold.nowMs);
  const holdItems = ticker(holdRows, hold.t0, hold.nowMs);
  const esHold = firm(holdRows, "Essential");
  eq("in grace, no skip seed: overdue, tolerance open", [esHold.overdue, esHold.missed], [true, false]);
  eq("in grace: panel reads to the 2 Sep edge", panelWhen(esHold), "in 6 days (or yesterday)");
  eq("in grace: ticker leads with the same edge", [holdItems[0].firm, holdItems[0].when], ["Essential", "6 days"]);
}

// S1b – Sun 13 Sep, 10am: Resolve's slot day itself, in the same cadSlip
// world but with the house UNTIMED (releaseMins stripped) so the slot day
// keeps its day-wording. The when-column's word for inDays 0 then is
// "today", which - unlike "in N days" - names no unit, so the
// late-alternative tail must spell its own out: "today (or 7 days)", not
// "today (or 7)" (the day-count elision only stands where the main phrase
// already carries "days"). Same at tomorrow's distance on Sat 12 Sep. The
// TIMED slot day counts hours instead of naming it - S9 and S10 pin that.
{
  const cadUntimed = JSON.parse(JSON.stringify(cadSlip));
  cadUntimed.find((c) => c.pollster === "Resolve").releaseMins = null;
  const { label, t0, nowMs } = scen("Sun 13 Sep", "2026-09-13", 600);
  const rows = project(cadUntimed, t0, nowMs);
  const rs = firm(rows, "Resolve");
  eq("untimed slot-day panel spells the tail's unit", rs && panelWhen(rs), "today (or 7 days)");
  eq("untimed slot-day tail itself", rs && dayAlt(rs), " (or 7 days)");
}
{
  const { t0, nowMs } = scen("Sat 12 Sep", "2026-09-12", 600);
  const rows = project(cadSlip, t0, nowMs);
  const rs = firm(rows, "Resolve");
  eq("day-before-slot panel also spells it", rs && panelWhen(rs), "tomorrow (or 8 days)");
}

// S1c – Mon 14 Sep, 10am: DemosAU's window (9–27 Sep) opened five days ago.
// The wave is now due anywhere inside the range, so the bar says so - "any
// day now", the windowed houses' word; "any moment now" belongs to a dated
// house whose moment arrived today (S2's Essential, above).
{
  const { label, t0, nowMs } = scen("Mon 14 Sep", "2026-09-14", 600);
  const rows = project(cad, t0, nowMs);
  const items = ticker(rows, t0, nowMs);
  console.log(`\n${label}:  ticker → ${fmtT(items)}`);
  const da = firm(rows, "DemosAU");
  eq("panel reads open, with the window underway", da && panelWhen(da), "open now");
  const daItem = items.find((i) => i.firm === "DemosAU");
  eq("ticker says any day now - not moment, not overdue, no hedge", [daItem.when, !!daItem.overdue, !!daItem.maybe],
    ["any day now", false, false]);
  // "some time in the next fortnight" is the weakest claim on the bar, so
  // the window row trails every dated slot and count
  eq("the open window sits at the tail of the roll", items[items.length - 1].firm, "DemosAU");
}

// S1d – Tue 24 Nov, the live DemosAU record. Its measured minimum elapsed
// publication gap has to constrain a calendar-month bracket too: with the
// last release on 24 Nov and a minimum of 18 days, the earliest supported
// opening is 12 Dec, not the next month's bare 1st. A longer synthetic gap
// can leave nothing in that month; the walk must go to the next valid one
// rather than construct a negative-width window.
{
  const { label, t0, nowMs } = scen("Tue 24 Nov, minimum publication gap", "2026-11-24", 480);
  const da = firm(D.pollCadence, "DemosAU");
  const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
  const rows = project([da], t0, nowMs);
  const next = rows[0];
  eq("the measured minimum publication interval", next && next.minPubGap, 18);
  eq("the live window respects the whole record", next && [iso(next.field), next.opensIn, next.closesIn],
    ["2026-12-12", 18, 33]);
  eq("the window is not overdue", next && next.missed, false);
  eq("panel counts to the supported opening", next && panelWhen(next), "opens in 18 days");
  eq("window retains its measured last day", next && iso(next.release + next.spread * DAY), "2026-12-27");
  const later = project([{ ...da, minPubGap: 40 }], t0, nowMs)[0];
  eq("an empty following month rolls to a positive-width window",
    later && [iso(later.field), iso(later.release + later.spread * DAY)], ["2027-01-03", "2027-01-27"]);
}

// S2 – Wed 2 Sep, 3am: the slipped slot itself expired an hour ago but the
// week of tolerance is still open (edge Wed 9 Sep), so Essential shows the
// overdue-but-counting face — the agent's daily 5am sweep either records
// this poll or confirms 2 Sep as absent too and slips again to 9 Sep.
// Since 2026-10-28 the house runs on published-basis cadence (the newest
// wave's Guardian stamp completed the unbroken published tail), and its
// file-at-01:00 habit is now 11 of 12 timed releases — tsSpan trims the one
// 04:36 outlier, so releaseTo sits at 60 and by 3am the moment is past and
// Essential is OFF the ticker until the sweep (the panel face above still
// counts the tolerance). Before the publish-basis flip this read
// ["Essential", "any moment now"].
{
  const { label, t0, nowMs } = scen("Wed 2 Sep 3am", "2026-09-02", 180);
  const rows = project(cadSlip, t0, nowMs);
  const items = ticker(rows, t0, nowMs);
  console.log(`\n${label}:  ticker → ${fmtT(items)}`);
  eq("Essential overdue, tolerance open to 9 Sep", [firm(rows, "Essential").overdue, firm(rows, "Essential").missed], [true, false]);
  eq("ticker item 1", items[0] && [items[0].firm, items[0].when], ["Resolve", "11 days"]);
}

// S3 – Thu 3 Sep: Wed 2 Sep went by unrecorded and UNCONFIRMED (the 5am
// sweep hasn't run yet), so Essential holds that slot's counting face:
// overdue, tolerance edge Wed 9 Sep still 6 days out, "in 6 days (or
// yesterday)". In reality the 05:02 cron confirms 2 Sep absent this morning
// and the projection slips to 9 Sep long before red — shown in the cadSlip
// world here because the sim's data is frozen with 2 Sep still unconfirmed.
{
  const { label, t0, nowMs } = scen("Thu 3 Sep", "2026-09-03", 600);
  const rows = project(cadSlip, t0, nowMs);
  const items = ticker(rows, t0, nowMs);
  console.log(`\n${label}:  ticker → ${fmtT(items)}`);
  const es = firm(rows, "Essential");
  eq("Essential overdue, tolerance open to 9 Sep", [es && es.overdue, es && es.missed], [true, false]);
  eq("panel counts to the 9 Sep edge, slot was yesterday", es && panelWhen(es), "in 6 days (or yesterday)");
  eq("no red rows anywhere", rows.every((r) => !r.missed), true);
  eq("Essential on the ticker aiming at 9 Sep", items.some((i) => i.firm === "Essential" && i.when === "6 days"), true);
}

// S4 – Wed 9 Sep: 26 Aug is confirmed skipped and the 2 Sep slot has now
// been unrecorded a full week - past the two days of grace, so the
// projection has treated it as skipped too and rolled the walk to Wed
// 9 Sep itself (NP_ASSUME_SKIP_DAYS): the SAME due-day face S4b reaches by
// evidence (the 05:02 sweep confirming 2 Sep absent), reached here by
// assumption. No red, no "days overdue": a dated slot is never counted
// past its grace.
{
  const { label, t0, nowMs } = scen("Wed 9 Sep, 2 Sep assumed skipped", "2026-09-09", 600);
  const rows = project(cadSlip, t0, nowMs);
  const items = ticker(rows, t0, nowMs);
  console.log(`\n${label}:  ticker → ${fmtT(items)}`);
  const es = firm(rows, "Essential");
  eq("assumed-skipped slot rolled to today, flagged", es && [es.rolled, npFmt(es.release)], [true, "Wed 9 Sep"]);
  eq("vacated 2 Sep rides as the one missed slot; confirmed 26 Aug is not recorded",
    es && (es.missedSlots || []).map(npFmt), ["Wed 2 Sep"]);
  eq("due-day face, tolerance open to 16 Sep", [es && es.overdue, es && es.missed], [true, false]);
  eq("panel counts to the 16 Sep edge", es && panelWhen(es), "in 7 days (or earlier today)");
  eq("no red rows anywhere", rows.every((r) => !r.missed), true);
  // 10am is six hours past Essential's 1-4:36am filing band - the shut band
  // resolved the slot, so the bar no longer offers it: no "today", no
  // "(maybe)" - there is no maybe once the hour record has ended
  eq("ticker drops Essential once its band has shut", items.some((i) => i.firm === "Essential"), false);
}

// S4b – after the 05:02 sweep confirms 2 Sep absent as well, the projection
// slips to Wed 9 Sep itself. The slot's own 1am moment is already past at
// 10am, so it's the due-day face: tolerance open to 16 Sep, panel counts to
// the edge, the ticker drops the slot now the filing band has shut — and no
// red.
{
  const { label, t0, nowMs } = scen("Wed 9 Sep, 2 Sep confirmed too", "2026-09-09", 600);
  const cad2 = JSON.parse(JSON.stringify(cadSlip));
  cad2.find((c) => c.pollster === "Essential").skipped = ["2026-08-26", "2026-09-02"];
  const rows = project(cad2, t0, nowMs);
  const items = ticker(rows, t0, nowMs);
  const es = firm(rows, "Essential");
  eq("both slots confirmed: due-day face, tolerance open", [es && es.overdue, es && es.missed], [true, false]);
  eq("confirmed absences leave no missed-slot record", es && es.missedSlots, null);
  eq("panel counts to the 16 Sep edge", es && panelWhen(es), "in 7 days (or earlier today)");
  eq("ticker drops Essential once its band has shut", items.some((i) => i.firm === "Essential"), false);
}

// S5 – the poll is recorded. Written when the 2 Sep wave still needed a
// simulated `last`; it became the REAL data (Essential recorded
// 2026-09-02, projecting Wed 30 Sep), the projection re-anchored and the
// red cleared by itself, so this first ran on `cad` untouched. The record
// has since moved to the 29 Sep wave (published stamp still deferred, so
// the row's basis flipped to fieldwork and the cadence and spreads
// re-measured), silently re-breaking every expectation below — the row is
// now pinned to the 2 Sep record the scenario was written against.
{
  const cad5 = JSON.parse(JSON.stringify(cad));
  Object.assign(cad5.find((c) => c.pollster === "Essential"),
    { last: "2026-09-02", cadence: 31.5, spread: 4, spreadEarly: 3.5, spreadLate: 3.5,
      basis: "published", lag: 0, lagMeasured: 0, waves: 12 });
  const { label, t0, nowMs } = scen("Thu 3 Sep, recorded", "2026-09-03", 600);
  const rows = project(cad5, t0, nowMs);
  const items = ticker(rows, t0, nowMs);
  console.log(`\n${label}:  ticker → ${fmtT(items)}`);
  const es = firm(rows, "Essential");
  eq("no missed rows anywhere", rows.every((r) => !r.missed), true);
  eq("Essential re-anchored to Wed 30 Sep", es && es.inDays, 27);
  /* Essential's slot sits on the record's 28-day edge (the 31.5-day median
     snapped back 3.5 days), so the only alternative the record offers is the
     35-day Wednesday a week LATE: the label names Wed 7 Oct, never an early
     21-day Wednesday the house has never filed on - and the ± is gone. */
  eq("slot-referenced tails: one-sided late", es && [es.slotEarly, es.slotLate], [0, 7]);
  eq("panel names only the late Wednesday", es && [pmLabel(es), dayAlt(es)], [" (or Wed 7 Oct)", " (or 34)"]);
  eq("panel composes the one-sided tail", es && panelWhen(es), "in 27 days (or 34)");
  eq("no overdue item in the ticker", items.every((i) => !i.overdue), true);
  eq("recorded wave: no missed slots", es && es.missedSlots, null);
}

// S6 – Roy Morgan's Monday filing unrecorded, walked through the grace and
// out the other side: "1 day overdue" from Tuesday (a weekday house with a
// flat date has no tolerance), still red as "2 days overdue" on the second
// day, and gone on the third morning - the slot treated as skipped and
// next Monday named instead. This walk IS the NP_ASSUME_SKIP_DAYS rule.
{
  const cad2 = JSON.parse(JSON.stringify(cadSlip));
  cad2.find((c) => c.pollster === "Roy Morgan").last = "2026-08-24";
  const { label, t0, nowMs } = scen("Tue 1 Sep, Roy Morgan not in", "2026-09-01", 30);
  const rows = project(cad2, t0, nowMs);
  const items = ticker(rows, t0, nowMs);
  console.log(`\n${label}:  ticker → ${fmtT(items)}`);
  eq("ticker item 1", items[0] && [items[0].firm, items[0].when, !!items[0].overdue], ["Roy Morgan", "1 day overdue", true]);
  const day2 = scen("Wed 2 Sep, second day of grace", "2026-09-02", 600);
  const items2 = ticker(project(cad2, day2.t0, day2.nowMs), day2.t0, day2.nowMs);
  eq("second morning: still red, second day", items2[0] && [items2[0].firm, items2[0].when, !!items2[0].overdue],
    ["Roy Morgan", "2 days overdue", true]);
  const day3 = scen("Thu 3 Sep, grace out", "2026-09-03", 600);
  const rows3 = project(cad2, day3.t0, day3.nowMs);
  const items3 = ticker(rows3, day3.t0, day3.nowMs);
  console.log(`${day3.label}:  ticker → ${fmtT(items3)}`);
  const rm3 = firm(rows3, "Roy Morgan");
  eq("third morning: slot assumed skipped, next Monday stands", rm3 && [rm3.rolled, npFmt(rm3.release)], [true, "Mon 7 Sep"]);
  eq("vacated Monday rides the rolled row", rm3 && (rm3.missedSlots || []).map(npFmt), ["Mon 31 Aug"]);
  eq("third morning: no overdue row for the house", rm3 && [rm3.overdue, rm3.missed], [false, false]);
  eq("third morning: ticker counts to the new slot", items3.filter((i) => i.firm === "Roy Morgan")
    .map((i) => [i.when, !!i.overdue]), [["4 days", false]]);
  eq("third morning: nothing red anywhere", items3.every((i) => !i.overdue), true);
}

// S7 – Sat 10 Oct, the far-future world: EVERY dated house's slot is weeks
// past unrecorded, so none of them is red - each has been treated as
// skipped as it left its grace, the walks rolled a week (or a month-end)
// at a time onto the next plausible date: Resolve and Newspoll "tomorrow"
// (Sun 11 Oct), Roy Morgan "2 days" (Mon 12 Oct), Essential "4 days" (Wed
// 14 Oct), RedBridge/Accent "22 days" (Sun 1 Nov - its 27 Sep month-end
// slot and the 4 Oct late step both assumed skipped, so the next
// month-end). Only the loose calendar-month window still tells lateness:
// DemosAU's September bracket (9–27 Sep) never named a date that could be
// assumed skipped, so the PANEL parks it at the foot, red, "13 days
// overdue", and the BAR drops it entirely once missed.
{
  const { label, t0, nowMs } = scen("Sat 10 Oct", "2026-10-10", 600);
  const rows = project(cadSlip, t0, nowMs);
  const items = ticker(rows, t0, nowMs);
  console.log(`\n${label}:  ticker → ${fmtT(items)}`);
  const da = firm(rows, "DemosAU");
  eq("DemosAU missed", da && da.missed, true);
  eq("panel no longer says 'open now'", da && panelWhen(da), "13 days overdue");
  /* every dated slot past its grace has been rolled onto a plausible date,
     so the only missed row left is the loose window, alone at the foot */
  eq("no dated row is missed", rows.every((r) => !(r.missed && !r.loose)), true);
  eq("the missed window parks at the foot, alone", rows[rows.length - 1] && rows[rows.length - 1].pollster, "DemosAU");
  /* the roll itself, one plausible date per house: Sun 11 Oct for the two
     Sunday houses (same-day slots order by the house's measured release
     hour - Resolve's 6pm ahead of Newspoll's 8pm), Mon 12 for Roy Morgan,
     Wed 14 for Essential, YouGov's own fortnight, the next month-end for
     RedBridge, Spectre's standing far slot */
  eq("ticker: dated houses rolled to plausible dates, no red", items.map((i) => [i.firm, i.when]),
    [["Resolve", "tomorrow"], ["Newspoll", "tomorrow"],
     ["Roy Morgan", "2 days"], ["Essential", "4 days"],
     ["YouGov", "10 days"], ["RedBridge/Accent", "22 days"],
     ["Spectre Strategy", "124 days"]]);
  const daItems = ticker(rows.filter((r) => r.pollster === "DemosAU"), t0, nowMs);
  eq("a missed window leaves the bar entirely", daItems, []);
  /* every vacated weekday accumulates: Morgan rolled four Mondays along to
     Mon 12 Oct, Essential six assumed Wednesdays to Wed 14 Oct - and its
     confirmed 26 Aug absence rides neither list */
  eq("Roy Morgan's skipped Mondays accumulated",
    firm(rows, "Roy Morgan") && firm(rows, "Roy Morgan").missedSlots.map(npFmt),
    ["Mon 14 Sep", "Mon 21 Sep", "Mon 28 Sep", "Mon 5 Oct"]);
  eq("Essential's assumed Wednesdays accumulated, confirmed skip unrecorded",
    (firm(rows, "Essential").missedSlots || []).map(npFmt),
    ["Wed 2 Sep", "Wed 9 Sep", "Wed 16 Sep", "Wed 23 Sep", "Wed 30 Sep", "Wed 7 Oct"]);
}

// S8 – Mon 28 Sep, 10am: September's measured window closed days ago and
// the skip-confirm agent has verified the publisher lists no September
// wave, so skippedMonths rolls the slot to October's range. No red, no
// "open now" hanging on a month confirmed never filed - the row just counts
// to the next UNVERIFIED month, exactly as Essential's week-grain roll does.
{
  const cad2 = JSON.parse(JSON.stringify(cad));
  cad2.find((c) => c.pollster === "DemosAU").skippedMonths = ["2026-09"];
  const { label, t0, nowMs } = scen("Mon 28 Sep, September confirmed absent", "2026-09-28", 600);
  const rows = project(cad2, t0, nowMs);
  const items = ticker(rows, t0, nowMs);
  console.log(`\n${label}:  ticker → ${fmtT(items)}`);
  const da = firm(rows, "DemosAU");
  eq("rolled to the October window, not red", da && [da.overdue, da.missed], [false, false]);
  eq("panel counts to the 1 Oct open", da && panelWhen(da), "opens in 3 days");
  // and the bar keeps its window rule: the October window isn't open yet,
  // (and September's miss earns no red row there) so DemosAU sits it out
  eq("window house off the bar until its window opens", items.some((i) => i.firm === "DemosAU"), false);
}

// S8b – the rolled window mid-flight, Mon 12 Oct: the roll lands a reader on
// the same open-window face an unrolled month would have shown.
{
  const cad2 = JSON.parse(JSON.stringify(cad));
  cad2.find((c) => c.pollster === "DemosAU").skippedMonths = ["2026-09"];
  const { label, t0, nowMs } = scen("Mon 12 Oct, rolled window open", "2026-10-12", 600);
  const rows = project(cad2, t0, nowMs);
  const items = ticker(rows, t0, nowMs);
  console.log(`\n${label}:  ticker → ${fmtT(items)}`);
  const da = firm(rows, "DemosAU");
  eq("rolled window reads open now", da && panelWhen(da), "open now");
  const daItem = items.find((i) => i.firm === "DemosAU");
  eq("ticker says any day now on the rolled window", daItem && [daItem.when, !!daItem.overdue, !!daItem.maybe],
    ["any day now", false, false]);
}

// S8c – Mon 5 Oct with BOTH September and October confirmed absent: the slot
// rolls to November, whose open (1 Nov) is still 27 days off. A rolled slot
// is still the house's one standing claim, so it keeps its panel seat
// counting to the far-off range; on the bar the window-open-only rule
// is untouched, so nothing shows there until 1 Nov.
{
  const cad2 = JSON.parse(JSON.stringify(cad));
  cad2.find((c) => c.pollster === "DemosAU").skippedMonths = ["2026-09", "2026-10"];
  const { label, t0, nowMs } = scen("Mon 5 Oct, two months confirmed", "2026-10-05", 600);
  const rows = project(cad2, t0, nowMs);
  const items = ticker(rows, t0, nowMs);
  console.log(`\n${label}:  ticker → ${fmtT(items)}`);
  const da = firm(rows, "DemosAU");
  eq("rolled to a far window: panel keeps the standing window", da && panelWhen(da), "opens in 27 days");
  eq("rolled to a far window: DemosAU off the ticker", items.some((i) => i.firm === "DemosAU"), false);
}

// S8d – Wed 23 Sep, against the SHIPPED cadence table exactly as built (no
// re-anchoring): the horizon bounds only FURTHER slots. Roy Morgan's `last`
// is pinned to the 21 Sep wave the walk count was written against - the
// shipped stamp advances every week and silently shrinks it. Spectre
// Strategy's 139-day cadence puts its next slot ~eleven weeks out, and that
// one slot still stands - on the panel as Thu 10 Dec ± 18 days counting
// from 78, on the bar as a maybe-hedged countdown to the window's open 60
// days away - while the dated houses' walk still stops where the horizon
// says.
{
  const cad8 = JSON.parse(JSON.stringify(D.pollCadence));
  cad8.find((c) => c.pollster === "Roy Morgan").last = "2026-09-21";
  const { t0, nowMs, label } = scen("Wed 23 Sep, the slow house stands", "2026-09-23", 600);
  const rows = project(cad8, t0, nowMs);
  const items = ticker(rows, t0, nowMs);
  console.log(`\n${label}:  ticker → ${fmtT(items)}`);
  const sp = firm(rows, "Spectre Strategy");
  eq("the slow house holds its standing slot", sp && npFmt(sp.release), "Tue 9 Mar");
  eq("panel counts it plainly", sp && panelWhen(sp), "in 167 days");
  eq("the window claim is the measured spread", sp && spreadLabel(sp), " ± 26 days");
  eq("one standing slot - no further slots this far out", rows.filter((r) => r.pollster === "Spectre Strategy").length, 1);
  eq("on the bar as a hedged countdown", items.filter((i) => i.firm === "Spectre Strategy").map((i) => [i.when, i.maybe]),
    [["141 days", true]]);
  /* The first slot stands even outside the horizon, so give its actual
     countdown its own term; only the cadence-sized steps after it divide
     the horizon that remains. This holds for the earlier weekly and
     fortnightly habits and for the current fractional measured interval. */
  const rm8 = rows.filter((r) => r.pollster === "Roy Morgan");
  eq("the horizon still bounds the house's further slots",
    rm8.length,
    1 + Math.floor((28 - rm8[0].inDays) / cad8.find((c) => c.pollster === "Roy Morgan").cadence));
}

// S9 – Mon 14 Sep, Roy Morgan's slot day, hour by hour, with the measured
// hour PINNED to 5pm so the countdown's wording is exact (the real releaseMid
// drifts wave to wave). The same hour that gates "any moment now" counts the
// wait before it: 9am is eight hours out and says so, instead of the vaguer
// "today"; "any moment now" still only starts once the window does — the gate
// d1a1d215 hangs the phrase on (dueMs). And it EXPIRES when the measured
// filing band shuts: Morgan's 5pm habit promised "moments away" at 10pm (and
// Newspoll's real 7-9pm band past 9pm, followed by "today (maybe)") were the
// 11 Oct 2026 reports — a shut band resolves the evening, so once it shuts
// the slot LEAVES the bar outright: no "today", no "(maybe)", because there
// is no maybe. The row's own day machinery stands; the red overdue items
// take it from tomorrow. (Keep the scenario on whatever slot the projection
// is counting Morgan to.)
{
  const cad9 = JSON.parse(JSON.stringify(cad));
  Object.assign(cad9.find((c) => c.pollster === "Roy Morgan"),
    { releaseMins: 1020, releaseFrom: 1020, releaseTo: 1020 });
  const am = scen("Mon 14 Sep 9am, window shut", "2026-09-14", 540);
  const amRows = project(cad9, am.t0, am.nowMs);
  const amItems = ticker(amRows, am.t0, am.nowMs);
  // read the panel label under the 9am clock before the 5pm projection
  // re-anchors the sim's NOW
  const amPanel = panelWhen(firm(amRows, "Roy Morgan"));
  const pm = scen("Mon 14 Sep 5pm, window open", "2026-09-14", 1020);
  const pmRows = project(cad9, pm.t0, pm.nowMs);
  const pmItems = ticker(pmRows, pm.t0, pm.nowMs);
  console.log(`\n${am.label}:  ticker → ${fmtT(amItems)}`);
  console.log(`${pm.label}:  ticker → ${fmtT(pmItems)}`);
  eq("9am, 8h out, counts the wait", amItems.some((i) => i.firm === "Roy Morgan" && i.when === "8 hours"), true);
  eq("9am panel counts it too", (amPanel || "").startsWith("in 8 hours"), true);
  eq("5pm: overdue, not missed", [firm(pmRows, "Roy Morgan") && firm(pmRows, "Roy Morgan").missed,
    !!(firm(pmRows, "Roy Morgan") && firm(pmRows, "Roy Morgan").overdue)], [false, true]);
  eq("window open reads any moment now", pmItems.some((i) => i.firm === "Roy Morgan" && i.when === "any moment now"), true);
  const eve = scen("Mon 14 Sep 10pm, band shut", "2026-09-14", 1320);
  const eveItems = ticker(project(cad9, eve.t0, eve.nowMs), eve.t0, eve.nowMs);
  eq("10pm with a 5pm habit long shut, the slot has left the bar", eveItems.some((i) => i.firm === "Roy Morgan"), false);
  // Newspoll's REAL 7-9pm Sunday band (cad's frozen world slots it to
  // 20 Sep): open at 8:30pm, shut at 9:30pm - the live case reported
  const npOpen = scen("Sun 20 Sep 8:30pm, Newspoll band open", "2026-09-20", 1230);
  const npOpenItems = ticker(project(cad, npOpen.t0, npOpen.nowMs), npOpen.t0, npOpen.nowMs);
  eq("8:30pm inside Newspoll's band", npOpenItems.some((i) => i.firm === "Newspoll" && i.when === "any moment now"), true);
  const npShut = scen("Sun 20 Sep 9:30pm, Newspoll band shut", "2026-09-20", 1290);
  const npShutItems = ticker(project(cad, npShut.t0, npShut.nowMs), npShut.t0, npShut.nowMs);
  eq("9:30pm past Newspoll's band, the slot has left the bar", npShutItems.some((i) => i.firm === "Newspoll"), false);
}

// S10 – the hours countdown's edges, on a world with Resolve's release hour
// pinned to 5pm (1020). Slot day, 7h out: the bar reads "7 hours" bare while
// the panel keeps "in 7 hours", its one-sided tail keeping the spelled-out
// unit behind it. 20 minutes out the bar's label drops to "20 mins". Both
// stay inside the slot's own day: hours never cross midnight (a 1am house
// the evening before still reads "tomorrow"), and an untimed house is left
// on "today" all day.
{
  const cadT = JSON.parse(JSON.stringify(cad));
  cadT.find((c) => c.pollster === "Resolve").releaseMins = 1020;
  const rDate = new Date(firm(project(cadT, Date.parse("2026-09-10T00:00:00Z"),
    Date.parse("2026-09-10T00:00:00Z")), "Resolve").release).toISOString().slice(0, 10);
  {
    const { t0, nowMs, label } = scen("slot day 10am, 7h out", rDate, 600);
    const rows = project(cadT, t0, nowMs);
    const items = ticker(rows, t0, nowMs);
    console.log(`\n${label}:  ticker → ${fmtT(items)}`);
    eq("7h out on the bar", items.some((i) => i.firm === "Resolve" && i.when === "7 hours"), true);
    eq("panel counts it, tail keeps its unit", panelWhen(firm(rows, "Resolve")), "in 7 hours (or 7 days)");
  }
  {
    const { t0, nowMs, label } = scen("slot day 4:40pm, 20 mins out", rDate, 1000);
    const rows = project(cadT, t0, nowMs);
    const items = ticker(rows, t0, nowMs);
    console.log(`\n${label}:  ticker → ${fmtT(items)}`);
    eq("last hour counts minutes", items.some((i) => i.firm === "Resolve" && i.when === "20 mins"), true);
    eq("panel minutes match", panelWhen(firm(rows, "Resolve")), "in 20 mins (or 7 days)");
  }
  // the day before at 11pm an hour-scale wait is STILL the next day's: the
  // countdown only opens on the slot day itself - pin Morgan to a 1am habit
  // (2h away at 11pm) and the day wording must hold
  const cadLate = JSON.parse(JSON.stringify(cad));
  cadLate.find((c) => c.pollster === "Roy Morgan").releaseMins = 60;
  const mDate = new Date(firm(project(cadLate, Date.parse("2026-09-10T00:00:00Z"),
    Date.parse("2026-09-10T00:00:00Z")), "Roy Morgan").release).toISOString().slice(0, 10);
  {
    const { t0, nowMs } = scen("eve of the slot, 11pm", new Date(Date.parse(mDate) - DAY).toISOString().slice(0, 10), 1380);
    const items = ticker(project(cadLate, t0, nowMs), t0, nowMs);
    eq("2h across midnight still reads tomorrow", items.some((i) => i.firm === "Roy Morgan" && i.when === "tomorrow"), true);
  }
  // and a dated house with no hour to count to (releaseMins stripped) keeps
  // "today" through its slot day
  const cadNP = JSON.parse(JSON.stringify(cad));
  cadNP.find((c) => c.pollster === "Newspoll").releaseMins = null;
  const nDate = new Date(firm(project(cadNP, Date.parse("2026-09-10T00:00:00Z"),
    Date.parse("2026-09-10T00:00:00Z")), "Newspoll").release).toISOString().slice(0, 10);
  {
    const { t0, nowMs, label } = scen("untimed house, slot day 10am", nDate, 600);
    const items = ticker(project(cadNP, t0, nowMs), t0, nowMs);
    console.log(`\n${label}:  ticker → ${fmtT(items)}`);
    eq("untimed house keeps today", items.some((i) => i.firm === "Newspoll" && i.when === "today"), true);
  }
}

// S12 – the MONTH-END rhythm (pollsterRules.release.monthEnd, RedBridge/
// Accent): the slot is the house's weekday nearest the last day of the month
// after the one its last release belonged to, stepped month-end to month-end
// – not last + median interval, which drifts against the calendar. The rule
// itself (npMonthEndSlot, the one function page, gen-data and this sim all
// run) is pinned on the 2026 record it was declared from, then the walk.
{
  const slot = (from) => new Date(window.AP.npMonthEndSlot(Date.parse(from), 0)).toISOString().slice(0, 10);
  eq("month-end rule reproduces every 2026 RedBridge release",
    ["2026-02-01", "2026-03-01", "2026-03-29", "2026-05-03", "2026-05-31", "2026-06-28", "2026-08-02"].map(slot),
    ["2026-03-01", "2026-03-29", "2026-05-03", "2026-05-31", "2026-06-28", "2026-08-02", "2026-08-30"]);
  eq("a release just past a month-end belongs to that month-end", slot("2026-03-01"), "2026-03-29");
  eq("nearest in whole days: Sat 31 Oct → Sun 1 Nov, not Sun 25 Oct", slot("2026-09-27"), "2026-11-01");
  const rb = cad.find((c) => c.pollster === "RedBridge/Accent");
  eq("RedBridge ships the month-end rule", !!(rb && rb.monthEnd), true);
  const { t0, nowMs, label } = scen("Thu 24 Sep, month-end house", "2026-09-24", 600);
  const rows = project(cad, t0, nowMs).filter((r) => r.pollster === "RedBridge/Accent");
  console.log(`\n${label}:  RedBridge → ${rows.map((r) => npFmt(r.release)).join(", ")}`);
  eq("next slot is the Sunday nearest 30 Sep", rows[0] && npFmt(rows[0].release), "Sun 27 Sep");
  // a moved anchor steps a month-end, not 28 days: the slot after a 27 Sep
  // release is Sun 1 Nov (35 days on), where the interval says Sun 25 Oct
  const cadMoved = JSON.parse(JSON.stringify(cad));
  cadMoved.find((c) => c.pollster === "RedBridge/Accent").last = "2026-09-27";
  const moved = scen("Mon 28 Sep, month-end house recorded", "2026-09-28", 600);
  const mRow = project(cadMoved, moved.t0, moved.nowMs).find((r) => r.pollster === "RedBridge/Accent");
  eq("after a 27 Sep release the slot steps to Sun 1 Nov", mRow && npFmt(mRow.release), "Sun 1 Nov");
  eq("a month-end slot names no weekday-snap shift", mRow && [mRow.slotEarly, mRow.slotLate],
    [rb.spreadEarly, rb.spreadLate]);
  // a confirmed-absent Sunday (redbridge-confirm-skip.mjs, 9pm on the day)
  // rolls a WEEK, to the 35-day Sunday the record shows; skip that too
  // and the slot is the next month-end's
  const cadSkip = JSON.parse(JSON.stringify(cad));
  cadSkip.find((c) => c.pollster === "RedBridge/Accent").skipped = ["2026-09-27"];
  const sk = scen("Sun 27 Sep 10:30pm, slot confirmed absent", "2026-09-27", 1350);
  const skRows = project(cadSkip, sk.t0, sk.nowMs).filter((r) => r.pollster === "RedBridge/Accent");
  console.log(`\n${sk.label}:  RedBridge → ${skRows.map((r) => npFmt(r.release)).join(", ")}`);
  eq("a skipped month-end Sunday rolls to the 35-day Sunday", skRows[0] && npFmt(skRows[0].release), "Sun 4 Oct");
  eq("the rolled slot is flagged, not overdue", skRows[0] && [skRows[0].rolled, skRows[0].overdue], [true, false]);
  eq("the walk after it sits past the horizon", skRows.length, 1);
  cadSkip.find((c) => c.pollster === "RedBridge/Accent").skipped = ["2026-09-27", "2026-10-04"];
  const sk2 = scen("Sun 4 Oct 10pm, the late Sunday absent too", "2026-10-04", 1320);
  const sk2Row = project(cadSkip, sk2.t0, sk2.nowMs).find((r) => r.pollster === "RedBridge/Accent");
  eq("a second skip goes to the next month-end", sk2Row && npFmt(sk2Row.release), "Sun 1 Nov");
  // a house whose recorded hours span two hours or less counts to the
  // measured mid like any timed house (NP_COUNT_SPAN, tightened from a
  // one-hour bar: the old rule called an evening house hourless for one
  // 7pm filing in an 8-9pm habit) - so RedBridge at 3:30pm on its slot
  // day reads "3 hours", at 4:00pm "2 hours", counting down to its
  // measured 6pm mid; only Essential's 216-minute 1-4:36am wander stays
  // hourless
  cadSkip.find((c) => c.pollster === "RedBridge/Accent").skipped = ["2026-09-27"];
  const rbWhen = (mins) => {
    const s = scen("Sun 4 Oct", "2026-10-04", mins);
    const it = ticker(project(cadSkip, s.t0, s.nowMs), s.t0, s.nowMs).find((i) => i.firm === "RedBridge/Accent");
    return it && [it.when, !!it.maybe];
  };
  eq("two-hour house at 3:30pm counts to the 6pm mid", rbWhen(930), ["3 hours", false]);
  eq("two-hour house at 4pm keeps counting", rbWhen(960), ["2 hours", false]);
}

// S12b – the bar names the EARLIEST date, so a weekday house whose record
// holds a later slot too is hedged: Newspoll's Sunday or the one after
// reads "tomorrow (maybe)" on the Saturday. The live record has tightened
// to an exact every-21-days Sunday habit (spreadLate 0), which yields NO
// future-day hedge by design - so the rule is pinned on a table that owns
// a one-week late tail, exactly the state it was written for.
{
  const cadH = JSON.parse(JSON.stringify(cad));
  cadH.find((c) => c.pollster === "Newspoll").spreadLate = 7;
  const npRel = firm(project(cadH, Date.parse("2026-09-10T00:00:00Z"), Date.parse("2026-09-10T00:00:00Z")), "Newspoll").release;
  const { t0, nowMs, label } = scen("eve of Newspoll's slot", new Date(npRel - DAY).toISOString().slice(0, 10), 600);
  const items = ticker(project(cadH, t0, nowMs), t0, nowMs);
  console.log(`\n${label}:  ticker → ${fmtT(items)}`);
  const np = items.find((i) => i.firm === "Newspoll");
  eq("a later slot on record hedges the count", np && [np.when, np.maybe], ["tomorrow", true]);
}

// S13 – the SUMMER BREAK: a dated slot inside 23 Dec – 8 Jan is no date at
// all; the row becomes the resumption window (9 Jan – 1 Feb), loose-shaped,
// and the walk projects nothing further into the break.
{
  const cadS = JSON.parse(JSON.stringify(cad));
  cadS.find((c) => c.pollster === "Newspoll").last = "2026-12-06";   // +21 → Sun 27 Dec
  const { t0, nowMs, label } = scen("Thu 10 Dec, a slot in the break", "2026-12-10", 600);
  const rows = project(cadS, t0, nowMs);
  const np = rows.filter((r) => r.pollster === "Newspoll");
  console.log(`\n${label}:  Newspoll → ${np.map((r) => `${npFmt(r.release)} ±${r.winHalf}${r.summer ? " (summer)" : ""}`).join(", ")}`);
  eq("a slot in the break becomes one summer window", np.length === 1 && np[0].summer && np[0].loose, true);
  eq("the window is the resumption span", np[0] && [np[0].opensIn, np[0].closesIn], [30, 53]);
  // a weekly house walks up to the break and stops there
  const rm = rows.filter((r) => r.pollster === "Roy Morgan").map((r) => new Date(r.release).toISOString().slice(0, 10));
  eq("no dated slot is projected inside the break", rm.some((d) => d.slice(5) >= "12-23" || d.slice(5) <= "01-08"), false);
  // outside the break nothing changes
  eq("a slot clear of the break stays dated", firm(project(cad, t0, nowMs), "Newspoll")?.summer, undefined);
}

// S14 – a summer midpoint does not erase a valid earlier release inside the
// measured tolerance: Essential 25 Nov → 23 Dec ± one week includes Wed 16
// Dec, the wave it actually filed. Exact-day and month-end houses keep S13.
{
  const cadE = JSON.parse(JSON.stringify(cad));
  Object.assign(cadE.find((c) => c.pollster === "Essential"), {
    last: "2026-11-25", cadence: 28, spread: 4, spreadEarly: 0, spreadLate: 7,
    releaseDow: 3, loose: false, monthEnd: false,
  });
  const before = scen("Thu 10 Dec, tolerance reaches before the break", "2026-12-10", 600);
  const es = firm(project(cadE, before.t0, before.nowMs), "Essential");
  eq("Essential projects the real 16 Dec pre-break slot", npFmt(es?.release), "Wed 16 Dec");
  eq("the pre-break row is dated, not a summer window", [es?.summer, es?.loose, es?.winHalf], [undefined, false, 0]);
  eq("the pre-break row leaves two valid days before the wave", es?.inDays, 6);
  const after = scen("Sat 19 Dec, pre-break grace expired", "2026-12-19", 600);
  const rolled = firm(project(cadE, after.t0, after.nowMs), "Essential");
  eq("post-grace it rolls to the summer resumption window", rolled?.summer, true);
  eq("the vacated pre-break slot is recorded", (rolled?.missedSlots || []).map(npFmt), ["Wed 16 Dec"]);
  const exact = JSON.parse(JSON.stringify(cadE));
  exact.find((c) => c.pollster === "Essential").spread = 0;
  eq("an exact-day summer midpoint still becomes the resumption window",
    firm(project(exact, before.t0, before.nowMs), "Essential")?.summer, true);
  const monthEnd = JSON.parse(JSON.stringify(cadE));
  Object.assign(monthEnd.find((c) => c.pollster === "RedBridge/Accent"), { last: "2026-11-30" });
  eq("month-end never invents an earlier non-month-end slot",
    firm(project(monthEnd, before.t0, before.nowMs), "RedBridge/Accent")?.summer, true);
  const weekly = JSON.parse(JSON.stringify(cadE));
  Object.assign(weekly.find((c) => c.pollster === "Essential"), { last: "2026-12-02", cadence: 7 });
  const walkClock = scen("Tue 1 Dec, before the weekly walk", "2026-12-01", 600);
  const walk = project(weekly, walkClock.t0, walkClock.nowMs).filter((r) => r.pollster === "Essential");
  eq("a later clamp cannot duplicate an already-projected pre-break slot", walk.map((r) => npFmt(r.release)), ["Wed 9 Dec", "Wed 16 Dec"]);
  const overdueBefore = JSON.parse(JSON.stringify(weekly));
  overdueBefore.find((c) => c.pollster === "Essential").last = "2026-12-09";
  const overdue = firm(project(overdueBefore, after.t0, after.nowMs), "Essential");
  eq("an ordinary overdue pre-break slot rolls forwards to summer", overdue?.summer, true);
  eq("a roll cannot record the vacated slot twice", (overdue?.missedSlots || []).map(npFmt), ["Wed 16 Dec"]);
}

console.log(fails ? `\n${fails} FAILED` : "\nall next-polls expectations held");
process.exit(fails ? 1 : 0);
