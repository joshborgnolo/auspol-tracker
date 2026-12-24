import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { settled } from "./polls-settled.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
assert(CHROME, "Set CHROME for the Freshwater poll-view regression");
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
let checks = 0;
const ok = (value, message) => { assert.ok(value, message); checks++; };
const includes = (text, value, message) => ok(text.includes(value), `${message}: missing ${JSON.stringify(value)}`);
const server = http.createServer((req, res) => {
  let file = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  if (file.includes("..")) { res.writeHead(400); res.end(); return; }
  if (file.endsWith("/")) file += "index.html";
  const source = path.join(ROOT, file);
  if (!fs.existsSync(source) || !fs.statSync(source).isFile()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "Content-Type": types[path.extname(source)] || "application/octet-stream" });
  fs.createReadStream(source).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const port = server.address().port;
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox", "--disable-background-networking"] });
const errors = [];
try {
  const page = settled(await browser.newPage());
  page.setDefaultTimeout(45000);
  page.on("pageerror", (error) => errors.push(String(error)));
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(`http://127.0.0.1:${port}/polls/`, { waitUntil: "networkidle0", timeout: 90000 });
  await page.waitForSelector("#cycle");
  const cycle = async (id) => {
    await page.select("#cycle", id);
    await page.waitForFunction(() => document.querySelector("tr.poll") && !document.querySelector("#list").textContent.includes("Loading historical"));
  };
  const facet = async (id) => {
    await page.$eval(`#tabs button[data-f=${id}]`, (button) => button.click());
    await page.waitForFunction((wanted) => document.body.dataset.f === wanted && document.querySelector("tr.poll"), {}, id);
  };
  const open = async (prefix) => {
    const key = await page.evaluate((wanted) => {
      const button = [...document.querySelectorAll("tr.poll")].find((row) => row.dataset.poll?.startsWith(wanted))?.querySelector("button.expand");
      if (!button) return null;
      button.click();
      return button.closest("tr").dataset.poll;
    }, prefix);
    ok(key && key.startsWith(prefix), `row exists with a stable wave key: ${prefix}`);
    await page.waitForFunction((wanted) => {
      const row = [...document.querySelectorAll("tr.poll")].find((r) => r.dataset.poll === wanted);
      return row?.nextElementSibling?.querySelector(".det")?.textContent.length > 0 && !row.nextElementSibling.hidden;
    }, {}, key);
    return page.evaluate((wanted) => {
      const row = [...document.querySelectorAll("tr.poll")].find((r) => r.dataset.poll === wanted);
      const detail = row.nextElementSibling;
      return {
        text: detail.textContent,
        sections: [...detail.querySelectorAll("h4")].map((h) => h.textContent),
        headings: [...detail.querySelectorAll(".det h3")].map((h) => h.textContent),
        links: [...detail.querySelectorAll("a")].map((a) => a.href),
        tables: [...detail.querySelectorAll("table")].map((table) => ({ head: table.querySelector("thead")?.textContent || "", rows: table.tBodies[0]?.rows.length || 0 })),
      };
    }, key);
  };

  await cycle("2022");
  await facet("issues");
  const historical = await page.evaluate(() => {
    const rows = [...document.querySelectorAll("tr.poll")];
    return rows.filter((row) => row.dataset.poll.startsWith("2022|issues|freshwater|")).map((row) => row.dataset.poll);
  });
  ok(historical.length === 16, `16 Freshwater waves carry ownership figures for the ledger`);
  ok(!historical.some((key) => key.includes("|2025-05|")), "the May 2025 wave printed only a best-leader table, with no figure for any ledger column, so the facet leaves it out");
  await page.$eval("#issue-mode", button => button.click());
  await page.waitForFunction(() => document.querySelector("#issue-measure").textContent.startsWith("Issue priorities ("));
  const priorityHistorical = await page.evaluate(() => {
    const rows = [...document.querySelectorAll("tr.poll")];
    return rows.filter((row) => row.dataset.poll.startsWith("2022|issues|freshwater|")).map((row) => row.dataset.poll);
  });
  ok(priorityHistorical.length === 10, `10 Freshwater waves asked issue priorities; ownership-only waves correctly stay out`);
  await page.$eval("#issue-mode", button => button.click());
  await page.waitForFunction(() => document.querySelector("#issue-measure").textContent === "Issue ownership (point lead)");
  await facet("primary");
  const jan = await open("2022|Freshwater Strategy|2025-01-19");
  ok(!jan.text.includes("Best to manage"), "the primary poll does not duplicate the source-wave issue batteries");
  includes(jan.text, "PM: 32 favourable, 50 unfavourable (net −18)", "Albanese favourability is shown verbatim");
  includes(jan.text, "Opposition: 36 favourable, 40 unfavourable (net −4)", "Dutton favourability is shown verbatim");
  includes(jan.text, "Preferred prime minister: PM 43, Opposition 43", "the existing 43–43 preferred-PM reading reaches the opened primary poll");

  await facet("issues");
  const janIssue = await open("2022|issues|freshwater|2025-01|2025-01-19");
  ok(janIssue.links.includes("https://datawrapper.dwcdn.net/4VjBV/1/dataset.csv"), "the issue-source wave links its own tabulated evidence");
  const management = janIssue.tables.find((table) => table.head.includes("Albanese-led Labor government"));
  ok(management && management.rows === 15, "the full 15-row management battery renders, not only the six summary issues");
  ok(!janIssue.tables.some((table) => table.head.includes("Issue% of respondents")), "the ownership view leaves the priority list to the priorities view");
  assert.deepEqual(janIssue.headings, ["Issue ownership (point lead)"], "the ownership view shows the ownership measure under one heading");
  ok(!janIssue.text.includes("Preferred prime minister:"), "the generic source-wave issue row does not borrow poll leadership");
  await page.$eval("#issue-mode", button => button.click());
  await page.waitForFunction(() => document.querySelector("#issue-measure").textContent.startsWith("Issue priorities"));
  const janPriorities = await open("2022|issues|freshwater|2025-01|2025-01-19");
  assert.deepEqual(janPriorities.headings, ["Issue priorities (top three)"], "the priorities view shows the priorities measure under one heading");
  includes(janPriorities.text, "The cost & standard of living73", "January 2025 salience is the source's 73%");
  const priorities = janPriorities.tables.filter((table) => table.head.includes("Issue% of respondents"));
  ok(priorities.length === 1 && priorities[0].rows === 16, "all 16 voter-priority rows render");
  ok(!janPriorities.tables.some((table) => table.head.includes("Albanese-led Labor government")), "the priorities view leaves the management battery to the ownership view");
  assert.deepEqual(janPriorities.sections, [], "a measure with one table carries its heading alone");
  await page.$eval("#issue-mode", button => button.click());
  await page.waitForFunction(() => document.querySelector("#issue-measure").textContent === "Issue ownership (point lead)");
  await cycle("current");
  await page.$eval("#issue-mode", button => button.click());
  await page.waitForFunction(() => document.querySelector("#issue-measure").textContent.startsWith("Issue priorities ("));
  const modernCounts = await page.evaluate(() => [...document.querySelectorAll("tr.poll")]
    .filter((row) => row.dataset.poll.startsWith("freshwater-")).map((row) => row.dataset.poll));
  ok(modernCounts.length === 5, "all five current Freshwater workbook waves have priority rows");
  const jan26 = await open("freshwater-2026-01-18");
  includes(jan26.text, "Albanese: 36.8 favourable, 46.2 unfavourable", "January 2026 favourability uses workbook precision");
  includes(jan26.text, "Albanese 45, Ley 32", "January 2026 preferred PM is visible");
  ok(jan26.tables.filter((table) => table.head.includes("Issue% of respondents")).every((table) => table.rows === 16), "January 2026 has both 16-row salience measures");
  ok(jan26.tables.some((table) => table.head.includes("Issue% of respondents") && table.rows === 16), "January 2026's pick-three and first-priority lists are both present");
  includes(jan26.text, "Single most important issue", "single priority is kept apart from pick-three");
  ok(!jan26.tables.some((table) => table.head.includes("Albanese-led Labor government")), "January 2026 does not borrow an unasked management battery");

  const april26 = await open("freshwater-2026-04-30");
  includes(april26.text, "Issue priorities (most important)", "April 2026's single-priority table is retained under its own heading");
  ok(!april26.text.includes("Please pick up to three"), "April 2026 does not invent the pick-three question it omitted");
  ok(!april26.tables.some((table) => table.head.includes("Larissa Waters and the Greens")), "the priorities view leaves the management table to the ownership view");
  await page.$eval("#issue-mode", button => button.click());
  await page.waitForFunction(() => document.querySelector("#issue-measure").textContent === "Issue ownership (point lead)");
  const april26Own = await open("freshwater-2026-04-30");
  const fiveParty = april26Own.tables.find((table) => table.head.includes("Larissa Waters and the Greens") && table.head.includes("Pauline Hanson and One Nation"));
  ok(fiveParty && fiveParty.rows === 15, "April 2026's full five-party management table renders");
  includes(april26Own.text, "Education & training32.78.221.917.219.9", "April 2026 management cells stay verbatim");
  includes(april26Own.text, "Neither / Unsure", "the printed neither/unsure option is retained");
  await page.$eval("#issue-mode", button => button.click());
  await page.waitForFunction(() => document.querySelector("#issue-measure").textContent.startsWith("Issue priorities ("));

  await facet("issues");
  const modernIssues = await page.evaluate(() => [...document.querySelectorAll("tr.poll")]
    .filter((row) => row.dataset.poll.startsWith("freshwater-")).map((row) => row.dataset.poll));
  ok(modernIssues.length === 5, "the Issues facet includes all five current Freshwater waves");
  assert.equal(errors.length, 0, `no page errors: ${errors.join("; ")}`);
  checks++;
  console.log(`freshwater poll views: ${checks} checks passed (historical/current issue tables, ratings, PPM and wave-aware expanded details)`);
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
