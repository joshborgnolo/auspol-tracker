#!/usr/bin/env node
/* File source-audited early Gallup VI changes, 1940–70. Every wave and every
   figure is first re-read by verify-early-gallup-evidence.mjs from committed
   self-hosted source text. No unrestricted aef forecast mirror apply: this
   curated set is the only write surface. Dry-run until --apply. */
import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { impliedEraAlp2pp, FLOW_ERAS } from "../newtracker/flows.mjs";
import { verifyEarlyGallupEvidence } from "./verify-early-gallup-evidence.mjs";
import { writeAtomic } from "../atomic-write.mjs";

const ROUND = (v) => Math.round((v + Number.EPSILON) * 10) / 10;
const ERA = { 1943: "1940", 1946: "1943", 1949: "1946", 1951: "1949", 1954: "1951", 1955: "1954", 1969: "1966" };
const SORT = (a, b) => a.date.localeCompare(b.date) || (a.firm === "Election" ? 1 : b.firm === "Election" ? -1 : a.firm.localeCompare(b.firm));
const MATCH_FIELDS = ["date", "dateStart", "dateEnd", "fieldDays", "firm", "alp", "lnp", "dlp", "oth", "sample", "sampleApprox", "dateApprox", "tppEra", "url", "sourceId", "sourceNote", "raw", "und", "undBasis"];

const NOTE_EDITS = {
  "1943|Morgan": "The 1940 baseline and Mackerras-estimated 2PP endpoints are saved with the other evidence under .build/poll-articles/ (Psephos_1940_reps1.txt and Mackerras_Julia2010_ch26.pdf), with the +4.08 next-election miss kept explicit; it is never counted as an era backtest match.",
  "1946|Morgan": "The self-hosted 14 Sep Mercury source (Trove 26357517) files the distinct 7 Sep penultimate wave at 54/43/3; its small non-response share is not quantified. It is not the 21 Sep final.",
  "1949|Morgan": "The self-hosted 9 Dec Sun source (Trove 230739836) adds fieldwork 11–13 Nov at allocated 46/52/2; its raw 43/50/2 and five undecided remain on that row and are not a second poll.",
  "1951|Morgan": "The 27 Apr Courier-Mail source (Trove 50096714) restores the late-March raw wave at 44/49/1 plus six undecided. Only April has a pollster allocation in that table.",
  "1954|Morgan": "The 6 Mar Mercury table (Trove 27211202) supplies the distinct Oct-1953 and Jan-1954 allocated observations, both 52/47/1. October is retrospectively identified from a party-leader question, corroborated by Trove 279906591; January's 52 supersedes the 51 read from one ambiguous OCR printing, not a live poll row.",
  "1955|Morgan": "Contemporaneous Feb and Oct surveys both file allocated 46/53/1 (raw 41/48/1 plus ten undecided); Oct's question combines Labour and Anti-Communist Labour, so DLP is null there. The 9 Dec final rekeys the mirror's 15 Dec NEXT-TERM placeholder to 1955-12-09 in THIS bucket, with Anti-Communist Labor4 retained in its raw fields and included in the canonical OTH5, since FLOW_ERAS[1954] has no distinct DLP coefficient; publication-report dating and N=2160 (Trove 266354012).",
  "1969|Morgan": "The 13 Oct Canberra Times source (Trove 107897499) establishes a distinct 4–5 Oct raw House wave before the existing 15 Oct retrospective placeholder and 18 Oct final: ALP45/L-CP42/DLP5, No State Aid1 + Independent2 = OTH3, No answer5 recorded as und, never as OTH.",
};
const NOTE_MARKERS = {
  "1943|Morgan": ["Psephos_1940_reps1.txt", "Mackerras_Julia2010_ch26.pdf"],
  "1946|Morgan": ["26357517"], "1949|Morgan": ["230739836"], "1951|Morgan": ["50096714"],
  "1954|Morgan": ["27211202"], "1955|Morgan": ["266354012"], "1969|Morgan": ["107897499"],
};

