import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { GALLUP_EVIDENCE, GALLUP_DOWNLOAD_DIR, GALLUP_DOWNLOAD_IDS, earlyGallupTableSource, migrateGallupPdfUrl } from "./early-gallup-table-sources.mjs";
import { verifyEarlyGallupEvidence } from "./imports/verify-early-gallup-evidence.mjs";

const verified = verifyEarlyGallupEvidence(GALLUP_EVIDENCE, { digest: true, evidencePrefix: `${GALLUP_DOWNLOAD_DIR}/` });
assert.equal(verified.waves, 46);
assert.equal(verified.sources, Object.keys(GALLUP_EVIDENCE.sources).length);
assert.equal(new Set(GALLUP_EVIDENCE.waves.map((w) => w.id)).size, 46);
assert.equal(GALLUP_DOWNLOAD_IDS.length, 49);

const polls = JSON.parse(fs.readFileSync("data/polls.json", "utf8"));
for (const w of GALLUP_EVIDENCE.waves) {
  const canonical = (polls.cyclePolls[w.cycle] || []).find((p) => p.firm === w.firm && p.date === w.date);
  assert(canonical, `${w.id}: closing-cycle key matches the canonical store`);
  for (const key of ["alp", "lnp", "oth"]) assert.equal(canonical[key], w[key], `${w.id}: evidence enrichment leaves ${key} unchanged`);
  const enriched = earlyGallupTableSource(w.cycle, w.firm, w.date);
  assert.equal(enriched.published, GALLUP_EVIDENCE.sources[w.source].published);
  assert.deepEqual(enriched.sources.map((s) => s.url), [GALLUP_EVIDENCE.sources[w.source].articleUrl, GALLUP_EVIDENCE.sources[w.source].url]);
  assert(enriched.sourceNote.includes(`Evidence: ${GALLUP_EVIDENCE.sources[w.source].title}`));
  if (w.note) assert(enriched.sourceNote.startsWith(w.note), `${w.id}: source qualification reaches the rendered note`);
}
const proxy = GALLUP_EVIDENCE.waves.find((w) => w.relation === "proxy-allocation");
assert.equal(Math.round(proxy.raw.lnp / (proxy.raw.alp + proxy.raw.lnp) * 99), proxy.lnp);
assert.equal(Math.round(proxy.raw.alp / (proxy.raw.alp + proxy.raw.lnp) * 99), proxy.alp);
assert(migrateGallupPdfUrl("https://auspoltracker.com/data/early-gallup/Gallup_WestAustralian_1943-08-14.pdf").endsWith("APOP-Gallup-46765952.pdf"));
assert.equal(migrateGallupPdfUrl("https://example.com/elsewhere.pdf"), "https://example.com/elsewhere.pdf");

const cycleSource = JSON.parse(fs.readFileSync(".build/newtracker/assets/cycle-source.json", "utf8"));
const html = fs.readFileSync(".build/dawn/template-polls.html", "utf8");
const mapper = html.slice(html.indexOf("const WAVE_META="), html.indexOf("const archiveRows="));
const rows = vm.runInNewContext(`const PK=['alp','lnp','onp','grn','oth'],MONF=[],cycleSourceYear=id=>id,fday=iso=>Number(iso.slice(8,10))+' '+['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][Number(iso.slice(5,7))-1];${mapper};mapHistory(${JSON.stringify(cycleSource)},'all')`);
const gallupRows = rows.filter((p) => p.d >= "1943-01-01" && p.d <= "1955-12-31");
assert.equal(gallupRows.length, 60);
for (const row of gallupRows) {
  assert((row.links || []).some((l) => /^https:\/\/trove\.nla\.gov\.au\/newspaper\/article\/\d+$/.test(l.href)), `${row.k}: original Trove article link`);
  assert((row.links || []).some((l) => /^https:\/\/auspoltracker\.com\/downloads\/APOP gallup articles\/APOP-Gallup-\d+\.pdf$/.test(l.href)), `${row.k}: self-hosted APOP PDF link`);
}
console.log("PASS: all 60 Gallup rows, 1943–55, have original Trove and consolidated self-hosted-PDF links; 46 evidence enrichments verified");
