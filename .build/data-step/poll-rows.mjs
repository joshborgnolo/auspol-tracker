/* poll-rows.mjs: Every poll of the term as its own row, with its links. */
import fs from "node:fs";
import path from "node:path";
import { fieldTbcUrl } from "../newtracker/field-tbc.mjs";
import { linkName } from "../shared/ledger-links.mjs";
import { clientLabel, NO_CLIENT } from "../poll-client.mjs";
import { sourcesFor } from "../poll-source-links.mjs";
import {
  ROOT, JUR, POLLS, NO_AGG_HOUSES, noAggPoll, noAggNoteFor, PROVISIONAL_APPR, mx, ymOf, dayOf, LATEST_ISO, fwLabel, fmidIso,
} from "./polls.mjs";
import { midMs, impFields, whoAt } from "./averages.mjs";
import { effByKey, ydOf, pydOf } from "./poll-footprints.mjs";
import { ldYard, buildAppr } from "./leaders.mjs";
import { QUARTERLY_NOW } from "./quarterly-rows.mjs";
import { DIR_BY, directionOnlyPolls } from "./direction.mjs";
import { ISS_BY, issuesOnlyPolls } from "./issue-waves.mjs";
import { buildPpm, buildAlt, build3cp, primaryOf, alpNOf, RELEASE_HUB, REPORT_OVERVIEW, undecidedOf, chgByKey } from "./poll-parts.mjs";
import { confidenceOnlyPolls } from "./confidence.mjs";
import { VS_BY_POLL } from "./switching.mjs";
import { DEMO_BY_POLL, prefFlowsOut, SOLO_BY_POLL } from "./group-tables.mjs";

/* ---- 6. individual polls (full archive) -------------------------------- */

/* ---- 6a. a poll's outbound links, named for what is behind each -------- */

/* The citation watchdog's ledger (data/link-health.json — .build/
   check-citations.mjs, weekly): per cited url, its last verdict and the
   date a Wayback Machine capture was secured. linksOf annotates each
   emitted link whose live target is not plainly healthy — paywalled,
   moved or gone — so the views can offer the archived copy beside it:
   the dated capture where the ledger holds a stamp, archive.org's
   latest capture (the /web/2/ form) where it does not. A healthy link
   earns nothing: a fallback is only a fallback where the live link can
   fail the reader. The ledger file is optional at build time; a clone
   without it simply builds the links as before. */
const LINK_HEALTH = (() => {
  try {
    const j = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "link-health.json"), "utf8"));
    return new Map((j.links || []).map((e) => [e.url, e]));
  } catch { return new Map(); }
})();
const LINK_FALLBACK_VERDICTS = new Set(["wall", "moved", "gone"]);
const WAYBACK_MONTHS = ["January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"];
const waybackAnnotate = (l) => {
  const h = l && l.href ? LINK_HEALTH.get(l.href) : null;
  if (!h || l.pending) return;
  // the /web/<yyyymmdd>/ form resolves to the nearest capture at the stamp
  // date; for a stamped entry that is the very capture the pass secured
  if (h.wayback && LINK_FALLBACK_VERDICTS.has(h.verdict)) {
    const ymd = h.wayback.replace(/-/g, "");
    l.wb = `https://web.archive.org/web/${ymd}/${l.href}`;
    const day = Number(ymd.slice(6)), mon = WAYBACK_MONTHS[Number(ymd.slice(4, 6)) - 1], yr = ymd.slice(0, 4);
    const why = h.verdict === "wall" ? "paywalled or blocked on the live site"
      : h.verdict === "gone" ? "gone from the live site" : "moved or redirected on the live site";
    l.wbTitle = `The live link is ${why}. This is the page as the Wayback Machine captured it on ${day} ${mon} ${yr}.`;
  } else if (!h.wayback && LINK_FALLBACK_VERDICTS.has(h.verdict)) {
    // failing on the live site and never stamped: offer archive.org's
    // latest capture, if it holds one
    l.wb = `https://web.archive.org/web/2/${l.href}`;
    const why = h.verdict === "wall" ? "paywalled or blocked on the live site"
      : h.verdict === "gone" ? "dead on the live site" : "moved or redirected on the live site";
    l.wbTitle = `The live link is ${why}. This is the latest capture the Wayback Machine holds, if it has one.`;
  }
};
/* One list, built here, that both redesign views render as is, so a link
   can't open the AFR article in Latest polls and Accent's page in All polls
   under the same words. Each link says whose it is: the house's own release
   ("Accent’s release"), its APC methodology statement, or the press report
   the row was read from, named by outlet ("AFR report"), which also tells
   a reader before the click that it is probably paywalled. The names come
   from shared/ledger-links.mjs, which names the past terms' links too. A house whose
   releases also have a home — pollsterRules.releaseHub, today Essential's
   Federal Political Insights and SMH's Resolve Political Monitor page —
   gets its rolling series page as a further link, sitting beside the
   dated release it complements. */
