#!/usr/bin/env node
/* ANUpoll satisfaction with the country's direction. The reports print only
   the newest satisfied/very-satisfied share in prose; their native trend
   chart carries the history. Every historical value is re-read and reconciled
   before a new wave can be filed. The four-answer question has no unsure
   option, so dissatisfied/very dissatisfied is the complement among people
   answering the item, not an estimate of a third response category. */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { reportCandidates } from "./extract-anupoll-life-satisfaction.mjs";
import { pageText } from "./extract-abs-life-satisfaction.mjs";
import { directionFromPlot, directionPlotFromSvg } from "./anupoll-direction-image.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "data", "anupoll-direction.json");
const SOURCE_DIR = path.join(ROOT, ".build", "anupoll-direction-src");
const SITE = "https://polis.cass.anu.edu.au";
const PDF_SVG = (pdf, page) => execFileSync("pdftocairo", ["-svg", "-f", String(page), "-l", String(page), "-", "-"], { input: pdf, maxBuffer: 60 * 1024 * 1024, timeout: 45000 }).toString();
const PDF_TEXT = (pdf) => execFileSync("pdftotext", ["-layout", "-", "-"], { input: pdf, maxBuffer: 30 * 1024 * 1024, timeout: 45000 });
const QUESTION = "Firstly, a general question about your views on living in Australia. All things considered, are you satisfied or dissatisfied with the way the country is heading?";
const EMPTY_STORE = {
  _about: "ANUpoll national satisfaction with the country's direction. Satisfied very satisfied is read from the reports' native trend charts. Dissatisfied/very dissatisfied is its complement within the forced four-answer item; item non-response is excluded and no unsure share is inferred. Chart values are digitised to one decimal and reconciled on every run; no interpolation or chart-derived sample sizes. Latest fieldwork and n come from the report. Method/panel eras are retained for the direction model.",
  question: QUESTION,
  answers: ["Very satisfied", "Satisfied", "Dissatisfied", "Very dissatisfied"],
  sources: [],
  waves: [],
};
const SEED_WAVES = [
  ["2020-01", "lia", "Jan 2020"], ["2020-04", "lia", "Apr 2020"], ["2020-05", "lia", "May 2020"], ["2020-08", "lia", "Aug 2020"],
  ["2020-11", "lia", "Nov 2020"], ["2021-01", "lia", "Jan 2021"], ["2021-04", "lia", "Apr 2021"], ["2021-08", "lia", "Aug 2021"],
  ["2021-10", "lia", "Oct 2021"], ["2022-01", "lia", "Jan 2022"], ["2022-04", "lia", "Apr 2022"], ["2022-05", "lia", "May 2022"],
  ["2022-08", "lia", "Aug 2022"], ["2022-10", "lia", "Oct 2022"], ["2023-01", "lia", "Jan 2023"], ["2023-04", "lia", "Apr 2023"],
  ["2023-08", "lia", "Aug 2023"], ["2023-10", "lia", "Oct 2023"], ["2024-01", "lia", "Jan 2024"], ["2024-10", "emss", "Oct 2024 (EMSS)"],
  ["2025-01", "emss", "Jan 2025 (EMSS)"], ["2025-03", "emss", "Mar 2025 (EMSS)"], ["2025-05", "emss", "May 2025 (EMSS)"],
  ["2025-09", "oru", "Sep 2025 (ORU)"], ["2025-10", "oru", "Oct 2025 (ORU)"], ["2025-12", "oru", "Dec 2025 (ORU)"],
  ["2026-03", "oru", "Mar 2026 (ORU)"], ["2026-06", "oru", "Jun 2026 (ORU)"], ["2026-11", "oru", "Oct 2026 (ORU)"],
].map(([month, panel, chartLabel]) => ({ month, panel, chartLabel }));
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const normalText = (text) => String(text).replace(/ﬁ/g, "fi").replace(/ﬂ/g, "fl").replace(/\s+/g, " ").trim();
const round1 = (v) => Math.round(v * 10) / 10;
const isoDate = (text) => {
  const [day, month, year] = text.split(" "), number = MONTHS.indexOf(month) + 1;
  if (!(number > 0)) throw new Error(`invalid report date ${text}`);
  return `${year}-${String(number).padStart(2, "0")}-${String(Number(day)).padStart(2, "0")}`;
};

