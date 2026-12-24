#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import os from "node:os";
import puppeteer from "puppeteer-core";
import { settled } from "./polls-settled.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const CHROME = process.env.CHROME || (os.platform() === "darwin" ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : "/usr/bin/google-chrome");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const FAMILIES = [
  { id: "birth", title: "Birth country", sub: "Seven months of Roy Morgan interviews pooled, Jan–Jul 2026" },
  { id: "religion", title: "Religion", sub: "Newspoll’s pooled quarterly polls and RedBridge/Accent’s one-off cut" },
  { id: "working", title: "Working status", sub: "Newspoll’s pooled quarterly polls and YouGov’s own weekly cut" },
  { id: "children", title: "Children at home", sub: "YouGov’s weekly cut, 24 Mar 2026 on" },
  { id: "class", title: "Self-assessed class", sub: "YouGov’s weekly cut, 10 Feb 2026 on" },
  { id: "electorate", title: "Tasmanian electorates", sub: "EMRS’s one-off seat cut from the February 2026 federal wave" },
  { id: "occupation", title: "Occupation", sub: "RedBridge/Accent’s one-off cut from the October 2025 report" },
  { id: "stress", title: "Financial stress", sub: "RedBridge/Accent’s one-off cut from the October 2025 report" },
];
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  let file = pathname.endsWith("/") ? pathname + "index.html" : pathname;
  if (!path.extname(file)) file += "/index.html";
  const absolute = path.join(ROOT, file);
  if (!absolute.startsWith(ROOT) || !fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) { res.writeHead(404); res.end(); return; }
  res.setHeader("Content-Type", MIME[path.extname(absolute)] || "application/octet-stream");
  fs.createReadStream(absolute).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const port = server.address().port;
const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox"] });
try {
  const page = settled(await browser.newPage());
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(`http://127.0.0.1:${port}/polls/?facet=demographics`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#split");
  await page.select("#split", "country");
  await page.waitForSelector(".offcut-family");
  const headings = () => page.$$eval(".offcut-family", (els) => els.map((el) => ({
    id: el.id.slice("offcut-".length),
    title: el.querySelector("h2").textContent,
    sub: el.querySelector(".offcut-head p").textContent,
    tables: el.querySelectorAll("table.ledger").length,
    rows: el.querySelectorAll("tr.poll").length,
  })));
  const all = await headings();
  assert.deepEqual(all.map(({ id, title, sub }) => ({ id, title, sub })), FAMILIES, "every offcut family carries the old site's title and provenance subtitle");
  assert.ok(all.every((f) => f.tables > 0 && f.rows > 0), "each offcut title has its own month table and poll rows");
  const rowIds = await page.$$eval("tr.poll", (els) => els.map((el) => el.id));
  assert.equal(new Set(rowIds).size, rowIds.length, "a poll repeated across families gets its own view-scoped row and detail IDs");
  const targetPairs = await page.$$eval("tr.poll", (els) => els.map((row) => document.getElementById(row.querySelector(".expand").getAttribute("aria-controls")) === row.nextElementSibling));
  assert.ok(targetPairs.every(Boolean), "every family's expand button points at its own detail row");
  await page.click("#offcut-class tr.poll .expand");
  assert.equal(await page.$eval("#offcut-class tr.poll .expand", (el) => el.getAttribute("aria-expanded")), "true", "expanding a repeated-family row uses its canonical poll key");
  assert.equal(await page.$eval("#offcut-class tr.poll + tr.extra", (el) => el.hidden), false);
  assert.ok(await page.$eval("#offcut-class tr.poll + tr.extra", (el) => el.textContent.includes("The vote by group")));
  await page.click("#offcut-class tr.poll .expand");

  await page.click("#offcut-pick .fd-trigger");
  await page.click('#offcut-pop .fd-opt[data-value="class"]');
  await page.waitForFunction(() => document.querySelectorAll(".offcut-family").length === 1 && document.querySelector("#offcut-class"));
  const selected = await headings();
  assert.deepEqual(selected.map(({ id, title, sub }) => ({ id, title, sub })), [FAMILIES.find((f) => f.id === "class")], "the offcut filter leaves its titled section and subtitle in place");
  const pairNames = await page.$$eval("#offcut-class tr.poll td:last-child", (els) => els.map((el) => el.textContent));
  assert.ok(pairNames.length > 0 && pairNames.every((s) => s.includes("Working class v well off")), "the filtered rows still carry their within-poll contrast");
  await page.click("#offcut-pick .fd-trigger");
  await page.click('#offcut-pop .fd-opt[data-value=""]');
  await page.waitForFunction((n) => document.querySelectorAll(".offcut-family").length === n, {}, FAMILIES.length);

  for (const width of [1280, 390]) {
    await page.setViewport({ width, height: 900 });
    const geometry = await page.evaluate(() => ({ viewport: innerWidth, scroll: document.documentElement.scrollWidth }));
    assert.ok(geometry.scroll <= geometry.viewport, `${width}px: family headings and captions add no horizontal overflow`);
    assert.ok(await page.$eval("#offcut-class h2", (el) => el.getBoundingClientRect().width > 0 && getComputedStyle(el).visibility === "visible"), `${width}px: Self-assessed class remains a visible subtitle`);
  }
  await page.click('[data-f="primary"]');
  assert.equal(await page.$$eval(".offcut-family", (els) => els.length), 0, "offcut headings do not leak into another facet");
  assert.deepEqual(errors, [], "no page errors");
  console.log(`PASS: Dawn offcuts — ${FAMILIES.length} titled families, captions, filtering, month tables and facet cleanup`);
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
