import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SOURCES, SOURCE_BY_ID, readSource, sourceSupportedOn, isNavigationTimeout } from "./external-seat-model-readers.mjs";
import { assessModelFreshness, buildEnsembleMedian, loadDoc, mergeEnsembleMedian, mergeStore, modelDate, nextDoc, stat, sydneyDay, textOf, weekOf } from "./external-seat-model-lib.mjs";
import { readPoliwaveProjection } from "./poliwave-api.mjs";

const FIXTURES = ".build/external-seat-model-fixtures";
assert.equal(sydneyDay(new Date("2026-12-15T12:59:59Z")), "2026-12-15");
assert.equal(sydneyDay(new Date("2026-12-15T13:00:00Z")), "2026-12-16", "UTC 13:00 is midnight Sydney in daylight saving");
assert.equal(new Set(SOURCES.map((source) => source.id)).size, SOURCES.length, "source ids are unique");
assert.equal(SOURCES.length, 23, "the complete agreed roster is configured");
assert.equal(sourceSupportedOn(SOURCE_BY_ID.get("six-news"), "darwin"), true);
assert.equal(sourceSupportedOn(SOURCE_BY_ID.get("six-news"), "linux"), false, "6 News macOS OCR is manual-only in Linux CI");
assert.equal(isNavigationTimeout(new Error("Navigation timeout of 45000 ms exceeded")), true);
assert.equal(isNavigationTimeout(new Error("Poliwave: browser verification/page unavailable")), false, "bot blocks are not blind network retries");
assert.ok(SOURCES.filter((source) => source.id !== "six-news").every((source) => sourceSupportedOn(source, "linux")));
for (const source of SOURCES) {
  assert.ok(source.id && source.name && source.url && source.model && source.mode, `${source.id || "unknown"} metadata complete`);
  assert.ok(typeof source.read === "function", `${source.id} has a reader`);
}

const runner = (out) => {
  const stdout = execFileSync(process.execPath, [".build/external-seat-models.mjs", "--fixtures", FIXTURES, "--apply", "--out", out, "--now", "2026-12-16T02:00:00Z"], { encoding: "utf8", maxBuffer: 3e6 });
  const match = stdout.trim().match(/MODEL_STATUS (.+)$/);
  assert.ok(match, "machine-readable MODEL_STATUS");
  return JSON.parse(match[1]);
};

const dir = mkdtempSync(join(tmpdir(), "external-seat-model-tests-"));
const output = join(dir, "store.json");
const status = runner(output);
const hasNativeSix = sourceSupportedOn(SOURCE_BY_ID.get("six-news"), process.platform);
assert.deepEqual(status.failures.sort(), hasNativeSix ? ["six-news"] : [], "authorised Poliwave must not be treated as an expected failure");
assert.deepEqual(status.manualOnly, hasNativeSix ? [] : ["six-news"], "an unavailable macOS reader is never a capture or a fabricated result");
assert.equal(status.captured, 21);
assert.deepEqual(status.stale.map((row) => row.source), ["the-margin"]);
assert.deepEqual(status.freshnessUnknown, ["global-election-simulator", "election-forecast-net", "polls-down-under", "election-enjoyer", "civic-ballot"]);
assert.equal(SOURCE_BY_ID.get("76-to-win").readyText, "Weighted average of polls to", "76toWin waits for its polling model, not an empty baseline");
assert.equal(SOURCE_BY_ID.get("auspoll-au").readyText, "This model (held today)", "AusPoll.au waits for its comparison table after the connection check");
const doc = loadDoc(output);
assert.equal(doc.schemaVersion, 1);
assert.equal(doc.updatedAt, "2026-12-16T02:00:00.000Z");
assert.equal(doc.snapshots.length, 21);
assert.equal(doc.sources.length, 23);
assert.equal(doc.ensembleMedians.length, 1);
assert.equal(doc.ensembleMedians[0].collectedAt, status.ensembleMedian.collectedAt);
assert.deepEqual(doc.ensembleMedians[0].unknownFreshness, status.freshnessUnknown);
for (const snapshot of doc.snapshots) {
  assert.equal(snapshot.week, "2026-12-14");
  assert.ok(snapshot.statistics.length > 0, `${snapshot.source} has at least one statistic`);
  for (const measure of snapshot.statistics) {
    assert.ok(measure.parties.length > 0, `${snapshot.source}/${measure.type} has parties`);
    for (const party of measure.parties) assert.ok(party.canonical && Number.isFinite(party.seats) && party.seats >= 0);
    if (!measure.partial) assert.ok(Math.abs(measure.sum - measure.expectedTotal) <= 2, `${snapshot.source}: complete total must reconcile`);
  }
  if (snapshot.health !== undefined) throw new Error("health belongs on source, not on a snapshot");
}
assert.equal(doc.health.poliwave.failures, 0);
assert.equal(doc.health.poliwave.error, null);
if (hasNativeSix) assert.equal(doc.health["six-news"].failures, 1);
else assert.equal(doc.health["six-news"], undefined, "Linux never starts or damages the manual-only source");
assert.equal(doc.health["swing-is-on"].failures, 0);
assert.equal(doc.health["aef-regular"].error, null);
assert.ok(doc.snapshots.find((row) => row.source === "aef-regular").statistics[0].partial, "AEF interval semantics remain explicit");
assert.ok(doc.snapshots.find((row) => row.source === "polls-down-under").statistics.some((s) => s.type === "median"));
assert.ok(doc.snapshots.find((row) => row.source === "demosau-mrp").proof.committedMRP);

