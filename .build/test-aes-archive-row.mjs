#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { buildAesArchiveRow } from "./newtracker/aes-archive-row.mjs";
import { adaptIssueSources } from "./newtracker/issue-source-waves.mjs";
import { facetRules } from "./retro/allpolls.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const readJson = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));
const issues = readJson("data/aes-issues.json"), history = readJson("data/aes-groups-history.json"), current = readJson("data/aes-2025-groups.json");
const cells = readJson(".build/analysis/seat-model/aes-group-swings/aes-cells.json").waves;
const cuts = readJson(".build/analysis/group-poll-error-2025/aes-cuts.json");
const rows = new Map(Object.entries(history.elections).map(([key, groups]) => {
  const year = Number(key);
  return [year, buildAesArchiveRow({ issues, groups: year === 2025 ? current : groups,
    electionDay: groups.date, year, demographicCells: cells[key], demographicCuts: year === 2025 ? cuts : null,
    sourceUrl: year === 2025 ? current.source : history.source })];
}));
const row = rows.get(2025);
assert.deepEqual([...rows.keys()], [1987, 1990, 1993, 1996, 1998, 2001, 2004, 2007, 2010, 2013, 2016, 2019, 2022, 2025]);
for (const [year, aes] of rows) {
  assert.ok(aes, `${year}: shared record exists`);
  assert.equal(aes.pollster, "AES");
  assert.equal(aes.period.year, year);
  assert.equal(aes.released, new Date(Date.parse(history.elections[year].date + "T00:00:00Z") + 60 * 86400000).toISOString().slice(0, 10));
  assert.match(aes.field, new RegExp(`^${year} post-election study$`));
  assert.match(aes.client, new RegExp(`recalled ${year} vote`));
  assert.equal(aes.dir, undefined);
  assert.equal(aes.ppm, undefined);
  assert.equal(aes.ppmSets, undefined);
  assert.equal(aes.alp, undefined);
  assert.equal(aes.alpImp, undefined);
  assert.deepEqual(aes.p, {});
  assert.deepEqual(aes.appr, {});
  assert.equal(aes.grp.v.length, 0, `${year}: no pooled demographic readings`);
  assert.equal(aes.sampleBases.issues?.sampleEff ?? null, null, `${year}: no unrelated one-off effective sample leaks onto issue batteries`);
  assert.equal(aes.grp.sampleEff, aes.sampleBases.demographics.sampleEff);
  assert.ok(aes.noAgg && /joins no aggregate/.test(aes.noAggWhy));
  const sourceIds = issues.series.filter((s) => s.rows.some((r) => r.year === year)).map((s) => s.id);
  assert.deepEqual(aes.batteries.map((b) => b.id), sourceIds, `${year}: every printed battery is retained in source order`);
  for (const b of aes.batteries) for (const nativeRow of b.rows) {
    if (nativeRow.shares) assert(nativeRow.shares.every((v) => v == null || Number.isFinite(v)));
    if (nativeRow.share != null) assert(Number.isFinite(nativeRow.share));
  }
  const expectedN = history.elections[year].all.n;
  assert.equal(aes.grp.sample, expectedN);
  if (year === 1987 || year === 1990 || (year >= 1996 && year <= 2007)) {
    assert.equal(aes.grp.sampleEff, expectedN, `${year}: unweighted effective n is the recalled-vote base n`);
    assert.match(aes.grp.note, /unweighted in the AES release/);
    assert.doesNotMatch(aes.grp.note, /GREG/);
    for (const [label, n] of Object.entries(aes.grp.gn)) assert.equal(aes.grp.ge[label], n);
  } else {
    assert.match(aes.grp.note, /weighted by the AES/);
  }
}
assert.equal(rows.get(1987).released, "1987-09-09");
assert.equal(rows.get(1987).iss, undefined, "1987 has no native Issues source wave and stays demographic-only");
assert.equal(rows.get(1987).batteries.length, 0);
assert.deepEqual(rows.get(1987).grp.t, [50.9, 42.6, null, null, 6.4], "1987 native null party cells remain null, never zero");
assert.equal(rows.get(1990).released, "1990-05-23");
assert.equal(rows.get(1990).iss.batteries.length, 10);
assert.deepEqual(rows.get(1990).grp.t, [41, 43.2, 1, null, 14.8]);
assert.equal(rows.get(1990).grp.sampleEff, 1979);
assert.equal(rows.get(1993).grp.sampleEff, 2304.6);
assert.match(rows.get(1993).grp.note, /release weight/);
assert.doesNotMatch(rows.get(1993).grp.note, /GREG/);
assert.equal(rows.get(2010).grp.sampleEff, 1463.8);
assert.equal(rows.get(2010).grp.ge.Men, 693.1);
assert.equal(rows.get(2016).grp.sampleEff, 1811);
assert.equal(rows.get(2016).grp.ge.Men, 870.2);
assert.equal(rows.get(2022).iss.batteries.length, 18, "2022 retains all 18 source policy/priority/vote-decision batteries");
assert.equal(rows.get(1987).grp.gn.Men, 848);
assert.deepEqual(rows.get(1990).grp.d.gender.find(([label]) => label === "Men")[1], [42.2, 43.4, 0.9, null, 13.4]);

