#!/usr/bin/env node
/* The Scanlon Index of social cohesion, for Dawn's Mood page.

   Scanlon publishes Mapping Social Cohesion once a year, about November. This
   asks its WordPress media API for the newest report PDF; when that is a file
   data/scanlon-cohesion.json hasn't read, it downloads it and banks
     - the table "Scanlon Index of social cohesion by domain, 2018–YYYY"
       (every year, as that report prints it, so a restatement is followed);
     - the PDF page the table is on, for the Source link;
     - Scanlon's own survey-change-adjusted fall in the overall index since
       2007, where the report states one.
   The layout has changed between reports, so a table is banked only if its
   caption, columns and years all check out. Anything else leaves the bank as
   it was and is listed as `pending`, which fails the crosstabs run
   (.build/crosstabs-updater.sh). A report still unread on 15 December of the
   year after the banked one is listed as `stale` and fails it too. A page or
   PDF that won't load is a warning.

   --force re-reads the newest report. Needs pdftotext (poppler).
   Run: node .build/extract-scanlon-cohesion.mjs */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { fetchText, TRACKER_UA, writeAtomic } from "./extract-common.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = process.env.SCANLON_COHESION_OUT || path.join(ROOT, "data", "scanlon-cohesion.json");
const API = "https://scanloninstitute.org.au/wp-json/wp/v2/media?search=cohesion&mime_type=application/pdf&orderby=date&per_page=100&_fields=source_url,date";
export const DOMAINS = ["Overall", "Belonging", "Worth", "Social inclusion and justice", "Participation", "Acceptance"];
const ABOUT = "Dawn's Mood page, Scanlon index view. Written by .build/extract-scanlon-cohesion.mjs from the newest Mapping Social Cohesion report: its table of the index by domain (rows are year, then `domains` in order), and `decline`, Scanlon's survey-change-adjusted fall in the overall index since 2007 in per cent (null if the report states none).";

/* the main report among the API's PDFs: the latest year, then the latest upload of that year */
export function newestReport(items) {
  return items.map((r) => {
    const name = String(r.source_url || "").split("/").pop();
    const year = /mapping[-_ ]*social[-_ ]*cohesion/i.test(name) && !/technical|stakeholder|summary|pack|insight|snapshot/i.test(name)
      ? Number(name.match(/(?<!\d)20\d\d(?!\d)/)?.[0]) : 0;
    return { url: r.source_url, uploaded: r.date, year };
  }).filter((r) => r.year).sort((a, b) => b.year - a.year || (a.uploaded < b.uploaded ? 1 : -1))[0] || null;
}

/* the by-domain table from `pdftotext -layout` of the whole report, for the report of `year`.
   Returns {page, rows} or throws saying what didn't check out. The list of tables carries the
   same caption, so a caption counts only with rows under it. */
export function indexTable(text, year) {
  const found = [];
  let why = "no table captioned 'Scanlon Index of social cohesion by domain'";
  text.split("\f").forEach((page, i) => {
    const lines = page.split("\n");
    lines.forEach((line, at) => {
      const cap = line.match(/Table\s+\d+\.\s+Scanlon Index of social cohesion by domain,\s*2018\s*[–-]\s*(\d{4})/i);
      if (!cap) return;
      const head = [], rows = [];
      for (const l of lines.slice(at + 1, at + 40)) {
        if (/^\s*Note/i.test(l)) break;
        const m = l.match(/^\s*(20\d\d)((?:\s+\d{2,3}){6})\s*$/);
        if (m) rows.push([Number(m[1]), ...m[2].trim().split(/\s+/).map(Number)]);
        else if (!rows.length) head.push(l);
        else if (l.trim()) break;
      }
      if (!rows.length) return;
      if (Number(cap[1]) !== year) why = `the table runs to ${cap[1]}, not ${year}`;
      else if (!/Belonging\s+Worth\s+(?:Social\s+)?inclusion.*?Participation\s+Acceptance\s+Overall/is.test(head.join(" "))) why = "the table's columns have changed";
      else if (rows.length !== year - 2017 || rows.some((r, k) => r[0] !== 2018 + k)) why = `the table's rows aren't every year 2018–${year}`;
      else if (rows.some((r) => r.slice(1).some((v) => v < 30 || v > 170))) why = "a score is outside 30–170";
      // printed Overall last; banked first
      else found.push({ page: i + 1, rows: rows.map((r) => [r[0], r[6], ...r.slice(1, 6)]) });
    });
  });
  if (found.length !== 1) throw new Error(found.length ? "the table is printed more than once" : why);
  return found[0];
}

