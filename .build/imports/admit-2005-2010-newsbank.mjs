#!/usr/bin/env node
/* Apply only the reviewed 2005–2010 NewsBank admissions, against the CURRENT
   worktree. Dry-run by default; --apply makes the following targeted edits:

   • McCrindle 24 June 2010: exact printed n and its preferred-PM pair;
   • Newspoll 16–18 July 2010: only the two printed sex/major-party cells;
   • JWS 14–15 August 2010: the selected-seat (54-seat) aggregate, never a
     national probability sample or a supposed 54×400 respondent allocation;
   • ACNielsen 15 May 2008–19 August 2010: all 27 annual-table columns,
     with respondent-allocated AND previous-election-flow 2PP preserved.

   All new inputs are local: acnielsen-polls.csv, already-retained source
   receipts/PDFs and this worktree's own row stores. It never downloads or
   invokes Chrome. Re-running is intentionally a no-op. Merge rather than
   clone: concurrent Spectrum, 2011–14 and poll-wave-facts edits are preserved
   by modifying their own keys, not rewriting a pre-existing baseline. */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { writeAtomic } from "../atomic-write.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, "../..");
const read = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));

export const PATHS = {
  history: "data/history-polls-2004-2025.json",
  polls: "data/polls.json",
  demographics: "data/group-history-waves.json",
  acnCsv: "data/acnielsen-polls.csv",
  mcCrReceipt: "data/historical-polls/newsbank/weekend-australian/McCrindle_WeekendAustralian_2010-06-26_page-1.pdf",
  mcCrText: "data/historical-polls/newsbank/weekend-australian/McCrindle_WeekendAustralian_2010-06-26_page-1.receipt.json",
  npGenderReceipt: "data/historical-polls/newsbank/weekend-australian/Newspoll_WeekendAustralian_2010-07-24_page-3.pdf",
  npGenderText: "data/historical-polls/newsbank/weekend-australian/Newspoll_WeekendAustralian_2010-07-24_page-3.receipt.json",
  jwsReceipt: "data/historical-polls/newsbank/australian/JWS_Australian_2010-08-19_page-9.pdf",
  jwsText: "data/historical-polls/newsbank/australian/JWS_Australian_2010-08-19_page-9.receipt.json",
};

export const SOURCE_URL = Object.fromEntries(
  ["mcCrReceipt", "npGenderReceipt", "jwsReceipt"].map((key) => [key, `https://auspoltracker.com/${PATHS[key]}`]),
);
const JWS_SCOPE = "selected-seat-54";
export const SELECTED_SEAT_JWS = Object.freeze({ cycleScope: JWS_SCOPE });

export function receiptText(receipt) {
  return String(receipt.bodyHtml || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&(?:nbsp|amp);/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&(?:lsquo|rsquo);/g, "'")
    .replace(/&(?:ldquo|rdquo);/g, '"')
    .replace(/&#(?:39|8217);/g, "'")
    .replace(/&mdash;/g, "—")
    .replace(/\s+/g, " ")
    .trim();
}

export function requireReceiptText(file, exact) {
  if (!fs.existsSync(path.join(ROOT, file.replace(/\.receipt\.json$/, ".pdf")))) {
    const receiptPdf = read(file).pdf;
    if (!receiptPdf || !fs.existsSync(path.join(ROOT, receiptPdf))) throw new Error(`missing retained receipt PDF: ${file}`);
  }
  const text = receiptText(read(file));
  for (const quote of Array.isArray(exact) ? exact : [exact]) {
    // Normalize typographic quotation marks before comparing across retained
    // HTML variants. No quote can be supplied merely as a search snippet.
    const canonical = (s) => String(s).replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\s+/g, " ").trim();
    if (!canonical(text).includes(canonical(quote))) throw new Error(`receipt does not prove required text in ${file}: ${quote}`);
  }
  return text;
}

