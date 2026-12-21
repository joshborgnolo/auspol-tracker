#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CHROME = process.env.CHROME || (os.platform() === "darwin" ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : "/usr/bin/google-chrome");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png" };
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  let file = pathname.endsWith("/") ? pathname + "index.html" : pathname;
  if (!path.extname(file)) file += "/index.html";
  const absolute = path.join(ROOT, file);
  if (!absolute.startsWith(ROOT + path.sep) || !fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) { res.writeHead(404); res.end(); return; }
  res.setHeader("Content-Type", MIME[path.extname(absolute)] || "application/octet-stream");
  fs.createReadStream(absolute).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox"] });
const settle = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const TITLES = ["Generation by gender", "Generation by home ownership", "Generation by financial stress"];
const COUNTS = [8, 12, 16];
const EXPECTED = { ALP: "38", "L/NP": "13", GRN: "29", ON: "9", OTH: "11" };

function checkTables(tables, renderer) {
  assert.ok(tables, `${renderer}: the subgroup section exists`);
  assert.deepEqual(tables.map((t) => t.title), TITLES, `${renderer}: all three joint cuts, in report order`);
  assert.deepEqual(tables.map((t) => t.rows.length), COUNTS, `${renderer}: all 36 subgroup rows are rendered`);
  const row = tables[1].rows.find((r) => r.cohort === "Gen Z" && r.label === "Renting and other");
  assert.ok(row, `${renderer}: the Gen-Z renters-by-tenure row is present`);
  assert.deepEqual(row.values, EXPECTED, `${renderer}: figures stay with their party columns`);
  const stress = tables[2].rows.find((r) => r.cohort === "Boomers" && r.label === "No stress at all");
  assert.ok(stress, `${renderer}: the generation-by-financial-stress cells are populated`);
}

