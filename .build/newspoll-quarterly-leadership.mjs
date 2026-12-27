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

export async function run(overrides = {}) {
  const ctx = {
    pollsPath: path.join(ROOT, "data", "polls.json"),
    outPath: path.join(ROOT, "data", "newspoll-quarterly-leadership.json"),
    writeFiles: !process.argv.includes("--check"),
    onlyDates: null,
    fetchText: async (url) => (await fetchText(url)).text,
    pdfText: async (url) => pdfToText(Buffer.from(await (await fetch(url)).arrayBuffer()), path.basename(new URL(url).pathname, ".pdf")),
    ...overrides,
  };
  const polls = readJson(ctx.pollsPath, {}).polls ?? [];
  const previous = readJson(ctx.outPath, { waves: [] });
  const waves = [], unavailable = [];
  const sourceText = new Map();
  for (const p of polls.filter((p) => p.pollster === "Newspoll (pooled)")) {
    if (ctx.onlyDates && !ctx.onlyDates.includes(p.date)) continue;
    const sources = SOURCES[p.date];
    if (!sources) throw new Error(`no quarterly leadership source map for ${p.date}`);
    if (Object.keys(sources).length === 0) {
      unavailable.push({ date: p.date, article: p.url,
        reason: "No immutable per-group satisfaction table located; the article's surviving projects are rolling charts that now show later quarters. No figures filed." });
      continue;
    }
    const leaders = {};
    for (const [expected, source] of Object.entries(sources)) {
      let parsed;
      if (source.kind === "pdf") {
        if (!sourceText.has(source.url)) sourceText.set(source.url, parseLeaderPdfs(await ctx.pdfText(source.url)));
        parsed = sourceText.get(source.url)[expected];
        if (!parsed) throw new Error(`${p.date} ${expected}: PERFORMANCE block missing from ${source.url}`);
      } else {
        parsed = parseLeaderEmbed(await ctx.fetchText(source.url));
        if (!parsed) throw new Error(`${p.date} ${expected}: no unambiguous performance table at ${source.url}`);
        if (parsed.leader !== expected) throw new Error(`${p.date} ${expected}: source instead names ${parsed.leader}`);
      }
      leaders[expected] = {
        name: parsed.name, role: parsed.role, question: parsed.question,
        basisNote: parsed.basisNote ?? null, kind: source.kind, source: source.url,
        total: parsed.total, dims: parsed.dims,
      };
    }
    waves.push({ date: p.date, dateStart: p.dateStart ?? null, published: p.published ?? null,
      sample: p.sample ?? null, article: p.url, leaders });
  }
  for (const old of previous.waves ?? []) {
    if (ctx.onlyDates && !ctx.onlyDates.includes(old.date)) continue;
    const current = waves.find((w) => w.date === old.date);
    if (!current) throw new Error(`${old.date}: wave would disappear`);
    for (const [leader, before] of Object.entries(old.leaders ?? {})) {
      const after = current.leaders[leader];
      if (!after) throw new Error(`${old.date} ${leader}: source map dropped a recorded leader`);
      if (JSON.stringify(leaderComparable(before)) !== JSON.stringify(leaderComparable(after)))
        throw new Error(`${old.date} ${leader}: live source figures or basis drifted from the store`);
    }
  }
  const store = {
    _about: "Newspoll (pooled) quarterly leader-satisfaction breakdowns, rebuilt from the cited PDFs/static Infograms by .build/newspoll-quarterly-leadership.mjs. Printed sat/dis/uncommitted shares, never inferred. Read by .build/data-step/leader-groups.mjs for the leadership page's groups. Source drift is a guard, not a rewrite.",
    waves,
    unavailable,
  };
  const output = JSON.stringify(store, null, 2) + "\n";
  const changed = !fs.existsSync(ctx.outPath) || fs.readFileSync(ctx.outPath, "utf8") !== output;
  if (changed && ctx.writeFiles) writeAtomic(ctx.outPath, output);
  return { changed, waves: waves.length, leaders: waves.reduce((n, w) => n + Object.keys(w.leaders).length, 0), unavailable: unavailable.map((w) => w.date) };
}

if (!LIB_MODE) {
  run().then((r) => {
    console.log(`NPQL_STATUS ${JSON.stringify(r)}`);
  }).catch((e) => {
    console.error(`NPQL_GUARD ${String(e?.stack || e).slice(0, 700)}`);
    console.log(`NPQL_STATUS ${JSON.stringify({ changed: false, guard: String(e.message || e).slice(0, 240) })}`);
    process.exit(2);
  });
}
