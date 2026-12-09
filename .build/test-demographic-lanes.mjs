#!/usr/bin/env node
/* The lane order is a visual contract, not merely the order of data keys. */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("No Chrome executable found; set CHROME for the demographic-lane regression");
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
  for (const width of [1280, 390]) {
    await page.setViewport({ width, height: 900 });
    await page.goto(`http://127.0.0.1:${port}/demographics/`, { waitUntil: "domcontentloaded" });
    await page.$eval("#generation .gl", (el) => el.scrollIntoView({ behavior: "instant", block: "center" }));
    await page.waitForFunction(() => document.querySelectorAll('#generation .gl polyline[stroke-width="2.25"]').length === 5);
    const lanes = await page.$$eval('#generation .gl polyline[stroke-width="2.25"]', (lines) => ["--grn", "--alp", "--oth", "--lnp", "--on"].map((token) => {
      const line = lines.find((el) => el.getAttribute("stroke") === `var(${token})`);
      return line && { key: token, x: Number(line.getAttribute("points").split(" ")[0].split(",")[0]) };
    }));
    assert.ok(lanes.every(Boolean), `${width}px: every lane, including Others, draws a line`);
    assert.ok(lanes.every((lane, i) => !i || lane.x > lanes[i - 1].x), `${width}px: Greens → Labor → Others → Coalition → One Nation occupy increasing x lanes`);
    const lineLabels = await page.$$eval("#generation .gl-end", (els) => els.map((el) => el.querySelector(".nm")?.textContent || el.textContent));
    assert.deepEqual(lineLabels.toSorted(), width < 520 ? ["ALP", "GRN", "L/NP", "ON", "OTH"] : ["Coalition", "Greens", "Labor", "One Nation", "Others"], `${width}px: every lane has its own party label in the Votes chart's form`);
    const stateNames = await page.$$eval("#state-territory .st-name", (els) => els.map((el) => el.textContent));
    assert.deepEqual(stateNames, ["Greens", "Labor", "Others", "Coalition", "One Nation"], `${width}px: state panels keep the order`);
    const educationNames = await page.$$eval("#education .dp-name", (els) => els.map((el) => el.textContent));
    assert.deepEqual(educationNames, ["Greens", "Labor", "Others", "Coalition", "One Nation"], `${width}px: education panels keep the order`);
    const labelsFit = await page.$$eval("#generation .gl-end", (els) => els.every((el) => el.getBoundingClientRect().right <= innerWidth + 1));
    assert.ok(labelsFit, `${width}px: all five line-ending labels fit within the viewport`);
    const labelStyles = (selector) => page.$$eval(selector, (els) => els.map((el) => {
      const s = getComputedStyle(el);
      return Object.fromEntries(["fill", "fontFamily", "fontSize", "fontStyle", "fontWeight", "letterSpacing", "paintOrder", "stroke", "strokeWidth"].map((k) => [k, s[k]]));
    }).toSorted((a, b) => `${a.fill}|${a.fontSize}`.localeCompare(`${b.fill}|${b.fontSize}`)));
    const democratic = width < 520 ? ".gl-end.ab" : ".gl-end .nm, #generation .gl-end .vl";
    const actual = await labelStyles(`#generation ${democratic}`);
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#votes-svg .ends");
    const expected = await labelStyles(width < 520 ? "#votes-svg .ends .ab" : "#votes-svg .ends .nm, #votes-svg .ends .vl");
    assert.deepEqual(actual, expected, `${width}px: demographic end labels match the Votes chart's computed label styling`);
  }
  assert.deepEqual(errors, [], "no page errors");
  console.log("PASS: demographic lanes — desktop and phone draw Greens, Labor, Others, Coalition, One Nation with intervals, fitting labels and Votes-style end tags");
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
