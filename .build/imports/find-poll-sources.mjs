#!/usr/bin/env node
/* 25 December 2026: sources for the polls the ledger showed with none, or with only a page saying who paid for them.
   Reads what the repo already holds (Nielsen's yearly tables, Roy Morgan's tables of past results, the newspaper
   pages behind the leader ratings, Daniel Hirst's database) and files a page for a poll only where that page prints
   the poll: same pollster, same dates, same figures. Pages read by eye are in find-poll-sources-read.json beside it.
   Writes data/poll-source-links.json, which past-terms.mjs and poll-rows.mjs join to the polls.
     node .build/imports/find-poll-sources.mjs           what it would file, and what is left
     node .build/imports/find-poll-sources.mjs --apply   write it */
import fs from "node:fs";
import { parseCsv } from "../build-trove-leadership.mjs";
import { pollAnchor } from "../aeforecasts-anchor.mjs";
import { isSource, ledgerRows } from "../ledger-rows.mjs";

const csv = (f) => { const [h, ...rows] = parseCsv(fs.readFileSync(f, "utf8").replace(/^\ufeff/, "")); return rows.map((r) => Object.fromEntries(h.map((k, i) => [k.trim(), (r[i] ?? "").trim()]))); };
const json = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const num = (s) => (s == null || s === "" || s === "#N/A" || Number.isNaN(+s) ? null : +s);
const days = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5;
const same = (a, b, tol = 0.051) => a != null && b != null && Math.abs(a - b) <= tol;

/* ---- the polls that need one: as the polls page draws them, with this script's own earlier links left out (a poll's
   votes and its leader ratings share their links there, up to four days apart) ---- */
const STORE = "data/poll-source-links.json", mine = [], prior = fs.existsSync(STORE) ? json(STORE).sources : [];
for (const s of prior) for (const id of Object.keys(s.polls)) { const [term, , firm, date] = id.split("|"); mine.push({ of: `${term}|${firm}|${s.url}`, date }); }
const isMine = (id, href) => { const [term, , firm, date] = id.split("|"), of = `${term}|${firm}|${href.split("#")[0]}`; return mine.some((x) => x.of === of && days(x.date, date) <= 4); };
const { rows, linksOf } = ledgerRows(), wants = [], liveIds = new Set();
for (const p of rows) {
  const m = /^(\d{4})\|(?:(leader|dem|issues|confidence|direction)\|)?/.exec(p.k), kind = m?.[2] || "vote";
  const id = m ? `${m[1]}|${kind}|${p.h}|${p.d}` : `now|${p.ap && !p.p ? "leader" : "vote"}|${p.h}|${p.d}`;
  liveIds.add(id);
  if (kind === "confidence" || linksOf(p).some((l) => isSource(l) && !isMine(id, l.href))) continue;
  if (!m) { // this term's: Morning Consult's are leader ratings alone
    wants.push({ id, kind: p.ap && !p.p ? "leader" : "vote", firm: p.h, date: p.d, r: { ...(p.p || {}), pmNet: p.ap?.nets?.alb } });
    continue;
  }
  const best = Object.assign({}, ...(p.ppms || []).map((x) => x.s || {}));
  wants.push({ id, kind, firm: p.h, date: p.d,
    r: kind === "vote" ? { ...p.p, dateStart: p.start } : { pmNet: p.ap?.pm?.net ?? null, oppNet: p.ap?.opp?.net ?? null, pmPpm: best.PM ?? null, oppPpm: best.Opposition ?? null } });
}
const seen = new Set();
for (const w of wants) { if (seen.has(w.id)) console.log("two polls of one name:", w.id); seen.add(w.id); }

/* ---- the pages ---- */
const pages = new Map(), found = new Map(), wantedIds = new Set(wants.map((w) => w.id));
/* Replacement refreshes rows that need a source; a row that already has another
   source keeps its supplementary links instead of losing them on this rewrite. */
for (const s of prior) for (const [id, prints] of Object.entries(s.polls)) if (liveIds.has(id) && !wantedIds.has(id)) {
  if (!pages.has(s.url)) pages.set(s.url, { ...s, polls: {} });
  pages.get(s.url).polls[id] = prints;
}
const file = (w, page, prints, at) => {
  if (found.has(w.id)) return;
  if (!pages.has(page.url)) pages.set(page.url, { ...page, polls: {} });
  pages.get(page.url).polls[w.id] = { ...prints, ...(at ? { at } : {}) };
  found.set(w.id, page.url);
};
const net = (a, d) => (num(a) == null || num(d) == null ? null : Math.round((num(a) - num(d)) * 10) / 10);
const mismatches = [];

/* 1. pages read by eye */
const READ = fs.existsSync(".build/imports/find-poll-sources-read.json") ? json(".build/imports/find-poll-sources-read.json") : [];
for (const { polls, ...page } of READ) for (const [id, prints] of Object.entries(polls)) {
  const w = wants.find((x) => x.id === id);
  if (w) file(w, page, prints); else console.log("read, but the poll has a source or isn't there:", id);
}

