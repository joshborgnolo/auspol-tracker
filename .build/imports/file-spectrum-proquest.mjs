#!/usr/bin/env node
/* Spectrum's 1983 and 1984 polls as The Age and The Sydney Morning Herald reported them: four front pages the owner
   saved from ProQuest by hand on 30 December 2026. Each reprints The Australian's figures, so no figure, date, or
   sample on a row changes. Copies the saved PDFs from ~/Downloads if they aren't filed yet. Idempotent.
     node .build/imports/file-spectrum-proquest.mjs [--apply] */
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import os from "node:os";
import { writeAtomic } from "../atomic-write.mjs";

const apply = process.argv.includes("--apply"), DIR = ".build/poll-articles/Spectrum articles";
const PAGES = [
  { file: "Spectrum_Age_1983-02-21_page-1.pdf", saved: "February_21,_1983_(Page_1_of_4.pdf", id: "2521207943", paper: "The Age", on: "21 February 1983", rows: [[1983, "1983-02-16"]] },
  { file: "Spectrum_SMH_1983-02-23_page-1.pdf", saved: "February_23,_1983_(Page_1).pdf", id: "3389403326", paper: "The Sydney Morning Herald", on: "23 February 1983", rows: [[1983, "1983-02-20"], [1983, "1983-02-16"]] },
  { file: "Spectrum_Age_1984-11-15_page-1.pdf", saved: "November_15,_1984_(Page_1_of_6.pdf", id: "2521146584", paper: "The Age", on: "15 November 1984", rows: [[1984, "1984-11-11"], [1984, "1984-11-04"]] },
  { file: "Spectrum_Age_1984-11-21_page-1.pdf", saved: "November_21,_1984_(Page_1_of_8.pdf", id: "2564093256", paper: "The Age", on: "21 November 1984", rows: [[1984, "1984-11-18"]] },
];
const D = JSON.parse(readFileSync("data/polls.json", "utf8")), A = JSON.parse(readFileSync(".build/poll-articles/addresses.json", "utf8")), log = [];
for (const p of PAGES) {
  const to = `${DIR}/${p.file}`, at = `https://www.proquest.com/docview/${p.id}`;
  if (!existsSync(to)) { log.push(`file ${p.file}`); if (apply) { mkdirSync(DIR, { recursive: true }); copyFileSync(`${os.homedir()}/Downloads/${p.saved}`, to); } }
  A[p.file] = at;
  for (const [, date] of p.rows) {
    const found = Object.values(D.cyclePolls).flat().filter((r) => r.firm === "Spectrum" && r.date === date);
    if (found.length !== 1) throw new Error(`${date}: ${found.length} Spectrum rows`);
    const r = found[0];
    // a past poll shows its own address (the build adds our copy beside it) and any other page filed as our copy
    const ours = `https://auspoltracker.com/poll-articles/${p.file}`;
    if (r.url === at || (r.sources || []).some((s) => s.url === ours)) continue;
    if (!r.url) r.url = at;
    else r.sources = [...(r.sources || []), { label: "Self-hosted article PDF", url: ours, publisher: p.paper }];
    log.push(`${date}: ${p.paper}, ${p.on}`);
  }
}
console.log(log.join("\n") || "nothing to do");
if (apply) {
  writeAtomic(".build/poll-articles/addresses.json", JSON.stringify(Object.fromEntries(Object.entries(A).sort(([a], [b]) => (a < b ? -1 : 1))), null, 1) + "\n");
  writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
}
