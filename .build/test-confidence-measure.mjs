#!/usr/bin/env node
/* Polls page, Confidence: a Consumer · Business choice with no All, opening on Consumer, since the two
   kinds sit on different scales (owner, 20 Dec 2026); each row's note is its own neutral point. */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("No Chrome executable found; set CHROME for the confidence measure regression");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname), absolute = path.join(ROOT, pathname.endsWith("/") ? pathname + "index.html" : pathname);
  if (!absolute.startsWith(ROOT) || !fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) { res.writeHead(404); res.end(); return; }
  res.setHeader("Content-Type", MIME[path.extname(absolute)] || "application/octet-stream");
  fs.createReadStream(absolute).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox"] });
const CONSUMER = ["ANZ–Roy Morgan", "Westpac–MI", "DemosAU"], BUSINESS = ["NAB", "Roy Morgan"];
const NEUTRAL = { "ANZ–Roy Morgan": "100", "Westpac–MI": "100", DemosAU: "50", NAB: "0", "Roy Morgan": "100" };
try {
  const page = await browser.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  const rows = () => page.$$eval("#list tr.poll", (els) => els.map((r) => ({
    house: r.querySelector(".expand").textContent.trim(),
    note: [...r.querySelectorAll("td.other-cell")].at(-1).textContent.replace(/\s+/g, " ").trim(),
  })));
  for (const width of [390, 320]) {
    await page.setViewport({ width, height: 714 });
    await page.goto(`http://127.0.0.1:${server.address().port}/polls/?facet=confidence`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.body.dataset.f === "confidence" && document.querySelectorAll("#list tr.poll").length > 5);
    const layout = await page.evaluate(() => {
      const box = document.querySelector("#conf-pick").closest(".measure-pick"), bs = [...document.querySelectorAll("#conf-pick button")];
      return { shown: !box.hidden && getComputedStyle(box).display !== "none", labels: bs.map((b) => b.textContent), tops: bs.map((b) => Math.round(b.getBoundingClientRect().top)),
        checked: bs.filter((b) => b.getAttribute("aria-checked") === "true").map((b) => b.dataset.m), leadersPick: !document.querySelector("#measure-pick").closest(".measure-pick").hidden,
        doc: document.documentElement.scrollWidth <= innerWidth };
    });
    assert.ok(layout.shown, `${width}px: the Measure row shows in Confidence`);
    assert.ok(!layout.leadersPick, `${width}px: the Leaders row does not`);
    assert.deepEqual(layout.labels, ["Consumer", "Business"], `${width}px: two choices and no All`);
    assert.deepEqual(layout.checked, ["consumer"], `${width}px: opens on Consumer`);
    assert.ok(layout.tops[0] === layout.tops[1] && layout.doc, `${width}px: one line, no document overflow`);
    const check = async (kind, houses) => {
      const list = await rows();
      assert.ok(list.length > 5, `${width}px ${kind}: releases listed`);
      for (const r of list) {
        assert.ok(houses.includes(r.house), `${width}px ${kind}: ${r.house} belongs to ${kind}`);
        assert.equal(r.note, NEUTRAL[r.house] + " is neutral", `${width}px ${kind}: ${r.house}'s note is its neutral point`);
      }
      assert.match(await page.$eval("#count", (e) => e.textContent.trim()), /^[\d,]+ releases$/, `${width}px ${kind}: the count is the measure's own`);
      return list;
    };
    await check("consumer", CONSUMER);
    await page.click('#conf-pick button[data-m="business"]');
    const business = await check("business", BUSINESS);
    assert.ok(business.some((r) => r.house === "NAB"), `${width}px: NAB's 0-neutral net balance is listed under Business`);
    await page.select("#cycle", "2022");
    await page.waitForFunction(() => document.querySelector("#cycle").value === "2022" && document.querySelectorAll("#list tr.poll").length > 5);
    await check("business, 2022–25", BUSINESS);
    await page.click('#conf-pick button[data-m="consumer"]');
    await check("consumer, 2022–25", CONSUMER);
    console.log(`PASS: ${width}px — Confidence: Consumer and Business, each row's own neutral point`);
  }
  assert.deepEqual(errors, [], "no page errors");
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
