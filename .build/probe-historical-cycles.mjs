import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { execFileSync } from "node:child_process";
import puppeteer from "puppeteer-core";

const ROOT = process.env.BASE || process.cwd();
const D = JSON.parse(fs.readFileSync(path.join(ROOT, "data/polls.json"), "utf8"));
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "data/historical-poll-waves.json"), "utf8"));
const CS = JSON.parse(fs.readFileSync(path.join(ROOT, ".build/newtracker/assets/cycle-source.json"), "utf8"));
const sourceDest = ["1969", ...manifest.canonicalYears.slice(0, -1)].map(String);
const termOf = (year) => sourceDest[manifest.canonicalYears.indexOf(Number(year))];
const fields = ["alp", "lnp", "grn", "onp", "dem", "dlp", "oth", "tpp_alp", "tpp_lnp"];

for (const { poll, evidence } of manifest.waves) {
  const bucket = Number(poll.sourceId.split(":")[1]);
  const rows = CS[termOf(bucket)]?.polls;
  assert(rows, `${bucket}: cycle source missing`);
  const row = rows.find((p) => p.date === poll.date && p.firm === poll.firm);
  assert(row, `${bucket}: ${poll.date}|${poll.firm} absent from built cycle source`);
  for (const key of fields) assert.equal(row[key] ?? null, poll[key] ?? null, `${poll.sourceId}: ${key}`);
  assert.equal(row.dateApprox, poll.dateApprox, `${poll.sourceId}: month-only precision`);
  assert.equal(row.raw?.und ?? null, poll.raw?.und ?? null, `${poll.sourceId}: raw undecided`);
  if (poll.dateApprox) assert(poll.tppEra, `${poll.sourceId}: approximate month may not acquire an exact fieldwork date`);
  assert(poll.date < D.cyclePolls[bucket].find((p) => p.firm === "Election").date, `${poll.sourceId}: response wave outside its non-response term`);
  assert(rows.length === D.cyclePolls[bucket].length, `${bucket}: built and canonical cycle lengths disagree`);
  const id = evidence.primary;
  assert(manifest.sources.some(s => s.id === id), `${poll.sourceId}: primary evidence missing`);
  console.log(`  ${poll.sourceId}: rendered data and precision checks pass`);
}
const upstream = JSON.parse(execFileSync("git", ["show", "origin/main:data/polls.json"], { cwd: ROOT, encoding: "utf8", maxBuffer: 100 * 1024 * 1024 }));
for (const year of manifest.canonicalYears) for (const original of upstream.cyclePolls[year])
  assert(D.cyclePolls[year].some(p => JSON.stringify(p) === JSON.stringify(original)), `legacy row mutated: ${year}|${original.date}|${original.firm}`);
console.log(`All ${manifest.waves.length} restored waves match their built rows; upstream rows are unchanged.`);

const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".xml": "application/xml" };
const server = http.createServer((req, res) => {
  try {
    let name = decodeURIComponent(new URL(req.url, "http://localhost").pathname).replace(/^\/+/, "") || "index.html";
    if (name.endsWith("/")) name += "index.html";
    const file = path.resolve(ROOT, name);
    assert(file.startsWith(ROOT + path.sep));
    const bytes = fs.readFileSync(file);
    res.writeHead(200, { "content-type": MIME[path.extname(file)] || "application/octet-stream" });
    res.end(bytes);
  } catch { res.writeHead(404); res.end("not found"); }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: "new" });
const affected = [...new Set(manifest.waves.map(w => Number(w.poll.sourceId.split(":")[1])))];
try {
  for (const design of ["new", "old"]) for (const width of [1280, 390]) {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(String(e)));
    page.on("console", m => {
      if (m.type() === "error") errors.push(m.text());
    });
    await page.setViewport({ width, height: 900 });
    await page.goto(`${origin}/cycles/${design === "old" ? "?design=old" : ""}`, { waitUntil: "networkidle0", timeout: 60000 });
    if (await page.evaluate(() => document.body.classList.contains("ss-view"))) {
      await page.evaluate(() => document.querySelector(".ss-back").click());
      await page.waitForFunction(() => !document.body.classList.contains("ss-view"));
    }
    try {
      await page.waitForFunction(() => document.body.innerText.includes("Past cycles") && document.querySelectorAll("svg").length > 3, { timeout: 15000 });
    } catch (error) {
      console.error("Browser wait diagnostics", design, errors, await page.evaluate(() => ({
        tab: document.body.dataset.tab,
        classes: document.body.className,
        text: document.body.innerText.slice(0, 2000),
        chartCount: document.querySelectorAll("svg").length,
        cycleControls: document.querySelectorAll(".rd-cc-main").length,
      })));
      throw error;
    }
    const state = await page.evaluate((years) => ({
      body: document.body.innerText,
      missing: years.filter(y => !document.body.innerText.includes(String(y))),
      width: document.documentElement.scrollWidth,
      viewport: innerWidth,
      failed: document.body.innerText.includes("This view hit an error") || document.body.innerText.includes("The individual polls behind the past terms didn’t load"),
    }), affected);
    assert.deepEqual(state.missing, [], `${design}/${width}: missing affected years`);
    assert(!state.failed, `${design}/${width}: cycle data failed`);
    assert.equal(errors.length, 0, `${design}/${width}: ${errors.slice(0, 2).join(" | ")}`);
    assert(state.width <= state.viewport, `${design}/${width}: document overflow ${state.width} > ${state.viewport}`);
    if (design === "new") {
      await page.evaluate(() => {
        const opener = [...document.querySelectorAll("button")].find(b => b.querySelector(".rd-cc-main") === null && /Draw a(?: past)? term/.test(b.textContent));
        if (!opener) throw new Error("native term picker is missing");
        opener.click();
      });
      await page.waitForSelector("button.rd-cc-main", { visible: true, timeout: 10000 });
    }
    if (design === "new") for (const year of affected) {
      const selected = await page.evaluate((year) => {
        const buttons = [...document.querySelectorAll("button.rd-cc-main")].filter(b => !b.closest(".rd-xf-was"));
        const button = buttons.find(b => b.querySelector("b")?.textContent === String(year));
        if (!button) {
          console.log("cycle-control-debug", JSON.stringify({ year, classes: document.body.className, count: buttons.length,
            visible: buttons.slice(0, 5).map(b => ({ text: b.textContent.trim(), box: b.getBoundingClientRect().toJSON(), path: [...b.parentElement.classList]})),
            text: document.body.innerText.slice(0, 650),
            toggles: [...document.querySelectorAll("button.fresh-toggle")].map(b => b.textContent),
          }));
          return false;
        }
        button.click();
        return true;
      }, year);
      assert(selected, `${design}/${width}: no live cycle control for ${year}`);
      await page.waitForFunction((year) => [...document.querySelectorAll("button.rd-cc-main")]
        .some(b => !b.closest(".rd-xf-was") && b.querySelector("b")?.textContent === String(year) && b.getAttribute("aria-pressed") === "true")
        && !document.querySelector(".rd-xf-was"), { timeout: 10000 }, year);
    } else {
      const labels = await page.evaluate(() => [...document.querySelectorAll("button")].filter(b => /^\d{4}\b/.test(b.textContent.trim())).slice(0, 3).map(b => b.textContent.trim()));
      console.log(`  old-design cycle controls visible: ${labels.join(" | ")}`);
    }
    console.log(`${design}/${width}: cycle page rendered, ${affected.length} affected terms present, no errors or document overflow`);
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
console.log("Historical cycle rendered-data and both-design browser checks passed.");
