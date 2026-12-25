#!/usr/bin/env node
/* refresh-aeforecasts-archive.mjs — regenerate archives/aeforecasts/index.html
   from Daniel Hirst's federal poll database, the data behind Australian
   Election Forecasts (aeforecasts.com), mirrored byte for byte at
   data/bonham-additional-aeforecasts.csv by
   .build/refresh-bonham-additional-aeforecasts.mjs (which runs this after it
   writes, so the page follows every refresh).

     node .build/refresh-aeforecasts-archive.mjs

   Credit, as the sources give it: the database is Hirst's (collected from the
   pollsters, news media, The Poll Bludger and Wikipedia, verified in original
   sources where possible); "many older results (pre-2007) have been kindly
   provided by Kevin Bonham" (aeforecasts.com/methods), and the table's own
   comments mark the early Morgan polls Bonham transcribed from paper copies.

   The page reads the table; it does not normalise it. Pollster names are
   Hirst's, cells are as he has them, and "#N/A" shows as a middot. Each
   decade's table drops the columns that decade never has (no One Nation
   before 1997, no Democrats after 2004), so a table is as wide as its era.
   Chrome is the site's shared shell (.build/site-shell.mjs): the sh-page
   article anatomy, the lifted .ex-body article family, and the
   shell-emitted archives switcher; the decade tables escape the 66ch prose
   measure via the shell's .sh-wide. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { applyShell, shellOptsFor } from "./site-shell.mjs";
import { pollAnchor } from "./aeforecasts-anchor.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const SRC = path.join(ROOT, "data", "bonham-additional-aeforecasts.csv");
const OUT_PAGE = path.join(ROOT, "archives", "aeforecasts", "index.html");

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const fmt = (n) => n.toLocaleString("en-AU");

// a small CSV reader: quoted fields may carry commas and doubled quotes
function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((x) => x !== "")) rows.push(row);
      row = [];
    } else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); if (row.some((x) => x !== "")) rows.push(row); }
  return rows;
}

const raw = fs.readFileSync(SRC, "utf8").replace(/^﻿/, "");
const [head, ...body] = parseCsv(raw);
const col = (name) => head.indexOf(name);
const polls = body.map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? "").trim()])))
  .filter((p) => /^\d{4}-\d{2}-\d{2}$/.test(p.MidDate));
if (col("MidDate") < 0 || col("Firm") < 0) throw new Error("unexpected header: " + head.join(","));

/* The columns a table may show, in the source's order, with the reader's
   names. A decade shows the ones any of its polls fill. */
const COLS = [
  { k: "@TPP", h: "ALP 2PP" },
  { k: "LNP FP", h: "L/NP" }, { k: "ALP FP", h: "ALP" }, { k: "GRN FP", h: "GRN" },
  { k: "ONP FP", h: "ON" }, { k: "NXT FP", h: "NXT" }, { k: "UAP FP", h: "UAP" },
  { k: "DEM FP", h: "DEM" }, { k: "DLP FP", h: "DLP" }, { k: "OTH FP", h: "OTH" },
  { k: "GLApp", h: "PM approve" }, { k: "GLDis", h: "PM disapprove" },
];
const filled = (v) => v !== "" && v !== "#N/A";
/* Some figures are stored unrounded (Essential's, computed to eight places);
   those read to one decimal here, and the CSV keeps them in full. */
