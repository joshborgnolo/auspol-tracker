/* Archive-wide sample statement audit.

   node .build/imports/enrich-cycle-samples.mjs [--apply] [--force]

   Checks every row with a methodology/report link, current and every cycle.
   Only explicit, matching-wave numbers are filed, and only into missing fields.
   --check (default) reads and reports, writes nothing; --apply writes evidence.
   --force refreshes existing cached documents. No inferred effective n, ever.
*/
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { clean, pool, writeAtomic } from "../extract-common.mjs";
import { sampleEvidenceOf, fieldPeriodOf } from "./cycle-sample-evidence.mjs";

const APPLY = process.argv.includes("--apply"), FORCE = process.argv.includes("--force");
const D = JSON.parse(fs.readFileSync("data/polls.json", "utf8"));
const DAY = process.argv.find((a) => a.startsWith("--day="))?.split("=")[1] || null;
const candidates = [];
for (const [cycle, rows] of Object.entries(D.cyclePolls || {})) for (const p of rows) {
  const wave17 = p.firm === "YouGov" && p.date === "2017-12-10";
  if (DAY && p.date !== DAY) continue;
  if (p.firm === "Election" || (p.sample != null && p.sampleEff != null) || !(p.url || p.releaseUrl || p.methodUrl || wave17)) continue;
  candidates.push({ kind: "cycle", cycle, row: p,
    start: p.dateStart || null, end: p.date, key: `${cycle}|${p.firm}|${p.date}`,
    url: p.methodUrl || p.releaseUrl || p.url,
    ...(wave17 ? { url: "https://d25d2506sfb94s.cloudfront.net/cumulus_uploads/document/7f35zond0m/50AcresResults_171211_Wave17_w.pdf", published: "2017-12-12" } : {}),
  });
}
for (const p of D.polls) {
  if (!p.methodUrl || (p.sample != null && p.sampleEff != null)) continue;
  candidates.push({ kind: "current", cycle: "current", row: p,
    start: p.dateStart || null, end: p.date, key: `current|${p.pollster}|${p.date}`,
    url: p.methodUrl, published: p.published?.slice(0, 10) || null });
}
const cache = ".build/cycle-sample-src";
let seq = 0;
function pdfText(buf) {
  const file = path.join(os.tmpdir(), `auspol-cycle-sample-${process.pid}-${seq++}.pdf`);
  fs.writeFileSync(file, buf);
  try {
    for (const bin of ["pdftotext", "/opt/homebrew/bin/pdftotext", "/usr/local/bin/pdftotext", "/usr/bin/pdftotext"]) {
      try { return execFileSync(bin, ["-layout", file, "-"], { encoding: "utf8", maxBuffer: 32 * 1024 * 1024, timeout: 30000 }); }
      catch (e) { if (e.code !== "ENOENT") throw e; }
    }
    throw new Error("pdftotext not installed");
  } finally { fs.rmSync(file, { force: true }); }
}
async function readSource(c) {
  const cached = path.join(cache, crypto.createHash("sha1").update(c.url).digest("hex") + ".txt");
  if (!FORCE && fs.existsSync(cached)) return fs.readFileSync(cached, "utf8");
  const res = await fetch(c.url, { signal: AbortSignal.timeout(35000), headers: { "User-Agent": "auspol-tracker sample-evidence/1.0" } });
  if (!res.ok) throw new Error("HTTP " + res.status);
  const bytes = Buffer.from(await res.arrayBuffer());
  const text = bytes.subarray(0, 5).toString() === "%PDF-" ? pdfText(bytes) : clean(bytes.toString("utf8"));
  if (APPLY) {
    fs.mkdirSync(cache, { recursive: true });
    // Cache successful reads only: an inaccessible report must never blind a future read.
    fs.writeFileSync(cached, text.replace(/\u0000/g, ""));
  }
  return text;
}
function matchingPeriod(c, printed) {
  if (!printed) return c.start && c.end ? { start: c.start, end: c.end } : null;
  // The wave's end is the identity guard. An absent start may be filled from
  // the same printed period; a different known start or end is rejected.
  return printed.end === c.end && (!c.start || printed.start === c.start) ? printed : false;
}
const findings = [];
await pool(candidates, 4, async (c) => {
  const result = { ...c, cycle: c.cycle, house: c.kind === "current" ? c.row.pollster : c.row.firm,
    date: c.end, sourceUrl: c.url, status: "no-explicit-sample", evidence: null, reason: null };
  try {
    const text = await readSource(c);
    const period = matchingPeriod(c, fieldPeriodOf(text));
    if (period === false) { result.status = "different-wave"; result.reason = "printed fieldwork period does not match the row"; findings.push(result); return; }
    if (!period) { result.reason = "the document identifies no matching fieldwork period"; findings.push(result); return; }
    const evidence = sampleEvidenceOf(text);
    if (!Object.keys(evidence).length) { result.reason = "no raw or effective sample printed for this wave"; findings.push(result); return; }
    if (evidence.sample && evidence.sampleEff && evidence.sampleEff > evidence.sample * 1.05) {
      result.status = "guard"; result.reason = `effective sample ${evidence.sampleEff} exceeds raw sample ${evidence.sample}`;
      findings.push(result); return;
    }
    result.status = "evidence";
    result.evidence = evidence;
    result.start = period.start;
    result.published = c.published || c.row.published || null;
    findings.push(result);
  } catch (e) { result.status = "unreadable"; result.reason = e.message; findings.push(result); }
});
const evidence = {};
const beforeLive = new Map(D.polls.map((p) => [`${p.pollster}|${p.date}`, `${p.sample}|${p.sampleEff}`]));
const changes = [];
for (const f of findings.filter((r) => r.status === "evidence")) {
  const p = f.row;
  if (p.sample == null && f.evidence.sample == null && p.sampleEff == null && f.evidence.sampleEff == null) continue;
  if (f.kind === "current") {
    if (beforeLive.get(f.key) !== `${p.sample}|${p.sampleEff}`) continue;
    if (p.sample == null && f.evidence.sample != null) p.sample = f.evidence.sample;
    if (p.sampleEff == null && f.evidence.sampleEff != null) p.sampleEff = f.evidence.sampleEff;
    changes.push({ key: f.key, sample: p.sample, sampleEff: p.sampleEff ?? null });
  } else {
    const record = {
      cycle: f.cycle, firm: f.house, date: f.date,
      ...(f.start ? { dateStart: f.start } : {}),
      ...(f.published ? { published: f.published } : {}),
      methodUrl: f.sourceUrl, ...f.evidence,
    };
    // Same-date multiple releases are reconciled, never overwritten. Even waves
    // with competing cells remain unresolved rather than choosing one silently.
    if (!evidence[f.key]) evidence[f.key] = record;
    else evidence[f.key] = { ...evidence[f.key], ambiguous: true };
  }
}
console.log(JSON.stringify({
  candidates: candidates.length,
  evidenceRows: findings.filter((r) => r.status === "evidence").length,
  byStatus: Object.fromEntries([...new Set(findings.map((r) => r.status))].sort().map((s) => [s, findings.filter((r) => r.status === s).length])),
  unmet: findings.filter((r) => r.status !== "evidence").map(({ pollster, cycle, house, date, sourceUrl, status, reason }) => ({ pollster, cycle, house, date, sourceUrl, status, reason })),
}, null, 2));
if (APPLY) {
  writeAtomic("data/cycle-sample-evidence.json", JSON.stringify(evidence, null, 2) + "\n");
  if (changes.length) writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
}
export { matchingPeriod };
