import assert from "node:assert/strict";
import fs from "node:fs";
import { impliedEraAlp2pp, FLOW_ERAS } from "../newtracker/flows.mjs";
import { curateCandidate, holdReasonFor } from "./historical-curation.mjs";

export const PARTY_KEYS = ["alp", "lnp", "grn", "onp", "dem", "dlp", "oth"];
export const RAW_KEYS = [...PARTY_KEYS, "ap", "und"];
const ROUND = (n) => Math.round((n + Number.EPSILON) * 10) / 10;
const canonicalFirm = (firm) => firm === "Spectrum Research" ? "Spectrum" : firm;
/* Morgan Gallup's 1975-92 polls were re-dated to their printed second weekend; evidence gathered under the old
   (Wednesday) date still names the row it was matched to. */
const REDATED = (() => {
  try {
    const doc = JSON.parse(fs.readFileSync(new URL("../../data/morgan-gallup-redated.json", import.meta.url), "utf8"));
    return new Map(doc.moves.map((m) => [`${doc.house}|${m.old}`, m.new]));
  } catch { return new Map(); }
})();
const sameWaveDate = (p, firm, date) => p.firm === firm && (p.date === date || p.date === REDATED.get(`${firm}|${date}`));
export const isVoteFigure = (n) => n == null || (Number.isFinite(n) && n >= 0 && n <= 100);
const DAYTIME = (s) => new Date(`${s}T00:00:00Z`);

export function actualISODate(day) {
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && DAYTIME(day).toISOString().slice(0, 10) === day;
}

export function cycleBoundaries(D) {
  const closing = Object.keys(D.cyclePolls).map(Number).filter((y) => y >= 1972 && y <= 2004).sort((a, b) => a - b);
  assert.equal(closing.length, 14, "all fourteen requested historical cycles must already exist");
  const electionDate = (cycle) => {
    const result = D.cyclePolls[cycle]?.find((p) => p.firm === "Election");
    assert(result && actualISODate(result.date), `${cycle}: a closing election sentinel is required for date adjudication`);
    return result.date;
  };
  return Object.fromEntries(closing.map((cycle, i) => [cycle, {
    start: electionDate(i ? closing[i - 1] : 1969),
    end: electionDate(cycle),
    era: i ? String(closing[i - 1]) : "1969",
  }]));
}

function fromQuotedResult(entry, result) {
  const source = entry.sources[0];
  assert(source, `${entry.date}|${entry.firm}: no accepted evidence-bearing source`);
  if (result.proof) return curateCandidate(source.candidate, source.id);
  const accepted = result.verifiedQuotes?.[0]?.candidate;
  if (accepted) return curateCandidate(accepted, result.verifiedQuotes[0].id);
  throw new Error(`${entry.date}|${entry.firm}: no verified source proof`);
}

function combineQuotedMetadata(result, c) {
  const raw = { ...(c.raw || {}) };
  const published = [];
  const sources = [];
  const samples = new Set();
  const fieldworkStarts = [];
  for (const q of result.verifiedQuotes || []) {
    const candidate = curateCandidate(q.candidate, q.id);
    sources.push(q.id);
    if (candidate.published) published.push(candidate.published);
    if (candidate.dateStart) fieldworkStarts.push(candidate.dateStart);
    if (candidate.sample != null) {
      assert(Number.isInteger(candidate.sample) && candidate.sample > 0, `${q.id}: malformed quoted sample`);
      samples.add(candidate.sample);
    }
    for (const k of PARTY_KEYS) {
      if (candidate[k] == null) continue;
      assert(isVoteFigure(candidate[k]), `${q.id}: ${k} outside a primary-vote share`);
      if (raw[k] == null || c.allocated) continue;
      if (k === "oth") {
        const parts = ["ap", "dem", "dlp", "onp", "grn"]
          .filter((label) => c[label] == null && raw[label] != null)
          .map((label) => raw[label]);
        const joined = [...parts, raw.oth].reduce((a, b) => a + b, 0);
        if (joined !== c.oth) throw new Error(`${q.id}: other must equal the printed non-main components, ${joined} vs ${c.oth}`);
      } else if (candidate[k] !== raw[k]) {
        throw new Error(`${q.id}: ${k} conflicts with the established primary cell, ${raw[k]} vs ${candidate[k]}`);
      }
    }
  }
  assert(samples.size <= 1, `${result.entry?.date || ""}: conflicting samples in corroborating sources`);
  const starts = [...new Set(fieldworkStarts)];
  if (c.dateStart && !starts.includes(c.dateStart)) starts.push(c.dateStart);
  assert(starts.length <= 1, `${result.entry?.date || ""}: conflicting fieldwork starts in corroborating sources`);
  return {
    sample: samples.size ? [...samples][0] : (result.proof ? null : c.sample),
    dateStart: starts[0] || null,
    published: [...new Set(published)].sort(), sources,
  };
}

