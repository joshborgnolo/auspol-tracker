#!/usr/bin/env node
/* The polls table's headings sit as their columns do: centred over centred figures, level with the start of the last
   column's words, and ending where right-set figures end. The figures were centred in December 2026 and the headings
   were left right-aligned, so they read as uneven (owner, 1 Jan 2027). Measured from the text as drawn, not from the
   styles, at laptop, tablet and phone widths. The 2PP rows are test-dawn-poll-2pp-rows.mjs's. */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { settled } from "./polls-settled.mjs";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("No Chrome executable found; set CHROME for the heading check");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname), absolute = path.join(ROOT, pathname.endsWith("/") ? pathname + "index.html" : pathname);
  if (!absolute.startsWith(ROOT) || !fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) { res.writeHead(404); res.end(); return; }
  res.setHeader("Content-Type", MIME[path.extname(absolute)] || "application/octet-stream");
  fs.createReadStream(absolute).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox"] });

/* which edge each column keeps, by view: the rest of a view's figure columns are centred */
const LAST_WORDS = ["primary", "seats", "demographics"], BAR = ["direction", "confidence"];

const measure = (page) => page.evaluate((LAST_WORDS, BAR) => {
  const facet = document.body.dataset.f, range = document.createRange();
  /* the edges of an element's drawn text, leaving out the sort arrow */
  const text = (el) => {
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let left = Infinity, right = -Infinity;
    while (walk.nextNode()) {
      const node = walk.currentNode;
      if (!node.textContent.trim() || node.parentElement.closest(".sort-arr")) continue;
      range.selectNodeContents(node);
      for (const r of range.getClientRects()) if (r.width > 0.5) { left = Math.min(left, r.left); right = Math.max(right, r.right); }
    }
    return right === -Infinity ? null : { left, right, centre: (left + right) / 2 };
  };
  /* tables drawn off screen are kept shut until the reader nears them: open the first few */
  const tables = [...document.querySelectorAll("#list table.ledger")].slice(0, 6);
  for (const table of tables) for (const el of [table, ...table.querySelectorAll(".shut, .far")]) el.classList.remove("shut", "far");
  const out = [];
  for (const table of tables) {
    const heads = [...table.querySelectorAll(".headings > th")], last = heads.length - 1;
    for (const row of [...table.querySelectorAll("tr.poll, tr.ref-row")].slice(0, 12)) heads.forEach((head, i) => {
      if (i < 2 || !head.getClientRects().length) return;   // the pollster's name hangs after its arrow; dates start level
      const cell = row.children[i], h = text(head);
      if (!cell || !h || (i === last && BAR.includes(facet))) return;
      const side = i === 2 || (facet === "leaders" && i === 3) ? "right" : i === last && LAST_WORDS.includes(facet) ? "left" : "centre";
      const readings = side === "centre" ? [cell.querySelector(".number") || cell, ...cell.querySelectorAll(".readout > em")] : [side === "left" && cell.querySelector(".basis-short") || cell];
      /* the longest intervals are a little wider than a phone's column, or one of eight on a small laptop, which carries the figure half that way */
      const pad = getComputedStyle(cell), room = cell.clientWidth - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight);
      const over = Math.max(0, (cell.querySelector(".readout")?.getBoundingClientRect().width || 0) - room) / 2;
      for (const el of readings) {
        const b = text(el);
        if (b) out.push({ head: head.textContent.trim(), under: el.textContent.trim().slice(0, 30), side, off: h[side] - b[side], over: side === "centre" ? over : 0 });
      }
    });
    /* a heading, with its arrow where it is the column sorted, keeps clear of its neighbours */
    const spans = heads.filter((head) => head.getClientRects().length).map((head) => {
      const h = text(head), arrow = head.querySelector(".sort-arr")?.getBoundingClientRect();
      return h && { head: head.textContent.trim(), left: h.left, right: Math.max(h.right, arrow?.width ? arrow.right : 0) };
    }).filter(Boolean);
    spans.slice(1).forEach((s, i) => { if (s.left < spans[i].right + 1) out.push({ clash: `${spans[i].head} runs into ${s.head}`, by: spans[i].right - s.left }); });
  }
  return out;
}, LAST_WORDS, BAR);

const seen = new Set();
async function check(page, where) {
  const found = await measure(page), readings = found.filter((r) => r.side);
  assert.ok(readings.length > 10, `${where}: headings and figures are drawn to measure (${readings.length})`);
  const wrong = readings.filter((r) => Math.abs(r.off) > 1 + r.over);
  assert.ok(readings.every((r) => r.over < 4), `${where}: no figure runs more than a few pixels over its column`);
  assert.equal(wrong.length, 0, `${where}: ${wrong.length} of ${readings.length} headings miss their figures: ${JSON.stringify(wrong.slice(0, 4))}`);
  assert.deepEqual(found.filter((r) => r.clash), [], `${where}: headings keep clear of each other`);
  for (const r of readings) seen.add(r.side);
}

try {
  const base = `http://127.0.0.1:${server.address().port}/polls/`;
  for (const width of [1440, 1200, 1040, 820, 390]) {
    const page = settled(await browser.newPage());
    await page.setViewport({ width, height: 900 });
    /* below 1,025px Leaders names each figure in its row and has no heading row */
    for (const facet of ["primary", "seats", "demographics", "direction", "confidence", ...(width > 1024 ? ["leaders"] : [])]) {
      await page.goto(`${base}?facet=${facet}`, { waitUntil: "domcontentloaded" });
      await page.waitForFunction((f) => document.body.dataset.f === f && document.querySelectorAll("#list tr.poll").length > 5, {}, facet);
      await page.evaluate(() => document.fonts.ready.then(() => null));
      const terms = [["this term", null], ["2022-25", "2022"], ...(facet === "primary" ? [["1998-2001", "1998"], ["all terms", "all"]] : [])];
      for (const [term, value] of terms) {
        if (value) {
          await page.select("#cycle", value);
          await page.waitForFunction(() => document.querySelectorAll("#list tr.poll").length > 5 && !document.querySelector("#list").textContent.includes("Loading "));
        }
        for (const on of ["primary", "seats", "demographics"].includes(facet) ? [true, false] : [null]) {
          if (on !== null) await page.$eval("#intervals", (el, on) => { if (el.checked !== on) el.click(); }, on);
          await check(page, `${width}px ${facet}, ${term}${on === null ? "" : on ? ", intervals on" : ", intervals off"}`);
        }
      }
      /* sorted by a column, its heading takes an arrow and stays where it was */
      const sorted = await page.$$eval("#list table:not(.ref-ledger) .headings .measure-head button", (all) => { const b = all.filter((b) => b.getClientRects().length).at(1); if (b) b.click(); return !!b; });
      assert.ok(sorted, `${width}px ${facet}: a figure column can be sorted`);
      await page.waitForSelector('#list .measure-head[aria-sort="descending"]');
      await check(page, `${width}px ${facet}, sorted`);
    }
    await page.close();
    console.log(`PASS: ${width}px — every heading sits over its figures`);
  }
  assert.deepEqual([...seen].sort(), ["centre", "left", "right"], "centred, left-set and right-set columns were all measured");
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
