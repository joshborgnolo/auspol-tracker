import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { pollsterLabel } from "./dawn/poll-heading.mjs";
import { pollScope } from "./cycle-scope.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// the build prints the naming rule into the page, so the template is read with it in place
const source = fs.readFileSync(path.join(ROOT, ".build", "dawn", "template-downloads.html"), "utf8").replace("/*{{POLLSTERLABEL}}*/", () => pollsterLabel.toString()).replace("/*{{POLLSCOPE}}*/", () => pollScope.toString());
const marker = source.indexOf("/* ---------- the downloads ---------- */");
const start = source.indexOf("(function () {", marker);
const last = "window.__downloads = { FILES: FILES, JOBS: JOBS, zip: zip };\n})();";
const end = source.indexOf(last, start);
assert.ok(marker >= 0 && start >= 0 && end >= 0, "the downloads client is present");
const modelData = JSON.parse(fs.readFileSync(path.join(ROOT, ".build", "newtracker", "assets", "dawn-data.json"), "utf8"));
const historyData = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "vote-history-model.json"), "utf8"));
const elections = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "polls.json"), "utf8")).elections;
const context = {
  window: {},
  document: { getElementById: (id) => ({ textContent: id === "dawn-data" ? JSON.stringify(modelData) : "" }), addEventListener: () => {} },
  fetch: async (url) => {
    if (url.endsWith("/acnielsen-polls.csv")) {
      return { ok: true, text: async () => fs.readFileSync(path.join(ROOT, "data", "acnielsen-polls.csv"), "utf8"), arrayBuffer: async () => new ArrayBuffer(0) };
    }
    if (url.endsWith(".json")) {
      const name = url.slice("/data/".length);
      return { ok: true, json: async () => JSON.parse(fs.readFileSync(path.join(ROOT, "data", name), "utf8")) };
    }
    return { ok: true, arrayBuffer: async () => new ArrayBuffer(0) };
  },
  Blob, TextEncoder, Uint8Array, DataView, ArrayBuffer, URL, setTimeout,
};
vm.runInNewContext(source.slice(start, end + last.length), context, { filename: "template-downloads.html" });
const { FILES, JOBS } = context.window.__downloads;

function csvRows(text) {
  const records = [];
  let record = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') { field += '"'; i++; }
      else quoted = !quoted;
    } else if (c === "," && !quoted) {
      record.push(field); field = "";
    } else if ((c === "\n" || c === "\r") && !quoted) {
      if (c === "\r" && text[i + 1] === "\n") i++;
      record.push(field); field = "";
      if (record.length > 1 || record[0]) records.push(record);
      record = [];
    } else field += c;
  }
  const head = records.shift();
  return records.map((values) => Object.fromEntries(head.map((key, i) => [key, values[i] ?? ""])));
}

const expectedNames = {
  vote: "auspol_voting_intention.csv",
  model: "auspol_voting_intention_model.csv",
  altTpp: "auspol_labor_v_one_nation.csv",
  direction: "auspol_national_direction.csv",
  leadership: "auspol_leadership.csv",
  economy: "auspol_economy.csv",
};
for (const [key, name] of Object.entries(expectedNames)) assert.equal(FILES[key].name, name, `${key} uses its underscore filename`);
const displayed = [...source.matchAll(/class="fl">([^<]+)</g)].map((m) => m[1]);
assert.equal(displayed.length, 26, "six poll files, nineteen archive files and the archives' zip show their filenames");
for (const name of displayed) assert.ok(!name.includes("-"), `displayed filename uses underscores: ${name}`);
const direct = [...source.matchAll(/<a class="row" href="([^"]+)" download="([^"]+)">.*?class="fl">([^<]+)</g)];
assert.equal(direct.length, 19, "every archive file has its own link");
for (const [, href, saved, shown] of direct) {
  assert.equal(saved, shown, `direct download keeps its displayed filename: ${shown}`);
  assert.ok(fs.existsSync(path.join(ROOT, href)), `the linked file exists: ${href}`);
}
const zipped = [...source.slice(source.indexOf("var ARCHIVE = ["), source.indexOf("];", source.indexOf("var ARCHIVE = ["))).matchAll(/"([^"]+)"/g)].map((m) => "/data/" + m[1]);
assert.deepEqual(zipped, direct.map((m) => m[1]), "the archives' zip holds the files listed under it");
/* the page gives each poll file's first year beside its name */
for (const key of Object.keys(expectedNames)) {
  const shown = source.match(new RegExp(`data-dl="${key}">.*?class="yr">since (\\d{4})<`));
  assert.ok(shown, `${key} is a row on the panel with its first year`);
  const first = csvRows(await FILES[key].build()).map((row) => row.end || row.date || row.month).filter((d) => /^\d{4}-/.test(d)).sort()[0];
  assert.equal(shown[1], first.slice(0, 4), `${key} starts in the year the page says`);
}

