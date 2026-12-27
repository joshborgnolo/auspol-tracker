import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { ROOT, STORE, UNRESOLVED, verifyEvidence, verifyRecord, expectedStore } from "./imports/build-trove-demographics.mjs";
import { extensionVotingTables, extensionLeaderTables } from "./trove-demographics-src/extension-2026-12-15.mjs";
import { switchTables } from "./trove-demographics-src/switching-2026-12-15.mjs";
import { censusVotingTables } from "./trove-demographics-src/census-2026-12-15.mjs";
import { censusLeaderTables } from "./trove-demographics-src/census-leadership-2026-12-15.mjs";
import { alternativeLeaderTables } from "./trove-demographics-src/alternative-ppm-1994.mjs";
import { omissionVotingTables, omissionLeaderTables, omissionSwitchTables, omissionRawTables } from "./trove-demographics-src/omissions-2026-12-15.mjs";
import { supplementVotingTables, supplementLeaderTables, supplementRawTables } from "./trove-demographics-src/supplement-expanded-census.mjs";
import { residueRawTables } from "./trove-demographics-src/residue-2026-12-15.mjs";
import { remainingARawTables, remainingALeaderTables } from "./trove-demographics-src/remaining-a.mjs";
import { remainingBRawTables } from "./trove-demographics-src/remaining-b.mjs";
const evidence = verifyEvidence();
assert.equal(evidence.tables.length, 46);
assert.equal(evidence.leaderTables.length, 89);
assert.equal(evidence.switchTables.length, 4);
assert.equal(evidence.rawTables.length, 51 + remainingBRawTables.length);
assert.equal(evidence.numericCells, 1653 + remainingBRawTables.reduce((sum, record) => sum + verifyRecord(record), 0));
const all = [...evidence.tables, ...evidence.leaderTables, ...evidence.switchTables, ...evidence.rawTables];
const sourceIds = new Set(all.map((record) => record.troveId));
const preBSourceIds = new Set([...evidence.tables, ...evidence.leaderTables, ...evidence.switchTables, ...evidence.rawTables.filter(record => !remainingBRawTables.includes(record))].map(record => record.troveId));
assert.equal(sourceIds.size, new Set([...preBSourceIds, ...remainingBRawTables.map(record => record.troveId)]).size, "159 established source identities plus 12 distinct remaining-B sources: 171 actual source identities; each B plate retains its separate table name");
assert.equal(new Set(remainingBRawTables.map(record => record.troveId)).size, remainingBRawTables.length, "all twelve B source identities stay separately represented");
assert.equal(all.length, 202, "46 voting + 89 leader + 4 switch + 51 scoped established raw + 12 remaining-B raw records");
assert.equal(omissionVotingTables.length + omissionLeaderTables.length + omissionSwitchTables.length + omissionRawTables.length, 36);
const omittedCellCount = [...omissionVotingTables, ...omissionLeaderTables, ...omissionSwitchTables, ...omissionRawTables].reduce((n, record) => n + verifyRecord(record), 0);
const residueCellCount = residueRawTables.reduce((n, record) => n + verifyRecord(record), 0);
assert.equal(residueCellCount, 91, "91 independently quoted residue numeric cells, with all other cells null");
assert.equal(omittedCellCount, 353, "353 newly admitted numeric cells across the omitted source records");
assert.equal(evidence.numericCells - omittedCellCount - residueCellCount, 1209 + remainingBRawTables.reduce((sum, record) => sum + verifyRecord(record), 0), "1063 established/supplemental cells plus 146 independently derived remaining-A cells plus 147 independently proven remaining-B cells remain accounted for");
const remainingCellCount = [...remainingARawTables, ...remainingALeaderTables].reduce((n, record) => n + verifyRecord(record), 0);
assert.equal(remainingCellCount, 146, "146 independently sourced numeric cells in twelve scoped remaining-A records, with damaged and unprinted cells left null");
assert.equal(new Set(all.map((record) => record.id)).size, all.length, "all generated table ids are unique");
const newCensusCellCount = [...censusVotingTables, ...censusLeaderTables].reduce((n, record) => n + verifyRecord(record), 0);
assert.equal(newCensusCellCount, 261, "all 261 census numeric cells, every individually verified with a source quote and base, including five newly corroborated values");
assert.ok(all.every((record) => verifyRecord(record) > 0 && record.sourceQuotes.every((quote) => quote.quote.length > 0)), "every numeric cell and stored quote is verified");
assert.ok(all.every((record) => record.measure && record.base && record.question), "each subgroup has explicit measure/base/question");
assert.ok(evidence.tables.filter((record) => record.chamber === "Senate").every((record) => record.labels.includes("Senate-only")), "Senate-only rows explicitly labelled");
assert.ok(evidence.tables.filter((record) => record.parties.includes("acl")).every((record) => record.chamber === "Senate" && record.labels.includes("Anti-Communist Labor kept separate")), "ACL is never folded");
assert.ok(evidence.tables.filter((record) => record.parties.some((party) => party.endsWith("_2pp"))).every((record) => record.measure === "two-party-preferred" && record.labels.includes("2PP only")), "2PP remains distinct from primary intention");

