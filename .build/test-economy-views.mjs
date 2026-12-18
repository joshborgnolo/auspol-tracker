import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { once } from "node:events";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const require = createRequire(path.join(ROOT, "package.json"));
const puppeteer = require("puppeteer-core");
const chromePath = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
assert.ok(fs.existsSync(chromePath), `Chrome not found at ${chromePath}; set CHROME to an installed browser`);
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".woff": "font/woff" };
const server = http.createServer((req, res) => {
  try {
    const rel = decodeURIComponent(new URL(req.url, "http://probe.invalid").pathname);
    assert.ok(!rel.split("/").includes(".."));
    let file = path.resolve(ROOT, "." + rel);
    assert.ok(file.startsWith(ROOT + path.sep));
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
    res.setHeader("Content-Type", types[path.extname(file)] || "application/octet-stream");
    fs.createReadStream(file).pipe(res);
  } catch { res.writeHead(400); res.end(); }
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
const url = `http://127.0.0.1:${server.address().port}/economy/`;
let browser;
let checks = 0;
try {
  browser = await puppeteer.launch({ executablePath: chromePath, headless: true, args: ["--no-sandbox", "--disable-background-networking"] });
  const page = await browser.newPage();
  const errors = [];
  page.setDefaultTimeout(15000);
  page.on("pageerror", error => { errors.push(error.message); console.error("PAGE_ERROR", error.stack); });
  page.on("response", response => { if (response.status() >= 400 && response.url().startsWith(url)) { const error = `${response.status()} ${response.url()}`; errors.push(error); console.error("HTTP_ERROR", error); } });
  await page.setRequestInterception(true);
  page.on("request", request => request.url().includes("googletagmanager.com") ? request.abort() : request.continue());

  async function choose(id, value, expect) {
    if (await page.evaluate(selector => document.querySelector(selector).hidden, `#${id}-pop`)) await page.click(`#${id}-btn`);
    let listed = false;
    try { listed = await page.$$eval(`#${id}-pop [data-value="${value}"]`, buttons => buttons.length > 0); } catch {}
    if (!listed) throw new Error(`Option ${id}=${value} not rendered: ${await page.$eval(`#${id}-pop`, element => [...element.children].map(child => `${child.textContent.trim()}=${child.dataset.value}`).join(", "))}`);
    await page.click(`#${id}-pop [data-value="${value}"]`);
    await page.evaluate(() => new Promise(requestAnimationFrame));
    if (expect) await page.waitForFunction(expect);
  }
  for (const width of [1280, 390]) {
    await page.setViewport({ width, height: 960, deviceScaleFactor: 1 });
    await page.goto(url, { waitUntil: "networkidle0" });
    await page.waitForSelector("#jobs-h", { visible: true });
    assert.match(await page.$eval("#jobs-h", element => element.textContent), /Unemployment/i); checks++;
    await choose("jobs", "growth", () => document.querySelector("#jobs-h").textContent.includes("Employment grew"));
    const employment = await page.evaluate(() => ({ head: document.querySelector("#jobs-h").textContent, note: document.querySelector("#jobs-src").textContent, width: document.documentElement.scrollWidth }));
    assert.match(employment.head, /Employment grew/);
    assert.match(employment.note, /complete quarter|mean of the three monthly/);
    assert.match(employment.note, /June 2030/);
    assert.ok(employment.width <= width, `jobs causes horizontal overflow at ${width}`); checks += 4;

    await choose("living", "earnNominal", () => document.querySelector("#living-h").textContent.includes("nominal Wage Price Index"));
    const nominal = await page.evaluate(() => ({ head: document.querySelector("#living-h").textContent, note: document.querySelector("#living-src").textContent, width: document.documentElement.scrollWidth }));
    assert.match(nominal.head, /nominal Wage Price Index/);
    assert.match(nominal.note, /no CPI deflation/);
    assert.ok(nominal.width <= width, `nominal-wage view causes horizontal overflow at ${width}`); checks += 3;
    await page.click('#living-view [data-v="actual"]');
    await page.waitForFunction(() => document.querySelector("#living-src").textContent.includes("June quarter 2012 = 100"));
    assert.match(await page.$eval("#living-h", element => element.textContent), /nominal Wage Price Index/);
    assert.match(await page.$eval("#living-reads", element => element.textContent), /163\.9/); checks += 2;

    await choose("living", "gdpFy", () => document.querySelector("#living-h").textContent.includes("Real GDP grew"));
    const gdp = await page.evaluate(() => ({ head: document.querySelector("#living-h").textContent, note: document.querySelector("#living-src").textContent, width: document.documentElement.scrollWidth }));
    assert.match(gdp.note, /not GDP per person/);
    assert.ok(gdp.width <= width, `GDP view causes horizontal overflow at ${width}`); checks += 2;

    await choose("spend", "cash", () => document.querySelector("#spend-h").textContent.includes("deficit"));
    const cash = await page.evaluate(() => ({ head: document.querySelector("#spend-h").textContent, note: document.querySelector("#spend-src").textContent, ticks: [...document.querySelectorAll("#spend-svg text")].map(element => element.textContent.trim()), width: document.documentElement.scrollWidth }));
    assert.match(cash.head, /underlying cash deficit/);
    assert.match(cash.note, /negative balance is a deficit|negative.*deficit/i);
    assert.ok(cash.ticks.some(tick => /^(?:−|-)?0(?:\.0+)?%?$/.test(tick)), `cash balance has no zero tick at ${width}: ${cash.ticks.join(",")}`);
    assert.ok(cash.width <= width, `cash-balance view causes horizontal overflow at ${width}`); checks += 4;
    await choose("spend", "cashAud", () => document.querySelector("#spend-h").textContent.includes("$"));
    const cashAud = await page.evaluate(() => ({ head: document.querySelector("#spend-h").textContent, width: document.documentElement.scrollWidth }));
    assert.match(cashAud.head, /\$\d+(?:\.\d+)?b/);
    assert.ok(cashAud.width <= width, `cash-balance dollars cause horizontal overflow at ${width}`); checks += 2;

    await choose("debt", "federal", () => document.querySelector("#debt-h").textContent.includes("Australian Government net debt"));
    const treasuryDebt = await page.evaluate(() => ({ head: document.querySelector("#debt-h").textContent, note: document.querySelector("#debt-src").textContent, width: document.documentElement.scrollWidth }));
    assert.match(treasuryDebt.head, /net debt was .*face value/s);
    assert.match(treasuryDebt.note, /not identical to the IMF|general-government/);
    assert.ok(treasuryDebt.width <= width, `Treasury-debt view causes horizontal overflow at ${width}`); checks += 3;
    await choose("debt", "federalAud", () => document.querySelector("#debt-h").textContent.includes("Australian Government net debt was $"));
    const treasuryDollars = await page.evaluate(() => ({ head: document.querySelector("#debt-h").textContent, note: document.querySelector("#debt-src").textContent, width: document.documentElement.scrollWidth }));
    assert.match(treasuryDollars.head, /net debt was \$\d+(?:\.\d+)?b/);
    assert.match(treasuryDollars.note, /printed AUD \$m|shown here in \$ billions/);
    assert.ok(treasuryDollars.width <= width, `Treasury dollar debt causes horizontal overflow at ${width}`); checks += 3;

    /* NOM outlook: click the actual measure switch, verify totals remain actual-only, then return
       to Growth for the two sourced overlay lanes and their per-source tooltip labels. */
    await page.click('#pop-view [data-v="sums"]');
    await page.waitForFunction(() => document.querySelector('#pop-view [data-v="sums"]').getAttribute('aria-checked') === 'true');
    const totals = await page.evaluate(() => ({ reads: document.querySelector('#population-reads').textContent, head: document.querySelector('#population-h').textContent }));
    assert.doesNotMatch(totals.reads, /ABS leading|Budget forecast/);
    assert.match(totals.head, /Australia’s population is/); checks += 2;
    await page.click('#pop-view [data-v="change"]');
    await page.waitForFunction(() => document.querySelector('#pop-view [data-v="change"]').getAttribute('aria-checked') === 'true' && document.querySelector('#population-reads').textContent.includes('ABS leading indicator'));
    const population = await page.evaluate(() => {
      const data = JSON.parse(document.querySelector('#dawn-data').textContent);
      const lanes = data.population.lanes;
      return {
        head: document.querySelector('#population-h').textContent,
        reads: document.querySelector('#population-reads').textContent,
        note: document.querySelector('#population-src').textContent,
        aria: document.querySelector('#population-svg').getAttribute('aria-label'),
        dashes: [...document.querySelectorAll('#population-svg path')].map(el => getComputedStyle(el).strokeDasharray).filter(value => value && value !== 'none'),
        table: document.querySelector('#population-table').textContent,
        ids: lanes.map(lane => lane.id),
        leading: lanes.find(lane => lane.id === 'nomAbsLeading'),
        treasury: lanes.find(lane => lane.id === 'nomTreasuryForecast'),
        latestActualMigration: lanes.find(lane => lane.id === 'nom').dates.at(-1),
        popTotalsEnd: data.population.sums[0].dates.at(-1),
        hero: document.querySelector('a[href="#population"] b').textContent,
        width: document.documentElement.scrollWidth,
      };
    });
    assert.deepEqual(population.ids, ['t', 'ni', 'nom', 'nomAbsLeading', 'nomTreasuryForecast']);
    assert.equal(population.latestActualMigration, '2026-06-30');
    assert.equal(population.popTotalsEnd, '2026-06-30');
    assert.equal(population.leading.basis[0].nomPeople, 254400);
    assert.equal(population.leading.basis[0].quarterlyNomPeople, 53930);
    assert.deepEqual(population.treasury.basis.map(row => row.denominatorThousands), [27614, 28012, 28364, 28700, 29036]);
    assert.match(population.reads, /ABS leading indicator/);
    assert.match(population.reads, /Treasury 2026–27 Budget forecast/);
    assert.match(population.reads, /derived rate/);
    assert.match(population.note, /early ABS modelling, not an official NOM result/);
    assert.match(population.note, /53,930/);
    assert.match(population.note, /Budget forecasts, not targets/);
    assert.match(population.note, /derived, not published as a rate/);
    assert.match(population.aria, /ABS leading migration indicator and Treasury Budget migration forecasts/);
    assert.match(population.table, /ABS leading indicator \(derived rate\)/);
    assert.ok(population.dashes.length >= 2, 'NOM outlook has rendered dashed line styles');
    assert.equal(population.hero, '286,000');
    assert.match(population.head, /^Population growth is/);
    assert.ok(population.width <= width, `NOM outlook causes horizontal overflow at ${width}`); checks += 19;
    if (width <= 720) {
      await page.click('#population .ec-about');
      assert.equal(await page.$eval('#population-src', el => getComputedStyle(el).display), 'block');
      assert.match(await page.$eval('#population-src', el => el.textContent), /one month of extra data/); checks += 2;
      await page.click('#population .ec-about');
    }
    await page.$eval('#population-svg', el => el.focus());
    await page.keyboard.press('End');
    await page.waitForFunction(() => document.querySelector('#population-svg .scrub').textContent.includes('Budget forecast'));
    assert.match(await page.$eval('#population-svg .scrub', el => el.textContent), /Budget forecast .+\(Budget forecast, derived\)/); checks++;
    for (let i = 0; i < 50 && !(await page.$eval('#population-svg .scrub', el => el.textContent)).includes('ABS leading indicator, derived'); i++) await page.keyboard.press('ArrowLeft');
    assert.match(await page.$eval('#population-svg .scrub', el => el.textContent), /ABS leading .+\(ABS leading indicator, derived\)/); checks++;
    assert.deepEqual(errors, [], `browser errors at ${width}: ${errors.join(" | ")}`); checks++;
  }
  console.log(`PASS: Economy MYEFO views – ${checks} checks at desktop and phone widths`);
  await import("./test-economy-missing-canvas.mjs");
} finally {
  if (browser) await browser.close();
  server.close();
}
