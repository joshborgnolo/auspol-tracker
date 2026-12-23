import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { NEWSPOLL_2016_CHANGES } from "./newspoll-2016-cycle-changes.mjs";
import { writeAtomic } from "../atomic-write.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const CACHE = path.join(ROOT, ".build", "newspoll-2016-src");
const read = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));
const fetchCache = new Map();

const plain = (text) => String(text).replace(/<script\b[^>]*>[\s\S]*?<\/script\b[^>]*>/gi, " ")
  .replace(/<style\b[^>]*>[\s\S]*?<\/style\b[^>]*>/gi, " ")
  .replace(/<[^>]+>/g, " ").replace(/&quot;|&#34;/g, '"')
  .replace(/&#039;|&apos;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

const cacheKey = (date) => `${date}.json`;

export async function readSource(url, date) {
  if (fetchCache.has(url)) return fetchCache.get(url);
  const fn = cacheKey(date);
  const task = (async () => {
    const file = path.join(CACHE, fn);
    if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, "utf8"));
    let text, published;
    if (/pollbludger\.net$/.test(new URL(url).hostname) && /\/wp-json\/wp\/v2\/comments\/\d+$/.test(new URL(url).pathname)) {
      const response = await fetch(url, { signal: AbortSignal.timeout(35000) });
      if (!response.ok) throw new Error(`${url}: comment ${response.status}`);
      const comment = await response.json();
      text = plain(comment.content.rendered);
      published = comment.date.slice(0, 10);
    } else if (/pollbludger\.net$/.test(new URL(url).hostname)) {
      const day = new URL(url).pathname.slice(1, 11).replace(/\//g, "-");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error(`${url}: malformed Poll Bludger day token ${day}`);
      const next = new Date(day + "T00:00:00Z");
      if (!Number.isFinite(next.valueOf())) throw new Error(`${url}: invalid Poll Bludger day ${day}`);
      next.setUTCDate(next.getUTCDate() + 1);
      const api = `https://www.pollbludger.net/wp-json/wp/v2/posts?per_page=20&after=${day}T00:00:00&before=${next.toISOString().slice(0, 10)}T23:59:59`;
      const response = await fetch(api, { signal: AbortSignal.timeout(35000) });
      if (!response.ok) throw new Error(`${url}: Poll Bludger API ${response.status}`);
      const posts = await response.json();
      const paths = (u) => new URL(u).pathname.replace(/\/$/, "");
      const post = posts.find((p) => paths(p.link) === paths(url));
      if (!post) throw new Error(`${url}: the contemporaneous post was not found`);
      text = plain(post.content.rendered);
      published = post.date.slice(0, 10);
    } else {
      const response = await fetch(url, { signal: AbortSignal.timeout(45000), headers: { "User-Agent": "auspol-historical-metadata/1.0" } });
      if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.subarray(0, 5).toString().startsWith("%PDF-")) {
        text = execFileSync("pdftotext", ["-layout", "-", "-"], { input: bytes, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
      } else text = plain(bytes.toString("utf8"));
      const match = bytes.toString("utf8").match(/(?:datePublished|article:published_time)\s*(?:content=)?["':=]+\s*([\d-]{10}(?:T[^\s"<>]+)?)/i);
      if (match) {
        const iso = match[1].includes("T") ? match[1] : match[1] + "T00:00:00Z";
        const stamp = new Date(iso);
        if (!Number.isNaN(stamp.valueOf())) published = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney", year: "numeric", month: "2-digit", day: "2-digit" }).format(stamp);
      }
    }
    fs.mkdirSync(CACHE, { recursive: true });
    writeAtomic(file, JSON.stringify({ url, text, published }, null, 2) + "\n");
    return { text, published };
  })().catch((error) => { throw new Error(`${url}: ${error.message}`); });
  fetchCache.set(url, task);
  return task;
}

function checkSample(change, doc) {
  const value = String(change.sample);
  const regex = new RegExp(`(?<![\\d,])0?${Number(value.slice(0, -3))},?${value.slice(-3)}(?!\\d)`);
  if (!doc.text.includes(change.quote) || !/(?:poll|survey|sample|interviews|voters|respondents|special\s+questions)/i.test(change.quote) || !regex.test(change.quote)) {
    throw new Error(`${change.date}: sample or quote not reproduced by ${change.proof}`);
  }
}