const modelRows = csvRows(await FILES.model.build());
const currentModelRows = modelRows.filter((row) => row.term_start === modelData.weeks[0]);
const historicalRows = modelRows.slice(currentModelRows.length);
const expectedHistoryRows = historyData.terms.reduce((n, t) => n + t.series.alp.length, 0);
assert.equal(currentModelRows.length, modelData.weeks.length, "one current-term row per modelled week, including election day");
assert.equal(historicalRows.length, expectedHistoryRows, "every historical monthly model point is exported");
const rounded = (v) => Math.round(v * 100) / 100;
for (const [i, row] of currentModelRows.entries()) {
  assert.equal(row.term_end, "", "the current term has no closing election date");
  assert.equal(row.observation, i ? "weekly" : "count");
  assert.equal(row.date, modelData.weeks[i]);
  for (const k of modelData.parties) {
    assert.equal(Number.parseFloat(row[k]), modelData.prim[k].v[i], `${row.date} ${k}`);
    assert.equal(Number.parseFloat(row[k + "_lo95"]), modelData.prim[k].lo[i], `${row.date} ${k} lower 95%`);
    assert.equal(Number.parseFloat(row[k + "_hi95"]), modelData.prim[k].hi[i], `${row.date} ${k} upper 95%`);
  }
  if (!i) {
    assert.equal(Number.parseFloat(row.tpp_alp), modelData.election.tpp, "election-day 2PP is the count");
    assert.equal(row.tpp_alp_v_onp, "", "Labor v One Nation has no election-day count");
    continue;
  }
  const j = i - 1, imp = modelData.tpp.imp, on = modelData.tpp.on;
  assert.equal(Number.parseFloat(row.tpp_alp), imp.v[j]);
  assert.equal(Number.parseFloat(row.tpp_alp_lo95), rounded(imp.v[j] - imp.ci[j]));
  assert.equal(Number.parseFloat(row.tpp_alp_hi95), rounded(imp.v[j] + imp.ci[j]));
  const onCi = rounded(Math.hypot(on.cs[j], on.cf[j]));
  assert.equal(Number.parseFloat(row.tpp_alp_v_onp), on.v[j]);
  assert.equal(Number.parseFloat(row.tpp_alp_v_onp_lo95), rounded(on.v[j] - onCi));
  assert.equal(Number.parseFloat(row.tpp_alp_v_onp_hi95), rounded(on.v[j] + onCi));
  const pub = modelData.tpp.pub, p = pub && j - pub.from;
  if (!pub || p < 0) assert.equal(row.published_tpp_alp, "", "published 2PP is blank before its model starts");
  else {
    assert.equal(Number.parseFloat(row.published_tpp_alp), pub.v[p]);
    assert.equal(Number.parseFloat(row.published_tpp_alp_lo95), pub.lo[p]);
    assert.equal(Number.parseFloat(row.published_tpp_alp_hi95), pub.hi[p]);
  }
}
const historyDate = (x) => {
  const y = Math.floor(x), days = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? 366 : 365;
  return new Date(Date.UTC(y, 0, 1) + Math.round((x - y) * days * 86400000)).toISOString().slice(0, 10);
};
assert.equal(historyData.terms[0].year, 1940, "the model history reaches the 1940 term");
let offset = 0;
for (const term of historyData.terms) {
  const start = elections["e" + term.year].date, end = elections["e" + term.src].date;
  for (const [i, row] of historicalRows.slice(offset, offset + term.series.alp.length).entries()) {
    assert.equal(row.term_start, start, `${term.year} term opening election`);
    assert.equal(row.term_end, end, `${term.year} term closing election`);
    assert.equal(row.observation, "monthly");
    assert.equal(row.date, historyDate(term.series.alp[i][0]), `${term.year} point ${i} date`);
    for (const k of modelData.parties.concat(["tpp"])) {
      const field = k === "tpp" ? "tpp_alp" : k, q = term.series[k] && term.series[k][i], label = `${term.year} ${field} point ${i}`;
      if (!q) assert.equal(row[field], "", `${label} has no model lane`);
      else {
        assert.equal(Number.parseFloat(row[field]), q[1], label);
        assert.equal(Number.parseFloat(row[field + "_lo95"]), rounded(Math.max(0, q[1] - q[3])), `${label} lower 95%`);
        assert.equal(Number.parseFloat(row[field + "_hi95"]), rounded(q[1] + q[3]), `${label} upper 95%`);
      }
    }
    assert.equal(row.tpp_alp_v_onp, "", "the alternate 2PP stays current-term only");
    assert.equal(row.published_tpp_alp, "", "the published-2PP model stays current-term only");
  }
  offset += term.series.alp.length;
}
assert.equal(offset, historicalRows.length);

