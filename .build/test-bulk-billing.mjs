import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { aihwOutageError, nationalRateRows, validateRateRows } from "./bulk-billing.mjs";

const TITLE = "Table 1: Medicare bulk-billing rates and bulk billed benefits for GP attendances for Australia";
const EPOCH = Date.UTC(1899, 11, 30);
const col = (n) => {
  let s = "";
  for (let x = n; x; x = Math.floor((x - 1) / 26)) s = String.fromCharCode(65 + (x - 1) % 26) + s;
  return s;
};
const text = (ref, s) => `<c r="${ref}" t="inlineStr"><is><t>${s}</t></is></c>`;
const number = (ref, n) => `<c r="${ref}"><v>${n}</v></c>`;

function fixture({ title = TITLE, missingMonth = null, missingRate = null } = {}) {
  const months = Array.from({ length: 513 }, (_, i) => {
    const d = new Date(Date.UTC(1984, 1 + i, 1));
    return { date: d, ym: d.toISOString().slice(0, 7) };
  }).filter((m) => m.ym !== missingMonth);
  const heading = months.map((m, i) => number(`${col(i + 4)}2`, (m.date - EPOCH) / 864e5)).join("");
  const rate = months.map((m, i) => m.ym === missingRate ? "" : number(`${col(i + 4)}4`, m.ym === "2026-10" ? 0.8357311721955738 : 0.6)).join("");
  return {
    "xl/workbook.xml": '<workbook><sheets><sheet name="Table 1" sheetId="2" r:id="rId2"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels": '<Relationships><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>',
    "xl/worksheets/sheet2.xml": `<worksheet><sheetData>
      <row r="1">${text("A1", title)}</row>
      <row r="2">${text("A2", "Demography")}${text("B2", "Demography value")}${text("C2", "Metric")}${heading}</row>
      <row r="3">${text("A3", "Age group")}${text("B3", "65+")}${text("C3", "Bulk-billing rate")}</row>
      <row r="4">${text("A4", "Total")}${text("B4", "Total")}${text("C4", "Bulk-billing rate")}${rate}</row>
    </sheetData></worksheet>`,
  };
}

const aihwUrl = "https://www.aihw.gov.au/api/search/all-downloadable-resources";
assert.ok(aihwOutageError({ httpStatus: 403, sourceUrl: aihwUrl }));
assert.ok(aihwOutageError({ httpStatus: 503, sourceUrl: aihwUrl }));
assert.ok(!aihwOutageError({ httpStatus: 404, sourceUrl: aihwUrl }));
assert.ok(!aihwOutageError({ httpStatus: 503, sourceUrl: "https://example.com/data" }));

const parsed = nationalRateRows(fixture());
assert.equal(parsed.length, 513);
assert.deepEqual(parsed[0], { date: "1984-02-29", v: 60 });
assert.deepEqual(parsed.at(-1), { date: "2026-10-31", v: 83.6 }, "the source proportion is rounded from its full precision, never from whole percentages");
assert.doesNotMatch(JSON.stringify(parsed), /"v":100(?:\.0+)?[},]/, "the corrected workbook does not get mistaken for its whole-percent predecessor");
assert.throws(() => nationalRateRows(fixture({ title: "Another table" })), /unexpected Table 1 title/);
assert.throws(() => nationalRateRows(fixture({ missingRate: "2026-10" })), /2026-10 has invalid rate/);
assert.throws(() => nationalRateRows(fixture({ missingMonth: "1990-01" })), /gap before 1990-02/);
assert.throws(() => validateRateRows(parsed.map((r, i) => i ? r : { ...r, v: 83.57 })), /invalid row 1/);
assert.throws(() => validateRateRows(Array.from({ length: 400 }, (_, i) => ({ date: new Date(Date.UTC(1984, 1 + i * 2 + 1, 0)).toISOString().slice(0, 10), v: 50 }))), /month gap/);

const doc = JSON.parse(readFileSync("data/bulk-billing.json", "utf8"));
assert.match(doc._about, /never hand-edit/);
assert.match(doc.source.workbook, /^https:\/\/www\.aihw\.gov\.au\/.*\.xlsx$/);
assert.match(doc.source.lastModified || doc.source.etag, /./, "the daily preflight has a validator to compare");
assert.equal(doc.rate.label, "GP bulk-billing rate");
validateRateRows(doc.rate.rows);
assert.ok(doc.rate.rows.length >= 513);
assert.equal(doc.rate.rows[0].date, "1984-02-29");
assert.ok(doc.rate.rows.every((r) => r.v <= 100));
assert.ok(doc.rate.rows.at(-1).date >= "2026-10-31", "future quarterly releases do not falsify the baseline");
console.log(`PASS: bulk-billing parser and ${doc.rate.rows.length} committed national monthly observations`);
