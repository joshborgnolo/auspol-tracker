import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import vm from "node:vm";
import { LATER_LEADERSHIP_WAVES, laterLeadershipSource } from "./later-leadership-sources.mjs";
import { LATER_VOTING_COUNT, laterVotingSource } from "./later-voting-sources.mjs";
import { GALLUP_DOWNLOAD_DIR } from "./early-gallup-table-sources.mjs";

assert.equal(LATER_VOTING_COUNT, 68);
assert.equal(LATER_LEADERSHIP_WAVES.length, 317);
let nonNullNets = 0;
const sourceIds = new Set();
const sourceHashes = JSON.parse(fs.readFileSync("data/later-gallup-source-hashes.json", "utf8"));
for (const w of LATER_LEADERSHIP_WAVES) {
  for (const role of [w.pm, w.opp]) if (role) {
    nonNullNets++;
    assert.equal(role.approve - role.disapprove, role.kind === "shared-wave" ? w[role.role === "pm" ? "pmNet" : "oppNet"] : null);
    sourceIds.add(role.articleId);
    const output = laterLeadershipSource(w.cycle, w.firm, w.date, w.pmNet, w.oppNet);
    assert(output.sources.some((s) => s.url === role.url));
    assert(output.sources.every((s) => !s.url.startsWith("https://auspoltracker.com/")), `${w.date}: our own scan is not published, so it is not linked`);
    assert(output.sourceNote.includes(role.publisher));
  } else sourceIds.add(w.pm?.articleId || w.opp?.articleId);
}
assert.equal(nonNullNets, 589);
assert.equal(LATER_LEADERSHIP_WAVES.filter((w) => w.pm?.relation === "conflict" || w.opp?.relation === "conflict").length, 8);
assert.equal(LATER_LEADERSHIP_WAVES.filter((w) => w.pm && w.opp && w.pm.published !== w.opp.published).length, 82);
assert.deepEqual([...new Set(LATER_LEADERSHIP_WAVES.flatMap((w) => [w.pmPpm, w.oppPpm]))], [null]);

const cycleSource = JSON.parse(fs.readFileSync(".build/newtracker/assets/cycle-source.json", "utf8"));
const dialect = fs.readFileSync(".build/dawn/template-polls.html", "utf8");
const mapper = dialect.slice(dialect.indexOf("const WAVE_META="), dialect.indexOf("const archiveRows="));
const rows = vm.runInNewContext(`const PK=['alp','lnp','onp','grn','oth'],MONF=[],cycleSourceYear=id=>id,fday=iso=>Number(iso.slice(8,10))+' '+['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][Number(iso.slice(5,7))-1];${mapper};mapHistory(${JSON.stringify(cycleSource)},'all')`);
const inVoting = (p) => p.h === "Morgan" && !p.ap && !p.conf && !p.dir && ((p.d >= "1971-03-01" && p.d <= "1973-03-31") || (p.d >= "1984-01-01" && p.d <= "1985-12-31"));
const inLeadership = (p) => p.ap && ["APOP Gallup", "Morgan Gallup"].includes(p.h) && p.d >= "1942-01-01" && p.d <= "1985-12-31";
const audit = (subset) => {
  for (const row of subset) {
    assert(!(row.links || []).some((l) => /auspoltracker\.com\/(?:data|downloads)\/.*\.(?:pdf|jpe?g|png)$/i.test(l.href)), `${row.k}: no link to a scan the site doesn't publish`);
    assert((row.links || []).some((l) => /https:\/\/(?:trove\.nla\.gov\.au\/newspaper\/article\/|nla\.gov\.au\/nla\.obj-|news\.google\.com\/newspapers|web\.archive\.org\/)/.test(l.href)), `${row.k}: original source link`);
  }
};
const votingRows = rows.filter(inVoting), leadershipRows = rows.filter(inLeadership);
assert.equal(votingRows.length, LATER_VOTING_COUNT);
assert.equal(leadershipRows.length, LATER_LEADERSHIP_WAVES.length);
audit(votingRows); audit(leadershipRows);

for (const w of LATER_LEADERSHIP_WAVES) {
  const row = leadershipRows.find((r) => r.cycle === Number(w.cycle) && r.h === w.firm && r.d === w.date);
  const source = laterLeadershipSource(w.cycle, w.firm, w.date, w.pmNet, w.oppNet);
  assert(row.historyNote.includes(source.sourceNote), `${w.date}: the source note retains each role's own first-publication metadata`);
  if (!w.pm || !w.opp || w.pm.published === w.opp.published) assert.equal(row.pub, source.published);
}
for (const id of sourceIds) {
  const pdf = `${GALLUP_DOWNLOAD_DIR}/APOP-Gallup-${id}.pdf`, html = `${GALLUP_DOWNLOAD_DIR}/APOP-Gallup-${id}.html`;
  assert(fs.existsSync(pdf) && fs.existsSync(html), `${id}: saved source packet exists`);
  assert.equal(fs.readFileSync(pdf).subarray(0, 5).toString(), "%PDF-", `${id}: PDF signature`);
  for (const [file, kind] of [[pdf, "pdf"], [html, "html"]]) {
    const digest = createHash("sha256").update(fs.readFileSync(file)).digest("hex");
    assert.equal(sourceHashes[id][`${kind}Sha256`], digest, `${id}: ${kind} hash matches captured evidence`);
  }
}
const datedOctober1979 = fs.readFileSync(`${GALLUP_DOWNLOAD_DIR}/APOP-Gallup-nla.obj-1599250035.html`, "utf8");
assert(datedOctober1979.includes("Oct 13,20 32 54 14"), "the dated PM source prints approve 32, disapprove 54, undecided 14");
assert(datedOctober1979.includes("Oct 13, 20 42 30 28"), "the dated opposition source prints approve 42, disapprove 30, undecided 28");
console.log("PASS: 68 later voting rows and 317 Gallup leadership rows, 589 exact non-null nets, every one linked to NLA or Trove, with its saved scan on file");