// the house as its own release is signed (Accent files RedBridge/Accent's)
const RELEASE_BY = { "RedBridge/Accent": "Accent", Redbridge: "RedBridge", "Spectre Strategy": "Spectre" };
/* Where a house files each wave's release / APC statement, for a link it
   has not posted yet: only houses that post one for every wave, at an
   address that lists them. DemosAU's report is its statement (oneDoc). */
const PENDING_AT = {
  "RedBridge/Accent": { release: "https://www.accent-research.com/projects", method: "https://www.accent-research.com/projects" },
  DemosAU: { release: "https://demosau.com/methodology-statements/", method: "https://demosau.com/methodology-statements/", oneDoc: true },
  Newspoll: { method: "https://pyxispolling.com/apc" },
  YouGov: { method: "https://yougov.com/about/methodology/australian-polling-council" },
  Essential: { method: "https://essentialreport.com.au/methodology" },
};
/* The "eff. TBC" marker beside a filing house's un-stamped wave links TBC to
   the page where the house will file the wave's APC statement — per house
   (user call 2026-10-12: YouGov's belongs at YouGov's own APC page, not
   Newspoll's pyxispolling.com/apc register). The same landings the pending
   links above use; any house without an entry renders TBC unlinked. */
export const effTbcUrls = Object.fromEntries(Object.entries(PENDING_AT).map(([house, at]) => [house, at.method]));
// a pending link only on the house's newest wave, and only while it is recent
// (a wave the house never posted for stops promising once the next one lands)
const PENDING_DAYS = 60;
const NEWEST_OF = new Map();
for (const p of POLLS) if (!NEWEST_OF.has(p.pollster) || p.date > NEWEST_OF.get(p.pollster)) NEWEST_OF.set(p.pollster, p.date);
export const linksOf = (p) => {
  const urlOwn = p.url && linkName(p.url).own;
  const rel = p.releaseUrl || (urlOwn ? p.url : null);
  const house = p.pollster.replace(/\s*\(.*\)$/, "");   // "Roy Morgan (SMS)", "DemosAU (MRP)"
  const by = RELEASE_BY[house] || house;
  const at = PENDING_AT[p.pollster] || {};
  const waiting = NEWEST_OF.get(p.pollster) === p.date && (Date.parse(LATEST_ISO) - Date.parse(p.date)) / 86400000 <= PENDING_DAYS;
  const both = rel && p.methodUrl === rel;
  const runningData = p.pollster === "DemosAU" && p.date >= "2026-10-26";
  const out = [];
  /* a "release" on someone else's site is that site's report, whoever ran the poll (the Australia Institute's
     summary of its YouGov poll); an Ipsos Issues Monitor is named by its month, as the past terms' are */
  const relName = rel ? linkName(rel) : null, relOwn = relName?.own && !relName.edition;
  if (rel) out.push({ k: relName.own ? "release" : "cite", t: (relOwn ? by + "’s release" : relName.t) + (runningData ? " (with running data series)" : "") + (both ? ", with methodology" : ""), href: rel,
    title: !relName.own ? "The published report this poll’s figures were read from" : both ? by + "’s own release of this poll, which includes its APC methodology statement" : by + "’s own release of this poll" });
  else if (waiting && at.release) out.push({ k: "release", pending: true, t: by + "’s release" + (at.release === at.method ? (at.oneDoc ? ", with methodology" : " and methodology") : "") + ": not yet out", href: at.release,
    title: by + " hasn’t posted this poll’s release yet. This opens the page where it files them." });
  if (RELEASE_HUB.has(house)) out.push({ k: "series", t: "Running data series", href: RELEASE_HUB.get(house),
    title: by + "’s rolling report collection – every wave of the house’s series, the historical vote tables included" });
  // MRP dashboards can carry all 150 electorates beside a separate news
  // release and methodology statement; this is the full-results link.
  if (p.interactiveUrl) out.push({ k: "interactive", t: "Full MRP dashboard (150 seats)", href: p.interactiveUrl,
    title: by + "’s seat-by-seat MRP dashboard, primaries, preference flows and demographic tables" });
  // Newspoll's pooled waves are the only rows carrying a tablesUrl: The
  // Australian posts its demographic-tables supplement on its origin CDN
  // (no redirect off the article page), so it links alongside the release
  if (p.tablesUrl) out.push({ k: "tables", t: "The Australian’s demographic tables", href: p.tablesUrl,
    title: "The Australian’s published demographic and breakdown tables for this poll" });
  /* RedBridge/Accent's APC statement is the wave's accent-research.com
     publication in full - label the link what it opens, not the statement's
     Polling-Council role alone (user call 2026-11-12) */
  const methodHost = p.methodUrl ? linkName(p.methodUrl).keeper : null,   // a statement someone else put up says where: "(Australia Institute)"
    /* the Australia Institute files RedBridge's bare disclosure statement, not Accent's publication */
    methodLabel = (/^redbridge/i.test(house) && !/disclosure/i.test(p.methodUrl || "") ? "Full publication" : "APC methodology") + (methodHost ? ` (${methodHost})` : "");
  if (p.methodUrl && !both) out.push({ k: "method", t: methodLabel, href: p.methodUrl,
    title: /^redbridge/i.test(house)
      ? "The full Accent Research publication – this poll’s Australian Polling Council methodology statement"
      : "This poll’s Australian Polling Council methodology statement" });
  else if (!p.methodUrl && waiting && at.method && !(!rel && at.release === at.method))
    out.push({ k: "method", pending: true, t: methodLabel + ": not yet out", href: at.method,
      title: by + " hasn’t posted this poll’s Australian Polling Council methodology statement yet. This opens the page where it files them." });
  if (p.url && !urlOwn) {
    out.push({ k: "cite", t: linkName(p.url).t, href: p.url, title: "The published report this poll’s figures were read from" });
    if (REPORT_OVERVIEW.has(house)) out.push({ k: "overview", t: "The Australian’s " + by + " page", href: REPORT_OVERVIEW.get(house),
      title: "The publisher’s standing overview of this pollster’s coverage and latest reports" });
  }
  // a page found since for a poll that cites none (data/poll-source-links.json)
  for (const kind of ["vote", "leader"]) for (const { url } of sourcesFor("now", kind, p.pollster, p.date))
    out.push({ k: linkName(url).own ? "release" : "cite", t: linkName(url).t, href: url, title: "A page that prints this poll’s figures" });
  // the archived copy rides on the link it falls back for (§6a header)
  for (const l of out) waybackAnnotate(l);
  return out;
};

