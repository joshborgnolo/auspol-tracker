#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { dataStepText } from "./shared/read.mjs";
import { clientLabel, NO_CLIENT } from "./poll-client.mjs";

const require = (await import("node:module")).createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const readJson = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), "utf8"));
const template = fs.readFileSync(path.join(ROOT, ".build/dawn/template-polls.html"), "utf8");
const generator = dataStepText();
const source = readJson(".build/newtracker/assets/cycle-source.json");
const dawn = readJson(".build/newtracker/assets/dawn-polls.json");
const rawWaves = readJson("data/group-history-waves.json");
const productionPk = vm.runInNewContext(template.match(/const PK=(\[[^\]]+\])/)[1]);
const mapper = template.slice(template.indexOf("const WAVE_META="), template.indexOf("const archiveRows="));
const history = vm.runInNewContext(`
  const PK=${JSON.stringify(productionPk)}, MONF=${JSON.stringify(Array.from({length: 12}, (_, i) => "month" + (i + 1)))},
    cycleSourceYear=id=>id,FINALS=new Set(),
    fday=iso=>Number(iso.slice(8,10))+" "+["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][Number(iso.slice(5,7))-1];
  ${mapper}
  mapHistory(${JSON.stringify(source)}, "all")
`, {});
assert(history.length > 500, "the real historical catalogues are mapped");
assert.equal(new Set(history.map((p) => p.k)).size, history.length, "every historical ledger row has a unique identity");
const primaries = history.filter((p) => p.p && !p.conf && !p.dir && !p.ap);
assert(primaries.length > 3000, "the primary wave archive remains intact");

const helpersCut = template.slice(template.indexOf("const SPLITS="), template.indexOf("/* issues: who voters rate best"));
function choosePair(p, split = "age") {
  return vm.runInNewContext(`const PK=${JSON.stringify(productionPk)},
      DATA={groups:${JSON.stringify(dawn.groups)}}, OFFCUTS=[], offcutSel={value:""};
    ${helpersCut}
    pairOf(input, ${JSON.stringify(split)})`, { input: p });
}
const latestYouGov = dawn.polls.find((p) => p.h === "YouGov" && p.d === "2026-12-15");
assert.equal(choosePair(latestYouGov).lab, "18–34 v 50+", "latest YouGov prefers actual age bands");
const olderYouGov = dawn.polls.find((p) => p.h === "YouGov" && p.d === "2026-01-27");
assert.equal(choosePair(olderYouGov).lab, "18–24 v 65+", "native 18–24 and 65+ age tables are comparable too");
assert.equal(choosePair({ grp: { d: { generation: latestYouGov.grp.d.generation } } }).lab, "Gen Z v boomers", "cohorts remain available where numeric age bands are unavailable");
assert.equal(choosePair(latestYouGov, "gender").lab, "Women v men", "other split labels keep their established wording");
const subgroupSizeSource = generator.slice(generator.indexOf("  /* estimate a subgroup size only"), generator.indexOf("  const tot = demoTotalOf", generator.indexOf("  /* estimate a subgroup size only")));
const subgroupSizes = (input) => vm.runInNewContext(`const p=input,DEMO_GROUPS=["one","two"],DEMO_SHARE={one:.4,two:.6},v=[1,1],rowN=p=>p.sample||p.sampleEff||1200;
${subgroupSizeSource}
n;`, { input });
assert.equal(JSON.stringify(subgroupSizes({ sample: null, sampleEff: null, samplePending: true })), JSON.stringify([null, null]), "pending samples cannot manufacture numerical subgroup sizes");
assert.equal(JSON.stringify(subgroupSizes({ sample: null, sampleEff: null })), JSON.stringify([null, null]), "an unreported sample does not fall back to 1,200");
const rawYouGov = readJson("data/polls.json").polls.find((p) => p.pollster === "YouGov" && p.date === "2026-12-15");
assert(rawYouGov.sample > 0, "the latest YouGov sample is explicitly disclosed upstream");
assert.equal(latestYouGov.n, rawYouGov.sample, "the rendered sample matches the canonical wave record");
assert.equal(JSON.stringify(subgroupSizes({ sample: latestYouGov.n })), JSON.stringify([Math.round(latestYouGov.n * 0.4), Math.round(latestYouGov.n * 0.6)]), "a disclosed whole-wave sample still permits estimated subgroup sizes");
const knownSample = dawn.polls.find((p) => p.h === "Essential" && p.n > 0 && p.grp?.n?.some((n) => n > 0));
assert(knownSample, "disclosed whole-wave samples still permit documented approximate subgroup sizes");

