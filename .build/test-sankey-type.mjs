#!/usr/bin/env node
/* The Sankey's big two-party figures keep the percent glyph independent of
   the last digit, including its background stroke at every viewport. */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const CHROME = process.env.CHROME || (os.platform() === "darwin" ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : "/usr/bin/google-chrome");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  let file = new URL(req.url, "http://localhost").pathname;
  if (file.endsWith("/")) file += "index.html";
  const full = path.join(ROOT, file);
  if (!full.startsWith(ROOT) || !fs.existsSync(full) || !fs.statSync(full).isFile()) { res.writeHead(404); res.end(); return; }
  res.setHeader("Content-Type", MIME[path.extname(full)] || "application/octet-stream");
  fs.createReadStream(full).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox"] });
let checks = 0;
try {
  const page = await browser.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  for (const width of [1280, 390]) {
    await page.setViewport({ width, height: 900 });
    await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: "domcontentloaded" });
    const selector = width >= 900 ? "#flow-svg-lnp" : "#flow-svg";
    await page.waitForFunction((id) => document.querySelectorAll(id + " text.big2").length === 2, {}, selector);
    await page.evaluate(() => document.fonts.ready);
    if (width >= 900) {
      const headings = await page.$$eval(".flow-match h3", (els) => {
        const partyColour = (party) => {
          const probe = document.createElement("span");
          probe.style.color = `var(--${party})`;
          probe.style.display = "none";
          document.body.append(probe);
          const colour = getComputedStyle(probe).color;
          probe.remove();
          return colour;
        };
        return els.map((heading) => ({
          text: heading.textContent,
          parties: [...heading.querySelectorAll("[data-party]")].map((el) => ({
            text: el.textContent, party: el.dataset.party,
            colour: getComputedStyle(el).color, expected: partyColour(el.dataset.party),
          })),
        }));
      });
      assert.deepEqual(headings.map((h) => h.text), ["Labor v Coalition", "Labor v One Nation", "Coalition v One Nation"], "the desktop carries all three Sankey headings");
      checks++;
      assert.deepEqual(headings.map((h) => h.parties.map((p) => [p.text, p.party])), [[["Labor", "alp"], ["Coalition", "lnp"]], [["Labor", "alp"], ["One Nation", "on"]], [["Coalition", "lnp"], ["One Nation", "on"]]], "every party name is separately marked up with its party");
      checks++;
      for (const heading of headings) for (const part of heading.parties) {
        assert.equal(part.colour, part.expected, `${heading.text}: ${part.text} uses its party colour`);
        checks++;
      }
    }
    const figures = await page.$$eval(`${selector} text.big2`, (els) => els.map((text) => {
      /* Exercise the user's overlap case verbatim, without changing the data. */
      const numerical = text.firstChild;
      numerical.data = "47.3";
      const third = text.getExtentOfChar(3), percent = text.getExtentOfChar(4);
      const stroke = parseFloat(getComputedStyle(text).strokeWidth);
      return { text: text.textContent, stroke, gap: percent.x - (third.x + third.width) - stroke,
        thirdRight: third.x + third.width, percentLeft: percent.x };
    }));
    for (const figure of figures) {
      console.log(`${width}px ${figure.text}: ${figure.gap.toFixed(2)}px glyph-and-stroke gap ${JSON.stringify(figure)}`);
      assert.ok(Number.isFinite(figure.gap), `${width}px: glyph extents are measurable`);
      assert.ok(figure.gap >= 1, `${width}px ${figure.text}: the final digit and keep-clear percent stroke do not overlap`);
      checks += 2;
    }
  }
  assert.deepEqual(errors, [], "no page errors while measuring Sankey figures");
  checks++;
  console.log(`PASS: ${checks} Sankey percent-spacing checks`);
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
