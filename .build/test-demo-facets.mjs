import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { settled } from "./polls-settled.mjs";
import { demographicCharts } from "./dawn/demographics.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const template = fs.readFileSync(path.join(ROOT, ".build/dawn/template-polls.html"), "utf8");
const start = template.indexOf("  demographics:{label:'Demographics'");
const end = template.indexOf("  confidence:{label:'Confidence'");
assert.ok(start >= 0 && end > start, "the Demographics facet definition is findable");
const ctx = vm.createContext({
  archiveRows: () => [], ORDER: ["alp", "lnp", "grn", "onp", "oth"],
  ABBR: { alp: "ALP", lnp: "L/NP", grn: "GRN", onp: "ON", oth: "OTH" },
  CV: { alp: "alp", lnp: "lnp", grn: "grn", onp: "on", oth: "oth" },
  F: "demographics", SPLIT: "age", pairOf: (p) => ({ lab: p.lab, gap: p.gap }),
  esc: (s) => String(s), sg: (v) => (v < 0 ? "−" : v > 0 ? "+" : "") + Math.abs(v),
  pm: () => "", gapMoe: (p, pr, k) => k === "alp" ? 5 : null,
  f1: (v) => Number(v).toFixed(1), readout: (markup) => `<span class="readout">${markup}</span>`,
});
vm.runInContext("FACETS = { demographics: " + template.slice(start + "  demographics:".length, template.lastIndexOf(",", end)) + " };", ctx);
const gap = { alp: -5, lnp: 12, grn: 2, onp: 7, oth: -1 };
const cells = ctx.FACETS.demographics.fig({ lab: "18–34 v 50+", gap });
assert.ok(Array.isArray(cells), "the facet returns complete cells, not a joined string");
assert.equal(cells.length, 6, "five party figures and one basis cell");
assert.equal(cells.filter((c) => c.startsWith("<td")).length, 6, "all six values are full table cells");
assert.ok(cells.every((c) => !c.includes("<td class=\"value other-cell\"><td")), "no nested-cell markup");
assert.deepEqual([...ctx.FACETS.demographics.cols(["alp"])], ["ALP", "Groups"], "the demographic header set follows the selected parties");
const sparseCells = ctx.FACETS.demographics.fig({ lab: "18–34 v 50+", gap }, ["alp"]);
assert.equal(sparseCells.length, 2, "a sparse demographic column list keeps one party figure and its basis");
assert.ok(sparseCells[0].includes("<em>−10.0–0.0</em>") && !sparseCells[0].includes('data-party="L/NP"'), "a sparse demographic renderer respects its party list");
const sparseSeats = ctx.FACETS.seats.fig({ seats: { p: { alp: { est: 83, lo: 70, hi: 94 } } } }, ["alp"]);
assert.equal(sparseSeats.length, 2, "a sparse seat column list keeps one party estimate and its basis");
assert.ok(sparseSeats[0].includes("83<span class=\"fraction\"></span>") && sparseSeats[0].includes("<em>70–94</em>") && !sparseSeats[0].includes('data-party="L/NP"'), "a sparse seat renderer respects its party list");
assert.equal(cells.at(-1), '<td class="basis"><span class="basis-short">18–34 v 50+</span><span class="basis-long">18–34 v 50+, in points</span></td>',
  "the comparison label uses Primary's basis cell");
