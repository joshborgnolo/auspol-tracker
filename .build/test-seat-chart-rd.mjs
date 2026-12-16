import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import puppeteer from "puppeteer-core";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const Babel = createRequire(import.meta.url)("./newtracker/vendor/babel-standalone.js");
const source = fs.readFileSync(path.join(ROOT, ".build/newtracker/assets/rd-allpolls.jsx"), "utf8");
const component = source.split("function RdMRPSeatChart({ seats, heading })")[1].split("\nfunction rdLgLines(")[0];
const ctx = vm.createContext({
  React: { createElement: (type, props, ...children) => ({ type, props: { ...props, children } }) },
  rdLgPrims: () => [["lnp", "L/NP"], ["onp", "ON"], ["alp", "ALP"], ["grn", "GRN"], ["oth", "OTH"]].map(([id, lab]) => ({ id, lab })),
  RD_AP_PRIM_META: {}, inkOf: (x) => x,
});
vm.runInContext(Babel.transform("function RdMRPSeatChart({ seats, heading })" + component + "\nglobalThis.RdMRPSeatChart=RdMRPSeatChart;", { presets: ["react"] }).code, ctx);
const text = (n) => typeof n === "string" || typeof n === "number" ? String(n) : Array.isArray(n) ? n.map(text).join(" ") : n?.props?.children ? text(n.props.children) : "";
const nodes = (n, out = []) => { if (!n) return out; if (Array.isArray(n)) n.forEach((x) => nodes(x, out)); else { out.push(n); if (n.props?.children) nodes(n.props.children, out); } return out; };
const dawn = JSON.parse(fs.readFileSync(path.join(ROOT, ".build/newtracker/assets/dawn-polls.json"), "utf8"));
const historical = dawn.polls.find((p) => p.h === "DemosAU (MRP)" && p.d === "2025-11-11");
assert.ok(historical, "November DemosAU MRP is present in the emitted data");
assert.equal(Object.values(historical.seats.p).reduce((sum, p) => sum + p.est, 0), 150, "all 150 seats, including Others 11, are present");
const chart = ctx.RdMRPSeatChart({ seats: historical.seats, heading: "Seats" });
assert.ok(chart && chart.props.className === "rd-mrp-chart", "November DemosAU gets a composition chart, not text");
const out = nodes(chart);
for (const seat of Object.values(historical.seats.p)) assert.ok(out.some((n) => n.type === "strong" && text(n) === String(seat.est)), `median ${seat.est} appears beneath the bar`);
for (const rangeOnly of dawn.polls.filter((p) => p.h === "DemosAU" && p.d === "2026-10-26" && p.seats?.rangeOnly)) {
  const ranges = ctx.RdMRPSeatChart({ seats: rangeOnly.seats });
  assert.ok(ranges, "range-only MRPs render composition bars rather than falling back to text");
  const rangeText = text(ranges).replace(/\s+/g, "");
  assert.ok(rangeText.includes("midpoint") && rangeText.includes("64–77"), "published bounds and the midpoint note survive the shared renderer");
}
const latestSource = fs.readFileSync(path.join(ROOT, ".build/newtracker/assets/rd-polls.jsx"), "utf8");
const latestCode = "const seatLine = (e) => {" + latestSource.split("const seatLine = (e) => {")[1].split("/* the Next column:")[0] + "\nglobalThis.seatLine=seatLine;";
ctx.plParties = [["lnp", "L/NP"], ["onp", "ON"], ["alp", "ALP"], ["grn", "GRN"], ["oth", "OTH"]];
vm.runInContext(Babel.transform(latestCode, { presets: ["react"] }).code, ctx);
const latest = ctx.seatLine({ poll: { pollster: "DemosAU (MRP)", seats: historical.seats } });
assert.equal(latest.props.className, "rd-pl-seats", "the Latest subrow takes the shared chart branch");
assert.ok(text(latest).includes("98") && text(latest).includes("11"), "Latest's November DemosAU child carries the same median counts");
console.log("PASS: November DemosAU and Latest share the composition component, folding Others correctly and preserving range fallbacks");

const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  let file = new URL(req.url, "http://localhost").pathname;
  if (file.endsWith("/")) file += "index.html";
  const full = path.join(ROOT, file);
  if (!full.startsWith(ROOT + path.sep) || !fs.existsSync(full) || !fs.statSync(full).isFile()) { res.writeHead(404); res.end(); return; }
  res.setHeader("Content-Type", types[path.extname(full)] || "application/octet-stream");
  fs.createReadStream(full).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: "new" });
try {
  for (const width of [1280, 390]) {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("requestfailed", (r) => console.log("REQUEST FAILED", r.url(), r.failure()?.errorText));
    page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") console.log("BROWSER " + m.type(), m.text().slice(0, 500)); });
    await page.setViewport({ width, height: 900 });
    await page.goto(`http://127.0.0.1:${server.address().port}/allpolls/?f=p`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => window.AP?.openPoll);
    await page.evaluate(() => window.AP.openPoll("DemosAU (MRP)|2025-11-11"));
    await page.waitForSelector(".rd-mrp-chart .rd-mrp-bar");
    const ledger = await page.$eval(".rd-mrp-chart", (el) => ({
      count: el.querySelectorAll(".rd-mrp-count").length,
      chartWidth: el.getBoundingClientRect().width,
      lineWidth: el.closest(".rd-ldg-lbody").getBoundingClientRect().width,
      text: el.textContent,
    }));
    assert.equal(ledger.count, 5, `${width}px: All-polls November has all five parties beneath its bar`);
    assert.ok(ledger.text.includes("98") && ledger.text.includes("11"), `${width}px: November's medians and Others are visible`);
    assert.ok(Math.abs(ledger.chartWidth - ledger.lineWidth) < 0.5, `${width}px: the shared chart fills its ledger line`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}px: no horizontal overflow`);
    assert.deepEqual(errors, [], `${width}px: no renderer errors in November's full chart`);
    await page.close();
  }
  console.log("PASS: November DemosAU expanded ledger and Latest MRP child row both render the full-width composition chart");
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
