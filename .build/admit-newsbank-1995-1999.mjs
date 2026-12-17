#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import { writeAtomic } from "./atomic-write.mjs";
import { generateHistoricalManifest, insertHistoricalManifest } from "./assimilate-historical-poll-waves.mjs";

export const APPLY = process.argv.includes("--apply");
let canWrite = APPLY;
const ROOT = process.cwd();
const abs = (relative) => `${ROOT}/${relative}`;
const hosted = (relative) => `https://auspoltracker.com/${relative}`;
const sources = new Map();
export function source(relative) {
  const receipt = JSON.parse(fs.readFileSync(abs(receiptPath(relative)), "utf8"));
  assert.equal(receipt.pdf, relative);
  const text = String(receipt.bodyHtml || "").replace(/<br\s*\/?>(?=.)/g, " ").replace(/<[^>]+>/g, " ").replace(/&quot;|``/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
  const paragraphs = text.split(/(?:<p>|ABOUT THE POLL|\n{2,})/).map((s) => s.trim()).filter(Boolean);
  const key = receipt.docref;
  sources.set(key, { receipt, relative, text, paragraphs });
  return sources.get(key);
}
function getSource(relative) { return sources.get(receiptPath(relative)) || source(relative); }
function quote(relative, fragment) {
  const s = getSource(relative);
  const found = s.paragraphs.filter((part) => part.includes(fragment));
  assert(found.length, `${relative}: quotation not present: ${fragment}`);
  return found[0];
}
const receiptPath = (file) => file.replace(/\.pdf$/, ".receipt.json");
const NEWS = "data/historical-polls/newsbank";
const R = {
  mar95: `${NEWS}/sydney-morning-herald/AGB-McNair_SMH_1995-03-16_page-4.pdf`,
  jul95: `${NEWS}/sydney-morning-herald/AGB-McNair_SMH_1995-07-04_page-1.pdf`,
  aug95: `${NEWS}/sydney-morning-herald/AGB-McNair_SMH_1995-08-01_page-4.pdf`,
  aug16: `${NEWS}/sydney-morning-herald/AGB-McNair_SMH_1995-08-16_page-2.pdf`,
  sep95: `${NEWS}/sydney-morning-herald/AGB-McNair_SMH_1995-09-12_page-2.pdf`,
  sep26: `${NEWS}/sydney-morning-herald/AGB-McNair_SMH_1995-09-26_page-1.pdf`,
  lawrence: `${NEWS}/sydney-morning-herald/AGB-McNair_SMH_1995-09-27_page-2.pdf`,
  nov95: `${NEWS}/sydney-morning-herald/AGB-McNair_SMH_1995-11-21_page-2.pdf`,
  ageJan: `${NEWS}/age/AGB-McNair_Age_1996-01-29_page-1.pdf`,
  smhJan: `${NEWS}/sydney-morning-herald/AGB-McNair_SMH_1996-01-29_page-2.pdf`,
  frontJan: `${NEWS}/sydney-morning-herald/AGB-McNair_SMH_1996-01-29_page-1.pdf`,
  qJan: `${NEWS}/australian-associated-press/Quadrant_AAP_1996-01-28_page-none.pdf`,
  qFeb: `${NEWS}/australian-associated-press/Quadrant_AAP_1996-02-29_page-none.pdf`,
  qMar: `${NEWS}/australian-associated-press/Quadrant_AAP_1996-03-01_page-none.pdf`,
  pollFeb: `${NEWS}/sydney-morning-herald/Polls_SMH_1996-02-03_page-13.pdf`,
  morganSep: `${NEWS}/australian-associated-press/Morgan_AAP_1995-09-23_page-none.pdf`,
  morganAmbiguous: `${NEWS}/australian-associated-press/Morgan_AAP_1995-09-16_page-none.pdf`,
  morganFeb: `${NEWS}/australian-associated-press/Morgan_AAP_1996-02-26_page-none.pdf`,
  newspaperFeb: `${NEWS}/australian-associated-press/Newspoll_AAP_1996-02-26_page-none.pdf`,
  finalSmh: `${NEWS}/sydney-morning-herald/Polls_SMH_1996-03-04_page-2.pdf`,
  finalMar: `${NEWS}/sydney-morning-herald/AGB-McNair_SMH_1996-03-01_page-27.pdf`,
  finalAge: `${NEWS}/age/Polls_Age_1996-03-04_page-10.pdf`,
  finalAfr: `${NEWS}/australian-financial-review/Polls_AFR_1996-03-05_page-19.pdf`,
  nielsen98: `${NEWS}/sydney-morning-herald/ACNielsen_SMH_1998-10-03_page-1.pdf`,
  q98: `${NEWS}/advertiser/Quadrant_Advertiser_1998-10-01_page-1.pdf`,
  morgan98: `${NEWS}/courier-mail/Morgan_CourierMail_1998-09-29_page-7.pdf`,
  newspoll98: `${NEWS}/australian/Newspoll_Australian_1998-10-03_page-1.pdf`,
  age98: `${NEWS}/age/Polls_Age_1998-10-05_page-4.pdf`,
  ars98: `${NEWS}/age/ARS_Age_1998-10-01_page-12.pdf`,
  morganReview: `${NEWS}/australian/Morgan_Australian_1998-10-05_page-11.pdf`,
};
for (const [name, relative] of Object.entries(R)) {
  assert(fs.existsSync(abs(relative)), `${name}: PDF missing`);
  const receipt = source(relative);
  assert.equal(receipt.receipt.kind, "newsbank-text-rendition");
  assert.equal(fs.existsSync(abs(receiptPath(relative))), true);
}
function receiptNote(relative) {
  const s = getSource(relative);
  return `${s.receipt.title}; ${s.receipt.source}, ${s.receipt.published}; ${hosted(relative)}`;
}
function fact(facts, house, end, field, value, { allowMissing = false, preserveExisting = false } = {}) {
  const matches = facts.waves.filter((r) => r.house === house && r.end === end && r.field === field);
  assert(matches.length <= 1, `${house}|${end}: duplicate ${field}`);
  if (matches.length) {
    if (matches[0].value !== value) {
      if (preserveExisting) return { ...matches[0], preservedExisting: true };
      assert(allowMissing && matches[0].value != null, `${house}|${end}: preserve conflicting ${field}=${JSON.stringify(matches[0].value)} vs ${JSON.stringify(value)}`);
      matches[0].value = value;
    }
  } else facts.waves.push({ house, end, field, value });
  return { house, end, field, value };
}
function sortFacts(f) { f.waves.sort((a, b) => a.house.localeCompare(b.house) || a.end.localeCompare(b.end) || a.field.localeCompare(b.field)); }
function appendNote(row, note) {
  row.sourceNote = row.sourceNote ? (row.sourceNote.includes(note) ? row.sourceNote : `${row.sourceNote} ${note}`) : note;
}
function approval(D, { firm, date, cycle, pmNet = null, oppNet = null, pmPpm, oppPpm, note }) {
  const rows = D.cycleApproval[cycle];
  assert(Array.isArray(rows), `${firm} ${date}: missing leadership bucket`);
  const found = rows.filter((r) => r.date === date && r.firm === firm);
  assert(found.length <= 1, `${firm} ${date}: duplicate leadership row`);
  const row = found[0] || { date, firm, pmNet: null, oppNet: null };
  for (const [key, value] of Object.entries({ pmNet, oppNet, pmPpm, oppPpm })) {
    if (value != null) {
      if (row[key] != null) assert.equal(row[key], value, `${firm} ${date}: preserve conflicting ${key}`);
      row[key] = value;
    }
  }
  if (!found[0]) rows.push(row);
  appendNote(row, note);
  rows.sort((a, b) => a.date.localeCompare(b.date) || a.firm.localeCompare(b.firm));
  return row;
}

const agb95 = [
  { date: "1995-03-11", n: 2084, pm: 37, opp: 49, start: "1995-03-10", published: "1995-03-16", source: R.mar95, nQuote: "Sample size: 2,084", fieldQuote: "Date: March 10-12", pmQuote: "Mr Howard's preferred rating dropping one percentage point to 49 per cent, while Mr Keating's rating rose by the same amount to 37 per cent", modeQuote: "Method: Telephone", oppApproval: [57, 28] },
  { date: "1995-07-01", pm: 41, opp: 45, start: "1995-06-30", published: "1995-07-04", source: R.jul95, fieldQuote: "June30-July 2", pmQuote: "his vote has dropped 3 points to 45 per cent, as Mr Keating's vote went up 2 points to 41 per cent", noMetadata: true },
  { date: "1995-07-29", n: 2051, pm: 39, opp: 50, start: "1995-07-28", published: "1995-08-01", source: R.aug95, nQuote: "SAMPLE SIZE: 2,051", fieldQuote: "DATE: July 28-30", pmQuote: "50 per cent for Mr Howard to 39 per cent for Mr Keating", modeQuote: "METHOD: Telephone" },
  { date: "1995-08-12", n: 2056, pm: 42, opp: 45, start: "1995-08-11", published: "1995-08-16", source: R.aug16, nQuote: "Sample size: 2,056", fieldQuote: "August 11-13", pmQuote: "45 per cent of voters would prefer to have Mr Howard as Prime Minister, and 42 per cent prefer Mr Keating", modeQuote: "Method: Phone" },
  { date: "1995-09-09", n: 2052, pm: 39, opp: 48, start: "1995-09-08", published: "1995-09-12", source: R.sep95, nQuote: "Sample size: 2,052", fieldQuote: "Date: September 8-10", pmQuote: "one point to 48 per cent, while Mr Keating remains unchanged on 39 per cent", modeQuote: "Method: Telephone" },
  { date: "1995-09-23", n: 2056, start: "1995-09-22", published: "1995-09-27", source: R.lawrence, narrative: R.sep26, nQuote: "Sample size: 2,056", fieldQuote: "Date: September 22-24", modeQuote: "Method: Telephone", metadataOnly: true },
  { date: "1995-11-18", n: 2062, pm: 44, opp: 43, start: "1995-11-17", published: "1995-11-21", source: R.nov95, nQuote: "Sample: 2,062", fieldQuote: "Date: November 17-19", pmQuote: "Mr Keating is preferred by 44 per cent of voters, while Mr Howard is the choice of 43 per cent", modeQuote: "Method: Telephone", commitment: true },
];
const preferred = [];
for (const w of agb95) {
  const fieldSource = w.source === R.jul95 ? R.aug95 : w.source;
  quote(fieldSource, w.fieldQuote);
  if (w.pm) quote(w.source, w.pmQuote);
  if (!w.noMetadata) {
    quote(w.source, w.nQuote);
    quote(w.source, w.modeQuote);
  }
  if (w.narrative) quote(w.narrative, "The national figures in the poll conducted last weekend");
  preferred.push({ ...w, cycle: "1993", firm: "AGB McNair", pmName: "paul_keating", oppName: "john_howard", pollster: "AGB McNair" });
}
quote(R.mar95, "The only good news for Mr Keating was that he was able to make a slight dent in Mr Howard's status as preferred Prime Minister");
quote(R.mar95, "A clear majority of voters, 57 per cent, approve of Mr Howard's performance, while only 35 per cent approve of Mr Keating's. The same imbalance is reflected in the disapproval figures, with 56 per cent registering disapproval of Mr Keating and 28 per cent disapproving of Mr Howard.");
quote(R.sep95, "If undecided:");
quote(R.sep95, "These questions were repeated in relation to Mr Howard as Opposition leader.");
quote(R.lawrence, "Margin of error: Approximately 2 per cent");
quote(R.aug16, "Margin of error: Approx 2pc");
quote(R.morganSep, "weekends of September 9-10 and September 16-17");
preferred.push({ date: "1995-09-13", cycle: "1996", firm: "Morgan", pm: 35, opp: 48, start: "1995-09-09", pmName: "paul_keating", oppName: "john_howard", pollster: "Morgan", source: R.morganSep, pmQuote: "Mr Keating's approval rating was unchanged at 35 per cent, while Opposition Leader John Howard's rating fell two per cent to 48 per cent", sample: 2816, publication: "1995-09-24", publicationNote: "NewsBank displayDate September 23; article dateline CANBERRA, Sept 24 AAP" });
quote(R.morganSep, "CANBERRA, Sept 24 AAP");
quote(R.morganSep, "preferred prime minister");
quote(R.morganSep, "The Morgan poll was conducted");
preferred.push({ date: "1996-01-27", cycle: "1996", firm: "Quadrant", pm: 47, opp: 48, pmName: "paul_keating", oppName: "john_howard", pollster: "Quadrant", source: R.qJan, pmQuote: "John Howard narrowly ahead on 48 per cent as preferred prime minister, with incumbent PaulKeating on 47 per cent", startConflict: "AAP reports Thursday–Saturday, whereas the existing Friday start is 1996-01-26; do not overwrite from inference. AAP has ALP 43 / Coalition 46 on primary, contrary to SMH Pollwatch's 41 / 48 retained in cyclePolls." });
preferred.push({ date: "1996-01-26", cycle: "1993", firm: "AGB McNair", pm: 43, opp: 46, pmName: "paul_keating", oppName: "john_howard", pollster: "AGB McNair", source: R.smhJan, pmQuote: "Forty-six per cent of respondents nominated him as preferred Prime Minister, compared with 43 per cent for Mr Keating", postApproval: true });
preferred.push({ date: "1998-09-29", cycle: "1996", firm: "Quadrant", pm: 46, opp: 51, pmName: "john_howard", oppName: "kim_beazley", pollster: "Quadrant", source: R.q98, pmQuote: "Beazley has stretched his lead as preferred prime minister, shading Mr Howard by 51 per cent to 46 per cent" });

function mutateJson(relative, fn) {
  const file = abs(relative);
  const value = JSON.parse(fs.readFileSync(file, "utf8"));
  const before = JSON.stringify(value);
  fn(value);
  if (canWrite && JSON.stringify(value) !== before) writeAtomic(file, JSON.stringify(value, null, 2) + "\n");
  return value;
}
const csvCell = (s) => /[",\n]/.test(String(s)) ? `"${String(s).replace(/"/g, '""')}"` : String(s);
function splitCsv(input) {
  const tokens = []; let row = [], cell = "", quoted = false;
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (quoted && c === '"' && input[i + 1] === '"') { cell += '"'; i++; continue; }
    if (c === '"') { quoted = !quoted; continue; }
    if (!quoted && c === ",") { row.push(cell); cell = ""; continue; }
    if (!quoted && (c === "\n" || c === "\r")) { if (c === "\r" && input[i + 1] === "\n") i++; row.push(cell); tokens.push(row); row = []; cell = ""; continue; }
    cell += c;
  }
  if (cell || row.length) tokens.push([...row, cell]);
  return tokens.filter((r) => r.some((x) => x !== ""));
}
function mutateCsv(relative, header, appendRows) {
  const input = fs.existsSync(abs(relative)) ? fs.readFileSync(abs(relative), "utf8") : `${header.join(",")}\n`;
  const records = splitCsv(input);
  assert.deepEqual(records[0], header, `${relative}: header drift`);
  const existing = new Set(records.slice(1).map((row) => JSON.stringify(row)));
  for (const row of appendRows) {
    assert.equal(row.length, header.length);
    const key = JSON.stringify(row.map((v, i) => header[i] === "date" || header[i] === "role" || header[i] === "leader" || header[i] === "pollster" ? v : row[i]));
    const same = records.find((r) => JSON.stringify(r.map((v, i) => header[i] === "date" || header[i] === "role" || header[i] === "leader" || header[i] === "pollster" ? v : r[i])) === key);
    if (same) continue;
    assert(!existing.has(JSON.stringify(row)), `${relative}: duplicate row ${row}`);
    records.push(row);
  }
  records.slice(1).sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
  const output = records.map((row) => row.map(csvCell).join(",")).join("\n") + "\n";
  if (canWrite && input !== output) writeAtomic(abs(relative), output);
}

export function newsBankExclusions() {
  return [
    {
      sourceId: "newsbank:quadrant:1996:1599", firm: "Quadrant", date: null, publication: "1996-03-01 (AAP dateline; NewsBank display date 1996-02-29)", sample: 1599,
      reportedTwoParty: { ALP: 50.5, Coalition: 49.5 },
      receipt: R.qFeb, reason: "Only nationwide sample and reported 2PP are printed. Fieldwork, primary splits, interview mode and undecided treatment are unknown. Do not use publication as a wave date, infer primaries or merge it with the separate n=2,500 reading.",
      quote: quote(R.qFeb, "The Quadrant Research Services poll of 1,599 voters throughout Australia"),
    },
    {
      sourceId: "newsbank:quadrant:1996:2500", firm: "Quadrant", date: null, publication: "1996-03-02 (AAP dateline; NewsBank display date 1996-03-01)", sample: 2500,
      reportedTwoParty: { ALP: 49, Coalition: 51 }, receipt: R.qMar,
      reason: "Separate national reading from the n=1,599 account. Only sample and reported 2PP are printed. Fieldwork, primary splits, interview mode and undecided treatment remain unknown; no publication-date wave key or residual Other is inferred. Dickson, Hinkler and Leichhardt figures are seat-level and excluded.",
      quote: quote(R.qMar, "The Quadrant Research Services poll of 2,500 voters throughout Australia"),
    },
    {
      sourceId: "newsbank:agb-mcnair:1996:pre-announcement", firm: "AGB McNair", date: null, printedPeriod: "26 & 27 Jan 1996, pre-announcement subsample", sample: 790,
      reportedPrimary: { ALP: 40, Coalition: 45 }, reportedTwoParty: { ALP: 47, Coalition: 53 }, receipt: R.ageJan,
      reason: "Distinct pre-election-announcement subsample, with separate figures from the post-announcement n=1,276. Do not overwrite or duplicate the existing AGB McNair 1996-01-26 midrange wave key, assign aggregate Other to DEM, or infer an unprinted undecided basis.",
      quote: quote(R.ageJan, "The pre- announcement coalition lead was 45-40 per cent"),
    },
    {
      sourceId: "newsbank:morgan:1995:unclassified-support", firm: "Morgan", date: null, printedPublication: "1995-09-17 AAP dateline", printedSupport: { ALP: 36, Coalition: 54 }, receipt: R.morganAmbiguous,
      reason: "Unclassified 'voter support' pair. The same text separately prints 48/38 as an expectation of who will win, which is excluded as electoral expectation, not voting intention. Fieldwork, sample, mode and the 54/36 measure are unresolved; do not force a match with the midrange 1995-09-13 wave.",
      quote: quote(R.morganAmbiguous, "Voter support for the coalition rose to 54 per cent"),
      expectationExcluded: quote(R.morganAmbiguous, "Expectations of an ALP win fell seven points to 38 per cent"),
    },
  ];
}
function finalLink(D, year, firm, updater) {
  const row = D.polls.find((r) => r.year === year && r.firm === firm);
  assert(row, `final-poll-links: no ${year} ${firm}`);
  updater(row);
}
function corroborate(row, relative, note) {
  const source = getSource(relative);
  const value = { docref: source.receipt.docref, title: source.receipt.title, url: hosted(relative), note };
  row.newsBankCorroboration ||= [];
  if (!row.newsBankCorroboration.some((r) => r.docref === value.docref)) row.newsBankCorroboration.push(value);
  appendNote(row, note, "evidence");
}
function appendFinalSource(row, relative, label) {
  row.sources ||= [];
  const url = hosted(relative);
  if (!row.sources.some((s) => s.url === url)) row.sources.push({ url, label });
}
function applyFinalPolls() {
  mutateJson("data/final-poll-links.json", (D) => {
    finalLink(D, 1996, "AGB McNair", (r) => {
      assert.equal(r.n, 3000);
      assert.equal(r.nText, "nearly 3,000", "keep the approved approximate wording; never turn the rounded review into a false exact count");
      assert.equal(r.nApprox, true);
      corroborate(r, R.finalSmh, "Contemporaneous Pollwatch, 4 Mar 1996: '3,000 for Herald-AGB McNair', collected over several nights in the final week. This corroborates the nearly-3,000 rounded total; it does not replace the separate Age Friday-night 1,525 reading or supply an exact-wave mode. Existing nText='nearly 3,000' and nApprox=true are retained.");
      corroborate(r, R.finalMar, "The 1 March Herald report calls the aggregate a polling-composite of every night that week and reports ALP 39 / Coalition 47, reported two-party 47/53. Retained NewsBank page 27 supplements, not replaces, the existing page 28 table source.");
    });
    finalLink(D, 1996, "Newspoll", (r) => {
      assert.equal(r.n, 4000);
      corroborate(r, R.finalSmh, "Contemporaneous Pollwatch, 4 Mar 1996: 4,000 sample, collected over several nights of the final week. It supplies no exact fieldwork dates or exact-wave mode. Another 4 Mar Age review says Coalition 52.5; the AFR narrative/repo archive Coalition 53.5 / ALP 46.5 is retained without averaging or rewriting, and AFR's extracted 55 table cell is treated as a text-export defect, not a third poll.");
    });
    finalLink(D, 1998, "ACNielsen", (r) => {
      assert.equal(r.n, 2025);
      corroborate(r, R.nielsen98, "SMH, 3 Oct 1998: Labor 40, Coalition 42, One Nation 7 and 50–50 two-party. This body does not add sample, mode or undecided detail; n=2,025, 30 Sep–1 Oct date and mode remain supported by the existing annual table and AgePoll box, with its existing uncommitted-redistribution note.");
    });
    finalLink(D, 1998, "Newspoll", (r) => {
      assert.equal(r.n, 2618);
      corroborate(r, R.newspoll98, "The original 3 Oct Australian: Labor 44 / Coalition 40, reported two-party 53/47, preferred PM Beazley 41 / Howard 40, satisfaction Beazley 51 / Howard 44. TABLE AVAILABLE is not extracted in this body; exact n=2,618 and existing mode/sample-selection evidence remain from the other exact-wave sources, not this text.");
    });
    finalLink(D, 1998, "ARS", (r) => {
      corroborate(r, R.ars98, "Age, 1 Oct 1998, identifies ARS's Mark Textor as The Bulletin's new pollster and describes far closer late results. It supplies no new exact sample, interview mode, fieldwork or numeric undecided share; the existing reported final figures and method-tier are unchanged.");
    });
    finalLink(D, 1998, "Roy Morgan (second series)", (r) => appendNote(r, "Conflict preserved: Courier-Mail, 29 Sep 1998, ties Labor 46.5 / Coalition 37.5 to a nationwide face-to-face sample of 1,197 taken 19–20 September. Those exact primaries are also filed on a 3 October second-series row. Do not transfer n=1,197 or the 19–20 Sep dates to the 3 Oct row, the separate 27 Sep second-series wave, or the 30 Sep–1 Oct telephone wave. A separate 5 Oct Australian retrospective describes a late Labor 50.5 two-party share; no unrounded official sample or fieldwork reconciliation is printed.", "evidence"));
  });
  mutateJson("data/final-poll-methods.json", (D) => {
    for (const { year, firm, sources } of [
      { year: 1996, firm: "AGB McNair", sources: [[R.finalSmh, "SMH Pollwatch, 4 Mar 1996 (rounded 3,000 multi-night total; NewsBank text PDF)"], [R.finalMar, "SMH, 1 Mar 1996 page 27 (aggregate polling description; NewsBank text PDF)"]] },
      { year: 1996, firm: "Newspoll", sources: [[R.finalSmh, "SMH Pollwatch, 4 Mar 1996 (4,000 multi-night total; NewsBank text PDF)"]] },
      { year: 1998, firm: "ACNielsen", sources: [[R.nielsen98, "SMH, 3 Oct 1998 (VI corroboration; not a sample/mode source; NewsBank text PDF)"]] },
      { year: 1998, firm: "Newspoll", sources: [[R.newspoll98, "The Australian, 3 Oct 1998 (VI and leadership; TABLE AVAILABLE not extracted; NewsBank text PDF)"]] },
      { year: 1998, firm: "ARS", sources: [[R.ars98, "Age, 1 Oct 1998 (narrative only; no new n or method; NewsBank text PDF)"]] },
      { year: 1998, firm: "Roy Morgan (second series)", sources: [[R.morgan98, "Courier-Mail, 29 Sep 1998 (same primaries as 19–20 Sep face-to-face n=1,197; duplicate/date conflict unresolved; NewsBank text PDF)"]] },
    ]) {
      const row = D.polls.find((r) => r.year === year && r.firm === firm);
      assert(row, `final-poll-methods: no ${year} ${firm}`);
      for (const [relative, label] of sources) appendFinalSource(row, relative, label);
    }
  });
  mutateJson("data/final-poll-sizes.json", (D) => {
    for (const [firm, n, relative, note] of [
      ["AGB McNair", 3000, R.finalSmh, "Rounded multi-night total. Pollwatch says 3,000; the original 2 Mar account says nearly 3,000, so the existing approximation flag remains true. Do not confuse with the separate Age last-night n=1,525."],
      ["Newspoll", 4000, R.finalSmh, "Pollwatch's rounded 4,000 multi-night total; no exact fieldwork window or mode is printed here."],
    ]) {
      assert(!D.polls.some((r) => r.year === 1996 && r.firm === firm && r.n !== n));
      if (!D.polls.some((r) => r.year === 1996 && r.firm === firm)) D.polls.push({ year: 1996, firm, n, source: [hosted(relative)], note });
    }
  });
  quote(R.finalAge, "Newspoll came closest to the final result by predicting a coalition vote of 52.5 per cent");
  quote(R.finalAfr, "Newspoll 's final figures, published in The Weekend Australian had the Coalition leading 53.5: 46.5");
}

export function applyNewsBank1995to1999({ apply = APPLY } = {}) {
  const previousWriteFlag = canWrite;
  canWrite = apply;
  try {
  quote(R.finalSmh, "3,000 for Herald- AGB McNair and 4,000 for Newspoll");
  const changes = [];
  mutateJson("data/polls.json", (D) => {
    for (const w of preferred) {
      if (w.metadataOnly) {
        assert(w.pm == null && w.opp == null, `${w.date}: metadata-only source cannot create leadership figures`);
        changes.push(`sample/method/publication metadata only ${w.firm} ${w.date}; no preferred PM reported`);
        continue;
      }
      assert(Number.isFinite(w.pm) && Number.isFinite(w.opp), `${w.date}: preferred-PM entry must contain both values or be metadata-only`);
      const row = approval(D, { firm: w.firm, date: w.date, cycle: w.cycle, pmNet: w.postApproval ? -12 : null, oppNet: w.postApproval ? 14 : null, pmPpm: w.pm, oppPpm: w.opp, note: `NewsBank retained report: ${receiptNote(w.source)}. Published preferred-PM pair, not approval. ${w.publicationNote || "The filing key is the existing historical wave key, not an inferred fieldwork end."}${w.startConflict ? ` Conflict: ${w.startConflict}` : ""}${w.postApproval ? " Post-announcement approval: Keating 40 approve / 52 disapprove; Howard 53 / 39, hence -12 / +14. This replaces the former inaccurate statement that net approval was not asked; pre/post comparison baselines differ from SMH's mid-January comparison and are not mixed." : ""}` });
      void row;
      changes.push(`preferred PM ${w.firm} ${w.date}: ${w.pm}/${w.opp}`);
      if (w.commitment) {
        quote(w.source, "About 7 per cent of those polled were uncommitted to any party, and 31 per cent said they were \"weakly committed\"");
        const vi = D.cyclePolls["1996"].find((r) => r.firm === w.firm && r.date === w.date);
        assert(vi, `${w.firm} ${w.date}: VI row missing`);
        if (vi.soft != null) assert.equal(vi.soft, 31, `${w.date}: preserve existing question-specific soft value`);
        vi.soft = 31;
        assert(vi.und == null || vi.und === 7, `${w.date}: only this admission's misplaced und field is relocated`);
        delete vi.und;
        appendNote(vi, "Commitment wording printed separately in the 21 Nov 1995 Herald article: 7% were uncommitted to any party and 31% weakly committed. These are question-specific und/soft measures, not an invented undecided-allocation basis or a Newspoll-equivalent soft split.");
      }
    }
    mutateJson("data/newsbank-question-evidence.json", (Q) => {
      quote(R.nov95, "About 7 per cent of those polled were uncommitted to any party");
      quote(R.nov95, "31 per cent said they were \"weakly committed\"");
      quote(R.nov95, "Sample: 2,062");
      quote(R.nov95, "Date: November 17-19");
      quote(R.nov95, "Method: Telephone");
      const receipt = getSource(R.nov95).receipt;
      const record = {
        id: "agb-mcnair-1995-11-18-party-commitment",
        house: "AGB McNair", question: "Commitment to a party, using the article's uncommitted and weakly committed wording",
        date: "1995-11-18", published: "1995-11-21", surveyDateLabel: "17–19 November 1995",
        dateBasis: "The existing canonical wave key is 1995-11-18; the source's 17–19 November label is retained without deriving or widening its fieldwork end.",
        sample: 2062, mode: "telephone", publisher: receipt.source,
        sourceReceipt: receiptPath(R.nov95), url: hosted(R.nov95),
        allVoters: { uncommitted: 7, weaklyCommitted: 31 },
        unprinted: "Other commitment shares, absences and totals remain unknown; no residual is computed to complete 100.",
        qualifications: "This separate question's uncommitted and weakly committed cells are not an undecided-residue term, Resolve's soft share or RedBridge's non-solid measure. The ordinary poll row retains soft=31 with its source note; the 7% reading belongs here, not the primary-row und field.",
        quotes: ["About 7 per cent of those polled were uncommitted to any party", "31 per cent said they were \"weakly committed\"", "Sample: 2,062", "Date: November 17-19", "Method: Telephone"],
      };
      const matches = Q.questions.filter((p) => p.id === record.id);
      if (!matches.length) Q.questions.push(record);
      else { assert.equal(matches.length, 1, `${record.id}: unique commitment evidence`); assert.deepEqual(matches[0], record, `${record.id}: unchanged verified commitment evidence`); }
    });
    const vi1995 = D.cyclePolls["1996"].find((r) => r.firm === "Morgan" && r.date === "1995-09-13");
    assert(vi1995, "Morgan midrange September wave missing");
    assert.deepEqual([vi1995.alp, vi1995.lnp, vi1995.tpp_alp, vi1995.tpp_lnp], [39.5, 44, 48, 52]);
    appendNote(vi1995, `NewsBank, 23 Sep 1995 (AAP dateline 24 Sep), The Bulletin: 1st-preference ALP 39.5, Coalition 44, Democrats 5.5, Greens 5, independents 6; reported two-party ALP 48 / Coalition 52. Fieldwork weekends 9–10 and 16–17 Sep, n=2,816 nationwide. Existing 13 Sep midrange key is retained; it is not asserted to be the fieldwork end. Publication/display and fieldwork dates are different. Mode and undecided treatment are not stated in this receipt.`);
    quote(R.morganSep, "The coalition would still have won an election based on that survey");
    quote(R.morganSep, "The Australian Democrats dropped 0.5 per cent to 5.5 per cent");
    const q98 = D.cyclePolls["1998"].find((r) => r.firm === "Quadrant" && r.date === "1998-09-29");
    assert(q98, "29 Sep Quadrant wave missing");
    assert.deepEqual([q98.alp, q98.lnp, q98.tpp_alp, q98.tpp_lnp], [43, 41, 51, 49]);
    q98.url ||= hosted(R.q98);
    appendNote(q98, `Advertiser, 1 Oct 1998: nationwide sample 1,006, Monday–Tuesday 28–29 Sep, reported ALP 43 / Coalition 41 / One Nation 6 / Democrats 6 / Greens and Other 2 each and 51/49 two-party, independent corroboration of the same existing wave. Preferred PM Beazley 51 / Howard 46; ages 18–24 Beazley 61 / Howard 36. No mode or undecided-allocation basis is printed. The later 30 Sep–1 Oct 42/42, 50/50 row remains distinct. Existing Courier-Mail method link and client are retained alongside this Advertiser receipt.`);
    const duplicate = D.cyclePolls["1998"].find((r) => r.firm === "Morgan (second series)" && r.date === "1998-10-03");
    assert(duplicate, "Morgan conflict row missing");
    appendNote(duplicate, `Conflict, not a new wave: ${receiptNote(R.morgan98)} prints the same Labor 46.5 / Coalition 37.5 primaries for the face-to-face n=1,197 poll taken 19–20 Sep. Those dates and sample belong to the existing plain Morgan 1998-09-20 row. Do not silently redate, refile or delete this second-series row without further adjudication; no independent final-wave sample is claimed. Reported 2PP values already on file are not supplied by this NewsBank body.`);
    const q1996 = D.cyclePolls["1996"].find((r) => r.firm === "Quadrant" && r.date === "1996-01-27");
    assert(q1996, "January 1996 Quadrant row missing");
    q1996.url ||= hosted(R.qJan);
    appendNote(q1996, `AAP 29 Jan 1996: n=1,527, Thursday–Saturday, preferred PM Howard 48 / Keating 47; AAP gives ALP 43 / Coalition 46. SMH Pollwatch 3 Feb gives the retained 48 / 41 and 53 / 47. The different primary account, and whether the author called the outlet Herald Sun or Daily Telegraph, remain explicit conflicts; existing fieldwork start 1996-01-26 is not overwritten.`);
  });
  mutateJson("data/poll-wave-facts.json", (F) => {
    for (const w of agb95) {
      if (!w.noMetadata) {
        fact(F, "AGB McNair", w.date, "sample", w.n);
        fact(F, "AGB McNair", w.date, "mode", "Telephone");
        fact(F, "AGB McNair", w.date, "start", w.start);
        fact(F, "AGB McNair", w.date, "published", w.published);
        fact(F, "AGB McNair", w.date, "client", "Sydney Morning Herald");
        fact(F, "AGB McNair", w.date, "method_url", hosted(w.source));
      }
      changes.push(`AGB McNair ${w.date} metadata/PPM${w.noMetadata ? " (PPM only; sample/mode unprinted)" : ""}`);
    }
    fact(F, "AGB McNair", "1996-01-26", "sample", 1276);
    fact(F, "AGB McNair", "1996-01-26", "mode", "Telephone");
    fact(F, "AGB McNair", "1996-01-26", "published", "1996-01-29");
    fact(F, "AGB McNair", "1996-01-26", "client", "Sydney Morning Herald / The Age");
    fact(F, "AGB McNair", "1996-01-26", "method_url", hosted(R.smhJan));
    fact(F, "Morgan", "1995-09-13", "sample", 2816);
    fact(F, "Morgan", "1995-09-13", "method_url", hosted(R.morganSep));
    fact(F, "Morgan", "1995-09-13", "client", "The Bulletin");
    fact(F, "Morgan", "1995-09-13", "published", "1995-09-24");
    fact(F, "Morgan", "1996-02-25", "sample", 1530);
    fact(F, "Morgan", "1996-02-25", "published", "1996-02-27");
    quote(R.morganFeb, "The survey of 1,530 voters nationwide");
    quote(R.morganFeb, "CANBERRA, Feb 27 AAP");
    quote(R.morganFeb, "support for the ALP rose by 1.5 points to 49 per cent, while coalition support fell by the same amount to 51 per cent");
    fact(F, "Morgan", "1996-02-25", "method_url", hosted(R.morganFeb), { preserveExisting: true });
    fact(F, "Newspoll", "1996-02-25", "sample", 1716);
    fact(F, "Newspoll", "1996-02-25", "mode", "Telephone");
    fact(F, "Newspoll", "1996-02-25", "published", "1996-02-27");
    fact(F, "Newspoll", "1996-02-25", "client", "The Australian");
    fact(F, "Newspoll", "1996-02-25", "method_url", hosted(R.newspaperFeb));
    quote(R.newspaperFeb, "The telephone survey of 1716 voters around Australia");
    quote(R.newspaperFeb, "SYDNEY, Feb 27 AAP");
    fact(F, "Quadrant", "1996-01-27", "sample", 1527);
    fact(F, "Quadrant", "1996-01-27", "published", "1996-01-29");
    fact(F, "Quadrant", "1996-01-27", "method_url", hosted(R.qJan), { preserveExisting: true });
    // Keep the older Daily Telegraph/Herald Sun attribution unresolved; no invented client or start-day repair.
    fact(F, "Quadrant", "1998-09-29", "sample", 1006);
    fact(F, "Quadrant", "1998-09-29", "published", "1998-10-01");
    // The existing Canberra Times method_url/client fields deliberately stay; q98.url adds Advertiser's original.
    sortFacts(F);
  });
  quote(R.smhJan, "Date: Jan 26&27");
  quote(R.smhJan, "Sample size: 790 & 1,276");
  quote(R.smhJan, "Method: Telephone");
  quote(R.ageJan, "The post-announcement poll, of 1276 people");
  quote(R.ageJan, "The pre- announcement coalition lead was 45-40 per cent");
  quote(R.frontJan, "A spokesman for AGB - Mcnair urged caution with the result because of the size of the sample (1,200 respondents)");
  quote(R.qJan, "The poll of 1527 voters throughout Australia on Thursday, Friday and Saturday");
  quote(R.pollFeb, "Quadrant for The Daily Telegraph");

  // Four-point performance measures are retained below as supplementary
  // ratings. data/leader-splits.csv is generated exclusively by
  // extract-leader-splits.mjs; never mutate or append that derived table here.
  const leaderCsv = ["date", "leader", "role", "measure", "approve", "disapprove", "undecided", "base", "sample_n", "pollster", "date_basis", "note", "article_id", "url"];
  const leaderRows = [
    ["1995-03-11", "john_howard", "opposition", "performance-rating-4pt", 57, 28, "", "all voters", 2084, "AGB McNair", "printed fieldwork range, midrange wave key", "Herald-AGB McNair, 10–12 Mar 1995; nationwide telephone; n=2,084; Howard approval 57, disapproval 28. Keating 35 / 56 is already in leader-splits; do not change it", "news/11BCA966C6B57010", hosted(R.mar95)],
    ["1996-01-26", "paul_keating", "pm", "performance-rating-4pt", 40, 52, "", "all voters", 1276, "AGB McNair", "post-announcement sample on existing midrange key", "29 Jan SMH/Age: Keating 40 approve / 52 disapprove in the post-announcement sample. Earlier mid-January comparison and 1,200 vs 1,276 sample descriptions are conflicts, not averaged", "news/11BCA592C5E3C830", hosted(R.smhJan)],
    ["1996-01-26", "john_howard", "opposition", "performance-rating-4pt", 53, 39, "", "all voters", 1276, "AGB McNair", "post-announcement sample on existing midrange key", "29 Jan SMH/Age: Howard 53 approve / 39 disapprove in the post-announcement sample. Don't import the different pre-announcement/mid-January baseline", "news/11BCA592C5E3C830", hosted(R.smhJan)],
  ];
  mutateCsv("data/newspapers-leader-ratings.csv", leaderCsv, leaderRows);
  const ppmHeader = ["date", "candidate_pm", "candidate_opposition", "share_pm", "share_opposition", "uncommitted", "pollster", "date_basis", "note", "article_id", "url"];
  const remainder = preferred.filter((w) => !w.metadataOnly).map((w) => {
    const ref = getSource(w.source);
    return [w.date, w.pmName, w.oppName, w.pm, w.opp, "", w.pollster, w.cycle === "1993" && w.firm === "AGB McNair" ? "historical midrange wave key" : "printed fieldwork/end wave key", `${ref.receipt.title}, ${ref.receipt.source}, ${ref.receipt.published}. Preferred PM pair only; no approval or uncommitted figure inferred. ${w.publicationNote || ""}${w.startConflict || ""}${w.postApproval ? "Post-announcement approval and 26&27 Jan dates are distinct from the existing table window 26–28 Jan" : ""}`, ref.receipt.docref, hosted(w.source)];
  });
  mutateCsv("data/newspapers-preferred-pm.csv", ppmHeader, remainder);
  mutateJson("data/newspapers-group-tables.json", (D) => {
    D.leaderTables ||= [];
    const table = {
      id: "quadrant-1998-09-29-preferred-pm-age", pollster: "Quadrant", paper: "The Advertiser", published: "1998-10-01", page: 1,
      newsBankDocRef: "news/0FC2670813E267EE", pdf: R.q98.replace(/\.receipt\.json$/, ".pdf").replace(/^data\//, ""), sample: 1006, fieldwork: "Monday–Tuesday 28–29 Sep 1998",
      question: "Preferred prime minister, all voters and age band; this is leadership, not primary voting intention or satisfaction",
      leaders: ["John Howard", "Kim Beazley"], overall: { Howard: 46, Beazley: 51 },
      cols: ["preferred"], ratingsBasis: "printed-components-not-a-complete-share-base",
      expectedLeaderTotals: { "John Howard|18–24": 36, "Kim Beazley|18–24": 61 },
      byAge: { "John Howard": { "18–24": [36] }, "Kim Beazley": { "18–24": [61] } },
      directionOnly: { "over 55": "Howard led Beazley; no numerical split printed" },
      unprintedRemainder: "Uncommitted share, remainder and response counts are not supplied; no arithmetic remainder filed",
    };
    quote(R.q98, "Mr Beazley was more popular than Mr Howard with every age group except those over 55");
    quote(R.q98, "The most marked difference was with people aged 18 to 24, of whom 61 per cent preferred Mr Beazley and 36 per cent Mr Howard");
    const existing = D.leaderTables.findIndex((r) => r.id === table.id);
    if (existing < 0) D.leaderTables.push(table);
    else {
      assert.deepEqual({ ...D.leaderTables[existing], pdf: table.pdf }, table, `${table.id}: only the PDF path may change`);
      D.leaderTables[existing] = table;
    }
  });
  applyFinalPolls();
  const D = JSON.parse(fs.readFileSync(abs("data/polls.json"), "utf8"));
  const manifest = generateHistoricalManifest(D);
  insertHistoricalManifest(D, manifest);
  const target = "data/historical-poll-waves.json";
  if (apply && fs.readFileSync(abs(target), "utf8") !== JSON.stringify(manifest, null, 2) + "\n") {
    writeAtomic(abs(target), JSON.stringify(manifest, null, 2) + "\n");
  }
  return { applied: apply, changes, heldPartialReadings: newsBankExclusions().map((r) => r.sourceId) };
  } finally { canWrite = previousWriteFlag; }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  process.stdout.write(`${JSON.stringify(applyNewsBank1995to1999(), null, 2)}\n`);
