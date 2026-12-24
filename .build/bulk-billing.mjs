/* National GP bulk-billing rates from AIHW's monthly Medicare workbook.
   Every read resolves the report's current public resource; unchanged validator
   headers skip the 58 MB workbook download. Rows are source observations only. */
import { existsSync, readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { TRACKER_UA, writeAtomic } from "./extract-common.mjs";

const OUT = "data/bulk-billing.json";
const PAGE = "https://www.aihw.gov.au/reports/medicare/medicare-bulk-billing-gp-attendances-monthly-data/data";
const CHECK = process.argv.includes("--check");
const STALE_DAYS = 150;

const xmlText = (s) => String(s).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
const colNum = (s) => [...s].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
const monthName = (date) => date.toISOString().slice(0, 7);
const nextMonth = (ym) => {
  const d = new Date(ym + "-01T00:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + 1);
  return monthName(d);
};
const monthEnd = (ym) => {
  const d = new Date(nextMonth(ym) + "-01T00:00:00Z");
  d.setUTCDate(0);
  return d.toISOString().slice(0, 10);
};

async function request(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: { "user-agent": TRACKER_UA, ...(options.headers || {}) },
    signal: AbortSignal.timeout(options.body ? 30_000 : 120_000),
  });
  if (!res.ok) throw Object.assign(new Error(`${options.method || "GET"} ${url} → HTTP ${res.status}`), { httpStatus: res.status, sourceUrl: url });
  return res;
}

export function aihwOutageError(e) {
  const status = e?.httpStatus;
  return !!e?.sourceUrl && new URL(e.sourceUrl).hostname === "www.aihw.gov.au"
    && (status === 403 || (status >= 500 && status < 600));
}

async function workbookResource() {
  const html = await (await request(PAGE)).text();
  const div = /<div class="s-downloadable-resources\s+([^>]*)>/.exec(html);
  if (!div) throw new Error("AIHW bulk-billing: downloadable-resources block not found");
  const attrs = Object.fromEntries([...div[1].matchAll(/([:\w-]+)="([^"]*)"/g)].map((m) => [m[1], xmlText(m[2])]));
  for (const k of ["data-report-node-guid", "data-current-node-id"]) if (!attrs[k]) throw new Error(`AIHW bulk-billing: no ${k}`);
  const query = {
    search: "", enableTagFilter: false, keywords: [], itemsPerPage: 10,
    filterByCurrentReport: false, filterByCurrentTopic: false, filterByContentType: false, contentType: "",
    filterByChildrenOfCurrentNode: true, filterByChildrenOfSelectedNode: "", orderByColumn: "NodeOrder",
    includeArchived: null, searchTerm: null, dateFrom: null, dateTo: null, topic: null, subtopics: null,
    resourceTypes: null, filterByItemNodeGUIDs: "",
    reportNodeGuid: attrs["data-report-node-guid"], currentNodeId: +attrs["data-current-node-id"],
    showDescription: true, showReportLink: false, showTopicsAndTags: false, showDate: false,
    showNumResults: false, isTopicLevel: false, ignoredResourceGuids: "", includeDataReports: false,
    page: 1, showRelatedtopics: false,
  };
  const listing = await (await request("https://www.aihw.gov.au/api/search/all-downloadable-resources", {
    method: "POST", headers: { "content-type": "application/json; charset=utf-8" }, body: JSON.stringify(query),
  })).json();
  const matches = (listing.results || []).filter((r) => /^Medicare bulk billing rates and bulk billed benefits for GP attendances$/.test(r.resultTitle.replace(/^Data tables:\s*/, "")) && r.resultFileType === "XLSX");
  if (matches.length !== 1) throw new Error(`AIHW bulk-billing: found ${matches.length} national workbooks`);
  return { url: new URL(matches[0].resultUrl, PAGE).href, title: matches[0].resultTitle };
}

function unzipWorkbook(buf) {
  const p = `${tmpdir()}/auspol-bulk-billing-${process.pid}.xlsx`;
  writeFileSync(p, buf);
  try {
    const members = execFileSync("unzip", ["-Z1", p], { encoding: "utf8" }).split("\n");
    const names = ["xl/workbook.xml", "xl/_rels/workbook.xml.rels"];
    const out = Object.fromEntries(names.map((n) => [n, execFileSync("unzip", ["-p", p, n], { encoding: "utf8", maxBuffer: 2 << 20 })]));
    const sheet = /<sheet\b[^>]*name="Table 1"[^>]*r:id="([^"]+)"/.exec(out["xl/workbook.xml"]);
    const rel = sheet && new RegExp(`<Relationship\\b[^>]*Id="${sheet[1]}"[^>]*Target="([^"]+)"`).exec(out["xl/_rels/workbook.xml.rels"]);
    if (!rel) throw new Error("AIHW bulk-billing: Table 1 relationship not found");
    if (members.includes("xl/sharedStrings.xml")) names.push("xl/sharedStrings.xml");
    names.push("xl/" + rel[1].replace(/^\/?(xl\/)?/, ""));
    for (const n of names.slice(2)) out[n] = execFileSync("unzip", ["-p", p, n], { encoding: "utf8", maxBuffer: 32 << 20 });
    return out;
  } finally {
    try { unlinkSync(p); } catch { /* temp cleanup */ }
  }
}

