import fs from "node:fs";
import path from "node:path";

export const REPAIR_DIR = ".build/historical-poll-src/research";
export const REPAIR_FILE_RE = /^quote-repairs-\d{4}-(?:\d{2}|\d{4})\.json$/;

export function repairKey(sourceId, candidate) {
  return `${sourceId}|${candidate.date}|${candidate.firm}`;
}

export function loadQuoteRepairs(dir = REPAIR_DIR) {
  const entries = [];
  const pending = [];
  const malformed = [];
  for (const file of fs.readdirSync(dir).filter((name) => REPAIR_FILE_RE.test(name)).sort()) {
    const doc = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
    for (const proposal of doc.repairs || []) {
      const key = `${proposal.sourceId}|${proposal.date}|${proposal.firm}`;
      const record = { ...proposal, key, file };
      if (proposal.verdict !== "quote-fix") {
        pending.push(record);
        continue;
      }
      const fragments = proposal.quoteFragments;
      if (!Array.isArray(fragments) || !fragments.length || fragments.length > 12
        || fragments.some((fragment) => typeof fragment !== "string" || fragment.trim().length < 3)) {
        malformed.push(record);
        continue;
      }
      entries.push(record);
    }
  }
  const quoteOverrides = new Map();
  for (const entry of entries) {
    const key = entry.key;
    if (quoteOverrides.has(key)) throw new Error(`duplicate quote-repair assignment: ${key}`);
    quoteOverrides.set(key, entry.quoteFragments.join(" … "));
  }
  return { quoteOverrides, entries, pending, malformed };
}

export function repairSourceFor(sourceId, entry, capture) {
  const source = capture.sources[sourceId];
  if (!source) return null;
  const url = entry.evidenceUrl || entry.source?.url;
  if (url && url !== source.externalUrl && url !== source.fullIssueUrl) return null;
  return source;
}