const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
try {
  const legacy = await browser.newPage();
  const legacyErrors = [];
  legacy.on("pageerror", (e) => legacyErrors.push(String(e)));
  await legacy.setViewport({ width: 1440, height: 1000 });
  await legacy.goto(`${base}/old/allpolls/`, { waitUntil: "networkidle0", timeout: 90000 });
  await legacy.waitForSelector(".rd-ap-table", { timeout: 30000 });
  await legacy.evaluate(() => window.AP.openPoll("RedBridge/Accent|2025-11-26", "demographics", "the subgroup test"));
  await legacy.waitForSelector(".rd-ap-open .rd-apd-sg", { timeout: 10000 });
  const readLegacy = () => legacy.evaluate(() => {
    const section = document.querySelector(".rd-ap-open .rd-apd-sg");
    if (!section) return null;
    const tables = [...section.querySelectorAll(".rd-apd-on25-set table")].map((table) => {
      const headers = [...table.querySelectorAll("thead th")].slice(1).map((n) => n.textContent.trim());
      const rows = [];
      let cohort = "";
      for (const tr of table.querySelectorAll("tbody tr")) {
        if (tr.classList.contains("rd-apd-on25-loc")) { cohort = tr.textContent.trim(); continue; }
        const label = tr.querySelector("th[scope=row]")?.textContent.trim();
        if (!label) continue;
        const cells = [...tr.querySelectorAll("td")].map((n) => n.textContent.trim());
        rows.push({ cohort, label, values: Object.fromEntries(headers.map((h, i) => [h, cells[i]])) });
      }
      return { title: table.querySelector("caption").textContent.trim(), rows };
    });
    const text = section.parentElement.textContent;
    return { tables, order: [text.indexOf("The vote by group"), text.indexOf("The vote by subgroup")] };
  });
  const legacyReading = await readLegacy();
  checkTables(legacyReading.tables, "legacy");
  assert.ok(legacyReading.order[0] >= 0 && legacyReading.order[0] < legacyReading.order[1], "legacy: subgroup follows the pre-existing group block");
  assert.ok(await overflow(legacy), "legacy: desktop ledger adds no document-level horizontal overflow");
  for (const width of [390, 320]) {
    await legacy.setViewport({ width, height: 900 });
    await settle(250);
    assert.ok(await readLegacy(), `legacy: subgroup remains available at ${width}px`);
    assert.ok(await overflow(legacy), `legacy: no document-level horizontal overflow at ${width}px`);
  }
  await legacy.setViewport({ width: 1440, height: 1000 });
  await legacy.evaluate(() => {
    const p = window.AUSPOL.individualPolls.find((q) => q.grp && q.grp.d && !q.grp.sg);
    window.AP.openPoll(p.pollster + "|" + p.released, "demographics", "the subgroup test");
  });
  await settle(700);
  assert.equal(await legacy.$(".rd-ap-open .rd-apd-sg"), null, "legacy: polls without joint cuts do not gain the subsection");
  assert.deepEqual(legacyErrors, [], "legacy: no page errors");
  await legacy.close();

  const dawn = await browser.newPage();
  const dawnErrors = [];
  dawn.on("pageerror", (e) => dawnErrors.push(String(e)));
  await dawn.setViewport({ width: 1440, height: 1000 });
  await dawn.goto(`${base}/polls/?facet=demographics`, { waitUntil: "networkidle0", timeout: 90000 });
  await dawn.waitForSelector("#p-redbridge-accent-2025-11-26 .expand", { timeout: 30000 });
  await dawn.click("#p-redbridge-accent-2025-11-26 .expand");
  await dawn.waitForSelector("#p-redbridge-accent-2025-11-26 + tr.extra .tb.sg", { timeout: 10000 });
  const readDawn = () => dawn.evaluate(() => {
    const section = document.querySelector("#p-redbridge-accent-2025-11-26")?.nextElementSibling;
    if (!section || !section.classList.contains("extra")) return null;
    const tables = [...section.querySelectorAll(".tb.sg")].map((table) => {
      const headers = [...table.querySelectorAll("thead th")].slice(1).map((n) => n.textContent.trim());
      const rows = [];
      let cohort = "";
      for (const tr of table.querySelectorAll("tbody tr")) {
        if (tr.classList.contains("sgg")) { cohort = tr.textContent.trim(); continue; }
        const label = tr.children[0]?.textContent.trim();
        if (!label) continue;
        const cells = [...tr.querySelectorAll("td")].slice(1).map((n) => n.textContent.trim());
        rows.push({ cohort, label, values: Object.fromEntries(headers.map((h, i) => [h, cells[i]])) });
      }
      return { title: table.querySelector("caption").textContent.trim(), rows };
    });
    const text = section.parentElement.textContent;
    return { tables, order: [text.indexOf("The vote by group"), text.indexOf("The vote by subgroup")] };
  });
  const dawnReading = await readDawn();
  checkTables(dawnReading.tables, "Dawn");
  assert.ok(dawnReading.order[0] >= 0 && dawnReading.order[0] < dawnReading.order[1], "Dawn: subgroup follows the pre-existing group block");
  assert.ok(await overflow(dawn), "Dawn: desktop ledger adds no document-level horizontal overflow");
  for (const width of [390, 320]) {
    await dawn.setViewport({ width, height: 900 });
    await settle(250);
    assert.ok(await readDawn(), `Dawn: subgroup remains available at ${width}px`);
    assert.ok(await overflow(dawn), `Dawn: no document-level horizontal overflow at ${width}px`);
  }
  await dawn.setViewport({ width: 1440, height: 1000 });
  const other = await dawn.evaluate(() => [...document.querySelectorAll("#list tr.poll")]
    .find((row) => row.id !== "p-redbridge-accent-2025-11-26")?.id.slice(2));
  assert.ok(other, "Dawn: another demographic poll exists for the absent-subgroup check");
  await dawn.click(`#p-${other} .expand`);
  await settle(300);
  assert.equal(await dawn.$(`#d-${other} .tb.sg`), null, "Dawn: polls without joint cuts do not gain the subsection");
  assert.deepEqual(dawnErrors, [], "Dawn: no page errors");
  await dawn.close();
  console.log("PASS: November 2025 RedBridge joint subgroups appear below the vote by group in both poll ledgers");
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
