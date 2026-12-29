/* Who each poll was for (Josh, 29 Dec 2026: a blank "client" can't tell a reader whether there was none or we don't
   know it). A name is the client; "—" in data/polls.json is a finding that the pollster published the poll itself; null
   is not recorded, and must read "publisher not stated", never as the pollster's own. Run after a build. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { NO_CLIENT, SELF_PUBLISHED, NAMES_A_CLIENT, clientLabel, statementClient, carriedClient } from "./poll-client.mjs";
import { HOUSE_RENAMES } from "./newtracker/house-renames.mjs";
import { pollHeading } from "./dawn/poll-heading.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8"), json = (f) => JSON.parse(read(f));

/* ---- the three cases, to the words a reader sees */
const says = (client, h = "Spectre Strategy") => {
  const c = clientLabel(client);
  return pollHeading({ h, d: "2026-11-03", f: "28 Oct–3 Nov", n: 2093, ...(c ? { c } : {}) });
};
for (const missing of [null, undefined, ""]) {
  assert.equal(clientLabel(missing), null, "a client nobody recorded stays unrecorded");
  assert.match(says(missing), /, publisher not stated\.$/, "and reads so");
}
assert.match(says(NO_CLIENT), /, published by Spectre Strategy\.$/, "a pollster's own poll names the pollster");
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
  assert.equal(q.c ?? null, clientLabel(p.client), `${slug(p)}: the page's client is the one on file`);
  assert.ok(!/^self|associat/i.test(p.client || ""), `${slug(p)}: a statement's wording is not a client's name`);
}
/* no row on file has a null client today, so hold the build to the function that keeps one from reading as self-published */
for (const [f, call] of [["poll-rows.mjs", "client: clientLabel(p.client),"], ["latest.mjs", "client: clientLabel(p.client),"], ["direction.mjs", "client: clientLabel(d.client) || "]])
  assert.ok(read(`.build/data-step/${f}`).includes(call), `${f} words every poll's client through clientLabel`);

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
  /* filed as Capital Brief's though its statement says "Self-initiated": Josh's to settle (29 Dec 2026) */
  if (slug(p) === "demosau-2026-01-06" && p.client === "Capital Brief" && printed === NO_CLIENT) continue;
  assert.equal(p.client, printed, `${slug(p)}: client as ${file} prints it`);
  checked++;
}
assert.ok(checked >= 10, `${checked} DemosAU polls checked against their statements`);

/* ---- the four that were wrongly self-published until 29 Dec 2026 */
const who = (h, d) => POLLS.find((p) => p.pollster === h && p.date === d).client;
assert.equal(who("RedBridge/Accent", "2026-03-19"), "AFR", "its report is titled for the Financial Review");
for (const d of ["2026-07-11", "2026-09-19", "2026-12-02"]) assert.equal(who("DemosAU (MRP)", d), "Capital Brief");
assert.equal(who("DemosAU (MRP)", "2026-03-03"), NO_CLIENT, "first published in Capital Brief, but self-initiated by its statement");

const n = (f) => POLLS.filter(f).length;
console.log(`poll clients: ${n((p) => p.client && p.client !== NO_CLIENT)} name one, ${n((p) => p.client === NO_CLIENT)} are the pollster's own (${SELF_PUBLISHED}), ${n((p) => !p.client)} not stated; ${checked} DemosAU statements agree`);
