import http from "node:http";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const require = createRequire(import.meta.url);
const puppeteer = require("puppeteer-core");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split("?")[0]));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": MIME[path.extname(p)] || "text/plain" });
  fs.createReadStream(p).pipe(res);
});
await new Promise((resolve) => server.listen(0, resolve));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new" });
let failures = 0;
const check = (name, ok, detail) => {
  console.log((ok ? "  ok  " : " FAIL ") + name + (detail ? " — " + detail : ""));
  if (!ok) failures++;
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const readView = (page) => page.evaluate(() => Object.fromEntries([["hero", "section.rd-tpp"], ["primary", "#primary-vote"]].map(([name, selector]) => {
  const section = document.querySelector(selector);
  return [name, {
    rings: section.querySelectorAll("circle.rd-ring").length,
    ringKeys: [...section.querySelectorAll(".rd-ckey .rd-key-item")].map((el) => el.textContent)
      .filter((text) => /election result|included in Others/i.test(text)),
    lines: section.querySelectorAll("path.series-line").length,
  }];
})));
const showAll = async (page) => {
  await page.evaluate(() => {
    const terms = AUSPOL.voteHistory.terms;
    rdVwPut({ kind: "all", a: terms[0].a, b: terms[terms.length - 1].b }, false);
  });
  await sleep(900);
};

for (const phone of [false, true]) {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewport({ width: phone ? 390 : 1280, height: phone ? 844 : 1400 });
  await page.goto(`http://127.0.0.1:${server.address().port}/old/index.html`, { waitUntil: "networkidle0", timeout: 60000 });
  await page.waitForSelector("section.rd-tpp", { timeout: 30000 });
  await showAll(page);
  const all = await readView(page);
  if (phone) {
    check("phone All removes every 2PP election ring", all.hero.rings === 0, JSON.stringify(all.hero));
    check("phone All removes every primary-vote election ring", all.primary.rings === 0, JSON.stringify(all.primary));
    check("phone All removes ring-only key entries", all.hero.ringKeys.length === 0 && all.primary.ringKeys.length === 0, JSON.stringify(all));
  } else {
    check("desktop All keeps the 2PP election rings", all.hero.rings > 0, JSON.stringify(all.hero));
    check("desktop All keeps the primary-vote election rings", all.primary.rings > 0, JSON.stringify(all.primary));
  }
  check(`${phone ? "phone" : "desktop"} All keeps the trend lines`, all.hero.lines > 0 && all.primary.lines > 0, JSON.stringify(all));
  if (phone) {
    await page.evaluate(() => rdVwPut(null, false));
    await sleep(900);
    const term = await readView(page);
    check("phone Term keeps its 2PP election ring", term.hero.rings === 1, JSON.stringify(term.hero));
    check("phone Term keeps its primary-vote election rings", term.primary.rings >= 5, JSON.stringify(term.primary));
  }
  check(`${phone ? "phone" : "desktop"} page has no runtime errors`, errors.length === 0, errors.join("; "));
  await page.close();
}

await browser.close();
server.close();
console.log(failures ? `${failures} check(s) FAILED` : "all checks passed");
process.exit(failures ? 1 : 0);
