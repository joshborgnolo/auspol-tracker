// A poll links a methodology statement only when the statement is its own (Josh, 28 Dec 2026, of a
// Newspoll quarterly that opened an ordinary Newspoll's: "nothing should be linked until it is" out).
// Reads what the site shows, the polls page's own code included, against what each statement says.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { fieldworkDates, sampleSize, stateOnly, statementFits, statementWaves } from "./method-statements.mjs";
import { ledgerLinks, linkName } from "./shared/ledger-links.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const json = (...p) => JSON.parse(fs.readFileSync(path.join(ROOT, ...p), "utf8"));
const bad = [], unread = [];
const ends = (waves) => waves.map((s) => `${s.start} to ${s.end}, ${s.sample}`).join("; ");

/* ---- reading a statement: the ways the houses write their fieldwork dates ---- */
for (const [text, start, end, year] of [
  ["Fieldwork dates: 7 December – 10 December 2026 Mode of data collection: Online", "2026-12-07", "2026-12-10"],
  ["Fieldwork dates 18-20 August 2026 Mode", "2026-08-18", "2026-08-20"],
  ["Fieldwork dates March 14th – 19th March 2025 Mode", "2025-03-14", "2025-03-19"],
  ["Fieldwork dates 24th November - 1st December 2026 Mode", "2026-11-24", "2026-12-01"],
  ["Fieldwork dates 25 to 30 Sep 2025 Mode", "2025-09-25", "2025-09-30"],
  ["Fieldwork Dates: 13/01/26 -03/03/26 Total Sample", "2026-01-13", "2026-03-03"],
  ["Fieldwork dates: 29 December – 3 January 2027 Mode", "2026-12-29", "2027-01-03"],
  ["Research dates: 8th – 16th July 2025 Target population", "2025-07-08", "2025-07-16"],
  ["The fieldwork for this survey was conducted between Friday 24 April and Thursday 30 April. The sample of N = 1,014", "2026-04-24", "2026-04-30", 2026],
]) assert.deepEqual(fieldworkDates(text, year), { start, end }, text);
assert.equal(fieldworkDates("Fieldwork dates 24 April - 30 April Mode"), null, "dates with no year are not guessed");
assert.equal(sampleSize("  Sample size:   1,232\n"), 1232);

/* ---- whose it is ---- */
const quarterly = { pollster: "Newspoll (pooled)", dateStart: "2026-10-05", date: "2026-12-10", sample: 4902 }, weekly = { pollster: "Newspoll", dateStart: "2026-12-07", date: "2026-12-10", sample: 1232 };
const text = fs.readFileSync(path.join(ROOT, ".build", "sampleeff-src", "newspoll-2026-12-14.txt"), "utf8"), december = { ...fieldworkDates(text), sample: sampleSize(text) };
assert(statementFits(december, weekly), "the 14 December statement is the 7 to 10 December Newspoll's");
assert(!statementFits(december, quarterly), "and never the quarterly's, though both end on 10 December");
assert(statementFits({ start: "2026-10-05", end: "2026-12-10", sample: 4902 }, quarterly), "a statement with the quarterly's own dates and sample is the quarterly's");
for (const [k, v] of [["start", "2026-10-06"], ["end", "2026-12-09"], ["sample", 4900], ["sample", null], ["start", null]])
  assert(!statementFits({ start: "2026-10-05", end: "2026-12-10", sample: 4902, [k]: v }, quarterly), `a quarterly's statement must match on its ${k}`);
assert(!statementFits({ start: "2026-12-07", end: "2026-12-10", sample: 1020 }, weekly), "a State poll of the same days, by its sample");
assert(stateOnly(fs.readFileSync(path.join(ROOT, ".build", "sampleeff-src", "newspoll-2026-12-07.txt"), "utf8")) && !stateOnly(text), "the NSW statement filed under the national name is known for what it is");

