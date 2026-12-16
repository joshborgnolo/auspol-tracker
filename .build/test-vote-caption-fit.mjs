import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

/* The fitted caption is conditional on its real layout, not character count:
   fitting notes are verbatim; only an overrun becomes a readable summary. */
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const puppeteer = require("puppeteer-core");
const mime = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  if (p.endsWith("/")) p += "index.html";
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); res.end(); return; }
  res.setHeader("Content-Type", mime[path.extname(f)] || "application/octet-stream");
  fs.createReadStream(f).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: "new" });
let checked = 0;
try {
  for (const width of [320, 360, 390, 640, 1280]) {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.setViewport({ width, height: 900 });
    await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#grp-sel option[value]", { timeout: 15000 });
    await page.evaluate(() => document.fonts.ready.then(() => true));
    const options = await page.$$eval("#grp-sel option", (els) => els.map((el) => el.value));
    assert.ok(options.length > 25, "the full group menu is populated");
    for (const value of options) {
      await page.evaluate((v) => {
        const select = document.getElementById("grp-sel");
        select.value = v;
        select.dispatchEvent(new Event("change", { bubbles: true }));
      }, value);
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const out = await page.evaluate(() => {
        const el = document.getElementById("votes-src");
        const line = parseFloat(getComputedStyle(el).lineHeight);
        return { label: document.getElementById("grp-sel").value || "all voters", lines: Math.ceil(el.getBoundingClientRect().height / line - 0.02), text: el.textContent, title: el.title, fullText: el.dataset.fullNote, condensed: !!el.dataset.condensed };
      });
      assert.ok(out.lines >= 1 && out.lines <= 3, `${width}px ${out.label}: ${out.lines} lines — ${out.text}`);
      if (!out.condensed) assert.equal(out.text, out.fullText, `${width}px ${out.label}: a fitting caption stays verbatim`);
      if (out.condensed) {
        assert.equal(out.title, out.fullText, `${width}px ${out.label}: the full source is retained on hover`);
        assert.ok(out.text.length < out.fullText.length, `${width}px ${out.label}: shortened wording is a genuine summary`);
      }
      if (out.label === "Lower earners (bottom 50%)" || out.label === "Higher earners (top 15%)") {
        assert.ok(out.fullText.includes("share of adults, set by its definition"), `${out.label}: its population-share definition is not lost`);
      }
      checked++;
    }
    assert.deepEqual(errors, [], `${width}px: no caption runtime errors`);
    await page.close();
  }
  console.log(`PASS: all ${checked} group/width captions fit within three lines, keeping full notes where they fit and full source text accessible on hover otherwise`);
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
