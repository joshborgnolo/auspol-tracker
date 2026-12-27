#!/usr/bin/env node
/* Freshwater Strategy's national polls publish every table by group in a
   workbook, linked from a post on its Insights page. This finds new ones, keeps
   a copy, and leader-subgroups-freshwater.mjs reads the leaders' ratings and
   preferred prime minister out of them.

   It looks at each post on the page called "… Freshwater Strategy … Polling
   Data" once. Most are other people's: Victoria for the Herald Sun, Britain for
   City AM, New Zealand for The Post. A workbook is kept only when it is a
   national poll that rates the leaders (isNational), so a state or a seat poll
   can't get in; the rest go in the index's `seen`, with why. A post that can't be
   opened is tried again next time.

   The five workbooks to May 2026 stay in .build/freshwater-issues-src/. New ones
   go in .build/freshwater-src/, which index.json lists.

   Usage: node .build/freshwater-workbooks.mjs [--check]
   Last line: FRESHWATER_STATUS {json}. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { fetchText, writeAtomic } from "./extract-common.mjs";
import { MODERN_SPECS, xlsxRows } from "./extract-freshwater-issues.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const DIRECTORY = ".build/freshwater-src";
export const INSIGHTS = "https://freshwaterstrategy.com/insights-media/";
const LIB_MODE = !process.argv[1] || path.resolve(process.argv[1]) !== fileURLToPath(import.meta.url);
const STATES = ["NSW", "VIC", "QLD", "WA", "SA"];
const RATINGS = /^Below are a list of figures in Australian politics/;

export function readIndex(dir = path.join(HERE, "freshwater-src")) {
  const file = path.join(dir, "index.json");
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : { workbooks: [], seen: {} };
}

/* the posts the page lists, newest first, that carry a poll's data */
export function pollPosts(html) {
  return [...new Set([...html.matchAll(/https:\/\/freshwaterstrategy\.com\/20\d\d\/\d\d\/\d\d\/[a-z0-9-]*polling-data[a-z0-9-]*\//g)].map((m) => m[0]))];
}
export const workbookLinks = (html) => [...new Set([...html.matchAll(/https:\/\/freshwaterstrategy\.com\/wp-content\/uploads\/[^"'\s<>]+\.xlsx/g)].map((m) => m[0]))];

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
/* "28-30 April 2026", or a window across two months, "30 January - 1 February 2027" */
export function fieldwork(text) {
  const m = /^(\d{1,2})(?:\s+([A-Za-z]+)(?:\s+(\d{4}))?)?\s*[-–]\s*(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/.exec(text);
  const at = (name) => MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1;
  if (!m || !at(m[5]) || (m[2] && !at(m[2]))) throw new Error(`fieldwork dates "${text}" unreadable`);
  const endMonth = at(m[5]), startMonth = m[2] ? at(m[2]) : endMonth, year = +m[6], startYear = m[3] ? +m[3] : startMonth > endMonth ? year - 1 : year;
  const iso = (y, mo, d) => `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const out = { dateStart: iso(startYear, startMonth, m[1]), date: iso(year, endMonth, m[4]) }, days = (Date.parse(out.date) - Date.parse(out.dateStart)) / 864e5;
  if (!(days >= 0 && days <= 21)) throw new Error(`fieldwork "${text}" runs ${days} days`);
  return out;
}

/* What a workbook is: { national: true, … } or { national: false, why }. A
   national poll of the leaders rates "figures in Australian politics" and breaks
   a table down by all five mainland states, which no state or seat poll can. */
export function inspect(file) {
  let tables;
  try { tables = xlsxRows(file, "Tables"); } catch (e) { return { national: false, why: "no readable sheet called Tables" }; }
  if (!tables.some((r) => RATINGS.test(String(r?.A || "")))) return { national: false, why: "no ratings of the leaders" };
  if (!tables.some((r) => STATES.every((s) => Object.values(r).includes(s)))) return { national: false, why: "no table by state" };
  const methodology = xlsxRows(file, "Methodology").flatMap((r) => Object.values(r).filter((v) => typeof v === "string"));
  const sampleText = methodology.find((v) => v.startsWith("Sample:")) ?? "", sample = Number(sampleText.match(/Sample:\s*([\d,]+)/)?.[1]?.replace(/,/g, ""));
  if (!/\bAustralian?\b/.test(sampleText) || !Number.isInteger(sample) || sample < 500) throw new Error(`sample "${sampleText}" unreadable`);
  return { national: true, ...fieldwork((methodology.find((v) => v.startsWith("Fieldwork dates:")) ?? "").replace(/^Fieldwork dates:\s*/, "").trim()), sample };
}

export async function run(overrides = {}) {
  const ctx = {
    dir: path.join(HERE, "freshwater-src"), writeFiles: !process.argv.includes("--check"),
    known: MODERN_SPECS.map((s) => s.releaseUrl),
    fetchText: async (url) => (await fetchText(url)).text,
    fetchBuffer: async (url) => { const r = await fetch(url, { headers: { "user-agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(60_000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return Buffer.from(await r.arrayBuffer()); },
    ...overrides,
  };
  const index = readIndex(ctx.dir), warnings = [], problems = [], added = [];
  const posts = pollPosts(await ctx.fetchText(INSIGHTS));
  if (!posts.length) throw new Error(`${INSIGHTS} lists no polls: the page has changed`);
  let moved = false;
  for (const post of posts) {
    if (ctx.known.includes(post) || index.seen[post] || index.workbooks.some((w) => w.releaseUrl === post)) continue;
    let links, buffers;
    try {
      links = workbookLinks(await ctx.fetchText(post));
      buffers = await Promise.all(links.map(ctx.fetchBuffer));
    } catch (e) { warnings.push(`${post}: ${String(e.message || e).slice(0, 120)}`); continue; }
    const whys = [];
    for (const [i, url] of links.entries()) {
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "freshwater-")), file = path.join(tmp, "book.xlsx");
      try {
        fs.writeFileSync(file, buffers[i]);
        const found = inspect(file);
        if (!found.national) { whys.push(found.why.slice(0, 120)); continue; }
        const workbookCache = `${found.date}-workbook.xlsx`;
        if (index.workbooks.some((w) => w.date === found.date)) throw new Error(`a second workbook for the poll to ${found.date}`);
        index.workbooks.push({ date: found.date, dateStart: found.dateStart, sample: found.sample, releaseUrl: post, workbookUrl: url, workbookCache, workbookSha256: createHash("sha256").update(buffers[i]).digest("hex") });
        if (ctx.writeFiles) { fs.mkdirSync(ctx.dir, { recursive: true }); fs.writeFileSync(path.join(ctx.dir, workbookCache), buffers[i]); }
        added.push(found.date); moved = true;
      } catch (e) {
        problems.push(`${post}: ${String(e.message || e).slice(0, 160)}`);
      } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
    }
    if (index.workbooks.some((w) => w.releaseUrl === post) || problems.some((p) => p.startsWith(post))) continue;
    index.seen[post] = links.length ? whys.join("; ") : "no workbook"; moved = true;
  }
  index.workbooks.sort((a, b) => a.date.localeCompare(b.date));
  if (moved && ctx.writeFiles) {
    fs.mkdirSync(ctx.dir, { recursive: true });
    writeAtomic(path.join(ctx.dir, "index.json"), JSON.stringify({ _about: "Freshwater Strategy's national workbooks since May 2026, found by .build/freshwater-workbooks.mjs. `seen`: posts already looked at that aren't a national poll of the leaders, and why.", workbooks: index.workbooks, seen: index.seen }, null, 2) + "\n");
  }
  return { changed: moved, added, posts: posts.length, warnings, problems };
}

if (!LIB_MODE) run().then((r) => console.log(`FRESHWATER_STATUS ${JSON.stringify(r)}`)).catch((e) => {
  console.error(e);
  console.log(`FRESHWATER_STATUS ${JSON.stringify({ changed: false, error: String(e.message || e).slice(0, 240) })}`);
  process.exit(1);
});