const cell = (v) => (!filled(v) ? "·" : /^-?\d+\.\d{3,}$/.test(v) ? (+v).toFixed(1) : esc(v));
// the comments are Hirst's working notes, "#"-prefixed
const note = (v) => esc(v.replace(/^#\s*/, ""));

const byDecade = new Map();
for (const p of polls) {
  const d = p.MidDate.slice(0, 3) + "0s";
  if (!byDecade.has(d)) byDecade.set(d, []);
  byDecade.get(d).push(p);
}
const decades = [...byDecade.keys()].sort().reverse();
const first = polls.map((p) => p.MidDate).sort()[0], last = polls.map((p) => p.MidDate).sort().at(-1);
const yr = (iso) => iso.slice(0, 4);

/* each poll's line can be linked to, as the poll ledger does (data/poll-source-links.json); two polls of one firm and
   one date share the first one's */
const anchored = new Set();
const anchor = (p) => { const a = pollAnchor(p); if (anchored.has(a)) return ""; anchored.add(a); return ` id="${a}"`; };
const decadeTables = decades.map((d) => {
  const ps = byDecade.get(d).sort((a, b) => b.MidDate.localeCompare(a.MidDate));
  const cols = COLS.filter((c) => ps.some((p) => filled(p[c.k] || "")));
  const anyNote = ps.some((p) => p.Comments);
  // one line a row, no indent: ~4,000 rows, and whitespace was half the page
  const rows = ps.map((p) => `<tr${anchor(p)}><td>${esc(p.MidDate)}</td><td class="tl">${esc(p.Firm)}`
    + (p.Brand && p.Brand !== p.Firm ? ` <span class="dim">(${esc(p.Brand)})</span>` : "") + "</td>"
    + cols.map((c) => `<td>${cell(p[c.k] || "")}</td>`).join("")
    + (anyNote ? `<td class="tl dim">${p.Comments ? note(p.Comments) : ""}</td>` : "") + "</tr>").join("\n");
  return `  <h3 id="d${d.slice(0, 4)}">${d} <span class="count">${fmt(ps.length)} polls</span></h3>
  <div class="rm-scroll sh-wide">
    <table class="rm">
      <tr class="head"><th>Mid-date</th><th class="tl">Pollster</th>${cols.map((c) => `<th>${c.h}</th>`).join("")}${anyNote ? `<th class="tl">Note</th>` : ""}</tr>
${rows}
    </table>
  </div>`;
}).join("\n");

// polls per pollster, most first
const byFirm = new Map();
for (const p of polls) {
  const f = byFirm.get(p.Firm) || { n: 0, from: p.MidDate, to: p.MidDate };
  f.n++; if (p.MidDate < f.from) f.from = p.MidDate; if (p.MidDate > f.to) f.to = p.MidDate;
  byFirm.set(p.Firm, f);
}
const firmRows = [...byFirm.entries()].sort((a, b) => b[1].n - a[1].n)
  .map(([f, s]) => `      <tr><td class="tl">${esc(f)}</td><td>${fmt(s.n)}</td><td>${yr(s.from)}${yr(s.from) !== yr(s.to) ? `–${yr(s.to)}` : ""}</td></tr>`).join("\n");
const decadeLinks = decades.map((d) => `<a href="#d${d.slice(0, 4)}">${d}</a>`).join(", ");

const page = `<!DOCTYPE html>
<html lang="en-AU">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>AE Forecasts poll database – auspol tracker</title>
<!-- Generated by .build/refresh-aeforecasts-archive.mjs from
     data/bonham-additional-aeforecasts.csv. Do not hand-edit. Chrome is the
     site's shared shell (.build/site-shell.mjs): the sh-page article
     anatomy, the lifted .ex-body article family, and the shell-emitted
     archives switcher. -->
<meta name="description" content="Daniel Hirst's federal voting-intention database, the data behind Australian Election Forecasts: ${fmt(polls.length)} polls from ${yr(first)} to ${yr(last)}, many of the older ones provided by Kevin Bonham.">
<meta name="theme-color" content="#faf6f0" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#1a1612" media="(prefers-color-scheme: dark)">
<meta property="og:type" content="website">
<meta property="og:site_name" content="auspol tracker">
<meta property="og:title" content="AE Forecasts poll database – auspol tracker">
<meta property="og:description" content="Daniel Hirst's federal poll database, ${yr(first)} to ${yr(last)}.">
<meta name="twitter:card" content="summary">
<link rel="canonical" href="https://auspoltracker.com/archives/aeforecasts/">
<link rel="icon" type="image/png" sizes="192x192" href="/assets/favicon-192.png">
<link rel="apple-touch-icon" href="/assets/favicon-192.png">
<link rel="icon" type="image/svg+xml" href="/assets/favicon.svg">
<style>
@font-face { font-family: 'Crimson Text'; font-style: normal; font-weight: 400; font-display: swap;
  src: url("/assets/fonts/crimsontext-400-latin.aac0df38.woff2") format('woff2'); }
@font-face { font-family: 'Crimson Text'; font-style: normal; font-weight: 600; font-display: swap;
  src: url("/assets/fonts/crimsontext-600-latin.94af2060.woff2") format('woff2'); }
@font-face { font-family: 'IBM Plex Sans'; font-style: normal; font-weight: 300 700; font-display: swap;
  src: url("/assets/fonts/ibmplexsans-latin.056e4e24.woff2") format('woff2'); }

:root {
  --bg:        oklch(0.975 0.009 80);
  --ink:       oklch(0.27 0.012 55);
  --ink-2:     oklch(0.44 0.012 55);
  --ink-3:     oklch(0.52 0.010 58);
  --ink-faint: oklch(0.70 0.008 65);
  --line:      oklch(0.895 0.008 75);
  --line-2:    oklch(0.935 0.006 78);
  --serif: "Crimson Text", Georgia, "Times New Roman", serif;
  --sans: "IBM Plex Sans", system-ui, -apple-system, "Segoe UI", sans-serif;
  --maxw: 1080px;
}
@media (prefers-color-scheme: dark) {
  :root {
    --bg:        oklch(0.205 0.010 65);
    --ink:       oklch(0.940 0.008 80);
    --ink-2:     oklch(0.800 0.009 78);
    --ink-3:     oklch(0.670 0.009 72);
    --ink-faint: oklch(0.545 0.009 68);
    --line:      oklch(0.355 0.011 66);
    --line-2:    oklch(0.312 0.010 66);
  }
}
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { height: 100%; }
body {
  background: var(--bg); color: var(--ink); font-family: var(--sans);
  font-size: 14px; font-feature-settings: "tnum" 1, "ss01" 1;
  -webkit-font-smoothing: antialiased; text-rendering: optimizeLegibility;
  line-height: 1.45; display: flex; flex-direction: column;
  min-height: 100vh; min-height: 100dvh;
}
/* the page: the shell's article frame and head anatomy (.sh-page, .sh-arow,
   .sh-hed, .sh-dek) and its lifted .ex-body article family, both from
   site-shell.css, and the archives switcher the shell emits (ARCHIVE_TABS) —
   2026-10-24 restructure. Kept page-local: .rm-sub, the decade headings and
   the table idiom; the tables escape the 66ch prose measure via the shell's
   .sh-wide (they carry up to fifteen columns). */
.rm-sub { font-size: 12.5px; color: var(--ink-3); margin: 0 0 4px; }
.ex-body h3 { font-family: var(--sans); font-size: 14px; font-weight: 600; color: var(--ink-2); margin: 22px 0 2px; }
h3 .count { color: var(--ink-faint); font-weight: 400; letter-spacing: 0; text-transform: none; }
.rm-scroll { overflow-x: auto; margin-top: 8px; }
table.rm { border-collapse: collapse; width: 100%; font-size: 12.5px; font-variant-numeric: tabular-nums; }
table.rm th, table.rm td { text-align: right; padding: 4px 10px 4px 0; font-weight: 400; white-space: nowrap; }
table.rm .tl { text-align: left; }
table.rm td.tl.dim { white-space: normal; min-width: 180px; }
table.rm tr.head th { font-weight: 600; border-bottom: 1px solid var(--line); padding-top: 5px; padding-bottom: 5px; color: var(--ink); }
table.rm tr:not(.head) td { border-bottom: 1px solid var(--line-2); color: var(--ink-2); }
table.rm .dim { color: var(--ink-faint); }
/* the poll a ledger link opened */
table.rm tr[id] { scroll-margin-top: 40vh; }
table.rm tr:target td { background: oklch(0.80 0.13 85 / 0.32); color: var(--ink); }
</style>
</head>
<body>
<main class="sh-page">
  <header>
    <div class="sh-arow">
      <h1 class="sh-atitle">AE Forecasts poll database</h1>
      <span class="sh-ameta">Daniel Hirst&rsquo;s database &middot; ${fmt(polls.length)} polls, ${yr(first)} to ${yr(last)}</span>
    </div>
    <p class="sh-hed">The data behind Australian Election Forecasts, poll by poll.</p>
    <p class="sh-dek">Daniel Hirst&rsquo;s federal voting-intention database: ${fmt(polls.length)} polls from ${yr(first)} to ${yr(last)}, many of the older ones provided by Kevin Bonham, mirrored here byte for byte.</p>
  </header>

  <div class="ex-body">
  <p>On <a href="https://www.aeforecasts.com/">Australian Election Forecasts</a>, Hirst collects the polls from the pollsters, news media, The Poll Bludger, and Wikipedia, and checks the figures against their original sources where he can, often through the Wayback Machine. Many of the older results, before 2007, were provided by <a href="https://kevinbonham.blogspot.com/">Kevin Bonham</a>, who transcribed the early Morgan polls from paper copies. The table is published in Hirst's <a href="https://github.com/d-j-hirst/aus-polling-analyser">aus-polling-analyser</a> repository on GitHub. The copy here is exact, byte for byte, and each refresh takes his latest.</p>

  <p>The tracker's Past cycles use it to fill the terms its other sources leave thin, above all Morgan's face-to-face polls before 1986.</p>

  <h2>Reading the tables</h2>
  <p>Pollster names are Hirst's own. A number after a name marks a later method (Newspoll2, Newspoll3, YouGov2), and Morgan appears by mode: face to face, phone, multi-mode, or SMS. The date is the middle of each poll's fieldwork. ALP 2PP is Labor's two-party share, first-preference shares follow, and PM approve and disapprove are the prime minister's ratings. A middot marks a figure the table doesn't hold, and a figure stored to many decimal places is shown to one. Each decade shows only the columns its polls use.</p>
  <p class="rm-sub">The whole table as data: <a href="/data/bonham-additional-aeforecasts.csv">bonham-additional-aeforecasts.csv</a>, with every figure in full and Hirst's own "#N/A" markers. Jump to ${decadeLinks}.</p>

  <h2>Polls by pollster</h2>
  <div class="rm-scroll sh-wide"><table class="rm">
    <tr class="head"><th class="tl">Pollster</th><th>Polls</th><th>Years</th></tr>
${firmRows}
  </table></div>

  <h2>The polls, newest first</h2>
${decadeTables}
  </div>
</main>
</body>
</html>
`;
fs.mkdirSync(path.dirname(OUT_PAGE), { recursive: true });
fs.writeFileSync(OUT_PAGE, applyShell(page, shellOptsFor(path.relative(ROOT, OUT_PAGE))));
console.log(`${path.relative(ROOT, OUT_PAGE)} · ${fmt(polls.length)} polls, ${yr(first)}–${yr(last)}, ${decades.length} decades, ${byFirm.size} pollsters`);
