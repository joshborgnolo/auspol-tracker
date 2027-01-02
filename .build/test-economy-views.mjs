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
    if (file.endsWith("economy/index.html")) {
      /* Exercise the real renderer through its block-local window selector, only in this fixture. */
      res.end(fs.readFileSync(file, "utf8").replace("paintBandKeys();", `paintBandKeys();
      window.__econSceneAt = (id, kind) => {
        const before = WIN;
        WIN = winZoom(WIN, kind);
        const scene = ecScene(specs[id](), false);
        WIN = before;
        return { id, start: scene.x0, end: scene.x1, names: scene.ends.map(e => e.abbr), latest: Math.max(...scene.lines.flatMap(line => line.pts.map(p => p.x))), now: NOWX, deadline: isoX(DATA.nextElection.date) };
      };`));
    } else fs.createReadStream(file).pipe(res);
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

    for (const [id, value, head, note] of [["jobs", "under", /^Underemployment (is|has)/, /want more hours/], ["jobs", "share", /^\d\d\.\d% of people aged 15 and over have a job/, /employment to population/], ["living", "rents", /^Rents (rose|fell|were flat).*wages/, /all tenants/]]) {
      await choose(id, value);
      const got = await page.evaluate((k) => ({ head: document.querySelector(`#${k}-h`).textContent, note: document.querySelector(`#${k}-src`).textContent, paths: document.querySelectorAll(`#${k}-svg path`).length, width: document.documentElement.scrollWidth }), id);
      assert.match(got.head, head); assert.match(got.note, note); assert.doesNotMatch(got.note, /undefined/);
      assert.ok(got.paths > 0 && got.width <= width, `${value} at ${width}`); checks += 4;
    }
    /* productivity opens on its ten-year average and nothing else does (Josh, 2 Jan 2027). That opening isn't
       carried to another measure; a view the reader presses is, through a measure that hasn't got it and back */
    const living = () => page.evaluate(() => ({ view: document.querySelector('#living-view [aria-checked="true"]').dataset.v, head: document.querySelector("#living-h").textContent, dek: document.querySelector("#living-dek").textContent, note: document.querySelector("#living-src").textContent, six: !document.querySelector('#living [data-w="6"]').hidden }));
    const press = (sel) => page.$eval(sel, (b) => b.click());
    const opens = async (id, view, why) => { await choose("living", id); assert.equal((await living()).view, view, `${id} ${why} at ${width}`); checks++; };
    assert.equal((await living()).view, "rate"); checks++;
    await opens("prod", "ten", "opens on ten years");
    const opened = await living();
    assert.match(opened.head, /^Productivity has .* over the past ten years$/); assert.match(opened.dek, /ten years to each quarter/);
    assert.match(opened.note, /averaged over ten years/); assert.equal(opened.six, false); checks += 4;
    await press('#living-split [data-v="sectors"]');
    assert.match((await living()).head, /^Market productivity .* over the past ten years; non-market/); checks++;
    await press('#living-split [data-v="countries"]');
    for (const id of ["earn", "gdppc", "rents", "earnNominal", "gdpFy", "gini", "hhdi"]) await opens(id, "rate", "after productivity");
    await opens("prod", "ten", "again");
    await press('#living-view [data-v="rate"]');
    await opens("earn", "rate", "after Increase was pressed");
    await opens("prod", "rate", "keeps the view pressed");
    await press('#living-view [data-v="actual"]');
    await opens("earn", "actual", "takes the view pressed");
    await opens("gini", "rate", "has one view");
    await opens("prod", "actual", "has the view pressed back");
    /* a tile opens its own figure's view, and leaves nothing pressed */
    await press('.ect[data-view="prod"]');
    assert.equal((await living()).view, "ten"); checks++;
    await opens("gdppc", "rate", "after productivity's tile");
    await press('.ect[data-view="earn"]');
    assert.equal((await living()).view, "rate"); checks++;
    await opens("prod", "ten", "after the wages tile");
    await opens("hhdi", "rate", "last");

    /* the ten-year view, pressed, stays on from one measure to the next, and gives way where there is none */
    for (const id of ["hhdi", "earn", "gdppc", "rents", "prod"]) {
      await choose("living", id);
      await page.evaluate(() => { const b = document.querySelector('#living-view [data-v="ten"]'); if (b.getAttribute("aria-checked") !== "true") b.click(); });
      const ten = await page.evaluate(() => ({ head: document.querySelector("#living-h").textContent, note: document.querySelector("#living-src").textContent, wide: [...document.querySelectorAll("#living .seg:not([hidden])")].some((e) => e.getBoundingClientRect().right > innerWidth), paths: document.querySelectorAll("#living-svg path").length }));
      assert.match(ten.head, /over the past ten years/, `${id} at ${width}`);
      assert.match(ten.note, /grey line/); assert.ok(!ten.wide && ten.paths > 0, `${id} ten-year view at ${width}`); checks += 3;
    }
    await choose("living", "gini");
    assert.equal(await page.$eval('#living-view [data-v="ten"]', (b) => b.getAttribute("aria-checked")), "false"); checks++;
    await choose("living", "earnNominal", () => document.querySelector("#living-h").textContent.includes("nominal Wage Price Index"));
    const nominal = await page.evaluate(() => ({ head: document.querySelector("#living-h").textContent, note: document.querySelector("#living-src").textContent, width: document.documentElement.scrollWidth }));
    assert.match(nominal.head, /nominal Wage Price Index/);
    assert.match(nominal.note, /no CPI deflation/);
    assert.ok(nominal.width <= width, `nominal-wage view causes horizontal overflow at ${width}`); checks += 3;
    await page.click('#living-view [data-v="actual"]');
    await page.waitForFunction(() => document.querySelector("#living-src").textContent.includes("June quarter 2012 = 100"));
    assert.match(await page.$eval("#living-h", element => element.textContent), /nominal Wage Price Index/);
    assert.match(await page.$eval("#living-table", element => element.textContent), /163\.9/); checks += 2;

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

    const billing = await page.evaluate(() => {
      const data = JSON.parse(document.querySelector('#dawn-data').textContent).bulkBilling;
      return {
        head: document.querySelector('#bulk-billing-h').textContent,
        expectedHead: data.head,
        note: document.querySelector('#bulk-billing-src').textContent,
        table: document.querySelector('#bulk-billing-table').textContent,
        latest: data.lanes[0].line.at(-1)[1],
        events: [...document.querySelectorAll('#bulk-billing-table + ul li')].map(el => el.textContent),
        paths: document.querySelectorAll('#bulk-billing-svg path').length,
        width: document.documentElement.scrollWidth,
      };
    });
    assert.equal(billing.head, billing.expectedHead);
    assert.match(billing.head, /GP attendances were bulk billed in [A-Z][a-z]+ \d{4}$/);
    assert.match(billing.note, /attendances, not patients or practices/);
    assert.ok(billing.table.includes(billing.latest.toFixed(1) + '%'));
    assert.equal(billing.events.length, 3);
    assert.ok(billing.paths > 0);
    assert.ok(billing.width <= width, `bulk billing causes horizontal overflow at ${width}`); checks += 7;

    const legends = await page.evaluate(() => ['consumers', 'inflation', 'living', 'bulk-billing', 'jobs', 'businesses', 'population', 'prices', 'housing', 'tax', 'spend', 'debt'].map(id => {
      const key = document.querySelector(`#${id}-reads`), fig = document.querySelector(`#${id}-fig`);
      return {
        id, below: key.getBoundingClientRect().top >= fig.getBoundingClientRect().bottom,
        wraps: getComputedStyle(key).flexWrap === 'wrap',
        names: [...key.querySelectorAll('.full, .ab, b, small')].map(el => el.textContent),
        shortKeys: [...key.children].filter(el => el.tagName !== 'SELECT').every(el => el.querySelector('i')),
        explanatoryNotes: [...key.querySelectorAll('.cy-pick option')].map(el => el.value),
      };
    }));
    for (const legend of legends) {
      assert.ok(legend.below, `${legend.id}: legend follows the chart at ${width}px`);
      assert.ok(legend.wraps, `${legend.id}: legend wraps at ${width}px`);
      assert.deepEqual(legend.names, [], `${legend.id}: legend omits duplicate value/date cards`);
      assert.ok(legend.shortKeys, `${legend.id}: every legend item has a marker`);
      assert.ok(await page.$eval(`#${legend.id}-reads`, el => getComputedStyle(el).flexWrap === 'wrap'));
      checks += 4;
    }
    /* growth's average is of the years from 1946, and its dashed line covers those years alone */
    const avgLine = () => page.evaluate(() => {
      const at = (el, k) => +el.getAttribute(k), dashed = document.querySelector('#population-svg line[stroke="var(--rule2)"][stroke-dasharray="3 3"]'), grid = document.querySelector('#population-svg line[stroke="var(--rule)"]');
      return { left: at(grid, 'x1'), right: at(grid, 'x2'), from: dashed && at(dashed, 'x1'), to: dashed && at(dashed, 'x2') };
    });
    /* the view of everything runs from the first year to the last forecast */
    const whole = await page.evaluate(() => { const x = JSON.parse(document.querySelector('#dawn-data').textContent).population.lanes.flatMap(L => L.line.map(p => p[0])); return { start: Math.floor(Math.min(...x)), end: Math.max(...x) + .02 }; }), drawn = await avgLine();
    const share = (drawn.from - drawn.left) / (drawn.right - 4 - drawn.left), due = (1946 - whole.start) / (whole.end - whole.start);
    assert.ok(Math.abs(share - due) < .01, `population: the average starts at 1946 at ${width}: ${share} of the way across, not ${due}`);
    assert.equal(drawn.to, drawn.right);
    await page.click('#population [data-w="10"]');
    assert.equal((await avgLine()).from, (await avgLine()).left, 'population: a window after 1946 has its average all the way across');
    for (let i = 0; i < 9; i++) await page.click('#population [data-win] .step[data-d="-1"]');
    assert.equal((await avgLine()).from, null, 'population: a window before 1946 has no average drawn');
    await page.click('#population [data-w="all"]');
    checks += 4;
    /* and the years it covers have a view of their own, in place of six months */
    const bar = id => page.$$eval(`#${id} [data-win] .seg button`, els => els.filter(b => !b.hidden).map(b => b.textContent));
    assert.deepEqual(await bar('population'), ['Term', '10 yrs', 'Since 1946', 'All']);
    await page.click('#population [data-w="since"]');
    const since = await page.evaluate(() => ({ on: [...document.querySelectorAll('#population [data-win] [aria-checked="true"]')].map(b => b.textContent), tip: document.querySelector('#population .tip').textContent, years: [...document.querySelectorAll('#population-svg text')].map(t => t.textContent).filter(t => /^(18|19|20)\d\d$/.test(t)).map(Number), rows: new Set([...document.querySelectorAll('#population [data-win] > *')].map(e => Math.round(e.getBoundingClientRect().top + e.getBoundingClientRect().height / 2))).size, width: document.documentElement.scrollWidth }));
    assert.deepEqual(since.on, ['Since 1946']); assert.match(since.tip, /^Since 1946/);
    assert.ok(Math.min(...since.years) === 1950 && Math.max(...since.years) === 2030, `since 1946 runs on to the last forecast: ${since.years}`);
    assert.ok(since.rows === 1 && since.width <= width, `the window bar keeps to one row at ${width}`);
    assert.equal((await avgLine()).from, (await avgLine()).left, 'population: since 1946, the average goes all the way across');
    checks += 6;

    /* six months are offered only where they hold three measured figures of one line or more */
    const due6 = await page.evaluate(() => {
      const D = JSON.parse(document.querySelector('#dawn-data').textContent), year = iso => { const t = Date.parse(iso), y = +iso.slice(0, 4); return y + (t - Date.UTC(y, 0, 1)) / (Date.UTC(y + 1, 0, 1) - Date.UTC(y, 0, 1)); }, now = year(D.asOf);
      const most = lanes => Math.max(...lanes.filter(L => L.fc == null && !L.derived && !L.census).map(L => (L.dots || L.line).filter(p => p[0] > now - .48 && p[0] <= now + .02).length));
      return { consumers: most(D.consumer.lanes), inflation: most(D.inflation.rate), 'bulk-billing': most(D.bulkBilling.lanes), jobs: most(D.jobs.lanes), businesses: most(D.business.lanes), living: most(D.living[0].lanes), population: most(D.population.lanes), prices: most(D.prices[D.prices.first]), housing: most(D.housing.person), growth: most(D.employmentGrowth.lanes) };
    });
    for (const id of ['consumers', 'inflation', 'bulk-billing', 'jobs', 'businesses', 'living', 'population', 'prices', 'housing']) { assert.equal((await bar(id)).includes('6 mo'), due6[id] >= 3, `${id}: ${due6[id]} measured figures in six months`); checks++; }
    /* a view with too few opens on the term, and the six months come back with the view that has them */
    if (due6.jobs >= 3 && due6.growth < 3) {
      const at = () => page.$eval('#jobs [data-win] [aria-checked="true"]', b => b.textContent);
      await choose('jobs', 'unemployment'); await page.click('#jobs [data-w="6"]'); assert.equal(await at(), '6 mo');
      await choose('jobs', 'growth'); assert.equal(await at(), 'Term'); assert.ok(!(await bar('jobs')).includes('6 mo'));
      await choose('jobs', 'unemployment'); assert.equal(await at(), '6 mo');
      await choose('jobs', 'growth'); await page.click('#jobs [data-w="all"]'); await choose('jobs', 'unemployment'); assert.equal(await at(), 'All', 'a window the reader picked since is kept');
      checks += 5;
    }
    /* nor can the reader step back to six months that hold too few: inflation is quarterly alone before the
       OECD's monthly median begins */
    await page.click('#inflation [data-w="6"]');
    for (let i = 0; i < 250 && await page.$eval('#inflation .step[data-d="-1"]', b => !b.disabled); i++) await page.$eval('#inflation .step[data-d="-1"]', b => b.click());
    const stopped = await page.evaluate(() => ({ tip: document.querySelector('#inflation .tip').textContent, rate: JSON.parse(document.querySelector('#dawn-data').textContent).inflation.rate }));
    const from = +stopped.tip.match(/^\w+ (\d{4}) to/)[1], monthly = stopped.rate.find(L => L.id === 'oecdCpiMed').dates[0].slice(0, 4);
    assert.ok(stopped.rate[0].dates[0] < '1950' && from >= +monthly - 1 && from <= +monthly + 1, `inflation: six months step back to ${stopped.tip}, and the monthly figures to ${monthly}`); checks++;
    await page.click('#consumers [data-w="6"]');
    const chartIds = legends.map(({ id }) => id);
    const sixMonths = await page.evaluate((ids) => ({
      selected: document.querySelector('#consumers [data-w="6"]').getAttribute('aria-checked'),
      out: ids.map(id => window.__econSceneAt(id, '6')),
    }), chartIds);
    assert.equal(sixMonths.selected, 'true');
    const yearToNow = sixMonths.out[0].now;
    for (const scene of sixMonths.out) {
      assert.ok(scene.end <= yearToNow + 1e-6, `${scene.id}: six-month view does not enter future time`);
      assert.ok(scene.end - scene.start <= .5 + 1e-6, `${scene.id}: six-month view stays six months wide`);
      assert.ok(!scene.names.some(name => /Budget forecast/.test(name)), `${scene.id}: forecast labels stay outside this short view`);
      checks += 3;
    }
    const currentTerms = await page.evaluate((ids) => {
      const out = ids.map(id => window.__econSceneAt(id, 'term'));
      const all = ids.map(id => window.__econSceneAt(id, 'all'));
      return { out, all };
    }, chartIds);
    const nextElection = currentTerms.out[0].deadline;
    for (const scene of currentTerms.out) {
      assert.ok(scene.end <= nextElection + 1e-6, `${scene.id}: current term stops at the election deadline`);
      checks++;
    }
    assert.ok(currentTerms.all.some(scene => scene.latest > nextElection), 'the all view keeps forecasts beyond the next election');
    assert.ok(currentTerms.all.every(scene => scene.end >= scene.latest), 'each all-view scene includes its full projection');
    checks += 2;

    await page.click('#price-view [data-v="countries"]');
    await page.waitForFunction(() => document.querySelectorAll('#prices-reads .cy-chip').length > 1);
    const countryCount = await page.$$eval('#prices-reads .cy-chip', els => els.length);
    await page.click('#prices-reads [data-c="nz"]');
    assert.equal(await page.$$eval('#prices-reads .cy-chip', els => els.length), countryCount - 1, 'a legend country can be removed without its value card');
    await page.select('#prices-reads .cy-pick', 'nz');
    assert.equal(await page.$$eval('#prices-reads .cy-chip', els => els.length), countryCount, 'a legend country can be added again');
    checks += 2;

    /* NOM outlook: click the actual measure switch, verify totals remain actual-only, then return
       to Growth for the two sourced overlay lanes and their per-source tooltip labels. */
    await page.click('#pop-view [data-v="sums"]');
    await page.waitForFunction(() => document.querySelector('#pop-view [data-v="sums"]').getAttribute('aria-checked') === 'true');
    const totals = await page.evaluate(() => ({ reads: document.querySelector('#population-reads').textContent, head: document.querySelector('#population-h').textContent }));
    assert.doesNotMatch(totals.reads, /ABS leading|Budget forecast/);
    assert.match(totals.head, /Australia’s population is/); checks += 2;
    await page.click('#pop-view [data-v="change"]');
    await page.waitForFunction(() => document.querySelector('#pop-view [data-v="change"]').getAttribute('aria-checked') === 'true' && document.querySelector('#population-reads').textContent.includes('ABS leading'));
    const population = await page.evaluate(() => {
      const data = JSON.parse(document.querySelector('#dawn-data').textContent);
      const lanes = data.population.lanes;
      return {
        head: document.querySelector('#population-h').textContent,
        reads: [...document.querySelectorAll('#population-reads > span')].map(el => el.textContent.trim()),
        legendDashes: document.querySelectorAll('#population-reads > span > i.dash').length,
        note: document.querySelector('#population-src').textContent,
        aria: document.querySelector('#population-svg').getAttribute('aria-label'),
        dashes: [...document.querySelectorAll('#population-svg path')].map(el => getComputedStyle(el).strokeDasharray).filter(value => value && value !== 'none'),
        table: document.querySelector('#population-table').textContent,
        ids: lanes.map(lane => lane.id),
        leading: lanes.find(lane => lane.id === 'nomAbsLeading'),
        treasury: lanes.find(lane => lane.id === 'nomTreasuryForecast'),
        latestActualMigration: lanes.find(lane => lane.id === 'nom').dates.at(-1),
        popTotalsEnd: data.population.sums[0].dates.at(-1),
        width: document.documentElement.scrollWidth,
      };
    });
    assert.deepEqual(population.ids, ['t', 'ni', 'nom', 'nomAbsLeading', 'nomTreasuryForecast']);
    assert.equal(population.latestActualMigration, '2026-06-30');
    assert.equal(population.popTotalsEnd, '2026-06-30');
    assert.equal(population.leading.basis[0].nomPeople, 254400);
    assert.equal(population.leading.basis[0].quarterlyNomPeople, 53930);
    assert.deepEqual(population.treasury.basis.map(row => row.denominatorThousands), [27614, 28012, 28364, 28700, 29036]);
    assert.deepEqual(population.reads, ['All', 'Natural', 'Migration', 'ABS leading', 'Budget forecast'], 'population legend is a simple, accurate colour key');
    assert.ok(population.legendDashes >= 2, 'dotted projections retain dashed legend markers');
    assert.match(population.note, /early ABS modelling, not an official NOM result/);
    assert.match(population.note, /53,930/);
    assert.match(population.note, /Budget forecasts, not targets/);
    assert.match(population.note, /derived, not published as a rate/);
    assert.match(population.aria, /ABS leading migration indicator and Treasury Budget migration forecasts/);
    assert.match(population.table, /ABS leading indicator \(derived rate\)/);
    assert.ok(population.dashes.length >= 2, 'NOM outlook has rendered dashed line styles');
    assert.match(population.head, /^Population growth is/);
    assert.ok(population.width <= width, `NOM outlook causes horizontal overflow at ${width}`); checks += 18;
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
/* reached only when every check has passed: Chrome's helpers can hold its output pipes open after it
   closes, which would keep the finished test running */
process.exit(0);
