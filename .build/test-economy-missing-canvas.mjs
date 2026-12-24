import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const ROOT = process.cwd();
const targets = ["index.html"];
for (const entry of fs.readdirSync(ROOT, { withFileTypes: true })) {
  if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
  const file = path.join(ROOT, entry.name, "index.html");
  if (fs.existsSync(file) && fs.readFileSync(file, "utf8").includes('<canvas id="twin-cv"></canvas>')) targets.push(`${entry.name}/index.html`);
}
const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".mjs": "text/javascript", ".woff2": "font/woff2", ".json": "application/json", ".svg": "image/svg+xml" };
const server = http.createServer((req, res) => {
  const name = new URL(req.url, "http://probe.invalid").pathname;
  const relative = name === "/" ? "index.html" : name.endsWith("/") ? `${name.slice(1)}index.html` : name.slice(1);
  const file = path.resolve(ROOT, relative);
  if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.statusCode = 404;
    res.end();
    return;
  }
  res.setHeader("content-type", types[path.extname(file)] || "application/octet-stream");
  if (file.endsWith("index.html")) {
    res.end(fs.readFileSync(file, "utf8")
      .replaceAll('<canvas id="twin-cv"></canvas>', "")
      .replaceAll('<canvas id="hv-cv"></canvas>', "")
      .replaceAll('id="hv-grain"', 'id="absent-hv-grain"'));
  } else {
    fs.createReadStream(file).pipe(res);
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const { default: puppeteer } = await import("puppeteer-core");
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
  args: ["--no-sandbox"],
});
const failures = [];
try {
  for (const target of targets) {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    try {
      await page.goto(`http://127.0.0.1:${server.address().port}/${target}`, { waitUntil: "networkidle0" });
      if (await page.$(".fd-trigger")) {
        await page.evaluate(() => document.querySelector(".fd-trigger").click());
        await page.waitForFunction(() => [...document.querySelectorAll(".fd-pop")].some((pop) => !pop.hidden && pop.children.length > 0), { timeout: 5000 });
        assert.ok(await page.$$eval(".fd-pop [role=option]", (nodes) => nodes.length) > 0, `${target}: filter options are populated`);
      } else if (target === "changelog/index.html") {
        const before = await page.$$eval("#lg-days .lg-e", (nodes) => nodes.filter((node) => !node.hidden).length);
        await page.evaluate(() => [...document.querySelectorAll("button")].find((button) => button.textContent.startsWith("New polls")).click());
        const after = await page.$$eval("#lg-days .lg-e", (nodes) => nodes.filter((node) => !node.hidden).length);
        assert.ok(after > 0 && after < before, `${target}: news-poll filtering changes the log entries`);
      } else if (target === "contact/index.html") {
        await page.$eval("#fb-msg", (element) => {
          element.value = "Feedback validation test text ".repeat(30);
          element.dispatchEvent(new Event("input", { bubbles: true }));
        });
        assert.match(await page.$eval("#fb-msg", (element) => element.style.height), /px$/, `${target}: textarea auto-growth runs after input`);
      } else if (target === "downloads/index.html") {
        const session = await page.createCDPSession();
        const directory = path.join(ROOT, ".matilda", "download-probe");
        fs.mkdirSync(directory, { recursive: true });
        await session.send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: directory, eventsEnabled: true });
        const download = new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error(`${target}: no CSV download event`)), 30000);
          session.once("Browser.downloadWillBegin", (file) => { clearTimeout(timer); resolve(file.suggestedFilename); });
        });
        page.on("dialog", async (dialog) => {
          errors.push(dialog.message());
          await dialog.dismiss();
        });
        await page.click("button[data-dl=vote]");
        assert.ok((await download).endsWith(".csv"), `${target}: CSV download is offered`);
        await session.detach();
      } else if (target === "public-opinion/index.html") {
        const before = await page.evaluate(() => document.body.innerText);
        await page.evaluate(() => [...document.querySelectorAll("button")].find((button) => button.textContent.trim() === "By pollster").click());
        assert.notEqual(await page.evaluate(() => document.body.innerText), before, `${target}: pollster sorting changes the results`);
      } else {
        assert.ok(await page.$$eval("svg path", (nodes) => nodes.length) > 0, `${target}: chart paths render without decorative mirrors`);
      }
      assert.deepEqual(errors, [], `${target}: decorative elements must not abort page setup`);
    } catch (error) {
      failures.push({ page: target, error: error.message, pageErrors: errors });
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
assert.deepEqual(failures, [], "Dawn pages and their selectors must tolerate missing decorative canvases");
console.log(`PASS: ${targets.length} Dawn pages – missing decorative canvases do not stop filter setup or options rendering`);
/* reached only when every check has passed: Chrome's helpers can hold its output pipes open after it
   closes, which would keep the finished test running */
process.exit(0);
