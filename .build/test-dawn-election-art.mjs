#!/usr/bin/env node
/* The polls page's small-screen election art is opaque in the term's governing party's colour. */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("No Chrome executable found; set CHROME for the election-art regression");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname), absolute = path.join(ROOT, pathname.endsWith("/") ? pathname + "index.html" : pathname);
  if (!absolute.startsWith(ROOT) || !fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) { res.writeHead(404); res.end(); return; }
  res.setHeader("Content-Type", MIME[path.extname(absolute)] || "application/octet-stream");
  fs.createReadStream(absolute).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox"] });

try {
  const page = await browser.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.setViewport({ width: 390, height: 844 });
  await page.goto(`http://127.0.0.1:${server.address().port}/polls/`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".e28", { visible: true });
  const terms = await page.evaluate(() => JSON.parse(document.querySelector("#polls-data").textContent).cycleTerms);
  const colours = await page.evaluate(() => Object.fromEntries(["alp", "lnp"].map((party) => {
    const probe = document.createElement("span");
    probe.style.color = `var(--${party})`;
    document.body.append(probe);
    const colour = getComputedStyle(probe).color;
    probe.remove();
    return [party, colour];
  })));
  const expected = new Map([["current", { art: "e28", gov: terms.find((t) => t.current).gov }]]);
  terms.forEach((term, i) => { if (!term.current) expected.set(String(term.year), { art: "e" + String(terms[i + 1].year).slice(-2), gov: term.gov }); });

  async function readArt(id) {
    await page.select("#cycle", id);
    await page.waitForFunction((want) => document.body.dataset.term === want, {}, id);
    return page.evaluate(() => {
      const art = [...document.querySelectorAll(".eg")].find((el) => getComputedStyle(el).display !== "none"), style = getComputedStyle(art, "::before");
      return { className: art.className, panel: getComputedStyle(art).backgroundColor, elementOpacity: getComputedStyle(art).opacity, cutout: style.backgroundColor, page: getComputedStyle(document.body).backgroundColor, opacity: style.opacity, party: document.body.style.getPropertyValue("--eg-party"), mask: style.maskImage };
    });
  }
  for (const [id, want] of expected) {
    const got = await readArt(id), party = want.gov || "alp";
    assert.ok(got.className.includes(want.art), `${id}: its own election graphic is displayed`);
    assert.equal(got.panel, colours[party], `${id}: the opaque phone panel is ${party}, the term's governing party`);
    assert.equal(got.cutout, got.page, `${id}: the year and faces are knocked out in the page colour`);
    assert.equal(got.elementOpacity, "1", `${id}: the party-coloured panel is fully opaque`);
    assert.equal(got.opacity, "1", `${id}: the cutout artwork is fully opaque`);
    assert.equal(got.party, `var(--${party})`, `${id}: the colour follows cycleTerms.gov`);
  }
  console.log(`PASS: ${expected.size} election graphics are opaque panels in their own governing party's colour`);

  await page.select("#cycle", "current");
  await page.setViewport({ width: 320, height: 720 });
  const year = await page.evaluate(() => { const el = document.querySelector(".e28"), style = getComputedStyle(el, "::before"); return { panel: getComputedStyle(el).backgroundColor, cutout: style.backgroundColor, page: getComputedStyle(document.body).backgroundColor, opacity: getComputedStyle(el).opacity, mask: style.maskImage }; });
  assert.equal(year.panel, colours[expected.get("current").gov || "alp"], "the year-only panel keeps the governing party's colour");
  assert.equal(year.cutout, year.page, "the year is knocked out in the page colour");
  assert.equal(year.opacity, "1", "the year-only panel is fully opaque");
  assert.ok(year.mask.includes("election-28-year.svg"), "the narrowest phone still uses the year-only crop");
  console.log("PASS: the sub-360px election year is cut out of the same opaque party panel");

  await page.setViewport({ width: 1280, height: 900 });
  const desktop = await page.evaluate(() => { const style = getComputedStyle(document.querySelector(".e28"), "::before"); return { colour: style.backgroundColor, opacity: style.opacity }; });
  assert.equal(desktop.colour, "rgb(29, 27, 51)", "the desktop art retains its independent dark-ink treatment");
  assert.equal(desktop.opacity, "1");
  assert.deepEqual(errors, [], "the page has no script errors");
  console.log("PASS: desktop election art is unchanged");
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