assert.equal(row.released, "2025-07-02");
assert.equal(row.sample, 2070);
assert.equal(row.sampleBases.issues.sample, 2070);
assert.equal(row.sampleBases.issues.sampleEff, null);
assert.equal(row.sampleBases.demographics.sample, 1957);
assert.equal(row.sampleBases.demographics.sampleEff, 1143.2, "2025 recalled-vote eff uses the standalone release's exact Kish base, not a one-off or integrated-file proxy");
assert.equal(row.grp.sampleEff, 1143.2);
assert.notEqual(row.grp.sampleEff, 1034.5, "2025 political-interest's question-specific effective n never becomes a study-wide sample");
assert.notEqual(row.grp.sampleEff, 1147.1, "the integrated file's different 2025 release/base is not substituted for the standalone recalled-vote file");
assert.equal(row.grp.ge.Men, 539.7);
assert.equal(row.grp.ge.Women, 599.6);
assert.equal(row.grp.ge["18–34"], 264.5);
assert.equal(row.grp.ge["Gen Z"], undefined, "unsupported 2025 generation effective n stays unknown instead of borrowing age-band eff");
const batteries = new Map(row.iss.batteries.map((b) => [b.id, b]));
assert.equal(batteries.size, 16);
assert.ok(batteries.has("3.17"));
assert.ok(!batteries.has("3.18"), "2025 does not invent the unprinted refugees battery");
const priority = (id, label) => batteries.get(id).rows.find((r) => r.issue === label).share;
assert.equal(priority("3.1", "Cost of living"), 35.7);
assert.equal(priority("3.2", "Health"), 13.4);
assert.equal(priority("3.2", "Immigration"), 6.3);
assert.match(batteries.get("3.1").title, /economic/);
assert.match(batteries.get("3.2").title, /non-economic/);
assert.ok(batteries.get("3.1").rows.every((r) => r.shares == null));
assert.ok(!row.iss.sal && !row.iss.first, "printed single-priority shares are not relabelled as top-three salience");
assert.deepEqual(row.iss.own.economy, { alp: 30.7, lnp: 22.7, equal: 27.1 });
assert.deepEqual(row.iss.own.health, { alp: 49.5, lnp: 14.4, equal: 21.1 });
assert.deepEqual(row.iss.own.immigration, { alp: 29, lnp: 28.4, equal: 23 });
assert.deepEqual(row.iss.own.climate, { alp: 37.5, lnp: 14.8, equal: 27 });
assert.equal(batteries.get("3.4").rows[0].shares[0], 39.7, "the education policy battery joins the shared row");
assert.equal(batteries.get("3.11").rows[0].shares[0], 68.7, "vote-decision importance remains separate from preferred-party policy");
const policy = (id, label) => batteries.get(id).rows[0].shares[batteries.get(id).responseOptions.indexOf(label)];
assert.equal(policy("3.3", "ALP"), 30.7);
assert.equal(policy("3.3", "Coalition"), 22.7);
assert.equal(policy("3.6", "ALP"), 49.5);
assert.equal(policy("3.6", "Coalition"), 14.4);
assert.equal(policy("3.9", "ALP"), 29);
assert.equal(policy("3.9", "Coalition"), 28.4);
assert.ok(batteries.get("3.3").responseOptions.includes("No difference"));
const men = row.grp.d.gender.find(([label]) => label === "Men")[1];
const youngest = row.grp.d.age.find(([label]) => label === "18–34")[1];
assert.deepEqual(men, [30.9, 36.3, 7.5, 7.6, 17.6]);
assert.deepEqual(youngest, [36, 26.4, 26.1, 1.3, 10.3]);
assert.equal(row.grp.gn.Men, 940);
assert.equal(row.grp.gn["18–34"], 366);
assert.deepEqual(row.grp.t, [33.5, 32.1, 12.4, 6.5, 15.5]);
assert.match(row.grp.r, /recalled 2025/);
assert.match(row.grp.note, /GREG weight/);
assert.equal(row.grp.src, current.source);
assert.ok(row.links.some((l) => l.href === issues.source.reportUrl));
assert.ok(row.links.some((l) => l.href === current.source));
console.log("AES 14-wave source, null, weighting and sample-basis pins: OK");

