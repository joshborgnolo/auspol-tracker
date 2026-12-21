/* Tests for extract-secnewgate.mjs – the SEC Newgate "Mood of the Nation"
   reader behind the National-direction panel's SEC Newgate rows –
   against the cached reports (.build/secnewgate-src, tracked) and synthetic
   media-API items for the discovery rules.
   Run: node .build/test-secnewgate.mjs */
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { titleMonthOf, pickReports, methodologyOf, directionPageOf, directionChartOf, stateTableOf, reconcileStateTables, concernTableOf, g4BestPartyOf, gridPageOf, heatGridOf, gridTileCount, motnStatementsOf, motnStatementYm, socialCohesionOf, JSON_WAITS, PROBE_JSON_WAITS }
  from "./extract-secnewgate.mjs";

assert.deepEqual(PROBE_JSON_WAITS, [20, 20, 20],
  "a dispatched probe tries briefly, then hands an upstream wall to this run's full retry ladder");
assert.equal(JSON_WAITS.reduce((sum, seconds) => sum + seconds, 0), 12 * 60,
  "the full updater keeps its 12-minute upstream-wall retry ladder");

const SRC = ".build/secnewgate-src";
const cached = fs.readdirSync(SRC).filter((f) => f.endsWith(".json"))
  .map((f) => ({
    slug: f.replace(/\.json$/, ""),
    sidecar: JSON.parse(fs.readFileSync(path.join(SRC, f), "utf8")),
  }));
// wave-null sidecars are the cached specials – keep them off the sort
const reports = cached.filter((r) => r.sidecar.wave != null)
  .sort((a, b) => a.sidecar.wave - b.sidecar.wave);
const specials = cached.filter((r) => r.sidecar.special === true);
for (const s of specials) {
  assert.equal(s.sidecar.wave, null, `${s.slug}: a special's sidecar carries wave: null`);
  assert.ok(fs.existsSync(path.join(SRC, s.slug + ".txt")), `${s.slug}: its report text is cached with it`);
}
assert.equal(reports.length, 8, "the cached wave set (Jul 2025 on)");

// ---- the cache facts, pinned ------------------------------------------------
assert.deepEqual(reports.map((r) => [r.sidecar.wave, r.sidecar.date, r.sidecar.dateStart, r.sidecar.sample]), [
  [21, "2025-07-16", "2025-07-08", 1855],
  [22, "2025-09-15", "2025-09-09", 1212],
  [23, "2025-11-03", "2025-10-29", 1208],
  [24, "2026-02-09", "2026-02-02", 2166],
  [25, "2026-05-18", "2026-05-13", 1210],
  [26, "2026-07-13", "2026-07-02", 1975],
  [27, "2026-09-14", "2026-09-08", 1659],
  [28, "2026-11-23", "2026-11-20", 1524],
], "the sidecars the extractor wrote");
assert.deepEqual(reports.map((r) => [r.sidecar.wave, r.sidecar.url, r.sidecar.published]), [
  [21, "https://www.secnewgate.com.au/wp-content/uploads/2025/07/SEC-Newgate-Mood-of-the-Nation-Report-July-2025.pdf", "2025-07-29T16:58"],
  [22, "https://www.secnewgate.com.au/wp-content/uploads/2025/09/SEC-Newgate-Mood-of-the-Nation-Report-September-2025.pdf", "2025-09-24T11:16"],
  [23, "https://www.secnewgate.com.au/wp-content/uploads/2025/11/SEC-Newgate-Mood-of-the-Nation-Report-November-2025.pdf", "2025-11-10T17:24"],
  [24, "https://www.secnewgate.com.au/wp-content/uploads/2026/02/SEC-Newgate-Mood-of-the-Nation-Report-February-2026-1.pdf", "2026-02-17T16:51"],
  [25, "https://www.secnewgate.com.au/wp-content/uploads/2026/05/SEC-Newgate-Mood-of-the-Nation-Report-May-2026-1.pdf", "2026-05-27T13:03"],
  [26, "https://www.secnewgate.com.au/wp-content/uploads/2026/07/SEC-Newgate-Mood-of-the-Nation-Report-July-2026.pdf", "2026-07-21T16:50"],
  [27, "https://www.secnewgate.com.au/wp-content/uploads/2026/09/SEC-Newgate-Mood-of-the-Nation-September-2026-Report.pdf", "2026-09-22T15:29"],
  [28, "https://www.secnewgate.com.au/wp-content/uploads/2026/11/SEC-Newgate-Mood-of-the-Nation-Report-Nov-2026-W28.pdf", "2026-11-27T17:16"],
], "the sidecar release links (the report PDFs their posts 301 to) and publish stamps (site-local times)");
assert.deepEqual(reports.map((r) => [r.sidecar.wave, r.sidecar.method]), [
  [21, "https://www.secnewgate.com.au/wp-content/uploads/2025/07/NGR-2203003-MOTN-Methodology-Disclosure-Statement-July-2025-1.pdf"],
  [22, "https://www.secnewgate.com.au/wp-content/uploads/2025/09/NGR-2203003-MOTN-Methodology-Disclosure-Statement-September-2025.pdf"],
  [23, "https://www.secnewgate.com.au/wp-content/uploads/2025/11/NGR-2203003-MOTN-Methodology-Disclosure-Statement-November-2025-F1-1.pdf"],
  [24, "https://www.secnewgate.com.au/wp-content/uploads/2026/02/NGR-2203003-MOTN-Methodology-Disclosure-Statement-FEBRUARY-2026.pdf"],
  [25, "https://www.secnewgate.com.au/wp-content/uploads/2026/05/NGR-2203003-MOTN-Methodology-Disclosure-Statement-May-2026.pdf"],
  [26, "https://www.secnewgate.com.au/wp-content/uploads/2026/07/NGR-2203003-MOTN-Methodology-Disclosure-Statement-July-2026.pdf"],
  [27, "https://www.secnewgate.com.au/wp-content/uploads/2026/09/NGR-2203003-MOTN-Methodology-Disclosure-Statement-September-2026.pdf"],
  [28, "https://www.secnewgate.com.au/wp-content/uploads/2026/12/NGR-2203003-MOTN-Methodology-Disclosure-Statement-November-2026.pdf"],
], "the sidecar APC statement links off the disclosure library");

