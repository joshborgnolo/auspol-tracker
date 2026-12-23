/* Fill effective n from the exact-wave methodology document already filed for
   a final poll. A printed effective n is evidence; a weighting efficiency is
   NOT silently converted into one. HTML links and documents without an
   explicit effective sample stay undisclosed, including YouGov's final 2025
   wave whose current methodUrl is the 11–15 April statement, not its own.

   node .build/imports/enrich-final-sampleeff.mjs [--apply]
   Read-only by default. With --apply, rewrites final-poll-methods.json and
   caches each statement whose printed effective n is used. */
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import os from "node:os";
import assert from "node:assert/strict";
import { writeAtomic } from "../extract-common.mjs";

const FILE = "data/final-poll-methods.json", SRC = ".build/final-sampleeff-src";
const APPLY = process.argv.includes("--apply"), FORCE = process.argv.includes("--force");
const ONLY = process.argv.find((a) => a.startsWith("--house="))?.split("=")[1] || null;
const methods = JSON.parse(fs.readFileSync(FILE, "utf8"));
const links = JSON.parse(fs.readFileSync("data/final-poll-links.json", "utf8")).polls;
const slug = (p) => `${p.year}-${p.firm.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
const compact = (s) => String(s || "").replace(/\s+/g, " ").trim();
function effectiveOf(text) {
  const lines = String(text).split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = compact(lines.slice(i, i + 4).join(" "));
    if (!/effective\s+(?:sample|number of|n\b)|effective\s+sample\s+size/i.test(line)) continue;
    if (/margin of error.*effective sample size|effective sample size.*margin of error/i.test(line)) continue;
    const m = line.match(/(?:effective\s+sample(?:\s+size)?|effective\s+number\s+of\s+(?:respondents|interviews))[^\d]{0,95}(\d[\d,]{2,})/i);
    if (!m) continue;
    const n = Number(m[1].replace(/,/g, ""));
    if (n > 20 && n <= 500000) return { n, quote: line };
  }
  return null;
}
function essentialPeriodRow(text, link) {
  // Each printed row has publish / field-start / field-end then raw n, efficiency,
  // effective n and the margin. Match BOTH dates; no arithmetic is performed.
  if (!link?.fieldStart || !link?.fieldEnd) return null;
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const stamp = (iso) => { const [y, m, d] = iso.split("-").map(Number); return `${d}-${MON[m - 1]}-${String(y).slice(2)}`; };
  const start = stamp(link.fieldStart), end = stamp(link.fieldEnd);
  const period = new RegExp("(?:^|\\s)" + start.replace(/-/g, "\\-") + "\\s+" + end.replace(/-/g, "\\-") + "(?=\\s)");
  for (const line of String(text).split(/\r?\n/).map(compact).filter(Boolean)) {
    if (!period.test(line)) continue;
    const m = line.match(/\b(\d[\d,]*)\s+\S+%\s+(\d[\d,]*)\s+(?:[-+−±±][\d.]+)%/);
    if (m) return { n: Number(m[2].replace(/,/g, "")), quote: `Essential exact-period row: ${start} to ${end}: ${line}` };
  }
  return null;
}
function pdfText(buf) {
  const file = path.join(os.tmpdir(), `auspol-final-sample-${process.pid}.pdf`);
  fs.writeFileSync(file, buf);
  try {
    for (const bin of ["pdftotext", "/opt/homebrew/bin/pdftotext", "/usr/local/bin/pdftotext", "/usr/bin/pdftotext"]) {
      try { return execFileSync(bin, ["-layout", file, "-"], { encoding: "utf8", maxBuffer: 32 * 1024 * 1024, timeout: 30000 }); }
      catch (e) { if (e.code !== "ENOENT") throw e; }
    }
  } finally { fs.rmSync(file, { force: true }); }
  throw new Error("pdftotext not installed");
}
const getText = async (row) => {
  const cached = path.join(SRC, slug(row) + ".txt");
  if (!FORCE && fs.existsSync(cached)) return fs.readFileSync(cached, "utf8");
  const response = await fetch(row.methodUrl, { signal: AbortSignal.timeout(45000), headers: { "User-Agent": "auspol-tracker sample-evidence/1.0" } });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return pdfText(Buffer.from(await response.arrayBuffer()));
};
const changes = [], report = [];
for (const row of methods.polls) {
  if (ONLY && row.firm !== ONLY) continue;
  if (row.sampleEff != null && !FORCE) continue;
  // The standard APC statement linked here is 11–15 April, NOT the final wave.
  if (row.year === 2025 && row.firm === "YouGov") continue;
  if (!/\.pdf(?:$|\?)/i.test(row.methodUrl || "")) continue;
  try {
    const text = await getText(row);
    const link = links.find((l) => l.year === row.year && l.firm === row.firm);
    const found = (row.firm === "Essential" ? essentialPeriodRow(text, link) : null) || effectiveOf(text);
    if (!found) { report.push(`${row.year} ${row.firm}: no printed effective n (${row.methodUrl || "no PDF"})`); continue; }
    if (APPLY) {
      row.sampleEff = found.n;
      row.sampleEffQuote = found.quote;
      fs.mkdirSync(SRC, { recursive: true });
      writeAtomic(path.join(SRC, slug(row) + ".txt"), text);
    }
    changes.push({ year: row.year, firm: row.firm, sampleEff: found.n, quote: found.quote });
  } catch (e) { report.push(`${row.year} ${row.firm}: ${e.message}`); }
}
console.log(JSON.stringify({ apply: APPLY, filled: changes, unavailable: report }, null, 2));
if (APPLY && changes.length) writeAtomic(FILE, JSON.stringify(methods, null, 2) + "\n");
const newspoll = methods.polls.find((p) => p.year === 2025 && p.firm === "Newspoll");
const demosau = methods.polls.find((p) => p.year === 2025 && p.firm === "DemosAU");
const essential = methods.polls.find((p) => p.year === 2025 && p.firm === "Essential");
assert.equal(newspoll.sampleEff, 980);
assert.equal(demosau.sampleEff, 2871);
assert.equal(essential.sampleEff, 1847);
export { effectiveOf };