/* Read a transposed worksheet by cell address, resolving shared strings; never
   by the columns a particular release happens to leave empty. */
function worksheetRows(xml, strings) {
  return [...xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)].map((row) => {
    const cells = new Map();
    for (const c of row[1].matchAll(/<c\s+([^>]*)>([\s\S]*?)<\/c>/g)) {
      const ref = /\br="([A-Z]+)\d+"/.exec(c[1]);
      if (!ref) continue;
      const type = /\bt="([^"]+)"/.exec(c[1])?.[1];
      const raw = /<v>([\s\S]*?)<\/v>/.exec(c[2])?.[1];
      const inline = /<is>([\s\S]*?)<\/is>/.exec(c[2])?.[1];
      let value = null;
      if (type === "s" && raw != null) value = strings[+raw];
      else if (type === "inlineStr" && inline != null) value = xmlText([...inline.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join(""));
      else if (raw != null) value = +raw;
      if (value != null) cells.set(colNum(ref[1]), type === "n" || type == null ? Number(value) : value);
    }
    return cells;
  });
}

export function nationalRateRows(parts) {
  const workbook = parts["xl/workbook.xml"], rels = parts["xl/_rels/workbook.xml.rels"];
  const sheet = /<sheet\b[^>]*name="Table 1"[^>]*r:id="([^"]+)"/.exec(workbook);
  if (!sheet) throw new Error("AIHW bulk-billing: workbook has no Table 1");
  const rel = new RegExp(`<Relationship\\b[^>]*Id="${sheet[1]}"[^>]*Target="([^"]+)"`).exec(rels);
  if (!rel) throw new Error(`AIHW bulk-billing: Table 1 relationship ${sheet[1]} not found`);
  const target = "xl/" + rel[1].replace(/^\/?(xl\/)?/, "");
  if (!parts[target]) throw new Error(`AIHW bulk-billing: worksheet ${target} not found`);
  const strings = [...(parts["xl/sharedStrings.xml"] || "").matchAll(/<si>([\s\S]*?)<\/si>/g)]
    .map((m) => xmlText([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join("")));
  const rows = worksheetRows(parts[target], strings);
  const title = rows[0]?.get(1);
  if (title !== "Table 1: Medicare bulk-billing rates and bulk billed benefits for GP attendances for Australia") {
    throw new Error(`AIHW bulk-billing: unexpected Table 1 title: ${title}`);
  }
  const head = rows[1];
  if (head?.get(1) !== "Demography" || head.get(2) !== "Demography value" || head.get(3) !== "Metric") {
    throw new Error("AIHW bulk-billing: Table 1 headings changed");
  }
  const dates = new Map();
  for (const [col, serial] of head) {
    if (col < 4) continue;
    if (!Number.isFinite(serial)) throw new Error(`AIHW bulk-billing: month heading ${col} is not numeric`);
    const d = new Date(Date.UTC(1899, 11, 30) + serial * 864e5);
    if (Number.isNaN(+d) || d.getUTCDate() !== 1) throw new Error(`AIHW bulk-billing: invalid month heading ${serial}`);
    dates.set(col, monthName(d));
  }
  const rate = rows.slice(2).filter((r) => r.get(1) === "Total" && r.get(2) === "Total" && r.get(3) === "Bulk-billing rate");
  if (rate.length !== 1) throw new Error(`AIHW bulk-billing: ${rate.length} national total rate rows`);
  const out = [];
  for (const [col, ym] of [...dates].sort((a, b) => a[0] - b[0])) {
    if (out.length && nextMonth(out.at(-1).ym) !== ym) throw new Error(`AIHW bulk-billing: gap before ${ym}`);
    const v = rate[0].get(col);
    if (!Number.isFinite(v) || v < 0 || v > 1) throw new Error(`AIHW bulk-billing: ${ym} has invalid rate ${v}`);
    out.push({ date: monthEnd(ym), ym, v: Math.round(v * 1000) / 10 });
  }
  if (out.length < 400 || out[0].ym !== "1984-02") throw new Error(`AIHW bulk-billing: ${out.length} monthly rows from ${out[0]?.ym}`);
  return out.map(({ date, v }) => ({ date, v }));
}