// ---- titleMonthOf ------------------------------------------------------------
assert.equal(titleMonthOf("SEC Newgate Mood of the Nation &#8211; September 2026 Report"), "2026-09",
  "the &#8211; entity decodes");
assert.equal(titleMonthOf("SEC-Newgate-Mood-of-the-Nation-Report-November-2025"), "2025-11",
  "dashed title");
assert.equal(titleMonthOf("SEC Newgate Mood of the Nation National Report -November-24- EMBARGOED"), "2024-11",
  "a two-digit year is the survey's own era (2022 on)");
assert.equal(titleMonthOf("SEC Newgate Mood of the Nation Report"), null, "no month");
assert.equal(titleMonthOf("SEC Newgate Omnibus Poll March 2024"), "2024-03",
  "any month+year extracts; the Mood-of-the-Nation and report filters are pickReports' job");

// ---- pickReports ---------------------------------------------------------------
const item = (rendered, url, rest) => ({ title: { rendered }, source_url: url, ...rest });
const picked = pickReports([
  item("SEC Newgate Mood of the Nation &#8211; September 2026 Report",
    "https://www.secnewgate.com.au/wp-content/uploads/2026/09/SEC-Newgate-Mood-of-the-Nation-September-2026-Report.pdf",
    { link: "https://www.secnewgate.com.au/report-september-2026/", date: "2026-09-22T15:29:00" }),
  item("SEC Newgate Mood of the Nation &#8211; September 2026 Report &#8211; EMBARGOED",
    "https://www.secnewgate.com.au/wp-content/uploads/2026/09/SEC-Newgate-Mood-of-the-Nation-September-2026-Report-EMBARGOED.pdf"),
  item("SEC Newgate Mood of the Nation &#8211; Special Edition April 2026 Report",
    "https://www.secnewgate.com.au/wp-content/uploads/2026/04/SEC-Newgate-Mood-of-the-Nation-Special-Edition-April-2026-Report.pdf"),
  item("SEC Newgate Mood of the Nation &#8211; Queensland Edition Report September 2026",
    "https://www.secnewgate.com.au/wp-content/uploads/2026/09/SEC-Newgate-Mood-of-the-Nation-Queensland-Edition-Report-September-2026.pdf"),
  item("SEC Newgate Mood of the Nation National Report -November-24- EMBARGOED",
    "https://www.secnewgate.com.au/wp-content/uploads/2024/11/Mood-of-the-Nation-Report-November-2024-EMBARGOED.pdf"),
  item("SEC Newgate Mood of the Nation &#8211; September 2026 Report",
    "https://www.secnewgate.com.au/wp-content/uploads/2026/09/mood-of-the-nation-september-2026.mp4"),
  item("Mood of the Nation infographic &#8211; September 2026",
    "https://www.secnewgate.com.au/wp-content/uploads/2026/09/infographic.pdf"),
]);
assert.deepEqual(picked, [{
  ym: "2026-09",
  urls: [{
    url: "https://www.secnewgate.com.au/wp-content/uploads/2026/09/SEC-Newgate-Mood-of-the-Nation-September-2026-Report.pdf",
    page: "https://www.secnewgate.com.au/wp-content/uploads/2026/09/SEC-Newgate-Mood-of-the-Nation-September-2026-Report.pdf",
    published: "2026-09-22T15:29",
  }],
}], "the clean report only, its PDF as the release link (the report posts 301 to it) and its upload time, the media item's page link ignored: embargoed twin set aside, specials and Queensland out, pre-2025-07 out, non-PDFs out");

