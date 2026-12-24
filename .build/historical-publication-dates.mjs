import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseCsv } from "./build-trove-leadership.mjs";
import { plannedTroveApproval } from "./assimilate-trove-leadership.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));
const csvFile = (file) => {
  const rows = parseCsv(fs.readFileSync(path.join(ROOT, file), "utf8"));
  return rows.slice(1).map((row) => Object.fromEntries(rows[0].map((k, i) => [k, row[i] ?? ""])));
};

const firmAliases = {
  "APOP Gallup": "Morgan",
  Morgan: "Morgan", "Morgan Gallup": "Morgan", "Roy Morgan": "Morgan",
  ACNielsen: "Nielsen", Nielsen: "Nielsen", "AGB McNair": "AGB McNair",
  "Age Poll (ASRB)": "Saulwick", "Age Poll (Saulwick)": "Saulwick", ASRB: "Saulwick", Saulwick: "Saulwick",
};
const firmKey = (firm) => firmAliases[firm || ""] || firm || "";
/* Morgan Gallup's 1975-92 polls were re-dated to their printed second weekend; evidence gathered under the old
   (Wednesday) date still belongs to the re-dated row. */
const REDATED_FROM = (() => {
  try {
    const doc = read("data/morgan-gallup-redated.json");
    return new Map(doc.moves.filter((m) => m.how === "moved").map((m) => [`${firmKey(doc.house)}|${m.new}`, `${firmKey(doc.house)}|${m.old}`]));
  } catch { return new Map(); }
})();
const REDATED_TO = new Map([...REDATED_FROM].map(([now, was]) => [was, now.split("|")[1]]));
const sameDate = (p, firm, date) => p.date === date || p.date === REDATED_TO.get(`${firmKey(firm)}|${date}`);
const evidenceFor = (map, key) => map.get(key) || (REDATED_FROM.has(key) ? map.get(REDATED_FROM.get(key)) : null) || [];
const captureUrl = (source) => source?.externalUrl || source?.articleUrl || source?.url || null;
const insert = (map, key, proof) => map.set(key, [...(map.get(key) || []), proof]);
const terms = (source) => Object.values(source).filter((v) => v && typeof v === "object");
const polls = (source) => terms(source).flatMap((t) => t.polls || []);
const approvals = (source) => terms(source).flatMap((t) => t.approval || []);
export function validPublicationDay(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return null;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : null;
}
const decision = (published) => {
  if (!published) return "unknown";
  const dates = [...new Set(published.map((x) => x.published).filter(validPublicationDay))];
  if (dates.length > 1) return "ambiguous";
  if (!dates.length) return "unknown";
  return { published: dates[0], evidence: published };
};
function addCandidates(map, key, value) {
  if (key && value?.published) insert(map, key, value);
}

