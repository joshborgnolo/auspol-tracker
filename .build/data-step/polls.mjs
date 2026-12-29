/* polls.mjs: The dataset as read: jurisdiction, pollster names, the polls and provisional rows, and the
   calendar and rounding helpers every later step uses. */
import { voteHistoryStamp } from "../past-undecided.mjs";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { impliedAlp2pp as impliedAlp2ppFed, makeImpliedAlp2pp, FLOW as FLOW_FED, FLOW_TABLE as FLOW_TABLE_FED } from "../newtracker/flows.mjs";
import { HOUSE_RENAMES } from "../newtracker/house-renames.mjs";

export const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "newtracker");
export const ROOT = path.resolve(HERE, "..", "..");
/* Test seams for .build/newtracker/np-backtest.mjs, which replays the
   dataset as it stood at past dates: GEN_DATA_POLLS reads another polls.json
   and GEN_DATA_OUT writes the two assets into another directory, so a replay
   never touches the shared working tree's files. Unset in every real build. */
export const D = JSON.parse(fs.readFileSync(process.env.GEN_DATA_POLLS || path.join(ROOT, "data", "polls.json"), "utf8"));
// samples the release didn't state, filed at the house's usual count (polls.json sampleNotStated)
export const SAMPLE_NOT_STATED = new Set(D.polls.filter((p) => p.sampleNotStated).map((p) => p.date + "|" + p.pollster));

/* ---- jurisdiction -------------------------------------------------------
   The same pipeline builds /vic/ (2026-10-05): .build/vic/to-main-schema.mjs
   maps the Victorian polls onto this file's dataset shape and adds
   `jurisdiction` - the baseline election, the next one, the leader slots'
   eras, the preference flows and the words the views use. Absent here, which
   is the federal page: every value below then falls back to the federal one,
   so the federal dataset this file writes is byte-identical with or without
   this block. JUR is null federally; read it through the helpers. */
export const JUR = D.jurisdiction || null;
/* The past terms' model (data/vote-history-model.json) is stamped with a hash
   of the poll history it was fitted to. Any edit to a past term's polls left
   it stale, and a stale file drops every past term back to raw monthly poll
   averages (jagged lines in the long windows) and takes the past terms out of
   the group charts. The build rebuilds it itself (about 25 seconds), only
   when the stamp no longer matches. Federal only, and only on the real
   dataset (GEN_DATA_POLLS points tests elsewhere). */
if (!JUR && !process.env.GEN_DATA_POLLS) {
  const vhmFile = path.join(ROOT, "data", "vote-history-model.json");
  const want = voteHistoryStamp(D, ROOT);
  let have = null;
  try { have = JSON.parse(fs.readFileSync(vhmFile, "utf8")).input; } catch {}
  if (have !== want) {
    console.warn(`vote history model stale (${have} ≠ ${want}): rebuilding data/vote-history-model.json`);
    execFileSync(process.execPath, [path.join(ROOT, ".build", "build-vote-history.mjs")], { cwd: ROOT, stdio: ["ignore", process.stderr, process.stderr] });
  }
}
export const FLOW = JUR ? JUR.flows : FLOW_FED;
export const impliedAlp2pp = JUR ? makeImpliedAlp2pp(JUR.flows, JUR.flows.threeCorner || 0) : impliedAlp2ppFed;
export const FLOW_TABLE = JUR ? (JUR.flowsLabel || "the jurisdiction's flow table") : FLOW_TABLE_FED;

/* ---- the next federal election -------------------------------------------
   THE one place to set it. Until the election is called, `date` is the
   latest legal polling day and `announced` is false: the mastheads count
   "N months at most" and the hero's note says "at most". When the date is
   announced, set it here with announced: true. Every page then counts down
   to the day (weeks, then days) and the masthead reads "Saturday 25 March
   2028". check-election-called.mjs warns daily if the AEC has posted an
   election timetable while this still says false. Another jurisdiction's
   election comes from its own block (Victoria's is fixed by law). */
const NEXT_ELECTION_FED = { date: "2028-05-20", announced: false };
export const NEXT_ELECTION = (() => {
  if (JUR) return { date: JUR.nextElection.date, announced: !!JUR.nextElection.fixed, label: JUR.nextElection.label };
  const d = new Date(NEXT_ELECTION_FED.date + "T00:00:00Z");
  const dm = d.getUTCDate() + " " + d.toLocaleString("en-AU", { month: "long", timeZone: "UTC" }) + " " + d.getUTCFullYear();
  const wd = d.toLocaleString("en-AU", { weekday: "long", timeZone: "UTC" });
  return { ...NEXT_ELECTION_FED, label: NEXT_ELECTION_FED.announced ? wd + " " + dm : "By " + dm };
})();