const onlyEmbargoed = pickReports([
  item("SEC Newgate Mood of the Nation Report -August-25- EMBARGOED",
    "https://www.secnewgate.com.au/wp-content/uploads/2025/08/Mood-of-the-Nation-Report-August-2025-EMBARGOED.pdf"),
]);
assert.equal(onlyEmbargoed.length, 1, "an embargoed upload is used when it is the only one");
assert.deepEqual(onlyEmbargoed[0].urls[0],
  { url: "https://www.secnewgate.com.au/wp-content/uploads/2025/08/Mood-of-the-Nation-Report-August-2025-EMBARGOED.pdf",
    page: "https://www.secnewgate.com.au/wp-content/uploads/2025/08/Mood-of-the-Nation-Report-August-2025-EMBARGOED.pdf",
    published: null },
  "an item with no date still yields a null published stamp, not a crash");

// ---- methodologyOf, directionPageOf, directionChartOf against the cache ---------
for (const { slug, sidecar } of reports) {
  const text = fs.readFileSync(path.join(SRC, slug + ".txt"), "utf8");
  const meta = methodologyOf(text);
  assert.ok(meta, `${slug}: a tracking wave`);
  assert.equal(meta.wave, sidecar.wave, `${slug}: wave`);
  assert.deepEqual([meta.date, meta.dateStart, meta.sample],
    [sidecar.date, sidecar.dateStart, sidecar.sample], `${slug}: fieldwork + sample`);
  assert.deepEqual(meta.problems, [], `${slug}: methodology clean`);
  assert.equal(directionPageOf(text), sidecar.wave === 28 ? 7 : 8, `${slug}: the direction chart's page`);

  const chart = directionChartOf(fs.readFileSync(path.join(SRC, slug + ".bbox.html"), "utf8"));
  assert.equal(chart.columns.length, sidecar.wave, `${slug}: one column per wave of the series`);
  assert.deepEqual(chart.problems, [], `${slug}: chart clean`);
  const last = chart.columns[chart.columns.length - 1];
  sidecar.endpoint = { right: last.right, wrong: last.wrong };
}
// the eight endpoints, pinned
assert.deepEqual(reports.map((r) => [r.sidecar.wave, r.sidecar.endpoint.wrong, r.sidecar.endpoint.right]), [
  [21, 56, 44], [22, 59, 41], [23, 61, 39], [24, 63, 37],
  [25, 66, 34], [26, 68, 32], [27, 68, 32], [28, 73, 27],
]);

// ---- stateTableOf against the cache: the per-state direction table -------------
// each report's table = a MAR ’22 anchor + the wave's own and its two
// predecessors' tracking waves (the April 2026 special asked no direction
// question, which is why May 2026's window reaches back to Nov 2025)
const STATE_COLUMNS = {
  21: ["2022-03", "2025-02", "2025-04", "2025-07"],
  22: ["2022-03", "2025-04", "2025-07", "2025-09"],
  23: ["2022-03", "2025-07", "2025-09", "2025-11"],
  24: ["2022-03", "2025-09", "2025-11", "2026-02"],
  25: ["2022-03", "2025-11", "2026-02", "2026-05"],
  26: ["2022-03", "2026-02", "2026-05", "2026-07"],
  27: ["2022-03", "2026-05", "2026-07", "2026-09"],
  28: ["2022-03", "2026-07", "2026-09", "2026-11"],
};
const rawStateTables = new Map(reports.map(({ slug, sidecar }) => [sidecar.wave, {
  ym: sidecar.date.slice(0, 7),
  table: stateTableOf(fs.readFileSync(path.join(SRC, slug + ".bbox.html"), "utf8")),
}]));
const stateTables = reconcileStateTables(rawStateTables);
const stateRights = {}, statePairs = {};
for (const { slug, sidecar } of reports) {
  const t = stateTables.get(sidecar.wave).table;
  assert.deepEqual(t.problems, [], `${slug}: state table clean`);
  assert.deepEqual(t.columns, STATE_COLUMNS[sidecar.wave], `${slug}: anchor + trailing tracking waves`);
  assert.deepEqual(Object.keys(t.states), ["NSW", "VIC", "QLD", "SA", "WA"], `${slug}: the five mainland states`);
  const ownYm = sidecar.date.slice(0, 7);
  assert.equal(t.columns[t.columns.length - 1], ownYm, `${slug}: last column is its own wave's month`);
  for (const [st, row] of Object.entries(t.states)) {
    assert.equal(row.right, row.cells[ownYm], `${slug} ${st}: the pair's right == its own column`);
    assert.equal(row.right + row.wrong, 100, `${slug} ${st}: the pair sums to 100`);
    for (const [ym, v] of Object.entries(row.cells)) ((stateRights[st] ||= {})[ym] ||= []).push(v);
    (statePairs[st] ||= {})[ownYm] = { right: row.right, wrong: row.wrong };
  }
}
// wave 28 printed July and September under stale May and July labels; only
// unanimous agreement with every state's own reports permits relabelling
{
  const conflict = structuredClone(rawStateTables);
  conflict.get(28).table.states.NSW.cells["2026-05"] = 39;
  assert.deepEqual(reconcileStateTables(conflict).get(28).table.columns,
    rawStateTables.get(28).table.columns, "a value mismatch preserves the reprint-conflict guard");
}
// the trailing reprint columns repeat the waves' own values verbatim – no
// state-direction revisions on file
for (const [st, months] of Object.entries(stateRights))
  for (const [ym, vals] of Object.entries(months))
    assert.deepEqual([...new Set(vals)], [statePairs[st]?.[ym]?.right ?? vals[0]],
      `${st} ${ym}: every reprint agrees with the wave's own report`);

