import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { clean, fetchText, writeAtomic } from "./extract-common.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const LIB_MODE = !process.argv[1] || path.resolve(process.argv[1]) !== fileURLToPath(import.meta.url);
const POLLSTER = "Resolve (pooled)";
const ARTICLE = "https://www.smh.com.au/politics/federal/labor-loses-dad-vote-to-one-nation-while-women-turn-from-coalition-to-hanson-20261228-p61mji.html";
const PUBLISHED = "2026-12-28T05:00";
const QUOTES = [
  "By the December quarter, as Labor's economic woes increased, Taylor recovered 4 percentage points to end the year on 24 per cent.",
  "starting with a preferred-PM rating of 31 per cent in the March 2026 quarter poll – four points behind Albanese",
  "In the June quarter, Taylor was one percentage point ahead of Albanese, leading 33-32 as preferred prime minister, but with 36 per cent of voters undecided.",
  "in the September quarter, only 20 per cent of Australians wanted him to be prime minister, while Hanson was the preferred leader of Australia for 26 per cent of respondents",
];
const QUARTERS = [
  { id: "2026-q1", flags: { partial: true }, end: "2026-03-14", startMonth: "2026-01-01", sample: 5400, moe: 1.3, total: { lnp: 23 },
    ppm: { alb: null, opp: 31, oppName: "Taylor", han: null },
    notes: ["The year review explicitly publishes Coalition 23 and Taylor 31 as preferred PM. Albanese's share is not derived from the separate four-points-behind statement."],
    proseCuts: {
      gender: { Men: { alp: 31, lnp: 25 }, Women: { lnp: 22 } },
      age: { "55+": { lnp: 29, onp: 28 } },
    } },
  { id: "2026-q2", flags: { partial: true }, end: "2026-06-13", startMonth: "2026-04-01", sample: 5400, moe: 1.3, total: {},
    ppm: { alb: 32, opp: 33, oppName: "Taylor", han: null, und: 36 },
    notes: ["No quarter primary figure is published for April–June. The rolling analysis ends at Apr–May and is not relabelled as this quarter."] },
  { id: "2026-q3", flags: { partial: true, threeWay: true }, end: "2026-09-12", startMonth: "2026-07-01", sample: 6750, moe: 1.2, total: {},
    ppm: { alb: null, opp: 20, oppName: "Taylor", han: 26 },
    notes: ["No national primary or primary-breakdown tables are published for July–September."] },
];

function upsert(store, wave) {
  const at = store.waves.findIndex((w) => w.date === wave.date && w.id === wave.id);
  if (at >= 0 && JSON.stringify(store.waves[at]) !== JSON.stringify(wave)) {
    throw new Error(`${wave.id}: live quarterly figures conflict with the committed store`);
  }
  if (at < 0) store.waves.push(wave);
  store.waves.sort((a, b) => a.date.localeCompare(b.date));
}

function upsertRow(rows, row, key) {
  const at = rows.findIndex((r) => key(r) === key(row));
  if (at >= 0) {
    const { releaseBundle: _before, ...existingRest } = rows[at];
    const { releaseBundle, ...incomingRest } = row;
    if (!rows[at].releaseBundle && releaseBundle && JSON.stringify(existingRest) === JSON.stringify(incomingRest))
      rows[at].releaseBundle = releaseBundle;
  }
  if (at >= 0 && JSON.stringify(rows[at]) !== JSON.stringify(row)) throw new Error(`${key(row)}: canonical row changed`);
  if (at < 0) rows.push(row);
}

export function bodyCheck(text) {
  const lower = text.toLowerCase();
  for (const q of QUOTES) if (!lower.includes(q.toLowerCase())) throw new Error(`year-review evidence phrase missing: ${q.slice(0, 100)}`);
}

export async function run(overrides = {}) {
  const ctx = {
    pollsPath: path.join(ROOT, "data", "polls.json"),
    outPath: path.join(ROOT, "data", "resolve-quarterly.json"),
    fetchText: async (url) => (await fetchText(url)).text,
    writeFiles: !process.argv.includes("--check"),
    ...overrides,
  };
  const doc = JSON.parse(fs.readFileSync(ctx.pollsPath, "utf8"));
  const store = fs.existsSync(ctx.outPath) ? JSON.parse(fs.readFileSync(ctx.outPath, "utf8")) : { waves: [] };
  store.waves ??= [];
  const text = clean(await ctx.fetchText(ARTICLE));
  bodyCheck(text);

  for (const q of QUARTERS) {
    const parts = doc.polls.filter((p) => p.pollster === "Resolve" && (p.dateStart || p.date) >= q.startMonth && p.date <= q.end)
      .map(({ date, dateStart, published, sample }) => ({ dateStart, date, published, sample }));
    if (parts.length !== 3 || parts.some((p) => !p.sample) || parts[0].dateStart !== doc.polls.find((p) => p.pollster === "Resolve" && p.date === parts[0].date).dateStart)
      throw new Error(`${q.id}: component-wave fieldwork or sample coverage is incomplete`);
    const dateStart = parts[0].dateStart;
    const sum = parts.reduce((n, p) => n + p.sample, 0);
    if (Math.abs(sum - q.sample) / q.sample > 0.01) throw new Error(`${q.id}: parts total ${sum}, published sample ${q.sample}`);
    const total = { alp: null, lnp: null, onp: null, grn: null, ind: null, oth: null, ...q.total };
    const wave = {
      id: q.id, recordType: "year-review-quarter", date: q.end, dateStart,
      published: PUBLISHED, pollster: POLLSTER, client: "SMH/The Age",
      sample: q.sample, moe: q.moe, ...total,
      tpp_alp: null, tpp_lnp: null, url: ARTICLE,
      releaseBundle: "resolve-2026-review",
    };
    const ppm = { date: q.end, firm: POLLSTER, ...q.ppm, extra: null, ...q.flags };
    upsert(store, {
      id: wave.id, recordType: wave.recordType,
      date: wave.date, dateStart: wave.dateStart, published: wave.published,
      sample: q.sample, moe: q.moe, parts, article: ARTICLE, total,
      preferredPm: q.ppm, notes: q.notes,
      ...(q.proseCuts ? { proseCuts: q.proseCuts } : {}),
    });
    upsertRow(doc.polls, wave, (p) => p.pollster + "|" + p.date);
    upsertRow(doc.ppm, ppm, (p) => p.firm + "|" + p.date);
    doc.polls.sort((a, b) => a.date.localeCompare(b.date));
    doc.ppm.sort((a, b) => a.date.localeCompare(b.date));
  }

  const out = JSON.stringify(store, null, 2) + "\n";
  const pollBytes = JSON.stringify(doc, null, 2) + "\n";
  const changed = !fs.existsSync(ctx.outPath) || fs.readFileSync(ctx.outPath, "utf8") !== out
    || fs.readFileSync(ctx.pollsPath, "utf8") !== pollBytes;
  if (changed && ctx.writeFiles) {
    writeAtomic(ctx.outPath, out);
    writeAtomic(ctx.pollsPath, pollBytes);
  }
  return { changed, quarters: QUARTERS.length, waves: QUARTERS.map((q) => q.id) };
}

if (!LIB_MODE) run().then((r) => console.log(`RESOLVE_YEAR_REVIEW_STATUS ${JSON.stringify(r)}`)).catch((e) => {
  console.error(`RESOLVE_YEAR_REVIEW_GUARD ${String(e?.stack || e).slice(0, 600)}`);
  process.exit(2);
});
