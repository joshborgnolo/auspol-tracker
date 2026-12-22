import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseCsv } from "../build-trove-leadership.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = path.resolve(HERE, "..", "..");
const cleanLabel = (s) => String(s || "").replace(/^\s*E\d+(?:_\d+)?\s*[-:]?\s*/i, "").trim();
const numeric = (v) => v == null || v === "" ? null : Number.isFinite(Number(v)) ? Number(v) : null;
const oneLink = (url, t = "Source release", k = "release") => url ? [{ k, href: url, t }] : [];
const period = (label, basis, fields = {}) => ({
  label, basis,
  ...(fields.startMonth ? { startMonth: fields.startMonth } : {}),
  ...(fields.endMonth ? { endMonth: fields.endMonth } : {}),
  ...(fields.year != null ? { year: Number(fields.year) } : {}),
  sort: fields.sort || (fields.year != null ? String(fields.year) : fields.endMonth || fields.date || ""),
});
const exactPeriod = (date, label = null) => ({ label, basis: "fieldwork", sort: date || "" });
const questionBattery = (id, title, question, rows, extra = {}) => ({
  id, title, kind: "salience", question: question || null,
  rows: rows.filter((r) => r.share != null && Number.isFinite(r.share)),
  ...extra,
});
const matrixBattery = (id, title, question, responseOptions, rows, extra = {}) => ({
  id, title, kind: "ownership", question: question || null, responseOptions,
  rows: rows.filter((r) => r.issue && r.shares.some((v) => v != null && Number.isFinite(v))),
  ...extra,
});
const OWN_OPTIONS = [
  ["alp", "Labor"], ["lnp", "Coalition"], ["onp", "One Nation"], ["grn", "Greens"],
  ["oth", "Other"], ["equal", "No difference / about equal"], ["none", "None"], ["unsure", "Unsure / don't know"],
  ["rest", "Neither / someone else / can't say"],
];
const ownRowsOf = (issues, labels = {}) => Object.entries(issues || {}).map(([issue, shares]) => ({
  issue: labels[issue] || issue,
  shares: Object.fromEntries(OWN_OPTIONS.filter(([k]) => shares[k] != null).map(([k, label]) => [k, { label, value: shares[k] }])),
})).filter((r) => Object.keys(r.shares).length).map((r) => ({
  issue: r.issue,
  options: Object.values(r.shares).map((x) => x.label),
  values: Object.fromEntries(Object.entries(r.shares).map(([k, x]) => [k, x.value])),
}));
const matrixFromOwn = (id, title, question, issues, labels = {}) => {
  const rows = ownRowsOf(issues, labels), options = [...new Set(rows.flatMap((r) => r.options))];
  return matrixBattery(id, title, question, options, rows.map((r) => ({
    issue: r.issue,
    shares: options.map((label) => {
      const at = r.options.indexOf(label);
      return at < 0 ? null : r.values[Object.keys(r.values)[at]];
    }),
  })));
};
const matchOne = (rows, firmAliases, date, days = 0) => {
  if (!date) return null;
  const at = Date.parse(date), found = rows.filter((p) => firmAliases.includes(p.firm || p.pollster)
    && Number.isFinite(Date.parse(p.date)) && Math.abs(Date.parse(p.date) - at) <= days * 86400000);
  return found.length === 1 ? found[0] : null;
};
const mergePoll = (row, firmAliases, date, days = 0) => {
  const p = matchOne(row, firmAliases, date, days);
  return p ? {
    ...(p.dateStart ? { dateStart: p.dateStart } : {}),
    ...(p.sample != null ? { sample: p.sample } : {}),
    ...(p.sampleEff != null ? { sampleEff: p.sampleEff } : {}),
    ...(p.published ? { published: p.published } : {}),
    links: oneLink(p.releaseUrl || p.url, "Source release"),
  } : { links: [] };
};

