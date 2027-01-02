/* What an opened poll says about itself, on every row the polls page can draw (Josh, 1 January 2027: a 1958 poll showed
   our own research note beside its figures). Words for readers, each in its place; a publication day that is the poll's;
   one original at most, first; and no page standing as the report of a poll it doesn't print. */
import assert from "node:assert/strict";
import fs from "node:fs";
import { ledgerRows } from "./ledger-rows.mjs";
import { clientLinks } from "./shared/ledger-links.mjs";
import { pollHeading } from "./dawn/poll-heading.mjs";

const tpl = fs.readFileSync(new URL("dawn/template-polls.html", import.meta.url), "utf8");
const store = JSON.parse(fs.readFileSync(new URL("../data/poll-notes.json", import.meta.url), "utf8")).notes;
const { rows, linksOf } = ledgerRows();

/* 1. a reader's words: none of ours, and no address, file name or hash */
const OURS = /canonical|unresolved|receipt|sha-?256|ledger|mirror|provenance|adjudicat|harmonis|vote60_72|not located|retained?\b|\bwave\b|NewsBank|\bOCR\b|\bTPP\b|\bVI\b|Evidence:|recorded fieldwork|cohort|stored\b|https?:|\.pdf|\b[0-9a-f]{12,}\b|’s\s*’|\.\.(?!\.)|\bn\s*=|  /i;
let words = 0;
const check = (where, text) => { if (!text) return; words++; assert.doesNotMatch(text, OURS, `${where}: our own working words reach the reader: "${text}"`); assert.match(text, /[.!?”]$/, `${where}: an unfinished sentence: "${text}"`); };
for (const [id, n] of Object.entries(store)) { check(id, n.figures); check(id, n.source); assert.ok(n.figures || n.source, id + " says nothing"); }
for (const p of rows) { check(p.k, p.historyNote); check(p.k, p.sourceNote); }
assert.doesNotMatch(tpl, /historyNote:\[?p\.sourceNote|sampleEffNote|src\.notes/, "the page never reads the researchers' own notes");

/* 2. where a figure came from is under "Sources and fieldwork", not beside the figures */
const SOURCE = /newspaper report|transcription|interviewed (on|over|in)|fieldwork|figures are from (a|the|roy|later)|by telephone/i;
for (const p of rows) if (p.historyNote) assert.doesNotMatch(p.historyNote.replace(/re-interviewed by telephone on 9 and 10 December/, ""), SOURCE, `${p.k}: a note on sources sits beside the figures: "${p.historyNote}"`);
const body = tpl.slice(tpl.indexOf("function detail(p){"), tpl.indexOf("function toggle(li,open){"));
assert.match(body, /if\(sourceNote\)b\.push\(/, "the source note is drawn inside Sources and fieldwork");

/* 3. a poll is published after its fieldwork and while it is news. Some leader ratings are dated to the day after they
   went online, hence the day's grace */
const day = (d) => Date.parse(String(d).slice(0, 10)) / 864e5;
/* dated to the middle of a month because their reports name no day, so a report can come out first */
const MONTH_ONLY = new Set(["1946|Morgan|1947-11-15", "1969|ANOP|1972-09-15", "1990|leader|AGB McNair|1992-12-15", "1993|leader|Morgan Gallup|1993-04-15"]);
const past = rows.filter((p) => /^\d{4}\|/.test(p.k) && !/\|(issues|dem|confidence|direction)\|/.test(p.k)), id = (p) => p.k.replace(/\|\d+$/, "");
const late = past.filter((p) => p.pub && day(p.pub) - day(p.d) > 60).map((p) => `${id(p)} ${p.pub}`);
assert.deepEqual(late, [], "a later table's day is shown as the day the poll was published");
const early = past.filter((p) => p.pub && day(p.pub) < day(p.d) - 1 && !MONTH_ONLY.has(id(p))).map((p) => `${id(p)} ${p.pub}`);
assert.deepEqual(early, [], "published before its fieldwork ended: the date of one or the other is wrong");

/* a poll belongs to the term it was taken in, and to no other: eight finals of 2013 and 2016 stood in the next term too,
   one of them with an earlier release's figures (Josh, 2 January 2027) */
const CYCLES = JSON.parse(fs.readFileSync(new URL("../data/polls.json", import.meta.url), "utf8")).cyclePolls;
const elections = Object.keys(CYCLES).filter((k) => /^\d{4}$/.test(k)).sort(), held = (k) => CYCLES[k].filter((p) => p.firm === "Election").map((p) => p.date).sort().at(-1);
for (const [i, k] of elections.entries()) if (i) {
  const opened = held(elections[i - 1]);
  assert.ok(opened, elections[i - 1] + " has no count");
  assert.deepEqual(CYCLES[k].filter((p) => p.firm !== "Election" && p.date < opened).map((p) => `${p.firm} ${p.date}`), [], `polls taken before the election of ${opened} are filed in the term after it`);
}
const termsOf = new Map();
for (const p of past) { const at = p.k.split("|")[0], poll = `${/\|leader\|/.test(p.k) ? "leader " : ""}${p.h} ${p.d}`; termsOf.set(poll, (termsOf.get(poll) || new Set()).add(at)); }
assert.deepEqual([...termsOf].filter(([, t]) => t.size > 1).map(([poll]) => poll), [], "a poll is listed in two terms");

/* 4. one original at most, first in the list; a newspaper's page isn't the report of a poll taken after it was printed */
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
let originals = 0, links = 0;
for (const p of rows) {
  const out = linksOf(p), at = out.findIndex((l) => l.original);
  assert.ok(out.filter((l) => l.original && !l.copy).length <= 1, `${p.k}: two originals`);
  assert.ok(at <= 0, `${p.k}: the original isn't first`);
  if (at === 0) originals++;
  if (at === 0 && /^Original: Roy Morgan’s/.test(out[0].t)) assert.match(p.h, /Morgan|Gallup/, `${p.k}: Roy Morgan's page stands as the original of another firm's poll`);
  for (const l of out) {
    links++;
    if (l.pending || !/^\d{4}\|/.test(p.k)) continue;
    const m = /^(Original|Also published|Also reported|Same edition|Later report)[^:]*: .*?, (\d+) ([A-Z][a-z]+) (\d{4})/.exec(l.t);
    if (m) { const on = Date.UTC(m[4], MONTHS.indexOf(m[3]), m[2]) / 864e5; assert.ok(on >= day(p.d) - 1 || MONTH_ONLY.has(id(p)), `${p.k}: ${l.t} was printed before the poll was taken`); }
  }
}

/* who a poll was for is linked in the sentence that says it, never listed among its reports (Josh, 2 January 2027: "Move them") */
let cited = 0;
for (const p of rows) {
  const all = linksOf(p), { listed, who } = clientLinks(all), article = (l) => l.t.replace(/ \([^()]*\)$/, "").replace(/, page \d+$/, ""),
    pages = [...new Map(all.filter((l) => l.k === "client" && !l.copy).map((l) => [article(l), l])).values()];
  assert.ok(!listed.some((l) => /^Who commissioned/.test(l.t)), `${p.k}: who commissioned it is listed as a report`);
  if (!pages.length) { assert.deepEqual(who, {}, p.k); continue; }
  cited++;
  const said = pollHeading(p, who), at = [...said.matchAll(/<a href="([^"]+)"[^>]*title="Who commissioned it[^>]*>([^<]+)<\/a>/g)];
  assert.equal(at.length, Math.min(pages.length, p.nc || !/^self/i.test(p.c) ? 2 : 1), `${p.k}: ${pages.length} pages say who it was for, and ${at.length} are linked: ${said}`);
  assert.ok(at.some(([, , words]) => /(published|commissioned) /.test(words)), `${p.k}: the link is a bare name, which reads as that paper's own page: ${said}`);
  assert.equal(said.replace(/<\/?a\b[^>]*>/g, ""), pollHeading(p).replace(/<\/?a\b[^>]*>/g, ""), `${p.k}: a link changes no word of the sentence`);
}
assert.ok(cited > 4000, cited + " polls link who they were for");