/* ---- one house, one name ----------------------------------------------
   A pollster that changes its letterhead is still the same pollster. Left
   apart, RedBridge was two houses that each looked like a fraction of one:
   eleven waves under the name it used until April 2026 that appeared to have
   stopped, and three under the name it has used since that were too few to
   measure anything. Neither could describe a shop that has published every
   few weeks for a year — it had no house effect worth the name, no schedule,
   and no place in a table of the latest polls.

   Applied to the source arrays before anything reads them, so there is one
   rename in one place rather than a canonical-name helper at every join. It
   deliberately does NOT touch data/polls.json: each poll stays transcribed
   under the name it was actually published as, and this is the one declared,
   revertible decision to treat two of those names as one shop.

   The map itself lives in ./house-renames.mjs, shared with validate.mjs
   (which duplicates-checks rows under their canonical names) and
   deff-backtest.mjs, so the estimator and the gate can never disagree
   about what a house is called. */
for (const [key, field] of [["polls", "pollster"], ["ppm", "firm"], ["approval", "firm"],
                            ["altTpp", "firm"], ["ppmHeadToHead", "firm"], ["direction", "pollster"]]) {
  if (!Array.isArray(D[key])) continue;
  D[key] = D[key].map((r) => (HOUSE_RENAMES[r[field]] ? { ...r, [field]: HOUSE_RENAMES[r[field]] } : r));
}
/* pollsterRules is keyed by the name too, so a renamed house would leave its
   rules stranded under a name no poll carries any more. Folded rather than
   overwritten: anything already stated against the current name wins. */
for (const [from, to] of Object.entries(HOUSE_RENAMES)) {
  const r = D.pollsterRules && D.pollsterRules[from];
  if (!r) continue;
  D.pollsterRules[to] = { ...r, ...(D.pollsterRules[to] || {}) };
  delete D.pollsterRules[from];
}
export const OUT_DIR = process.env.GEN_DATA_OUT || path.join(HERE, "assets");
export const DATA_ASSET = path.join(OUT_DIR, "9f09dca2-bd46-49a8-8ae1-51847608cf92.js");
export const CYCLE_SOURCE_ASSET = path.join(OUT_DIR, "cycle-source.json");
export const ONEOFFS_ASSET = path.join(OUT_DIR, "oneoffs-source.json");
export const GROUP_HIST_ASSET = path.join(OUT_DIR, "group-history.json");
export const ISSUES_HIST_ASSET = path.join(OUT_DIR, "issues-history.json");

/* ---- canonical dataset ------------------------------------------------
   data/polls.json is the single source of truth. It used to be scraped out of
   auspol-polling.html with a bracket-counting scanner and eval(); that file is
   now a frozen historical artefact and nothing reads it. */
export const ELECTIONS = D.elections;
export const EVENTS = D.events;
/* ---- provisional rows ---------------------------------------------------
   D.fallbackPolls holds waves the Poll Bludger fallback
   (.build/extract-pollbludger.mjs) filed because the house's own extractor
   had not: second-hand figures, no release clock, no ind/oth split. They
   join the page ONLY where no canonical row of the same house sits within
   FALLBACK_SLACK days of their fieldwork end - the moment the house's
   extractor lands the real row, the fallback is shadowed here and pruned by
   the fallback agent's next run. Kept out of D.polls because every extractor
   dedupes against that array and never overwrites; merged HERE because this
   is the one door every view, aggregate and projection reads through. Each
   merged row carries `provisional` so the views can say so. */