const marginSource = SOURCE_BY_ID.get("the-margin");
const marginReading = readSource(marginSource, readFileSync(join(FIXTURES, "the-margin.txt"), "utf8"), {});
assert.equal(marginReading.inputThrough, "2026-06-22");
assert.equal(modelDate(marginReading.publishedAt), "2026-12-16", "a current page update cannot replace the polling-input date");
assert.equal(doc.snapshots.some((row) => row.source === "the-margin"), false);
assert.equal(doc.health["the-margin"].lastSuccess, null, "a stale read is not a successful collection");
assert.equal(doc.health["the-margin"].error, null, "an upstream stale model is not a parser failure");
assert.equal(doc.health["the-margin"].failures, 0);
assert.deepEqual(doc.health["the-margin"].freshness, {
  status: "stale", basis: "inputThrough", asOf: "2026-06-22", ageDays: 177, maxAgeDays: 45, checkedAt: "2026-12-16",
});
const twoReading = readSource(SOURCE_BY_ID.get("two-seventy-one"), readFileSync(join(FIXTURES, "two-seventy-one.txt"), "utf8"), {});
assert.equal(twoReading.inputThrough, "14 Dec");
assert.ok(twoReading.publishedAt == null, "polling cutoff is not a publication timestamp");
assert.deepEqual(doc.health["two-seventy-one"].freshness, {
  status: "fresh", basis: "inputThrough", asOf: "2026-12-14", ageDays: 2, maxAgeDays: 45, checkedAt: "2026-12-16",
});
assert.equal(readSource(SOURCE_BY_ID.get("canberra-projector"), readFileSync(join(FIXTURES, "canberra-projector.txt"), "utf8"), {}).inputThrough, "2026-12-01");
assert.equal(readSource(SOURCE_BY_ID.get("parl-search"), readFileSync(join(FIXTURES, "parl-search.txt"), "utf8"), {}).inputThrough, "2026-12-15");
assert.equal(readSource(SOURCE_BY_ID.get("redbridge-accent-mrp"), readFileSync(join(FIXTURES, "redbridge-accent-mrp.txt"), "utf8"), {}).inputThrough, "3 December 2026");
const onMarginsSource = SOURCE_BY_ID.get("on-the-margins");
const onMarginsFixture = JSON.parse(readFileSync(join(FIXTURES, "on-the-margins.txt"), "utf8"));
const readOnMargins = (text = onMarginsFixture.text, stateTable = onMarginsFixture.stateTable) => readSource(onMarginsSource, text, { stateTable });
const onMarginsReading = readOnMargins();
assert.equal(onMarginsReading.publishedAt, "24 Dec");
assert.deepEqual(onMarginsReading.statistics.map((measure) => measure.type), ["average", "centralCount", "favoured"]);
assert.deepEqual(onMarginsReading.statistics[0].parties.map((party) => [party.canonical, party.seats]), [["ALP", 58.3], ["LNP", 43.2], ["ONP", 33.7], ["IND", 8.3], ["GRN", 4.9], ["OTH", 1.7]]);
assert.deepEqual(onMarginsReading.statistics[1].parties.map((party) => [party.canonical, party.seats]), [["ALP", 63], ["LNP", 42], ["ONP", 34], ["IND", 6], ["GRN", 3], ["OTH", 2]]);
assert.deepEqual(onMarginsReading.statistics[2].parties.map((party) => [party.canonical, party.seats]), [["ALP", 63], ["ONP", 34], ["LNP", 43], ["IND", 4], ["GRN", 4], ["OTH", 2]]);
assert.throws(() => readOnMargins(onMarginsFixture.text.replace("Labor 58.3 −35.7", "Labor −35.7")), /expected six average rows/);
assert.throws(() => readOnMargins(onMarginsFixture.text, ""), /expected eight state\/territory favourite rows/);
assert.throws(() => readOnMargins(onMarginsFixture.text, onMarginsFixture.stateTable.replace("Labor 20, Coalition 12", "Katter 20, Coalition 12")), /unrecognised NSW party structure/);
assert.throws(() => readOnMargins(onMarginsFixture.text, onMarginsFixture.stateTable.replace("Labor 20, Coalition 12", "Labor 19, Coalition 12")), /NSW favourites total 45, expected 46/);
const pollingForecastSource = SOURCE_BY_ID.get("polling-forecast");
const pollingForecastText = readFileSync(join(FIXTURES, "polling-forecast.txt"), "utf8");
const pollingForecastReading = readSource(pollingForecastSource, pollingForecastText, {});
assert.equal(pollingForecastReading.inputThrough, "16 December");
assert.deepEqual(pollingForecastReading.statistics[0].parties.map((party) => [party.canonical, party.seats]), [["ONP", 60], ["ALP", 50], ["LNP", 22], ["IND", 10], ["GRN", 7], ["CA", 1]]);
const legacyPollingForecast = readSource(pollingForecastSource, "In seats One Nation leads: our projection gives it 60, Labor 50, the Coalition 22, independents 10, the Greens 7 and Centre Alliance 1.", {});
assert.deepEqual(legacyPollingForecast.statistics[0].parties, pollingForecastReading.statistics[0].parties);
assert.throws(() => readSource(pollingForecastSource, pollingForecastText.replace("Labor 50, the Coalition", "Labor, the Coalition"), {}), /national projection sentence not found/);
assert.throws(() => readSource(pollingForecastSource, pollingForecastText.replace("and Centre Alliance 1.", "and Katter 1."), {}), /national projection sentence not found/);
const globalElectionSource = SOURCE_BY_ID.get("global-election-simulator");
const globalElectionText = readFileSync(join(FIXTURES, "global-election-simulator.txt"), "utf8");
const globalElectionReading = readSource(globalElectionSource, globalElectionText, {});
assert.deepEqual(globalElectionReading.statistics[0].parties.map((party) => [party.canonical, party.seats]), [["ALP", 56], ["ONP", 43], ["LNP", 37], ["GRN", 6], ["OTH", 8]]);
const legacyGlobalElection = readSource(globalElectionSource, "What this sim actually reaches on the December polling is Labor 59, One Nation 44, the Coalition 33, the Greens 6 and eight others.", {});
assert.deepEqual(legacyGlobalElection.statistics[0].parties.map((party) => [party.canonical, party.seats]), [["ALP", 59], ["ONP", 44], ["LNP", 33], ["GRN", 6], ["OTH", 8]]);
assert.throws(() => readSource(globalElectionSource, globalElectionText.replaceAll("Labor 56 seats", "Labor seats"), {}), /seat sentence not found/);
assert.throws(() => readSource(globalElectionSource, globalElectionText.replaceAll("other candidates eight", "Katter candidates eight"), {}), /seat sentence not found/);
assert.equal(doc.snapshots.find((row) => row.source === "stephen-oates").inputThrough, "2026-12-14");
assert.equal(doc.health["demosau-mrp"].freshness.maxAgeDays, 120);
assert.equal(doc.health["redbridge-accent-mrp"].freshness.status, "fresh");
assert.equal(doc.health["civic-ballot"].freshness.status, "unknown");
assert.equal(modelDate("2026-02-31"), null, "an invalid source date never looks fresh");
assert.equal(modelDate("14 Dec", new Date("2027-01-03T00:00:00.000Z")), "2026-12-14");
assert.equal(modelDate("16 December 2026"), "2026-12-16");
const freshnessNow = new Date("2026-12-16T02:00:00.000Z");
assert.equal(assessModelFreshness({ inputThrough: "2026-11-01" }, {}, freshnessNow).status, "fresh", "the age boundary is inclusive");
assert.equal(assessModelFreshness({ inputThrough: "2026-10-31" }, {}, freshnessNow).status, "stale");
assert.equal(assessModelFreshness({ inputThrough: "2026-11-01" }, { maxAgeDays: 120 }, freshnessNow).status, "fresh");
assert.equal(assessModelFreshness({ inputThrough: "2026-11-01" }, { maxAgeDays: 44 }, freshnessNow).status, "stale");
assert.equal(assessModelFreshness({}, {}, freshnessNow).status, "unknown");
const publicationFallback = assessModelFreshness({ inputThrough: "not a date", publishedAt: "2026-12-14" }, {}, freshnessNow);
assert.equal(publicationFallback.status, "fresh");
assert.equal(publicationFallback.basis, "publishedAt");
const marginHistory = mergeStore(nextDoc({ sources: [] }, {}), {
  source: marginSource,
  results: [marginReading],
  collectedAt: "2026-06-25T02:00:00.000Z",
  now: new Date("2026-06-25T02:00:00.000Z"),
});
assert.equal(marginHistory.snapshots.length, 1);
const staleMerge = mergeStore(marginHistory, {
  source: marginSource,
  results: [marginReading],
  collectedAt: "2026-12-16T02:00:00.000Z",
  now: freshnessNow,
});
assert.deepEqual(staleMerge.snapshots, marginHistory.snapshots, "a stale read preserves earlier waves without adding another");
assert.equal(staleMerge.health["the-margin"].lastSuccess, "2026-06-25T02:00:00.000Z");
assert.equal(staleMerge.health["the-margin"].error, null);

