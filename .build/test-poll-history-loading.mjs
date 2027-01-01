// The polls table's past terms: a term downloads its own file alone, "all" keeps this term's polls on
// the page while the rest arrive, a long list goes in by turns and ends whole, and a failed load can be retried.
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { settled } from "./polls-settled.mjs";
import { RESEARCH, pollTermFiles } from "./dawn/poll-term-files.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const source = JSON.parse(fs.readFileSync(path.join(ROOT, ".build/newtracker/assets/cycle-source.json"), "utf8"));
const template = fs.readFileSync(path.join(ROOT, ".build/dawn/template-polls.html"), "utf8");
const page0 = fs.readFileSync(path.join(ROOT, "polls/index.html"), "utf8");

/* the files hold every record of every term, less only what the table never reads */
const files = pollTermFiles(source), split = Object.assign({}, ...files.map(([, terms]) => terms));
assert.deepEqual(Object.keys(split), Object.keys(source), "every past term is in one file");
assert.equal(files.flatMap(([, terms]) => Object.keys(terms)).length, Object.keys(source).length, "and in no more than one");
const dropped = new Set();
for (const [year, term] of Object.entries(source)) {
  const shown = (rows) => rows && rows.map((p) => Object.fromEntries(Object.entries(p).filter(([k]) => !RESEARCH.includes(k))));
  for (const part of ["polls", "approval", "direction", "confidence"]) assert.deepEqual(split[year][part], shown(term[part]), `${year} ${part} is untouched, less our own working notes`);
  (term.issues || []).forEach((p, i) => { for (const k of Object.keys(p)) if (k in split[year].issues[i]) assert.deepEqual(split[year].issues[i][k], p[k]); else dropped.add(k); });
  for (const [dim, groups] of Object.entries(term.demographics?.sets || {})) for (const [group, series] of Object.entries(groups))
    assert.deepEqual(split[year].demographics.sets[dim][group].dots, series.dots, `${year} ${dim} ${group} readings are untouched`);
}
assert.ok(dropped.size > 0);
for (const key of dropped) assert.ok(!template.includes(key), `the polls page reads ${key}, so its files must carry it`);
const named = JSON.parse(page0.match(/"cycleSources":(\{[^}]+\})/)[1]);
for (const [year, file] of Object.entries(named)) assert.deepEqual(JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"))[year], JSON.parse(JSON.stringify(split[year])), `${file} is this build's ${year} term`);

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
let asked = [], broken = false, held = null, release = null;
const hold = () => { held = new Promise((done) => { release = () => { held = null; done(); }; }); };
const server = http.createServer(async (req, res) => {
  let name = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  if (name.endsWith("/")) name += "index.html";
  const file = path.join(ROOT, name), term = name.startsWith("/cycle-source.");
  if (term) { asked.push(name); if (held) await held; }
  if (term && broken || !file.startsWith(ROOT + path.sep) || !fs.existsSync(file)) { res.writeHead(broken ? 500 : 404); return res.end(); }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox", "--disable-background-networking"] });
try {
  const page = settled(await browser.newPage()), errors = [];
  page.setDefaultTimeout(45000);
  page.on("pageerror", (e) => errors.push(String(e)));
  const whole = () => page.waitForFunction(() => document.querySelector("tr.poll") && !document.querySelector("#list").textContent.includes("Loading historical"));
  const rows = () => page.$$eval("tr.poll", (els) => els.length), told = () => page.$eval("#count", (el) => Number(el.textContent.split(" ")[0].replace(",", "")));
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await page.goto(`http://127.0.0.1:${server.address().port}/polls/`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("tr.poll");
  assert.deepEqual(asked, [], "this term's table asks for no past term");

  await page.select("#cycle", "2022");
  await whole();
  assert.deepEqual(asked, [named[2022]], "a past term downloads its own file and no other");
  assert.equal(await rows(), await told(), "every poll the count promises is in the table");

  /* every term: this term's polls stay, and one opened during the wait is still open, where it was, afterwards */
  asked = []; hold();
  await page.select("#cycle", "all");
  const waiting = await page.evaluate(() => ({ rows: document.querySelectorAll("tr.poll").length, last: document.querySelector("#list").lastElementChild.textContent, count: document.querySelector("#count").textContent, figures: document.querySelectorAll("tr.poll .value .number").length }));
  assert.ok(waiting.rows > 100 && waiting.last === "Loading historical polls…" && waiting.count === "Loading…" && waiting.figures > waiting.rows * 4, "this term's polls stay on the page, figures and all, while the rest arrive");
  await page.evaluate(() => document.querySelectorAll("tr.poll")[90].closest(".mo").scrollIntoView());
  await page.waitForFunction(() => document.querySelectorAll("tr.poll")[90].getBoundingClientRect().height > 30);
  const spot = await page.evaluate(() => { const r = document.querySelectorAll("tr.poll")[90]; r.click(); r.scrollIntoView({ block: "start" }); scrollBy(0, -200); return { id: r.id, y: r.getBoundingClientRect().top }; });
  release();
  await page.waitForFunction((n) => document.querySelectorAll("tr.poll").length > n, {}, waiting.rows);
  await whole();
  const after = await page.evaluate((id) => { const r = document.getElementById(id); return { open: r.classList.contains("open") && !r.nextElementSibling.hidden, y: r.getBoundingClientRect().top }; }, spot.id);
  assert.ok(after.open, "a poll opened during the wait stays open");
  assert.ok(Math.abs(after.y - spot.y) <= 2, `and stays where it was (${spot.y} then ${after.y})`);
  assert.ok(!asked.includes(named[2022]) && new Set(asked).size === asked.length, "a term already read is not asked for again, nor any file twice");
  assert.equal(await rows(), await told(), "every term's polls are all in the page");
  assert.ok(await rows() > 4000);
  assert.ok(await page.evaluate(() => [...document.querySelectorAll(".mo.far")].some((m) => m.textContent.includes("August 1943"))), "the oldest month is in the page, for find to reach");

  /* a far month is drawn, its 2PP figures inside their columns, by the time the reader gets there */
  await page.click("#tabs button[data-f=twopp]");
  await whole();
  await page.evaluate(() => [...document.querySelectorAll(".mo.far")].find((m) => m.querySelector(".pr.main") && m.querySelector("h2").textContent.endsWith("2013")).scrollIntoView());
  await page.waitForFunction(() => { const box = [...document.querySelectorAll(".mo.far tr.poll")].filter((r) => { const b = r.getBoundingClientRect(); return b.top < innerHeight && b.bottom > 0; }); return box.length > 2 && box.every((r) => r.getBoundingClientRect().height > 30); });
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(await page.evaluate(() => [...document.querySelectorAll("#list td.pc")].filter((td) => { const b = td.getBoundingClientRect(); return b.top < innerHeight && b.bottom > 0 && td.scrollWidth > td.clientWidth + 1; }).length), 0, "figures on screen fit");

  /* a failed load says so and can be tried again */
  await page.setCacheEnabled(false);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector("tr.poll");
  broken = true;
  await page.select("#cycle", "2019");
  await page.waitForSelector("#history-retry");
  broken = false;
  await page.click("#history-retry");
  await whole();
  assert.equal(await rows(), await told());
  assert.equal(await page.$("#history-retry"), null, "the retry leaves once the polls are in");
  assert.deepEqual(errors, []);
  console.log(`PASS: past terms load by file (${files.length} files, ${Object.keys(named).length} terms); all of them keep the reader's place; a failed load retries`);
} finally {
  await browser.close();
  server.close();
}
