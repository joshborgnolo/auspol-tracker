/* extract-leader-splits.mjs – the approve/disapprove shares behind past terms'
   NET leader ratings (data/cycleApproval carries nets alone for most pollsters),
   gathered into data/leader-splits.csv:
     node .build/extract-leader-splits.mjs            rebuild from the cached sources
     node .build/extract-leader-splits.mjs --wiki DIR first re-read DIR/<year>.wiki
                                                      (raw wikitext) into wikipedia-leaders.csv
     node .build/extract-leader-splits.mjs --newspoll DIR  first re-read DIR/*.txt
                                                      (`pdftotext -layout`) into newspoll-releases.csv
   gen-data §4m attaches a row only to a net the site already holds that it
   reproduces, so nothing here adds or changes a net reading.

   SOURCES (.build/leader-splits-src/, gathered 2026-11-29), best first:
   - newspoll-releases.csv: both leaders' satisfaction figures read from
     Newspoll's own federal releases as the Internet Archive holds them
     (newspoll.com.au/image_uploads/ and polling.newspoll.com.au/image_uploads/,
     2001–2013), each printing both leaders' last six or so waves; `release` is
     the file. The releases are © Newspoll (credit Newspoll and The
     Australian); only these figures are kept.
   - newspoll-2007-2012.csv: both leaders' Newspoll satisfaction, from the
     "ALP sat" and "Coa sat" sheets of FED_newspoll_data.xlsx in
     github.com/clintonboys/emma-chisit (commit 9e725f07).
   - mumble-newspoll-opposition.csv: Newspoll's opposition leader, every poll
     November 1985 to June 2003, from Peter Brent's table "Newspoll Opposition
     leader approval ratings" (mumble.com.au/oppleader2.htm, the Internet
     Archive's 30 July 2003 copy; all 374 rows' satisfied less dissatisfied
     make its printed net). Dated at the last fieldwork day; `fieldwork` is as
     printed. Newspoll's figures: credit Newspoll and The Australian.
   - adjudicated.csv: where sources disagreed, what was reported at the time,
     which stands over every other source. Wikipedia's 2019 table prints
     13 May and 15 July 2018's Newspolls in each other's rows, and the
     disapproval shares of 8 November 2015 wrongly; The Poll Bludger's posts
     of those days give the nets the site already holds.
   - press-and-blogs.csv: single waves and trend-table columns gathered
     2026-11-29, one `source_url` a row, each checked against that page: Essential's
     own approval posts and 2008 report PDFs (essentialvision.com.au); Newspoll
     as The Poll Bludger and Kevin Bonham reported it 2017–2022; Newspoll
     tables printed by The Australian (2007) and a mirrored release (2005);
     ozpolitics.info and Andrew Catsaras's blog; one Canberra Times report
     (1991). Figures and links only.
   - newspoll-pm-1985-2015.csv: Newspoll's prime-minister satisfaction with
     each poll's first and last fieldwork day, November 1985 to March 2015, from
     data/leader_sat_data/leader_satisfaction.csv in the same emma-chisit commit
     (scraped there from Newspoll's own history).
   - wikipedia-leaders.csv: the leadership tables of "Opinion polling for the
     {2013,2016,2019,2022,2025} Australian federal election" (CC BY-SA;
     revisions 1387933822, 1388226915, 1388031560, 1388157069, 1388229882).
   - data/resolve-political-monitor.csv and data/essential-report.csv, the
     pollsters' own files.
   - data/acnielsen-polls.csv, AC Nielsen's reports as transcribed.
   - data/trove-leader-approval.csv, the Morgan Gallup ratings mined from
     Trove (1971–72 is filed nowhere else here).
   - retained NewsBank gross approvals only from data/newspapers-leader-ratings.csv,
     measured as approval/approve-disapprove for the national/all-voters population,
     with exact quotations in data/newsbank-leader-approval-quotes.json and a
     matching retained docref/PDF/receipt. This lane sits after the press and
     AC Nielsen sources, before AEForecasts; other measures never enter it.
   - aeforecasts-government-leader.csv: the prime minister's GLApp/GLDis from
     github.com/d-j-hirst/aus-polling-analyser, analysis/Data/poll-data-fed.csv
     (commit 56e4732d); 1985 on, dated at the fieldwork midpoint.
*/
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { writeAtomic } from "./atomic-write.mjs";
const HERE = path.dirname(fileURLToPath(import.meta.url)), SRC = path.join(HERE, "leader-splits-src"), DATA = path.join(HERE, "..", "data");