const fixtureMedian = doc.ensembleMedians[0];
assert.equal(fixtureMedian.parties.ALP.seats, 65);
assert.equal(fixtureMedian.parties.ALP.n, 20);
assert.equal(fixtureMedian.parties.LNP.seats, 47.5);
assert.equal(fixtureMedian.parties.LNP.n, 20);
assert.equal(fixtureMedian.parties.ONP.seats, 28);
assert.equal(fixtureMedian.parties.ONP.n, 17);
for (const value of Object.values(fixtureMedian.parties)) {
  assert.equal(value.models.length, value.n);
  assert.ok(value.models.every((model) => model.source !== "the-margin"), "stale models cannot contribute");
  assert.ok(value.models.every((model) => model.source !== "redbridge-accent-mrp"), "favoured-only counts never join the central median");
  assert.ok(value.models.every((model) => model.source && model.model && model.statistic));
}
assert.ok(fixtureMedian.parties.ONP.models.some((model) => model.source === "poliwave"));
assert.ok(fixtureMedian.parties.ONP.models.every((model) => !["two-seventy-one", "stephen-oates", "civic-ballot"].includes(model.source)), "a combined crossbench is not a One Nation count");

const ensembleCase = (source, alp, lnp = 50, on = null, extra = {}) => {
  const rows = [{ label: "Labor", seats: alp }, { label: "Coalition", seats: lnp }];
  if (on !== null) rows.push({ label: "One Nation", seats: on });
  return { source, model: "test", freshness: { status: "fresh" }, statistics: [stat("projection", rows, { total: null })], ...extra };
};
const syntheticMedian = buildEnsembleMedian([
  ensembleCase("fresh-a", 10, 20, 1),
  ensembleCase("unknown", 20, 25, null, { freshness: { status: "unknown" } }),
  ensembleCase("fresh-b", 80, 60, 3),
  ensembleCase("stale", 99, 99, 99, { freshness: { status: "stale" } }),
  ensembleCase("failed", 100, 100, 100, { error: "not collected" }),
  ensembleCase("favoured", 99, 99, 99, { statistics: [stat("favoured", [{ label: "Labor", seats: 99 }], { total: null })] }),
], freshnessNow);
assert.equal(syntheticMedian.parties.ALP.seats, 20, "median works with an odd member count");
assert.equal(syntheticMedian.parties.ALP.n, 3);
assert.equal(syntheticMedian.parties.LNP.seats, 25);
assert.equal(syntheticMedian.parties.ONP.seats, 2, "even-member medians average the two middle observations");
assert.equal(syntheticMedian.parties.ONP.n, 2, "missing parties do not become zeros");
assert.deepEqual(syntheticMedian.unknownFreshness, ["unknown"]);
const noMembers = buildEnsembleMedian([], freshnessNow);
assert.equal(noMembers.parties.ALP.seats, null);
assert.equal(noMembers.parties.ALP.n, 0);
assert.deepEqual(noMembers.parties.ALP.models, []);
assert.equal(buildEnsembleMedian([...Array.from({ length: 4 }, () => ensembleCase("only", 10, 20, 10))], freshnessNow).parties.ALP.seats, 10);

