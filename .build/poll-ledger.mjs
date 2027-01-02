/* poll-ledger.mjs – the last pass over the past terms' polls before they are written: what each opened poll says in
   words, what its links print, and the day it was published. Called at the end of data-step/past-terms.mjs.

   1. The reader's notes (data/poll-notes.json) ride on each row as readerNote { figures, source }. The record's own
      sourceNote is the researchers' working note and the page never shows it.
   2. A page that prints only part of a poll says which part (data/poll-link-parts.json).
   3. A poll's publication day is the day it was first published. A table printed months later has its own day, and until
      2 January 2027 that day was shown as the poll's. A day before the fieldwork ended, or more than FRESH_DAYS after,
      is dropped; where a paper that published the pollster is linked and dated, the earliest of those is the day. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { articleNames } from "./article-names.mjs";
import { houseName } from "./dawn/poll-heading.mjs";
import { publishers } from "./poll-publishers.mjs";
import { FRESH_DAYS, linkKey, publisherOf } from "./shared/ledger-links.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, "data", file), "utf8"));
const days = (a, b) => (Date.parse(a) - Date.parse(b)) / 864e5;

let notes;
export const readerNotes = () => (notes ??= read("poll-notes.json").notes);
/* a this-term poll's words */
export const noteNow = (kind, house, date) => readerNotes()[`now|${kind}|${house}|${date}`] || null;

/* a poll dated to a month, or by the day it was printed, can be "published" before its date: these were read one by one */
export const DATED_LATE = (row) => !!row.dateApprox;

export function finishLedger(cycleSource) {
  const used = new Set(), counts = { notes: 0, parts: 0, dropped: 0, dated: 0 };
  const note = (row, key) => { const n = readerNotes()[key]; if (n) { row.readerNote = n; used.add(key); counts.notes++; } };
  const parts = new Map();
  for (const { pages, says, polls } of read("poll-link-parts.json").parts) for (const id of polls) parts.set(id, [...(parts.get(id) || []), { pages, says, used: false }]);
  const names = articleNames(), articleOf = (url) => names.get(linkKey(url)) || null;
  for (const [year, src] of Object.entries(cycleSource)) {
    for (const [kind, rows, dateOf] of [["vote", src.polls || [], (p) => p.date], ["leader", src.approval || [], (p) => p.date], ["direction", src.direction || [], (p) => p.end]])
      for (const row of rows) {
        const end = dateOf(row), key = `${year}|${kind}|${row.firm}|${end}`;
        note(row, key);
        for (const part of parts.get(key) || []) {
          const same = (url) => { const a = articleOf(url); return part.pages.some((p) => { const b = articleOf(p); return linkKey(p) === linkKey(url) || (a && b && a.paper === b.paper && a.date === b.date && a.page && a.page === b.page); }); };
          for (const s of row.sources || []) if (s.url && same(s.url)) { s.says = part.says; part.used = true; counts.parts++; }
          for (const url of [row.url, row.releaseUrl]) if (url && same(url)) { (row.urlSays ??= {})[url] = part.says; part.used = true; counts.parts++; }
        }
        if (kind === "direction" || row.firm === "Election") continue;
        const pub = row.published && String(row.published).slice(0, 10), { papers = [] } = publisherOf(publishers(), houseName(row.firm, end, row.dateStart), end) || {};
        const printed = [row.url, row.releaseUrl, ...(row.sources || []).filter((s) => !s.role && !s.says).map((s) => s.url)].filter(Boolean).map(articleOf)
          .filter((a) => a && papers.includes(a.paper)).map((a) => a.date).filter((d) => days(d, end) >= 0 && days(d, end) <= FRESH_DAYS).sort()[0];
        const wrong = pub && (days(pub, end) > FRESH_DAYS || (days(pub, end) < 0 && !DATED_LATE(row)));
        if (wrong) { delete row.published; counts.dropped++; }
        if (printed && (!row.published || days(row.published, printed) > 0)) { row.published = printed; counts.dated++; }
      }
    (src.issues || []).forEach((p, i) => {
      note(p, `${year}|issues|${p.id || p.firm + "|" + p.date + "|" + i}`);
      /* a study's data comes out long after its fieldwork; a poll's own table doesn't */
      const end = p.date || p.period?.sort;
      if (p.published && end && p.recordType !== "election-study" && !/^aes|Election Study/i.test(p.id || p.firm) && days(String(p.published).slice(0, 10), end) > FRESH_DAYS + 31) { delete p.published; counts.dropped++; }
    });
  }
  const left = Object.keys(readerNotes()).filter((k) => !used.has(k) && !k.startsWith("now|"));
  if (left.length) throw new Error(`data/poll-notes.json: no poll for ${left.slice(0, 5).join("; ")}${left.length > 5 ? ` and ${left.length - 5} more` : ""}`);
  const idle = [...parts].filter(([, ps]) => ps.some((p) => !p.used)).map(([id]) => id);
  if (idle.length) throw new Error(`data/poll-link-parts.json: no such link on ${idle.join("; ")}`);
  console.log(`past polls: ${counts.notes} readers' notes, ${counts.parts} links to part of a poll, ${counts.dated} publication days from the original, ${counts.dropped} wrong ones dropped`);
}