async function applyChanges(dry) {
  const polls = read("data/polls.json");
  const history = read("data/history-polls-2004-2025.json");
  const changes = [], unresolved = [], evidence = [];
  for (const change of NEWSPOLL_2016_CHANGES) {
    const vi = polls.cyclePolls["2016"].filter((p) => p.firm === "Newspoll" && (p.date === change.date || p.date === change.end));
    const hc = history.polls.filter((h) => h.house === "Newspoll" && (h.end === change.date || h.end === change.end));
    if (vi.length !== 1 || hc.length !== 1) throw new Error(`${change.date}: expected exactly one cycle and history match, found ${vi.length} and ${hc.length}`);
    const row = vi[0], aux = hc[0];
    const proofUrl = change.pubProof || row.url;
    let publication = change.published;
    if (change.published) {
      const proof = change.publicationProvenance === "user-transcribed"
        ? { url: proofUrl, published: change.published, text: "", method: "user-transcribed" }
        : await readSource(proofUrl, change.date);
      if (change.publicationProvenance === "user-transcribed") fetchCache.set(proofUrl, Promise.resolve(proof));
      const actual = proof.published;
      const acceptedLaterWitness = change.earlierRelease && Date.parse(actual) - Date.parse(change.published) === 86400000;
      if (acceptedLaterWitness && !proof.text.includes(change.earlierRelease)) throw new Error(`${change.date}: the one-day-later source does not carry its quoted earlier-release wording`);
      if (actual && actual !== change.published && !acceptedLaterWitness) {
        publication = undefined;
        unresolved.push({ date: change.date, field: "published", proposed: change.published, sourceDate: actual, url: proofUrl });
      }
      evidence.push({ url: proofUrl, actual: proof.published, fieldQuote: proof.text.includes(change.quote || "Newspoll") });
    }
    if (change.proof && change.quote) {
      const sampleDocument = await readSource(change.proof, `${change.date}-sample`);
      checkSample(change, sampleDocument);
      evidence.push({ url: change.proof, quote: change.quote, sample: change.sample });
    }
    const update = (object, key, value) => {
      if (value !== undefined && object[key] !== value) changes.push({ target: object, key, before: object[key] ?? null, after: value });
    };
    update(aux, "start", change.start);
    update(aux, "end", change.end);
    update(aux, "published", publication);
    update(aux, "n", change.sample);
    if (change.primary && change.primary !== row.url) {
      if (/pollbludger\.net$/.test(new URL(row.url).hostname)) update(row, "releaseUrl", row.url);
      update(row, "url", change.primary);
      if (/pollbludger\.net$/.test(new URL(change.primary).hostname)) throw new Error(`${change.date}: no primary URL supplied`);
    }
    update(row, "date", change.end);
    update(row, "published", publication);
    for (const approval of polls.cycleApproval["2013"] || []) {
      if (approval.firm === "Newspoll" && (approval.date === change.date || approval.date === change.end)) update(approval, "date", change.end);
    }
    if (change.end && change.end > change.published) throw new Error(`${change.date}: fieldwork end follows its first publication ${change.published}`);
  }

  if (!dry) {
    for (const c of changes) c.target[c.key] = c.after;
    fs.mkdirSync(CACHE, { recursive: true });
    for (const change of NEWSPOLL_2016_CHANGES) {
      for (const [suffix, url] of [["release", change.pubProof || ""], ["sample", change.proof || ""]]) {
        if (!url) continue;
        const doc = await readSource(url, change.date + (suffix === "sample" ? "-sample" : ""));
        const provenance = doc.method || change.publicationProvenance;
        writeAtomic(path.join(CACHE, cacheKey(change.date + (suffix === "sample" ? "-sample" : ""))), JSON.stringify({
          url,
          published: doc.published ?? (provenance === "user-transcribed" ? change.published : undefined),
          text: doc.text,
          ...(provenance ? { publicationProvenance: provenance } : {}),
        }, null, 2) + "\n");
      }
    }
    polls.cyclePolls["2016"].sort((a, b) => a.date.localeCompare(b.date) || a.firm.localeCompare(b.firm));
    polls.cycleApproval["2013"].sort((a, b) => a.date.localeCompare(b.date) || a.firm.localeCompare(b.firm));
    writeAtomic(path.join(ROOT, "data/polls.json"), JSON.stringify(polls, null, 2) + "\n");
    writeAtomic(path.join(ROOT, "data/history-polls-2004-2025.json"), JSON.stringify(history, null, 2) + "\n");
    for (const name of ["newspoll-primary-vote.csv", "newspoll-two-party-preferred.csv", "newspoll-better-pm.csv", "newspoll-leader-net-satisfaction.csv"]) {
      let text = fs.readFileSync(path.join(ROOT, "data", name), "utf8");
      for (const change of NEWSPOLL_2016_CHANGES) if (change.end) text = text.split("\n").map((line) => line.startsWith(change.date + ",") ? change.end + line.slice(change.date.length) : line).join("\n");
      writeAtomic(path.join(ROOT, "data", name), text);
    }
  }
  const publishedAdded = changes.filter((c) => c.key === "published" && c.target.end && c.before == null).length;
  return { apply: !dry, count: changes.length, additions: { publication: publishedAdded }, changes, unresolved, evidence };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  applyChanges(process.argv.includes("--apply") ? false : true).then((out) => console.log(JSON.stringify(out, null, 2))).catch((error) => { console.error(error); process.exitCode = 1; });
}
