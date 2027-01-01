import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import vm from "node:vm";
import { LATER_LEADERSHIP_WAVES, laterLeadershipSource } from "./later-leadership-sources.mjs";
import { LATER_VOTING_COUNT, laterVotingSource, checkLaterVotingSourceRows } from "./later-voting-sources.mjs";
import { GALLUP_DOWNLOAD_DIR } from "./early-gallup-table-sources.mjs";
import { publicArticles } from "./poll-articles.mjs";
import { NOT_A_WAVE, MOVED, FILLED } from "./bulletin-gallup-corrections.mjs";

assert.equal(LATER_VOTING_COUNT, 88);
assert.equal(LATER_LEADERSHIP_WAVES.length, 294);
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
  } else if (w.pm || w.opp) sourceIds.add(w.pm?.articleId || w.opp?.articleId);
}
assert.equal(nonNullNets, 570);
assert.equal(LATER_LEADERSHIP_WAVES.filter((w) => w.pm?.relation === "conflict" || w.opp?.relation === "conflict").length, 8);
assert.equal(LATER_LEADERSHIP_WAVES.filter((w) => w.pm && w.opp && w.pm.published !== w.opp.published).length, 79);
assert.deepEqual(LATER_LEADERSHIP_WAVES.filter((w) => w.pmPpm != null || w.oppPpm != null).map((w) => [w.date, w.pmPpm, w.oppPpm, w.ppm?.articleId]), [["1953-05-03", 52, 34, "48292266"]], "one preferred-PM pair, linked to its report");

const cycleSource = JSON.parse(fs.readFileSync(".build/newtracker/assets/cycle-source.json", "utf8"));
const dialect = fs.readFileSync(".build/dawn/template-polls.html", "utf8");
const mapper = dialect.slice(dialect.indexOf("const WAVE_META="), dialect.indexOf("const archiveRows="));
const rows = vm.runInNewContext(`const PK=['alp','lnp','onp','grn','oth'],MONF=[],cycleSourceYear=id=>id,FINALS=new Set(),fday=iso=>Number(iso.slice(8,10))+' '+['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][Number(iso.slice(5,7))-1];${mapper};mapHistory(${JSON.stringify(cycleSource)},'all')`);
const voting = JSON.parse(fs.readFileSync(".build/later-gallup-voting-sources.json", "utf8")).waves;
const ADDED = new Map(voting.filter((w) => w.ourCopy).map((w) => [w.date, w])); // the Bulletin polls added on 25 December 2026, each with our own copy linked
assert.equal(ADDED.size, 19);
const inVoting = (p) => p.h === "Morgan" && !p.ap && !p.conf && !p.dir && (ADDED.has(p.d) || (p.d >= "1971-03-01" && p.d <= "1973-03-31") || (p.d >= "1984-01-01" && p.d <= "1985-12-31"));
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
  assert(Object.values(cycleSource).some((t) => (t.approval || []).some((r) => r.firm === w.firm && r.date === w.date && r.sourceNote?.includes(source.sourceNote))), `${w.date}: the record's own note retains each role's first-publication metadata`);
  /* the day of the earliest report linked, never of a table printed long after */
  const days = (Date.parse(row.pub) - Date.parse(row.d)) / 864e5;
  if (row.pub) assert(row.pub <= (source.published || row.pub) && days <= 60, `${w.date}: published ${row.pub}, ${days} days on`);
  else assert(!source.published || (Date.parse(source.published) - Date.parse(row.d)) / 864e5 > 45, `${w.date}: the source's own day is dropped only when it is a later table's`);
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

/* ---- each figure against the saved page (review of 25 December 2026) ----
   The first version of this test checked our files against each other. A rating is now looked up on
   the saved Bulletin page itself: a line ending in its three figures, whose label ends on the day we file. */
