/* issues.mjs – builds data/issues.json: what voters say matters (salience)
   and which party they think is best on each issue (ownership), per poll
   wave, as each pollster asks it. The Snapshot's Issues panel and its Info
   entry are drawn from this file.

   Runs itself: the RedBridge, Resolve and YouGov/News24 updaters call it
   after every new wave (non-fatal), the daily Ipsos run
   (.build/ipsos-updater.sh) whenever it caches a new report or statement,
   and the weekly crosstabs-update workflow (.build/crosstabs-updater.sh)
   runs it too.
     RedBridge – the report text extract-redbridge.mjs caches
                 (.build/redbridge-src/). Salience: "which of the following
                 issues would be most important to you when deciding who will
                 receive your vote? Please rank your top 3" (14 issues). Best
                 party: "Which of the following do you believe is best able
                 to deal with…" (6 issues, 9 from March 2026). From April 2026
                 each report prints a summary table of both, for its own wave
                 and the one before – so March, whose report was never cached,
                 is read from April's. Before April the summaries are charts
                 only, and each issue's all-voters figure is read from its
                 table by group instead (4 to 6 issues a wave). Salience and
                 the best party by group (vote, generation, gender, place,
                 education, home and how firm the vote is) come from
                 those tables too.
     Resolve   – "Which party you think would perform best in each of these
                 areas", every month since April 2021 (18 areas), from
                 data/resolve-political-monitor.csv (extract-resolve-rpm.mjs
                 keeps it). One Nation joined the options in July 2026.
     YouGov    – the News24 Pulse chart "Which party is best at handling…",
                 read from Infogram when a wave's article carries it: charts
                 the News24 extractor records but doesn't read ("unmodelled")
                 are fetched and kept if they have its shape, plus
                 KNOWN_IG_ISSUES found by hand. Most waves carry none.
     Ipsos     – the Issues Monitor's national reports, cached as text by
                 extract-ipsos.mjs (.build/ipsos-src/), which the daily
                 Ipsos run and the weekly crosstabs run call first.
                 Salience: "What would you say are the three most important
                 issues facing Australia today?" (three of 19, no ranks).
                 Best party: "most capable of managing" each of the month's
                 five top issues, One Nation an option from June 2026.
                 Fieldwork dates and the effective sample come from the
                 month's methodology statement where one is cached.
     DemosAU   – the report text extract-demosau.mjs caches
                 (.build/demosau-src/): "Which political party do you trust
                 more to handle the following issues?", asked in February
                 2026 (12 issues). Every cached report is read, so a wave
                 that asks it again joins by itself; the DemosAU updater
                 runs this script too.
     SEC Newgate – the Mood of the Nation bi-monthly. G4 asks the best
                 party to manage the cost of living every wave; One Nation
                 and the Greens became options at the May 2026 wave, and
                 only those waves pool. Shares come from extract-secnewgate.mjs's
                 bank in data/sec-issues.json ('can't say' and 'neither /
                 someone else' print combined from that wave; oth carries
                 the two); the wave's dates come from its direction row.
                 The secnewgate updater runs this script too.
     Essential – "most trusted to manage the economy generally", asked
                 occasionally (2025 and October 2026 so far), read off
                 data/essential-report.csv like the one-offs builder.
                 One Nation joined the options at the October 2026 wave;
                 no house cron is needed – the extractor writes the CSV
                 and the daily crosstabs run runs this script.
   Shares are stored as published, each house's options as it offers them
   (see issues-parse.mjs for the keys). Nothing is saved on a guess: every
   row passes the gate in issues-parse.mjs, a wave printed twice (a report's
   own summary and the next report's previous-wave columns; an Ipsos month
   in its own report, the bound year and every later report's page 2) must
   agree within a point, and a report's tables by group must match its
   summary. A wave that fails stays pending and is retried every run; one
   pending STALE_DAYS after fieldwork closed is listed as `stale`, and the
   weekly run fails on it so a person (or agent-repair) looks. So does
   Ipsos gone quiet: no report for IP_QUIET_DAYS after the newest one's
   fieldwork closed.

   Usage: node .build/issues.mjs
   Last line: ISSUES_STATUS {"changed":…,"added":[…],"pending":[…],"stale":[…],"unknown":[…]} */
import fs from "node:fs";
import path from "node:path";
import { ROOT, IG } from "./crosstab-sources.mjs";
import { infographicDataOf } from "./infogram.mjs";
import {
  ISSUES, rbSalienceSummary, rbOwnershipSummary, rbGroupTables, resolveOwnership, ygIssuesOf,
  ipReports, ipStatement, IP_FIRST, daOwnership, salienceProblem, ownershipProblem,
  essentialOwnership,
} from "./issues-parse.mjs";

