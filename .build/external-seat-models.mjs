import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import puppeteer from "puppeteer-core";
import { writeJsonAtomic } from "./atomic-write.mjs";
import { assessModelFreshness, buildEnsembleMedian, loadDoc, mergeEnsembleMedian, mergeStore, stat, textOf, weekOf } from "./external-seat-model-lib.mjs";
import { SOURCES, SOURCE_BY_ID, readSource, sourceSupportedOn, isNavigationTimeout } from "./external-seat-model-readers.mjs";
import { read76ToWin, WIN76_BASE, WIN76_POLLS, WIN76_DEPENDENCIES } from "./76to-win-engine.mjs";

const args = process.argv.slice(2);
const APPLY = args.includes("--apply");
const arg = (name) => args.includes(name) ? args[args.indexOf(name) + 1] : null;
const ONLY = new Set((arg("--only") || "").split(",").filter(Boolean));
const FIXTURE = arg("--fixtures");
const OUT = arg("--out") || process.env.OUT_JSON || "data/external-seat-models.json";
const NOW = new Date(arg("--now") || Date.now());
if (Number.isNaN(NOW.getTime())) throw new Error(`invalid --now: ${arg("--now")}`);
const selected = SOURCES.filter((source) => !ONLY.size || ONLY.has(source.id));
for (const id of ONLY) if (!SOURCE_BY_ID.has(id)) throw new Error(`unknown source --only ${id}`);
const sources = selected.filter((source) => sourceSupportedOn(source, process.platform));
const manualOnly = selected.filter((source) => !sourceSupportedOn(source, process.platform)).map((source) => source.id);
const CAPTURE = arg("--capture-fixtures");

function capture(source, value) {
  if (!CAPTURE) return;
  mkdirSync(CAPTURE, { recursive: true });
  const text = typeof value === "string" ? value.replace(/[ \t]+$/gm, "") : JSON.stringify(value, null, 2) + "\n";
  writeFileSync(join(CAPTURE, `${source.id}.txt`), text);
}

const UA = "Mozilla/5.0 (auspol-tracker external-seat-model snapshots; github.com/joshborgnolo/auspol-tracker)";