// data/sec-direction-states.json carries exactly what the cached reports
// print, merged the way the extractor merges it
{
  const expectSeries = {};
  for (const st of ["NSW", "VIC", "QLD", "SA", "WA"]) {
    expectSeries[st] = Object.keys(stateRights[st]).sort().map((ym) => {
      const pair = statePairs[st]?.[ym];
      return pair ? { month: ym, right: pair.right, wrong: pair.wrong }
                  : { month: ym, right: stateRights[st][ym][stateRights[st][ym].length - 1] };
    });
  }
  const banked = JSON.parse(fs.readFileSync("data/sec-direction-states.json", "utf8"));
  assert.deepEqual(banked.states, ["NSW", "VIC", "QLD", "SA", "WA"], "the sidecar's state order");
  assert.deepEqual(banked.series, expectSeries,
    "the banked state series matches the cached reports (rerun extract-secnewgate.mjs)");
  assert.deepEqual(banked.series.NSW.map((e) => e.month), [
    "2022-03", "2025-02", "2025-04", "2025-07", "2025-09",
    "2025-11", "2026-02", "2026-05", "2026-07", "2026-09", "2026-11",
  ], "the anchor, the two pre-horizon reprints and the eight cached waves");
  assert.ok(banked.series.NSW.every((e) => (e.wrong == null) === (e.month < "2025-07")),
    "before the 2025-07 cache horizon the entries are right-direction-only reprints");
  assert.deepEqual(banked.series.VIC.find((e) => e.month === "2026-09"),
    { month: "2026-09", right: 26, wrong: 74 }, "Victoria's equal-record-low wave");
  for (const st of banked.states)
    for (const e of banked.series[st])
      if (e.wrong != null) assert.equal(e.right + e.wrong, 100, `${st} ${e.month}: pair sums to 100`);
}

// ---- concernTableOf against the cache: the B1 unprompted-concerns table --------
// each report's grid = a MAR ’22 anchor + the wave's own and its two
// predecessors' B1 months; unlike direction, the April 2026 special DID
// ask B1, so 2026-04 appears in the May and July 2026 grids
const CONCERN_COLUMNS = {
  21: ["2022-03", "2025-02", "2025-04", "2025-07"],
  22: ["2022-03", "2025-04", "2025-07", "2025-09"],
  23: ["2022-03", "2025-07", "2025-09", "2025-11"],
  24: ["2022-03", "2025-09", "2025-11", "2026-02"],
  25: ["2022-03", "2026-02", "2026-04", "2026-05"],
  26: ["2022-03", "2026-04", "2026-05", "2026-07"],
  27: ["2022-03", "2026-05", "2026-07", "2026-09"],
  28: ["2022-03", "2026-07", "2026-09", "2026-11"],
};
const concernMentions = {};   // label -> ym -> [mention...]
for (const { slug, sidecar } of reports) {
  const t = concernTableOf(fs.readFileSync(path.join(SRC, slug + ".txt"), "utf8"));
  assert.deepEqual(t.problems, [], `${slug}: concerns table clean`);
  assert.deepEqual(t.columns, CONCERN_COLUMNS[sidecar.wave], `${slug}: anchor + trailing B1 months (2026-04 included)`);
  assert.equal(t.columns[t.columns.length - 1], sidecar.date.slice(0, 7), `${slug}: last column is its own wave's month`);
  assert.ok(Object.keys(t.concerns).length >= 9 && Object.keys(t.concerns).length <= 12,
    `${slug}: the top ten-or-so issues`);
  for (const [lbl, cells] of Object.entries(t.concerns)) {
    assert.deepEqual(Object.keys(cells).sort(), [...t.columns].sort(), `${slug} '${lbl}': one cell per column`);
    for (const [ym, v] of Object.entries(cells)) ((concernMentions[lbl] ||= {})[ym] ||= []).push(v);
  }
}
// every sighting of the same issue-month agrees – no B1 revisions on file
for (const [lbl, months] of Object.entries(concernMentions))
  for (const [ym, vals] of Object.entries(months))
    assert.equal(new Set(vals).size, 1, `${lbl} ${ym}: every reprint agrees`);

