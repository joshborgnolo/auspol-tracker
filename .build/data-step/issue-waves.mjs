/* issue-waves.mjs: Each poll's own issues questions, keyed to its row. */
import fs from "node:fs";
import path from "node:path";
import { houseKey as splitHouse } from "../extract-leader-splits.mjs";
import { FRESHWATER_LABELS } from "../newtracker/issue-readings.mjs";
import { linkName } from "../shared/ledger-links.mjs";
import { aesDataUrl, aesReleaseMap, buildAesArchiveRow } from "../newtracker/aes-archive-row.mjs";
import { parseCsv } from "../build-trove-leadership.mjs";
import { ROOT, JUR, mx, ymOf, dayOf, r1, ELECTION, fwLabel, fmidIso } from "./polls.mjs";
import { currentReading, monthWithSe, POLL_BY_KEY } from "./averages.mjs";
import { DIR, DIRM, dirRows, dirHe, dirNetRows, dirHeNet, MONTH_SET, dirRight, dirWrongBy, DIR_BY, directionOnlyPolls } from "./direction.mjs";

/* ---- 5i. issues waves – per-wave what-matters / who's-best data, keyed to
   the archive row the question was asked in. Same join convention as
   direction above: each salience/ownership wave in data/issues.json carries
   its poll's (or direction row's) date|pollster key, so it rides that row
   where one exists (RedBridge/Accent, Resolve, YouGov, DemosAU) and the
   direction-only row where that's the wave's only home (SEC Newgate – the
   G4 ownership waves date off its direction[] rows). SEC's unprompted-
   concerns and best-party banks ride its direction rows too, straight from
   data/sec-issues.json by survey month. Ipsos asks issues and nothing
   else, so its waves become rows of their own below (issuesOnlyPolls),
   shaped like directionOnlyPolls. A wave that attached to no row would
   vanish from the issues facet silently, so any wave outside the known
   join classes fails the build here. ISSUES_FILE is hoisted out of §7h,
   which pools the same file. */
export const ISSUES_FILE = (() => {
  if (JUR) return null;   // federal side data – absent for another jurisdiction
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, "data", "issues.json"), "utf8")); }
  catch { return null; }
})();
const SEC_ISSUES_FILE = (() => {
  if (JUR) return null;   // federal side data – absent for another jurisdiction
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, "data", "sec-issues.json"), "utf8")); }
  catch { return null; }
})();
/* SEC Newgate's per-state state-direction readings (banked by
   extract-secnewgate.mjs) and Roy Morgan's release-prose direction splits
   (gender pair, voting-intention wrong-shares, state extremes – banked by
   extract-roymorgan-direction.mjs). Both feed the National direction
   panel's group select (§5 directionStates/directionGroups/directionStateNote). */
export const SEC_STATES = (() => {
  if (JUR) return null;   // federal side data – absent for another jurisdiction
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, "data", "sec-direction-states.json"), "utf8")); }
  catch { return null; }
})();
export const RM_DIR_GROUPS = (() => {
  if (JUR) return null;   // federal side data – absent for another jurisdiction
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, "data", "roymorgan-direction-groups.json"), "utf8")); }
  catch { return null; }
})();
/* Essential's national-mood breakdowns, banked by
   extract-essential-direction.mjs out of the assimilated CSV mirror into
   data/essential-direction-groups.json: Men/Women and 18–34/35–54/55+
   right/wrong/unsure cells per wave, keyed by tracker date with dirRow –
   the polls.json direction-row date the wave's TOTAL reconciled with,
   which is the key the group select's dot tips join on. */
export const ESS_DIR_GROUPS = (() => {
  if (JUR) return null;   // federal side data – absent for another jurisdiction
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, "data", "essential-direction-groups.json"), "utf8")); }
  catch { return null; }
})();
/* RedBridge/Accent's national-direction breakdowns, hand-entered into
   data/redbridge-direction-groups.json from the three AFR data-table
   statements that carry them (Nov 2025 Tables 47–48, Jan 2026 Table 27,
   May 2026 Table 38 – the only statements with the section; the store's
   _about records the full checked set). Cells are dim-blocked printed
   rows; the wave's `total` is the statement's all-voters row, which
   reconciles exactly with the polls.json direction row for its date. */
