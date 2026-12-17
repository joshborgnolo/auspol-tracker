import assert from "node:assert/strict";
import puppeteer from "puppeteer-core";
import { read76ToWin, WIN76_DEPENDENCIES, WIN76_BASE, WIN76_POLLS } from "./76to-win-engine.mjs";
import { SOURCE_BY_ID, readSource } from "./external-seat-model-readers.mjs";

async function fetchText(url) {
  let last;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(35_000) });
      if (!response.ok) throw new Error(`76toWin: HTTP ${response.status} for ${url}`);
      const content = await response.text();
      if (!response.url.startsWith("https://76towin.com.au/")) throw new Error("76toWin: unexpected source host");
      return content;
    } catch (error) { last = error; }
  }
  throw last;
}

const [base, polls, scripts] = await Promise.all([
  fetchText(WIN76_BASE).then(JSON.parse),
  fetchText(WIN76_POLLS).then(JSON.parse),
  Promise.all(WIN76_DEPENDENCIES.map(async ([name, url]) => [name, await fetchText(url)])),
]);
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage();
  const tally = await read76ToWin(page, { scripts, base: base.next, polls });
  assert.equal(Object.values(tally).reduce((total, seats) => total + seats, 0), 150);
  assert.ok(Number.isFinite(tally.ALP));
  assert.ok(Number.isFinite(tally.LIB));
  assert.ok(Number.isFinite(tally.NAT));
  assert.ok(Number.isFinite(tally.ON));
  assert.ok(Number.isFinite(tally.GRN));
  assert.ok(Number.isFinite(tally.OTH));
  assert.ok(Number.isFinite(tally.IND));

  const projection = readSource(SOURCE_BY_ID.get("76-to-win"), {
    tally, inputThrough: polls.polls[0].end, publishedAt: polls.updated,
    sourceVersions: { engine: WIN76_DEPENDENCIES.at(-1)[1], base: WIN76_BASE, polls: WIN76_POLLS },
  });
  const coalition = projection.statistics[0].parties.find((part) => part.canonical === "LNP");
  assert.equal(coalition.seats, tally.LIB + tally.NAT);
  assert.deepEqual(coalition.components, [
    { label: "Liberal", seats: tally.LIB },
    { label: "Nationals", seats: tally.NAT },
  ]);
  assert.equal(projection.statistics[0].sum, 150);
  assert.equal(projection.proof.method, "publisher-engine");
  await assert.rejects(read76ToWin(page, { scripts, base: null, polls }), /invalid next-election model inputs/);
  await assert.rejects(read76ToWin(page, { scripts, base: base.next, polls: { polls: [] } }), /missing polling-average data/);
  await assert.rejects(read76ToWin(page, {
    scripts: scripts.map(([name, source]) => [name, name === "Swing" ? "do not expected source" : source]),
    base: base.next,
    polls,
  }), /unexpected Swing engine response/);
  console.log("PASS: 76toWin live publisher engine, 150-seat totals, component splits and guard failures");
} finally {
  await browser.close();
}
