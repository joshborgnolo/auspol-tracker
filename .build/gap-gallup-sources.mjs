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
  return {
    published: s.published,
    sourceNote: [w.note, `Evidence: ${s.title}, ${s.publisher}${s.published ? `, ${s.published}` : ""}.`].filter(Boolean).join(" "),
    sources: [
      { url: s.url, label: s.title, publisher: s.publisher },
      { url: gallupDownloadPdf(s.articleId), label: "Self-hosted PDF (original source scan)", publisher: s.publisher },
    ],
  };
}
