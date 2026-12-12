import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import assert from "node:assert/strict";
import puppeteer from "puppeteer-core";

const ROOT = process.cwd(), PORT = 8997;
const server = http.createServer((req, res) => {
  let file = path.join(ROOT, decodeURIComponent(req.url.split("?")[0]));
  try {
    if (fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
    res.setHeader("Content-Type", file.endsWith(".js") ? "text/javascript" : file.endsWith(".css") ? "text/css" : file.endsWith(".json") ? "application/json" : "text/html");
    fs.createReadStream(file).pipe(res);
  } catch { res.statusCode = 404; res.end(); }
});
await new Promise((r) => server.listen(PORT, "127.0.0.1", r));

let browser;
try {
  browser = await puppeteer.launch({
    executablePath: process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    headless: true,
    args: ["--no-sandbox"],
    protocolTimeout: 180000,
  });
  const errors = [];
  for (const { width, height, fullScreen } of [
    { width: 390, height: 700, fullScreen: false },
    { width: 390, height: 700, fullScreen: true },
    { width: 360, height: 640, fullScreen: true },
  ]) {
    const page = await browser.newPage(), tag = fullScreen ? "full-screen" : "page";
    page.on("pageerror", (e) => errors.push(e.message));
    await page.setViewport({ width, height, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
    await page.goto(`http://127.0.0.1:${PORT}/map/#y=2025&l=seifa${fullScreen ? "&fs=1" : ""}`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => window.__map && document.querySelector('[aria-controls="lgmenu-index"]'), { timeout: 120000 });
    if (fullScreen) await page.waitForFunction(() => __map.fs.on, { timeout: 120000 });
    await new Promise((r) => setTimeout(r, 500));
    await page.click('[aria-controls="lgmenu-index"]');
    await page.waitForFunction(() => !document.querySelector("#lgmenu-index").hidden);

    const before = await page.evaluate(() => {
      const m = document.querySelector("#lgmenu-index"), r = m.getBoundingClientRect();
      return {
        top: r.top, bottom: r.bottom, viewport: innerHeight,
        clientHeight: m.clientHeight, scrollHeight: m.scrollHeight,
        overflowY: getComputedStyle(m).overflowY,
        touchAction: getComputedStyle(m).touchAction,
      };
    });
    console.log(`${tag} ${width}×${height} menu`, before);
    assert.ok(before.bottom <= before.viewport - 4, `${width}: the menu stays inside the phone viewport`);
    assert.ok(before.scrollHeight > before.clientHeight, `${width}: the long census list is constrained to its own scrollport`);
    assert.equal(before.overflowY, "auto", `${width}: vertical overflow is scrollable`);
    assert.equal(before.touchAction, "pan-y", `${width}: the menu permits a vertical touch scroll`);

    const point = await page.evaluate(() => {
      const m = document.querySelector("#lgmenu-index"), r = m.getBoundingClientRect();
      m.scrollTop = 0;
      const y = Math.min(r.bottom - 30, innerHeight - 30);
      return { x: r.left + r.width / 2, y, endY: Math.max(r.top + 24, y - 120) };
    });
    const cdp = await page.createCDPSession();
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: point.x, y: point.y }] });
    for (let i = 1; i <= 6; i++) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: point.x, y: point.y + (point.endY - point.y) * i / 6 }] });
      await new Promise((r) => setTimeout(r, 20));
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await new Promise((r) => setTimeout(r, 200));
    assert.ok(await page.evaluate(() => document.querySelector("#lgmenu-index").scrollTop > 0), `${width}: a touch drag scrolls the menu, not the sheet`);

    const last = await page.evaluate(() => {
      const m = document.querySelector("#lgmenu-index");
      m.scrollTop = m.scrollHeight;
      const r = m.getBoundingClientRect(), b = m.querySelector("button:last-of-type").getBoundingClientRect();
      return { menuTop: r.top, menuBottom: r.bottom, itemTop: b.top, itemBottom: b.bottom, viewport: innerHeight, scrollTop: m.scrollTop };
    });
    assert.ok(last.scrollTop > 0 && last.itemTop >= last.menuTop && last.itemBottom <= last.menuBottom && last.itemBottom <= last.viewport, `${width}: the final census measure can be scrolled fully into view`);
    await page.close();
  }
  assert.deepEqual(errors, [], "no page errors");
  console.log("test-map-phone-menus: ok");
} finally {
  if (browser) await browser.close();
  server.close();
}