const firstMedianBatch = buildEnsembleMedian([], freshnessNow);
const secondMedianBatch = buildEnsembleMedian([], new Date("2026-12-16T04:00:00.000Z"));
const twoRuns = mergeEnsembleMedian(mergeEnsembleMedian(doc, firstMedianBatch), secondMedianBatch);
assert.equal(twoRuns.ensembleMedians.length, 2, "separate collection instances on one Sydney day are retained");
assert.equal(mergeEnsembleMedian(twoRuns, secondMedianBatch).ensembleMedians.length, 2, "an exact-timestamp rerun replaces only its own record");

const repeated = loadDoc(output);
assert.equal(runner(output).captured, 21);
assert.equal(loadDoc(output).snapshots.length, repeated.snapshots.length, "rerunning the same week adds no duplicate rows");
const seatsAfterFailure = doc.snapshots.length;
const failed = mergeStore(doc, {
  source: SOURCE_BY_ID.get("poliwave"),
  results: [{ error: "blocked again" }],
  collectedAt: "2026-12-16T03:00:00.000Z",
  now: new Date("2026-12-16T03:00:00Z"),
});
assert.equal(failed.snapshots.length, seatsAfterFailure, "failed source cannot displace earlier figures");
assert.equal(failed.health.poliwave.failures, (doc.health.poliwave.failures || 0) + 1);
assert.equal(failed.health.poliwave.lastSuccess, doc.health.poliwave.lastSuccess);

