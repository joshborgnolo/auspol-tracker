#!/usr/bin/env node
/* ANUpoll's national 0–10 life-satisfaction mean. Discovery is the real
   POLIS publication list, not the generic /research/publications landing
   page or a search engine. Each figure is matched in the release abstract
   AND its report PDF; fieldwork and sample come from the PDF. The ANUPoll
   publication page and report are the only authorities for this lane. */

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { pageText } from "./extract-abs-life-satisfaction.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "data", "life-satisfaction.json");
const SITE = "https://polis.cass.anu.edu.au";
export const PUBLICATIONS = SITE + "/research/publications/other";

function anuUrl(url, host = SITE) {
  const u = new URL(url, SITE);
  if (u.protocol !== "https:" || u.hostname !== new URL(host).hostname || !u.href.startsWith(host + "/"))
    throw new Error("ANUpoll source is not on its official host: " + url);
  return u.toString();
}

function publicationLinks(html) {
  return [...html.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)]
    .map((m) => { try { return { url: anuUrl(m[1]), title: pageText(m[2]) }; } catch { return null; } })
    .filter(Boolean)
    .filter((a) => /^https:\/\/polis\.cass\.anu\.edu\.au\/research\/publications\/.+/.test(a.url)
      && a.url !== PUBLICATIONS && a.title.length > 15 && /\bANUpoll\b|\bwellbeing\b|\blife satisfaction\b/i.test(a.title))
    .filter((a, i, all) => all.findIndex((b) => b.url === a.url) === i)
    .slice(0, 10);
}

export function reportCandidates(html) { return publicationLinks(html); }

function normalPdf(text) {
  return String(text).replace(/ﬁ/g, "fi").replace(/ﬂ/g, "fl").replace(/\s+/g, " ").trim();
}

export function readingOf(store, articleHtml, pdfText, articleUrl, pdfUrl) {
  const anu = store.series?.find((s) => s.id === "anupoll");
  const prev = anu?.readings.at(-1);
  if (!prev) throw new Error("no existing ANUpoll series anchor");
  const text = pageText(articleHtml), pdf = normalPdf(pdfText);
  if (!/\bANUpoll\b/.test(text) || !/\bANUpoll\b/.test(pdf)) throw new Error("not an ANUpoll publication");
  const ahead = text.match(/average life satisfaction falling from (\d+(?:\.\d+)?) out of 10 in ([A-Z][a-z]+) to (\d+(?:\.\d+)?) out of 10 in ([A-Za-z/]+) (\d{4})([^.]*\.)/);
  if (!ahead) throw new Error("no national mean with its prior-wave comparison in the release abstract");
  const previous = Number(ahead[1]), value = Number(ahead[3]);
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const previousMonth = String(MONTHS.indexOf(ahead[2]) + 1).padStart(2, "0");
  if (previous !== prev.v || prev.date !== `${ahead[5]}-${previousMonth}`)
    throw new Error(`the published prior-wave value or survey month does not match the stored wave (${previous}/${prev.v}; ${ahead[5]}-${previousMonth}/${prev.date})`);
  if (!(value >= 0 && value <= 10)) throw new Error("national mean is out of range");
  const secondMean = new RegExp(`survey the average value across Australia was only ${ahead[3]}, on a scale of 0 to 10`);
  if (!secondMean.test(pdf)) throw new Error("the PDF's national mean does not match the publication abstract");
  const n = Number(text.match(/ANUpoll, conducted with ([\d,]+) adult Australians/)?.[1]?.replaceAll(",", ""));
  if (!Number.isInteger(n) || n < 500 || n >= 100000 || !pdf.includes(n.toLocaleString("en-US")))
    throw new Error("the publication's national sample is missing or inconsistent");
  const start = pdf.match(/Data collection commenced on (\d{1,2} [A-Z][a-z]+ \d{4}) with a pilot survey/);
  const finish = pdf.match(/Data collection finished on (\d{1,2} [A-Z][a-z]+ \d{4})\./);
  if (!start || !finish) throw new Error("the PDF does not carry a complete fieldwork window");
  const label = ahead[4];
  const months = [...label.matchAll(/[A-Z][a-z]+/g)].map((m) => m[0]);
  if (months.length !== 2 || months[0] !== start[1].split(" ")[1] || months[1] !== finish[1].split(" ")[1]
    || Date.parse(start[1]) > Date.parse(finish[1]))
    throw new Error("the release period does not match its fieldwork dates");
  const endYear = finish[1].slice(-4);
  if (label !== start[1].split(" ")[1] + "/" + label.split("/").at(-1) || +ahead[5] !== +endYear)
    throw new Error("the release period does not match the collected fieldwork year");
  if (!label.startsWith(start[1].split(" ")[1]) || !label.endsWith(finish[1].split(" ")[1]))
    throw new Error("the release period does not match fieldwork months");
  if (endYear < start[1].slice(-4) || !/January|February|March|April|May|June|July|August|September|October|November|December/.test(finish[1].split(" ")[1]))
    throw new Error("invalid survey months");
  if (!/Online Research Unit \(ORU\)/.test(pdf)) throw new Error("the report's ORU panel is not evidenced");
  const date = new Date((Date.parse(start[1]) + Date.parse(finish[1])) / 2).toISOString().slice(0, 7);
  if (prev.date >= date) throw new Error("the release is not later than the latest filed wave");
  const fieldStart = start[1].slice(-4) === endYear ? start[1].slice(0, -5) : start[1];
  return {
    date, v: value, n, panel: "oru",
    field: `${fieldStart} – ${finish[1]}`,
    quote: ahead[0], source: anuUrl(articleUrl),
    pdfUrl: anuUrl(pdfUrl),
  };
}

