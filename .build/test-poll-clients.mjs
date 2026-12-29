/* Who each poll was for (Josh, 29 Dec 2026: a blank "client" can't tell a reader whether there was none or we don't
   know it). A name is the client; "—" in data/polls.json is a finding that the pollster published the poll itself; null
   is not recorded, and must read "client not stated", never as no client. Run after a build. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { NO_CLIENT, SELF_PUBLISHED, NAMES_A_CLIENT, clientLabel, publisherLabel, statementClient, carriedClient } from "./poll-client.mjs";
import { HOUSE_RENAMES } from "./newtracker/house-renames.mjs";
import { pollHeading } from "./dawn/poll-heading.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8"), json = (f) => JSON.parse(read(f));

/* ---- the three cases, to the words a reader sees */
const says = (client, h = "Spectre Strategy", more = {}) => {
  const c = publisherLabel({ client, ...more });
  return pollHeading({ h, d: "2026-11-03", f: "28 Oct–3 Nov", n: 2093, ...(c ? { c } : {}), ...(client === NO_CLIENT ? { nc: 1 } : {}), pub: more.pub });
};
const PUB = { pub: "2026-11-09T09:13" };
for (const missing of [null, undefined, ""]) {
  assert.equal(clientLabel(missing), null, "a client nobody recorded stays unrecorded");
  assert.match(says(missing), /, client not stated\.$/, "and reads so");
  assert.match(says(missing, undefined, PUB), /, published on Mon 9 Nov, 9:13 am, client not stated\.$/);
}
assert.match(says(NO_CLIENT), /, published by Spectre Strategy, with no client\.$/, "a pollster's own poll names the pollster");
assert.match(says(NO_CLIENT, undefined, PUB), /, published by Spectre Strategy, with no client, on Mon 9 Nov, 9:13 am\.$/, "the date comes last");
assert.match(says(NO_CLIENT, "DemosAU (MRP)", { publisher: "Capital Brief" }), /, published by Capital Brief, with no client\.$/, "publisher and client are held apart");
assert.match(pollHeading({ h: "Ipsos", d: "2026-11-17", n: 1000, c: SELF_PUBLISHED }), /, published by Ipsos\.$/, "a row nobody checked doesn't claim there was no client");
assert.match(says("Capital Brief", "DemosAU (MRP)"), /, published by Capital Brief\.$/);
assert.match(says("AFR", "RedBridge/Accent"), /, published by the AFR\.$/);

/* ---- reading a methodology statement's client field */
for (const [field, want] of [["Self-initiated", NO_CLIENT], ["Self Generated", NO_CLIENT], ["DemosAU", NO_CLIENT], ["Capital Brief", "Capital Brief"],
  ["Conducted in assoication with Capital Brief", "Capital Brief"], ["Conducted in association with Capital Brief", "Capital Brief"],
  ["", null], [undefined, null], [NO_CLIENT, NO_CLIENT], [null, null]])
  assert.equal(statementClient(field, "DemosAU"), want, `"${field}"`);

/* ---- a provisional row borrows its house's client, but never "no client" from a house that has named one */
const rows = (...cs) => cs.map((client) => ({ client }));
assert.equal(carriedClient(rows(NO_CLIENT, NO_CLIENT)), NO_CLIENT, "Roy Morgan's next poll is its own");
assert.equal(carriedClient(rows(NO_CLIENT, "Daily Telegraph", NO_CLIENT)), null, "Spectre's next poll might not be");
assert.equal(carriedClient(rows(NO_CLIENT, "Capital Brief")), "Capital Brief");
assert.equal(carriedClient([]), null, "a house with no polls on file has no client on file");
for (const f of fs.readdirSync(path.join(ROOT, ".build/spectre-src")).filter((f) => f.endsWith("-report.txt")))
  assert.doesNotMatch(read(`.build/spectre-src/${f}`), NAMES_A_CLIENT, `${f} names no client, so its poll is Spectre's own`);