const rows = csvRows(await FILES.vote.build());
/* a two-party figure the site worked out is in its own column, never among the pollsters' published ones */
{
  const store = Object.values(JSON.parse(fs.readFileSync(path.join(ROOT, "data", "polls.json"), "utf8")).cyclePolls).flat(), past = rows.filter((r) => r.series === "past cycle");
  const tally = (list) => list.map(String).sort(), era = store.filter((p) => p.tppEra != null && p.tpp_alp != null);
  assert.deepEqual(tally(past.filter((r) => r.tpp_alp_implied !== "").map((r) => `${r.end} ${r.tpp_alp_implied} ${r.tpp_alp}|${r.tpp_lnp}`)), tally(era.filter((p) => !p.tppPrinted).map((p) => `${p.date} ${p.tpp_alp} |`)), "ours: implied column only");
  assert.deepEqual(tally(past.filter((r) => r.end < "1987-07-11" && r.tpp_alp !== "" && r.election_result !== "yes" && r.house !== "Election").map((r) => `${r.end} ${r.tpp_alp}`)), tally(store.filter((p) => p.date < "1987-07-11" && p.firm !== "Election" && p.tpp_alp != null && (p.tppEra == null || p.tppPrinted)).map((p) => `${p.date} ${p.tpp_alp}`)), "before July 1987 only the printed figures are published");
  assert(rows.every((r) => r.series === "past cycle" || r.tpp_alp_implied === ""), "the implied column is for past terms' polls");
}
const current = rows.find((r) => r.series === "this term" && r.house === "YouGov");
assert.ok(current, "the CSV has a current YouGov poll");
assert.equal(current.survey_mode, "Online", "current poll exports its survey mode");
assert.equal(current.sampling_method, "Quota sample from an online panel", "current poll exports its sampling method");
assert.ok(current.weighting.startsWith("Rim weighting"), "current poll exports its weighting");
/* its own statement, as the polls page links it, never the house's latest (Josh, 28 Dec 2026) */
const pollsNow = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "polls.json"), "utf8")).polls, housesNow = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "poll-methods.json"), "utf8")).houses;
const thisTerm = rows.filter((r) => r.series === "this term" && r.election_result !== "yes");
assert.ok(thisTerm.length > 200 && thisTerm.some((r) => r.house === "Newspoll (quarterly)" && r.method_url === "" && r.weighting_basis === "era"), "a Newspoll quarterly has no statement, and its method is the house's usual one");
for (const r of thisTerm) {
  const p = pollsNow.find((q) => q.date === r.end && (q.dateStart || "") === r.start && pollsterLabel(q.pollster, q.date, q.dateStart) === r.house), of = Object.values(housesNow).filter((m) => m.url === r.method_url).map((m) => m.of);
  if (r.method_url) assert.ok(r.method_url === p.methodUrl || of.includes("general") || of.includes(r.end), `${r.house} ${r.end} exports another poll's statement: ${r.method_url}`);
  else assert.ok(!p.methodUrl, `${r.house} ${r.end} exports its own statement`);
}
for (const r of rows) if (r.series !== "this term" && r.end >= "2021-05-01" && r.method_url) {
  const sharing = new Set(rows.filter((q) => q.method_url === r.method_url && q.house.split(/[ /-]/)[0] === r.house.split(/[ /-]/)[0]).map((q) => q.end));
  assert.ok(sharing.size <= 2 || /press-files\.anu\.edu\.au/.test(r.method_url), `${sharing.size} ${r.house} polls export ${r.method_url}`);
}
const currentMrp = rows.find((r) => r.series === "this term" && r.house === "YouGov (MRP)");
assert.ok(currentMrp && currentMrp.survey_mode === "Online", "MRP rows use their house's method, as on the polls page");
const redbridge = rows.find((r) => r.series === "this term" && r.house === "Redbridge");
assert.ok(!redbridge || redbridge.survey_mode === "Online", "the historical Redbridge spelling finds the same house method");
const essentialCurrent = rows.find((r) => r.series === "this term" && r.house === "Essential" && r.end === "2025-09-29");
assert.ok(essentialCurrent && essentialCurrent.base === "A" && essentialCurrent.base_basis === "stated", "an undecided-inclusive current poll records base A");
const leanerCurrent = rows.find((r) => r.series === "this term" && r.house === "Newspoll" && r.end === "2025-07-17");
assert.ok(leanerCurrent && leanerCurrent.base === "D+L" && leanerCurrent.base_basis === "stated", "a printed leaner exclusion records base D+L");
const houseBased = rows.find((r) => r.series === "this term" && r.house === "Roy Morgan" && r.undecided);
assert.ok(houseBased && houseBased.base === "D" && houseBased.base_basis === "house", "a poll with no wave statement takes its house's base, marked as such");
const statedPolls = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "polls.json"), "utf8")).polls
  .filter((p) => !p.isElection && (p.undecidedIn != null || p.undecidedLeaner != null));