const demographic = history.filter((p) => p.h === "Roy Morgan" && p.d === "2013-09-06" && p.dem?.age);
assert.equal(demographic.length, 1, "the Morgan wave occupies one demographic row");
const morganRelease = readJson("data/final-poll-links.json").polls.find((p) => p.year === 2013 && p.firm === "Roy Morgan" && /5169/.test(p.url || ""));
assert(morganRelease, "the source corpus includes the primary-wave record for release 5169");
const age18 = demographic[0].dem.age["18–34"];
assert.equal(age18.onp.share, null, "One Nation remains missing in the source's third slot");
assert.equal(age18.grn.share, 19.6, "Greens retains its own fourth-slot value");
assert(demographic[0].links.some((l) => l.href === morganRelease.url), "the matching primary-wave release supplies the demographic source evidence: " + JSON.stringify(demographic[0].links));
const morganPair = choosePair(demographic[0]);
assert.equal(morganPair.gap.alp, age18.alp.share - demographic[0].dem.age["55+"].alp.share, "the shown age contrast is calculated from retained shares");
const partialAge = history.find((p) => p.h === "Essential" && p.d === "2024-02-11" && p.dem?.age);
assert(partialAge, "an older wave without a youngest-band still reaches the comparison");
assert.equal(choosePair(partialAge).lab, "35–54 v 55+", "the oldest two available numeric bands are a valid age contrast");

const saulwick = history.filter((p) => p.h === "Saulwick" && p.d === "1993-09-28" && p.dem);
assert.equal(saulwick.length, 2, "the two independent Saulwick records are never hybridised");
for (const [i, row] of saulwick.entries()) {
  const raw = rawWaves.waves[i + 53], dot = Object.values(source).flatMap((s) => s.demographics?.sets.gender.Men.dots || []).find((d) => d[15]?.source === raw.source);
  assert(row.links.some((l) => l.href === raw.source), `Saulwick wave ${i + 53} retains its exact table`);
  assert(dot, `Saulwick wave ${i + 53} has a dot linked to its own source document`);
  assert.equal(row.dem.gender.Men.alp.share, dot[10], `Saulwick wave ${i + 53} keeps its own party values`);
}
assert.notDeepEqual(saulwick[0].k, saulwick[1].k, "source-disambiguated demographic rows have distinct ids");

const leaders = history.filter((p) => p.ap && p.h === "Saulwick" && p.d === "1994-11-30");
assert(leaders.length && leaders.every((p) => !/n 1,000/.test(p.historyNote || "")), "the researchers' note stays in the record");
const moments = history.filter((p) => p.ap && p.f && /^month\d+$/.test(p.f));
assert(moments.length >= 2, "approximate leader dates stay as month labels rather than fictional exact days");
const direction = history.find((p) => p.dir && p.h === "Essential" && p.d === "2022-02-21");
assert.equal(direction.n, 1089);
assert.equal(direction.se, 1013, "the exact disclosure effective sample survives");
assert(direction.links.some((l) => l.href.includes("Essential-Report-Disclosure-Statement-1.pdf")), "direction retains its exact methodology evidence");
assert.equal(direction.f, "16–21 Feb", "direction keeps its real fieldwork period");