const OUT = path.join(ROOT, "data", "issues.json");
const RB = "RedBridge/Accent";
const FIRST_RB = "2025-12-01";          // the first report extract-redbridge.mjs cached this term
const FIRST_YG = "2026-08-01";          // News24 Pulse (Sky News Pulse pages need a browser)
const STALE_DAYS = 16;
/* Ipsos publishes about three weeks after fieldwork closes, later over
   summer (January 2026's took 31 days), and from one report's fieldwork to
   the next report has taken up to 68 days (December 2025 to mid-February):
   ninety days without a newer one means it stopped, or its page moved. */
const IP_QUIET_DAYS = 90;
const MATCH_DAYS = 4;                   // Resolve's series date sits a day or so off its poll row, Essential's a day or two
/* YouGov issue charts found by hand in waves whose chart list the News24
   extractor no longer holds (its cache keeps only the newest wave). May's
   two singles carry "(May 2026)" on their face, so they key on that wave,
   not the August article that republished them; several charts for one wave
   merge into its row. */
const KNOWN_IG_ISSUES = {
  "2026-08-24": "_/TBlBtAE3k0f4YBE6MIpF",
  "2026-02-24": "_/PRIwIulL9llfREvxrK8v",
  "2026-05-19": ["_/S35yUFnaiop6DAuLzJfN", "_/RUrK4eWYCgScfuW1zSRo"],
};

const polls = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "polls.json"), "utf8")).polls;
const prev = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")) : {};
const pending = [], unknown = new Set(), added = [], dropped = [];
const key = (w) => w.pollster + "|" + w.date;
const had = new Set([...(prev.salience || []), ...(prev.ownership || [])].map(key));
const rowOf = (house, date, days = 0) => {
  const ms = Date.parse(date);
  return polls.filter((p) => p.pollster === house && Math.abs(Date.parse(p.date) - ms) <= days * 864e5)
    .sort((a, b) => Math.abs(Date.parse(a.date) - ms) - Math.abs(Date.parse(b.date) - ms))[0] || null;
};
const base = (p, extra = {}) => ({ pollster: p.pollster, date: p.date, dateStart: p.dateStart ?? null,
  sample: p.sample ?? null, sampleEff: p.sampleEff ?? null, source: p.releaseUrl || p.url || null, ...extra });

// ---- RedBridge ----------------------------------------------------------------------
const rbDir = path.join(ROOT, ".build", "redbridge-src");
const reports = [];
for (const f of fs.existsSync(rbDir) ? fs.readdirSync(rbDir) : []) {
  if (!f.endsWith(".json")) continue;
  let j; try { j = JSON.parse(fs.readFileSync(path.join(rbDir, f), "utf8")); } catch { continue; }
  const txt = path.join(rbDir, f.replace(/\.json$/, ".txt"));
  if (!j.date || j.date < FIRST_RB || !fs.existsSync(txt)) continue;
  const t = fs.readFileSync(txt, "utf8");
  reports.push({ date: j.date, s: rbSalienceSummary(t), o: rbOwnershipSummary(t), g: rbGroupTables(t) });
}
reports.sort((a, b) => (a.date < b.date ? -1 : 1));
// noAgg rows (the 19 Mar shifts super-poll, filed 9 Oct) carry no issues
// tables and would make March two RedBridge rows, breaking rbByMonth's
// one-row-per-month reprint attribution for the real 27 Mar wave.
const rbRows = polls.filter((p) => p.pollster === RB && p.date >= FIRST_RB && !/MRP/.test(p.pollster) && !p.noAgg);
const rbByMonth = (ym) => rbRows.filter((p) => p.date.slice(0, 7) === ym);

/* Every RedBridge figure, from every place it is printed, keyed by wave date:
   "sal|col" → [{ v, from }], so a wave printed twice can be checked. */
const seen = new Map();
const note = (date, k, v, from) => { const m = seen.get(date) || new Map(); (m.get(k) || m.set(k, []).get(k)).push({ v, from }); seen.set(date, m); };
const groups = { sal: new Map(), own: new Map() };   // date → { col: dims }
for (const r of reports) {
  for (const u of [...(r.s?.unknown || []), ...(r.o?.unknown || []), ...r.g.unknown]) unknown.add(`RedBridge ${r.date}: ${u}`);
  // the summaries: this report's wave and, by its month, the one before
  const sides = [[r.s, "sal"], [r.o, "own"]];
  for (const [tbl, kind] of sides) {
    if (!tbl) continue;
    const [curYm, prevYm] = tbl.months;
    if (curYm !== r.date.slice(0, 7)) { pending.push(`${RB}|${r.date}: its ${kind} summary is headed ${curYm}`); continue; }
    const prevRows = rbByMonth(prevYm);
    for (const [k, [cur, before]] of Object.entries(tbl.issues)) {
      if (cur) note(r.date, kind + "|" + k, cur, `${r.date} summary`);
      if (before && prevRows.length === 1) note(prevRows[0].date, kind + "|" + k, before, `${r.date} summary (previous wave)`);
    }
  }
  // the tables by group: their all-voters rows, and the groups themselves
  for (const [kind, tabs] of [["sal", r.g.salience], ["own", r.g.ownership]]) {
    for (const [k, t] of Object.entries(tabs)) {
      if (t.total) note(r.date, kind + "|" + k, kind === "sal" ? { ...t.total, top3: t.total.r1 + t.total.r2 + t.total.r3 } : t.total, `${r.date} table by group`);
      const at = groups[kind];
      if (Object.keys(t.dims).length) ((at.get(r.date) || at.set(r.date, {}).get(r.date))[k] = t.dims);
    }
  }
}
/* One wave's figures: every printing of each issue must agree (±1 on every
   cell, the rounding of two tables); the summary's cells win, being the
   house's own figure for the issue. A disagreement leaves the WAVE pending. */
