import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import vm from "node:vm";
import puppeteer from "puppeteer-core";

const root = process.cwd();
const read = (file) => JSON.parse(fs.readFileSync(path.join(root, file), "utf8"));
const res = read("map/data/res-vic26.json"), sen = read("map/data/senate-vic26.json"), prior = read("map/data/res-vic22.json");
assert.equal(res.divs.length, 88);
assert.equal(res.prev, 2022);
assert.deepEqual(res.agg.VIC.seats, { ALP: 3, GRN: 9, LIB: 63, NAT: 11, ONP: 2 });
assert.equal(res.agg.VIC.formal, 4060269);
assert.equal(res.agg.VIC.inf, 250384);
assert.equal(res.agg.VIC.enrolled, 4726925);
assert.equal(res.agg.VIC.pformal, 3665035);
assert.equal(res.booths.id.length, 1852);
assert.ok(res.divs.every((d) => d.c.every((r) => r.length === 8 && r.every((v) => v !== null))));
assert.ok(res.divs.every((d) => Array.isArray(d.h)), "every district carries a history array");
const priorByName = new Map(prior.divs.map((d) => [d.n, d]));
for (const district of res.divs) {
  assert.equal(district.demo && district.seifa != null, true, `${district.n}: census stores joined`);
  assert.equal(district.lp?.length ?? null, 2, `${district.n}: a WFS boundary label anchor`);
  const old = priorByName.get(district.n), winner = old.c.find((c) => c[6]);
  assert.equal(district.h.length, 1, `${district.n}: one previous-election history row`);
  assert.equal(district.h[0].length, 4, `${district.n}: history row has year, Labor 2PP, party and member`);
  assert.deepEqual([district.h[0][0], district.h[0][2], district.h[0][3]], [2022, winner[1], winner[0]], `${district.n}: the declared 2022 winner joins the history schema`);
  if (old.tpp) assert.ok(Math.abs(district.h[0][1] - 100 * old.tpp[0] / (old.tpp[0] + old.tpp[1])) <= 0.050001, `${district.n}: Labor's 2022 2PP is a rounded share, not a vote total`);
  else assert.equal(district.h[0][1], null, `${district.n}: no invented Labor 2PP where 2022 had no such count`);
}
assert.deepEqual(res.divs.find((d) => d.n === "Ripon").h, [[2022, 53, "ALP", "Martha Haylett"]]);
const tally = {};
for (const senator of sen.senators) {
  assert.equal(senator.st, "VIC");
  assert.equal(senator.term, 2030);
  tally[senator.ab] = (tally[senator.ab] || 0) + 1;
}
assert.equal(sen.senators.length, 40);
assert.deepEqual(tally, { ALP: 6, GRN: 9, LIB: 14, NAT: 2, ONP: 9 });
assert.equal(sen.formal, 4180277);
assert.equal(sen.inf, 120417);
assert.equal(sen.pformal, 3752406);
assert.equal(sen.later, 2030);
assert.equal(Object.values(sen.votes).reduce((a, b) => a + b, 0), sen.formal);
const boundary = read(".build/map/src/vic26/n-vic26.geojson");
assert.equal(boundary.features.length, 88);
assert.equal(new Set(res.divs.map((d) => d.n)).size, 88);
assert.deepEqual(new Set(boundary.features.map((f) => f.properties.name)),
  new Set(res.divs.map((d) => d.n)), "boundary and result rosters are identical");
