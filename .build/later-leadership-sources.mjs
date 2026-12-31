import assert from "node:assert/strict";
import fs from "node:fs";
import { parseCsv } from "./build-trove-leadership.mjs";
import { gallupDownloadPdf, GALLUP_DOWNLOAD_DIR } from "./early-gallup-table-sources.mjs";

const records = (file) => {
  const rows = parseCsv(fs.readFileSync(file, "utf8"));
  const header = rows.shift();
  return rows.map((cells) => Object.fromEntries(header.map((k, i) => [k, cells[i]])));
};
const trove = records("data/trove-leader-approval.csv");
const preferred = records("data/trove-preferred-pm.csv");
const bulletin = records("data/bulletin-leader-approval.csv");
const articleRows = parseCsv(fs.readFileSync("data/trove-poll-articles.csv", "utf8"));
const articles = new Map(articleRows.slice(1).map((r) => [r[0], {
  id: r[0], date: r[1], masthead: r[2], title: r[3], page: r[4], url: r[7],
}]));
const approvals = JSON.parse(fs.readFileSync("data/polls.json", "utf8")).cycleApproval;
const catalogue = fs.existsSync("data/bulletin-gallup-issue-catalogue.json") ? JSON.parse(fs.readFileSync("data/bulletin-gallup-issue-catalogue.json", "utf8")) : {};
const numberOrNull = (x) => x == null || x === "" ? null : Number(x);
const sourceId = (row) => ({ articleId: row.article_id, url: row.url, title: articles.get(row.article_id)?.title || "Trove report", publisher: articles.get(row.article_id)?.masthead || "Trove", published: articles.get(row.article_id)?.date, format: "trove" });
const bulletinSource = (row) => {
  const issues = row.issues.split(" ");
  const dated = issues.filter((id) => catalogue[id]?.published === row.first_issue);
  if (Object.keys(catalogue).length) assert(dated.length === 1, `${row.date}|${row.role}: ${row.first_issue} does not identify one source issue from ${issues.length} candidates`);
  const articleId = dated[0] || issues[0], issueId = catalogue[articleId]?.issueId || articleId;
  return { articleId, url: `https://nla.gov.au/${issueId}/view?sectionId=${articleId}`, title: "Morgan Gallup Poll leadership tables", publisher: "The Bulletin", published: row.first_issue, format: "nla", issues };
};
const role = (row) => row.role === "pm" ? "pmNet" : row.role === "opposition" ? "oppNet" : null;

function sourceFor(row, field) {
  if (row[field] == null) return null;
  const troveMatches = trove.filter((r) => r.date === row.date && role(r) === field && numberOrNull(r.approve) - numberOrNull(r.disapprove) === row[field] && r.pollster === row.firm);
  const bulletinMatches = bulletin.filter((r) => r.date === row.date && role(r) === field && numberOrNull(r.net) === row[field]);
  assert(troveMatches.length + bulletinMatches.length > 0, `${row.cycle}|${row.date}|${row.firm}|${field}: no exact source`);
  assert(bulletinMatches.length <= 1 && (bulletinMatches.length || troveMatches.length === 1), `${row.cycle}|${row.date}|${row.firm}|${field}: ambiguous source selection`);
  if (bulletinMatches.length) {
    const match = bulletinMatches[0], source = bulletinSource(match);
    const relation = match.disputed === "1" || +match.printings > +match.agreeing ? "conflict" : "printed";
    return { ...source, kind: "shared-wave", relation, approve: +match.approve, disapprove: +match.disapprove, undecided: +match.undecided, leader: match.leader, role: match.role,
      printings: +match.printings, agreeing: +match.agreeing, label: match.label, dateBasis: match.date_basis,
      evidence: { basis: "NLA Morgan Gallup leadership table, read by the committed Bulletin parser", check: { approve: +match.approve, disapprove: +match.disapprove, undecided: +match.undecided } } };
  }
  const match = troveMatches[0], source = sourceId(match);
  return { ...source, kind: "shared-wave", relation: "printed", approve: +match.approve, disapprove: +match.disapprove, undecided: numberOrNull(match.undecided), leader: match.leader, role: match.role,
    evidence: { quote: match.note, check: { approve: +match.approve, disapprove: +match.disapprove, ...(match.undecided !== "" ? { undecided: +match.undecided } : {}) } } };
}