export function historicalWaveFromEvidence(entry, result, capture, bounds) {
  const c = fromQuotedResult(entry, result);
  assert(c.cycle === entry.cycle, `${entry.date}: cycle changed during curation`);
  assert(c.firm, `${entry.date}: a pollster is required`);
  const firm = canonicalFirm(c.firm);
  assert(firm !== "Election", `${entry.date}: election result is not a poll`);
  assert(actualISODate(c.date), `${c.date}: invalid historical day`);
  const interval = bounds[c.cycle];
  assert(interval, `${entry.date}: no existing cycle boundaries for ${c.cycle}`);
  assert(c.date > interval.start && c.date < interval.end, `${entry.date}: outside its non-final ${c.cycle} term`);
  const prepared = curateCandidate({ ...c, firm }, result.verifiedQuotes[0]?.id || entry.sources[0].id);
  const cross = combineQuotedMetadata(result, prepared);
  const sample = cross.sample;
  if (sample != null) assert(Number.isInteger(sample) && sample > 0, `${entry.date}: sample must be a positive integer`);

  const p = {
    date: c.date, firm,
    ...(cross.dateStart ? { dateStart: cross.dateStart } : {}),
    ...(c.dateApprox ? { dateApprox: "month" } : {}),
    ...(cross.published.length ? { published: cross.published[0] } : {}),
    alp: c.alp ?? null, lnp: c.lnp ?? null, grn: c.grn ?? null,
    onp: c.onp ?? null, dem: c.dem ?? null, dlp: c.dlp ?? null, oth: c.oth ?? null,
    ...(sample != null ? { sample } : {}),
  };
  // Reporting on different days is not a fieldwork/published-date conflict:
  // retain the first original report, and all report identities in evidence.
  if (p.dateStart) assert(actualISODate(p.dateStart) && p.dateStart <= p.date, `${p.date}: inconsistent fieldwork start`);
  if (p.published) assert(actualISODate(p.published) && p.published >= p.date, `${p.date}: original publication precedes fieldwork end`);
  for (const k of ["alp", "lnp", ...PARTY_KEYS.slice(2)]) assert(isVoteFigure(p[k]), `${entry.date}: ${k} out of range`);
  const fullPrimary = p.alp != null && p.lnp != null && p.oth != null;
  const canEra = Number(c.cycle) <= 1987 && fullPrimary;
  if (canEra) {
    assert(FLOW_ERAS[interval.era], `${c.date}: no opening-election flow set`);
    const a = Number(impliedEraAlp2pp(FLOW_ERAS[interval.era], p));
    if (Number.isFinite(a)) {
      assert(a >= 0 && a <= 100, `${p.date}: computed opening-era 2PP is out of range`);
      p.tppEra = interval.era;
      p.tpp_alp = ROUND(a);
      p.tpp_lnp = ROUND(100 - a);
    }
  } else if (c.dateApprox) {
    throw new Error(`${entry.date}: an approximate month needs an evidenced era primary vector (validate.mjs §7)`);
  }
  if (!canEra && c.published2pp != null) {
    assert(isVoteFigure(c.published2pp), `${entry.date}: published 2PP out of bounds`);
    p.tpp_alp = c.published2pp;
    p.tpp_lnp = c.pairedLnp ?? ROUND(100 - c.published2pp);
  }
  if (p.tpp_alp == null && p.tppEra == null && c.primaryOnly !== false) p.primaryOnly = true;

  const raw = Object.fromEntries(RAW_KEYS.filter((k) => prepared.raw?.[k] != null).map((k) => [k, prepared.raw[k]]));
  if (Object.keys(raw).length) p.raw = raw;
  if (raw.und != null) {
    assert(Number.isFinite(raw.und) && raw.und >= 0 && raw.und <= 30, `${entry.date}: printed undecided is outside validate's 0–30 range`);
    p.und = raw.und;
    const primarySum = raw.alp != null && raw.lnp != null ? RAW_KEYS.filter(k => k !== "und" && Number.isFinite(raw[k])).reduce((n, k) => n + raw[k], 0) : null;
    const publishedSum = PARTY_KEYS.reduce((n, k) => n + (p[k] ?? 0), 0);
    if (raw.alp == null && raw.lnp == null && p.oth != null && Math.abs(publishedSum - 100) < 0.05) p.undBasis = "decided";
    else if (primarySum != null && Math.abs(primarySum + raw.und - 100) < 0.05) p.undBasis = "raw";
    else if (primarySum != null && Math.abs(primarySum - 100) < 0.05) p.undBasis = "decided";
    else if (raw.alp != null || raw.lnp != null) p.undBasis = "partial";
    else throw new Error(`${entry.date}: undecided cannot be described on an unsupported primary basis`);
  }
  if (p.primaryOnly && p.oth != null) {
    const sum = PARTY_KEYS.reduce((total, k) => total + (p[k] ?? 0), 0);
    if (Math.abs(sum - 100) > 2)
      throw new Error(`${entry.date}: unsupported primary-only total ${sum}; needs a documented cycle basis, not a renormalisation`);
  } else if (!p.primaryOnly && p.alp != null && p.lnp != null && p.oth != null && p.tppEra == null) {
    const sum = PARTY_KEYS.reduce((total, k) => total + (p[k] ?? 0), 0);
    assert(Math.abs(sum - 100) <= 2, `${entry.date}: primary total ${sum} has no documented basis in this cycle`);
  }
  const primarySourceId = result.proof ? entry.sources[0]?.id : result.verifiedQuotes[0]?.id;
  const source = capture.sources[primarySourceId];
  assert(source, `${entry.date}: primary source capture is missing`);
  if (result.proof) {
    for (const k of PARTY_KEYS) assert.equal(p[k], result.proof.primaries[k], `${entry.date}: ${k} was not the printed table cell`);
    if (result.proof.published2pp) assert.equal(p.tpp_alp, result.proof.published2pp.alp);
    else if (Number(c.cycle) > 1987) assert(p.tpp_alp == null, `${entry.date}: Newspoll table does not publish this wave's 2PP`);
  }
  p.url = source.url;
  p.sourceId = `historical:${c.cycle}:${p.date}:${firm}`;
  const incompleteSum = p.primaryOnly && p.oth == null && p.und == null ? PARTY_KEYS.reduce((n, k) => n + (p[k] ?? 0), 0) : null;
  if (incompleteSum != null && incompleteSum < 98) p.sum = incompleteSum;
  const basis = result.proof
    ? `Newspoll/The Australian primary-vote archive, dated ${p.date}; only its printed party cells and published 2PP (where present) are used.`
    : `${source.title}, ${source.publisher}${source.published ? `, ${source.published}` : ""}; the displayed national voting intention and the figures quoted by that report.`;
  const undNote = p.undBasis === "decided" ? "Reported party shares already total 100; the separately reported undecided share is not added to that base." : p.undBasis === "partial" ? "Incomplete party cohorts remain null; no Other share or residual is inferred from the independently reported undecided share." : "";
  const partialNote = p.sum != null ? `Only ${p.sum}% of the vote is assigned to printed party shares; the unprinted remainder is not assigned to Other or undecided.` : "";
  p.sourceNote = `${basis}${c.chronologyReview ? ` ${c.chronologyReview}` : ""}${c.basisQualifier ? ` ${c.basisQualifier}` : ""}${undNote ? ` ${undNote}` : ""}${partialNote ? ` ${partialNote}` : ""} Self-hosted evidence and hashes are recorded in data/historical-poll-waves.json.`;
  return { poll: p, evidence: { primary: primarySourceId, supplementary: cross.sources, reportedPublication: cross.published, ...(c.chronologyReview ? { chronologyReview: c.chronologyReview } : {}) } };
}

