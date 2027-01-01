/* poll-publishers.mjs – who published each pollster's polls, and when, from data/pollster-sources.csv: by the name the
   site prints on the poll, rows of { from, to, papers, said, access }. papers are spelt as the links' names spell them
   ("SMH"), with "self" for a pollster that published its own; said is how a sentence names them. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseCsv } from "./build-trove-leadership.mjs";

const FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data", "pollster-sources.csv");
let table;
export function publishers() {
  if (table) return table;
  const [head, ...cells] = parseCsv(fs.readFileSync(FILE, "utf8"));
  table = {};
  for (const c of cells) {
    const r = Object.fromEntries(head.map((k, i) => [k, c[i]]));
    for (const name of r.site_names.split("|")) (table[name] ??= []).push({ from: r.from, ...(r.to ? { to: r.to } : {}), papers: r.papers.split("|"),
      ...(r.papers_said ? { said: r.papers_said, access: r.original_access } : {}) });
  }
  return table;
}
