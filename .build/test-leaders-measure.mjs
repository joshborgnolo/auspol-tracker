#!/usr/bin/env node
/* Polls page, Leaders: the one-choice Measure control (owner, 20 Dec 2026). All is the default; picking
   Preferred PM, Approval or Favourability keeps only polls that asked it of the PM or the opposition
   leader, together with the pollster filter and the search. One line at phone widths, Leaders only. */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { settled } from "./polls-settled.mjs";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("No Chrome executable found; set CHROME for the leaders measure regression");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname), absolute = path.join(ROOT, pathname.endsWith("/") ? pathname + "index.html" : pathname);
  if (!absolute.startsWith(ROOT) || !fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) { res.writeHead(404); res.end(); return; }
  res.setHeader("Content-Type", MIME[path.extname(absolute)] || "application/octet-stream");
  fs.createReadStream(absolute).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox"] });
try {
  const page = settled(await browser.newPage()), errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  const rowCount = () => page.$$eval("#list tr.poll", (els) => els.length);
  const pick = async (m) => { await page.click(`#measure-pick button[data-m="${m}"]`); return rowCount(); };
  /* each visible row's figures by label, read from the phone grid's cell labels */
  const figures = () => page.$$eval("#list tr.poll", (rows) => rows.map((row) => Object.fromEntries([...row.querySelectorAll(":scope > td.other-cell")].map((td) => {
    const lab = td.querySelector(".f > i")?.textContent.trim() || "", fig = [...td.querySelectorAll(".f > b")].map((b) => b.textContent.trim()).join(" ");
    return [lab || "slot", fig];
  }))));
  for (const width of [390, 320]) {
    await page.setViewport({ width, height: 714 });
    await page.goto(`http://127.0.0.1:${server.address().port}/polls/?facet=primary`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.querySelectorAll("#list tr.poll").length > 10);
    assert.ok(await page.$eval(".measure-pick", (el) => el.hidden || getComputedStyle(el).display === "none"), `${width}px: no Measure control outside Leaders`);
    await page.$eval('#tabs button[data-f="leaders"]', (b) => b.click());
    await page.waitForFunction(() => document.body.dataset.f === "leaders" && document.querySelectorAll("#list tr.poll").length > 10);
    const layout = await page.evaluate(() => {
      const box = document.querySelector(".measure-pick"), chips = document.querySelector("#measure-pick"), bs = [...chips.querySelectorAll("button")];
      return { shown: !box.hidden && getComputedStyle(box).display !== "none", tops: bs.map((b) => Math.round(b.getBoundingClientRect().top)),
        checked: bs.filter((b) => b.getAttribute("aria-checked") === "true").map((b) => b.dataset.m), fits: chips.scrollWidth <= chips.clientWidth + 1,
        doc: document.documentElement.scrollWidth <= innerWidth };
    });
    assert.ok(layout.shown, `${width}px: the Measure control shows in Leaders`);
    assert.deepEqual(layout.checked, ["all"], `${width}px: All is the default`);
    assert.ok(layout.tops.every((t) => t === layout.tops[0]), `${width}px: the four choices sit on one line`);
    assert.ok(layout.doc, `${width}px: no document overflow`);
    if (width === 390) assert.ok(layout.fits, "390px: all four choices fit without scrolling");
    const all = await rowCount();

    const ppm = await pick("ppm");
    assert.ok(ppm > 0 && ppm < all, `${width}px: Preferred PM keeps some polls (${ppm} of ${all})`);
    assert.ok((await figures()).every((r) => /\d/.test(r["preferred PM"] || "") || /\d/.test(r.slot || "")), `${width}px: every kept poll has a preferred-PM figure`);
    assert.match(await page.$eval("#count", (el) => el.textContent), new RegExp(`^${ppm} of ${all} polls`), `${width}px: the count says what the measure kept`);

    const approval = await pick("approval");
    assert.ok(approval > 0 && approval < all, `${width}px: Approval keeps some polls (${approval} of ${all})`);
    assert.ok((await figures()).every((r) => Object.entries(r).some(([k, v]) => /^(?!Hanson)\S+ appr\.$/.test(k) && /\d/.test(v))), `${width}px: every kept poll has a PM or opposition approval figure`);

    const fav = await pick("fav");
    assert.ok(fav > 0 && fav < all, `${width}px: Favourability keeps some polls (${fav} of ${all})`);
    assert.ok((await figures()).every((r) => Object.entries(r).some(([k, v]) => /^(?!Hanson)\S+ fav\.$/.test(k) && /\d/.test(v))), `${width}px: every kept poll has a PM or opposition favourability figure`);

    /* with the search: Approval and "Essential" keep Essential's approval polls only (YouGov would also find
       Newspoll, which YouGov runs) */
    await page.click('#measure-pick button[data-m="approval"]');
    await page.type("#q", "Essential");
    await page.waitForFunction(() => [...document.querySelectorAll("#list tr.poll")].every((r) => r.dataset.poll.startsWith("essential-")));
    assert.ok((await rowCount()) > 0, `${width}px: the search and the measure combine`);
    await page.$eval("#q", (el) => { el.value = ""; el.dispatchEvent(new Event("input", { bubbles: true })); });
    await page.waitForFunction((n) => document.querySelectorAll("#list tr.poll").length === n, {}, approval);

    /* the measure belongs to Leaders: another facet is unfiltered, and Leaders keeps the choice on return */
    await page.$eval('#tabs button[data-f="direction"]', (b) => b.click());
    await page.waitForFunction(() => document.body.dataset.f === "direction");
    assert.doesNotMatch(await page.$eval("#count", (el) => el.textContent), / of /, `${width}px: Direction is not filtered by the Leaders measure`);
    await page.$eval('#tabs button[data-f="leaders"]', (b) => b.click());
    await page.waitForFunction((n) => document.body.dataset.f === "leaders" && document.querySelectorAll("#list tr.poll").length === n, {}, approval);
    assert.equal(await pick("all"), all, `${width}px: All restores every poll`);
    console.log(`PASS: ${width}px — Measure: all ${all}, preferred PM ${ppm}, approval ${approval}, favourability ${fav}`);
  }
  assert.deepEqual(errors, [], "no page errors");
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
