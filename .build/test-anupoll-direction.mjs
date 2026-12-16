import assert from "node:assert/strict";
import fs from "node:fs";
import { pngPixels } from "./anupoll-trust-image.mjs";
import { directionFromPlot, directionPlotFromSvg } from "./anupoll-direction-image.mjs";
import { chartLabelOf, evaluateDirectionReport, readLatestDirection, sampleAndField } from "./extract-anupoll-direction.mjs";
import { FORMAT, isCore, leanHouse } from "./newtracker/direction-model.mjs";

const DIR = ".build/anupoll-direction-src";
const PAGE = "https://polis.cass.anu.edu.au/research/publications/new-low-wellbeing-democratic-attitudes-and-views-population-gender-and";
const PREVIOUS = "https://polis.cass.anu.edu.au/research/publications/steady-not-recovering-wellbeing-democratic-attitudes-and-interpersonal-trust";
const PDF = "https://polis.cass.anu.edu.au/files/docs/2026/12/A-New-Low---October-ANUpoll---For-web_0.pdf";
const pngBytes = fs.readFileSync(`${DIR}/direction-2026-11.png`);
const labels = JSON.parse(fs.readFileSync(`${DIR}/direction-2026-11-labels.json`, "utf8"));
const svgFor = () => `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 594.96 841.92">
  <image id="mask" x="0" y="0" width="1876" height="1054" xlink:href="data:image/png;base64,AA=="/>
  <image id="chart" x="0" y="0" width="1876" height="1054" xlink:href="data:image/png;base64,${pngBytes.toString("base64")}"/></svg>`;

const plot = directionPlotFromSvg(svgFor());
assert.deepEqual(plot.decoded.pixels, pngPixels(pngBytes).pixels, "the visible chart is selected rather than its blank PDF mask");
const geometry = directionFromPlot(plot.decoded, labels, 29);
assert.deepEqual(geometry.values.map((p) => p.value), [59.5, 76.2, 80.5, 74.6, 80.5, 79, 75.7, 64.2, 69.8, 63.7,
  62.5, 73.3, 73.1, 70.7, 73.9, 68.7, 63.9, 61.7, 62.4, 60.1, 56.5, 57.8, 63, 58, 62.5, 54.6, 46, 46.6, 44]);
assert.deepEqual([geometry.x0, geometry.x1], [180, 1813]);
assert.equal(geometry.values.at(-3).value, 46, "March 2026 is recovered from the chart");
assert.equal(geometry.values.at(-2).value, 46.6, "June 2026 is recovered from the chart");
assert.throws(() => directionFromPlot(plot.decoded, [], 29), /not enough OCR axis ticks/);
assert.throws(() => directionFromPlot(plot.decoded, labels.map((l) => ({ ...l, text: l.text === "80.0" ? "60.0" : l.text })), 29), /0–90 scale/);
assert.throws(() => directionFromPlot(plot.decoded, labels, 30), /no point or confidence stem/);

const question = "Firstly, a general question about your views on living in Australia. All things considered, are you satisfied or dissatisfied with the way the country is heading?";
const article = `<h1>ANUpoll wellbeing and satisfaction with the direction of the country</h1>
  <p>This paper reports findings from the October/November 2026 ANUpoll, conducted with 3,574 adult Australians.</p><a href="${PDF}">Download report</a>`;
const pdfText = `ANUpoll. ${question} Figure 4 shows a small, but statistically significant decrease from 46.6 per cent in June 2026 to 44.0 per cent in October/November 2026. Data collection commenced on 26 October 2026 with a pilot survey from the Online Research Unit (ORU). There were 3,574 eventual respondents. Data collection finished on 25 November 2026.\fFigure 4 Satisfaction with direction of country – January 2020 to October/November 2026.`;
const index = `<a href="${PAGE}">A new low: ANUpoll wellbeing and democratic attitudes, October/November 2026</a>`;
const reader = async (url) => url === "https://polis.cass.anu.edu.au/research/publications/other" ? Buffer.from(index)
  : url === PAGE ? Buffer.from(article) : url === PDF ? Buffer.from("%PDF-test") : (() => { throw new Error("unexpected source " + url); })();