async function fetchRemote(url, { binary = false, retries = 3, headers = {}, redirect = "follow" } = {}) {
  let last;
  for (let i = 0; i < retries; i++) {
    try {
      const response = await fetch(url, {
        headers: {
          "user-agent": UA,
          accept: binary ? "image/*,*/*;q=0.8" : "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
          ...headers,
        },
        signal: AbortSignal.timeout(35_000),
        redirect,
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return binary ? Buffer.from(await response.arrayBuffer()) : response.text();
    } catch (error) { last = error; }
  }
  throw new Error(`${url}: ${last?.message || "fetch failed"}`);
}

function browserExecutable() {
  if (process.env.CHROME) return process.env.CHROME;
  const candidates = [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ];
  return candidates.find(existsSync) || "/usr/bin/google-chrome";
}

let browser;
async function getBrowser() {
  if (!browser) browser = await puppeteer.launch({ executablePath: browserExecutable(), headless: true, defaultViewport: { width: 1440, height: 1000 } });
  return browser;
}

async function applyPreset(page, source) {
  if (source.preset !== "civic") return;
  const clicked = await page.evaluate(() => {
    const button = [...document.querySelectorAll("button")].find((el) => el.textContent.trim().startsWith("Apply Polling Avg"));
    if (!button) return false;
    button.click();
    return true;
  });
  if (!clicked) throw new Error("CivicBallot: current-polling button missing");
  await page.waitForFunction(() => !document.body.innerText.includes("0.0% (Current Baseline)"), { timeout: 10_000 });
}

async function browserText(source) {
  const page = await (await getBrowser()).newPage();
  try {
    if (source.transport === "fetched-dom") {
      const html = await fetchRemote(source.url);
      await page.setRequestInterception(true);
      page.on("request", (request) => {
        if (request.url() === source.url) request.respond({ status: 200, contentType: "text/html; charset=utf-8", body: html });
        else request.continue();
      });
    }
    await page.goto(source.url, { waitUntil: "domcontentloaded", timeout: 45_000 });
    await page.waitForNetworkIdle({ idleTime: 1200, timeout: 15_000 }).catch(() => {});
    await page.waitForFunction(() => {
      const text = document.body?.innerText || "";
      return !text.includes("Loading report") && !text.includes("Loading…");
    }, { timeout: 45_000, polling: 500 }).catch(() => {});
    if (source.readyText) {
      const expected = Array.isArray(source.readyText) ? source.readyText : [source.readyText];
      await page.waitForFunction((parts) => parts.every((part) => document.body.innerText.includes(part)),
        { timeout: 35_000, polling: 500 }, expected).catch(async () => {
          // A long render can consume the wait timeout before its predicate is evaluated.
          const rendered = await page.evaluate((parts) => parts.every((part) => document.body.innerText.includes(part)), expected).catch(() => false);
          if (!rendered) throw new Error(`${source.name}: expected model block "${expected.join(" and ")}" never rendered`);
        });
    }
    await applyPreset(page, source);
    return await page.evaluate(() => document.body.innerText.replace(/\r/g, ""));
  } finally { await page.close(); }
}

async function ocrRows(image, imagePath) {
  const result = [];
  const args = [join(process.cwd(), ".build", "ocr-image.swift"), imagePath, "1", "fast"];
  const run = spawnSync("xcrun", ["swift", ...args], { encoding: "utf8", timeout: 90_000 });
  if (run.status !== 0) throw new Error(`Vision OCR: ${run.stderr || run.stdout}`);
  result.push(...JSON.parse(run.stdout));
  const tesseract = spawnSync("tesseract", ["stdin", "stdout", "--psm", "11", "tsv"], { input: image, encoding: "utf8", timeout: 90_000 });
  if (tesseract.status === 0) {
    const lines = tesseract.stdout.split("\n").filter((line) => line.startsWith("5\t"));
    for (const line of lines) {
      const column = line.split("\t");
      if (!column[11]?.trim()) continue;
      result.push({ x: (+column[7] + +column[8] / 2) / 3277, y: (+column[9] + +column[10] / 2) / 4096, text: column[11].trim(), engine: "tesseract" });
    }
  }
  return result;
}

async function sixNewsContext() {
  const ids = [];
  const discoveryErrors = [];
  for (const url of ["https://www.teapaw.org/AusPoll6", "https://bird.makeup/users/auspoll6"]) {
    try {
      const profile = await fetchRemote(url);
      ids.push(...[...profile.matchAll(/\/(?:users\/)?auspoll6\/status(?:es)?\/(\d+)/gi)].map((m) => m[1]));
    } catch (error) { discoveryErrors.push(error.message); }
  }
  let tweet;
  for (const id of [...new Set(ids)].slice(0, 20)) {
    const candidate = JSON.parse(await fetchRemote(`https://api.fxtwitter.com/AusPoll6/status/${id}`)).tweet;
    if (candidate && /FEDERAL SEAT ESTIMATE/i.test(candidate.text)) { tweet = candidate; break; }
  }
  if (!tweet) throw new Error(`6 News: no federal seat-estimate post in public profiles (${ids.length} statuses; ${discoveryErrors.join("; ")})`);
  const photo = tweet.media?.photos?.[0];
  if (!photo?.url) throw new Error("6 News: estimate post has no original image");
  const temp = mkdtempSync(join(tmpdir(), "external-seat-models-"));
  try {
    const image = await fetchRemote(photo.url, { binary: true });
    const path = join(temp, "estimate.jpg");
    writeFileSync(path, image);
    const rows = await ocrRows(image, path);
    return {
      ocrRows: rows,
      originalUrl: tweet.url,
      publishedAt: new Date(tweet.created_at).toISOString(),
      image: photo.url,
      imageSha256: createHash("sha256").update(image).digest("hex"),
      periodLabel: tweet.text.match(/aggregate to\s+([^:)]+)/i)?.[1]?.trim() || null,
      ocrProof: rows.filter((r) => r.y >= 0.10 && r.y <= 0.49).map((r) => ({ x: r.x, y: r.y, text: r.text, engine: r.engine || "vision" })),
    };
  } finally { rmSync(temp, { recursive: true, force: true }); }
}

function fixtureContext(source) {
  const path = `${FIXTURE}/${source.id}.txt`;
  if (!existsSync(path)) throw new Error(`fixture missing: ${path}`);
  const text = readFileSync(path, "utf8");
  if (source.mode === "plain-json" || source.mode === "licensed-api" || source.mode === "publisher-engine") {
    if (source.mode === "publisher-engine") return JSON.parse(text);
    const parsed = JSON.parse(text);
    return source.mode === "licensed-api" ? parsed : { payload: parsed.payload || parsed };
  }
  if (source.mode === "on-the-margins") return JSON.parse(text);
  if (source.mode === "six-news") {
    const value = JSON.parse(text);
    return { ocrRows: value.rows, ...value };
  }
  if (source.mode === "demosau") return { poll: JSON.parse(text) };
  return text;
}

async function collect(source) {
  const context = {};
  if (source.mode === "on-the-margins") {
    const html = await fetchRemote(source.url);
    Object.assign(context, {
      text: textOf(html),
      stateTable: html.match(/<div data-fl-panel="state"[^>]*>[\s\S]*?<\/table>/)?.[0] || "",
    });
    capture(source, context);
    return readSource(source, context.text, context);
  } else if (source.mode === "plain" || source.mode === "browser") {
    const text = source.mode === "plain" ? textOf(await fetchRemote(source.url)) : await browserText(source);
    capture(source, text);
    return readSource(source, text, context);
  } else if (source.mode === "plain-json") {
    const html = await fetchRemote(source.url);
    const match = html.match(/<script\s+type="application\/json"\s+id="data">([\s\S]*?)<\/script>/i);
    if (!match) throw new Error("Stephen Oates: forecast JSON script not found");
    const parsed = JSON.parse(match[1]);
    context.payload = parsed;
    const published = html.match(/<meta name="forecast-date" content="([^"]+)"/i);
    context.publishedAt = published?.[1] || parsed.generated || null;
    capture(source, context);
    return readSource(source, parsed, context);
  } else if (source.mode === "licensed-api") {
    const credential = process.env[source.apiTokenEnv];
    if (!credential?.trim()) throw new Error(`${source.name}: ${source.apiTokenEnv} is not configured; authorised API access is required, never a browser-check workaround`);
    const text = await fetchRemote(source.apiUrl, {
      headers: {
        Authorization: `Bearer ${credential}`,
        "user-agent": "auspoltracker.com collector (contact: https://github.com/joshborgnolo/auspol-tracker)",
      },
      redirect: "error",
    });
    if (text.includes(credential)) throw new Error("Poliwave: configured credential appeared in a response; refusing to store it");
    context.payload = JSON.parse(text);
    capture(source, context.payload);
    return readSource(source, context.payload, context);
  } else if (source.mode === "publisher-engine") {
    const [baseData, pollData] = await Promise.all([
      fetchRemote(WIN76_BASE).then(JSON.parse),
      fetchRemote(WIN76_POLLS).then(JSON.parse),
    ]);
    const scripts = await Promise.all(WIN76_DEPENDENCIES.map(async ([name, url]) => [name, await fetchRemote(url)]));
    const page = await (await getBrowser()).newPage();
    try {
      context.engineInputs = { base: baseData.next, polls: pollData, scripts };
      context.tally = await read76ToWin(page, { scripts, base: baseData.next, polls: pollData });
      context.inputThrough = pollData.polls.map((poll) => poll.end).filter(Boolean).sort().at(-1) || null;
      context.publishedAt = pollData.updated || null;
      context.sourceVersions = {
        engine: WIN76_DEPENDENCIES.at(-1)[1],
        base: WIN76_BASE,
        polls: WIN76_POLLS,
      };
      capture(source, context);
      return readSource(source, context, context);
    } finally {
      await page.close();
    }
  } else if (source.mode === "demosau") {
    const data = JSON.parse(readFileSync(process.env.POLLS_JSON || "data/polls.json", "utf8"));
    const rows = (Array.isArray(data) ? data : data.polls).filter((poll) => poll.pollster === "DemosAU (MRP)" && poll.seats?.p);
    context.poll = rows.sort((a, b) => String(b.date).localeCompare(String(a.date)))[0] || null;
    capture(source, context.poll);
  } else if (source.mode === "six-news") {
    const found = await sixNewsContext();
    capture(source, { rows: found.ocrRows, ...found });
    Object.assign(context, found);
  }
  return readSource(source, context.poll, context);
}

