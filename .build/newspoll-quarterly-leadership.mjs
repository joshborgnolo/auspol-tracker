#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { clean, fetchText, writeAtomic } from "./extract-common.mjs";
import { infographicDataOf } from "./infogram.mjs";
import { PDF_GROUPS, SHEET_DIM, pdfToText, tidyGroup } from "./extract-newspoll-quarterly.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const LIB_MODE = !process.argv[1] || path.resolve(process.argv[1]) !== fileURLToPath(import.meta.url);
const ig = (id) => ({ kind: "infogram", url: `https://e.infogram.com/${id}?src=embed` });
const pdf = (url) => ({ kind: "pdf", url });
const Q4_2025_PDF = "https://origin.theaustralian.com.au/wp-content/uploads/2025/12/Newspoll.pdf";
const Q1_2026_PDF = "https://origin.theaustralian.com.au/wp-content/uploads/2026/04/newspoll5april2026.pdf";

/* Where each quarter's tables were read. A quarter that isn't here is looked up in newspoll-quarterly-src/sources.json,
   which extract-newspoll-quarterly.mjs fills in when it finds the tables PDF or can read the article. */
export const SOURCES = {
  "2025-09-11": {},
  "2025-11-20": {
    albanese: pdf(Q4_2025_PDF),
    ley: pdf(Q4_2025_PDF),
  },
  "2026-03-26": {
    albanese: pdf(Q1_2026_PDF),
    ley: pdf(Q1_2026_PDF),
    taylor: pdf(Q1_2026_PDF),
  },
  "2026-06-26": {
    albanese: ig("_/FfjQirWWdSiox3f3OJFg"),
    taylor: ig("_/BEiaxKvaiuPcvaBqPzrL"),
  },
  "2026-09-18": {
    albanese: ig("_/KB7xrDkH0J4UIsKIZGAS"),
  },
  "2026-12-10": {
    albanese: ig("d7ae9b26-1527-49c4-b1c7-0a090b1652d3"),
    taylor: ig("c0195f36-7a91-4b13-9c77-42fce613247e"),
    hanson: ig("38422563-33ee-465f-b08a-7b60d042c860"),
  },
};

const PEOPLE = {
  "Anthony Albanese": ["albanese", "Prime Minister"],
  "Sussan Ley": ["ley", "Leader of the Opposition"],
  "Angus Taylor": ["taylor", "Leader of the Opposition"],
  "Pauline Hanson": ["hanson", "Leader of One Nation"],
};
const PDF_PEOPLE = {
  ALBANESE: "Anthony Albanese",
  LEY: "Sussan Ley",
  TAYLOR: "Angus Taylor",
  HANSON: "Pauline Hanson",
};

function tableOf(rows) {
  const total = {}, dims = {};
  for (const [key, values] of Object.entries(rows)) {
    if (values.length !== 27) throw new Error(`${key}: expected 27 figures, got ${values.length}`);
    total[key] = values[0];
    values.slice(1).forEach((v, i) => {
      const [dim, group] = PDF_GROUPS.flatMap(([d, gs]) => gs.map((g) => [d, g]))[i];
      ((dims[dim] ??= {})[group] ??= {})[key] = v;
    });
  }
  return { total, dims };
}

export function guardLeaderTable(table, label = "leader") {
  for (const [where, shares] of [["All", table.total],
    ...Object.entries(table.dims).flatMap(([dim, groups]) => Object.entries(groups).map(([group, shares]) => [`${dim} ${group}`, shares]))]) {
    const values = [shares.sat, shares.dis, shares.unc];
    if (values.some((v) => !Number.isFinite(v) || v < 0 || v > 100)) return `${label} ${where}: missing or out-of-range shares`;
    const sum = values.reduce((a, b) => a + b, 0);
    if (sum < 98 || sum > 102) return `${label} ${where}: shares sum ${sum}`;
  }
  if (!table.dims.state) return `${label}: no state sheet`;
  return null;
}