const FALLBACK_SLACK = 3;
const FALLBACK_HOUSE_SLACK = { Essential: 7 }; // the feed keys Essential by report date
const FALLBACK_HOUSES = { "RedBridge/Accent": ["RedBridge/Accent", "Redbridge"], "Roy Morgan": ["Roy Morgan", "Roy Morgan (SMS)"] };
const mergedPolls = (() => {
  const fb = Array.isArray(D.fallbackPolls) ? D.fallbackPolls : [];
  if (!fb.length) return D.polls;
  const dayGap = (a, b) => Math.abs(Math.round((Date.parse(a) - Date.parse(b)) / 86400000));
  const live = fb.filter((f) => {
    const names = FALLBACK_HOUSES[f.pollster] || [f.pollster];
    const slack = FALLBACK_HOUSE_SLACK[f.pollster] ?? FALLBACK_SLACK;
    return !D.polls.some((p) => names.includes(p.pollster) && dayGap(p.date, f.date) <= slack);
  });
  if (!live.length) return D.polls;
  console.log(`fallbackPolls: ${live.length} provisional row(s) merged (${fb.length - live.length} shadowed by canonical rows) →`,
    live.map((f) => `${f.pollster} ${f.date}`).join(", "));
  // stable date order, as validate.mjs demands of D.polls itself
  return [...D.polls, ...live].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
})();
/* A house that keeps its undecided IN the base (Essential: party shares of
   all respondents, plus a printed Undecided, together 100 - `undecidedIn`)
   is pooled on the same footing as everyone else: its parties are rescaled
   to 100 here, at the one door, so every aggregate, implied 2PP, lean and
   yardstick reads shares of those who named a party. What it PRINTED rides
   along as pubPrim, and the tables show that (primaryOf, the change
   markers), with the sample's base letter saying what it is of. Until
   2026-11-21 the undecided was folded into Essential's ind instead, so its
   "others" carried 4-7 points of undecided into the pool. */
const PRIM_KEYS = ["alp", "lnp", "grn", "onp", "ind", "oth"];
const poolPrim = (p) => {
  const u = p.undecidedIn;
  if (!(u > 0 && u < 100)) return p;
  const r = { ...p, pubPrim: Object.fromEntries(PRIM_KEYS.map((k) => [k, p[k] ?? null])) };
  PRIM_KEYS.forEach((k) => { if (p[k] != null) r[k] = Math.round(p[k] * 100 / (100 - u) * 100) / 100; });
  return r;
};
export const POLLS = mergedPolls.filter((p) => !p.isElection).map(poolPrim);
/* Houses whose waves stay in the archive but are kept out of EVERY aggregate.
   Roy Morgan's SMS wave was an opt-in SMS blast to a non-probability sample -
   a selection-biased mode a house-effect cannot repair, so the wave never
   enters tppRows, the implied series, the primary series, the alt matchup
   aggregates or the leadership monthly lines. The same goes for a wave whose
   published cross-section is built for a one-off display rather than a
   comparable point in the house's weekly cadence: finding 10341 (published
   2026-09-15) pools seven months of Single Source interviewing (Jan-Jul 2026,
   n=26,418) into a single all-electors reading - a timespan average, not a
   fieldwork wave - so it stays out of the aggregates too. Both still render
   as archive rows (individualPolls stays unfiltered), flagged noAgg so the
   detail view can say why its figures sit outside the aggregates; the shown
   reason rides the row via NO_AGG_NOTE. Checks here key the full suffix
   string; the houses inventory (:3322) already folds "(SMS)" back into
   "Roy Morgan" for counting, as does "(pooled)". */
export const NO_AGG_HOUSES = new Set(["Roy Morgan (SMS)", "Roy Morgan (pooled)", "Newspoll (pooled)", "Resolve (pooled)", "YouGov (pooled)", "EMRS (Tas)"]);
/* a second, row-level carrier: ONE release that must not aggregate while
   its house's regular tracker does. The March 2026 "shifts" super-poll
   (n=5,563) files under plain "RedBridge/Accent" - it is the same
   publisher as the monthly waves, so a "(shifts)" house suffix would
   invent a pollster (the site's house counts, the filter select and the
   release calendar would carry it as one); the row's `noAgg` token is
   the key, and NO_AGG_ROW_NOTE gives it the reason the suffix labels
   carry for theirs. noAggPoll() is then the ONE no-aggregate predicate
   on the poll-row side; firm-level passes (the approval series, the
   cadence house gate) stay on the suffix set alone, since a flagged row
   publishes no figures those series could read. */
const NO_AGG_ROW_NOTE = {
  shifts: "Because this super-poll release (n=5,563) published state and demographic breakdowns only - no national headline figures - it does not count towards any aggregates.",
};
/* DemosAU confirmed on 21 Dec 2026 that all its regular national-poll
   responses are included in its MRPs. Respondents are de-duplicated within
   each MRP, but the regular waves already count, so the model joins no
   aggregate and no vote-by-group pool (§7g). This holds even when no regular
   wave falls inside the MRP's fieldwork window (Oct–Nov 2025). Other houses'
   MRPs use the dated proxy: containing one of their regular waves implies
   respondent reuse; merely straddling an edge does not. */
