import fs from "node:fs";

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

export function supplementalTroveIds(directory = new URL(".", import.meta.url)) {
  const files = fs.readdirSync(directory).filter(file => /^trove-coverage-review-extra-\d{4}-\d{4}\.json$/.test(file));
  const ids = new Set();
  for (const file of files) {
    const review = JSON.parse(fs.readFileSync(new URL(file, directory), "utf8"));
    const records = new Map((review.records || []).map(record => [String(record.id), record]));
    if (records.size !== review.targetIds?.length || review.targetIds.some(id => !records.has(String(id))))
      throw new Error(`${file}: target IDs do not reconcile to reviewed records`);
    for (const id of records.keys()) ids.add(id);
  }
  return ids;
}

export function normaliseTroveSearchText(value) {
  return String(value ?? "")
    .replace(/(?<=[A-Za-z0-9])<[^>]*>(?=[A-Za-z0-9])/gi, "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&([a-z]+|#\d+|#x[0-9a-f]+);/gi, (whole, entity) => {
      const key = entity.toLowerCase();
      if (key in ENTITIES) return ENTITIES[key];
      if (/^#\d+$/.test(key)) return String.fromCodePoint(Number(key.slice(1)));
      if (/^#x[0-9a-f]+$/.test(key)) return String.fromCodePoint(parseInt(key.slice(2), 16));
      return whole;
    })
    .replace(/\s+/g, " ")
    .trim();
}

export function troveRecordText(record) {
  return normaliseTroveSearchText([
    record.title,
    record.abstrct,
    ...(record.snippets || []),
  ].filter(Boolean).join(" "));
}

const POLLSTERS = [
  [/roy morgan|morgan gallup|morgan research|morgan poll/i, "Morgan"],
  [/gallup poll|gallop poll|australian public opinion polls\b|\bapop\b|mcnair anderson/i, "Gallup"],
  [/a\.?\s?c\.?\s?nielsen|nielsen poll|nielson poll/i, "Nielsen"],
  [/newspoll/i, "Newspoll"],
  [/saulwick|saulwik|sulwick|age poll|herald survey/i, "Saulwick"],
  [/spectrum research|spectrum poll/i, "Spectrum"],
  [/\banop\b|australian national opinion polls?/i, "ANOP"],
  [/a\.?\s?g\.?\s?b\.?\s*(?:mcnair|poll|survey)|agb\s*[:\-]?\s*mcnair|mcnair poll/i, "AGB McNair"],
  [/quadrant research|quadrant poll/i, "Quadrant"],
  [/harrison poll/i, "Harrison"],
  [/australian sales research bureau|\basrb\b/i, "ASRB"],
];

const UNBRANDED = /poll watch|bulletin(?: magazine'?s?)? poll|herald poll/i;
const FEDERAL_CONTEXT = /federal|coalition|liberal|labor party|prime minister|\bHawke\b|\bKeating\b|\bHewson\b|\bFraser\b|\bWhitlam\b/i;

export function pollsterFor(text) {
  for (const [pattern, house] of POLLSTERS) if (pattern.test(text)) return house;
  if (UNBRANDED.test(text) && FEDERAL_CONTEXT.test(text)) return "Unbranded";
  return null;
}

export const FIGURES = /\b(opinion poll|two[- ]party[ -]?preferred|primary votes?\b|voting intention|poll results?|party support|polls? (?:gave|give|shows?|showed|put|puts?)\b)/i;