assert.equal(rows.filter((r) => r.series === "this term" && r.base_basis === "stated").length, statedPolls.length, "only explicit per-poll evidence is marked stated");
const unstated = rows.find((r) => r.series === "this term" && r.house === "Wolf & Smith");
assert.ok(unstated && unstated.base === "", "a house with no statement gets no base");

const historicalMode = rows.find((r) => r.series === "history" && r.house === "Newspoll" && r.end === "2004-11-21");
assert.ok(historicalMode && historicalMode.survey_mode === "Telephone" && historicalMode.survey_mode_basis === "era", "the archive's mode era is not relabelled as an exact-wave statement");
const joinedCycle = rows.find((r) => r.series === "past cycle" && r.cycle === "2007" && r.house === "Newspoll" && r.end === "2004-11-21");
assert.ok(joinedCycle, "the matching past-cycle row is present");
assert.equal(joinedCycle.start, "2004-11-19", "history supplies the matching fieldwork start");
assert.equal(joinedCycle.method, "phone-live", "history supplies the legacy method code");
assert.equal(joinedCycle.survey_mode, "Telephone", "history supplies the survey mode with its era label");
assert.equal(joinedCycle.base, "D+L", "history supplies the published response base");
assert.equal(rows.find((r) => r.series === "past cycle" && r.cycle === "2013" && r.house === "Essential" && r.end === "2010-08-29")?.published,
  "2010-08-31", "the exact history match supplies publication day as well as fieldwork");