const salience = [], ownership = [], salienceGroups = [], ownershipGroups = [];
/* a wave's tables by group are kept whole or not at all: one bad row leaves them pending */
const fileGroups = (p, kind, g) => {
  const [into, problem, what] = kind === "sal" ? [salienceGroups, salienceProblem, "salience"] : [ownershipGroups, ownershipProblem, "best party"];
  const bad = Object.entries(g).flatMap(([k, dims]) => Object.values(dims).flatMap((gs) => Object.entries(gs)
    .map(([name, v]) => [name, problem(v)]).filter(([, e]) => e).map(([name, e]) => `${ISSUES[k]} ${name}: ${e}`)));
  if (bad.length) pending.push(`${RB}|${p.date}: ${what} by group – ${bad.slice(0, 3).join("; ")}`);
  else into.push(base(p, { issues: g }));
};
const PRINT_TOL = 1;
for (const [date, m] of [...seen.entries()].sort()) {
  const p = rowOf(RB, date);
  if (!p) { pending.push(`${RB}|${date}: no poll row for the wave`); continue; }
  const sal = {}, own = {}, bad = [];
  for (const [kk, vs] of m.entries()) {
    const [kind, k] = kk.split("|");
    const first = vs.find((x) => /summary$/.test(x.from)) || vs[0];
    for (const x of vs) {
      const off = Object.keys(first.v).filter((q) => x.v[q] != null && Math.abs(x.v[q] - first.v[q]) > PRINT_TOL);
      if (off.length) bad.push(`${ISSUES[k]}: ${x.from} differs from ${first.from} on ${off.join(", ")}`);
    }
    const prob = kind === "sal" ? salienceProblem(first.v) : ownershipProblem(first.v);
    if (prob) { bad.push(`${ISSUES[k]} (${kind === "sal" ? "salience" : "best party"}): ${prob}`); continue; }
    (kind === "sal" ? sal : own)[k] = kind === "sal" ? { r1: first.v.r1, r2: first.v.r2, r3: first.v.r3, top3: first.v.top3 } : first.v;
  }
  if (bad.length) { pending.push(`${RB}|${date}: ${bad.slice(0, 3).join("; ")}`); continue; }
  const read = [...new Set([...m.values()].flatMap((vs) => vs.map((x) => (/summary/.test(x.from) ? "summary table" : "tables by group"))))];
  if (Object.keys(sal).length) salience.push(base(p, { read: read.join(" and "), question: "rank top 3 of 14", issues: sal }));
  if (Object.keys(own).length) ownership.push(base(p, { read: read.join(" and "), question: "best able to deal with",
    options: ["alp", "lnp", "onp", "grn", "equal", "none", "unsure"], issues: own }));
  for (const kind of ["sal", "own"]) if (groups[kind].has(date)) fileGroups(p, kind, groups[kind].get(date));
}
/* AFR's 6 December 2026 coverage also printed the top-three shares for the
   five issues on which it said the Coalition led. It named only those five
   salience figures, so the separate ranks, other issues and demographic
   splits wait for Accent's report. This partial row and the ownership chart
   below both yield to the canonical report by wave identity. */
{
  const p = rowOf(RB, "2026-12-03");
  if (p && !seen.has(p.date)) {
    const issues = {
      col: { top3: 76 },
      housing: { top3: 32 },
      economy: { top3: 22 },
      tax: { top3: 10 },
      security: { top3: 9 },
    };
    const bad = Object.entries(issues).map(([k, v]) => salienceProblem(v) && `${ISSUES[k]}: ${salienceProblem(v)}`).filter(Boolean);
    if (bad.length) pending.push(`${RB}|${p.date}: AFR article – ${bad.join("; ")}`);
    else salience.push(base(p, { read: "published article", question: "rank top 3 of 14",
      note: "AFR printed top-three shares only for these five Coalition-led issues; the other issues, separate ranks and demographic splits await Accent's report",
      issues }));
  }
}
// A canonical Accent report is pending unless the AFR's ownership chart has
// already been verified and hand-filed below for that wave.
const HAND_OWNERSHIP_DATES = new Set(["2026-12-03"]);
for (const p of rbRows)
  if (!seen.has(p.date) && !HAND_OWNERSHIP_DATES.has(p.date)) pending.push(`${RB}|${p.date}: no report cached for the wave and no later report reprints it`);

