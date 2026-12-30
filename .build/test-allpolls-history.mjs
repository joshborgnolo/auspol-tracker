import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { settled, sortBy } from "./polls-settled.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// Optional isolated GEN_DATA_OUT for the coordinator's no-index-rebuild lane;
// normal npm-test invocations continue to read the built asset by default.
const source = fs.readFileSync(process.env.CYCLE_SOURCE_JSON || path.join(ROOT, ".build/newtracker/assets/cycle-source.json"), "utf8");
const cycleSource = JSON.parse(source);
const emitted = Object.values(cycleSource).flatMap((src) => src.polls || []).filter((p) => p.firm !== "Election");
assert(emitted.length > 3000, "the full historical record is on file");
assert(emitted.filter((p) => p.sample != null).length > 1000, "metadata joins supply samples");
assert(emitted.filter((p) => p.dateStart != null).length > 1000, "metadata joins supply fieldwork starts");
assert(emitted.some((p) => p.dlp != null) && emitted.some((p) => p.dem != null), "historic minor-party lanes survive");
assert(emitted.some((p) => p.dateApprox === "month"), "approximate dates survive");
const metaRows = Object.values(cycleSource).flatMap((src) => Object.values(src.polls)).filter((p) => p.sample != null && p.sampleBase != null);
assert(metaRows.length > 500, "sample bases accompany the auxiliary merges");
const suppliedNewspoll = emitted.find((p) => p.date === "2023-05-13" && p.firm === "Newspoll");
assert(suppliedNewspoll.url.includes("36fdc118056b6b0ca8f4ea0006501752"), "the row carries the supplied publisher article, not the Poll Bludger fallback");

// Reviewed 2005–2010 source admissions: both published 2PP constructions,
// partial sex splits and a selected-seat row that is preserved outside the
// nationwide pools. These fields travel in the source downloads, never as a
// current 2025-flows measurement or a guessed respondent count.
const acn2008to2010 = cycleSource["2007"].polls.filter((p) => p.firm === "ACNielsen" && p.date >= "2008-01-01" && p.date <= "2010-08-19");
assert.equal(acn2008to2010.length, 27, "all 2008–10 pre-election Nielsen waves join the source export");
const n2008May = acn2008to2010.find((p) => p.date === "2008-05-17");
assert.equal(n2008May.sample, 1400);
assert.equal(n2008May.sampleBase, "R");
assert.equal(n2008May.dateStart, "2008-05-15");
assert.equal(n2008May.tpp_alp, 57, "printed respondent-allocated 2PP");
assert.equal(n2008May.tpp_alp_flow, 56, "preserved previous-election-flow alternate");
assert.equal(n2008May.tpp_alt_basis, "preferences as they flowed at the 2007 election");
assert.equal(n2008May.tpp_flows, undefined, "the 2007 alternate is not the current 2025-flows street");
const subthresholdNielsen = acn2008to2010.find((p) => p.date === "2010-06-25");
assert.equal(subthresholdNielsen.oth, 4);
assert.deepEqual(subthresholdNielsen.othSubthreshold, { democrats: "<0.5" }, "sub-threshold Democrat share remains labelled without inventing a decimal");
const mcP = cycleSource["2007"].approval.find((p) => p.firm === "McCrindle" && p.date === "2010-06-24");
assert.equal(mcP.pmPpm, 64.8);
assert.equal(mcP.oppPpm, 35.2);
assert.equal(mcP.pmNet ?? null, null);
assert.equal(mcP.oppNet ?? null, null);
const selectedJws = cycleSource["2007"].polls.find((p) => p.firm === "JWS" && p.date === "2010-08-15");
assert.equal(selectedJws.cycleScope, "selected-seat-54");
assert.equal(selectedJws.seatCount, 54);
assert.equal(selectedJws.sample, 28000);
assert.equal(selectedJws.published, "2010-08-18");
assert.equal(selectedJws.sampleBase, "D");
assert.equal(selectedJws.tpp_alp ?? null, null);
assert.equal(selectedJws.imp_alp ?? null, null, "no national implied 2PP is invented from the 54 selected seats");
assert.match(selectedJws.sourceNote, /not an unqualified national poll/);
const { outOfNationalScope } = await import("./cycle-scope.mjs");
assert.equal(outOfNationalScope(selectedJws), true, "the model/estimator shared guard recognises a selected-seat aggregate");