for (const end of ["2013-09-04", "2016-06-29"]) {
  const row = rows.find((r) => r.series === "history" && r.house === "Galaxy" && r.end === end);
  assert.ok(row && row.sampling_method && row.weighting, `Galaxy's existing final methodology survives its 2019-era alias: ${end}`);
}
const final2025 = rows.find((r) => r.series === "past cycle" && r.cycle === "2025" && r.house === "DemosAU" && r.end === "2025-04-30");
assert.ok(final2025, "the 2025 DemosAU final poll is present");
assert.equal(final2025.survey_mode, "Online", "2025 final poll exports its exact-wave mode");
assert.equal(final2025.survey_mode_basis, "stated", "2025 final poll keeps the mode's stated basis");
assert.equal(final2025.weighting_basis, "era", "2025 final poll keeps weighting's separate era basis");
assert.ok(final2025.method_url.includes("DemosAU-Report-Final-Poll"), "2025 final poll exports its method source");
const history2025 = rows.find((r) => r.series === "history" && r.house === "DemosAU" && r.end === "2025-04-30");
assert.ok(history2025 && history2025.survey_mode === "Online", "the overlapping history series gets the same final-poll method");
const final1946 = rows.find((r) => r.series === "past cycle" && r.cycle === "1946" && r.end === "1946-09-21");
assert.ok(final1946, "Morgan's 1946 final poll is present");
assert.equal(final1946.survey_mode, "Face-to-face", "1946 final poll exports its interview mode");
assert.equal(final1946.sampling_method, "Quota sample", "1946 final poll exports its sampling method");
assert.equal(final1946.sampling_method_basis, "era", "1946 sampling remains explicitly era-level evidence");
assert.equal(final1946.base, "D", "1946 final poll exports its decided-only base");
assert.equal(final1946.base_basis, "stated", "1946 response-base evidence remains stated");
assert.equal(final1946.published, "1946-09-27", "the final link supplies publication independently of fieldwork end");
const ordinary1946 = rows.find((r) => r.series === "past cycle" && r.cycle === "1946" && r.end === "1946-07-15");
assert.ok(ordinary1946, "an earlier 1946 poll is present");
assert.ok(ordinary1946.survey_mode === "Face-to-face" && ordinary1946.survey_mode_basis === "era", "an ordinary wave takes the period's mode, marked era");
assert.ok(ordinary1946.sampling_method === "Quota sample" && ordinary1946.sampling_method_basis === "era", "an ordinary wave takes the period's sampling, marked era");
assert.equal(ordinary1946.weighting, "", "a method no source states stays blank");
assert.equal(ordinary1946.base, "", "non-final polling has no invented response base");