export function sampleAndField(article, pdf) {
  const n = Number(article.match(/ANUpoll, conducted with ([\d,]+) adult Australians/)?.[1]?.replaceAll(",", ""));
  if (!Number.isInteger(n) || !pdf.includes(n.toLocaleString("en-US"))) throw new Error("the report's national sample is missing or inconsistent");
  const start = pdf.match(/Data collection commenced on (\d{1,2} [A-Z][a-z]+ \d{4}) with a pilot survey/);
  const finish = pdf.match(/Data collection finished on (\d{1,2} [A-Z][a-z]+ \d{4})\./);
  if (!start || !finish || Date.parse(start[1]) > Date.parse(finish[1]) || !/Online Research Unit \(ORU\)/.test(pdf))
    throw new Error("the report's fieldwork or ORU panel is not evidenced");
  const startMs = Date.parse(isoDate(start[1]) + "T00:00:00Z"), endMs = Date.parse(isoDate(finish[1]) + "T00:00:00Z");
  const month = new Date((startMs + endMs) / 2).toISOString().slice(0, 7);
  const fieldStart = start[1].slice(-4) === finish[1].slice(-4) ? start[1].slice(0, -5) : start[1];
  return { n, start: isoDate(start[1]), end: isoDate(finish[1]),
    startText: start[1], endText: finish[1], field: `${fieldStart} – ${finish[1]}`, month };
}

export const chartLabelOf = (sample) => `${sample.startText.split(" ")[1].slice(0, 3)} ${sample.startText.split(" ")[2]} (ORU)`;

function publishedChange(pdfText) {
  const page = pdfText.split("\f").find((p) => /way the country is heading/i.test(p));
  if (!page) throw new Error("the national-direction question is absent");
  const text = normalText(page), change = text.match(/Figure\s+\d+\s+shows[^.]*?from (\d+(?:\.\d+)?) per cent in ([A-Z][a-z]+) (\d{4}) to (\d+(?:\.\d+)?) per cent in ([A-Za-z/]+) (\d{4})/i);
  if (!change) throw new Error("no direction figure with a named previous-wave comparison");
  return { previous: Number(change[1]), previousMonth: `${change[3]}-${String(MONTHS.indexOf(change[2]) + 1).padStart(2, "0")}`,
    value: Number(change[4]), period: change[5], year: Number(change[6]), quote: change[0] };
}

export function directionFigurePage(pdfText) {
  return pdfText.split("\f").findIndex((p) => /Figure\s+\d+\s+Satisfaction\s+with\s+direction\s+of\s+country/i.test(p));
}

function chartLabels(png) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "anupoll-direction-"));
  try {
    const file = path.join(dir, "chart.png");
    fs.writeFileSync(file, png);
    return JSON.parse(execFileSync("swift", [path.join(ROOT, ".build", "ocr-image.swift"), file, "1", "fast"], { maxBuffer: 25 * 1024 * 1024, timeout: 60000 }));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

function newWave(spec, reading, current, source, sample, change) {
  const wave = { month: spec.month, panel: spec.panel, chartLabel: spec.chartLabel,
    satisfied: reading.value, dissatisfied: round1(100 - reading.value), dissatisfiedDerived: true,
    digitised: true, url: source };
  if (current) Object.assign(wave, { start: sample.start, end: sample.end, field: sample.field, sample: sample.n,
    printed: true, quote: change.quote });
  return wave;
}

export function evaluateDirectionReport(store, articleHtml, pdfText, svg, labels, source) {
  const pdf = normalText(pdfText), article = pageText(articleHtml);
  if (!/\bANUpoll\b/.test(article) || !/\bANUpoll\b/.test(pdf)) throw new Error("not an ANUpoll report");
  if (!pdf.includes(QUESTION)) throw new Error("the exact four-answer national-direction question is absent");
  const change = publishedChange(pdfText), sample = sampleAndField(article, pdf);
  if (!(change.value > 0 && change.value < 100) || !(change.previous > 0 && change.previous < 100))
    throw new Error("the printed direction shares are outside 0–100");
  const periodMonths = [...change.period.matchAll(/[A-Z][a-z]+/g)].map((m) => m[0]);
  if (periodMonths.length !== 2 || periodMonths[0] !== sample.startText.split(" ")[1] || periodMonths[1] !== sample.endText.split(" ")[1]
    || sample.endText.slice(-4) !== String(change.year)) throw new Error("the direction comparison and fieldwork periods disagree");

  const currentSource = store.waves.at(-1)?.url === source;
  let specs;
  if (!store.waves.length) specs = SEED_WAVES;
  else if (currentSource) specs = store.waves;
  else {
    const previous = store.waves.at(-1);
    if (change.previousMonth !== previous.month || change.previous !== previous.satisfied)
      throw new Error("the report's previous-wave direction figure or month does not match the store");
    if (sample.month <= previous.month) throw new Error("the direction report is not later than the latest filed wave");
    specs = [...store.waves, { month: sample.month, panel: "oru", chartLabel: chartLabelOf(sample) }];
  }
  if (sample.month !== specs.at(-1).month) throw new Error("the chart's latest month and measured fieldwork disagree");
  const plot = directionPlotFromSvg(svg), geometry = directionFromPlot(plot.decoded, labels, specs.length);
  const current = geometry.values.at(-1), prior = geometry.values.at(-2);
  if (current.value !== change.value) throw new Error(`chart latest ${current.value} does not match printed ${change.value}`);
  if (Math.abs(prior.value - change.previous) > 0.11) throw new Error(`chart previous ${prior.value} does not match printed ${change.previous}`);
  if (Math.abs(current.raw - change.value) > 0.25) throw new Error("the unrounded latest chart estimate is too far from its printed value");

  const waves = specs.map((spec, i) => {
    const old = store.waves[i], value = geometry.values[i].value;
    if (old) {
      if (old.satisfied !== value) throw new Error(`${old.month}: chart direction ${value} differs from stored ${old.satisfied}`);
      if (old.dissatisfied !== round1(100 - value) || old.dissatisfiedDerived !== true)
        throw new Error(`${old.month}: the forced-choice dissatisfied complement is inconsistent`);
      return old;
    }
    return newWave(spec, geometry.values[i], i === specs.length - 1, source, sample, change);
  });
  if (store.waves.length && waves.length <= store.waves.length) return { store, changed: false, geometry, plotPng: plot.png };
  const added = store.waves.length ? waves.at(-1) : null;
  if (added && (added.sample !== sample.n || added.field !== sample.field || added.start !== sample.start || added.end !== sample.end))
    throw new Error("the latest direction row did not take the report's fieldwork evidence");
  return { store: { ...EMPTY_STORE, ...store, sources: [...new Set([source, ...(store.sources || [])])], waves },
    changed: true, geometry, plotPng: plot.png, date: sample.month, value: current.value, field: sample.field, n: sample.n };
}

async function fetchBody(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(45000), headers: { "user-agent": "auspol-tracker/1.0 (ANUpoll direction reader)" } });
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return Buffer.from(await response.arrayBuffer());
}