assert.match("Research commissioned by the Daily Telegraph", NAMES_A_CLIENT);

/* ---- every poll on the page says what polls.json says */
const POLLS = json("data/polls.json").polls.filter((p) => !p.isElection).map((p) => ({ ...p, pollster: HOUSE_RENAMES[p.pollster] || p.pollster }));
const slug = (p) => p.pollster.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "-" + p.date;
const shown = new Map(json(".build/newtracker/assets/dawn-polls.json").polls.map((q) => [q.k, q]));
for (const p of POLLS) {
  const q = shown.get(slug(p));
  assert.ok(q, `${slug(p)} is on the page`);
  assert.equal(q.c ?? null, publisherLabel(p), `${slug(p)}: the page's publisher is the one on file`);
  assert.equal(Boolean(q.nc), p.client === NO_CLIENT, `${slug(p)}: "with no client" only where the file says so`);
  assert.ok(!p.publisher || p.client === NO_CLIENT, `${slug(p)}: a poll with a client needs no separate publisher`);
  assert.equal(q.nc, p.client === NO_CLIENT ? 1 : p.client ? undefined : 0, `${slug(p)}: and "client not stated" only where it records none`);
  shown.delete(slug(p));
  assert.ok(!/^self|associat/i.test(p.client || ""), `${slug(p)}: a statement's wording is not a client's name`);
}
assert.ok(![...shown.values()].some((q) => q.nc != null), "direction-only and issues-only polls claim nothing about a client");
/* past terms: "No client" where a source shows there was none, nothing where none settles it */
{
  const past = Object.values(json(".build/newtracker/assets/cycle-source.json")).flatMap((c) => c.polls).filter((p) => p.firm !== "Election");
  const morgan = past.filter((p) => p.firm === "Roy Morgan" && p.date > "2013-09-07");
  assert.ok(morgan.length > 190 && morgan.every((p) => p.client === "Self-published"), "Roy Morgan has polled for itself since it left The Bulletin");
  /* Essential's director, 18 May 2010: "polling that noone has paid for". Crikey (2010-13) ran it and paid nothing, so its polls
     read "published by Crikey, with no client" and keep its name in the table; The Guardian (2017 on) stays the client */
  const essential = (from, to) => [...new Set(past.filter((p) => p.firm === "Essential" && p.date >= from && p.date <= to).map((p) => p.client))];
  assert.deepEqual(essential("2007-12-01", "2010-03-21"), ["Self-published"]);
  assert.deepEqual(essential("2010-03-22", "2013-08-31"), ["Crikey"]);
  const crikey = past.filter((p) => p.client === "Crikey");
  assert.ok(crikey.length === 171 && crikey.every((p) => p.firm === "Essential" && p.noClient), `Crikey ran ${crikey.length} polls and paid for none`);
  assert.ok(!past.some((p) => p.noClient && p.client !== "Crikey"), "no other past poll holds a publisher apart from its client");
  assert.match(pollHeading({ h: "Essential", d: "2010-03-28", n: 1902, c: "Crikey", nc: 1, pub: "2010-03-29" }), /, published by Crikey, with no client, on Mon 29 Mar\.$/);
  assert.deepEqual(essential("2013-09-01", "2017-02-14"), ["Self-published"]);
  assert.deepEqual(essential("2017-02-15", "2025-05-03"), ["The Guardian"]);
  const ordinaryYouGov = past.find((p) => p.firm === "YouGov" && p.date === "2025-05-01" && p.sample === 3003);
  assert.equal(ordinaryYouGov?.client, "Self-published", "the ordinary final YouGov poll records no client");
  assert.equal(ordinaryYouGov?.sampleBase, "F", "the ordinary final YouGov poll keeps its forced-choice base");
  assert.equal(json("data/final-poll-bases.json").polls.find((p) => p.year === 2025 && p.firm === "YouGov").tier, "bracketed", "its base is inherited, not claimed from a missing final-wave statement");
  assert.ok(!past.some((p) => p.client === "—" || /^no client$/i.test(p.client || "")), "one spelling of no client in the past terms");
  assert.ok(read(".build/dawn/template-polls.html").includes("...(p.noClient||/^self.published$/i.test(p.client||'')?{nc:1}:{})"), "and the page turns it into No client");
}
for (const [c, words] of [["Time", "Time"], ["Seven News", "Seven News"], ["Fairfax", "Fairfax"], ["The Bulletin", "The Bulletin"], ["Seven Network", "the Seven Network"], ["SMH/Age", "the SMH/Age"]])
  assert.match(pollHeading({ h: "Morgan", d: "1993-05-08", n: 1000, c }), new RegExp(`, published by ${words}\\.$`), `${c} reads as people say it`);