/* 5. three articles that stood on 18 polls they don't print, and a table on 13 it leaves out */
const shows = (key, bit) => { const p = rows.find((r) => r.k.startsWith(key + "|")); assert.ok(p, key); return linksOf(p).filter((l) => l.href.includes(bit) && !/^Who commissioned/.test(l.t)); };
for (const d of ["10-08", "11-06", "11-20", "11-27"]) assert.deepEqual(shows(`1975|Morgan|1977-${d}`, "110879239"), [], `Morgan, 1977-${d}: The Canberra Times of 23 November 1977 prints the poll of 13 November alone`);
assert.equal(shows("1975|Morgan|1977-11-13", "110879239").length > 0, true);
for (const p of rows.filter((r) => /^1984\|Morgan\|1987-0[5-7]/.test(r.k) && r.d !== "1987-05-24")) assert.deepEqual(shows(p.k.replace(/\|\d+$/, ""), "118295925"), [], `${p.k}: The Canberra Times of 4 June 1987 prints the poll of 24 May alone`);
for (const d of ["1956-02-15", "1958-02-15", "1957-04-15"]) {
  const p = rows.find((r) => r.k.startsWith(`1955|Morgan|${d}|`));
  assert.deepEqual(shows(`1955|Morgan|${d}`, "vote60_72"), [], `${d}: Morgan's table leaves this poll out`);
  assert.match(p.sourceNote, /^No newspaper report of this poll has been found, so its figures are unconfirmed\./); assert.equal(p.pub, null);
}
console.log(`poll ledger: ${words} notes in a reader's words, ${originals} polls with their original first, ${links} links`);
