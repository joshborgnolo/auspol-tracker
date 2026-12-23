/* NOM outlook extraction and chart derivation: fixtures, never network I/O.
   Run after any build: node .build/test-nom-outlook.mjs */
import assert from "node:assert/strict";
import fs from "node:fs";
import { makeNomOutlook, parseAbsNomOutlook, parseTreasuryNomOutlook, treasuryNomRecords, populationOutageStatus, absOutageError, ABS_NOM_URL, TREASURY_NOM_URL } from "./population.mjs";
import { populationData, nomOutlookLanes, isoX } from "./dawn/economy-data.mjs";

let n = 0;
const eq = (a, b, message) => { assert.deepEqual(a, b, message); n++; };
const ok = (value, message) => { assert.ok(value, message); n++; };
const throws = (fn, match, message) => { assert.throws(fn, match, message); n++; };
const jsonPre = (name, value) => `<pre class="${name}">${JSON.stringify(value).replaceAll('"', "&quot;")}</pre>`;
const annualChart = (leading = [null, 254400]) => [
  '<pre class="chart-caption">Graph 1: Net overseas migration and Leading Indicator of NOM, Australia (annual)</pre>',
  jsonPre("chart-headers", ["", "Final NOM", "Preliminary NOM", "Leading Indicator of NOM"]),
  jsonPre("chart-data", [["Jun 2026", "Sep 2026"], [[null], [null]], [[286410], [null]], leading.map((v) => [v])]),
].join("");
const quarterlyChart = (leading = [43940, 53930]) => [
  '<pre class="chart-caption">Graph 2: Leading Indicator of NOM performance - comparison with initial estimate of preliminary NOM</pre>',
  jsonPre("chart-headers", ["", "Initial estimate of preliminary NOM(a)", "Leading Indicator of NOM"]),
  jsonPre("chart-data", [["Jun-26", "Sep-26"], [[44700], [null]], leading.map((v) => [v])]),
].join("");
const ABS = `<article><p>The adapted model uses only one month of extra data rather than the usual four months.
It does not replace official NOM estimates.</p>${annualChart()}${quarterlyChart()}
<table><thead><tr><th>Measure released</th><th>Reference quarter</th><th>Revision Status</th><th>Estimate</th></tr></thead>
<tbody><tr><td>Leading Indicator of NOM</td><td>Sep 2026</td><td>Earliest available indication of NOM. Preliminary NOM for this quarter will be released on 18 March 2027.</td><td>53,930</td></tr>
<tr><td>Preliminary NOM</td><td>Jun 2026</td><td>Initial estimate of preliminary NOM</td><td>44,700</td></tr></tbody></table></article>`;

const TREASURY = `Appendix A: Parameters and further information
Budget Paper No. 1, Budget Strategy and Outlook 2026–27, Statement 2: Economic Outlook
The Centre forecasts net overseas migration (Table A.5).
Table A.2: Population by state, at 30 June (million)
million NSW VIC QLD WA SA TAS ACT NT Total(a) Australia
2024-25(b) 8.593 7.074 5.670 3.044 1.903 0.576 0.485 0.265 27.609 27.614
2025-26 8.697 7.188 5.757 3.106 1.922 0.578 0.491 0.267 28.007 28.012
2026-27 8.788 7.292 5.839 3.157 1.936 0.581 0.497 0.269 28.359 28.364
2027-28 8.879 7.391 5.918 3.202 1.948 0.583 0.503 0.272 28.695 28.700
2028-29 8.970 7.492 5.995 3.246 1.960 0.584 0.509 0.274 29.031 29.036
2029-30 9.062 7.593 6.071 3.290 1.972 0.586 0.516 0.275 29.367 29.372

Fertility
Table A.5: Net overseas migration, for years ending 30 June
2024-25 (a) 2025-26 2026-27 2027-28 2028-29 2029-30
Net overseas migration, Australia 305,000 295,000 245,000 225,000 225,000 225,000
a) Estimate for 2024–25, not a forecast.

Interstate migration
`;