/* ---------------------------------------------------------- Wikipedia tables */
const WIKI_NAMES = /\b(Rudd|Gillard|Abbott|Turnbull|Shorten|Morrison|Albanese|Dutton|Nelson|Howard)\b/;
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const clean = (s) => s.replace(/<!--[\s\S]*?-->/g, "").replace(/<ref[^>]*\/>/g, "").replace(/<ref[^>]*>[\s\S]*?<\/ref>/g, "")
  .replace(/\{\{(?:efn|refn|sfn|cite)[^{}]*(?:\{\{[^{}]*\}\}[^{}]*)*\}\}/gi, "").replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1");
const text = (s) => s.replace(/\{\{[^{}]*\}\}/g, "").replace(/\[https?:\S+\s+([^\]]+)\]/g, "$1").replace(/\[https?:[^\]]*\]/g, "").replace(/<[^>]+>/g, " ").replace(/'''?/g, "").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
function cellsOf(row) {
  const out = [];
  for (const line of row.split("\n")) {
    if (/^\s*(\{\||\|\}|\|\+|\|-)/.test(line)) continue;
    const m = line.match(/^\s*([|!])(.*)$/);
    if (!m) { if (out.length) out[out.length - 1].raw += " " + line; continue; }
    for (const part of m[2].split(/\|\||!!/)) out.push({ th: m[1] === "!", raw: part });
  }
  return out.map((c) => {
    const k = c.raw.indexOf("|");
    const attr = k >= 0 && !/\{\{[^}]*$/.test(c.raw.slice(0, k)) ? c.raw.slice(0, k) : "";
    return { th: c.th, text: text(attr || k === 0 ? c.raw.slice(k + 1) : c.raw),
      cs: +(attr.match(/colspan\s*=\s*"?(\d+)/i) || [0, 1])[1], rs: +(attr.match(/rowspan\s*=\s*"?(\d+)/i) || [0, 1])[1] };
  });
}
export function endDate(s) {
  const all = [...s.replace(/[–—]/g, "-").matchAll(/(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?(?:\s+(\d{4}))?/g)];
  const y = s.match(/\b(?:19|20)\d\d\b/g);
  if (!all.length || !y) return null;
  const last = all[all.length - 1], m = MON[last[2].toLowerCase()];
  return m ? `${last[3] || y[y.length - 1]}-${String(m).padStart(2, "0")}-${String(last[1]).padStart(2, "0")}` : null;
}
export function parsePage(wiki) {
  const out = [];
  for (const tm of clean(wiki).matchAll(/\{\|(?:(?!\{\|)[\s\S])*?\n\s*\|\}/g)) {
    if (!/Satisf|Approv/.test(tm[0])) continue;
    const cols = []; let carry = [];
    for (const row of tm[0].split(/\n\s*\|-[^\n]*/)) {
      const cells = cellsOf(row); if (!cells.length) continue;
      /* lay the row on the grid, stepping over cells a rowspan holds */
      const grid = []; let x = 0;
      const held = carry.map((h) => h && h.left > 0);
      for (const c of cells) {
        while (held[x]) x++;
        for (let k = 0; k < c.cs; k++) grid[x + k] = c;
        x += c.cs;
      }
      for (let i = 0; i < Math.max(carry.length, grid.length); i++) {
        if (held[i]) { if (!grid[i]) grid[i] = carry[i].c; carry[i].left--; }
        else if (grid[i] && grid[i].rs > 1) carry[i] = { c: grid[i], left: grid[i].rs - 1 };
      }
      if (cells.every((c) => c.th)) {
        grid.forEach((c, i) => {
          if (!c) return;
          const col = (cols[i] ||= {});
          const t = c.text;
          if (/^dis(satisf|approv)/i.test(t)) col.kind = "dis";
          else if (/^(satisf|approv)/i.test(t)) col.kind = "app";
          else if (/^net/i.test(t)) col.kind = "net";
          else if (/don.?t know|unsure|undecided|uncommitted|neither/i.test(t)) col.kind = "und";
          const n = t.match(WIKI_NAMES); if (n) col.leader = n[1];
        });
        continue;
      }
      const date = grid[0] && endDate(grid[0].text), firm = grid[1] && grid[1].text;
      if (!date || !firm) continue;
      const by = {};
      grid.forEach((c, i) => {
        const col = cols[i]; if (!col || !col.kind || !col.leader || col.kind === "net") return;
        const m = c.text.replace(/[−–]/g, "-").match(/^(\d+(?:\.\d+)?)\s*%?/);
        if (m) (by[col.leader] ||= {})[col.kind] = +m[1];
      });
      for (const [leader, v] of Object.entries(by)) if (v.app != null && v.dis != null && v.app + v.dis <= 101) out.push({ date, firm, leader, app: v.app, dis: v.dis });
    }
  }
  return out;
}

/* ------------------------------------------------------- Newspoll's releases */
/* a wave's last day: "September 26-28 2003", "October 31 - November 2 2003", "3-5 April 2009" */
export function waveEnd(s) {
  const t = s.replace(/[–—]/g, "-").replace(/\*|\+|#/g, "");
  const yr = t.match(/(19|20)\d\d(?!.*(19|20)\d\d)/); if (!yr) return null;
  const parts = [...t.slice(0, yr.index).matchAll(/([A-Za-z]{3,})|(\d{1,2})/g)];
  let month = null, day = null, lastDay = null, lastMonth = null, seenDay = false;
  for (const p of parts) {
    if (p[1]) { const m = MON[p[1].slice(0, 3).toLowerCase()]; if (m) { lastMonth = m; if (seenDay && day == null) day = lastDay; } }
    else { lastDay = +p[2]; seenDay = true; }
  }
  return lastMonth && lastDay ? `${yr[0]}-${String(lastMonth).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}` : null;
}
export function parseNewspoll(txt) {
  const L = txt.split("\n"), out = [];
  let role = null, leader = null, q = "";
  for (let i = 0; i < L.length; i++) {
    const line = L[i].trim();
    if (/SATISFIED OR DISSATISFIED WITH THE WAY/.test(line)) {
      q = [line, (L[i + 1] || "").trim(), (L[i + 2] || "").trim()].join(" ").split("?")[0];
      role = /LEADER OF THE\s+OPPOSITION/.test(q) ? "opp" : /PRIME\s+MINISTER/.test(q) ? "pm" : null;
      const names = [...q.matchAll(/\b(?:MR|MS)\.?\s+(?:[A-Z]+\s+)?([A-Z]+)\b/g)].map((m) => m[1]);
      leader = names.length === 1 ? names[0] : null;
      continue;
    }
    if (/\?\s*$/.test(line) && !/SATISF/.test(line) && /^(WHO|IF|DO|AND|HOW|WHICH|THINKING)\b/.test(line)) role = null;
    if (/^(WHO |IF A |WHICH )/.test(line)) role = null;
    if (!role) continue;
    const sub = line.match(/^(?:Mr|Ms)\.?\s+(?:[A-Z][a-z]+\s+)?([A-Z][A-Za-z]+)\s*%?[\s%]*$/);
    if (sub) { leader = sub[1].toUpperCase(); continue; }
    const m = line.match(/^(.*?(?:19|20)\d\d\s*[*+#]?)\s{2,}(\d{1,2})\s+(\d{1,2})\s+(\d{1,2})\s*$/);
    if (!m || !leader || /election/i.test(m[1])) continue;
    const date = waveEnd(m[1]), S = +m[2], D = +m[3], U = +m[4];
    if (date && Math.abs(S + D + U - 100) <= 1) out.push({ date, role, leader: leader[0] + leader.slice(1).toLowerCase(), app: S, dis: D, und: U });
  }
  return out;
}

/* ------------------------------------------------------------------- the merge */
const csv = (f) => {
  const rows = [[""]]; let q = false;
  const t = fs.readFileSync(f, "utf8").replace(/^\uFEFF/, "");
  for (let i = 0; i < t.length; i++) {
    const c = t[i], row = rows[rows.length - 1];
    if (q) { if (c !== '"') row[row.length - 1] += c; else if (t[i + 1] === '"') { row[row.length - 1] += c; i++; } else q = false; }
    else if (c === '"') q = true;
    else if (c === ",") row.push("");
    else if (c === "\n") rows.push([""]);
    else if (c !== "\r") row[row.length - 1] += c;
  }
  const [h, ...body] = rows.filter((r) => r.length > 1 || r[0] !== "");
  return body.map((v) => Object.fromEntries(h.map((k, i) => [k, v[i] ?? ""])));
};
/* a pollster under whichever name a source gives it */
export function houseKey(f) {
  const s = f.toLowerCase();
  for (const [re, k] of [[/newspoll/, "newspoll"], [/nielsen/, "nielsen"], [/essential/, "essential"], [/agb|mcnair/, "agb"], [/ipsos/, "ipsos"], [/morning/, "morningconsult"], [/resolve/, "resolve"], [/yougov/, "yougov"], [/freshwater/, "freshwater"], [/reachtel/, "reachtel"], [/morgan/, "morgan"], [/redbridge/, "redbridge"], [/demos/, "demosau"], [/quadrant/, "quadrant"], [/spectre/, "spectre"]]) if (re.test(s)) return k;
  return s.replace(/[^a-z]/g, "");
}
const WIKI_CSV = path.join(SRC, "wikipedia-leaders.csv"), NP_CSV = path.join(SRC, "newspoll-releases.csv");
const quote = (v) => (/[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v));
const table = (head, rows) => [head.join(","), ...rows.map((r) => head.map((k) => quote(r[k] ?? "")).join(","))].join("\n") + "\n";

const approvalQuoteText = (s) => String(s).replace(/<br\s*\/?\s*>/gi, "\n").replace(/<[^>]+>/g, " ")
  .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, " ")
  .replace(/\u00ad/g, "").replace(/\s+/g, " ").trim();
const NEWSBANK_LEADER = {
  andrew_peacock: "Peacock", bill_shorten: "Shorten", malcolm_turnbull: "Turnbull",
  malcolm_fraser: "Fraser", scott_morrison: "Morrison", anthony_albanese: "Albanese",
  peter_dutton: "Dutton", sussan_ley: "Ley",
};
/* A retained-text approval lane, not a general import of every NewsBank metric.
   Matching receipt/PDF hashes, direct quotations and explicit role/surname
   mappings are per-record preconditions. Anything lacking either a quotation or
   a declared incompatibility hold fails rather than silently entering the lane. */
export function newsBankApprovalSources() {
  const curated = JSON.parse(fs.readFileSync(path.join(DATA, "newsbank-leader-approval-quotes.json"), "utf8"));
  const key = (r) => [r.date, r.leader, r.role, r.article_id].join("|");
  const quotations = new Map(), exclusions = new Set();
  for (const row of curated.records) { const k = key(row); assert(!quotations.has(k), `duplicate NewsBank quote key ${k}`); quotations.set(k, row); }
  for (const row of curated.exclusions) exclusions.add(key(row));
  const out = [], seenQuotes = new Set();
  for (const r of csv(path.join(DATA, "newspapers-leader-ratings.csv"))) {
    if (!/^news\/[A-Z0-9]+$/.test(r.article_id) || !["approval", "approve-disapprove"].includes(r.measure)) continue;
    if (r.base !== "all voters" || !["pm", "opposition"].includes(r.role) || !NEWSBANK_LEADER[r.leader]) continue;
    if (r.approve === "" || r.disapprove === "") continue;
    const k = key(r), quoted = quotations.get(k);
    if (!quoted) {
      if (exclusions.has(k)) continue;
      throw new Error(`${k}: retained gross-evidence candidate needs an exact quotation or an explicit incompatibility hold`);
    }
    seenQuotes.add(k);
    const rel = r.url.replace(/^https:\/\/auspoltracker\.com\/data\//, "");
    assert(rel.startsWith("historical-polls/newsbank/") && rel.endsWith(".pdf"), `${k}: retained NewsBank PDF required`);
    const pdfFile = path.join(DATA, rel), receiptFile = pdfFile.replace(/\.pdf$/, ".receipt.json");
    assert(fs.existsSync(pdfFile) && fs.existsSync(receiptFile), `${k}: retained PDF/receipt must exist`);
    const receipt = JSON.parse(fs.readFileSync(receiptFile, "utf8"));
    assert.equal(receipt.kind, "newsbank-text-rendition");
    assert.equal(receipt.docref, r.article_id, `${k}: receipt docref`);
    assert.equal(receipt.pdf, path.join("data", rel).replaceAll("\\", "/"));
    assert(receipt.title && receipt.published && receipt.source, `${k}: full article identity required`);
    assert(receipt.bodyHtml && receipt.captureSha256 && receipt.pdfSha256, `${k}: complete retained source receipt`);
    const plain = approvalQuoteText(receipt.bodyHtml);
    assert(plain.length >= 80 && plain.includes(approvalQuoteText(quoted.quote)), `${k}: direct quotation is absent from the retained article`);
    assert(quoted.quote.includes(Number(r.approve).toString()) && quoted.quote.includes(Number(r.disapprove).toString()), `${k}: quotation does not include both cited shares`);
    assert.deepEqual(createHash("sha256").update(fs.readFileSync(pdfFile)).digest("hex"), receipt.pdfSha256, `${k}: retained PDF identity hash`);
    out.push({
      rank: 3.5, source: `NewsBank ${r.article_id}`, house: houseKey(r.pollster),
      date: r.date, role: r.role === "pm" ? "pm" : "opp", leader: NEWSBANK_LEADER[r.leader],
      app: Number(r.approve), dis: Number(r.disapprove),
      newsBankReceipt: `data/${path.relative(DATA, receiptFile).replaceAll("\\", "/")}`,
      newsBankPdf: `data/${rel}`, evidenceQuote: quoted.quote,
    });
  }
  for (const k of quotations.keys()) assert(seenQuotes.has(k), `${k}: quotation is not linked to the matching retained value row`);
  return out;
}

export function sources() {
  const out = [], add = (rank, source, r) => {
    const und = r.uncommitted == null || r.uncommitted === "" ? null : Number(r.uncommitted);
    if (und != null && und >= 0 && r.app + r.dis + und <= 101) { out.push({ rank, source, ...r, und }); return; }
    if (und != null) throw new Error(`${r.date}|${r.house || "newspoll"}|${r.role}: invalid uncommitted ${r.uncommitted}`);
    if (r.date && Number.isFinite(r.app) && Number.isFinite(r.dis) && r.app >= 0 && r.dis >= 0 && r.app + r.dis <= 101) out.push({ rank, source, ...r });
  };
  for (const r of csv(path.join(SRC, "adjudicated.csv"))) add(-1, r.basis ? "Reconstructed" : "Adjudicated",
    { house: r.house, date: r.date, role: r.role, leader: r.leader, app: +r.approve, dis: +r.disapprove, basis: r.basis || null });
  for (const r of csv(NP_CSV)) add(0, "Newspoll release", { house: "newspoll", date: r.date, role: r.role, leader: r.leader, app: +r.satisfied, dis: +r.dissatisfied, uncommitted: r.uncommitted });
  for (const r of csv(path.join(SRC, "newspoll-2007-2012.csv"))) add(1, "emma-chisit", { house: "newspoll", date: r.date, role: r.role, leader: r.leader, app: +r.satisfied, dis: +r.dissatisfied });
  for (const r of csv(path.join(SRC, "newspoll-pm-1985-2015.csv"))) add(1, "emma-chisit PM", { house: "newspoll", date: r.end, role: "pm", leader: "", app: +r.satisfied, dis: +r.dissatisfied });
  for (const r of csv(path.join(SRC, "mumble-newspoll-opposition.csv"))) add(1.5, "Mumble", { house: "newspoll", date: r.date, role: "opp", leader: r.leader, app: +r.satisfied, dis: +r.dissatisfied });
  for (const r of csv(path.join(SRC, "press-and-blogs.csv"))) add(3, "Press and blogs", { house: r.house, date: r.date, role: r.role, leader: r.leader, app: +r.approve, dis: +r.disapprove });
  for (const r of csv(path.join(SRC, "newspoll-2019-user-splits.csv"))) add(3, "User-supplied Newspoll report", { house: houseKey(r.house), date: r.date, role: r.role, leader: r.leader, app: +r.approve, dis: +r.disapprove, uncommitted: r.uncommitted });
  /* a table names the leader, not the office: the office is who held it that day */
  const PM = [["2007-11-24", "Howard"], ["2010-06-24", "Rudd"], ["2013-06-27", "Gillard"], ["2013-09-18", "Rudd"], ["2015-09-15", "Abbott"], ["2018-08-24", "Turnbull"], ["2022-05-23", "Morrison"], ["2099-01-01", "Albanese"]];
  const pmOn = (d) => PM.find((p) => d < p[0])[1];
  for (const r of csv(WIKI_CSV)) add(2, "Wikipedia", { house: houseKey(r.firm), date: r.date, role: pmOn(r.date) === r.leader ? "pm" : "opp", leader: r.leader, app: +r.approve, dis: +r.disapprove });
  const res = csv(path.join(DATA, "resolve-political-monitor.csv")).filter((r) => /^(pm|opp_leader)_performance$/.test(r.dataset) && r.key === "National" && /^TOTAL (GOOD|POOR)$/.test(r.answer));
  const ess = csv(path.join(DATA, "essential-report.csv")).filter((r) => /^approval_of_(scott_morrison|anthony_albanese|peter_dutton)$/.test(r.dataset) && /^total:? (approve|disapprove)$/i.test(r.answer) && !r.key && (!r.dimension || r.dimension === "item"));
  const sides = (rows, source, house, whoOf, isApp) => {
    const m = new Map();
    for (const r of rows) { const k = r.dataset + "|" + r.date, o = m.get(k) || m.set(k, { r }).get(k); o[isApp(r.answer) ? "app" : "dis"] = +r.value_pct; }
    for (const o of m.values()) { const w = whoOf(o.r); if (w) add(3, source, { house, date: o.r.date, ...w, app: o.app, dis: o.dis }); }
  };
  /* before the May 2022 election the file's two sets go by the PERSON, under the office each holds now:
     pm_performance is Albanese, then opposition leader, and opp_leader_performance is Morrison (April
     2021: 35 good, 41 poor is the −6 on file for Albanese) */
  sides(res, "Resolve", "resolve", (r) => {
    const pmSet = r.dataset === "pm_performance";
    if (r.date < "2022-05-22") return pmSet ? { role: "opp", leader: "Albanese" } : { role: "pm", leader: "Morrison" };
    return pmSet ? { role: "pm", leader: "Albanese" } : r.date < "2025-05-03" ? { role: "opp", leader: "Dutton" } : null;
  }, (a) => a === "TOTAL GOOD");
  sides(ess, "Essential", "essential", (r) => { const leader = { scott_morrison: "Morrison", anthony_albanese: "Albanese", peter_dutton: "Dutton" }[r.dataset.slice("approval_of_".length)]; return { role: pmOn(r.date) === leader ? "pm" : "opp", leader }; }, (a) => /(^|\s)approve$/i.test(a));
  /* AC Nielsen's own annual reports, as transcribed (data/acnielsen-polls.csv) */
  const cap = (x) => x.charAt(0).toUpperCase() + x.slice(1);
  for (const r of csv(path.join(DATA, "acnielsen-polls.csv"))) for (const [who, a, d, role] of [["pm", "pm_approve", "pm_disapprove", "pm"], ["opp_leader", "ol_approve", "ol_disapprove", "opp"]])
    if (r[who] && r[a] && r[d]) add(3, "AC Nielsen", { house: "nielsen", date: r.date, role, leader: cap(r[who]), app: +r[a], dis: +r[d] });
  /* the Morgan Gallup ratings mined from Trove's newspapers (data/trove-leader-approval.csv) */
  const SURNAME = { john_gorton: "Gorton", william_mcmahon: "McMahon", gough_whitlam: "Whitlam", bill_snedden: "Snedden", malcolm_fraser: "Fraser", bill_hayden: "Hayden", bob_hawke: "Hawke", andrew_peacock: "Peacock", john_howard: "Howard", paul_keating: "Keating", john_hewson: "Hewson", alexander_downer: "Downer" };
  for (const r of csv(path.join(DATA, "trove-leader-approval.csv"))) {
    if (r.base !== "all" || r.measure !== "job-rating" || !r.approve || !r.disapprove || r.date < "1971" || !/^(pm|opposition)$/.test(r.role) || !SURNAME[r.leader]) continue;
    add(3, "Trove", { house: houseKey(r.pollster), date: r.date, role: r.role === "pm" ? "pm" : "opp", leader: SURNAME[r.leader], app: +r.approve, dis: +r.disapprove });
  }
  for (const r of newsBankApprovalSources()) add(r.rank, r.source, r);
  for (const r of csv(path.join(SRC, "aeforecasts-government-leader.csv"))) add(4, "AEForecasts", { house: houseKey(r.firm), date: r.mid_date, role: "pm", leader: "", app: +r.approve, dis: +r.disapprove });
  return out;
}
/* one row a wave: the same house and office within three days, from different
   sources, is one poll, and the best source's figures stand. `others` counts
   the further sources that print it and `agree` those within a point */
export function merge(rows) {
  const day = (d) => Date.parse(d + "T00:00:00Z") / 86400000, kept = [];
  const by = new Map();
  for (const r of [...rows].sort((a, b) => a.rank - b.rank || a.date.localeCompare(b.date))) {
    const k = r.house + "|" + r.role, list = by.get(k) || by.set(k, []).get(k);
    const twin = list.filter((q) => Math.abs(day(q.date) - day(r.date)) <= 3 && !q.seen.has(r.source) && (!r.leader || !q.leader || r.leader === q.leader))
      .sort((a, b) => Math.abs(day(a.date) - day(r.date)) - Math.abs(day(b.date) - day(r.date)))[0];
    if (twin) {
      twin.seen.add(r.source);
      twin.others++;
      if (Math.abs(twin.app - r.app) <= 1 && Math.abs(twin.dis - r.dis) <= 1) {
        twin.agree++;
        // A named corroborating source may fill a blank label, never a figure.
        if (!twin.leader && r.source === "Trove" && r.leader) twin.leader = r.leader;
        if (twin.und == null && r.und != null) twin.und = r.und;
      }
      continue;
    }
    if (list.some((q) => q.date === r.date && q.app === r.app && q.dis === r.dis)) continue;
    const o = { ...r, seen: new Set([r.source]), others: 0, agree: 0 }; list.push(o); kept.push(o);
  }
  return kept.sort((a, b) => a.date.localeCompare(b.date) || a.house.localeCompare(b.house) || a.role.localeCompare(b.role));
}
const build = () => {
  const all = sources(), m = merge(all);
  return { all, m, text: table(["date", "house", "role", "leader", "approve", "disapprove", "uncommitted", "source", "others", "agree"], m.map((r) => ({ ...r, approve: r.app, disapprove: r.dis, uncommitted: r.und }))) };
};
export const splitsTable = () => build().text;
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const w = process.argv.indexOf("--wiki");
  if (w > 0) {
    const dir = process.argv[w + 1], rows = [];
    for (const y of [2013, 2016, 2019, 2022, 2025]) for (const r of parsePage(fs.readFileSync(path.join(dir, y + ".wiki"), "utf8"))) rows.push({ page: y, date: r.date, firm: r.firm, leader: r.leader, approve: r.app, disapprove: r.dis });
    writeAtomic(WIKI_CSV, table(["page", "date", "firm", "leader", "approve", "disapprove"], rows));
  }
  const n = process.argv.indexOf("--newspoll");
  if (n > 0) {
    const dir = process.argv[n + 1], rows = [];
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".txt")).sort()) for (const r of parseNewspoll(fs.readFileSync(path.join(dir, f), "utf8"))) rows.push({ release: f.replace(/\.txt$/, ".pdf"), date: r.date, role: r.role, leader: r.leader, satisfied: r.app, dissatisfied: r.dis, uncommitted: r.und });
    writeAtomic(NP_CSV, table(["release", "date", "role", "leader", "satisfied", "dissatisfied", "uncommitted"], rows));
  }
  const { all, m, text } = build();
  writeAtomic(path.join(DATA, "leader-splits.csv"), text);
  const shared = m.reduce((a, r) => a + r.others, 0), agree = m.reduce((a, r) => a + r.agree, 0);
  console.log(`leader-splits: ${all.length} source rows → ${m.length} waves; of ${shared} second printings ${agree} agree within a point (${(100 * agree / shared).toFixed(1)}%)`);
}
