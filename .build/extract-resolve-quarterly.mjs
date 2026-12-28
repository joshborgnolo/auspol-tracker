#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { clean, fetchText, melbourneMinute, writeAtomic } from "./extract-common.mjs";
import { parseLine } from "./resolve-rpm-csv.mjs";
import { dimsProblem, totalProblem } from "./crosstab-parse.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const LIB_MODE = !process.argv[1] || path.resolve(process.argv[1]) !== fileURLToPath(import.meta.url);
const POLLSTER = "Resolve (pooled)";
const ARTICLE = "https://www.smh.com.au/politics/federal/labor-loses-dad-vote-to-one-nation-while-women-turn-from-coalition-to-hanson-20261228-p61mji.html";
const PARTIES = { "Labor Party": "alp", "Liberal-National Coalition": "lnp", "Green": "grn", "One Nation": "onp", "Independents": "ind", "Others": "oth" };
const CHART_KIND = {
  "Male v Female vote": "gender",
  "Vote by age": "age",
  "Vote by income": "income",
};

const figureAfter = (text, printed, label) => {
  if (!text.includes(printed)) throw new Error(`Q4 national ${label}: exact publication sentence missing`);
  const before = text.slice(text.indexOf(printed) + printed.length);
  const match = /^[\s\S]{0,180}?(\d+) per cent/.exec(before);
  if (!match) throw new Error(`Q4 national ${label}: no percentage in cited clause`);
  return +match[1];
};

