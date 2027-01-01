#!/usr/bin/env node
/* ANUpoll's Federal-confidence reading and its Figure 9 whiskers. The report
   prints the share in prose and publishes the CI only in the chart bitmap.
   We read that image and scale directly; sample size never supplies a CI,
   and a mean-centre mismatch blocks filing. */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { reportCandidates } from "./extract-anupoll-life-satisfaction.mjs";
import { pageText } from "./extract-abs-life-satisfaction.mjs";
import { pngPixels, confidenceFromPlot } from "./anupoll-trust-image.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "data", "trust-government.json");
const SOURCE_DIR = path.join(ROOT, ".build", "anupoll-trust-src");
const PDF_TEXT = (pdf) => execFileSync("pdftotext", ["-layout", "-", "-"], { input: pdf, maxBuffer: 30 * 1024 * 1024, timeout: 45000 }).toString();
const RENDER_PNG = (pdf, page) => execFileSync("pdftocairo", ["-png", "-singlefile", "-r", "160", "-f", String(page), "-l", String(page), "-", "-"], { input: pdf, maxBuffer: 50 * 1024 * 1024, timeout: 45000 });
const RENDER_SVG = (pdf, page) => execFileSync("pdftocairo", ["-svg", "-f", String(page), "-l", String(page), "-", "-"], { input: pdf, maxBuffer: 50 * 1024 * 1024, timeout: 45000 }).toString();

const normalText = (text) => String(text).replace(/ﬁ/g, "fi").replace(/ﬂ/g, "fl").replace(/\s+/g, " ").trim();

export function figurePlacement(svg) {
  const dimensions = svg.match(/viewBox="[^"]*?([\d.]+) ([\d.]+)"/);
  if (!dimensions) throw new Error("confidence figure has no SVG viewport");
  const pageWidth = +dimensions[1], view = +dimensions[2];
  const imageAt = svg.search(/<image\b/);
  if (!(view > 0 && imageAt >= 0)) throw new Error("confidence figure has no SVG viewport");
  const before = svg.slice(0, imageAt), clip = before.match(/<clipPath[^>]*>[\s\S]*?<\/clipPath>/);
  if (!clip || !/<image\b[^>]*x="0"[^>]*y="0"[^>]*width="(\d+)"[^>]*height="(\d+)"/.test(svg.slice(imageAt)))
    throw new Error("confidence figure placement is not a plain embedded PNG");
  const [, w, h] = svg.slice(imageAt).match(/<image\b[^>]*x="0"[^>]*y="0"[^>]*width="(\d+)"[^>]*height="(\d+)"/);
  const pointTags = [...clip[0].matchAll(/[LM]\s*([\d.]+)\s+([\d.]+)/g)];
  if (pointTags.length < 2) throw new Error("cannot read confidence chart's PDF frame");
  const xs = pointTags.map((p) => Number(p[1])), ys = pointTags.map((p) => Number(p[2]));
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  return { x0, y0, x1, y1, width: x1 - x0, height: y1 - y0, pageWidth, pageHeight: view, imageWidth: +w, imageHeight: +h };
}

export function plotFromSvg(svg, labels) {
  const frame = figurePlacement(svg);
  const imageTag = svg.match(/<image\b[^>]*>/)[0];
  const dimensions = [imageTag.match(/\bwidth="(\d+)"/)?.[1], imageTag.match(/\bheight="(\d+)"/)?.[1]].map(Number);
  if (dimensions.length !== 2 || dimensions[0] !== frame.imageWidth || dimensions[1] !== frame.imageHeight)
    throw new Error(`Figure 9's clipping frame and image do not agree: ${dimensions.join("×")} vs ${frame.imageWidth}×${frame.imageHeight}`);
  const uri = svg.match(/xlink:href="data:image\/png;base64,([^"]+)"/);
  if (!uri) throw new Error("the embedded chart image is not a PNG");
  const png = Buffer.from(uri[1], "base64"), decoded = pngPixels(png);
  if (decoded.width !== frame.imageWidth || decoded.height !== frame.imageHeight)
    throw new Error("embedded image dimensions do not match the SVG frame");
  if (process.env.ANUPOLL_TRUST_DEBUG) console.error("figure frame", frame, "OCR", labels);
  return { png, decoded, labels: labels.map((l) => ({
    ...l,
    x: mapCoordinate(l.x * frame.pageWidth, frame.x0, frame.width),
    y: mapCoordinate(l.y * frame.pageHeight, frame.y0, frame.height),
    w: l.w * frame.pageWidth / frame.width,
    h: l.h * frame.pageHeight / frame.height,
  })) };
}
const mapCoordinate = (y, origin, height) => (y - origin) / height;

