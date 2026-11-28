/* Offline checks for extract-scanlon-cohesion.mjs, on the 2026 report's cached text.
   Run: node .build/test-scanlon-cohesion.mjs */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { adjustedDecline, DOMAINS, indexTable, newestReport } from "./extract-scanlon-cohesion.mjs";

const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
const text = read("./scanlon-issues-src/SI_Mapping-Social-Cohesion_Report_2026.txt");
const t = indexTable(text, 2026);
assert.equal(t.page, 38);
assert.deepEqual(t.rows[0], [2018, 82, 85, 77, 88, 95, 63], "Overall is banked first");
assert.deepEqual(t.rows.at(-1), [2026, 78, 79, 75, 76, 98, 60]);
// the bank is this report's table, until a newer report replaces it
const bank = JSON.parse(read("../data/scanlon-cohesion.json"));
assert.deepEqual(bank.domains, DOMAINS);
if (bank.report === 2026) assert.deepEqual(bank.scanlon, t.rows);
assert.ok(bank.scanlon.every((r, i) => r[0] === 2018 + i && r.length === DOMAINS.length + 1));
assert.equal(bank.scanlon.at(-1)[0], bank.report);
assert.match(bank.source, /^https:\/\/scanloninstitute\.org\.au\/.+\.pdf#page=\d+$/);

// nothing is banked from a table that has changed shape
const broken = (a, b, why) => { assert.ok(text.replace(a, b) !== text, String(a)); assert.throws(() => indexTable(text.replace(a, b), 2026), why); };
assert.throws(() => indexTable(text, 2027), /runs to 2026/);
broken(/Acceptance {2,}Overall/, "Trust            Overall", /columns/);
broken(/^ 2021 {19}84.*$/m, "", /every year/);
broken(/^( 2026 +)79\b/m, "$1 7", /every year|30–170/);
broken(/Scanlon Index of social cohesion by domain/g, "Index by domain", /no table/);

assert.equal(adjustedDecline("we estimate\nthat the overall index has declined by 15%\nsince 2007 and 14% since"), 15);
assert.equal(adjustedDecline("we estimate that the sense of worth declined by 12% between 2007 and 2024"), null);

const pdf = (name, date) => ({ source_url: "https://x/" + name, date });
assert.equal(newestReport([
  pdf("Mapping-Social-Cohesion-2027-technical-report.pdf", "2027-11-05"),
  pdf("Social-Cohesion-Insights-10-May-2027.pdf", "2027-05-28"),
  pdf("SI_Mapping-Social-Cohesion_Report_2026.pdf", "2026-11-04"),
  pdf("SI0001_MappingSocialCohesion_2025_v6.pdf", "2025-10-20"),
]).year, 2026);
assert.equal(newestReport([pdf("SI0001_MappingSocialCohesion_2025_v5.pdf", "2025-10-13"), pdf("SI0001_MappingSocialCohesion_2025_v6.pdf", "2025-10-20")]).url, "https://x/SI0001_MappingSocialCohesion_2025_v6.pdf");
assert.equal(newestReport([pdf("What-we-talk-about.pdf", "2026-02-17")]), null);
console.log("test-scanlon-cohesion: ok");