const sourceIssueRows = adaptIssueSources({ "aes-issues.json": issues }).waves.filter((w) => w.family === "aes");
assert.deepEqual(sourceIssueRows.map((w) => w.period.year), [1990, 1993, 1996, 1998, 2001, 2004, 2007, 2010, 2013, 2016, 2019, 2022, 2025]);
const asset = fs.readFileSync(path.join(ROOT, ".build/newtracker/assets/9f09dca2-bd46-49a8-8ae1-51847608cf92.js"), "utf8");
const win = {};
new Function("window", asset)(win);
const A = win.AUSPOL;
assert.ok(!A.individualPolls.some((p) => p.pollster === "AES"));
assert.ok(!A.directionOnlyPolls.some((p) => p.pollster === "AES"));
assert.ok(!A.directionPolls.some((p) => p.pollster === "AES"));
const shared = A.issuesOnlyPolls.filter((p) => p.pollster === "AES");
assert.equal(shared.length, 1, "current 2025 is exactly one shared row, not one per facet");
assert.ok(A.issuesOnlyPolls.filter((p) => p.pollster === "Ipsos").every((p) => !p.grp));
assert.equal(shared[0].released, row.released);
assert.deepEqual(shared[0].iss, row.iss);
assert.deepEqual(shared[0].grp, row.grp);
const rules = facetRules(A.demoGroups);
for (const split of ["age", "gender", "education", "home"]) assert.ok(rules.demPairOf(shared[0], split), `AES has a valid ${split} pair`);
assert.ok(rules.demPairOf(shared[0], "country", "working"));
assert.ok(A.issuesOnlyPolls.filter((p) => p.pollster !== "AES").every((p) => !rules.demPairOf(p, "age") && !rules.demPairOf(p, "gender") && !rules.demPairOf(p, "education") && !rules.demPairOf(p, "home") && !rules.demPairOf(p, "country", "working")));
assert.deepEqual(rules.issOwnOf(shared[0], "economy"), row.iss.own.economy);
const cycleSource = readJson(".build/newtracker/assets/cycle-source.json");
const historyRows = Object.entries(cycleSource).flatMap(([term, src]) => (src.issues || []).filter((p) => p.family === "aes").map((p) => ({ term: Number(term), ...p })));
assert.equal(historyRows.length, 13, "1987–2022 supplies 12 native shared waves plus 1987 demographic-only");
assert.deepEqual(historyRows.map((p) => p.period.year), [1987, 1990, 1993, 1996, 1998, 2001, 2004, 2007, 2010, 2013, 2016, 2019, 2022]);
assert(!historyRows.some((p) => p.period.year === 2025), "the historical term never duplicates current 2025");
assert.equal(new Set(historyRows.map((p) => p.released).concat(row.released)).size, 14, "all 14 study records have unique display markers");
for (const p of historyRows) {
  const expected = rows.get(p.period.year);
  assert.equal(p.term, { 1987: 1984, 1990: 1987, 1993: 1990, 1996: 1993, 1998: 1996, 2001: 1998, 2004: 2001, 2007: 2004, 2010: 2007, 2013: 2010, 2016: 2013, 2019: 2016, 2022: 2019 }[p.period.year]);
  assert.deepEqual(p.grp, expected.grp, `${p.period.year}: the historical record carries the same demographic payload, not a parallel facet row`);
  if (p.period.year === 1987) assert.equal(p.iss, undefined);
  else assert.deepEqual(p.iss, expected.iss);
}
console.log("Current/historical one-row-per-election and facet-membership pins: OK");

