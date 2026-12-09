#!/usr/bin/env node
/* A chart's end-tag is a control, not another value under the pointer. */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("No Chrome executable found; set CHROME for this hover regression");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  let file = new URL(req.url, "http://localhost").pathname;
  if (file.endsWith("/")) file += "index.html";
  const full = path.join(ROOT, file);
  if (!full.startsWith(ROOT) || !fs.existsSync(full)) { res.writeHead(404); res.end(); return; }
  res.setHeader("content-type", TYPES[path.extname(full)] || "application/octet-stream");
  fs.createReadStream(full).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const port = server.address().port, errors = [];
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox"] });
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.querySelectorAll("#tpp-svg .pickend").length === 2);
  await page.$eval("#tpp-fig", (el) => el.scrollIntoView({ behavior: "instant", block: "center" }));
  const point = async (x, y) => { await page.mouse.move(x, y, { steps: 2 }); await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))); };
  const plot = await page.$eval("#tpp-svg", (el) => { const r = el.getBoundingClientRect(); return { x: r.x + r.width * 0.45, y: r.y + r.height * 0.5 }; });
  await point(plot.x, plot.y);
  assert.equal(await page.$eval("#tpp-svg .ends", (el) => getComputedStyle(el).opacity), "0.2", "chart-value hover still fades the end labels");
  assert.notEqual(await page.$eval("#tpp-fig .tip", (el) => el.className), "tip idle", "chart-value hover still shows its week readout");
  const tag = await page.$eval("#tpp-svg .pickend", (el) => { const r = el.getBoundingClientRect(); return { x: r.x + Math.min(30, r.width / 2), y: r.y + r.height / 2 }; });
  await point(tag.x, tag.y);
  assert.equal(await page.$eval("#tpp-svg .ends", (el) => getComputedStyle(el).opacity), "1", "hovering an end-tag restores its full opacity");
  assert.equal(await page.$eval("#tpp-svg .scrub", (el) => el.childNodes.length), 0, "hovering an end-tag clears the value guide");
  assert.equal(await page.$eval("#tpp-fig .tip", (el) => el.className), "tip idle", "hovering an end-tag clears the value readout");
  assert.match(await page.$eval("#tpp-fig .tip", (el) => el.textContent), /tap the other tag to switch/, "the switch's own instruction remains visible");
  await point(plot.x, plot.y);
  assert.equal(await page.$eval("#tpp-svg .ends", (el) => getComputedStyle(el).opacity), "0.2", "leaving the tag restores chart-value hovering");
  await page.mouse.click(tag.x, tag.y);
  await page.waitForFunction(() => document.querySelector('#tpp-svg [data-pick="on"]')?.getAttribute("aria-pressed") === "true");
  assert.match(await page.$eval("#tpp-fig .tip", (el) => el.textContent), /Labor v One Nation/, "an end-tag click still switches contests");
  await page.click("#cmp-pub");
  await page.waitForFunction(() => document.querySelectorAll("#tpp-svg .pickend").length === 1 && document.querySelector('#tpp-svg [data-pick="on"]'));
  assert.doesNotMatch(await page.$eval("#tpp-fig .tip", (el) => el.textContent), /tap the other tag/, "published 2PP also hides the inactive tag and its invitation");
  await page.click("#cmp-pub");
  await page.waitForFunction(() => document.querySelectorAll("#tpp-svg .pickend").length === 2);
  await page.click("#cmp-ext");
  await page.waitForFunction(() => document.querySelectorAll("#tpp-svg .pickend").length === 1 && document.querySelector('#tpp-svg [data-pick="on"]'));
  assert.match(await page.$eval("#ext-key", (el) => el.textContent), /Bonham/, "One Nation's outside estimate remains identified");
  assert.ok(await page.$$eval("#tpp-svg .series", (paths) => paths.some((el) => el.style.stroke === "var(--kbsh)")), "One Nation's Bonham line is yellow, not coalition-purple");
  assert.equal(await page.$eval("#ext-key .sw", (el) => el.style.getPropertyValue("--c")), "var(--kbsh)", "its legend swatch shares the yellow");
  assert.doesNotMatch(await page.$eval("#tpp-fig .tip", (el) => el.textContent), /tap the other tag/, "the readout does not direct readers to a hidden switch");
  await page.click("#cmp-ext");
  await page.waitForFunction(() => document.querySelectorAll("#tpp-svg .pickend").length === 2);
  await page.click('#tpp-svg [data-pick="lnp"]');
  await page.waitForFunction(() => document.querySelector('#tpp-svg [data-pick="lnp"]')?.getAttribute("aria-pressed") === "true");
  await page.click("#cmp-ext");
  await page.waitForFunction(() => document.querySelectorAll("#tpp-svg .pickend").length === 1 && document.querySelector('#tpp-svg [data-pick="lnp"]'));
  assert.match(await page.$eval("#ext-key", (el) => el.textContent), /Bonham.*Bowe/, "Coalition mode still names both outside estimates");
  await page.click("#cmp-ext");
  await page.waitForFunction(() => document.querySelectorAll("#tpp-svg .pickend").length === 2);
  await page.click("#cmp-pub");
  await page.waitForFunction(() => document.querySelectorAll("#tpp-svg .pickend").length === 1 && document.querySelector('#tpp-svg [data-pick="lnp"]'));
  await page.click("#cmp-pub");
  await page.waitForFunction(() => document.querySelectorAll("#tpp-svg .pickend").length === 2);
  const tags = await page.$$eval("#tpp-svg .pickend", (els) => els.map((el) => { const r = el.getBoundingClientRect(); return { x: r.x + Math.min(30, r.width / 2), y: r.y + r.height / 2 }; }));
  await point(tags[0].x, tags[0].y);
  await page.evaluate(() => {
    window.__tagFlashes = [];
    document.querySelector("#tpp-svg").addEventListener("pointermove", (e) => {
      if (document.querySelector("#tpp-svg .scrub").childNodes.length) window.__tagFlashes.push({ x: e.clientX, y: e.clientY });
    });
  });
  await page.mouse.move(tags[1].x, tags[1].y, { steps: 16 });
  await page.mouse.move(tags[0].x, tags[0].y, { steps: 16 });
  assert.deepEqual(await page.evaluate(() => window.__tagFlashes), [], "moving directly between contest tags never draws the chart's vertical guide");
  await page.goto(`http://127.0.0.1:${port}/polls/?facet=twopp`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("table.lanes .groups th");
  const titles = await page.$$eval("table.lanes .groups th", (els) => els.map((el) => ({ text: el.textContent, top: getComputedStyle(el).paddingTop, bottom: getComputedStyle(el).borderBottomWidth })));
  assert.ok(titles.length >= 2 && titles.length % 2 === 0, "each month's wide 2PP table has both contest titles");
  assert.deepEqual(titles.slice(0, 2).map((t) => t.text), ["Labor v Coalition", "Labor v One Nation"], "the first pair is the Coalition then One Nation contest");
  assert.ok(titles.every((t) => t.top === "5px" && t.bottom === "0px"), "the titles shift down by the old 3px border and have no rule beneath them");
  const rules = await page.$eval("table.lanes .headings", (row) => [...row.children].slice(3).map((el) => [getComputedStyle(el).borderBottomColor, getComputedStyle(el).borderBottomWidth]));
  assert.deepEqual(rules, Array(3).fill(["rgb(42, 92, 180)", "3px"]).concat(Array(3).fill(["rgb(220, 106, 22)", "3px"])), "Coalition-blue and One-Nation-orange rules now replace the column-header border");
  assert.deepEqual(errors, [], "no page errors");
  console.log("PASS: 2PP hover restores opacity; contests switch; both comparison modes hide the inactive tag; One Nation Bonham is yellow; table contest rules sit beneath the column headers");
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