/* RedBridge/Accent's November 2025 wave (fieldwork 7–13 Nov, AFR 16 Nov) –
   older than FIRST_RB, so the report-merge loop above never sees it. The AFR
   piece printed a full "Party best able to handle key issues" chart (ffx
   image ef046c74…, a stacked bar per issue), and every issue's seven cells
   were entered by hand, each column summing to 100 inside the ±3 gate. If
   the wave's poll row is ever absent (it is not now), drop nothing over it
   — the gate rowOf guards it. Accent's report, cached since, supplies the best
   party by group, whose all-voters rows must match the chart's, and what
   matters, for all voters and by group (four issues). */
{
  const p = rowOf(RB, "2025-11-13");
  const row = p && base(p, { read: "published chart", question: "best able to deal with",
    options: ["alp", "lnp", "onp", "grn", "equal", "none", "unsure"],
    issues: {
      col:         { alp: 30, lnp: 21, onp: 11, grn: 7,  equal: 9,  none: 11, unsure: 11 },
      health:      { alp: 34, lnp: 19, onp: 9,  grn: 7,  equal: 11, none: 8,  unsure: 12 },
      housing:     { alp: 25, lnp: 17, onp: 11, grn: 8,  equal: 11, none: 15, unsure: 13 },
      immigration: { alp: 20, lnp: 19, onp: 27, grn: 4,  equal: 8,  none: 10, unsure: 12 },
      climate:     { alp: 18, lnp: 11, onp: 9,  grn: 27, equal: 11, none: 12, unsure: 12 },
      security:    { alp: 27, lnp: 25, onp: 12, grn: 2,  equal: 12, none: 8,  unsure: 13 },
    } });
  if (row) ownership.push(row);
  const f = path.join(rbDir, "afr-redbridge-group-and-accent-research-november-2025-federal-poll.txt");
  if (row && fs.existsSync(f)) {
    const { ownership: tabs, salience: sals } = rbGroupTables(fs.readFileSync(f, "utf8"));
    const off = Object.keys(row.issues).filter((k) => !tabs[k]?.total
      || Object.entries(row.issues[k]).some(([q, v]) => Math.abs(tabs[k].total[q] - v) > PRINT_TOL));
    if (off.length) pending.push(`${RB}|${p.date}: best party by group – all voters differ from the AFR's chart on ${off.map((k) => ISSUES[k]).join(", ")}`);
    else fileGroups(p, "own", Object.fromEntries(Object.entries(tabs).map(([k, t]) => [k, t.dims])));
    // what matters: all voters off the same tables, since the report prints no summary
    const all = Object.entries(sals).filter(([, t]) => t.total);
    const bad = all.map(([k, { total }]) => salienceProblem(total) && `${ISSUES[k]}: ${salienceProblem(total)}`).filter(Boolean);
    if (bad.length || !all.length) pending.push(`${RB}|${p.date}: salience – ${bad.join("; ") || "no table read"}`);
    else {
      salience.push(base(p, { read: "tables by group", question: "rank top 3 of 14",
        issues: Object.fromEntries(all.map(([k, { total: { r1, r2, r3 } }]) => [k, { r1, r2, r3, top3: r1 + r2 + r3 }])) }));
      fileGroups(p, "sal", Object.fromEntries(Object.entries(sals).map(([k, t]) => [k, t.dims])));
    }
  }
}

/* The AFR's 6 Dec 2026 chart publishes all nine ownership rows before the
   corresponding canonical Accent report is cached. It offers a distinct
   Other response (mapped to oth), not the three-way tail above. */
{
  const p = rowOf(RB, "2026-12-03");
  if (p && !seen.has(p.date)) ownership.push(base(p, { read: "published chart", question: "best able to handle key issues",
    options: ["alp", "lnp", "onp", "grn", "oth"],
    issues: {
      col:         { alp: 19, lnp: 26, onp: 19, grn: 9,  oth: 27 },
      health:      { alp: 26, lnp: 21, onp: 14, grn: 11, oth: 28 },
      housing:     { alp: 18, lnp: 21, onp: 19, grn: 10, oth: 32 },
      crime:       { alp: 17, lnp: 23, onp: 24, grn: 6,  oth: 30 },
      immigration: { alp: 17, lnp: 16, onp: 38, grn: 7,  oth: 22 },
      economy:     { alp: 19, lnp: 31, onp: 15, grn: 8,  oth: 27 },
      climate:     { alp: 15, lnp: 12, onp: 13, grn: 28, oth: 32 },
      tax:         { alp: 19, lnp: 27, onp: 16, grn: 8,  oth: 30 },
      security:    { alp: 21, lnp: 26, onp: 19, grn: 5,  oth: 29 },
    } }));
}