/* a survey that printed only a preferred-PM pair has no rating to source, so the pair's report is linked */
function ppmSourceFor(row) {
  if (row.pmPpm == null || row.pmNet != null || row.oppNet != null) return null;
  const matches = preferred.filter((r) => r.date === row.date && r.pollster === row.firm && +r.share_pm === row.pmPpm && +r.share_opposition === row.oppPpm);
  assert.equal(matches.length, 1, `${row.cycle}|${row.date}|${row.firm}: preferred-PM source`);
  return sourceId(matches[0]);
}

const seen = new Set();
export const LATER_LEADERSHIP_WAVES = Object.entries(approvals).flatMap(([cycle, rows]) => rows.filter((row) => ["APOP Gallup", "Morgan Gallup"].includes(row.firm) && row.date >= "1942-01-01" && row.date <= "1985-12-31").map((sourceRow) => {
  const row = { ...sourceRow, cycle }, key = `${cycle}|${row.date}|${row.firm}`;
  assert(!seen.has(key), `${key}: duplicate leadership target`); seen.add(key);
  const pm = sourceFor(row, "pmNet"), opp = sourceFor(row, "oppNet");
  return { ...row, pmPpm: row.pmPpm ?? null, oppPpm: row.oppPpm ?? null, pm, opp, ppm: ppmSourceFor(row) };
}));
assert.equal(LATER_LEADERSHIP_WAVES.length, 294);
assert.equal(LATER_LEADERSHIP_WAVES.filter((w) => w.firm === "APOP Gallup").length, 5);
assert.equal(LATER_LEADERSHIP_WAVES.filter((w) => w.firm === "Morgan Gallup").length, 289);

const outputSource = (source) => ({
  articleId: source.articleId, url: source.url, title: source.title, publisher: source.publisher, published: source.published,
  pdf: `${GALLUP_DOWNLOAD_DIR}/APOP-Gallup-${source.articleId}.pdf`, html: `${GALLUP_DOWNLOAD_DIR}/APOP-Gallup-${source.articleId}.html`,
  pdfUrl: gallupDownloadPdf(source.articleId), kind: source.kind, relation: source.relation,
  approve: source.approve, disapprove: source.disapprove, undecided: source.undecided,
});
export function laterLeadershipSource(cycle, firm, date, pmNet, oppNet) {
  const w = LATER_LEADERSHIP_WAVES.find((row) => row.cycle === String(cycle) && row.firm === firm && row.date === date);
  assert(w, `${cycle}|${date}|${firm}: no later leadership evidence record`);
  assert.equal(w.pmNet ?? null, pmNet ?? null); assert.equal(w.oppNet ?? null, oppNet ?? null);
  const pm = w.pm && outputSource(w.pm), opp = w.opp && outputSource(w.opp);
  const same = pm && opp && pm.articleId === opp.articleId;
  const sources = w.ppm ? [w.ppm] : same ? [pm] : [pm, opp].filter(Boolean);
  const published = w.ppm ? w.ppm.published : same || !opp || !pm || pm.published === opp.published ? (pm || opp).published : null;
  const conflicts = [...new Set([w.pm?.relation, w.opp?.relation].filter((r) => r === "conflict"))];
  const note = [
    conflicts.length ? "The paper's tables do not all agree on this reading: this is the figure most of them give, or the first printed." : null,
    pm && opp && pm.published !== opp.published ? `PM and opposition first publication dates differ: PM ${pm.published}; opposition ${opp.published}.` : null,
    `Evidence: ${sources.map((s) => `${s.publisher}, ${s.published}`).join("; ")}.`,
  ].filter(Boolean).join(" ");
  return {
    published, sourceNote: note,
    sources: sources.flatMap((s) => [
      { url: s.url, label: s.title, publisher: s.publisher },
    ]),
  };
}
