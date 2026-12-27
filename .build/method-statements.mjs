// Whose poll a methodology statement describes. A poll may link a statement only when the
// statement's own fieldwork dates and sample are that poll's (Josh, 28 Dec 2026: "nothing should be
// linked until it is" out). extract-sampleeff.mjs asks before it stamps a methodUrl;
// test-method-statements.mjs asks of every link the site shows.
//
// What a linked statement says comes from the text the updaters keep of it, found by the link:
//   sampleeff-src/  Newspoll (by publication date), YouGov, DemosAU, SEC Newgate
//   demosau-src/  redbridge-src/  foxhedgehog-src/  ipsos-src/
// and, for a statement no updater keeps the text of, from sampleeff-src/statements-read.json:
//   { "<link>": { "waves": [{ start, end, sample }], "read": "<day and how>" } }
// Essential's statements list every wave since 2021 and are read as the newest wave in their table,
// so a poll can't take a later poll's copy; extract-sampleeff.mjs files each one there as it links it.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { NEWSPOLL_METHOD_SOURCES } from "./imports/newspoll-method-sources.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
export const READ_FILE = join(HERE, "sampleeff-src", "statements-read.json");
const DAY = 864e5, MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const month = (s) => MONTHS.indexOf(String(s).slice(0, 3).toLowerCase()) + 1 || null;
const iso = (y, m, d) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const gap = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / DAY;

/* The first and last day in a statement's fieldwork line, however the house writes it:
   "7 December – 10 December 2026", "18-20 August 2026", "March 14th – 19th March 2025",
   "22/07/26 – 27/07/26", "between Friday 24 April and Thursday 30 April. … 2026" (the year from the
   caller, where the line has none). null when it can't be read. */
export function fieldworkDates(text, year = null) {
  const t = String(text).replace(/\s+/g, " ");
  const at = t.search(/(?:fieldwork|research) dates?\b|data collection period/i), said = at < 0 ? /fieldwork for this survey was conducted (.{0,110})/i.exec(t)?.[1] : t.slice(at).replace(/^\D{0,40}?:?\s*(?=\d|[A-Z][a-z]{2})/, "").slice(0, 80);
  if (!said) return null;
  let m = /(\d{1,2})\/(\d{1,2})\/(\d{2,4})\D{1,8}(\d{1,2})\/(\d{1,2})\/(\d{2,4})/.exec(said);
  if (m) return { start: iso(2000 + m[3] % 100, +m[2], +m[1]), end: iso(2000 + m[6] % 100, +m[5], +m[4]) };
  const MON = "(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*", bits = [];
  /* days in the order they are written, each with a month beside it if it has one */
  const token = new RegExp(`(\\d{1,2})(?:st|nd|rd|th)?(?!\\d)(?:\\s+(?:of\\s+)?${MON})?|${MON}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?!\\d)`, "gi");
  const y = /\b(20\d{2})\b/g, years = [...said.matchAll(y)].map((x) => +x[1]);
  for (const x of said.replace(y, "").matchAll(token)) {
    bits.push(x[3] ? { d: +x[4], m: month(x[3]) } : { d: +x[1], m: x[2] ? month(x[2]) : null });
    if (bits.length === 2) break;
  }
  if (!bits.length || !(years.length || year)) return null;
  const end = bits.at(-1), start = bits[0], ey = years.length ? years[Math.min(1, years.length - 1)] : year;
  end.m ??= start.m; start.m ??= end.m;
  if (!end.m || [start, end].some((b) => b.d < 1 || b.d > 31)) return null;
  const sy = years.length > 1 ? years[0] : start.m > end.m ? ey - 1 : ey;
  return { start: iso(sy, start.m, start.d), end: iso(ey, end.m, end.d) };
}
export function sampleSize(text) {
  const t = String(text), n = /^\s{0,12}sample size\s*:?\s*([0-9][0-9,]{2,})/im.exec(t) || /\bsample of N ?= ?([0-9][0-9,]{2,})/i.exec(t.replace(/\s+/g, " ")) || /\bn\s?=\s?([0-9][0-9,]{2,})/i.exec(t);
  return n ? +n[1].replace(/,/g, "") : null;
}
/* A Newspoll statement for one State's voters is filed under the same name as the national one (7 December 2026, NSW). */
export const stateOnly = (text) => /target population\s*:?\s*eligible\s+(?!australian)[a-z ]{3,30}voters/i.test(String(text).replace(/\s+/g, " "));