// the rows built before linksOf (SEC Newgate's and Essential's mood-only
// waves, Ipsos's issues waves, the confidence gauges' releases) carry
// `url` alone; they take the same list, or the views, which read only
// `links`, show them none. The AES builder files both its report and its
// respondent-data source up front, so those stay whole.
for (const p of [...directionOnlyPolls, ...issuesOnlyPolls, ...confidenceOnlyPolls])
  if (!p.links?.length) p.links = linksOf({ pollster: p.pollster, url: p.url, methodUrl: p.methodUrl, date: p.released });

/* tpp_split_on waves whose lnp is hand-derived, not extractor-read —
   exactly the one documented in polls.schema.json's tpp_split_on note
   (Jun 2026). Read by both per-poll emitters (as splitCoalEst) and by the
   forced-choice panel below (as est), so the one marks the other. */
export const HAND_SPLIT_ON = new Set(["2026-06-26"]);
/* A projection's seats as the views list them: Labor, One Nation, the
   Coalition, the Greens and Others (`oth`). The MRP rows filed before the
   May–Jul 2026 model split Others into independents, Centre Alliance and
   KAP (`ind`/`ca`/`kap`), and the redesign's seat line and the CSV read
   `oth` alone, so those rows showed no Others at all. Folded here: a lone
   part keeps its range; several sum their central figures and changes
   (ranges don't add). */
