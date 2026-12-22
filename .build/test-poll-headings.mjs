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
try {
  for (const width of [1280, 390]) {
    const page = await browser.newPage();
    await page.setViewport({ width, height: 900 });
    for (const facet of ["primary", "twopp", "leaders", "direction", "demographics", "seats"]) {
      await page.goto(`http://127.0.0.1:${server.address().port}/polls/?facet=${facet}`, { waitUntil: "networkidle0" });
      await page.waitForFunction(wanted => document.body.dataset.f === wanted, {}, facet);
      if (["primary", "demographics", "seats"].includes(facet)) await page.$eval("#intervals", el => { if (!el.checked) el.click(); });
      if (facet === "demographics") {
        const centres = await page.$$eval("#list .poll td.value", cells => cells.filter(cell => cell.querySelector(".number")).map(cell => {
          const c = cell.getBoundingClientRect(), n = cell.querySelector(".number").getBoundingClientRect();
          return { align: getComputedStyle(cell).textAlign, offset: Math.abs((c.left + c.right) / 2 - (n.left + n.right) / 2) };
        }));
        assert.ok(centres.length > 0, `${width}px Demographics: figures are present for the centre check`);
        assert.ok(centres.every(c => c.align === "center" && c.offset < 0.75), `${width}px Demographics: every figure box is centred inside its column`);
        const ranges = await page.$$eval("#list .poll td.value em", els => els.filter(el => el.getClientRects().length).map(el => {
          const [lower, upper] = el.textContent.split("–");
          return { lower: Number(lower.replace("−", "-")), upper: Number(upper.replace("+", "").replace("−", "-")), explicitPositive: upper.startsWith("+") };
        }));
        assert.ok(ranges.length > 0, `${width}px Demographics: ranges are present for the sign check`);
        const crossZero = ranges.filter(({ lower, upper }) => lower < 0 && upper > 0);
        assert.ok(crossZero.length > 0, `${width}px Demographics: cross-zero ranges are covered`);
        const signErrors = crossZero.filter(({ explicitPositive }) => !explicitPositive);
        assert.deepEqual(signErrors, [], `${width}px Demographics: cross-zero ranges sign their positive upper bound`);
      }
      const centred = ["primary", "seats", "demographics"].includes(facet);
      const notes = await page.$$eval("#list .poll td.value em, #list .poll td.value .lab, #list .poll td.basis > .readout > em", els =>
        els.filter(el => el.getClientRects().length).map(el => {
          const cell = el.closest("td"), wrapped = el.closest(".readout");
          const figure = [wrapped?.querySelector(".number"), ...cell.querySelectorAll(":scope > .readout > span")].filter(el => el && el.getClientRects().length)[0];
          const centre = element => {
            const range = document.createRange();
            range.selectNodeContents(element);
            const r = range.getBoundingClientRect();
            return (r.left + r.right) / 2;
          };
          return {
            text: el.textContent,
            align: getComputedStyle(el).textAlign,
            grouped: !!wrapped,
            offset: figure ? Math.abs(centre(figure) - centre(el)) : null,
          };
        }));
      assert.ok(notes.length > 0, `${width}px ${facet}: annotations are present for the alignment check`);
      if (centred) {
        const mismatches = notes.filter(note => !note.grouped || note.offset === null || note.offset >= 0.75);
        assert.equal(mismatches.length, 0, `${width}px ${facet}: each annotation shares its figure's centre axis (${JSON.stringify(mismatches.slice(0, 3))})`);
      } else assert.ok(notes.every(note => note.align === (width > 1024 && ["leaders", "direction"].includes(facet) && note.grouped && /^±/.test(note.text) ? "center" : "left")), `${width}px ${facet}: annotations match the compact and desktop-readout layouts`);
    }
    await page.goto(`http://127.0.0.1:${server.address().port}/polls/?facet=issues`, { waitUntil: "networkidle0" });
    assert.equal(await page.$eval("#measure-plain", (e) => e.textContent), "Issue ownership (point lead)");
    assert.equal(await page.$eval("#method-key", (e) => e.textContent.trim()), "Share ranking each party as best on key issues, expressed in terms of the winning party’s lead on its runner-up");
    assert.deepEqual(await page.$eval("#fdek", (el) => ({ hidden: el.hidden, text: el.textContent })), { hidden: true, text: "" }, "the duplicate dek beneath the facet selector is removed");
    assert.ok(!(await page.evaluate(() => document.body.innerText)).includes("The party voters rate best on each issue, and its lead on the runner-up; a lead inside the margin is level."), "the replaced caveat is absent");
    const singleLineCells = async () => {
      if (width > 1024) return;
      const cells = await page.$$eval("tr.poll", rows => [...rows[0].querySelectorAll(":scope > td.other-cell")].map(cell => ({ height: cell.querySelector(".f").getBoundingClientRect().height, fullWidth: Math.abs(cell.getBoundingClientRect().width - rows[0].getBoundingClientRect().width) < 1.5 })));
      assert.equal(cells.length, 6, "each native issue still has one cell, not a mobile battery table");
      for (const cell of cells) {
        assert(cell.fullWidth, "every issue gets its own full-width phone row");
        assert(cell.height < 26, `each issue plus its verdict stays on one phone line (${JSON.stringify(cells)})`);
      }
    };
    const ownershipRows = await page.$$eval("tr.poll", rows => rows.map(row => row.dataset.poll));
    await singleLineCells();
    await page.$eval("#issue-mode", button => button.click());
    await page.waitForFunction(() => document.querySelector("#issue-measure").textContent === "Issue priorities (%)");
    assert.equal(await page.$eval("#method-key", el => el.textContent.trim()), "Share naming each issue as a priority, on the question-and-response basis published by the pollster");
    const priorityRows = await page.$$eval("tr.poll", rows => rows.map(row => row.dataset.poll));
    assert(priorityRows.length > 0 && priorityRows.some(key => !ownershipRows.includes(key)), "issue priorities admits salience-only waves rather than only renaming ownership rows");
    await singleLineCells();
    const secPriorities = await page.$$eval('tr.poll[data-poll="sec-newgate-2026-11-23"]', rows => rows.map(row => row.textContent));
    assert.equal(secPriorities.length, 1, "SEC Newgate's own priority wave reaches the current-term ledger");
    assert.match(secPriorities[0], /Cost of living71/, "SEC's latest unprompted cost-of-living share survives Dawn's issue payload");
    assert(await page.$eval("#measure-plain", el => el.hidden), "the measure heading is the issue-mode toggle itself, not a duplicate plain heading");
    await page.$eval("#issue-mode", button => button.click());
    await page.waitForFunction(() => document.querySelector("#issue-measure").textContent === "Issue ownership (point lead)");
    assert.equal(await page.$eval("#method-key", el => el.textContent.trim()), "Share ranking each party as best on key issues, expressed in terms of the winning party’s lead on its runner-up");
    await page.goto(`http://127.0.0.1:${server.address().port}/polls/?facet=seats`, { waitUntil: "networkidle0" });
    assert.equal(await page.$eval("#measure-plain", (e) => e.textContent), "Seats");
    assert.equal(await page.$eval("#method-key", (e) => e.textContent.trim()), "Pollster-published multilevel regression and post stratification (MRP) models, using polling data and electorate demographics to estimate voting intentions in every seat");
    await page.goto(`http://127.0.0.1:${server.address().port}/polls/?facet=demographics`, { waitUntil: "networkidle0" });
    const gap = await page.$eval(".measure-line", (el) => ({ top: el.getBoundingClientRect().top, margin: getComputedStyle(el).marginTop,
      bottomOfControls: document.querySelector(".ctl").getBoundingClientRect().bottom }));
    assert.equal(gap.margin, width <= 640 ? "15px" : "22px", `${width}px: breathing room added above the measurement heading`);
    assert.ok(gap.top >= gap.bottomOfControls, `${width}px: measurement heading follows filters without overlap`);
    await page.close();
  }
  console.log("PASS: exact Issues subtitle without the old caveat, and increased header separation on desktop and phone");
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