/* 2. Nielsen's own yearly tables */
const nielsen = csv("data/acnielsen-polls.csv");
for (const w of wants.filter((x) => x.firm === "ACNielsen")) {
  const row = nielsen.find((x) => x.date === w.date && x.election !== "1");
  if (!row) continue;
  const page = { url: `https://auspoltracker.com/data/acnielsen/ACNielsenPoll${w.date.slice(0, 4)}.pdf`, publisher: "ACNielsen", read: "Nielsen's yearly table of its polls, transcribed in data/acnielsen-polls.csv; matched on the last day of fieldwork" };
  if (w.kind === "vote") {
    const prints = { alp: num(row.alp), lnp: num(row.coalition), grn: num(row.greens), tpp_alp: num(row.tpp_alp) };
    if (same(prints.alp, w.r.alp) && same(prints.lnp, w.r.lnp)) file(w, page, prints); else mismatches.push([w.id, prints]);
  } else {
    const prints = { pmNet: net(row.pm_approve, row.pm_disapprove), oppNet: net(row.ol_approve, row.ol_disapprove), pmPpm: num(row.ppm_pm), oppPpm: num(row.ppm_opp) };
    const off = Object.keys(prints).filter((k) => w.r[k] != null && !same(prints[k], w.r[k]));
    if (off.length) mismatches.push([w.id, off.map((k) => `${k}: stored ${w.r[k]}, table ${prints[k]}`).join("; ")]);
    if (off.length < 2) file(w, page, prints);
  }
}

/* 3. Roy Morgan's own tables of past results: the live one from 1996, its archived ones before that */
const MORGAN = /^(Morgan|Roy Morgan|Morgan \(second series\))$/;
const live = csv("data/roymorgan-primary-vote.csv").filter((x) => x.election !== "1");
const trend = new Map();
for (const x of json(".build/analysis/csv-fill/research/morgan.json").waves) {
  const m = /trend\/vote/.test(x.source || "") && /trend table, (\d{4}) '([^']+)': ALP ([\d.]+), L-NP ([\d.]+)/.exec(x.quote);
  if (m) trend.set(x.end + "|" + m[3] + "|" + m[4], { url: x.source, quote: `${m[1]} '${m[2]}'`, alp: +m[3], lnp: +m[4] });
}
for (const w of wants.filter((x) => x.kind === "vote" && MORGAN.test(x.firm))) {
  const row = live.find((x) => x.date === w.date && same(num(x.alp), w.r.alp) && same(num(x.coalition), w.r.lnp));
  if (row) {
    const recent = w.date > "2016-07-02";
    file(w, { url: `https://www.roymorgan.com/morgan-poll/primary-voting-intention${recent ? "" : "-long-term-trend"}`, publisher: "Roy Morgan", read: `Roy Morgan's table of past results, transcribed in data/roymorgan-primary-vote.csv; matched on dates and both parties` },
      { alp: num(row.alp), lnp: num(row.coalition) }); continue;
  }
  const t = [...trend].find(([k]) => k.startsWith(w.date + "|") && same(trend.get(k).alp, w.r.alp) && same(trend.get(k).lnp, w.r.lnp))?.[1];
  if (t) file(w, { url: t.url, publisher: "Roy Morgan", read: "Roy Morgan's table for the term, quoted line by line in .build/analysis/csv-fill/research/morgan.json" }, { alp: t.alp, lnp: t.lnp, line: t.quote });
}

/* 4. newspaper pages behind the leader ratings. The paper prints Hawke's net approval for February 1988 as 28, though
   its rounded shares give 26 */
const PRINTED = { "1987|leader|Saulwick|1988-02-02": { pmNet: 28 } };
const papers = csv("data/newspapers-leader-ratings.csv").filter((x) => /newspapers\.com|trove\.nla/.test(x.url) && x.approve && x.disapprove);
/* the paper, day and page a note cites: its first citation is the page it was read from. The Fairfax Sunday paper is
   the Sun-Herald, though the notes call it the SMH. Two notes cite both papers for
   one image: the neighbouring image numbers say which (Age 16 Mar 1988 is 120542392, SMH 21 Mar 1988 is 122831684). */
