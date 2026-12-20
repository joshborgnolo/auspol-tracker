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
  for (const width of [1280, 390, 320]) {
    await page.setViewport({ width, height: 714 });
    await page.goto(`http://127.0.0.1:${server.address().port}/polls/?facet=confidence`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.body.dataset.f === "confidence" && document.querySelectorAll("#list tr.poll").length > 5);
    const layout = await page.evaluate(() => {
      const control = document.querySelector("#conf-pick"), basis = document.querySelector("#basis-toggle"), c = getComputedStyle(control), b = getComputedStyle(basis);
      return { shown: control.getClientRects().length > 0, tag: control.tagName, role: control.getAttribute("role"), className: control.className,
        label: control.querySelector(".vote-label").textContent, checked: control.getAttribute("aria-checked"), glyph: control.querySelector("span[aria-hidden]").textContent,
        subtitle: document.querySelector("#method-key").textContent, styles: ["backgroundColor", "borderRadius", "color", "fontFamily", "fontSize", "gap", "minHeight"].map((k) => [c[k], b[k]]),
        leadersPick: !document.querySelector("#measure-pick").closest(".measure-pick").hidden, doc: document.documentElement.scrollWidth <= innerWidth };
    });
    assert.ok(layout.shown, `${width}px: the Confidence switch shows`);
    assert.ok(!layout.leadersPick, `${width}px: the Leaders row does not`);
    assert.equal(layout.tag, "BUTTON", `${width}px: one measure switch, not a pill group`);
    assert.equal(layout.role, "switch", `${width}px: a native button with switch semantics`);
    assert.equal(layout.className, "vote-flip", `${width}px: shares the Implied/Published control class`);
    assert.equal(layout.label, "Consumer confidence", `${width}px: opens on Consumer confidence`);
    assert.equal(layout.checked, "false", `${width}px: Consumer is the switch's off state`);
    assert.equal(layout.glyph, "⇄", `${width}px: carries the same switch glyph`);
    assert.equal(layout.subtitle, "Households’ and businesses’ optimism about economic conditions and their willingness to spend, invest, and hire", `${width}px: uses the requested Confidence subtitle`);
    assert.ok(layout.styles.every(([confidence, basis]) => confidence === basis), `${width}px: matches the Implied/Published visual style`);
    assert.ok(layout.doc, `${width}px: no document overflow`);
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
    await page.click("#conf-pick");
    assert.deepEqual(await page.$eval("#conf-pick", (e) => [e.querySelector(".vote-label").textContent, e.getAttribute("aria-checked")]), ["Business confidence", "true"], `${width}px: the switch shows Business confidence after activation`);
    const business = await check("business", BUSINESS);
    assert.ok(business.some((r) => r.house === "NAB"), `${width}px: NAB's 0-neutral net balance is listed under Business`);
    await page.select("#cycle", "2022");
    await page.waitForFunction(() => document.querySelector("#cycle").value === "2022" && document.querySelectorAll("#list tr.poll").length > 5);
    await check("business, 2022–25", BUSINESS);
    assert.equal(await page.$eval("#conf-pick .vote-label", (e) => e.textContent), "Business confidence", `${width}px: term changes retain Business confidence`);
    await page.click("#conf-pick");
    assert.deepEqual(await page.$eval("#conf-pick", (e) => [e.querySelector(".vote-label").textContent, e.getAttribute("aria-checked")]), ["Consumer confidence", "false"], `${width}px: a second activation returns to Consumer confidence`);
    await check("consumer, 2022–25", CONSUMER);
    console.log(`PASS: ${width}px — Confidence: vote-flip switch, each row's own neutral point`);
  }
  assert.deepEqual(errors, [], "no page errors");
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