export function adaptIssueSources(stores, { historicalPolls = [], directionHistory = [] } = {}) {
  const waves = new Map(), conflicts = [];
  const keyOf = (family, identity, per) => `${family}|${identity}|${per.sort || "undated"}`;
  const addWave = (family, firm, per, identity, meta = {}) => {
    const key = keyOf(family, identity, per);
    let w = waves.get(key);
    if (!w) {
      w = {
        id: key, family, firm,
        date: meta.date || null,
        period: per,
        ...(meta.dateStart ? { dateStart: meta.dateStart } : {}),
        sample: meta.sample ?? null,
        ...(meta.sampleEff != null ? { sampleEff: meta.sampleEff } : {}),
        ...(meta.published ? { published: meta.published } : {}),
        links: [], sourceRefs: [], batteries: [], notes: [],
      };
      waves.set(key, w);
    }
    if (w.sample != null && meta.sample != null && w.sample !== meta.sample) {
      (w.metadataConflicts ||= []).push({ field: "sample", first: w.sample, later: meta.sample });
      conflicts.push({ type: "metadata", wave: w.id, field: "sample", kept: w.sample, rejected: meta.sample });
      w.sample = null;
      w.notes.push("Conflicting source samples were not reconciled; sample is left unknown.");
    }
    for (const k of ["dateStart", "sampleEff", "published"]) if (w[k] == null && meta[k] != null) w[k] = meta[k];
    if (w.sample == null && meta.sample != null && !(w.metadataConflicts || []).some((c) => c.field === "sample")) w.sample = meta.sample;
    if (!w.date && meta.date) { w.date = meta.date; if (per.basis === "fieldwork") w.period.sort = meta.date; }
    for (const link of meta.links || []) if (link?.href && !w.links.some((x) => x.href === link.href)) w.links.push(link);
    for (const ref of meta.sourceRefs || []) if (!w.sourceRefs.some((x) => x.id === ref.id)) w.sourceRefs.push(ref);
    for (const note of meta.notes || []) if (note && !w.notes.includes(note)) w.notes.push(note);
    return w;
  };
  const addBattery = (w, battery) => {
    if (!battery.rows.length) return;
    const at = w.batteries.findIndex((b) => b.id === battery.id);
    if (at < 0) { w.batteries.push(battery); return; }
    const prior = w.batteries[at], rowFigure = (b, r) => r.shares
      ? Object.fromEntries((b.responseOptions || []).map((label, i) => [label, r.shares[i]]))
      : { share: r.share ?? null };
    const figureMap = (b) => Object.fromEntries(b.rows.map((r) => [r.issue, rowFigure(b, r)]));
    const before = figureMap(prior), after = figureMap(battery), issues = new Set([...Object.keys(before), ...Object.keys(after)]);
    const disagrees = JSON.stringify(prior.responseOptions || []) !== JSON.stringify(battery.responseOptions || [])
      || [...issues].some((issue) => JSON.stringify(before[issue] ?? null) !== JSON.stringify(after[issue] ?? null));
    if (!disagrees) return;
    const incumbentRank = prior.sourceRank ?? 0, candidateRank = battery.sourceRank ?? 0;
    const keep = candidateRank > incumbentRank ? prior : battery, accepted = candidateRank > incumbentRank ? battery : prior;
    w.batteries[at] = accepted;
    (w.adjudications ||= []).push({ battery: battery.id, kept: accepted.provenance || incumbentRank,
      rejected: keep.provenance || candidateRank, candidateRank, incumbentRank });
    conflicts.push({ type: "figures", wave: w.id, battery: battery.id, kept: accepted, rejected: keep,
      incumbentRank, candidateRank, reason: "different figures for the same natural battery" });
  };
  const tableFromRows = (id, title, question, rows, extra = {}) => questionBattery(id, title, question,
    rows.map((r) => ({ issue: r.issue ?? r.label ?? r.sourceLabel, share: r.share ?? r.percent ?? r.mention })), extra);

  const FW = stores["freshwater-issues.json"];
  if (FW) {
    for (const [kind, lists] of Object.entries({ importance: FW.importance?.waves, firstPriority: FW.firstPriority?.waves,
      management: FW.management?.waves, leaderManagement: FW.leaderManagement?.waves })) for (const sw of lists || []) {
      if (!sw.fieldworkEnd) continue;
      const month = sw.month || sw.fieldworkEnd.slice(0, 7), w = addWave("freshwater", "Freshwater Strategy", exactPeriod(sw.fieldworkEnd), month, {
        date: sw.fieldworkEnd, dateStart: sw.fieldworkStart || null, sample: sw.sample ?? null,
        sourceRefs: [{ id: `freshwater-${kind}-${month}`, store: "freshwater-issues.json" }],
        links: [...oneLink(sw.source?.releaseUrl || sw.source?.articleUrl, "Freshwater issue release"), ...oneLink(sw.source?.workbookUrl, "Freshwater data tables", "tables"),
          ...oneLink(sw.source?.datasetUrl, "Tabulated issue data", "tables"), ...oneLink(sw.source?.chartUrl, "Issue chart", "archive")],
      });
      if (kind === "importance" || kind === "firstPriority") addBattery(w, tableFromRows(kind, kind === "importance" ? "Pick up to three" : "Single most important issue", sw.questionStem, sw.rows || [], {
        measure: kind === "importance" ? "Pick up to three" : "Single most important issue",
      }));
      else addBattery(w, matrixBattery(kind, kind === "management" ? "Best to manage" : "Best leader to manage", sw.questionStem,
        sw.responseOptions || [], (sw.rows || []).map((r) => ({ issue: r.issue, shares: r.shares || [] }))));
    }
    const siblingWaves = [FW.importance?.waves, FW.management?.waves, FW.firstPriority?.waves, FW.leaderManagement?.waves].flatMap((x) => x || []);
    for (const sw of FW.netLeadSupplements || []) for (const row of sw.rows || []) {
      const month = row.month, ownMonth = month === sw.month, sibling = siblingWaves.find((x) => x.month === month && x.fieldworkEnd);
      const end = ownMonth ? sw.fieldworkEnd : sibling?.fieldworkEnd || null;
      const w = addWave("freshwater", "Freshwater Strategy", end ? exactPeriod(end) : period(month, "month", { endMonth: month }), month, {
        date: end, dateStart: ownMonth ? sw.fieldworkStart : sibling?.fieldworkStart || null,
        sample: ownMonth ? sw.sample : sibling?.sample ?? null,
        sourceRefs: [{ id: `freshwater-net-${month}`, store: "freshwater-issues.json", printedPeriod: row.printedPeriod }],
        links: [...oneLink(sw.source?.datasetUrl, "Net-lead chart data", "tables"), ...oneLink(sw.source?.chartUrl, "Net-lead chart", "archive")],
      });
      addBattery(w, questionBattery("netLeadSupplement", "Labor net lead on issue management", null,
        sw.issues.map((issue, i) => ({ issue, share: row.netLeads[i] })), {
          kind: "net-lead", measure: sw.valueMeaning, coverage: sw.coverage,
        }));
    }
  }

  const H = stores["ipsos-issues-history.json"], liveIpsos = stores["issues.json"], ipMethods = new Map();
  const ipMonthWave = (ym, refs = [], links = []) => {
    const label = new Intl.DateTimeFormat("en-AU", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(ym + "-01T00:00:00Z"));
    return addWave("ipsos-monitor", "Ipsos", period(label, "month", { endMonth: ym }), "month|" + ym,
      { sourceRefs: refs, links });
  };
  const registerIpMethod = (w, rank, method) => {
    const prior = ipMethods.get(w.id);
    if (!prior || rank > prior.rank) ipMethods.set(w.id, { rank, ...method });
  };
  const ipMonthlyCoverage = new Map(), recordIpMonth = (ym) => {
    if (!ym) return;
    const year = ym.slice(0, 4);
    if (!ipMonthlyCoverage.has(year)) ipMonthlyCoverage.set(year, new Set());
    ipMonthlyCoverage.get(year).add(ym);
  };
  if (H) for (const r of H.reports.filter((x) => x.scope === "Australia")) {
    for (const s of r.salience || []) if (s.basis === "month" && s.endMonth && s.startMonth === s.endMonth) recordIpMonth(s.endMonth);
    if (r.current) recordIpMonth(r.ym);
  }
  const ipAnnualNeeded = (year) => (ipMonthlyCoverage.get(String(year))?.size || 0) < 12;
  if (H) for (const r of H.reports.filter((x) => x.scope === "Australia")) {
    const refs = [{ id: r.source, store: "ipsos-issues-history.json", url: r.sourceUrl || null }], links = oneLink(r.sourceUrl, "Ipsos Issues Monitor report");
    for (const s of r.salience || []) {
      if (s.basis === "annual average" && !ipAnnualNeeded(s.year)) continue;
      const year = s.year || s.endMonth?.slice(0, 4), rawLabel = s.label || s.year || s.endMonth;
      const label = year && !String(rawLabel).includes(String(year)) ? `${rawLabel} ${year}` : rawLabel;
      const per = period(label, s.basis, s);
      const w = addWave("ipsos-monitor", "Ipsos", per, s.basis + "|" + per.sort, { sourceRefs: refs, links });
      addBattery(w, tableFromRows("salience", "Three most important issues", H.question,
        Object.entries(s.issues || {}).map(([k, share]) => ({ issue: H.issueLabels?.[k] || k, share })), {
          measure: s.basis === "annual average" ? "Annual average of published monthly shares" : "Pick three, unranked",
          periodBasis: s.basis, sourceRank: s.basis === "month" && r.ym === s.endMonth ? 2 : 1,
          provenance: r.source,
        }));
    }
    if (r.current || r.ownership) {
      const w = ipMonthWave(r.ym, refs, links);
      if (r.current) addBattery(w, tableFromRows("salience", "Three most important issues", H.question,
        Object.entries(r.current).map(([k, share]) => ({ issue: H.issueLabels?.[k] || k, share })), {
          measure: "Own current report column; pick three, unranked", sourceRank: 3, provenance: r.source,
        }));
      if (r.ownership) addBattery(w, matrixFromOwn("ownership-current", "Party most capable of managing each issue", H.ownershipQuestion,
        r.ownership, H.issueLabels));
      const method = (H.methods || []).find((m) => m.scope === "Australia" && m.ym === r.ym);
      const methodLinks = method?.methodUrl ? oneLink(method.methodUrl, "Ipsos methodology statement", "method") : [];
      if (method) {
        const reportTiming = { date: r.date || null, dateStart: r.dateStart || null, sample: r.sample ?? null };
        const differs = ["date", "dateStart", "sample"].some((k) => reportTiming[k] != null && reportTiming[k] !== method[{ date: "end", dateStart: "start", sample: "sample" }[k]]);
        if (differs) {
          conflicts.push({ type: "method", wave: w.id, kept: method, rejected: reportTiming });
          w.notes.push("The report and methodology statement disagree on dates or sample; the complete statement is retained atomically and the mismatch is flagged.");
        }
        registerIpMethod(w, 3, { date: method.end || null, dateStart: method.start || null,
          sample: method.sample ?? null, sampleEff: method.sampleEff ?? null, methodLinks });
      } else registerIpMethod(w, 3, { date: r.date || null, dateStart: r.dateStart || null,
        sample: r.sample ?? null, sampleEff: r.sampleEff ?? null, methodLinks: [] });
    }
  }
  if (liveIpsos && H) {
    for (const sw of liveIpsos.salience || []) if (sw.pollster === "Ipsos") {
      const ym = sw.date.slice(0, 7), refs = [{ id: `live-${sw.date}`, store: "issues.json", url: sw.source || null }];
      const links = [...oneLink(sw.source, "Ipsos Issues Monitor report"), ...oneLink(sw.methodUrl, "Ipsos methodology statement", "method")];
      const w = ipMonthWave(ym, refs, links);
      addBattery(w, tableFromRows("salience", "Three most important issues", H.question,
        Object.entries(sw.issues || {}).filter(([, v]) => v?.top3 != null).map(([k, v]) => ({ issue: H.issueLabels?.[k] || k, share: v.top3 })), {
          measure: "Current live Issues Monitor row; pick three, unranked", sourceRank: 4, provenance: "issues.json|" + sw.date,
        }));
      registerIpMethod(w, 4, { date: sw.date, dateStart: sw.dateStart || null,
        sample: sw.sample ?? null, sampleEff: sw.sampleEff ?? null, methodLinks: oneLink(sw.methodUrl, "Ipsos methodology statement", "method") });
    }
    for (const sw of liveIpsos.ownership || []) if (sw.pollster === "Ipsos") {
      const ym = sw.date.slice(0, 7), refs = [{ id: `live-${sw.date}`, store: "issues.json", url: sw.source || null }];
      const w = ipMonthWave(ym, refs, [...oneLink(sw.source, "Ipsos Issues Monitor report"), ...oneLink(sw.methodUrl, "Ipsos methodology statement", "method")]);
      const own = matrixFromOwn("ownership-current", "Party most capable of managing each issue", H.ownershipQuestion, sw.issues, H.issueLabels);
      own.sourceRank = 4;
      addBattery(w, own);
      registerIpMethod(w, 4, { date: sw.date, dateStart: sw.dateStart || null,
        sample: sw.sample ?? null, sampleEff: sw.sampleEff ?? null, methodLinks: oneLink(sw.methodUrl, "Ipsos methodology statement", "method") });
    }
  }
  for (const [id, method] of ipMethods) {
    const w = waves.get(id);
    if (!w) continue;
    Object.assign(w, { date: method.date || null, ...(method.dateStart ? { dateStart: method.dateStart } : {}),
      sample: method.sample ?? null, sampleEff: method.sampleEff ?? null,
      sourceResolution: method.rank === 4 ? "live own-current row" : "own-current report plus atomic method" });
    for (const link of method.methodLinks || []) if (!w.links.some((x) => x.href === link.href)) w.links.push(link);
    if (method.sampleEff != null && method.sample == null) w.notes.push("The statement supplies an effective sample without a raw sample.");
  }
  for (const w of waves.values()) if (w.family === "ipsos-monitor" && w.period.basis === "month" && !ipMethods.has(w.id))
    w.sourceResolution = "one complete numeric reprint; month precision, no inherited method/sample";

  const W = stores["ipsos-worries.json"];
  if (W) for (const sw of W.waves || []) {
    if (!sw.end || !sw.australia?.length) continue;
    const per = exactPeriod(sw.end), w = addWave("ipsos-worries", "Ipsos What Worries the World", per, sw.month, {
      date: sw.end, dateStart: sw.start || null, sample: sw.sample?.australia ?? null,
      notes: sw.sample?.australiaApprox ? ["The source describes the Australian sample as approximate."] : [],
      sourceRefs: (sw.sources || []).map((s, i) => ({ id: s.capture || `${sw.month}-${i}`, store: "ipsos-worries.json", url: s.sourceUrl })),
      links: (sw.sources || []).flatMap((s) => oneLink(s.sourceUrl, "What Worries the World report")),
    });
    addBattery(w, tableFromRows("worries", "Three most worrying topics", W.question, sw.australia, {
      measure: "Australian country row; three topics, unranked", sampleBase: sw.sample?.australiaApprox ? "approximately 1,000" : null,
    }));
  }

  const E = stores["aes-issues.json"];
  if (E) {
    const years = new Set(E.series.flatMap((s) => s.rows.map((r) => r.year)));
    for (const year of years) {
      const per = period(String(year), "year", { year });
      const w = addWave("aes", "Australian Election Study", per, String(year), {
        sourceRefs: [{ id: `aes-${year}`, store: "aes-issues.json" }],
        links: oneLink(E.source?.reportUrl, "Australian Election Study trends report"),
        notes: ["Election-study year only; no fieldwork day is inferred from the election."],
      });
      for (const s of E.series) {
        const row = s.rows.find((r) => r.year === year);
        if (!row) continue;
        const options = s.options || [], salience = s.battery.startsWith("most-important");
        if (salience) addBattery(w, tableFromRows(s.id, s.title, s.title, options.map((issue) => ({ issue, share: row.values[issue] })), {
          measure: "Published election-study response shares",
          sourceRefs: [{ id: s.id, url: s.source?.url || null, reportPage: s.reportPage }],
        }));
        else addBattery(w, matrixBattery(s.id, s.title, s.title, options, [{ issue: s.title, shares: options.map((k) => row.values[k]) }], {
          measure: s.battery, kind: s.battery === "preferred-party-policy" ? "ownership" : "vote-decision-importance",
        }));
      }
    }
  }

  const J = stores["jws-issues.json"];
  if (J) for (const sw of J.waves || []) {
    if (!sw.date) continue;
    const w = addWave("jws", "JWS Research", exactPeriod(sw.date), String(sw.wave), {
      date: sw.date, dateStart: sw.dateStart || null, sample: sw.sample ?? null, published: sw.issuedDate || null,
      sourceRefs: [{ id: `wave-${sw.wave}`, store: "jws-issues.json", ...sw.source }], links: oneLink(sw.source?.url, "JWS True Issues report"),
    });
    for (const [id, short] of [["unpromptedTopThree", "Unprompted top three"], ["promptedTopFive", "Prompted top five"]]) {
      const f = sw.families?.[id];
      if (f) addBattery(w, tableFromRows(id, short, f.question, f.rows, { measure: f.selection, responseOptions: f.options || null }));
    }
  }

  const S = stores["spectre-issues.json"];
  if (S) for (const sw of S.waves || []) {
    const end = sw.fieldworkEnd || null, month = sw.month || end?.slice(0, 7);
    if (!month) continue;
    const per = end ? exactPeriod(end) : period(sw.month, "month", { endMonth: month });
    const sourceUrl = sw.url || String(sw.source || "").match(/https:\/\/\S+?\.pdf(?:\s|$)/)?.[0] || null;
    const w = addWave("spectre", "Spectre Strategy", per, month, {
      date: end, dateStart: sw.fieldworkStart || null, sample: sw.sample ?? null, published: sw.published || null,
      sourceRefs: [{ id: month, store: "spectre-issues.json", source: sw.source }], links: oneLink(sourceUrl, "Spectre issue source"),
      notes: [sw.coverage, sw.note],
    });
    addBattery(w, tableFromRows("importance", "Most important issues for Australia to address", sw.question || null, sw.rows, {
      measure: "Select up to three", responseOptions: sw.coverage || null,
    }));
  }

  const C = stores["sec-issues.json"];
  if (C) {
    const months = new Set([...Object.values(C.series || {}).flat(), ...Object.keys(C.bestParty || {}), ...Object.keys(C.heatScore || {})].map((x) => typeof x === "string" ? x : x.month));
    for (const month of months) {
      const dm = month === "2026-04" ? null : directionHistory.find((d) => d.pollster === "SEC Newgate" && (d.end || d.date || "").slice(0, 7) === month);
      const end = dm?.end || dm?.date || null, start = dm?.start || dm?.dateStart || null;
      const per = end ? exactPeriod(end) : period(month, "month", { endMonth: month });
      const w = addWave("sec-newgate", "SEC Newgate", per, month, {
        date: end, dateStart: start, sample: dm?.sample ?? dm?.n ?? null,
        published: dm?.published || null,
        sourceRefs: [{ id: month, store: "sec-issues.json" }], links: oneLink(dm?.url || dm?.releaseUrl, "SEC Newgate report"),
      });
      const concerns = Object.entries(C.series || {}).map(([issue, rows]) => ({ issue, share: rows.find((r) => r.month === month)?.mention }))
        .filter((r) => r.share != null);
      addBattery(w, tableFromRows("concerns", "Main issues facing Australians", "What are the main issues facing Australians that are most important to you right now?", concerns, {
        measure: "Open-ended; any number of mentions",
      }));
      if (C.bestParty?.[month]) addBattery(w, matrixFromOwn("best-cost-of-living", "Best party to manage the cost of living",
        "Which of the following do you think would be the best party to manage the cost of living?", { col: C.bestParty[month] }, { col: "Cost of living" }));
      if (C.heatScore?.[month]) addBattery(w, tableFromRows("heat-score", "Political Heat Score", "Choose three national priorities", Object.entries(C.heatScore[month]).map(([issue, share]) => ({ issue, share })), {
        measure: "Prompted list of 36; choose three",
      }));
    }
  }

  const L = stores["lowy-issues.json"];
  if (L) for (const sw of L.waves || []) {
    const year = Number(sw.year), yi = L.dictionary.years.indexOf(year), splits = L.values?.[yi];
    const national = splits?.[0];
    if (!sw.dateEnd || !national) continue;
    const offered = L.dictionary.responses.map((label, ri) => ({ label, ri })).filter(({ ri }) => national.some((cell) => Array.isArray(cell) && cell[ri] != null && cell[ri] !== ""));
    const labels = offered.map((x) => x.label), w = addWave("lowy", "Lowy Institute", exactPeriod(sw.dateEnd), String(year), {
      date: sw.dateEnd, dateStart: sw.dateStart || null, sample: sw.sample ?? null,
      sourceRefs: [{ id: `lowy-${year}`, store: "lowy-issues.json" }], links: [...oneLink(sw.report, "Lowy Institute Poll report"), ...oneLink(L.source?.url, "Better party by foreign policy issue", "tables")],
      notes: [sw.sampleBasis, sw.questionNote],
    });
    addBattery(w, matrixBattery("better-party", "Better party by foreign policy issue", sw.question || null,
      labels, L.dictionary.categories.map((issue, ci) => ({
        issue,
        shares: offered.map(({ ri }) => {
          const v = national[ci]?.[ri];
          return v == null || v === "" ? null : v;
        }),
      })).filter((r) => Array.isArray(national[L.dictionary.categories.indexOf(r.issue)])), {
        measure: "National total row of the published chart",
        questionSource: sw.questionSource || null,
      }));
  }

  const A = stores["anupoll-issues.json"];
  if (A) for (const sw of A.waves || []) {
    const end = sw.fieldwork?.reportEnd;
    if (!end) continue;
    const w = addWave("anupoll", "ANUpoll", exactPeriod(end), String(sw.wave), {
      date: end, dateStart: sw.fieldwork?.reportStart || null, sample: sw.respondentsReport ?? null,
      sourceRefs: [{ id: `wave-${sw.wave}`, store: "anupoll-issues.json", doi: sw.doi }], links: oneLink(sw.report?.url, sw.title || "ANUpoll report"),
      notes: [sw.note],
    });
    for (const side of ["first", "second"]) {
      const q = sw.questions?.[side];
      if (!q?.responses?.length) continue;
      addBattery(w, tableFromRows(side, side === "first" ? "Most important problem" : "Second most important problem", q.prompt, q.responses, {
        measure: side === "first" ? "First response" : "Second response; never added to the first-response battery",
        coverage: q.coverage, base: q.base || null,
      }));
    }
  }

  const P = stores["roymorgan-issues.json"];
  if (P) {
    const sourceByFinding = new Map((P.sources || []).map((s) => [s.finding, s]));
    const open = P.families?.openNomination;
    for (const np of open?.nationalPeriods || []) {
      const table = open.tables.find((t) => t.id === np.read.tableId), source = sourceByFinding.get(np.read.finding) || {}, periodInfo = np.period;
      const sourceMonth = /([A-Z][a-z]+)(?:\s+\d{1,2}(?:-\d{1,2})?)?,?\s+(\d{4})/.exec(source.fieldwork || "");
      const sameMonth = sourceMonth && ["January","February","March","April","May","June","July","August","September","October","November","December"].indexOf(sourceMonth[1]) === Number(periodInfo.month.slice(5, 7)) - 1 && sourceMonth[2] === periodInfo.month.slice(0, 4);
      const per = period(periodInfo.label, periodInfo.basis, { endMonth: periodInfo.month });
      const w = addWave("roy-morgan", "Roy Morgan", per, np.scope, {
        sample: sameMonth ? source.sample ?? null : null,
        published: np.read.releaseDate || source.releaseDate || null,
        sourceRefs: [{ id: `finding-${np.read.finding}`, store: "roymorgan-issues.json", reprints: (np.reprints || []).map((r) => r.finding) }],
        links: oneLink(source.url, "Roy Morgan issue release"),
        notes: [sameMonth ? source.fieldwork : null, ...(np.reprintDifferences?.length ? [`Unresolved reprint differences: ${np.reprintDifferences.length}`] : [])],
      });
      if (np.reprintDifferences?.length) conflicts.push({ wave: w.id, battery: "open-nomination", differences: np.reprintDifferences });
      addBattery(w, tableFromRows("open-nomination-" + np.scope.toLowerCase(), table?.heading || `Most important problem facing ${np.scope}`, open.questions?.[np.scope],
        (table?.rows || []).filter((r) => r.kind !== "grand-total").map((r) => ({ issue: r.label, share: r.cells?.[np.read.column]?.share })), {
          measure: open.responseMode,
          sourceCells: (table?.rows || []).map((r) => ({ issue: r.label, cell: r.cells?.[np.read.column] || null })).filter((r) => r.cell),
        }));
    }
    for (const sw of P.families?.pickThree?.waves || []) {
      const sp = sw.period, per = period(sp.label, sp.basis, sp), source = (P.sources || []).find((s) => s.finding === 9797);
      const w = addWave("roy-morgan", "Roy Morgan", per, sp.id, {
        sample: sw.sample ?? sp.sample ?? null, published: source?.releaseDate || null,
        sourceRefs: [{ id: `pick-three-${sp.id}`, store: "roymorgan-issues.json" }], links: oneLink(source?.url, "Roy Morgan issue release"),
        notes: ["The later release's publication date documents this reprinted quarter; it is not a fieldwork date."],
      });
      addBattery(w, tableFromRows("pick-three", "Most important issues", P.families.pickThree.question, sw.issues, {
        measure: P.families.pickThree.responseMode,
      }));
    }
  }

  const N = stores["scanlon-issues.json"];
  if (N) for (const sw of N.waves || []) {
    const fw = sw.sampleDesign?.fieldwork || {}, end = fw.end || null, year = sw.reportYear || String(sw.id).slice(0, 4);
    const per = end ? exactPeriod(end) : period(String(year), "year", { year });
    const w = addWave("scanlon", "Scanlon Foundation", per, sw.id, {
      date: end, dateStart: fw.start || null,
      sample: sw.base?.unweightedN ?? null,
      sourceRefs: [{ id: sw.source?.reportId || sw.id, store: "scanlon-issues.json", anchor: sw.source?.anchor, caption: sw.source?.caption }],
      links: oneLink(sw.source?.url, "Mapping Social Cohesion report"),
      notes: [`${sw.responseFormat || sw.question || "Issue priorities"}. ${sw.mentionRule || ""}`.trim(), sw.base?.note],
    });
    addBattery(w, tableFromRows("most-important-problem", sw.responseFormat || "Most important problem", sw.question, sw.categories, {
      measure: sw.mentionRule || sw.responseFormat || null,
      sourceRows: sw.categories.map((c) => ({ id: c.id, label: c.sourceLabel, role: c.role, polarity: c.polarity || null, evidence: c.evidence, share: c.share })),
    }));
  }

  const V = stores["vote-compass-issues.json"];
  if (V) for (const ds of V.datasets || []) {
    const overall = ds.dimensions?.find((d) => d.id === "overall");
    if (!overall) continue;
    const pubs = (ds.publicationIds || []).map((id) => V.publications?.find((p) => p.id === id)).filter(Boolean);
    const end = ds.fieldwork?.end || null, year = ds.electionYear;
    const sourceMonth = ds.fieldwork?.precision === "month" && /^\d{4}-\d{2}$/.test(ds.fieldwork?.period || "") ? ds.fieldwork.period : null;
    const monthLabel = sourceMonth ? new Intl.DateTimeFormat("en-AU", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(sourceMonth + "-01T00:00:00Z")) : null;
    const per = end ? exactPeriod(end) : sourceMonth ? period(monthLabel, "month", { endMonth: sourceMonth }) : period(String(year), "election-year", { year });
    const w = addWave("vote-compass", "Vote Compass", per, ds.id, {
      date: end, dateStart: ds.fieldwork?.start || null, sample: ds.sample?.responses ?? null,
      sampleEff: ds.sample?.weightedEffectiveResponses ?? null,
      published: pubs.map((p) => p.publishedAt).filter(Boolean).sort()[0]?.slice(0, 10) || null,
      sourceRefs: [{ id: ds.id, store: "vote-compass-issues.json", timing: ds.timing }],
      links: [...pubs.flatMap((p) => oneLink(p.url, p.title || "Vote Compass release")), ...(ds.sources || []).flatMap((s) => oneLink(s.archivedUrl || s.url, "Published chart data", "tables"))],
      notes: [ds.sample?.statement, ds.question?.note, V.methodology?.design, V.methodology?.populationCaveat, ...(ds.notes || [])],
    });
    w.electionYear = year;
    w.canonicalElectionWaveId = `vote-compass|${year}`;
    w.canonical = !ds.id.includes("retrospective");
    w.retrospectiveAlternative = ds.id.includes("retrospective");
    w.preliminary = /preliminary/.test(ds.timing || "");
    addBattery(w, tableFromRows("priority-overall-" + ds.id, `${year} issue priority${ds.timing ? ` — ${ds.timing}` : ""}`, ds.question?.text,
      (overall.values || []).map((r) => ({ issue: r.issue, share: r.shares?.Overall })), {
        measure: V.measure?.label, responseMode: ds.question?.responseMode || null,
      }));
  }

  const T = stores["trove-issues.json"];
  if (T) for (const sw of T.waves || []) {
    const per = period("Published " + sw.published, "publication", { sort: sw.published });
    const w = addWave("trove", sw.firm, per, sw.id, {
      date: null, dateStart: null, sample: sw.sample ?? null, published: sw.published,
      sourceRefs: [{ id: sw.source.id, store: "trove-issues.json", url: sw.source.url,
        ocrTextSha256: sw.source.ocrTextSha256 }],
      links: oneLink(sw.source.url, `${sw.source.publisher} report`),
      notes: sw.notes,
    });
    const b = sw.battery;
    addBattery(w, questionBattery(b.id, b.title, b.question, b.rows, {
      kind: b.kind, measure: b.measure,
    }));
  }

  const live = stores["issues.json"];
  if (live) for (const sw of live.ownership || []) if (sw.pollster === "Resolve") {
    const seriesDate = sw.seriesDate || sw.date, at = Date.parse(seriesDate);
    const candidates = historicalPolls.filter((p) => ["Resolve", "Resolve Strategic"].includes(p.firm || p.pollster)
      && Math.abs(Date.parse(p.date) - at) <= 86400000);
    const matched = candidates.length === 1 ? candidates[0] : null, end = matched?.date || sw.date;
    const w = addWave("resolve", "Resolve Strategic", exactPeriod(end), end, {
      date: end, dateStart: matched?.dateStart || null, sample: matched?.sample ?? null,
      sampleEff: matched?.sampleEff ?? null, published: matched?.published || null,
      sourceRefs: [{ id: `resolve-${seriesDate}`, store: "issues.json", seriesDate,
        matchOffsetDays: matched ? Math.round((Date.parse(matched.date) - at) / 86400000) : null }],
      links: matched ? oneLink(matched.releaseUrl || matched.url, "Resolve release") : [],
      notes: [sw.note, "Read from the generated Resolve ownership series; only one exact or one-day historical poll row may supply wave metadata."],
    });
    /* Keep the canonical ownership map too: both historical viewers render
       that with the same table as a current Resolve wave. The native battery
       remains the source record, not a second, older presentation. */
    w.own = sw.issues;
    w.q = sw.question;
    addBattery(w, matrixFromOwn("best-party", "Best party in each area", "Which party you think would perform best in each of these areas.", sw.issues, live.issues));
  }

  const csv = stores["essential-report.csv"];
  if (csv) {
    const parsed = parseCsv(csv), headers = parsed[0], ix = Object.fromEntries(headers.map((h, i) => [h, i]));
    const ownershipIds = new Set(["E44", "E534", "E535", "E562", "E579", "E581", "E584", "E675", "E826", "E842", "E861", "17841806", "E930", "E952", "E1071"]);
    const rankIds = new Set(["E806", "E1088", "E1096", "29813819"]);
    const byWave = new Map(), partyish = (s) => /labor|coalition|liberal|no difference|neither|unsure/i.test(s || "");
    for (const cells of parsed.slice(1)) {
      const qid = cells[ix.question_id] || cells[ix.dataset], kind = ownershipIds.has(qid) ? "ownership" : rankIds.has(qid) ? "ranks" : ["E383", "E575"].includes(qid) ? "salience" : null;
      if (!kind || cells[ix.dimension] !== "item" || cells[ix.visual] === "Trend") continue;
      const answerSeen = cells[ix.answer];
      if (kind === "salience" && ((qid === "E383" && answerSeen !== "2022") || (qid === "E575" && answerSeen !== "Apr'22"))) continue;
      const date = cells[ix.date], value = numeric(cells[ix.value_pct]);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "") || value == null) continue;
      const key = `${date}|${qid}`, question = cleanLabel(cells[ix.question]), swapped = kind === "ownership" && partyish(cells[ix.key]) && !partyish(answerSeen);
      const wave = byWave.get(key) || { date, kind, questionId: qid, question, dataset: cells[ix.dataset], rows: new Map(), options: new Set() };
      const issue = swapped ? question : cells[ix.key], answer = swapped ? cells[ix.key] : answerSeen;
      if (kind === "ownership" && qid === "E826" && date === "2023-11-27" && issue === "Keeping prices down") continue;
      if (!wave.rows.has(issue)) wave.rows.set(issue, new Map());
      const row = wave.rows.get(issue);
      if (row.has(answer) && row.get(answer) !== value) conflicts.push({ type: "figures", wave: `essential|${key}`, battery: qid, issue, answer, kept: row.get(answer), rejected: value });
      else row.set(answer, value);
      wave.options.add(answer);
      byWave.set(key, wave);
    }
    for (const sw of byWave.values()) {
      const meta = mergePoll(historicalPolls, ["Essential"], sw.date, 0);
      const w = addWave("essential", "Essential", period("Published " + sw.date, "publication", { sort: sw.date }), sw.date, {
        date: null, dateStart: null, sample: null, published: sw.date,
        sourceRefs: [{ id: `${sw.date}-${sw.questionId}`, store: "essential-report.csv", dataset: sw.dataset }],
        links: meta.links,
        notes: ["Essential's CSV date is the publication date. Fieldwork and sample are not supplied by this store."],
      });
      const options = [...sw.options], title = sw.question || sw.dataset;
      if (sw.kind === "salience") {
        const answer = options[0], rows = [...sw.rows].map(([issue, values]) => ({ issue, share: values.get(answer) }));
        addBattery(w, questionBattery(sw.questionId, title, sw.question, rows, {
          measure: sw.questionId === "E383" ? "Printed top three, 2022 response only" : "Printed first choice",
        }));
        continue;
      }
      addBattery(w, matrixBattery(sw.questionId, title, sw.question, options, [...sw.rows].map(([issue, values]) => ({
        issue, shares: options.map((k) => values.get(k) ?? null),
      })), { measure: sw.dataset, kind: sw.kind }));
      if (sw.kind === "ranks") {
        const rankOf = (a) => {
          if (a === "Rank 1" || a === "Most Important" || /^1\s*-/.test(a)) return 1;
          if (a === "Rank 2" || a === "2nd most important" || /^2\s*-/.test(a)) return 2;
          if (a === "Rank 3" || a === "3rd most important" || /^3\s*-/.test(a)) return 3;
          return null;
        };
        const derived = [];
        for (const [issue, values] of sw.rows) {
          const firstThree = options.filter((a) => rankOf(a) != null);
          if ([1, 2, 3].every((rank) => firstThree.some((a) => rankOf(a) === rank)))
            derived.push({ issue, share: Math.round(firstThree.reduce((sum, a) => sum + values.get(a), 0) * 100) / 100 });
        }
        addBattery(w, questionBattery(sw.questionId + "-top3-derived", title + " — top-three total", sw.question, derived, {
          kind: "salience", derived: "Derived deterministically as printed Rank 1 + Rank 2 + Rank 3; all printed ranks remain in the separate raw battery above.",
        }));
      }
    }
  }

  const output = [...waves.values()].filter((w) => w.batteries.length)
    .map((w) => {
      const notes = w.notes.filter(Boolean);
      if (w.sourceResolution) notes.push(`Source resolution: ${w.sourceResolution}.`);
      if (w.adjudications?.length) notes.push("Conflicting reprints were resolved as whole source candidates, never by combining figures cell by cell; provenance and rejected candidates remain recorded.");
      return { ...w, links: w.links.filter((l) => l.href), notes, period: { ...w.period, label: w.period.label || w.period.sort } };
    })
    .sort((a, b) => a.period.sort.localeCompare(b.period.sort) || a.id.localeCompare(b.id));
  const counts = Object.fromEntries([...new Set(output.map((w) => w.family))].sort().map((family) => [family, output.filter((w) => w.family === family).length]));
  return { waves: output, conflicts, counts };
}

