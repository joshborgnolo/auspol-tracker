#!/usr/bin/env node
/* The 2PP panel on Past cycles, in the browser: its place, terms and full-term reading. */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const html = fs.readFileSync(path.join(ROOT, "past-cycles/index.html"), "utf8");
const D = JSON.parse(html.match(/<script id="dawn-data" type="application\/json">(.*?)<\/script>/s)[1]);
const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("No Chrome executable found; set CHROME for the past-cycles browser regression");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  let file = pathname.endsWith("/") ? pathname + "index.html" : pathname;
  if (!path.extname(file)) file += "/index.html";
  const absolute = path.join(ROOT, file);
  if (!absolute.startsWith(ROOT) || !fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) { res.writeHead(404); res.end(); return; }
  res.setHeader("Content-Type", MIME[path.extname(absolute)] || "application/octet-stream");
  fs.createReadStream(absolute).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const port = server.address().port;
const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox"] });
const maxX = (paths, year) => {
  const d = paths.find((p) => p.year === String(year))?.d || "";
  return Math.max(-Infinity, ...[...d.matchAll(/[ML](-?[\d.]+) /g)].map((m) => Number(m[1])));
};
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => { errors.push(String(e.stack || e)); console.error("Past-cycles page error:", errors.at(-1)); });
  for (const width of [1280, 390]) {
    await page.setViewport({ width, height: 900 });
    await page.goto(`http://127.0.0.1:${port}/past-cycles/`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.querySelectorAll("#tpp-svg .cy-line.lit").length > 0 && document.querySelectorAll("#net-svg .cy-line.lit").length > 0)
      .catch(async (error) => { console.error("Past-cycles diagnostics", errors, await page.evaluate(() => ({ sections: [...document.querySelectorAll("section[data-key]")].map((el) => ({ key: el.dataset.key, width: el.querySelector(".fig").clientWidth, height: el.querySelector(".fig").clientHeight, lines: el.querySelectorAll(".cy-line").length })), heading: document.querySelector("h2")?.textContent }))); throw error; });
    const panes = await page.$$eval("main > section[data-key]", (els) => els.map((el) => {
      const c = getComputedStyle(el);
      return { key: el.dataset.key, classes: el.className, wrap: el.firstElementChild.nextElementSibling.className, label: el.getAttribute("aria-labelledby"),
        heading: el.firstElementChild.nextElementSibling.querySelector("h2")?.id, figure: el.firstElementChild.nextElementSibling.querySelector(".fig")?.id,
        nested: el.querySelectorAll("section[data-key]").length, height: c.height, paddingTop: c.paddingTop };
    }));
    assert.deepEqual(panes.map((p) => p.key), ["primary", "tpp", "net", "ppmm", "oppr", "oppnet"], `${width}px: six panes sit after primary in the expected order`);
    for (const pane of panes) {
      assert.equal(pane.classes, "sec", `${pane.key} is its own section pane`);
      assert.equal(pane.wrap, "wrap votes cyc", `${pane.key} uses the same pane wrapper`);
      assert.equal(pane.label, pane.key + "-h", `${pane.key} names its own heading`);
      assert.equal(pane.heading, pane.key + "-h", `${pane.key} keeps its own heading`);
      assert.equal(pane.figure, pane.key + "-fig", `${pane.key} keeps its own chart`);
      assert.equal(pane.nested, 0, `${pane.key} has no chart nested inside it`);
    }
    for (const prop of ["height", "paddingTop"]) {
      const value = panes.find((p) => p.key === "net")[prop];
      assert.ok(panes.every((p) => p[prop] === value), `${width}px: all panes share ${prop}; nested 2PP cannot add a second height`);
    }
    assert.equal(await page.$$eval("#tpp .cy-mode", (els) => els.length), 1, "2PP has the share-of-starting-vote / points switch");
    assert.match(await page.$eval("#tpp-h", (el) => el.textContent), /two-party-preferred vote/i, "the panel carries its data-written 2PP headline");
    assert.match(await page.$eval("#tpp .src", (el) => el.textContent), /two-party model/, "the panel carries the 2PP methodology note");
    assert.match(await page.$eval("#tpp table caption", (el) => el.textContent), /% of the starting vote$/, "2PP opens as a share of the starting vote");
    await page.click('#tpp .cy-mode [data-m="points"]');
    for (const key of ["primary", "tpp", "oppr"]) assert.equal(await page.$eval(`#${key} .cy-mode [data-m="points"]`, (el) => el.getAttribute("aria-checked")), "true", `${key}: the vote charts share a points reading`);
    assert.match(await page.$eval("#tpp table caption", (el) => el.textContent), /points$/, "the 2PP accessible table follows the points reading");
    await page.click('#tpp .cy-mode [data-m="share"]');
    for (const key of ["primary", "tpp", "oppr"]) assert.equal(await page.$eval(`#${key} .cy-mode [data-m="share"]`, (el) => el.getAttribute("aria-checked")), "true", `${key}: the vote charts share a starting-vote reading`);
    assert.match(await page.$eval("#tpp .src", (el) => el.textContent), /divided by that party’s vote at the same election/, "the share note names the election baseline");
    assert.ok(await page.$$eval("#tpp .cy-chip", (els) => els.some((el) => el.dataset.y === String(JSON.parse(document.querySelector("#dawn-data").textContent).terms.find((t) => t.current).year))), "the current term is brought out");
    const year = D.terms.find((t) => !t.current && !D.lit.tpp.includes(t.year) && t.tpp[D.days.length - 1] != null)?.year;
    assert.ok(year, "a past 2PP term is available to bring out");
    await page.select("#tpp .cy-pick", String(year));
    await page.waitForFunction((y) => document.querySelector(`#tpp .cy-chip[data-y="${y}"]`), {}, year);
    assert.ok(await page.$eval(`#tpp-svg .cy-line.lit[data-y="${year}"]`, (el) => !!el.getAttribute("d")), "a selected 2PP term gets a drawn line");
    await page.click(`#tpp .cy-chip[data-y="${year}"]`);
    await page.waitForFunction((y) => !document.querySelector(`#tpp .cy-chip[data-y="${y}"]`), {}, year);
    const before = await page.$$eval("#tpp-svg .cy-line", (els) => els.map((el) => ({ year: el.dataset.y, d: el.getAttribute("d") })));
    await page.click("#tpp .cy-full");
    assert.equal(await page.$eval("#tpp .cy-full", (el) => el.getAttribute("aria-checked")), "true", "full terms is selected on 2PP too");
    const after = await page.$$eval("#tpp-svg .cy-line", (els) => els.map((el) => ({ year: el.dataset.y, d: el.getAttribute("d") })));
    assert.ok(maxX(after, 2022) > maxX(after, D.terms.find((t) => t.current).year), `${width}px: the 2PP full-term line reaches beyond the current term`);
    assert.notEqual(maxX(before, 2022), maxX(after, 2022), "the full-term 2PP line extends to its closing election");
    assert.ok(await page.$eval("#tpp .src", (el) => el.textContent.includes("The dotted rule marks where this term has got to")), "the full-term explanation updates");
    /* the Now label never shows through the readout's text: it steps aside while they overlap */
    const nowClash = () => page.evaluate(() => {
      const n = document.querySelector("#primary-svg .cy-now"), tip = document.querySelector("#primary-fig .tip");
      if (!n) return "no Now label";
      if (n.style.opacity === "0") return null;
      const b = n.getBoundingClientRect(), r = document.createRange(); r.selectNodeContents(tip);
      return [...r.getClientRects()].some((c) => c.width && c.bottom > b.top && c.top < b.bottom && c.right > b.left && c.left < b.right) ? `"Now" overlaps "${tip.textContent.slice(0, 60)}"` : null;
    });
    assert.equal(await nowClash(), null, `${width}px: the idle readout leaves the Now label clear`);
    await page.$eval("#primary-svg", (el) => el.focus());
    let stepped = 0;
    for (const k of ["ArrowDown", "ArrowDown", "ArrowLeft", "ArrowUp"]) {
      await page.keyboard.press(k);
      assert.equal(await nowClash(), null, `${width}px: after ${k}, the term readout and the Now label don't overlap`);
      if (await page.$eval("#primary-svg .cy-now", (el) => el.style.opacity === "0")) stepped++;
      const said = await page.$eval("#primary-fig .tip", (el) => el.textContent);
      assert.match(said, /· (?:election day|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4} \(\d+ (?:months?|weeks?) in\)):/, `${width}px: the readout names the point by month and year, then how far in: "${said}"`);
      console.log(`    ${width}px ${k}: ${said}`);
      assert.doesNotMatch(said, /\bweek \d/, `${width}px: no bare week number in the readout: "${said}"`);
    }
    console.log(`  ${width}px: Now label stepped aside for ${stepped} of 4 term readouts`);
    await page.keyboard.press("Escape");
    assert.equal(await nowClash(), null, `${width}px: clearing the readout leaves the Now label clear`);
    const geometry = await page.evaluate(() => ({ viewport: innerWidth, scroll: document.documentElement.scrollWidth }));
    assert.ok(geometry.scroll <= geometry.viewport, `${width}px: the 2PP panel causes no horizontal overflow`);
    console.log(`PASS: Dawn past-cycles 2PP — ${width}px, six panels, term selection and full terms`);
  }
  assert.deepEqual(errors, [], "no page errors");
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