export const reusesWaves = (p) => {
  const house = /\(MRP\)$/.test(p.pollster || "") && p.dateStart ? p.pollster.replace(/ \(MRP\)$/, "") : null;
  return !!house && (house === "DemosAU" || POLLS.some((q) => q.pollster === house && (q.dateStart || q.date) >= p.dateStart && q.date <= p.date));
};
/* includeAgg is a deliberate per-wave override of the overlap default.
   The December 2026 RedBridge MRP joins the aggregates (user call
   2026-12-16); every other respondent-reusing MRP stays out. */
export const noAggPoll = (p) => p.includeAgg !== true && (NO_AGG_HOUSES.has(p.pollster) || p.noAgg != null || reusesWaves(p));
/* the release that came out last among these poll rows; of two out at the same
   minute, the one whose fieldwork ended later */
export const lastOut = (rows) => rows.reduce((b, p) => {
  const x = p.published || p.date, y = b ? b.published || b.date : "";
  return x > y || (x === y && p.date > b.date) ? p : b;
}, null);
/* why each no-aggregate house's figures sit outside the aggregates - the
   archive detail rail's note line (the SMS label keeps its established
   selection-bias wording; the pooled label reads as the timespan average) */
const NO_AGG_NOTE = {
  "Roy Morgan (SMS)": "Because SMS polls have a strong selection bias, they do not count towards any aggregates.",
  "Roy Morgan (pooled)": "Because this release averages seven months of interviewing (January\u2013July 2026) into a single reading, it does not count towards any aggregates.",
  /* its vote figures are the same respondents as Newspoll's own polls in
     the aggregates; its group tables count in §7g, read as those polls
     (pooledParts) */
  "Newspoll (pooled)": "This release combines the Newspoll polls from these dates, which already count in the aggregates, so its vote figures don’t count a second time. Its tables of each group’s vote do count in Who votes for whom, read as those polls.",
  "Resolve (pooled)": "This release combines the three Resolve monthly polls from these dates, which already count in the aggregates, so its figures don’t count a second time. Nor do its tables of each group’s vote, which come from the same interviews.",
  /* one release: Amir Daftari's post of 4 November 2025, "Our combined federal polls in the last 30 days". Until
     29 December 2026 it was filed under the dates and client of an Australia Institute survey YouGov ran on
     23–30 October, and its leader ratings counted. The post doesn't list the polls it combines */
  "YouGov (pooled)": "This release combines YouGov’s federal polls from 25 September to 29 October 2025. It very likely includes the people in YouGov’s poll of 25–30 September, which already counts in the aggregates, so none of its figures count, to avoid counting them twice.",
  "EMRS (Tas)": "Because this poll surveyed Tasmanian voters only, its state-level figures sit outside the national aggregates.",
};
export const noAggNoteFor = (p) => NO_AGG_NOTE[p.pollster] || (p.noAgg != null ? NO_AGG_ROW_NOTE[p.noAgg] : undefined)
  || (reusesWaves(p) ? (p.pollster === "DemosAU (MRP)"
    ? "DemosAU has confirmed that its regular polls\u2019 respondents are included in its MRPs, so its MRPs stay out of all aggregates to avoid double-counting the same people."
    : "This model\u2019s fieldwork dates span those of " + p.pollster.replace(/ \(MRP\)$/, "") + "\u2019s regular polls, which already count. " + p.pollster.replace(/ \(MRP\)$/, "") + " does not say whether its regular polls\u2019 respondents are included in this MRP sample, so it stays out of all aggregates on the assumption of double-counting.") : undefined);
export const ppm = D.ppm;
/* what every preferred-PM average and model reads: a no-aggregate house's rows stay on their polls only */
export const ppmAgg = D.ppm.filter((p) => !NO_AGG_HOUSES.has(p.firm));
/* Leader satisfaction the fallback filed (D.fallbackApproval) joins the
   approval rows on the same terms as fallbackPolls above, but on its own:
   a house's canonical VI row can land without its leadership (the cloud
   YouGov run has no Chrome for the News24 article), and the provisional
   splits then stay until a canonical approval row for that wave arrives.
   PROVISIONAL_APPR remembers which poll rows drew their ratings from here,
   so the row can say so even when its VI is the house's own. */
