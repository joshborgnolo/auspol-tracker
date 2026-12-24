import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const server = http.createServer((req, res) => {
  let name = decodeURIComponent(new URL(req.url, "http://localhost").pathname).replace(/^\/+/, "");
  if (!name) name = "index.html";
  if (name.endsWith("/")) name += "index.html";
  const file = path.resolve(root, name);
  if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404).end(); return; }
    const ext = path.extname(file);
    const type = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2" }[ext];
    if (type) res.setHeader("Content-Type", type);
    res.end(data);
  });
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
let browser;
try {
  browser = await puppeteer.launch({
    executablePath: process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    headless: true,
    args: ["--no-sandbox"],
  });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(`http://127.0.0.1:${server.address().port}/old/allpolls/?f=p`, { waitUntil: "networkidle2" });
  await page.waitForSelector(".rd-ap", { visible: true });

  const read = () => page.evaluate(() => {
    const text = (sel) => [...document.querySelectorAll(sel)]
      .find((el) => getComputedStyle(el).display !== "none")?.textContent.replace(/\s+/g, " ").trim() || "missing";
    return {
      main: text(".rd-ap-count"),
      pinned: document.querySelector(".rd-ap-pinnl")?.textContent.replace(/\s+/g, " ").trim(),
      mode: document.querySelector(".rd-pl-flip-t")?.textContent.trim(),
      width: document.documentElement.scrollWidth,
    };
  });
  const choose = (label) => page.evaluate((label) => {
    const b = [...document.querySelectorAll(".rd-pl-flip")].find((el) => el.textContent.includes(label) && el.getBoundingClientRect().width);
    if (!b) throw new Error("Could not find mode switch: " + label);
    b.click();
  }, label);

  await page.waitForFunction(() => document.querySelector(".rd-ap-count")?.textContent.includes("polls with"));
  assert.match((await read()).main, /^[\d,]+(?: of [\d,]+)? polls with primary votes$/);
  await choose("Voting intention");
  await page.waitForFunction(() => document.querySelector(".rd-ap-count")?.textContent.includes("voting consideration"));
  assert.match((await read()).main, /^[\d,]+(?: of [\d,]+)? polls with voting consideration$/);
  assert.match((await read()).pinned, /^[\d,]+(?: of [\d,]+)? polls with voting consideration$/);

  await choose("Voting consideration");
  await page.waitForFunction(() => document.querySelector(".rd-ap-count")?.textContent.includes("polls with primary votes"));
  await page.setViewport({ width: 390, height: 844 });
  assert.match((await read()).main, /^[\d,]+(?: of [\d,]+)? polls with primary votes$/);
  await choose("Voting intention");
  await page.waitForFunction(() => document.querySelector(".rd-ap-count")?.textContent.includes("voting consideration"));
  const state = await read();
  assert.equal(state.mode, "Voting consideration");
  assert.match(state.main, /^[\d,]+(?: of [\d,]+)? polls with voting consideration$/);
  assert.equal(state.pinned, state.main);
  assert.ok(state.width <= 390, `Phone document overflows: ${state.width}px`);
  assert.deepEqual(errors, []);
  console.log("PASS: both All-polls count modes, visible and pinned counts, desktop and phone", state);

  await page.goto(`http://127.0.0.1:${server.address().port}/polls/`, { waitUntil: "networkidle2" });
  await page.waitForFunction(() => /^[\d,]+(?: of [\d,]+)? polls$/.test(document.querySelector("#count")?.textContent.trim() || ""));
  if (!process.argv.includes("--counts-only")) {
    assert.equal(await page.$eval("#sort", (el) => el.value), "publication");
    assert.deepEqual(await page.$$eval("#sort option", (els) => els.map((el) => el.textContent)), ["publication date", "fieldwork date"]);
    await page.click(".fd-trigger[aria-label='Sort by']");
    await page.waitForSelector("#sort-pop .fd-opt", { visible: true });
    assert.deepEqual(await page.$$eval("#sort-pop .fd-opt", (els) => els.map((el) => el.textContent)), ["publication date", "fieldwork date"]);
    await page.keyboard.press("Escape");
    assert.equal(await page.$eval("table.ledger thead tr.headings th:nth-child(2)", (el) => el.textContent), "Published");
    await page.select("#sort", "fieldwork");
    await page.waitForFunction(() => document.querySelector("table.ledger thead tr.headings th:nth-child(2)")?.textContent === "Fieldwork");
    assert.equal(await page.$eval("#sort", (el) => el.value), "fieldwork");
    await page.select("#sort", "publication");
    await page.waitForFunction(() => document.querySelector("table.ledger thead tr.headings th:nth-child(2)")?.textContent === "Published");
    assert.equal(await page.$eval("#sort", (el) => el.value), "publication");
    console.log("PASS: /polls/ defaults to publication date and fieldwork remains selectable");
  }
  const countText = () => page.$eval("#count", (el) => el.textContent.trim());
  const primaryCount = await countText();
  assert.match(primaryCount, /^[\d,]+(?: of [\d,]+)? polls$/);
  await page.click("#vote-mode");
  await page.waitForFunction((before) => {
    const text = document.querySelector("#count")?.textContent.trim() || "";
    return /^[\d,]+(?: of [\d,]+)? polls$/.test(text) && text !== before;
  }, {}, primaryCount);
  const dawn = await page.evaluate(() => ({
    count: document.querySelector("#count").textContent.trim(),
    measure: document.querySelector("#measure").textContent.trim(),
    visible: document.querySelector("#count").getClientRects().length > 0,
    width: document.documentElement.scrollWidth,
  }));
  assert.match(dawn.count, /^[\d,]+(?: of [\d,]+)? polls$/);
  assert.equal(dawn.measure, "Voting consideration (%)");
  assert.ok(dawn.visible, "The /polls/ count is not rendered");
  assert.ok(dawn.width <= 390, `/polls/ overflows its phone viewport: ${dawn.width}px`);
  await page.click("#vote-mode");
  await page.waitForFunction((want) => document.querySelector("#count")?.textContent.trim() === want, {}, primaryCount);
  assert.equal(await countText(), primaryCount);
  assert.deepEqual(errors, []);
  console.log("PASS: the /polls/ count stays measure-neutral in both voting modes", dawn);
} finally {
  if (browser) await browser.close();
  server.close();
}
