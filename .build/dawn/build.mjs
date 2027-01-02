import { issuesMarkup, issueHeads, withEarlierTwoWay } from "./issues.mjs";
import { demographicsMarkup, movingMarkup, replayControl, shiftsData, subpopulationMenu } from "./demographics.mjs";
import { GRP_HEADS, grpName } from "./group-labels.mjs";
/* The canonical site's front pages, written at the root (the owner's
   "auspol.html" mock-up, Nov 2026: trialled as /dawn/, the main site since
   1 Dec 2026, when the design before it moved to /old/).

   Four screens: the primaries (the mock-up's sunrise, as drawn), the primary
   vote week by week, Labor's two-party vote week by week, and where
   preferences flow. Its data is gen-data §13 (assets/dawn-data.json, and the
   past terms in dawn-hist.json, fetched when a window first reaches behind
   this term). newtracker/build.mjs generates the shared data and metadata,
   then requires this renderer to succeed. `node .build/dawn/build.mjs` uses
   the last generated assets directly; it never needs /old/'s HTML.

   The template keeps the mock-up's markup, styles and scripts; its words
   come from copy.mjs, which writes every head by rule. */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { immigrationModel } from "./immigration-model.mjs";
import { trumpModel } from "./trump-model.mjs";
import { cohesionData, cohesionMonths } from "./cohesion-model.mjs";
import { copyFor, switchGainStory, switchFlowDek, switchOnHead, switchOnDek, switchGainDek, switchOnNote, switchGoHead, switchGoDek, switchGoNote, switchKeptHead, switchKeptDek, switchKeptNote, switchTotalsNote, switchLatest, flowNote, leadersHead, leadersDek, leaderGroupHead, moodGroupHead, moodGroupDek, moodGroupAlone, moodGroupWho, ppmGroupHead, ppmGroupDek, leaderGroupDek, leaderGroupName, favHead, favDek, ppmHead, ppmDek, moodHead, moodDek, trustHead, trustDek, lifeHead, lifeDek, cycleChapeau, cycleStatsHtml, cycleHead, cycleDek, cycleLit, SHARE_KEYS, splitChapeau, splitHead, splitDek, spreadHead, spreadDek, cohesionHead, cohesionDek, cohesionIndexHead, cohesionIndexDek, shiftHead, shiftDek, emapChapeau, emapHead, emapSenateChapeau, opinionLede, fdate, MONF } from "./copy.mjs";
import { latestPollLine } from "./poll-meta.mjs";
import { pollHorizon } from "./poll-horizon.mjs";
import { electionRefs, openingRefs } from "./election-refs.mjs";
import { economyData, economyMarkup } from "./economy-data.mjs";
import { prefsData } from "./prefs-data.mjs";
import { respondentSeries, overTime, finalErrors, onFlow } from "./respondent-data.mjs";
import { FLOW } from "../newtracker/flows.mjs";
import { changelogData } from "./changelog-data.mjs";
import { disagreeData, engine as siteEngine } from "./disagree-data.mjs";
import { decidedData } from "./decided-data.mjs";
import { emapData, groupOf } from "./emap-data.mjs";
import { aesTrendsData, aesTrendsMarkup } from "./aes-trends-data.mjs";
import { resultsData, resultsMarkup, headHtml, CAVEAT } from "./results-data.mjs";
import { pollsterLabel } from "./poll-heading.mjs";
import { heroSlides, newestPublished, rowKey, rowQuestions, pubopCss, pubopApp } from "./po-data.mjs";
import { ISSUES as ISSUE_NAMES } from "../issues-parse.mjs";
import { themeHeadScript } from "./theme-toggle.mjs";
import { fillMenu, menuSky } from "./site-menu.mjs";
import { ensureGoogleTag } from "../google-tag.mjs";
import { steady } from "../steady-json.mjs";
import { pollTermFiles } from "./poll-term-files.mjs";
import { referencedAssets } from "../asset-refs.mjs";
import { SCANS } from "../shared/ledger-links.mjs";
import { publishers } from "../poll-publishers.mjs";
import { DIRECTION_HOUSE_NOTES, TRUST_HOUSE_NOTES } from "../shared/mood-questions.mjs";
import { CYC_EVENTS } from "../shared/past-events.mjs";
import { pollScope } from "../cycle-scope.mjs";
import { readShared, sharedFile } from "../shared/read.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const hash8 = (buf) => crypto.createHash("sha256").update(buf).digest("hex").slice(0, 8);

/* the flow diagram's totals, as the page sums them: today's unrounded
   shares through each table, the three-cornered term in the Coalition's */
export function flowTotals(D) {
  const s = D.nowShares, F = D.flows;
  return {
    lnp: s.alp + s.grn * F.lnp.grn + s.onp * F.lnp.onp + s.oth * F.lnp.oth + F.cnr,
    on: s.alp + s.grn * F.on.grn + s.lnp * F.on.lnp + s.oth * F.on.oth,
    ln: s.lnp + s.alp * F.ln.alp + s.grn * F.ln.grn + s.oth * F.ln.oth,
  };
}

/* a block template.html marks for the other pages to share: its styles, the sky,
   the mark, the chart and its time window, the rolling figures, the nav */
export function sharedBlock(template, name) {
  const html = name === "logo";
  const open = html ? `<!--@shared ${name}-->` : `/*@shared ${name}*/`, close = html ? `<!--@end ${name}-->` : `/*@end ${name}*/`;
  const a = template.indexOf(open), b = template.indexOf(close);
  if (a < 0 || b < a || template.indexOf(open, a + 1) >= 0) throw new Error(`dawn: template.html must mark the shared block "${name}" once`);
  return template.slice(a + open.length, b).replace(/^\n|\n$/g, "");
}

/* a run of template.html from one phrase up to the next, each found once, for a page that shares less than a block */
function cut(html, from, to) {
  const a = html.indexOf(from), b = html.indexOf(to, a);
  if (a < 0 || b < 0 || html.indexOf(from, a + 1) >= 0) throw new Error(`dawn: template.html must have "${from}" once, before "${to}"`);
  return html.slice(a, b);
}

/* the past terms' events, the list the main site's charts mark on a past term (Past cycles'
   CYC_EVENTS), from the one list in .build/shared/past-events.mjs */
export function pastEvents() {
  return Object.values(CYC_EVENTS).flat().map((e) => ({ d: e.date, s: e.short, l: e.label, t: e.desc })).sort((x, y) => (x.d < y.d ? -1 : 1));
}

/* np-score's record of the projection, read from the report it regenerates every day
   (data/np-report.md). Importing the scorer is no way in: loading it runs its CLI, which appends
   to the ledger it reads. Returns null when the report is missing or its overall line has
   changed shape, and the page then leaves its record out (test-dawn notices first). */
export function readScore(file) {
  if (!fs.existsSync(file)) return null;
  const md = fs.readFileSync(file, "utf8");
  const ov = md.match(/\*\*Overall: (\d+)\/(\d+) \((\d+)%\) primary · median midpoint error ([\d.]+)d · (\d+)\/(\d+) rolled · (\d+) skip · (\d+) void · (\d+) pending\*\*/);
  if (!ov) return null;
  const sect = (h) => ((md.split("\n## " + h)[1] || "").split("\n## ")[0]);
  const cells = (line) => line.split("|").slice(1, -1).map((c) => c.trim());
  const frac = (c) => { const m = /^(\d+)\/(\d+)/.exec(c); return m ? [+m[1], +m[2]] : null; };
  const n0 = (c) => (c === "–" || c === "" ? 0 : +c);
  const houses = {};
  for (const line of sect("Hit rate").split("\n")) {
    if (!line.startsWith("|")) continue;
    const c = cells(line);
    if (c.length !== 6 || c[0] === "house" || /^-+$/.test(c[0])) continue;
    houses[c[0]] = { prim: frac(c[1]), err: c[2] === "–" ? null : parseFloat(c[2]), rolled: frac(c[3]), skip: n0(c[4]), void: n0(c[5]) };
  }
  const ledger = {};
  let since = null;
  for (const line of sect("Ledger").split("\n")) {
    if (!line.startsWith("|")) continue;
    const c = cells(line);
    if (c.length !== 6 || c[0].startsWith("logged") || /^-+$/.test(c[0])) continue;
    const i = c[5].indexOf(" - ");
    (ledger[c[1]] ||= []).push({ logged: c[0], slot: c[2], window: c[3], rolled: c[4] === "yes",
      verdict: (i < 0 ? c[5] : c[5].slice(0, i)).trim(), note: i < 0 ? "" : c[5].slice(i + 3).trim() });
    const d = c[0].slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(d) && (!since || d < since)) since = d;
  }
  const [, sm, sd] = (since || "").split("-").map(Number);
  return {
    overall: { h: +ov[1], n: +ov[2], rate: +ov[3], err: +ov[4], rolledH: +ov[5], rolledN: +ov[6], skip: +ov[7], void: +ov[8], pending: +ov[9] },
    houses, ledger, since, sinceLabel: since ? sd + " " + MONF[sm - 1] : null,
    lastRun: (md.match(/^Last run: (.+)$/m) || [])[1] || null,
  };
}

/* the life chart draws only its line, the readings moved onto it and HILDA; every other survey's
   readings are listed here */