function historicalEnrichmentFromEvidence(entry, result, capture, D) {
  const c = fromQuotedResult(entry, result);
  const detail = c.enrichment || {};
  assert(actualISODate(c.date) && c.cycle === entry.cycle && c.firm === entry.firm, `${entry.date}: malformed enrichment target`);
  const existing = (D.cyclePolls[c.cycle] || []).filter((p) => sameWaveDate(p, canonicalFirm(c.firm), c.date));
  assert.equal(existing.length, 1, `${c.date}|${c.firm}: an enrichment needs exactly one represented wave`);
  const target = existing[0];
  const detailOnly = new Set(detail.detailOnly || []);
  const precision = new Set(detail.primaryPrecision || []);
  const changes = {};
  for (const key of PARTY_KEYS) {
    if (c[key] == null || detailOnly.has(key)) continue;
    const current = target[key] ?? null;
    if (precision.has(key)) {
      assert(current != null && Math.abs(current - c[key]) <= 0.5, `${c.date}: ${key} precision change exceeds the existing rounding interval`);
      if (current !== c[key]) changes[key] = c[key];
      continue;
    }
    assert(current === c[key], `${c.date}|${c.firm}: ${key} ${c[key]} conflicts with the represented ${current}`);
  }
  const cross = combineQuotedMetadata(result, c);
  const sample = cross.sample;
  if (sample != null) {
    assert(target.sample == null || target.sample === sample, `${c.date}: sample ${sample} conflicts with represented ${target.sample}`);
    if (target.sample == null) changes.sample = sample;
  }
  if (detail.sample != null) assert.equal(detail.sample, sample, `${c.date}: enrichment sample disagrees with its verified source`);
  if (detail.und != null) {
    assert.equal(detail.und, c.raw?.und, `${c.date}: enrichment undecided lacks its printed raw figure`);
    changes.und = detail.und;
    changes.undBasis = detail.undBasis;
  }
  const primarySourceId = result.verifiedQuotes[0]?.id || entry.sources[0].id;
  const source = capture.sources[primarySourceId];
  assert(source, `${c.date}: enrichment source capture is missing`);
  const published2pp = c.published2pp == null ? null : { alp: c.published2pp, lnp: c.pairedLnp ?? ROUND(100 - c.published2pp) };
  if (published2pp) assert(Math.abs(published2pp.alp + published2pp.lnp - 100) < 0.05, `${c.date}: malformed published 2PP pair`);
  const note = detail.note || "Direct source evidence attached to the already represented wave; no duplicate wave is created.";
  return {
    cycle: c.cycle, date: c.date, firm: canonicalFirm(c.firm), kind: "same-wave-enrichment",
    dateBasis: c.dateBasis || null,
    ...(Object.keys(changes).length ? { changes } : {}),
    ...(published2pp ? { published2pp } : {}),
    ...(detail.fieldwork ? { fieldwork: detail.fieldwork } : {}),
    ...(detail.responseBasis ? { responseBasis: detail.responseBasis } : {}),
    ...(detail.interviewedPeople != null ? { sampleScope: { interviewedPeople: detail.interviewedPeople, electors: detail.electorSample } } : {}),
    ...(detailOnly.size ? { detailOnly: [...detailOnly] } : {}),
    raw: Object.fromEntries(RAW_KEYS.filter((key) => c.raw?.[key] != null).map((key) => [key, c.raw[key]])),
    sourceId: `historical-enrichment:${c.cycle}:${c.date}:${canonicalFirm(c.firm)}:${primarySourceId}`,
    url: source.url,
    sourceNote: `${source.title}, ${source.publisher}${source.published ? `, ${source.published}` : ""}. ${note} Existing model-implied values remain distinct from directly published evidence. Self-hosted evidence and hashes are recorded in data/historical-poll-waves.json.`,
    evidence: { primary: primarySourceId, supplementary: cross.sources, reportedPublication: cross.published },
  };
}