export function proseTotals(text) {
  const total = {
    alp: figureAfter(text, "By the December quarter of 2026, that primary vote was down to just", "alp"),
    lnp: figureAfter(text, "By the end of 2026, it had improved by just 1 point to", "lnp"),
    onp: figureAfter(text, "Pauline Hanson's party quadrupled its support among Australian voters this year. The populist party's climb from negligible 6 per cent support just after the last federal election to", "onp"),
  };
  if (!/by the December quarter, as Labor's economic woes increased, Taylor recovered 4 percentage points to end the year on 24 per cent\./i.test(text))
    throw new Error("Q4 Taylor preferred-PM sentence missing");
  if (!/down to 30 per cent in the December quarter of this year\./.test(text))
    throw new Error("Q4 Albanese preferred-PM sentence missing");
  if (!/One in four Australians want her to be prime minister/.test(text))
    throw new Error("Q4 Hanson preferred-PM sentence missing");
  return { total, ppm: { alb: 30, opp: 24, oppName: "Taylor", han: null } };
}

const valuesOf = (line) => line.includes("\t")
  ? line.split("\t").map((v) => v.trim()).filter((v) => v !== "")
  : Object.values(parseLine(line)).filter((v) => v !== "");
export function parseChart(csv, kind) {
  const headerLine = csv.replace(/\r/g, "").split("\n").find((line) => line.trim());
  const labels = valuesOf(headerLine);
  const period = labels.shift();
  if (period !== "2026 Oct - Dec") throw new Error(`${kind}: unexpected chart period ${period}`);
  const dims = {}, sources = {};
  for (const line of csv.replace(/\r/g, "").split("\n").filter((line) => line.trim()).slice(1)) {
    const cells = valuesOf(line), party = PARTIES[cells.shift()];
    if (!party) throw new Error(`${kind}: unknown party in ${cells[0]}`);
    const values = cells.map((cell) => {
      if (!/^\d{1,2}(?:\.\d+)?%$/.test(cell)) throw new Error(`${kind}: malformed percentage ${cell}`);
      return +cell.slice(0, -1);
    });
    if (values.length !== labels.length) throw new Error(`${kind}: ${labels.length} columns but ${values.length} figures`);
    labels.forEach((label, i) => { (dims[label] ??= {})[party] = values[i]; });
    sources[party] = values;
  }
  if (Object.keys(sources).length !== Object.keys(PARTIES).length) throw new Error(`${kind}: not all six printed parties are present`);
  const tidy = labels.map((g) => g.replace(/^Male$/, "Men").replace(/^Female$/, "Women")
    .replace(/^18-34 years$/, "18–34").replace(/^35-54 years$/, "35–54").replace(/^55\+ years$/, "55+"));
  const out = {};
  for (const [old, shares] of Object.entries(dims)) {
    const group = tidy[labels.indexOf(old)];
    const transformed = Object.fromEntries(Object.entries(shares).filter(([party]) => party !== "ind"));
    transformed.oth = shares.ind + shares.oth;
    out[group] = transformed;
    const sum = Object.values(transformed).reduce((a, b) => a + b, 0);
    if (Math.abs(100 - sum) > 3) throw new Error(`${kind} ${group}: shares sum ${sum}`);
  }
  return out;
}

export async function readQuarterly(ctx = {}) {
  const fetcher = ctx.fetchText ?? (async (url) => (await fetchText(url)).text);
  const html = await fetcher(ARTICLE);
  const text = clean(html);
  const ids = [...new Set([...html.matchAll(/configs\/graphic-embed\/(\d+)\.json/g)].map((m) => m[1]))];
  const dims = {}, sources = {};
  for (const id of ids) {
    const config = JSON.parse(await fetcher(`https://www.smh.com.au/interactive/hub/configs/graphic-embed/${id}.json`));
    const kind = CHART_KIND[config.config?.headline];
    if (!kind) continue;
    const item = (config.data || []).find((d) => /Survey Oct - Dec, 2026/.test(d.label));
    const dw = /datawrapper\.dwcdn\.net\/([A-Za-z0-9]+\/\d+)(?:\/|$)/.exec(item?.desktopGraphicSource || "");
    if (!dw) throw new Error(`${kind}: current-quarter Datawrapper chart missing`);
    const url = `https://datawrapper.dwcdn.net/${dw[1]}/dataset.csv`;
    dims[kind] = parseChart(await fetcher(url), kind);
    sources[kind] = url;
  }
  if (!["gender", "age", "income"].every((key) => dims[key])) throw new Error("not all three quarterly demographic tables were found");
  const { total, ppm } = proseTotals(text);
  const sampleMatch = /sample (?:size )?of 6750 people/.exec(text);
  if (!sampleMatch) throw new Error("quarterly sample of 6750 not stated in the article");
  if (!text.includes("and a 4 per cent primary vote for the Greens.")) throw new Error("Q4 high-income Greens chart/prose discrepancy could not be verified");
  const publishedUtc = /"datePublished":"(\d{4}-\d{2}-\d{2}T[\d:.]+Z)"/.exec(html)?.[1];
  if (!publishedUtc) throw new Error("article datePublished missing");
  const monthly = (ctx.polls ?? []).filter((p) => p.pollster === "Resolve" && p.date >= "2026-10-01" && p.date <= "2026-12-05");
  const expected = ["2026-10-10", "2026-11-07", "2026-12-05"];
  if (monthly.length !== 3 || monthly.map((p) => p.date).join() !== expected.join() || monthly.some((p) => p.sample !== 2250))
    throw new Error("quarter's three underlying monthly waves do not reconcile to the published pooled sample");
  const wave = {
    date: "2026-12-05", dateStart: monthly.find((p) => p.date === "2026-10-10").dateStart,
    published: melbourneMinute(new Date(publishedUtc)), pollster: POLLSTER,
    client: "SMH/The Age", sample: 6750,
    ...total, grn: null, ind: null, oth: null, tpp_alp: null, tpp_lnp: null,
    url: ARTICLE,
    releaseBundle: "resolve-2026-review",
  };
  const demoTotal = { ...total, grn: null, oth: null };
  if (totalProblem(demoTotal, wave) || dimsProblem(dims)) throw new Error("quarterly demographic guard failed");
  const storeWave = {
    date: wave.date, dateStart: wave.dateStart, published: wave.published,
    sample: 6750, article: ARTICLE, total: demoTotal,
    dims, sources, preferredPm: ppm,
    preferredPmNote: "The article says One Nation leader Pauline Hanson was preferred by 'one in four' Australians; no exact percentage is printed, so han is null.",
    sourceNotes: ["The bRo6W chart reports higher-income Greens 14; the article prose reports 4. The complete native chart supplies the stored table figure 14 and the discrepancy is retained here."],
  };
  return { wave, storeWave };
}

export async function run(overrides = {}) {
  const ctx = {
    pollsPath: path.join(ROOT, "data", "polls.json"),
    outPath: path.join(ROOT, "data", "resolve-quarterly.json"),
    writeFiles: !process.argv.includes("--check"),
    ...overrides,
  };
  const doc = JSON.parse(fs.readFileSync(ctx.pollsPath, "utf8"));
  const { wave, storeWave } = await readQuarterly({ fetchText: ctx.fetchText, polls: doc.polls });
  const previous = fs.existsSync(ctx.outPath) ? JSON.parse(fs.readFileSync(ctx.outPath, "utf8")) : { waves: [] };
  const reconciledPrevious = (previous.waves || []).map((w) => {
    if (w.date !== storeWave.date || w.preferredPm?.han !== 25) return w;
    return { ...w, preferredPm: { ...w.preferredPm, han: null }, preferredPmNote: storeWave.preferredPmNote, sourceNotes: storeWave.sourceNotes };
  });
  if (reconciledPrevious.some((w) => w.date === storeWave.date && JSON.stringify(w) !== JSON.stringify(storeWave)))
    throw new Error(`${storeWave.date}: live quarterly figures differ from the existing store`);
  const waves = [...reconciledPrevious.filter((w) => w.date !== storeWave.date), storeWave]
    .sort((a, b) => a.date.localeCompare(b.date));
  // the historical catalogue shares this file: keep every key this run does not write
  const store = {
    ...previous,
    _about: "Built by .build/extract-resolve-quarterly.mjs. Resolve Political Monitor quarterly pooled aggregates and complete published Datawrapper demographic tables; unpublished national primary cells are null rather than reconstructed from rounded monthly rows. Read by demographics.mjs; NO_AGG poll rows.",
    waves,
  };
  const out = JSON.stringify(store, null, 2) + "\n";
  const existed = doc.polls.some((p) => p.pollster === POLLSTER && p.date === wave.date);
  const ppmRecord = { date: wave.date, firm: POLLSTER, ...storeWave.preferredPm, extra: null, partial: true, threeWay: true };
  const existingPpm = (doc.ppm || []).find((p) => p.firm === POLLSTER && p.date === wave.date);
  let ppmCorrected = false;
  if (existingPpm && JSON.stringify(existingPpm) !== JSON.stringify(ppmRecord)) {
    const onlyMissingHanson = ["alb", "opp", "oppName", "han", "extra"].every((k) => k === "han" || existingPpm[k] === ppmRecord[k]);
    if (wave.date === "2026-12-05" && existingPpm.han === 25 && ppmRecord.han == null && onlyMissingHanson) {
      existingPpm.han = null;
      ppmCorrected = true;
    } else throw new Error(`${wave.date}: existing Resolve preferred-PM row changed`);
  }
  const existingWave = doc.polls.find((p) => p.pollster === POLLSTER && p.date === wave.date);
  let bundleAdded = false;
  if (existingWave && !existingWave.releaseBundle && wave.releaseBundle
      && JSON.stringify({ ...existingWave, releaseBundle: wave.releaseBundle }) === JSON.stringify(wave)) {
    existingWave.releaseBundle = wave.releaseBundle;
    bundleAdded = true;
  }
  if (existingWave && JSON.stringify(existingWave) !== JSON.stringify(wave))
    throw new Error(`${wave.date}: existing Resolve quarterly poll row changed`);
  if (!existed) {
    const at = doc.polls.findIndex((p) => p.date > wave.date);
    doc.polls.splice(at < 0 ? doc.polls.length : at, 0, wave);
  }
  if (!existingPpm) {
    doc.ppm.push(ppmRecord);
    doc.ppm.sort((a, b) => a.date.localeCompare(b.date));
  }
  const changed = !fs.existsSync(ctx.outPath) || fs.readFileSync(ctx.outPath, "utf8") !== out || !existed || !existingPpm || ppmCorrected || bundleAdded;
  if (changed && ctx.writeFiles) {
    writeAtomic(ctx.outPath, out);
    writeAtomic(ctx.pollsPath, JSON.stringify(doc, null, 2) + "\n");
  }
  return { changed, filed: !existed ? [`${POLLSTER}|${wave.date}`] : [], ppmAdded: !existingPpm, ppmCorrected, sample: wave.sample, total: storeWave.total, groups: Object.fromEntries(Object.entries(storeWave.dims).map(([d, g]) => [d, Object.keys(g)])) };
}

if (!LIB_MODE) {
  run().then((r) => console.log(`RESOLVE_QUARTER_STATUS ${JSON.stringify(r)}`)).catch((e) => {
    console.error(`RESOLVE_QUARTER_GUARD ${String(e?.stack || e).slice(0, 700)}`);
    console.log(`RESOLVE_QUARTER_STATUS ${JSON.stringify({ changed: false, guard: String(e.message || e).slice(0, 240) })}`);
    process.exit(2);
  });
}