const extensionIds = ["47164125", "230585805", "231739920", "35983295", "45701295", "118173238", "245193944"];
const recordsById = new Map(all.map((record) => [record.troveId, record]));
const supplementalCellCount = [...supplementVotingTables, ...supplementLeaderTables, ...supplementRawTables].reduce((count, record) => count + verifyRecord(record), 0);
assert.equal(supplementalCellCount, 176, "the eight supplemental records contribute 176 verified cells");
assert.deepEqual(recordsById.get("110776633").overall, { alp: 44.7, coalition: 46.7, dlp: null, australia_party: 3.8 }, "ASRB majors and Australia Party preserve their printed figures; ambiguous DLP remains null");
assert.equal(recordsById.get("110776633").unresolvedCells[0].printedToken, "4,1%");
assert.equal(recordsById.get("110776937").groupN.Men, 978);
assert.ok(recordsById.get("110776937").scope.includes("25 marginal electorates"), "ASRB subsets cannot silently become a national sample");
assert.deepEqual(recordsById.get("112844716").rows[0].cells, [48, 27, 24, 1], "Lawson candidate preference cells remain seat-scoped");
assert.equal(recordsById.get("112844716").sample, null, "an approximate 2,000 sample is not promoted to exact n");
const supplementCaptureIds = new Set();
for (const record of [...supplementVotingTables, ...supplementLeaderTables, ...supplementRawTables]) {
  supplementCaptureIds.add(record.troveId);
  for (const id of record.corroboratingTroveIds || []) supplementCaptureIds.add(id);
  for (const quote of record.sourceQuotes) supplementCaptureIds.add(quote.troveId);
}
assert.equal(supplementCaptureIds.size, 8, "all supplemental primary and corroborating sources are identified");
for (const id of supplementCaptureIds) {
  const record = recordsById.get(id);
  assert.ok(fs.existsSync(path.join(ROOT, "data", record.html)), `${id}: supplemental source HTML exists`);
  assert.equal(fs.readFileSync(path.join(ROOT, "data", record.pdf)).subarray(0, 5).toString(), "%PDF-", `${id}: supplemental source PDF exists`);
}
for (const id of extensionIds) {
  const record = recordsById.get(id);
  assert.ok(record, `${id}: added exactly once`);
  const html = path.join(ROOT, "data", record.html);
  assert.ok(fs.existsSync(html), `${id}: retained official OCR HTML physically exists at ${record.html}`);
  assert.match(fs.readFileSync(html, "utf8"), /<div\s+class=['"]zone['"]/, `${id}: zone-based official OCR, not a challenge page`);
  const pdf = path.join(ROOT, "data", record.pdf);
  assert.ok(fs.existsSync(pdf), `${id}: retained PDF exists`);
  assert.equal(fs.readFileSync(pdf).subarray(0, 5).toString(), "%PDF-", `${id}: valid text-rendition or facsimile PDF`);
  const expectedCount = verifyRecord(record);
  assert.ok(expectedCount > 0, `${id}: every printed numeric cell has a saved quote`);
}
const extensionCellCount = [...extensionVotingTables, ...extensionLeaderTables, ...switchTables].reduce((n, record) => n + verifyRecord(record), 0);
assert.equal(extensionCellCount, 106, "previous verified printed cells plus twelve clearly reprinted 1951 occupational cells");

for (const record of alternativeLeaderTables) {
  const stored = recordsById.get(record.troveId);
  assert.ok(stored, `${record.troveId}: relocated subgroup table is present exactly once`);
  assert.deepEqual(stored.bySex, { Keating: { Women: [37], Men: [null] }, Bishop: { Women: [48], Men: [null] } });
  assert.deepEqual(stored.byVote, { Keating: { "Coalition supporters": [21] }, Bishop: { "Coalition supporters": [67] } });
  assert.equal(stored.sample, 1003);
  assert.equal(verifyRecord(stored), 5, "four subgroup shares plus the printed sample count");
  assert.ok(fs.existsSync(path.join(ROOT, "data", stored.html)), `${record.troveId}: retained source HTML`);
  assert.equal(fs.readFileSync(path.join(ROOT, "data", stored.pdf)).subarray(0, 5).toString(), "%PDF-", `${record.troveId}: retained source PDF`);
}

const war = recordsById.get("47164125");
assert.equal(war.measure, "government-performance");
assert.deepEqual(war.cols, ["satisfied", "dissatisfied", "undecided", "unable_to_give_opinion"]);
assert.deepEqual(war.byIncome["UAP-CP Government"]["Lowest incomes"], [26, 38, 28, 5]);
assert.deepEqual(war.byArea["UAP-CP Government"].Rural, [37, 38, null, 3]);
assert.deepEqual(war.byVote["UAP-CP Government"]["Labour voters"], [null, 48, null, 2]);
const curtin = recordsById.get("230585805");
assert.equal(curtin.measure, "job-rating");
assert.deepEqual(curtin.byVote.Curtin["Labour voters"], [49, 39, 7, 2, 3]);
assert.deepEqual(curtin.byVote.Curtin["Non-Labour voters"], [24, 48, 22, 3, 3]);
const chifley = recordsById.get("35983295");
assert.equal(chifley.measure, "government-performance");
assert.deepEqual(chifley.byAge["Chifley Government"]["40 and over"], [37, 52, 11]);
assert.deepEqual(chifley.byVote["Chifley Government"]["Liberal-Country voters"], [15, 73, 12]);
const ppm = recordsById.get("118173238");
assert.equal(ppm.measure, "preferred-prime-minister");
assert.deepEqual(ppm.bySex.Keating, { Women: [32], Men: [43] });
assert.deepEqual(ppm.bySex.Downer, { Women: [40], Men: [33] });
const occupation = recordsById.get("45701295");
assert.equal(occupation.measure, "voting-intention-by-occupation");
assert.deepEqual(occupation.groups["Professional, executive and big business"], [14, 79, 7]);
assert.deepEqual(occupation.groups["Small business owners"], [43, 49, 8]);
assert.deepEqual(occupation.groups["Farm owners"], [17, 75, 8]);
assert.deepEqual(occupation.groups["Semi-skilled"], [64, 29, 7]);
assert.deepEqual(occupation.parties, ["alp", "coalition", "undecided"], "Labour/LCP/Undecided printed columns map to party ids without a reversal");
for (const table of evidence.switchTables) {
  assert.equal(table.measure, "vote-switch-recalled-1940-to-current-choice");
  for (const forbidden of ["overall", "dims", "parties", "groups"]) assert.ok(!(forbidden in table), `${table.id}: no ${forbidden} / primary vector`);
  assert.ok(table.sourceQuotes.some((quote) => quote.semanticAnchors?.base));
  assert.ok(table.sourceQuotes.some((quote) => quote.semanticAnchors?.question));
}
const recall42 = recordsById.get("245193944");
assert.deepEqual(recall42.recallRows.map((row) => row.cells.map((cell) => cell.share)), [[84, 6, 9, 1], [76, 9, 13, 2]]);
const recall43 = recordsById.get("231739920");
assert.deepEqual(recall43.recallRows.map((row) => row.cells.map((cell) => cell.share)), [[70, 14, 5, 4, 4, 2, 1], [62, 19, null, 5, 6, 5, 3]], "destinations keep each recalled base's raw source order");
assert.equal(recall43.recallRows[1].cells.find((cell) => cell.kind === "retention").share, 62, "UAP-CP retention in its own recalled base");
assert.equal(recall43.recallRows[1].cells.find((cell) => cell.currentChoice === "Labor").share, 5, "UAP-CP-to-Labor switch in its own recalled base");
assert.equal(recall43.recallRows[1].cells.find((cell) => cell.currentChoice === "Communist").share, null, "unprinted Communist destination is not an arithmetic zero");

assert.equal(censusVotingTables.length, 18, "eighteen additional voting-intention records");
assert.equal(censusLeaderTables.length, 15, "fifteen separate approval, popularity and party-choice records");
assert.deepEqual(evidence.tables.find((record) => record.troveId === "74629988").groups["Under 30"], [46, 25]);
assert.equal(recordsById.get("42019253").groups["60+"][2], 11, "sixty-plus Other is now anchored by clear independent reprint 46765952");
assert.deepEqual(recordsById.get("118115414").overall, { alp: 41, coalition: 45, democrat: 6, greens: 3.5 }, "migrant-origin national context is quoted without creating a model wave");
assert.equal(recordsById.get("107920425").provenance.includes("secondary letter"), true, "religious poll report remains secondary, not original table provenance");
assert.deepEqual(recordsById.get("110336571").groups["Professional, business owners and managers"], [66, 20, 15], "printed 101-point occupational row preserved");
assert.deepEqual(recordsById.get("136963841").groups.NSW, [52], "federal ALP by state only, not the separate State-election column");
assert.equal(recordsById.get("110708443").groups["70+"][0], 48);
assert.equal(recordsById.get("110714790").pollster, "ASRB");
assert.deepEqual(recordsById.get("110714790").groups.Women, [43.5, 49.9]);
assert.deepEqual(recordsById.get("110765540").groups.Metropolitan, [45.8, 46.6]);
assert.deepEqual(recordsById.get("110720227").groups["Blue collar"], [62.8, 34.4]);
assert.deepEqual(recordsById.get("118115414").groups.Asia, [60.5, null, 1.5, null], "migrant-origin residual cells left uncomputed");
assert.equal(recordsById.get("102200912").leaderRoles.Hawke, "ACTU president (not a party or parliamentary leader)");
assert.deepEqual(recordsById.get("102200912").byVote.Hawke["DLP voters"], [null, 53, null]);
assert.deepEqual(recordsById.get("110619300").byVote.McMahon["ALP voters"], [null, null, null], "unreadable approve cell cannot be supplied from the lead");
assert.equal(recordsById.get("110699589").sample, 2073, "February approval cohort not confused with May's other sample");
assert.deepEqual(recordsById.get("110715076").bySex.Anthony.Women, [null, null, null, null], "damaged Anthony female glyphs stay null");
assert.equal(recordsById.get("110749038").measure, "leader-popularity", "leader popularity never becomes PPM");
assert.deepEqual(recordsById.get("110749038").byVoteAgainstLeader.Anthony["Country Party voters"], [73]);
assert.deepEqual(recordsById.get("97802157").byState["Curtin Labour Government"].NSW, [63, 30, null]);
assert.deepEqual(recordsById.get("97802157").byVoteCurrentApril1943["Curtin Labour Government"]["UAP-CP voters"], [null, 44, null]);
assert.deepEqual(recordsById.get("125635324").byVote.Hawke["Labor voters"], [69], "Labor party leader choice, never PPM");
assert.equal(recordsById.get("125635324").pollster, "Saulwick", "the 1981 party-leader-choice source's house is not left as Morgan Gallup");
assert.equal(recordsById.get("118164838").sample, 2108, "state approval uses the AGB cohort only");
assert.deepEqual(recordsById.get("118164838").byState.Hewson["Western Australia"], [58, 19, null]);
assert.equal(recordsById.get("126932862").measure, "preferred-prime-minister");
assert.deepEqual(recordsById.get("126932862").bySex.Keating.Women, [32]);

const censusCaptures = new Set();
for (const record of [...censusVotingTables, ...censusLeaderTables]) {
  censusCaptures.add(record.troveId);
  for (const id of record.corroboratingTroveIds || []) censusCaptures.add(id);
  for (const quote of record.sourceQuotes) censusCaptures.add(quote.troveId);
}
for (const reviewedWithoutNewCells of ["126931663", "126948101"]) censusCaptures.add(reviewedWithoutNewCells);
assert.equal(censusCaptures.size, 37, "all fresh source, corroboration and reviewed-without-new-cells captures, including 46765952, are represented");
for (const id of censusCaptures) {
  const html = path.join(ROOT, ".build", "poll-articles", "Trove articles", `trove-demographics-${id}.html`);
  const pdf = path.join(ROOT, ".build", "poll-articles", "Trove articles", `trove-demographics-${id}.pdf`);
  assert.ok(fs.existsSync(html), `${id}: saved official OCR HTML physically exists`);
  assert.ok(fs.readFileSync(html, "utf8").includes("<div class='zone'"), `${id}: real source, not challenge HTML`);
  assert.ok(fs.existsSync(pdf), `${id}: saved PDF physically exists`);
  assert.equal(fs.readFileSync(pdf).subarray(0, 5).toString(), "%PDF-", `${id}: capture is a real PDF`);
}

const conditional = omissionRawTables.find((record) => record.troveId === "26417974");
assert.deepEqual(conditional.rows.map((row) => row.cells), [[10, 8, 82], [3, 5, 92], [6, 4, 46], [1, 2, 41]], "conditional leader bases and weighted composite answers stay separate");
assert.ok(conditional.reviewedTroveIds.includes("245092250"), "the wrong lead id is retained as reviewed evidence, not used for figures");
assert.deepEqual(omissionRawTables.find((record) => record.troveId === "26677364").rows[0].cells, [null, 56], "too-young-in-1946 has no recalled vote rather than a derived zero");
assert.deepEqual(omissionRawTables.find((record) => record.id === "trove-morgan-1973-alp-age-three-periods-136965440").sampleByPeriod, { gallup_1969: 7215, gallup_1972: 7740, february_1973: 1996 });
assert.equal(omissionRawTables.find((record) => record.troveId === "136968493").rows[0].cells[2], null, "damaged hypothetical DLP cell is never completed from 100");
assert.equal(omissionRawTables.find((record) => record.troveId === "136968493").sample, 270, "Two hundred and seventy is verified as a printed numeric sample");
assert.equal(omissionRawTables.find((record) => record.troveId === "118121359").rows[0].label.toLowerCase().includes("new party"), true, "30 is the Joh/Peacock new-party scenario, not mislabelled ALP");
assert.equal(omissionLeaderTables.find((record) => record.troveId === "236920782").byCohort.Fraser["Swinging voters"][2], null, "unprinted swinging-voter residual remains null");
assert.equal(omissionLeaderTables.find((record) => record.troveId === "110622798").byVote.McMahon["L-CP voters"][1], null, "damaged 2J disapproval remains null");
assert.equal(omissionVotingTables.find((record) => record.troveId === "110709127").groups.NSW[0], null, "unreadable NSW federal ALP cell stays null");
assert.equal(omissionVotingTables.find((record) => record.troveId === "120873568").groups["Western Australia"][0], null, "an ALP fall alone gives no WA ALP level");
for (const raw of omissionRawTables) {
  for (const forbidden of ["overall", "dims", "parties", "groups", "byVote", "bySex"]) assert.ok(!(forbidden in raw), `${raw.id}: raw conditional evidence has no ordinary ${forbidden} vector`);
  assert.ok(raw.columns.length > 0 && raw.rows.length > 0, `${raw.id}: raw table has declared columns and rows`);
  for (const row of raw.rows) assert.equal(row.cells.length, raw.columns.length, `${raw.id}: ${row.label} has one nullable cell per column`);
}
const omissionCaptureIds = new Set();
for (const record of [...omissionVotingTables, ...omissionLeaderTables, ...omissionSwitchTables, ...omissionRawTables]) {
  omissionCaptureIds.add(record.troveId);
  for (const id of record.corroboratingTroveIds || []) omissionCaptureIds.add(id);
  for (const id of record.reviewedTroveIds || []) omissionCaptureIds.add(id);
  for (const quote of record.sourceQuotes) omissionCaptureIds.add(quote.troveId);
}
for (const id of ["230069271", "46765952"]) omissionCaptureIds.add(id);
assert.equal(omissionCaptureIds.size, 44, "all 44 primary, corroborating and reviewed source captures for this omission batch are retained");
for (const id of omissionCaptureIds) {
  const html = path.join(ROOT, ".build", "poll-articles", "Trove articles", `trove-demographics-${id}.html`);
  const pdf = path.join(ROOT, ".build", "poll-articles", "Trove articles", `trove-demographics-${id}.pdf`);
  assert.ok(fs.existsSync(html), `${id}: omission source HTML physically exists`);
  assert.ok(fs.readFileSync(html, "utf8").includes("<div class='zone'"), `${id}: source contains real zone-based OCR`);
  assert.ok(fs.existsSync(pdf), `${id}: omission source PDF physically exists`);
  assert.equal(fs.readFileSync(pdf).subarray(0, 5).toString(), "%PDF-", `${id}: valid native or text-rendition PDF`);
}
assert.equal(residueRawTables.length, 28, "28 raw-only residue tables preserve partial, conditional, local and multi-period scopes without creating ordinary facet rows");
assert.equal(new Set(residueRawTables.map((record) => record.troveId)).size, 20, "20 primary source documents feed the 28 scoped residue records");
for (const record of residueRawTables) {
  assert.equal(record.sample === null || record.troveId === "128255707" && record.id.endsWith("current-alp-128255707"), true, `${record.id}: only the exact printed Canberra720 count is numeric`);
  assert.ok(record.sourceQuotes.every((quote) => quote.troveId === record.troveId), `${record.id}: every cell quote comes from the primary source`);
  const html = path.join(ROOT, ".build", "poll-articles", "Trove articles", `trove-demographics-${record.troveId}.html`);
  const pdf = path.join(ROOT, ".build", "poll-articles", "Trove articles", `trove-demographics-${record.troveId}.pdf`);
  assert.ok(fs.readFileSync(html, "utf8").includes("<div class='zone'"), `${record.id}: real source OCR`);
  assert.equal(fs.readFileSync(pdf).subarray(0, 5).toString(), "%PDF-", `${record.id}: retained text-rendition or facsimile PDF`);
}
assert.deepEqual(recordsById.get("106984546").rows.map((row) => row.cells), [[46, 42, 8], [44, 47, 8]], "two dated national Senate waves remain Senate-scoped, not House primaries");
assert.deepEqual(recordsById.get("106994008").rows.map((row) => row.cells), [[46, null, 7], [49, 45, null]], "current Senate ALP remains null rather than derived from July or near-even prose");
assert.deepEqual(recordsById.get("247302706").rows.map((row) => row.cells), [[83, 10, 7], [87, 7, 6]], "conditional Liberal and Country second-preference bases stay explicit");
assert.deepEqual(recordsById.get("79826022").rows.map((row) => row.cells), [[null, 19, 9], [85, null, null]], "damaged second-preference complements remain null while three clean cells are admitted");
assert.deepEqual(all.find((record) => record.id === "trove-residue-1955-20-marginal-seats-raw-266353272").rows[0].cells, [52, 42, 6], "marginal-seat raw 52/42/6 is not replaced by leaner54/46");
assert.equal(recordsById.get("131181635").rows[0].cells.reduce((sum, value) => sum + (value ?? 0), 0), 99, "the printed five-seat99-point anomaly is retained without a residual");
assert.equal(all.find((record) => record.id === "trove-residue-1974-unnamed-52-46-poll-250552639").rows[0].cells.reduce((sum, value) => sum + (value ?? 0), 0), 102, "the printed unnamed-poll102-point anomaly is retained without repair");
assert.deepEqual(recordsById.get("127011211").rows.map((row) => row.cells), [[52, 29, 19], [33, 42, 25]], "conditional land-rights responses and recalled-State-Labor subgroup stay issue-specific");
assert.deepEqual(recordsById.get("130564227").rows[0].cells, [55, 45], "minor-party respondents' second preferences never become a primary or all-voter vector");

const actual = JSON.parse(fs.readFileSync(STORE, "utf8"));
assert.equal(actual.rawTables.length, 51 + remainingBRawTables.length, "51 established raw/inert tables plus twelve scoped remaining-B tables stay outside ordinary facets");
assert.equal(actual.rawTables.filter(record => record.id?.startsWith("properB-") || record.id?.startsWith("alternateB-")).length, remainingBRawTables.length, "exactly twelve B records are in rawTables, not ordinary group-history voting/leader tables");
for (const record of [...actual.tables, ...actual.leaderTables, ...actual.switchTables, ...actual.rawTables].filter((record) => record.troveId)) {
  assert.equal(record.url, `https://trove.nla.gov.au/newspaper/article/${record.troveId}`, `${record.id}: original Trove source-host URL is stored`);
}
assert.deepEqual(actual, expectedStore(), "generated records reproduce the store exactly and idempotently");
const head = JSON.parse(execFileSync("git", ["show", "HEAD:data/newspapers-group-tables.json"], { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }));
assert.deepEqual(actual.tables.filter((record) => !record.troveId && !record.newsBankDocRef), head.tables.filter((record) => !record.troveId && !record.newsBankDocRef), "every existing Newspapers.com voting table is byte-for-byte preserved");
assert.deepEqual((actual.leaderTables || []).filter((record) => !record.troveId && !record.newsBankDocRef), (head.leaderTables || []).filter((record) => !record.troveId && !record.newsBankDocRef), "every existing ASRB leader table is preserved");
assert.equal(actual.tables.filter((record) => !record.troveId).length, head.tables.filter((record) => !record.troveId).length, "all existing non-Trove voting tables plus the new sourced NewsBank tables are preserved");
assert.equal(actual.leaderTables.filter((record) => !record.troveId).length, (head.leaderTables || []).filter((record) => !record.troveId).length, "all original ASRB leadership tables plus the sourced NewsBank leadership tables are preserved");

const unresolved = JSON.parse(fs.readFileSync(UNRESOLVED, "utf8"));
assert.equal(new Set(unresolved.map((item) => item.troveId)).size, unresolved.length, "each candidate/source has one complete admission or unresolved record");
for (const id of ["122526447", "133931123", "107899001", "110881704", "116451408", "127231079", "127203077", "47334943", "122274329", "47164125", "45701295", "35983295", "42019253", "110336571", "110619300", "110715076", "110748929", "245092250", "25891700", "236920782", "266335911", "110622798", "110709127", "136968493", "120873568", "120887349"]) {
  assert.ok(unresolved.some((item) => item.troveId === id && item.reason), `${id}: explicit ambiguity or OCR reason retained`);
}
for (const id of ["122526447", "107899001", "110881704", "116451408", "127231079", "127203077", "47334943", "122274329", "120887349"]) assert.ok(!sourceIds.has(id), `${id}: rejected source has no generated table`);
assert.ok(sourceIds.has("133931123"), "clear 133931123 age measures are distinct from ambiguous cells");
assert.ok(sourceIds.has("26417974") && !sourceIds.has("245092250"), "conditional figures name the correct source, not the supplied non-conditional lead");
assert.ok(unresolved.some((item) => item.troveId === "230739836" && item.resolutionSourceId === "244149295"), "1949 Victoria OCR conflict names its corroborating source");
assert.equal(unresolved.find((item) => item.troveId === "120887349").status, "rejected-no-cached-official-ocr");

const changed = structuredClone(evidence.tables[0]);
changed.groups.Men[3] = 13;
assert.throws(() => verifyRecord(changed), /13 is not printed|not printed in its/, "an invented value is rejected");
const uncovered = structuredClone(evidence.tables[0]);
uncovered.sourceQuotes = uncovered.sourceQuotes.filter((quote) => !quote.covers?.includes("groups"));
assert.throws(() => verifyRecord(uncovered), /every numeric demographic value has a quote/, "removing a source quote exposes its cells");
const nullable = structuredClone(evidence.tables[0]);
nullable.groups.Men[3] = null;
assert.doesNotThrow(() => verifyRecord(nullable), "unprinted cells may be null without arithmetic completion");
const badRecall = structuredClone(recall42);
badRecall.dims = { invented: ["total"] };
assert.throws(() => verifyRecord(badRecall), /must not have a total/, "a vote-recall record cannot gain a total/dims/primary vector");
const changedRecall = structuredClone(recall42);
changedRecall.recallRows[0].cells[0].share = 83;
assert.throws(() => verifyRecord(changedRecall), /83 is not printed|not printed in its/, "an invented recall share is rejected");
const unanchoredRecall = structuredClone(recall42);
unanchoredRecall.sourceQuotes = unanchoredRecall.sourceQuotes.filter((quote) => !quote.semanticAnchors?.question);
assert.throws(() => verifyRecord(unanchoredRecall), /question quote anchor required/, "recalled-vote question and base anchors are mandatory");
const changedRaw = structuredClone(conditional);
changedRaw.rows[0].cells[0] = 11;
assert.throws(() => verifyRecord(changedRaw), /11 is not printed|not printed in its/, "an invented raw conditional cell is rejected too");

console.log(JSON.stringify({ acceptedVotingTables: evidence.tables.length, acceptedLeaderTables: evidence.leaderTables.length, acceptedSwitchTables: evidence.switchTables.length, acceptedRawTables: evidence.rawTables.length, acceptedPrimarySources: sourceIds.size, previousExtensionSources: extensionIds.length, previousExtensionNumericCells: extensionCellCount, censusTables: censusVotingTables.length + censusLeaderTables.length, censusPrimarySources: new Set([...censusVotingTables, ...censusLeaderTables].map((record) => record.troveId)).size, censusSourceCaptures: censusCaptures.size, censusNumericCells: newCensusCellCount, newOmissionRecords: 36, newOmissionNumericCells: omittedCellCount, corroborationFilledNumericCells: 17, omissionSourceCaptures: omissionCaptureIds.size, verifiedNumericCells: evidence.numericCells, preservedExistingTables: head.tables.filter((record) => !record.troveId).length, preservedExistingLeaderTables: head.leaderTables.filter((record) => !record.troveId).length, unresolvedEntries: unresolved.length }, null, 2));
console.log("trove demographic generator/source verification ok");
