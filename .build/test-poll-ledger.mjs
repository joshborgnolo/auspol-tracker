/* What an opened poll says about itself, on every row the polls page can draw (Josh, 1 January 2027: a 1958 poll showed
   our own research note beside its figures). Words for readers, each in its place; a publication day that is the poll's;
   one original at most, first; no page standing as the report of a poll it doesn't print; each poll filed once. The
   rules are ledger-faults.mjs, which the builds run too, so a fault never goes up (Josh, 2 January 2027: "make it so that
   there’s no future regression on this front"). This plants each fault to see it caught. */
import assert from "node:assert/strict";
import fs from "node:fs";
import { ledgerFaults, ledgerInputs, openedPolls, sharedPages, wordFaults } from "./ledger-faults.mjs";
import { clientLinks } from "./shared/ledger-links.mjs";
import { pollHeading } from "./dawn/poll-heading.mjs";

const text = (f) => fs.readFileSync(new URL(f, import.meta.url), "utf8"), tpl = text("dawn/template-polls.html");
const inputs = ledgerInputs(), { rows, linksOf, cycles, shared } = inputs, show = (list) => list.slice(0, 20).join("\n");

/* ---- nothing is wrong now ---- */
const faults = ledgerFaults(inputs);
assert.equal(faults.length, 0, show(faults));
const opened = openedPolls(), ours = wordFaults(opened);
assert.equal(opened.length, rows.length, "every row opens");
assert.ok(opened.every((p) => p.lines.length > 2), "an opened poll says something");
assert.equal(ours.length, 0, show(ours));
assert.doesNotMatch(tpl, /historyNote:\[?p\.sourceNote|sampleEffNote|src\.notes/, "the page never reads the researchers' own notes");
const body = tpl.slice(tpl.indexOf("function detail(p){"), tpl.indexOf("function toggle(li,open){"));
assert.match(body, /if\(sourceNote\)b\.push\(/, "the source note is drawn inside Sources and fieldwork");

/* ---- a build can't finish with a fault ---- */
for (const f of ["newtracker/build.mjs", "dawn/build.mjs"]) assert.match(text(f), /^\s*stopOnLedgerFaults\(\);\s*\}?\s*$/m, `${f} ends by asking for faults`);
assert.match(text("git-push-main.sh"), /node \.build\/newtracker\/build\.mjs/, "the updaters' shared step is the full build");
for (const rule of ["\\.build/ledger-faults\\.mjs$", "data/poll-shared-pages\\.json$"]) assert.ok(text("../.github/workflows/agent-repair.yml").includes(rule), "an automatic repair can't loosen the rules to get a build through: " + rule);

/* ---- each fault, planted ---- */
const row = (key) => rows.find((r) => r.k.startsWith(key + "|")) || assert.fail(key), swap = (key, change) => { const p = row(key); return { ...inputs, rows: rows.map((r) => (r === p ? { ...p, ...change } : r)) }; };
const caught = (what, planted, says) => { const found = ledgerFaults(planted); assert.ok(found.some((f) => says.test(f)), `${what} got past: ${show(found) || "no fault found"}`); };
const FEB58 = "1955|Morgan|1958-02-15", link = (key, href) => ({ links: [...row(key).links, { k: "archive", href }] });
caught("the research note of 1 January", swap(FEB58, { historyNote: "Unresolved: contemporary newspaper report not located, and this wave is absent from Morgan’s archived vote60_72 table." }), /our own working words/);
caught("a source note beside the figures", swap(FEB58, { historyNote: "The figures are from a later table." }), /sits beside the figures/);
caught("half a sentence", swap(FEB58, { sourceNote: "The figures are from" }), /unfinished sentence/);
caught("a later table's day", swap(FEB58, { pub: "1998-07-30" }), /too long after its fieldwork/);
caught("a leader rating's later day", swap("1975|leader|Morgan Gallup|1977-11-13", { pub: "1978-06-01" }), /too long after its fieldwork/);
caught("a day before the fieldwork", swap("1975|Morgan|1977-11-13", { pub: "1977-11-01" }), /before its fieldwork ended/);
const now = rows.find((p) => !/^\d{4}\|/.test(p.k) && !p.conf && p.pub), here = (change) => ({ ...inputs, rows: rows.map((r) => (r === now ? { ...now, ...change } : r)) });
caught("the same in this term", here({ pub: "2025-06-01" }), /before its fieldwork ended/);
caught("a note of ours in this term", here({ sourceNote: "Adjudicated against the receipt." }), /our own working words/);
caught("last term's poll in this one", here({ d: "2025-04-01" }), /isn't one of this term's polls/);
caught("a poll in two terms", { ...inputs, rows: [...rows, { ...row("2010|Newspoll|2013-09-05"), k: "2013|Newspoll|2013-09-05|9" }] }, /listed twice/);
caught("a leader rating in two terms", { ...inputs, rows: [...rows, { ...row("1975|leader|Morgan Gallup|1977-11-13"), k: "1977|leader|Morgan Gallup|1977-11-13|9" }] }, /listed twice/);
caught("a poll filed after the election it came before", { ...inputs, cycles: { ...cycles, 2016: [{ firm: "Newspoll", date: "2013-09-05" }, ...cycles["2016"]] } }, /filed in the term after the election of 2013-09-07/);
caught("a newspaper older than the poll", swap("1975|Morgan|1977-11-27", link("1975|Morgan|1977-11-27", "https://trove.nla.gov.au/newspaper/article/110879239")), /printed before the poll was taken/);
const bulletin = rows.filter((p) => /^1975\|Morgan\|/.test(p.k)).slice(0, 18);
caught("one article on 18 polls", { ...inputs, rows: rows.map((r) => (bulletin.includes(r) ? { ...r, links: [...(r.links || []), { k: "archive", href: "https://www.smh.com.au/one-article" }] } : r)) }, /one-article: linked as a report of 18 polls, and never checked/);
const known = Object.keys(shared)[0];
caught("a checked page on one poll more", { ...inputs, shared: { ...shared, [known]: shared[known] - 1 } }, /were checked/);
const say = (key, links) => { const p = row(key); return { ...inputs, linksOf: (r) => (r === p ? links : linksOf(r)) }; }, page = (t, more) => ({ t, k: "cite", href: "https://example.com/" + t.length, ...more });
caught("two originals", say(FEB58, [page("Original: A", { original: true }), page("Original: BB", { original: true })]), /two links are called the original/);
caught("the original second", say(FEB58, [page("Summary: A"), page("Original: BB", { original: true })]), /isn't the first link/);
caught("Roy Morgan's page on another firm's poll", say("2010|Newspoll|2013-09-05", [page("Original: Roy Morgan’s release", { original: true })]), /another firm's poll/);
const early = row("2004|Morgan|2007-06-17"), later = row("2004|Morgan|2007-11-18");
caught("a table of months later as the original", { ...inputs, linksOf: (r) => (r === early || r === later ? [page("Original: Roy Morgan’s release", { original: true })] : linksOf(r)) }, /came out long after this one/);
for (const line of ["Conducted in End of undefined from a sample of 2,000.", "Sample not stated in this source wave.", "This row joins no demographic trend model.", "See Roy_Morgan_1958.pdf"]) assert.equal(wordFaults([{ k: "x", lines: [line] }]).length, 1, line);
for (const line of ["Managing the finances", "18–25 November", "Conducted on 15 February 1958 from a sample of 2,000.", "commissioned and published by the Daily Mirror"]) assert.equal(wordFaults([{ k: "x", lines: [line] }]).length, 0, line);

/* ---- who a poll was for is linked in the sentence that says it (Josh, 2 January 2027: "Move them") ---- */
let cited = 0;
for (const p of rows) {
  const all = linksOf(p), { who } = clientLinks(all), article = (l) => l.t.replace(/ \([^()]*\)$/, "").replace(/, page \d+$/, ""),
    pages = [...new Map(all.filter((l) => l.k === "client" && !l.copy).map((l) => [article(l), l])).values()];
  if (!pages.length) { assert.deepEqual(who, {}, p.k); continue; }
  cited++;
  const said = pollHeading(p, who), at = [...said.matchAll(/<a href="([^"]+)"[^>]*title="Who commissioned it[^>]*>([^<]+)<\/a>/g)];
  assert.equal(at.length, Math.min(pages.length, p.nc || !/^self/i.test(p.c) ? 2 : 1), `${p.k}: ${pages.length} pages say who it was for, and ${at.length} are linked: ${said}`);
  assert.equal(said.replace(/<\/?a\b[^>]*>/g, ""), pollHeading(p).replace(/<\/?a\b[^>]*>/g, ""), `${p.k}: a link changes no word of the sentence`);
}
assert.ok(cited > 4000, cited + " polls link who they were for");

/* ---- nothing found is lost: raise these when more are found, lower one only for a label that was wrong ---- */
const originals = (re) => rows.filter((p) => re.test(p.k) && linksOf(p)[0]?.original).length, vote = originals(/^\d{4}\|(?!issues|dem|confidence|direction|leader)/), leader = originals(/^\d{4}\|leader\|/), noted = rows.filter((p) => p.historyNote || p.sourceNote).length;
const FLOOR = { vote: 2590, leader: 1508, noted: 2837 };
assert.ok(vote >= FLOOR.vote, `${vote} past voting polls have their original report linked, down from ${FLOOR.vote}`);
assert.ok(leader >= FLOOR.leader, `${leader} past leader ratings have their original report linked, down from ${FLOOR.leader}`);
assert.ok(noted >= FLOOR.noted, `${noted} polls have a note for readers, down from ${FLOOR.noted}`);

/* ---- three articles that stood on 18 polls they don't print, and a table on 13 it leaves out ---- */
const shows = (key, bit) => linksOf(row(key)).filter((l) => l.href.includes(bit) && !/^Who commissioned/.test(l.t));
for (const d of ["10-08", "11-06", "11-20", "11-27"]) assert.deepEqual(shows(`1975|Morgan|1977-${d}`, "110879239"), [], `Morgan, 1977-${d}: The Canberra Times of 23 November 1977 prints the poll of 13 November alone`);
assert.equal(shows("1975|Morgan|1977-11-13", "110879239").length > 0, true);
for (const p of rows.filter((r) => /^1984\|Morgan\|1987-0[5-7]/.test(r.k) && r.d !== "1987-05-24")) assert.deepEqual(shows(p.k.replace(/\|\d+$/, ""), "118295925"), [], `${p.k}: The Canberra Times of 4 June 1987 prints the poll of 24 May alone`);
for (const d of ["1956-02-15", "1958-02-15", "1957-04-15"]) {
  const p = row(`1955|Morgan|${d}`);
  assert.deepEqual(shows(`1955|Morgan|${d}`, "vote60_72"), [], `${d}: Morgan's table leaves this poll out`);
  assert.match(p.sourceNote, /^No newspaper report of this poll has been found, so its figures are unconfirmed\./); assert.equal(p.pub, null);
}
/* a page that came out months later isn't the original */
assert.match(linksOf(row("2004|Morgan|2007-06-17"))[0].href, /2007\/4180/);
assert.equal(linksOf(row("2007|Morgan|2008-10-09"))[0].original, undefined);
console.log(`poll ledger: ${rows.length} polls opened, ${noted} with a reader's note, ${vote} past voting polls and ${leader} leader ratings with their original first, ${Object.keys(sharedPages(inputs)).length} shared pages`);
