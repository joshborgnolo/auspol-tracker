import { articleLink } from "../poll-articles.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const WEEKDAYS = "monday|tuesday|wednesday|thursday|friday|saturday|sunday";
const DEFINITIONS = [
  { end: "1999-12-05", id: "119734030", title: "Voters support Timor tax, but boomers flinch", publisher: "The Sydney Morning Herald", pdf: ".build/poll-articles/Several pollsters/Polls_SMH_1999-12-07_page-9.pdf" },
  { end: "2000-02-13", id: "829157059", title: "Political blindspots leave Howard bruised", publisher: "The Sydney Morning Herald", pdf: ".build/poll-articles/Several pollsters/Polls_SMH_2000-02-15_page-2.pdf" },
];
const BY_KIND = "newspapers-image-scan";
const centre = row => row.x + row.w / 2;
const closeX = (a, b) => Math.abs(centre(a) - centre(b)) < .075;
const middle = row => row.y + row.h / 2;

function readObservations(file) {
  const rows = JSON.parse(fs.readFileSync(file, "utf8"));
  assert(Array.isArray(rows), `${file}: OCR observations must be an array`);
  for (const row of rows) {
    assert.equal(typeof row.text, "string", `${file}: OCR text must be a string`);
    for (const key of ["x", "y", "w", "h"]) assert(Number.isFinite(row[key]), `${file}: invalid OCR geometry`);
    assert(row.y >= 0 && row.y <= 1 && row.x >= 0 && row.x <= 1, `${file}: OCR must be within the source image`);
    assert(row.h > 0 && row.w > 0, `${file}: OCR bounds must be positive`);
  }
  return rows;
}
function isoDate(year, month, day) {
  const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const parsed = new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);
  assert.equal(parsed, iso, `invalid date printed in the table: ${iso}`);
  return iso;
}
function publicationDate(rows) {
  const re = new RegExp(`\\b(?:${WEEKDAYS})\\s*,?\\s*(${MONTHS.join("|")})\\s+(\\d{1,2}),\\s*(\\d{4})\\b`, "i");
  const dates = new Set(rows.flatMap(row => {
    const match = row.text.match(re);
    return match ? [isoDate(Number(match[3]), MONTHS.indexOf(match[1].toLowerCase()), Number(match[2]))] : [];
  }));
  assert.equal(dates.size, 1, `a single printed newspaper publication date is required, found ${[...dates]}`);
  return [...dates][0];
}
function yearMatches(row, year) { return Number(row.text.trim()) === year; }
function periodOf(rows, end) {
  const [year, month, day] = end.split("-").map(Number);
  const firstPrimaryY = Math.min(...rows.filter(row => ["Labor", "Coalition"].includes(row.text.trim())).map(row => row.y));
  assert(Number.isFinite(firstPrimaryY), `${end}: primary-vote labels are required`);
  const candidates = [];
  for (const yearRow of rows.filter(row => yearMatches(row, year) && row.y < firstPrimaryY && firstPrimaryY - row.y < .08)) {
    for (const monthRow of rows.filter(row => row.text.toLowerCase().split(/[^a-z]+/).includes(MONTHS[month - 1].slice(0, 3)) && Math.abs(row.y - yearRow.y) < .06 && closeX(row, yearRow))) {
      for (const span of rows.filter(row => {
        const match = row.text.match(/\b(\d{1,2})\s*[-–]\s*(\d{1,2})\b/);
        return match && Number(match[2]) === day && Math.abs(row.y - yearRow.y) < .06 && closeX(row, yearRow) && closeX(row, monthRow);
      })) {
        const match = span.text.match(/\b(\d{1,2})\s*[-–]\s*(\d{1,2})\b/);
        const startDay = Number(match[1]);
        candidates.push({ yearRow, monthRow, span, startDay, score: Math.abs(middle(yearRow) - middle(span)) + Math.abs(centre(yearRow) - centre(span)) });
      }
    }
  }
  const unique = candidates.filter((candidate, index) => candidates.findIndex(other => other.yearRow === candidate.yearRow && other.span === candidate.span) === index);
  assert.equal(unique.length, 1, `${end}: one printed month/day/year column matching the wave end is required (found ${unique.length})`);
  const [{ yearRow, monthRow, span, startDay }] = unique;
  return { start: isoDate(year, month - 1, startDay), end, startRow: span, yearRow, monthRow, centre: centre(yearRow) };
}
function sampleOf(rows) {
  const hits = rows.flatMap(row => {
    const match = row.text.match(/\bsample\s+size\b\s*[:;,.]?\s*([\d.,]+)\s+(?:respondents|voters|people)\b/i);
    if (!match) return [];
    assert(/^\d+$|^\d{1,3}(?:[.,]\d{3})+$/.test(match[1]), `sample size not printed plainly: ${row.text}`);
    return [Number(match[1].replace(/[.,]/g, ""))];
  });
  assert(new Set(hits).size <= 1, "printed sample sizes conflict");
  return hits[0] ?? null;
}
export function loadNielsenNewspapers(root) {
  return DEFINITIONS.map(def => {
    const directory = ".build/historical-poll-src/nielsen-print";
    const publishedRows = readObservations(path.join(root, directory, `${def.end}-publication.json`));
    const rows = readObservations(path.join(root, directory, `${def.end}-table.json`));
    const published = publicationDate(publishedRows);
    assert.equal(published, def.pdf.match(/_(\d{4}-\d{2}-\d{2})_/)[1], `${def.end}: printed publication and retained filename differ`);
    const pdf = path.join(root, def.pdf);
    assert.equal(fs.readFileSync(pdf).subarray(0, 5).toString(), "%PDF-", `${def.pdf}: not a PDF`);
    const fieldwork = periodOf(rows, def.end);
    const documentUrl = `https://www.newspapers.com/image/${def.id}/`;
    return {
      id: `newspapers/${def.id}`,
      title: def.title,
      publisher: def.publisher,
      date: published,
      url: articleLink(def.pdf),
      file: def.pdf,
      documentUrl,
      pdfSha256: crypto.createHash("sha256").update(fs.readFileSync(pdf)).digest("hex"),
      receiptPath: `${directory}/${def.end}-table.json`,
      receipt: { kind: BY_KIND },
      rows,
      fieldwork,
      sample: sampleOf(rows),
      text: [...publishedRows, ...rows].map(row => row.text).join("\n"),
    };
  });
}
export function newspaperVoteProof(doc, field, value) {
  const labels = { alp: "Labor", lnp: "Coalition", grn: "Greens", onp: "PH One Nation" };
  const row = doc.rows.find(row => row.text.trim() === labels[field] && row.y > doc.fieldwork.yearRow.y);
  if (!row) return null;
  const matches = doc.rows.filter(cell => Number(cell.text.trim()) === value && Math.abs(middle(cell) - middle(row)) < .016 && Math.abs(centre(cell) - doc.fieldwork.centre) < .03);
  assert.equal(matches.length, 1, `${field}=${value}: one current-date-column printed vote cell is required (found ${matches.length})`);
  return { value, row: row.text, cell: matches[0], period: doc.fieldwork };
}