const leakedModes = rows.filter((r) => /^(phone-|mixed:|online$|face-to-face$)/.test(r.survey_mode));
assert.equal(leakedModes.length, 0, `survey_mode holds words, never archive codes: ${leakedModes.map((r) => `${r.series} ${r.house} ${r.end}: ${r.survey_mode}`).join("; ")}`);
assert.ok(!rows.some((r) => /^(Morgan|Roy Morgan)$/.test(r.house) && r.series === "past cycle" && r.end < "1996" && r.weighting), "no source states Morgan's early weighting");
const early1995 = rows.filter((r) => /Morgan/.test(r.house) && r.end > "1995-01-01" && r.end < "1995-06-30");
assert.ok(early1995.length && early1995.every((r) => r.client === "The Bulletin"), "The Bulletin took Morgan's polls back in January 1995 (b58bd7baf has the report)");
const late1998 = rows.filter((r) => /Morgan/.test(r.house) && r.end > "1998-07-03" && r.end < "1998-10-03");
assert.ok(late1998.length > 9 && late1998.every((r) => r.client === ""), "a client no source establishes stays blank: July 1998 to that year's election");
const earlyEssential = rows.find((r) => r.house === "Essential" && r.end < "2009-01-01");
assert.ok(late1998.some((r) => r.outlet === "Bloomberg" && r.outlet_basis === "stated"), "but the outlet its releases name is given");
const nine1990 = rows.filter((r) => /Morgan/.test(r.house) && r.end === "1990-03-23");
assert.ok(nine1990.length && nine1990.every((r) => r.client === "" && r.outlet === "Nine Network"), "an outlet alone does not take the period's client");
const guardian = rows.filter((r) => r.house === "Essential" && r.end > "2017-02-15");
assert.ok(guardian.length > 100 && guardian.every((r) => r.client === "—" && r.outlet === "The Guardian"), "The Guardian publishes Essential's poll and did not commission it");
assert.ok(earlyEssential && earlyEssential.client === "—", "Essential's director: polling that no one has paid for");
const dated = rows.filter((r) => !r.date_approx);
assert.ok(!dated.some((r) => r.start && r.end && r.start > r.end && r.series === "this term"), "this term's fieldwork starts before it ends");
for (const r of rows) for (const [value, basis] of [["survey_mode", "survey_mode_basis"], ["sampling_method", "sampling_method_basis"], ["weighting", "weighting_basis"]])
  if (r[value]) assert.ok(r[basis], `${r.house} ${r.end}: ${value} carries its basis`);
const nielsen1997 = rows.find((r) => r.house === "ACNielsen" && r.end.startsWith("1997"));
assert.ok(nielsen1997 && nielsen1997.sample && nielsen1997.client === "SMH/Age" && nielsen1997.client_basis === "era", "Nielsen's ACNielsen years take their sheet's sample and their era's client");
const nearTwin = rows.find((r) => r.series === "past cycle" && r.house === "Resolve Strategic" && r.client && r.sample && r.start);
assert.ok(nearTwin, "a past-cycle poll takes fieldwork and sample from its archive twin");

// a poll of part of the country says where it sampled, in every series that has it; a national poll leaves the column blank
const JWS_2010 = rows.filter((r) => r.house === "JWS" && r.end === "2010-08-15");
assert.deepEqual([...JWS_2010].map((r) => r.sampled_only), ["54 marginal seats", "54 marginal seats"], "JWS's marginal seats, 2010");
assert.equal(rows.find((r) => r.house === "ANOP" && r.end === "1983-02-28").sampled_only, "the capital cities");
assert.equal(rows.filter((r) => r.series === "past cycle" && r.sampled_only).length, 22);

// pollsters go by the names the polls page gives them (owner's call, 20 Dec 2026)
const count = (house) => rows.filter((r) => r.house === house).length;
assert.deepEqual(["Gallup (Roy Morgan)", "Gallup (McNair Anderson)", "McNair Anderson"].map(count), [155, 76, 3], "the papers' Gallup Poll under each firm, and the three McNair polls no report calls Gallup");
assert.ok(!rows.some((r) => ["Gallup", "Morgan", "Morgan Gallup", "APOP Gallup", "Morgan (second series)", "YouGov-Galaxy"].includes(r.house)), "no stored name is left in the file");
assert.ok(rows.filter((r) => r.house.startsWith("Gallup (")).every((r) => (r.end < "1973-07-01") === (r.house === "Gallup (Roy Morgan)")), "Gallup changes hands on 1 July 1973");
assert.equal(rows.find((r) => r.end === "1973-06-15").house, "Roy Morgan", "The Bulletin's first Morgan Gallup Poll is Roy Morgan's");
const parallel = rows.filter((r) => r.house === "Roy Morgan" && r.end >= "1996-06-01" && r.end <= "1998-10-03");
assert.ok(parallel.length > 100 && parallel.every((r) => /^(phone|face-to-face)/.test(r.method)), `Roy Morgan's side-by-side polls of 1996-98 each say how they were taken: ${parallel.filter((r) => !/^(phone|face-to-face)/.test(r.method)).map((r) => r.end).join(", ")}`);
assert.ok(!parallel.some((r) => r.end === "1998-10-03" && r.alp === "46.5"), "the 19-20 September 1998 poll is not filed again at the election");