export function axisCrop(svg) {
  const frame = figurePlacement(svg);
  return {
    x: frame.x0 / frame.pageWidth,
    y: frame.y0 / frame.pageHeight,
    w: 0.14 * frame.width / frame.pageWidth,
    h: 0.82 * frame.height / frame.pageHeight,
  };
}

export function applyTrust(store, { date, value, ci, n, field, source, image, scaleProof }) {
  const anu = store.series.find((s) => s.id === "anupoll");
  if (!anu) throw new Error("no ANUpoll trust series");
  if (!(date > anu.readings.at(-1).date)) throw new Error("new trust reading is older than the current one");
  const reading = { date, v: value, ci, panel: "acp", printed: true, n, field };
  return { ...store, series: store.series.map((s) => s.id !== "anupoll" ? s : { ...s, source, image, scaleProof,
    sources: [{ label: "A new low (October/November 2026 ANUpoll), Figure 9", url: source }, ...(s.sources || [])],
    digitised: s.digitised + " The October/November 2026 reading prints 26.3; its Figure 9 interval is read from the native chart bitmap, calibrated against the printed y-axis and verified to centre on 26.3 (within 0.65 points).",
    readings: [...s.readings, reading] }) };
}

function sampleAndField(article, pdf) {
  const n = Number(article.match(/ANUpoll, conducted with ([\d,]+) adult Australians/)?.[1]?.replaceAll(",", ""));
  if (!Number.isInteger(n) || !pdf.includes(n.toLocaleString("en-US"))) throw new Error("the report's national sample is missing or inconsistent");
  const start = pdf.match(/Data collection commenced on (\d{1,2} [A-Z][a-z]+ \d{4}) with a pilot survey/);
  const finish = pdf.match(/Data collection finished on (\d{1,2} [A-Z][a-z]+ \d{4})\./);
  if (!start || !finish || Date.parse(start[1]) > Date.parse(finish[1]) || !/Online Research Unit \(ORU\)/.test(pdf))
    throw new Error("the report's fieldwork or panel is not evidenced");
  const date = new Date((Date.parse(start[1]) + Date.parse(finish[1])) / 2).toISOString().slice(0, 7);
  return { n, field: `${start[1].replace(/ \d{4}$/, "")} – ${finish[1]}`, date };
}

export function evaluateReport(store, articleHtml, pdfText, pdfSvg, labels, source) {
  const anu = store.series.find((s) => s.id === "anupoll");
  if (!anu) throw new Error("no ANUpoll trust series");
  const prev = anu.readings.at(-1);
  const text = normalText(pageText(articleHtml)), pdf = normalText(pdfText);
  const change = pdf.match(/confidence in the Federal government declined from (\d+(?:\.\d+)?) per cent in ([A-Z][a-z]+) (\d{4}) to (\d+(?:\.\d+)?) per cent, and in ([A-Z][a-z]+)\/([A-Z][a-z]+) (\d{4})/i);
  if (!change) throw new Error("no national confidence figure with its previous-wave comparison");
  if (process.env.ANUPOLL_TRUST_DEBUG) console.error("confidence anchors", { previous: prev, parsed: change.slice(1) });
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  if (+change[1] !== prev.v || prev.date !== `${change[3]}-${String(MONTHS.indexOf(change[2]) + 1).padStart(2, "0")}`)
    throw new Error("the confidence figure's previous-wave mean/date does not match the store");
  const value = Number(change[4]);
  if (!(value > 0 && value < 100)) throw new Error("confidence mean out of range");
  if (!pdf.includes(`${change[4]} per cent`)) throw new Error("the report PDF does not corroborate the confidence mean");
  const sample = sampleAndField(text, pdf);
  if (prev.date >= sample.date) throw new Error("the trust report is not later than the latest filed wave");
  const pageIndex = pdfText.split("\f").findIndex((p) => /Figure 9\s+Con(?:fi|ﬁ)dence in the Federal Government/i.test(p));
  if (pageIndex < 0) throw new Error("Figure 9 is absent");
  const plot = plotFromSvg(pdfSvg, labels);
  const measured = confidenceFromPlot(plot.decoded, plot.labels, value);
  if (!(measured.ci > 0 && measured.ci < 10)) throw new Error("confidence interval out of range");
  return applyTrust(store, { date: sample.date, value, ci: measured.ci, ...sample, source, image: plot.png, scaleProof: measured });
}

async function fetchBody(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(45000), headers: { "user-agent": "auspol-tracker/1.0 (ANUpoll trust reader)" } });
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return Buffer.from(await response.arrayBuffer());
}