/* ---- the polls page: every link an opened poll shows ---- */
const D = json(".build", "newtracker", "assets", "dawn-polls.json"), page = fs.readFileSync(path.join(ROOT, "polls", "index.html"), "utf8");
const at = page.indexOf("function methodLine(p)"), methodLine = vm.runInNewContext(page.slice(at, page.indexOf("function historyIssueHeading", at)) + ";methodLine", { esc: String, DATA: D });
const day = (p) => p.d || p.date, newest = D.polls.map(day).sort().at(-1);
const facts = (p) => ({ pollster: p.h, dateStart: p.fieldStart || null, date: day(p), sample: p.n ?? null });
const check = (where, poll, url) => {
  const waves = statementWaves(url, poll);
  if (!waves) return void unread.push({ where, poll, url });
  if (!waves.some((s) => statementFits(s, poll))) bad.push(`${where}: ${poll.pollster} ${poll.date} (${poll.dateStart ?? "?"}, ${poll.sample ?? "?"}) opens a statement for ${ends(waves)}: ${url}`);
};
let shown = 0, borrowed = 0;
for (const p of [...D.polls, ...D.conf]) {
  const poll = facts(p), line = methodLine(p), [, url, words] = /<a href="([^"]+)"[^>]*>([^<]*?) ↗/.exec(line) || [];
  const own = p.methodUrl || (p.links || []).find((l) => !l.pending && (l.k === "method" || (l.k === "release" && /with methodology/i.test(l.t || ""))))?.href;
  const entry = D.methods[p.h] || D.methods[p.h.replace(/ \(pooled\)$/, "")];
  if (own) { assert.equal(url, own, `${p.h} ${day(p)}: the method line opens the poll's own statement`); check("polls page", poll, own); shown++; }
  else if (url && entry.of === "general") assert.equal(words, "last disclosed", `${p.h} ${day(p)}: a general account isn't called this poll's methodology`);
  else if (url) assert(entry.of === day(p) && entry.url === url, `${p.h} ${day(p)}: borrows ${url}, read for the poll of ${entry.of}`);
  if (!own && entry && entry.of !== day(p) && /Interview mode: /.test(line) && !(p.methodMode || p.methodSampling || p.methodWeighting) && !/^AES/.test(p.h)) {
    assert(line.includes("’s usual method, not a statement about this poll. "), `${p.h} ${day(p)}: the house's method doesn't read as this poll's: ${line}`); borrowed++;
  }
  for (const l of ledgerLinks(p.links, { methodUrl: p.methodUrl, house: p.h })) if (!l.pending && l.href !== own && linkName(l.href).statement) check("polls page, links", poll, l.href);
}
assert(shown > 120 && borrowed > 80, `the page's own code was read (${shown} statements, ${borrowed} polls with the house's usual method)`);
for (const p of D.polls.filter((x) => x.h === "Newspoll (pooled)" && !(x.links || []).some((l) => l.k === "method")))
  assert(!/<a /.test(methodLine(p)), `the quarterly to ${day(p)} links no statement, having none`);
for (const [house, m] of Object.entries(json("data", "poll-methods.json").houses)) {
  assert(m.of === "general" || /^20\d\d-\d\d-\d\d$/.test(m.of || ""), `poll-methods.json: ${house} says whose document its url is (of)`);
  if (m.of === "general") assert(!linkName(m.url).statement && m.tier === "era", `poll-methods.json: ${house}'s general account is not one poll's statement`);
}

/* ---- stored links, this term and past ---- */
const P = json("data", "polls.json"), stored = [...P.polls, ...P.direction].filter((p) => p.methodUrl);
for (const p of stored) check("polls.json", p, p.methodUrl);
const past = Object.values(json(".build", "newtracker", "assets", "cycle-source.json")).flatMap((t) => t.polls || []).filter((p) => p.methodUrl);
for (const p of past) {
  const waves = statementWaves(p.methodUrl, p);
  if (waves && !waves.some((s) => statementFits(s, { ...p, pollster: p.firm }))) bad.push(`past terms: ${p.firm} ${p.date} opens a statement for ${ends(waves)}: ${p.methodUrl}`);
}
/* one statement on two polls: only where it describes both */
const users = new Map();
for (const p of stored) users.set(p.methodUrl, [...(users.get(p.methodUrl) || []), p]);
for (const [url, polls] of users) if (polls.length > 1) {
  const waves = statementWaves(url, polls[0]) || [];
  for (const p of polls) if (!waves.some((s) => statementFits(s, p))) bad.push(`${polls.length} polls share ${url}, which doesn't describe ${p.pollster} ${p.date}`);
}
/* a link nobody has read what it says: allowed for a fortnight, while the updaters fetch the text, then filed by hand
   in .build/sampleeff-src/statements-read.json */
const old = unread.filter((u) => (Date.parse(newest) - Date.parse(u.poll.date)) / 864e5 > 14);
for (const u of unread) if (!old.includes(u)) console.log(`note: not read yet, ${u.poll.pollster} ${u.poll.date}: ${u.url}`);
assert.equal([...new Set(bad)].join("\n"), "", "every methodology link is the poll's own");
assert.equal([...new Set(old.map((u) => `${u.poll.pollster} ${u.poll.date}: ${u.url}`))].join("\n"), "", "every linked statement's fieldwork is on file (statements-read.json)");
console.log(`ok ${shown} polls open their own statement, ${borrowed} show the house's usual method as that, ${past.length} past links read where on file`);
