#!/usr/bin/env node
import { ARTICLES, articleLink } from "../poll-articles.mjs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", mdash: "—", ndash: "–", minus: "−", plusmn: "±", hellip: "…", laquo: "«", raquo: "»", iquest: "¿" };
export const normaliseEvidence = (s) => String(s).replace(/\s+/g, " ").trim();
function decodeEntities(html) {
  let out = String(html);
  for (let i = 0; i < 2; i++) out = out.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, key) => {
    if (key[0] === "#") {
      const hex = key[1].toLowerCase() === "x";
      const n = Number.parseInt(key.slice(hex ? 2 : 1), hex ? 16 : 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return Object.hasOwn(ENTITIES, key.toLowerCase()) ? ENTITIES[key.toLowerCase()] : m;
  });
  return out;
}
export function troveHtmlText(html) {
  const withoutTags = String(html).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<\/(?:p|div|h[1-6]|body|html)>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  return normaliseEvidence(decodeEntities(withoutTags));
}
export function sourceHeader(html) {
  const first = String(html).match(/<body[^>]*>[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/i);
  assert(first, "Trove source has no masthead/date paragraph");
  return normaliseEvidence(decodeEntities(first[1].replace(/<[^>]+>/g, " ")));
}
export function troveHeadersMatch(a, b) {
  const normalise = (value) => normaliseEvidence(value).replace(/^The /, "").replace(/\([^)]*\)/g, "").replace(/\s+/g, " ").trim();
  return normalise(a) === normalise(b);
}
function hasToken(text, token) {
  if (/^\d+(?:\.\d+)?$/.test(String(token))) {
    const re = new RegExp(`(?<![A-Za-z0-9])(?<!\\d\\.)${String(token).replace(".", "\\.")}(?![A-Za-z0-9.])`);
    return re.test(text);
  }
  return text.includes(token);
}
function sha256(file) { return createHash("sha256").update(readFileSync(file)).digest("hex"); }
const DAY_MS = 86400000;
function verifyFieldwork(w, sources, sourceText) {
  if (w.dateStart == null && w.dateApprox !== "end-of-month") return;
  if (w.dateStart != null) assert(/^\d{4}-\d{2}-\d{2}$/.test(w.dateStart), `${w.id}: fieldwork starts on a real ISO day`);
  if (w.dateEnd != null) {
    assert(/^\d{4}-\d{2}-\d{2}$/.test(w.dateEnd), `${w.id}: fieldwork ends on a real ISO day`);
    assert((!w.dateStart || w.dateEnd >= w.dateStart) && w.dateEnd >= w.date, `${w.id}: fieldwork end follows both its start and identification day`);
  }
  if (w.fieldDays) {
    assert(Array.isArray(w.fieldDays) && w.fieldDays.length > 0, `${w.id}: named interviewing days present`);
    for (const day of w.fieldDays) {
      assert(/^\d{4}-\d{2}-\d{2}$/.test(day), `${w.id}: interviewing day is a real ISO date`);
      if (w.dateStart) assert(day >= w.dateStart, `${w.id}: interviewing day before fieldwork start`);
      if (w.dateEnd) assert(day <= w.dateEnd, `${w.id}: interviewing day after fieldwork end`);
    }
    if (w.dateStart) assert.equal(w.fieldDays[0], w.dateStart, `${w.id}: days start correctly`);
    assert.equal(w.fieldDays.at(-1), w.dateEnd || w.date, `${w.id}: day's end matches its fieldwork end`);
  }
  const proof = w.fieldworkEvidence;
  assert(proof?.quote?.length >= 25, `${w.id}: fieldwork has its own quotation`);
  const id = proof.source || w.source, text = sourceText.get(id);
  assert(text, `${w.id}: fieldwork quotation's source exists`);
  assert(text.includes(normaliseEvidence(proof.quote)), `${w.id}: verbatim fieldwork quotation`);
  if (proof.relative === "end-of-month") {
    assert.equal(w.dateApprox, "end-of-month", `${w.id}: an explicitly printed end-of-month needs its qualifier too`);
    const month = new Date(`${w.date}T00:00:00Z`).toLocaleDateString("en-AU", { month: "long", timeZone: "UTC" });
    assert(proof.quote.includes(`end of ${month}`), `${w.id}: the source explicitly says end of ${month}`);
    return;
  }
  if (proof.relative === "printed-start") {
    const startQuote = proof.startQuote || proof.quote;
    assert(startQuote && text.includes(normaliseEvidence(startQuote)), `${w.id}: verbatim printed fieldwork-start quotation`);
    const month = new Date(`${w.dateStart}T00:00:00Z`).toLocaleDateString("en-AU", { month: "long", timeZone: "UTC" });
    const day = Number(w.dateStart.slice(-2));
    const abbr = new Date(`${w.dateStart}T00:00:00Z`).toLocaleDateString("en-AU", { month: "short", timeZone: "UTC" });
    assert(startQuote.includes(month) || startQuote.includes(abbr + "."), `${w.id}: the printed fieldwork start names ${month}`);
    assert(hasToken(normaliseEvidence(startQuote), day), `${w.id}: the printed fieldwork start names day ${day}`);
    assert(w.date >= w.dateStart, `${w.id}: fieldwork ends after it starts`);
    return;
  }
  const weekend = { "last-weekend": 1, "weekend-before-last": 2 }[proof.relative];
  assert(weekend, `${w.id}: only an explicitly relative weekend can derive fieldwork`);
  const pub = sources[id].published;
  assert(/^\d{4}-\d{2}-\d{2}$/.test(pub || ""), `${w.id}: publication day for the relative weekend`);
  const pubMs = Date.parse(`${pub}T00:00:00Z`), weekday = new Date(pubMs).getUTCDay();
  const ago = (weekday === 0 ? 7 : weekday) + (weekend - 1) * 7;
  const endMs = pubMs - ago * DAY_MS;
  const iso = (ms) => new Date(ms).toISOString().slice(0, 10), end = iso(endMs), start = iso(endMs - DAY_MS);
  /* A retrospective table can identify the Saturday rather than the weekend's Sunday end. */
  assert(w.date >= start && w.date <= end, `${w.id}: the printed identification day lies inside the report's relative weekend`);
  if (proof.startQuote) {
    assert(text.includes(normaliseEvidence(proof.startQuote)), `${w.id}: verbatim fieldwork-start quotation`);
    const month = new Date(`${w.dateStart}T00:00:00Z`).toLocaleDateString("en-AU", { month: "long", timeZone: "UTC" });
    assert(proof.startQuote.includes(month), `${w.id}: the fieldwork-start quote names ${month}`);
    assert(hasToken(normaliseEvidence(proof.startQuote), Number(w.dateStart.slice(-2))), `${w.id}: the fieldwork-start quote names its start day`);
  } else {
    assert.equal(w.dateStart, start, `${w.id}: the weekend starts on the preceding Saturday`);
  }
}