export const PROVISIONAL_APPR = new Set();
const mergedAppr = (() => {
  const fb = Array.isArray(D.fallbackApproval) ? D.fallbackApproval : [];
  if (!fb.length) return D.approval;
  const dayGap = (a, b) => Math.abs(Math.round((Date.parse(a) - Date.parse(b)) / 86400000));
  const live = fb.filter((f) => !D.approval.some((a) => a.firm === f.firm && dayGap(a.date, f.date) <= (FALLBACK_HOUSE_SLACK[f.firm] ?? FALLBACK_SLACK)));
  if (!live.length) return D.approval;
  console.log(`fallbackApproval: ${live.length} provisional leader-rating row(s) merged (${fb.length - live.length} shadowed) →`,
    live.map((f) => `${f.firm} ${f.date}`).join(", "));
  // key the ratings to the poll row they belong to, canonical or provisional,
  // so buildAppr's exact (date|firm) join finds them
  const rows = live.map((f) => {
    const poll = mergedPolls.find((p) => p.pollster === f.firm && dayGap(p.date, f.date) <= (FALLBACK_HOUSE_SLACK[f.firm] ?? FALLBACK_SLACK));
    const date = poll ? poll.date : f.date;
    PROVISIONAL_APPR.add(date + "|" + f.firm);
    return { ...f, date };
  });
  return [...D.approval, ...rows].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
})();
export const appr = mergedAppr.map((r) => ({ ...r, splits: r.detail ?? null }));
/* The aggregate pool: every leadership line, house effect and nowcast reads
   this, never raw appr - no-aggregate houses (NO_AGG_HOUSES) are out, while
   appr itself stays whole so APPR_BY can still key the row's detail copy. */
export const apprAgg = appr.filter((a) => !NO_AGG_HOUSES.has(a.firm));
export const cyclePolls = D.cyclePolls;
export const cycleAppr = D.cycleApproval;

/* ---- per-poll join maps ------------------------------------------------ */
// 7th element (optional) = additional preferred-PM contests polled the same
// wave (a two-way alongside a three-way, etc.) – different measures, kept whole
// 8th element (optional) = published splits {app,dis} per leader

/* ---- approval vs favourability – different questions, never blended ----
   Mirrors the source file's LEADER_NET_METRIC (keyed by canonical firm):
   RedBridge, DemosAU and Freshwater publish net FAVOURABILITY (positive −
   negative); everyone else publishes net APPROVAL (approve − disapprove). */
// metric is per-(firm, leader): a firm can ask APPROVAL of some leaders and
// FAVOURABILITY of others in the SAME poll (Resolve rates the majors on
// approval – its "good/poor job" is an approval measure – but Hanson on
// likeability = favourability). Performance ≡ approval; likeability ≡ fav.
// fav for every leader. Spectre added Jul 2026: its release labels the question
// favourable / unfavourable, not approve / disapprove.
export const FAV_FIRMS = new Set(D.metricRules.favFirms);
/* Per (firm|leaderKey), and DATE-BOUNDED – what a house asks about a leader can
   change mid-cycle. Resolve rated Hanson on likeability alone until it added
   her to its performance question in the 6–11 Jul 2026 wave ("included for the
   first time in this question", SMH 12 Jul). From that wave her positional net
   is performance, i.e. approval; before it, likeability. An unbounded override
   plotted her July and August performance nets on the favourability line. */
const METRIC_OVERRIDE = D.metricRules.overrides;
export const canonFirm = (firm) => (firm || "").replace(/\s*\(.*\)\s*$/, "").replace(/\s*\/.*$/, "").trim().toLowerCase();
export const metricOf = (firm, leaderKey, date) => {
  const c = canonFirm(firm);
  if (FAV_FIRMS.has(c)) return "fav";
  const o = leaderKey && METRIC_OVERRIDE[c + "|" + leaderKey];
  // no date supplied → the override still applies, so callers that don't know
  // the date keep the old behaviour rather than silently flipping metric
  if (o && o.metric === "fav" && (!date || date < o.before)) return "fav";
  return "approval";
};
export const PPM_BY = new Map(ppm.map((p) => [p.date + "|" + p.firm, p]));
export const APPR_BY = new Map(appr.map((p) => [p.date + "|" + p.firm, p]));
export const H2_BY = new Map(D.ppmHeadToHead.map((r) => [r.date + "|" + r.firm, { alb: r.alb, han: r.han }]));
export const ALT_BY = new Map(D.altTpp.map((r) => [r.date + "|" + r.firm, { ao: r.alpVsOnp_alp, lo: r.lnpVsOnp_lnp }]));