const later = mergeStore(doc, {
  source: SOURCE_BY_ID.get("swing-is-on"),
  results: [readSource(SOURCE_BY_ID.get("swing-is-on"), readFileSync(join(FIXTURES, "swing-is-on.txt"), "utf8"), {})],
  collectedAt: "2026-12-21T02:00:00.000Z",
  now: new Date("2026-12-21T02:00:00Z"),
});
assert.equal(weekOf(new Date("2026-12-21T02:00:00.000Z")), "2026-12-21");
assert.equal(later.snapshots.length, seatsAfterFailure + 1, "a new collection week adds a new snapshot");
assert.deepEqual(later.ensembleMedians, doc.ensembleMedians, "per-source merges preserve median history");

assert.throws(() => stat("example", [{ label: "Made-up party", seats: 1 }]), /unmapped party/);
assert.throws(() => stat("sum", [{ label: "Labor", seats: 104 }, { label: "Coalition", seats: 50 }]), /expected 150/);
assert.equal(stat("rounded", [{ label: "Labor", seats: 60 }, { label: "One Nation", seats: 40 }, { label: "Others", seats: 49 }]).partial, false);
assert.throws(() => stat("ordered", [{ label: "Labor", seats: 50, range: [7, 3] }, { label: "Coalition", seats: 100 }]), /inverted range/);
assert.equal(textOf("<div><span>Labor</span><span>67</span></div><script>const zero = 0;</script>").includes("Zero"), false);
assert.match(textOf("<table><tr><th>Party</th></tr><tr><td>Labor</td></tr></table>"), /Party.*Labor/);

const aus = readSource(SOURCE_BY_ID.get("australian-polls"), readFileSync(join(FIXTURES, "australian-polls.txt"), "utf8"), {});
const coalition = aus.statistics[0].parties.find((party) => party.canonical === "LNP");
assert.equal(coalition.seats, 49);
assert.deepEqual(coalition.components.map((c) => [c.label, Number(c.seats)]), [["Liberal / LNP", 41], ["Nationals", 8]]);
assert.equal(coalition.components.reduce((sum, c) => sum + Number(c.seats), 0), coalition.seats);

