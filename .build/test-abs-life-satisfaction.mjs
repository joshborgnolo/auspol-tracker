import assert from "node:assert/strict";
import { applyGssRelease, CURRENT, readCurrentGss } from "./extract-abs-life-satisfaction.mjs";

// Verbatim ABS 2026 release and methodology statements (10 December 2026).
const SOURCE = "https://www.abs.gov.au/statistics/people/people-and-communities/general-social-survey-summary-results-australia/2026";
const METHOD = "https://www.abs.gov.au/methodologies/general-social-survey-summary-results-australia-methodology/2026";
const html = `<link rel="canonical" href="${SOURCE}">
  <li>Of people aged 15 years and over in 2026: overall life satisfaction was 7.0 out of 10, similar to 2025 (7.1), but lower than 2020 (7.2), 2019 (7.5) and 2014 (7.6).</li>
  <h3>Wellbeing and stressors</h3><p>On average, people rated their life satisfaction at 7.0 out of 10 in 2026. This was similar to 2025 (7.1), but lower than 2020 (7.2), 2019 (7.5) and 2014 (7.6).</p>`;
const methodHtml = `<h3>Data collection</h3><p>The survey was conducted from 16 March to 31 May 2026.</p>
  <p>Households were able to complete the survey online or via a telephone interview. There were 10,392 fully responding households.</p>`;

const prior = (quote, v = 7.1) => ({
  series: [{ id: "anupoll", readings: [{ date: "2026-06", v: 6.22 }] }, {
    id: "abs-gss",
    method: "Existing source note.",
    readings: [
      { date: "2014-05", v: 7.6, quote: "2014 national reading" },
      { date: "2019-06", v: 7.5, quote: "2019 national reading" },
      { date: "2020-07", v: 7.2, quote: "2020 national reading" },
      { date: "2025-05", v, quote, source: SOURCE },
    ],
  }],
});
let store = prior("Of Australians aged 15 years and over in 2025: overall life satisfaction was 7.1 out of 10, similar to 2020 (7.2), but lower than 2019 (7.5) and 2014 (7.6)");
const first = applyGssRelease(store, { html, methodHtml, url: CURRENT });
assert.equal(first.changed, true);
assert.equal(first.year, 2026);
const reading = first.store.series.find((s) => s.id === "abs-gss").readings.at(-1);
assert.deepEqual(reading, {
  date: "2026-04", v: 7, n: 10392, field: "16 March – 31 May 2026",
  quote: "Of people aged 15 years and over in 2026: overall life satisfaction was 7.0 out of 10, similar to 2025 (7.1), but lower than 2020 (7.2), 2019 (7.5) and 2014 (7.6).", source: SOURCE,
});
assert.deepEqual(store.series.find((s) => s.id === "anupoll").readings, [{ date: "2026-06", v: 6.22 }], "other hand-filed surveys stay untouched");
assert.equal(applyGssRelease(first.store, { html, methodHtml, url: CURRENT }).changed, false, "repeat read is idempotent");
assert.equal(applyGssRelease(store, { html: html.replace("2014 (7.6).</li>", "2014 (7.6)</li>"), methodHtml, url: CURRENT }).changed, true, "ABS list items need no full-stop terminator");

for (const [label, mutation] of [
  ["altered previous print", { store: prior("2025 quoted mean", 7.2) }],
  ["missing national statement", { html: html.replace("On average, people rated", "People rated") }],
  ["wrong historical year in the release", { html: html.replace("2014 (7.6)", "2014 (7.5)") }],
  ["missing fieldwork", { methodHtml: "<p>There were 10,392 fully responding households.</p>" }],
  ["wrong source host", { html: html.replaceAll(SOURCE, "https://example.com/2026") }],
]) {
  const input = mutation.store || store;
  assert.throws(() => applyGssRelease(input, { html, methodHtml, url: CURRENT, ...mutation }), undefined, label);
  assert.equal(input.series.find((s) => s.id === "abs-gss").readings.length, 4, label + ": no partial write");
}

const fetched = [];
store = prior("Of Australians aged 15 years and over in 2025: overall life satisfaction was 7.1 out of 10, similar to 2020 (7.2), but lower than 2019 (7.5) and 2014 (7.6)");
const applied = await readCurrentGss(async (url) => {
  fetched.push(url);
  if (url === CURRENT) return { url: CURRENT, text: html };
  if (url === METHOD) return { url: METHOD, text: methodHtml };
  throw new Error("unexpected fetch: " + url);
}, first.store);
assert.equal(applied.methodologyUrl, METHOD);
assert.deepEqual(fetched, [CURRENT, METHOD]);
assert.equal(applied.changed, false, "the current release does not duplicate an existing row");

console.log("ABS GSS reader: exact 2026 quote, fieldwork month, sample, history preservation and guard failures ok");