export function buildIssueSourceWaves({ root = DEFAULT_ROOT, historicalPolls = [], directionHistory = [], stores = null } = {}) {
  const names = ["freshwater-issues.json", "ipsos-issues-history.json", "ipsos-worries.json", "aes-issues.json", "jws-issues.json",
    "spectre-issues.json", "sec-issues.json", "lowy-issues.json", "anupoll-issues.json", "roymorgan-issues.json", "scanlon-issues.json",
    "vote-compass-issues.json", "trove-issues.json", "issues.json", "essential-report.csv"];
  const loaded = stores || Object.fromEntries(names.flatMap((name) => {
    const file = path.join(root, "data", name);
    if (!fs.existsSync(file)) return [];
    return [[name, name.endsWith(".csv") ? fs.readFileSync(file, "utf8") : JSON.parse(fs.readFileSync(file, "utf8"))]];
  }));
  return adaptIssueSources(loaded, { historicalPolls, directionHistory });
}

export function issueCycleFor(wave, cycles) {
  const past = cycles.filter((c) => !c.current && c.src), sort = wave.period?.sort || "";
  const onDay = (date) => past.find((c) => date > c.eDate && date <= (cycles.find((x) => x.year > c.year && x.eDate)?.eDate || "9999-12-31"))?.year ?? null;
  if (wave.date || /^\d{4}-\d{2}-\d{2}$/.test(sort)) return onDay(wave.date || sort);
  if (/^\d{4}-\d{2}$/.test(sort)) return past.find((c) => sort > c.eDate.slice(0, 7)
    && sort <= (cycles.find((x) => x.year > c.year && x.eDate)?.eDate || "9999-12").slice(0, 7))?.year ?? null;
  if (/^\d{4}$/.test(sort)) return past.find((c) => Number(c.src) >= Number(sort))?.year ?? null;
  return null;
}