// ---- Resolve ------------------------------------------------------------------------
try {
  const csv = fs.readFileSync(path.join(ROOT, "data", "resolve-political-monitor.csv"), "utf8");
  const rs = resolveOwnership(csv);
  for (const u of rs.unknown) unknown.add(`Resolve: ${u}`);
  for (const c of rs.clash) pending.push(`Resolve|${c.split(" ")[0]}: two labels for one item disagree (${c})`);
  const clashDates = new Set(rs.clash.map((c) => c.split(" ")[0]));
  const newest = rs.waves.length ? rs.waves[rs.waves.length - 1].date : null;
  for (const w of rs.waves) {
    if (clashDates.has(w.date)) continue;
    const p = rowOf("Resolve", w.date, MATCH_DAYS);
    /* An item that fails the gate is left out of its wave, not the wave out
       of the file: the series has old upstream defects (2023-02-19 carries
       5 for every option of two items). A defect in the NEWEST wave is
       pending as well, so a new one is retried and, if it lasts, alarms. */
    for (const [k, sh] of Object.entries(w.issues)) {
      const e = ownershipProblem(sh);
      if (!e) continue;
      delete w.issues[k];
      dropped.push({ pollster: "Resolve", date: w.date, issue: k, reason: e });
      if (w.date === newest) pending.push(`Resolve|${w.date}: ${ISSUES[k]}: ${e}`);
    }
    if (!Object.keys(w.issues).length) continue;
    ownership.push({ ...(p ? base(p) : { pollster: "Resolve", date: w.date, dateStart: null, sample: null, sampleEff: null, source: null }),
      seriesDate: w.date, read: "published series", question: "perform best in each of these areas",
      options: Object.values(w.issues).some((sh) => sh.onp != null) ? ["alp", "lnp", "onp", "oth", "unsure"] : ["alp", "lnp", "oth", "unsure"],
      ...(w.note ? { note: w.note } : {}), issues: w.issues });
  }
} catch (e) {
  pending.push(`Resolve: ${String(e.message || e).slice(0, 160)}`);
  for (const w of prev.ownership || []) if (w.pollster === "Resolve") ownership.push(w);
}

// ---- YouGov --------------------------------------------------------------------------
/* A wave pre-dating FIRST_YG still enters when its chart ids were found by
   hand and listed above – the gate is about discovering charts on Sky News
   pages (a browser job), never about refusing a listed one. */
const ygRows = polls.filter((p) => p.pollster === "YouGov" && (p.date >= FIRST_YG || KNOWN_IG_ISSUES[p.date]));
for (const p of ygRows) {
  const kept = (prev.ownership || []).find((w) => w.pollster === "YouGov" && w.date === p.date);
  if (kept) { ownership.push(kept); continue; }
  const ids = [];
  const known = KNOWN_IG_ISSUES[p.date];
  for (const id of known ? [].concat(known) : []) ids.push({ id, hand: true });
  const f = path.join(ROOT, ".build", "news24-src", `news24-${p.date}.json`);
  if (fs.existsSync(f)) {
    const ig = JSON.parse(fs.readFileSync(f, "utf8")).infogram || {};
    (ig.ids || []).forEach((id, i) => { if ((ig.kinds || [])[i] === "unmodelled") ids.push({ id, hand: false }); });
  }
  // every matching chart of a wave merges into its one row
  const found = []; let lost = false;
  for (const { id, hand } of ids) {
    let data = null;
    try { data = infographicDataOf(await (await fetch(IG(id), { headers: { "User-Agent": "Mozilla/5.0" } })).text()); } catch {}
    const t = data && ygIssuesOf(data, { singles: hand });
    if (!data) {
      pending.push(`YouGov|${p.date}: chart ${id} didn't load`);
      if (hand) { lost = true; break; }   // a hand-listed chart going dark files nothing this run
    } else if (t) found.push({ id, t });
  }
  if (!found.length || lost) continue;
  const issues = {}, bad = [], qs = new Set(); let src = null;
  for (const { id, t } of found) {
    if (!src) src = id;
    qs.add(t.question);
    for (const u of t.unknown) unknown.add(`YouGov ${p.date}: ${u}`);
    for (const [k, sh] of Object.entries(t.issues)) {
      if (issues[k] && JSON.stringify(issues[k]) !== JSON.stringify(sh)) { bad.push(`${ISSUES[k]}: two charts disagree`); continue; }
      issues[k] = issues[k] || sh;
    }
  }
  for (const [k, sh] of Object.entries(issues)) { const e = ownershipProblem(sh); if (e) bad.push(`${ISSUES[k]}: ${e}`); }
  if (bad.length) { pending.push(`YouGov|${p.date}: ${bad.slice(0, 3).join("; ")}`); continue; }
  ownership.push(base(p, { source: IG(src).replace("?src=embed", ""), read: "published chart", question: [...qs].join(" / "),
    options: ["alp", "lnp", "onp", "grn", "unsure"], issues }));
  console.log(`YouGov|${p.date}: issues chart${found.length > 1 ? `s ${src} +${found.length - 1}` : ` ${src}`} – ${Object.keys(issues).length} issues`);
}

