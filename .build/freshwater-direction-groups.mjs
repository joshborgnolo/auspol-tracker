#!/usr/bin/env node
/* Freshwater Strategy's national direction by group, into data/freshwater-direction-groups.json.

   Every national workbook of theirs breaks "is Australia heading in the right direction, or the wrong direction?" down
   by sex, age, income, state and vote. A workbook is read from where it is kept:

     .build/freshwater-issues-src/      the five to May 2026
     .build/freshwater-src/             the national polls of the leaders since (freshwater-workbooks.mjs finds them)
     .build/freshwater-direction-src/   any other poll whose row in polls.json's direction list links a workbook, fetched here
                                        once. The infrastructure investors' poll of August 2026 asked nothing of the leaders,
                                        so the finder passes it over

   A table is filed only against the poll's own row in polls.json, and only when its total rounds to that row's figures.
   A figure on file never changes by itself (--accept takes a correction). Columns are named by their own headings, and a
   heading nobody has mapped is left out and named.

   Usage: node .build/freshwater-direction-groups.mjs [--check] [--accept]
   Last line: FWDIR_STATUS {json}. Run every day by direction-groups-update.mjs. */
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { writeAtomic } from "./extract-common.mjs";
import { CACHE, modernWorkbookData, xlsxRows } from "./extract-freshwater-issues.mjs";
import { readIndex } from "./freshwater-workbooks.mjs";
import { columnsOf } from "./leader-subgroups-freshwater.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, "..");
const LIB_MODE = !process.argv[1] || path.resolve(process.argv[1]) !== fileURLToPath(import.meta.url);
export const STORE = path.join(ROOT, "data", "freshwater-direction-groups.json");
const OWN = path.join(HERE, "freshwater-direction-src"), NEWER = path.join(HERE, "freshwater-src");
const ABOUT = "Freshwater Strategy's national direction question by group, read out of its own workbooks by .build/freshwater-direction-groups.mjs. Keyed by the poll's date in polls.json's direction list; r, w, u are the shares saying right direction, wrong direction and unsure. Never hand-edit.";
const ROWS = { "Right direction": "r", "Wrong direction": "w", Unsure: "u" };
const tenth = (share) => Math.round(share * 1000) / 10;

/* one workbook's table: { total, dims }, each cell { r, w, u } */
export function directionTable(tables, where, notice = () => {}) {
  const starts = tables.flatMap((row, i) => (/\bAustralia\b.*heading in the right direction/i.test(String(row?.A || "")) && tables[i + 1]?.B === "Total" ? [i] : []));
  if (starts.length !== 1) throw new Error(`${where}: ${starts.length || "no"} tables of the national direction by group`);
  const [at] = starts, header = tables[at + 1], rows = {};
  if (!/\bAustralia\b/.test(tables[at].A)) throw new Error(`${where}: the direction question isn't about Australia`);
  for (let i = at + 2; ROWS[tables[i]?.A]; i++) rows[ROWS[tables[i].A]] = tables[i];
  if (Object.keys(rows).length !== 3) throw new Error(`${where}: answers changed`);
  const cell = (column, label) => {
    const v = ["r", "w", "u"].map((k) => rows[k][column]);
    if (v.some((x) => typeof x !== "number" || x < 0 || x > 1) || Math.abs(v.reduce((a, b) => a + b, 0) - 1) > 1e-4) throw new Error(`${where} ${label}: not shares of one`);
    return { r: tenth(v[0]), w: tenth(v[1]), u: tenth(v[2]) };
  };
  const dims = {};
  for (const g of columnsOf(header, where, notice, ["gender", "age"])) (dims[g.dimension] ||= {})[g.label] = cell(g.column, g.label);
  return { total: cell("B", "total"), dims };
}

