/* Add the past term's YouGov undecided readings that YouGov's own APC
   statements print to data/undecided-history.json (the sitting term's rows
   take theirs in data/polls.json, filed by extract-sampleeff.mjs).

   Each reading is read at run time off the statement's committed pdftotext
   cache (.build/sampleeff-src/) by the same parser the live pass uses
   (apc-undecided.mjs), and must match the figure and basis pinned here, so
   a parser change that would alter a filed reading fails instead of
   writing. Checked 2026-12-21 against every cached YouGov statement whose
   fieldwork falls in the 2022–25 term:
     Public Data, 1–5 Dec 2023: 7% after a leaner (already in the history)
     14–19 Mar 2025: 8%, Don't know asked once (added)
     28 Mar–3 Apr 2025: 10%, asked once (added)
     11–15 Apr 2025: forced choice, no undecided option (added as "none")
     1–29 Apr 2025 Public Data: no undecided option (no matching poll row)
   Dry-run by default; --apply writes, and is a no-op when nothing is new.
   Rebuild the model afterwards: node .build/build-undecided-history.mjs */
import { readFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";
import { parseUndecidedHandling } from "../apc-undecided.mjs";

const APPLY = process.argv.includes("--apply");
const CACHE = ".build/sampleeff-src/";
export const READINGS = [
  { file: "yougov-YouGov_Polling_Methodolology_Statement_210325_5l8xWe9_pdf.txt", start: "2025-03-14", end: "2025-03-19", n: 1500, und: 8, basis: "first" },
  { file: "yougov-YouGov_Polling_Methodolology_Statement_040425_lu1SUgb_pdf.txt", start: "2025-03-28", end: "2025-04-03", n: 1622, und: 10, basis: "first" },
  { file: "yougov-YouGov_Polling_Methodolology_Statement_180425_ekPXPCO_pdf.txt", start: "2025-04-11", end: "2025-04-15", n: 1506, und: null, basis: "none" },
];

export function readingWave(r) {
  const txt = readFileSync(CACHE + r.file, "utf8");
  const u = parseUndecidedHandling(txt);
  if (!u || u.error) throw new Error(`${r.file}: ${u ? u.error : "no undecided row"}`);
  const basis = u.value == null ? "none" : u.basis;
  if (u.value !== r.und || basis !== r.basis) throw new Error(`${r.file}: statement reads ${u.value} ${basis}, pinned ${r.und} ${r.basis}`);
  /* "none" only where the statement says there was no undecided option */
  if (basis === "none" && !/forced choice|not (?:given|an option)/i.test(u.quote)) throw new Error(`${r.file}: no figure, but an undecided option was offered`);
  const fw = txt.match(/Fieldwork dates\s+(.+)/i)?.[1].trim();
  const sample = +(txt.match(/^\s*Sample size\s+([0-9,]+)/im)?.[1] || "").replace(/,/g, "");
  if (sample !== r.n) throw new Error(`${r.file}: statement sample ${sample}, pinned ${r.n}`);
  return { house: "YouGov", start: r.start, end: r.end, n: r.n, und: r.und, basis, basisConf: "documented",
    quote: `How were undecided voters handled? ${u.quote}`,
    src: `YouGov's APC methodology statement (fieldwork ${fw}), cached at ${CACHE}${r.file}` };
}

if (process.argv[1] && process.argv[1].endsWith("backfill-yougov-undecided-history.mjs")) {
  const D = JSON.parse(readFileSync("data/undecided-history.json", "utf8"));
  let added = 0, same = 0;
  for (const r of READINGS) {
    const w = readingWave(r);
    const other = D.waves.find((x) => x.house === "YouGov" && x.end === w.end);
    if (other) {
      if (other.und !== w.und || other.basis !== w.basis) throw new Error(`existing wave differs at YouGov ${w.end}: ${other.und} ${other.basis} vs ${w.und} ${w.basis}`);
      same++; continue;
    }
    D.waves.push(w);
    added++;
    console.log(`  + YouGov ${w.end}: ${w.und ?? "–"} (${w.basis})`);
  }
  D.waves.sort((a, b) => a.end === b.end ? a.house.localeCompare(b.house) : a.end.localeCompare(b.end));
  console.log(`${APPLY ? "APPLY" : "dry-run"}: ${READINGS.length} readings, ${added} new, ${same} already present`);
  if (APPLY && added) {
    writeAtomic("data/undecided-history.json", JSON.stringify(D, null, 1) + "\n");
    console.log(`wrote data/undecided-history.json (${D.waves.length} waves); rebuild the history model next`);
  }
}