const audit = execFileSync("python3", ["-c", `import json,os,sys
sys.path.insert(0,".build/map")
from vic26_results import SRC,parse_result,parse_voting_centre
houses,candidates=0,0
for file in os.listdir(SRC+"/results"):
  result=parse_result(file[:-5]);parse_voting_centre(file[:-5],result);houses+=1;candidates+=len(result["cands"])
print(json.dumps({"house":houses,"candidates":candidates}))`], { encoding: "utf8" });
const parsed = JSON.parse(audit);
assert.equal(parsed.house, 88, "all original VEC result and booth documents re-parse successfully");
assert.equal(res.divs.reduce((n, d) => n + d.c.length, 0), parsed.candidates, "every source candidate is in the frame");
const sandbox = { window: {} };
const assetName = fs.readdirSync(path.join(root, ".build/newtracker/assets")).find((f) => f.startsWith("9f09dca2-"));
vm.runInNewContext(fs.readFileSync(path.join(root, ".build/newtracker/assets", assetName), "utf8"), sandbox);
const state = sandbox.window.AUSPOL.flowHistory.vic;
assert.deepEqual([...state.years], [2006, 2010, 2014, 2018, 2022, 2026]);
for (const group of ["grn", "onp", "oth"]) {
  assert.ok(state[group].at(-1) > 0 && state[group].at(-1) < 100);
  assert.ok(state[group + "Err"].at(-1) > 0, `${group}'s 2026 uncertainty is published`);
}
const council = JSON.parse(fs.readFileSync(path.join(root, ".build/state-lc-primaries/vic.json"), "utf8")).events["2026"];
assert.equal(council.formal, 4180277);
assert.equal(Object.values(council.byFamily).reduce((a, b) => a + b, 0), council.formal);