export function assembleHistoricalWaves(results, capture, D, { refuseOnConflict = true } = {}) {
  const bounds = cycleBoundaries(D);
  const waves = [], enrichments = [], excluded = [], seen = new Set();
  for (const result of results) {
    const entry = result.entry;
    try {
      if (result.problems?.length) throw new Error(result.problems.map((p) => p.error).join("\n"));
      if (!result.proof) {
        const hold = entry.sources.find((source) => holdReasonFor(source.candidate, source.id));
        if (hold) throw new Error(holdReasonFor(hold.candidate, hold.id));
      }
      const cycleRows = D.cyclePolls[entry.cycle];
      if (!Array.isArray(cycleRows)) throw new Error(`${entry.date}: no existing cycle boundaries for ${entry.cycle}`);
      if (entry.sources[0]?.candidate.enrichOnly) {
        const enrichment = historicalEnrichmentFromEvidence(entry, result, capture, D);
        if (seen.has(`enrichment|${enrichment.sourceId}`)) throw new Error("a duplicate same-wave enrichment is present");
        enrichments.push(enrichment);
        seen.add(`enrichment|${enrichment.sourceId}`);
        continue;
      }
      const wave = historicalWaveFromEvidence(entry, result, capture, bounds);
      if (seen.has(`${entry.cycle}|${wave.poll.date}|${wave.poll.firm}`)) throw new Error("a duplicate same-date house wave is present in the accepted evidence");
      const existing = cycleRows.filter((p) => sameWaveDate(p, wave.poll.firm, wave.poll.date));
      if (existing.length) {
        if (!refuseOnConflict) continue;
        throw new Error(`an existing wave at ${wave.poll.date}|${wave.poll.firm} is present; no historical overwrite is allowed (candidate ${entry.date}|${canonicalFirm(entry.firm)})`);
      }
      waves.push(wave);
      seen.add(`${entry.cycle}|${wave.poll.date}|${wave.poll.firm}`);
    } catch (error) { excluded.push({ cycle: entry.cycle, date: entry.date, firm: entry.firm, reason: error.message, sources: entry.sources.map((s) => s.id) }); }
  }
  return { waves, enrichments, excluded };
}