const dawn = readJson(".build/newtracker/assets/dawn-polls.json");
const dawnAes = dawn.polls.filter((p) => p.h === "AES");
assert.equal(dawnAes.length, 1);
const dp = dawnAes[0];
assert.equal(dp.n, 2070);
assert.equal(dp.pub, undefined);
assert.equal(dp.dir, undefined);
assert.equal(dp.ap, undefined);
assert.equal(dp.ppm, undefined);
assert.equal(dp.p, undefined);
assert.equal(dp.i, undefined);
assert.equal(dp.t, undefined);
assert.equal(dp.period.year, 2025);
assert.equal(dp.iss.batteries.length, 16);
assert.deepEqual(dp.grp.gn, row.grp.gn);
assert.deepEqual(dp.grp.ge, row.grp.ge);
assert.deepEqual(dp.grp.t, row.grp.t);
assert.equal(dp.sampleBases.demographics.sampleEff, 1143.2);
assert.equal(dp.sampleBases.issues.sampleEff, null);
assert.match(dp.grp.note, /GREG weight/);
assert.match(dp.historyNote, /post-election study/);
assert.ok(dp.links.some((l) => l.href === current.source));
const dawnNext = readJson(".build/newtracker/assets/dawn-next.json");
assert.equal(dawnNext.rel.AES, undefined);
console.log("Dawn native-battery, demographic and exclusion payload pins: OK");

const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
assert.ok(CHROME, "Set CHROME for the AES archive-row browser checks");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  const file = path.join(ROOT, pathname.endsWith("/") ? pathname + "index.html" : pathname);
  if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
  res.setHeader("Content-Type", types[path.extname(file)] || "application/octet-stream");
  fs.createReadStream(file).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox", "--disable-background-networking"] });