function pollFor(w, sources) {
  const era = ERA[w.cycle];
  if (!era || !FLOW_ERAS[era]) throw new Error(`${w.id}: no opening-era flow set`);
  // shares filed with their undecided still in are read with them taken out, or every undecided voter would count for the Coalition
  const undIn = w.raw?.und != null && w.raw.alp === w.alp && w.raw.lnp === w.lnp ? w.raw.und : 0;
  const alp2pp = impliedEraAlp2pp(FLOW_ERAS[era], { alp: w.alp, dlp: w.dlp, oth: w.oth }) / (1 - undIn / 100);
  return {
    firm: w.firm, date: w.date,
    ...(w.dateStart ? { dateStart: w.dateStart } : {}),
    ...(w.dateEnd ? { dateEnd: w.dateEnd } : {}),
    ...(w.fieldDays ? { fieldDays: w.fieldDays } : {}),
    ...(w.dateApprox ? { dateApprox: w.dateApprox } : {}),
    alp: w.alp, lnp: w.lnp,
    grn: null, onp: null, dem: null, dlp: w.dlp ?? null, oth: w.oth,
    ...(w.sample == null ? {} : { sample: w.sample }),
    ...(w.sampleApprox ? { sampleApprox: true } : {}),
    ...(w.raw?.und == null ? {} : { und: w.raw.und, undBasis: "raw" }),
    tppEra: era, tpp_alp: ROUND(alp2pp), tpp_lnp: ROUND(100 - alp2pp),
    url: sources[w.source].url, sourceId: `early-gallup:${w.id}`,
    sourceNote: w.basis,
    ...(w.raw ? { raw: {
      alp: w.raw.alp, lnp: w.raw.lnp, dlp: w.raw.dlp ?? null, oth: w.raw.oth,
    } } : {}),
  };
}
function sameWave(a, b) {
  return MATCH_FIELDS.every((k) => JSON.stringify(a[k] ?? null) === JSON.stringify(b[k] ?? null));
}
function noteSources(D, cycle, report) {
  const key = `${cycle}|Morgan`;
  const text = NOTE_EDITS[key];
  if (!text) return;
  D.cyclePollBases ||= {};
  let existing = D.cyclePollBases[key];
  if (existing && typeof existing !== "string") throw new Error(`${key}: expected a note string for mixed historical bases`);
  if (existing && key === "1955|Morgan") {
    existing = existing.replace("with DLP4 separated from Others1 (not a second wave)", "with the printed 4-point Anti-Communist Labor share folded into OTH5 for 1954, whose flow table has no distinct DLP coefficient");
    const withoutSourceId = "with Anti-Communist Labor4 retained in its raw fields and included in the canonical OTH5, since FLOW_ERAS[1954] has no distinct DLP coefficient; the printed split is never assigned a zero flow by accident";
    existing = existing.replace(withoutSourceId, "with Anti-Communist Labor4 retained in its raw fields and included in the canonical OTH5, since FLOW_ERAS[1954] has no distinct DLP coefficient; publication-report dating and N=2160 (Trove 266354012)");
  }
  if (!existing) {
    D.cyclePollBases[key] = `Morgan Gallup historic wave sources are itemised in data/early-gallup-waves.json and saved under .build/poll-articles/. Implied LEF 2PP uses FLOW_ERAS and tppEra. ${text}`;
    report.notes.push(key);
  } else if (NOTE_MARKERS[key].every((marker) => existing.includes(marker))) {
    D.cyclePollBases[key] = existing;
  } else if (!existing.includes(text)) {
    D.cyclePollBases[key] = `${existing} ${text}`;
    report.notes.push(key);
  } else {
    D.cyclePollBases[key] = existing;
  }
}

