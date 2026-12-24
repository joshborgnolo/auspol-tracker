import assert from "node:assert/strict";
import fs from "node:fs";
import { gallupDownloadPdf } from "./early-gallup-table-sources.mjs";

const manifest = JSON.parse(fs.readFileSync(".build/later-gallup-voting-sources.json", "utf8"));
const closingCycle = { "1969": "1972", "1972": "1974", "1983": "1984", "1984": "1987" };
const waves = new Map(manifest.waves.map((w) => [`${closingCycle[w.cycle]}|${w.firm}|${w.date}`, { ...w, cycle: closingCycle[w.cycle] }]));
export const LATER_VOTING_COUNT = waves.size;

export function laterVotingSource(cycle, firm, date) {
  const w = waves.get(`${cycle}|${firm}|${date}`);
  if (!w) return null;
  const s = w.source;
  return {
    published: s.published || w.published || null,
    sourceNote: [w.note, `Evidence: ${s.title}, ${s.publisher}${s.published ? `, ${s.published}` : ""}.`].filter(Boolean).join(" "),
    sources: [
      { url: s.url, label: s.title, publisher: s.publisher },
      { url: gallupDownloadPdf(s.articleId), label: "Self-hosted PDF (original source scan)", publisher: s.publisher },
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
