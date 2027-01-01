#!/usr/bin/env node
/* Polls page, Direction: an opened poll says the question its reading answered (owner, 20 Dec 2026), from
   the reading's own record or its house's published question, with none across a span the National mood
   guide calls unverified; and no note sits under the facet selector on a past term. Also the Direction and voting intention headings. */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { settled } from "./polls-settled.mjs";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
if (!CHROME) throw new Error("No Chrome executable found; set CHROME for the direction-question regression");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname), absolute = path.join(ROOT, pathname.endsWith("/") ? pathname + "index.html" : pathname);
  if (!absolute.startsWith(ROOT) || !fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) { res.writeHead(404); res.end(); return; }
  res.setHeader("Content-Type", MIME[path.extname(absolute)] || "application/octet-stream");
  fs.createReadStream(absolute).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const MORGAN = "Generally speaking, do you feel that things in Australia are heading in the right direction or would you say things are seriously heading in the wrong direction?";
const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox"] });
try {
  const page = settled(await browser.newPage()), errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.setViewport({ width: 390, height: 714 });
  await page.goto(`http://127.0.0.1:${server.address().port}/polls/?facet=direction`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.body.dataset.f === "direction" && document.querySelectorAll("#list tr.poll").length > 10);
  const heading = () => page.evaluate(() => [document.querySelector("#measure").textContent.trim(), document.querySelector("#method-key").textContent.trim()]);
  assert.deepEqual(await heading(), ["National direction (%)", "Share believing Australia is heading in the right or wrong direction (and the share unsure)"], "the Direction title and subtitle");
  const opened = (prefix) => page.evaluate((key) => {
    const row = [...document.querySelectorAll("#list tr.poll")].find((r) => r.dataset.poll.startsWith(key));
    if (!row) return null;
    row.querySelector(".expand").click();
    const det = document.getElementById(row.querySelector(".expand").getAttribute("aria-controls"));
    return { q: det.querySelector(".dir-q")?.textContent || null, text: det.textContent };
  }, prefix);
  const morgan = await opened("roy-morgan-");
  assert.ok(morgan, "a current-term Roy Morgan direction reading is listed");
  assert.equal(morgan.q, `Question: “${MORGAN}”`, "Roy Morgan's published question sits under its reading");
  const sec = await opened("sec-newgate-");
  assert.ok(sec?.q?.endsWith("” (The Australia item is used.)"), "SEC Newgate's note on which item is used stays outside the quotation");
  const spectre2025 = await opened("spectre-strategy-2025-");
  assert.ok(spectre2025, "a 2025 Spectre Strategy reading is listed");
  assert.equal(spectre2025.q, null, "no question where the guide calls Spectre's 2025 wording unverified");
  const spectre2026 = await opened("spectre-strategy-2026-");
  assert.match(spectre2026?.q || "", /^Question: “In your view, is Australia heading/, "Spectre's 2026 readings carry its question");
  console.log("PASS: current-term direction readings carry their questions, none where unverified");

  await page.select("#cycle", "2022");
  await page.waitForFunction(() => document.querySelector("#cycle").value === "2022" && document.querySelectorAll("#list tr.poll").length > 5);
  assert.ok(await page.$eval("#fdek", (el) => el.hidden && !el.textContent.trim()), "no note sits under the facet selector on a past term");
  const fresh2024 = await opened("2022|direction|Freshwater|2024-");
  assert.ok(fresh2024, "a 2024 Freshwater reading is listed");
  assert.equal(fresh2024.q, null, "no question where the guide calls Freshwater's 2023–24 wording unverified");
  const oldMorgan = await opened("2022|direction|Roy Morgan|");
  assert.equal(oldMorgan?.q, `Question: “${MORGAN}”`, "past-term Roy Morgan readings carry the question too");
  console.log("PASS: past-term direction questions and no facet note");
  await page.select("#cycle", "2019");
  await page.waitForFunction(() => document.querySelector("#cycle").value === "2019" && document.body.dataset.f === "direction" && document.querySelectorAll("#list tr.poll").length > 5);
  const essential = await opened("2019|direction|Essential|2022-02-");
  assert.equal(essential?.q, "Question: “In general, would you say that Australia is heading in the right direction or is it off on the wrong track?”", "a reading's own recorded wording beats the house's current one");
  assert.equal((essential.text.match(/off on the wrong track/g) || []).length, 1, "the question is not repeated in the note");
  console.log("PASS: a reading's own wording (Essential, Feb 2022)");
  /* voting intention's subtitle: the next-election and all-terms views, and a past term with its election results (1943's has no earlier one) */
  const PRIMARY = "Share of lower-house first preferences were an election held now";
  for (const [cycle, wanted] of [["current", PRIMARY + ", and the previous election result"], ["all", PRIMARY], ["1940", PRIMARY + ", and the eventual election result"], ["2022", PRIMARY + ", and the previous and eventual election results"]]) {
    await page.goto(`http://127.0.0.1:${server.address().port}/polls/?facet=primary`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.body.dataset.f === "primary" && document.querySelectorAll("#list tr.poll").length > 5);
    if (cycle !== "current") {
      await page.select("#cycle", cycle);
      await page.waitForFunction((c) => document.body.dataset.term === c && document.querySelector("#list tr.poll") && !document.querySelector("#list").textContent.includes("Loading historical"), {}, cycle);
    }
    assert.equal(await page.$eval("#method-key", (el) => el.textContent.trim()), wanted, `${cycle}: the voting intention subtitle (owner, 20 Dec 2026)`);
  }
  console.log("PASS: voting intention subtitles by view");
  assert.deepEqual(errors, [], "no page errors");
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
