#!/usr/bin/env node
/* The ABS annual General Social Survey is the one life-satisfaction series
   this repo can file from a stable release page. ANUpoll, HILDA, Scanlon and
   the older-surveys store stay hand-filed, with their quoted source text.
   The figures here are likewise quotes from the release's printed national
   sentence, not an estimate or a chart reading. `--check` never writes. */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "data", "life-satisfaction.json");
export const CURRENT = "https://www.abs.gov.au/statistics/people/people-and-communities/general-social-survey-summary-results-australia/latest-release";
const MEANS = "https://www.abs.gov.au/statistics/people/people-and-communities/general-social-survey-summary-results-australia/";
const METHOD = "https://www.abs.gov.au/methodologies/general-social-survey-summary-results-australia-methodology/";

export function pageText(html) {
  return String(html).replace(/<(?:script|style)\b[^>]*>[\s\S]*?<\/(?:script|style)>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ").replace(/&amp;/gi, "&")
    .replace(/&(?:#039|#39|apos);/gi, "'").replace(/&quot;/gi, '"')
    .replace(/&mdash;/gi, "—").replace(/&ndash;/gi, "–")
    .replace(/\s+/g, " ").trim();
}

function absUrl(url) {
  const u = new URL(url);
  if (u.protocol !== "https:" || u.hostname !== "www.abs.gov.au") throw new Error("source is not on abs.gov.au: " + url);
  return u.toString();
}

function canonical(html, fallback) {
  for (const element of html.matchAll(/<link\b[^>]*>/gi)) {
    if (!/\brel=["']canonical["']/i.test(element[0])) continue;
    const href = element[0].match(/\bhref=["']([^"']+)["']/i)?.[1];
    if (href) return absUrl(href);
  }
  return absUrl(fallback);
}

function fieldwork(text, year) {
  const m = text.match(/The survey was conducted from (\d{1,2} [A-Z][a-z]+(?: \d{4})?) to (\d{1,2} [A-Z][a-z]+) (\d{4})\./);
  if (!m || +m[3] !== year || (+m[1].slice(-4) !== year && /\d{4}/.test(m[1])))
    throw new Error("the methodology has no fieldwork window for " + year);
  const start = `${m[1]} ${/\d{4}/.test(m[1]) ? "" : ` ${m[3]}`}`.trim();
  const mid = new Date((Date.parse(start) + Date.parse(`${m[2]} ${m[3]}`)) / 2).toISOString().slice(0, 7);
  const n = Number(text.match(/There were ([\d,]+) fully responding households\./)?.[1]?.replaceAll(",", ""));
  if (!Number.isInteger(n) || n < 1000 || n >= 100000) throw new Error("the methodology's achieved household sample is missing or implausible");
  return { date: mid, field: `${m[1]} – ${m[2]} ${m[3]}`, n };
}

/* Every year quoted in the release must match an existing point: a revised
   print never becomes a silent rewrite or redaction of published history. */
function reconcile(store, means) {
  for (const [year, value] of means) {
    const old = store.series.find((s) => s.id === "abs-gss").readings.find((r) => r.date.startsWith(year));
    if (old && old.v !== value) throw new Error(`ABS ${year} prints ${value}, but ${old.v} is on file; inspect the revised release before changing history`);
  }
}

export function applyGssRelease(store, release) {
  const gss = store.series?.find((s) => s.id === "abs-gss");
  if (!gss || !Array.isArray(gss.readings)) throw new Error("data/life-satisfaction.json has no GSS series");
  const text = pageText(release.html), method = pageText(release.methodHtml);
  const source = canonical(release.html, release.url || CURRENT);
  const mean = text.match(/On average, people rated their life satisfaction at (\d+(?:\.\d+)?) out of 10 in (\d{4})\./);
  if (!mean) throw new Error("the ABS release's printed national mean is missing");
  const year = +mean[2], meanValue = Number(mean[1]);
  if (year < 2026 || !String(source).startsWith(MEANS + year) && source !== CURRENT)
    throw new Error("the release year and its versioned ABS source do not agree");
  const versionSource = source === CURRENT ? MEANS + year : source;
  const statement = text.match(new RegExp(
    `Of (?:people|Australians)[^:]* in ${year}: overall life satisfaction was (\\d+(?:\\.\\d+)?) out of 10, similar to (\\d{4}) \\((\\d+(?:\\.\\d+)?)\\)` +
    `((?:(?:,| and) (?:but lower than )?\\d{4} \\(\\d+(?:\\.\\d+)?\\))+)(?:\\.)?`));
  if (!statement || Number(statement[1]) !== meanValue)
    throw new Error("the release's key statistic and Wellbeing and stressors mean disagree");
  const means = [[String(year), meanValue]];
  if (statement[2] === String(year) || statement[2] >= String(year))
    throw new Error("the comparison year is not earlier than the release");
  means.push([statement[2], Number(statement[3])]);
  for (const m of statement[4].matchAll(/(\d{4}) \((\d+(?:\.\d+)?)\)/g))
    means.push([m[1], Number(m[2])]);
  const knownYears = new Set(gss.readings.map((r) => r.date.slice(0, 4)));
  if (!knownYears.has(String(year - 1))) throw new Error(`release ${year} does not join the recorded ${year - 1} reading`);
  const history = [...new Map(means.filter(([y]) => y !== String(year)))];
  if (!history.every(([y]) => knownYears.has(y))) throw new Error("the release rewrites or omits a year not retained on file");
  reconcile(store, means);
  const methodologyUrl = absUrl(release.methodologyUrl || METHOD + year);
  if (!methodologyUrl.startsWith(METHOD + year)) throw new Error("the methodology is not for this release year");
  const sample = fieldwork(method, year);
  if (gss.readings.some((r) => r.date.startsWith(String(year)))) return { store, changed: false, year, methodologyUrl };
  const quote = statement[0];
  const next = { ...store, series: store.series.map((s) => s.id !== "abs-gss" ? s : {
    ...s,
    source: versionSource,
    method: "The ABS General Social Survey, people aged 15 and over. Sample sizes are fully responding households. The 2020 survey moved from face-to-face to online and telephone interviewing during COVID-19, which the ABS says may have affected comparisons.",
    readings: [...s.readings, { date: sample.date, v: meanValue, field: sample.field, n: sample.n, quote, source: versionSource }]
      .sort((a, b) => a.date.localeCompare(b.date)),
  }) };
  return { store: next, changed: true, year, date: sample.date, value: meanValue, n: sample.n, source: versionSource, methodologyUrl };
}

export async function readCurrentGss(fetchText, initialStore = null) {
  const page = await fetchText(CURRENT);
  const year = pageText(page.text).match(/On average, people rated their life satisfaction at \d+(?:\.\d+)? out of 10 in (\d{4})\./)?.[1];
  if (!year) throw new Error("the ABS latest-release page does not name a survey year");
  const source = canonical(page.text, page.url);
  if (!source.startsWith(MEANS + year) && source !== CURRENT) throw new Error("the release year does not match its ABS source");
  const methodologyUrl = METHOD + year;
  const methodHtml = await fetchText(methodologyUrl);
  const applied = applyGssRelease(initialStore || JSON.parse(fs.readFileSync(OUT, "utf8")), {
    html: page.text, methodHtml: methodHtml.text, url: source === CURRENT ? MEANS + year : source, methodologyUrl,
  });
  return applied;
}

async function fetchText(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(45000), headers: { "user-agent": "auspol-tracker/1.0 (ABS GSS life satisfaction reader)" } });
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return { url: response.url || url, text: await response.text() };
}

if (import.meta.url === pathToFileURL(path.resolve(process.argv[1] || "")).href) {
  const check = process.argv.includes("--check");
  try {
    const result = await readCurrentGss(fetchText);
    if (result.changed && !check) {
      const tmp = OUT + ".tmp";
      fs.writeFileSync(tmp, JSON.stringify(result.store, null, 2) + "\n");
      fs.renameSync(tmp, OUT);
    }
    console.log("ABS_LIFE_STATUS " + JSON.stringify({ ...result, store: undefined, check }));
  } catch (error) {
    console.log("ABS_LIFE_STATUS " + JSON.stringify({ changed: false, guard: true, error: error.message }));
    process.exitCode = 3;
  }
}