const essentialSamples = readJson("data/cycle-sample-evidence.json");
const contemporaneous = {
  "2022|Essential|2021-05-23": [1006, "20210608050412/https://essentialvision.com.au/wp-content/uploads/2021/06/Essential-Report-Disclosure-Statement-1.pdf"],
  "2022|Essential|2021-06-06": [1019, "20210608050412/https://essentialvision.com.au/wp-content/uploads/2021/06/Essential-Report-Disclosure-Statement-1.pdf"],
  "2022|Essential|2021-06-20": [1017, "20210720100650/https://essentialvision.com.au/wp-content/uploads/2021/07/Essential-Report-Disclosure-Statement-1.pdf"],
  "2022|Essential|2021-10-24": [1120, "20211110162455/https://essentialvision.com.au/wp-content/uploads/2021/11/Essential-Report-Disclosure-Statement-1.pdf"],
  "2025|Essential|2023-07-09": [1941, "20230725215935/https://essentialreport.com.au/wp-content/uploads/2023/07/Essential-Report-Disclosure-Statement-Full-Questionnaire-1.pdf"],
  "2025|Essential|2023-07-23": [995, "20230725215935/https://essentialreport.com.au/wp-content/uploads/2023/07/Essential-Report-Disclosure-Statement-Full-Questionnaire-1.pdf"],
};
for (const [key, [nEff, sourcePath]] of Object.entries(contemporaneous)) {
  const evidence = essentialSamples[key], url = "https://web.archive.org/web/" + sourcePath;
  assert.equal(evidence.sampleEff, nEff, `${key}: the printed effective sample is unchanged`);
  assert.equal(evidence.methodUrl, url, `${key}: links a contemporaneous archived statement`);
  assert.match(evidence.sampleEffQuote, /contemporaneous shared disclosure table/, `${key}: explains the archived table's provenance`);
  const rendered = primaries.find((p) => p.h === "Essential" && p.d === evidence.date);
  assert.equal(rendered.methodUrl, url, `${key}: the contemporaneous link reaches Dawn`);
  assert.doesNotMatch([rendered.historyNote, rendered.sourceNote].join(" "), /contemporaneous|disclosure table/, `${key}: how we found the statement stays in the record`);
}
const december2021 = essentialSamples["2022|Essential|2021-12-13"], retrospectiveUrl = "https://essentialreport.com.au/wp-content/uploads/2026/12/Essential-Report-Disclosure-Statement-Full-Questionnaire.pdf";
assert.equal(december2021.sampleEff, 988, "the final 2021 effective sample is retained");
assert.equal(december2021.methodUrl, retrospectiveUrl, "the retrospective disclosure link is retained as the best available source");
assert.match(december2021.sampleEffQuote, /contains this wave and later waves/, "the retrospective source explains its later entries instead of posing as contemporaneous");
assert.equal(primaries.find((p) => p.h === "Essential" && p.d === "2021-12-13").methodUrl, retrospectiveUrl, "Dawn also retains the relevant retrospective source");
const livingHistoricalLinks = Object.entries(essentialSamples).filter(([, evidence]) => evidence.methodUrl?.includes("/uploads/2026/12/")).map(([key]) => key);
assert.deepEqual(livingHistoricalLinks, ["2022|Essential|2021-12-13"], "only December's documented retrospective fallback may use the living disclosure PDF");

const confidenceRows = history.filter((p) => p.conf);
assert.equal(confidenceRows.filter((p) => p.n != null).length, 5, "every exact historical confidence sample is retained");
assert(confidenceRows.every((p) => p.se == null), "confidence keeps raw sample and effective-sample bases distinct");
const mayConfidence = history.find((p) => p.conf && p.h === "Westpac–MI" && p.month === "2025-05");
assert.equal(mayConfidence.n, 1200);
assert.equal(mayConfidence.start, "2025-05-05");
assert.equal(mayConfidence.fieldEnd, "2025-05-09");
const nabConfidence = history.find((p) => p.conf && p.h === "NAB" && p.month === "2025-05");
assert.equal(nabConfidence.n, 500);
assert.equal(nabConfidence.sampleApprox, true, "NAB's approximate reported sample is marked, not presented as exact");

