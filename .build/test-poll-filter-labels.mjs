import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  let file = new URL(req.url, "http://localhost").pathname;
  if (file.endsWith("/")) file += "index.html";
  const full = path.join(ROOT, file);
  if (!full.startsWith(ROOT + path.sep) || !fs.existsSync(full) || !fs.statSync(full).isFile()) { res.writeHead(404); res.end(); return; }
  res.setHeader("Content-Type", types[path.extname(full)] || "application/octet-stream");
  fs.createReadStream(full).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: "new" });
const pickText = (id) => document.getElementById(id).closest(".pick").querySelector(".fd-text").textContent.trim();
const pickValue = async (page, id) => {
  await page.evaluate((selectId, value) => {
    const select = document.getElementById(selectId);
    select.value = value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  }, id, "country");
};
try {
  for (const width of [360, 1280]) {
    const small = width <= 640;
    const page = await browser.newPage();
    await page.setViewport({ width, height: 900 });
    await page.goto(`http://127.0.0.1:${server.address().port}/polls/`, { waitUntil: "networkidle0" });
    await page.$eval("#tabs button[data-f='demographics']", (e) => e.click());
    const prefix = await page.$eval("#split", (select) => getComputedStyle(select.closest(".pick").querySelector(".pl")).display);
    if (small) assert.equal(prefix, "none", "phones have no outer prefix");
    else assert.notEqual(prefix, "none", "large screens place Split by outside the box");
    assert.equal(await page.evaluate(pickText, "split"), small ? "split by age" : "age");
    await pickValue(page, "split");
    assert.equal(await page.evaluate(pickText, "split"), "split by other", "Offcuts becomes split by other at every width");
    assert.equal(await page.$eval("#offcut-pick", (e) => e.hidden), false, "the second-level filter is offered for other splits");
    assert.equal(await page.evaluate(pickText, "offcut"), "all offcuts", "the placeholder is sentence case");
    const prefixOther = await page.$eval("#offcut-pick .pl", (el) => ({ text: el.textContent, display: getComputedStyle(el).display }));
    assert.equal(prefixOther.text, "Split by other ");
    if (small) assert.equal(prefixOther.display, "none", "the nested filter needs no outer prefix on a phone");
    else assert.notEqual(prefixOther.display, "none", "the nested filter names the action on a large screen");
    await page.evaluate(() => { const s = document.getElementById("split"); s.value = "age"; s.dispatchEvent(new Event("change", { bubbles: true })); });
    await page.setViewport({ width: small ? 1280 : 360, height: 900 });
    const expected = small ? "age" : "split by age";
    await page.waitForFunction((text) => document.getElementById("split").closest(".pick").querySelector(".fd-text").textContent.trim() === text, {}, expected);
    await page.close();
  }
  console.log("PASS: split labels follow the visible-prefix breakpoint, renamed other-split and all-offcuts controls retain their values");
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
