import fs from "node:fs";
import { GALLUP_DOWNLOAD_DIR, gallupDownloadPdf } from "./early-gallup-table-sources.mjs";

const waves = JSON.parse(fs.readFileSync(".build/gallup-1956-1968-sources.json", "utf8"));
const closingCycle = { "1955": "1958", "1958": "1961", "1961": "1963", "1963": "1966", "1966": "1969" };
export const GAP_WAVES = waves.map((w) => ({ ...w, cycle: closingCycle[w.cycle] }));
export const GAP_SOURCES = new Map(GAP_WAVES.map((w) => [`${w.cycle}|${w.firm}|${w.date}`, w]));

export function gapGallupSource(cycle, firm, date) {
  const w = GAP_SOURCES.get(`${cycle}|${firm}|${date}`);
  if (!w) return null;
  const s = w.source;
  /* a poll no page prints: its link is the database it came from (data/poll-source-links.json) */
  if (!s) return { sourceNote: w.note, sources: [] };
  return {
    // a table Morgan put up years later has the day it went up (tableDated), which is not the poll's own publication
    ...(s.published ? { published: s.published } : {}),
    sourceNote: [w.note, `Evidence: ${s.title}, ${s.publisher}${s.published || s.tableDated ? `, ${s.published || s.tableDated}` : ""}.`].filter(Boolean).join(" "),
    sources: [
      { url: s.url, label: s.title, publisher: s.publisher },
    ],
  };
}