function chartLabels(pdf, page, svg) {
  const image = RENDER_PNG(pdf, page);
  const crop = axisCrop(svg);
  const lowerNumbers = {
    x: crop.x + crop.w * (0.025 / 0.14),
    y: crop.y + crop.h * (0.30 / 0.82),
    w: crop.w * (0.055 / 0.14),
    h: crop.h * (0.52 / 0.82),
  };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "anupoll-trust-"));
  try {
    const file = path.join(dir, "chart.png");
    fs.writeFileSync(file, image);
    return [crop, lowerNumbers].flatMap((part) => JSON.parse(execFileSync("swift", [
      path.join(ROOT, ".build", "ocr-image.swift"), file, "6", "crop",
      ...[part.x, part.y, part.w, part.h].map(String),
    ], { maxBuffer: 25 * 1024 * 1024, timeout: 60000 })));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

export async function readLatestTrust(store = JSON.parse(fs.readFileSync(OUT, "utf8")), reader = fetchBody, tools = null) {
  const index = await reader("https://polis.cass.anu.edu.au/research/publications/other").then((b) => b.toString());
  const latestSource = store.series.find((s) => s.id === "anupoll")?.source;
  for (const candidate of reportCandidates(index)) {
    if (!/\bANUpoll\b|\bwellbeing\b/i.test(candidate.title)) continue;
    const article = await reader(candidate.url).then((b) => b.toString());
    if (!/confidence in the Federal Government/i.test(pageText(article))) continue;
    const pdfUrl = [...article.matchAll(/href=["']([^"']+\.pdf)["']/gi)].map((m) => new URL(m[1], candidate.url).href)
      .find((url) => url.startsWith("https://polis.cass.anu.edu.au/files/docs/"));
    if (!pdfUrl) throw new Error("the current ANUpoll confidence report has no PDF");
    const pdf = await reader(pdfUrl);
    if (pdf.subarray(0, 5).toString() !== "%PDF-") throw new Error("the confidence report returned an empty or non-PDF document");
    const history = candidate.url === latestSource ? { ...store, series: store.series.map((s) => s.id === "anupoll"
      ? { ...s, readings: s.readings.slice(0, -1) } : s) } : store;
    const page = tools ? tools.text(pdf) : PDF_TEXT(pdf);
    const pageIndex = page.split("\f").findIndex((p) => /Figure 9\s+Con(?:fi|ﬁ)dence in the Federal Government/i.test(p));
    if (pageIndex < 0) throw new Error("cannot find the page carrying Figure 9");
    const svg = tools ? tools.svg(pdf, pageIndex + 1) : RENDER_SVG(pdf, pageIndex + 1);
    const labels = tools ? tools.labels(pdf, pageIndex + 1) : chartLabels(pdf, pageIndex + 1, svg);
    const next = evaluateReport(history, article, page, svg, labels, candidate.url);
    const before = store.series.find((s) => s.id === "anupoll"), after = next.series.find((s) => s.id === "anupoll");
    const oldRow = before.readings.at(-1), newRow = after.readings.at(-1);
    if (["date", "v", "ci", "n", "panel", "field"].every((key) => oldRow[key] === newRow[key]))
      return { store, changed: false, source: candidate.url };
    const image = after.image, calibration = after.scaleProof;
    const cleanStore = { ...next, series: next.series.map((s) => s.id === "anupoll"
      ? { ...s, image: undefined, scaleProof: undefined } : s) };
    const row = after.readings.at(-1);
    return { store: cleanStore, plotPng: image, calibration, changed: true, date: row.date, value: row.v, ci: row.ci, field: row.field, n: row.n, source: candidate.url };
  }
  return { store, changed: false };
}

if (import.meta.url === pathToFileURL(path.resolve(process.argv[1] || "")).href) {
  const check = process.argv.includes("--check");
  try {
    const result = await readLatestTrust();
    if (result.changed && !check) {
      const tmp = OUT + ".tmp";
      fs.writeFileSync(tmp, JSON.stringify(result.store, null, 2) + "\n");
      fs.renameSync(tmp, OUT);
      fs.mkdirSync(SOURCE_DIR, { recursive: true });
      fs.writeFileSync(path.join(SOURCE_DIR, `trust-${result.date}.png`), result.plotPng);
      fs.writeFileSync(path.join(SOURCE_DIR, `trust-${result.date}-geometry.json`), JSON.stringify({ source: result.source, ci: result.ci, calibration: result.calibration }, null, 2) + "\n");
    }
    console.log("ANUPOLL_TRUST_STATUS " + JSON.stringify({ ...result, store: undefined, plotPng: undefined, check }));
  } catch (error) {
    console.log("ANUPOLL_TRUST_STATUS " + JSON.stringify({ changed: false, guard: true, error: error.message }));
    process.exitCode = 3;
  }
}