const port = server.address().port;
const errors = [];
const page = await browser.newPage();
page.setDefaultTimeout(45000);
page.on("pageerror", (error) => errors.push(String(error)));
const go = async (url, rowSelector) => {
  await page.goto(`http://127.0.0.1:${port}${url}`, { waitUntil: "networkidle0" });
  const q = new URL(url, "https://auspoltracker.com").searchParams.get("q");
  if (q && await page.$("#q")) await page.$eval("#q", (input, value) => {
    input.value = value;
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }, q);
  await page.waitForFunction((selector) => document.querySelectorAll(selector).length === 1, {}, rowSelector).catch(async (error) => {
    console.error("AES browser render state", url, await page.evaluate(() => ({
      rows: [...document.querySelectorAll("tr.poll")].slice(0, 5).map((r) => r.textContent),
      count: document.querySelector("#count")?.textContent,
      body: document.body.dataset.f,
      text: document.querySelector("#list")?.textContent.slice(0, 700),
    })), errors);
    throw error;
  });
};
const openAndRead = async (selector, contains = null) => {
  const alreadyOpen = await page.evaluate((wanted) => {
    const row = document.querySelector(wanted)?.closest("tr") || document.querySelector(wanted);
    const expanded = row?.matches("tr.poll") ? row.querySelector(".expand")?.getAttribute("aria-expanded") : (document.querySelector(wanted)?.getAttribute("aria-expanded") ?? row?.getAttribute("aria-expanded"));
    return expanded === "true";
  }, selector);
  if (alreadyOpen) {
    await page.$eval(selector, (el) => el.click());
    await page.waitForFunction((wanted) => {
      const row = document.querySelector(wanted)?.closest("tr") || document.querySelector(wanted);
      const expanded = row?.matches("tr.poll") ? row.querySelector(".expand")?.getAttribute("aria-expanded") : (document.querySelector(wanted)?.getAttribute("aria-expanded") ?? row?.getAttribute("aria-expanded"));
      return expanded === "false";
    }, {}, selector);
  }
  await page.$eval(selector, (el) => el.click());
  await page.waitForFunction((wanted, expected) => {
    const element = document.querySelector(wanted), row = element?.closest("tr") || element;
    const expanded = row?.matches("tr.poll") ? row.querySelector(".expand")?.getAttribute("aria-expanded") : (document.querySelector(wanted)?.getAttribute("aria-expanded") ?? row?.getAttribute("aria-expanded"));
    const detail = row?.nextElementSibling?.textContent || "";
    return expanded === "true" && detail.length > 50 && (!expected || detail.includes(expected));
  }, {}, selector, contains).catch(async (error) => {
    console.error("expanded AES detail render state", selector, await page.evaluate((wanted) => {
      const row = document.querySelector(wanted);
      return { row: row?.outerHTML.slice(0, 600), detail: row?.closest("tr")?.nextElementSibling?.outerHTML.slice(0, 3000), body: document.body.textContent.slice(-1500) };
    }, selector), errors);
    throw error;
  });
  return page.$eval(selector, (el) => (el.closest("tr") || el).nextElementSibling.textContent);
};
const dawnIssueMode = async (contains) => {
  await page.$eval("#issue-mode", (button) => button.click());
  const open = await page.$eval("tr.poll .expand", (button) => button.getAttribute("aria-expanded") === "true");
  if (open) await page.$eval("tr.poll", (row) => row.click());
  await page.waitForFunction(() => document.querySelector("tr.poll .expand")?.getAttribute("aria-expanded") === "false");
  return openAndRead("tr.poll", contains);
};
const dawnCycle = async (term, facet) => {
  await page.select("#cycle", term);
  await page.waitForFunction(() => !document.querySelector("#list").textContent.includes("Loading historical"));
  await page.$eval(`#tabs button[data-f=${facet}]`, (b) => b.click());
  await page.$eval("#q", (input) => { input.value = "AES"; input.dispatchEvent(new Event("input", { bubbles: true })); });
  const wanted = { 1984: 1987, 1987: 1990, 2013: 2016 }[term];
  await page.waitForFunction((year) => {
    const rows = [...document.querySelectorAll("tr.poll")];
    return rows.length > 0 && (!year || (rows.length === 1 && rows[0].textContent.includes(`${year} post-election study`)));
  }, {}, wanted);
};
const legacyCycle = async (term, facet) => {
  await page.goto(`http://127.0.0.1:${port}/old/?cy=${term}#allpolls`, { waitUntil: "networkidle0" });
  await page.waitForFunction(() => document.querySelectorAll(".rd-ap-hist-open").length > 0);
  await page.$$eval(".rd-ap-tabs button", (bs, wanted) => bs.find((b) => b.textContent === wanted).click(), facet);
  await page.waitForFunction(() => { const rows = [...document.querySelectorAll(".rd-ap-hist-open")]; return rows.length > 0 && rows.every((r) => r.textContent === "AES"); });
};
try {
  await page.setViewport({ width: 1280, height: 900 });
  await go("/polls/?facet=issues&q=AES", "tr.poll");
  /* an opened Issues poll shows only the measure the facet is on (0782ec0): ownership here, priorities after the switch */
  const dawnIssue = await openAndRead("tr.poll");
  assert.match(dawnIssue, /Issue ownership/);
  assert.match(dawnIssue, /Preferred party policy on health/);
  assert.match(dawnIssue, /Preferred party policy on education/);
  assert.match(dawnIssue, /49.5/);
  assert.match(dawnIssue, /No difference/);
  assert.match(dawnIssue, /Published sample 2,070; question-specific effective sample undisclosed/);
  assert.match(dawnIssue, /1,143.2/);
  assert.doesNotMatch(dawnIssue, /1,034.5/);
  assert.doesNotMatch(dawnIssue, /Most important (non-)?economic election issues/, "the priority batteries stay out of the ownership view");
  const priorities = await dawnIssueMode("Most important economic election issues");
  assert.match(priorities, /Most important economic election issues/);
  assert.match(priorities, /Most important non-economic election issues/);
  assert.match(priorities, /Cost of living\D{0,40}35\.7/);
  assert.match(priorities, /Published sample 2,070/);
  assert.doesNotMatch(priorities, /Preferred party policy on health/, "the ownership tables stay out of the priorities view");

  await go("/polls/?facet=demographics&q=AES", "tr.poll");
  assert.match(await page.$eval("tr.poll td.sample", (e) => e.textContent), /1,957eff\. 1,143\.2/);
  const dawnDem = await openAndRead("tr.poll");
  assert.match(dawnDem, /Recalled formal House first preferences at the 2025 election/i);
  assert.match(dawnDem, /GREG weight/);
  assert.match(dawnDem, /18–34 \(n = 366; eff. n = 264.5\)/);
  assert.match(dawnDem, /Men \(n = 940; eff. n = 539.7\)/);
  assert.match(dawnDem, /Australian Election Study 2025 post-election study/);

  await dawnCycle("1987", "issues");
  assert.match(await page.$eval("tr.poll td.sample", (e) => e.textContent), /2,037eff\. undisclosed/);
  const oldIssue = await openAndRead("tr.poll", "Australian Election Study 1990 post-election study");
  assert.match(oldIssue, /Australian Election Study 1990 post-election study/);
  assert.match(oldIssue, /Preferred party policy on education/);
  assert.doesNotMatch(oldIssue, /GREG/);
  await dawnCycle("1987", "demographics");
  assert.match(await page.$eval("tr.poll td.sample", (e) => e.textContent), /1,979eff\. 1,979/);
  const oldDem = await openAndRead("tr.poll");
  assert.match(oldDem, /Recalled formal House first preferences at the 1990 election/);
  assert.match(oldDem, /Men \(n = 952; eff. n = 952\)/);
  assert.match(oldDem, /unweighted in the AES release/);

  await page.select("#cycle", "1984");
  await page.waitForFunction(() => !document.querySelector("#list").textContent.includes("Loading historical"));
  assert.equal(await page.$("#tabs button[data-f=issues]"), null, "1987 has no Issues tab because it has no source batteries");
  await dawnCycle("1984", "demographics");
  const earliestDem = await openAndRead("tr.poll");
  assert.match(earliestDem, /Australian Election Study 1987 post-election study/);
  assert.match(earliestDem, /Recalled formal House first preferences at the 1987 election/);
  assert.match(earliestDem, /Men \(n = 848; eff. n = 848\)/);

  await dawnCycle("2013", "issues");
  const midIssue = await openAndRead("tr.poll", "Australian Election Study 2016 post-election study");
  assert.match(midIssue, /Australian Election Study 2016 post-election study/);
  assert.match(midIssue, /Preferred party policy on immigration/);
  await dawnCycle("2013", "demographics");
  assert.match(await page.$eval("tr.poll td.sample", (e) => e.textContent), /2,501eff\. 1,811/);
  const midDem = await openAndRead("tr.poll");
  assert.match(midDem, /Men \(n = 1,207; eff. n = 870.2\)/);
  assert.match(midDem, /weighted by the AES release weight/);

  await dawnCycle("all", "issues");
  assert.equal(await page.$$eval("tr.poll", (rs) => rs.length), 13, "All has 1990–2025 issue rows once each; 1987 is issue-free");
  assert.equal(await page.$$eval("tr.poll", (rs) => rs.filter((r) => /2025 post-election study/.test(r.textContent)).length), 1);
  await dawnCycle("all", "demographics");
  assert.equal(await page.$$eval("tr.poll", (rs) => rs.length), 14, "All has every demographic wave once, including 1987 and current 2025");
  assert.equal(await page.$$eval("tr.poll", (rs) => rs.filter((r) => /2025 post-election study/.test(r.textContent)).length), 1);

  for (const facet of ["primary", "twopp", "leaders", "direction"]) {
    await page.select("#cycle", "current");
    await page.waitForFunction(() => !document.querySelector("#list").textContent.includes("Loading historical"));
    await page.$eval(`#tabs button[data-f=${facet}]`, (b) => b.click());
    await page.$eval("#q", (input) => { input.value = "AES"; input.dispatchEvent(new Event("input", { bubbles: true })); });
    await page.waitForFunction(() => document.querySelectorAll("tr.poll").length === 0 && document.querySelector("#list .empty"));
  }

  await go("/old/?f=i&q=aes#allpolls", ".rd-ap-row");
  const legacyIssue = await openAndRead(".rd-ap-row");
  assert.match(legacyIssue, /The published issue batteries/);
  assert.match(legacyIssue, /Most important economic election issues/);
  assert.match(legacyIssue, /Preferred party policy on health/);
  assert.match(legacyIssue, /Importance of management of the economy in vote decision/);
  assert.match(legacyIssue, /35.7/);
  assert.match(legacyIssue, /49.5/);
  assert.match(legacyIssue, /2025 post-election study/);
  assert.match(legacyIssue, /response-base n or effective sample/);
  for (const width of [1440, 390]) {
    await page.setViewport({ width, height: 900 });
    await go("/old/?f=i&q=aes#allpolls", width < 640 ? ".rd-ap-card" : ".rd-ap-row");
    await openAndRead(width < 640 ? ".rd-ap-card" : ".rd-ap-row");
    const layout = await page.$eval(".rd-ap-open .rd-ldg", (ledger) => {
      const native = ledger.querySelector(".rd-apd-aes");
      const firstRow = native.querySelector(".rd-apd-nat .rd-apd-isr:not(.rd-apd-demh)");
      const cells = [...firstRow.children].map((cell) => cell.getBoundingClientRect().top);
      return {
        wide: ledger.classList.contains("wide"),
        outer: native.clientWidth,
        scroll: native.scrollWidth,
        rawTables: native.querySelectorAll("table.rd-ldg-t").length,
        responsiveTables: native.querySelectorAll(".rd-apd-nat[role=table]").length,
        rowNameOwnLine: cells.length > 1 && cells[1] > cells[0] + 1,
        pageOverflow: document.documentElement.scrollWidth - innerWidth,
      };
    });
    assert.ok(layout.wide, `${width}px: native issue batteries take the wide ledger lead`);
    assert.equal(layout.rawTables, 0, `${width}px: no fixed desktop-only tables remain`);
    assert.equal(layout.responsiveTables, 16, `${width}px: all native batteries use the responsive issue table`);
    assert.ok(layout.scroll <= layout.outer + 1, `${width}px: the batteries fit (${layout.scroll} ≤ ${layout.outer})`);
    assert.equal(layout.pageOverflow, 0, `${width}px: no document overflow`);
    if (width === 390) assert.ok(layout.rowNameOwnLine, "phone: the issue name sits above its response figures");
  }

  await page.setViewport({ width: 1280, height: 900 });
  await go("/old/?f=g&q=aes#allpolls", ".rd-ap-row");
  const legacyDem = await openAndRead(".rd-ap-row");
  assert.match(legacyDem, /recalled 2025 formal House first preferences/i);
  assert.match(legacyDem, /18–34 \(n = 366; eff. n = 264.5\)/);
  assert.match(legacyDem, /Men \(n = 940; eff. n = 539.7\)/);
  assert.match(legacyDem, /GREG weight/);
  assert.match(legacyDem, /None of its groups joins the pooled figures/);

  await legacyCycle("1987", "Issues");
  await page.waitForFunction(() => document.querySelectorAll(".rd-ap-hist-open").length === 1);
  const legacyOldIssue = await openAndRead(".rd-ap-hist-open");
  assert.match(legacyOldIssue, /Australian Election Study 1990 post-election study/);
  assert.match(legacyOldIssue, /Preferred party policy on education/);
  assert.match(legacyOldIssue, /Education5.1/);
  await page.$$eval(".rd-ap-tabs button", (bs) => bs.find((b) => b.textContent === "Demographics").click());
  await page.waitForFunction(() => document.querySelectorAll(".rd-ap-hist-open").length === 1);
  const legacyOldDem = await openAndRead(".rd-ap-hist-open");
  assert.match(legacyOldDem, /recalled 1990 formal House first preferences/);
  assert.match(legacyOldDem, /Men \(n = 952; eff. n = 952\)/);
  assert.match(legacyOldDem, /unweighted in the AES release/);

  await legacyCycle("2013", "Issues");
  await page.waitForFunction(() => document.querySelectorAll(".rd-ap-hist-open").length === 1);
  const legacyMidIssue = await openAndRead(".rd-ap-hist-open");
  assert.match(legacyMidIssue, /Australian Election Study 2016 post-election study/);
  assert.match(legacyMidIssue, /Importance of immigration in vote decision/);
  await page.$$eval(".rd-ap-tabs button", (bs) => bs.find((b) => b.textContent === "Demographics").click());
  await page.waitForFunction(() => document.querySelectorAll(".rd-ap-hist-open").length === 1);
  const legacyMidDem = await openAndRead(".rd-ap-hist-open");
  assert.match(legacyMidDem, /Men \(n = 1,207; eff. n = 870.2\)/);
  assert.match(legacyMidDem, /weighted by the AES release weight/);

  await legacyCycle("all", "Issues");
  await page.waitForFunction(() => document.querySelectorAll(".rd-ap-hist-open").length === 12);
  assert.equal(await page.$$eval(".rd-ap-hist-open", (rs) => rs.filter((r) => /2025 post-election study/.test(r.closest("tr").textContent)).length), 0, "All past terms does not duplicate the current 2025 study");
  await page.$$eval(".rd-ap-tabs button", (bs) => bs.find((b) => b.textContent === "Demographics").click());
  await page.waitForFunction(() => document.querySelectorAll(".rd-ap-hist-open").length === 13);
  assert.deepEqual(errors, [], `no page errors: ${errors.join("; ")}`);
  console.log("AES old/mid/2025 Dawn and legacy facet rows and expanded details: OK");
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
console.log("test-aes-archive-row: all OK");
