#!/usr/bin/env node
// Import Resolve's annual all-politician likeability tables from their cited
// SMH Datawrapper charts. Early-year prose entries are explicitly partial.
// Dry-run by default; --apply writes data/resolve-likeability.json.
import { readFileSync } from "node:fs";
import { dwTable } from "./resolve-article-read.mjs";
import { annualRowsOf, personOf } from "./resolve-likeability-lib.mjs";
import { writeAtomic } from "./atomic-write.mjs";

const A2023 = "https://www.smh.com.au/politics/federal/wong-tops-list-of-popular-politicians-and-a-former-hero-now-comes-last-20231227-p5ett8.html";
const A2024 = "https://www.smh.com.au/politics/federal/the-pollies-we-like-to-like-and-the-ones-we-love-to-hate-20241219-p5kzt8.html";
const A2024_RETRO = "https://www.smh.com.au/politics/federal/voter-perceptions-of-albanese-and-dutton-are-set-in-cement-let-s-shake-things-up-fellas-20241224-p5l0k9.html";
const A2025 = "https://www.smh.com.au/politics/federal/pauline-hanson-barnaby-joyce-zoom-up-the-politicians-likeability-ladder-20251229-p5nqg4.html";
const A2026 = "https://www.smh.com.au/politics/federal/independent-helen-haines-crowned-australia-s-most-popular-mp-as-albanese-crashes-to-equal-last-20261226-p61mjh.html";

const WAVES = [
  { year: 2021, coverage: "retrospective-selection", coverageNote: "Three politicians explicitly recalled in the 2023 SMH article; not a complete ranking.", sources: [A2023] },
  { year: 2022, fieldworkEnd: "2022-12-04", coverage: "retrospective-selection", coverageNote: "Four politicians explicitly recalled in the 2023 and 2024 SMH articles; not a complete ranking.", sources: [A2023, A2024, A2024_RETRO] },
  { year: 2023, fieldworkEnd: "2023-12-03", sample: 1605, published: "2023-12-28T04:06", coverage: "published-selection", coverageNote: "Twenty federal figures from the SMH article and its charts; 40 political figures were shown to respondents, so this is not a complete ranking.", sources: [A2023], charts: ["BSeqe/4", "izJbQ/2", "913wP/1"], exclude: ["annastacia-palaszczuk"] },
  { year: 2024, fieldworkStart: "2024-12-04", fieldworkEnd: "2024-12-08", sample: 1606, published: "2024-12-29T05:00", coverage: "published-datawrapper-table", coverageNote: "The complete 34-person SMH chart; the article says 60 political figures were shown to respondents.", sources: [A2024], charts: ["sNvDx/2"] },
  { year: 2025, fieldworkStart: "2025-12-02", fieldworkEnd: "2025-12-07", sample: 1606, published: "2025-12-31T04:00", coverage: "published-datawrapper-table", coverageNote: "The complete 54-person pre-Bondi SMH chart. The later 1010-person post-Bondi wave is separate.", sources: [A2025], charts: ["MYV2a/2"] },
  { year: 2026, fieldworkStart: "2026-12-01", fieldworkEnd: "2026-12-05", sample: 2250, marginOfError: 2.1, published: "2026-12-26T05:00", coverage: "published-datawrapper-table", coverageNote: "The complete 51-person SMH chart.", sources: [A2026], charts: ["oH5sY/1"] },
];