export function applyEarlyGallup(D, E) {
  const verified = verifyEarlyGallupEvidence(E, { digest: true });
  const report = { inserted: [], moved: [], corrected: [], unchanged: [], notes: [], hashes: verified.hashes };
  for (const [id, hash] of Object.entries(verified.hashes)) {
    const [sourceId, kind] = id.split(".");
    E.sources[sourceId][`${kind}Sha256`] = hash;
  }
  for (const w of E.waves) {
    const wanted = pollFor(w, E.sources);
    D.cyclePolls[w.cycle] ||= [];
    const target = D.cyclePolls[w.cycle];
    if (w.action === "supplementMirror") {
      const prior = target.filter((p) => p.date === w.date && p.firm === w.firm);
      if (prior.length !== 1) throw new Error(`${w.id}: a mirror supplement needs one exact unsourced row`);
      if (sameWave(prior[0], wanted)) {
        report.unchanged.push(w.id);
      } else {
        const expected = w.expectedExisting;
        if (!expected || typeof expected !== "object") throw new Error(`${w.id}: a mirror supplement must declare the exact unsourced row it replaces`);
        // Provenance-only action: canonical values and an existing source identity
        // may not be changed. Missing raw/undecided evidence may be completed.
        const immutable = ["date", "firm", "alp", "lnp", "dlp", "oth", "tppEra", "tpp_alp", "tpp_lnp"];
        const allowed = new Set([...immutable, "dateApprox", "sample", "sourceId", "url", "sourceNote"]);
        if (!expected || !Object.keys(expected).every(key => allowed.has(key))
          || immutable.some(key => !Object.hasOwn(expected, key) || JSON.stringify(expected[key] ?? null) !== JSON.stringify(prior[0][key] ?? null) || JSON.stringify(expected[key] ?? null) !== JSON.stringify(wanted[key] ?? null)))
          throw new Error(`${w.id}: mirror supplement must match the exact unsourced row and all canonical values`);
        for (const key of ["dateApprox", "sample"])
          if (JSON.stringify(expected[key] ?? null) !== JSON.stringify(prior[0][key] ?? null) || JSON.stringify(expected[key] ?? null) !== JSON.stringify(wanted[key] ?? null))
            throw new Error(`${w.id}: mirror supplement changes ${key}`);
        if (expected.sourceId != null || expected.url != null) throw new Error(`${w.id}: mirror supplement cannot declare an unrelated existing source`);
        // New raw/undecided evidence may only fill an unsourced row's empty slots.
        if (prior[0].sourceId || prior[0].url || prior[0].sourceNote) throw new Error(`${w.id}: existing source identity cannot be replaced`);
        for (const key of ["raw", "und", "undBasis"]) {
          const before = prior[0][key];
          if (before != null && JSON.stringify(before) !== JSON.stringify(wanted[key] ?? null)) throw new Error(`${w.id}: mirror supplement cannot replace an existing ${key}`);
        }
        target.splice(target.indexOf(prior[0]), 1, wanted);
        report.corrected.push({ id: w.id, before: prior[0], after: wanted });
      }
    } else if (w.action === "move") {
      const from = D.cyclePolls[w.fromCycle];
      if (!from) throw new Error(`${w.id}: missing source bucket ${w.fromCycle}`);
      const here = from.filter((p) => p.date === w.matchDate && p.firm === w.firm);
      if (!here.length) {
        const already = target.find((p) => p.date === w.date && p.firm === w.firm);
        if (already && sameWave(already, wanted)) report.unchanged.push(w.id);
        else if (already?.sourceId === wanted.sourceId) {
          target.splice(target.indexOf(already), 1, wanted);
          report.corrected.push({ id: w.id, before: already, after: wanted });
        }
        else throw new Error(`${w.id}: neither the inherited placeholder nor a matching completed rekey exists`);
      } else {
        if (here.length !== 1) throw new Error(`${w.id}: ambiguous inherited placeholder`);
        if (target.some((p) => p.date === w.date && p.firm === w.firm)) throw new Error(`${w.id}: rekey destination is occupied`);
        from.splice(from.indexOf(here[0]), 1);
        target.push(wanted);
        report.moved.push({ id: w.id, from: `${w.fromCycle}:${w.matchDate}`, to: `${w.cycle}:${w.date}`, source: E.sources[w.source].url });
      }
    } else {
      const prior = target.filter((p) => p.date === w.date && p.firm === w.firm);
      if (prior.length > 1) throw new Error(`${w.id}: target has duplicate date+firm rows`);
      if (prior.length) {
        // An Election sentinel is not a published poll, but it cannot be
        // silently replaced by one either.
        const conflict = prior.find((p) => !sameWave(p, wanted));
        if (conflict?.sourceId === wanted.sourceId) {
          target.splice(target.indexOf(conflict), 1, wanted);
          report.corrected.push({ id: w.id, before: conflict, after: wanted });
        } else {
          if (conflict) throw new Error(`${w.id}: target already holds ${JSON.stringify(conflict)}, not its source-audited row`);
          report.unchanged.push(w.id);
        }
      } else {
        target.push(wanted);
        report.inserted.push({ id: w.id, cycle: w.cycle, date: w.date, source: E.sources[w.source].url, tppEra: wanted.tppEra, tpp_alp: wanted.tpp_alp });
      }
    }
    target.sort(SORT);
    noteSources(D, w.cycle, report);
  }
  return report;
}