// data/sec-issues.json carries exactly what the cached reports print,
// merged the way the extractor merges it
{
  const expectSeries = {};
  for (const lbl of Object.keys(concernMentions).sort())
    expectSeries[lbl] = Object.keys(concernMentions[lbl]).sort()
      .map((ym) => ({ month: ym, mention: concernMentions[lbl][ym][concernMentions[lbl][ym].length - 1] }));
  const banked = JSON.parse(fs.readFileSync("data/sec-issues.json", "utf8"));
  assert.deepEqual(banked.issues, Object.keys(expectSeries), "the alphabetical issue list");
  assert.deepEqual(banked.series, expectSeries,
    "the banked concerns series matches the cached reports (rerun extract-secnewgate.mjs)");
  assert.deepEqual(banked.series["Cost of living"].map((e) => e.month), [
    "2022-03", "2025-02", "2025-04", "2025-07", "2025-09", "2025-11",
    "2026-02", "2026-04", "2026-05", "2026-07", "2026-09", "2026-11",
  ], "all twelve B1 months incl. 2026-04 (the special's, via reprint)");
  assert.deepEqual(banked.series["Cost of living"][banked.series["Cost of living"].length - 1],
    { month: "2026-11", mention: 71 }, "November 2026's top concern");
  assert.equal(banked.series["Crime"][banked.series["Crime"].length - 1].mention, 20, "crime steady at 20");
  assert.equal(banked.series["Immigration & population"].find((e) => e.month === "2025-11").mention, 13,
    "immigration & population, Nov 2025");
}

// ---- g4BestPartyOf against the cache: the G4 best-party-on-cost-of-living
// table. The printed rows change with the era: Labor/Coalition only (to Sep
// 2025), + a "Neither / someone else" row (Nov 2025, Feb 2026), the four
// parties only (May 2026 on, when One Nation and the Greens joined the
// options). "Can't say" never prints; rest balances 100. Each table prints
// its own wave only – no reprints, no 2026-04 from the special.
const G4_SHAPES = {
  21: { alp: 38, lnp: 21, rest: 41 },
  22: { alp: 35, lnp: 22, rest: 43 },
  23: { alp: 33, lnp: 22, oth: 30, rest: 15 },
  24: { alp: 29, lnp: 22, oth: 31, rest: 18 },
  25: { alp: 23, onp: 20, lnp: 17, grn: 9, rest: 31 },
  26: { alp: 24, onp: 23, lnp: 14, grn: 10, rest: 29 },
  27: { alp: 23, onp: 22, lnp: 16, grn: 12, rest: 27 },
  28: { alp: 20, onp: 19, lnp: 21, grn: 13, rest: 27 },
};
const g4ByMonth = {};  // ym -> shares
for (const { slug, sidecar } of reports) {
  const g4 = g4BestPartyOf(fs.readFileSync(path.join(SRC, slug + ".txt"), "utf8"));
  assert.deepEqual(g4.problems, [], `${slug}: G4 table clean`);
  assert.equal(g4.ym, sidecar.date.slice(0, 7), `${slug}: the G4 header month is the wave's`);
  assert.deepEqual(g4.shares, G4_SHAPES[sidecar.wave], `${slug}: the G4 TOTAL column`);
  assert.equal(Object.values(g4.shares).reduce((s, v) => s + v, 0), 100, `${slug}: G4 sums to 100`);
  assert.equal("unsure" in g4.shares, false, `${slug}: "Can't say" never prints`);
  if (g4.ym < "2026-05") assert.ok(!("onp" in g4.shares) && !("grn" in g4.shares),
    `${slug}: One Nation and the Greens are not options before May 2026`);
  else assert.ok("onp" in g4.shares && "grn" in g4.shares && !("oth" in g4.shares),
    `${slug}: the four-party table from May 2026 on`);
  g4ByMonth[g4.ym] = g4.shares;
}