/* ---- calendar helpers -------------------------------------------------- */
export const MN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const MNF = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const monthName = (m) => MN[m - 1];
export const mx = (ym) => { const [y, m] = ym.split("-").map(Number); return y + (m - 1 + 0.5) / 12; };
// exact decimal-year x for a full ISO date (event markers, election anchor)
export const dx = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  const doy = (Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / 86400000;
  // a leap year is 366 days long: with a flat /365 its 31 Dec lands on the
  // next year's 1 Jan (both x = Y + 1), collapsing the two to one pixel
  const yrLen = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? 366 : 365;
  return y + doy / yrLen;
};
export const ymOf = (d) => d.slice(0, 7);
export const dayOf = (d) => Number(d.slice(8, 10));
export const r1 = (v) => Math.round(v * 10) / 10;
export const r2 = (v) => Math.round(v * 100) / 100;
export const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
export const medianOf = (a) => {
  const v = [...a].sort((x, y) => x - y);
  if (!v.length) return null;
  return v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2;
};
const meanOf = (rows, f) => { const v = rows.map(f).filter((x) => x != null); return v.length ? mean(v) : null; };

export const ELECTION = ELECTIONS[JUR ? JUR.baseline : "e2025"];   // 3 May 2025 baseline federally
export const LATEST_ISO = POLLS.reduce((m, p) => (p.date > m ? p.date : m), "0000");
/* the instant every current figure is read at: the newest poll's fieldwork end */
export const refNow = new Date(LATEST_ISO).getTime();
/* The last poll's PUBLICATION date, which is what the header stamp means by
   "last poll" - a reader wants to know when the newest number became public,
   not when its fieldwork closed, and the two are a day or three apart for
   every house here. Deliberately NOT LATEST_ISO: that one is the aggregate's
   own reference point (the 21-day nowcast window, the recency half-life, the
   month spine, the has-this-house-stopped gate) and all of those are properly
   measured in fieldwork time. This is the display stamp and nothing else.
   Where a poll has no `published` it falls back to its fieldwork end, the
   same fallback the polls table uses. */
export const LATEST_PUB_ISO = POLLS.reduce((m, p) => {
  const d = (p.published || "").slice(0, 10) || p.date;
  return d > m ? d : m;
}, "0000");

// month spine: election month → month of the latest poll (rolling)
export const MONTHS = [];
{
  let [y, m] = [Number(ELECTION.date.slice(0, 4)), Number(ELECTION.date.slice(5, 7))];
  const [ly, lm] = [Number(LATEST_ISO.slice(0, 4)), Number(LATEST_ISO.slice(5, 7))];
  while (y < ly || (y === ly && m <= lm)) {
    MONTHS.push(`${y}-${String(m).padStart(2, "0")}`);
    m++; if (m > 12) { m = 1; y++; }
  }
}

export function fwLabel(startISO, endISO) {
  const d2 = dayOf(endISO), m2 = Number(endISO.slice(5, 7));
  if (!startISO) return `${d2} ${monthName(m2)}`;
  const d1 = dayOf(startISO), m1 = Number(startISO.slice(5, 7));
  return m1 === m2 ? `${d1}–${d2} ${monthName(m2)}` : `${d1} ${monthName(m1)}–${d2} ${monthName(m2)}`;
}

/* the ISO date of a fieldwork window's middle day – "14–20 May" →
   2026-05-17. The detail mini-charts plot the wave's own marker at this,
   not `released` (fieldwork's last day, or the publish stamp – both to the
   right of the window the marker claims). */
export const fmidIso = (startISO, endISO) => {
  const mid = (Date.parse(startISO.slice(0, 10) + "T00:00:00Z") + Date.parse(endISO.slice(0, 10) + "T00:00:00Z")) / 2;
  const d = new Date(mid);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
};

export function fillSeries(known, idxs) {
  const ks = idxs.filter((i) => known[i] != null);
  if (!ks.length) return idxs.map(() => null);
  return idxs.map((i) => {
    if (known[i] != null) return known[i];
    const lo = ks.filter((k) => k < i).pop();
    const hi = ks.find((k) => k > i);
    if (lo == null) return known[hi];
    if (hi == null) return known[lo];
    const t = (i - lo) / (hi - lo);
    return known[lo] + (known[hi] - known[lo]) * t;
  });
}