const historicalNewspoll = cycleSource["1996"].polls.find((p) => p.firm === "Newspoll" && p.date === "1997-11-09");
assert.equal(historicalNewspoll.client, "The Australian", "a historical Newspoll carries its documented publisher");
const historicalMorgan = cycleSource["2010"].polls.find((p) => p.firm === "Morgan" && p.date === "2011-07-14");
assert.equal(historicalMorgan?.client, "Self-published", "a self-published house retains its own byline convention");
const acNielsen = cycleSource["1996"].polls.find((p) => p.firm === "ACNielsen");
assert.equal(acNielsen?.client, "SMH/Age", "AC Nielsen identifies the documented Fairfax publication clients");
const quadrant = cycleSource["1996"].polls.find((p) => p.firm === "Quadrant" && p.date === "1998-09-29");
assert.equal(quadrant?.client, "Courier-Mail", "the final 1998 Quadrant keeps its exact documented client");
assert(quadrant?.sources.length > 0 && quadrant.sources.every((s) => /^https:\/\//.test(s.url)), "its matched report link is available without attaching another wave’s PDF");
const ars = cycleSource["1996"].polls.find((p) => p.firm === "ARS" && p.date === "1998-10-01");
assert.equal(ars?.client, "The Bulletin", "ARS keeps its actual publication client, not the Age table that cites it");
assert.equal(ars?.sourceNote, JSON.parse(fs.readFileSync(new URL("../data/polls.json", import.meta.url), "utf8")).cyclePolls["1998"].find((p) => p.firm === "ARS" && p.date === "1998-10-01").sourceNote, "typography never changes the stored citation");
assert.match(ars.sourceNote, /Finding 3134.*50–50/, "the final ARS wave cites the table that dates it, not the Bulletin poll before it");
for (const p of emitted.filter((r) => r.firm === "Newspoll-YouGov")) assert.equal(p.client, "The Australian", "aliased Newspoll rows use the named publisher, not a compound directory label");
const finalNewspoll = cycleSource["2022"].polls.find((p) => p.firm === "Newspoll" && p.date === "2025-05-01");
assert(finalNewspoll, "final 2025 Newspoll is present");
assert.equal(finalNewspoll.sample, 1270, "the raw Newspoll n stays distinct");
assert.equal(finalNewspoll.sampleEff, 980, "the final methodology statement's effective n is carried");
assert(finalNewspoll.sampleEffNote.includes("980"));
assert(finalNewspoll.methodUrl.includes("newspoll-methodology-statement-2-may-2025-by-pyxis.pdf"));
assert.equal(finalNewspoll.sampleBase, "D+L");
assert(finalNewspoll.yd && Number.isFinite(finalNewspoll.yd.lnp.v) && Number.isFinite(finalNewspoll.yd.lnp.he), "historical lean and house lean are measured within the term");
assert(Number.isFinite(finalNewspoll.yd.imp.v) && Number.isFinite(finalNewspoll.yd.imp.he));
const finalDemosau = cycleSource["2022"].polls.find((p) => p.firm === "DemosAU" && p.date === "2025-04-30");
assert.equal(finalDemosau.sampleEff, 2871, "DemosAU's exact printed effective sample");
const finalEssential = cycleSource["2022"].polls.find((p) => p.firm === "Essential" && p.date === "2025-04-27");
assert.equal(finalEssential.sampleEff, 1847, "Essential's exact printed effective sample");
const finalYouGov = cycleSource["2022"].polls.find((p) => p.firm === "YouGov" && p.date === "2025-05-01");
assert.equal(finalYouGov.sampleEff ?? null, null, "final YouGov never inherits the 11–15 April statement's effective sample");
const pastNewspoll = cycleSource["2019"].polls.find((p) => p.firm === "Newspoll-YouGov" && p.date === "2022-05-19");
assert.equal(pastNewspoll.sample, 2188, "2022 Newspoll raw n remains separately recorded");
assert.equal(pastNewspoll.sampleEff, 1505, "the 2022 methodology's wrapped effective sample is carried");
assert(pastNewspoll.sampleEffNote.includes("1505"));
assert(pastNewspoll.methodUrl.includes("220514-Public-Polling-Methodology-Statement-may-2022.pdf"));
const essential2022 = cycleSource["2019"].polls.find((p) => p.firm === "Essential" && p.date === "2022-05-17");
assert.equal(essential2022.sampleEff, 1459, "Essential 2022 uses the disclosure table row for the exact period");
const youGov2017 = cycleSource["2016"].polls.find((p) => p.firm === "YouGov" && p.date === "2017-12-10");
assert.equal(youGov2017.sample, 1032, "the Fifty Acres report supplies the raw n");
assert.equal(youGov2017.dateStart, "2017-12-07");
assert.equal(youGov2017.published, "2017-12-12");
assert.equal(youGov2017.sampleEff ?? null, null, "no effective n was printed in that report");
assert(youGov2017.methodUrl.includes("50AcresResults_171211_Wave17_w.pdf"));
const { sampleEvidenceOf, fieldPeriodOf } = await import("./imports/cycle-sample-evidence.mjs");
const wave17Evidence = sampleEvidenceOf("Sample Size: 1032 Australian Adults\nFieldwork: 7th - 10th December 2017");
assert.equal(wave17Evidence.sample, 1032);
assert(!("sampleEff" in wave17Evidence), "raw n and effective n stay independent");
assert.deepEqual(fieldPeriodOf("Fieldwork: 7th - 10th December 2017"), { start: "2017-12-07", end: "2017-12-10" });
const regionalBoost = sampleEvidenceOf("Fieldwork dates 15-18 September 2021\n\n2144. Extra interviews were conducted in NSW (604), VIC (604), QLD (604)\nSample size\nLong Methodology Statement\nEffective sample size after weighting\n1325\napplied");
assert.equal(regionalBoost.sample, 2144, "regional-boost layout reads raw n before its state sample variants");
assert.equal(regionalBoost.sampleEff, 1325, "effective n comes from its own statement cell, not from raw n");
const sampleReader = fs.readFileSync(path.join(ROOT, ".build/imports/enrich-final-sampleeff.mjs"), "utf8").slice(
  fs.readFileSync(path.join(ROOT, ".build/imports/enrich-final-sampleeff.mjs"), "utf8").indexOf("function effectiveOf("),
  fs.readFileSync(path.join(ROOT, ".build/imports/enrich-final-sampleeff.mjs"), "utf8").indexOf("function essentialPeriodRow("),
);
const wrappedSample = vm.runInNewContext(`const compact = (s) => String(s).replace(/\\s+/g, " ").trim(); ${sampleReader}; effectiveOf("Effective sample size after weighting\\n 1505\\n applied")`);
assert.equal(wrappedSample.n, 1505, "the effective-n reader handles the wrapped methodology cell");
const dawnPolls = fs.readFileSync(path.join(ROOT, ".build/dawn/template-polls.html"), "utf8");
const yearSpanSource = dawnPolls.slice(dawnPolls.indexOf("function yearSpans("), dawnPolls.indexOf("function houses("));
const yearSpans = vm.runInNewContext(`${yearSpanSource}\nyearSpans`);
const spanNow = Date.UTC(2026, 11, 21), morganYears = Array.from({ length: 54 }, (_, i) => 1973 + i), saulwickYears = Array.from({ length: 22 }, (_, i) => 1973 + i);
assert.equal(yearSpans(morganYears, "2026-08-21", spanNow), "1973–", "a release exactly four calendar months ago keeps the range open");
assert.equal(yearSpans(morganYears, "2026-08-20", spanNow), "1973–2026", "a release older than four months closes the range");
assert.equal(yearSpans(saulwickYears, "1994-06-30", spanNow), "1973–94", "an inactive historical house keeps its abbreviated end year");
assert.equal(yearSpans([2010, 2012, 2017, 2019, 2023, 2026], "2026-12-20", spanNow), "2010–12, 2017–19, 2023–", "only the newest span opens");
assert.equal(yearSpans([2026], "2026-12-20", spanNow), "2026–", "a newly active house gets an open first-year span");
const houses = vm.runInNewContext(`const CYCLE = "all", GALLUP = { name: "Gallup" }, GALLUP_BOTH = "";
const seriesOf = p => ({ name: p.h, of: [p.h] }), houseName = h => h, nameOf = p => p.h, runBy = () => null, newspollFirms = () => "", printedAs = () => "";
${yearSpanSource}
${dawnPolls.slice(dawnPolls.indexOf("function houses("), dawnPolls.indexOf("function fillHouses("))}
houses`);
const aesOption = houses([1987, 1990, 1993, 1996, 1998, 2001, 2004, 2007, 2010, 2013, 2016, 2019, 2022, 2025].map((year) => ({ h: "AES", d: year + "-07-01", pub: year + "-11" })))[0];
assert.equal(aesOption[2], "AES (1987–)", "AES always reads as one open series from its first study, not as publication-gap ranges");
assert.equal(aesOption[3], "AES", "its compact dropdown alias stays the house name");
const cycleQuerySource = dawnPolls.slice(dawnPolls.indexOf("function cycleOptions("), dawnPolls.indexOf("function cycleWording("))
  + dawnPolls.slice(dawnPolls.indexOf("function searchTerms("), dawnPolls.indexOf("function sampleHit("))
  + dawnPolls.slice(dawnPolls.indexOf("function yearRangeOf("), dawnPolls.indexOf("const termHit="));
const cycleQuery = (value, cycle = "current") => vm.runInNewContext(`const CYCLE_TERMS = [{ year: 2022 }, { year: 2025, current: true }], DATA = { nextElectionYear: 2028 };
let CYCLE = ${JSON.stringify(cycle)};
${cycleQuerySource}
cycleForYearQuery(${JSON.stringify(value)})`, {});
assert.equal(cycleQuery("2010"), "all", "a bare historical year takes the current view to all terms");
assert.equal(cycleQuery("1998–4"), "all", "a year range goes to all terms too, not to one historical cycle");
assert.equal(cycleQuery("2024-05"), "all", "an out-of-view month goes to all terms");
assert.equal(cycleQuery("2010-05-03"), "all", "an out-of-view full date goes to all terms");
assert.equal(cycleQuery("2026"), null, "the current term's year stays in the current view");
assert.equal(cycleQuery("2026-05-03"), null, "a full date in the current term stays in the current view");
assert.equal(cycleQuery("2010", "all"), null, "all terms stays put on a historical year");
assert.equal(cycleQuery("2026", "all"), null, "all terms also stays put on a current year");
assert.equal(cycleQuery("2024", "2022"), null, "a year within the selected historical term leaves that term selected");
assert.equal(cycleQuery("2026", "2022"), "all", "a year outside the selected historical term goes to all terms");
assert.equal(cycleQuery("2024-2026", "2022"), "all", "a range spanning beyond the selected historical term goes to all terms");
assert.equal(cycleQuery("pollster"), null, "a non-date query never changes the term");
const rawMapper = dawnPolls.slice(dawnPolls.indexOf("const WAVE_META="), dawnPolls.indexOf("const archiveRows="));
const sameDayFields = vm.runInNewContext(`const fday = (iso) => Number(iso.slice(8, 10)) + " " + ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][Number(iso.slice(5, 7)) - 1]; const MONF = [], PK = ["alp", "lnp", "onp", "grn", "oth"]; const cycleSourceYear = (id) => id; const FINALS = new Set();
${rawMapper}
mapHistory({1980: {polls: [
  {firm: "Morgan", date: "1983-03-03", dateStart: "1983-03-03"},
  {firm: "Morgan", date: "1983-03-04", dateStart: "1983-03-03"},
  {firm: "Morgan", date: "2011-07-14", dateStart: "2011-07-13"},
  {firm: "Morgan", date: "2011-08-01", dateStart: "2011-07-30"}
]}}, "1980").map(p => p.f)`);
assert.deepEqual(JSON.parse(JSON.stringify(sameDayFields)), ["3 Mar", "3–4 Mar", "13–14 Jul", "30 Jul–1 Aug"], "single-day fieldwork is not repeated and same-month spans stay as ranges");
assert.equal(sameDayFields[2], "13–14 Jul", "same-month fieldwork shares the month instead of repeating it");
assert.equal(sameDayFields[3], "30 Jul–1 Aug", "a month-crossing span keeps both months");
assert(cycleSource["2022"].approval.length > 100, "historical leader ratings are included");
assert(cycleSource["2022"].direction.length > 10, "historical direction waves are included");
assert(cycleSource["2022"].confidence.length > 20, "historical confidence readings are included");
const confidenceRows = cycleSource["2022"].confidence;
assert(confidenceRows.every((p) => p.firm !== "ACCI" && p.lab !== 100), "there are no fabricated ACCI or neutral-100 series labels");
const rmBusiness = confidenceRows.find((p) => p.panel === "business" && p.ym === "2025-05");
assert.equal(rmBusiness.firm, "Roy Morgan");
assert.equal(rmBusiness.lab, "Business confidence");
assert.equal(rmBusiness.n, 1218);
assert(rmBusiness.url.includes("roy-morgan-business-confidence-may-2025"));
assert.equal(rmBusiness.published, "2025-06-11");
const westpacMay = confidenceRows.find((p) => p.panel === "westpacConsumer" && p.ym === "2025-05");
assert.equal(westpacMay.lab, "Consumer sentiment");
assert.equal(westpacMay.n, 1200);
assert.equal(westpacMay.dateStart, "2025-05-05");
assert(westpacMay.sources.some((s) => s.url.includes("rba.gov.au")));
const nabMay = confidenceRows.find((p) => p.panel === "nabBusiness" && p.ym === "2025-05");
assert.equal(nabMay.n, 500);
assert.equal(nabMay.sampleApprox, true);
assert(nabMay.url.includes("nab.com.au"), "the matching NAB article stays linked");
assert(nabMay.dateStart === "2025-05-26" && nabMay.dateEnd === "2025-05-30", "NAB keeps its reported survey dates");
assert(confidenceRows.every((p) => p.sampleEff == null), "historical confidence has no inferred effective samples");
const monthlyAnz = confidenceRows.find((p) => p.panel === "consumer");
assert.equal(monthlyAnz.n ?? null, null, "monthly ANZ averages never inherit a weekly article's sample");
const confidenceSourceKeys = vm.runInNewContext(`const fday = (iso) => "3 Mar", MONF = [], cycleSourceYear = (id) => id, FINALS = new Set();
${rawMapper}
mapHistory({2019: {confidence: [{firm: "Roy Morgan", panel: "business", ym: "2022-05", v: 100.2, lab: "Business confidence", measure: "business"}]},
            2022: {confidence: [{firm: "Roy Morgan", panel: "business", ym: "2022-05", v: 100.2, lab: "Business confidence", measure: "business"}]}}, "all").length`);
assert.equal(confidenceSourceKeys, 1, "a shared month in two terms does not read like two distinct confidence releases");
assert(cycleSource["2022"].demographics?.sets.age, "historical demographic waves are included");
assert(cycleSource["2007"].direction.length > 5, "direction continues into earlier terms");
assert(Object.values(cycleSource).flatMap((s) => Object.values(s.demographics?.sets || {}).flatMap((g) => Object.values(g).flatMap((r) => r.dots || []))).some((d) => d[1] == null), "the adapter must tolerate historically missing midpoints");
const adaptHistory = (src, cycle = "2010") => vm.runInNewContext(`const PK = ["alp", "lnp", "onp", "grn", "oth"], MONF = [], cycleSourceYear = id => id, FINALS = new Set(), fday = iso => Number(iso.slice(8,10)) + " " + ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][Number(iso.slice(5,7))-1];
${rawMapper}
mapHistory(${JSON.stringify(src)}, ${JSON.stringify(cycle)})`, {});
const earlyCurtin = adaptHistory({ 1940: cycleSource["1940"] }, "1940").filter((p) => p.h === "APOP Gallup");
assert.deepEqual(Array.from(earlyCurtin, (p) => [p.d, p.ap.pm.net, p.pub]), [
  ["1942-08-01", 60, "1942-08-10"],
  ["1942-12-15", 63, "1942-12-28"],
  ["1943-08-15", 44, "1943-09-03"],
], "the historical polls adapter carries all three national Curtin readings with publication dates");
assert.deepEqual(Array.from(earlyCurtin, (p) => Array.from(p.links || [], (l) => l.href)), [
  ["https://trove.nla.gov.au/newspaper/article/245198753"],
  ["https://trove.nla.gov.au/newspaper/article/230585805"],
  ["https://trove.nla.gov.au/newspaper/article/46768091"],
], "leadership-only historical rows link their original Trove article, once");
assert(!adaptHistory(cycleSource, "all").some((p) => p.d.startsWith("1941-")), "wartime government performance is not silently relabelled as Curtin approval");
const aesDawn2025 = adaptHistory({ 2022: cycleSource["2022"] }, "2022").find((p) => p.studyKey === "aes|2025");
assert(aesDawn2025, "Dawn selected-2022 carries the shared 2025 AES record");
const nativeDawn2016 = adaptHistory({ 2013: cycleSource["2013"] }, "2013").find((p) => p.studyKey === "aes|2016");
assert(nativeDawn2016 && aesDawn2025.studyKey !== nativeDawn2016.studyKey, "different AES studies keep different canonical identities");
assert.equal(aesDawn2025.i, 54.6, "2025 implied 2PP survives selected-cycle mapping");
assert.equal(aesDawn2025.sampleBases.primary.sampleEff, 1143.2, "selected-cycle primary keeps recalled-vote eff");
assert.equal(new Set(adaptHistory(cycleSource, "all").filter((p) => p.studyKey?.startsWith("aes|")).map((p) => p.studyKey)).size, 14, "all 14 historical study identities remain distinct; Dawn All separately dedupes its shared 2025");
const historicalIssueWaves = Object.entries(cycleSource).flatMap(([term, src]) => (src.issues || []).map((w) => ({ term, ...w })));
assert(historicalIssueWaves.length > 400, "the numeric historical issue archive reaches every term's source bundle");
const issueFamilies = new Set(historicalIssueWaves.map((w) => w.family));
assert.deepEqual([...issueFamilies].sort(), ["aes", "anupoll", "essential", "freshwater", "ipsos-monitor", "ipsos-worries", "jws", "lowy", "resolve", "roy-morgan", "scanlon", "sec-newgate", "spectre", "trove", "vote-compass"].sort());
assert(historicalIssueWaves.every((w) => Array.isArray(w.batteries) && (w.batteries.length || (w.family === "aes" && w.period.year === 1987 && w.grp)) && w.period?.sort), "each historical source preserves a natural period and printed batteries, except AES 1987's demographic-only record");
assert(historicalIssueWaves.every((w) => w.sample !== 12000 && !JSON.stringify(w).includes("NaN")), "no annual/model sample or non-finite figure enters the archive");
const aesHistory = historicalIssueWaves.filter((w) => w.family === "aes");
assert.deepEqual(aesHistory.map((w) => w.period.year), [1987, 1990, 1993, 1996, 1998, 2001, 2004, 2007, 2010, 2013, 2016, 2019, 2022, 2025], "AES history joins demographics onto every native wave, with 2025 in its studied election's cycle");
assert.equal(new Set(aesHistory.map((w) => w.term)).size, 14, "each AES study belongs to its studied election's term, including 2025 in 2022–25");
assert.equal(aesHistory.find((w) => w.period.year === 2025).term, "2022", "2025 AES is in cycleSource[2022], the selected 2025 election view");
assert.equal(new Set(aesHistory.map((w) => w.studyKey)).size, 14, "historical family/year study identities are unique");
assert.equal(aesHistory.find((w) => w.period.year === 1987).iss, undefined, "1987 has no Issues source row");
assert.equal(aesHistory.find((w) => w.period.year === 1990).grp.sampleEff, 1979, "unweighted 1990 recalled-vote eff=n");
assert.equal(aesHistory.find((w) => w.period.year === 1993).grp.sampleEff, 2304.6, "weighted 1993 uses its source Kish effective n");
assert.equal(aesHistory.find((w) => w.period.year === 2010).grp.sampleEff, 1463.8);
assert.equal(aesHistory.find((w) => w.period.year === 2013).iss.batteries.length, 18, "a mid-series wave retains every native battery");
assert.equal(aesHistory.find((w) => w.period.year === 1987).alpImp, 54.9);
assert.equal(aesHistory.find((w) => w.period.year === 1990).alpImp, 50.7);
assert.equal(aesHistory.find((w) => w.period.year === 2022).alpImp, 53.2);
assert(aesHistory.every((w) => w.tppFlowYear === w.period.year && w.sampleBases.primary.sample === w.grp.sample && w.sampleBases.twopp.sampleEff === w.grp.sampleEff), "recalled-vote n/effective-n stays on Primary and 2PP beside the election's flow year");
assert(aesHistory.every((w) => w.grp?.v?.length === 0 && w.noAgg && w.tppAlt == null && w.alpOnImp == null), "historical AES stays display-only, with no published or ALP–One Nation contest");
const aesDawn2016 = adaptHistory({ 2013: cycleSource["2013"] }, "2013").find((p) => p.iss?.family === "aes");
assert.equal(aesDawn2016.i, 49.6, "Dawn carries 2016 implied 2PP from the 2016 flows");
assert.equal(aesDawn2016.flowYear, 2016, "its expanded detail names that flow year");
assert.equal(aesDawn2016.sampleBases.primary.sampleEff, 1811);
assert.equal(aesDawn2016.p.alp, 34.7, "recalled national ALP primary survives Dawn mapping");
assert.equal(aesDawn2016.p.onp, 1.7, "recalled One Nation primary survives Dawn mapping");
assert.equal(aesDawn2016.t ?? null, null, "no published AES 2PP pair is fabricated");
const troveHistory = historicalIssueWaves.filter((w) => w.family === "trove");
assert.deepEqual(troveHistory.map((w) => [w.period.sort, w.term, w.firm]), [
  ["1972-11-07", "1969", "Gallup Poll"], ["1972-11-15", "1969", "ASRB"], ["1972-12-01", "1969", "ASRB"],
], "all three published 1972 waves reach the 1969–72 term in printed chronological order");
assert(troveHistory.every((w) => w.period.basis === "publication" && w.date == null && w.links[0].href.includes("trove.nla.gov.au")), "Trove publication-period dates, no synthetic fieldwork, and article links survive");
assert.equal(troveHistory[0].batteries[0].rows.length, 12);
assert.equal(troveHistory[1].sample, null);
assert.equal(troveHistory[2].sample, 2500);
assert(troveHistory[2].notes.some((n) => /25 marginal electorates/.test(n) && /Equal first choices were allowed/.test(troveHistory[2].notes.join(" "))));
const resOwnOnly = historicalIssueWaves.find((w) => w.family === "resolve" && w.period.sort === "2021-04-16");
assert(resOwnOnly && resOwnOnly.batteries.every((b) => b.kind === "ownership") && resOwnOnly.links.length, "ownership-only Resolve history appears with its matched release evidence");
const salOnly = historicalIssueWaves.find((w) => w.family === "spectre" && w.period.sort === "2025-04-28");
assert(salOnly && salOnly.batteries.every((b) => b.kind === "salience"), "salience-only Spectre history remains a valid issue row");
const reprintOnly = historicalIssueWaves.find((w) => w.family === "ipsos-monitor" && w.period.sort === "2012-07");
assert.equal(reprintOnly.period.basis, "month");
assert.equal(reprintOnly.sample, null);
assert.equal(reprintOnly.date, null);
assert.match(reprintOnly.sourceResolution, /one complete numeric reprint/);
const annualHistory = historicalIssueWaves.filter((w) => w.family === "ipsos-monitor" && w.period.basis === "annual average");
assert.deepEqual(annualHistory.map((w) => w.period.sort), ["2010", "2011", "2012", "2015"]);
assert(annualHistory.every((w) => w.sample == null && w.date == null), "incomplete-year annual averages have period labels, no synthetic day or model n");
const jwsHistory = historicalIssueWaves.find((w) => w.family === "jws" && w.period.sort === "2022-03-08");
assert(jwsHistory, "JWS has a complete historical wave in the archive");
assert.equal(jwsHistory.batteries.find((b) => b.id === "promptedTopFive").rows.length, 20);
assert.equal(jwsHistory.batteries.find((b) => b.id === "unpromptedTopThree").rows.length, 9);
assert(jwsHistory.batteries.every((b) => b.kind === "salience"), "JWS performance indexes never become issue ownership");
const freshwaterHistory = historicalIssueWaves.find((w) => w.family === "freshwater" && w.period.sort === "2022-12-18");
assert(freshwaterHistory, "Freshwater importance and management retain their natural wave");
assert.equal(freshwaterHistory.batteries.find((b) => b.id === "netLeadSupplement").rows.find((r) => r.issue === "Cost & standard of living").share, 13, "December's printed supplement is not arithmetically rewritten");
const essentialHistory = historicalIssueWaves.filter((w) => w.family === "essential");
assert(essentialHistory.some((w) => w.batteries.some((b) => b.kind === "salience")) && essentialHistory.some((w) => w.batteries.some((b) => b.kind === "ownership")), "printed salience and ownership both reach the historical facet");
assert(essentialHistory.every((w) => w.sample == null && w.date == null && /^\d{4}-\d{2}-\d{2}$/.test(w.published)), "Essential keeps publication dates instead of invented fieldwork/sample metadata");
const mappedAnnualIssue = adaptHistory({ 2007: { issues: [annualHistory[0]] } }, "2007")[0];
assert.equal(mappedAnnualIssue.period.sort, "2010");
assert.equal(mappedAnnualIssue.n, null);
assert(mappedAnnualIssue.iss.batteries[0].rows.length > 3);
assert(freshwaterHistory.ownRows == null && freshwaterHistory.sal == null, "generic Freshwater batteries are not duplicated through the retired legacy payload");
const royWorld = historicalIssueWaves.find((w) => w.id === "roy-morgan|World|2013-01"), royAustralia = historicalIssueWaves.find((w) => w.id === "roy-morgan|Australia|2013-01");
const ipQuarter = historicalIssueWaves.find((w) => w.family === "ipsos-monitor" && w.period.basis === "quarter" && w.period.sort === "2012-09");
const ipSameMonth = historicalIssueWaves.find((w) => w.family === "ipsos-monitor" && w.period.basis === "month" && w.period.sort === "2012-09");
const essentialPublication = historicalIssueWaves.find((w) => w.family === "essential" && w.published === "2022-02-21");
const uncoupledIssues = adaptHistory({ 2019: {
  polls: [{ firm: "Essential", date: "2022-02-21", dateStart: "2022-02-16", sample: 1089, sampleEff: 991, published: "2022-02-22", alp: 50 }],
  issues: [essentialPublication, royWorld, royAustralia, ipQuarter, ipSameMonth],
} }, "2019");
assert(uncoupledIssues.every((w) => !w.wave && !w.methodUrl), "source-wave rows never couple to voting polls or one another by a display/period date");
const mappedEssential = uncoupledIssues.find((w) => w.iss?.id === essentialPublication.id);
assert(mappedEssential.n == null && mappedEssential.se == null && mappedEssential.start == null, "Essential's null fieldwork/sample metadata survives Dawn mapping");
const mappedWorld = uncoupledIssues.find((w) => w.iss?.id === royWorld.id);
assert.equal(mappedWorld.iss.batteries[0].id, "open-nomination-world", "Roy Morgan's World row renders its own battery, not Australia's");
const mappedQuarter = uncoupledIssues.find((w) => w.iss?.id === ipQuarter.id);
assert.equal(mappedQuarter.iss.period.basis, "quarter", "an Ipsos pooled quarter never renders its month-ending neighbour");
const issueSummarySource = dawnPolls.slice(dawnPolls.indexOf("const issueBatteryIsPriority="), dawnPolls.indexOf("const historicalIssueSearch="));
const historicalCells = (wave, mode = "ownership") => vm.runInNewContext(`const ISS = ["col", "housing", "health", "immigration", "crime", "economy"], ISSL = { col: "Cost of living", housing: "Housing", health: "Health", immigration: "Immigration", crime: "Crime", economy: "Economy" }, ABBR = { alp: "ALP", lnp: "L/NP", onp: "ON", grn: "GRN" }, CV = { alp: "alp", lnp: "lnp", onp: "on", grn: "grn" }, esc = s => String(s), num = v => String(v), pm = () => "", diffMoe = () => null;${issueSummarySource} historicalIssueCells({iss:${JSON.stringify(wave)}}, ${JSON.stringify(mode)})`, {});
assert.equal(historicalCells(jwsHistory, "priorities").map((c) => c.id).join(","), "col,housing,health,immigration,crime,economy", "historical rows keep the established six named issue columns, not generic reading numbers");
assert(historicalCells(jwsHistory, "priorities").filter((c) => c.html).length >= 4, "JWS maps its real issues into those columns rather than discarding non-top-three batteries");
assert(historicalCells(freshwaterHistory).every((c) => Number.isFinite(c.value) && !c.html.includes("NaN") && !c.html.includes("undefined")), "raw historical shares and leads produce finite summary cells");
assert(historicalCells(freshwaterHistory).every((c) => c.html.includes(`<i>${{ col: "Cost of living", housing: "Housing", health: "Health", immigration: "Immigration", crime: "Crime", economy: "Economy" }[c.id]}</i>`)), "every historical figure cell names its issue like the existing rows");
const dawnPollPayload = JSON.parse(fs.readFileSync(path.join(ROOT, ".build/newtracker/assets/dawn-polls.json"), "utf8"));
assert(dawnPollPayload.polls.filter((p) => p.h !== "AES").every((p) => !p.period && !p.batteries), "ordinary current-term presentation rows never adopt historical period or source-battery records");
const currentAes = dawnPollPayload.polls.filter((p) => p.h === "AES");
assert.equal(currentAes.length, 1, "the one AES supplemental wave is explicit in the current payload");
assert.equal(currentAes[0].period.year, 2025);
assert.equal(currentAes[0].iss.batteries.length, 16, "all 16 native 2025 batteries survive the Dawn trim");
assert.equal(currentAes[0].sampleBases.issues.sampleEff, null, "the aggregate issue report supplies no battery-specific effective n");
assert.equal(currentAes[0].sampleBases.demographics.sampleEff, 1143.2, "the standalone recalled-vote file supplies its own exact effective n");
assert.deepEqual(currentAes[0].p, { alp: 33.5, lnp: 32.1, grn: 12.4, onp: 6.5, oth: 15.5 }, "2025 recalled national primaries");
assert.equal(currentAes[0].i, 54.6, "2025 implied Labor–Coalition 2PP on the 2025 flows");
assert.equal(currentAes[0].flowYear, 2025);
assert.equal(currentAes[0].t ?? null, null, "no published AES two-party figure");
assert.equal(currentAes[0].to ?? null, null, "no ALP–One Nation contest");
assert.equal(currentAes[0].grp.ge.Men, 539.7, "per-group effective n uses the same recalled-vote source base");
assert.notEqual(currentAes[0].grp.sampleEff, 1034.5, "2025 political-interest's separate question base never leaks into recalled votes");
const pairSource = dawnPolls.slice(dawnPolls.indexOf("const SPLITS="), dawnPolls.indexOf("/* issues: who voters rate best"));
const choosePair = vm.runInNewContext(`const PK = ["alp", "lnp", "onp", "grn", "oth"], DATA = {groups: ${JSON.stringify(dawnPollPayload.groups)}}, OFFCUTS = [], offcutSel = {value: ""};
${pairSource}
(p, split) => pairOf(p, split)`, {});
const latestYouGov = dawnPollPayload.polls.find((p) => p.h === "YouGov" && p.d === "2026-12-15");
assert.equal(choosePair(latestYouGov, "age").lab, "18–34 v 50+", "numeric YouGov bands outrank generation cohorts");
assert.equal(choosePair({grp: {d: {generation: latestYouGov.grp.d.generation}}}, "age").lab, "Gen Z v boomers", "generations remain available where a wave lacks matching numeric bands");
const mapped2010 = adaptHistory({2010: cycleSource["2010"]});
const morganRows = mapped2010.filter((p) => p.h === "Roy Morgan" && p.d === "2013-09-06" && p.dem?.age);
assert.equal(morganRows.length, 1, "a wave's grouped age dots become one comparison, not three repeated polls");
assert.equal(morganRows[0].n, 4937, "the whole-poll sample accompanies the common-group row, not a fabricated subgroup n");
const morganPair = choosePair(morganRows[0], "age");
assert(morganPair, "Morgan's common age groups need a numeric comparison; stored groups: " + JSON.stringify(morganRows[0].dem.age));
assert.equal(morganPair.lab, "18–34 v 55+");
assert.equal(morganPair.gap.alp, morganRows[0].dem.age["18–34"].alp.share - morganRows[0].dem.age["55+"].alp.share, "the age contrast subtracts the retained group shares exactly");
const oldAgeDot = cycleSource["2010"].demographics.sets.age["18–34"].dots.find((d) => d[0] === "2013-09-06" && d[2] === "Roy Morgan");
assert.equal(morganRows[0].dem.age["18–34"].onp.share, oldAgeDot[12], "One Nation stays in the generator's third slot");
assert.equal(morganRows[0].dem.age["18–34"].grn.share, oldAgeDot[13], "Greens stay in the generator's fourth slot");
assert(morganRows[0].links.some((l) => l.href.includes("5169-")), "the Morgan demographic row retains its archived release 5169");
assert.equal(morganRows[0].methodMode, "SMS, online, and telephone");
assert(!morganRows[0].historyNote.startsWith("Published primary shares"), "harmonised historic bands are not labelled as directly published tables");
const leader = mapped2010.find((p) => p.h === "Newspoll" && p.d === "2013-09-05" && p.ap);
const leaderPoll = cycleSource["2010"].polls.find((p) => p.firm === "Newspoll" && p.date === "2013-09-05");
assert(leader && leaderPoll, "the exact historical leadership/poll wave exists");
assert.equal(leader.c, leaderPoll.client, "leadership inherits the matching wave's client");
assert(leader.links.some((l) => l.href === (leaderPoll.url || leaderPoll.releaseUrl)), "leadership retains the primary wave's release evidence");
// One survey, one sample: the leadership questions were put to the same respondents
// as the voting intention, so the row reads that wave's stated sample (and says so by
// carrying the wave's key); a facet that states its own sample keeps it.
assert.equal(leader.n, leaderPoll.n ?? leaderPoll.sample ?? null, "leadership reads the same survey's stated sample");
assert.equal(leader.wave, mapped2010.find((p) => p.h === "Newspoll" && p.d === "2013-09-05" && p.p && !p.ap)?.k ?? leader.wave, "leadership is linked to its voting-intention wave");
const unmatchedLeader = adaptHistory({2010: {approval: [{firm: "Newspoll", date: "1913-09-05"}]}})[0];
assert.equal(unmatchedLeader.c ?? null, null, "unmatched leadership never borrows a publisher from another wave");
assert.equal(unmatchedLeader.links ?? null, null, "unmatched leadership never borrows a source URL");
const multiDimWaves = Object.entries(cycleSource).flatMap(([year, src]) => {
  const found = new Map();
  for (const [dim, sets] of Object.entries(src.demographics?.sets || {})) for (const series of Object.values(sets)) for (const dot of series.dots || []) {
    const key = dot[2] + "|" + dot[0], wave = found.get(key) || {year, house: dot[2], date: dot[0], dims: new Set()};
    wave.dims.add(dim); found.set(key, wave);
  }
  return [...found.values()];
});
const multiDim = multiDimWaves.find((w) => w.dims.size > 1);
assert(multiDim, "the historical data contains a wave with several demographic dimensions");
const multiDimRows = adaptHistory({[multiDim.year]: cycleSource[multiDim.year]}, multiDim.year)
  .filter((p) => p.dem && p.h === multiDim.house && p.d === multiDim.date);
assert.equal(multiDimRows.length, 1, "all demographic dimensions for a wave occupy one ledger record");
for (const dim of multiDim.dims) assert(multiDimRows[0].dem[dim], `the combined row retains its ${dim} groups`);
process.env.RM_LIB = "1";
const { undecidedFromPdfText } = await import("./extract-roymorgan.mjs");
assert.equal(undecidedFromPdfText("This week 6.5% (unchanged) of those surveyed can’t say who they would vote for."), 6.5, "PDF table text supplies the latest undecided figure");
const latestMorgan = JSON.parse(fs.readFileSync(path.join(ROOT, "data/polls.json"), "utf8")).polls.find((p) => p.pollster === "Roy Morgan" && p.date === "2026-12-13");
assert.equal(latestMorgan.undecided, 6.5, "the latest Roy Morgan row carries the PDF's undecided share");

assert(dawnPolls.includes("root:$('#cycle-pick'),summary:cyclePhrase"), "the term filter reads as a phrase in the dek, not a control-row pill");
assert(dawnPolls.includes("current.textContent='next'"), "the menu names the current term next");
assert(dawnPolls.includes("data-sort=\"${key}\""), "Dawn table headers sort on click");

const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
assert(CHROME, "Set CHROME for the historical archive browser regression");
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  if (p.includes("..")) { res.writeHead(400); res.end(); return; }
  if (p.endsWith("/")) p += "index.html";
  const file = path.join(ROOT, p);
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const port = server.address().port;
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox", "--disable-background-networking"] });
const errors = [];
try {
  const page = settled(await browser.newPage());
  page.setDefaultTimeout(45000);
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.setViewport({ width: 1280, height: 850 });
  await page.goto(`http://127.0.0.1:${port}/polls/`, { waitUntil: "networkidle0", timeout: 90000 });
  await page.waitForSelector("#cycle-pick .fd-text");
  assert.equal(await page.$eval("#cycle-pick .fd-text", (e) => e.textContent), "next federal election", "the current term reads as the next federal election");
  assert.equal(await page.$eval("#cycle-for", (e) => e.textContent), "For the");
  assert(await page.$eval(".dek", (e) => e.contains(document.querySelector("#cycle-pick"))), "the term filter sits in the dek's sentence");
  assert.equal(await page.$eval("#cycle option[value=current]", (o) => o.textContent), "next", "the menu names the current term next");
  assert.deepEqual(await page.$$eval("#cycle option", (os) => os.slice(0, 4).map((o) => o.value)), ["current", "all", "2022", "2019"], "all follows next, ahead of every historical term");
  const dateShown = () => page.$eval("#sort-by .vote-label", (e) => e.textContent);
  assert.equal(await dateShown(), "fieldwork date", "fieldwork is the initial sort, before any user choice");
  assert(await page.$$eval("#cycle option", (os) => os.some((o) => o.textContent === "2025")), "2025 is a visible election-cycle option");
  assert(await page.$$eval("#tabs button", (bs) => bs.length > 2), "Dawn’s current term keeps every facet");
  assert.equal(await page.$eval("#house option[value=YouGov]", (o) => o.textContent), "YouGov", "YouGov's own polls are labelled simply YouGov");
  assert.equal(await page.$eval("#house-pop", (p) => p.getAttribute("aria-multiselectable")), "true", "the pollster listbox declares multiple selection");
  const openHouses = () => page.$eval("#house", (s) => s.closest(".pick").querySelector(".fd-trigger").click());
  const tickedHouses = () => page.$$eval('#house-pop [role="option"][aria-selected="true"]', (os) => os.map((o) => o.dataset.value).sort());
  await openHouses();
  await page.click('#house-pop [data-value="YouGov"]');
  await page.click('#house-pop [data-value="Essential"]');
  await page.waitForFunction(() => {
    const names = new Set([...document.querySelectorAll("tr.poll .expand")].map((e) => e.textContent));
    return names.size === 2 && names.has("YouGov") && names.has("Essential");
  });
  assert.deepEqual(await tickedHouses(), ["Essential", "YouGov"], "two pollsters stay ticked together");
  assert.equal(await page.$eval("#house-pop", (p) => p.hidden), false, "the menu stays open between pollster choices");
  await page.click('#house-pop [data-value="Essential"]');
  await page.waitForFunction(() => {
    const names = [...document.querySelectorAll("tr.poll .expand")];
    return names.length > 0 && names.every((e) => e.textContent === "YouGov");
  });
  assert.deepEqual(await tickedHouses(), ["YouGov"], "ticking a selected pollster removes only that pollster");
  await page.click('#house-pop [data-value=""]');
  assert.deepEqual(await tickedHouses(), [""], "all pollsters clears the set and becomes the selected option");
  await page.click('#house-pop [data-value="Roy Morgan"]');
  await page.click('#house-pop [data-value="Roy Morgan (SMS)"]');
  await page.click('#house-pop [data-value="Roy Morgan (pooled)"]');
  assert.equal(await page.$eval("#house", (s) => s.closest(".pick").querySelector(".fd-text").textContent), "Roy Morgan+", "selected series of the one firm collapse to firm-plus in the trigger");
  await page.setViewport({ width: 390, height: 850 });
  assert.equal(await page.$eval("#house", (s) => s.closest(".pick").querySelector(".fd-text").textContent), "Roy Morgan+", "the compact phone trigger uses firm-plus rather than a pollster count");
  await page.setViewport({ width: 1280, height: 850 });
  await page.click('#house-pop [data-value="YouGov"]');
  assert.equal(await page.$eval("#house", (s) => s.closest(".pick").querySelector(".fd-text").textContent), "Roy Morgan+, YouGov", "the full summary names each selected firm once");
  await page.setViewport({ width: 390, height: 850 });
  assert.equal(await page.evaluate(() => pollsterPhraseShort([...document.querySelector("#house").options].map((o) => ({ value: o.value, label: o.textContent, short: o.dataset.short })))), "2 pollsters", "the compact summary counts firms rather than four selected series");
  await page.setViewport({ width: 1280, height: 850 });
  await page.click('#house-pop [data-value="Roy Morgan (SMS)"]');
  for (const house of ["YouGov (pooled)", "Resolve (pooled)", "RedBridge/Accent", "RedBridge/Accent (MRP)", "DemosAU (MRP)", "Freshwater"])
    await page.click(`#house-pop [data-value="${house}"]`);
  assert.equal(await page.evaluate(() => pollsterPhrase([...document.querySelector("#house").options].map((o) => ({ value: o.value, label: o.textContent, short: o.dataset.short })))), "Roy Morgan+, YouGov+, Resolve+, RedBridge/Accent+, DemosAU, Freshwater", "the full summary abbreviates every selected firm");
  assert.equal(await page.evaluate(() => pollsterPhraseShort([...document.querySelector("#house").options].map((o) => ({ value: o.value, label: o.textContent, short: o.dataset.short })))), "6 pollsters", "the compact summary counts six firms across nine series");
  await page.setViewport({ width: 1024, height: 850 });
  await page.waitForFunction(() => document.querySelector("#house").closest(".pick").querySelector(".fd-text").textContent === "6 pollsters");
  assert.equal(await page.evaluate(() => pollsterNeedsCompact()), true, "the compact decision still recognises that the full label would exceed the current row");
  assert(await page.evaluate(() => {
    const centres = [...document.querySelector(".ctl").children].filter((e) => e.getClientRects().length && !e.classList.contains("count")).map((e) => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; });
    return Math.max(...centres) - Math.min(...centres) < 1;
  }), "the compact label keeps the search, pollster and sort controls on one row");
  await page.setViewport({ width: 1280, height: 850 });
  await page.click('#house-pop [data-value=""]');
  await openHouses();
  await page.select("#cycle", "1940");
  await page.$eval("#tabs button[data-f=leaders]", (b) => b.click());
  await page.waitForFunction(() => document.body.dataset.f === "leaders" && document.querySelectorAll('tr.poll[data-poll^="1940|leader|APOP Gallup"]').length === 3);
  assert.deepEqual(await page.$$eval('tr.poll[data-poll^="1940|leader|APOP Gallup"]', (rows) => rows.map((r) => r.dataset.poll.split("|")[3]).sort()), ["1942-08-01", "1942-12-15", "1943-08-15"], "the earliest rendered polls are the three national Curtin waves");
  await page.$eval('tr.poll[data-poll="1940|leader|APOP Gallup|1942-08-01|0"] .expand', (b) => b.click());
  await page.waitForFunction(() => {
    const row = document.querySelector('tr.poll[data-poll="1940|leader|APOP Gallup|1942-08-01|0"]');
    return row?.nextElementSibling?.querySelector('a[href="https://trove.nla.gov.au/newspaper/article/245198753"]');
  });
  assert(await page.$eval('tr.poll[data-poll="1940|leader|APOP Gallup|1942-08-01|0"]', (row) => row.nextElementSibling.querySelector('a[href="https://trove.nla.gov.au/newspaper/article/245198753"]')?.textContent.startsWith("The Herald, 10 August 1942")), "the August 1942 expanded poll links its exact Trove article");
  await page.select("#cycle", "current");
  await page.$eval("#tabs button[data-f=primary]", (b) => b.click());
  await page.waitForFunction(() => document.querySelector("#cycle-pick .fd-text").textContent === "next federal election" && document.body.dataset.f === "primary");
  await page.select("#house", "YouGov");
  await sortBy(page, "publication");
  await page.$eval("#q", (el) => { el.value = "YouGov"; el.dispatchEvent(new Event("input", { bubbles: true })); });
  await page.waitForFunction(() => document.querySelectorAll("tr.poll").length > 0 && [...document.querySelectorAll("tr.poll .expand")].every((el) => el.textContent === "YouGov"));
  await page.select("#cycle", "2022");
  await page.waitForFunction(() => document.querySelector("#cycle-pick .fd-text").textContent === "2025 federal election" && !document.querySelector("#list").textContent.includes("Loading historical"));
  assert.deepEqual(await page.evaluate(() => ({ house: document.querySelector("#house").value, sort: document.querySelector("#sort-by .vote-label").textContent, query: document.querySelector("#q").value })), { house: "YouGov", sort: "publication date", query: "YouGov" }, "choosing an election keeps the pollster, date basis and search");
  await page.waitForFunction(() => {
    const rows = [...document.querySelectorAll("tr.poll .expand")];
    return rows.length > 0 && rows.every((el) => el.textContent === "YouGov");
  });
  assert(await page.$$eval("tr.poll .expand", (els) => els.length > 0 && els.every((el) => el.textContent === "YouGov")), "the 2022–25 rows are still filtered to YouGov");
  assert(await page.$eval("#list table:not(.ref-ledger) .headings", (el) => el.textContent.includes("Published")), "publication remains the column's date basis after the cycle change");
  await sortBy(page, "fieldwork");
  assert.deepEqual(await page.evaluate(() => ({ cycle: document.querySelector("#cycle").value, house: document.querySelector("#house").value, query: document.querySelector("#q").value })), { cycle: "2022", house: "YouGov", query: "YouGov" }, "changing the date basis keeps the cycle, pollster and search");
  await page.select("#cycle", "current");
  await page.waitForFunction(() => document.querySelector("#cycle-pick .fd-text").textContent === "next federal election");
  assert.deepEqual(await page.evaluate(() => ({ house: document.querySelector("#house").value, sort: document.querySelector("#sort-by .vote-label").textContent, query: document.querySelector("#q").value })), { house: "YouGov", sort: "fieldwork date", query: "YouGov" }, "returning to the current cycle keeps the other filters");
  await page.select("#house", "");
  await page.$eval("#q", (el) => { el.value = ""; el.dispatchEvent(new Event("input", { bubbles: true })); });
  await page.waitForFunction(() => !document.querySelector("#q").value);
  await page.$eval("#q", (el) => { el.value = "2010"; el.dispatchEvent(new Event("input", { bubbles: true })); });
  await page.waitForFunction(() => document.querySelector("#cycle").value === "all" && document.querySelector("#q").value === "2010" && !document.querySelector("#list").textContent.includes("Loading historical"));
  assert.equal(await page.$eval("#cycle-pick .fd-text", (e) => e.textContent), "all federal elections (since 1943)", "typing a historical year opens all terms with the query intact");
  await page.$eval("#q", (el) => { el.value = "2026"; el.dispatchEvent(new Event("input", { bubbles: true })); });
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 250)));
  assert.equal(await page.$eval("#cycle", (e) => e.value), "all", "a later current-year search does not bounce the reader out of all terms");
  await page.$eval("#q", (el) => { el.value = ""; el.dispatchEvent(new Event("input", { bubbles: true })); });
  await page.waitForFunction(() => !document.querySelector("#q").value);
  /* the pollster filter lists series, not name strings (owner's call, 20 Dec 2026): Newspoll is one brand
     across its firms, each row naming the firm that ran it; an absent pollster still resets to all */
  await page.select("#house", "Newspoll");
  await page.select("#cycle", "2019");
  await page.waitForFunction(() => document.querySelector("#cycle-pick .fd-text").textContent === "2022 federal election" && !document.querySelector("#list").textContent.includes("Loading historical"));
  const historicalHouses = await page.$$eval("#house option", (options) => options.map((option) => option.value));
  assert(historicalHouses.includes("Newspoll") && !historicalHouses.includes("Newspoll-YouGov"), "the 2019–22 Newspolls sit under the one Newspoll entry");
  assert.equal(await page.$eval("#house", (select) => select.value), "Newspoll", "the brand stays chosen across the term change");
  assert(await page.$$eval("tr.poll", (rows) => rows.length > 0 && rows.every((row) => row.querySelector(".expand").textContent === "Newspoll" && /run by YouGov/.test(row.querySelector("th small")?.textContent || ""))), "each 2019–22 Newspoll row names the brand and the firm that ran it");
  await page.select("#cycle", "current");
  await page.waitForFunction(() => document.querySelector("#cycle-pick .fd-text").textContent === "next federal election");
  assert(await page.$$eval("tr.poll th small", (els) => els.length > 0 && els.every((e) => /run by Pyxis/.test(e.textContent))), "this term's Newspolls are Pyxis's");
  await page.select("#house", "Spectre Strategy");
  await page.select("#cycle", "2019");
  await page.waitForFunction(() => document.querySelector("#cycle-pick .fd-text").textContent === "2022 federal election" && !document.querySelector("#list").textContent.includes("Loading historical"));
  assert.equal(await page.$eval("#house", (select) => select.value), "", "an unavailable pollster resets to all instead of producing an empty table");
  await page.select("#cycle", "all");
  await page.waitForFunction(() => !document.querySelector("#list").textContent.includes("Loading historical") && [...document.querySelectorAll("#house option")].some((o) => o.value === "Nielsen"));
  const allHouses = await page.$$eval("#house option", (os) => Object.fromEntries(os.map((o) => [o.value, o.textContent])));
  for (const gone of ["Morgan", "Roy Morgan (second series)", "ACNielsen", "McNair Anderson", "Galaxy", "Resolve Strategic", "Freshwater Strategy", "RedBridge Group", "Newspoll-YouGov"])
    assert(!(gone in allHouses), `${gone} is merged into its current name on All`);
  assert.match(allHouses["Nielsen"], /^Nielsen \(1975, 1987–2014; McNair Anderson to July 1987, AGB McNair to May 1997, owned by Nielsen from 1994, ACNielsen to August 2007\)$/, "a renamed house shows its years and its former name");
  assert.equal(allHouses["Roy Morgan"], "Roy Morgan (1973–; published as Morgan Gallup to April 1992)", "a currently releasing house has no end year, and Roy Morgan's names its poll's earlier title");
  assert.equal(allHouses["Saulwick"], "Saulwick (1973–94)", "an inactive house retains its closed range");
  assert.match(allHouses["Gallup"], /^Gallup \(1943–8\d; run by Roy Morgan to June 1973, then by McNair Anderson\)$/, "the papers' Gallup Poll is one entry that names both operators without implying a rename");
  assert(!("AGB McNair" in allHouses), "McNair Anderson and AGB McNair sit in the Nielsen entry, as Galaxy does in YouGov Galaxy");
  assert.match(allHouses["YouGov Galaxy"], /^YouGov Galaxy \(2004–19; Galaxy to December 2017, then owned by YouGov\)$/, "Galaxy's own polls name the firm's later owner");
  assert.match(allHouses["RedBridge/Accent"], /; RedBridge Group to February–March 2025\)$/, "a former name says when it was last used");
  assert.match(allHouses["YouGov"], /^YouGov \(2017, 2023–\d*\)$/, "YouGov's All-elections entry keeps only its active years");
  assert.match(allHouses["Newspoll"], /^Newspoll \(1985–\d*; run by Newspoll Market Research to June 2015, by Galaxy and YouGov to July 2023, then by Pyxis\)$/, "the Newspoll entry names the firms that ran it without implying a rename");
  assert(allHouses["YouGov"] && allHouses["uComms"] && allHouses["ReachTEL"], "YouGov's own polls, uComms and ReachTEL stay their own entries");
  assert(allHouses["Ipsos (Fairfax)"] && allHouses["Ipsos (online and phone)"], "Fairfax's telephone Ipsos and the later mixed-mode polls are separate entries");
  for (const [house, closed] of [["Newspoll", /^Newspoll \(1985–\d*\)$/], ["Nielsen", /^Nielsen \(1975, 1987–2014\)$/]]) {
    await page.select("#house", house);
    assert.match(await page.$eval("#house", (s) => s.closest(".pick").querySelector(".fd-text").textContent), closed, `${house}'s closed filter keeps the years but not the firm description`);
    await page.$eval("#house", (s) => s.closest(".pick").querySelector(".fd-trigger").click());
    assert.equal(await page.$eval(`#house-pop [data-value="${house}"]`, (o) => o.textContent.trim()), allHouses[house], `${house}'s menu entry keeps its firm description`);
    await page.$eval("#house", (s) => s.closest(".pick").querySelector(".fd-trigger").click());
  }
  assert.deepEqual(await page.$$eval("tr.poll .expand", (els) => [...new Set(els.map((e) => e.textContent))].sort()), ["ACNielsen", "AGB McNair", "McNair Anderson", "Nielsen"], "the Nielsen entry takes in the whole line, each row under the name of its day");
  await page.select("#house", "");
  await page.$eval("#q", (el) => { el.value = "ACNielsen"; el.dispatchEvent(new Event("input", { bubbles: true })); });
  /* the table redraws a moment after typing: wait for the names a search should leave, and say what was there if they never come */
  const names = () => page.$$eval("tr.poll .expand", (els) => [...new Set(els.map((e) => e.textContent))].sort());
  const settles = async (want, why) => { await page.waitForFunction((w) => JSON.stringify([...new Set([...document.querySelectorAll("tr.poll .expand")].map((e) => e.textContent))].sort()) === w, { timeout: 5000 }, JSON.stringify(want)).catch(() => {}); assert.deepEqual(await names(), want, why); };
  await settles(["ACNielsen", "AGB McNair", "McNair Anderson", "Nielsen"], "searching a former name finds the whole line, and only it");
  /* Gallup (owner's call, 20 Dec 2026): never named without the firm that ran it, and Roy Morgan's rival poll is Roy Morgan's */
  const search = (q) => page.$eval("#q", (el, value) => { el.value = value; el.dispatchEvent(new Event("input", { bubbles: true })); }, q);
  await search("");
  await page.waitForFunction(() => document.querySelectorAll("tr.poll").length > 3000);
  await page.select("#house", "Gallup");
  await settles(["Gallup (McNair Anderson)", "Gallup (Roy Morgan)"], "the Gallup entry holds both firms' rows, each naming its firm");
  await page.waitForFunction(() => !document.querySelector("#list .shut"));
  assert(await page.$$eval("tr.poll .expand", (els) => els.every((e) => e.getClientRects().length === 1 && e.getBoundingClientRect().height < 24)), "a Gallup name fits its column on one line at 1280px");
  assert.match(await page.$eval("#house", (s) => s.closest(".pick").querySelector(".fd-text").textContent), /^Gallup \(1943–8\d\)$/, "Gallup's closed filter keeps its years and leaves both firms' names to the opened menu");
  await page.select("#house", "Roy Morgan");
  await settles(["Roy Morgan"], "no row reads Morgan (second series)");
  assert(await page.$$eval("tr.poll", (rows) => ["telephone", "face-to-face"].every((mode) => rows.filter((r) => r.querySelector("td.sample small")?.textContent.endsWith(mode)
    && r.querySelector(".expand").getAttribute("aria-label").endsWith(`, ${mode}, details`)).length > 20)), "Roy Morgan's side-by-side polls of 1996-98 say how each was taken, beside the sample and to a screen reader");
  assert.deepEqual(await page.$$eval("tr.poll th small", (els) => [...new Set(els.map((e) => e.textContent))].filter((t) => /phone|face|online|sms|mail/i.test(t))), [], "and never where the client goes (Josh, 29 Dec 2026)");
  assert(await page.$$eval("tr.poll td.sample small", (els) => els.filter((e) => /telephone|face-to-face/.test(e.textContent)).every((e) => e.getClientRects().length === 1 && e.getBoundingClientRect().height < 20 && e.scrollWidth <= e.clientWidth)), "on one line, so no row grows");
  await page.select("#house", "");
  await search("gallup");
  await settles(["Gallup (McNair Anderson)", "Gallup (Roy Morgan)", "Roy Morgan"], "searching Gallup also finds the Morgan Gallup Poll");
  assert(await page.$$eval("tr.poll", (rows) => rows.filter((r) => r.querySelector(".expand").textContent === "Roy Morgan").length < 500), "but not Roy Morgan's later polls");
  await search("mcnair anderson");
  await settles(["ACNielsen", "AGB McNair", "Gallup (McNair Anderson)", "McNair Anderson", "Nielsen"], "searching McNair Anderson finds its Gallup polls, its own, and the line it became");
  await search("");
  await page.waitForFunction(() => document.querySelectorAll("tr.poll").length > 3000);
  await page.setViewport({ width: 390, height: 850 });
  await page.select("#cycle", "1996");
  await page.waitForFunction(() => document.querySelector("#cycle").value === "1996" && [...document.querySelectorAll("tr.poll")].length > 100 && [...document.querySelectorAll("tr.poll")].length < 1000);
  assert(await page.$$eval("tr.poll", (rows) => { const m = rows.filter((r) => r.querySelector(".expand").textContent === "Roy Morgan" && r.querySelector(".short-date").textContent.includes("Sep")); return m.length > 4 && m.every((r) => /(telephone|face-to-face)$/.test(r.querySelector(".short-sample").textContent.trim())); }), "a phone's rows say it too");
  await page.setViewport({ width: 1280, height: 850 });
  await page.select("#cycle", "all");
  await page.waitForFunction(() => document.querySelectorAll("tr.poll").length > 3000);
  await page.$eval("#q", (el) => { el.value = ""; el.dispatchEvent(new Event("input", { bubbles: true })); });
  await page.setViewport({ width: 390, height: 850 });
  await page.select("#house", "Nielsen");
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "a long series label does not overflow at 390px");
  assert(await page.$eval("#house", (s) => { const t = s.closest(".pick").querySelector(".fd-trigger"), r = t.getBoundingClientRect(); return r.right <= window.innerWidth && t.scrollWidth <= t.clientWidth + 1; }), "the pollster trigger fits at 390px");
  await page.$eval("#house", (s) => s.closest(".pick").querySelector(".fd-trigger").click());
  assert(await page.$eval("#house-pop", (p) => { const r = p.getBoundingClientRect(); return !p.hidden && r.left >= 0 && r.right <= window.innerWidth; }), "the open pollster list fits at 390px");
  await page.$eval("#house", (s) => s.closest(".pick").querySelector(".fd-trigger").click());
  await page.setViewport({ width: 1280, height: 850 });
  await page.select("#house", "");
  await page.select("#cycle", "current");
  await page.waitForFunction(() => document.querySelector("#cycle-pick .fd-text").textContent === "next federal election" && document.body.dataset.f === "primary");
  await page.setViewport({ width: 390, height: 850 });
  await page.$eval("#tabs button[data-f=twopp]", (b) => b.click());
  await page.waitForFunction(() => document.querySelector("#rival").getClientRects().length > 0);
  assert.equal(await page.$eval("#method-key", (e) => e.textContent), "Share preferring Labor versus the Coalition, after preferences are distributed according to the preference flows at the last election", "the current phone Coalition subtitle names the matchup and last election's flows");
  assert(await page.$$eval("#list td.value .f > i", (els) => els.every((e) => e.textContent === "lean" || e.textContent === "house")), "no v L/NP or v ON label remains in the figure rows");
  const rivalStyle = await page.$eval("#rival", (b) => ({ text: b.textContent.trim(), name: b.querySelector('[data-rival-name]').textContent, color: getComputedStyle(b).color, radius: getComputedStyle(b).borderRadius, background: getComputedStyle(b).backgroundColor, dot: getComputedStyle(b, "::before").display, glyph: getComputedStyle(b.querySelector('span[aria-hidden]')).display }));
  assert.equal(rivalStyle.name, "the Coalition");
  assert.equal(rivalStyle.color, "rgb(42, 92, 180)", "the phone rival name takes the Coalition colour");
  assert.equal(rivalStyle.radius, "0px", "the phone switch has no pill");
  assert.equal(rivalStyle.background, "rgba(0, 0, 0, 0)", "the phone switch has no tinted pill background");
  assert.equal(rivalStyle.dot, "none", "the phone switch drops the party dot");
  assert.notEqual(rivalStyle.glyph, "none", "the phone switch shows the switch glyph");
  assert(rivalStyle.text.includes("⇄"), "the phone switch has exactly one switch glyph");
  assert.equal(await page.$eval("#basis-toggle [data-basis-name]", (e) => e.textContent), "Implied 2PP");
  assert.equal(await page.$eval("#rival-prefix", (e) => e.textContent), "Labor versus", "the compact contest label spells out versus");
  assert(await page.$eval(".rival-pick", (e) => {
    const prefix = document.createRange();
    prefix.selectNodeContents(document.querySelector("#rival-prefix"));
    return document.querySelector("#rival").getBoundingClientRect().left - prefix.getBoundingClientRect().right <= 4.5;
  }), "the rival name stays one ordinary word-space from versus");
  assert.equal(await page.$eval("#basis-comma", (e) => e.hidden), false, "the compact basis switch carries its comma");
  const switchOrder = await page.evaluate(() => {
    const basis = document.querySelector("#basis-toggle"), rival = document.querySelector("#rival");
    const a = basis.getBoundingClientRect(), b = rival.getBoundingClientRect();
    return { sameLine: Math.abs(a.top - b.top) < 2, basisFirst: a.right <= b.left, text: basis.textContent.includes("⇄"), radius: getComputedStyle(basis).borderRadius, background: getComputedStyle(basis).backgroundColor };
  });
  assert(switchOrder.sameLine && switchOrder.basisFirst, "phone order is Implied 2PP then Labor v Coalition on the same control line");
  assert(switchOrder.text && switchOrder.radius === "0px" && switchOrder.background === "rgba(0, 0, 0, 0)", "the basis switch is plain text and a switch glyph, not a segmented pill");
  await page.click("#basis-toggle");
  assert.equal(await page.$eval("#basis-toggle [data-basis-name]", (e) => e.textContent), "Published 2PP");
  assert.equal(await page.$eval("#basis-toggle", (b) => b.getAttribute("aria-checked")), "true");
  assert.equal(await page.$eval("#basis-toggle", (b) => b.textContent.trim()), "Published 2PP ⇄,", "the comma comes after the switch glyph");
  assert.equal(await page.$eval("#method-key", (e) => e.textContent), "Share preferring Labor versus the Coalition, as published by the pollster, after preferences are distributed wholly or partly (except in the case of YouGov) according to respondent-allocated preference flows", "the current phone published Coalition subtitle names the pollster and both flow bases");
  assert(await page.$eval("#basis-toggle", (b) => b.textContent.includes("⇄")), "the basis flip keeps its switch glyph");
  await page.setViewport({ width: 1280, height: 850 });
  assert.equal(await page.$eval("#method-key", (e) => e.textContent), "Share preferring Labor versus its two major rivals, as published by the pollster, after preferences are distributed wholly or partly (except in the case of YouGov) according to respondent-allocated preference flows", "the wide published subtitle names both rivals and respondent-allocated flows");
  await page.setViewport({ width: 390, height: 850 });
  await page.waitForFunction(() => document.querySelector("#rival").getClientRects().length > 0);
  await page.click("#rival");
  assert.equal(await page.$eval("#rival [data-rival-name]", (e) => e.textContent), "One Nation");
  assert.equal(await page.$eval("#method-key", (e) => e.textContent), "Share preferring Labor versus One Nation, as published by the pollsters, after preferences are distributed according to respondent-allocated preference flows", "the current phone published One Nation subtitle names the pollsters and allocated flows");
  await page.click("#basis-toggle");
  assert.equal(await page.$eval("#basis-toggle [data-basis-name]", (e) => e.textContent), "Implied 2PP");
  assert.equal(await page.$eval("#method-key", (e) => e.textContent), "Share preferring Labor versus One Nation, after preferences are distributed according to preference-flow estimates (see votes)", "the current phone One Nation subtitle names the matchup and estimated flows");
  assert.equal(await page.$eval("#method-key em", (e) => e.textContent), "votes", "votes is italicised in the One Nation subtitle");
  assert.equal(await page.$eval("#rival", (b) => getComputedStyle(b).color), "rgb(220, 106, 22)", "the phone rival name follows One Nation's colour");
  assert(await page.$eval("#rival", (b) => b.textContent.includes("Coalition") === false && b.textContent.includes("⇄")), "a contest flip changes only the name, not the switch glyph");
  await page.click("#rival");
  await page.$eval("#tabs button[data-f=primary]", (b) => b.click());
  await page.setViewport({ width: 1280, height: 850 });
  assert.equal(await page.$eval("#rival span[aria-hidden]", (e) => getComputedStyle(e).display), "none", "the desktop pill keeps no extra glyph");
  assert.equal(await page.$eval("#rival", (b) => getComputedStyle(b, "::before").display), "block", "the desktop form keeps its party dot");
  await page.$eval("#tabs button[data-f=twopp]", (b) => b.click());
  assert.equal(await page.$eval("#basis-comma", (e) => e.hidden), true, "the comma is absent in the wide two-contest layout");
  assert.equal(await page.$eval("#rival-prefix", (e) => e.textContent), "Labor v", "wide screens keep the short contest prefix");
  assert.equal(await page.$eval("#rival [data-rival-name]", (e) => e.textContent), "Coalition", "wide screens keep Coalition without the article");
  assert(await page.$eval(".rival-pick", (e) => e.hidden), "the wide two-contest layout has no rival switch");
  assert.equal(await page.$eval("#method-key", (e) => e.textContent), "Share preferring Labor versus its two major rivals, after preferences are distributed (against the Coalition according to the preference flows at the last election; against One Nation according to preference-flow estimates (see votes))", "the wide implied subtitle keeps each rival's own flow basis");
  assert.equal(await page.$eval("#method-key em", (e) => e.textContent), "votes", "the wide implied subtitle retains italic votes");
  assert.equal(await page.$eval("#basis-toggle [data-basis-name]", (e) => e.textContent), "Implied 2PP");
  assert(await page.$$eval("#list td.value .lab", (els) => els.length > 0 && els.every((e) => {
    if (!/^published /.test(e.textContent)) return true;
    const dashes = [...e.closest(".readout.tp-pair").children].filter((x) => x.classList.contains("tp-dash"));
    const ink = document.createRange();
    ink.selectNodeContents(e);
    const gap = dashes[1].getBoundingClientRect().left - ink.getBoundingClientRect().right;
    return dashes.length === 2 && gap < 0.75 && dashes.every((d) => {
      const a = dashes[0].getBoundingClientRect(), b = d.getBoundingClientRect();
      return Math.abs(a.left + a.width / 2 - b.left - b.width / 2) < 0.75;
    });
  })), "main and published en dashes line up on the same desktop centre line");
  const mainSpacing = await page.evaluate(() => {
    const pair = document.querySelector("#list .tp-pair"), number = pair.querySelector("b.tp-left"), dash = pair.querySelector(":scope > .tp-dash:not(.lab)"), ink = document.createRange();
    ink.selectNodeContents(number);
    return { alignment: getComputedStyle(number).textAlign, gap: dash.getBoundingClientRect().left - ink.getBoundingClientRect().right };
  });
  assert.equal(mainSpacing.alignment, "right", "the main figure's left number is right-aligned against its dash");
  assert.equal(mainSpacing.gap, 0, "no space opens between the main figure and its en dash");
  const prefixPlacement = await page.$eval("#list td.value .lab.tp-left", (el) => {
    const prefix = el.querySelector(".pub-prefix").getBoundingClientRect(), cell = el.getBoundingClientRect();
    return Math.abs(prefix.left - cell.left);
  });
  assert(prefixPlacement < 0.75, "published remains left-aligned, independently of the centred numeric pair");
  const abbreviation = await page.evaluate(() => {
    const el = document.querySelector("#list td.value .lab.tp-left");
    el.style.width = "60px";
    el.style.justifySelf = "end";
    fitPublishedLabels();
    const shortened = { long: el.querySelector(".pub-long").hidden, short: el.querySelector(".pub-short").hidden };
    const ink = document.createRange();
    ink.selectNodeContents(el);
    const dash = el.closest(".tp-pair").querySelector(":scope > .tp-dash.lab");
    const gap = dash.getBoundingClientRect().left - ink.getBoundingClientRect().right;
    el.style.width = "";
    el.style.justifySelf = "";
    fitPublishedLabels();
    return { shortened, gap, restoredLong: !el.querySelector(".pub-long").hidden };
  });
  assert(abbreviation.shortened.long && !abbreviation.shortened.short && abbreviation.restoredLong, "published abbreviates on wrap or overlap, never merely a large justified gap");
  assert.equal(abbreviation.gap, 0, "the abbreviated number stays flush with the en dash");
  const overlapAbbreviation = await page.evaluate(() => {
    const el = document.querySelector("#list td.value .lab.tp-left");
    /* far enough to reach the figure, however wide this row's figure leaves the space before it */
    const prefix = el.querySelector(".pub-prefix"), words = document.createRange(), figure = document.createRange();
    words.selectNodeContents(prefix.querySelector(".pub-long"));
    figure.selectNodeContents(el);
    figure.setStartAfter(prefix);
    const room = figure.getBoundingClientRect().left - words.getBoundingClientRect().right;
    prefix.style.transform = `translateX(${Math.max(0, room) + 10}px)`;
    fitPublishedLabels();
    const shortVisible = !el.querySelector(".pub-short").hidden;
    el.querySelector(".pub-prefix").style.transform = "";
    fitPublishedLabels();
    return { shortVisible, restored: !el.querySelector(".pub-long").hidden };
  });
  assert(overlapAbbreviation.shortVisible && overlapAbbreviation.restored, "pushing the number into its dash counts as overflow too");
  await page.setViewport({ width: 800, height: 850 });
  await page.waitForFunction(() => !document.querySelector(".rival-pick").hidden);
  await page.click("#basis-toggle");
  assert.equal(await page.$eval("#list tr.poll[data-poll^=yougov] .lab.tp-left .pub-long", (e) => e.textContent), "implied", "published mode labels Coalition implied figures as implied");
  assert.equal(await page.$eval("#list tr.poll[data-poll^=yougov] .lab.tp-left .pub-short", (e) => e.textContent), "imp.", "implied's overflow abbreviation is imp.");
  const impliedOverflow = await page.$eval("#list tr.poll[data-poll^=yougov] .lab.tp-left", (el) => {
    el.style.width = "60px";
    el.style.justifySelf = "end";
    fitPublishedLabels();
    const shortVisible = !el.querySelector(".pub-short").hidden;
    el.style.width = "";
    el.style.justifySelf = "";
    fitPublishedLabels();
    return { shortVisible, restored: !el.querySelector(".pub-long").hidden };
  });
  assert(impliedOverflow.shortVisible && impliedOverflow.restored, "implied uses the same one-space overflow rule");
  await page.click("#rival");
  assert.equal(await page.$eval("#list tr.poll[data-poll^=yougov] .lab.tp-left .pub-long", (e) => e.textContent), "estimated", "One Nation implied figures are labelled estimated");
  assert.equal(await page.$eval("#list tr.poll[data-poll^=yougov] .lab.tp-left .pub-short", (e) => e.textContent), "est.", "estimated's overflow abbreviation is est.");
  const estimatedOverflow = await page.$eval("#list tr.poll[data-poll^=yougov] .lab.tp-left", (el) => {
    el.style.width = "60px";
    el.style.justifySelf = "end";
    fitPublishedLabels();
    const shortVisible = !el.querySelector(".pub-short").hidden;
    el.style.width = "";
    el.style.justifySelf = "";
    fitPublishedLabels();
    return shortVisible;
  });
  assert(estimatedOverflow, "estimated abbreviates to est. on overflow");
  await page.$eval(".pub-prefix", (el) => { el.style.marginRight = ""; fitPublishedLabels(); });
  await page.click("#rival");
  await page.click("#basis-toggle");
  await page.setViewport({ width: 390, height: 850 });
  await page.select("#cycle", "2022");
  await page.waitForFunction(() => document.body.dataset.f === "twopp" && document.querySelector("#list .ref-ledger"));
  assert.equal(await page.$eval("#method-key", (e) => e.textContent), "Share preferring either major party, after preferences are distributed according to the preference flows at the last election", "the 2025-election implied subtitle names either major party and last-election flows");
  await page.click("#basis-toggle");
  assert.equal(await page.$eval("#method-key", (e) => e.textContent), "Share preferring either major party as published by the pollster, after preferences are distributed – either wholly or partly – according to respondent-allocated preference flows", "the 2025-election published subtitle names pollster publication and respondent-allocated flows");
  await page.click("#basis-toggle");
  await page.select("#cycle", "all");
  await page.waitForFunction(() => document.body.dataset.f === "twopp" && document.querySelector("#list table:not(.ref-ledger) tr.poll"));
  assert.equal(await page.$eval("#method-key", (e) => e.textContent), "Share preferring either major party, after preferences are distributed according to the preference flows at the election that opened each term", "All names the election that opened each term");
  await page.select("#cycle", "current");
  await page.waitForFunction(() => document.querySelector("#cycle-pick .fd-text").textContent === "next federal election" && document.body.dataset.f === "twopp");
  await page.setViewport({ width: 1280, height: 850 });
  await page.waitForFunction(() => document.querySelector(".rival-pick").hidden);
  for (const facet of ["direction", "leaders"]) {
    await page.$eval(`#tabs button[data-f=${facet}]`, (b) => b.click());
    await page.waitForFunction((f) => document.body.dataset.f === f, {}, facet);
    assert(await page.$$eval("#list td.value .readout > em", (els) => els.length > 0 && els.every((e) => {
      if (!/^±/.test(e.textContent)) return false;
      const group = e.closest(".readout").getBoundingClientRect(), own = e.getBoundingClientRect();
      return Math.abs(group.left + group.width / 2 - own.left - own.width / 2) < 0.75;
    })), `${facet}: each margin shares its figure group's centre line`);
  }
  const leadershipCells = (key) => page.evaluate((wanted) => {
    const row = [...document.querySelectorAll("tr.poll")].find((r) => r.dataset.poll?.startsWith(wanted));
    if (!row) throw new Error("missing leadership row: " + wanted);
    return [...row.querySelectorAll("td.value .f")].filter((cell) => cell.querySelector("i") && cell.querySelector("i").textContent !== "preferred PM").map((cell) => ({
      label: cell.querySelector("i").textContent,
      value: cell.querySelector("b").textContent,
    }));
  }, key);
  const resolveCells = await leadershipCells("resolve-2026-10-10");
  assert.deepEqual(resolveCells.map((c) => c.label), ["PM appr.", "Opp. appr.", "Hanson appr.", "PM fav.", "Opp. fav.", "Hanson fav."], "all net-approval columns precede the separately named favourability columns");
  assert.deepEqual(resolveCells.map((c) => c.value), ["−18", "+7", "+4", "−15", "+8", "0"], "Resolve keeps approval and alternate favourability as separate net series");
  const redbridgeCells = await leadershipCells("redbridge-accent-2026-11-06");
  assert.deepEqual(redbridgeCells.map((c) => c.value), ["–", "–", "–", "−23", "−5", "−14"], "favourability-only waves leave approval blank instead of duplicating favourability");
  const netOnlyCells = await leadershipCells("newspoll-2026-02-26");
  assert.deepEqual(netOnlyCells.map((c) => c.value), ["−15", "−3", "–", "–", "–", "–"], "stored nets survive when the wave has no approve/disapprove splits");
  await page.$eval("#tabs button[data-f=primary]", (b) => b.click());
  assert.equal(await page.$$eval(".poll", (rs) => rs.some((r) => !r.hidden && r.dataset.poll === "roy-morgan-2026-12-13" && r.textContent.includes("6.5%"))), true, "the latest Roy Morgan has its 6.5 undecided share");
  await page.$$eval("#list button[data-sort]", (bs) => bs.find((b) => b.dataset.sort.startsWith("party:") && b.dataset.sort !== "party:tail").click());
  await page.waitForSelector("#list th[aria-sort=descending]");
  const sortedPrimaries = await page.$$eval(".poll > td.value:nth-child(4) .number", (els) => els.map((e) => Number(e.textContent)).filter((n) => Number.isFinite(n)));
  assert(sortedPrimaries.length > 10 && sortedPrimaries.every((v, i, a) => i === 0 || a[i - 1] >= v), "Dawn’s first primary column sorts descending");
  const sortedDates = await page.$$eval("tr.poll td.date", (cells) => cells.map((c) => c.textContent.trim()).filter(Boolean));
  assert(sortedDates.length > 10 && sortedDates.every((d) => /(?:19|20)\d\d/.test(d)), "a figure-based sort drops month headings but not the year inside row dates");
  const primarySortKeys = await page.$$eval("#list button[data-sort]", (bs) => bs.map((b) => b.dataset.sort).filter((key) => key.startsWith("party:")));
  for (const key of ["date", "sample", ...primarySortKeys]) {
    await page.$$eval("#list button[data-sort]", (bs, wanted) => { const b = bs.find((x) => x.dataset.sort === wanted); if (b) b.click(); return; }, key);
  }
  await page.select("#cycle", "2022");
  await page.waitForFunction(() => document.querySelector("#cycle-pick .fd-text").textContent === "2025 federal election" && !document.querySelector("#list").textContent.includes("Loading historical"));
  assert.equal(await page.$eval("#cycle-pick .fd-text", (e) => e.textContent), "2025 federal election", "an older cycle is labelled by the election that ended it");
  assert.equal(await page.$eval(".dek", (e) => e.innerText.replace(/\s+\./g, ".").replace(/\s+/g, " ").trim().replace(/ Click| Tap/, " X")), "For the 2025 federal election. X a poll for details.");
  const pastFacets = await page.$$eval("#tabs button", (bs) => bs.map((b) => b.dataset.f));
  for (const f of ["primary", "twopp", "leaders", "direction", "demographics", "confidence"]) assert(pastFacets.includes(f), `2022–25 has its ${f} facet`);
  assert(pastFacets.includes("issues"), "2022–25 has its Issues facet for published Freshwater issue batteries and every numeric historical store");
  await page.$eval("#tabs button[data-f=issues]", (b) => b.click());
  await page.waitForSelector("#list tr.poll");
  assert.equal(await page.$eval("#issue-measure", (e) => e.textContent), "Issue ownership (point lead)", "issue ownership restores its established title");
  assert.equal(await page.$eval("#method-key", (e) => e.textContent), "Share ranking each party as best on key issues, expressed in terms of the winning party’s lead on its runner-up");
  await page.$eval("#issue-mode", (b) => b.click());
  await page.waitForFunction(() => document.querySelector("#issue-measure").textContent === "Issue priorities (%)");
  assert.equal(await page.$eval("#method-key", (e) => e.textContent), "Share naming each issue as a priority, on the question-and-response basis published by the pollster");
  assert(!(await page.$eval("#list", (e) => e.textContent)).includes("undefined") && !(await page.$eval("#list", (e) => e.textContent)).includes("NaN"), "historical summaries never emit undefined or NaN");
  const openIssueRow = async (term, needle, mode = "ownership") => {
    await page.select("#cycle", term);
    await page.waitForFunction(() => !document.querySelector("#list").textContent.includes("Loading historical"));
    await page.$eval("#tabs button[data-f=issues]", (b) => b.click());
    const priority = await page.$eval("#issue-measure", (e) => e.textContent.startsWith("Issue priorities"));
    if (priority !== (mode === "priorities")) await page.$eval("#issue-mode", (b) => b.click());
    await page.waitForFunction((wanted) => document.querySelector("#issue-measure").textContent.startsWith(wanted ? "Issue priorities" : "Issue ownership"), {}, mode === "priorities");
    if (process.env.AP_HISTORY_DEBUG) console.log("Historical issue selector", term, needle, await page.$$eval("tr.poll", (rows) => rows.map((r) => r.dataset.poll)));
    await page.waitForFunction((key) => document.body.dataset.f === "issues" && [...document.querySelectorAll("tr.poll")].some((r) => r.dataset.poll?.includes(key)), {}, needle);
    return page.evaluate((key) => {
      const row = [...document.querySelectorAll("tr.poll")].find((r) => r.dataset.poll?.includes(key));
      if (!row) throw new Error("missing issue row " + key);
      row.querySelector(".expand").click();
      const detail = row.nextElementSibling.querySelector(".det").textContent;
      return { text: row.textContent, date: row.querySelector(".date").textContent,
        sample: row.querySelector(".sample").textContent, detail,
        issueTitle: row.nextElementSibling.querySelector(".det h3")?.textContent,
        issueSubtitle: row.nextElementSibling.querySelector(".det h3+p:not(.il-q):not(.il-note)")?.textContent,
        headings: [...row.nextElementSibling.querySelectorAll(".det h3")].map((h) => h.textContent),
        tables: [...row.nextElementSibling.querySelectorAll("h4")].map((h) => ({ title: h.textContent, rows: h.nextElementSibling?.querySelectorAll("tbody tr").length })),
        printedRows: [...row.nextElementSibling.querySelectorAll(".det .issue-matrix-desktop tbody tr")].map((r) => r.textContent) };
    }, needle);
  };
  const jwsRow = await openIssueRow("2019", "jws|27|2022-03-08", "priorities");
  assert(jwsRow.detail.includes("Prompted top five") && jwsRow.detail.includes("Unprompted top three"), "both JWS salience batteries expand separately");
  assert(jwsRow.detail.includes("From the following list, please select the five most important issues") && jwsRow.detail.includes("Please describe up to three separate issues"), "raw JWS question forms stay intact");
  assert(!jwsRow.detail.includes("NaN") && !jwsRow.detail.includes("undefined"));
  await page.$eval("#issue-mode", (b) => b.click());
  await page.waitForFunction(() => document.querySelector("#issue-measure").textContent === "Issue ownership (point lead)");
  const resolveRow = await openIssueRow("2022", "resolve|2023-02-19");
  assert(resolveRow.detail.includes("Asked as: “perform best in each of these areas”") && !resolveRow.detail.includes("Best party in each area"), "ownership-only historical rows use the canonical ownership table, not the retired battery presentation");
  assert(!resolveRow.detail.includes("Voter priorities") && !resolveRow.detail.includes("NaN") && !resolveRow.detail.includes("undefined"));
  const reportedResolve = await openIssueRow("2019", "resolve|2022-02-20");
  assert(reportedResolve.detail.includes("Asked as: “perform best in each of these areas”"), "historical Resolve uses the current question-and-lead grammar");
  assert(!reportedResolve.detail.includes("Best party in each area") && !reportedResolve.detail.includes("Question: Which party you think would perform best"), "the duplicate native battery presentation stays out");
  assert(!reportedResolve.detail.includes("Other") && !reportedResolve.detail.includes("Unsure / don't know"), "the current ownership table keeps the same party-only columns");
  assert.equal(reportedResolve.printedRows.length, 14, "the canonical map renders every issue once");
  const reportedEconomy = reportedResolve.printedRows.find((row) => row.includes("Economy"));
  assert(reportedEconomy.includes("L/NP +12") && reportedEconomy.includes("25.0") && reportedEconomy.includes("37.0"), "the reported economy lead and shares survive the canonical renderer", reportedEconomy);
  assert(reportedResolve.detail.includes("No margin of error can be given"), "an unmatched sample leaves no margin rather than inventing one");
  const ipsosNative = await openIssueRow("2022", "ipsos-monitor|month|2024-12");
  assert(ipsosNative.detail.includes("Asked as:") && !ipsosNative.detail.includes("Question:") && !ipsosNative.detail.includes("Party most capable of managing each issue"), "Ipsos uses the current Asked-as caption, not a second battery heading and Question line");
  const essentialNative = await openIssueRow("2019", "essential|2022-04-04");
  assert(essentialNative.detail.includes("Party most trusted to improve economic issues") && !essentialNative.detail.includes("Question:"), "a source with no distinct question keeps its title without duplicating it as a Question line");
  const annualRow = await openIssueRow("2007", "ipsos-monitor|annual average|2010", "priorities");
  assert(annualRow.date.includes("2010"), "annual history displays its year rather than a synthetic day");
  assert(annualRow.detail.includes("Annual average") && annualRow.detail.includes("exact fieldwork dates not stated"), "the annual label and unknown fieldwork survive expansion");
  assert(!annualRow.sample.includes("12,000") && !annualRow.sample.includes("12000"), "annual rows never display a synthetic n=12000");
  assert(!annualRow.detail.includes("NaN") && !annualRow.detail.includes("undefined"));
  const royWorldRow = await openIssueRow("2010", "roy-morgan|World|2013-01", "priorities");
  assert(royWorldRow.detail.includes(royWorld.batteries[0].title), "the World expansion renders the World table");
  assert(!royWorldRow.detail.includes(royAustralia.batteries[0].title), "the World expansion never borrows Australia's table");
  const troveGallup = await openIssueRow("1969", "gallup-1972-pre-election|1972-11-07", "priorities");
  assert.equal(troveGallup.printedRows.length, 12, "all twelve printed Gallup responses reach the table");
  assert(troveGallup.detail.includes("Three most significant election issues"), "the native battery keeps its source title even when its table needs no h4");
  assert(troveGallup.sample.includes("1,000") && troveGallup.detail.includes("Published 1972-11-07"));
  const troveNovember = await openIssueRow("1969", "asrb-1972-november|1972-11-15", "priorities");
  assert.equal(troveNovember.printedRows.length, 3, "ASRB's partial November excerpt stays three rows, not a completed list");
  assert(troveNovember.detail.includes("partial three-issue excerpt"));
  const troveDecember = await openIssueRow("1969", "asrb-1972-pre-election|1972-12-01", "priorities");
  assert.equal(troveDecember.printedRows.length, 8, "all eight ASRB issues reach the December table");
  assert(troveDecember.sample.includes("2,500") && troveDecember.detail.includes("25 marginal electorates"));
  assert(troveDecember.detail.includes("Equal first choices were allowed") && !troveDecember.detail.includes("NaN"));
  const freshwaterRow = await openIssueRow("2022", "freshwater|2022-12|2022-12-18");
  assert(freshwaterRow.detail.includes("Labor net lead on issue management") && /Cost & standard of living[^]*13/.test(freshwaterRow.detail), "December's separately printed net-lead supplement is visible");
  assert.equal(freshwaterRow.tables.filter((t) => t.title === "Best to manage").length, 1, "Best to manage renders once, without its retired duplicate");
  assert.equal(freshwaterRow.tables.filter((t) => t.title === "Pick up to three").length, 0, "a measure with one table carries its heading alone: no second heading over the table");
  assert.deepEqual(freshwaterRow.tables.map((t) => t.title), ["Best to manage", "Labor net lead on issue management"], "the ownership tables keep their labels, as there are two");
  assert.deepEqual(freshwaterRow.headings, ["Issue ownership (point lead)"], "the ownership view shows ownership material only, under one heading");
  assert(!freshwaterRow.detail.includes("Pick up to three"), "the priority list stays out of the ownership view");
  assert.equal(freshwaterRow.issueTitle, "Issue ownership (point lead)");
  assert.equal(freshwaterRow.issueSubtitle, undefined, "no subtitle repeats what the heading and columns say");
  const freshwaterPriorities = await openIssueRow("2022", "freshwater|2022-12|2022-12-18", "priorities");
  assert.equal(freshwaterPriorities.issueTitle, "Issue priorities (top three)", "the expanded ledger names this wave's actual response basis without a redundant 'issue'");
  assert.equal(freshwaterPriorities.issueSubtitle, undefined);
  assert.deepEqual(freshwaterPriorities.headings, ["Issue priorities (top three)"], "the priorities view shows priority material only, under one heading");
  assert(!freshwaterPriorities.detail.includes("Best to manage"), "ownership tables stay out of the priorities view");
  await openIssueRow("2022", "lowy|2025|2025-03-16");
  const historyDesktopWidth = page.viewport().width;
  for (const width of [320, 360, 390, 430]) {
    await page.setViewport({ width, height: 850 });
    const fit = await page.evaluate(() => {
      const extra = [...document.querySelectorAll("tr.extra")].find((row) => !row.hidden), detail = extra.querySelector(".det");
      const visible = (el) => el.getClientRects().length && getComputedStyle(el).display !== "none";
      return {
        innerWidth,
        scrollWidth: document.documentElement.scrollWidth,
        matrices: detail.querySelectorAll(".issue-matrix-mobile").length,
        desktopHidden: [...detail.querySelectorAll(".issue-matrix-desktop")].every((el) => getComputedStyle(el).display === "none"),
        mobileVisible: [...detail.querySelectorAll(".issue-matrix-mobile")].every((el) => getComputedStyle(el).display === "grid"),
        valueSets: [...detail.querySelectorAll(".issue-mrow:not(.il-sr)")].map((row) => ({
          count: row.querySelectorAll(".issue-mnums>span").length,
          bottoms: [...row.querySelectorAll(".issue-mnums>span>b")].map((b) => b.getBoundingClientRect().bottom),
          right: row.getBoundingClientRect().right,
        })),
        scrolling: [...detail.querySelectorAll(".scroll")].filter(visible).filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => ({ width: el.clientWidth, content: el.scrollWidth })),
        wide: [...detail.querySelectorAll("*")].filter(visible).filter((el) => el.getBoundingClientRect().width > innerWidth + 1).map((el) => ({ tag: el.tagName, cls: el.className, width: el.getBoundingClientRect().width })),
      };
    });
    assert.equal(fit.innerWidth, width, `${width}px: the expanded issue view never widens the phone viewport`);
    assert(fit.scrollWidth <= width, `${width}px: no document-level horizontal overflow: ${JSON.stringify(fit)}`);
    assert(fit.valueSets.length > 0 && fit.valueSets.every((set) => set.count > 2 && set.right <= fit.innerWidth && Math.max(...set.bottoms) - Math.min(...set.bottoms) < 0.75), `${width}px: each issue's full set of values stays aligned on one line`);
    assert(fit.matrices > 0 && fit.desktopHidden && fit.mobileVisible, `${width}px: responsive issue readings replace the horizontally scrolling matrix`);
    assert.deepEqual(fit.scrolling, [], `${width}px: no issue-detail wrapper scrolls sideways`);
    assert.deepEqual(fit.wide, [], `${width}px: no expanded element exceeds the phone width`);
  }
  await page.setViewport({ width: historyDesktopWidth, height: 850 });
  await page.$eval("#tabs button[data-f=primary]", (b) => b.click());
  const noConsider = await page.$eval("#vote-mode", (e) => ({ disabled: e.disabled, hidden: e.hidden, text: e.textContent.trim() }));
  assert.equal(noConsider.disabled, true);
  assert.equal(noConsider.hidden, false);
  assert(noConsider.text.includes("Voting intention (%)"), "voting intention stays as the historical title");
  assert(await page.$eval("#vote-mode [aria-hidden=\"true\"]", (e) => getComputedStyle(e).display === "none"), "the toggle arrow is absent when there is no consideration measure");
  const ppmPartyPair = async (prefix) => page.evaluate((key) => {
    const row = [...document.querySelectorAll("tr.poll")].find((r) => r.dataset.poll?.startsWith(key));
    if (!row) throw new Error("missing historical PPM row: " + key);
    const cells = [...row.querySelectorAll("td.value")], shares = [...cells[0].querySelectorAll("b")];
    return {
      values: shares.map((b) => b.textContent),
      tokens: shares.map((b) => b.style.getPropertyValue("--c")),
      colours: shares.map((b) => getComputedStyle(b).color),
      nets: [cells[1], cells[2]].map((cell) => getComputedStyle(cell.querySelector("b")).color),
    };
  }, prefix);
  for (const f of ["leaders", "direction", "demographics", "confidence"]) {
    const expected = { leaders: ["Leadership ratings (%)", "Share preferring leaders as PM, net share approving of the job they’re doing, and net share holding a favourable opinion of them"], direction: ["National direction (%)", "Share believing Australia is heading in the right or wrong direction (and the share unsure)"], demographics: ["Demographic gaps", "Young vs old (points)"], confidence: ["Consumer confidence (index)", "Households’ assessments of their current and expected financial circumstances and broader economic conditions, and their consequent willingness to spend"] }[f];
    await page.$eval(`#tabs button[data-f=${f}]`, (b) => b.click());
    await page.waitForFunction((wanted) => document.body.dataset.f === wanted && document.querySelector("tr.poll .expand"), {}, f);
    if (expected) {
      assert.equal(await page.$eval(f === "confidence" ? "#conf-kind" : "#measure-plain", (e) => e.textContent), expected[0], `${f} keeps its title`);
      assert.equal(await page.$eval("#method-key", (e) => e.textContent), expected[1], `${f} uses the requested subtitle`);
    }
    if (f === "confidence" || f === "demographics") {
      assert(await page.$eval("#fdek", (e) => e.hidden && !e.textContent.trim()), `${f} has no separate explanatory line above its ledger`);
    }
    const text = await page.$eval("tr.poll", (e) => e.textContent);
    assert(!text.includes("undefined") && !text.includes("NaN"), `${f} renders coherent historical values`);
    if (f === "demographics") assert(/[+−−-]/.test(text), "historical subgroup gaps draw their stored values");
    if (f === "confidence") assert(!/eff\. unreported/.test(await page.$eval("tr.poll td.sample", (e) => e.textContent)), "confidence does not invent an effective-sample label");
    if (f === "leaders") {
      const pair = await ppmPartyPair("2022|leader|Newspoll|2025-05-01|");
      assert.deepEqual(pair.values, ["51", "35"], "the May 2025 preferred-PM shares remain verbatim");
      assert.deepEqual(pair.tokens, ["var(--alp)", "var(--lnp)"], "Labor's PM share is red and the Coalition opposition share is blue");
      assert.deepEqual(pair.colours, pair.nets, "both preferred-PM shares use the same party inks as their net ratings");
      const cells = await leadershipCells("2022|leader|Newspoll|2025-05-01|");
      assert.deepEqual(cells.map((c) => c.label), ["PM appr.", "Opp. appr.", "PM fav.", "Opp. fav."], "historical ratings join the same approval-first office columns");
      assert.deepEqual(cells.map((c) => c.value), ["−10", "−28", "–", "–"], "approval-only history does not invent favourability readings");
    }
    await page.$eval("tr.poll .expand", (b) => b.click());
    assert(await page.$eval("#list .det", (e) => e.textContent.length > 10), `${f} has a populated expanded row`);
  }
  await page.select("#cycle", "2019");
  await page.waitForFunction(() => !document.querySelector("#list").textContent.includes("Loading historical"));
  await page.$eval("#tabs button[data-f=leaders]", (b) => b.click());
  await page.waitForFunction(() => document.body.dataset.f === "leaders" && document.querySelector("tr.poll .expand"));
  {
    const pair = await ppmPartyPair("2019|leader|Newspoll|2022-04-03|");
    assert.deepEqual(pair.values, ["43", "42"], "the Coalition-era preferred-PM shares remain verbatim");
    assert.deepEqual(pair.tokens, ["var(--lnp)", "var(--alp)"], "a Coalition PM is blue and a Labor opposition leader is red");
  }
  await page.select("#cycle", "2022");
  await page.waitForFunction(() => !document.querySelector("#list").textContent.includes("Loading historical"));
  await page.$eval("#tabs button[data-f=primary]", (b) => b.click());
  await page.select("#house", "");
  for (const [term, firm] of [["2016", "YouGov Galaxy (exit)"], ["2019", "Dynata (exit)"]]) {
    const prefix = `${term}|${firm}|`;
    await page.select("#cycle", term);
    await page.waitForFunction((key) => [...document.querySelectorAll("tr.poll")].some((r) => r.dataset.poll?.startsWith(key)), {}, prefix);
    const flag = await page.evaluate((key) => {
      const r = [...document.querySelectorAll("tr.poll")].find((r) => r.dataset.poll?.startsWith(key));
      return r.querySelector(".flag")?.textContent || null;
    }, prefix);
    assert.equal(flag, "Outside aggregate", `${firm} carries Dawn's no-aggregate flag`);
    await page.evaluate((key) => {
      const r = [...document.querySelectorAll("tr.poll")].find((r) => r.dataset.poll?.startsWith(key));
      r.querySelector(".expand").click();
    }, prefix);
    await page.waitForFunction((key) => {
      const r = [...document.querySelectorAll("tr.poll")].find((r) => r.dataset.poll?.startsWith(key));
      return r.nextElementSibling?.textContent.includes("Not counted.") && r.nextElementSibling.textContent.includes("exit polls measure voters leaving a booth");
    }, {}, prefix);
  }
  await page.select("#cycle", "2022");
  await page.waitForFunction(() => [...document.querySelectorAll("tr.poll")].some((r) => r.dataset.poll?.startsWith("2022|Newspoll|2023-05-13|")));
  await page.evaluate(() => {
    const r = [...document.querySelectorAll("tr.poll")].find((r) => r.dataset.poll?.startsWith("2022|Newspoll|2023-05-13|"));
    r.querySelector(".expand").click();
  });
  const suppliedLink = await page.evaluate(() => {
    const r = [...document.querySelectorAll("tr.poll")].find((r) => r.dataset.poll?.startsWith("2022|Newspoll|2023-05-13|"));
    return r.nextElementSibling.querySelector('a[href="https://www.theaustralian.com.au/nation/politics/deflated-voters-arent-buying-treasurers-spin-on-budget/news-story/36fdc118056b6b0ca8f4ea0006501752"]')?.href || null;
  });
  assert.equal(suppliedLink, "https://www.theaustralian.com.au/nation/politics/deflated-voters-arent-buying-treasurers-spin-on-budget/news-story/36fdc118056b6b0ca8f4ea0006501752", "Dawn's historical source link prefers the supplied Australian article");
  assert.equal(await page.$$eval(".poll", (rs) => rs.some((r) => r.textContent.includes("Newspoll") && r.textContent.includes("eff. 980"))), true, "final 2025 Newspoll shows effective n=980");
  await page.$$eval(".poll .expand", (bs) => { const b = bs.find((x) => x.textContent.includes("Newspoll") && !x.closest(".extra")); if (b) b.click(); });
  await page.waitForFunction(() => [...document.querySelectorAll(".det")].some((d) => d.textContent.includes("Interview mode:")));
  assert.equal(await page.$$eval("#list a[href]", (as) => as.some((a) => a.href.includes("newspoll-methodology-statement-2-may-2025-by-pyxis.pdf"))), true, "the primary methodology statement is linked");
  await page.$$eval("#list button[data-sort]", (bs) => bs.find((b) => b.dataset.sort === "party:lnp").click());
  const pastPrimaries = await page.$$eval(".poll > td.value:nth-child(4) .number", (els) => els.map((e) => Number(e.textContent)).filter((n) => Number.isFinite(n)));
  assert(pastPrimaries.length > 10 && pastPrimaries.every((v, i, a) => i === 0 || a[i - 1] >= v), "historical Coalition figures sort on their heading too");
  await page.select("#cycle", "1996");
  await page.waitForFunction(() => !document.querySelector("#list").textContent.includes("Loading historical"));
  const targetKey = await page.$$eval("tr.poll", (rows) => rows.map((r) => r.dataset.poll).find((k) => k.includes("1997-11-09")));
  assert(targetKey, "the 9 Nov 1997 Newspoll row is present");
  assert.equal(await page.$$eval(".poll-source", (links) => links.length), 0, "historical source links do not appear as in-row first-column icons");
  const oldDetail = await page.evaluate((key) => {
    const row = [...document.querySelectorAll("tr.poll")].find((r) => r.dataset.poll === key);
    if (!row) throw new Error("missing historical row: " + key);
    row.querySelector(".expand").click();
    const extra = row.nextElementSibling;
    if (row.querySelector(".expand").getAttribute("aria-expanded") !== "true") throw new Error("historical row did not open");
    if (!extra?.classList.contains("extra") || extra.hidden) throw new Error("historical detail row is not visible");
    return extra.querySelector(".det").textContent;
  }, targetKey);
  assert(oldDetail.includes("Interview mode: Telephone") && oldDetail.includes("Random telephone numbers and respondent selection"), "1997 keeps its documented period methods; detail was: " + oldDetail.slice(0, 600));
  assert(oldDetail.includes("published by The Australian"), "1997 retains its documented publication client");
  assert(oldDetail.includes("Federal Newspoll Archive, primary vote (Infogram)"), "the proper archive source is named in the detail");
  assert.equal(await page.$$eval(".det a", (links) => links.some((a) => a.href.includes("e.infogram.com/federal_newspoll_archive"))), true, "the proper archive source stays linkable inside the details");
  assert(!oldDetail.includes("Rim weighting on age by gender by location") && !oldDetail.includes("methodology ↗︎"), "no modern weighting or method link is fabricated for old Newspoll waves");
  await page.select("#cycle", "1996");
  await page.waitForSelector('tr.poll[data-poll*="ARS|1998-10-01"]');
  const detailOf = (key) => page.evaluate((k) => {
    const row = document.querySelector(`tr.poll[data-poll*="${k}"]`);
    row.querySelector(".expand").click();
    return row.nextElementSibling.querySelector(".det").textContent;
  }, key);
  const arsDetail = await detailOf("ARS|1998-10-01");
  assert(arsDetail.includes("Age’s"), "expanded-note possessive apostrophes are curly");
  assert(!arsDetail.includes("Age's"), "the ledger does not retain flat apostrophes");
  assert(arsDetail.includes("The Bulletin"), "ARS records its true client, not the secondary Age table");
  await page.select("#cycle", "1980");
  await page.waitForSelector('tr.poll[data-poll*="Spectrum|1983-02-23"]');
  const spectrumDetail = await detailOf("Spectrum|1983-02-23");
  assert(spectrumDetail.includes("‘What the polls show’") && !spectrumDetail.includes("'What the polls show'"), "expanded-note article quoting uses curly opening and closing marks");
  await sortBy(page, "fieldwork");
  await page.select("#cycle", "2019");
  await page.waitForFunction(() => document.body.dataset.f === "primary" && document.querySelector("#list").textContent.includes("May 2022"), { timeout: 5000 });
  assert.equal(await page.$$eval(".poll", (rs) => rs.some((r) => !r.hidden && r.textContent.includes("run by YouGov") && r.textContent.includes("eff. 1,505"))), true, "the May 2022 Newspoll uses its own methodology's effective n");
  const apcSamples = await page.evaluate(() => {
    const keys = [...document.querySelectorAll("tr.poll")].map((row) => row.dataset.poll);
    const beforeCode = keys.filter((key) => {
      const end = key.match(/\|(\d{4}-\d{2}-\d{2})\|/)?.[1];
      return end && end < "2021-06-01" && !key.includes("Newspoll-YouGov|2021-05-16") && !key.includes("Essential|2021-05-23");
    });
    return {
      beforeCode: beforeCode.map((key) => ({ key, text: document.querySelector(`tr.poll[data-poll="${CSS.escape(key)}"] td.sample`).textContent })),
      newspoll: document.querySelector('tr.poll[data-poll*="Newspoll-YouGov|2021-05-16"] td.sample').textContent,
      essential: document.querySelector('tr.poll[data-poll*="Essential|2021-05-23"] td.sample').textContent,
      firstBeforeCode: beforeCode[0],
    };
  });
  assert(apcSamples.beforeCode.length > 50, "the pre-code assertion covers the historical rows, not just one hand-picked wave");
  for (const { key, text } of apcSamples.beforeCode) assert.doesNotMatch(text, /eff\./, `${key}: no pre-code effective-sample label`);
  assert.match(apcSamples.newspoll, /eff\. 1,163/, "the 16 May Newspoll keeps its published effective sample");
  assert.match(apcSamples.essential, /eff\. 1,006/, "the 23 May Essential poll keeps its published effective sample and fieldwork end");
  const expandedPreCode = await page.evaluate((key) => {
    const row = document.querySelector(`tr.poll[data-poll="${CSS.escape(key)}"]`);
    row.querySelector(".expand").click();
    return row.nextElementSibling.querySelector(".det").textContent;
  }, apcSamples.firstBeforeCode);
  assert.doesNotMatch(expandedPreCode, /eff\.|effective sample/i, "expanded pre-code sources omit effective-sample wording too");
  const originalWidth = page.viewport().width;
  for (const width of [1280, 390]) {
    await page.setViewport({ width, height: 900 });
    const era = await page.$eval(".apc-era", (el) => ({
      label: el.querySelector(".apc-era-label span").textContent,
      date: el.querySelector("time").textContent,
      previous: el.previousElementSibling?.querySelector(".month-title h2")?.textContent,
      next: el.nextElementSibling?.querySelector(".month-title h2")?.textContent,
      stripes: [...el.querySelectorAll(".apc-era-stripe i")].map((part) => ({ colour: getComputedStyle(part).backgroundColor, width: part.getBoundingClientRect().width })),
      overflow: document.documentElement.scrollWidth > innerWidth,
    }));
    assert.equal(era.label, "Australian Polling Council Code of Conduct takes effect");
    assert.equal(era.date, "1 June 2021");
    assert.equal(era.previous, "June 2021", `${width}px: the APC line follows June`);
    assert.equal(era.next, "May 2021", `${width}px: the APC line precedes May`);
    assert.equal(era.stripes.length, 10, "the APC line has ten segments");
    era.stripes.forEach((part, i) => {
      assert.equal(part.colour, i % 2 ? "rgb(255, 205, 0)" : "rgb(0, 161, 75)", `${width}px: segment ${i + 1} alternates green then yellow`);
      assert(part.width > 0, `${width}px: segment ${i + 1} is visible`);
    });
    assert(Math.max(...era.stripes.map((part) => part.width)) - Math.min(...era.stripes.map((part) => part.width)) <= 1, `${width}px: all segments share the line evenly`);
    assert.equal(era.overflow, false, `${width}px: the APC divider does not widen the document`);
  }
  await page.setViewport({ width: originalWidth, height: 900 });
  await page.select("#cycle", "all");
  await page.waitForFunction(() => document.querySelector("#cycle-pick .fd-text").textContent === "all federal elections (since 1943)" && document.querySelector("#cycle-for").textContent === "For" && [...document.querySelectorAll("#list .headings")].some((h) => h.textContent.includes("Democrats")) && [...document.querySelectorAll("#list .headings")].some((h) => h.textContent.includes("DLP")) && document.querySelector("#list").textContent.includes("December 2026"));
  assert.equal(await page.$eval("#cycle option[value=all]", (o) => o.textContent), "all", "the all-elections menu keeps its short label");
  assert.equal(await page.$eval("#list", (e) => e.textContent.includes("December 2026")), true, "all includes the current term as well as historical terms");
  assert.match(await page.$eval("#count", (e) => e.textContent), /^\d{1,3}(?:,\d{3})+ polls$/, "the all-view count uses thousands separators");
  await page.$eval("#tabs button[data-f=leaders]", (b) => b.click());
  await page.waitForFunction(() => document.body.dataset.f === "leaders");
  const mixedHistoryCells = await leadershipCells("2022|leader|Newspoll|2025-05-01|");
  assert.deepEqual(mixedHistoryCells.map((c) => c.label), ["PM appr.", "Opp. appr.", "PM fav.", "Opp. fav."], "the all-elections view keeps approval and favourability in distinct office fields");
  assert.deepEqual(mixedHistoryCells.map((c) => c.value), ["−10", "−28", "–", "–"], "historical approvals map to PM and Opposition inside the mixed view");
  assert.equal(mixedHistoryCells.length, 4, "historical rows use the two office fields, without inventing Hanson entries");
  assert.deepEqual((await leadershipCells("yougov-2026-12-15")).map((c) => c.value), ["−31", "−3", "–", "–"], "current approvals map their alb/taylor stores onto the mixed view's office columns");
  assert.deepEqual((await leadershipCells("resolve-2026-10-10")).map((c) => c.value), ["−18", "+7", "−15", "+8"], "current alternate favourability follows the same office-column mapping");
  assert.deepEqual((await leadershipCells("redbridge-accent-2026-11-06")).map((c) => c.value), ["–", "–", "−23", "−5"], "current primary favourability lands in the favourability columns");
  await page.$eval("#tabs button[data-f=confidence]", (b) => b.click());
  await page.waitForFunction(() => document.body.dataset.f === "confidence");
  await page.select("#cycle", "current");
  await page.waitForFunction(() => document.body.dataset.f === "confidence" && !document.querySelector("#list").textContent.includes("Loading historical"));
  await page.select("#cycle", "2019");
  await page.waitForFunction(() => document.body.dataset.f === "confidence" && !document.querySelector("#list").textContent.includes("Loading historical"));
  await page.select("#cycle", "all");
  try {
    await page.waitForFunction(() => document.querySelector("#list").textContent.includes("December 2026") && !document.querySelector("#list").textContent.includes("Loading historical"), { timeout: 4000 });
  } catch (e) {
    console.log("Confidence load state", await page.evaluate(() => ({
      selected: document.querySelector("#cycle").value,
      sort: document.querySelector("#sort-by").textContent,
      facet: document.body.dataset.f,
      count: document.querySelector("#count").textContent,
      body: document.querySelector("#list").textContent.slice(0, 300),
    })));
    throw e;
  }
  const latestConfidence = await page.evaluate(() => document.querySelector("tr.poll").closest("table").textContent);
  assert(latestConfidence.includes("December 2026"), "the confidence all-view starts with the latest December 2026 reading: " + latestConfidence.slice(0, 240));
  assert(latestConfidence.includes("ANZ–Roy Morgan"), "the latest live confidence release remains first");
  assert(!(await page.$eval("#count", (e) => e.textContent)).includes("–") && /releases$/.test(await page.$eval("#count", (e) => e.textContent.trim())), "the confidence ledger has a populated release count");
  assert(!(await page.$eval("#list", (e) => e.textContent)).includes("eff. unreported"), "confidence sample cells never use the effective-sample abbreviation");
  assert(!(await page.$eval("#list", (e) => e.textContent)).includes("ACCI"), "roy Morgan business confidence is not relabelled ACCI");
  await page.$eval("#tabs button[data-f=twopp]", (b) => b.click());
  await page.waitForFunction(() => document.querySelector("#list .headings").textContent.includes("Lean") && !document.querySelector("#list").textContent.includes("Loading historical"));
  assert.equal(await page.$$eval(".poll", (rs) => rs.some((r) => /lean[+−0-9]/.test(r.textContent) && /house[+−0-9]/.test(r.textContent))), true, "historical 2PP rows carry computed lean and house lean, not just dashes");
  await page.select("#cycle", "current");
  await page.waitForFunction(() => document.querySelectorAll("#tabs button").length > 2);
  await page.$eval("#tabs button[data-f=issues]", (b) => b.click());
  await page.waitForFunction(() => document.body.dataset.f === "issues");
  assert.equal(await page.$eval("#measure-plain", (e) => e.textContent), "Issue ownership (point lead)");
  assert.equal(await page.$eval("#method-key", (e) => e.textContent), "Share ranking each party as best on key issues, expressed in terms of the winning party’s lead on its runner-up");
  await page.$eval("#tabs button[data-f=confidence]", (b) => b.click());
  await page.waitForFunction(() => document.body.dataset.f === "confidence");
  assert(await page.$$eval("tr.poll td.sample", (cells) => cells.every((c) => !c.textContent.includes("eff. unreported"))), "current confidence omits empty effective-sample labels");
  await page.$eval("#tabs button[data-f=primary]", (b) => b.click());
  await page.waitForFunction(() => !document.querySelector("#vote-mode").hidden, "current term keeps its intention/consideration toggle");
  await page.$eval("#tabs button[data-f=demographics]", (b) => b.click());
  await page.waitForFunction(() => document.body.dataset.f === "demographics" && !document.querySelector("#list").textContent.includes("Loading historical"));
  await page.select("#split", "age");
  await page.select("#house", "YouGov");
  await page.waitForSelector("#list .basis-long");
  const agePairs = await page.$$eval("#list .basis-long", (els) => els.map((e) => e.textContent));
  assert(agePairs.includes("18–34 v 50+, in points"), "the latest YouGov comparison uses numeric age bands; other cohort-only waves can keep generation fallbacks: " + JSON.stringify(agePairs));
  await page.$eval("#tabs button[data-f=primary]", (b) => b.click());
  await page.select("#house", "");
  await page.setViewport({ width: 390, height: 850 });
  await page.waitForFunction(() => document.querySelector("#cycle-pick .fd-text").textContent === "next federal election", "the compact current label is the same phrase");
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "Dawn’s compact cycle controls do not overflow");
  assert(await page.$eval("#cycle-pick .fd-trigger", (b) => { const r = b.getBoundingClientRect(), a = getComputedStyle(b, "::before"); return parseFloat(a.height) >= 44 && r.width > 0; }), "the inline term filter keeps a 44px tap target");
  const sortText = () => page.$$eval(".sort-date,#sort-dir", (es) => es.map((e) => e.innerText.replace(/\s+/g, " ").trim()));
  assert.deepEqual(await sortText(), ["Sort by fieldwork date ⇄", "newest first ↓"], "phones name the sort in full");
  await page.setViewport({ width: 360, height: 800 });
  assert(await page.$eval(".sort-date", (e) => Math.abs(e.getBoundingClientRect().bottom - document.querySelector("#house ~ .fd-trigger").getBoundingClientRect().bottom) < 6), "the date switch fits beside the pollster at 360px");
  await page.setViewport({ width: 390, height: 850 });
  assert.equal(await page.$eval("#cycle", (s) => s.value), "current", "a resize keeps the cycle");
  assert.equal(await dateShown(), "fieldwork date", "a resize keeps the already-selected publication basis");
  await page.setViewport({ width: 1280, height: 850 });
  assert.deepEqual(await sortText(), ["Sort by fieldwork date ⇄", "newest first ↓"], "wide screens say the same");
  const pointerMode = async (mode) => {
    await page.evaluateOnNewDocument((kind) => {
      const original = window.matchMedia;
      window.matchMedia = (query) => kind === "coarse" && query.includes("pointer: coarse")
        ? { matches: true, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }
        : original(query);
    }, mode);
    await page.reload({ waitUntil: "networkidle0" });
  };
  await pointerMode("fine");
  assert.equal(await page.$eval(".dek", (e) => e.innerText.replace(/\s+\./g, ".").replace(/\s+/g, " ").trim()), "For the next federal election. Click a poll for details.");
  await pointerMode("coarse");
  assert.equal(await page.$eval(".dek", (e) => e.innerText.replace(/\s+\./g, ".").replace(/\s+/g, " ").trim()), "For the next federal election. Tap a poll for details.");

  await page.setViewport({ width: 390, height: 850 });
  await page.evaluateOnNewDocument(() => {
    const frames = window.__refreshFrames = [];
    const sample = () => {
      const title = document.querySelector("h1"), r = title && title.getBoundingClientRect();
      frames.push({ y: scrollY, hidden: !document.body || getComputedStyle(document.body).visibility === "hidden", titleVisible: !!r && r.bottom > 0 && r.top < innerHeight });
      if (frames.length < 120) requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
  const beforeRefresh = await page.evaluate(() => {
    const row = document.querySelectorAll("tr.poll")[30];
    row.scrollIntoView({ block: "center", behavior: "instant" });
    return { id: row.id, y: scrollY, top: row.getBoundingClientRect().top };
  });
  await page.reload({ waitUntil: "networkidle0" });
  await page.waitForFunction(() => !document.documentElement.classList.contains("wait"));
  const afterRefresh = await page.evaluate((id) => {
    const row = document.getElementById(id);
    return { y: scrollY, top: row.getBoundingClientRect().top, frames: window.__refreshFrames };
  }, beforeRefresh.id);
  assert(Math.abs(afterRefresh.y - beforeRefresh.y) < 2, `refresh restores the saved scroll position: ${beforeRefresh.y} → ${afterRefresh.y}`);
  assert(Math.abs(afterRefresh.top - beforeRefresh.top) < 2, "the same poll row returns to its former viewport position");
  assert(afterRefresh.frames.some((f) => !f.hidden), "the boot cover is lifted after the restore");
  assert(afterRefresh.frames.every((f) => f.hidden || !f.titleVisible), `the page heading never flashes during the boot restore: ${JSON.stringify(afterRefresh.frames.filter((f) => !f.hidden && f.titleVisible))}`);

  const hashId = await page.evaluate(() => {
    sessionStorage.setItem("dawn-polls-scroll:" + location.pathname, String(scrollY + 1200));
    return document.querySelectorAll("tr.poll")[45].id;
  });
  await page.goto(`http://127.0.0.1:${port}/polls/#${hashId}`, { waitUntil: "networkidle0" });
  await page.waitForFunction(() => !document.documentElement.classList.contains("wait"));
  const hashLanding = await page.$eval(`#${hashId} .expand`, (el) => {
    const r = el.closest("tr.poll").getBoundingClientRect();
    return { expanded: el.getAttribute("aria-expanded"), visible: r.bottom > 0 && r.top < innerHeight, centreGap: Math.abs(r.top + r.height / 2 - innerHeight / 2) };
  });
  assert.equal(hashLanding.expanded, "true", "a direct poll link still opens the requested row");
  assert(hashLanding.visible && hashLanding.centreGap < 140, "a direct poll link overrides the saved refresh position");
  assert.deepEqual(errors, [], "no page errors during cycle switches, sorting, details or the refresh restore");
  console.log(`PASS: historical All-polls cycle selectors, ${emitted.length} source rows, inline term phrase on both layouts, and sortable figures`);
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