function pdfText(bytes) {
  return execFileSync("pdftotext", ["-layout", "-", "-"], { input: bytes, maxBuffer: 30 * 1024 * 1024 });
}

async function fetchBody(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(45000), headers: { "user-agent": "auspol-tracker/1.0 (ANUpoll life satisfaction reader)" } });
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return Buffer.from(await response.arrayBuffer());
}

export async function readLatestAnupoll(store = JSON.parse(fs.readFileSync(OUT, "utf8")), reader = null, extractPdf = pdfText) {
  const htmlOf = async (url) => (await reader(url)).toString();
  const indexHtml = await htmlOf(PUBLICATIONS);
  const seenPdf = new Set();
  for (const candidate of reportCandidates(indexHtml)) {
    if (process.argv.includes("--trace")) console.error("ANUPOLL_LIFE_CANDIDATE " + candidate.url);
    let page;
    try { page = await htmlOf(candidate.url); } catch { continue; }
    if (!/\bANUpoll\b/.test(pageText(page)) || !/life satisfaction/i.test(pageText(page))) continue;
    for (const match of page.matchAll(/href=["']([^"']+\.pdf(?:\?[^"']*)?)["']/gi)) {
      const pdfUrl = anuUrl(match[1].replace(/&amp;/g, "&"));
      if (!pdfUrl.startsWith(SITE + "/files/docs/") || seenPdf.has(pdfUrl)) continue;
      seenPdf.add(pdfUrl);
      const current = store.series?.find((s) => s.id === "anupoll");
      if (!current) throw new Error("data/life-satisfaction.json has no ANUpoll series");
      const existing = candidate.url === current.readings.at(-1)?.source ? current.readings.at(-1) : null;
      const history = !existing ? store : { ...store, series: store.series.map((s) => s.id === "anupoll"
        ? { ...s, readings: s.readings.slice(0, -1) } : s) };
      let reading;
      try { reading = readingOf(history, page, extractPdf(await reader(pdfUrl)), candidate.url, pdfUrl); }
      catch (e) {
        if (e.message.includes("not later than the latest")) continue;
        throw new Error(`${candidate.title}: ${e.message}`);
      }
      if (existing) {
        const mismatch = ["date", "v", "n", "panel", "field", "quote", "source"]
          .find((k) => existing[k] !== reading[k]);
        if (mismatch) throw new Error(`${candidate.title}: the filed reading's ${mismatch} differs from the same source now`);
        return { store, changed: false, pdfUrl };
      }
      const next = { ...store, series: store.series.map((s) => s.id !== "anupoll" ? s : {
        ...s, source: candidate.url,
        readings: [...s.readings, { date: reading.date, v: reading.v, n: reading.n, panel: reading.panel,
          field: reading.field, quote: reading.quote, source: reading.source }],
      }) };
      return { store: next, changed: true, date: reading.date, value: reading.v, n: reading.n,
        field: reading.field, source: candidate.url, pdfUrl };
    }
  }
  return { store, changed: false };
}

if (import.meta.url === pathToFileURL(path.resolve(process.argv[1] || "")).href) {
  const check = process.argv.includes("--check");
  try {
    const result = await readLatestAnupoll(undefined, async (url) => fetchBody(anuUrl(url)));
    if (result.changed && !check) {
      const tmp = OUT + ".tmp";
      fs.writeFileSync(tmp, JSON.stringify(result.store, null, 2) + "\n");
      fs.renameSync(tmp, OUT);
    }
    console.log("ANUPOLL_LIFE_STATUS " + JSON.stringify({ ...result, store: undefined, check }));
  } catch (error) {
    console.log("ANUPOLL_LIFE_STATUS " + JSON.stringify({ changed: false, guard: true, error: error.message }));
    process.exitCode = 3;
  }
}
