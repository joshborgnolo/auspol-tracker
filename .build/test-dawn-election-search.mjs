#!/usr/bin/env node
/* Election-count searches return the separate election result rows, including from the current term. */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
assert(CHROME, "Set CHROME for the election-search browser regression");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname), absolute = path.join(ROOT, pathname.endsWith("/") ? pathname + "index.html" : pathname);
  if (!absolute.startsWith(ROOT) || !fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) { res.writeHead(404); res.end(); return; }
  res.setHeader("Content-Type", MIME[path.extname(absolute)] || "application/octet-stream");
  fs.createReadStream(absolute).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox"] });

try {
  const page = await browser.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${server.address().port}/polls/`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#list tr.poll");
  const expected = await page.evaluate(() => Object.keys(JSON.parse(document.querySelector("#polls-data").textContent).electionRefs).length);
  assert(expected > 20, "the regression covers the full historical election record");

  async function search(query) {
    await page.$eval("#q", (input, value) => { input.value = value; input.dispatchEvent(new Event("input", { bubbles: true })); }, query);
  }
  for (const query of ["count", "counts", "election count", "election counts", "election result", "election results", "elections"]) {
    await page.select("#cycle", "current");
    await search(query);
    await page.waitForFunction((n) => document.querySelector("#cycle").value === "all" && document.querySelectorAll("tr.ref-row").length === n, {}, expected);
    const keys = await page.$$eval("tr.ref-row", (rows) => rows.map((row) => row.dataset.election));
    assert.equal(new Set(keys).size, expected, `${query}: every election count appears exactly once`);
    console.log(`PASS: “${query}” opens all terms and returns ${expected} election count rows`);
  }

  await page.select("#cycle", "2010");
  await search("election result");
  await page.waitForFunction(() => document.querySelectorAll("tr.ref-row").length === 2);
  assert.equal(await page.$eval("#cycle", (el) => el.value), "2010", "a term-scoped count search keeps the selected term");
  assert.equal(await page.$$eval("tr.ref-row", (rows) => rows.map((row) => row.dataset.election).join()), "2010,2007", "a term-scoped count search returns the counts at that term's ends");
  console.log("PASS: election result within one term returns only that term's counts");

  await page.select("#cycle", "current");
  await search("Newspoll");
  await page.waitForFunction(() => document.querySelectorAll("tr.poll").length > 0 && !document.querySelector("#list").hasAttribute("aria-busy"));
  assert.equal(await page.$eval("#cycle", (el) => el.value), "current", "an ordinary pollster search does not change election scope");
  assert.equal(await page.$$eval("tr.ref-row", (rows) => rows.map((row) => row.dataset.election).join()), "2022", "an ordinary pollster search leaves the last election below its polls, and adds no other");
  assert.deepEqual(errors, [], "the page has no script errors");
  console.log("PASS: ordinary poll searches retain their existing scope");
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