export function assertAdmissionReceipts() {
  const mccr = requireReceiptText(PATHS.mcCrText, [
    "conducted by McCrindle Research for the Nine Network",
    "conducted among 1258 people nationally",
    "led Tony Abbott as better prime minister by 64.8 per cent to 35.2 per cent",
  ]);
  if (!mccr.includes("leading the Coalition by 54 per cent to 46 per cent in two-party-preferred terms")) throw new Error("McCrindle wave identity changed");
  requireReceiptText(PATHS.npGenderText, [
    "39 per cent of men polled by Newspoll in mid-July, and 44 per cent of women",
    "42 per cent of men and just 33 per cent of women nominated the Coalition",
    "most recent Newspoll, compared to the Coalition's primary vote of 38 per cent",
  ]);
  requireReceiptText(PATHS.jwsText, [
    "JWS Research, interviewed an astonishing 28,000 people",
    "interactive voice response (IVR)",
    "JWS surveyed only the seats it believed might possibly be in play, numbering 54",
    "weighting by age and gender",
  ]);
}

export const num = (cell) => (/^-?\d+(?:\.\d+)?$/.test(String(cell ?? "").trim()) ? Number(cell) : 0);
export const pct = (cell) => (/^-?\d+(?:\.\d+)?$/.test(String(cell ?? "").trim()) ? Number(cell) : null);
export function csvRows(file) {
  const content = fs.readFileSync(path.join(ROOT, file), "utf8");
  if (content.includes("\r")) throw new Error(`unexpected newline convention in ${file}`);
  return content.trim().split("\n").map((line) => line.split(","));
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function upsertExact(rows, keyFn, proposed, where) {
  const key = keyFn(proposed);
  const matching = rows.filter((row) => keyFn(row) === key);
  if (matching.length > 1) throw new Error(`duplicate current rows at ${where}`);
  const existing = matching[0];
  if (!existing) return { changed: true, row: { ...proposed }, explanation: "new" };
  // Exact wave identities and supplies never overwrite one another on an
  // error. Source-note/URL fields may coexist with stronger sibling evidence;
  // in those fields an existing sourced value is kept, not clobbered.
  const merged = { ...existing };
  for (const [field, value] of Object.entries(proposed)) {
    if (value === undefined) throw new Error(`internal undefined proposed value: ${where}.${field}`);
    if (["sourceNote", "source", "releaseUrl"].includes(field) && existing[field] != null) continue;
    if (field in existing && !same(existing[field], value)) {
      throw new Error(`conflict at ${where}.${field}: current ${JSON.stringify(existing[field])}, proposed ${JSON.stringify(value)}`);
    }
    merged[field] = value;
  }
  return { changed: !same(existing, merged), row: merged, explanation: "merged" };
}

function identicalCellChecks(newRow, existingRow, keys, where) {
  for (const key of keys) if (existingRow[key] !== newRow[key]) {
    throw new Error(`${where}: current ${key} ${JSON.stringify(existingRow[key])} conflicts with source ${JSON.stringify(newRow[key])}`);
  }
}

export function applyAdmissions({ apply = false } = {}) {
  // Load fresh at invocation, never a pre-session copy. Receipt presence is
  // checked on every invocation so proof and mutation remain atomic.
  assertAdmissionReceipts();
  const H = read(PATHS.history);
  const D = read(PATHS.polls);
  const G = read(PATHS.demographics);
  const before = structuredClone({ H, D, G });
  const changes = [], skipped = [];
  const record = (file, oldValue, after) => {
    const compact = file === PATHS.history || file === PATHS.demographics;
    const encode = (v) => JSON.stringify(v, compact ? null : 2) + "\n";
    if (encode(oldValue) === encode(after)) skipped.push(file);
    else { changes.push({ file, status: "verified targeted admissions" }); if (apply) writeAtomic(path.join(ROOT, file), encode(after)); }
  };

  // McCrindle: the article proves n and preferred PM, not fieldwork start,
  // mode, base, a commissioning date beyond its own publication or approvals.
  const historyM = applyOne(H.polls, (r) => r.house === "McCrindle" && r.end === "2010-06-24", (r) => ({
    ...r, n: 1258,
  }), "McCrindle history");
  H.polls = historyM.rows;
  const ppm = { date: "2010-06-24", firm: "McCrindle", pmNet: null, oppNet: null, pmPpm: 64.8, oppPpm: 35.2 };
  const apprM = upsertExact(D.cycleApproval["2007"], (r) => `${r.date}|${r.firm}`, ppm, "McCrindle cycleApproval 2010-06-24");
  if (apprM.changed) D.cycleApproval["2007"].push(apprM.row);
  D.cycleApproval["2007"].sort((a, b) => a.date.localeCompare(b.date) || a.firm.localeCompare(b.firm));
  const mccrCycle = D.cyclePolls["2010"].find((r) => r.date === "2010-06-24" && r.firm === "McCrindle");
  if (!mccrCycle) throw new Error("expected existing McCrindle voting-intention row");
  const mccrIdentical = ["lnp", "alp", "grn", "oth", "tpp_lnp", "tpp_alp"];
  for (const key of mccrIdentical) {
    const want = { lnp: 38.8, alp: 42.7, grn: 12.1, oth: 6.4, tpp_lnp: 46, tpp_alp: 54 }[key];
    if (mccrCycle[key] !== want) throw new Error(`McCrindle cycle identity mismatch ${key}`);
  }
  mccrCycle.releaseUrl ||= SOURCE_URL.mcCrReceipt;
  const historyMcCr = historyM.updated;
  const mcFactValues = read("data/poll-wave-facts.json").waves.filter((r) => r.house === "McCrindle" && r.end === "2010-06-24");
  const mcPublication = mcFactValues.find((r) => r.field === "published")?.value;
  const mcClient = mcFactValues.find((r) => r.field === "client")?.value;
  if (mcPublication !== "2010-06-25" || mcClient !== "Nine News") {
    throw new Error("McCrindle client/publication facts changed; keep the exact-wave evidence, not a guessed replacement");
  }
  // This actual release predates the NewsBank story's 26 June dateline; the
  // client is the same Nine News organisation, named Nine Network in the
  // article, so current sourced metadata remains intact rather than clobbered.

  // Newspoll partial sex table. Every missing cell is null, including Green,
  // other and One Nation. Only overall GRN/OTH come from the already-matching
  // wave; they are NOT falsely attributed to the new article or sex cohorts.
  const npWave = H.polls.find((r) => r.house === "Newspoll" && r.end === "2010-07-18");
  if (!npWave) throw new Error("Newspoll 16–18 July wave missing");
  identicalCellChecks({ alp: 42, lnp: 38, grn: 12, oth: 8 }, npWave, ["alp", "lnp", "grn", "oth"], "Newspoll July sex-split anchor");
  const npGroup = {
    pollster: "Newspoll", date: "2010-07-18", dateStart: "2010-07-16",
    sample: 1140, published: "2010-07-24", source: SOURCE_URL.npGenderReceipt,
    partial: true,
    sourceNote: "Weekend Australian, 24 July 2010: only sex × ALP/Coalition shares are printed. GRN/OTH/ONP and subgroup n were not printed and stay null. Fieldwork and overall other party shares come from the matching existing 16–18 July wave (overall ALP 42, Coalition 38), not from the article's demographic table.",
    total: { alp: 42, lnp: 38, grn: 12, oth: 8, onp: null },
    dims: { gender: {
      Men: { alp: 39, lnp: 42, grn: null, oth: null, onp: null },
      Women: { alp: 44, lnp: 33, grn: null, oth: null, onp: null },
    } },
  };
  const genderM = upsertExact(G.waves, (r) => `${r.pollster}|${r.date}`, npGroup, "Newspoll July group-history row");
  if (genderM.changed) G.waves.push(genderM.row);
  G.waves.sort((a, b) => a.date.localeCompare(b.date) || a.pollster.localeCompare(b.pollster));

  // JWS is retained for the source ledger, excluded nationally downstream via
  // its cycleScope=selected-seat-54 guard. This is the best-supported handling
  // of a real 54-seat aggregate, not inserting a national-imputed 2PP.
  const jwsNote = "Selected-seat aggregate (54 seats JWS judged possibly in play), not an unqualified national poll. NewsBank, The Australian 19 Aug 2010 (page 9): 28,000 respondents, interactive voice response (robopoll), age/gender weighting. The review reports individual-seat samples of 400, not an authorised 54×400 allocation or a 21,600 total. Do not invent a party 2PP, a measured response rate, a seat list or a client from this article.";
  const jwsFacts = read("data/poll-wave-facts.json").waves.filter((r) => r.house === "JWS" && r.end === "2010-08-15");
  const jwsFact = (field) => jwsFacts.find((r) => r.field === field)?.value ?? null;
  if (jwsFact("base") !== "D" || jwsFact("published") !== "2010-08-18") {
    throw new Error("JWS's exact-wave base/publication metadata changed; reconcile rather than overwriting it");
  }
  const jwsHistory = applyOne(H.polls, (r) => r.house === "JWS" && r.end === "2010-08-15", (r) => ({
    ...r,
    base: "D", published: "2010-08-18",
    cycleScope: JWS_SCOPE, seatCount: 54, weighting: "age and gender",
    sourceNote: jwsNote, releaseUrl: SOURCE_URL.jwsReceipt,
  }), "JWS history");
  H.polls = jwsHistory.rows;
  const jwsCycle = {
    date: "2010-08-15", firm: "JWS",
    lnp: 42.2, alp: 36.5, grn: 14.9, onp: null, oth: 6.4,
    tpp_lnp: null, tpp_alp: null,
    cycleScope: JWS_SCOPE, seatCount: 54,
    sourceNote: jwsNote, releaseUrl: SOURCE_URL.jwsReceipt,
  };
  const jwsM = upsertExact(D.cyclePolls["2010"], (r) => `${r.date}|${r.firm}`, jwsCycle, "JWS cyclePolls 2010-08-15");
  if (jwsM.changed) D.cyclePolls["2010"].push(jwsM.row);

  // Acnielsen's exact wave columns: fieldwork dates and n come from history's
  // exact matching own annual-table extraction; all primary and two-party
  // readings come from its verbatim 28-column CSV, not invented cells.
  const acnCsv = csvRows(PATHS.acnCsv);
  const header = acnCsv.shift();
  if (header.length !== 28 || header[0] !== "date" || header[12] !== "family_first") throw new Error("ACNielsen CSV schema changed");
  const values = {};
  const textCell = (v) => v === "" || v == null ? "not printed" : v;
  for (const raw of acnCsv) {
    if (raw.length !== header.length) throw new Error("ACNielsen CSV row width changed");
    const c = Object.fromEntries(header.map((name, i) => [name, raw[i]]));
    if (c.date < "2008-01-01" || c.date > "2010-08-19" || c.election === "1") continue;
    const existing = H.polls.find((r) => r.house === "Nielsen" && r.end === c.date);
    if (!existing) throw new Error(`Nielsen has no exact history anchor ${c.date}`);
    const expected = { alp: pct(c.alp), lnp: pct(c.coalition), grn: pct(c.greens), n: pct(c.sample) };
    identicalCellChecks(expected, existing, ["alp", "lnp", "grn", "n"], `Nielsen ${c.date}`);
    if (existing.method !== "phone-live" || existing.base !== "R" || !existing.start) throw new Error(`Nielsen ${c.date} lost its phone/redistributed sample convention`);
    const othParts = { democrats: c.democrats, independents: pct(c.independents), familyFirst: pct(c.family_first), other: pct(c.other) };
    const oth = num(c.democrats) + num(c.independents) + num(c.family_first) + num(c.other);
    const hasSubthreshold = Object.values(othParts).some((v) => typeof v === "string" && /^<0\.5$/.test(v));
    const sub = hasSubthreshold ? Object.fromEntries(Object.entries(othParts).filter(([k, v]) => typeof v === "string" && /^<0\.5$/.test(v)).map(([k, v]) => [k, v])) : null;
    const priorSub = existing.othSubthreshold ? JSON.stringify(existing.othSubthreshold) : null;
    if (sub && priorSub !== JSON.stringify(sub)) {
      if (existing.othSubthreshold) throw new Error(`Nielsen ${c.date} conflicting subthreshold notes`);
      // The pre-existing numeric total does not reveal this printed share;
      // the numeric move to exact known components removes that ambiguity.
      if (!Number.isFinite(existing.oth) || existing.oth < oth) throw new Error(`Nielsen ${c.date} unexpected prior OTH`);
    }
    if (!sub && existing.oth !== oth) {
      // One documented discrepancy: 4–6 Feb 2010's own annual components sum
      // 9 (Democrat1/Independent3/FamilyFirst2/Other3), while history has 10.
      // The direct table, including its footnote about rounding, wins. Every
      // other mismatch aborts: don't normalise a row to force Σ100.
      if (c.date !== "2010-02-06" || existing.oth !== 10 || oth !== 9) throw new Error(`Nielsen ${c.date} OTH conflict (${existing.oth} vs printed components ${oth})`);
    }
    values[c.date] = { c, existing, othParts, oth, sub };
    const sourceNote = `${c.date.slice(0, 4)} ACNielsen annual table, exact fieldwork column ${existing.start}–${c.date} (n=${expected.n.toLocaleString("en-AU")}), telephone nationwide. Uncommitted voters were redistributed (base R). Published 2PP is respondent-allocated; tpp_alp_flow/tpp_lnp_flow preserves the separately printed preference-flow block at the 2007 election. OTH sums Democrat ${textCell(c.democrats)}, Independent ${textCell(c.independents)}, Family First ${textCell(c.family_first)}, Other ${textCell(c.other)}; literal sub-threshold cells stay labelled, not guessed to a numeric share.${c.date === "2010-02-06" ? " Direct components make OTH=9 (ALP 42 + Coalition 41 + Greens 10 = 93), distinguishing this from the previous history value 10; do not force the table's printed total to 100." : ""}`;
    const source = {
      firm: "ACNielsen", date: c.date,
      dateStart: existing.start, sample: expected.n, sampleBase: "R",
      lnp: expected.lnp, alp: expected.alp, grn: expected.grn, onp: null,
      oth, ...(sub ? { othSubthreshold: sub } : {}),
      tpp_lnp: pct(c.tpp_coalition), tpp_alp: pct(c.tpp_alp),
      tpp_lnp_flow: pct(c.tpp_flow_coalition), tpp_alp_flow: pct(c.tpp_flow_alp),
      tpp_alt_basis: c.tpp_flow_alp == null ? null : "preferences as they flowed at the 2007 election",
      sourceNote,
      releaseUrl: `https://auspoltracker.com/data/acnielsen/ACNielsenPoll${c.date.slice(0, 4)}.pdf`,
    };
    const cycM = upsertExact(D.cyclePolls["2010"], (r) => `${r.date}|${r.firm}`, source, `ACNielsen cycle ${c.date}`);
    if (cycM.changed) D.cyclePolls["2010"].push(cycM.row);
    const historyUpdate = applyOne(H.polls, (r) => r.house === "Nielsen" && r.end === c.date, (r) => {
      const next = { ...r, oth, sourceNote: r.sourceNote || sourceNote, releaseUrl: r.releaseUrl || source.releaseUrl };
      if (sub) next.othSubthreshold = sub;
      else delete next.othSubthreshold;
      return next;
    }, `Nielsen history ${c.date}`);
    H.polls = historyUpdate.rows;
  }
  if (Object.keys(values).length !== 27) throw new Error(`expected exactly 27 Nielsen columns, got ${Object.keys(values).length}`);
  for (const y of [2008, 2009, 2010]) {
    const count = Object.keys(values).filter((date) => date.startsWith(String(y))).length;
    if (count !== { 2008: 7, 2009: 8, 2010: 12 }[y]) throw new Error(`Nielsen year ${y}: ${count}, not expected count`);
  }
  D.cyclePolls["2010"].sort((a, b) => a.date.localeCompare(b.date) || a.firm.localeCompare(b.firm));

  for (const [file, key, after] of [
    [PATHS.history, "H", H],
    [PATHS.polls, "D", D],
    [PATHS.demographics, "G", G],
  ]) record(file, before[key], after);
  return { changed: changes, skipped, applied: apply,
    summary: { mcCrindleN: 1258, mcCrPpm: [64.8, 35.2], newsPollSexSplit: true, jwsScope: JWS_SCOPE, nielsenWaves: 27 },
  };
}

function applyOne(rows, predicate, updater, label) {
  const hits = rows.filter(predicate);
  if (hits.length !== 1) throw new Error(`${label}: expected exactly one current row, got ${hits.length}`);
  return { rows: rows.map((row) => predicate(row) ? updater(row) : row), updated: updater(hits[0]) };
}

const invoked = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invoked) {
  const apply = process.argv.includes("--apply");
  if (process.argv.length > 2 + (apply ? 1 : 0)) throw new Error("usage: node .build/imports/admit-2005-2010-newsbank.mjs [--apply]");
  const result = applyAdmissions({ apply });
  console.log(JSON.stringify(result, null, 2));
  if (!apply) console.log("(dry run — no files changed; pass --apply after reviewing this exact operation)");
}