for (const c of cells.slice(0, 5)) assert.ok(c.includes('<b class="number">'), "every figure uses Primary's bold numeric treatment");
assert.ok(cells[0].includes("<em>−10.0–0.0</em>"), "the demographic interval is a full low–high endpoint range, shown to one decimal and with a proper minus sign");
vm.runInContext(template.match(/function resultCells\(p[^)]*\)\{[\s\S]*?\n\}/)[0], ctx);
assert.ok(!ctx.resultCells({ gap }).includes('<td class="value other-cell"><td'), "the shared cell wrapper never nests cells");
const dataFile = fs.readdirSync(path.join(ROOT, ".build/newtracker/assets")).find((f) => /^9f09dca2-.*\.js$/.test(f));
const w = {};
new Function("window", fs.readFileSync(path.join(ROOT, ".build/newtracker/assets", dataFile), "utf8"))(w);
const charts = demographicCharts(w.AUSPOL.demographics), gender = charts.find((c) => c.id === "gender");
assert.ok(gender, "the dedicated demographics page has a Gender panel");
assert.deepEqual(gender.groups, ["Women", "Men"]);
assert.equal(gender.subject, "women");
assert.equal(gender.baseline, "men");
assert.ok(gender.reference && gender.frames.length > 1, "Gender gets the same interactive line-and-replay view as the others");
assert.equal(gender.of, charts.length, "the rank includes every facet, including Gender");
assert.ok(fs.readFileSync(path.join(ROOT, "demographics/index.html"), "utf8").includes('id="finding-gender"'), "the built page contains Gender's finding");
if (process.env.SKIP_BROWSER_TESTS) {
  console.log("Demographic structure passed; phone geometry skipped by request");
} else {
  const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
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
  try {
    for (const width of [360, 390, 402]) {
      const page = settled(await browser.newPage());
      await page.setViewport({ width, height: 860 });
      await page.goto(`http://127.0.0.1:${server.address().port}/polls/`, { waitUntil: "networkidle0" });
      for (const facet of ["primary", "demographics"]) {
        await page.$eval(`#tabs button[data-f='${facet}']`, (e) => e.click());
        for (const checked of [true, false]) {
          await page.evaluate((on) => {
            const toggle = document.getElementById("intervals");
            toggle.checked = on;
            toggle.dispatchEvent(new Event("change", { bubbles: true }));
          }, checked);
          const state = await page.evaluate(() => {
            const em = document.querySelector("tr.poll td.value em");
            const ems = [...document.querySelectorAll("tr.poll td.value em")];
            return { labelHidden: document.querySelector(".interval-toggle").hidden, classOn: document.body.classList.contains("intervals-on"), emDisplay: em ? getComputedStyle(em).display : null,
              displays: ems.map((e) => getComputedStyle(e).display) };
          });
          assert.equal(state.labelHidden, false, `${width}px: ${facet} exposes the interval toggle`);
          assert.equal(state.classOn, checked, `${width}px: ${facet} checkbox drives the shared interval state`);
          assert.ok(state.displays.length, `${width}px: ${facet} has at least one interval datum`);
          assert.ok(state.displays.every((d) => checked ? d !== "none" : d === "none"), `${width}px: ${facet} intervals ${checked ? "show" : "hide"} with the checkbox`);
        }
        await page.evaluate(() => { const toggle = document.getElementById("intervals"); toggle.checked = true; toggle.dispatchEvent(new Event("change", { bubbles: true })); });
      }
      await page.$eval("#tabs button[data-f='demographics']", (e) => e.click());
      await page.waitForFunction(() => [...document.querySelectorAll("tr.poll td.basis")].some((e) => /in points/.test(e.textContent)));
      const values = await page.$$eval("tr.poll td.value", (cells) => cells.slice(0, 5).map((cell) => {
        const b = cell.querySelector("b.number"), em = cell.querySelector("em");
        return { top: b.getBoundingClientRect().top, emTop: em.getBoundingClientRect().top,
          font: getComputedStyle(b).fontSize, intervalFont: getComputedStyle(em).fontSize,
          intervalDisplay: getComputedStyle(em).display,
          width: cell.getBoundingClientRect().width, intervalWidth: em.getBoundingClientRect().width,
          interval: em.textContent };
      }));
      for (const v of values) {
        assert.equal(v.font, "16px", `${width}px: the gap uses Primary's full 16px font`);
        assert.equal(v.intervalFont, "11.5px", `${width}px: the CI uses Primary's full 11.5px font`);
        assert.equal(v.intervalDisplay, "block", `${width}px: the range sits beneath the gap as in Primary`);
        assert.ok(v.emTop > v.top + 10, `${width}px: Primary's number/interval vertical layout is reproduced`);
        assert.ok(v.intervalWidth <= v.width + 0.5, `${width}px: the endpoint range fits its cell (${v.intervalWidth} > ${v.width})`);
        assert.ok(/−?\d/.test(v.interval) && v.interval.includes("–"), `${width}px: the interval is a full low–high range, not a ± margin: ${v.interval}`);
        assert.ok(!v.interval.includes("±"), `${width}px: no half-width interval remains`);
      }
      const tops = values.map((v) => v.top);
      assert.ok(Math.max(...tops) - Math.min(...tops) < 4, `${width}px: all five party figures share one row, not two or more wrapped rows`);
      const headings = await page.$eval("tr.poll", (row) => [...row.closest("table").querySelectorAll(".headings > th")].filter((el) => el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0).map((el) => el.innerText));
      assert.equal(headings.length, 5, `${width}px: the five party headers share one row, without a redundant Groups row`);
      assert.ok(!headings.some((text) => text.includes("Groups")), `${width}px: the duplicate phone Groups heading is not shown`);
      assert.ok(["ALP", "GRN", "L/NP"].every((label) => headings.some((text) => text.includes(label))), `${width}px: party headers visibly read ALP, GRN and L/NP, not blank cells`);
      const codes = headings.map((text) => text.replace(/\s+/g, " ").trim());
      assert.ok(codes.every((text) => /^(ALP|L\/NP|ON|GRN|IND\/OTH|OTH)$/.test(text)), `${width}px: each party head reads its code once: ${codes.join(" | ")}`);
      const headerStyle = await page.$eval("tr.poll", (row) => {
        const header = row.closest("table").querySelector(".headings");
        return { rowBorder: getComputedStyle(header).borderBottomWidth,
          cellBorders: [...header.querySelectorAll(".measure-head")].filter((el) => el.getBoundingClientRect().width > 0).map((el) => getComputedStyle(el).borderBottomWidth) };
      });
      assert.equal(headerStyle.rowBorder, "1px", `${width}px: one border runs across the entire header row`);
      assert.ok(headerStyle.cellBorders.every((border) => border === "0px"), `${width}px: the header has no per-column underlines`);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}px: no horizontal document overflow`);
      await page.close();
    }
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
}
console.log("PASS: Demographics rows share Primary's full-cell format and Gender joins the standalone facet grid interactively, with single-line small-screen figures");
