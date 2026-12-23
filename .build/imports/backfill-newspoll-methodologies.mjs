import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { NEWSPOLL_METHOD_SOURCES } from "./newspoll-method-sources.mjs";
import { sampleEvidenceOf, fieldPeriodOf } from "./cycle-sample-evidence.mjs";
import { writeAtomic } from "../atomic-write.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const CACHE = path.join(ROOT, ".build", "newspoll-methodology-src");
const read = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));

function cacheFile(source) {
  return path.join(CACHE, source.end + ".txt");
}

async function statementText(source, force = false) {
  const file = cacheFile(source);
  if (!force && fs.existsSync(file)) return fs.readFileSync(file, "utf8");
  const response = await fetch(source.url, { signal: AbortSignal.timeout(45000), headers: { "User-Agent": "auspol-historical-statements/1.0" } });
  if (!response.ok) throw new Error(`${source.end}: HTTP ${response.status} for ${source.url}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.subarray(0, 5).toString().startsWith("%PDF-")) throw new Error(`${source.end}: methodology URL did not return a PDF`);
  return execFileSync("pdftotext", ["-layout", "-", "-"], { input: bytes, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
}

const assign = (changes, end, field, h, key, value) => {
  if (h[key] === value) return;
  changes.push({ end, field, before: h[key] ?? null, after: value, target: h });
};

async function isBrokenMethodUrl(url) {
  try {
    const response = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(25000), headers: { "User-Agent": "auspol-historical-statements/1.0" } });
    return response.status === 404 || response.status === 410;
  } catch {
    return false;
  }
}

async function sameMethodPdf(a, b) {
  try {
    const [ra, rb] = await Promise.all([a, b].map((url) => fetch(url, { signal: AbortSignal.timeout(25000), headers: { "User-Agent": "auspol-historical-statements/1.0" } })));
    if (!ra.ok || !rb.ok) return false;
    const [ba, bb] = await Promise.all([ra.arrayBuffer(), rb.arrayBuffer()]);
    return createHash("sha256").update(Buffer.from(ba)).digest("hex") === createHash("sha256").update(Buffer.from(bb)).digest("hex");
  } catch {
    return false;
  }
}

export async function backfillNewspollMethodologies({ apply = false, force = false } = {}) {
  const history = read("data/history-polls-2004-2025.json");
  const facts = read("data/poll-wave-facts.json");
  const research = read(".build/analysis/csv-fill/research/newspoll.json");
  const byEnd = new Map();
  for (const h of history.polls) if (h.house === "Newspoll") {
    byEnd.set(h.end, h);
    if (h.end === "2025-04-24") byEnd.set("2025-04-25", h);
  }
  const waveByEnd = new Map(), researchByEnd = new Map();
  for (const wave of facts.waves) waveByEnd.set(`${wave.house}|${wave.end}|${wave.field}`, wave);
  for (const wave of research.waves) researchByEnd.set(`${wave.house}|${wave.end}|${wave.field}`, wave);
  const changes = [], conflicts = [], matched = [], texts = new Map(), evidenceByEnd = new Map();
  const replacementApprovals = new Map();
  const approveMethodReplacement = async (value, source) => {
    if (!value || value === source.url || source.replaceMethod) return;
    const key = `${value}\n${source.url}`;
    if (!replacementApprovals.has(key)) {
      replacementApprovals.set(key, await isBrokenMethodUrl(value) || await sameMethodPdf(value, source.url));
    }
    if (!replacementApprovals.get(key)) throw new Error(`${source.end}: two different method_url statements`);
  };

  for (const source of NEWSPOLL_METHOD_SOURCES) {
    const h = byEnd.get(source.correctEnd || source.end);
    if (!h) throw new Error(`${source.end}: no exact auxiliary row`);
    const text = await statementText(source, force);
    const field = fieldPeriodOf(text), evidence = sampleEvidenceOf(text);
    if (!field || (field.start !== h.start && field.start !== source.correctStart) || field.end !== (source.correctEnd || source.end)) {
      conflicts.push({ end: source.end, type: "fieldwork", stored: [h.start, h.end], statement: field, url: source.url });
    }
    if (evidence.sample !== source.n || evidence.sampleEff !== source.eff) {
      conflicts.push({ end: source.end, type: "sample", stored: [source.n, source.eff], extracted: evidence, url: source.url });
      throw new Error(`${source.end}: source figures differ from the recovered statement ledger`);
    }
    if (conflicts.some((c) => c.end === source.end && c.type === "fieldwork")) continue;
    matched.push(source);
    texts.set(source.end, field);
    evidenceByEnd.set(source.end, evidence);
  }

  for (const source of matched) {
    const h = byEnd.get(source.correctEnd || source.end), field = texts.get(source.end);
    if (!h.start) assign(changes, source.end, "start", h, "start", field.start);
    else if (h.start !== field.start && source.correctStart === field.start) assign(changes, source.end, "start", h, "start", field.start);
    else if (h.start !== field.start) throw new Error(`${source.end}: conflicting fieldwork start row=${h.start} doc=${field.start}`);
    if (h.end !== field.end && source.correctEnd === field.end) assign(changes, source.end, "end", h, "correctEnd", field.end);

    if (h.n == null) assign(changes, source.end, "sample", h, "n", source.n);
    else if (h.n !== source.n && source.correctSample) assign(changes, source.end, "sample", h, "n", source.n);
    else if (h.n !== source.n) {
      conflicts.push({ end: source.end, type: "raw-sample", existing: h.n, statement: source.n, url: source.url });
      throw new Error(`${source.end}: raw-sample conflict outside the reviewed corrections`);
    }

    if (h.nEff == null) assign(changes, source.end, "effectiveSample", h, "nEff", source.eff);
    else if (h.nEff !== source.eff && source.end === "2021-12-04" && h.nEff === 990) assign(changes, source.end, "effectiveSample", h, "nEff", source.eff);
    else if (h.nEff !== source.eff) {
      conflicts.push({ end: source.end, type: "effective-sample", existing: h.nEff, statement: source.eff, url: source.url });
      throw new Error(`${source.end}: effective-sample conflict outside the reviewed corrections`);
    }
    const finalN = h.n ?? source.n, finalEff = h.nEff ?? source.eff;
    if (!(Number.isInteger(finalN) && finalN > 0 && Number.isInteger(finalEff) && finalEff >= 200 && finalEff <= finalN)) {
      throw new Error(`${source.end}: invalid final sample values`);
    }
    if (source.published && h.published !== source.published) assign(changes, source.end, "published", h, "published", source.published);
    if (h.published && h.published < h.end) throw new Error(`${source.end}: publication precedes fieldwork end`);
    if (!h.methodUrl) assign(changes, source.end, "methodology", h, "methodUrl", source.url);

    const key = `Newspoll|${source.end}|method_url`;
    let wave = waveByEnd.get(key);
    if (!wave) {
      wave = { house: "Newspoll", end: source.end, field: "method_url" };
      facts.waves.push(wave);
      waveByEnd.set(key, wave);
    }
    let researchWave = researchByEnd.get(key);
    if (!researchWave) {
      researchWave = { house: "Newspoll", end: source.end, field: "method_url" };
      research.waves.push(researchWave);
      researchByEnd.set(key, researchWave);
    }
    await approveMethodReplacement(wave.value, source);
    await approveMethodReplacement(researchWave.value, source);
    assign(changes, source.end, "wave-facts-methodology", wave, "value", source.url);
    assign(changes, source.end, "research-methodology-value", researchWave, "value", source.url);
    assign(changes, source.end, "research-methodology-source", researchWave, "source", source.url);
    if (!researchWave.quote) {
      const evidence = evidenceByEnd.get(source.end);
      const quote = [evidence.sampleQuote, evidence.sampleEffQuote].filter(Boolean).join(" ");
      assign(changes, source.end, "research-methodology-quote", researchWave, "quote", quote);
    }
  }

  for (const c of changes) {
    const row = byEnd.get(c.end);
    if (c.field === "correctEnd") row.end = c.after;
    else if (c.field === "methodology") { row.methodUrl = c.after; delete row.methodology; }
    else if (c.field === "wave-facts-methodology") c.target.value = c.after;
    else if (c.field === "research-methodology-value") c.target.value = c.after;
    else if (c.field === "research-methodology-source") c.target.source = c.after;
    else if (c.field === "research-methodology-quote") c.target.quote = c.after;
    else if (c.field === "sample") { row.n = c.after; delete row.sample; }
    else if (c.field === "effectiveSample") { row.nEff = c.after; delete row.effectiveSample; }
    else row[c.field] = c.after;
  }
  if (!apply) return { changes, conflicts, matched: matched.length, documents: matched.map((s) => ({ date: s.end, url: s.url }) ) };
  if (apply && changes.length) {
    fs.mkdirSync(CACHE, { recursive: true });
    for (const source of matched) {
      const text = await statementText(source, force);
      writeAtomic(cacheFile(source), text.replace(/\u0000/g, ""));
    }
    facts.waves.sort((a, b) => a.house.localeCompare(b.house) || a.end.localeCompare(b.end) || a.field.localeCompare(b.field));
    writeAtomic(path.join(ROOT, "data/history-polls-2004-2025.json"), JSON.stringify(history, null, 2) + "\n");
    writeAtomic(path.join(ROOT, "data/poll-wave-facts.json"), JSON.stringify(facts, null, 2) + "\n");
    writeAtomic(path.join(ROOT, ".build/analysis/csv-fill/research/newspoll.json"), JSON.stringify(research, null, 1) + "\n");
  }
  return { changes, conflicts, matched: matched.length, documents: matched.map((s) => ({ date: s.end, url: s.url }) ) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const APPLY = process.argv.includes("--apply"), FORCE = process.argv.includes("--force");
  backfillNewspollMethodologies({ apply: APPLY, force: FORCE }).then((r) => {
    console.log(JSON.stringify(r, null, 2));
    if (r.conflicts.length) process.exitCode = 2;
  }).catch((e) => { console.error(e.stack || e); process.exitCode = 1; });
}
