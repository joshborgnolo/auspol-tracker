/* The current /economy/ page's real-weekly earnings Increase ↔ Actual switch.
   node .matilda/probe/economy-earnings-value.mjs [root]
   Asserts the real user's measure-menu path, the live dollar figure from
   data/macro.json, readouts/table/provenance and a return to Increase. */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const ROOT = resolve(process.argv[2] || fileURLToPath(new URL("../..", import.meta.url)));
const MACRO = JSON.parse(await readFile(join(ROOT, "data", "macro.json"), "utf8"));
const levels = MACRO.aweRealLevel.rows;
assert.equal(levels[0].date, "1994-08-31");
const latest = levels.at(-1), dollars = "$" + Math.round(latest.v).toLocaleString("en-AU");
const latestLabel = new Date(latest.date + "T00:00:00Z").toLocaleString("en-AU", { month: "short", year: "numeric", timeZone: "UTC" });
const MIME = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".woff2": "font/woff2", ".png": "image/png", ".svg": "image/svg+xml" };
const server = createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (p.endsWith("/")) p += "index.html";
    const body = await readFile(join(ROOT, p));
    res.writeHead(200, { "content-type": MIME[extname(p)] || "application/octet-stream" });
    res.end(body);
  } catch { res.writeHead(404); res.end("not found"); }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: "new", args: ["--no-sandbox"] });
try {
  for (const width of [1280, 390]) {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.setViewport({ width, height: 900 });
    await page.goto(`http://127.0.0.1:${server.address().port}/economy/`, { waitUntil: "load", timeout: 90000 });
    await page.waitForSelector("#living-btn");
    await page.click("#living-btn");
    await page.waitForSelector('#living-pop [role="option"][data-value="earn"]', { visible: true });
    await page.click('#living-pop [role="option"][data-value="earn"]');
    await page.waitForSelector("#earn-view:not([hidden])", { visible: true });
    assert.equal(await page.$eval("#living-name", (e) => e.textContent), "Earnings");
    assert.match(await page.$eval("#living-h", (e) => e.textContent), /year earlier/);

    await page.click('#earn-view [data-v="actual"]');
    await page.waitForFunction((s) => document.querySelector("#living-reads").textContent.includes(s), {}, dollars);
    const actual = await page.evaluate(() => ({
      head: document.querySelector("#living-h").textContent,
      dek: document.querySelector("#living-dek").textContent,
      reads: [...document.querySelectorAll("#living-reads span")].map((e) => e.textContent),
      table: document.querySelector("#living-table").textContent,
      src: document.querySelector("#living-src").textContent,
      selected: document.querySelector('#earn-view [data-v="actual"]').getAttribute("aria-checked"),
      border: document.documentElement.scrollWidth - innerWidth,
    }));
    assert.equal(actual.head, `Real full-time weekly earnings are ${dollars} a week`);
    assert.equal(actual.dek, "Real dollars a week, seasonally adjusted");
    assert.equal(actual.reads.length, 1, "Actual has only the Australian real-weekly series");
    assert.match(actual.reads[0], /Australia/);
    assert.ok(actual.reads[0].includes(dollars));
    assert.ok(actual.reads[0].includes(latestLabel), "readout keeps the level's own month and year");
    assert.ok(actual.table.includes(dollars), "the accessible latest-readings table is dollars too");
    assert.ok(!actual.reads[0].includes("OECD") && !actual.src.includes("median OECD"), "Actual drops the differently based annual-wage comparator");
    assert.match(actual.src, /real dollars a week/);
    assert.equal(actual.selected, "true");
    assert.ok(actual.border <= 1, `no horizontal overflow at ${width}px`);

    await page.click('#earn-view [data-v="rate"]');
    await page.waitForFunction(() => document.querySelectorAll("#living-reads span").length === 2);
    assert.match(await page.$eval("#living-h", (e) => e.textContent), /year earlier/);
    assert.match(await page.$eval("#living-reads", (e) => e.textContent), /OECD median wage/);
    assert.deepEqual(errors, [], `page errors at ${width}px`);
    console.log(`PASS ${width}px: /economy/ Earnings → Actual (${dollars}/week) ↔ Increase, one lane ↔ OECD comparison`);
    await page.close();
  }
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
