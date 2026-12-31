/* Who each poll was for (Josh, 29 Dec 2026: a blank "client" can't tell a reader whether there was none or we don't
   know it). A name is the client; "—" in data/polls.json is a finding that the pollster published the poll itself; null
   is not recorded, and must read "client not stated", never as no client. Run after a build. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { NO_CLIENT, SELF_PUBLISHED, NAMES_A_CLIENT, clientLabel, statementClient, carriedClient, carriedPublisher } from "./poll-client.mjs";
import { HOUSE_RENAMES } from "./newtracker/house-renames.mjs";
import { pollHeading } from "./dawn/poll-heading.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8"), json = (f) => JSON.parse(read(f));

/* ---- the three cases, to the words a reader sees */
const says = (client, h = "Spectre Strategy", more = {}) => {
  const c = clientLabel(client);
  return pollHeading({ h, d: "2026-11-03", f: "28 Oct–3 Nov", n: 2093, ...(c ? { c } : {}), ...(more.publisher ? { o: more.publisher } : {}), ...(client === NO_CLIENT ? { nc: 1 } : {}), pub: more.pub });
};
const PUB = { pub: "2026-11-09T09:13" };
for (const missing of [null, undefined, ""]) {
  assert.equal(clientLabel(missing), null, "a client nobody recorded stays unrecorded");
  assert.match(says(missing), /, client not stated\.$/, "and reads so");
  assert.match(says(missing, undefined, PUB), /, published on Mon 9 Nov, 9:13 am, client not stated\.$/);
}
assert.match(says(NO_CLIENT), /, published by Spectre Strategy, with no client\.$/, "a pollster's own poll names the pollster");
assert.match(says(NO_CLIENT, undefined, PUB), /, published by Spectre Strategy, with no client, on Mon 9 Nov, 9:13 am\.$/, "the date comes last");
assert.match(says(NO_CLIENT, "DemosAU (MRP)", { publisher: "Capital Brief" }), /, published in Capital Brief, with no client\.$/, "publisher and client are held apart");
assert.match(pollHeading({ h: "Ipsos", d: "2026-11-17", n: 1000, c: SELF_PUBLISHED }), /, published by Ipsos\.$/, "a row nobody checked doesn't claim there was no client");
assert.match(says("Capital Brief", "DemosAU (MRP)"), /, commissioned and published by Capital Brief\.$/);
assert.match(says("AFR", "RedBridge/Accent"), /, commissioned and published by the AFR\.$/, "a client that is an outlet did both");
assert.match(says("Climate Council", "YouGov (MRP)", PUB), /, commissioned by the Climate Council, published on Mon 9 Nov, 9:13 am\.$/, "one that isn't only paid for it");
assert.match(says("Amplify", "Wolf & Smith", { publisher: "AFR", ...PUB }), /, commissioned by Amplify, published in the AFR on Mon 9 Nov, 9:13 am\.$/, "client and outlet, each named");
assert.match(says(NO_CLIENT, "Essential", { publisher: "The Guardian", ...PUB }), /, published in The Guardian, with no client, on Mon 9 Nov, 9:13 am\.$/);
assert.match(pollHeading({ h: "Morgan", d: "1993-03-11", n: 1000, o: "Seven Network", pub: "1993-03-15" }), /, published on the Seven Network, client not stated\.$/, "a network's poll doesn't take the date of the paper that reported it");
assert.match(pollHeading({ h: "AGB McNair", d: "1990-03-22", n: 1000, c: "Daily Telegraph", pub: "1990-07-11" }), /, commissioned and published by the Daily Telegraph\.$/, "nor any poll the date of a later printing");
assert.match(says(null, "Morgan", { publisher: "Nine Network" }), /, published on the Nine Network, client not stated\.$/, "an outlet is not taken for the client");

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
assert.equal(carriedPublisher([{ client: NO_CLIENT, publisher: "The Guardian" }]), "The Guardian", "Essential's next poll is The Guardian's to publish");
assert.equal(carriedPublisher(rows("AFR")), null);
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
  assert.equal(q.c ?? null, clientLabel(p.client), `${slug(p)}: the page's client is the one on file`);
  assert.equal(q.o, p.publisher, `${slug(p)}: and so is its outlet`);
  assert.equal(Boolean(q.nc), p.client === NO_CLIENT, `${slug(p)}: "with no client" only where the file says so`);
  assert.ok(!p.publisher || p.publisher !== p.client, `${slug(p)}: an outlet is named only where it is not the client`);
  assert.equal(q.nc, p.client === NO_CLIENT ? 1 : p.client ? undefined : 0, `${slug(p)}: and "client not stated" only where it records none`);
  shown.delete(slug(p));
  assert.ok(!/^self|associat/i.test(p.client || ""), `${slug(p)}: a statement's wording is not a client's name`);
}
assert.ok(![...shown.values()].some((q) => q.nc != null && q.h !== "Morning Consult"), "direction-only and issues-only polls claim nothing about a client; Morning Consult asks for itself");
/* past terms: "No client" where a source shows there was none, nothing where none settles it */
{
  const past = Object.values(json(".build/newtracker/assets/cycle-source.json")).flatMap((c) => c.polls).filter((p) => p.firm !== "Election");
  const morgan = past.filter((p) => p.firm === "Roy Morgan" && p.date > "2013-09-07");
  assert.ok(morgan.length > 190 && morgan.every((p) => p.client === "Self-published"), "Roy Morgan has polled for itself since it left The Bulletin");
  /* Essential's director, 18 May 2010: "polling that noone has paid for". Crikey, then The Guardian (Goot, 2019: "first access to
     polls they have neither purchased ... nor conducted"; its APC statements: "Commissioned by n/a"), ran it and paid nothing */
  const essential = (from, to) => [...new Set(past.filter((p) => p.firm === "Essential" && p.date >= from && p.date <= to).map((p) => `${p.client}|${p.outlet || ""}`))];
  assert.deepEqual(essential("2007-12-01", "2010-03-21"), ["Self-published|"]);
  assert.deepEqual(essential("2010-03-22", "2013-08-31"), ["Self-published|Crikey"]);
  const crikey = past.filter((p) => p.outlet === "Crikey");
  assert.ok(crikey.length > 171 && crikey.every((p) => p.firm === "Essential" && p.noClient), `Crikey ran ${crikey.length} polls and paid for none`);
  assert.ok(!past.some((p) => p.outlet && p.outlet === p.client), "an outlet is named only where it is not the client");
  const ran = (firm, date) => { const p = past.find((x) => x.firm === firm && x.date === date); return [p.client, p.outlet]; };
  assert.deepEqual(ran("Morgan", "1990-03-23"), [null, "Nine Network"], "a report that names only an outlet gives no client, nor the period's");
  assert.deepEqual(ran("Morgan", "1977-12-04"), [null, "The Australian"]);
  assert.deepEqual(ran("Morgan", "1998-09-17"), [null, "Bloomberg"]);
  assert.deepEqual(ran("Morgan", "1998-07-12"), [null, undefined], "The releases of July and August 1998 name nobody");
  assert.deepEqual(ran("Morgan", "1980-10-12"), ["The Australian", undefined], "commissioned by The Australian");
  assert.match(pollHeading({ h: "Essential", d: "2010-03-28", n: 1902, c: SELF_PUBLISHED, o: "Crikey", nc: 1, pub: "2010-03-29" }), /, published in Crikey, with no client, on Mon 29 Mar\.$/);
  assert.deepEqual(essential("2013-09-01", "2017-02-14"), ["Self-published|Crikey"]);
  assert.deepEqual(essential("2017-02-15", "2025-05-03"), ["Self-published|The Guardian"]);
  /* RedBridge's own reports to March 2025 name no client; Accent's April pages, and all six
     of its Key Seat Campaign Track, say News Corp Australia */
  const redbridge = past.filter((p) => /^RedBridge/.test(p.firm) && !p.seatsOnly);
  assert.equal(redbridge.length, 21);
  /* the three MRPs shown for their seats alone (data/past-seat-estimates.json): Accent and RedBridge's own reports, no client named */
  const seatsOnly = past.filter((p) => /^RedBridge/.test(p.firm) && p.seatsOnly);
  assert.deepEqual(seatsOnly.map((p) => [p.date, p.client]), [["2024-05-15", "Self-published"], ["2024-08-27", "Self-published"], ["2025-04-01", "Self-published"]]);
  for (const p of redbridge) assert.deepEqual([p.client, p.outlet], [p.date < "2025-04-01" && !p.cycleScope ? "Self-published" : "News Corp", undefined], `${p.firm}, ${p.date}`);
  /* "commissioned by News Ltd to service its metropolitan mastheads" (Goot); the company became News Corp in mid-2013 */
  for (const p of past.filter((p) => /Galaxy/.test(p.firm) && /^News/.test(p.client || ""))) assert.equal(p.client, p.date < "2013-07-01" ? "News Limited" : "News Corp", `Galaxy, ${p.date}`);
  assert.ok(!past.some((p) => /tabloid/i.test(p.client || "")), "a client goes by its name, not a nickname");
  const ordinaryYouGov = past.find((p) => p.firm === "YouGov" && p.date === "2025-05-01" && p.sample === 3003);
  assert.equal(ordinaryYouGov?.client, "Self-published", "the ordinary final YouGov poll records no client");
  assert.equal(ordinaryYouGov?.sampleBase, "F", "the ordinary final YouGov poll keeps its forced-choice base");
  assert.equal(json("data/final-poll-bases.json").polls.find((p) => p.year === 2025 && p.firm === "YouGov").tier, "bracketed", "its base is inherited, not claimed from a missing final-wave statement");
  assert.ok(!past.some((p) => p.client === "—" || /^no client$/i.test(p.client || "")), "one spelling of no client in the past terms");
  assert.ok(read(".build/dawn/template-polls.html").includes("...(p.noClient||/^self.published$/i.test(p.client||'')?{nc:1}:{})"), "and the page turns it into No client");
}
for (const [c, words] of [["Time", "Time"], ["Seven News", "Seven News"], ["Fairfax", "Fairfax"], ["News Limited", "News Limited"], ["News Corp", "News Corp"], ["The Bulletin", "The Bulletin"], ["Seven Network", "the Seven Network"], ["SMH/Age", "the SMH/Age"]])
  assert.match(pollHeading({ h: "Morgan", d: "1993-05-08", n: 1000, c }), new RegExp(`, commissioned and published by ${words}\\.$`), `${c} reads as people say it`);