export const RB_DIR_GROUPS = (() => {
  if (JUR) return null;   // federal side data – absent for another jurisdiction
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, "data", "redbridge-direction-groups.json"), "utf8")); }
  catch { return null; }
})();
/* Essential's national-mood splits, columned out of the assimilated CSV
   (data/essential-report.csv): every wave's trend table carries Male/Female
   and 18-34/35-54/55+ cuts beside the headline print – keyed here by the
   CSV's report date, matched to a direction row by its printed headline
   (the CSV's date is the Guardian stamp, a day either way of the row's
   fieldwork date). national_mood lines are never quote-bearing. */
export const ESS_DIR = (() => {
  if (JUR) return null;   // federal side data – absent for another jurisdiction
  try {
    const txt = fs.readFileSync(path.join(ROOT, "data", "essential-report.csv"), "utf8");
    const DIMS = new Set(["Trend", "Male", "Female", "18-34", "35-54", "55+"]);
    const waves = {};
    for (const ln of txt.split(/\r?\n/)) {
      if (!ln.startsWith("national_mood,")) continue;
      const c = ln.split(",");
      const dim = c[3], answer = c[4], date = c[7], v = +c[8];
      if (!DIMS.has(dim) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(v)) continue;
      if (answer !== "Right direction" && answer !== "Wrong track") continue;
      const w = (waves[date] ??= {});
      (w[dim] ??= {})[answer === "Right direction" ? "r" : "w"] = v;
    }
    return Object.keys(waves).length ? { waves } : null;
  } catch { return null; }
})();
/* The confidence panel's series (§5j): four published confidence gauges —
   the ANZ–Roy Morgan and Roy Morgan index series, Westpac–MI consumer
   sentiment and NAB's monthly business survey (a net balance the panel
   draws shifted +100; this payload keeps its printed figures) — built by
   .build/confidence.mjs from each house's own releases. The panel dots
   these prints raw and draws a recency-weighted smoothed trend on top
   (render side, rd-panels.jsx) - this payload stays the published
   readings. */
export const CONF_FILE = (() => {
  if (JUR) return null;   // federal side data – absent for another jurisdiction
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, "data", "confidence.json"), "utf8")); }
  catch { return null; }
})();
/* Its DEEP back-history (§5k): the four gauges back to their series
   starts (consumer 1973, NAB conditions 1997, Westpac 2010, business
   2010), built by .build/confidence-history.mjs — one row per survey
   month {ym, v}, the monthly-frequency sibling of the releases file.
   This is what the past-term bands and the draw-a-term lines are
   aligned from; the current term never reads it (its monthly rows
   duplicate the live releases, which win). */
export const CONF_HISTORY_FILE = (() => {
  if (JUR) return null;   // federal side data – absent for another jurisdiction
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, "data", "confidence-history.json"), "utf8")); }
  catch { return null; }
})();
/* The Economic sentiment panel's "Inflation & growth" view (§5m): the ABS
   CPI, GDP-per-capita and unemployment-rate series and their OECD
   comparators, built by
   .build/macro.mjs straight off the ABS and OECD data APIs — the payloads
   stay the published (or index-derived, per the file's _about) annual
   changes (the unemployment lane rides its published level), per-row
   {date, v}; dots and any splice are render-side. */
export const MACRO_FILE = (() => {
  if (JUR) return null;   // federal side data – absent for another jurisdiction
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, "data", "macro.json"), "utf8")); }
  catch { return null; }
})();
export const ISSUE_SHARED = ["col", "housing", "health", "economy", "immigration", "climate", "crime", "security"];
const ISS_ONLY = new Set(["Ipsos"]);   // issues houses with no poll/direction rows to join
/* Freshwater's issue archive is one per-wave payload for both the current
   term and cycleSource. Source rows stay whole; `own` is only the summary
   shape shared by the facet, while `ownRows` retains every printed option. */