/* no row on file has a null client today, so hold the build to the function that keeps one from reading as self-published */
for (const [f, call] of [["poll-rows.mjs", "client: publisherLabel(p),"], ["latest.mjs", "client: publisherLabel(p),"], ["direction.mjs", "client: clientLabel(d.client) || "]])
  assert.ok(read(`.build/data-step/${f}`).includes(call), `${f} words every poll's client through poll-client.mjs`);

/* ---- a DemosAU poll's client is what its linked statement says, and "—" there needs a statement that says so */
const kept = fs.readdirSync(path.join(ROOT, ".build/demosau-src")).filter((f) => f.endsWith(".txt"));
const squash = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");
let checked = 0;
for (const p of POLLS.filter((p) => /^DemosAU/.test(p.pollster))) {
  const name = p.methodUrl && squash(decodeURIComponent(p.methodUrl.split("/").pop()).replace(/\.pdf$/i, ""));
  const file = kept.find((f) => squash(f.replace(/\.txt$/, "")) === name);
  if (!file) { assert.notEqual(p.client, NO_CLIENT, `${slug(p)} says no client with no statement on file to show it`); continue; }
  const field = read(`.build/demosau-src/${file}`).match(/client commissioning the research:?[^\S\n]+(.{1,60})/i);
  const printed = statementClient(field && field[1], "DemosAU");
  /* its statement says "Self-initiated", but Capital Brief's story of 9 January 2026 says it was "conducted exclusively
     for Capital Brief": the sources disagree, so it keeps the client the outlet itself claims */
  if (slug(p) === "demosau-2026-01-06" && p.client === "Capital Brief" && printed === NO_CLIENT) continue;
  assert.equal(p.client, printed, `${slug(p)}: client as ${file} prints it`);
  checked++;
}
assert.ok(checked >= 10, `${checked} DemosAU polls checked against their statements`);

/* ---- the four that were wrongly self-published until 29 Dec 2026 */
const who = (h, d) => POLLS.find((p) => p.pollster === h && p.date === d).client;
assert.equal(who("RedBridge/Accent", "2026-03-19"), "AFR", "its report is titled for the Financial Review");
for (const d of ["2026-07-11", "2026-09-19", "2026-12-02"]) assert.equal(who("DemosAU (MRP)", d), "Capital Brief");
assert.equal(who("DemosAU (MRP)", "2026-03-03"), NO_CLIENT, "self-initiated by its statement");
assert.equal(POLLS.find((p) => p.pollster === "DemosAU (MRP)" && p.date === "2026-03-03").publisher, "Capital Brief", "DemosAU's page: first published in Capital Brief");

const n = (f) => POLLS.filter(f).length;
console.log(`poll clients: ${n((p) => p.client && p.client !== NO_CLIENT)} name one, ${n((p) => p.client === NO_CLIENT)} are the pollster's own (${SELF_PUBLISHED}), ${n((p) => !p.client)} not stated; ${checked} DemosAU statements agree`);
