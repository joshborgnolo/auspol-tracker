/* ledger-faults.mjs – what may never be wrong with an opened poll's notes, links and dates (Josh, 2 January 2027: "no
   future regression on this front"). Both builds end by asking ledgerFaults() about every row they have just written and
   stop if it finds one, so an updater's poll with a fault is never committed; test-poll-ledger.mjs asks the same, and
   plants each fault to see it caught. Each fault says what to do about it. Rules: .build/docs/polls.md. */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { pollHeading } from "./dawn/poll-heading.mjs";
import { ledgerRows } from "./ledger-rows.mjs";
import { FRESH_DAYS, clientLinks, linkKey } from "./shared/ledger-links.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8"), json = (f) => JSON.parse(read(f));
const day = (d) => Date.parse(String(d).slice(0, 10)) / 864e5;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/* the researchers' words, which a reader never sees: in a note, or anywhere in an opened poll */
const OURS = /canonical|unresolved|receipt|sha-?256|ledger|provenance|adjudicat|harmonis|vote60_72|not located|retained?\b|\bwaves?\b|\bOCR\b|\bTPP\b|\bVI\b|Evidence:|recorded fieldwork|cohort|aren’t stored|https?:|\.pdf|\b[0-9a-f]{12,}\b|’s\s*’|\bthis row\b|deterministic|\braw\b|\bbattery\b|sidecar|backfill|extractor|\bparsed\b|super-poll|\bundefined\b|\bNaN\b|\[object /i;
const IN_NOTES = /\bmirror|harmonis|stored\b|NewsBank|\.\.(?!\.)|\bn\s*=|  /i;
/* where a figure came from belongs under "Sources and fieldwork" */
const SOURCE = /newspaper report|transcription|interviewed (on|over|in)|fieldwork|figures are from (a|the|roy|later)|by telephone/i;
/* dated to the middle of a month because their reports name no day, so a report can come out first */
const MONTH_ONLY = new Set(["1946|Morgan|1947-11-15", "1969|ANOP|1972-09-15", "1990|leader|AGB McNair|1992-12-15", "1993|leader|Morgan Gallup|1993-04-15"]);
/* releases that are the first to print polls months apart: Essential kept its voting figures of June 2020 to October 2021
   for a page a quarter, and an Ipsos file holds a quarter's or a year's monthly reports */
const TOGETHER = /essentialvision\.com\.au\/federal-voting-intention-13[2-6]$|ipsos\.com\/.*issues.*monitor/i;

const isPast = (p) => /^\d{4}\|/.test(p.k), idOf = (p) => p.k.replace(/\|\d+$/, "");
const kindOf = (p) => p.conf ? "confidence" : /^\d{4}\|(issues|dem|confidence|direction|leader)\|/.exec(p.k)?.[1] || (/^quarterly\|/.test(p.k) ? "quarterly" : "vote");
const isStudy = (p) => p.h === "AES" || /Election Study|\|aes\|/i.test(p.k);
/* the labels of a page that reports the poll, not of one that says who paid for it or how it was done */
const REPORTS = /^(Original|Also published|Also reported|Same edition|Later report|Summary|Also from the pollster|Pollster’s own figures)\b/;

export const ledgerInputs = () => ({ ...ledgerRows(), cycles: json("data/polls.json").cyclePolls, notes: json("data/poll-notes.json").notes, shared: json("data/poll-shared-pages.json").pages });

/* how many polls each page is a report of, for pages on three or more: past terms, where a page is filed by hand */
export function sharedPages({ rows, linksOf }) {
  const on = new Map();
  for (const p of rows) if (isPast(p) && ["vote", "leader", "direction", "dem"].includes(kindOf(p))) for (const l of linksOf(p)) if (REPORTS.test(l.t)) on.set(linkKey(l.href), (on.get(linkKey(l.href)) || new Set()).add(p.d));
  return Object.fromEntries([...on].filter(([, d]) => d.size > 2).map(([k, d]) => [k, d.size]).sort(([a], [b]) => (a < b ? -1 : 1)));
}

export function ledgerFaults(inputs = ledgerInputs()) {
  const { rows, linksOf, cycles, notes, shared } = inputs, faults = [], fault = (at, says) => faults.push(`${at}: ${says}`);

  /* 1. a reader's words, each in its place */
  const words = (at, text) => {
    if (!text) return;
    const ours = OURS.exec(text) || IN_NOTES.exec(text);
    if (ours) fault(at, `a note has our own working words ("${ours[0].trim()}"). Write it for a reader in data/poll-notes.json: "${text}"`);
    if (!/[.!?”]$/.test(text)) fault(at, `a note is an unfinished sentence: "${text}"`);
  };
  for (const [id, n] of Object.entries(notes)) { words(id, n.figures); words(id, n.source); if (!n.figures && !n.source) fault(id, "its entry in data/poll-notes.json says nothing"); }
  for (const p of rows) {
    words(p.k, p.historyNote); words(p.k, p.sourceNote);
    if (p.historyNote && SOURCE.test(p.historyNote.replace(/re-interviewed by telephone on 9 and 10 December/, ""))) fault(p.k, `a note on sources sits beside the figures. Move it to "source" in data/poll-notes.json: "${p.historyNote}"`);
  }

  /* 2. published after the fieldwork and while it was news. A leader rating can be dated to the day after it went online.
     This term's late ones are a pollster's pooled or held-back release, dated by the updater from the release itself */
  for (const p of rows) {
    if (!p.pub || p.conf) continue;
    const kind = kindOf(p), gap = day(p.pub) - day(p.d);
    if (gap < -1 && !MONTH_ONLY.has(idOf(p)) && p.pub.length > 7) fault(p.k, `published ${p.pub.slice(0, 10)}, before its fieldwork ended: one of the dates is wrong`);
    if (gap > FRESH_DAYS + 31 && isPast(p) && !isStudy(p) && kind !== "confidence") fault(p.k, `published ${p.pub.slice(0, 10)}, too long after its fieldwork: that is a later table's day`);
  }

  /* 3. filed once, under the election that closed its term */
  const elections = Object.keys(cycles).filter((k) => /^\d{4}$/.test(k)).sort(), held = (k) => cycles[k].filter((p) => p.firm === "Election").map((p) => p.date).sort().at(-1);
  for (const [i, k] of elections.entries()) if (i) for (const p of cycles[k]) if (p.firm !== "Election" && p.date < held(elections[i - 1])) fault(`${p.firm} ${p.date}`, `filed in the term after the election of ${held(elections[i - 1])}, which it was taken before. Keep it in the earlier term of cyclePolls alone`);
  const last = held(elections.at(-1)), at = new Map();
  for (const p of rows) {
    const kind = kindOf(p);
    if (!["vote", "leader"].includes(kind)) continue;
    if (!isPast(p) && p.d < last) fault(p.k, `taken before the election of ${last}, so it isn't one of this term's polls`);
    const poll = `${kind} ${p.h} ${p.d}`;
    at.set(poll, [...(at.get(poll) || []), p.k]);
  }
  for (const [, ks] of at) if (ks.length > 1 && (/^vote /.test(kindOf({ k: ks[0] }) + " ") || new Set(ks.map((k) => k.split("|")[0])).size > 1)) fault(ks.join(" and "), "one poll is listed twice");

  /* 4. one original at most, first; every report says what it is; no page is the report of a poll it can't print */
  const printed = new Map();
  for (const p of rows) {
    const out = linksOf(p), i = out.findIndex((l) => l.original);
    if (out.filter((l) => l.original && !l.copy).length > 1) fault(p.k, "two links are called the original");
    if (i > 0) fault(p.k, "the original isn't the first link");
    if (i === 0) {
      if (/^Original: Roy Morgan’s/.test(out[0].t) && !/Morgan|Gallup/.test(p.h)) fault(p.k, "Roy Morgan's page stands as the original of another firm's poll");
      const page = linkKey(out[0].href), had = printed.get(page) || printed.set(page, []).get(page);
      had.push(p);
    }
    for (const l of out) {
      if (l.pending) continue;
      const m = isPast(p) && /^(Original|Also published|Also reported|Same edition|Later report)[^:]*: .*?, (\d+) ([A-Z][a-z]+) (\d{4})/.exec(l.t);
      if (m && Date.UTC(m[4], MONTHS.indexOf(m[3]), m[2]) / 864e5 < day(p.d) - 1 && !MONTH_ONLY.has(idOf(p))) fault(p.k, `"${l.t}" was printed before the poll was taken, so it can't report it: ${l.href}`);
    }
    /* who a poll was for is linked in the sentence that says it, never listed among its reports */
    const { listed, who } = clientLinks(out);
    if (listed.some((l) => /^Who commissioned/.test(l.t))) fault(p.k, "who commissioned it is listed as a report");
    if (who.by) {
      const said = [...pollHeading(p, who).matchAll(/<a href="[^"]+"[^>]*title="Who commissioned it[^>]*>([^<]+)<\/a>/g)];
      if (!said.some(([, w]) => /(published|commissioned) /.test(w))) fault(p.k, `the link on who commissioned it is missing from the sentence, or is a bare name: ${pollHeading(p, who)}`);
    }
  }
  for (const [page, ps] of printed) {
    const end = ps.map((p) => p.d).sort().at(-1), first = ps.filter((p) => isPast(p) && !isStudy(p) && !/\((pooled|quarterly)\)$/.test(p.h) && day(end) - day(p.d) > FRESH_DAYS + 31);
    if (first.length && !TOGETHER.test(page)) fault(first.map((p) => p.k).join(", "), `the page called the original also prints a poll that ended on ${end}, so it came out long after this one. Add its day to LINK_NOT_BEFORE in shared/ledger-links.mjs: ${page}`);
  }

  /* 5. one article once stood on 18 polls it doesn't print. A page that reports three past polls or more has been opened
     and read, and its count filed */
  for (const [page, n] of Object.entries(sharedPages(inputs))) if (n > (shared[page] || 2)) fault(page, `linked as a report of ${n} polls, and ${shared[page] ? shared[page] + " were checked" : "never checked"}. Open it, unlink it from any it doesn't print, then set its count in data/poll-shared-pages.json`);
  return faults;
}