const FRESHWATER_ISSUE_WAVES = JUR ? new Map() : (() => {
  const file = path.join(ROOT, "data", "freshwater-issues.json");
  if (!fs.existsSync(file)) return new Map();
  const store = JSON.parse(fs.readFileSync(file, "utf8")), out = new Map();
  const add = (w, measure) => {
    if (!w.fieldworkEnd) return;
    let wave = out.get(w.fieldworkEnd);
    if (!wave) {
      const links = [];
      for (const [k, url, t] of [["release", w.source.releaseUrl, linkName(w.source.releaseUrl || "").t],
                                  ["tables", w.source.workbookUrl, "Freshwater’s data tables"],
                                  ["tables", w.source.datasetUrl, "Issue figures"],
                                  ["archive", w.source.chartUrl, "Issue chart"]])
        if (url && !links.some((x) => x.href === url)) links.push({ k, href: url, t });
      wave = { date: w.fieldworkEnd, firm: "Freshwater Strategy", dateStart: w.fieldworkStart || null,
        sample: w.sample ?? null, iss: { links } };
      out.set(w.fieldworkEnd, wave);
    }
    const iss = wave.iss;
    const sourceRows = w.rows.map((r) => ({ ...r }));
    if (measure === "importance") {
      if (iss.sal) throw new Error(`Freshwater ${w.fieldworkEnd}: duplicate pick-three battery`);
      iss.sal = sourceRows.map((r) => [r.issue, r.share]);
      iss.salQ = w.questionStem || null;
      iss.salMeasure = "Pick up to three";
    } else if (measure === "firstPriority") {
      if (iss.first) throw new Error(`Freshwater ${w.fieldworkEnd}: duplicate single-priority battery`);
      iss.first = sourceRows.map((r) => [r.issue, r.share]);
      iss.firstQ = w.questionStem || null;
      iss.firstMeasure = "Single most important issue";
    } else {
      const leaderNamed = measure === "leaderManagement";
      if (leaderNamed ? iss.leaderRows : iss.ownRows) throw new Error(`Freshwater ${w.fieldworkEnd}: duplicate ${leaderNamed ? "leader" : "government"} management battery`);
      const options = [...(w.responseOptions || [])], indexes = {
        alp: options.findIndex((x) => /Labor|Albanese/.test(x)),
        lnp: options.findIndex((x) => /Coalition|Liberal|Dutton/.test(x)),
        onp: options.findIndex((x) => /One Nation/.test(x)),
        grn: options.findIndex((x) => /Greens/.test(x)),
        unsure: options.findIndex((x) => /Neither|Unsure/i.test(x)),
      };
      if (leaderNamed) {
        iss.leaderQ = w.questionStem || null;
        iss.leaderOptions = options;
        iss.leaderRows = sourceRows;
      } else {
        iss.ownQ = w.questionStem || null;
        iss.ownOptions = options;
        iss.ownRows = sourceRows;
      }
      iss.own ||= {};
      for (const row of sourceRows) {
        const id = FRESHWATER_LABELS[row.issue];
        if (!id) continue;
        const values = {};
        for (const [party, at] of Object.entries(indexes)) if (at >= 0) values[party] = row.shares[at];
        iss.own[id] = values;
      }
    }
    iss.sourceQuestionPolicy = w.questionStem ? "printed in the source" : "not stated in Datawrapper download; not inferred";
  };
  for (const [kind, rows] of [["importance", store.importance?.waves], ["firstPriority", store.firstPriority?.waves], ["management", store.management?.waves], ["leaderManagement", store.leaderManagement?.waves]])
    for (const w of rows || []) add(w, kind);
  return [...out.values()].sort((a, b) => a.date.localeCompare(b.date));
})();
const FRESHWATER_SPLITS = JUR ? new Map() : (() => {
  const file = path.join(ROOT, "data", "leader-splits.csv");
  if (!fs.existsSync(file)) return new Map();
  const rows = parseCsv(fs.readFileSync(file, "utf8")), head = rows[0], out = new Map();
  for (const cells of rows.slice(1)) {
    const r = Object.fromEntries(head.map((k, i) => [k, cells[i] ?? ""]));
    if (r.house !== "freshwater") continue;
    const key = `${r.date}|${r.role}`, value = { app: +r.approve, dis: +r.disapprove,
      ...(r.uncommitted === "" ? {} : { unsure: +r.uncommitted }), source: r.source };
    const prior = out.get(key);
    if (prior && JSON.stringify(prior) !== JSON.stringify(value)) throw new Error(`Freshwater leader split conflict: ${key}`);
    out.set(key, value);
  }
  return out;
})();
export const historicalFreshwaterSplit = (row, role) => {
  if (splitHouse(row.firm) !== "freshwater") return null;
  const found = FRESHWATER_SPLITS.get(`${row.date}|${role}`), net = role === "pm" ? row.pmNet : row.oppNet;
  if (!found || net == null || Math.abs(found.app - found.dis - net) > 1) return null;
  return found;
};
export const ISS_BY = new Map();              // "date|pollster" → the wave's issues payload
{
  const labelOf = (k) => ((ISSUES_FILE && ISSUES_FILE.issues) || {})[k] || k;
  const put = (key, patch) => ISS_BY.set(key, { ...(ISS_BY.get(key) || {}), ...patch });
  const unhomed = [];
  if (ISSUES_FILE) {
    /* The issues file's history runs further back than the archive (Resolve
       has ownership waves from 2021; the All-polls table starts with the
       current term): a wave in a month the archive doesn't cover simply has
       no row to join and is pooled by §7h only. A wave inside the archive's
       months with no row to join is a broken join and fails the build. */
    const homeless = (w) => {
      if (!MONTH_SET.has(ymOf(w.date))) return false;
      unhomed.push(w.date + "|" + w.pollster);
      return true;
    };
    for (const w of ISSUES_FILE.salience) {
      const key = w.date + "|" + w.pollster;
      if (w.pollster !== "Ipsos" && !POLL_BY_KEY.has(key) && !DIR_BY.has(key)) { homeless(w); continue; }
      const entries = Object.entries(w.issues).filter(([, v]) => v && v.top3 != null)
        .sort((a, b) => b[1].top3 - a[1].top3);
      const patch = { sal: entries.slice(0, 8).map(([k, v]) => v.r1 != null ? [labelOf(k), v.top3, v.r1] : [labelOf(k), v.top3]) };
      if (entries.length) patch.top = entries[0][0];
      put(key, patch);
    }
    for (const w of ISSUES_FILE.ownership) {
      const key = w.date + "|" + w.pollster;
      if (w.pollster !== "Ipsos" && !POLL_BY_KEY.has(key) && !DIR_BY.has(key)) { homeless(w); continue; }
      const cur = ISS_BY.get(key) || {};
      put(key, {
        own: w.issues,
        ...(w.options ? { opts: w.options } : {}),
        ...(w.question ? { q: w.question } : {}),
        ...(cur.top ? {} : { top: ISSUE_SHARED.find((k) => w.issues[k]) || Object.keys(w.issues)[0] }),
      });
    }
  }
  if (SEC_ISSUES_FILE && SEC_ISSUES_FILE.series) {
    const byMonth = {};
    for (const [label, sights] of Object.entries(SEC_ISSUES_FILE.series))
      for (const s of sights || []) if (s && s.mention != null) (byMonth[s.month] ||= {})[label] = s.mention;
    const bp = SEC_ISSUES_FILE.bestParty || {};
    for (const d of DIR.filter((x) => x.pollster === "SEC Newgate")) {
      const ym = ymOf(d.date), key = d.date + "|" + d.pollster;
      const m = byMonth[ym], b = bp[ym];
      if (m) put(key, { conc: Object.entries(m).sort((a, b2) => b2[1] - a[1]).slice(0, 8)
        .map(([l, v]) => [l, v]), top: (ISS_BY.get(key) || {}).top || "col" });
      if (b) put(key, { bp: b, top: (ISS_BY.get(key) || {}).top || "col" });
    }
  }
  for (const w of FRESHWATER_ISSUE_WAVES) {
    const key = `${w.date}|Freshwater`;
    if (POLL_BY_KEY.has(key) || DIR_BY.has(key)) put(key, w.iss);
    else if (w.date >= ELECTION.date) unhomed.push(key);
  }
  if (unhomed.length)
    throw new Error(`issues waves with no archive row to join: ${unhomed.join(", ")}`);
  /* …and onto the direction-only rows, which were emitted just above this
     block: SEC Newgate's waves are exactly the ones carrying conc/bp. */
  for (const p of directionOnlyPolls) {
    const iss = ISS_BY.get(p.released + "|" + p.pollster);
    if (iss) p.iss = iss;
  }
}