// ---- Ipsos -----------------------------------------------------------------------------
/* Every month from IP_FIRST, read from its own report: the 19 issues from
   page 2, the best party on the five top issues from page 1. Every printing
   of the month must agree within a point – page 1's five against page 2,
   the monthly report against the bound year, and each later report's page 2
   against the month's own column – or the month waits. */
const IP = "Ipsos";
const ipDir = path.join(ROOT, ".build", "ipsos-src");
const ipOwn = new Map(), ipReprint = new Map(), ipStat = new Map();
for (const f of fs.existsSync(ipDir) ? fs.readdirSync(ipDir).filter((x) => x.endsWith(".txt")).sort() : []) {
  const t = fs.readFileSync(path.join(ipDir, f), "utf8");
  let meta = {};
  try { meta = JSON.parse(fs.readFileSync(path.join(ipDir, f.replace(/\.txt$/, ".json")), "utf8")); } catch {}
  const st = ipStatement(t);
  if (st) { ipStat.set(st.ym, { ...st, pdf: meta.pdf || null }); continue; }
  for (const r of ipReports(t)) {
    if (r.ym < IP_FIRST) continue;
    for (const u of r.unknown) unknown.add(`Ipsos ${r.ym}: ${u}`);
    (ipOwn.get(r.ym) || ipOwn.set(r.ym, []).get(r.ym)).push({ r, pdf: meta.pdf || null, bound: /REPORTS_\d{4}$/.test(f.replace(/\.txt$/, "")) });
    for (const [ym, v] of Object.entries(r.reprint)) (ipReprint.get(ym) || ipReprint.set(ym, []).get(ym)).push({ v, from: r.ym });
  }
}
let ipNewest = null;
for (const [ym, prints] of [...ipOwn.entries()].sort()) {
  // the month's own report before the bound year; of two copies, the one the page links last
  const main = prints.filter((p) => !p.bound).pop() || prints[0], r = main.r, st = ipStat.get(ym);
  const date = (st && st.end) || r.end || `${ym}-28`, dateStart = (st && st.start) || r.start || null;
  const bad = prints.flatMap((p) => p.r.problems);
  if (!bad.length) {
    for (const p of prints) {
      if (p === main) continue;
      for (const [k, v] of Object.entries(r.all)) if (p.r.all[k] == null || Math.abs(p.r.all[k] - v) > PRINT_TOL) bad.push(`${ISSUES[k]}: printed ${v} and ${p.r.all[k]}`);
      for (const [k, sh] of Object.entries(r.own)) for (const [q, v] of Object.entries(sh))
        if (p.r.own[k]?.[q] == null || Math.abs(p.r.own[k][q] - v) > PRINT_TOL) bad.push(`${ISSUES[k]} (best party, ${q}): printed ${v} and ${p.r.own[k]?.[q]}`);
    }
    for (const x of ipReprint.get(ym) || [])
      for (const [k, v] of Object.entries(x.v)) if (r.all[k] == null || Math.abs(r.all[k] - v) > PRINT_TOL) bad.push(`${ISSUES[k]}: ${r.all[k]} in its own report, ${v} in ${x.from}'s`);
    const n = Object.keys(r.all).length, sum = Object.values(r.all).reduce((a, b) => a + b, 0);
    // three issues each: the 19 shares make about 300
    if (n !== 19 || Math.abs(sum - 300) > 10) bad.push(`${n} issues summing to ${sum}, not 19 near 300`);
    for (const [k, v] of Object.entries(r.all)) { const e = salienceProblem({ top3: v }); if (e) bad.push(`${ISSUES[k]}: ${e}`); }
    for (const [k, sh] of Object.entries(r.own)) { const e = ownershipProblem(sh); if (e) bad.push(`${ISSUES[k]} (best party): ${e}`); }
  }
  if (!ipNewest || date > ipNewest) ipNewest = date;
  if (bad.length) { pending.push(`${IP}|${date}: ${[...new Set(bad)].slice(0, 3).join("; ")}`); continue; }
  const row = {
    pollster: IP, date, dateStart, sample: (st && st.sample) || r.sample || null, sampleEff: (st && st.sampleEff) || null, source: main.pdf,
    ...(st && st.pdf ? { methodUrl: st.pdf } : {}),
    ...(st && st.end && (st.start !== r.start || st.end !== r.end)
      ? { note: `fieldwork dates from Ipsos's methodology statement; the report prints ${r.start} to ${r.end}` } : {}),
  };
  salience.push({ ...row, read: "report", question: "pick 3 of 19",
    issues: Object.fromEntries(Object.entries(r.all).map(([k, v]) => [k, { top3: v }])) });
  ownership.push({ ...row, read: "report", question: "most capable of managing",
    options: Object.values(r.own).some((sh) => sh.onp != null) ? ["alp", "lnp", "onp", "grn", "oth", "unsure", "none"]
      : ["alp", "lnp", "grn", "oth", "unsure", "none"], issues: r.own });
}