export function lifeGuide(main, history) {
  const when = d => d.length === 4 ? d : MONF[+d.slice(5, 7) - 1] + " " + d.slice(0, 4);
  const list = (scale, rows) => "Published on a " + scale + " scale: " +
    rows.map(([d, v, out]) => when(d) + ", " + v + (out == null ? "" : " (" + out.toFixed(2) + " out of 10)")).join("; ") + ".";
  const OUT = "Not in the line.", drawn = ["anupoll", "abs-gss"];
  const current = main.series.map(s => drawn.includes(s.id) ? { ...s, status: "In the line.", readings: [] }
    : { ...s, status: OUT + (s.id === "hilda" ? " The chart can show it beside the line." : ""),
      readings: [list("0–10", s.readings.map(r => [r.date, r.v]))] });
  const older = history.series;
  return [...current, ...Array.from(new Set(older.map(s => s.house)), house => {
    const entries = older.filter(s => s.house === house);
    return { house, question: entries[0].question, status: OUT +
        (entries.some(s => s.readings.some(r => r[2] != null)) ? " The figures out of 10 are the World Database of Happiness’s conversions." : ""),
      readings: [...new Set(entries.map(s => s.scale))].map(scale =>
        list(scale, entries.filter(s => s.scale === scale).flatMap(s => s.readings))),
      links: entries.map(s => ({ url: s.source, label: s.readings[0][0].slice(0, 4) +
        (s.readings.length > 1 ? "–" + s.readings.at(-1)[0].slice(0, 4) : "") + " source ↗︎" })) };
  })];
}

/* each direction house's published question, from .build/shared/mood-questions.mjs, for an opened
   poll on the polls page; a span the guide calls unverified carries no wording there (owner, 20 Dec 2026:
   leave it out rather than guess) */
const DIRECTION_UNVERIFIED = { "Spectre Strategy": ["2025-01-01", "2025-12-31"], Freshwater: ["2023-01-01", "2024-12-31"] };
function directionQuestions() {
  return { q: Object.fromEntries(Object.entries(DIRECTION_HOUSE_NOTES).map(([house, n]) => [house, n.question])), unverified: DIRECTION_UNVERIFIED };
}

function moodQuestionPanels() {
  const read = file => JSON.parse(fs.readFileSync(path.resolve(HERE, "../../data", file), "utf8"));
  const trustNotes = TRUST_HOUSE_NOTES;
  const cohesion = cohesionData(read("social-cohesion.json"), read("sec-social-cohesion.json"), read("scanlon-cohesion.json"));
  const groups = {
    direction: Object.entries(DIRECTION_HOUSE_NOTES).map(([house, q]) => ({ house, ...q })),
    trust: read("trust-government.json").series.filter(s => trustNotes[s.id])
      .map(s => ({ ...s, url: s.source, ...trustNotes[s.id] })),
    life: lifeGuide(read("life-satisfaction.json"), read("life-satisfaction-history.json")),
    cohesion: [
      { house: "SEC Newgate", question: "Thinking about social cohesion – by that we mean the way in which different people and groups in society get along and feel connected to one another. How would you rate the level of social cohesion in Australia at the current time?",
        answers: "Excellent, very good, good, fair, poor or very poor. The chart groups the first three and the last two responses.", url: cohesion.secSource },
      { house: "Scanlon Foundation Research Institute", question: "To what extent do you have a sense of belonging in Australia?",
        answers: "This is one question in the belonging domain. The index combines responses across belonging, worth, social inclusion and justice, participation, and acceptance.", url: cohesion.scanlonSource },
    ],
  };
  const titles = { direction: "National direction", trust: "Trust in government", life: "Life satisfaction", cohesion: "Social cohesion" };
  return Object.entries(groups).map(([id, entries]) => {
    const rows = entries.map(q => {
      const url = q.url || q.source;
      const links = q.links || (url ? [{ url, label: "Source ↗︎" }] : []);
      const sources = links.map(l => `<a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.label)}</a>`).join(" · ");
      return `<section class="q-survey"><h3>${esc(q.house)}</h3><p>${esc(q.question)}</p>
        ${[q.answers, q.status, ...(q.readings || [])].filter(Boolean).map(t => `<p class="q-answers">${esc(t)}</p>`).join("")}
        ${sources}</section>`;
    }).join("");
    return `<dialog class="q-panel" id="questions-${id}" aria-labelledby="questions-${id}-title">
      <header><h2 id="questions-${id}-title">${titles[id]} questions</h2><form method="dialog"><button class="pbtn" autofocus>Close</button></form></header>
      <div class="q-list">${rows}</div></dialog>`;
  }).join("\n");
}

/* the countdown's sidecar (the economy page's counts down economic releases instead). The projection and the ticker run with `window` bound to a private
   object, so neither can overwrite a page's own window.AP; the page is reached as `doc` */
export function tickerSource(projection, pollCadence, tickerJs, abs = []) {
  return `/* written by .build/dawn/build.mjs from np-project.js and next-ticker.js; edit those */
(function (doc, home, kind) {
(function (window) {
${projection}
const abs = ${steady(abs)};
${tickerJs}
})({ AP: { D: { pollCadence: ${steady(pollCadence)} } } });
})(document, new URL(".", document.currentScript.src).href, document.currentScript.getAttribute("data-ticker"));
`;
}

/* what each page says of itself to a search engine or a shared link */
export const PAGE_DESC = {
  "": "Australian federal opinion polls in one place: the primary vote, the two-party preferred vote and where preferences flow, week by week.",
  polls: "Australian federal opinion polls by election cycle, from this term back to 1940, with each release's figures and links.",
  next: "When each Australian pollster's next federal poll is expected, from its release pattern.",
  "leadership-ratings": "Job approval, preferred prime minister and favourability for Australia's federal leaders.",
  mood: "Whether Australians think the country is heading the right way, with trust in government, life satisfaction and social cohesion.",
  "public-opinion": "What Australians tell the pollsters beyond their vote, charted across pollsters, with every figure and source.",
  issues: "The issues Australians rank first, and which party they back to handle them.",
  demographics: "How the federal vote differs by age, gender, education, work status, income, housing tenure, language and kind of seat.",
  "past-cycles": "This federal term's polls set against past terms at the same point.",
  "poll-disagreement": "How far the Australian federal polls sit from one another, against what sampling error alone would leave.",
  "polls-vs-results": "How the final polls compared with Australian federal election results.",
  decidedness: "How many Australian voters say they are undecided or might change their vote.",
  "electoral-map": "Every federal electorate's results, election by election, on a map.",
  contact: "Get in touch with auspol tracker: a wrong figure, a missing poll, a bug or anything else.",
  "aes-trends": "How Australian voters’ views on democracy, immigration, leaders, tax, and more have changed since 1987, from the Australian Election Study.",
  downloads: "Every poll and series on auspol tracker, and the poll archives' files, as CSV downloads.",
  "vote-switching": "Where each party's voters came from since the last federal election, and where they are going.",
  "preference-flows": "Where Australian federal preferences are flowing, from the polls and from the count.",
  economy: "Australia's economy in charts: confidence, prices, wages, bulk billing, housing, tax, spending, debt and population.",
  changelog: "What has moved auspol tracker's estimates, entry by entry.",
};
/* the head every page shares: its own address and words, the share card the
   shared build stamps, and the feed */
export function headMeta(html, dir, card = null) {
  const site = "https://auspoltracker.com/", url = site + (dir ? dir + "/" : "");
  const title = (html.match(/<title>([^<]*)<\/title>/) || [])[1] || "auspol tracker";
  const desc = PAGE_DESC[dir];
  if (!desc) throw new Error("dawn: no description for the page at /" + dir);
  const image = card?.url, alt = card?.alt;
  return [
    `<meta name="description" content="${esc(desc)}">`,
    `<link rel="canonical" href="${url}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="auspoltracker.com">`,
    `<meta property="og:locale" content="en_AU">`,
    `<meta property="og:title" content="${title}">`,
    `<meta property="og:description" content="${esc(desc)}">`,
    `<meta property="og:url" content="${url}">`,
    ...(image ? [`<meta property="og:image" content="${image}">`, `<meta property="og:image:width" content="1200">`, `<meta property="og:image:height" content="630">`,
      `<meta property="og:image:alt" content="${alt || ""}">`, `<meta name="twitter:card" content="summary_large_image">`, `<meta name="twitter:image" content="${image}">`] : []),
    ...(dir ? [] : [`<meta name="google-site-verification" content="sUMvJK3smMtuRAQNZiu9yW3FPS5rD4XI_eod7Dc6k5g">`]),
    `<link rel="alternate" type="application/rss+xml" title="auspol tracker – new polls" href="${site}feed.xml">`,
    `<link rel="icon" type="image/png" sizes="192x192" href="/assets/favicon-192.png">`,
    `<link rel="apple-touch-icon" href="/assets/favicon-192.png">`,
    `<link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48">`,
  ].join("\n") + "\n";
}