/* Ipsos's waves, as rows of their own for the archive's issues facet – the
   one house that publishes its issue questions with no voting-intention or
   direction row for them to ride on. Empty stubs (p / appr) as with
   directionOnlyPolls; its release link is the wave's report PDF.
   `published` here is DATE-ONLY: Ipsos stamps no clock a page could quote,
   and a re-hosted PDF keeps re-dating - but the FIRST CDN landing of a
   wave's earliest variant is provable from the extractor's ipsos-src
   sidecars (uploadedAt, else pdfCreated, else firstSeenAt; Jun 2026 shipped
   two copies two minutes apart - the wave takes the earlier) and, for the
   latest wave, from the issuesmonitor page's own dateModified. The rows
   used to carry no stamp and show fieldwork only; the publish DATE was
   knowable all along, only the hour never was. */
export const AES_ARCHIVE_ROWS = JUR ? new Map() : (() => {
  const issues = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "aes-issues.json"), "utf8"));
  const history = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "aes-groups-history.json"), "utf8"));
  const current = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "aes-2025-groups.json"), "utf8"));
  const releases = aesReleaseMap(JSON.parse(fs.readFileSync(path.join(ROOT, "data", "aes-one-offs.json"), "utf8")));
  const cells = JSON.parse(fs.readFileSync(path.join(ROOT, ".build", "analysis", "seat-model", "aes-group-swings", "aes-cells.json"), "utf8")).waves;
  const cuts = JSON.parse(fs.readFileSync(path.join(ROOT, ".build", "analysis", "group-poll-error-2025", "aes-cuts.json"), "utf8"));
  return new Map(Object.entries(history.elections).map(([key, record]) => {
    const year = Number(key), groups = year === 2025 ? current : record;
    return [year, buildAesArchiveRow({ issues, groups, electionDay: record.date, year,
      demographicCells: cells[key], demographicCuts: year === 2025 ? cuts : null,
      sourceUrl: aesDataUrl(year), release: releases.get(year) })];
  }));
})();