const generatorStart = generator.indexOf("const CYC_HOUSE_ALIASES");
const aliasesCode = generator.slice(generatorStart, generator.indexOf("const CYC_HISTORY_META", generatorStart));
const finalIndex = generator.indexOf("const CYC_FINAL_META");
const finalFnStart = generator.indexOf("const cycFinalMeta =");
const finalDef = generator.slice(finalIndex, finalFnStart);
const finalFn = generator.slice(finalFnStart, generator.indexOf("const CYC_SAMPLE_EVIDENCE"));
const clientIndex = generator.indexOf("const CYC_CLIENT_FACTS");
const clientDef = generator.slice(clientIndex, generator.indexOf("const withCycleYard", clientIndex));
const meta = vm.runInNewContext(`const ROOT=${JSON.stringify(ROOT)},
    JUR=false, fs=require("node:fs"), path=require("node:path"), ddays=(a,b)=>(a-b)/864e5;
  ${aliasesCode}
  ${finalDef}
  ${finalFn}
  ${clientDef}
  ({cycWaveFacts, cycFinalMeta, cycleClient, CYC_FINAL_META})
`, { require, clientLabel, NO_CLIENT, ELECTIONS: { e1975: { date: "1975-12-13" }, e1977: { date: "1977-12-10" }, e1980: { date: "1980-10-18" }, e1993: { date: "1993-03-13" }, e1998: { date: "1998-10-03" }, e2001: { date: "2001-11-10" } } });
/* A period rule that skips campaigns skips the 60 days before the election that closed the poll's term. Until 30 December
   2026 it counted to the one that opened it, so it skipped every poll and no Roy Morgan poll said The Bulletin or Time. */
{
  const client = (date, src, firm = "Morgan") => meta.cycleClient({ firm, date }, { src }).client;
  assert.equal(client("1975-06-07", "1975"), "The Bulletin", "well clear of the campaign");
  assert.equal(client("1975-11-08", "1975"), "The Bulletin", "The Bulletin's documented campaign contract fills the 60-day window");
  assert.equal(client("1977-12-04", "1977"), undefined, "publication in The Australian is not proof that it commissioned the final poll");
  assert.equal(client("1980-10-11", "1980"), "The Bulletin");
  assert.equal(client("1980-10-12", "1980"), "The Australian", "the contemporaneous report explicitly says The Australian commissioned this final wave");
  assert.equal(client("1990-03-23", "1990"), undefined, "Nine released the final poll; nothing says it, or The Bulletin, paid for it");
  assert.equal(client("1992-06-06", "1993"), "Time");
  assert.equal(client("1993-03-06", "1993"), "Time", "Time covers the 1993 campaign as well as the ordinary series");
  assert.equal(client("1995-01-14", "1996"), "The Bulletin", "the 4 January report dates the return to The Bulletin to January 1995");
  assert.equal(client("1996-02-17", "1996", "Morgan (second series)"), "The Bulletin", "the parallel face-to-face series shares the documented Bulletin period");
  assert.equal(client("1998-06-20", "1998"), "The Bulletin");
  assert.equal(client("1998-07-12", "1998"), undefined, "The Courier-Mail, 29 September 1998: no longer in The Bulletin");
  assert.equal(client("1998-09-27", "1998", "Morgan (second series)"), undefined, "the second series also stops before the unexplained 1998 hiatus");
  assert.equal(client("1998-11-14", "2001"), "The Bulletin", "back in it after the election");
  assert.equal(client("2001-10-21", "2001"), "The Bulletin", "the 2001 campaign is covered by the direct Bulletin-Morgan report");
  assert.equal(client("1975-03-22", "1975"), "Nine Network", "a poll's own report beats its period");
  assert.ok(!JSON.stringify(Object.values(readJson(".build/newtracker/assets/cycle-source.json"))).match(/"url":"[^"]*\s/), "two pages in one rule make two links");
}
const facts = readJson("data/poll-wave-facts.json");
const finalMethods = readJson("data/final-poll-methods.json").polls || [];
const aliases = vm.runInNewContext(aliasesCode + "; CYC_HOUSE_ALIASES");
const canonical = (name) => aliases[name] || name;
const prop = { start: "start", published: "pub", sample: "n", base: "b", mode: "methodMode", sampling: "methodSampling", weighting: "methodWeighting", method_url: "methodUrl" };
let exactFields = 0;
for (const f of facts.waves) {
  if (!["start", "published", "sample", "base", "mode", "sampling", "weighting", "method_url"].includes(f.field)) continue;
  const matching = facts.waves.filter((other) => canonical(other.house) === canonical(f.house) && other.end === f.end && other.field === f.field && JSON.stringify(other.value) === JSON.stringify(f.value));
  const conflicts = facts.waves.some((other) => canonical(other.house) === canonical(f.house) && other.end === f.end && other.field === f.field && JSON.stringify(other.value) !== JSON.stringify(f.value));
  if (matching.length < 1 || conflicts) continue;
  const p = primaries.find((p) => canonical(p.h) === canonical(f.house) && p.d === f.end);
  if (!p) continue;
  if (f.field === "method_url") {
    // Final-poll method rows are keyed by election year, not the detailed fieldEnd property.
    const allowed = new Set([f.value, ...finalMethods.filter((r) => canonical(r.firm) === canonical(f.house) && (r.fieldEnd ? r.fieldEnd === f.end : String(r.year) === String(f.end).slice(0, 4))).flatMap((r) => [r.url, r.methodUrl].filter(Boolean))]);
    const matchingMethod = allowed.has(p.methodUrl) || (p.links || []).some((l) => allowed.has(l.href));
    if (!matchingMethod) console.error("methodology mismatch", JSON.stringify({ record: f, methodUrl: p.methodUrl, links: p.links }));
    assert(matchingMethod, `unsupported methodology source for ${f.house}, ${f.end}`);
  } else if (f.field === "published") assert(String(p.pub).slice(0, 10) <= String(f.value).slice(0, 10), `published no later than the record says: ${f.house}, ${f.end}`); // an earlier report may be linked
  else assert.equal(p[prop[f.field]], f.value, `exact ${f.field}: ${f.house}, ${f.end}`);
  exactFields++;
}
assert(exactFields > 300, "all available exact wave-field records that map to a primary row are populated (" + exactFields + ")");

