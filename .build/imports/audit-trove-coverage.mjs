#!/usr/bin/env node
/* Read-only census of candidate poll evidence in the complete local Trove
   corpus. This finds review targets; it never supplies or imports percentages. */
import fs from "node:fs";
import path from "node:path";
const root = process.env.TROVE_COVERAGE_ROOT || process.cwd();
const textDir = path.join(root, ".matilda", "trove-harvest", "text");
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const yearArg = args.find((arg) => /^--from=\d{4}$/.test(arg));
const toArg = args.find((arg) => /^--to=\d{4}$/.test(arg));
const fromYear = yearArg ? Number(yearArg.slice(7)) : -Infinity;
const toYear = toArg ? Number(toArg.slice(5)) : Infinity;
const corpusIndices = new Set(["data/trove-poll-articles.csv", "data/trove-text.jsonl", "data/trove-mentions-monthly.csv"]);
const sourceIds = [/\barticle_?id\s*[:=]\s*["']?(\d{6,})\b/gi, /\btroveId\s*["'=:\s]+["']?(\d{6,})\b/g,
  /(?:trove\.nla\.gov\.au\/[^"'\s]*?)?(?:article\/?|rendition\/nla\.news-article)(\d{6,})\b/g];
function readPaths(dir) {
  const files = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name.startsWith(".") || ent.name === "node_modules" || ent.name === "assets") continue;
    const full = path.join(dir, ent.name);
    if (fs.lstatSync(full).isSymbolicLink()) continue;
    if (ent.isDirectory()) files.push(...readPaths(full));
    else if (/\.(?:json|jsonl|csv|mjs|md)$/.test(ent.name)) files.push(full);
  }
  return files;
}
const represented = new Set();
for (const file of [...readPaths(path.join(root, "data")), ...readPaths(path.join(root, ".build"))]) {
  const relative = path.relative(root, file);
  // Candidate indices and pending-review ledgers are not source adjudication.
  if (corpusIndices.has(relative) || (relative.startsWith(".build/trove-coverage-review-") && relative.endsWith(".json"))) continue;
  const text = fs.readFileSync(file, "utf8");
  for (const pattern of sourceIds) for (const match of text.matchAll(pattern)) represented.add(match[1]);
}
const namedPollster = /(?:morgan|gallup|gallop|saulwick|saulwik|m[cc]nair|nielsen|nielson|spectrum|\banop\b|\bagb\b|mcnair|harrison poll|asrb|quadrant|newspoll|age poll|herald survey)/i;
const politics = /prime minister|opposition leader|federal(?: election| parliament| parliamentarian| politics| government| coalition| electorate)|(?:Federal )?Parliament|Canberra|electorate|whitlam|curtin|chifley|menzies|fraser|hawke|hayden|peacock|keating|hewson|snedden|downer|holt|gorton|mcmahon|labor|labour|liberal|liberal-country|l-?cp|nationwide|nation-wide|australia-wide/i;
const units = /per\s*c[en][nt]|per\s*cen[tq]|per\s*cen[lt]|percent|per cent|p\.c\.|per cc?nt|\bpc\.?|%|\bpic\b/gi;
const leadershipSubject = /prime minister|opposition leader|premier|party leader|leader(?:ship)?|government|ministry|federal cabinet|labou?r party|liberal party|curtin|chifley|menzies|fraser|whitlam|hawke|hayden|peacock|keating|hewson|snedden|downer|holt|gorton|mcmahon|fadden|evatt|mc[ae]wen|howard|lynch/i;
const terms = [
  ["voting-intention", /vot(e|ing)|first[ -]preference|party support|support for (?:the )?(?:labor|labour|coalition|alp|australian labor)|(?:would|which party would) .*win|party votes?\b|state.*would be elected/i],
  ["leadership-rating", /appr(o|0)val|disapprov|preferred|better|popularity|rating|leaders? choice|who would you choose|satisf\w+|favourab|good\[ -]job|excellent job|fairly good|strongest|best pm|preferred prime minister|preferred pm|leadership race|successor|my own leader|capable/i],
  ["national-direction", /right direction|wrong track|right track|direction of (?:the )?country|country.{0,24}direction|(?:australia|country).{0,40}(?:heading|going)|way.*things are going/i],
  ["demographic", /(?:by|among|of)(?: men| those| voter| person)?s?\b|men|women|male|female|age group|younger|older|years of age|under 30|under 40|\b(?:NSW|N\.S\.W\.?)(?:[^.]{0,30}(\vi|vic\.?|queensland)|blue collar|white collar|occupation|income|profession|business|farming|city|country|metro|rural|capital cities|by state|socioeconomic|religio|catholic|by sex|birth|family types|married|highest|lowest)/i],
];
const dates = new Map();
for (const line of fs.readFileSync(path.join(root, "data", "trove-poll-articles.csv"), "utf8").split(/\r?\n/).slice(1)) {
  const match = line.match(/^(\d+),(\d{4})/);
  if (match) dates.set(match[1], Number(match[2]));
}
const records = [];
for (const file of fs.readdirSync(textDir)) {
  if (!file.endsWith(".txt")) continue;
  const id = file.replace(/\.txt$/, "");
  const html = fs.readFileSync(path.join(textDir, file), "utf8");
  const text = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  const year = dates.get(id) ?? (Number(text.match(/\b(19|18)\d{2}[ -]/)?.[0]?.slice(0, 4) ?? 0) || null);
  if (year !== null && (year < fromYear || year > toYear)) continue;
  if (represented.has(id)) continue;
  const numericCount = (html.match(units) || []).length;
  const poll = namedPollster.test(text);
  const political = politics.test(text);
  const topic = terms.filter(([name, pattern]) => pattern.test(text) && (name !== "leadership-rating" || leadershipSubject.test(text))).map(([name]) => name);
  const category = topic.length ? topic : (political ? ["possible-politics"] : []);
  // A lone mention of men, women or age is not one of the target measures.
  // Demographic evidence is retained when a vote, leadership or direction flag also matches.
  if (topic.length === 1 && topic[0] === "demographic") continue;
  if (!category.length || !numericCount) continue;
  if (category.includes("possible-politics") && !poll && !political) continue;
  if (!poll && !political && !category.includes("national-direction")) continue;
  // Every candidate is sent for human review; nothing here admits poll data.
  records.push({ id, year, pollsterNamed: poll, politicalContext: political,
    flags: category, keywordsCount: numericCount, url: `https://trove.nla.gov.au/newspaper/article/${id}` });
}
const summary = { texts: fs.readdirSync(textDir).filter(file => file.endsWith(".txt")).length,
  representedSources: represented.size, unreviewed: records.length, fromYear, toYear };
if (flag("--ids")) console.log(records.map(record => record.id).join("\n"));
else if (flag("--summary-only")) console.log(JSON.stringify({ summary, byYear: records.reduce((counts, row) => ({ ...counts, [row.year]: (counts[row.year] || 0) + 1 }), {}) }, null, 2));
else console.log(JSON.stringify({ summary, candidates: records }, null, 2));
