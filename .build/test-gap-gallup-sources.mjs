import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import vm from "node:vm";
import { GAP_WAVES, gapGallupSource } from "./gap-gallup-sources.mjs";
import { GALLUP_DOWNLOAD_DIR } from "./early-gallup-table-sources.mjs";
import { parseCsv } from "./build-trove-leadership.mjs";

assert.equal(GAP_WAVES.length, 57);
assert.equal(new Set(GAP_WAVES.map((w) => `${w.cycle}|${w.date}|${w.firm}`)).size, 57);
const SOURCED = GAP_WAVES.filter((w) => w.source), UNTRACED = GAP_WAVES.filter((w) => !w.source);
/* 13 polls no page prints: Morgan's table of 1960-72 leaves them out, and stood as their source until 2 January 2027 */
assert.equal(UNTRACED.length, 13);
assert(UNTRACED.every((w) => w.relation === "untraced"));
assert.equal(new Set(SOURCED.map((w) => w.source.articleId)).size, 17);
assert.equal(SOURCED.filter((w) => w.source.capture === "morgan").length, 13);
assert.equal(SOURCED.filter((w) => w.source.capture === "trove").length, 1);
assert(SOURCED.every((w) => !(w.source.capture === "morgan" && w.source.published)), "the day Morgan put the table up is not the day a poll was published");
const polls = JSON.parse(fs.readFileSync("data/polls.json", "utf8")).cyclePolls;
for (const w of GAP_WAVES) {
  const row = polls[w.cycle].find((p) => p.firm === w.firm && p.date === w.date);
  assert(row, `${w.cycle}|${w.date}: canonical row exists`);
  for (const key of ["alp", "lnp", "oth", "dlp"]) assert.equal(row[key], w[key], `${w.date}: evidence join preserves ${key}`);
  const enrichment = gapGallupSource(w.cycle, w.firm, w.date);
  if (w.source) assert(enrichment.sources.some((s) => s.url === w.source.url));
  else assert.deepEqual(enrichment.sources, []);
  assert(enrichment.sourceNote.includes(w.note));
}
const hashes = JSON.parse(fs.readFileSync("data/gap-gallup-source-hashes.json", "utf8"));
for (const id of new Set(SOURCED.map((w) => w.source.articleId))) {
  for (const [kind, name] of [["pdf", "pdfSha256"], ["html", "htmlSha256"]]) {
    const file = `${GALLUP_DOWNLOAD_DIR}/APOP-Gallup-${id}.${kind}`;
    assert(fs.existsSync(file), `${id}: ${kind} packet exists`);
    const digest = createHash("sha256").update(fs.readFileSync(file)).digest("hex");
    assert.equal(hashes[id][name], digest, `${id}: ${kind} hash matches`);
  }
  assert.equal(fs.readFileSync(`${GALLUP_DOWNLOAD_DIR}/APOP-Gallup-${id}.pdf`).subarray(0, 5).toString(), "%PDF-", `${id}: PDF signature`);
}
const cycleSource = JSON.parse(fs.readFileSync(".build/newtracker/assets/cycle-source.json", "utf8"));
const html = fs.readFileSync(".build/dawn/template-polls.html", "utf8"), mapper = html.slice(html.indexOf("const WAVE_META="), html.indexOf("const archiveRows="));
/* Gallup's 1958 and 1963 finals came from Morgan's 1975 papers, not from these packets */
/* nor did the 18 marginal seats of November 1958, read from The Sun-Herald of 16 November */
const FINALS = new Set(["1958-11-09", "1958-11-16", "1963-11-23"]);
const rendered = vm.runInNewContext(`const PK=['alp','lnp','onp','grn','oth'],MONF=[],cycleSourceYear=id=>id,FINALS=new Set(),fday=iso=>Number(iso.slice(8,10))+' '+['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][Number(iso.slice(5,7))-1];${mapper};mapHistory(${JSON.stringify(cycleSource)},'all')`).filter((p) => p.d >= "1956-01-01" && p.d <= "1968-12-31" && !p.ap && !p.conf && !p.dir && !FINALS.has(p.d));
assert.equal(rendered.length, 57);
for (const row of rendered) {
  assert(!(row.links || []).some((l) => /auspoltracker\.com\/(?:data|downloads)\//.test(l.href)), `${row.d}: no link to a scan the site doesn't publish`);
  assert((row.links || []).some((l) => /^https:\/\/(?:news\.google\.com\/newspapers|trove\.nla\.gov\.au\/newspaper\/article|web\.archive\.org\/|auspoltracker\.com\/archives\/aeforecasts\/)/.test(l.href)), `${row.d}: exact original source link`);
}
const readRows = (file) => {
  const rows = parseCsv(fs.readFileSync(file, "utf8")), header = rows.shift();
  return rows.map((cells) => Object.fromEntries(header.map((key, i) => [key, cells[i]])));
};
assert.equal(readRows("data/trove-primary-vote.csv").length, 112);
assert.equal(readRows("data/trove-leader-approval.csv").length, 754);
assert.equal(readRows("data/trove-preferred-pm.csv").length, 155);
for (const [file, count] of [["data/trove-primary-vote.csv", 3], ["data/trove-leader-approval.csv", 0], ["data/trove-preferred-pm.csv", 0]]) {
  assert.equal(readRows(file).filter((r) => r.date >= "1956-01-01" && r.date <= "1968-12-31").length, count);
}
const skill = fs.readFileSync(".matilda/skills/auto-skill-auspol-trove-vi-mining/SKILL.md", "utf8");
assert(skill.includes("112 rows, 1943–1995") && skill.includes("754 rows, 1941–1995") && skill.includes("155 waves, incumbent-first"));
assert(skill.includes("509 poll articles across 1956–68 (mean 39.2/yr)") && skill.includes("57 1956–68 voting-intention rows"));
assert(!skill.includes("51 rows, 1943–1985") && !skill.includes("(120 rows, 1942–1985)"));
console.log("PASS: 57 gap rows, 17 exact source packets, 3 Trove votes/0 leadership; current skill counts and 1956–68 source limits pinned");