const apiFixture = JSON.parse(readFileSync(join(FIXTURES, "poliwave.txt"), "utf8"));
const poliwaveProjection = readPoliwaveProjection(apiFixture);
const poliwaveHeadline = poliwaveProjection.statistics[0];
const poliwaveMean = poliwaveProjection.statistics[1];
assert.equal(poliwaveProjection.publishedAt, "2026-12-15T13:00:00.000Z");
assert.equal(poliwaveProjection.proof.attribution, "Projection and simulations by Poliwave");
assert.equal(poliwaveProjection.proof.modelBuild, "2028fed-v1.4");
assert.equal(poliwaveProjection.proof.method, "licensed-api");
assert.deepEqual(poliwaveHeadline.parties.find((p) => p.canonical === "ALP"), { label: "Labor", canonical: "ALP", seats: 67, range: [51, 77], votePct: 26, change: -33 });
assert.deepEqual(poliwaveHeadline.parties.find((p) => p.canonical === "ONP").range, [18, 40]);
assert.equal(poliwaveHeadline.parties.find((p) => p.canonical === "OTH").range, undefined);
assert.equal(poliwaveHeadline.sum, 150);
assert.equal(poliwaveMean.type, "simulationMean");
assert.equal(poliwaveMean.parties.find((p) => p.canonical === "ALP").seats, 66.5);
assert.equal(poliwaveMean.sum, 150);
const poliwaveMedian = buildEnsembleMedian([{ ...poliwaveProjection, source: "poliwave", model: "current", freshness: { status: "fresh" } }], freshnessNow);
assert.equal(poliwaveMedian.parties.LNP.seats, 44, "Poliwave coalition components are combined for its comparison");
assert.equal(poliwaveMedian.parties.LNP.n, 1);
assert.equal(poliwaveProjection.summary.simulations, 40000);
assert.equal(poliwaveProjection.summary.hasMajority, false);
assert.equal(poliwaveProjection.summary.shortOfMajority, 9);
assert.equal(poliwaveProjection.summary.anyMajorityPct, 62.25);

const noModelBuildFixture = structuredClone(apiFixture);
delete noModelBuildFixture.projection.version.modelBuild;
const noModelBuildProjection = readPoliwaveProjection(noModelBuildFixture);
assert.equal(noModelBuildProjection.publishedAt, apiFixture.projection.version.builtAt);
assert.equal(noModelBuildProjection.statistics[0].sum, 150);
assert.equal(Object.hasOwn(noModelBuildProjection.proof, "modelBuild"), false);
const emptyModelBuildFixture = structuredClone(apiFixture);
emptyModelBuildFixture.projection.version.modelBuild = "";
assert.throws(() => readPoliwaveProjection(emptyModelBuildFixture), /version\.modelBuild missing/);
const missingVersionNumberFixture = structuredClone(apiFixture);
delete missingVersionNumberFixture.projection.version.version;
assert.throws(() => readPoliwaveProjection(missingVersionNumberFixture), /version\.version missing/);

const rootLevelFixture = structuredClone(apiFixture);
rootLevelFixture.page = rootLevelFixture.projection.page;
rootLevelFixture.attribution = rootLevelFixture.projection.attribution;
delete rootLevelFixture.projection.page;
delete rootLevelFixture.projection.attribution;
const rootLevelProjection = readPoliwaveProjection(rootLevelFixture);
assert.equal(rootLevelProjection.url, rootLevelFixture.page);
assert.equal(rootLevelProjection.proof.attribution, rootLevelFixture.attribution);

const codeOnlyFixture = structuredClone(apiFixture);
delete codeOnlyFixture.projection.parties[2].name;
delete codeOnlyFixture.projection.parties[3].name;
const codeOnlyProjection = readPoliwaveProjection(codeOnlyFixture);
assert.equal(codeOnlyProjection.statistics[0].parties[2].label, "ONP");
assert.equal(codeOnlyProjection.statistics[0].parties[2].seats, 31);
assert.equal(codeOnlyProjection.statistics[1].parties[3].seats, 4.5);

const coalitionComponentsFixture = structuredClone(apiFixture);
coalitionComponentsFixture.projection.parties.splice(1, 1,
  { code: "LP", seats: 37, change: 9, votePct: 20, seatsMean: 37.5, seatsLow: 28, seatsHigh: 47 },
  { code: "NP", seats: 7, change: 2, votePct: 3, seatsMean: 6, seatsLow: 2, seatsHigh: 7 },
);
const coalitionProjection = readPoliwaveProjection(coalitionComponentsFixture);
assert.deepEqual(
  coalitionProjection.statistics[0].parties.slice(1, 3).map((p) => [p.label, p.canonical, p.seats, p.change]),
  [["LP", "LIB", 37, 9], ["NP", "NAT", 7, 2]],
);
assert.equal(coalitionProjection.statistics[0].parties[1].votePct, 20);
assert.equal(coalitionProjection.statistics[1].parties[2].votePct, 3);