const doc = loadDoc(OUT);
const registered = new Set(doc.sources.map((source) => source.id));
for (const source of SOURCES) {
  if (!registered.has(source.id)) {
    doc.sources.push({ id: source.id, name: source.name, site: source.url, model: source.model });
    registered.add(source.id);
  }
}
let changed = false;
const failures = [];
const stale = [];
const freshnessUnknown = [];
const medianOutcomes = [];
const summaries = [];
for (const source of sources) {
  let result;
  try {
    if (FIXTURE) {
      const context = fixtureContext(source);
      const input = source.mode === "demosau" ? context.poll : source.mode === "plain-json" ? context.payload : source.mode === "on-the-margins" ? context.text : context;
      result = readSource(source, input, context);
    } else {
      try {
        result = await collect(source);
      } catch (error) {
        if (source.mode !== "browser" || !isNavigationTimeout(error)) throw error;
        console.error(`${source.id}: one retry after ${error.message}`);
        result = await collect(source);
      }
    }
  } catch (error) {
    result = { error: error.message };
    failures.push({ source: source.id, error: error.message });
  }
  if (!result.error) {
    result.freshness = assessModelFreshness(result, source, NOW);
    medianOutcomes.push({ ...result, source: source.id, model: source.model });
  }
  const output = mergeStore(doc, { source, results: [result], collectedAt: NOW.toISOString(), now: NOW });
  if (JSON.stringify(output) !== JSON.stringify(doc)) changed = true;
  Object.assign(doc, output);
  if (result.error) console.error(`${source.id}: FAIL ${result.error}`);
  else if (result.freshness.status === "stale") {
    stale.push({ source: source.id, ...result.freshness });
    console.log(`${source.id}: STALE ${result.freshness.asOf} (${result.freshness.ageDays} days old; ${result.freshness.maxAgeDays}-day limit); new snapshot skipped`);
  } else {
    summaries.push(source.id);
    if (result.freshness.status === "unknown") {
      freshnessUnknown.push(source.id);
      console.log(`${source.id}: freshness UNVERIFIED (no usable input/publication date)`);
    }
    for (const item of result.statistics) console.log(`${source.id} ${item.type}: ${item.parties.map((party) => `${party.canonical} ${party.seats}${party.range ? ` [${party.range[0]}–${party.range[1]}]` : ""}`).join("; ")}${item.partial ? " (partial)" : ""}`);
  }
}
const ensembleMedian = buildEnsembleMedian(medianOutcomes, NOW);
const medianOutput = mergeEnsembleMedian(doc, ensembleMedian);
if (JSON.stringify(medianOutput) !== JSON.stringify(doc)) changed = true;
Object.assign(doc, medianOutput);
console.log(`Ensemble median: ${Object.entries(ensembleMedian.parties).map(([party, value]) => `${party} ${value.seats ?? "n/a"} (n=${value.n})`).join("; ")}`);
if (browser) await browser.close();
if (manualOnly.length) console.log(`Manual-only on this platform: ${manualOnly.join(", ")}; existing sourced history is retained`);
if (APPLY && changed) writeJsonAtomic(OUT, doc);
console.log("MODEL_STATUS " + JSON.stringify({
  changed, apply: APPLY, captured: summaries.length,
  failures: failures.map((f) => f.source), stale, freshnessUnknown, manualOnly, ensembleMedian, out: OUT, week: weekOf(NOW),
}));
if ((failures.length || manualOnly.length) && process.env.MODEL_REQUIRE_ALL === "1") process.exitCode = 2;