export function primaryCandidates(source) {
  const capture = read(".build/historical-poll-src/captured-sources.json").sources;
  const old = read("data/historical-poll-waves.json");
  const map = new Map();
  for (const row of old.waves) {
    const p = row.poll || row;
    const primaryId = row.evidence?.primary?.split("|")[0], doc = primaryId && capture[primaryId];
    if (doc) addCandidates(map, `${firmKey(p.firm)}|${p.date}`, {
      published: doc.published, publisher: doc.publisher,
      url: captureUrl(doc) || p.url, label: doc.title || "Source report",
    });
    else {
      const dates = p.evidence?.reportedPublication || row.evidence?.reportedPublication;
      if (dates?.length === 1) addCandidates(map, `${firmKey(p.firm)}|${p.date}`, {
        published: dates[0], publisher: p.publisher || doc?.publisher || null,
        url: p.url, label: "Source report",
      });
    }
  }
  for (const row of old.enrichments || []) {
    if (row.evidence?.reportedPublication?.length !== 1) continue;
    addCandidates(map, `${firmKey(row.firm)}|${row.date}`, {
      published: row.evidence.reportedPublication[0], sourceId: row.sourceId, source: row,
    });
  }
  const early = read("data/early-gallup-waves.json");
  for (const wave of early.waves) {
    const source = early.sources[wave.source];
    if (source) addCandidates(map, `Morgan|${wave.date}`, {
      published: source.published, publisher: source.publisher,
      url: captureUrl(source) || source.url, label: source.title || "Source report",
    });
  }
  const articles = new Map(csvFile("data/trove-poll-articles.csv").map((r) => [r.id, r]));
  for (const r of csvFile("data/trove-primary-vote.csv")) {
    const doc = articles.get(r.article_id);
    if (!doc) continue;
    for (const p of polls(source).filter((p) => sameDate(p, r.pollster, r.date) && firmKey(p.firm) === firmKey(r.pollster)
      && p.alp === Number(r.alp) && p.lnp === Number(r.coalition))) {
      addCandidates(map, `${firmKey(p.firm)}|${p.date}`, {
        published: doc.date, publisher: doc.publication || doc.publisher,
        url: `https://trove.nla.gov.au/newspaper/article/${r.article_id}`,
      });
    }
  }
  const curated = [];
  const script = fs.readFileSync(path.join(ROOT, ".build/assimilate-agb-mcnair-trove.mjs"), "utf8");
  const literal = script.match(/const ROWS = \[([\s\S]*?)\n\];/)[1];
  for (const match of literal.matchAll(/\["(\d{4}-\d{2}-\d{2})",\s*(\d+(?:\.\d+)?),\s*(\d+(?:\.\d+)?),\s*\d+(?:\.\d+)?,\s*"(\d+)"/g)) {
    const date = match[1], alp = Number(match[2]), lnp = Number(match[3]), articleId = match[4];
    const doc = articles.get(articleId);
    if (doc) curated.push({ date, alp, lnp, articleId, doc });
  }
  for (const p of polls(source).filter((p) => firmKey(p.firm) === "AGB McNair")) {
    for (const { date, alp, lnp, doc } of curated.filter((c) => c.date === p.date && c.alp === p.alp && c.lnp === p.lnp)) {
      addCandidates(map, `AGB McNair|${date}`, { published: doc.date, publisher: doc.publication || doc.publisher, url: doc.url });
    }
  }
  return map;
}

export function leadershipCandidates(source) {
  const rows = approvals(source), map = new Map(), articles = new Map(csvFile("data/trove-poll-articles.csv").map((r) => [r.id, r]));
  const earlyGallupPdfs = {
    "245198753": "data/historical-polls/reports/trove-demographics-245198753.pdf",
    "230585805": "data/historical-polls/reports/trove-The-Sun-1942-12-28-230585805.pdf",
    "46768091": "data/historical-polls/reports/trove-1943-09-03-46768091.pdf",
  };
  for (const r of csvFile("data/bulletin-leader-approval.csv")) {
    if (!["pm", "opposition"].includes(r.role) || r.approve === "" || r.disapprove === "") continue;
    for (const p of rows.filter((p) => p.date === r.date)) {
      const net = Number(r.approve) - Number(r.disapprove);
      if (p[`${r.role === "pm" ? "pm" : "opp"}Net`] !== net) continue;
      const role = r.role === "pm" ? "pm" : "opp";
      addCandidates(map, `${p.firm}|${p.date}|${role}`, {
        published: r.first_issue, publisher: "The Bulletin", issue: r.issues,
      });
    }
  }
  const planned = plannedTroveApproval(undefined, true);
  for (const wave of planned.candidates.values()) {
    for (const publication of planned.publications.get(`${wave.date}|${wave.firm}`) || []) {
      const doc = articles.get(publication.articleId), role = publication.role === "opposition" ? "opp" : publication.role;
      if (!doc) continue;
      addCandidates(map, `${wave.firm}|${wave.date}|${role}`, {
        published: doc.date, publisher: doc.publication || doc.publisher, url: publication.url || doc.url,
      });
      const pdf = earlyGallupPdfs[publication.articleId];
      if (pdf && fs.existsSync(path.join(ROOT, pdf))) addCandidates(map, `${wave.firm}|${wave.date}|${role}`, {
        published: doc.date, publisher: doc.publication || doc.publisher,
        url: `https://auspoltracker.com/${pdf}`, label: "Self-hosted PDF (Trove scan)",
      });
    }
  }
  for (const table of read("data/newspapers-group-tables.json").leaderTables || []) {
    const [pm, opposition] = table.leaders || [];
    const cols = (table.cols || []).map((x) => String(x).toLowerCase());
    const a = cols.findIndex((x) => /popular|approve|satisf/.test(x)), b = cols.findIndex((x) => /unpopular|disapprove|dissatisf/.test(x));
    if (!(a >= 0 && b >= 0 && a !== b)) continue;
    const month = typeof table.id === "string" ? table.id.match(/(?:19|20)\d{2}-\d{2}/)?.[0] : null;
    if (!month || !table.published) continue;
    for (const [role, person] of [["pm", pm], ["opp", opposition]]) {
      const record = table.bySex?.[person] || table.byVote?.[person];
      const values = Array.isArray(record) ? record : record?.Total;
      if (!Array.isArray(values) || !Number.isFinite(values[a]) || !Number.isFinite(values[b])) continue;
      const field = `${role}Net`;
      for (const p of rows.filter((p) => p[field] === values[a] - values[b] && p.date?.startsWith(month) && firmKey(p.firm) === firmKey(table.pollster))) {
        addCandidates(map, `${p.firm}|${p.date}|${role}`, {
          published: table.published, publisher: table.paper,
          url: `https://auspoltracker.com/data/${table.pdf}`,
        });
      }
    }
  }
  return map;
}

function demographicCandidates(source) {
  const tables = read("data/newspapers-group-tables.json").tables || [], map = new Map();
  for (const src of terms(source)) for (const sets of Object.values(src.demographics?.sets || {})) for (const series of Object.values(sets)) for (const dot of series.dots || []) {
    const info = dot[15] || {}, filename = info.source?.split("?")[0].split("/").pop();
    if (info.id == null || !filename) continue;
    for (const table of tables.filter((t) => t.pdf === filename && firmKey(t.pollster) === firmKey(dot[2]))) {
      addCandidates(map, `${src.year}|${dot[2]}|${dot[0]}`, {
        published: table.published, publisher: table.paper,
        url: info.source || `https://auspoltracker.com/data/${table.pdf}`,
      });
    }
  }
  return map;
}

function directionCandidates(source) {
  const cache = [
    ...read(".build/direction-history-src/waves-2007-2011.json"),
    ...read(".build/direction-history-src/waves-supplement.json"),
  ], valid = load => {
    const src = terms(source);
    return {
      primary: src.flatMap((term, route) => (term.direction || []).filter((p) => p.start === route.start && p.end === route.end && firmKey(p.firm) === firmKey(route.pollster || "Roy Morgan") && p.right === route.right && p.wrong === route.wrong)),
    };
  };
  const map = new Map();
  for (const src of terms(source)) for (const p of src.direction || []) {
    for (const doc of cache.filter((r) => r.start === p.start && r.end === p.end && firmKey(r.pollster || "Roy Morgan") === firmKey(p.firm) && p.right === r.right && p.wrong === r.wrong)) {
      addCandidates(map, `${p.firm}|${p.end}`, { published: doc.published, url: doc.url });
    }
    for (const doc of read("data/direction-publication-dates.json").rows || []) {
      if (firmKey(doc.firm) !== firmKey(p.firm) || doc.start !== p.start || doc.end !== p.end) continue;
      addCandidates(map, `${p.firm}|${p.end}`, { published: doc.published, url: doc.url, publisher: doc.firm });
    }
  }
  return map;
}

function confidenceCandidates(source) {
  const confidence = read("data/confidence.json"), map = new Map();
  const lanes = {
    "ANZ–Roy Morgan": "consumer", "Roy Morgan": "business", "Westpac–MI": "westpacConsumer", NAB: "nabBusiness", DemosAU: "demosauConsumer",
  };
  for (const src of terms(source)) for (const p of src.confidence || []) {
    const lane = p.firm === "Roy Morgan" && p.measure !== "business" ? "consumer" : lanes[p.firm];
    if (!lane) continue;
    for (const doc of confidence[lane]?.rows || []) {
      if (doc.date?.slice(0, 7) !== p.ym || doc.v !== p.v || !validPublicationDay(doc.date)) continue;
      addCandidates(map, `${p.firm}|${p.ym}`, { published: doc.date, url: doc.url, publisher: p.firm });
    }
  }
  return map;
}

function apply(row, evidence, changes) {
  if (row.published) return false;
  const choice = decision(evidence);
  if (typeof choice === "string") return false;
  row.published = choice.published;
  const urls = new Map((row.sources || []).map((s) => [s.url, s]));
  for (const doc of choice.evidence.filter((d) => d.url && validPublicationDay(d.published) === choice.published)) {
    if (!urls.has(doc.url)) urls.set(doc.url, { publisher: doc.publisher || null, url: doc.url, label: doc.label || "Source report" });
  }
  if (urls.size) row.sources = [...urls.values()];
  changes.push({ row, evidence: choice.evidence });
  return true;
}

export function applyHistoricalPublicationDates(input) {
  const cycleSource = structuredClone(input);
  const primary = primaryCandidates(cycleSource), leadership = leadershipCandidates(cycleSource), demographics = demographicCandidates(cycleSource),
    direction = directionCandidates(cycleSource), confidence = confidenceCandidates(cycleSource);
  const counts = { primary: 0, twopp: 0, leadership: 0, demographics: 0, direction: 0, confidence: 0 }, added = [];
  for (const src of terms(cycleSource)) {
    for (const row of src.polls || []) {
      if (apply(row, evidenceFor(primary, `${firmKey(row.firm)}|${row.date}`), added)) {
        counts.primary++;
        if (row.imp_alp != null) counts.twopp++;
      }
    }
    for (const row of src.approval || []) {
      const before = !!validPublicationDay(row.published);
      const selection = [
        ...(["pm", "opp"].flatMap((role) => (leadership.get(`${row.firm}|${row.date}|${role}`) || []).filter((proof) => row[`${role}Net`] != null))),
        ...(leadership.get(`${row.firm}|${row.date}|ppm`) || []),
      ];
      apply(row, selection, added);
      if (!before && validPublicationDay(row.published)) counts.leadership++;
    }
    for (const p of src.direction || []) {
      const target = { house: p.firm, ...p };
      if (apply(target, direction.get(`${p.firm}|${p.end}`) || [], added)) {
        p.published = target.published;
        if (target.sources) p.sources = target.sources;
        counts.direction++;
      }
    }
    for (const row of src.confidence || []) {
      if (apply(row, confidence.get(`${row.firm}|${row.ym}`) || [], added)) counts.confidence++;
    }
    const seenWaves = new Map();
    for (const sets of Object.values(src.demographics?.sets || {})) for (const series of Object.values(sets)) for (const dot of series.dots || []) {
      if (!dot[15]) continue;
      const info = dot[15], key = `${dot[2]}|${dot[0]}|${info.id}`, previous = seenWaves.get(key);
      if (previous && info.source === previous.source) {
        apply(info, previous.evidence, []);
        continue;
      }
      if (validPublicationDay(info.published)) {
        seenWaves.set(key, { source: info.source, evidence: [{ published: info.published, url: info.source }] });
        continue;
      }
      const evidence = demographics.get(`${src.year}|${dot[2]}|${dot[0]}`) || [];
      if (apply(info, evidence, added)) {
        seenWaves.set(key, { source: info.source, evidence });
        counts.demographics++;
      }
    }
  }
  return { counts, total: added.length, added, source: cycleSource };
}
