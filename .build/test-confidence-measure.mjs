#!/usr/bin/env node
/* Polls page, Confidence: the measure heading switches Consumer · Business, matching the
   voting-intention heading; each measure carries its own definition and each row its own neutral point. */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { settled } from "./polls-settled.mjs";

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
const SUBTITLE = {
  consumer: "Households’ assessments of their current and expected financial circumstances and broader economic conditions, and their consequent willingness to spend",
  business: "Businesses’ assessments of their current and expected economic and trading conditions, particularly sales, profitability, and employment, and their consequent willingness to invest, hire, and expand",
};
try {
  const page = settled(await browser.newPage()), errors = [];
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
      const control = document.querySelector("#conf-pick"), vote = document.querySelector("#vote-mode"), c = getComputedStyle(control), v = getComputedStyle(vote);
      return { shown: control.getClientRects().length > 0, tag: control.tagName, role: control.getAttribute("role"), className: control.className,
        label: control.querySelector(".vote-label").textContent, title: control.title, glyph: control.querySelector("span[aria-hidden]").textContent,
        heading: control.parentElement.tagName, inMeasureLine: Boolean(control.closest(".measure-line")), inFilters: Boolean(control.closest(".ctl")),
        subtitle: document.querySelector("#method-key").textContent, styles: ["backgroundColor", "borderRadius", "color", "fontFamily", "fontSize", "gap", "minHeight"].map((k) => [c[k], v[k]]),
        leadersPick: !document.querySelector("#measure-pick").closest(".measure-pick").hidden, doc: document.documentElement.scrollWidth <= innerWidth };
    });
    assert.ok(layout.shown, `${width}px: the Confidence switch shows`);
    assert.ok(!layout.leadersPick, `${width}px: the Leaders row does not`);
    assert.equal(layout.tag, "BUTTON", `${width}px: one measure switch, not a pill group`);
    assert.equal(layout.role, null, `${width}px: uses the voting-mode button semantics`);
    assert.equal(layout.className, "vote-flip", `${width}px: shares the voting-mode control class`);
    assert.equal(layout.label, "Consumer confidence (index)", `${width}px: opens on Consumer confidence`);
    assert.equal(layout.title, "Switch to business confidence", `${width}px: names where activation goes`);
    assert.equal(layout.glyph, "⇄", `${width}px: carries the same switch glyph`);
    assert.equal(layout.heading, "H2", `${width}px: sits in the measure heading`);
    assert.ok(layout.inMeasureLine && !layout.inFilters, `${width}px: replaces the filter-row switch`);
    assert.equal(layout.subtitle, SUBTITLE.consumer, `${width}px: uses the Consumer confidence subtitle`);
    assert.ok(layout.styles.every(([confidence, vote]) => confidence === vote), `${width}px: matches the voting-mode visual style`);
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
    const westpacDecember = await page.evaluate(() => {
      const row = [...document.querySelectorAll("#list tr.poll")].find((r) => r.dataset.poll.includes("2026-12-15") && r.querySelector(".expand").textContent.trim() === "Westpac–MI");
      return row?.textContent.replace(/\s+/g, " ").trim();
    });
    assert.ok(westpacDecember && ["7–11 Dec", "1,200", "83.5", "5.3"].every((s) => westpacDecember.includes(s)), `${width}px: Westpac’s December release renders with its fieldwork, sample and figures`);
    const ledger = await page.evaluate(() => {
      const row = [...document.querySelectorAll("#list tr.poll")].find((r) => r.dataset.poll.includes("2026-12-08") && r.querySelector(".expand").textContent.trim() === "ANZ–Roy Morgan");
      if (!row) return null;
      const button = row.querySelector(".expand");
      button.click();
      const detail = document.getElementById(button.getAttribute("aria-controls"));
      return { expanded: button.getAttribute("aria-expanded"), paragraphs: [...detail.querySelectorAll("p")].map((p) => p.textContent.replace(/\s+/g, " ").trim()) };
    });
    assert.ok(ledger && ledger.expanded === "true", `${width}px: the 8 Dec 2026 ANZ–Roy Morgan release opens`);
    assert.equal(ledger.paragraphs.find((p) => p.startsWith("Conducted on")), "Conducted on 30 Nov–6 Dec from a sample of 1,019 (eff. undisclosed), published by ANZ–Roy Morgan on Tue 8 Dec.", `${width}px: the ledger's one conduct sentence carries the known window`);
    assert.ok(!ledger.paragraphs.some((p) => /^Fieldwork(?::| start:| end:)/.test(p) || p.includes("start not stated")), `${width}px: no redundant or contradictory fieldwork sentence follows it`);
    await page.click("#conf-pick");
    assert.equal(await page.$eval("#conf-pick .vote-label", (e) => e.textContent), "Business confidence (index)", `${width}px: the switch shows Business confidence after activation`);
    assert.equal(await page.$eval("#conf-pick", (e) => e.title), "Switch to consumer confidence", `${width}px: the next activation returns to Consumer confidence`);
    assert.equal(await page.$eval("#method-key", (e) => e.textContent), SUBTITLE.business, `${width}px: uses the Business confidence subtitle`);
    const business = await check("business", BUSINESS);
    assert.ok(business.some((r) => r.house === "NAB"), `${width}px: NAB's 0-neutral net balance is listed under Business`);
    await page.select("#cycle", "2022");
    await page.waitForFunction(() => document.querySelector("#cycle").value === "2022" && document.querySelectorAll("#list tr.poll").length > 5);
    await check("business, 2022–25", BUSINESS);
    assert.equal(await page.$eval("#conf-pick .vote-label", (e) => e.textContent), "Business confidence (index)", `${width}px: term changes retain Business confidence`);
    assert.equal(await page.$eval("#method-key", (e) => e.textContent), SUBTITLE.business, `${width}px: term changes retain the Business confidence subtitle`);
    await page.click("#conf-pick");
    assert.equal(await page.$eval("#conf-pick .vote-label", (e) => e.textContent), "Consumer confidence (index)", `${width}px: a second activation returns to Consumer confidence`);
    assert.equal(await page.$eval("#method-key", (e) => e.textContent), SUBTITLE.consumer, `${width}px: the Consumer confidence subtitle returns too`);
    await check("consumer, 2022–25", CONSUMER);
    console.log(`PASS: ${width}px — Confidence: voting-mode heading and active-measure subtitle`);
  }
  assert.deepEqual(errors, [], "no page errors");
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