// data/sec-issues.json's bestParty block carries exactly what the cached
// reports print, keyed in month order across all eight waves
{
  const banked = JSON.parse(fs.readFileSync("data/sec-issues.json", "utf8"));
  assert.deepEqual(banked.bestParty, g4ByMonth,
    "the banked bestParty block matches the cached reports (rerun extract-secnewgate.mjs)");
  assert.deepEqual(Object.keys(banked.bestParty).sort(), Object.keys(g4ByMonth).sort(),
    "all eight wave months – and nothing from the April 2026 special");
  assert.equal("2026-04" in banked.bestParty, false, "the special prints no G4 column");
}

// ---- gridPageOf / heatGridOf against the cache: the B6 Political Heat
// Score grid ("Tracking the importance of 36 national priorities", page 4
// in reports that carry one), parsed by bbox GEOMETRY off <slug>.grid.bbox.html
// – the -layout text reflows the six tile columns into one another. Labels bank
// verbatim, so the university→University case flip (May 2026) shows as
// one changed key between waves.
const heatByMonth = {};   // ym -> { label: heat }
for (const { slug, sidecar } of reports.filter(({ slug }) => fs.existsSync(path.join(SRC, slug + ".grid.bbox.html")))) {
  const text = fs.readFileSync(path.join(SRC, slug + ".txt"), "utf8");
  const grid = fs.readFileSync(path.join(SRC, slug + ".grid.bbox.html"), "utf8");
  const info = gridPageOf(text);
  assert.equal(info.page, 4, `${slug}: the summary grid's page`);
  assert.equal(info.n, 36, `${slug}: 36 national priorities`);
  assert.equal(gridTileCount(grid), 36, `${slug}: the grid page itself counts 36 tiles`);
  const g = heatGridOf(grid, info.n);
  assert.deepEqual(g.problems, [], `${slug}: heat grid clean`);
  assert.equal(Object.keys(g.items).length, 36, `${slug}: every tile read`);
  for (const [label, v] of Object.entries(g.items)) {
    assert.ok(label.length >= 10, `${slug} '${label.slice(0, 40)}': a real label, not a fragment`);
    assert.ok(v.heat >= 0 && v.heat <= 60, `${slug} '${label.slice(0, 40)}': heat ${v.heat} inside 0–60`);
    assert.ok(v.ei >= 3 && v.ei <= 90, `${slug} '${label.slice(0, 40)}': EI ${v.ei} inside 3–90`);
  }
  const ym = sidecar.date.slice(0, 7);
  heatByMonth[ym] = {};
  for (const [label, v] of Object.entries(g.items)) heatByMonth[ym][label] = v.heat;
}
// the wave-27 grid's printed values, spot-pinned
const COST = "Reducing cost increases for household bills and other essential expenses";
assert.equal(heatByMonth["2026-09"][COST], 38, "Sep 2026: household-bill cost heat 38 (Jul 2025: 41)");
assert.equal(heatByMonth["2025-07"][COST], 41, "Jul 2025: the series peak");
assert.equal(heatByMonth["2026-09"]["Reducing crime and antisocial behaviour"], 23, "Sep 2026: crime second");
assert.equal(heatByMonth["2026-09"]["Strengthening our borders against illegal immigration"], 8, "Sep 2026: borders");
assert.equal(heatByMonth["2026-09"]["Increasing migration to fill workplace shortages"], 1, "Sep 2026: migration for shortages");
assert.equal(heatByMonth["2025-09"]["Reducing cost increases for household bills and other essential expenses"],
  heatByMonth["2025-09"][COST], "one cost tile only, never a double-count");
// the verbatim label flip: lower-case university through Feb 2026, capital U from May 2026
assert.ok(Object.keys(heatByMonth["2026-02"]).some((l) => l.includes("affordable university and TAFE")),
  "Feb 2026: lower-case university");
assert.ok(Object.keys(heatByMonth["2026-05"]).some((l) => l.includes("affordable University and TAFE")),
  "May 2026: capital University");
assert.ok(!Object.keys(heatByMonth["2026-05"]).some((l) => l.includes("affordable university and TAFE")),
  "May 2026: the old case is gone");
// every wave carries the same 36 priorities, the flip aside
{
  const keyset = (ym) => new Set(Object.keys(heatByMonth[ym]).map((l) => l.replace(/[uU]niversity and TAFE/, "UNIVERSITY and TAFE")));
  const base = keyset("2025-07");
  for (const ym of Object.keys(heatByMonth))
    assert.deepEqual(keyset(ym), base, `${ym}: the same 36 priorities as 2025-07, case-flip aside`);
}

// data/sec-issues.json's heatScore block carries exactly what the cached
// grid pages print, keyed in month order across every cached grid
{
  const banked = JSON.parse(fs.readFileSync("data/sec-issues.json", "utf8"));
  assert.deepEqual(banked.heatScore, heatByMonth,
    "the banked heatScore block matches the cached grid pages (rerun extract-secnewgate.mjs)");
  assert.deepEqual(Object.keys(banked.heatScore).sort(), Object.keys(heatByMonth).sort(),
    "all cached grid months, heat scores only (the EI half stays out)");
}