const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
const CITED = { 122729642: { publisher: "The Sun-Herald", date: "1976-12-26", page: 5 }, 120518042: { publisher: "The Age", date: "1987-12-04", page: 5 }, 122822178: { publisher: "SMH", date: "1988-03-14", page: 4 } };
const cited = (note, id) => {
  if (CITED[id]) return CITED[id];
  const m = /(Sun-Herald|Sydney Morning Herald|SMH|Canberra Times|Age),? (\d{1,2}) ([A-Z][a-z]{2})[a-z]* (\d{4}),? \(?(pp?)(?:age )?\.? ?(\d+)/.exec(note);
  if (!m) return {};
  const date = `${m[4]}-${String(MONTHS.indexOf(m[3]) + 1).padStart(2, "0")}-${m[2].padStart(2, "0")}`, sunday = new Date(date + "T00:00:00Z").getUTCDay() === 0;
  return { publisher: { Age: "The Age", "Sydney Morning Herald": "SMH", "Sun-Herald": "The Sun-Herald", "Canberra Times": "The Canberra Times" }[sunday && /^S/.test(m[1]) ? "Sun-Herald" : m[1]] || m[1], date, ...(m[5] === "p" ? { page: +m[6] } : {}) };
};
const house = { Saulwick: /Saulwick/, "McNair Anderson": /McNair Anderson/, "Morgan Gallup": /Morgan Gallup/, "AGB McNair": /AGB McNair/ };
for (const w of wants.filter((x) => x.kind === "leader" && house[x.firm])) for (const [key, role] of [["pmNet", "pm"], ["oppNet", "opposition"]]) {
  if (w.r[key] == null) continue;
  const row = papers.filter((x) => house[w.firm].test(x.pollster) && x.role.startsWith(role.slice(0, 2)) && days(x.date, w.date) <= 7 && same(net(x.approve, x.disapprove), w.r[key], 0.5)).sort((a, b) => days(a.date, w.date) - days(b.date, w.date))[0];
  if (!row) continue;
  const other = papers.find((x) => x.url === row.url && x.date === row.date && x.role !== row.role && /^(pm|op)/.test(x.role));
  file(w, { url: row.url, ...cited(row.note, row.article_id), read: "Read by eye for data/newspapers-leader-ratings.csv" }, { pmNet: role === "pm" ? net(row.approve, row.disapprove) : other && net(other.approve, other.disapprove), oppNet: role !== "pm" ? net(row.approve, row.disapprove) : other && net(other.approve, other.disapprove), ...PRINTED[w.id] });
}

/* 5. Daniel Hirst's database, where nothing nearer the pollster turned up */
const hirst = csv("data/bonham-additional-aeforecasts.csv").map((r, i) => ({ ...r, i }));
const NAMES = { Morgan: /Morgan/, "Roy Morgan": /Morgan/, "Morgan (second series)": /Morgan/, "Morgan Gallup": /F2F Morgan/, ACNielsen: /^Nielsen/, RedBridge: /^Redbridge/, "Freshwater Strategy": /^Freshwater/ };
for (const w of wants) {
  if (found.has(w.id)) continue;
  const re = NAMES[w.firm] || new RegExp("^" + w.firm.replace(/[()&+]/g, "\\$&") + "\\d?$"), start = w.r.dateStart;
  const rows = hirst.filter((x) => re.test(x.Firm) && (start ? x.MidDate >= start && x.MidDate <= w.date : days(x.MidDate, w.date) <= 9)).sort((a, b) => days(a.MidDate, w.date) - days(b.MidDate, w.date));
  const row = rows.find((x) => (w.kind === "vote" ? same(num(x["ALP FP"]), w.r.alp) && same(num(x["LNP FP"]), w.r.lnp)
    : same(net(x.GLApp, x.GLDis), w.r.pmNet, 0.51)));
  if (row) file(w, { url: "https://auspoltracker.com/archives/aeforecasts/", publisher: "Daniel Hirst", read: "Daniel Hirst's poll database (AE Forecasts), mirrored in data/bonham-additional-aeforecasts.csv; it dates a poll by the middle of its fieldwork" },
    w.kind === "vote" ? { alp: num(row["ALP FP"]), lnp: num(row["LNP FP"]) } : { pmNet: net(row.GLApp, row.GLDis) }, pollAnchor(row));
}

const left = wants.filter((w) => !found.has(w.id)), unnamed = [...pages.values()].filter((p) => !p.publisher), by = (xs, f) => { const o = {}; for (const x of xs) (o[f(x)] ||= []).push(x); return o; };
console.log(`${wants.length} polls want a source: ${found.size} found, ${left.length} left`);
for (const [k, v] of Object.entries(by(wants.filter((w) => found.has(w.id)), (w) => `${w.firm} ${w.kind}: ${found.get(w.id).replace(/\d{8,}\/?$/, "…").replace(/Poll\d{4}/, "Poll…")}`)).sort()) console.log("  found", v.length, k);
for (const [k, v] of Object.entries(by(left, (w) => `${w.firm} ${w.kind}`)).sort()) console.log("  left", v.length, k, v.slice(0, 12).map((w) => w.date).join(" "));
console.log("figures that differ:", mismatches);
if (unnamed.length) console.log("pages with no paper or day:", unnamed);
if (process.argv.includes("--left")) fs.writeFileSync(process.argv[process.argv.indexOf("--left") + 1], JSON.stringify(left, null, 1));
if (process.argv.includes("--apply")) {
  const order = [...pages.values()].map((p) => ({ ...p, polls: Object.fromEntries(Object.entries(p.polls).sort(([a], [b]) => a.localeCompare(b))) })).sort((a, b) => a.url.localeCompare(b.url));
  fs.writeFileSync(STORE, JSON.stringify({ _note: "Pages that print polls the ledger had no source for, found 25 December 2026 by .build/imports/find-poll-sources.mjs. A key is the term's opening year (or 'now'), vote, leader, issues or dem (its group table), the pollster and the poll's date; its value is what the page prints. test-poll-source-links.mjs holds every poll to those figures.", sources: order }, null, 1) + "\n");
}
