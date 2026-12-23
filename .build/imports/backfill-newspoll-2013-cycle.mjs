import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import { writeAtomic } from "../atomic-write.mjs";
import { fetchWithCookies } from "../extract-common.mjs";
import { PRIMARY_LINKS } from "./backfill-newspoll-2013-primary-links.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const CACHE = path.join(ROOT, ".build", "newspoll-2013-src");
const LEDGER_PATHS = ["2010-2011", "2012", "2013"].map((part) => path.join(CACHE, `ledger-${part}.json`));
const TYPES = new Set(["primary_metadata", "primary_article_datestamp", "primary_pdf_metadata", "contemporaneous_release", "unresolved"]);
const read = (name) => JSON.parse(fs.readFileSync(name, "utf8"));
const plain = (s) => String(s)
  .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
  .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
  .replace(/<[^>]+>/g, " ")
  .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
  .replace(/&#(\d+);/g, (_, num) => String.fromCodePoint(Number(num)))
  .replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&quot;/gi, '"').replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
  .replace(/\s+/g, " ").trim();
const isPB = (url) => Boolean(url) && new URL(url).hostname.endsWith("pollbludger.net");
const isPrimary = (url) => {
  if (!url) return false;
  const host = new URL(url).hostname;
  return host === "theaustralian.com.au" || host.endsWith(".theaustralian.com.au") || host.endsWith("news.com.au") || host === "theaustralianatnewscorpau.files.wordpress.com";
};
const canonical = (url) => {
  const u = new URL(url);
  return u.hostname.toLowerCase() + u.pathname.replace(/\/{1,}$/, "") + u.search;
};
const sameAddress = (a, b) => a.replace(/^https:/i, "http:") === b.replace(/^https:/i, "http:");
export function localDate(value) {
  if (!value) return null;
  const match = String(value).match(/\d{4}-\d{2}-\d{2}(?:[T ][\d:.]+(?:Z|[+-]\d{2}:?\d{2})?)?/);
  if (!match) return null;
  if (/Z|[+-]\d{2}:?\d{2}$/.test(match[0])) {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(match[0]));
  }
  return match[0].slice(0, 10);
}
const MONTHS = new Map(Object.entries({
  january: 1, jan: 1, february: 2, feb: 2, march: 3, mar: 3,
  april: 4, apr: 4, may: 5, june: 6, jun: 6, july: 7, jul: 7,
  august: 8, aug: 8, september: 9, sep: 9, october: 10, oct: 10,
  november: 11, nov: 11, december: 12, dec: 12,
}));
function namedDate(text) {
  const months = "January|Jan|February|Feb|March|Mar|April|Apr|May|June|Jun|July|Jul|August|Aug|September|Sep|October|Oct|November|Nov|December|Dec";
  const matchFirst = new RegExp(`\\b(${months})\\s+(\\d{1,2}),?\\s+(\\d{4})\\b`, "i").exec(text);
  if (matchFirst) return `${matchFirst[3]}-${String(MONTHS.get(matchFirst[1].toLowerCase())).padStart(2, "0")}-${matchFirst[2].padStart(2, "0")}`;
  const dayFirst = new RegExp(`\\b(\\d{1,2})\\s+(${months})\\s+(\\d{4})\\b`, "i").exec(text);
  if (dayFirst) return `${dayFirst[3]}-${String(MONTHS.get(dayFirst[2].toLowerCase())).padStart(2, "0")}-${dayFirst[1].padStart(2, "0")}`;
  return null;
}
export function extractPublicationDate(raw, wpDate) {
  const fields = /(?:datePublished|article:published_time|dateCreated)["']?\s*(?:content=)?["':=]+\s*([^"'<>]+)/i.exec(raw);
  if (fields) return localDate(fields[1]) || namedDate(fields[1]);
  const stamp = /(?:class=["'][^"']*(?:datestamp|timestamp)[^"']*["'][^>]*>|<time\b[^>]*datetime=["'][^"']+["'][^>]*>)\s*([^<]+)/i.exec(raw);
  if (stamp) return namedDate(stamp[1]) || localDate(stamp[1]);
  if (/\bmin\s+read\b/i.test(raw)) {
    const oldArticle = plain(raw).match(/\b([A-Za-z]+\s+\d{1,2},\s+\d{4})\s*-\s*\d{1,2}:\d{2}\s*[ap]m/i);
    if (oldArticle) return namedDate(oldArticle[1]);
  }
  const display = /\bPublished(?:\s+on)?\s+(?:at\s+)?(\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4})/i.exec(raw);
  if (display) {
    const [day, month, year] = display[1].split(/\s+/);
    return `${year}-${String(MONTHS.get(month.toLowerCase())).padStart(2, "0")}-${day.padStart(2, "0")}`;
  }
  return wpDate || null;
}