export function buildDawn({ root = path.resolve(HERE, "..", ".."), assets = path.join(root, ".build", "newtracker", "assets"),
                            card, keep = () => false, write: writeFile = (f, s) => fs.writeFileSync(f, s) } = {}) {
  const cardPath = path.join(assets, "site-card.json");
  const sharedCard = card ?? (fs.existsSync(cardPath) ? JSON.parse(fs.readFileSync(cardPath, "utf8")) : null);
  const menuShortcuts = fs.readFileSync(path.join(HERE, "menu-shortcuts.mjs"), "utf8").replaceAll("export function", "function");
  const themeSwitch = fs.readFileSync(path.join(HERE, "theme-toggle.mjs"), "utf8").replace(/^export const .*\n/gm, "").replaceAll("export function", "function");
  const themeStyle = `<style>\n${fs.readFileSync(path.join(HERE, "site-menu.css"), "utf8")}${fs.readFileSync(path.join(HERE, "theme-toggle.css"), "utf8")}</style>\n`;
  let ticker = "";   // dawn/ticker.<hash>.js, once it is written
  const tickerStyle = `<style>\n${fs.readFileSync(path.join(HERE, "next-ticker.css"), "utf8")}</style>\n`;
  const withHead = (file, raw, content = typeof raw === "string" ? fillMenu(raw) : raw) => (typeof content === "string" && file.endsWith("index.html")
    ? content.replace(/<title>[^<]*<\/title>\n/, (t) => t + headMeta(content, path.relative(root, path.dirname(file)), sharedCard)) : content);
  const write = (file, raw, content = withHead(file, raw)) => {
    const output = typeof content === "string" && file.endsWith("index.html") && content.includes('id="menu"')
      ? content.replace("<head>", () => "<head>\n" + themeHeadScript).replace("</head>", () => (ticker ? tickerStyle : "") + themeStyle + "</head>").replace("</body>", () => `${ticker && `<script defer src="${path.relative(path.dirname(file), path.join(root, ticker))}"${path.basename(path.dirname(file)) === "economy" ? ' data-ticker="economy"' : ""}></script>\n`}<script>
const clearPageNumber=(()=>{${menuShortcuts}
return menuPageShortcuts(document.getElementById("menu"));})();
</script>
<script>
(()=>{${themeSwitch}
menuThemeSwitch(document.getElementById("menu"));
(${menuSky})(document.getElementById("menu"));})();
</script>
</body>`)
      : content;
    return writeFile(file, typeof output === "string" && file.endsWith("index.html") ? ensureGoogleTag(output) : output);
  };
  const D = JSON.parse(fs.readFileSync(path.join(assets, "dawn-data.json"), "utf8"));
  /* the hero's corner note: the poll-horizon backtest over the record's past terms */
  D.horizon = pollHorizon(JSON.parse(fs.readFileSync(path.resolve(HERE, "../../data/polls.json"), "utf8")));
  const out = root;
  /* the sidecars, hashed so a browser keeps each until it changes: the past
     terms (read once the page is idle) and the vote by group (read when a
     group is first picked) */
  const side = (src, stem, edit) => {
    const raw = fs.readFileSync(path.join(assets, src));
    return sideFile(edit ? Buffer.from(steady(edit(JSON.parse(raw)))) : raw, stem);
  };
  const sideFile = (buf, stem) => {
    const name = `${stem}.${hash8(buf)}.json`;
    if (!fs.existsSync(path.join(out, name)) || !fs.readFileSync(path.join(out, name)).equals(buf)) write(path.join(out, name), buf);
    for (const f of fs.readdirSync(out))
      if (new RegExp(`^${stem}\\.[0-9a-f]{8}\\.json$`).test(f) && f !== name && !keep(f)) fs.unlinkSync(path.join(out, f));
    return name;
  };
  const modelContext = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(assets, "9f09dca2-bd46-49a8-8ae1-51847608cf92.js"), "utf8"), modelContext);
  const mainData = modelContext.window.AUSPOL;
  /* the bar's next-polls countdown, one script for every page (next-ticker.js) */
  const nextData = path.join(assets, "dawn-next.json"), projPath = sharedFile("np-project.js");
  if (fs.existsSync(nextData) && fs.existsSync(projPath)) {
    /* the polls' cadence, with the confidence surveys' for the economy page: the poll roll leaves
       tracked series out, so the other pages are as before */
    const surveys = (mainData.pollCadence || []).filter((c) => c.tracked === "confidence");
    const absFile = path.resolve(HERE, "../../data/abs-releases.json");
    const abs = fs.existsSync(absFile) ? JSON.parse(fs.readFileSync(absFile, "utf8")).publications : [];
    const src = tickerSource(fs.readFileSync(projPath, "utf8"), JSON.parse(fs.readFileSync(nextData, "utf8")).pollCadence.concat(surveys),
      fs.readFileSync(path.join(HERE, "next-ticker.js"), "utf8"), abs);
    ticker = `ticker.${hash8(Buffer.from(src))}.js`;
    const file = path.join(out, ticker);
    if (!fs.existsSync(file) || fs.readFileSync(file, "utf8") !== src) write(file, src);
    for (const f of fs.readdirSync(out))
      if (/^ticker\.[0-9a-f]{8}\.js$/.test(f) && f !== ticker && !keep(f)) fs.unlinkSync(path.join(out, f));
  }
  /* the past polls' readouts name each pollster as the polls page does (poll-heading.mjs) */
  const histName = side("dawn-hist.json", "hist", (h) => ({ ...h, polls: Object.fromEntries(Object.entries(h.polls).map(([y, rows]) => [y, rows.map(([d, firm, ...r]) => [d, pollsterLabel(firm, d), ...r])])) }));
  /* each group's share of enrolled voters travels with the group figures, drawn faint on the group chart */
  const popShares = () => { const p = JSON.parse(fs.readFileSync(path.resolve(HERE, "../../data/group-pop-shares.json"), "utf8")); return { latest: p.latest, series: p.series, fixed: p.fixed, estimated: p.estimated, notes: p.notes }; };
  const groupsName = fs.existsSync(path.join(assets, "dawn-groups.json")) ? side("dawn-groups.json", "groups", (g) => g && { ...g, pop: popShares() }) : "";
  /* a group's past terms: gen-data's group-history.json, the file the site's
     own pages fetch, in a sidecar of this page's own. Pointing at the site's
     copy tore the tree whenever a commit made without this page renamed it
     (about ten times a month): the page's references stay inside dawn/,
     bar the favicon and the font */
  const ghPath = path.join(assets, "group-history.json");
  const ghUrl = fs.existsSync(ghPath) && fs.readFileSync(ghPath, "utf8").trim() !== "null" ? side("group-history.json", "ghist", (g) => {
    /* a dot is one poll, dated by its own fieldwork; a part of a longer release is named by the release's */
    for (const t of g.terms || []) for (const groups of Object.values(t.sets || {})) for (const s of Object.values(groups)) for (const dot of s.dots || []) {
      const [start, end] = (dot[15] && dot[15].release) || [dot[1], dot[0]];
      dot[2] = pollsterLabel(dot[2], end, start);
    }
    return g;
  }) : "";
  /* the browser copy of the primary model, for the pollster menu */
  const enginePath = path.join(assets, "pm-engine.js");
  const engine = fs.existsSync(enginePath) ? fs.readFileSync(enginePath, "utf8").replace(/<\/script/gi, "<\\/script") : "";
  /* the mock-up's face, Commissioner, is the one the map page already serves */
  const font = fs.readdirSync(path.join(root, "assets", "fonts")).find((f) => /^commissioner-latin\.[0-9a-f]+\.woff2$/.test(f));
  if (!font) throw new Error("dawn: assets/fonts has no commissioner-latin face");
  const C = copyFor(D), T = flowTotals(D);
  const notes = { lnp: flowNote(D, "lnp", T.lnp), on: flowNote(D, "on", T.on), ln: flowNote(D, "ln", T.ln) };
  D.groupMenu = subpopulationMenu(mainData.demographics, popShares(), mainData.demoIncome);
  const json = steady(D).replace(/</g, "\\u003c");
  let html = fs.readFileSync(path.join(HERE, "template.html"), "utf8");
  const fill = { HIST: histName, GROUPS: groupsName, GHIST: ghUrl, FONT: "/assets/fonts/" + font, asOf: esc(C.asOf), latestPoll: esc(latestPollLine(D)), votesHead: esc(C.votesHead), votesDek: esc(C.votesDek),
                 tppHead: esc(C.tppHead), tppDek: esc(C.tppDek), flowsHead: esc(C.flowsHead) };
  html = html.replace(/\{\{(HIST|GROUPS|GHIST|FONT|asOf|latestPoll|votesHead|votesDek|tppHead|tppDek|flowsHead)\}\}/g, (m, k) => fill[k]);
  const filterStyle = fs.readFileSync(path.join(HERE, "filter-select.css"), "utf8");
  const filterScript = fs.readFileSync(path.join(HERE, "filter-select.mjs"), "utf8").replaceAll("export function", "function");
  /* the one-panel pages' colour in iPhone Safari's bounce (404, contact) */
  const withBounce = (h) => h.replace("/*{{BOUNCECSS}}*/", () => fs.readFileSync(path.join(HERE, "bounce.css"), "utf8").trim())
    .replace("/*{{BOUNCEJS}}*/", () => fs.readFileSync(path.join(HERE, "bounce.js"), "utf8").trim());
  /* it goes into every page, so its comments stay here */
  const captionFit = fs.readFileSync(path.join(HERE, "caption-fit.js"), "utf8").replace(/^ *\/\*[\s\S]*?\*\/\n/gm, "").replace(/<\/script/gi, "<\\/script");
  html = html.replace("/*{{CAPTIONFIT}}*/", () => captionFit);
  html = html.replace("/*{{PMENGINE}}*/", () => engine);
  html = html.replace("/*{{FLOWCUSTOM}}*/", () => fs.readFileSync(path.join(HERE, "flow-custom.js"), "utf8").replace(/<\/script/gi, "<\\/script"));
  html = html.replace("/*{{HZCOPY}}*/", () => fs.readFileSync(path.join(HERE, "horizon-copy.js"), "utf8").replace(/<\/script/gi, "<\\/script"));
  html = html.replace("/*{{GROUPLABELS}}*/", () => fs.readFileSync(path.join(HERE, "group-labels.mjs"), "utf8").replaceAll("export const", "const"));
  html = html.replace("/*{{POLLMETA}}*/", () => fs.readFileSync(path.join(HERE, "poll-meta.mjs"), "utf8").replaceAll("export function", "function"));
  html = html.replace("/*{{FILTERSCSS}}*/", () => filterStyle);
  html = html.replace("/*{{FILTERSJS}}*/", () => "const filterSelect=(()=>{" + filterScript + "return filterSelect;})();");
  html = html.replace("{{FLOWPRESETS}}", () => [{ key: "site", button: "2025 election" }, ...D.flows.presets.lnp]
    .map((x) => `<button type="button" data-preset="${x.key}" aria-pressed="${x.key === "site"}">${esc(x.button)}</button>`).join(""));
  html = html.replace("{{FLOWNOTES}}", () => steady(notes).replace(/</g, "\\u003c"));
  const past = pastEvents();
  html = html.replace("{{PASTEVENTS}}", () => steady(past).replace(/</g, "\\u003c"));
  html = html.replace("{{DATA}}", () => json);
  html = html.replace("/*{{STARS}}*/", () => fs.readFileSync(path.join(HERE, "stars.js"), "utf8").trim());
  const left = html.match(/\{\{[A-Za-z]+\}\}/);
  if (left) throw new Error("dawn: template placeholder left unfilled: " + left[0]);
  write(path.join(out, "index.html"), html);
  /* the polls page (template-polls.html): every poll this term, newest first, the parties in today's order */
  const pollsPath = path.join(assets, "dawn-polls.json");
  let pollsFile = null;
  if (fs.existsSync(pollsPath)) {
    const cycleSource = JSON.parse(fs.readFileSync(path.join(assets, "cycle-source.json"), "utf8"));
    const PD = JSON.parse(fs.readFileSync(pollsPath, "utf8")), PL = PD.polls, L = D.weeks.length - 1;
    PD.cycleSources = {};   // each past term, and the file its polls are in
    for (const [stem, terms] of pollTermFiles(cycleSource)) {
      const name = sideFile(Buffer.from(steady(terms)), stem);
      for (const year of Object.keys(terms)) PD.cycleSources[year] = "/" + name;
    }
    /* each past election's final polls, as the Polls vs results page scores them (accuracy.mjs: one a house, its last
       within 14 days of the election), found again among the terms' polls by house and date, the last row of that day
       with a two-party figure, the pollster's or ours, as results-data.mjs finds them. The table tags each (owner, 30 Dec 2026) */
    const finalCanon = (mainData.electionLean && mainData.electionLean.canon) || {};
    PD.finals = [];
    for (const c of (mainData.accuracy && mainData.accuracy.cycles) || []) for (const h of c.houses) {
      const day = [];
      for (const [year, src] of Object.entries(cycleSource))
        (src.polls || []).forEach((q, i) => { if ((finalCanon[q.firm] || q.firm) === h.firm && q.date === h.date) day.push([year + "|" + i, q]); });
      /* the terms' copy drops primaryOnly, so a primaries-only final is the day's row with primaries */
      const tpp = day.filter(([, q]) => (q.tpp_alp ?? q.imp_alp) != null), hits = (tpp.length ? tpp : day.filter(([, q]) => q.alp != null)).map(([k]) => k);
      if (!hits.length) throw new Error(`dawn: final poll ${h.firm} ${h.date} (${c.year}) is not among the terms' polls`);
      PD.finals.push(hits.at(-1));
    }
    PD.cycleTerms = (mainData.cycles || []).map((c) => ({ year: c.year, current: !!c.current, gov: c.gov, opp: c.opp }));
    /* who held each office when, from the terms' handovers: the polls table heads each month's leader ratings with the
       leaders its polls rated (owner, 31 Dec 2026) */
    const cyc = mainData.cycles || [];
    PD.leaderStints = Object.fromEntries(["pm", "opp"].map((office) => [office, cyc.flatMap((c, i) => {
      const next = cyc[i + 1], spl = office === "pm" ? c.pmSpl : c.oppSpl;
      const names = spl ? spl.names : [office === "pm" ? c.lead : c.oppLead], bounds = [c.eDate, ...(spl ? spl.isos || [spl.iso] : []), next ? next.eDate : "2099-01-01"];
      return names.map((person, k) => ({ person, from: bounds[k], to: bounds[k + 1] })).filter((x) => x.to > x.from);
    })]));
    PD.nextElectionYear = ((mainData.cycles || []).find((c) => c.current) || { year: 2025 }).year + 3;
    /* a past term's closing election, pinned above its polls (election-refs.mjs) */
    const phFile = path.join(root, "data", "primary-history.json");   // guarded as gen-data reads it: without it, no party is split out of Others
    const refArgs = [cycleSource, mainData.cycles,
      fs.existsSync(phFile) ? JSON.parse(fs.readFileSync(phFile, "utf8")) : null,
      fs.existsSync(path.join(root, "data", "election-turnout.json")) ? JSON.parse(fs.readFileSync(path.join(root, "data", "election-turnout.json"), "utf8")) : null,
      fs.existsSync(path.join(root, "data", "2pp-history.json")) ? JSON.parse(fs.readFileSync(path.join(root, "data", "2pp-history.json"), "utf8")) : null,
      fs.existsSync(path.join(root, "data", "election-state-results.json")) ? JSON.parse(fs.readFileSync(path.join(root, "data", "election-state-results.json"), "utf8")) : null,
      JSON.parse(fs.readFileSync(path.join(root, "data", "polls.json"), "utf8")).elections,
      /* each federal election's House seats won, by party family, from the map's AEC count (map/data/core-<year>.json) */
      (year) => {
        const f = path.join(root, "map", "data", `core-${year}.json`);
        if (!fs.existsSync(f)) return null;
        const by = {};
        for (const [ab, n] of Object.entries(JSON.parse(fs.readFileSync(f, "utf8")).agg.AUS.seats)) { const k = groupOf(ab) === "ind" ? "oth" : groupOf(ab); by[k] = (by[k] || 0) + n; }
        return by;
      },
      fs.existsSync(path.join(root, "data", "election-winners.json")) ? JSON.parse(fs.readFileSync(path.join(root, "data", "election-winners.json"), "utf8")) : null,
      fs.existsSync(path.join(root, "data", "place-results.json")) ? JSON.parse(fs.readFileSync(path.join(root, "data", "place-results.json"), "utf8")) : null];
    PD.electionRefs = electionRefs(...refArgs);
    PD.openingRefs = openingRefs(PD.polls, PD.electionRefs, ...refArgs);   // and the one that opened each term, below its first poll
    PD.dirQ = directionQuestions();   // each direction house's question, for an opened poll
    PD.issL = ISSUE_NAMES;   // each issue by the name the site gives it
    /* the releases that asked the public opinion page's questions too: each row's way there */
    const asked = path.join(assets, "oneoffs-source.json");
    if (fs.existsSync(asked)) {
      const by = rowQuestions(JSON.parse(fs.readFileSync(asked, "utf8")));
      for (const p of PL) if (by.has(p.k)) p.po = by.get(p.k);
    }
    const order = [...D.parties].sort((a, b) => D.prim[b].v[L] - D.prim[a].v[L]);
    const fillP = { FONT: "/assets/fonts/" + font, pollsHead: "Federal opinion polls",
                    pollsDek: '<span id="cycle-for">For the</span> <span class="dek-pick" id="cycle-pick"><select id="cycle" aria-label="Election cycle"></select></span>. <span id="poll-action">Click</span> a poll for details.' };
    let ph = fs.readFileSync(path.join(HERE, "template-polls.html"), "utf8");
    ph = ph.replace(/\{\{(FONT|pollsHead|pollsDek)\}\}/g, (m, k) => fillP[k]).replace("{{ORDER}}", () => steady(order))
      .replace("{{POLLS}}", () => steady(PD).replace(/</g, "\\u003c"))
      .replace("/*{{SIGTRIANGLE}}*/", () => fs.readFileSync(path.join(HERE, "sig-triangle.mjs"), "utf8").replaceAll("export function", "function"))
      .replace("/*{{POLLINTERVALS}}*/", () => fs.readFileSync(path.join(HERE, "poll-intervals.mjs"), "utf8").replaceAll("export function", "function"))
      .replace("/*{{LEDGERLINKS}}*/", () => "const {ledgerLinks,clientLinks,originalMissing,publisherOf,isPooled}=(()=>{" + fs.readFileSync(path.join(HERE, "../shared/ledger-links.mjs"), "utf8").replace(/^export /gm, "") + "return {ledgerLinks,clientLinks,originalMissing,publisherOf,isPooled};})();const PUBLISHERS=" + JSON.stringify(publishers()) + ";")
      .replace("/*{{POLLHEADING}}*/", () => "const {pollHeading,houseName,sampleBase,effWord,GALLUP_NOTE,outletIn,NOT_OUTLETS,hidePreApcEffective}=(()=>{" + fs.readFileSync(path.join(HERE, "poll-heading.mjs"), "utf8").replace(/^export /gm, "") + "return {pollHeading,houseName,sampleBase,effWord,GALLUP_NOTE,outletIn,NOT_OUTLETS,hidePreApcEffective};})();")
      .replace("/*{{FILTERSCSS}}*/", () => filterStyle)
      .replace("/*{{FILTERSJS}}*/", () => "const filterSelect=(()=>{" + filterScript + "return filterSelect;})();")
      .replace("/*{{CAPTIONFIT}}*/", () => captionFit);
    const leftP = ph.match(/\{\{[A-Za-z]+\}\}/);
    if (leftP) throw new Error("dawn: polls template placeholder left unfilled: " + leftP[0]);
    fs.mkdirSync(path.join(out, "polls"), { recursive: true });
    pollsFile = path.join(out, "polls", "index.html");
    write(pollsFile, ph);
  }
  /* the next-polls page (template-next.html): the site's projection, np-project.js, runs in the
     page on the reader's own Sydney clock and next-copy.js words it; the page carries the cadence
     table, the houses' release dates and np-score's record of how the dates have done */
  const nextPath = path.join(assets, "dawn-next.json"), npPath = sharedFile("np-project.js");
  let nextFile = null;
  if (fs.existsSync(nextPath) && fs.existsSync(npPath)) {
    const ND = JSON.parse(fs.readFileSync(nextPath, "utf8"));
    ND.score = readScore(path.join(root, "data", "np-report.md"));
    const js = (f) => fs.readFileSync(f, "utf8").replace(/<\/script/gi, "<\\/script");
    /* its panels are the votes page's: the snap, the toolbar's allowance, and the last panel's pull on an iPhone */
    const votes = fs.readFileSync(path.join(HERE, "template.html"), "utf8");
    let nh = fs.readFileSync(path.join(HERE, "template-next.html"), "utf8")
      .replace("/*{{PANELCSS}}*/", () => [["@supports (height:100dvh){:root{--tbd", ".hero{position:relative"], ["/* only a panel's top edge snaps.", ".tbd{position:absolute"], [".sec{position:relative;", ".wrap{width:100%"]].map(([a, b]) => cut(votes, a, b)).join(""))
      .replace("/*{{PANELPULL}}*/", () => cut(votes, "/* the last panel's pull:", "/* ?debug=scroll:"))
      .replace(/\{\{FONT\}\}/g, "/assets/fonts/" + font)
      .replace("/*{{POLLSTERLABEL}}*/", () => pollsterLabel.toString())
      .replace("{{NEXT}}", () => steady(ND).replace(/</g, "\\u003c"));
    const leftN = nh.replace("/*{{NPPROJECT}}*/", "").replace("/*{{NEXTCOPY}}*/", "").match(/\{\{[A-Za-z]+\}\}/);
    if (leftN) throw new Error("dawn: next template placeholder left unfilled: " + leftN[0]);
    nh = nh.replace("/*{{NPPROJECT}}*/", () => js(npPath)).replace("/*{{NEXTCOPY}}*/", () => js(path.join(HERE, "next-copy.js")));
    fs.mkdirSync(path.join(out, "next"), { recursive: true });
    nextFile = path.join(out, "next", "index.html");
    write(nextFile, nh);
  }
  /* the leadership ratings and mood pages (template-leaders.html, template-mood.html): the sunrise
     and long charts of the votes page, drawn from the leader, direction and trust models; what the
     pages share is read out of template.html, and chart-windows.js gives each chart its own window */
  const base = fs.readFileSync(path.join(HERE, "template.html"), "utf8");
  const sunPage = ({ asset, data, template, dir, fill, markup = {}, extra = () => ({}) }) => {
    const src = asset && path.join(assets, asset);
    if (src && !fs.existsSync(src)) return null;
    const raw = data ? data() : JSON.parse(fs.readFileSync(src, "utf8"));
    const PG = { ...raw, ...extra(raw) };
    const words = { FONT: "/assets/fonts/" + font, asOf: esc(fdate(PG.asOf)), latestPoll: esc(latestPollLine(PG)),
                    ...Object.fromEntries(Object.entries(fill).map(([k, f]) => [k, esc(f(PG))])),
                    ...Object.fromEntries(Object.entries(markup).map(([k, f]) => [k, f(PG)])) };
    let h = withBounce(fs.readFileSync(path.join(HERE, template), "utf8"))
      .replace(/\/\*\{\{SHARED:([a-z]+)\}\}\*\//g, (m, k) => sharedBlock(base, k))
      .replace("/*{{FILTERSCSS}}*/", () => filterStyle)
      .replace("/*{{FILTERSJS}}*/", () => "const filterSelect=(()=>{" + filterScript + "return filterSelect;})();")
      .replace("/*{{CAPTIONFIT}}*/", () => captionFit);
    h = h.replace(/\{\{([A-Za-z]+)\}\}/g, (m, k) => (k in words ? words[k] : m))
      .replace("/*{{GROUPLABELS}}*/", () => fs.readFileSync(path.join(HERE, "group-labels.mjs"), "utf8").replaceAll("export const", "const"))
      .replace("/*{{CHARTWINDOWS}}*/", () => fs.readFileSync(path.join(HERE, "chart-windows.js"), "utf8"))
      .replace("/*{{REPLAYJS}}*/", () => fs.readFileSync(path.join(HERE, "replay.js"), "utf8"))
      .replace("/*{{SIGTRIISSUES}}*/", () => "const SIG=(()=>{" + fs.readFileSync(path.join(HERE, "sig-triangle.mjs"), "utf8").replaceAll("export function", "function") + "\nreturn { sigEstimate, sigDraw, sigSquare };})();")
      .replace("/*{{ISSUEGROUPSJS}}*/", () => fs.readFileSync(path.join(HERE, "issue-groups-chart.js"), "utf8"))
      .replace("/*{{ISSUECHARTJS}}*/", () => fs.readFileSync(path.join(HERE, "issue-charts.mjs"), "utf8").replaceAll("export function", "function"))
      .replace("/*{{POLLMETA}}*/", () => fs.readFileSync(path.join(HERE, "poll-meta.mjs"), "utf8").replaceAll("export function", "function"))
      .replace("/*{{POLLSTERLABEL}}*/", () => pollsterLabel.toString())
      .replace("/*{{POLLSCOPE}}*/", () => pollScope.toString())
      .replace("{{PASTEVENTS}}", () => steady(past).replace(/</g, "\\u003c"))
      .replace("{{DATA}}", () => steady(PG).replace(/</g, "\\u003c"))
      .replace("/*{{STARS}}*/", () => fs.readFileSync(path.join(HERE, "stars.js"), "utf8").trim());
    const unfilled = h.match(/\{\{[A-Za-z:]+\}\}/);
    if (unfilled) throw new Error("dawn: " + template + " placeholder left unfilled: " + unfilled[0]);
    fs.mkdirSync(path.join(out, dir), { recursive: true });
    const file = path.join(out, dir, "index.html");
    write(file, h);
    return file;
  };
  /* the shifts chart's figures, with its heads and deks written here by rule */
  const shiftSets = shiftsData(mainData).map((set) => ({ ...set, label: GRP_HEADS[set.label] || set.label, pairs: set.pairs.map((p) => {
    const named = { ...p, a: grpName(p.a), b: grpName(p.b) };
    return { ...named, head: shiftHead(named), dek: shiftDek(named, D.election.date), who: [named.a, named.b] };
  }) }));
  const firstShift = shiftSets[0] && shiftSets[0].pairs[0];
  /* the who's-moving panel, from the rankings the federal build writes (data/demographic-loss-rankings.json) */
  const lossFile = path.resolve(HERE, "../../data/demographic-loss-rankings.json");
  const moving = movingMarkup(fs.existsSync(lossFile) ? JSON.parse(fs.readFileSync(lossFile, "utf8")) : null);
  const demographics = sunPage({ asset: "dawn-data.json", dir: "demographics", template: "template-demographics.html",
    fill: { shiftHead: () => (firstShift ? firstShift.head : "No demographic gap has shifted since the election"),
            shiftDek: () => (firstShift ? firstShift.dek : "No pair of groups has changed by more than the models’ uncertainty allows for.") },
    markup: { ...demographicsMarkup(mainData.demographics, D.asOf, JSON.parse(fs.readFileSync(path.resolve(HERE, "../../data/group-pop-shares.json"), "utf8")), mainData.demoIncome, JSON.parse(fs.readFileSync(path.join(assets, "dawn-group-gaps.json"), "utf8"))),
      ...(moving || { moveOptions: () => "", moveSeg: () => "", moveBlocks: () => "", moveAsOf: () => "", moveRecent: () => "", moveSince: () => "" }),
      shiftOptions: () => shiftSets.map((set) => `<optgroup label="${esc(set.label)}">${set.pairs.map((p) => `<option value="${esc(p.id)}">${esc(p.a)} v ${esc(p.b)}</option>`).join("")}</optgroup>`).join(""),
      shiftData: (D0) => steady({ asOf: D0.asOf, election: D0.election, terms: D0.terms, events: D0.events, sets: shiftSets }).replace(/</g, "\\u003c") } });
  /* the contact page (template-contact.html): one sunrise panel with the form on its sky; it prints no data */
  const contact = sunPage({ asset: "dawn-data.json", dir: "contact", template: "template-contact.html", fill: {} });
  /* /feedback/ was the contact page's address until 21 Dec 2026: a stub there sends links on, ?msg= and all */
  if (contact) {
    fs.mkdirSync(path.join(out, "feedback"), { recursive: true });
    fs.writeFileSync(path.join(out, "feedback", "index.html"), ensureGoogleTag(`<!DOCTYPE html>
<html lang="en-AU">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>auspol tracker – contact</title>
<!-- Written by .build/dawn/build.mjs: the contact page was /feedback/ until 21 Dec 2026 -->
<meta name="robots" content="noindex">
<link rel="canonical" href="https://auspoltracker.com/contact/">
<meta http-equiv="refresh" content="0; url=/contact/">
<script>location.replace("/contact/" + location.search + location.hash)</script>
<meta name="theme-color" content="#0a1230">
<style>html{background:#0a1230;color:#f6f4ff;font:16px/1.5 Georgia,serif}body{margin:0;padding:24px}a{color:inherit}</style>
</head>
<body><p>This page is now <a href="/contact/">auspol tracker’s contact page</a>.</p></body>
</html>
`));
  }
  /* the downloads page (template-downloads.html): every dataset as CSV; the poll files are built in the browser from data/*.json when pressed */
  const downloads = sunPage({ asset: "dawn-data.json", dir: "downloads", template: "template-downloads.html", fill: {} });
  /* the AES trends page (template-aes-trends.html): ten lead charts and one that opens any other question; the headings, question list and
     opening figures are written here from data/aes-all/, and the figures behind a chart are read in the browser as it nears the screen */
  const AES = aesTrendsData(root, D), AESM = aesTrendsMarkup(AES);
  const aesTrends = sunPage({ data: () => AES, dir: "aes-trends", template: "template-aes-trends.html",
    fill: { aesFirst: (P) => P.first, aesCount: (P) => P.n },
    markup: { stats: () => AESM.stats, sections: () => AESM.sections, aesLib: () => AESM.lib } });
  const issueHist = side("issues-history.json", "issueshist");
  const issueData = withEarlierTwoWay(mainData.issues, JSON.parse(fs.readFileSync(path.join(assets, "issues-history.json"), "utf8")), D.terms.find((t) => t.current).e);
  const issues = sunPage({ asset: "dawn-data.json", dir: "issues", template: "template-issues.html",
    fill: { issuesHist: () => "/" + issueHist },
    markup: { ...issuesMarkup(mainData.issues), issueData: () => steady(issueHeads(issueData)).replace(/</g, "\\u003c") } });
  const named = (rows) => rows.map(([d, firm, ...r]) => [d, pollsterLabel(firm, d), ...r]);
  /* the same ratings by group: a sidecar the page reads when a population menu first opens. The page itself carries the menu
     and how far the groups' figures reach, which the columns' scale needs before they land */
  const leadL = JSON.parse(fs.readFileSync(path.join(assets, "dawn-leaders.json"), "utf8")), leadG = JSON.parse(fs.readFileSync(path.join(assets, "dawn-leader-groups.json"), "utf8")).groups;
  const leadGroups = "/" + side("dawn-leader-groups.json", "leadgroups", (g) => ({ ...g, groups: g.groups.map((x) => { const name = leaderGroupName(x.group, grpName(x.group)); return { ...x, head: leaderGroupHead(x, name), dek: leaderGroupDek(x, name, leadL.weeks), ...(x.ppm ? { ppm: { ...x.ppm, head: ppmGroupHead(x.ppm, name), dek: ppmGroupDek(x.ppm, leadL.weeks) } } : {}) }; }) }));
  const GROUP_SETS = { age: "Age", generation: "Generation", gender: "Gender", education: "Education", state: "State/territory", location: "Rurality", housing: "Housing", language: "Language", vote: "Party" };
  const leadMenu = (has) => Object.entries(GROUP_SETS).map(([set, label]) => ({ label, groups: leadG.filter((g) => g.set === set && has(g)).map((g) => g.group) })).filter((t) => t.groups.length);
  const leadFit = leadG.flatMap((g) => g.series.flatMap((x) => [...x.v, ...(x.to ? [] : [x.lo.at(-1), x.hi.at(-1)])]));
  const leadFile = sunPage({ asset: "dawn-leaders.json", template: "template-leaders.html", dir: "leadership-ratings",
    extra: (L) => ({ past: named(L.past), ppm: { ...L.ppm, past: named(L.ppm.past) },
      groupMenu: leadMenu(() => true), ppmMenu: leadMenu((g) => g.ppm),
      groupFit: leadFit.length ? [Math.min(...leadFit), Math.max(...leadFit)] : [0, 0] }),
    fill: { leadersHead: (L) => leadersHead(L).head, leadersDek, ppmHead, ppmDek, favHead: (L) => favHead(L).head, favDek },
    markup: { leadGroups: () => leadGroups, viewHeads: (L) => steady({
      ratings: Object.fromEntries(["net", "approval", "disapproval"].map((m) => [m, leadersHead(L, m).head])),
      fav: Object.fromEntries(["net", "favourability", "unfavourability"].map((m) => [m, favHead(L, m).head])),
    }).replace(/</g, "\\u003c"), viewDeks: (L) => steady({
      ratings: { net: leadersDek(L), approval: leadersDek(L, "approval"), disapproval: leadersDek(L, "disapproval") },
      fav: { net: favDek(L), favourability: favDek(L, "favourability"), unfavourability: favDek(L, "unfavourability") },
    }).replace(/</g, "\\u003c") } });
  const moodFile = sunPage({ asset: "dawn-mood.json", template: "template-mood.html", dir: "mood",
    extra: (raw) => {
      const read = name => JSON.parse(fs.readFileSync(path.resolve(HERE, "../../data", name), "utf8"));
      const cohesion = cohesionData(read("social-cohesion.json"), read("sec-social-cohesion.json"), read("scanlon-cohesion.json"));
      const polls = read("polls.json").direction.filter(r => r.pollster === "SEC Newgate");
      const waves = cohesion.sec.map(([date, good, poor]) => {
        const poll = polls.find(r => r.date.startsWith(date));
        return [date, good, poor, poll?.sampleEff || (poll?.sample || 1500) / 1.6];
      });
      const months = cohesionMonths(waves);
      const col = (i) => cohesion.scanlon.map((r) => [r[0], r[i + 1]]);
      const heads = { sec: cohesionHead(months, raw.election.date), secDek: cohesionDek(months),
        index: cohesion.domains.map((d, i) => cohesionIndexHead(d, col(i))),
        indexDek: cohesion.domains.map((d, i) => cohesionIndexDek(d, col(i))) };
      return { cohesion: { ...cohesion, months, heads }, head: moodHead(raw), dek: moodDek(),
        groups: raw.groups.map((g) => { const name = grpName(g.group), alone = moodGroupAlone(g), who = moodGroupWho(g); return { ...g, head: moodGroupHead(g, name), dek: moodGroupDek(g, name, raw.weeks), ...(alone ? { alone } : {}), ...(who ? { who } : {}) }; }),
        groupMenu: Object.entries(GROUP_SETS).map(([set, label]) => ({ label, groups: raw.groups.filter((g) => g.set === set).map((g) => g.group) })).filter((t) => t.groups.length) };
    },
    markup: { questionPanels: moodQuestionPanels },
    fill: { dirHead: moodHead, dirDek: moodDek, trustHead, trustDek, lifeHead, lifeDek,
      cohesionHead: (M) => M.cohesion.heads.sec, cohesionDek: (M) => M.cohesion.heads.secDek } });
  /* the vote switching page (template-switching.html): the switching model's rows, rates and table
     (gen-data §13, dawn-switching.json); its words from copy.mjs's switching rules. The flow
     diagram's totals are set against today's primary estimate */
  const primNow = Object.fromEntries(D.parties.map((k) => [k, D.prim[k].v[D.weeks.length - 1]]));
  const switchFile = !fs.existsSync(path.join(assets, "dawn-switching.json")) ? null : sunPage({
    asset: "dawn-switching.json", dir: "vote-switching", template: "template-switching.html",
    extra: (S) => ({ copy: {
      flowHead: switchGainStory(S).head, onHead: switchOnHead(S), onDek: switchOnDek(S), gainDek: switchGainDek(S),
      onNote: switchOnNote(S), keptNote: switchKeptNote(S),
      gone: Object.fromEntries(["lnp", "alp", "grn"].map((c) => [c, { head: switchGoHead(S, c), dek: switchGoDek(S, c), note: switchGoNote(S, c) }])),
    } }),
    fill: { latestTable: (S) => switchLatest(S, latestPollLine(S)), flowHead: (S) => switchGainStory(S).head, flowDek: switchFlowDek,
      totalsNote: (S) => switchTotalsNote(S, primNow), onHead: switchOnHead, onDek: switchOnDek, keptHead: switchKeptHead, keptDek: switchKeptDek,
      goneHead: (S) => switchGoHead(S, "lnp"), goneDek: (S) => switchGoDek(S, "lnp") } });
  /* the economy page (template-economy.html): the main site's Economic sentiment figures
     (economy-data.mjs), its opening screen written here */
  const dataFile = (name) => JSON.parse(fs.readFileSync(path.resolve(HERE, "../../data", name), "utf8"));
  const EC = economyData(mainData, D, dataFile("population.json"), dataFile("population-history.json"), dataFile("homes-peers.json"), dataFile("house-prices.json"), dataFile("tax-burden.json"), dataFile("public-debt.json"), dataFile("gov-spending.json"), dataFile("nom-outlook.json"), dataFile("bulk-billing.json"), dataFile("spend-functions.json"));
  const ecMarkup = economyMarkup(EC);
  const economyFile = sunPage({ data: () => EC, dir: "economy", template: "template-economy.html",
    markup: { stats: () => ecMarkup.stats, tiles: () => ecMarkup.tiles, tilesReplay: () => replayControl("Replay the term") },
    fill: { tilesHead: (E) => E.tiles.head.own, tilesDek: (E) => E.tiles.dek.own, consumerHead: (E) => E.consumer.head, inflationHead: (E) => E.inflation.head,
      livingHead: (E) => E.living[0].head, livingDek: (E) => E.living[0].dek, bulkBillingHead: (E) => E.bulkBilling.head, jobsHead: (E) => E.jobs.head, businessHead: (E) => E.business.head,
      populationHead: (E) => E.population.head, populationFrom: (E) => String(E.population.avgFrom), pricesHead: (E) => E.prices.head[E.prices.first], pricesDek: (E) => (E.prices.first === "incomes" ? "House prices against incomes, where 100 is the long-run average" : "House prices after inflation, where 100 is 1970"), housingHead: (E) => E.housing.head.person,
      taxHead: (E) => E.tax.head.share, debtHead: (E) => E.debt.head.long, spendHead: (E) => E.spend.head.federal || E.spend.head.long, budgetHead: (E) => E.budget.head } });
  /* preferences as respondents allocated them, against last-election flows and the counts
     (respondent-data.mjs): for the preference flows page */
  const csvFile = (name) => fs.readFileSync(path.resolve(HERE, "../../data", name), "utf8");
  const RS = respondentSeries({ polls: dataFile("polls.json"), lef: dataFile("flow-lef.json"), morganPrimary: csvFile("roymorgan-primary-vote.csv"),
    morganTpp: csvFile("roymorgan-two-party-preferred.csv"), acnielsen: csvFile("acnielsen-polls.csv"), history: dataFile("history-polls-2004-2025.json") });
  /* the preference flows page (template-prefs.html): what voters say they would do with their
     preferences, beside the site's assumptions and the counts (prefs-data.mjs) */
  const PF0 = prefsData(assets, D), PF = PF0 && { ...PF0, finals: finalErrors(RS), flows: overTime(RS),
    onNow: onFlow(JSON.parse(fs.readFileSync(path.resolve(HERE, "../../model2/data/evidence.json"), "utf8")), FLOW.onp,
      JSON.parse(fs.readFileSync(path.resolve(HERE, "../../data/onp-flow-past.json"), "utf8")).readings) };
  if (PF) { PF.onNow.coal = PF.coal; delete PF.coal; }
  const prefsFile = !PF ? null : sunPage({ data: () => PF, dir: "preference-flows", template: "template-prefs.html",
    fill: { newest: (P) => P.newest, driftHead: (P) => P.driftHead, flowsHead: (P) => P.flows.head, flowsDek: (P) => P.flows.dek, onHead: (P) => P.onNow.head, finalsHead: (P) => P.finals.head, finalsDek: (P) => P.finals.dek,
      recordHead: (P) => P.record.head, overHead: (P) => P.contests.find((c) => c.id === P.lead).head,
      coalHead: (P) => P.onNow.coal.head,
      countsHead: (P) => P.contests.find((c) => c.id === P.lead).countsHead } });
  /* the change log (template-changelog.html): data/changelog.json drawn day by day (changelog-data.mjs),
     each entry's first line cut the way the main site's menu cuts it */
  const logPath = path.resolve(HERE, "../../data/changelog.json");
  const CL = changelogData(fs.existsSync(logPath) ? JSON.parse(fs.readFileSync(logPath, "utf8")) : null,
    siteEngine(assets).AP.changelogGist);
  const changelogFile = sunPage({ data: () => ({ asOf: D.asOf }), dir: "changelog", template: "template-changelog.html",
    markup: { filters: () => CL.filters, log: () => CL.markup }, fill: { lede: () => CL.lede } });
  const cyclesFile = sunPage({ asset: "dawn-cycles.json", template: "template-cycles.html", dir: "past-cycles",
    fill: { chapeau: cycleChapeau, primaryHead: (C) => cycleHead(C, "primary"), primaryDek: (C) => cycleDek(C, "primary"),
            tppHead: (C) => cycleHead(C, "tpp"), tppDek: (C) => cycleDek(C, "tpp"), netHead: (C) => cycleHead(C, "net"), netDek: (C) => cycleDek(C, "net"),
            ppmHead: (C) => cycleHead(C, "ppmm"), ppmDek: (C) => cycleDek(C, "ppmm"), opprHead: (C) => cycleHead(C, "oppr"), opprDek: (C) => cycleDek(C, "oppr"),
            oppnetHead: (C) => cycleHead(C, "oppnet"), oppnetDek: (C) => cycleDek(C, "oppnet") },
    markup: { cyStats: cycleStatsHtml },
    /* which terms each chart opens with brought out */
    extra: (C) => ({ lit: Object.fromEntries(["primary", "tpp", "net", "ppmm", "oppr", "oppnet"].map((k) => [k, cycleLit(C, k)])),
      /* the primary charts' two readings: each one's head, dek and terms brought out */
      views: Object.fromEntries(SHARE_KEYS.map((k) => [k, Object.fromEntries(["share", "points"].map((m) => [m, { head: cycleHead(C, k, m), dek: cycleDek(C, k, m), lit: cycleLit(C, k, m) }]))])) }) });
  /* the electoral map page: the main map's own 2025 results and boundaries (emap-data.mjs) */
  let emapFile = null;
  const mapRoot = path.resolve(HERE, "..", "..");
  if (fs.existsSync(path.join(mapRoot, "map", "data", "core-2025.json"))) {
    const EM = emapData(mapRoot);
    /* the map panel's heading for each election in its menu */
    const heads = Object.fromEntries(EM.history.map((h) => [h.y, emapHead({ history: [h] })]));
    for (const [key, frame] of Object.entries(EM.frames || {})) heads[key] = emapHead({ history: [frame.assembly] });
    heads.now = emapHead({ history: [EM.today] }).replace(/ won a majority/, " holds a majority").replace(/^No party won a majority in the House$/, "No party holds a majority in the House");
    EM.heads = heads;
    EM.lastYear = EM.history.at(-1).y;
    /* the full map's script and styles, by content, so a cached copy never outlives a change */
    const asset = (f) => "/map/" + f + "?v=" + crypto.createHash("sha256").update(fs.readFileSync(path.join(mapRoot, "map", f))).digest("hex").slice(0, 8);
    const words = { MAPCSS: asset("map.css"), MAPJS: asset("map.js"), LASTY: EM.lastYear, FONT: "/assets/fonts/" + font, chapeau: esc(emapChapeau(EM)), senateChapeau: esc(emapSenateChapeau(EM)), mapHead: esc(heads[EM.lastYear]) };
    let h = fs.readFileSync(path.join(HERE, "template-emap.html"), "utf8")
      .replace(/\/\*\{\{SHARED:([a-z]+)\}\}\*\//g, (m, k) => sharedBlock(base, k))
      .replace("/*{{FILTERSCSS}}*/", () => filterStyle)
      .replace("/*{{FILTERSJS}}*/", () => "const filterSelect=(()=>{" + filterScript + "return filterSelect;})();")
      .replace("/*{{CAPTIONFIT}}*/", () => captionFit);
    h = h.replace(/\{\{([A-Za-z]+)\}\}/g, (m, k) => (k in words ? words[k] : m))
      .replace("{{PASTEVENTS}}", () => "[]")
      /* (what the page's own script reads: the seats and the state elections are the map's own data, which the engine loads) */
      .replace("{{DATA}}", () => { const { history, today, senate, heads } = EM; return steady({ history, today, senate, heads }).replace(/</g, "\\u003c"); })
      .replace("/*{{STARS}}*/", () => fs.readFileSync(path.join(HERE, "stars.js"), "utf8").trim());
    const unfilled = h.match(/\{\{[A-Za-z:]+\}\}/);
    if (unfilled) throw new Error("dawn: template-emap.html placeholder left unfilled: " + unfilled[0]);
    /* (the notes on its styles stay in the template: they are a tenth of them) */
    h = h.replace(/<style>[\s\S]*?<\/style>/g, (s) => s.replace(/\/\*[\s\S]*?\*\//g, ""));
    fs.mkdirSync(path.join(out, "electoral-map"), { recursive: true });
    emapFile = path.join(out, "electoral-map", "index.html");
    write(emapFile, h);
  }
  /* the decidedness page: the main site's Decidedness figures (decided-data.mjs); a dot opens its
     poll where the polls page has a row for it */
  let decidedFile = null;
  if (fs.existsSync(path.join(assets, "9f09dca2-bd46-49a8-8ae1-51847608cf92.js"))) {
    const rows = pollsPath && fs.existsSync(pollsPath) ? new Set(JSON.parse(fs.readFileSync(pollsPath, "utf8")).polls.map((p) => p.k)) : new Set();
    const DC = decidedData(assets, { keys: rows, key: (h, released) => h.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "-" + released });
    DC.terms = (JSON.parse(fs.readFileSync(path.join(assets, "dawn-data.json"), "utf8")).terms);
    DC.events = D.events;
    const words = { FONT: "/assets/fonts/" + font, asOf: esc(fdate(DC.asOf)), latestPoll: esc(latestPollLine(DC)),
      undecidedHead: esc(DC.story.head), undecidedDek: esc(DC.story.dek), softHead: "Voters who named a party but might change their mind", softDek: "% of those who named a party calling their vote soft, as two pollsters ask it",
      partyHead: esc(DC.party ? DC.party.head : ""), partyDek: esc(DC.party ? DC.party.dek : ""), partyNote: esc(DC.party ? DC.party.note : ""),
      ageHead: esc(DC.age ? DC.age.head : ""), ageDek: esc(DC.age ? DC.age.dek : ""), ageNote: esc(DC.age ? DC.age.note : "") };
    let h = fs.readFileSync(path.join(HERE, "template-decided.html"), "utf8")
      .replace(/\/\*\{\{SHARED:([a-z]+)\}\}\*\//g, (m, k) => sharedBlock(base, k)).replace("/*{{FILTERSCSS}}*/", "");
    h = h.replace(/\{\{([A-Za-z]+)\}\}/g, (m, k) => (k in words ? words[k] : m))
      .replace("/*{{CHARTWINDOWS}}*/", () => fs.readFileSync(path.join(HERE, "chart-windows.js"), "utf8"))
      .replace("/*{{POLLMETA}}*/", () => fs.readFileSync(path.join(HERE, "poll-meta.mjs"), "utf8").replaceAll("export function", "function"))
      .replace("{{PASTEVENTS}}", () => steady(past).replace(/</g, "\\u003c"))
      .replace("{{DATA}}", () => steady(DC).replace(/</g, "\\u003c"))
      .replace("/*{{STARS}}*/", () => fs.readFileSync(path.join(HERE, "stars.js"), "utf8").trim())
      .replace("/*{{CAPTIONFIT}}*/", () => captionFit);
    const unfilled = h.match(/\{\{[A-Za-z:]+\}\}/);
    if (unfilled) throw new Error("dawn: template-decided.html placeholder left unfilled: " + unfilled[0]);
    fs.mkdirSync(path.join(out, "decidedness"), { recursive: true });
    decidedFile = path.join(out, "decidedness", "index.html");
    write(decidedFile, h);
  }
  /* the poll disagreement page: the main site's own figures, its engine run here (disagree-data.mjs) */
  let disagreeFile = null;
  if (fs.existsSync(path.join(assets, "9f09dca2-bd46-49a8-8ae1-51847608cf92.js"))) {
    const PD = disagreeData(assets);
    const tmpl = fs.readFileSync(path.join(HERE, "template-disagree.html"), "utf8");
    const words = { FONT: "/assets/fonts/" + font, chapeau: esc(splitChapeau(PD)), splitHead: esc(splitHead(PD)), splitDek: esc(splitDek(PD)), spreadHead: esc(spreadHead(PD)), spreadDek: esc(spreadDek(PD)),
                    leansHead: esc(PD.leans["tpp-lnp-imp"].head), leansDek: esc(PD.leans["tpp-lnp-imp"].dek) };
    let h = tmpl.replace(/\/\*\{\{SHARED:([a-z]+)\}\}\*\//g, (m, k) => sharedBlock(base, k)).replace("/*{{FILTERSCSS}}*/", "");
    h = h.replace(/\{\{([A-Za-z]+)\}\}/g, (m, k) => (k in words ? words[k] : m))
      .replace("{{PASTEVENTS}}", () => steady(past).replace(/</g, "\\u003c"))
      .replace("{{DATA}}", () => steady(PD).replace(/</g, "\\u003c"))
      .replace("/*{{STARS}}*/", () => fs.readFileSync(path.join(HERE, "stars.js"), "utf8").trim())
      .replace("/*{{CAPTIONFIT}}*/", () => captionFit);
    const unfilled = h.match(/\{\{[A-Za-z:]+\}\}/);
    if (unfilled) throw new Error("dawn: template-disagree.html placeholder left unfilled: " + unfilled[0]);
    fs.mkdirSync(path.join(out, "poll-disagreement"), { recursive: true });
    disagreeFile = path.join(out, "poll-disagreement", "index.html");
    write(disagreeFile, h);
  }
  /* the polls vs results page (results-data.mjs): the main site's How the final polls have done */
  const PV = mainData.accuracy ? resultsData(mainData, JSON.parse(fs.readFileSync(path.resolve(HERE, "../../data/polls.json"), "utf8")), JSON.parse(fs.readFileSync(path.resolve(HERE, "../../data/final-poll-sizes.json"), "utf8")), JSON.parse(fs.readFileSync(path.resolve(HERE, "../../data/final-poll-bases.json"), "utf8")), JSON.parse(fs.readFileSync(path.resolve(HERE, "../../data/final-poll-links.json"), "utf8")), JSON.parse(fs.readFileSync(path.resolve(HERE, "../../data/final-poll-methods.json"), "utf8")), JSON.parse(fs.readFileSync(path.resolve(HERE, "../../data/state-final-elections.json"), "utf8")), JSON.parse(fs.readFileSync(path.resolve(HERE, "../../data/vic-polls.json"), "utf8"))) : null;
  const resultsFile = !PV ? null : sunPage({ data: () => PV, dir: "polls-vs-results", template: "template-results.html",
    fill: { lede: (P) => resultsMarkup(P).lede, chapeau: (P) => resultsMarkup(P).chapeau, tally: (P) => resultsMarkup(P).tally,
      recordHead: (P) => P.heads.pub.elections.head, recordDek: (P) => P.heads.pub.elections.dek,
      pollsterHead: (P) => P.heads.pub.pollsters.current.head, pollsterDek: (P) => P.heads.pub.pollsters.current.dek,
      primaryDek: (P) => P.primaries[0].dek, errorDek: (P) => P.primaries[0].errDek,
      lastYear: (P) => P.readings.pub.cycles[0].year },
    markup: { stats: (P) => resultsMarkup(P).stats, primaryHead: (P) => P.primaries[0].headHtml, errorHead: (P) => P.primaries[0].errHeadHtml,
      caveat: () => CAVEAT.map((t) => "<p>" + esc(t) + "</p>").join(""), yearOptions: (P) => P.primaries.map((c) => `<option value="${c.year}">${c.year}</option>`).join("") } });
  /* the host's 404: one sunrise, with no content-page URL, index entry or legacy chrome */
  const notFoundFile = path.join(out, "404.html");
  let notFound = withBounce(fillMenu(fs.readFileSync(path.join(HERE, "template-404.html"), "utf8")))
    .replace("<!-- THEME_SCRIPT -->", () => themeHeadScript)
    .replace("/*{{SHARED:css}}*/", () => sharedBlock(base, "css"))
    .replace("/*{{SHARED:logo}}*/", () => sharedBlock(base, "logo"))
    .replace("/*{{FILTERSCSS}}*/", () => filterStyle)
    .replace("/*{{THEME_STYLE}}*/", () => themeStyle)
    .replace("/*{{MENU_SCRIPTS}}*/", () => `<script>const clearPageNumber=(()=>{${menuShortcuts}
return menuPageShortcuts(document.getElementById("menu"));})();
</script>
<script>
(()=>{${themeSwitch}
menuThemeSwitch(document.getElementById("menu"));
(${menuSky})(document.getElementById("menu"));})();
</script>`)
    .replace("/*{{SHARED:sky}}*/", () => sharedBlock(base, "sky"))
    .replace("/*{{SHARED:nav}}*/", () => sharedBlock(base, "nav"))
    .replace("/*{{STARS}}*/", () => fs.readFileSync(path.join(HERE, "stars.js"), "utf8").trim())
    .replace(/\{\{FONT\}\}/g, "/assets/fonts/" + font)
    .replace("{{SCANS}}", SCANS);
  const left404 = notFound.match(/\{\{[A-Za-z]+\}\}/);
  if (left404) throw new Error("dawn: template-404.html placeholder left unfilled: " + left404[0]);
  write(notFoundFile, notFound, ensureGoogleTag(notFound));
  /* the public opinion page (po-data.mjs): the site's own catalogue component, styles and sidecar under
     a sunrise of its findings. Its script and data are sidecars of this page's own, hashed */
  let opinionFile = null;
  const oneOffsPath = path.join(assets, "oneoffs-source.json");
  if (fs.existsSync(oneOffsPath)) {
    const newtracker = path.join(HERE, "..", "newtracker");
    const src = JSON.parse(fs.readFileSync(oneOffsPath, "utf8"));
    const hashed = (stem, ext, body) => {
      const buf = Buffer.from(body), name = `${stem}.${hash8(buf)}.${ext}`;
      if (!fs.existsSync(path.join(out, name)) || !fs.readFileSync(path.join(out, name)).equals(buf)) write(path.join(out, name), buf);
      for (const f of fs.readdirSync(out))
        if (new RegExp(`^${stem}\\.[0-9a-f]{8}\\.${ext}$`).test(f) && f !== name && !keep(f)) fs.unlinkSync(path.join(out, f));
      return name;
    };
    const poJson = hashed("po", "json", fs.readFileSync(oneOffsPath, "utf8"));
    const poApp = hashed("po-app", "js", pubopApp(path.join(newtracker, "vendor")));
    const rows = fs.existsSync(pollsPath) ? JSON.parse(fs.readFileSync(pollsPath, "utf8")).polls.map((p) => p.k) : [];
    const linked = new Set(src.topics.flatMap((t) => t.blocks.flatMap((b) => (b.panels || []).flatMap((p) => p.points.filter((q) => q.rk)
      .map((q) => rowKey(q.rk))))));
    const immigration = src.topics.find(t=>t.id==="immigration")?.blocks.find(b=>b.id==="immigration-less");
    const trump = src.topics.find(t=>t.id==="trump-us")?.blocks.find(b=>b.id==="trump");
    const PO = { immigration: immigration ? immigrationModel(immigration) : null, trump: trump ? trumpModel(trump) : null, asOf: D.asOf, terms: D.terms, slides: heroSlides(src), rows: rows.filter((k) => linked.has(k)) };
    const words = { FONT: "/assets/fonts/" + font, lede: esc(opinionLede(src, newestPublished(src))), POJSON: poJson, POAPP: poApp };
    let h = fs.readFileSync(path.join(HERE, "template-public-opinion.html"), "utf8")
      .replace(/\/\*\{\{SHARED:([a-z]+)\}\}\*\//g, (m, k) => sharedBlock(base, k)).replace("/*{{FILTERSCSS}}*/", "")
      .replace("/*{{PUBOPCSS}}*/", () => pubopCss(readShared("public-opinion.css")));
    h = h.replace(/\{\{([A-Za-z]+)\}\}/g, (m, k) => (k in words ? words[k] : m))
      .replace("{{DATA}}", () => steady(PO).replace(/</g, "\\u003c"))
      .replace("/*{{STARS}}*/", () => fs.readFileSync(path.join(HERE, "stars.js"), "utf8").trim())
      .replace("/*{{CAPTIONFIT}}*/", () => captionFit);
    const unfilled = h.match(/\{\{[A-Za-z:]+\}\}/);
    if (unfilled) throw new Error("dawn: template-public-opinion.html placeholder left unfilled: " + unfilled[0]);
    fs.mkdirSync(path.join(out, "public-opinion"), { recursive: true });
    opinionFile = path.join(out, "public-opinion", "index.html");
    write(opinionFile, h);
  }
  return { results: resultsFile, changelog: changelogFile, prefs: prefsFile, economy: economyFile, switching: switchFile, contact, downloads, aesTrends, issues, issuesHist: issueHist, demographics, opinion: opinionFile, emap: emapFile, decided: decidedFile, disagree: disagreeFile, cycles: cyclesFile, leaders: leadFile, mood: moodFile, polls: pollsFile, next: nextFile, notFound: notFoundFile, file: path.join(out, "index.html"), bytes: Buffer.byteLength(html), hist: histName, groups: groupsName, ghist: ghUrl, weeks: D.weeks.length };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  /* the shared build's guard (its sweepKeep): never delete a sidecar the committed pages still name */
  let named = null;
  try { named = referencedAssets("HEAD", path.resolve(HERE, "..", "..")); } catch { /* no git: keep every sidecar */ }
  const r = buildDawn({ keep: (rel) => named === null || named.has(rel) });
  console.log(`built index.html · ${(r.bytes / 1024).toFixed(0)} KB · ${r.weeks} weeks · ${r.hist}`);
  const { stopOnLedgerFaults } = await import("../ledger-faults.mjs");   // the same last check as the full build's
  stopOnLedgerFaults();
}