const tools = { text: () => pdfText, svg: () => svgFor(), labels: () => labels };
const store = JSON.parse(fs.readFileSync("data/anupoll-direction.json", "utf8"));
store.waves = store.waves.slice(0, 29);
assert.equal(store.waves.length, 29, "the test freezes the 2026-11 fixture even after the live store gains waves");
assert.equal(store.waves[0].month, "2020-01", "the chart starts in January 2020, not the earlier life-satisfaction baseline");
assert.equal(store.waves.at(-1).month, "2026-11", "October/November fieldwork is placed at its actual midpoint");
for (const wave of store.waves) {
  assert.ok(Math.abs(wave.satisfied + wave.dissatisfied - 100) < 0.001);
  assert.equal(wave.dissatisfiedDerived, true);
  assert.equal(wave.unsure, undefined, "the forced four-answer item never gains an unsure residual");
  if (wave.start) assert.match(wave.start, /^\d{4}-\d{2}-\d{2}$/);
  if (wave.end) assert.match(wave.end, /^\d{4}-\d{2}-\d{2}$/);
}
assert.equal(sampleAndField(article, pdfText).month, "2026-11");
const crossYear = sampleAndField(article.replace("3,574", "3,500"), "Data collection commenced on 15 December 2026 with a pilot survey from the Online Research Unit (ORU). There were 3,500 eventual respondents. Data collection finished on 20 January 2027.");
assert.equal(crossYear.field, "15 December 2026 – 20 January 2027", "different years remain on both fieldwork labels");
assert.equal(chartLabelOf(crossYear), "Dec 2026 (ORU)", "the chart label takes its year from fieldwork's start, not its end");
const boundary = sampleAndField(article.replace("3,574", "3,500"), "Data collection commenced on 31 January 2027 with a pilot survey from the Online Research Unit (ORU). There were 3,500 eventual respondents. Data collection finished on 2 February 2027.");
assert.equal(boundary.month, "2027-02", "midpoint month is calendar-UTC on both sides of a month boundary");
assert.equal(boundary.field, "31 January – 2 February 2027");
const repeated = await readLatestDirection(store, reader, tools);
assert.equal(repeated.changed, false, "the same report is idempotent, including its complete digitised history");
assert.deepEqual(repeated.store, store);

const oldStore = structuredClone(store);
oldStore.waves = oldStore.waves.slice(0, -1);
oldStore.waves.at(-1).url = PREVIOUS;
const added = await readLatestDirection(oldStore, reader, tools);
assert.equal(added.changed, true, "a new report appends end to end from discovery through the chart reader");
assert.deepEqual(added.store.waves.slice(0, -1), oldStore.waves, "history is not silently rewritten by the new chart");
assert.deepEqual(added.store.waves.at(-1), {
  month: "2026-11", panel: "oru", chartLabel: "Oct 2026 (ORU)", satisfied: 44, dissatisfied: 56,
  dissatisfiedDerived: true, digitised: true, url: PAGE,
  start: "2026-10-26", end: "2026-11-25", field: "26 October – 25 November 2026", sample: 3574,
  printed: true, quote: "Figure 4 shows a small, but statistically significant decrease from 46.6 per cent in June 2026 to 44.0 per cent in October/November 2026",
});
assert.equal(evaluateDirectionReport(oldStore, article, pdfText, svgFor(), labels, PAGE).store.waves.at(-1).satisfied, 44);
assert.throws(() => evaluateDirectionReport(oldStore, article, pdfText.replace("44.0 per cent in October/November 2026", "44.1 per cent in October/November 2026"), svgFor(), labels, PAGE), /chart latest .* does not match printed/);
const drifted = structuredClone(oldStore);
drifted.waves[0].satisfied += 0.1;
assert.throws(() => evaluateDirectionReport(drifted, article, pdfText, svgFor(), labels, PAGE), /differs from stored/);

assert.equal(FORMAT.ANUpoll, "q");
assert.equal(leanHouse({ house: "ANUpoll", panel: "lia" }), "ANUpoll (Life in Australia, 2020–24)");
assert.equal(leanHouse({ house: "ANUpoll", panel: "emss" }), "ANUpoll");
assert.equal(leanHouse({ house: "ANUpoll", panel: "oru" }), "ANUpoll");
assert.equal(isCore({ house: "ANUpoll", panel: "oru", fmt: FORMAT.ANUpoll }, "balance"), false, "ANUpoll never anchors the standard-question level");

const { modernRunner, findAll, words } = await import("./retro/harvest.mjs");
const runner = modernRunner({ root: process.cwd(), doc: "old/cycles/index.html" });
const main = runner.mount("RdDirectionView", {});
const note = findAll(main.tree, (n) => n.tag === "section" && n.props.className === "rd-dirq-house").find((n) => words(n).startsWith("ANUpoll"));
assert.ok(note, "ANUpoll has its own source-linked wording note");
assert.ok(words(note).includes("Very satisfied, satisfied, dissatisfied and very dissatisfied"));
assert.ok(words(note).includes("two panel eras"));
const chart = findAll(main.tree, (n) => n.tag === "$chart").find((n) => ["right", "wrong"].every((id) => (n.props.series || []).some((s) => s.id === id)));
const latest = chart.props.scatter.filter((d) => d.meta.pollster === "ANUpoll" && d.meta.released === "2026-11-25");
assert.deepEqual(latest.map((d) => [d.label, d.y]), [["Satisfied", 44], ["Dissatisfied", 56]]);
assert.ok(latest.every((d) => d.meta.sample === 3574 && d.meta.unsure == null));
assert.equal(latest[0].meta.dateLabel, "26 October – 25 November 2026");
console.log("test-anupoll-direction: OK (29 chart readings, report append/idempotence, exact fieldwork, derived complement, panel eras, rendered dots and question notes)");
