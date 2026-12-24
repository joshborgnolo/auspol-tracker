import assert from "node:assert/strict";
import fs from "node:fs";
import { publicCopy } from "./poll-articles.mjs";

const manifest = JSON.parse(fs.readFileSync(".build/later-gallup-voting-sources.json", "utf8"));
const closingCycle = { "1969": "1972", "1972": "1974", "1980": "1983", "1983": "1984", "1984": "1987" };
const waves = new Map(manifest.waves.map((w) => [`${closingCycle[w.cycle]}|${w.firm}|${w.date}`, { ...w, cycle: closingCycle[w.cycle] }]));
export const LATER_VOTING_COUNT = waves.size;

const day = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export function laterVotingSource(cycle, firm, date) {
  const w = waves.get(`${cycle}|${firm}|${date}`);
  if (!w) return null;
  const s = w.source, copy = w.ourCopy, ours = copy && publicCopy(copy.file);
  // Morgan's web tables went up in 1998: that is the page's date, never the poll's
  const web = /^roymorgan-/.test(s.articleId);
  return {
    // a later table's date isn't the poll's publication either
    published: (web || s.laterTable ? null : s.published) || w.published || null,
    sourceNote: [w.note, `Evidence: ${s.title}, ${s.publisher}${s.published ? (web ? `, as its website had it on ${s.published}` : `, ${s.published}`) : ""}.`].filter(Boolean).join(" "),
    sources: [
      { url: s.url, label: copy ? `The Bulletin, ${day(s.published)}${s.page ? `, page ${s.page}` : ""} (National Library of Australia)` : s.title, publisher: s.publisher },
      // where the page we host is a later table, its own address stands beside it
      ...(copy && copy.url !== s.url ? [{ url: copy.url, label: `The Bulletin's later table, ${day(copy.published)} (National Library of Australia)`, publisher: s.publisher }] : []),
      ...(ours ? [{ url: ours, label: `Our copy of The Bulletin's page, ${day(copy.published)} (PDF)`, publisher: s.publisher }] : []),
    ],
  };
}

export function checkLaterVotingSourceRows(cyclePolls) {
  for (const [cycle, rows] of Object.entries(cyclePolls)) for (const row of rows) if (laterVotingSource(cycle, row.firm, row.date)) {
    const w = waves.get(`${cycle}|${row.firm}|${row.date}`);
    for (const key of ["alp", "lnp", "oth", "dem", "dlp"]) assert.equal(row[key] ?? null, w[key] ?? null, `${cycle}|${row.date}: evidence-only join changed ${key}`);
    if (row.sample != null) assert.equal(row.sample, w.sample, `${cycle}|${row.date}: evidence-only join changed sample`);
    if (row.dateStart != null) assert.equal(row.dateStart, w.dateStart, `${cycle}|${row.date}: evidence-only join changed dateStart`);
  }
}
