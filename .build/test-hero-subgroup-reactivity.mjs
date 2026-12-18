import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const puppeteer = require("puppeteer-core");
const mime = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  let file = new URL(req.url, "http://localhost").pathname;
  if (file.endsWith("/")) file += "index.html";
  const full = path.join(ROOT, file);
  if (!full.startsWith(ROOT + path.sep) || !fs.existsSync(full) || !fs.statSync(full).isFile()) { res.writeHead(404); res.end(); return; }
  res.setHeader("Content-Type", mime[path.extname(full)] || "application/octet-stream");
  fs.createReadStream(full).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: "new" });
try {
  for (const width of [1280, 390, 320]) {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.setViewport({ width, height: 900 });
    await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: "networkidle0" });
    await page.waitForSelector(".now-title-row .fd-trigger", { timeout: 15000 });
    const read = () => page.evaluate(() => {
      const out = {};
      for (const k of ["lnp", "onp", "grn", "alp", "oth"]) out[k] = document.querySelector(`#pv [data-k="${k}"] .pval .rv`)._t.textContent;
      return { hero: out, note: document.getElementById("votes-src").textContent,
        lines: [...document.querySelectorAll("#votes-svg path")].filter((p) => !p.getAttribute("stroke-width") || !["2", "1"].includes(p.getAttribute("stroke-width"))).map((p) => p.getAttribute("d")).join(" "),
        trigger: document.querySelector(".now-title-row .fd-trigger .fd-text").textContent.trim() };
    });
    const choose = (value) => page.evaluate((value) => {
      const trigger = document.querySelector(".now-title-row .fd-trigger");
      if (trigger.getAttribute("aria-expanded") !== "true") trigger.click();
      const option = [...document.querySelectorAll("#hero-grp-sel-pop .fd-opt")].find((el) => el.dataset.value === value);
      if (!option) throw new Error("No option " + value);
      option.click();
    }, value);

    const before = await read();
    assert.equal(before.trigger, "all voters");
    await choose("Retired");
    await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 900)));
    const retired = await read();
    assert.equal(retired.trigger, "retirees");
    assert.notDeepEqual(retired.hero, before.hero, `${width}px: hero party estimates follow the subgroup, not the all-voters series`);
    assert.equal(retired.lines, before.lines, `${width}px: the hero selector leaves the chart pane's separate series alone`);
    assert.equal(retired.note, before.note, `${width}px: the hero choice does not change the chart pane's caption`);
    const style = await page.$eval(".now-title-row .fd-trigger", (el) => { const s = getComputedStyle(el); return { border: s.borderTopWidth, background: s.backgroundColor, text: s.textDecorationLine, color: s.color, hasArrow: !!el.querySelector(".fd-chev") }; });
    assert.equal(style.border, "0px", `${width}px: quiet control has no pill border`);
    assert.equal(style.background, "rgba(0, 0, 0, 0)", `${width}px: quiet control has no pill background`);
    assert.equal(style.text, "none", `${width}px: trigger is not underlined`);
    assert.ok(style.hasArrow, `${width}px: the shared dropdown arrow is shown`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}px: no horizontal document overflow`);

    await choose("");
    await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 900)));
    const reset = await read();
    assert.equal(reset.trigger, "all voters", `${width}px: reset restores the all-voters label`);
    assert.deepEqual(reset.hero, before.hero, `${width}px: reset restores the actual nationwide hero figures`);
    assert.ok(!reset.note.toLowerCase().includes("retirees"), `${width}px: reset drops the group-specific caption`);
    assert.deepEqual(errors, [], `${width}px: no script errors during selection`);
    await page.close();
  }
  console.log("PASS: hero estimates and chart lines change with the chosen subgroup, restore on all voters, with the quiet shared dropdown trigger");
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