const abs = parseAbsNomOutlook(ABS), treasury = parseTreasuryNomOutlook(TREASURY), made = makeNomOutlook(ABS, TREASURY);
eq(abs.annual, { date: "2026-09-30", nomPeople: 254400, period: "12 months to Sep 2026", periodMonths: 12, revisionStatus: "Leading Indicator of NOM" }, "ABS annual fixture keeps the 12-month 254,400 flow");
eq(abs.quarterly.nomPeople, 53930, "ABS quarterly fixture preserves the separate 53,930 quarter amount");
eq(abs.quarterly.preliminaryReleaseDate, "2027-03-18", "ABS revision status maps its stated preliminary release date");
eq(abs.kind, "early modelled leading indicator", "the ABS record is not classified as an observed result");
eq(treasury.edition, "2026–27", "the Budget edition comes from the source, not a hard-coded chart title");
eq(treasury.publication, "Budget Strategy and Outlook 2026–27", "the document's own title is retained");
eq(treasury.kind, "Budget forecasts, not targets", "Treasury forecasts are never called a policy target");
eq(treasury.forecasts.map((r) => r.nomPeople), [295000, 245000, 225000, 225000, 225000], "the estimate row is excluded and all five forecast NOM figures retained");
eq(treasury.forecasts.map((r) => r.date), ["2026-06-30", "2027-06-30", "2028-06-30", "2029-06-30", "2030-06-30"], "financial years map to their 30 June ends");
eq(treasury.population.map((r) => r.populationThousands), [27614, 28012, 28364, 28700, 29036, 29372], "million becomes thousands from the rightmost Australia column, not Total(a)");
const basis = treasuryNomRecords(treasury);
eq(basis.map((r) => r.denominatorDate), ["2025-06-30", "2026-06-30", "2027-06-30", "2028-06-30", "2029-06-30"], "each NOM forecast uses population at the preceding financial-year end");
eq(basis.map((r) => r.denominatorThousands), [27614, 28012, 28364, 28700, 29036], "each denominator comes from its own year, not one old population for all years");
eq(basis.map((r) => Math.round(r.sharePct * 10000) / 10000), [1.0683, 0.8746, 0.7933, 0.784, 0.7749], "derived rates use each verified NOM and its matched denominator");

/* Source-shape failures stop publication: no chart column, empty series, misread units or shifted
   financial year can turn into a guessed migration amount or population denominator. */
throws(() => makeNomOutlook(ABS.replaceAll("Leading Indicator of NOM", "Other leading"), TREASURY), /missing chart column/, "a shifted ABS annual column is refused");
throws(() => makeNomOutlook(ABS.replace(annualChart(), annualChart([null, null])), TREASURY), /annual leading series is empty/, "an empty ABS leading series cannot publish");
throws(() => makeNomOutlook(ABS.replace(">53,930</td>", ">53,931</td>"), TREASURY), /graph and revision-status table disagree/, "quarterly table/chart disagreement is refused");
throws(() => makeNomOutlook(ABS.replace("does not replace official NOM estimates", "is an official result"), TREASURY), /method wording missing/, "a non-leading replacement article cannot publish");
throws(() => makeNomOutlook(ABS, TREASURY.replace("at 30 June (million)", "at 30 June (persons)")), /Table A\.2 million\/Australia headings/, "population unit drift is refused");
throws(() => makeNomOutlook(ABS, TREASURY.split("\n").filter((line) => !line.startsWith("2024-25(b)")).join("\n")), /no matching population/, "a missing denominator row refuses the whole outlook");
throws(() => makeNomOutlook(ABS, TREASURY.replace("2029-30 9.062", "2029-31 9.062")), /financial year|no matching population/, "a shifted financial year refuses mapping");
throws(() => makeNomOutlook(ABS, TREASURY.replace("295,000", "NaN")), /non-finite/, "a non-numeric NOM cell cannot become zero or a guessed count");
throws(() => makeNomOutlook(ABS, TREASURY.replace("Total(a) Australia", "Australia Total(a)")), /Table A\.2 million\/Australia headings/, "a moved Australia column cannot quietly use Total(a)");

