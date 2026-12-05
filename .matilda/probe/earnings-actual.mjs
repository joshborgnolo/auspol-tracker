import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const ROOT = resolve(process.argv[2] || fileURLToPath(new URL("../..", import.meta.url)));
const MACRO = JSON.parse(await readFile(join(ROOT, "data", "macro.json"), "utf8"));
assert.equal(MACRO.aweRealLevel.rows[0].date, "1994-08-31", "Actual starts at the archive's first quarterly real level");
const latest = MACRO.aweRealLevel.rows.at(-1);
const latestDollars = "$" + Math.round(latest.v).toLocaleString("en-AU");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".woff2": "font/woff2", ".png": "image/png", ".svg": "image/svg+xml" };
const pagePath = await readFile(join(ROOT, "old", "index.html")).then(() => "/old/", () => "/");
const server = createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (p.endsWith("/")) p += "index.html";
    res.writeHead(200, { "content-type": MIME[extname(p)] || "application/octet-stream" });
    res.end(await readFile(join(ROOT, p)));
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
try {
  for (const width of [1280, 390]) {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.setViewport({ width, height: 900 });
    await page.goto(`http://127.0.0.1:${server.address().port}${pagePath}`, { waitUntil: "load", timeout: 90000 });
    await page.waitForSelector("#confidence .rd-confidence-tabs", { timeout: 60000 });
    await page.evaluate(() => {
      [...document.querySelectorAll("#confidence .rd-confidence-tabs button")]
        .find((b) => b.textContent.includes("Inflation & growth")).click();
    });
    await page.waitForSelector("#confidence .rd-mp-earn .rd-mp-mode", { timeout: 30000 });
    const state = () => page.evaluate(() => {
      const el = document.querySelector("#confidence .rd-mp-earn");
      return {
        text: el.innerText,
        buttons: [...el.querySelectorAll(".rd-mp-mode button")].map((b) => ({ label: b.textContent, pressed: b.getAttribute("aria-pressed") })),
      };
    });
    const before = await state();
    assert.deepEqual(before.buttons.map((b) => b.label), ["Increase", "Actual"]);
    assert.deepEqual(before.buttons.map((b) => b.pressed), ["true", "false"]);
    assert.ok(before.text.includes("Real earnings, % change on a year earlier"));
    assert.ok(before.text.includes("OECD median wage"));
    await page.evaluate(() => {
      const el = document.querySelector("#confidence .rd-mp-earn");
      [...el.querySelectorAll(".rd-mp-mode button")].find((b) => b.textContent === "Actual").click();
    });
    await page.waitForFunction(() => document.querySelector("#confidence .rd-mp-earn .rd-mp-mode button:last-child")?.getAttribute("aria-pressed") === "true");
    const actual = await state();
    assert.deepEqual(actual.buttons.map((b) => b.pressed), ["false", "true"]);
    assert.ok(actual.text.includes("Real dollars a week, seasonally adjusted"));
    assert.ok(actual.text.includes(latestDollars), `latest real weekly figure (${latestDollars}) at ${width}px`);
    assert.ok(!actual.text.includes("OECD median wage"), "Actual leaves the differently based OECD series out");
    await page.evaluate(() => {
      const el = document.querySelector("#confidence .rd-mp-earn");
      [...el.querySelectorAll(".rd-mp-mode button")].find((b) => b.textContent === "Increase").click();
    });
    await page.waitForFunction(() => document.querySelector("#confidence .rd-mp-earn .rd-mp-mode button:first-child")?.getAttribute("aria-pressed") === "true");
    const restored = await state();
    assert.ok(restored.text.includes("OECD median wage"));
    assert.deepEqual(errors, [], `page errors at ${width}px`);
    console.log(`PASS ${width}px: Earnings Actual ↔ Increase, ${latestDollars} latest, one lane ↔ OECD comparison`);
    await page.close();
  }
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
