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
    await page.setViewport({ width, height: 900 });
    await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: "networkidle0" });
    for (const group of ["Retired", "Lower earners (bottom 50%)", ""]) {
      const state = await page.evaluate((value) => {
        const s = document.getElementById("grp-sel");
        s.value = value;
        s.dispatchEvent(new Event("change", { bubbles: true }));
        const selector = s.closest(".pick").getBoundingClientRect();
        const card = document.getElementById("votes").getBoundingClientRect();
        return {
          value: s.value, label: s.selectedOptions[0]?.textContent.trim(),
          count: s.options.length, title: document.querySelector(".now-title-row h2").textContent,
          note: document.getElementById("votes-src").textContent,
          inChartPane: document.getElementById("votes").contains(s),
          selectorWidth: selector.width,
          fits: selector.left >= card.left && selector.right <= card.right + 1,
          overflow: document.documentElement.scrollWidth - innerWidth,
        };
      }, group);
      if (group === "" && state.value === "" && state.note.includes("Lower earners")) throw Error("returning to all voters failed: " + JSON.stringify(state));
      assert.equal(state.count, 34, `${width}px: all subgroup options are present`);
      assert.equal(state.title, "Primaries");
      assert.equal(state.value, group, `${width}px: the model selected the expected subgroup`);
      if (group === "Retired") assert.ok(state.note.toLowerCase().includes("retired"), JSON.stringify(state));
      else if (group === "") assert.ok(!state.note.includes("Retired"), `${width}px: all-voters view restores the national model`);
      assert.ok(state.inChartPane, `${width}px: this is the chart pane's own subgroup selector`);
      assert.ok(state.selectorWidth > 0 && state.fits, `${width}px: ${group || "all voters"} is visible and fits within the chart pane (${JSON.stringify(state)})`);
      assert.ok(state.overflow <= 0, `${width}px: no horizontal document overflow (${state.overflow})`);
      assert.equal(state.label, { Retired: "retirees", "Lower earners (bottom 50%)": "lower-income earners (bottom 50%)", "": "all voters" }[group], `${width}px: selector label updates to ${group || "all voters"}`);
    }
    await page.close();
  }
  console.log("PASS: the independent chart-pane selector retains all subgroup choices, updates its own model and fits its pane on desktop and phones");
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