export const seatsOut = (s) => {
  if (!s?.p || s.p.oth) return s;
  const parts = ["ind", "ca", "kap"].filter((k) => s.p[k]);
  if (!parts.length) return s;
  const sumOf = (f) => (parts.every((k) => s.p[k][f] != null) ? parts.reduce((a, k) => a + s.p[k][f], 0) : null);
  const oth = parts.length === 1 ? { ...s.p[parts[0]] }
    : { ...(sumOf("est") != null ? { est: sumOf("est") } : {}), ...(sumOf("chg") != null ? { chg: sumOf("chg") } : {}) };
  return { ...s, p: { ...Object.fromEntries(Object.entries(s.p).filter(([k]) => !parts.includes(k))), oth } };
};

export const individualPolls = POLLS.map((p) => {
  const ym = ymOf(p.date), day = dayOf(p.date);
  const fym = p.dateStart ? ymOf(p.dateStart) : null;
  const field = fwLabel(p.dateStart, p.date);
  return {
    ym, x: mx(ym) + (day - 15) / 365, day, pollster: p.pollster,
    /* Fieldwork's start month, when it spanned a boundary. Roy Morgan's
       first wave of the term closed 1 June but ran 5 May–1 Jun, and a span
       label read off the ym bucket loudly opened the archive in June while
       every row said its fieldwork began in May. Only carried when it
       differs from ym, so the byte cost lands only on straddling waves. */
    ...(fym != null && fym !== ym ? { fym } : {}),
    field, dateLabel: field, released: p.date, sample: p.sample ?? null,
    /* fieldwork not yet published (a DemosAU wave filed from the Capital
       Brief article before DemosAU's methodology PDF; a Resolve wave filed
       from the monitor csv before the SMH article carries its dates):
       `field` is the provisional window that places it on the charts and in
       the headline, and the views say "TBC" instead, linking
       `fieldUrl`, where the dates will be published — EXCEPT the masthead's
       phone compact line, which drops the word (its "today"-shortened form
       sheds TBC; the big-screen masthead keeps it — user call 2026-10-12).
       Leaves with the dates
       (extract-demosau.mjs; Resolve's hand-stamp on the SMH article). */
    ...(p.fieldworkPending ? { fieldPending: true, fieldUrl: fieldTbcUrl(p.pollster) } : {}),
    /* fieldwork mid-date ISO (see fmidIso) – the x basis every detail
       mini-chart draws the wave's own marker on; `released` is fieldwork's
       last day, so a marker at it sits right of the window it claims –
       plus midMs's exact midpoint in ms: an odd-length window's mid lands
       on a half-day and the estimator's day-clock arithmetic (lean
       neighbours, window edges) reads it off, so the client-side primary
       recompute (pv-agg.js) diverges by whole tenths if it only ever sees
       the truncated fmid date. A row with no dateStart needs neither:
       its mid IS its released day */
    ...(p.dateStart ? { fmid: fmidIso(p.dateStart, p.date), mid: midMs(p) } : {}),
    // who it was for, the outlet that published it where that is someone else, and
    // whether a source shows it had no client ("with no client"). A row that records
    // neither carries null ("client not stated"): poll-client.mjs
    client: clientLabel(p.client), ...(p.publisher ? { outlet: p.publisher } : {}), ...(p.client === NO_CLIENT ? { noClient: true } : p.client ? {} : { noClient: false }),
    /* the house's own published effective n, where one was published in the
       house's APC methodology statement. Houses that publish none get no field at all
       and a "—" in the views; the estimator's derived weighting n is
       internal to rowN() and is never surfaced per-poll. */
    ...(p.sampleEff != null ? { sampleEff: p.sampleEff } : {}),
    // a no-aggregate wave: the row renders with its figures whole, but every
    // series, monthly point and house effect above was built WITHOUT it -
    // the detail view's "How it counts" rail says why (see NO_AGG_HOUSES)
    ...(noAggPoll(p) ? { noAgg: true, noAggWhy: noAggNoteFor(p) } : {}),
    /* the house-level exclusion apart from noAgg's row-level one: apprAgg
       and the 3PP aggregates skip NO_AGG_HOUSES only, so row-level out rows
       (an MRP) DO count there - the leadership charts draw
       their dots at that altitude */
    ...(NO_AGG_HOUSES.has(p.pollster) ? { noAggHouse: true } : {}),
    /* When the wave was PUBLISHED, where the cited release says so. The
       archive's row detail has always had a line labelled "Published" and has
       always filled it with `released`, which is the last day of FIELDWORK -
       the same substitution the Latest-polls column was corrected for. Carried
       whole, clock and all, so the view can print the hour beside the date and
       fall back honestly where no release recorded one. */
    ...(p.published ? { published: p.published } : {}),
    // the person who put it out, where the pollster itself didn't
    ...(p.publisherPerson ? { publisherPerson: p.publisherPerson } : {}),
    ...(undecidedOf(p) ? { undecided: undecidedOf(p).v, undecidedBasis: undecidedOf(p).basis } : {}),
    /* A separate per-poll display basis from undecidedOf: RedBridge's
       all-voters [solid, soft, verySoft] triple, or Spectre's two-way
       [firm, soft] pair. Never route these through the can't-say series. */
    ...(p.firmness && p.firmness.all ? { firmAll: p.firmness.all } : {}),
    ...(p.undecidedLeaner != null ? { undecidedLeaner: p.undecidedLeaner } : {}),
    ...(p.tpp_undecided ? { tppUndecided: p.tpp_undecided } : {}),
    // election-flows 2PP, ALP share (Roy Morgan; RedBridge/Accent since the
    // Aug 2026 wave) – absent, not zero, where no flows pair was published
    ...(p.tpp_flows != null ? { tppFlows: p.tpp_flows } : {}),
    // voting CONSIDERATION (multi-select "which parties would you consider
    // voting for" shares; YouGov News24/serious waves, Essential's
    // consideration module, YouGov (MRP)'s Climate Council and Blueprint
    // Institute waves, and RedBridge/Accent's April 2026 0–10 propensity
    // battery filed as four tiers – the canonical map plus the looser/
    // not/never triple) – absent where a wave asked no consideration
    // question; display-only
    ...(p.consideration ? { cons: p.consideration, consBasis: p.consBasis,
      ...(p.considerationLoose ? { consLoose: p.considerationLoose } : {}),
      ...(p.considerationNot ? { consNot: p.considerationNot } : {}),
      ...(p.considerationNever ? { consNever: p.considerationNever } : {}) } : {}),
    /* RedBridge/Accent's cohort forced-choice figures (absent-not-zero):
       the Labor share when Coalition voters are pressed into Labor-v-One
       Nation (tpp_split_on.lnp) and when One Nation voters are pressed
       Labor-v-the Coalition (tpp_split.onp), plus the Greens/other
       cohorts on both questions – the Coalition/One Nation pair are the
       same fields the respondent-allocated-preferences panel charts; the
       archive detail lists them all in after-preferences, and
       Jun 2026's press-only Coalition figure carries splitCoalEst. */
    ...(p.tpp_split_on && p.tpp_split_on.lnp != null
      ? { splitCoal: p.tpp_split_on.lnp, ...(HAND_SPLIT_ON.has(p.date) ? { splitCoalEst: true } : {}) }
      : {}),
    ...(p.tpp_split && p.tpp_split.onp != null ? { splitOnp: p.tpp_split.onp } : {}),
    ...(p.tpp_split && p.tpp_split.grn != null ? { splitGrn: p.tpp_split.grn } : {}),
    ...(p.tpp_split_on && p.tpp_split_on.grn != null ? { splitGrnOn: p.tpp_split_on.grn } : {}),
    ...(p.tpp_split && p.tpp_split.oth != null ? { splitOth: p.tpp_split.oth } : {}),
    ...(p.tpp_split_on && p.tpp_split_on.oth != null ? { splitOthOn: p.tpp_split_on.oth } : {}),
    // this poll's pull on the standing aggregates (leave-one-out, §3b) –
    // absent where the wave sits in none of the three series
    ...(effByKey.has(p.date + "|" + p.pollster) ? { eff: effByKey.get(p.date + "|" + p.pollster) } : {}),
    // the polls around this one, each series it has a figure on (§3c),
    // and its leader gaps against the waves around it (§4c)
    ...(ydOf(p) ? { yd: ydOf(p) } : {}),
    // the same per party, on its printed primaries (§3c)
    ...(pydOf(p) ? { pyd: pydOf(p) } : {}),
    ...(ldYard.at.has(p.date + "|" + p.pollster) ? { ldYd: ldYard.at.get(p.date + "|" + p.pollster) } : {}),
    alp: p.tpp_alp ?? null, lnp: p.tpp_lnp ?? null, alpN: alpNOf(p),
    // this wave's implied 2PP (its own primaries at the 2025 flow table) –
    // emitted under impShow's display rule: documented sum anomalies show
    // rebased to 100, an UNDOCUMENTED sum failure withholds the figure so
    // the table's "primaries don't add to 100" tripwire stays lit;
    // alpOnImp is the same re-read under the ALP-v-ON frozen table (flows.mjs FP_ON)
    ...impFields(p),
    p: primaryOf(p), ...buildAlt(p.date, p.pollster), ...build3cp(p), ...buildPpm(p.date, p.pollster),
    // the pooled shares, where they differ from the printed ones (poolPrim):
    // pv-agg's in-browser recompute must read exactly what the server pooled
    ...(p.pubPrim ? { pp: { alp: p.alp, lnp: p.lnp, grn: p.grn, onp: p.onp, oth: (p.ind == null && p.oth == null) ? null : (p.ind ?? 0) + (p.oth ?? 0) } } : {}),
    /* what the printed primaries are of, for the source-polls download and
       the poll detail: undIn = the printed undecided share a house keeps in
       its base (the shares shown add to 100 with it); sumNote = the wave's
       own documented reason its shares don't add to 100 */
    ...(p.undecidedIn != null ? { undIn: p.undecidedIn } : {}),
    ...(p.sumNote ? { sumNote: p.sumNote } : {}),
    appr: buildAppr(p.date, p.pollster), chg: chgByKey[p.date + "|" + p.pollster],
    ...(JUR ? { who: whoAt(p.date) } : {}),
    // link back to the published release/report this row came from (the
    // citation Wikipedia carries for it). Omitted where no source is cited,
    // so the views can fall back to plain text.
    ...(p.url ? { url: p.url } : {}),
    // the pollster's own release page, when it isn't what `url` cites – the
    // expanded poll links it as "Pollster's release" (RedBridge/Accent waves,
    // whose citation is the AFR write-up; Capital Brief-commissioned DemosAU
    // waves, where `url` is the Capital Brief piece and the release is the
    // statement-bearing report PDF)
    ...(p.releaseUrl ? { releaseUrl: p.releaseUrl } : {}),
    // plus the house's rolling collection page alongside the dated release
    // (releaseHub in pollsterRules – Essential's Federal Political Insights),
    // so both addresses ride under the one pointer
    ...(p.releaseUrl && RELEASE_HUB.has(p.pollster) ? { releaseHub: RELEASE_HUB.get(p.pollster) } : {}),
    // the wave's APC methodology statement (YouGov/Newspoll only)
    ...(p.methodUrl ? { methodUrl: p.methodUrl } : {}),
    // where the row's effective sample comes from, when that needs saying (a
    // figure printed only in a later report, not the wave's own statement);
    // the polls page shows it in the opened poll, as a past term's row note
    ...(p.sampleEffNote ? { sampleEffNote: p.sampleEffNote } : {}),
    // the links the redesign's opened poll shows, each named for its source (§6a)
    links: linksOf(p),
    /* a PROVISIONAL row: filed from Poll Bludger's poll-data feed by the
       fallback agent because the house's own extractor had not landed the
       wave (see mergedPolls above). The view names the source and says the
       figures are second-hand; the row leaves when the real one arrives. */
    ...(p.provisional ? { provisional: p.provisional.source || "Poll Bludger" }
      : PROVISIONAL_APPR.has(p.date + "|" + p.pollster)
        ? { provisional: "Poll Bludger", provisionalScope: "leaders", provisionalUrl: "https://www.pollbludger.net/fed2028/bludgertrack/polldata.htm" } : {}),
    // right-track / wrong-track, where this poll asked it
    ...(DIR_BY.has(p.date + "|" + p.pollster) ? { dir: DIR_BY.get(p.date + "|" + p.pollster) } : {}),
    // this wave's issue salience / best-party figures, where it asked them
    ...(ISS_BY.has(p.date + "|" + p.pollster) ? { iss: ISS_BY.get(p.date + "|" + p.pollster) } : {}),
    // seat projections – MRPs only. Carried verbatim; their change basis is the
    // last ELECTION, not the pollster's previous poll, so it travels with the
    // data rather than being inferred by the views.
    ...(p.seats ? { seats: seatsOut(p.seats) } : {}),
    // the vote by group and the vote-switching rates, for the CSV export
    ...(DEMO_BY_POLL.has(p.date + "|" + p.pollster) ? { grp: DEMO_BY_POLL.get(p.date + "|" + p.pollster) } : {}),
    ...(p.reprint ? { reprint: true } : {}),
    // a quarterly release's group tables, listed on its own row and read by nothing else
    ...(QUARTERLY_NOW.has(p.date + "|" + p.pollster) ? { dem: QUARTERLY_NOW.get(p.date + "|" + p.pollster) } : {}),
    // single-territory readings for the ACT/NT/Tas view (§5c; display-only)
    ...(SOLO_BY_POLL.has(p.date + "|" + p.pollster) ? { solo: SOLO_BY_POLL.get(p.date + "|" + p.pollster) } : {}),
    ...(VS_BY_POLL.has(p.date + "|" + p.pollster) ? { sw: VS_BY_POLL.get(p.date + "|" + p.pollster) } : {}),
    // DemosAU MRP's printed preference flows by region (polls.json pref_flows;
    // display-only: the opened poll's Preferences line cycles its regions)
    ...(p.pref_flows ? { pf: prefFlowsOut(p) } : {}),
  };
}).sort((a, b) => a.x - b.x || a.released.localeCompare(b.released));
