import assert from "node:assert/strict";
import fs from "node:fs";
import { pngPixels, confidenceFromPlot } from "./anupoll-trust-image.mjs";
import { evaluateReport, axisCrop, figurePlacement, plotFromSvg, readLatestTrust } from "./extract-anupoll-trust.mjs";

const DIR = ".build/anupoll-trust-src";
const PAGE = "https://polis.cass.anu.edu.au/research/publications/new-low-wellbeing-democratic-attitudes-and-views-population-gender-and";
const PDF = "https://polis.cass.anu.edu.au/files/docs/2026/12/A-New-Low---October-ANUpoll---For-web_0.pdf";
const pngBytes = fs.readFileSync(`${DIR}/trust-2026-11.png`);
const ticks = [
  { x: 0.15, y: 0.317, w: 0.011, h: 0.006, text: "70" },
  { x: 0.149, y: 0.473, w: 0.011, h: 0.005, text: "20" },
  { x: 0.15, y: 0.504, w: 0.01, h: 0.005, text: "10" },
];
const svgFor = () => `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 594.96 841.92">
  <clipPath id="clip-0"><path d="M 72 236.460938 L 522.957031 236.460938 L 522.957031 494.1875 L 72 494.1875 Z M 72 236.460938"/></clipPath>
  <image id="source-5" x="0" y="0" width="950" height="543" xlink:href="data:image/png;base64,${pngBytes.toString("base64")}"/></svg>`;

const frame = figurePlacement(svgFor());
assert.equal(frame.width, 522.957031 - 72, "repeated clip-path opening points do not zero its width");
assert.equal(frame.height, 494.1875 - 236.460938, "the last point of the repeated path does not zero its height");
assert.deepEqual(axisCrop(svgFor()), {
  x: frame.x0 / frame.pageWidth,
  y: frame.y0 / frame.pageHeight,
  w: 0.14 * frame.width / frame.pageWidth,
  h: 0.82 * frame.height / frame.pageHeight,
}, "OCR spends its resolution on the published y-axis, excluding the angled dates");
const plot = plotFromSvg(svgFor(), ticks);
assert.equal(plot.png.toString("ascii", 1, 4), "PNG");
const confidence = confidenceFromPlot(plot.decoded, plot.labels, 26.3);
assert.equal(confidence.ci, 1.8, "native bitmap CI matches the Figure 9 proof");
assert.ok(confidence.ci > 0, "a smaller value higher in the plot yields a positive interval, not a negative one");
assert.ok(Math.abs(confidence.centreMean - 26.3) < 0.65, "computed interval is centred on the printed mean");
assert.throws(() => confidenceFromPlot(plot.decoded, [], 26.3), /not enough plotted axis labels/);
assert.throws(() => confidenceFromPlot(plot.decoded, [ticks[0]], 26.3), /not enough plotted axis labels/);
assert.throws(() => confidenceFromPlot(plot.decoded, [{ text: "20", x: 0.04, y: 0.2, h: 0 }, { text: "30", x: 0.04, y: 0.5, h: 0 }, { text: "40", x: 0.04, y: 0.8, h: 0 }], 26.3), /must decrease/);
assert.throws(() => confidenceFromPlot(plot.decoded, plot.labels.map((l) => ({ ...l })), 74.5), /does not match the printed mean/);
assert.throws(() => pngPixels(Buffer.from("not a PNG")), /not a PNG/);

const article = `<h1>ANUpoll wellbeing and confidence</h1>
  <p>This paper reports findings from the October/November 2026 ANUpoll, conducted with 3,574 adult Australians.</p>
  <p>Confidence in the Federal Government was one of the institutional measures.</p>
  <a href="${PDF}">Download the report</a>`;
const pdfText = Array(14).fill("ANUpoll wellbeing paper")
  .concat(["Taking a longer-term perspective (Figure 9), confidence in the Federal government declined from 30.9 per cent in June 2026 to 26.3 per cent, and in October/November 2026 was below a previous low. Data collection commenced on 26 October 2026 with a pilot survey from the Online Research Unit (ORU). There were 3,574 eventual respondents. Data collection finished on 25 November 2026. Figure 9 Conﬁdence in the Federal Government – January 2020 to October/November 2026."])
  .join("\f");
const index = `<a href="${PAGE}">A new low: Wellbeing, democratic attitudes and views on population, October/November 2026</a>`;
const tools = {
  text: () => pdfText,
  svg: () => svgFor(),
  labels: () => ticks,
};
const reader = async (url) => url === "https://polis.cass.anu.edu.au/research/publications/other" ? Buffer.from(index)
  : url === PAGE ? Buffer.from(article) : url === PDF ? Buffer.from("%PDF-test") : (() => { throw new Error("unexpected source " + url); })();

const store = JSON.parse(fs.readFileSync("data/trust-government.json", "utf8"));
const repeated = await readLatestTrust(store, reader, tools);
assert.equal(repeated.changed, false, "the same release is never re-filed");
assert.ok(repeated.store.series.find((s) => s.id === "anupoll").readings.length ===
  store.series.find((s) => s.id === "anupoll").readings.length, "repeat read adds no reading or duplicate source");

const oldStore = structuredClone(store);
const anuOld = oldStore.series.find((s) => s.id === "anupoll");
anuOld.readings = anuOld.readings.slice(0, -1);
anuOld.source = "https://polis.cass.anu.edu.au/research/publications/steady-not-recovering-wellbeing-democratic-attitudes-and-interpersonal-trust";
const added = await readLatestTrust(oldStore, reader, tools);
assert.equal(added.changed, true, "a later wave is added end to end from release discovery through geometry");
const addedAnu = added.store.series.find((s) => s.id === "anupoll").readings.at(-1);
assert.deepEqual(addedAnu, {
  date: "2026-11", v: 26.3, ci: 1.8, panel: "acp", printed: true,
  field: "26 October – 25 November 2026", n: 3574,
});
assert.equal(added.calibration.ci, 1.8, "the returned geometry is saved beside the dataset");
assert.equal(Buffer.isBuffer(added.plotPng), true, "bitmap is a separate asset, not JSON figure data");
assert.equal(added.store.series.find((s) => s.id === "anupoll").image, undefined, "binary pixels never enter the trust JSON");
assert.equal(evaluateReport(oldStore, article, pdfText, svgFor(), ticks, PAGE).series.find((s) => s.id === "anupoll").readings.at(-1).v, 26.3);
const wrongPrior = structuredClone(store);
wrongPrior.series.find((s) => s.id === "anupoll").readings.at(-1).v = 30;
assert.throws(() => evaluateReport(wrongPrior, article, pdfText, svgFor(), ticks, PAGE), /previous-wave mean\/date/);
console.log("ANUpoll trust: Figure 9 frame, bitmap CI, fieldwork, write path and idempotence ok");