async function fetchBuffer(url) {
  const r = await fetch(url, { headers: { "user-agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(60_000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}

export async function run({ rows = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "polls.json"), "utf8")).direction.filter((d) => d.pollster === "Freshwater"),
  previous = fs.existsSync(STORE) ? JSON.parse(fs.readFileSync(STORE, "utf8")) : { waves: {} }, get = fetchBuffer, own = OWN, newer = NEWER,
  read = (file) => xlsxRows(file, "Tables"), write = !process.argv.includes("--check"), accept = process.argv.includes("--accept") } = {}) {
  const added = [], problems = [], unknown = [], warnings = [], notice = (x) => { if (!unknown.includes(x)) unknown.push(x); };
  /* the workbooks on file, by the last day of fieldwork */
  const books = new Map();
  for (const m of Object.values(modernWorkbookData(CACHE).metadata)) books.set(m.fieldworkEnd, { file: path.join(CACHE, m.workbookCache), url: m.workbookUrl, sha256: m.workbookSha256 });
  for (const b of readIndex(newer).workbooks) books.set(b.date, { file: path.join(newer, b.workbookCache), url: b.workbookUrl, sha256: b.workbookSha256 });
  let kept = false;
  for (const row of rows) {
    if (books.has(row.date) || !/^https:\/\/freshwaterstrategy\.com\/wp-content\/uploads\/[^"'\s<>]+\.xlsx$/.test(row.url || "")) continue;
    const file = path.join(own, `${row.date}-workbook.xlsx`);
    if (!fs.existsSync(file)) {
      let buffer;
      try { buffer = await get(row.url); } catch (e) { warnings.push(`${row.date}: the workbook wouldn't open (${String(e?.message || e).slice(0, 100)})`); continue; }
      if (buffer.subarray(0, 2).toString() !== "PK") { warnings.push(`${row.date}: what came back isn't a workbook`); continue; }
      if (!write) { warnings.push(`${row.date}: a workbook is there to file`); continue; }
      fs.mkdirSync(own, { recursive: true }); fs.writeFileSync(file, buffer); kept = true;
    }
    books.set(row.date, { file, url: row.url, sha256: createHash("sha256").update(fs.readFileSync(file)).digest("hex") });
  }
  const waves = {};
  for (const [date, book] of [...books].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const row = rows.find((d) => d.date === date), where = `Freshwater ${date}`, old = previous.waves[date];
    try {
      const { total, dims } = directionTable(read(book.file), where, notice);
      if (!row) { problems.push(`${where}: asked the national direction (${total.r} right, ${total.w} wrong) and has no row in polls.json's direction list`); continue; }
      for (const [k, name] of [["r", "right"], ["w", "wrong"], ["u", "unsure"]]) if (Math.abs(total[k] - row[name]) > 0.55) throw new Error(`${where}: ${name} is ${total[k]} in the workbook and ${row[name]} in polls.json`);
      const wave = { dateStart: row.dateStart, src: { url: book.url, workbook: path.relative(ROOT, book.file), sha256: book.sha256 }, total, dims };
      if (old && !accept && JSON.stringify([old.total, old.dims]) !== JSON.stringify([total, dims])) throw new Error(`${where}: figures on file have changed`);
      if (!old) added.push(date);
      waves[date] = wave;
    } catch (e) { problems.push(String(e?.message || e).slice(0, 240)); if (old) waves[date] = old; }
  }
  for (const [date, old] of Object.entries(previous.waves)) if (!waves[date]) { waves[date] = old; if (!books.has(date)) problems.push(`Freshwater ${date}: on file with no workbook`); }
  const store = { _about: ABOUT, waves: Object.fromEntries(Object.entries(waves).sort((a, b) => (a[0] < b[0] ? -1 : 1))) }, text = JSON.stringify(store, null, 1) + "\n";
  const changed = kept || !fs.existsSync(STORE) || fs.readFileSync(STORE, "utf8") !== text;
  if (write && changed) writeAtomic(STORE, text);
  return { store, changed, added, problems, unknown, warnings };
}

if (!LIB_MODE) run().then(({ store, ...r }) => {
  for (const x of [...r.warnings, ...r.problems]) console.log(`warning ${x}`);
  console.log(`FWDIR_STATUS ${JSON.stringify({ waves: Object.keys(store.waves).length, ...r })}`);
  if (r.problems.length) process.exitCode = 1;
}).catch((e) => { console.error(e); process.exit(1); });