export function parseLeaderEmbed(html) {
  const data = infographicDataOf(html);
  if (!data) return null;
  const charts = [], questions = new Set();
  (function walk(o) {
    if (!o || typeof o !== "object") return;
    if (typeof o.text === "string" && /Are you satisfied or dissatisfied with the way /.test(o.text))
      questions.add(clean(o.text));
    const cd = o.chartData;
    if (Array.isArray(cd?.sheetnames) && Array.isArray(cd?.data) && cd.data.length === cd.sheetnames.length) {
      const labels = cd.data[0]?.slice(1).map((r) => String(r[0]?.value ?? r[0] ?? "").trim());
      if (JSON.stringify(labels) === JSON.stringify(["Satisfied", "Dissatisfied", "Uncommitted"])) charts.push(cd);
    }
    for (const k in o) walk(o[k]);
  })(data);
  if (charts.length !== 1 || questions.size !== 1) return null;
  const question = [...questions][0];
  const person = Object.keys(PEOPLE).find((name) => question.includes(`way ${name} is doing`));
  if (!person) return null;
  const total = {}, dims = {};
  for (let s = 0; s < charts[0].sheetnames.length; s++) {
    const dim = SHEET_DIM[charts[0].sheetnames[s]];
    if (!dim) return null;
    const sheet = charts[0].data[s];
    const header = sheet[0].map((c) => tidyGroup(c?.value ?? c ?? ""));
    for (const row of sheet.slice(1)) {
      const measure = row[0]?.value ?? row[0];
      const key = { Satisfied: "sat", Dissatisfied: "dis", Uncommitted: "unc" }[measure];
      if (!key) return null;
      row.slice(1).forEach((cell, i) => {
        const group = header[i + 1];
        const raw = String(cell?.value ?? cell ?? "").trim();
        if (!group || raw === "") return;
        const value = +raw;
        if (!Number.isFinite(value)) return;
        if (group === "All") total[key] = value;
        else ((dims[dim] ??= {})[group] ??= {})[key] = value;
      });
    }
  }
  const table = { total, dims };
  const bad = guardLeaderTable(table);
  if (bad) throw new Error(bad);
  const [leader, role] = PEOPLE[person];
  return { leader, name: person, role, question, ...table };
}

export function parseLeaderPdfs(text) {
  const headings = [...text.matchAll(/^([A-Z]+)’S PERFORMANCE(?: \(([^)]+)\))?\s*$/gm)];
  const out = {};
  for (let i = 0; i < headings.length; i++) {
    const match = headings[i];
    const name = PDF_PEOPLE[match[1]];
    if (!name) throw new Error(`unknown PERFORMANCE heading ${match[1]}`);
    const start = match.index;
    const tail = text.slice(start + match[0].length);
    const next = /^[A-Z]+(?:’S PERFORMANCE|\n)|^BETTER PRIME MINISTER|^These surveys/m.exec(tail);
    const block = tail.slice(0, next?.index ?? tail.length);
    const rows = {};
    for (const [printed, key] of [["Satisfied", "sat"], ["Dissatisfied", "dis"], ["Uncommitted", "unc"]]) {
      const line = new RegExp(`^${printed}\\s+([\\d ]+)$`, "m").exec(block);
      if (!line) throw new Error(`${name}: no ${printed} row`);
      rows[key] = line[1].trim().split(/\s+/).map(Number);
    }
    const table = tableOf(rows);
    const bad = guardLeaderTable(table, name);
    if (bad) throw new Error(bad);
    const question = /Question:\s*(Are you satisfied[^\n]+)/.exec(block)?.[1];
    if (!question || !question.includes(`way ${name} is doing`)) throw new Error(`${name}: performance question not verified`);
    const [leader, role] = PEOPLE[name];
    out[leader] = { leader, name, role, question, basisNote: match[2] ?? null, ...table };
  }
  return out;
}

const readJson = (file, fallback = null) => {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return fallback; }
};
const leaderComparable = (l) => ({ name: l.name, role: l.role, question: l.question, basisNote: l.basisNote ?? null, total: l.total, dims: l.dims });

/* A quarter's two charts of the ranked choice of prime minister, as ranked-<date>.json holds them. */
export function parseRankedEmbed(html, url) {
  const data = infographicDataOf(html), title = clean(String(data?.title ?? ""));
  const slot = /Quarterly Ranked 1st PM/i.test(title) ? "ranked1st" : /Quarterly 2PMP/i.test(title) ? "twoPmp" : null;
  if (!slot) return null;
  const charts = [], questions = new Set();
  (function walk(o) {
    if (!o || typeof o !== "object") return;
    if (typeof o.text === "string" && /^Please rank the following/.test(clean(o.text))) questions.add(clean(o.text));
    const cd = o.chartData;
    if (Array.isArray(cd?.sheetnames) && Array.isArray(cd.data) && cd.data.length === cd.sheetnames.length) charts.push(cd);
    for (const k in o) walk(o[k]);
  })(data);
  if (charts.length !== 1 || questions.size !== 1) throw new Error(`${title}: ${charts.length} charts and ${questions.size} questions where one of each was expected`);
  const text = (c) => String(c?.value ?? c ?? "").trim(), sheets = {};
  charts[0].sheetnames.forEach((name, i) => {
    const [header, ...rows] = charts[0].data[i];
    const cols = header.slice(1).map(text), figures = {};
    for (const row of rows) figures[text(row[0])] = row.slice(1).map((c) => { const v = text(c); if (!/^\d+$/.test(v)) throw new Error(`${title} ${name}: "${v}" is not a whole percentage`); return +v; });
    if (Object.values(figures).some((v) => v.length !== cols.length)) throw new Error(`${title} ${name}: a row of another length`);
    sheets[name] = { cols, ...figures };
  });
  return [slot, { url, title, question: [...questions][0], sheets }];
}