const mime = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml" };
const server = http.createServer((req, response) => {
  const pathname = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname);
  const filename = pathname.endsWith("/") ? pathname + "index.html" : pathname;
  const full = path.resolve(root, "." + filename);
  if (!full.startsWith(root + path.sep) || !fs.existsSync(full)) { console.error("404", filename); response.writeHead(404); response.end("missing"); return; }
  response.writeHead(200, { "Content-Type": mime[path.extname(full)] || "application/octet-stream", "Cache-Control": "no-cache" });
  fs.createReadStream(full).pipe(response);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const port = server.address().port;
const candidates = ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome"];
const chrome = process.env.CHROME || candidates.find((p) => fs.existsSync(p));
assert.ok(chrome, "Set CHROME for the Vic26 browser regression");
const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ["--no-sandbox", "--disable-background-networking"] });
const errors = [];
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => console.log("BROWSER", message.type(), message.text()));
  page.on("error", (error) => console.error("PAGE CRASH", error));
  page.on("requestfailed", (request) => errors.push(request.url() + " " + request.failure()?.errorText));
  await page.goto(`http://127.0.0.1:${port}/map/#y=vic26`, { waitUntil: "domcontentloaded", timeout: 90000 });
  await new Promise((resolve) => setTimeout(resolve, 2000));
  console.log("MAP START", await page.evaluate(() => ({ href: location.href, ready: document.readyState, map: typeof window.__map, year: typeof window.__map !== "undefined" ? window.__map.S.year : null, frames: typeof window.__map !== "undefined" ? Object.keys(window.__map.Y).slice(0, 12) : [], loading: document.querySelector(".st-loading")?.textContent || document.body.innerText.slice(-300) })));
  await page.waitForFunction(() => window.__map?.S.year === "vic26" && window.__map.Y.vic26?.divs?.length === 88, { timeout: 60000 });
  const assembly = await page.evaluate(() => ({ year: __map.S.year, count: __map.Y.vic26.divs.length,
    seats: Object.fromEntries(__map.Y.vic26.res.agg.VIC.seats && Object.entries(__map.Y.vic26.res.agg.VIC.seats)), story: document.querySelector("#story").textContent }));
  assert.equal(assembly.count, 88);
  assert.deepEqual(assembly.seats, res.agg.VIC.seats);
  assert.match(assembly.story, /Jess Wilson|Liberal/);
  await page.evaluate(() => {
    __map.setLens("winner");
    __map.goDiv(__map.Y.vic26.divs.findIndex((d) => d.n === "Ripon"), { fly: false });
  });
  await page.waitForFunction(() => document.querySelector("#story").textContent.includes("Megan Read"), { timeout: 15000 });
  const riponStory = await page.$eval("#story", (e) => e.textContent);
  assert.match(riponStory, /Megan Read won Ripon from Labor\./);
  assert.ok(!riponStory.includes("19949"), "Ripon's previous member and party replace the stray 2022 vote total");
  await page.evaluate(() => __map.goAus({ fly: false }));
  await page.waitForFunction(() => document.querySelectorAll("#story .st-seats > b").length === 3, { timeout: 15000 });
  const composition = await page.evaluate(() => ({
    scopedCounts: window.__map.Y.vic26.divs.reduce((counts, division) => { counts.n++; counts[division.hold.fam] = (counts[division.hold.fam] || 0) + 1; return counts; }, { n: 0 }),
    figureDetails: [...document.querySelectorAll("#story .st-seats > b")].map((e) => e.outerHTML),
    figures: [...document.querySelectorAll("#story .st-seats > b")].map((e) => e.textContent),
    labels: [...document.querySelectorAll("#story .st-seats .st-cn")].map((e) => e.textContent),
    colours: [...document.querySelectorAll("#story .st-seats .st-cn")].map((e) => getComputedStyle(e).color),
    barTitles: [...document.querySelectorAll("#story .st-makeup > span")].map((e) => e.getAttribute("title")),
    crossbench: document.querySelector("#story .st-xb")?.getAttribute("aria-label"),
    cells: [...document.querySelectorAll("#story .st-xb-cells i")].map((e) => e.getAttribute("title")),
    majority: document.querySelector("#story .st-seat-majlab")?.textContent,
  }));
  assert.deepEqual(composition.scopedCounts, { n: 88, lnp: 74, grn: 9, onp: 2, alp: 3 });
  assert.equal(composition.figures.join(), "74,9,5", "the 2026 order is Coalition 74, Greens 9, crossbench 5");
  assert.equal(composition.labels.join(), "Liberals,Greens,Crossbench", "Greens sit as opposition above the crossbench label");
  assert.notEqual(composition.colours[1], composition.colours[2], "Greens and the rest remain distinct families");
  assert.match(composition.barTitles[0], /^Liberals: 74 seats \(84.1%\)$/);
  assert.match(composition.barTitles[1], /^Greens: 9 seats \(10.2%\)$/);
  assert.equal(composition.crossbench, "Crossbench: 5 seats");
  assert.deepEqual(composition.cells, ["Labor: 3", "Labor: 3", "Labor: 3", "One Nation: 2", "One Nation: 2"]);
  assert.equal(composition.majority, "45 for a majority");
  await page.evaluate(() => __map.setView("chamber"));
  await page.waitForSelector('[data-house="senate"]');
  await page.evaluate(() => { const button = document.querySelector('[data-house="senate"]'); button.click(); });
  await page.waitForFunction(() => window.__map.S.house === "senate" && document.querySelector("#story").textContent.includes("Legislative Council"), { timeout: 45000 });
  const councilStory = await page.$eval("#story", (e) => e.textContent);
  // (the roster is filed surname first, "HEATH, Renee"; the page says "Renee Heath")
  for (const member of sen.senators) { const [surname, given] = member.n.split(", "); assert.ok(councilStory.toLowerCase().includes(`${given} ${surname}`.toLowerCase()) && !councilStory.includes(member.n), `Council story names ${given} ${surname}`); }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "map does not overflow the viewport at desktop");
  await page.setViewport({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "map does not overflow a phone viewport");
  await page.goto(`http://127.0.0.1:${port}/electoral-map/#y=vic26`, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForFunction(() => window.__map?.S.year === "vic26" && window.__map.Y.vic26?.divs?.length === 88, { timeout: 60000 });
  await page.evaluate(() => {
    __map.setLens("winner");
    __map.goDiv(__map.Y.vic26.divs.findIndex((d) => d.n === "Ripon"), { fly: false });
  });
  await page.waitForFunction(() => document.querySelector("#story").textContent.includes("Megan Read"), { timeout: 15000 });
  const dawnRiponStory = await page.$eval("#story", (e) => e.textContent);
  assert.equal(await page.$eval("#map-h", (e) => e.textContent), "Megan Read won Ripon from Labor");
  assert.ok(!dawnRiponStory.includes("19949"), "Dawn's Ripon card never renders the stray vote total as a party");
} catch (error) {
  console.error(errors);
  throw error;
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
assert.deepEqual(errors, []);
console.log("PASS: Vic26 — all 88 Assembly and 40 Council results, boundaries, 2022 joins, VEC re-reads, preference history, both map chambers, and Dawn's Ripon card");