export function verifyEarlyGallupEvidence(E, { digest = false, evidencePrefix = `${ARTICLES}/` } = {}) {
  assert(E?.sources && Array.isArray(E.waves), "evidence store has sources and waves");
  const sourceText = new Map();
  const hashes = {};
  for (const [id, s] of Object.entries(E.sources)) {
    assert.equal(s.articleId, id, `${id}: articleId agrees with its key`);
    for (const kind of ["html", "pdf"]) {
      assert(s[kind]?.startsWith(evidencePrefix), `${id}: ${kind} is inside the saved articles`);
      const bytes = readFileSync(s[kind]);
      assert(bytes.length > 20, `${id}: ${kind} is not empty`);
      if (kind === "pdf") assert.equal(bytes.subarray(0, 5).toString(), "%PDF-", `${id}: self-hosted PDF signature`);
      if (digest) {
        const hash = sha256(s[kind]);
        const stored = s[`${kind}Sha256`];
        if (stored) assert.equal(stored, hash, `${id}: ${kind} hash matches the stored evidence digest`);
        hashes[`${id}.${kind}`] = hash;
      }
    }
    const html = readFileSync(s.html, "utf8");
    assert(troveHeadersMatch(sourceHeader(html), s.header), `${id}: masthead/date/page header`);
    assert.strictEqual(s.url, articleLink(s.pdf), `${id}: the address a page links to`);
    assert.strictEqual(s.articleUrl, `https://trove.nla.gov.au/newspaper/article/${id}`, `${id}: Trove article URL`);
    sourceText.set(id, troveHtmlText(html));
  }

  const ids = new Set();
  for (const w of E.waves) {
    assert(w.id && !ids.has(w.id), `${w.id || "wave"}: unique id`); ids.add(w.id);
    assert(/^\d{4}$/.test(w.cycle) && /^\d{4}-\d{2}-\d{2}$/.test(w.date), `${w.id}: cycle/date shape`);
    assert.equal(w.firm, "Morgan", `${w.id}: historical house`);
    assert(w.source && sourceText.has(w.source), `${w.id}: primary source exists`);
    if (w.dateApprox) assert(["month", "end-of-month"].includes(w.dateApprox), `${w.id}: only month and end-of-month approximation is supported`);
    if (w.dateApprox === "end-of-month") {
      const [y, m] = w.date.split("-").map(Number);
      const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
      assert.equal(w.dateEnd || w.date, last, `${w.id}: the fieldwork end must fall on the month's actual last day`);
    }
    for (const key of ["alp", "lnp", "dlp", "oth"]) assert(w[key] == null || Number.isFinite(w[key]), `${w.id}: ${key}`);
    assert(Array.isArray(w.evidence) && w.evidence.length, `${w.id}: evidence quotes present`);
    let otherPartsProven = false;
    for (const q of w.evidence) {
      const id = q.source || w.source;
      assert(q.source ? E.sources[id] : true, `${w.id}: corroborating source exists`);
      const text = sourceText.get(id);
      assert(q.quote?.length >= 25, `${w.id}: evidence is a quotation, not just bare figures`);
      assert(text.includes(normaliseEvidence(q.quote)), `${w.id}: verbatim quotation is in self-hosted ${id}: ${q.quote}`);
      const basis = ["raw", "printed", "originalAllocation"].includes(q.basis) ? w[q.basis] : w;
      assert(basis, `${w.id}: quoted basis is present`);
      for (const [key, value] of Object.entries(q.check || {})) {
        assert(["alp", "lnp", "dlp", "oth", "und"].includes(key), `${w.id}: unknown checked field ${key}`);
        assert.equal(basis[key], value, `${w.id}: checked ${key} matches its saved basis`);
        const token = q.tokens?.[key] || value;
        assert(hasToken(normaliseEvidence(q.quote), token), `${w.id}: ${key}=${value} is not a token in its quotation`);
      }
      if (q.othParts) {
        assert(q.othParts.every((v) => hasToken(normaliseEvidence(q.quote), v)), `${w.id}: every Other component is in its quotation`);
        assert.equal(w.oth, q.othParts.reduce((a, b) => a + b, 0), `${w.id}: Other is only the sum of its printed components`);
        otherPartsProven = true;
      }
    }
    if (w.sample != null) {
      assert(Number.isInteger(w.sample) && w.sample > 0, `${w.id}: positive whole-number sample`);
      assert(w.sampleApprox == null || w.sampleApprox === true, `${w.id}: sample approximation is an explicit flag`);
      const proof = w.sampleEvidence;
      assert(proof?.quote?.length >= 25, `${w.id}: sample has its own quotation`);
      const text = sourceText.get(proof.source || w.source);
      assert(text, `${w.id}: sample quotation's source exists`);
      assert(text.includes(normaliseEvidence(proof.quote)), `${w.id}: verbatim sample quotation`);
      assert(hasToken(normaliseEvidence(proof.quote), proof.token ?? w.sample), `${w.id}: sample ${w.sample} is in its quotation`);
      if (w.sampleApprox) assert(/nearly|about|approximately/i.test(proof.quote), `${w.id}: approximate sample keeps the source's qualifier`);
    }
    verifyFieldwork(w, E.sources, sourceText);
    if (w.id === "1969-10-05Morgan") {
      assert(otherPartsProven, `${w.id}: derived Other needs its explicitly printed components`);
    }
  }
  return { waves: E.waves.length, inserts: E.waves.filter((w) => w.action !== "move").length, moves: E.waves.filter((w) => w.action === "move").length, sources: Object.keys(E.sources).length, hashes };
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const E = JSON.parse(readFileSync("data/early-gallup-waves.json", "utf8"));
  try {
    const report = verifyEarlyGallupEvidence(E, { digest: true });
    console.log(`verified ${report.waves} waves (${report.inserts} inserts, ${report.moves} rekeys) against ${report.sources} self-hosted sources`);
    if (process.argv.includes("--hashes")) console.log(JSON.stringify(report.hashes, null, 2));
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