/* ---- every word an opened poll shows, drawn by the page's own code without a browser ---- */
export function openedPolls(which = () => true) {
  const page = read("polls/index.html"), data = /<script id="polls-data" type="application\/json">([\s\S]*?)<\/script>/.exec(page)[1],
    code = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).sort((a, b) => b.length - a.length)[0];
  /* stands in for the document: anything asked of it answers, and does nothing */
  const nothing = new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => "" : k === Symbol.iterator ? function* () {} : k === "length" ? 0 : k === "textContent" || k === "value" ? "" : k === "matches" ? false : nothing, set: () => true, apply: () => nothing, construct: () => nothing, has: () => true });
  const element = (id) => (/polls-data$/.test(id) ? { textContent: data } : nothing), idle = () => {}, store = { getItem: () => null, setItem: idle, removeItem: idle };
  const box = { document: new Proxy({}, { get: (t, k) => (k === "getElementById" || k === "querySelector" ? element : nothing[k]) }), window: nothing, location: { search: "", hash: "", pathname: "/polls/", href: "https://auspoltracker.com/polls/" }, history: nothing, navigator: nothing,
    localStorage: store, sessionStorage: store, matchMedia: () => ({ matches: false, addEventListener: idle }), addEventListener: idle, requestAnimationFrame: idle, setTimeout: idle, clearTimeout: idle, setInterval: idle, getComputedStyle: () => nothing,
    IntersectionObserver: nothing, ResizeObserver: nothing, MutationObserver: nothing, fetch: () => new Promise(idle), URL, URLSearchParams, console, innerWidth: 1200, innerHeight: 800, scrollTo: idle, performance: { now: () => 0 }, CSS: { supports: () => false, escape: (x) => x } };
  const D = JSON.parse(data), terms = Object.assign({}, ...[...new Set(Object.values(D.cycleSources))].map((f) => json(f.slice(1))));
  box.globalThis = box;
  vm.runInNewContext(`${code}\n;globalThis.opened={detail,past:mapHistory(${JSON.stringify(terms)},"all")};`, box);
  const lines = (html) => html.replace(/<(\/?)(p|div|h[1-6]|li|tr|td|th|span|summary|details|table)\b[^>]*>/g, "\n").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, "\"").replace(/&#39;/g, "'").split("\n").map((l) => l.trim()).filter(Boolean);
  return [...D.polls, ...D.conf, ...box.opened.past].filter(which).map((p) => ({ k: p.k, lines: lines(box.opened.detail(p)) }));
}
export function wordFaults(opened) {
  return opened.flatMap(({ k, lines }) => lines.map((l) => [OURS.exec(l), l]).filter(([m]) => m).map(([m, l]) => `${k}: an opened poll shows our own working words ("${m[0]}"): "${l.slice(0, 200)}"`));
}

/* the last step of a build. Every row's facts take a second; the words, this term's polls alone (test-poll-ledger.mjs
   draws the rest) */
export function stopOnLedgerFaults() {
  const faults = [...ledgerFaults(), ...wordFaults(openedPolls((p) => !isPast(p)))];
  if (!faults.length) return;
  console.error(`\npolls table – ${faults.length} problem(s), build stopped. Don't commit what it wrote:`);
  for (const f of faults.slice(0, 20)) console.error("  " + f);
  if (faults.length > 20) console.error(`  and ${faults.length - 20} more`);
  process.exit(1);
}