const methods = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "final-poll-methods.json"), "utf8")).polls;
const canon = { "Newspoll-YouGov": "Newspoll", "Resolve Strategic": "Resolve", "Freshwater Strategy": "Freshwater", "RedBridge/Accent": "RedBridge", "Spectre Strategy": "Spectre" };
const finalEnds = new Map(JSON.parse(fs.readFileSync(path.join(ROOT, "data", "final-poll-links.json"), "utf8")).polls.map((l) => [l.year + "|" + l.firm, l.fieldEnd]));
const finalRow = ({ year, firm }) => {
  const method = methods.find((m) => m.year === year && m.firm === firm), stored = firm === "Roy Morgan (second series)" ? "Morgan (second series)" : firm;
  const cites = rows.filter((r) => r.series === "past cycle" && r.cycle === String(year) && (canon[r.house] === firm || r.house === pollsterLabel(stored, r.end)) && r.method_url === (method?.methodUrl || ""));
  // one release can cover two of a house's polls (Morgan, 2 October 1998): its own last day picks the final out;
  // else it is the last row citing the page, since era rules can cite the same page earlier
  return cites.find((r) => r.end === finalEnds.get(year + "|" + firm)) || cites.at(-1);
};
for (const method of methods) {
  const row = finalRow(method);
  assert.ok(row, `method store row lands in the CSV: ${method.year} ${method.firm}`);
  assert.equal(row.method_url, method.methodUrl || "", `${method.year} ${method.firm}: exact-wave methodology source`);
  for (const [from, to] of [["mode", "survey_mode"], ["modeTier", "survey_mode_basis"], ["sampling", "sampling_method"], ["samplingTier", "sampling_method_basis"], ["weighting", "weighting"], ["weightingTier", "weighting_basis"]])
    if (method[from] != null) assert.equal(row[to], method[from], `${method.year} ${method.firm}: preserves ${to}`);
}

const bases = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "final-poll-bases.json"), "utf8")).polls;
for (const base of bases) {
  const row = finalRow(base);
  assert.ok(row && row.base === base.code && row.base_basis === base.tier, `${base.year} ${base.firm}: exact final base and evidence tier`);
}
const links = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "final-poll-links.json"), "utf8")).polls;
for (const link of links) {
  const row = finalRow(link);
  if (link.fieldStart) assert.equal(row?.start, link.fieldStart, `${link.year} ${link.firm}: exact final fieldwork start`);
  if (link.published) assert.equal(row?.published, link.published, `${link.year} ${link.firm}: exact publication date`);
}

const archive = await JOBS["zip-archives"]();
assert.equal(archive.name, "auspol_archives.zip", "the archive zip uses underscores");
const zipBytes = Buffer.from(await archive.blob.arrayBuffer()).toString("latin1");
assert.ok(zipBytes.includes("roymorgan_primary_weekly_2013_2022.csv"), "archive zip entries use underscores");
assert.ok(!/[a-z0-9]+-[a-z0-9_-]+\.(csv|jsonl)/i.test(zipBytes), "no dashed filenames survive inside the archive zip");
const pollZip = await JOBS["zip-polls"]();
assert.equal(pollZip.name, "auspol_poll_data.zip", "the poll-data zip uses underscores");
const pollZipBytes = Buffer.from(await pollZip.blob.arrayBuffer()).toString("latin1");
assert.ok(pollZipBytes.includes("auspol_voting_intention.csv"), "the poll-data zip keeps the source-poll CSV");
assert.ok(pollZipBytes.includes("auspol_voting_intention_model.csv"), "the poll-data zip includes the modelled series");
console.log(`ok ${rows.length} voting-intention rows; ${modelRows.length} model rows across ${historyData.terms.length + 1} terms; ${methods.length} final-poll methods; ${displayed.length} displayed filenames`);