export async function readLatestDirection(store = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")) : structuredClone(EMPTY_STORE), reader = fetchBody, tools = null) {
  const index = await reader(SITE + "/research/publications/other").then((b) => b.toString());
  for (const candidate of reportCandidates(index)) {
    const article = await reader(candidate.url).then((b) => b.toString());
    if (!/satisfaction with the direction of the country/i.test(pageText(article))) continue;
    const pdfUrl = [...article.matchAll(/href=["']([^"']+\.pdf)["']/gi)].map((m) => new URL(m[1], candidate.url).href)
      .find((url) => url.startsWith(SITE + "/files/docs/"));
    if (!pdfUrl) throw new Error("the current ANUpoll direction report has no PDF");
    const pdf = await reader(pdfUrl);
    if (pdf.subarray(0, 5).toString() !== "%PDF-") throw new Error("the direction report is not a PDF");
    const text = tools ? tools.text(pdf) : PDF_TEXT(pdf).toString();
    const page = directionFigurePage(text);
    if (page < 0) throw new Error("cannot find ANUpoll's satisfaction-with-direction figure");
    const svg = tools ? tools.svg(pdf, page + 1) : PDF_SVG(pdf, page + 1);
    const png = directionPlotFromSvg(svg).png;
    const labels = tools ? tools.labels(png) : chartLabels(png);
    const result = evaluateDirectionReport(store, article, text, svg, labels, candidate.url);
    return { ...result, source: candidate.url, pdfUrl };
  }
  return { store, changed: false };
}

if (import.meta.url === pathToFileURL(path.resolve(process.argv[1] || "")).href) {
  const check = process.argv.includes("--check");
  try {
    const result = await readLatestDirection();
    if (result.changed && !check) {
      const tmp = OUT + ".tmp";
      fs.writeFileSync(tmp, JSON.stringify(result.store, null, 2) + "\n");
      fs.renameSync(tmp, OUT);
      fs.mkdirSync(SOURCE_DIR, { recursive: true });
      fs.writeFileSync(path.join(SOURCE_DIR, `direction-${result.date}.png`), result.plotPng);
      const proof = { source: result.source, pdfUrl: result.pdfUrl, date: result.date, value: result.value, field: result.field, n: result.n, geometry: result.geometry };
      fs.writeFileSync(path.join(SOURCE_DIR, `direction-${result.date}-geometry.json`), JSON.stringify(proof, null, 2) + "\n");
    }
    console.log("ANUPOLL_DIRECTION_STATUS " + JSON.stringify({ ...result, store: undefined, plotPng: undefined, geometry: result.geometry ? { waveCount: result.geometry.values.length, x0: result.geometry.x0, x1: result.geometry.x1 } : undefined, check }));
  } catch (error) {
    console.log("ANUPOLL_DIRECTION_STATUS " + JSON.stringify({ changed: false, guard: true, error: error.message }));
    process.exitCode = 3;
  }
}
