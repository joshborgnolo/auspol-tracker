import assert from "node:assert/strict";
import fs from "node:fs";
import { reportCandidates, readingOf, readLatestAnupoll, PUBLICATIONS } from "./extract-anupoll-life-satisfaction.mjs";

const PAGE = "https://polis.cass.anu.edu.au/research/publications/new-low-wellbeing-democratic-attitudes-and-views-population-gender-and";
const PDF = "https://polis.cass.anu.edu.au/files/docs/2026/12/A-New-Low---October-ANUpoll---For-web_0.pdf";
const html = `<h1>A new low: Wellbeing, democratic attitudes and views on population, gender and parties in Australia, October/November 2026</h1>
  <p>This paper reports findings from the October/November 2026 ANUpoll, conducted with 3,574 adult Australians.</p>
  <p>Wellbeing, which had been stable between March and June 2026, had declined substantially by October/November 2026, with average life satisfaction falling from 6.22 out of 10 in June to 6.06 out of 10 in October/November 2026, the lowest value in the ANUpoll series going back to October 2019.</p>
  <a href="/files/docs/2026/12/A-New-Low---October-ANUpoll---For-web_0.pdf">Download report</a>`;
const pdf = `The October/November 2026 ANUpoll is a new low.
Data collection commenced on 26 October 2026 with a pilot survey of 34 respondents from the Online Research Unit (ORU) Australian Consumer Panel (ACP).
Reminders sent through November; 3,574 eventual respondents completed the survey.
Data collection finished on 25 November 2026.
The October/November 2026 ANUpoll reports general wellbeing.
Figure 2 shows that life satisfaction remained steady between March and June 2026 at 6.22 but declined over the subsequent four months such that by the October/November survey the average value across Australia was only 6.06, on a scale of 0 to 10.`;
const index = `<a href="https://cass.anu.edu.au/publications">Parent university publications</a>
  <a href="${PAGE}">A new low: Wellbeing, democratic attitudes and views on population, gender and parties in Australia, October/November 2026</a>`;
const store = () => {
  const file = JSON.parse(fs.readFileSync("data/life-satisfaction.json", "utf8"));
  file.series.find((s) => s.id === "anupoll").readings = file.series.find((s) => s.id === "anupoll").readings.filter((r) => r.date <= "2026-06");
  return file;
};
const reading = readingOf(store(), html, pdf, PAGE, PDF);
assert.deepEqual(reading, {
  date: "2026-11", v: 6.06, n: 3574, panel: "oru", field: "26 October – 25 November 2026",
  quote: "average life satisfaction falling from 6.22 out of 10 in June to 6.06 out of 10 in October/November 2026, the lowest value in the ANUpoll series going back to October 2019.",
  source: PAGE, pdfUrl: PDF,
});
assert.deepEqual(reportCandidates(index).map((a) => a.url), [PAGE]);
assert.deepEqual(reportCandidates('<a href="/research/publications">Publications landing page title here</a>'), []);

for (const [label, alter] of [
  ["not ANUpoll", () => "Unrelated publication body without the series"],
  ["missing subgroup mean quote", () => pdf.replace("survey the average value across Australia was only 6.06", "survey the ladder averages by cohort were only 6.06")],
  ["no panel", () => pdf.replace("Online Research Unit (ORU)", "a recruited panel")],
  ["no date", () => pdf.replace("Data collection finished on 25 November 2026.", "Collection completed after reminders.")],
]) {
  const input = store();
  assert.throws(() => readingOf(input, html, alter(), PAGE, PDF), undefined, label);
  assert.equal(input.series.find((s) => s.id === "anupoll").readings.at(-1).v, 6.22, label + ": no partial write");
}
for (const [label, source] of [
  ["changed prior value", html.replace("falling from 6.22", "falling from 6.21")],
  ["wrong sample", html.replace("3,574", "999")],
  ["mismatched mean", html.replace("to 6.06", "to 6.07")],
]) assert.throws(() => readingOf(store(), source, pdf, PAGE, PDF), undefined, label);
assert.throws(() => readingOf(store(), html, pdf, "https://example.com/wrong-host", PDF), undefined, "source-host guard");
assert.throws(() => readingOf(store(), html, pdf.replace("Data collection commenced on 26 October", "Data collection commenced on 27 November"), PAGE, PDF), undefined, "start must not finish after the stated end date");

let source = store();
const reader = async (url) => {
  if (url === PUBLICATIONS) return Buffer.from(index);
  if (url === PAGE) return Buffer.from(html);
  if (url === PDF) return Buffer.alloc(10);
  throw new Error("unexpected source " + url);
};
const first = await readLatestAnupoll(source, reader, () => pdf);
assert.equal(first.changed, true);
assert.deepEqual(first.store.series.find((s) => s.id === "anupoll").readings.at(-1), {
  date: "2026-11", v: 6.06, n: 3574, panel: "oru",
  field: "26 October – 25 November 2026",
  quote: reading.quote, source: PAGE,
});
assert.equal(source.series.find((s) => s.id === "anupoll").readings.at(-1).v, 6.22, "does not mutate the loaded store");
assert.equal(first.store.series.find((s) => s.id === "abs-gss").readings.at(-1).v, 7, "independent ABS result stays intact");
assert.equal((await readLatestAnupoll(first.store, reader, () => pdf)).changed, false, "an already-filed latest wave stays idempotent");
console.log("ANUpoll reader: discovery, 6.06 mean, Oct–Nov fieldwork, sample, ORU panel and reject guards ok");