const EXTRA = [
  [2021, "Anthony Albanese", "ALP", -7, null, "The survey two years ago found Albanese had a net rating of minus 7 per cent, but this did not prevent him winning the election in May 2022."],
  [2021, "Scott Morrison", "LIB", -6, null, "Morrison had a rating of minus 6 per cent in the survey before the last election."],
  [2021, "Josh Frydenberg", "LIB", 3, null, "A similar Resolve Political Monitor two years ago found that then-treasurer Josh Frydenberg had a net likeability of 3 per cent."],
  [2022, "Anthony Albanese", "ALP", 34, null, "Prime Minister Anthony Albanese slumping to minus 3 per cent in net likeability after soaring to 34 per cent just one year ago."],
  [2022, "Peter Dutton", "LIB", -14, null, "Dutton’s has improved from minus 14 to a not-exactly-stellar net likeability rating of zero in the same period."],
  [2022, "Jim Chalmers", "ALP", 11, null, "Treasurer Jim Chalmers had a strong rating of 11 per cent one year ago."],
  [2022, "Adam Bandt", "GRN", -12, null, "Bandt has had a slight improvement in his net likeability from minus 12 per cent one year ago to minus 10 per cent in December."],
  [2023, "Jim Chalmers", "ALP", 0, 63, "Treasurer Jim Chalmers had a strong rating of 11 per cent one year ago but has lost some of his popularity as voters have felt the impact of rising interest rates and costs, cutting his net rating to zero. He is familiar to 63 per cent of voters."],
  [2023, "Richard Marles", "ALP", -1, 47, "Deputy Prime Minister and Defence Minister Richard Marles has a net rating of minus 1 per cent and is familiar to 47 per cent of voters."],
  [2023, "Sussan Ley", "LIB", -5, null, "Deputy Liberal leader Sussan Ley has a net likeability of minus 5 per cent."],
  [2023, "David Littleproud", "NAT", -4, null, "Nationals leader David Littleproud has a rating of minus 4 per cent."],
  [2023, "Adam Bandt", "GRN", -10, null, "Bandt has had a slight improvement in his net likeability from minus 12 per cent one year ago to minus 10 per cent in December."],
];

const EXPECTED = { 2021: 3, 2022: 4, 2023: 20, 2024: 34, 2025: 54, 2026: 51 };
const APPLY = process.argv.includes("--apply");

async function table(id) {
  const r = await fetch(`https://datawrapper.dwcdn.net/${id}/dataset.csv`);
  if (!r.ok) throw new Error(`${id}: HTTP ${r.status}`);
  return dwTable(await r.text());
}

function merge(rows, incoming) {
  for (const r of incoming) {
    const old = rows.find((x) => x.id === r.id);
    if (!old) { rows.push(r); continue; }
    if (old.net !== r.net || (old.familiarity != null && r.familiarity != null && old.familiarity !== r.familiarity))
      throw new Error(`${r.id}: conflicting annual figures ${old.net}/${r.net}`);
    if (old.familiarity == null && r.familiarity != null) old.familiarity = r.familiarity;
  }
}

const out = { _about: "Resolve Political Monitor annual net likeability (positive minus negative view), not its separate good/poor performance question. Generated by .build/import-resolve-likeability.mjs from SMH articles and their Datawrapper tables. Early years and 2023 are deliberately partial as their published tables/prose are partial. Canonical names and parties retain printedName/printedParty where upstream labels differ.",
  measure: "net-likeability", unit: "percentage-points", house: "Resolve", waves: [] };

for (const w of WAVES) {
  const rows = [];
  for (const id of w.charts || []) merge(rows, annualRowsOf(await table(id)));
  for (const [year, name, party, net, familiarity, evidence] of EXTRA.filter((x) => x[0] === w.year)) {
    const person = personOf(name);
    merge(rows, [{ ...person, party, net, familiarity, evidence }]);
  }
  const filtered = rows.filter((r) => !(w.exclude || []).includes(r.id)).sort((a, b) => b.net - a.net || a.name.localeCompare(b.name));
  if (filtered.length !== EXPECTED[w.year]) throw new Error(`${w.year}: ${filtered.length} rows, expected ${EXPECTED[w.year]}`);
  if (new Set(filtered.map((r) => r.id)).size !== filtered.length) throw new Error(`${w.year}: duplicate politician ids`);
  out.waves.push({ year: w.year,
    ...(w.fieldworkStart ? { fieldworkStart: w.fieldworkStart } : {}),
    ...(w.fieldworkEnd ? { fieldworkEnd: w.fieldworkEnd } : {}),
    ...(w.sample ? { sample: w.sample } : {}),
    ...(w.marginOfError ? { marginOfError: w.marginOfError } : {}),
    ...(w.published ? { published: w.published } : {}),
    coverage: w.coverage, coverageNote: w.coverageNote, sources: w.sources,
    charts: (w.charts || []).map((id) => `https://datawrapper.dwcdn.net/${id}/dataset.csv`), rows: filtered });
  console.log(`${w.year}: ${filtered.length} sourced figures`);
}

const json = JSON.stringify(out, null, 2) + "\n";
if (APPLY) {
  let before = "";
  try { before = readFileSync("data/resolve-likeability.json", "utf8"); } catch {}
  if (before !== json) writeAtomic("data/resolve-likeability.json", json);
  console.log("Wrote data/resolve-likeability.json");
} else console.log("Dry run; pass --apply to write data/resolve-likeability.json");
