#!/usr/bin/env node
/* The polls table tags each past election's final poll, as the Polls vs results page counts them (accuracy.mjs), beside
   its fieldwork dates, or after the name on a phone, and nowhere else; and on big screens the undecided column takes its
   room from the party columns, so its notes keep to two lines (owner, 30 Dec 2026). */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { settled } from "./polls-settled.mjs";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("No Chrome executable found; set CHROME for the final-poll test");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname), absolute = path.join(ROOT, pathname.endsWith("/") ? pathname + "index.html" : pathname);
  if (!absolute.startsWith(ROOT) || !fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) { res.writeHead(404); res.end(); return; }
  res.setHeader("Content-Type", MIME[path.extname(absolute)] || "application/octet-stream");
  fs.createReadStream(absolute).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const url = `http://127.0.0.1:${server.address().port}/polls/`;
const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox"] });
const choose = async (page, cycle, facet = "primary") => {
  await page.$eval("#cycle", (s, c) => { if (s.value !== c) { s.value = c; s.dispatchEvent(new Event("change")); } }, cycle);
  await page.$eval(`#tabs button[data-f="${facet}"]`, (b) => { if (b.getAttribute("aria-selected") !== "true") b.click(); });
  await page.waitForFunction(() => document.querySelector("tr.poll") && !document.querySelector("#list").textContent.includes("Loading "));
};
const open = async (viewport) => {
  const page = settled(await browser.newPage());
  page.setDefaultTimeout(90000);
  await page.setViewport(viewport);
  await page.goto(url, { waitUntil: "load" });
  await page.waitForSelector("tr.poll");
  return page;
};
const lines = (el) => { const cs = getComputedStyle(el); return Math.round(el.getBoundingClientRect().height / parseFloat(cs.lineHeight)); };
try {
  const page = await open({ width: 1280, height: 900 });
  const finals = JSON.parse(fs.readFileSync(path.join(ROOT, "polls/index.html"), "utf8").match(/"finals":(\[[^\]]*\])/)[1]);
  assert.equal(finals.length, 103, "every past election's final polls are named, 103 from 1943 to 2025");
  assert.equal(await page.$$eval("#list .fin", (t) => t.length), 0, "this term has no final poll yet");

  /* 2025: the ten final polls, each tagged once beside its dates; DemosAU's earlier poll of the same days is not */
  await choose(page, "2022");
  const tagged = await page.$$eval("#list tr.poll", (rows) => rows.filter((r) => r.querySelector("td.date .fin")).map((r) => r.dataset.poll));
  assert.equal(tagged.length, 10, "the 2025 term tags its ten final polls: " + tagged.join(", "));
  for (const k of ["2022|Roy Morgan|2025-05-02|", "2022|DemosAU|2025-04-30|", "2022|Ipsos|2025-05-01|"]) assert.ok(tagged.some((t) => t.startsWith(k)), k + " is a final poll");
  assert.ok(!tagged.some((k) => k.startsWith("2022|DemosAU|2025-04-29")), "DemosAU's 27–29 April poll is not its final");
  const flagged = await page.$$eval("#list .flag", (f) => f.map((x) => x.textContent).filter((t) => /final/i.test(t)));
  assert.deepEqual(flagged, [], "no final poll is named on the flag's line");
  assert.equal(await page.$$eval("#list th .fin", (t) => t.filter((x) => getComputedStyle(x).display !== "none").length), 0, "on a big screen the tag is by the dates alone");

  /* the undecided column's room, and its notes on two lines at most */
  const widths = await page.$eval("#list table.ledger:not(.ref-ledger)", (t) => [...t.querySelectorAll("col")].map((c) => c.getBoundingClientRect().width));
  const table = widths.reduce((a, b) => a + b, 0);
  assert.ok(widths.at(-1) / table > 0.185, "the undecided column is 19% of the table: " + widths.map(Math.round).join("/"));
  assert.ok(widths[3] >= 80, "a party column keeps room for its figure and interval: " + Math.round(widths[3]));
  const notes = await page.$$eval("#list :is(tr.poll,tr.ref-row) > td.basis .basis-short", (els, src) => {
    const lines = new Function("return " + src)();
    return els.map((el) => [el.textContent, lines(el)]);
  }, lines.toString());
  const aes = notes.find(([t]) => t === "Informal- and non-voting share unreported, excluded"), cast = notes.find(([t]) => /^5\.6% informal, from 90\.7% turnout$/.test(t));
  assert.ok(aes && aes[1] <= 2, "the AES note keeps its words and takes two lines at most: " + aes);
  assert.ok(cast && cast[1] === 1, "the election's informal vote and turnout take one line: " + cast);
  assert.ok(notes.every(([, n]) => n <= 2), "no undecided note runs past two lines: " + notes.filter(([, n]) => n > 2).join(" | "));

  /* a release that names only its month reads short, with its year only where it isn't the row's (owner, 30 Dec 2026) */
  const aesDate = (p) => p.$$eval("#list tr.poll", (rows) => rows.filter((r) => /^AES/.test(r.querySelector(".expand").textContent)).map((r) => r.querySelector("td.date small").textContent));
  assert.deepEqual(await aesDate(page), ["Published Nov"], "the 2025 study reads Published Nov");
  /* a pooled release's date is its first printing, never a later one (owner, 30 Dec 2026) */
  await choose(page, "2022", "demographics");
  const pooledDate = (p, k) => p.$eval(`#list tr.poll[data-poll="${k}"] td.date small`, (s) => s.textContent);
  assert.equal(await pooledDate(page, "quarterly|2023-q3"), "Published 7 May 2024", "Resolve's Jul–Sep 2023 figures were first printed in May 2024");
  assert.equal(await page.$$eval("#list tr.poll", (rows) => rows.filter((r) => /^Resolve \(quarterly\)/.test(r.querySelector(".expand").textContent) && /Later printing/.test(r.querySelector("td.date").textContent)).length), 0, "no Resolve quarterly row reads Later printing");
  await choose(page, "current", "demographics");
  assert.equal(await pooledDate(page, "resolve-pooled-2026-03-14"), "Published 28 Dec", "Resolve's Jan–Mar 2026 quarter reads Published");
  assert.equal(await pooledDate(page, "resolve-pooled-2025-12-07"), "Published 4 Jun 2026", "Resolve's Oct–Dec 2025 figures read Published");
  await choose(page, "2013", "primary");
  assert.deepEqual(await aesDate(page), ["Published Feb 2017"], "the 2016 study, printed the next year, keeps its year");

  /* other facets keep equal columns */
  await choose(page, "2022", "twopp");
  assert.equal(await page.$$eval("#list col.und-col", (c) => c.length), 0, "the 2PP table has no undecided column");
  await page.close();

  /* a phone: the tag follows the name, and the dates beside it never break inside a range */
  const phone = await open({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await choose(phone, "2022");
  const rows = await phone.$$eval("#list tr.poll", (rs) => rs.filter((r) => r.querySelector("th .fin")).map((r) => {
    const tag = r.querySelector("th .fin"), date = r.querySelector(".short-date"), rg = document.createRange();
    rg.selectNodeContents(date);
    return { k: r.dataset.poll, shown: getComputedStyle(tag).display !== "none", dateLines: new Set([...rg.getClientRects()].map((q) => Math.round(q.top))).size };
  }));
  assert.equal(rows.length, 10, "a phone tags the same ten polls");
  assert.ok(rows.every((r) => r.shown), "the tag shows after the name on a phone");
  assert.ok(rows.every((r) => r.dateLines === 1), "a date range stays on one line: " + JSON.stringify(rows.filter((r) => r.dateLines > 1)));
  await phone.close();
  console.log("ok  final polls are tagged, and the undecided column's notes keep to two lines");
} finally {
  await browser.close();
  server.close();
}