// ---- DemosAU ---------------------------------------------------------------------------
/* Its "trust more to handle" table, in whichever cached report prints one;
   the wave's dates and samples from its poll row. */
const DA = "DemosAU";
const daDir = path.join(ROOT, ".build", "demosau-src");
const daSeen = new Set();
for (const f of fs.existsSync(daDir) ? fs.readdirSync(daDir).filter((x) => x.endsWith(".txt")).sort() : []) {
  const tb = daOwnership(fs.readFileSync(path.join(daDir, f), "utf8"));
  if (!tb) continue;
  let meta = {};
  try { meta = JSON.parse(fs.readFileSync(path.join(daDir, f.replace(/\.txt$/, ".json")), "utf8")); } catch {}
  for (const u of tb.unknown) unknown.add(`DemosAU ${meta.date || f}: ${u}`);
  const p = meta.date ? rowOf(DA, meta.date) : null;
  if (!p) { pending.push(`${DA}|${meta.date || f}: no poll row for the wave`); continue; }
  if (daSeen.has(p.date)) continue;               // one wave, printed in two cached reports
  const bad = Object.entries(tb.issues).map(([k, sh]) => { const e = ownershipProblem(sh); return e && `${ISSUES[k]}: ${e}`; }).filter(Boolean);
  if (!Object.keys(tb.issues).length) bad.push("the trust table didn't read");
  if (bad.length) { pending.push(`${DA}|${p.date}: ${bad.slice(0, 3).join("; ")}`); continue; }
  daSeen.add(p.date);
  ownership.push(base(p, { read: "report", question: "trust more to handle",
    options: ["alp", "lnp", "onp", "grn", "unsure"], issues: tb.issues }));
}

// ---- SEC Newgate ----------------------------------------------------------------------
/* the Mood of the Nation tracking study's G4, "best party to manage the
   cost of living", asked every (bi-monthly) wave. Shares come from
   extract-secnewgate.mjs's bank of the cached reports (data/sec-issues.json),
   the wave's dates, n and link from its direction row in data/polls.json
   (the house asks no voting intention; the direction row's url is the
   report PDF – its old article page 301s there). One Nation and the
   Greens became
   options at the May 2026 wave; only those waves pool – the waves before
   aren't on the three-party answer set the ownership shares are pooled on. */
const SEC = "SEC Newgate";
const SEC_ON_ERA = "2026-05";
try {
  const sec = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "sec-issues.json"), "utf8"));
  const secDir = (JSON.parse(fs.readFileSync(path.join(ROOT, "data", "polls.json"), "utf8")).direction || [])
    .filter((d) => d.pollster === SEC && d.date >= SEC_ON_ERA);
  for (const [ym, sh] of Object.entries(sec.bestParty || {})) {
    if (ym < SEC_ON_ERA) continue;
    const d = secDir.find((x) => x.date.slice(0, 7) === ym);
    if (!d) { pending.push(`${SEC}|${ym}: no direction row for a wave the report bank carried`); continue; }
    const col = { alp: sh.alp, lnp: sh.lnp, onp: sh.onp, grn: sh.grn, oth: sh.rest };
    const e = ownershipProblem(col);
    if (e) { pending.push(`${SEC}|${d.date}: cost of living (best party): ${e}`); continue; }
    ownership.push(base({ ...d, pollster: SEC }, { read: "report", question: "best party to manage the cost of living",
      options: ["alp", "lnp", "onp", "grn", "oth", "unsure"],
      note: "One Nation and the Greens options from this wave; 'neither/someone else' and 'can't say' are not shown separately – oth is the two combined",
      issues: { col } }));
  }
} catch (e) {
  pending.push(`${SEC}: ${String(e.message || e).slice(0, 160)}`);
}