const tealFixture = structuredClone(apiFixture);
tealFixture.projection.parties.at(-1).seats -= 1;
tealFixture.projection.parties.at(-1).seatsMean -= 0.5;
tealFixture.projection.parties.push({ code: "I-TEAL", seats: 1, change: 1, votePct: 2, seatsMean: 0.5, seatsLow: 1, seatsHigh: 1 });
const tealProjection = readPoliwaveProjection(tealFixture);
const tealRow = tealProjection.statistics[0].parties.find((p) => p.canonical === "IND");
assert.equal(tealRow.label, "I-TEAL");
assert.equal(tealRow.canonical, "IND");
assert.equal(tealRow.seats, 1);
assert.deepEqual(tealRow.range, [1, 1]);

const clpFixture = structuredClone(apiFixture);
clpFixture.projection.parties.at(-1).seats -= 1;
clpFixture.projection.parties.at(-1).seatsMean -= 0.5;
clpFixture.projection.parties.push({ code: "CLP", seats: 1, change: 0, votePct: 1, seatsMean: 0.5, seatsLow: 0, seatsHigh: 1 });
const clpProjection = readPoliwaveProjection(clpFixture);
const clpRow = clpProjection.statistics[0].parties.find((p) => p.canonical === "L/NP");
assert.equal(clpRow.label, "CLP");
assert.equal(clpRow.seats, 1);

const conservativeIndependentFixture = structuredClone(apiFixture);
conservativeIndependentFixture.projection.parties.at(-1).seats -= 1;
conservativeIndependentFixture.projection.parties.at(-1).seatsMean -= 0.5;
conservativeIndependentFixture.projection.parties.push({ code: "I-CON", seats: 1, change: 0, votePct: 2, seatsMean: 0.5, seatsLow: 1, seatsHigh: 1 });
const conservativeIndependentProjection = readPoliwaveProjection(conservativeIndependentFixture);
const conservativeIndependentRow = conservativeIndependentProjection.statistics[0].parties.find((p) => p.label === "I-CON");
assert.equal(conservativeIndependentRow.canonical, "IND");
assert.equal(conservativeIndependentRow.seats, 1);

const progressiveIndependentFixture = structuredClone(apiFixture);
progressiveIndependentFixture.projection.parties.at(-1).seats -= 1;
progressiveIndependentFixture.projection.parties.at(-1).seatsMean -= 0.5;
progressiveIndependentFixture.projection.parties.push({ code: "I-PROG", seats: 1, change: 0, votePct: 1, seatsMean: 0.5, seatsLow: 0, seatsHigh: 1 });
const progressiveIndependentProjection = readPoliwaveProjection(progressiveIndependentFixture);
const progressiveIndependentRow = progressiveIndependentProjection.statistics[0].parties.find((p) => p.label === "I-PROG");
assert.equal(progressiveIndependentRow.canonical, "IND");
assert.equal(progressiveIndependentRow.seats, 1);

const incompleteRange = structuredClone(apiFixture);
incompleteRange.projection.parties[0].seatsLow = null;
assert.throws(() => readPoliwaveProjection(incompleteRange), /incomplete range/);
const invertedRange = structuredClone(apiFixture);
invertedRange.projection.parties[0].seatsLow = 80;
assert.throws(() => readPoliwaveProjection(invertedRange), /inverted range/);
const invalidSeat = structuredClone(apiFixture);
invalidSeat.projection.parties[0].seats = "not a number";
assert.throws(() => readPoliwaveProjection(invalidSeat), /invalid Labor.seats/);
const invalidDate = structuredClone(apiFixture);
invalidDate.projection.version.builtAt = "not a date";
assert.throws(() => readPoliwaveProjection(invalidDate), /builtAt/);
const missingAttribution = structuredClone(apiFixture);
delete missingAttribution.projection.attribution;
assert.throws(() => readPoliwaveProjection(missingAttribution), /attribution required/);
const incorrectTotal = structuredClone(apiFixture);
incorrectTotal.projection.parties[0].seats += 10;
assert.throws(() => readPoliwaveProjection(incorrectTotal), /expected 150/);