export const issuesOnlyPolls = (() => {
  if (!ISSUES_FILE) return [];
  const MON3_IX = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  const pdfYm = (u) => {
    const m = /^IM_Nat_([A-Za-z]+?)_?(\d{2})(?:_|\.|$)/.exec(path.basename(decodeURIComponent(u || "")));
    const mo = m && MON3_IX[m[1].slice(0, 3).toLowerCase()];
    return mo ? `20${m[2]}-${String(mo).padStart(2, "0")}` : null;
  };
  const firstLanding = (() => {
    const dir = path.join(ROOT, ".build", "ipsos-src"), out = new Map();
    if (fs.existsSync(dir))
      for (const f of fs.readdirSync(dir)) {
        if (!f.endsWith(".json")) continue;
        let j; try { j = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")); } catch { continue; }
        if (!j || j.kind !== "report") continue;
        const ym = pdfYm(j.pdf);
        if (!ym) continue;
        const at = (j.uploadedAt || j.pdfCreated || j.firstSeenAt || "").slice(0, 10);
        if (at && (!out.get(ym) || at < out.get(ym))) out.set(ym, at);
      }
    return out;
  })();
  const byDate = new Map();
  for (const w of [...ISSUES_FILE.salience, ...ISSUES_FILE.ownership])
    if (ISS_ONLY.has(w.pollster) && MONTH_SET.has(ymOf(w.date))) byDate.set(w.date, w);
  const rows = [...byDate.values()].map((w) => {
    const ym = ymOf(w.date), fym = w.dateStart ? ymOf(w.dateStart) : null;
    const field = fwLabel(w.dateStart, w.date);
    const pub = firstLanding.get(pdfYm(w.source) || ym) || null;
    return {
      ym, x: mx(ym) + (dayOf(w.date) - 15) / 365, day: dayOf(w.date),
      pollster: w.pollster,
      ...(fym != null && fym !== ym ? { fym } : {}),
      field, dateLabel: field, released: w.date, sample: w.sample ?? null,
      ...(w.dateStart ? { fmid: fmidIso(w.dateStart, w.date) } : {}),
      ...(pub ? { published: pub } : {}),
      ...(w.sampleEff != null ? { sampleEff: w.sampleEff } : {}),
      ...(w.source ? { url: w.source } : {}),
      ...(w.methodUrl ? { methodUrl: w.methodUrl } : {}),
      client: "Self-published",
      p: {}, appr: {}, chg: null,
      iss: ISS_BY.get(w.date + "|" + w.pollster),
    };
  });
  /* The current-election AES shares one supplemental record across Issues
     and Demographics. Earlier elections ride cycleSource instead, so All
     contains this study once. No recalled votes enter a pool or trend fit. */
  if (!JUR) {
    const aes = AES_ARCHIVE_ROWS.get(2025);
    if (aes) {
      const ym = ymOf(aes.released);
      rows.push({ ...aes, ym, x: mx(ym) + (dayOf(aes.released) - 15) / 365, day: dayOf(aes.released) });
    }
  }
  return rows.sort((a, b) => a.x - b.x || a.released.localeCompare(b.released));
})();

/* Both lines carry their interval, on the same terms as the 2PP: the spread
   between the houses that asked, floored by sampling error. Three houses ask
   this question and some months rest on one of them, so these are the widest
   bands on the site – which is the honest shape of a series this thin, and
   was previously only said in the caption. */
const dirRightRows = dirRows("right"), dirWrongRows = dirRows("wrong");
const directionOld = DIRM ? null : dirRight.map((m) => {
  const w = dirWrongBy.get(m.ym);
  if (!w) return null;
  const right = r1(m.v), wrong = r1(w.v);
  const rSe = monthWithSe(dirRightRows, dirHe.right, m.ym);
  const wSe = monthWithSe(dirWrongRows, dirHe.wrong, m.ym);
  // unsure is the remainder, floored at 0: right and wrong are independently
  // estimated series, and a thin month's two estimates can cross 100 - a
  // negative share prints nonsense and breaks the stacked bar's geometry
  return { ym: m.ym, x: m.x, right, wrong, unsure: r1(Math.max(0, 100 - right - wrong)),
           net: r1(right - wrong), n: m.k,
           rightCi: rSe ? r1(1.96 * rSe.se) : null,
           wrongCi: wSe ? r1(1.96 * wSe.se) : null };
}).filter(Boolean);
export const direction = DIRM ? DIRM.direction : directionOld;

/* The panel's current reading: the headline construction – three-week
   window, house-adjusted – not the last calendar month, which early in a
   month is one Roy Morgan wave. Right and wrong are each their own nowcast,
   unsure the remainder, as in the monthly rows. The net's change is tested
   on its own series with its own house effects (never borrowed between
   measures): a net is a difference of two proportions, with the net's
   sampling variance, not a share's. */
const directionNowOld = DIRM ? null : (() => {
  const r = currentReading(dirRightRows, dirHe.right), w = currentReading(dirWrongRows, dirHe.wrong);
  const net = currentReading(dirNetRows, dirHeNet);
  if (!r || !w) return null;
  const out = { right: r.v, wrong: w.v, unsure: r1(Math.max(0, 100 - r.v - w.v)), net: r1(r.v - w.v),
                rightCi: r.ci95, wrongCi: w.ci95, n: Math.max(r.n, w.n) };
  if (r.prev != null && w.prev != null) {
    out.chg = r1((r.v - w.v) - (r.prev - w.prev));
    if (net && net.changeCi95 != null) { out.changeCi95 = net.changeCi95; out.changeSig = Math.abs(out.chg) > net.changeCi95; }
  }
  return out;
})();
export const directionNow = DIRM ? DIRM.directionNow : directionNowOld;
