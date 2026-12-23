import assert from "node:assert/strict";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { alignNewspollPeriods, NEWSPOLL_END_CORRECTIONS, UNVERIFIED_PUBLICATION_DATES } from "./imports/align-newspoll-periods.mjs";
import { repairFebruary2026Dates } from "./imports/repair-newspoll-feb-2026-dates.mjs";
import { isAustralianSource as actualHost, NEWSPOLL_SUPPLIED_PRIMARY_URLS } from "./imports/normalise-newspoll-primary-links.mjs";

const data = JSON.parse(fs.readFileSync("data/polls.json", "utf8"));
const history = JSON.parse(fs.readFileSync("data/history-polls-2004-2025.json", "utf8"));
const byEnd = new Map(history.polls.filter((h) => h.house === "Newspoll").map((h) => [h.end, h]));
assert.deepEqual(await alignNewspollPeriods({ apply: false }).then((r) => r.changes), [], "all period corrections and publication joins are idempotent");

for (const [year, expected] of [["2016", 58], ["2019", 59], ["2022", 52], ["2025", 42]]) {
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
    } else {
      assert.equal(p.published, undefined, `${year} ${p.date}: disputed publication date remains empty rather than guessed`);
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
assert(!UNVERIFIED_PUBLICATION_DATES.has("2025-04-24"));
assert.equal(byEnd.get("2025-04-04").published, "2025-04-06");
assert.equal(byEnd.get("2025-04-24").published, "2025-04-27");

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
const preview = JSON.parse(execFileSync(process.execPath, [".build/imports/backfill-newspoll-2016-cycle.mjs"], { encoding: "utf8" }));
assert.equal(preview.changes.length, 0, "the 2016-cycle backfill reproduces no changes when rerun offline");
assert.deepEqual(preview.unresolved, [], "no publication candidates remain unresolved by their automatic date gate");
assert.equal(UNVERIFIED_PUBLICATION_DATES.size, 0, "all three user-supplied publication dates are recorded");
for (const [end, published] of [["2016-03-20", "2016-03-21"], ["2016-05-22", "2016-05-22"], ["2016-06-05", "2016-06-05"]]) {
  assert.equal(byEnd.get(end).published, published, `${end}: user-transcribed first-publication date`);
}
assert.equal(data.cyclePolls["2016"].find((p) => p.firm === "Newspoll" && p.date === "2016-06-05").url,
  "https://www.theaustralian.com.au/nation/politics/election-2016-newspoll-shows-labor-and-coalition-5050/news-story/a6e87b4be140a0cab55bcb7845f2e4bd",
  "the supplied June Australian article replaces the older-primary link");
assert.equal(NEWSPOLL_SUPPLIED_PRIMARY_URLS.size, 14);
for (const [date, url] of NEWSPOLL_SUPPLIED_PRIMARY_URLS) {
  const row = Object.values(data.cyclePolls).flat().find((p) => ["Newspoll", "Newspoll-YouGov"].includes(p.firm) && p.date === date);
  assert(row, `${date}: the supplied primary URL has an exact wave match`);
  assert.equal(row.url, url, `${date}: the exact supplied Australian primary URL`);
  assert(row.releaseUrl && new URL(row.releaseUrl).hostname === "www.pollbludger.net", `${date}: independent Poll Bludger witness retained, not used as the primary link`);
}
assert.equal(data.cyclePolls["2025"].find((p) => p.firm === "Newspoll" && p.date === "2023-10-06").releaseUrl,
  "https://www.pollbludger.net/2023/10/08/newspoll-53-47-to-labor-open-thread-2/",
  "October 2023 uses the confirmed 8 October Poll Bludger witness");
console.log(`PASS: ${58 + 59 + 52 + 42} historical Newspoll rows and ${live.length} current rows, sample/effective sample fields and source links, plus verified date aliases; every scoped publication date is assigned`);
