#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { buildAesArchiveRow } from "./newtracker/aes-archive-row.mjs";
import { facetRules } from "./retro/allpolls.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const readJson = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));
const issues = readJson("data/aes-issues.json"), groups = readJson("data/aes-2025-groups.json");
const row = buildAesArchiveRow({ issues, groups, electionDay: "2025-05-03" });
assert.ok(row, "the committed AES sources build the shared record");
assert.equal(row.released, "2025-07-02", "the established post-election marker is used, not an invented fieldwork date");
assert.equal(row.pollster, "AES");
assert.equal(row.sample, 2070);
assert.match(row.field, /post-election study/);
assert.match(row.client, /recalled 2025 vote/);
assert.equal(row.dir, undefined);
assert.equal(row.ppm, undefined);
assert.equal(row.ppmSets, undefined);
assert.equal(row.alp, undefined);
assert.equal(row.alpImp, undefined);
assert.deepEqual(row.p, {});
assert.deepEqual(row.appr, {});
assert.equal(row.grp.v.length, 0, "the supplemental record supplies no pooled demographic readings");
assert.ok(row.noAgg && /joins no aggregate/.test(row.noAggWhy));

const batteries = new Map(row.iss.batteries.map((b) => [b.id, b]));
assert.deepEqual([...batteries.keys()], ["3.1", "3.2", "3.3", "3.6", "3.8", "3.9"], "only the source issue families used by the archive enter the supplemental row");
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
const policy = (id, label) => batteries.get(id).rows[0].shares[batteries.get(id).responseOptions.indexOf(label)];
assert.equal(policy("3.3", "ALP"), 30.7);
assert.equal(policy("3.3", "Coalition"), 22.7);
assert.equal(policy("3.6", "ALP"), 49.5);
assert.equal(policy("3.6", "Coalition"), 14.4);
assert.equal(policy("3.9", "ALP"), 29);
assert.equal(policy("3.9", "Coalition"), 28.4);
assert.ok(batteries.get("3.3").responseOptions.includes("No difference"), "the unprinted third parties are not invented and No difference is retained");

const men = row.grp.d.gender.find(([label]) => label === "Men")[1];
const youngest = row.grp.d.age.find(([label]) => label === "18–34")[1];
assert.deepEqual(men, [30.9, 36.3, 7.5, 7.6, 17.6]);
assert.deepEqual(youngest, [36, 26.4, 26.1, 1.3, 10.3]);
assert.equal(row.grp.gn.Men, 940);
assert.equal(row.grp.gn["18–34"], 366);
assert.deepEqual(row.grp.t, [33.5, 32.1, 12.4, 6.5, 15.5]);
assert.match(row.grp.r, /recalled 2025/);
assert.match(row.grp.note, /GREG weight/);
assert.equal(row.grp.src, groups.source);
assert.ok(row.links.some((l) => l.href === issues.source.reportUrl));
assert.ok(row.links.some((l) => l.href === groups.source));
console.log("AES source and record pins: OK");

const asset = fs.readFileSync(path.join(ROOT, ".build/newtracker/assets/9f09dca2-bd46-49a8-8ae1-51847608cf92.js"), "utf8");
const win = {};
new Function("window", asset)(win);
const A = win.AUSPOL;
assert.ok(!A.individualPolls.some((p) => p.pollster === "AES"));
assert.ok(!A.directionOnlyPolls.some((p) => p.pollster === "AES"));
assert.ok(!A.directionPolls.some((p) => p.pollster === "AES"));
const shared = A.issuesOnlyPolls.filter((p) => p.pollster === "AES");
assert.equal(shared.length, 1, "one shared row, not one per facet");
assert.ok(A.issuesOnlyPolls.filter((p) => p.pollster === "Ipsos").every((p) => !p.grp), "issue-only Ipsos has no demographic payload to leak");
assert.equal(shared[0].released, row.released);
assert.deepEqual(shared[0].iss, row.iss);
assert.deepEqual(shared[0].grp, row.grp);
const rules = facetRules(A.demoGroups);
for (const split of ["age", "gender", "education", "home"]) assert.ok(rules.demPairOf(shared[0], split), `AES has a valid ${split} pair`);
assert.ok(rules.demPairOf(shared[0], "country", "working"), "working status joins its offcut family");
assert.ok(A.issuesOnlyPolls.filter((p) => p.pollster !== "AES").every((p) => !rules.demPairOf(p, "age") && !rules.demPairOf(p, "gender") && !rules.demPairOf(p, "education") && !rules.demPairOf(p, "home") && !rules.demPairOf(p, "country", "working")), "no issue-only Ipsos wave enters any demographic split");
assert.deepEqual(rules.issOwnOf(shared[0], "economy"), row.iss.own.economy);
console.log("Shared payload and facet-membership pins: OK");

