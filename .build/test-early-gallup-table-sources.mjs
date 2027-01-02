import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { GALLUP_EVIDENCE, GALLUP_DOWNLOAD_DIR, GALLUP_DOWNLOAD_IDS, earlyGallupTableSource } from "./early-gallup-table-sources.mjs";
import { verifyEarlyGallupEvidence } from "./imports/verify-early-gallup-evidence.mjs";

const verified = verifyEarlyGallupEvidence(GALLUP_EVIDENCE, { digest: true, evidencePrefix: `${GALLUP_DOWNLOAD_DIR}/` });
assert.equal(verified.waves, 47);
assert.equal(verified.sources, Object.keys(GALLUP_EVIDENCE.sources).length);
assert.equal(new Set(GALLUP_EVIDENCE.waves.map((w) => w.id)).size, 47);
for (const w of GALLUP_EVIDENCE.waves) assert(!/conflict/.test(w.relation), `${w.id}: no row is left with an unsettled conflict`);
assert.equal(GALLUP_DOWNLOAD_IDS.length, 55);
assert.deepEqual(GALLUP_EVIDENCE.waves.filter((w) => ["1946-02-15", "1946-03-31", "1946-05-15", "1946-06-15", "1954-09-15", "1955-04-15"].includes(w.date)).map((w) => [w.date, w.source, GALLUP_EVIDENCE.sources[w.source].published]), [
  ["1946-02-15", "26174586", "1946-03-09"],
  ["1946-03-31", "26182088", "1946-04-19"],
  ["1946-05-15", "26189404", "1946-06-01"],
  ["1946-06-15", "231573822", "1946-07-03"],
  ["1954-09-15", "248334390", "1954-09-30"],
  ["1955-04-15", "266320831", "1955-05-07"],
], "corrected waves cite their contemporary reports rather than later retrospective tables");
assert.deepEqual(GALLUP_EVIDENCE.waves.filter((w) => w.sample != null).map((w) => [w.id, w.sample, !!w.sampleApprox]), [
  ["1946-06-15Morgan", 2000, true], ["1946-07-15Morgan", 2000, false], ["1946-09-21Morgan", 2000, true],
  ["1948-05-15Morgan", 2000, false], ["1949-03-15Morgan", 1700, false], ["1949-07-15Morgan", 1800, false],
  ["1949-12-04Morgan", 1900, false], ["1950-02-15Morgan", 1600, false], ["1950-11-15Morgan", 1550, false],
  ["1951-04-22Morgan", 1700, false], ["1951-08-15Morgan", 1600, false], ["1952-05-15Morgan", 1800, false],
  ["1952-10-15Morgan", 1700, false], ["1953-02-15Morgan", 1600, false], ["1953-06-15Morgan", 1700, false],
  ["1954-02-15Morgan", 1900, false], ["1954-05-01Morgan", 2000, false], ["1954-05-23Morgan", 2000, true], ["1955-08-15Morgan", 2000, false],
], "only directly quoted, correctly qualified samples join their own waves");
for (const w of GALLUP_EVIDENCE.waves) {
  const enriched = earlyGallupTableSource(w.cycle, w.firm, w.date);
  assert.equal(enriched.sample, w.sample, `${w.id}: verified sample reaches the cycle join`);
  assert.equal(!!enriched.sampleApprox, !!w.sampleApprox, `${w.id}: approximate wording is preserved`);
}
const badSample = structuredClone(GALLUP_EVIDENCE);
badSample.waves.find((w) => w.sample != null).sampleEvidence.quote = "a sample quotation which is not in the saved article";
assert.throws(() => verifyEarlyGallupEvidence(badSample), /verbatim sample quotation/, "a sample cannot pass without its verbatim quotation");
assert.deepEqual(GALLUP_EVIDENCE.waves.filter((w) => w.dateStart || w.dateApprox === "end-of-month").map((w) => [w.dateStart ?? null, w.date, w.dateEnd ?? null, w.dateApprox ?? null]), [
  [null, "1946-03-31", "1946-03-31", "end-of-month"],
  [null, "1946-07-15", "1946-07-31", "end-of-month"],
  ["1946-09-21", "1946-09-21", "1946-09-22", null],
  [null, "1949-03-15", "1949-03-31", "end-of-month"],
  [null, "1949-07-15", "1949-07-31", "end-of-month"],
  ["1949-12-02", "1949-12-04", null, null],
  ["1951-04-21", "1951-04-22", null, null],
  ["1954-05-22", "1954-05-23", null, null],
  [null, "1955-05-15", "1955-05-31", "end-of-month"],
], "source-supported fieldwork starts, weekends and month-ends");
for (const w of GALLUP_EVIDENCE.waves) {
  const output = earlyGallupTableSource(w.cycle, w.firm, w.date);
  for (const key of ["dateStart", "dateEnd", "fieldDays", "dateApprox"]) assert.deepEqual(output[key], w[key], `${w.id}: ${key} reaches the cycle join`);
}
const badFieldwork = structuredClone(GALLUP_EVIDENCE);
badFieldwork.waves.find((w) => w.id === "1951-04-22Morgan").dateStart = "1951-04-20";
assert.throws(() => verifyEarlyGallupEvidence(badFieldwork), /preceding Saturday/, "a wrong ordinary weekend start cannot pass");
badFieldwork.waves.find((w) => w.id === "1951-04-22Morgan").fieldworkEvidence.quote = "last weekend, but with wording that is not in the retained article";
assert.throws(() => verifyEarlyGallupEvidence(badFieldwork), /verbatim fieldwork quotation/, "an unquoted relative weekend cannot pass");
const badAbsoluteStart = JSON.parse(fs.readFileSync("data/early-gallup-waves.json", "utf8"));
badAbsoluteStart.waves.find((w) => w.id === "1943-08-14Morgan").dateStart = "1943-08-01";
assert.throws(() => verifyEarlyGallupEvidence(badAbsoluteStart), /start names August/, "an absolute printed start cannot drift from its quoted day");
const badMonthEnd = structuredClone(GALLUP_EVIDENCE);
badMonthEnd.waves.find((w) => w.id === "1946-07-15Morgan").dateEnd = "1946-07-15";
assert.throws(() => verifyEarlyGallupEvidence(badMonthEnd), /month's actual last day/, "end-of-month cannot be promoted from the mid-month discovery key");
const badWeekend = structuredClone(GALLUP_EVIDENCE);
badWeekend.waves.find((w) => w.id === "1946-09-21Morgan").fieldDays = ["1946-09-21"];
assert.throws(() => verifyEarlyGallupEvidence(badWeekend), /day's end matches its fieldwork end/, "a one-day list cannot masquerade as the full weekend");

const polls = JSON.parse(fs.readFileSync("data/polls.json", "utf8"));
for (const w of GALLUP_EVIDENCE.waves) {
  const canonical = (polls.cyclePolls[w.cycle] || []).find((p) => p.firm === w.firm && p.date === w.date);
  assert(canonical, `${w.id}: closing-cycle key matches the canonical store`);
  for (const key of ["alp", "lnp", "oth"]) assert.equal(canonical[key], w[key], `${w.id}: evidence enrichment leaves ${key} unchanged`);
  const enriched = earlyGallupTableSource(w.cycle, w.firm, w.date);
  assert.equal(enriched.published, GALLUP_EVIDENCE.sources[w.source].published);
  const copy = /^https:\/\/auspoltracker\.com\/poll-articles\/[^/]+\.pdf$/;
  assert.ok(enriched.sources.filter((s) => copy.test(s.url)).length <= 1, `${w.id}: one copy of ours`);
  assert.deepEqual(enriched.sources.map((s) => s.url).filter((u) => !copy.test(u)), [GALLUP_EVIDENCE.sources[w.source].articleUrl,
    ...(w.graph ? [`https://auspoltracker.com/poll-articles/APOP-Gallup-${w.graph}-graph.png`] : []), ...(w.also || []).map((id) => `https://trove.nla.gov.au/newspaper/article/${id}`)]);
  if (w.graph) assert.equal(fs.readFileSync(`${GALLUP_DOWNLOAD_DIR}/APOP-Gallup-${w.graph}-graph.png`).subarray(1, 4).toString(), "PNG", `${w.id}: the graph its figures are printed on is on file`);
  assert(enriched.sourceNote.includes(`Evidence: ${GALLUP_EVIDENCE.sources[w.source].title}`));
  if (w.note) assert(enriched.sourceNote.startsWith(w.note), `${w.id}: source qualification reaches the rendered note`);
}
/* The doubtful rows as settled against the printed reports on 24 December 2026: the figures and dates Gallup printed,
   and each survey once. The mirror had 1948's others at 4, May 1954 at 48/51/1, one survey as both March and April 1946
   and one as both October and November 1947; January 1954 was February's survey, and February 1955 held December's figures. */
const filed = (cycle, from, to) => polls.cyclePolls[cycle].filter((p) => p.firm === "Morgan" && p.date >= from && p.date <= to).map((p) => [p.date, p.alp, p.lnp, p.oth, p.tpp_alp].join(" "));
assert.deepEqual(filed("1946", "1946-02-16", "1946-05-14"), ["1946-03-31 53 43 4 54.7"], "one survey at the end of March 1946, not a March and an April one");
assert.deepEqual(filed("1949", "1947-07-16", "1947-12-14"), ["1947-11-15 46 50 4 48.6"], "one survey between July and December 1947");
assert.deepEqual(filed("1949", "1948-05-01", "1948-05-31"), ["1948-05-15 47 51 2 48.3"], "May 1948: others 2, so the shares total 100");
assert.deepEqual(filed("1954", "1954-01-01", "1954-05-29"), ["1954-02-15 52 47 1 52.8", "1954-03-15 49 49 2 50.6", "1954-05-01 50 49 1 50.8", "1954-05-23 51 48 1 51.8"], "1954: no January poll, May's allocation by recalled vote, and the forecast Gallup made for polling day");
assert.deepEqual(filed("1955", "1954-12-01", "1955-10-31"), ["1954-12-15 46 53 1 46.2", "1955-02-15 44 56 0 44", "1955-04-15 48 52 0 48", "1955-05-15 43 56 1 43.2", "1955-07-15 42 57 1 42.2", "1955-08-15 47 52 1 47.2", "1955-10-15 46 53 1 46.2"], "December 1954 to October 1955 are the points on Gallup's own graph of 9 November 1955");
assert(earlyGallupTableSource("1951", "Morgan", "1950-08-15").sourceNote.startsWith("Asked as if an election were called"), "August 1950 says what it asked");
/* added on Josh's word, 25 December 2026: Gallup's February 1951 finding, read like July 1955's from a leadership question */
assert.deepEqual(filed("1951", "1950-12-01", "1951-04-27"), ["1950-12-15 47 52 1 47.8", "1951-02-15 48 51 1 48.8", "1951-03-15 44 49 1 47.7", "1951-04-22 47 52 1 47.8"], "February 1951 stands beside December's and March's surveys");
assert(earlyGallupTableSource("1951", "Morgan", "1951-02-15").sourceNote.startsWith("Not a direct voting question."), "February 1951 says it is read from a leadership question");
const proxy = GALLUP_EVIDENCE.waves.find((w) => w.id === "1955-07-15Morgan");
assert(proxy.note.startsWith("Not a direct voting question."), "July 1955 says it is read from a leadership question");
assert.equal(Math.round(proxy.raw.lnp / (proxy.raw.alp + proxy.raw.lnp) * 99), proxy.lnp);
assert.equal(Math.round(proxy.raw.alp / (proxy.raw.alp + proxy.raw.lnp) * 99), proxy.alp);

const cycleSource = JSON.parse(fs.readFileSync(".build/newtracker/assets/cycle-source.json", "utf8"));
const html = fs.readFileSync(".build/dawn/template-polls.html", "utf8");
const mapper = html.slice(html.indexOf("const WAVE_META="), html.indexOf("const archiveRows="));
const rows = vm.runInNewContext(`const PK=['alp','lnp','onp','grn','oth'],MONF=['January','February','March','April','May','June','July','August','September','October','November','December'],cycleSourceYear=id=>id,FINALS=new Set(),fday=iso=>Number(iso.slice(8,10))+' '+['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][Number(iso.slice(5,7))-1];${mapper};mapHistory(${JSON.stringify(cycleSource)},'all')`);
const gallupRows = rows.filter((p) => p.d >= "1943-01-01" && p.d <= "1955-12-31");
assert.equal(gallupRows.length, 62);
for (const row of gallupRows) {
  assert((row.links || []).some((l) => /^https:\/\/trove\.nla\.gov\.au\/newspaper\/article\/\d+$/.test(l.href)), `${row.k}: original Trove article link`);
  assert(!(row.links || []).some((l) => /auspoltracker\.com\/(?:data|downloads)\//.test(l.href)), `${row.k}: no link to a scan the site doesn't publish`);
}
assert.deepEqual(Array.from(gallupRows.filter((r) => r.h === "Morgan" && r.d === "1946-09-21"), (r) => [r.n, !!r.sampleApprox]), [[2000, true]], "the final's nearly-2,000 statement survives as an approximate sample");
assert.deepEqual(Array.from(gallupRows.filter((r) => r.h === "Morgan" && r.d === "1949-12-04"), (r) => [r.n, !!r.sampleApprox]), [[1900, false]], "the Sun's exact 1,900 sample reaches the table model");
assert.deepEqual(Array.from(gallupRows.filter((r) => r.h === "Morgan" && r.d === "1954-05-23"), (r) => [r.n, !!r.sampleApprox]), [[2000, true]], "another approximate sample keeps its qualifier");
for (const [date, label] of [
  ["1946-03-31", "End of March"], ["1946-07-15", "End of July"],
  ["1946-09-07", "7–8 Sep"], ["1946-09-21", "21–22 Sep"],
  ["1949-03-15", "End of March"], ["1949-07-15", "End of July"], ["1955-05-15", "End of May"],
]) {
  const row = gallupRows.find((r) => r.h === "Morgan" && r.d === date);
  assert.equal(row.f, label, `${date}: the complete fieldwork interval survives formatting`);
}
console.log("PASS: all 62 Gallup rows, 1943–55, link to their original Trove articles; 47 evidence enrichments verified");