const population = JSON.parse(fs.readFileSync("data/population.json", "utf8"));
const history = JSON.parse(fs.readFileSync("data/population-history.json", "utf8"));
const generated = JSON.parse(fs.readFileSync("data/nom-outlook.json", "utf8"));
eq(generated, made, "the committed generated outlook is exactly the deterministic parse of these verified inputs");
const heldAt = Date.parse(population.rows.at(-1)[0] + "T00:00:00Z");
const held = populationOutageStatus(population, generated, heldAt);
eq(held.changed, false, "an ABS outage never claims new population figures");
eq(held.blocked, ["abs"], "a preserved outage response is visible in the status");
eq(held.newest.population, population.rows.at(-1)[0], "the outage status describes the filed rows");
ok(!held.stale.includes("population"), "a fresh filed series is not marked stale by an outage");
ok(populationOutageStatus(population, generated, heldAt + 291 * 864e5).stale.includes("population"), "the normal 290-day stale alarm survives the outage path");
ok(absOutageError({ httpStatus: 503, sourceUrl: ABS_NOM_URL }), "the ABS website's outage qualifies for the held-data path");
ok(absOutageError({ httpStatus: 503, sourceUrl: "https://data.api.abs.gov.au/rest/data/ABS,CPI" }), "the ABS data API's outage qualifies too");
ok(!absOutageError({ httpStatus: 503, sourceUrl: TREASURY_NOM_URL }) && !absOutageError({ httpStatus: 404, sourceUrl: ABS_NOM_URL }), "other hosts and other failures never take the ABS outage path");
const plain = populationData(population, history), overlaid = populationData(population, history, made);
eq(overlaid.sums, plain.sums, "no forecast amount is folded into observed population totals");
eq(overlaid.lanes.slice(0, 3), plain.lanes, "observed total, natural-increase and NOM year series remain byte-for-byte unchanged");
eq(overlaid.head, plain.head, "the latest-actual population headline does not use a forecast");
eq(overlaid.avg, plain.avg, "the average stays on observed years");
eq(overlaid.sumNote, plain.sumNote, "the totals source note and latest actual result remain untouched");
eq(overlaid.lanes.map((L) => L.id), ["t", "ni", "nom", "nomAbsLeading", "nomTreasuryForecast"], "the outlook has two separate NOM overlay lanes");
const leading = overlaid.lanes.at(-2), budget = overlaid.lanes.at(-1);
eq(leading.dates, ["2026-06-30", "2026-09-30"], "the ABS connector runs from the latest actual point to September-quarter 2026");
eq(leading.fc, Number(isoX("2026-09-30").toFixed(4)), "fc uses the plotted stop's rounded ABS leading date");
eq(leading.basis[0].denominatorDate, "2025-09-30", "ABS derives from population one year earlier");
eq(leading.basis[0].denominatorThousands, 27710.8, "ABS uses the observed 27,710.8 thousand at September 2025");
eq(leading.line.at(-1)[1], 0.9181, "254.4k / 27,710.8k, rounded for the chart, is the ABS derived annual share");
ok(leading.basis[0].quarterlyNomPeople === 53930 && leading.line.at(-1)[1] !== Math.round(53930 / 1000 / 27710.8 * 100 * 10000) / 10000, "the quarterly indicator never substitutes for annual NOM");
eq(budget.basis.length, 5, "all five Budget forecasts are retained in the overlay");
eq(budget.basis.map((r) => r.nomPeople), [295000, 245000, 225000, 225000, 225000], "Budget overlay records preserve raw NOM people counts");
eq(budget.basis.map((r) => r.populationThousands), [28012, 28364, 28700, 29036, 29372], "the overlay also records each forecast year's own population");
eq(budget.line.map((p) => p[1]), [1.0683, 0.8746, 0.7933, 0.784, 0.7749], "Budget plotted rates derive from the five different year-ago populations");
ok(leading.dash && budget.dash && leading.derived && budget.derived, "both outlooks are distinguished dashed, explicitly derived lanes");
ok(overlaid.outlookStops.includes(leading.line.at(-1)[0]), "the leading point is declared for inclusion between the longer lanes' existing tooltip stops");
ok(leading.fcLabel.includes("leading indicator") && budget.fcLabel.includes("Budget forecast"), "tooltip labels distinguish ABS modelling from a Treasury Budget forecast");
ok(overlaid.note.includes("early ABS modelling") && overlaid.note.includes("Budget forecasts, not targets") && overlaid.note.includes("derived, not published as a rate"), "the default source note explains both outlooks and their derived basis");
assert.throws(() => nomOutlookLanes(population, plain.lanes[2], { ...made, treasury: { ...treasury, population: treasury.population.slice(1) } }), /no matching population/);
n++;

/* Existing forecast lanes retain their generic label; the override is per lane, not engine-wide. */
const economyTemplate = fs.readFileSync(".build/dawn/template-economy.html", "utf8");
ok(economyTemplate.includes("L.fcLabel||'forecast'"), "other forecast tooltips keep their existing generic forecast wording");
ok(!economyTemplate.includes("L.fcLabel||'leading indicator'"), "ABS wording does not relabel every forecast in the engine");

console.log(`NOM_OUTLOOK_OK ${n} checks`);
