import assert from "node:assert/strict";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { alignNewspollPeriods, NEWSPOLL_END_CORRECTIONS, UNVERIFIED_PUBLICATION_DATES } from "./align-newspoll-periods.mjs";
import { repairFebruary2026Dates } from "./repair-newspoll-feb-2026-dates.mjs";
import { isAustralianSource as actualHost } from "./normalise-newspoll-primary-links.mjs";

const data = JSON.parse(fs.readFileSync("data/polls.json", "utf8"));
const history = JSON.parse(fs.readFileSync("data/history-polls-2004-2025.json", "utf8"));
const byEnd = new Map(history.polls.filter((h) => h.house === "Newspoll").map((h) => [h.end, h]));
assert.deepEqual(await alignNewspollPeriods({ apply: false }).then((r) => r.changes), [], "all period corrections and publication joins are idempotent");

for (const [year, expected] of [["2016", 58], ["2019", 59], ["2022", 52]]) {
  const rows = data.cyclePolls[year].filter((p) => ["Newspoll", "Newspoll-YouGov"].includes(p.firm));
  assert.equal(rows.length, expected);
  for (const p of rows) {
    const h = byEnd.get(p.date);
    assert(h, `${year} ${p.date}: exact fieldwork-end join exists`);
    if (!p.url) assert(p.releaseUrl && new URL(p.releaseUrl).hostname.endsWith("pollbludger.net"), `${year} ${p.date}: unverified primary URL remains unset, with only a secondary witness`);
    else {
      assert(!p.url.includes("pollbludger.net"), `${year} ${p.date}: URL is not Poll Bludger`);
      assert(actualHost(p.url), `${year} ${p.date}: URL is an Australian primary source, ${p.url}`);
    }
    if (p.releaseUrl) assert.equal(new URL(p.releaseUrl).hostname, "www.pollbludger.net", `${year} ${p.date}: secondary Poll Bludger witness retained`);
    assert(h.start && h.start <= h.end && Number.isInteger(h.n) && h.n > 0, `${year} ${p.date}: sampled fieldwork range and raw n`);
    if (h.nEff != null) assert(Number.isInteger(h.nEff) && h.nEff > 0 && h.nEff <= h.n, `${year} ${p.date}: printed effective n, never inferred`);
    if (!UNVERIFIED_PUBLICATION_DATES.has(p.date)) {
      assert(p.published, `${year} ${p.date}: publication present`);
      assert.equal(p.published, h.published, `${year} ${p.date}: canonical and auxiliary publication dates agree`);
      assert(p.published >= p.date, `${year} ${p.date}: publication does not precede fieldwork`);
    }
    if (year === "2016") {
      if (UNVERIFIED_PUBLICATION_DATES.has(p.date)) assert.equal(p.published, undefined, `${year} ${p.date}: disputed publication date remains empty rather than guessed`);
    }
  }
}
for (const [date, end] of Object.entries(NEWSPOLL_END_CORRECTIONS)) {
  assert.equal(byEnd.has(end), true, `${date}: corrected fieldwork end ${end} exists`);
  for (const year of ["2016", "2019", "2022", "2025"]) {
    for (const p of data.cyclePolls[year].filter((p) => ["Newspoll", "Newspoll-YouGov"].includes(p.firm) && p.date === end)) {
      assert(p.date !== date, `${year}: superseded alias is not retained`);
    }
  }
}
for (const year of [2013, 2019]) {
  for (const p of data.cycleApproval[year].filter((p) => p.firm === "Newspoll")) {
    assert(!NEWSPOLL_END_CORRECTIONS[p.date], `leadership wave ${p.date} retains a superseded publication-day alias`);
  }
}
const july = byEnd.get("2020-07-18");
assert.equal(july.published, "2020-07-19");
const postUncertainty = UNVERIFIED_PUBLICATION_DATES.has("2025-04-24");
assert(postUncertainty, "25 April release correction becomes the documented 24 April fieldwork endpoint");

const live = data.polls.filter((p) => p.pollster === "Newspoll");
assert.equal(live.length, 22);
const liveKeys = new Set();
for (const p of live) {
  assert(p.dateStart <= p.date && p.dateStart >= "2025-07-01");
  assert(p.published >= p.date && Number.isInteger(p.sample) && p.sample > 0);
  assert(Number.isInteger(p.sampleEff) && p.sampleEff > 0 && p.sampleEff <= p.sample, `${p.date}: published effective sample`);
  assert(p.methodUrl, `${p.date}: methodology statement link`);
  assert(actualHost(p.url), `${p.date}: primary Australian report link`);
  assert(!liveKeys.has(p.date), `${p.date}: unique current wave`);
  liveKeys.add(p.date);
}
const feb = live.find((p) => p.date === "2026-02-07");
assert.equal(feb.dateStart, "2026-02-04");
assert.equal(feb.sample, 1234);
assert.equal(feb.sampleEff, 1059);
assert.equal(feb.published, "2026-02-08T20:30", "publication is retained from its own report, not the statement's next-day date");
assert.equal(feb.methodUrl, "https://pyxispolling.com/api.php/images/document/23197042/NewspollMethodologyStatement9February2026byPyxis-jgvq-njfgtPanNctOUTnLw.pdf");
assert.deepEqual(repairFebruary2026Dates(data), [], "the documented February 2026 date repair is idempotent");
for (const key of ["polls", "approval", "ppm", "ppmHeadToHead"]) {
  for (const p of data[key].filter((r) => (r.pollster || r.firm) === "Newspoll" && r.date === "2026-02-08")) throw new Error(`${key}: stale live February endpoint`);
}
const preview = JSON.parse(execFileSync(process.execPath, [".build/backfill-newspoll-2016-cycle.mjs"], { encoding: "utf8" }));
assert.equal(preview.changes.length, 0, "the 2016-cycle backfill reproduces no changes when rerun offline");
assert.deepEqual(preview.unresolved.map((r) => r.date), ["2016-06-05"], "only the reviewer-flagged publication candidate remains unresolved by its automatic date gate");
console.log(`PASS: ${58 + 59 + 52} historical Newspoll rows and ${live.length} current rows, sample/effective sample fields and source links, plus verified date aliases; four disputed publication dates remain explicitly unassigned`);