/* one row on file has a null client (Spectre, November 2025), and the build words them all through one function */
for (const [f, call] of [["poll-rows.mjs", "client: clientLabel(p.client),"], ["latest.mjs", "client: clientLabel(p.client),"], ["direction.mjs", "client: clientLabel(d.client) || "]])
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

/* ---- four one-off polls whose outlet had been filed as the client, checked by Josh, 30 Dec 2026 */
for (const [h, d, client, publisher] of [
  ["Wolf & Smith", "2025-07-30", NO_CLIENT, "AFR"],               // its own research, placed with the paper
  ["Spectre Strategy", "2025-11-17", null, "Daily Telegraph"],   // nothing names a client, but the article is paywalled
  ["Wolf & Smith", "2026-05-13", "Amplify", "AFR"],              // Amplify's release says it commissioned it
  ["Agenda C Synesis", "2026-05-26", "Fair Go Australia", "News.com.au"]]) {
  const p = POLLS.find((x) => x.pollster === h && x.date === d);
  assert.deepEqual([p.client, p.publisher], [client, publisher], `${h}, ${d}`);
}
assert.match(says("Fair Go Australia", "Agenda C Synesis", { publisher: "News.com.au" }), /, commissioned by Fair Go Australia, published on News\.com\.au\.$/);

const n = (f) => POLLS.filter(f).length;
console.log(`poll clients: ${n((p) => p.client && p.client !== NO_CLIENT)} name one, ${n((p) => p.client === NO_CLIENT)} are the pollster's own (${SELF_PUBLISHED}), ${n((p) => !p.client)} not stated; ${checked} DemosAU statements agree`);