const MON = ["jan", "feb", "ma?r", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const pages = new Map();
const linesOf = (id) => {
  if (!pages.has(id)) pages.set(id, fs.readFileSync(`${GALLUP_DOWNLOAD_DIR}/APOP-Gallup-${id}.html`, "utf8").replace(/<[^>]+>/g, "\n").replace(/&amp;/g, "&").split("\n").map((l) => l.trim()).filter(Boolean));
  return pages.get(id);
};
const printed = (id, date, figures, dated) => {
  const [, m, d] = date.split("-").map(Number), lines = linesOf(id);
  const row = new RegExp(`^(.*?)[\\s:]*${figures.join("[\\s,.'’]+")}$`);
  return lines.some((l, i) => {
    const hit = l.replaceAll("|", " ").match(row);
    if (!hit) return false;
    const label = /[a-z]/i.test(hit[1]) ? hit[1] : `${lines[i - 1]} ${hit[1]}`; // a label on the line above its figures
    if (!dated) return new RegExp(MON[m - 1], "i").test(label) || /^\W*(early|mid|late)/i.test(label);
    return new RegExp(MON[m - 1], "i").test(label) && [d, d + 1].includes(Number(label.replace(/[, ]*19\d\d\W*$/, "").match(/(\d+)\D*$/)?.[1]));
  });
};
// read by eye on the scan, where the OCR has the label or a figure wrong
const BY_EYE = new Set(["1980-03-01|pm"]);
let read = 0;
for (const w of LATER_LEADERSHIP_WAVES) for (const r of [w.pm, w.opp]) if (r?.format === "nla") {
  const key = `${w.date}|${r.role}`;
  const found = printed(r.articleId, w.date, [r.approve, r.disapprove, r.undecided], r.dateBasis === "printed");
  assert.equal(found, !BY_EYE.has(key), `${key}: ${r.leader} ${r.approve}/${r.disapprove}/${r.undecided} on the saved page ${r.articleId}`);
  read++;
}
for (const w of voting) for (const e of w.evidence) if (e.packet) {
  assert(linesOf(e.packet).includes(e.quote), `${w.date}: "${e.quote}" is on the saved page`);
  assert(e.quote.endsWith([w.alp, w.lnp, w.dem, w.oth].join(" ")), `${w.date}: the quotation is the row we file`);
}
assert.equal(voting.filter((w) => w.evidence.some((e) => e.packet)).length, 40, "every 1984 poll before the election, and 1983's ten added ones, are quoted from The Bulletin");
for (const [date, w] of ADDED) {
  const row = votingRows.find((r) => r.d === date), links = row.links.map((l) => l.href), pdf = `https://auspoltracker.com/poll-articles/${w.ourCopy.file}`;
  assert(publicArticles().has(w.ourCopy.file) && links.includes(pdf), `${date}: links our own PDF`);
  assert(links.includes(w.source.url) && links.includes(w.ourCopy.url), `${date}: and the National Library's page`);
  // where no first printing is known, no day is given: the leaders' table of the same poll came out months later
  if (w.source.laterTable) assert(!row.pub || (Date.parse(row.pub) - Date.parse(date)) / 864e5 <= 45, `${date}: a later table isn't called its publication`);
  else assert.equal(row.pub, w.source.published, `${date}: published when The Bulletin first printed it`);
}
assert.equal(ADDED.get("1983-02-13").source.laterTable, true, "its first printing hasn't been found");
const vote = (d) => { const w = voting.find((x) => x.date === d); return [w.alp, w.lnp, w.dem, w.oth]; };
assert.deepEqual(vote("1984-08-25"), [50, 43, 5, 2], "The Age of 8 September 1984 was quoting the August poll");
assert.deepEqual(vote("1984-09-08"), [50, 41, 5, 4]);
const cyclePolls = JSON.parse(fs.readFileSync("data/polls.json", "utf8")).cyclePolls;
checkLaterVotingSourceRows(cyclePolls); // the polls table holds what the evidence file does
assert.equal(Object.entries(cyclePolls).flatMap(([c, rows]) => rows.filter((r) => laterVotingSource(c, r.firm, r.date))).length, 88);
assert.equal(laterVotingSource("1987", "Morgan", "1985-03-30").published, null, "a 1998 web page is not a 1985 poll's publication");

// one survey, one row
const ratings = LATER_LEADERSHIP_WAVES.flatMap((w) => [w.pm, w.opp].filter(Boolean).map((r) => ({ date: w.date, role: r.role, figs: `${r.approve}/${r.disapprove}/${r.undecided}` })));
const has = (date, role) => ratings.some((r) => r.date === date && r.role === role);
for (const x of NOT_A_WAVE) {
  assert(!has(x.date, x.role), `${x.date} ${x.role}: a copy of ${x.sameAs}`);
  assert(has(x.sameAs, x.role), `${x.sameAs} ${x.role}: the survey itself`);
}
for (const x of MOVED) assert(!has(x.from, x.role) && has(x.date, x.role), `${x.from}: filed at ${x.date}`);
for (const x of FILLED) assert(has(x.date, x.role), `${x.date} ${x.role}: printed, so filed`);
// the same three figures within a fortnight, or on the same day of another year, are a copy unless the paper lists both
const BOTH_PRINTED = new Set([
  "1975-09-13|1975-09-27|opposition", "1977-09-10|1977-09-24|opposition", "1978-02-18|1978-02-26|opposition", "1978-08-19|1978-09-02|pm",
  "1979-09-08|1979-09-22|opposition", "1981-04-19|1981-04-26|opposition", "1981-09-12|1981-09-26|opposition", "1981-10-10|1981-10-24|opposition",
  "1983-08-13|1983-08-28|pm", "1984-03-10|1984-03-24|pm", "1984-10-21|1984-10-28|pm", "1984-11-18|1984-11-25|pm",
  "1976-12-18|1982-12-18|pm", // January 1983 prints its own December's rating: a coincidence
]);
for (const a of ratings) for (const b of ratings) if (a.role === b.role && a.figs === b.figs && a.date < b.date) {
  const near = (Date.parse(b.date) - Date.parse(a.date)) / 864e5 <= 15 || a.date.slice(5) === b.date.slice(5);
  if (near) assert(BOTH_PRINTED.has(`${a.date}|${b.date}|${a.role}`), `${a.date} and ${b.date} ${a.role}: both ${a.figs}`);
}

// Google's page saved these five without the newspaper in it, so the saved files prove nothing. Their links open the real page;
// the figures are in Morgan's saved table, The Canberra Times's of 3 July 1972 or, for April 1971, read on the live scan (see the row's evidence).
const EMPTY_CAPTURES = ["1971-04-25", "1971-06-27", "1971-08-29", "1971-09-26", "1972-11-05"];
for (const w of voting) if (/^sun-herald/.test(w.source.articleId)) assert(EMPTY_CAPTURES.includes(w.source.articleId.slice(11)), `${w.date}: a new Sun-Herald page needs a capture that shows it`);
console.log(`PASS: 88 later voting rows and 294 Gallup leadership rows, 570 nets, ${read} of them found on the saved Bulletin page; every row linked to NLA or Trove`);