/* A quarter pools the quarter's own polls, so each leader's rating has to sit near those polls' average:
   an embed that has rolled on to another quarter, or another table, doesn't. */
export function nearOwnPolls(leader, table, wave, approval) {
  const own = approval.filter((r) => r.firm === "Newspoll" && r.date <= wave.date && (!wave.dateStart || r.date >= wave.dateStart));
  const nets = own.map((r) => (leader === "albanese" ? r.alb : leader === "hanson" ? r.han : r.oppName?.toLowerCase() === leader ? r.opp : null)).filter((v) => v != null);
  if (!nets.length) return null;
  const mean = nets.reduce((a, b) => a + b, 0) / nets.length, net = table.total.sat - table.total.dis;
  return Math.abs(net - mean) <= 4 ? null : `${wave.date} ${leader}: ${net} net in the quarterly table, ${mean.toFixed(1)} on average in the quarter's own polls`;
}

export async function run(overrides = {}) {
  const ctx = {
    pollsPath: path.join(ROOT, "data", "polls.json"),
    outPath: path.join(ROOT, "data", "newspoll-quarterly-leadership.json"),
    srcDir: path.join(HERE, "newspoll-quarterly-src"),
    writeFiles: !process.argv.includes("--check"),
    verify: process.argv.includes("--verify"),   // read the quarters on file again as well, at their sources
    onlyDates: null,
    fetchText: async (url) => (await fetchText(url)).text,
    pdfText: async (url) => pdfToText(Buffer.from(await (await fetch(url)).arrayBuffer()), path.basename(new URL(url).pathname, ".pdf")),
    ...overrides,
  };
  const { polls = [], approval = [] } = readJson(ctx.pollsPath, {});
  const previous = readJson(ctx.outPath, { waves: [] });
  const found = readJson(path.join(ctx.srcDir, "sources.json"), {});
  const waves = [], unavailable = [], added = [], problems = [], waiting = [], pdfs = new Map();
  let changed = false;
  const keep = (name, text) => {
    const file = path.join(ctx.srcDir, name);
    if (fs.existsSync(file) || !ctx.writeFiles) return;
    fs.mkdirSync(ctx.srcDir, { recursive: true });
    writeAtomic(file, text); changed = true;
  };
  const readPdf = async (url) => { if (!pdfs.has(url)) { const text = await ctx.pdfText(url); pdfs.set(url, { text, leaders: parseLeaderPdfs(text) }); } return pdfs.get(url); };
  const entry = (parsed, kind, source) => ({ name: parsed.name, role: parsed.role, question: parsed.question, basisNote: parsed.basisNote ?? null, kind, source, total: parsed.total, dims: parsed.dims });

  for (const p of polls.filter((p) => p.pollster === "Newspoll (pooled)")) {
    if (ctx.onlyDates && !ctx.onlyDates.includes(p.date)) continue;
    const sources = SOURCES[p.date], old = (previous.waves ?? []).find((w) => w.date === p.date);
    const envelope = { date: p.date, dateStart: p.dateStart ?? null, published: p.published ?? null, sample: p.sample ?? null, article: p.url };
    if (sources && !Object.keys(sources).length) {
      unavailable.push({ date: p.date, article: p.url,
        reason: "No immutable per-group satisfaction table located; the article's surviving projects are rolling charts that now show later quarters. No figures filed." });
      continue;
    }
    if (old && !ctx.verify) { waves.push({ ...envelope, leaders: old.leaders }); continue; }
    const leaders = {};
    try {
      if (sources) for (const [expected, source] of Object.entries(sources)) {
        const parsed = source.kind === "pdf" ? (await readPdf(source.url)).leaders[expected] : parseLeaderEmbed(await ctx.fetchText(source.url));
        if (!parsed) throw new Error(`${p.date} ${expected}: no unambiguous performance table at ${source.url}`);
        if (parsed.leader !== expected) throw new Error(`${p.date} ${expected}: source instead names ${parsed.leader}`);
        leaders[expected] = entry(parsed, source.kind, source.url);
      }
      else if (found[p.date]) {
        const { pdf: file, embeds = [] } = found[p.date], ranked = {};
        if (file) for (const [id, parsed] of Object.entries((await readPdf(file)).leaders)) leaders[id] = entry(parsed, "pdf", file);
        else for (const embed of embeds) {
          const url = ig(embed).url, html = await ctx.fetchText(url), parsed = parseLeaderEmbed(html), chart = parsed ? null : parseRankedEmbed(html, url);
          if (parsed && leaders[parsed.leader]) throw new Error(`${p.date} ${parsed.leader}: two charts of the same rating`);
          if (parsed) leaders[parsed.leader] = entry(parsed, "infogram", url);
          if (chart) ranked[chart[0]] = chart[1];
        }
        for (const [id, table] of Object.entries(leaders)) { const bad = nearOwnPolls(id, table, p, approval); if (bad) throw new Error(bad); }
        if (Object.keys(leaders).length && !leaders.albanese) throw new Error(`${p.date}: the Prime Minister's table is missing`);
        if (file && /^BETTER PRIME MINISTER/m.test(pdfs.get(file).text)) keep(`tables-${p.date}.txt`, pdfs.get(file).text);
        if (Object.keys(ranked).length) keep(`ranked-${p.date}.json`, JSON.stringify({ _read: `Read by newspoll-quarterly-leadership.mjs from the charts in ${found[p.date].article}. Column order as printed.`, ...ranked }, null, 1) + "\n");
      }
      if (!Object.keys(leaders).length) throw Object.assign(new Error(`Newspoll quarterly ${p.date}: its vote by group is on file and its leader ratings by group are not; no tables PDF or readable article was found`), { waiting: true });
      for (const [id, before] of Object.entries(old?.leaders ?? {})) {
        if (!leaders[id]) throw new Error(`${p.date} ${id}: source map dropped a recorded leader`);
        if (JSON.stringify(leaderComparable(before)) !== JSON.stringify(leaderComparable(leaders[id])))
          throw new Error(`${p.date} ${id}: live source figures or basis drifted from the store`);
      }
      waves.push({ ...envelope, leaders });
      if (!old) added.push(p.date);
    } catch (e) {
      (e.waiting ? waiting : problems).push(String(e.message || e).slice(0, 240));
      if (old) waves.push(old);
    }
  }
  for (const old of previous.waves ?? []) {
    if (ctx.onlyDates && !ctx.onlyDates.includes(old.date)) continue;
    if (!waves.some((w) => w.date === old.date)) { problems.push(`${old.date}: a quarter on file is no longer in data/polls.json`); waves.push(old); }
  }
  waves.sort((a, b) => a.date.localeCompare(b.date));
  const store = {
    _about: "Newspoll (pooled) quarterly leader-satisfaction breakdowns, rebuilt from the cited PDFs/static Infograms by .build/newspoll-quarterly-leadership.mjs. Printed sat/dis/uncommitted shares, never inferred. Read by .build/data-step/leader-groups.mjs for the leadership page's groups. Source drift is a guard, not a rewrite.",
    waves,
    unavailable,
  };
  const output = JSON.stringify(store, null, 2) + "\n";
  const moved = !fs.existsSync(ctx.outPath) || fs.readFileSync(ctx.outPath, "utf8") !== output;
  if (moved && ctx.writeFiles) writeAtomic(ctx.outPath, output);
  return { changed: changed || moved, added, problems, waiting, waves: waves.length, leaders: waves.reduce((n, w) => n + Object.keys(w.leaders).length, 0), unavailable: unavailable.map((w) => w.date) };
}

if (!LIB_MODE) {
  run().then((r) => {
    for (const p of r.problems) console.log(`problem ${p}`);
    for (const w of r.waiting) console.log(`waiting ${w}`);
    console.log(`NPQL_STATUS ${JSON.stringify(r)}`);
    if (r.problems.length) process.exitCode = 2;
  }).catch((e) => {
    console.error(`NPQL_GUARD ${String(e?.stack || e).slice(0, 700)}`);
    console.log(`NPQL_STATUS ${JSON.stringify({ changed: false, problems: [String(e.message || e).slice(0, 240)] })}`);
    process.exit(2);
  });
}