export function validateRateRows(rows) {
  if (!Array.isArray(rows) || rows.length < 400) throw new Error("bulk-billing: national history is too short");
  rows.forEach((r, i) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.date) || !Number.isFinite(r.v) || r.v < 0 || r.v > 100 || Math.round(r.v * 10) !== r.v * 10) {
      throw new Error(`bulk-billing: invalid row ${i + 1}`);
    }
    const d = new Date(r.date + "T00:00:00Z");
    const next = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));
    next.setUTCDate(0);
    if (next.toISOString().slice(0, 10) !== r.date) throw new Error(`bulk-billing: ${r.date} is not a month end`);
    if (i && nextMonth(rows[i - 1].date.slice(0, 7)) !== r.date.slice(0, 7)) throw new Error(`bulk-billing: month gap at ${r.date}`);
  });
}

const ABOUT = "AIHW Medicare bulk billing of GP attendances: monthly data, Table 1, national Total/Total bulk-billing rate. Rows are the source workbook's monthly national rates by date of service, converted from proportions to percentages and rounded to one decimal place. The source may revise recent observations as claims arrive or change. This measures attendances, not patients, practices or benefits. Built by .build/bulk-billing.mjs; never hand-edit.";

function finish(next, changed) {
  const rows = next.rate.rows;
  validateRateRows(rows);
  const latest = rows.at(-1).date;
  const stale = (Date.now() - Date.parse(latest)) / 864e5 > STALE_DAYS ? ["gpBulkBilling"] : [];
  if (changed && !CHECK) writeAtomic(OUT, JSON.stringify(next, null, 2) + "\n");
  console.log("BULKBILLING_STATUS " + JSON.stringify({ changed, rows: rows.length, latest, stale }));
  return next;
}

async function main() {
  const old = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : null;
  const found = await workbookResource();
  let unchanged = false;
  if (old?.source?.workbook === found.url && (old.source.etag || old.source.lastModified)) {
    const head = await request(found.url, { method: "HEAD" });
    unchanged = (!old.source.etag || head.headers.get("etag") === old.source.etag)
      && (!old.source.lastModified || head.headers.get("last-modified") === old.source.lastModified);
  }
  if (unchanged) return finish(old, false);
  const res = await request(found.url);
  const buf = Buffer.from(await res.arrayBuffer());
  if (!buf.subarray(0, 2).equals(Buffer.from("PK"))) throw new Error("AIHW bulk-billing: download is not a workbook");
  const rows = nationalRateRows(unzipWorkbook(buf));
  const next = {
    _about: ABOUT,
    source: {
      page: PAGE, workbook: found.url, title: found.title,
      lastModified: res.headers.get("last-modified"), etag: res.headers.get("etag"),
    },
    rate: { label: "GP bulk-billing rate", basis: "AIHW national Total/Total, monthly by date of service; percent of attendances", rows },
  };
  return finish(next, !old || JSON.stringify(old) !== JSON.stringify(next));
}

if (/(?:^|\/)bulk-billing\.mjs$/.test(process.argv[1] || "")) main().catch((e) => {
  if (aihwOutageError(e) && existsSync(OUT)) {
    console.log(`warning AIHW: ${e.message}; the filed bulk-billing rows stand`);
    finish(JSON.parse(readFileSync(OUT, "utf8")), false);
    return;
  }
  console.error(e.stack || e.message);
  process.exit(1);
});
