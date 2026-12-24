#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { parseCsv } from "../build-trove-leadership.mjs";

const ROOT = process.cwd();
const REVIEW_DATE = "2026-12-15";
const readJson = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));
const text = (value) => String(value ?? "").replace(/\s+/g, " ").trim();
const field = (value) => text(value).replaceAll("|", "/");
const urlId = (url) => {
  const value = text(url);
  const match = value.match(/\/article\/(\d+)/) || value.match(/\/article(\d+)(?:[/?&#]|$)/);
  return match ? match[1] : null;
};
const troveUrl = (articleId) => /^\d+$/.test(text(articleId)) ? `https://trove.nla.gov.au/newspaper/article/${articleId}` : null;

function csvObjects(filename) {
  const rows = parseCsv(fs.readFileSync(path.join(ROOT, filename), "utf8"));
  const headers = rows.shift();
  return rows.map((cells) => Object.fromEntries(headers.map((key, i) => [key, cells[i] ?? ""])));
}

export function buildSourceLedger() {
  const sources = new Map();
  const captureDir = ".build/poll-articles/Trove articles";
  const captureFiles = fs.existsSync(path.join(ROOT, captureDir)) ? fs.readdirSync(path.join(ROOT, captureDir)).sort() : [];
  const evidence = (id) => {
    if (!/^\d+$/.test(id)) return [];
    const matcher = new RegExp(`(?:^|[-_.])${id}(?:[-_.]|$)`);
    return captureFiles.filter(file => matcher.test(file) && (file.endsWith(".html") || file.endsWith(".pdf")))
      .map(file => `${captureDir}/${file}`);
  };
  function add({ id, url, date, house, status, role, reason, captures = [], dateUnresolved = false }) {
    const sourceUrl = /^https?:\/\//.test(text(url)) ? text(url) : "";
    const troveId = text(id) || urlId(sourceUrl);
    if (troveId && !/^\d+$/.test(troveId)) return;
    const canonical = troveId ? troveUrl(troveId) : null;
    const key = canonical || sourceUrl || `unlinked:${sources.size + 1}`;
    const record = sources.get(key) || {
      id: troveId || "", url: sourceUrl || canonical || "", date: "", house: "",
      roles: new Set(), reviews: new Set(), reasons: new Set(), captures: [], dateUnresolved: false,
    };
    if (!record.date && date) record.date = text(date);
    if (!record.house && house) record.house = text(house);
    if (!record.url && sourceUrl) record.url = sourceUrl;
    if (status) record.reviews.add(status);
    if (role) record.roles.add(role);
    if (reason) record.reasons.add(text(reason));
    record.dateUnresolved ||= dateUnresolved === true;
    record.captures = [...new Set([...record.captures, ...captures])].sort();
    sources.set(key, record);
  }

  for (const row of csvObjects("data/trove-poll-articles.csv")) add({
    id: row.id, url: row.url, date: row.date,
    house: row.pollster || "metadata-selected poll report",
    status: "metadata-selected",
  });

  for (const row of csvObjects("data/trove-primary-vote.csv")) add({
    id: row.article_id, url: row.url, date: row.date, house: row.pollster,
    role: "raw-primary-vote", reason: [row.date_basis, row.note].filter(Boolean).join("; "),
  });
  for (const row of csvObjects("data/trove-leader-approval.csv")) add({
    id: row.article_id, url: row.url, date: row.date,
    house: row.pollster || row.leader,
    role: `leadership/${row.measure || "rating"}${row.role ? `/${row.role}` : ""}`,
    reason: [row.base, row.date_basis, row.note].filter(Boolean).join("; "),
  });
  for (const row of csvObjects("data/trove-preferred-pm.csv")) add({
    id: row.article_id, url: row.url, date: row.date,
    house: row.pollster || `${row.candidate_pm || ""} / ${row.candidate_opposition || ""}`,
    role: row.measure || "preferred-pm", reason: [row.date_basis, row.note].filter(Boolean).join("; "),
  });
  const groups = readJson("data/newspapers-group-tables.json");
  for (const [lane, rows] of Object.entries(groups)) {
    if (!Array.isArray(rows)) continue;
    for (const record of rows) {
      if (!record || typeof record !== "object") continue;
      const id = record.troveId || record.articleId || "";
      const url = record.url || record.sourceUrl || (id ? troveUrl(id) : "");
      add({
        id, url, date: record.published || record.date || record.fieldwork,
        house: record.pollster || record.paper || "group evidence",
        role: `${lane}/${record.measure || record.kind || "evidence"}`,
        reason: record.base || record.scope || record.read || record.description,
      });
    }
  }
  const captured = readJson(".build/historical-poll-src/captured-sources.json");
  for (const [key, record] of Object.entries(captured.sources || {})) {
    const urls = [record.articleUrl, record.externalUrl, ...(record.references || [])].filter(Boolean);
    const id = record.articleId || urls.map(urlId).find(Boolean) || "";
    add({
      id, url: urls[0] || record.url, date: text(record.date),
      house: record.firm || record.pollster || key, role: "retained source evidence",
      reason: `retained corrected OCR or declared facsimile evidence; ${record.candidate || ""}`,
      captures: [...new Set([...evidence(id), record.html, record.pdf].filter(Boolean))],
    });
  }

  const ledgerFiles = [
    ...fs.readdirSync(path.join(ROOT, ".build")).filter(file => /^trove-coverage-review-.*\.json$/.test(file)).sort(),
    ...fs.readdirSync(path.join(ROOT, ".build", "trove-leadership-src"))
      .filter(file => /^(?:unresolved|duplicates).*\.json$/.test(file)).sort()
      .map(file => `trove-leadership-src/${file}`),
  ];
  if (fs.existsSync(path.join(ROOT, ".build", "trove-primary-b-disposition.json")))
    ledgerFiles.push("trove-primary-b-disposition.json");
  for (const file of ledgerFiles) {
    const document = readJson(path.join(".build", file));
    const visit = (item) => {
      if (!item || typeof item !== "object") return;
      const id = item.articleId || item.troveId || item.article_id || "";
      const url = item.url || item.sourceUrl || (id ? troveUrl(id) : "");
      const status = text(item.status || item.disposition || item.category || (file.includes("unresolved") ? "unresolved" : file.includes("duplicates") ? "duplicate/already_represented" : ""));
      const reason = text(item.reason || item.why || item.scope || item.note || item.description);
      if (id || urlId(url)) add({
        id, url, date: item.date || item.publicationDate || item.fieldwork,
        house: item.pollster || item.house, status: `review/${status}`,
        reason, dateUnresolved: item.dateUnresolved === true,
      });
      for (const nested of Object.values(item)) {
        if (Array.isArray(nested)) for (const child of nested) if (child && typeof child === "object") visit(child);
        else if (nested && typeof nested === "object" && nested !== item) visit(nested);
      }
    };
    if (Array.isArray(document)) {
      for (const entry of document) visit(entry);
    } else {
      visit(document);
    }
  }
  for (const lead of readJson("data/poll-leads.json").leads || []) {
    const id = urlId(lead.source) || lead.articleId || "";
    add({
      id, url: lead.source || (id ? troveUrl(id) : ""),
      date: lead.fieldwork || lead.year, house: lead.house,
      status: "open-source-lead", reason: lead.why || lead.seen,
    });
  }

  const rows = [...sources.values()].map(record => {
    if (process.env.TROVE_LEDGER_DEBUG_ID === record.id) console.log("debug-source-record", JSON.stringify({ id: record.id, reviews: [...record.reviews], reasons: [...record.reasons] }));
    const reasons = [...record.reasons].filter(Boolean);
    const reviewNames = [...record.reviews];
    const flags = [];
    if (reviewNames.includes("metadata-selected")) flags.push("metadata-selected");
    const duplicate = reviewNames.some(name => /duplicate|already[_ -]?represented/i.test(name));
    const noneligible = reviewNames.some(name => /non_eligible|non-eligible|ineligible|not polled|out.of.scope/i.test(name));
    const unresolved = record.dateUnresolved || reviewNames.some(name => /unresolved|open-source-lead|conflict|ambigu/i.test(name));
    if (duplicate) flags.push("duplicate/already represented");
    if (noneligible) flags.push("scope/non-eligible");
    if (unresolved) flags.push("unresolved/held");
    const roles = [...record.roles];
    if (roles.length) flags.push("source-linked: " + roles.join(", "));
    if (!flags.length) flags.push("candidate/review pending source-level classification");
    const info = [...new Set([
      ...reasons.filter(reason => /unresolved|conflict|damaged|unreadable|unprinted|sample|unknown|marginal|state|foreign|duplicate|not a separate|not a national|meaning not provided|no evidence/i.test(reason)),
      ...reasons.slice(0, 1),
    ])].map(reason => reason.slice(0, 320));
    return {
      id: record.id, date: record.date, house: record.house,
      url: record.url, flags: flags.join("; "), notes: info.join(" | "),
      captures: record.captures, roles,
    };
  }).sort((a, b) => String(a.date || "9999").localeCompare(String(b.date || "9999")) || String(a.id).localeCompare(String(b.id)));

  const counts = {
    date: REVIEW_DATE,
    selectedMetadataRows: csvObjects("data/trove-poll-articles.csv").length,
    distinctSources: rows.length,
    primaryEvidenceSources: rows.filter(r => r.flags.includes("raw-primary-vote")).length,
    selectedOnly: rows.filter(r => r.flags === "metadata-selected").length,
    sourceLinked: rows.filter(r => r.roles.length).length,
    duplicate: rows.filter(r => r.flags.includes("duplicate/already represented")).length,
    scopedNoneligible: rows.filter(r => r.flags.includes("scope/non-eligible")).length,
    unresolved: rows.filter(r => r.flags.includes("unresolved/held")).length,
    evidenceCaptures: rows.reduce((n, r) => n + r.captures.length, 0),
  };
  const line = (...fields) => fields.map(field).join(" | ").trimEnd();
  const header = [
    "# Trove sources — found, sourced and checked",
    `Snapshot: ${REVIEW_DATE}`,
    "Scope: full metadata-selected article index plus source-linked raw stores, demographic tables, review ledgers, retained captures and open leads.",
    "Discovery or metadata selection is not eligibility as a poll or as a national aggregate wave. Empty or unprinted cells remain empty. Direct source links and local retained-evidence filenames are preserved where available; retained PDFs are not all native facsimiles. Source and fieldwork dates and bases remain distinct.",
    "Actual aggregate records are published by the appropriate stores, not by membership of a discovery corpus or metadata regex match. Reviewed unresolved/ambiguous findings are retained rather than discarded as facts about a pollster's real vote.",
    "",
    `Metadata-selected index rows: ${counts.selectedMetadataRows}`,
    `Distinct source records in this ledger: ${counts.distinctSources}`,
    `Source records with a retained/evidenced role: ${counts.sourceLinked}`,
    `Duplicate/known-wave dispositions: ${counts.duplicate}`,
    `Scoped non-eligible dispositions: ${counts.scopedNoneligible}`,
    `Open or unresolved dispositions: ${counts.unresolved}`,
    "",
    "Fields: source id | article/publication or observation date | reported house/pollster/source group | disposition | linked evidence/source basis or reason | retained evidence files (blank if none is retained in this checkout) | source URL",
    ...rows.map(row => line(row.id, row.date, row.house, row.flags, row.notes, row.captures.join("; "), row.url)),
    "",
  ].join("\n");
  return { text: header, counts, rows };
}

export function writeSourceLedger(destination = "data/trove-reviewed-sources.txt", downloadDestination = null) {
  const { text, counts } = buildSourceLedger();
  for (const target of [destination, downloadDestination].filter(Boolean)) {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, text);
  }
  return { ...counts, destination, downloadDestination, bytes: Buffer.byteLength(text) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  console.log(JSON.stringify(writeSourceLedger(undefined, "/Users/joshuaborgnolo/Downloads/trove-found-sourced-checked-2026-12-15.txt"), null, 2));
}
