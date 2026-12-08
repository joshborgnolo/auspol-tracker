import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { extname, join } from "node:path";
import puppeteer from "puppeteer-core";

const ROOT = process.env.BASE || fileURLToPath(new URL("../../", import.meta.url));
const MIME = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2" };
const server = createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  if (p.endsWith("/")) p += "index.html";
  try {
    const body = readFileSync(join(ROOT, p));
    res.writeHead(200, { "content-type": MIME[extname(p)] || "application/octet-stream" });
    res.end(body);
  } catch { res.writeHead(404); res.end("not found"); }
});
await new Promise((r) => server.listen(0, r));
let browser, failures = 0;
const ok = (condition, message) => {
  console.log(`${condition ? "ok" : "FAIL"} ${message}`);
  if (!condition) failures++;
};

try {
  browser = await puppeteer.launch({ executablePath: process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: "new", args: ["--no-sandbox"] });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewport({ width: 390, height: 844 });
  await page.goto(`http://127.0.0.1:${server.address().port}/polls-vs-results/`, { waitUntil: "networkidle0", timeout: 60000 });
  await page.waitForSelector('#pv-year option[value="1990"]', { timeout: 30000 });
  await page.$eval("#pv-year", (select) => {
    select.value = "1990";
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await page.waitForFunction(() => document.querySelectorAll("#primaries-table .poll-det-b").length === 4);
  const state = await page.evaluate(() => {
    const table = document.querySelector("#primaries-table");
    const position = [...table.querySelectorAll("thead th")].findIndex((th) => th.textContent.trim() === "2PP");
    return {
      rows: [...table.querySelectorAll("tbody tr")].filter((row) => row.querySelector(".poll-det-b")).map((row) => ({
        firm: row.querySelector(".poll-name")?.textContent.trim() || "",
        url: row.querySelector(".poll-name")?.href || "",
        primary: [...row.cells].slice(1, 4).map((cell) => cell.querySelector("b")?.textContent.trim()),
        twoParty: row.cells[position]?.querySelector("b")?.textContent.trim(),
      })),
      note: document.querySelector("#primaries-src")?.textContent || "",
    };
  });
  ok(state.rows.length === 4, "1990 is selectable with four sourced final-wave rows");
  const expected = [
    ["Morgan–Gallup", "40.0", "42.0", "18.0"],
    ["AGB McNair", "42.0", "41.0", "17.0"],
    ["Newspoll", "41.5", "39.5", "19.0"],
    ["Saulwick", "40.0", "39.0", "20.0"],
  ];
  for (const [firm, ...shares] of expected) {
    const row = state.rows.find((r) => r.firm.includes(firm));
    ok(!!row && JSON.stringify(row.primary) === JSON.stringify(shares), `${firm}: printed primaries, including Democrats in Other`);
    ok(row?.url.endsWith("/19900701-1.pdf"), `${firm}: pollster name links to the verified Morgan appendix`);
    ok(row?.twoParty === "–", `${firm}: missing national 2PP stays blank, not zero`);
  }
  ok(/Primaries only: these polls published no national 2PP\./.test(state.note) && state.note.includes("no 2PP has been inferred"), "the primary-only warning is rendered alongside the table");
  await page.$$eval("#primaries-table .poll-det-b", (buttons) => buttons.find((b) => b.dataset.k === "1990|Newspoll")?.click());
  await page.waitForSelector(".pm-pop:not([hidden])");
  const details = await page.$eval(".pm-pop", (el) => el.textContent.replace(/\s+/g, " ").trim());
  ok(details.includes("Fieldwork: 20–22 Mar") && details.includes("Sample: almost 2,000"), "Newspoll preserves sourced fieldwork and its textual approximate sample");
  ok(!details.includes("n = 2,000") && !details.includes("±"), "no exact sample or margin is fabricated from the approximate count");
  ok(errors.length === 0, "no browser errors: " + errors.join("; "));
} finally {
  if (browser) await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
if (failures) process.exitCode = 1;
else console.log("1990 primary-only browser probe: all OK");