const partyY = [0.149, 0.200, 0.251, 0.303, 0.355, 0.405, 0.456];
const labels = ["LABOR", "LIBERAL/NATIONAL", "GREENS", "CENTRE ALLIANCE", "KATTER'S AUSTRALIAN", "ONE NATION", "INDEPENDENTS/OTHERS"];
const values = [61, 44, 4, 1, 1, 31, 8];
const limits = [[51, 77], [26, 56], [4, 6], [1, 1], [1, 1], [18, 48], [4, 10]];
const ocrRows = labels.flatMap((label, i) => [
  { x: 0.075, y: partyY[i], text: label },
  { x: 0.553, y: partyY[i], text: String(values[i]) },
  { x: 0.824, y: partyY[i], text: limits[i].join("-") },
]);
const six = SOURCE_BY_ID.get("six-news");
const sixResult = readSource(six, "", { ocrRows, originalUrl: "https://x.com/AusPoll6/status/2132717298284921245", publishedAt: "2026-12-15T06:00:02.000Z", periodLabel: "mid-December 2026", image: "https://pbs.twimg.com/media/test.jpg?name=orig", imageSha256: "a".repeat(64), ocrProof: ocrRows });
assert.equal(sixResult.statistics[0].sum, 150);
assert.equal(sixResult.statistics[0].parties.find((p) => p.canonical === "ONP").seats, 31);
assert.equal(sixResult.statistics[0].parties.find((p) => p.canonical === "XOTH").seats, 8);
assert.equal(sixResult.proof.imageSha256.length, 64);
assert.throws(() => readSource(six, "", { ocrRows: ocrRows.filter((r) => !(r.x > 0.5 && r.x < 0.6 && r.y === 0.251)) }), /GREENS/);

const missingOutput = nextDoc({ sources: [] }, {});
assert.doesNotThrow(() => mergeStore(missingOutput, { source: six, results: [{ error: "OCR dropped cell" }], collectedAt: "2026-12-16T02:00:00.000Z", now: new Date("2026-12-16T02:00:00Z") }));

const withManual = nextDoc({ sources: [] }, {
  "six-news": {
    lastSuccess: null,
    failures: 3,
    error: "OCR still missed GREENS",
    lastHandEntry: {
      method: "user-transcribed",
      post: "https://x.com/AusPoll6/status/2132717298284921245",
      modelPeriod: "mid-December 2026",
    },
  },
});
const preservedManual = mergeStore(withManual, { source: six, results: [{ error: "OCR still missed GREENS" }], collectedAt: "2026-12-16T16:35:03.652Z", now: new Date("2026-12-16T16:35:03.652Z") });
assert.equal(preservedManual.health["six-news"].lastHandEntry.method, "user-transcribed");
assert.equal(preservedManual.health["six-news"].lastHandEntry.post, "https://x.com/AusPoll6/status/2132717298284921245");
assert.equal(preservedManual.health["six-news"].lastSuccess, null);
assert.equal(preservedManual.health["six-news"].failures, 4);
assert.equal(preservedManual.snapshots.length, 0);

const firstDaily = mergeStore(nextDoc({ sources: [] }, {}), {
  source: SOURCE_BY_ID.get("swing-is-on"),
  results: [readSource(SOURCE_BY_ID.get("swing-is-on"), readFileSync(join(FIXTURES, "swing-is-on.txt"), "utf8"), {})],
  collectedAt: "2026-12-15T13:00:00.000Z",
  now: new Date("2026-12-15T13:00:00.000Z"),
});
assert.equal(firstDaily.snapshots.length, 1);
assert.equal(firstDaily.snapshots[0].day, "2026-12-16");
const sameDay = mergeStore(firstDaily, {
  source: SOURCE_BY_ID.get("swing-is-on"),
  results: [readSource(SOURCE_BY_ID.get("swing-is-on"), readFileSync(join(FIXTURES, "swing-is-on.txt"), "utf8"), {})],
  collectedAt: "2026-12-15T13:10:00.000Z",
  now: new Date("2026-12-15T13:10:00.000Z"),
});
assert.equal(sameDay.snapshots.length, 1, "a rerun on the same Sydney day replaces only that day's observation");
const nextDay = mergeStore(sameDay, {
  source: SOURCE_BY_ID.get("swing-is-on"),
  results: [readSource(SOURCE_BY_ID.get("swing-is-on"), readFileSync(join(FIXTURES, "swing-is-on.txt"), "utf8"), {})],
  collectedAt: "2026-12-16T13:00:00.000Z",
  now: new Date("2026-12-16T13:00:00.000Z"),
});
assert.equal(nextDay.snapshots.length, 2);
assert.deepEqual(nextDay.snapshots.map((s) => s.day), ["2026-12-16", "2026-12-17"]);
assert.ok(nextDay.snapshots.every((s) => s.week === "2026-12-14"));
await import("./test-external-seat-model-76.mjs");
console.log(`test-external-seat-models: ok (${SOURCES.length} sources; ${status.captured} live fixture captures; daily history, schema, manual-entry preservation and OCR guards)`);