// ---- Essential --------------------------------------------------------------------------
/* "Which party do you most trust to manage the economy generally?" – the
   occasional E535 read, off the assimilated CSV mirror (see the reader's
   note in issues-parse.mjs). One Nation joined the offered options only at
   the October 2026 wave: the waves before file with the three-party-less
   set they offered and, not reading as the three-party question, never
   pool. The wave's dates, n and link come from its poll row where one
   exists, else from its polls.json direction row (August 2025's wave
   predates the assimilated VI series; its direction row carries the same
   fieldwork end). */
const ES = "Essential";
try {
  const csv = fs.readFileSync(path.join(ROOT, "data", "essential-report.csv"), "utf8");
  const esDir = (JSON.parse(fs.readFileSync(path.join(ROOT, "data", "polls.json"), "utf8")).direction || [])
    .filter((d) => d.pollster === ES);
  const es = essentialOwnership(csv);
  for (const u of es.unknown) unknown.add(`Essential: ${u}`);
  for (const w of es.waves) {
    /* the chart is dated by its report; the row by the last day of fieldwork, up to a few days before */
    const p = rowOf(ES, w.date, MATCH_DAYS);
    const d = !p && esDir.find((x) => x.date === w.date);
    if (!p && !d) { pending.push(`${ES}|${w.date}: no poll or direction row for the wave`); continue; }
    const col = w.issues.economy;
    const err = ownershipProblem(col);
    if (err) { pending.push(`${ES}|${w.date}: economic management (most trusted): ${err}`); continue; }
    ownership.push(base({ ...(p || d), pollster: ES }, { read: "report", question: "most trusted to manage the economy",
      options: ["alp", "lnp", "onp", "equal"].filter((q) => col[q] != null),
      issues: { economy: col } }));
  }
} catch (e) {
  pending.push(`${ES}: ${String(e.message || e).slice(0, 160)}`);
}

// ---- write -----------------------------------------------------------------------------
const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.pollster.localeCompare(b.pollster));
for (const arr of [salience, ownership, salienceGroups, ownershipGroups]) arr.sort(byDate);
for (const w of [...salience, ...ownership]) if (!had.has(key(w)) && !added.includes(key(w))) added.push(key(w));
const daysAgo = (d) => (Date.now() - Date.parse(d + "T00:00:00Z")) / 864e5;
const onFile = new Set([...salience, ...ownership].map(key));
const stale = pending.map((m) => m.split(":")[0]).filter((k) => k.includes("|") && !onFile.has(k)
  && daysAgo(k.split("|")[1]) > STALE_DAYS);
// Ipsos gone quiet – or never cached – is stale too: nothing newer will arrive by itself
if (!ipNewest || daysAgo(ipNewest) > IP_QUIET_DAYS) {
  pending.push(`${IP}|quiet: ${ipNewest ? `no report since the one whose fieldwork closed ${ipNewest}` : "no report cached"} – is extract-ipsos.mjs still finding the Issues Monitor page?`);
  stale.push(`${IP}|quiet`);
}
const doc = {
  _about: "What voters say matters, and which party they think is best on each issue, per poll wave, as each pollster asks it. salience[].issues[issue] = {r1, r2, r3, top3}: % ranking it first, second, third, and in their top three (RedBridge); {top3} alone where a house asks for three without ranking them (Ipsos). salienceGroups[].issues[issue][dim][group] = {r1, r2, r3, not}. ownership[].issues[issue] = % naming each option: alp, lnp (the Coalition; RedBridge's Liberal and National summed), onp, grn, oth (someone else), equal (all about equal), none, unsure – only the options that house offers. ownershipGroups[].issues[issue][dim][group] = the same shares within a group (RedBridge). Issue keys in `issues`. Built by .build/issues.mjs – see its header for sources.",
  issues: ISSUES,
  salience, salienceGroups, ownership, ownershipGroups,
  // items left out of a wave because they failed the gate (see the header)
  dropped,
};
const next = JSON.stringify(doc, null, 1) + "\n";
const changed = !fs.existsSync(OUT) || fs.readFileSync(OUT, "utf8") !== next;
if (changed) { fs.writeFileSync(OUT + ".tmp", next); fs.renameSync(OUT + ".tmp", OUT); }
for (const m of pending) console.log("pending", m);
for (const u of unknown) console.log("unknown label", u, "– map it in issues-parse.mjs once checked");
console.log(`salience ${salience.length} waves, by group ${salienceGroups.length}, ownership ${ownership.length}, by group ${ownershipGroups.length} (${[...new Set(ownership.map((w) => w.pollster))].join(", ")})`);
console.log("ISSUES_STATUS " + JSON.stringify({ changed, added: added.filter((k) => !k.startsWith("Resolve|")).concat(
  added.some((k) => k.startsWith("Resolve|")) ? [`Resolve (${added.filter((k) => k.startsWith("Resolve|")).length} waves)`] : []),
  pending: pending.map((m) => m.split(":")[0]), stale: [...new Set(stale)], unknown: [...unknown] }));