const agb = primaries.find((p) => p.h === "AGB McNair" && p.d === "1992-04-22");
const agbFacts = meta.cycWaveFacts({ firm: "AGB McNair", date: "1992-04-22" }, { src: "1993" });
assert.equal(agbFacts.sample, 2009);
assert.equal(agbFacts.dateStart, "1992-04-17");
assert.equal(agb.n, 2009);
assert.equal(agb.f, "17–22 Apr");
assert.equal(agb.c, "The Bulletin", "AGB McNair's documented client is retained without a modern/default publisher fallback");
const nielsen = primaries.find((p) => p.h === "ACNielsen");
assert.equal(nielsen?.c, "SMH/Age", "the documented period-specific Fairfax client is retained");
const unsupported = primaries.find((p) => p.h === "ANOP" && p.d === "1975-12-11");
assert.equal(unsupported?.c ?? null, null, "a citation venue alone cannot become a default client");

const noFieldEnd = Object.entries(meta.CYC_FINAL_META).flatMap(([src, firms]) => Object.entries(firms).map(([firm, facts]) => ({ src, firm, ...facts })))
  .find((r) => !r.links?.fieldEnd && (r.links?.url || r.methods?.methodUrl || r.sizes?.n != null));
assert(noFieldEnd, "the source corpus includes an undated final-method record to reject");
assert.equal(Object.keys(meta.cycFinalMeta({ firm: noFieldEnd.firm, date: "1992-04-22" }, { src: noFieldEnd.src })).length, 0, "a final-method record without fieldEnd cannot leak into a different wave");
const datedFinal = primaries.find((p) => p.h === "Newspoll" && p.d === "2025-05-01");
assert.equal(datedFinal.n, 1270);
assert.equal(datedFinal.se, 980);
assert(datedFinal.methodUrl.includes("newspoll-methodology-statement-2-may-2025"), "exact-wave methodology survives the stricter field match");

const morganLeader = primaries.find((p) => p.h === "Morgan" && p.d === "2011-07-14");
assert.equal(morganLeader.c, "Self-published", "explicit self-publisher conventions are retained where documented");
const eraMethod = finalMethods.find((r) => [r.modeTier, r.samplingTier, r.weightingTier].includes("era") && r.methodUrl);
assert(eraMethod, "the source corpus contains methodology explicitly marked as era evidence");
const eraLine = { ...eraMethod };
const methodLineSource = template.slice(template.indexOf("function methodLine("), template.indexOf("function detail("));
const renderedMethod = vm.runInNewContext(`${template.slice(template.indexOf("const esc="), template.indexOf("const fdate="))}
${methodLineSource}
methodLine(input)`, { input: eraLine, DATA: { methods: {} } });
assert(renderedMethod.includes("last disclosed"), "era evidence is not relabelled as a wave-specific methodology disclosure: " + renderedMethod);
const sharedMethod = { mode: "Online", url: "https://example.test/method", tier: "stated", of: "general" };
const renderedShared = (input) => vm.runInNewContext(`${template.slice(template.indexOf("const esc="), template.indexOf("const fdate="))}
${methodLineSource}
methodLine(input)`, { input, DATA: { methods: { ExampleHouse: sharedMethod } } });
assert(renderedShared({ h: "ExampleHouse", weightingTier: "era" }).includes("last disclosed"), "each row can retain its own era disclosure");
assert.equal(sharedMethod.tier, "stated", "an era-labelled row cannot alter the shared house method record");
assert(!renderedShared({ h: "ExampleHouse" }).includes("last disclosed"), "the shared record's tier cannot leak into another poll");
const collisionDot = (share) => ["2000-01-01", null, "Saulwick", 100, 0, 0, 0, 0, 0, 0, share, share, share, share, share, { id: 53, source: "https://example.test/cohort.pdf", parties: productionPk }];
const warnings = [];
const rejectedConflict = vm.runInNewContext(`const PK=${JSON.stringify(productionPk)}, MONF=[], cycleSourceYear=id=>id,FINALS=new Set(),
  fday=iso=>iso;
${mapper}
mapHistory({2010:{polls:[],demographics:{sets:{age:{"18–34":{dots:${JSON.stringify([collisionDot(1), collisionDot(2)])}}}}}}}, "2010")`, { console: { warn: (message) => warnings.push(message) } });
assert.equal(rejectedConflict.length, 0, "a conflict within one source wave is withheld, never resolved by first-value-wins");
assert.equal(warnings.length, 1, "an actual demographic collision is visible for source repair");