// a special asks no direction question at all
const special = "\fcover\n\fThe findings\n\nNo direction question was asked.\f";
assert.equal(methodologyOf("no wave ordinal here\n" + special), null, "a special: no tracking marker");
assert.equal(directionPageOf(special), 0, "a special: no direction page");

// ---- gridTileCount: the cached grid page counts its own tiles ---------------
// the tile zone between the 'Tracking…importance' headline and the Legend
// line; 0 when either anchor is missing, so the caller falls back
const word = (x, y, t) => `<word xMin="${x}" yMin="${y}" xMax="${x + 20}" yMax="${y + 10}">${t}</word>`;
{
  const zone = [word(10, 10, "Tracking"), word(40, 10, "importance"),
    ...[1, 2, 3, 4, 5].map((n, i) => word(10 + i * 30, 50, String(n))),
    word(10, 200, "Legend")];
  assert.equal(gridTileCount(zone.join("")), 5, "the zone's own tile count");
  assert.equal(gridTileCount([word(10, 50, "1"), word(10, 200, "Legend")].join("")), 0,
    "no headline anchor: 0, and the next-era '36' never hard-codes it");
  assert.equal(gridTileCount([word(10, 10, "Tracking"), word(40, 10, "importance"), word(10, 50, "1")].join("")), 0,
    "no Legend anchor: 0");
  // an out-of-zone digit token is not a tile
  assert.equal(gridTileCount([...zone.slice(0, 2), word(10, 5, "12"), ...zone.slice(2)].join("")), 5,
    "a page number above the headline stays out of the count");
}

// ---- directionChartOf: full-name month labels read the same as abbreviations
// ("June" and "Sept" have both printed; a full name is a layout whim away)
{
  const labels = ["January", "March", "May", "July", "September", "November"];
  const bbox = labels.flatMap((t, i) => {
    const x = 100 + i * 100;
    return [word(x, 500, t), word(x, 460, "60"), word(x, 480, "40")];
  }).join("");
  const chart = directionChartOf(`<page>${bbox}</page>`);
  assert.deepEqual(chart.columns, labels.map(() => ({ wrong: 60, right: 40 })),
    "full-name labels anchor one column each");
  assert.deepEqual(chart.problems, [], "full-name labels: a clean read");
}

// ---- the disclosure-statements library --------------------------------------
assert.equal(motnStatementYm("https://www.secnewgate.com.au/wp-content/uploads/2025/07/NGR-2203003-MOTN-Methodology-Disclosure-Statement-July-2025-1.pdf"), "2025-07", "re-upload --1 suffix");
assert.equal(motnStatementYm("https://www.secnewgate.com.au/wp-content/uploads/2025/11/NGR-2203003-MOTN-Methodology-Disclosure-Statement-November-2025-F1-1.pdf"), "2025-11", "the -F1-1 suffix");
assert.equal(motnStatementYm("https://www.secnewgate.com.au/wp-content/uploads/2026/02/NGR-2203003-MOTN-Methodology-Disclosure-Statement-FEBRUARY-2026.pdf"), "2026-02", "caps month");
assert.equal(motnStatementYm("https://www.secnewgate.com.au/wp-content/uploads/2025/09/NGR-2203003-MOTN-Methodology-Disclosure-Statement-NotAMonth-2025.pdf"), null, "an unknown month is null");
{
  const lib = `
    <a href="https://www.secnewgate.com.au/wp-content/uploads/2026/10/NGR-2203003-MOTN-Methodology-Disclosure-Statement-October-2026.pdf">October</a>
    <a href="https://www.secnewgate.com.au/wp-content/uploads/2026/09/NGR-2203003-MOTN-Methodology-Disclosure-Statement-September-2026.pdf">Sep</a>
    <a href="https://www.secnewgate.com.au/wp-content/uploads/2026/09/NGR-2203003-MOTN-Methodology-Disclosure-Statement-September-2026-1.pdf">Sep re-upload</a>
    <a href="https://www.secnewgate.com.au/wp-content/uploads/2026/09/NGR-2203003-RMP-Methodology-Disclosure-Statement-September-2026.pdf">other study</a>
    <a href="/some/page-not-pdf">not a pdf</a>`;
  assert.deepEqual([...motnStatementsOf(lib).entries()], [
    ["2026-10", "https://www.secnewgate.com.au/wp-content/uploads/2026/10/NGR-2203003-MOTN-Methodology-Disclosure-Statement-October-2026.pdf"],
    ["2026-09", "https://www.secnewgate.com.au/wp-content/uploads/2026/09/NGR-2203003-MOTN-Methodology-Disclosure-Statement-September-2026.pdf"],
  ], "MOTN only, first sighting of a month wins");
}

