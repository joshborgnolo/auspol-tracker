import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { applyHistoricalPublicationDates, validPublicationDay } from "./historical-publication-dates.mjs";

const withoutPublishDates = (value) => JSON.parse(JSON.stringify(value, (key, data) => key === "published" || key === "sources" ? undefined : data));
const stable = (input, expected) => {
  const before = structuredClone(input), result = applyHistoricalPublicationDates(input);
  assert.deepEqual(withoutPublishDates(result.source), withoutPublishDates(before), "publication enrichment must not alter vote, fieldwork, sample or methodology fields");
  assert.equal(applyHistoricalPublicationDates(result.source).total, 0, "the publication pass must be idempotent");
  expected(result.source);
  return result;
};

stable({ 1971: { polls: [{ firm: "ANOP", date: "1971-03-07" }] } }, (src) => {
  const row = src[1971].polls[0];
  assert.equal(row.published, "1971-08-31");
  assert(row.sources.some((s) => s.url.includes("110671548")), "the actual dated article is linked, not an archive index");
});

stable({ 1971: { polls: [{ firm: "ANOP", date: "1971-03-07", published: "1971-08-31T23:30" }] } }, (src) => {
  assert.equal(src[1971].polls[0].published, "1971-08-31T23:30", "an existing timestamp is never overwritten");
});

stable({ 1975: {
  polls: [{ firm: "ANOP", date: "1977-12-02" }],
  approval: [
    { firm: "Morgan Gallup", date: "1977-11-27", pmNet: -4, oppNet: -14 },
    { firm: "Saulwick", date: "1977-11-27", pmNet: -8, oppNet: -14 },
  ],
} }, (src) => {
  assert.equal(src[1975].polls[0].published, undefined, "a paper quoting the National Times does not date the National Times");
  assert.equal(src[1975].approval[0].published, "1977-12-10");
  assert.equal(src[1975].approval[1].published, undefined, "The Bulletin's Morgan table never dates Saulwick's poll of the same day and net");
});

const secRelease = JSON.parse(fs.readFileSync("data/direction-publication-dates.json", "utf8")).rows.find((r) => r.firm === "SEC Newgate" && r.published === "2022-03-28");
assert(secRelease, "the SEC report's dated metadata must be present");

stable({ 1990: {
  approval: [
    { firm: "Morgan Gallup", date: "1990-02-11", pmNet: null, oppNet: -41, pmPpm: null, oppPpm: null, metric: "approval" },
    { firm: "Morgan Gallup", date: "1988-12-03", pmNet: 28, oppNet: -30, pmPpm: 69, oppPpm: 18, metric: "approval" },
  ],
  confidence: [
    { firm: "ANZ–Roy Morgan", measure: "consumer", ym: "2021-03", v: 110.9 },
    { firm: "NAB", measure: "business", ym: "2021-03", v: 15 },
  ],
  direction: [{ firm: secRelease.firm, start: secRelease.start, end: secRelease.end }],
} }, (src) => {
  assert.equal(src[1990].approval[0].published, "1990-02-24");
  assert.equal(src[1990].approval[1].published, "1988-12-14");
  assert.equal(src[1990].confidence[0].published, "2021-03-16");
  assert.equal(src[1990].confidence[1].published, undefined, "an ANZ release date cannot supply a NAB reading");
  assert.equal(src[1990].direction[0].published, "2022-03-28");
});

const dot = (source) => ["1977-09-25", null, "Saulwick", 2000, 0, 1.6, -1.7, null, null, 0.1, 46.2, 48.1, null, null, 5.7, { id: 1, source }];
const historicalDot = dot("https://www.newspapers.com/image/828695072/");
stable({ 1975: { demographics: { sets: {
  gender: { Men: { dots: [historicalDot] }, Women: { dots: [dot("https://www.newspapers.com/image/828695072/")] } },
  state: { NSW: { dots: [dot("https://www.newspapers.com/image/828695072/")] } },
} } } }, (src) => {
  for (const group of Object.values(src[1975].demographics.sets)) for (const series of Object.values(group)) assert.equal(series.dots[0][15].published, "1977-10-08");
});

const base = JSON.parse(fs.readFileSync(".build/newtracker/assets/cycle-source.json", "utf8"));
const template = fs.readFileSync(".build/dawn/template-polls.html", "utf8");
const mapper = template.slice(template.indexOf("const WAVE_META="), template.indexOf("const archiveRows="));
const mapped = vm.runInNewContext(`
  const PK=["alp","lnp","grn","onp","oth"],MONF=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"],fday=iso=>iso,cycleSourceYear=id=>id,FINALS=new Set();
  ${mapper}
  mapHistory(readInput,"all")
`, { readInput: base });
for (const row of mapped) assert.ok(!row.pub || validPublicationDay(row.pub) !== null || /^\d{4}-\d{2}$/.test(row.pub), `publication dates must retain sourced day or month precision: ${row.h} ${row.d} ${row.pub}`);
assert(mapped.some((r) => r.h === "AES" && r.pub === "2025-11"), "month-only AES publication stamps stay at their printed precision");
assert(mapped.length > 6000, "all historical facets are represented");
assert(mapped.some((r) => r.ap && r.pub === "1990-02-24"));
assert(mapped.some((r) => r.p && r.d === "1972-04-08" && r.pub === "1972-05-07"), "a poll's publication day is its first report's");
assert(!mapped.some((r) => r.p && r.d === "1971-03-07" && r.pub), "an article six months on that quotes a poll does not date it");
assert(mapped.some((r) => r.dir && r.h === "SEC Newgate" && r.pub === "2022-03-28"));
assert(mapped.some((r) => r.conf && r.h === "ANZ–Roy Morgan" && r.pub === "2021-03-16"));
assert(!mapped.some((r) => r.conf && r.h === "NAB" && r.pub === "2021-03-16"));
console.log("PASS: publication dates – only sourced reports, exact wave and series joins, field invariants and idempotence");