const dawn = readJson(".build/newtracker/assets/dawn-polls.json");
const dawnAes = dawn.polls.filter((p) => p.h === "AES");
assert.equal(dawnAes.length, 1);
const dp = dawnAes[0];
assert.equal(dp.n, 2070);
assert.equal(dp.pub, undefined, "the month-only report stamp is not promoted to an exact date");
assert.equal(dp.dir, undefined);
assert.equal(dp.ap, undefined);
assert.equal(dp.ppm, undefined);
assert.equal(dp.p, undefined);
assert.equal(dp.i, undefined);
assert.equal(dp.t, undefined);
assert.equal(dp.period.year, 2025);
assert.equal(dp.iss.batteries.length, 6);
assert.deepEqual(dp.grp.gn, row.grp.gn);
assert.deepEqual(dp.grp.t, row.grp.t);
assert.match(dp.grp.note, /GREG weight/);
assert.match(dp.historyNote, /post-election study/);
assert.ok(dp.links.some((l) => l.href === groups.source));
const dawnNext = readJson(".build/newtracker/assets/dawn-next.json");
assert.equal(dawnNext.rel.AES, undefined, "the supplemental archive marker does not become a Next-polls release");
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
const openAndRead = async (selector) => {
  await page.$eval(selector, (el) => el.click());
  await page.waitForFunction((wanted) => {
    const row = document.querySelector(wanted);
    const detail = row?.nextElementSibling;
    return detail?.textContent.length > 50;
  }, {}, selector);
  return page.$eval(selector, (el) => el.nextElementSibling.textContent);
};
try {
  await page.setViewport({ width: 1280, height: 900 });
  await go("/polls/?facet=issues&q=AES", "tr.poll");
  /* an opened Issues poll shows only the measure the facet is on (0782ec0): ownership here, priorities after the switch */
  const dawnIssue = await openAndRead("tr.poll");
  assert.match(dawnIssue, /Issue ownership/);
  assert.match(dawnIssue, /Preferred party policy on health/);
  assert.match(dawnIssue, /49.5/);
  assert.match(dawnIssue, /No difference/);
  assert.match(dawnIssue, /Published sample 2,070/);
  assert.doesNotMatch(dawnIssue, /Most important (non-)?economic election issues/, "the priority batteries stay out of the ownership view");
  await page.$eval("#issue-mode", (button) => button.click());
  await page.waitForFunction(() => document.querySelectorAll("tr.poll").length === 1 && document.querySelector("#issue-measure").textContent.startsWith("Issue priorities"));
  const priorities = await openAndRead("tr.poll");
  assert.match(priorities, /Most important economic election issues/);
  assert.match(priorities, /Most important non-economic election issues/);
  assert.match(priorities, /Cost of living\D{0,40}35\.7/);
  assert.match(priorities, /Published sample 2,070/);
  assert.doesNotMatch(priorities, /Preferred party policy on health/, "the ownership tables stay out of the priorities view");

  await go("/polls/?facet=demographics&q=AES", "tr.poll");
  const dawnDem = await openAndRead("tr.poll");
  assert.match(dawnDem, /recalled formal House first preferences/i);
  assert.match(dawnDem, /GREG weight/);
  assert.match(dawnDem, /18–34 \(n = 366\)/);
  assert.match(dawnDem, /Men \(n = 940\)/);
  assert.match(dawnDem, /Australian Election Study 2025 post-election study/);

  for (const facet of ["primary", "twopp", "leaders", "direction"]) {
    await page.goto(`http://127.0.0.1:${port}/polls/?facet=${facet}`, { waitUntil: "networkidle0" });
    await page.$eval("#q", (input) => { input.value = "AES"; input.dispatchEvent(new Event("input", { bubbles: true })); });
    await page.waitForFunction(() => document.querySelectorAll("tr.poll").length === 0 && document.querySelector("#list .empty"));
  }

  await go("/old/?f=i&q=aes#allpolls", ".rd-ap-row");
  const legacyIssue = await openAndRead(".rd-ap-row");
  assert.match(legacyIssue, /The published issue batteries/);
  assert.match(legacyIssue, /Most important economic election issues/);
  assert.match(legacyIssue, /Preferred party policy on health/);
  assert.match(legacyIssue, /35.7/);
  assert.match(legacyIssue, /49.5/);
  assert.match(legacyIssue, /2025 post-election study/);

  await go("/old/?f=g&q=aes#allpolls", ".rd-ap-row");
  const legacyDem = await openAndRead(".rd-ap-row");
  assert.match(legacyDem, /recalled formal House first preferences at the 2025 election/i);
  assert.match(legacyDem, /18–34 \(n = 366\)/);
  assert.match(legacyDem, /Men \(n = 940\)/);
  assert.match(legacyDem, /GREG weight/);
  assert.match(legacyDem, /None of its groups joins the pooled figures/);
  assert.deepEqual(errors, [], `no page errors: ${errors.join("; ")}`);
  console.log("AES Dawn and legacy React facet rows and expanded details: OK");
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
console.log("test-aes-archive-row: all OK");