/* Scanlon's adjusted fall since 2007, from `pdftotext` without -layout (reading order) */
export function adjustedDecline(plain) {
  const all = [...plain.replace(/\s+/g, " ").matchAll(/estimate that the overall index has (?:declined|fallen) by (\d{1,2})% since 2007/gi)].map((m) => Number(m[1]));
  return all.length && all.every((v) => v === all[0]) ? all[0] : null;
}

function pdftotext(file, ...args) {
  for (const bin of ["pdftotext", "/opt/homebrew/bin/pdftotext", "/usr/local/bin/pdftotext", "/usr/bin/pdftotext"]) {
    try { return execFileSync(bin, [...args, file, "-"], { encoding: "utf8", maxBuffer: 64e6 }); }
    catch (e) { if (e.code !== "ENOENT") throw e; }
  }
  throw new Error("pdftotext (poppler) not found");
}

async function main() {
  const bank = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : null;
  const today = process.env.SCANLON_COHESION_TODAY || new Date().toISOString().slice(0, 10);
  const status = { changed: false, report: bank?.report ?? null, stale: [], pending: [], warnings: [] };
  const done = () => {
    if (!status.report || today >= `${status.report + 1}-12-15`)
      status.stale.push(`Scanlon|${status.report ? status.report + 1 : "no"} report not read – is the media search still finding it?`);
    for (const k of ["warnings", "pending", "stale"]) for (const s of status[k]) console.log(`${k === "warnings" ? "warning" : k} ${s}`);
    console.log("SCANLON_COHESION_STATUS " + JSON.stringify(status));
  };

  let report, pdf;
  try {
    const body = (await fetchText(API, { ua: TRACKER_UA })).text;
    report = newestReport(JSON.parse(body));
    if (!report || (bank && report.year < bank.report)) {
      status.warnings.push("the media search no longer lists the banked report");
      return done();
    }
    if (bank && bank.source.split("#")[0] === report.url && !process.argv.includes("--force")) return done();
    const res = await fetch(report.url, { headers: { "User-Agent": TRACKER_UA }, signal: AbortSignal.timeout(120_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${report.url}`);
    pdf = Buffer.from(await res.arrayBuffer());
  } catch (e) {
    status.warnings.push(String(e.message).slice(0, 200));
    return done();
  }

  const dir = mkdtempSync(path.join(tmpdir(), "scanlon-"));
  try {
    const file = path.join(dir, "report.pdf");
    writeFileSync(file, pdf);
    const table = indexTable(pdftotext(file, "-layout"), report.year);
    const decline = adjustedDecline(pdftotext(file));
    const out = JSON.stringify({ _about: ABOUT, report: report.year, source: `${report.url}#page=${table.page}`, decline, domains: DOMAINS })
      .slice(0, -1) + `,"scanlon":[\n${table.rows.map((r) => "  " + JSON.stringify(r)).join(",\n")}\n]}\n`;
    if (!bank || readFileSync(OUT, "utf8") !== out) {
      for (const r of table.rows) {
        const was = bank?.scanlon.find((b) => b[0] === r[0]);
        if (was && String(was) !== String(r)) console.log(`restated ${r[0]}: ${was.slice(1)} → ${r.slice(1)}`);
      }
      writeAtomic(OUT, out);
      status.changed = true;
    }
    status.report = report.year;
    // banked all the same; someone checks whether the sentence is gone or only reworded
    if (decline == null) status.pending.push(`Scanlon|no adjusted fall since 2007 read from the ${report.year} report`);
  } catch (e) {
    status.pending.push(`Scanlon|${report.year} report didn't read: ${String(e.message).slice(0, 200)} (${report.url})`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  done();
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) await main();