/* Is this statement ({ start, end, sample }) about this poll ({ dateStart, date, sample })?
   The last day may differ by one, as pollsters and papers count it differently. A pooled poll ends on the day its
   last wave does, so there both days and the sample must be exactly its own. Elsewhere the first day may be a
   week off and the sample a tenth off: papers round it, and one DemosAU statement gives two first days. With the
   same first day and the very same sample the last day may be a week off (three YouGov statements of early 2025). */
export function statementFits(s, poll) {
  if (!s?.end || !poll?.date) return false;
  if (/\(pooled\)$/.test(poll.pollster || "")) return s.start === poll.dateStart && s.end === poll.date && s.sample != null && s.sample === poll.sample;
  if (s.start && s.start === poll.dateStart && s.sample && s.sample === poll.sample && gap(s.end, poll.date) <= 7) return true;
  if (gap(s.end, poll.date) > 1) return false;
  if (s.start && poll.dateStart && gap(s.start, poll.dateStart) > 7) return false;
  return !(s.sample && poll.sample) || Math.abs(s.sample - poll.sample) <= poll.sample * 0.1;
}

const read = (...p) => { const f = join(HERE, ...p); return existsSync(f) ? readFileSync(f, "utf8") : null; };
const slug = (s) => s.replace(/[^A-Za-z0-9]+/g, "_").slice(0, 60);
let sidecars = null;
/* the json files that name the link their .txt was read from */
function sidecar(url) {
  if (!sidecars) {
    sidecars = new Map();
    for (const [dir, key] of [["redbridge-src", "pdfUrl"], ["ipsos-src", "pdf"], ["foxhedgehog-src", "method"]])
      for (const f of (existsSync(join(HERE, dir)) ? readdirSync(join(HERE, dir)) : []).filter((x) => x.endsWith(".json"))) {
        const j = JSON.parse(readFileSync(join(HERE, dir, f), "utf8")), stem = f.replace(/\.json$/, "");
        if (j[key]) sidecars.set(j[key], { text: read(dir, stem + (key === "method" ? "-method.txt" : ".txt")), year: +(j.date || "").slice(0, 4) || null });
      }
  }
  return sidecars.get(url) || null;
}
/* the publication date in a Pyxis link, old site or new: "…statement-2-may-2025-by-pyxis.pdf", "…Statement2May2025byPyxis…" */
const linkDay = (url) => { const m = /statement-?(\d{1,2})-?([a-z]+?)-?(20\d{2})-?by-?pyxis/i.exec(url); return m && month(m[2]) ? iso(m[3], month(m[2]), +m[1]) : null; };
let filed = null;
/* What the statement at this link says it covers: [{ start, end, sample }], or null where nobody has read it.
   `poll` is only for SEC Newgate, whose texts are kept by the poll's date. */
export function statementWaves(url, poll = {}) {
  filed ??= JSON.parse(read("sampleeff-src", "statements-read.json") || "{}");
  if (filed[url]?.waves) return filed[url].waves;
  const name = decodeURIComponent(basename(new URL(url).pathname)), kept = sidecar(url);
  let text = kept?.text ?? null;
  if (/^newspoll/i.test(name) && linkDay(url)) text ??= read("sampleeff-src", `newspoll-${linkDay(url)}.txt`);
  if (/demosau\.com$/.test(new URL(url).host)) text ??= read("demosau-src", name.replace(/\.pdf$/i, ".txt")) ?? read("sampleeff-src", `demosau-${slug(name.replace(/\.pdf$/i, ""))}.txt`);
  /* Newspoll's statements of 2021 to 2025, by the last day of fieldwork; the link must be the one that text was read from */
  const past = NEWSPOLL_METHOD_SOURCES.find((x) => x.url === url || linkDay(x.url) && linkDay(x.url) === linkDay(url));
  if (past) text ??= read("newspoll-methodology-src", past.end + ".txt");
  text ??= read("sampleeff-src", `yougov-${slug(name)}.txt`);
  if (/secnewgate/.test(url) && poll.date) text ??= read("sampleeff-src", `secnewgate-${poll.date}.txt`);
  if (!text) return null;
  const f = fieldworkDates(text, kept?.year);
  return f ? [{ ...f, sample: sampleSize(text) }] : null;
}