export function applyEarlyGallupFinalSources(L, E) {
  // The wrong key existed only during this importer's development; remove
  // precisely that root-level shape, never other historical citations.
  if (L.statements) {
    if (!Array.isArray(L.statements) || L.statements.some((r) => ![1943, 1955].includes(r.year))) throw new Error("unexpected statements key in the final source store");
    delete L.statements;
  }
  const changes = [];
  L.polls ||= [];
  const finalYears = new Set(E.waves.filter((x) => x.rightEdge).map((x) => +x.cycle));
  L.polls = L.polls.filter((r) => !(finalYears.has(+r.year) && r.firm === "Morgan"));
  for (const w of E.waves.filter((x) => x.rightEdge)) {
    if (!w.rightEdge || L.polls.some((r) => r.year === +w.cycle && r.firm === "Roy Morgan")) continue;
    const source = E.sources[w.source];
    const entry = {
      year: +w.cycle, firm: "Roy Morgan", approxDate: w.date,
      url: source.url, title: source.title, publisher: source.publisher,
      ...(w.sample == null ? {} : { n: w.sample }),
      evidence: `${w.basis} Self-hosted corrected-OCR evidence: https://auspoltracker.com/${source.html}; canonical Trove article ${source.articleUrl}.`,
    };
    if (w.cycle === "1943") {
      entry.corroboration = "https://trove.nla.gov.au/newspaper/article/46765952";
    }
    L.polls.push(entry);
    changes.push(entry);
  }
  L.polls.sort((a, b) => b.year - a.year || a.firm.localeCompare(b.firm));
  return changes;
}

export function applyEarlyGallupFinalMethods(M, E) {
  M.polls ||= [];
  const reviewUrl = "https://auspoltracker.com/poll-articles/Morgan_1975_method-review.pdf";
  const added = [];
  for (const w of E.waves.filter((x) => x.rightEdge)) {
    const key = { year: +w.cycle, firm: "Roy Morgan" };
    if (M.polls.some((r) => r.year === key.year && r.firm === key.firm)) continue;
    const source = E.sources[w.source];
    const entry = {
      ...key,
      mode: "Face-to-face", modeTier: "era",
      sampling: "Quota sample", samplingTier: "era",
      methodUrl: source.url,
      evidence: `Morgan's historical review says all Gallup polls until 1964 used interviewer quota sampling. The exact ${source.published} report identifies this final national wave${w.sample == null ? " but gives no stated sample size or full selection/weighting procedure" : `, states its ${w.sample}-person nationwide sample and describes the undecided allocation, but does not supply the full selection design or a separate weighting procedure`}.`,
      weighting: null,
      weightingTier: null,
      sources: [
        { url: source.url, label: `${source.publisher}, ${source.published}` },
        { url: reviewUrl, label: "Morgan historical method review, 1975, p. 5" },
      ],
    };
    M.polls.push(entry);
    added.push(entry);
  }
  M.polls.sort((a, b) => b.year - a.year || a.firm.localeCompare(b.firm));
  return added;
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const APPLY = process.argv.includes("--apply");
  const E = JSON.parse(readFileSync("data/early-gallup-waves.json", "utf8"));
  const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
  const L = JSON.parse(readFileSync("data/final-poll-links.json", "utf8"));
  const M = JSON.parse(readFileSync("data/final-poll-methods.json", "utf8"));
  const report = applyEarlyGallup(D, E);
  report.finalSources = applyEarlyGallupFinalSources(L, E);
  report.finalMethods = applyEarlyGallupFinalMethods(M, E);
  console.log(JSON.stringify({ apply: APPLY, inserted: report.inserted, moved: report.moved, corrected: report.corrected, notes: report.notes, unchanged: report.unchanged, finalSources: report.finalSources.map((r) => `${r.year}|${r.firm}`), finalMethods: report.finalMethods.map((r) => `${r.year}|${r.firm}`) }, null, 2));
  if (APPLY) {
    if (report.inserted.length || report.moved.length || report.corrected.length || report.notes.length || report.unchanged.length) writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
    writeAtomic("data/early-gallup-waves.json", JSON.stringify(E, null, 2) + "\n");
    if (report.finalSources.length) writeAtomic("data/final-poll-links.json", JSON.stringify(L, null, 2) + "\n");
    if (report.finalMethods.length) writeAtomic("data/final-poll-methods.json", JSON.stringify(M, null, 2) + "\n");
    mkdirSync(".build/early-gallup-src", { recursive: true });
    writeAtomic(".build/early-gallup-src/assimilate-proof.json", JSON.stringify({ ...report, exclusions: E.exclusions, sourceDigests: E.sources }, null, 2) + "\n");
    console.log(`wrote ${path.normalize("data/polls.json")}, source hashes and the assimilation proof`);
  }
}