const cachePath = (url, expected) => path.join(CACHE, createHash("sha256").update(`${url}\n${expected || ""}`).digest("hex").slice(0, 16) + ".json");
async function fetchSource(url, expected, offline = false) {
  const file = cachePath(url, expected);
  if (fs.existsSync(file)) {
    const doc = read(file);
    if (doc.url === url && doc.expected === (expected || "") && doc.text) return { doc };
  }
  if (offline) throw new Error(`${url}: cached evidence not available offline`);
  const response = await fetch(url, { headers: { "User-Agent": "auspol-historical-publication-audit/1.0" }, signal: AbortSignal.timeout(35000) });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  let raw, wpDate = null;
  if (bytes.subarray(0, 5).toString() === "%PDF-") {
    raw = execFileSync("pdftotext", ["-layout", "-", "-"], { input: bytes, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
  } else {
    raw = bytes.toString("utf8");
    const parsed = new URL(url);
    if (parsed.hostname.endsWith("pollbludger.net")) {
      const slug = parsed.pathname.startsWith("/wp-json/") ? null : path.basename(parsed.pathname);
      const api = parsed.pathname.startsWith("/wp-json/") ? url + (url.includes("?") ? "&context=view" : "?context=view") : `https://www.pollbludger.net/wp-json/wp/v2/posts?slug=${slug}`;
      const response = await fetch(api, { signal: AbortSignal.timeout(35000) });
      if (!response.ok) throw new Error(`${api}: HTTP ${response.status}`);
      const records = await response.json();
      const posts = Array.isArray(records) ? records : [records];
      raw += " " + posts.map((p) => (p.title?.rendered || "") + " " + p.content.rendered).join(" ");
      if (posts.length === 1) {
        wpDate = posts[0].date?.slice(0, 10);
        if (expected) {
          const tail = decodeURIComponent(new URL(expected).pathname.split("/").filter(Boolean).at(-1) || "newspoll");
          const query = new URLSearchParams({ post: posts[0].id, per_page: "100", search: tail });
          const commentsApi = `https://www.pollbludger.net/wp-json/wp/v2/comments?${query}`;
          const commentsResponse = await fetch(commentsApi, { signal: AbortSignal.timeout(35000) });
          if (commentsResponse.ok) {
            const comments = await commentsResponse.json();
            raw += " " + comments.map((comment) => comment.content.rendered).join(" ");
            const alternatives = [expected, expected.replace(/^http:/, "https:"), expected.replace(/^https:/, "http:")];
            const attributed = comments.filter((comment) => alternatives.some((link) => comment.content.rendered.includes(link)));
            if (attributed.length === 1) wpDate = attributed[0].date?.slice(0, 10);
          }
        }
      }
    }
  }
  if (/<title>\s*no cookies\b/i.test(raw)) {
    raw = (await fetchWithCookies(url, { tries: 1 })).text;
  }
  if (/<title>\s*no cookies\b/i.test(raw)) throw new Error(`${url}: cookie-check page`);
  const text = plain(raw);
  const links = [...raw.matchAll(/(?:href|src)=["']([^"']+)["']/gi)].map((match) => match[1]);
  links.push(...raw.match(/https?:\/\/[^\s"'<>]+/gi) || []);
  return {
    doc: { url, expected: expected || "", text, links, published: wpDate || extractPublicationDate(raw) },
    write() { fs.mkdirSync(CACHE, { recursive: true }); writeAtomic(file, JSON.stringify(this.doc, null, 2) + "\n"); },
  };
}
async function archived(url) {
  const api = `https://web.archive.org/cdx/search/cdx?output=json&fl=original,timestamp,statuscode&filter=statuscode:200&limit=1&url=${encodeURIComponent(url)}`;
  const response = await fetch(api, { headers: { "User-Agent": "auspol-historical-publication-audit/1.0" }, signal: AbortSignal.timeout(35000) });
  if (!response.ok) throw new Error(`${api}: HTTP ${response.status}`);
  const captures = await response.json();
  if (captures.length < 2) throw new Error(`${url}: no public archive capture`);
  return `https://web.archive.org/web/${captures[1][1]}id_/${captures[1][0]}`;
}
const inRunSources = new Map();
let archiveRateLimited = false;
export async function getSource(url, expected, offline) {
  const key = `${offline ? "offline" : "network"}\n${url}\n${expected || ""}`;
  if (inRunSources.has(key)) return inRunSources.get(key);
  const task = (async () => {
    if (offline) return { source: url, ...await fetchSource(url, expected, true), write() {} };
    try { return { source: url, ...await fetchSource(url, expected) }; }
    catch (error) {
      if (new URL(url).hostname === "web.archive.org" || archiveRateLimited || /HTTP 429\b/.test(error.message)) {
        if (/HTTP 429\b/.test(error.message)) archiveRateLimited = true;
        throw error;
      }
      const archive = await archived(url);
      try { return { source: archive, ...await fetchSource(archive, expected) }; }
      catch (archiveError) {
        if (/HTTP 429\b/.test(archiveError.message)) archiveRateLimited = true;
        throw archiveError;
      }
    }
  })();
  inRunSources.set(key, task);
  return task;
}

export function primaryFromEvidence(entry, fetched) {
  const url = entry.primaryUrl;
  if (!url || !isPrimary(url)) throw new Error(`${entry.end}: not an Australian primary link`);
  const source = entry.proof?.url;
  if (!source) return false;
  if (sameAddress(source, url)) return true;
  if (new URL(fetched.source).hostname === "web.archive.org" && fetched.source.endsWith("/" + url)) return true;
  return ["https://", "http://"].some((scheme) => {
    const address = scheme + url.replace(/^https?:\/\//, "");
    return fetched.doc.text.includes(address) || (fetched.doc.links || []).includes(address);
  });
}

function assertExistingRaw(row, h) {
  if (!h || !h.start || h.end !== row.date || !Number.isInteger(h.n) || h.n <= 0) throw new Error(`${row.date}: incomplete fieldwork or raw sample`);
  if (h.nEff != null) {
    if (!Number.isInteger(h.nEff) || h.nEff > h.n) throw new Error(`${row.date}: invalid effective sample`);
    if (row.date < "2021-06-02") throw new Error(`${row.date}: pre-code effective sample field must not be invented`);
  }
}

export async function backfillNewspoll2013({ apply = false, offline = false } = {}) {
  const data = structuredClone(read(path.join(ROOT, "data/polls.json")));
  const history = structuredClone(read(path.join(ROOT, "data/history-polls-2004-2025.json")));
  const rows = data.cyclePolls["2013"].filter((p) => p.firm === "Newspoll");
  if (rows.length !== 69) throw new Error(`2010–13: expected 69 Newspolls, found ${rows.length}`);
  const byEnd = new Map(history.polls.filter((p) => p.house === "Newspoll").map((p) => [p.end, p]));
  rows.forEach((r) => assertExistingRaw(r, byEnd.get(r.date)));
  const ledgerEntries = LEDGER_PATHS.flatMap(read).map((entry) => {
    const primaryUrl = PRIMARY_LINKS.get(entry.end);
    return primaryUrl ? { ...entry, alternativePrimaryUrl: entry.primaryUrl, primaryUrl } : entry;
  });
  const ledger = new Map(ledgerEntries.map((item) => [item.end, item]));
  if (ledger.size !== 69 || rows.some((r) => !ledger.has(r.date))) throw new Error("2010–13: invalid ledger coverage");
  for (const item of ledgerEntries) if (!TYPES.has(item.publicationEvidence)) throw new Error(`${item.end}: invalid evidence grade`);

  const changes = [], unresolved = [], documents = [];
  for (const row of rows) {
    const entry = ledger.get(row.date);
    const h = byEnd.get(row.date), end = row.date;
    const pb = isPB(row.url) ? row.url : isPB(row.releaseUrl) ? row.releaseUrl : null;
    let primary = null, published = h.published || null;
    const promote = (target, key, value) => {
      if (target[key] !== value) changes.push({ target, key, before: target[key] ?? null, after: value, date: end });
    };

    if (!entry.primaryUrl) unresolved.push({ end, field: "url", reason: "no primary report URL found" });
    else {
      try {
        const fetched = await getSource(entry.proof.url, entry.primaryUrl, offline);
        if (primaryFromEvidence(entry, fetched)) {
          primary = entry.primaryUrl;
          if (fetched.write) documents.push(fetched);
        } else {
          const document = await getSource(entry.primaryUrl, entry.primaryUrl, offline);
          const archivedOriginal = new URL(document.source).hostname === "web.archive.org" && document.source.endsWith("/" + entry.primaryUrl);
          if (!sameAddress(document.source, entry.primaryUrl) && !archivedOriginal) throw new Error("primary document resolves to another source");
          primary = entry.primaryUrl;
          if (document.write) documents.push(document);
        }
      } catch (error) {
        if (isPrimary(row.url) && sameAddress(row.url, entry.primaryUrl)) primary = row.url;
        unresolved.push({ end, field: "url", reason: error.message });
      }
    }
    if (entry.publicationEvidence !== "unresolved") {
      try {
        const primary = entry.publicationEvidence.startsWith("primary_");
        const url = primary ? entry.primaryUrl : entry.proof.url;
        const fetched = await getSource(url, entry.primaryUrl, offline);
        if (primary && !fetched.source.includes(entry.primaryUrl)) throw new Error("wrong primary article");
        if (!/^Newspoll\b/i.test(fetched.doc.text) && !/\bNewspoll\b/i.test(fetched.doc.text)) throw new Error("source does not mention Newspoll");
        const date = fetched.doc.published;
        if (!date) throw new Error("no publication date in the cited source");
        if (entry.publicationEvidence === "contemporaneous_release" && date !== entry.published) throw new Error(`source date ${date} does not corroborate the ledger date ${entry.published}`);
        if (Date.parse(date) < Date.parse(end) || Date.parse(date) > Date.parse(end) + 12 * 86400000) throw new Error(`publication ${date} conflicts with fieldwork end ${end}`);
        published = date;
        if (fetched.write) documents.push(fetched);
      } catch (error) {
        if (!published) unresolved.push({ end, field: "published", reason: error.message });
      }
    } else if (!published) unresolved.push({ end, field: "published", reason: "unresolved by the source ledger" });

    promote(row, "url", primary);
    promote(row, "releaseUrl", pb);
    promote(row, "published", published);
    promote(h, "published", published);
  }
  if (apply) {
    for (const change of changes) change.target[change.key] = change.after;
    for (const document of new Set(documents)) document.write();
    writeAtomic(path.join(ROOT, "data/polls.json"), JSON.stringify(data, null, 2) + "\n");
    writeAtomic(path.join(ROOT, "data/history-polls-2004-2025.json"), JSON.stringify(history, null, 2) + "\n");
  }
  return {
    apply, total: rows.length,
    changes: changes.map(({ target, ...change }) => change),
    unresolved: unresolved.sort((a, b) => a.end.localeCompare(b.end) || String(a.field).localeCompare(String(b.field))),
    records: {
      primaryUrls: changes.filter((c) => c.key === "url" && c.after).length,
      publicationDates: [...new Set(changes.filter((c) => c.key === "published" && c.after).map((c) => c.date))].length,
      unresolvedPrimaryUrls: [...new Set(unresolved.filter((c) => c.field === "url").map((c) => c.end))].length,
      unresolvedPublicationDates: [...new Set(unresolved.filter((c) => c.field === "published").map((c) => c.end))].length,
    },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  backfillNewspoll2013({ apply: process.argv.includes("--apply"), offline: process.argv.includes("--offline") })
    .then((result) => console.log(JSON.stringify(result, null, 2)))
    .catch((error) => { console.error(error.stack || error); process.exitCode = 1; });
}