// the newest chart's series reprints history: every earlier wave's own
// endpoint sits at series[wave-1] of the newest report's chart
{
  const newest = reports[reports.length - 1];
  const series = directionChartOf(fs.readFileSync(path.join(SRC, newest.slug + ".bbox.html"), "utf8")).columns;
  for (const r of reports) {
    if (r === newest) continue;
    const s = series[r.sidecar.wave - 1];
    assert.ok(s, `${r.slug}: in the newest series`);
    assert.deepEqual(s, { wrong: r.sidecar.endpoint.wrong, right: r.sidecar.endpoint.right },
      `${r.slug}: endpoint agrees with the wave-${newest.sidecar.wave} chart`);
  }
}

// ---- polls.json carries exactly these rows --------------------------------------
{
  const D = JSON.parse(fs.readFileSync("data/polls.json", "utf8"));
  // extract-sampleeff.mjs layers sampleEff on afterwards from each wave's APC
  // statement; it isn't this extractor's field, so it stays out of this pin
  const mine = (D.direction || []).filter((d) => d.pollster === "SEC Newgate").map(({ sampleEff, ...rest }) => rest);
  assert.deepEqual(mine, reports.map((r) => ({
    date: r.sidecar.date, dateStart: r.sidecar.dateStart, pollster: "SEC Newgate",
    right: r.sidecar.endpoint.right, wrong: r.sidecar.endpoint.wrong,
    unsure: 100 - r.sidecar.endpoint.right - r.sidecar.endpoint.wrong,
    ...(r.sidecar.sample != null ? { sample: r.sidecar.sample } : {}),
    ...(r.sidecar.url != null ? { url: r.sidecar.url } : {}),
    ...(r.sidecar.published != null ? { published: r.sidecar.published } : {}),
    ...(r.sidecar.method != null ? { methodUrl: r.sidecar.method } : {}),
  })), "the SEC Newgate direction rows, date-sorted, match the cached reports");
  // ...but the layered effective samples are pinned against each wave's
  // statement percentage (× its filed sample), date-keyed
  assert.deepEqual(Object.fromEntries((D.direction || []).filter((d) => d.pollster === "SEC Newgate").map((d) => [d.date, d.sampleEff])), {
    "2025-07-16": 1187, "2025-09-15": 970, "2025-11-03": 954, "2026-02-09": 1170,
    "2026-05-18": 653, "2026-07-13": 1244, "2026-09-14": 1095, "2026-11-23": 1173,
  }, "every SEC wave's statement-derived effective sample");
}

/* social cohesion (F36a): every cached tracking wave reads, and
   data/sec-social-cohesion.json carries exactly what they print */
{
  const reads = reports.map((r) => ({ ...r, read: socialCohesionOf(fs.readFileSync(path.join(SRC, r.slug + ".txt"), "utf8")) }));
  const bank = JSON.parse(fs.readFileSync("data/sec-social-cohesion.json", "utf8"));
  const fairs = {};
  for (const { slug, sidecar, read } of reads) {
    assert.ok(read, slug + " has the cohesion page");
    assert.deepEqual(read.problems, [], slug);
    const month = sidecar.date.slice(0, 7);
    assert.equal(read.ym, month, slug + ": the table is the wave's own month");
    assert.deepEqual(bank.waves[month], { good: read.good, poor: read.poor },
      "the banked cohesion totals match the cached report (rerun extract-secnewgate.mjs)");
    for (const [ym, v] of Object.entries(read.fair)) {
      assert.equal(fairs[ym] ?? v, v, ym + ": every reprint of fair agrees");
      fairs[ym] = v;
    }
  }
  assert.equal(Object.keys(bank.waves).length, reads.length);
  assert.deepEqual(bank.fair, fairs);
  const newest = reads.at(-1);
  assert.equal(bank.source, (newest.sidecar.url || newest.sidecar.pdf) + "#page=" + newest.read.page, "linked to the newest report's page");
  const nov = reads.find((r) => r.sidecar.date.startsWith("2026-11")).read;
  assert.deepEqual([nov.good, nov.poor, nov.page, Object.keys(nov.fair).length], [38, 27, 28, 0], "November 2026: PDF page 28 (27 is printed at its foot), no six-answer breakdown");
  // a page that can't be read says so; a report without the page is null
  assert.equal(socialCohesionOf("no such page"), null);
  assert.ok(socialCohesionOf("Level of social cohesion (%)\n").problems.length);
  assert.ok(socialCohesionOf("Level of social cohesion (%)\n July 2026 1 6 25 37 24 32\n").problems.length, "a missing answer is not guessed");
}

console.log("test-secnewgate: all assertions passed");