const goot2016 = "https://press-files.anu.edu.au/downloads/press/n4149/pdf/ch05.pdf";
const methodSources = (row) => (row.sources || [{ url: row.methodUrl }]).map((s) => s.url);
for (const firm of ["Essential", "Galaxy", "Ipsos", "Newspoll"]) {
  const row = finalMethods.find((r) => r.year === 2016 && r.firm === firm);
  assert(row && methodSources(row).includes(goot2016), `2016 ${firm}: Goot's mixed-method review remains directly linked`);
}
const essential2016 = finalMethods.find((r) => r.year === 2016 && r.firm === "Essential");
assert.match(essential2016.evidence, /points as incentives/, "Essential's exact 2016 report supplies its incentive detail");
assert.match(essential2016.evidence, /does not name quota or political-bias weighting/, "Goot's secondary wording cannot overwrite the exact-wave fields");
assert.equal(essential2016.sampling, "Random invitations from an online panel");

const historyPolls = readJson("data/history-polls-2004-2025.json");
const ipsosRespondent = historyPolls.respondentAllocatedTwoParty.waves.find((r) => r.house === "Ipsos" && r.end === "2016-06-29");
assert(ipsosRespondent, "Ipsos's 2016 respondent-allocated pair joins the canonical history-only store");
assert.deepEqual([ipsosRespondent.alp, ipsosRespondent.lnp, ipsosRespondent.articleSample], [51, 49, 1377]);
assert.match(ipsosRespondent.basis, /2013-election-flow 50\/50 pair/);
assert(!Object.hasOwn(ipsosRespondent, "sample"), "the respondent-allocated row cannot replace the ordinary history sample");
assert(fs.existsSync(path.join(ROOT, ipsosRespondent.sourceReceipt)), "the respondent pair points at retained source text");

const researchCycle = readJson("data/polls.json").cyclePolls["2016"].filter((r) => r.firm === "Research Now");
assert.equal(researchCycle.length, 1, "Research Now has one 2016 House wave");
const research = researchCycle[0];
assert.deepEqual([research.dateStart, research.date, research.sample, research.alp, research.lnp, research.grn, research.oth], ["2016-05-23", "2016-06-03", 1437, 35, 38, 11, 16]);
assert.equal(research.und, 22);
assert.equal(research.undBasis, "decided");
assert.match(research.sourceNote, /D\+L/, "the cycle source note preserves the leaner-asked primary base");
assert(research.tpp_alp == null && research.tpp_lnp == null, "Research Now never gains an inferred 2PP");
assert(!Object.hasOwn(research, "primaryOnly"), "the complete modern primary set does not use the legacy pre-Greens primaryOnly schema");
const researchHistory = historyPolls.polls.find((r) => r.house === "Research Now" && r.end === "2016-06-03");
assert(researchHistory, "Research Now joins the national history series");
assert.deepEqual([researchHistory.base, researchHistory.und, researchHistory.n], ["D+L", 22, 1437], "the Australia Institute's leaner-asked primary base is preserved");
const emittedResearch = source["2013"].polls.find((r) => r.firm === "Research Now" && r.date === "2016-06-03");
assert(emittedResearch, "the rebuilt cycle sidecar includes Research Now in the 2013–16 collection");
assert.deepEqual([emittedResearch.sample, emittedResearch.sampleBase, emittedResearch.und], [1437, "D+L", 22]);
assert(emittedResearch.tpp_alp == null && emittedResearch.tpp_lnp == null, "the sidecar never reintroduces a Research Now 2PP");
assert(fs.existsSync(path.join(ROOT, ".build/analysis/election-demographics/src/research-now/tai-polling-brief.txt")), "the primary Australia Institute table is archived");
assert(fs.readFileSync(path.join(ROOT, ".build/analysis/election-demographics/src/research-now/tai-polling-brief.txt"), "utf8").includes("Results above combine the two response sets"), "the archived table proves the leaner-asked base");
console.log(`PASS: historical evidence audit — ${primaries.length} primary rows, ${exactFields} exact metadata fields, source identity, samples and age comparisons`);
