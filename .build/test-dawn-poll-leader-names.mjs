// The polls table's leader columns are headed with the leaders their month's polls rated (owner, 31 Dec 2026): one
// name to an office heads its columns, an office that changed hands that month keeps its role and names each figure,
// a past term's leaders take their own party's colour, and in all terms Hanson's columns come only with a month that
// rated her.
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  let name = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  if (name.endsWith("/")) name += "index.html";
  const file = path.join(ROOT, name);
  if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const url = `http://127.0.0.1:${server.address().port}/polls/`;
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox", "--disable-background-networking"] });

async function open(width, cycle) {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewport({ width, height: 900, isMobile: width < 600, hasTouch: width < 600 });
  await page.goto(url + "?facet=leaders", { waitUntil: "networkidle0" });
  if (cycle !== "current") {
    await page.select("#cycle", cycle);
    await page.waitForFunction(() => !document.querySelector("#list").textContent.includes("Loading historical"), { timeout: 120000 });
  }
  await page.waitForFunction(() => document.querySelector("#list .measure-head"));
  await page.evaluate(() => finishTables());
  return { page, errors };
}
/* a month's headings, and for each rating column its figures: the name above each and its colour */
const month = (page, m) => page.evaluate((m) => {
  const t = [...document.querySelectorAll("#list table.ledger")].find((x) => x.querySelector(".month-title h2")?.textContent === m);
  if (!t) return null;
  const heads = [...t.querySelectorAll(".measure-head")].map((h) => h.innerText.replace(/[▾▴]/, "").trim());
  const rows = [...t.querySelectorAll("tr.poll")].map((r) => [...r.querySelectorAll(".other-cell")].slice(1).map((td) => {
    const f = td.querySelector(".f"), i = f?.querySelector(":scope > i"), b = f?.querySelector("b");
    /* read from the styles, not innerText: a month far down the page isn't drawn, and innerText then ignores them */
    const shown = (el) => getComputedStyle(el).display !== "none", said = (el) => [...el.childNodes].map((n) => n.nodeType === 3 ? n.textContent : shown(n) ? n.textContent : "").join("").trim();
    return { named: f?.classList.contains("named"), label: i && shown(i) ? said(i) : "", ink: b?.getAttribute("style") || "", value: b?.textContent };
  }));
  return { heads, rows };
}, m);

try {
  let { page, errors } = await open(1280, "current");
  let t = await month(page, "December 2026");
  assert.deepEqual(t.heads.slice(1, 4), ["Albanese appr.", "Taylor appr.", "Hanson appr."], "this term: one leader to an office heads its columns with the name");
  assert.deepEqual(t.heads.slice(4, 7), ["Albanese fav.", "Taylor fav.", "Hanson fav."], "and the favourability columns too");
  assert(t.rows.every((r) => r.every((c) => !c.label)), "a named heading leaves its figures unlabelled on a wide screen");
  t = await month(page, "February 2026");
  assert.deepEqual(t.heads.slice(1, 3), ["Albanese appr.", "Ley/Taylor appr."], "February 2026: Ley gave way to Taylor, so the opposition columns are headed by both, Ley first");
  const oppNames = new Set(t.rows.map((r) => r[1]).filter((c) => c.value !== "–").map((c) => c.label));
  assert.deepEqual([...oppNames].sort(), ["Ley", "Taylor"], "and each opposition figure names its leader");
  t = await month(page, "June 2025");
  assert.equal(t.heads[2], "Ley appr.", "a month whose polls rated no opposition leader is headed by the one who held the office");
  assert.deepEqual(errors, [], "this term: no page errors");
  await page.close();

  ({ page, errors } = await open(1280, "2013"));
  t = await month(page, "September 2015");
  assert.deepEqual(t.heads.slice(1, 3), ["Abbott/Turnbull appr.", "Shorten appr."], "September 2015: Abbott gave way to Turnbull, so the PM's columns are headed by both");
  const pm = t.rows.map((r) => r[0]).filter((c) => c.value !== "–");
  assert.deepEqual([...new Set(pm.map((c) => c.label))].sort(), ["Abbott", "Turnbull"], "and each PM figure names its leader");
  assert(t.rows.every((r) => r[0].ink.includes("--lnp") && r[1].ink.includes("--alp")), "a Coalition PM's ratings, dashes included, are in Coalition blue and a Labor leader's in Labor red");
  await page.close();

  ({ page, errors } = await open(1280, "2010"));
  t = await month(page, "June 2013");
  assert.deepEqual(t.heads.slice(1), ["Gillard/Rudd appr.", "Abbott appr.", "Gillard/Rudd fav.", "Abbott fav."], "June 2013: Gillard gave way to Rudd, so no heading reads PM appr.");
  assert.deepEqual([...new Set(t.rows.map((r) => r[0]).filter((c) => c.value !== "–").map((c) => c.label))].sort(), ["Gillard", "Rudd"], "and each PM figure names its leader");
  assert.deepEqual(errors, [], "2010 term: no page errors");
  await page.close();

  ({ page, errors } = await open(1280, "all"));
  t = await month(page, "December 2026");
  assert(t.heads.includes("Hanson appr.") && t.heads.includes("Hanson fav."), "all terms: a month that rated Hanson has her columns");
  t = await month(page, "September 2025");
  assert(!t.heads.some((h) => /Hanson/.test(h)), "all terms: a month that didn't rate her has none");
  t = await month(page, "April 2019");
  assert.deepEqual(t.heads.slice(1), ["Morrison appr.", "Shorten appr.", "Morrison fav.", "Shorten fav."], "all terms: a past month names its leaders");
  assert(t.rows.every((r) => r[0].ink.includes("--lnp") && r[1].ink.includes("--alp")), "all terms: Morrison is in Coalition blue, Shorten in Labor red");
  assert.deepEqual(errors, [], "all terms: no page errors");
  await page.close();

  ({ page, errors } = await open(390, "current"));
  t = await month(page, "February 2026");
  const labels = new Set(t.rows.flatMap((r) => r.map((c) => c.label)));
  for (const want of ["Albanese appr.", "Ley appr.", "Taylor appr.", "Hanson appr."]) assert(labels.has(want), `phone: a figure is labelled ${want}`);
  assert.deepEqual(errors, [], "phone: no page errors");
  await page.close();
  console.log("PASS: leader columns are headed by name, name both leaders where an office changed hands that month, take each term's party colours, and show Hanson in all terms only where she was rated");
} finally {
  await browser.close();
  server.close();
}
