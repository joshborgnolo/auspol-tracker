/* past-terms.mjs: The source rows of past terms, their newspaper coverage, and the vote charts' history. */
import { undPlace, undReadings, undFromReading, undecidedWaves, voteHistoryStamp } from "../past-undecided.mjs";
import fs from "node:fs";
import path from "node:path";
import { applyHistoricalPublicationDates } from "../historical-publication-dates.mjs";
import { earlyGallupTableSource } from "../early-gallup-table-sources.mjs";
import { finishLedger } from "../poll-ledger.mjs";
import { copiesOf, publicCopy, withCopies } from "../poll-articles.mjs";
import { laterVotingSource } from "../later-voting-sources.mjs";
import { laterLeadershipSource } from "../later-leadership-sources.mjs";
import { gapGallupSource } from "../gap-gallup-sources.mjs";
import { clientLabel, NO_CLIENT } from "../poll-client.mjs";
import { sourcesFor } from "../poll-source-links.mjs";
import { outOfNationalScope, pollScope } from "../cycle-scope.mjs";
import { buildIssueSourceWaves, issueCycleFor } from "../newtracker/issue-source-waves.mjs";
import { ROOT, D, JUR, OUT_DIR, ELECTIONS, cyclePolls, cycleAppr, metricOf, mx, dx, ymOf, r1, r2, fillSeries } from "./polls.mjs";
import { HE_WINDOW, rowN, ddays, HEADLINE_K, houseEffectsFor, heV, weightedWithSe, nowcastPts, monthWithSe } from "./averages.mjs";
import { CONF_FILE, CONF_HISTORY_FILE, historicalFreshwaterSplit, AES_ARCHIVE_ROWS } from "./issue-waves.mjs";
import { CONF_LANES } from "./confidence.mjs";
import { MS_MONTH, monthsSince, CYC_META } from "./cycles.mjs";
import { confDeep } from "./economy.mjs";
import { ACC_EXCLUDED, cycleTppImp, CYCLE_DEFS } from "./accuracy.mjs";
import { tppIsOurs } from "../newtracker/flows.mjs";

/* ---- per-cycle source rows, for the Past-cycles download ----------------
   The charts are monthly aggregates; these are the individual readings behind
   them, so the aggregation can actually be checked. Keyed by CYCLE year (the
   election that STARTED the term, i.e. what the legend calls it) – cyclePolls
   is stored under the election that ENDED the term and cycleApproval under the
   one that began it, and exporting those raw keys would silently misalign the
   two halves. The current cycle is omitted: its source rows are individualPolls,
   already in the payload, and the export reads them from there. */
export const cycleSource = {};
/* ---- Trove newspaper coverage per term ----------------------------------
   The archives/trove harvest (refresh-trove-archive products) counted per
   term [election, next election). Goes on the sidecar so a solo term can
   say how thick its newspaper record is; missing files (no local harvest)
   leave no key and the panel shows nothing. */
const troveByTerm = (() => {
  if (JUR) return null;   // federal newspaper record – absent for another jurisdiction
  try {
    const monFile = path.join(ROOT, "data", "trove-mentions-monthly.csv");
    if (!fs.existsSync(monFile)) return null;
    const months = fs.readFileSync(monFile, "utf8").trim().split("\n").slice(1)
      .map((l) => { const [y, m, a] = l.split(",").map(Number); return { k: y * 12 + m, a }; });
    const pollFile = path.join(ROOT, "data", "trove-poll-articles.csv");
    const pollIsos = fs.existsSync(pollFile)
      ? fs.readFileSync(pollFile, "utf8").trim().split("\n").slice(1)
        .map((l) => l.split(",")[1]).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
      : [];
    const out = {};
    for (let i = 0; i + 1 < CYC_META.length; i++) {
      const a = CYC_META[i], b = CYC_META[i + 1]; // rows are year-sorted
      const k1 = +a.eDate.slice(0, 4) * 12 + +a.eDate.slice(5, 7);
      const k2 = +b.eDate.slice(0, 4) * 12 + +b.eDate.slice(5, 7);
      let articles = 0, pollArticles = 0;
      for (const mo of months) if (mo.k >= k1 && mo.k < k2) articles += mo.a;
      for (const iso of pollIsos) if (iso >= a.eDate && iso < b.eDate) pollArticles++;
      if (articles > 0) out[a.year] = { articles, pollArticles };
    }
    return out;
  } catch { return null; }
})();
/* Each row says what its shares are of (2026-11-20). The download used to
   carry five party columns, so a 1958–87 row whose DLP or Democrats rode
   their own lane read as short of 100 – as if undecideds were mixed in –
   when it was a decided-basis poll missing a column. Now each row carries:
     dlp, dem   the era's own minor-party lanes, where printed;
     und        the undecided share left unprinted in the base, on a row
                short of 100 beyond rounding (under 98, validate.mjs §8c's
                tolerance) in a firm×term cyclePollBases declares
                {undecided: true} – Essential and Ipsos 2019–25 and three
                single polls. Where an early Gallup source explicitly prints
                a raw undecided share, p.und on that row takes precedence;
                it is not a residual inferred from every short total.
                A basis can cover a house's whole term but be declared for one
                poll (Resolve's 97), so a row that adds to 98–102 is rounding, never 1–2% undecided. With und the row adds to 100;
     sum        the row's total, when it misses 100 by more than rounding
                with no undecided basis – the source's own shortfall or
                excess, never read as undecided.
   A term's `notes` give the declared reason per house for its flagged rows;
   the pre-1987 era notes are provenance for the implied 2PP, not reasons for
   a total, so an era row's `sum` goes out bare. A row with only the majors
   (no remainder to total) carries nothing, as validate.mjs §8c skips it. */
const CYC_BASES = D.cyclePollBases || {};
/* The historical model's auxiliary store carries the dates and samples that
   cyclePolls mostly leaves out. Join metadata only: voting figures and the
   two-party bases stay with cyclePolls. Exact end-day matches under these
   declared house names are the whole join; similar dates or competing waves
   never fill one another. */
const CYC_HOUSE_ALIASES = {
  Morgan: "Roy Morgan", "Roy Morgan": "Roy Morgan",
  ACNielsen: "Nielsen", Nielsen: "Nielsen", "Newspoll-YouGov": "Newspoll",
  "Freshwater Strategy": "Freshwater", "Resolve Strategic": "Resolve",
  "RedBridge Group": "RedBridge", "RedBridge/Accent": "RedBridge",
};
const cycFirmLabel = (firm) => firm.replace(/ Exit$/, " (exit)");
const CYC_EXIT_NOTE = "Because exit polls measure voters leaving a booth rather than the electorate still deciding, they do not count towards any aggregates.";
const CYC_HISTORY_META = (() => {
  const out = new Map();
  if (JUR) return out;
  try {
    const rows = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "history-polls-2004-2025.json"), "utf8")).polls || [];
    for (const p of rows) {
      const k = p.house + "|" + p.end;
      if (!out.has(k)) out.set(k, p);
      else out.set(k, null);       // an ambiguous join fills nothing
    }
  } catch {}
  return out;
})();
const cycHistoryMeta = (p) => {
  const h = CYC_HISTORY_META.get((CYC_HOUSE_ALIASES[p.firm] || p.firm) + "|" + p.date);
  return h ? {
    ...(p.dateStart == null && h.start ? { dateStart: h.start } : {}),
    ...(p.sample == null && h.n != null ? { sample: h.n } : {}),
    ...(p.sampleEff == null && h.nEff != null ? { sampleEff: h.nEff } : {}),
    ...(p.sampleBase == null && h.base ? { sampleBase: h.base } : {}),
    ...(p.methodUrl == null && h.methodUrl ? { methodUrl: h.methodUrl } : {}),
    ...(p.published == null && h.published ? { published: h.published } : {}),
  } : {};
};
const CYC_FINAL_META = (() => {
  const years = {};
  if (JUR) return years;
  for (const [slot, file] of [["links", "final-poll-links.json"], ["sizes", "final-poll-sizes.json"], ["methods", "final-poll-methods.json"], ["bases", "final-poll-bases.json"]]) {
    try {
      for (const p of JSON.parse(fs.readFileSync(path.join(ROOT, "data", file), "utf8")).polls || []) {
        const byFirm = (years[p.year] ||= {})[p.firm] ||= {};
        byFirm[slot] = p;
      }
    } catch {}
  }
  return years;
})();
const cycFinalMeta = (p, c) => {
  const term = CYC_FINAL_META[c.src] || {}, facts = term[p.firm] || term[CYC_HOUSE_ALIASES[p.firm] || p.firm];
  if (!facts) return {};
  const l = facts.links || {}, m = facts.methods || {}, n = facts.sizes || {}, b = facts.bases || {};
  const ends = [l, m, n, b].map((r) => r.fieldEnd).filter(Boolean);
  if (!ends.length || ends.some((end) => end !== p.date)) return {};
  return {
    ...(!p.dateStart && l.fieldStart ? { dateStart: l.fieldStart } : {}),
    ...(p.sample == null && (n.n ?? l.n) != null ? { sample: n.n ?? l.n } : {}),
    ...(p.sample == null && n.n == null && l.nApprox ? { sampleApprox: true } : {}),
    ...(p.sampleEff == null && m.sampleEff != null ? { sampleEff: m.sampleEff } : {}),
    ...(p.sampleBase == null && b.code ? { sampleBase: b.code } : {}),
    ...(p.firm === "Ipsos" && p.und == null && l.und != null ? { und: l.und } : {}),
    // undecided left out of shares that total 100: the row carries the printed shares and says so
    ...(p.firm === "Ipsos" && !p.undBasis && l.und != null && b.code !== "A" ? {
      undBasis: "decided", raw: { ...Object.fromEntries(CYC_LANES.filter((k) => p[k] != null).map((k) => [k, p[k]])), und: l.und },
      ...(l.note ? { sourceNote: l.note } : {}),
    } : {}),
    ...(l.tppMethod ? { tppMethod: l.tppMethod } : {}),
    ...(l.published && !p.published ? { published: l.published } : {}),
    ...(l.url ? { releaseUrl: l.url } : {}),
    ...(m.methodUrl ? { methodUrl: m.methodUrl } : {}),
    ...(m.mode ? { methodMode: m.mode } : {}),
    ...(m.modeTier ? { methodModeTier: m.modeTier } : {}),
    ...(m.sampling ? { methodSampling: m.sampling } : {}),
    ...(m.samplingTier ? { methodSamplingTier: m.samplingTier } : {}),
    ...(m.weighting ? { methodWeighting: m.weighting } : {}),
    ...(m.weightingTier ? { methodWeightingTier: m.weightingTier } : {}),
    ...(m.sampleEffQuote ? { sampleEffNote: m.sampleEffQuote } : {}),
  };
};
const CYC_SAMPLE_EVIDENCE = JUR ? {} : (() => {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, "data", "cycle-sample-evidence.json"), "utf8")); }
  catch { return {}; }
})();
const cycSampleEvidence = (p, c) => {
  const e = CYC_SAMPLE_EVIDENCE[`${c.src}|${p.firm}|${p.date}`];
  if (!e || e.ambiguous) return {};
  return {
    ...(p.dateStart == null && e.dateStart ? { dateStart: e.dateStart } : {}),
    ...(!p.published && e.published ? { published: e.published } : {}),
    ...(p.sample == null && e.sample != null ? { sample: e.sample } : {}),
    ...(e.sampleApprox ? { sampleApprox: true } : {}),
    ...(p.sampleEff == null && e.sampleEff != null ? { sampleEff: e.sampleEff } : {}),
    ...(e.sampleEffQuote ? { sampleEffNote: e.sampleEffQuote } : {}),
    ...(e.methodUrl ? { methodUrl: e.methodUrl } : {}),
  };
};

/* A historical row's release/archive source is not a method statement. Attach
   only evidence already on file, and only for the matching wave and house. */
const CYC_REPORT_LINKS = (() => {
  const out = new Map();
  const add = (cycle, firm, date, url, label, publisher) => {
    if (!/^https:\/\//.test(url || "") || !firm || !date) return;
    const key = `${cycle}|${firm}|${date}`;
    if (!out.has(key)) out.set(key, []);
    if (!out.get(key).some((x) => x.url === url)) out.get(key).push({ url, label: label || "Source report", ...(publisher ? { publisher } : {}) });
  };
  const sourceCycles = new Map(), namedCycles = new Map();
  for (const c of CYC_META) {
    namedCycles.set(String(c.src), c.src);
    for (const p of D.cyclePolls[c.src] || []) if (!sourceCycles.has(p.sourceId)) sourceCycles.set(p.sourceId, c.src);
  }
  const cycleForSourceId = (sourceId, cycle) => sourceCycles.get(sourceId) ?? namedCycles.get(String(cycle));
  if (!JUR) {
    for (const w of (JSON.parse(fs.readFileSync(path.join(ROOT, "data", "historical-poll-waves.json"), "utf8")).waves || [])) {
      const s = w.poll?.sourceId || w.sourceId || "";
      add(cycleForSourceId(s), w.poll?.firm, w.poll?.date, w.poll?.url, "Historical report");
    }
    const src = path.join(ROOT, ".build", "historical-poll-src", "research");
    try {
      for (const file of fs.readdirSync(src)) {
        if (!file.endsWith(".json")) continue;
        for (const p of JSON.parse(fs.readFileSync(path.join(src, file), "utf8")).candidates || []) {
          const retainer = p.source?.receipt && JSON.parse(fs.readFileSync(path.join(ROOT, p.source.receipt), "utf8"));
          const sourceId = `historical:${p.cycle}:${p.date}:${p.firm === "Spectrum Research" ? "Spectrum" : p.firm}`;
          const pdf = p.source?.pdf || retainer?.pdf;
          if (!p.source?.privateDocument) add(cycleForSourceId(sourceId, p.cycle), p.firm, p.date, pdf ? publicCopy(pdf) : p.source?.url, p.source?.pdfLabel || p.source?.title || "Self-hosted article PDF", p.source?.publisher);
          const recordUrl = p.source?.sourceUrl || p.source?.newsBankUrl || retainer?.newsBankUrl || retainer?.documentUrl;
          const recordLabel = p.source?.provider === "trove" ? "Trove article" : p.source?.provider === "newspapers.com" ? "Newspapers.com page" : "NewsBank record";
          if (recordUrl) add(cycleForSourceId(sourceId, p.cycle), p.firm, p.date, recordUrl, recordLabel, p.source?.publisher);
          const proquest = p.source?.proquestUrl || retainer?.proquestUrl;
          if (proquest) add(cycleForSourceId(sourceId, p.cycle), p.firm, p.date, proquest, "ProQuest record", p.source?.publisher);
        }
      }
    } catch {}
    // This is the same public Newspoll table mirrored by the historical
    // primary-vote CSV. A row is eligible only if its exact wave is in that CSV.
    try {
      const dates = new Set(fs.readFileSync(path.join(ROOT, "data", "newspoll-primary-vote.csv"), "utf8").split(/\r?\n/).map((r) => r.split(",")[0]).filter((d) => /^\d{4}-\d\d-\d\d$/.test(d)));
      for (const c of CYC_META) for (const p of D.cyclePolls[c.src] || []) {
        if (p.firm === "Newspoll" || p.firm === "Newspoll-YouGov") {
          if (dates.has(p.date)) add(c.src, p.firm, p.date, "https://e.infogram.com/federal_newspoll_archive?src=embed", "Federal Newspoll Archive — Primary vote", "The Australian");
        }
        if (p.firm === "Quadrant" && p.date === "1998-10-01") {
          add(c.src, p.firm, p.date, "https://auspoltracker.com/poll-articles/Quadrant_CourierMail_1998-10-01_page-1.pdf", "The Courier-Mail, 1 October 1998 — Quadrant Research poll", "The Courier-Mail");
        }
        if (p.firm === "Morgan" && p.date === "1998-10-01") {
          add(c.src, p.firm, p.date, "https://infoweb-newsbank-com.ezproxy.sl.nsw.gov.au/explore/document?p=AWGLNB&docref=news%2F0FC9A898C6EFE45C", "The Australian, 5 October 1998 — Pollsters close to the mark", "The Australian");
        }
      }
    } catch {}
    try {
      for (const r of JSON.parse(fs.readFileSync(path.join(ROOT, "data", "newspoll-newsbank-receipts.json"), "utf8")).waves || []) {
        add(r.cycle, r.firm, r.fieldworkEnd, publicCopy(r.pdf), r.pdfLabel, r.publisher);
        add(r.cycle, r.firm, r.fieldworkEnd, r.newsBankUrl, r.newsBankLabel, "NewsBank");
      }
    } catch {}
    // The Sun-Herald's Gallup reports, 1958-73: each poll's own report, on Google News Archive's scan of the page
    const SH = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "sun-herald-gallup.json"), "utf8"));
    for (const w of [...SH.polls, ...SH.links]) for (const d of w.reports) {
      const r = SH.reports[d];
      for (const x of [r, ...(r.also || [])]) add(w.cycle, w.firm || "Morgan", w.date, x.url, `${x.label} (scan)`, "The Sun-Herald");
    }
  }
  return out;
})();
const cycReportLinks = (p, c) => {
  const links = CYC_REPORT_LINKS.get(`${c.src}|${p.firm}|${p.date}`);
  return links ? { sources: links } : {};
};

/* Publication/client is part of the historical record, not of today's house.
   The exact-wave file wins over the period file. Both keep their own source
   evidence, and an explicit no-client statement is not an unknown to guess at. */
const CYC_CLIENT_FACTS = (() => {
  const out = new Map();
  if (JUR) return out;
  const read = (file, field, value) => {
    try { return JSON.parse(fs.readFileSync(path.join(ROOT, "data", file), "utf8")); }
    catch { return value; }
  };
  const periods = read("poll-eras.json", { rules: [] }).rules || [];
  const facts = read("poll-wave-facts.json", { waves: [] }).waves || [];
  const methodLinks = new Map();
  for (const r of facts) if (r.field === "method_url") {
    if (!methodLinks.has(`${r.house}|${r.end}`)) methodLinks.set(`${r.house}|${r.end}`, r.value);
  }
  const waveKey = (r) => `${CYC_HOUSE_ALIASES[r.house] || r.house}|${r.end}`;
  for (const r of facts.filter((r) => r.field === "client")) {
    const k = waveKey(r), url = methodLinks.get(`${r.house}|${r.end}`) || methodLinks.get(k);
    if (out.has(k) && out.get(k).client !== r.value) {
      // An unresolved same-wave disagreement supplies no client at all.
      out.set(k, null);
    } else {
      out.set(k, { client: r.value, ...(url ? { url } : {}) });
    }
  }
  // the outlet that published one poll, where that is not known to be its client
  const outlets = new Map(facts.filter((r) => r.field === "publisher").map((r) => [waveKey(r), { value: r.value, url: methodLinks.get(`${r.house}|${r.end}`) }]));
  const fields = new Map(), ambiguous = new Map();
  for (const r of facts) {
    const key = waveKey(r), bucket = fields.get(key) || {};
    if (Object.hasOwn(bucket, r.field) && JSON.stringify(bucket[r.field]) !== JSON.stringify(r.value)) {
      if (!ambiguous.has(key)) ambiguous.set(key, new Set());
      ambiguous.get(key).add(r.field);
    } else bucket[r.field] = r.value;
    fields.set(key, bucket);
  }
  return { exact: out, outlets, periods: periods.filter((r) => r.field === "client"), fields, ambiguous, allPeriods: periods };
})();
/* In the 60 days before the election that CLOSED the poll's term (c.src). c.eDate is the one that opened it: measured
   to that, no poll was ever clear of a campaign, and Roy Morgan's went without The Bulletin or Time until
   30 December 2026. */
const inCampaign = (p, c) => ddays(Date.parse(ELECTIONS["e" + c.src]?.date), Date.parse(p.date)) <= 60;
const cycWaveFacts = (p, c) => {
  const key = `${CYC_HOUSE_ALIASES[p.firm] || p.firm}|${p.date}`,
    values = CYC_CLIENT_FACTS.fields?.get?.(key) || {}, ambiguous = CYC_CLIENT_FACTS.ambiguous?.get?.(key) || new Set();
  const field = (name) => {
    if (!ambiguous.has(name) && Object.hasOwn(values, name)) return { value: values[name], tier: "stated" };
    const rule = (CYC_CLIENT_FACTS.allPeriods || []).find((r) => r.field === name && r.houses?.includes(p.firm)
      && p.date >= r.from && p.date <= r.to && (!r.outsideCampaigns || !inCampaign(p, c)));
    return rule ? { value: rule.value, tier: "era" } : null;
  };
  const out = {};
  for (const [name, target] of [["start", "dateStart"], ["published", "published"], ["sample", "sample"], ["base", "sampleBase"], ["method_url", "methodUrl"], ["mode", "methodMode"], ["sampling", "methodSampling"], ["weighting", "methodWeighting"]]) {
    const r = field(name);
    if (r?.value != null) {
      out[target] = r.value;
      if (name.startsWith("method_") && r.tier === "era") out.methodTier = r.tier;
      if ((name === "mode" || name === "sampling" || name === "weighting") && r.tier === "era") out[name + "Tier"] = r.tier;
    }
  }
  return out;
};
/* the page that says who a poll was for. It is evidence on the client, not a report of the poll, so it carries a role:
   until 25 December 2026 it was labelled with the client's name, and "The Guardian" opened Mediaweek. One rule may
   cite two pages, "https://… ; https://…" or "https://… and https://…". A fact filed for one wave cites that wave's own report, so it drops the role. */
const clientEvidence = (urls, client) => urls.split(/\s*;\s*|\s+and\s+(?=https?:)/).map((url) => ({ url, role: "client",
  label: client === "—" ? "Commission/publication statement" : client, publisher: client === "—" ? null : client }));
const cycleClient = (p, c) => {
  const wave = `${CYC_HOUSE_ALIASES[p.firm] || p.firm}|${p.date}`, ran = CYC_CLIENT_FACTS.outlets?.get?.(wave);
  const outlet = p.publisher || ran?.value, named = outlet ? { outlet } : {};
  if (p.client) return { client: clientLabel(p.client), ...named };
  const fact = CYC_CLIENT_FACTS.exact?.get?.(wave);
  if (fact) {
    return {
      client: clientLabel(fact.client), ...named,
      ...(fact.url ? { sources: clientEvidence(fact.url, fact.client).map(({ role, ...s }) => s) } : {}),
    };
  }
  /* A poll whose own report names an outlet and no client: the period's usual client is not assumed for it. Roy Morgan's last
     poll of 1990 went out on Nine, in The Bulletin's years. */
  if (outlet) return named;
  if (fact === undefined) {
    const r = (CYC_CLIENT_FACTS.periods || []).find((r) => r.houses?.includes(p.firm)
      && p.date >= r.from && p.date <= r.to && (!r.outsideCampaigns || !inCampaign(p, c)));
    if (r) {
      return {
        // a poll with no client can have an outlet: Essential's ran in Crikey, then The Guardian
        client: clientLabel(r.value), ...(r.publisher ? { outlet: r.publisher } : {}), ...(r.value === NO_CLIENT ? { noClient: true } : {}),
        ...(r.source?.startsWith("https://") ? { sources: clientEvidence(r.source, r.value) } : {}),
      };
    }
  }
  return {};
};
const withCycleYard = (polls) => {
  for (const [valueKey, ydKey] of [["tpp_alp", "lnp"], ["imp_alp", "imp"]]) {
    const rows = polls.filter((p) => p.firm !== "Election" && !/exit/i.test(p.firm || "") && !outOfNationalScope(p) && p[valueKey] != null)
      .map((p) => ({ mid: Date.parse(p.date), x: p[valueKey], n: p.sample || p.sampleEff || 1200, firm: p.firm }));
    const he = houseEffectsFor(rows);
    for (const p of polls) {
      if (p.firm === "Election" || /exit/i.test(p.firm || "") || outOfNationalScope(p) || p[valueKey] == null) continue;
      let sw = 0, swx = 0, neighbours = 0;
      const mid = Date.parse(p.date);
      for (const q of rows) {
        if (q.firm === p.firm || Math.abs(ddays(q.mid, mid)) > HE_WINDOW) continue;
        sw += q.n; swx += q.n * q.x; neighbours++;
      }
      const yv = neighbours >= 3 ? r1(swx / sw) : null;
      const hv = heV(he, p.firm, mid);
      const yd = (p.yd ||= {})[ydKey] = (p.yd[ydKey] || {});
      if (yv != null) yd.v = yv;
      if (hv) yd.he = hv;
      if (!Object.keys(yd).length) delete p.yd[ydKey];
    }
  }
  return polls;
};
const CYC_LANES = ["alp", "lnp", "grn", "onp", "oth", "dem", "dlp"];
const UND_IN_FIRMS = new Set(["Essential", "Ipsos", "Dynata"]);
const cycResolveForcedChoice = (firm) => /^Resolve(?: Strategic)?(?: \(pooled\))?$/.test(firm || "");
const cycRowBase = (p, c) => {
  if (p.firm === "Election" || p.alp == null || p.lnp == null || cycResolveForcedChoice(p.firm)) return {};
  if (p.und != null) return { und: p.und };
  if (p.tppEra == null && p.oth == null && (p.grn == null || p.onp == null)) return {};
  const sum = CYC_LANES.reduce((s, k) => s + (p[k] ?? 0), 0);
  const b = CYC_BASES[c.src + "|" + p.firm];
  if (Math.abs(sum - 100) <= 2) return {};            // rounding, as §8c reads it
  /* Essential's 2PP+ era (mid-2020 on), Ipsos and Dynata: the undecided stay in the
     base, so the poll detail reads them as included, the way the current term's rows do */
  return b && b.undecided && sum < 100 ? { und: r1(100 - sum), ...(UND_IN_FIRMS.has(p.firm) ? { undIn: true } : {}) } : { sum: r1(sum) };
};
/* Where a past row's undecided voters are, the readings joined to the rows
   and the share a row kept in its figures: .build/past-undecided.mjs, one
   copy for this file and build-vote-history.mjs (2026-12-21). */
const cycUndPlace = undPlace, cycUndFromReading = undFromReading;
const cycUndReadings = (source) => undReadings(Object.values(source).flatMap((t) => t.polls || []), undecidedWaves(ROOT));

/* The historical facets keep each source's own reading, including its labels,
   sample information when it has some, and blanks when it has none. */
const cycFacetRange = (c) => ({
  from: c.eDate,
  to: CYC_META.filter((x) => x.year > c.year && x.eDate).sort((a, b) => a.year - b.year)[0]?.eDate,
});
const cycBetween = (date, range) => date && (!range.from || date > range.from) && (!range.to || date <= range.to);
const CYC_DIRECTION_HISTORY = JUR ? [] : (() => {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, "data", "direction-history.json"), "utf8")).waves || []; }
  catch { return []; }
})();
const ISSUE_SOURCE_HISTORY = JUR ? { waves: [], conflicts: [], counts: {} } : buildIssueSourceWaves({
  root: ROOT,
  historicalPolls: Object.values(cyclePolls).flat(),
  directionHistory: CYC_DIRECTION_HISTORY,
});
console.log("historical issue waves:", ISSUE_SOURCE_HISTORY.waves.length,
  "across", Object.keys(ISSUE_SOURCE_HISTORY.counts).length, "source families;",
  ISSUE_SOURCE_HISTORY.conflicts.length, "recorded reprint adjudications");
const CYC_DEM_HISTORY = JUR ? {} : (() => {
  try { return JSON.parse(fs.readFileSync(path.join(OUT_DIR, "group-history.json"), "utf8")).terms || {}; }
  catch { return {}; }
})();
const CONF_SERIES_META = JUR ? {} : Object.fromEntries(CONF_LANES.map(([id, pollster, product, neutral]) => [
  id, { pollster, product, neutral,
    source: CONF_HISTORY_FILE?.[id === "nabBusiness" ? "nabConfidence" : id]?.source || null },
]));
/* A monthly confidence point has a source release only when the live release
   both belongs to the same stated survey month and has that exact reading.
   The ANZ consumer monthly series is an average of its weekly releases, so
   no weekly article can supply its n or its fieldwork dates. Other months get
   the series table only; unknown n and exact fieldwork dates stay blank. */
function confidenceEvidence(id, ym, v) {
  const meta = CONF_SERIES_META[id];
  const out = { firm: meta?.pollster, lab: meta?.product,
    ...(meta?.neutral != null ? { neutral: meta.neutral } : {}),
    ...(meta?.source ? { sources: [{ url: meta.source, label: meta.product, role: "series" }] } : {}) };
  if (id === "consumer" || !CONF_FILE?.[id]) return out;
  const matches = CONF_FILE[id].rows.filter((r) => {
    const period = r.fwm || (id === "nabBusiness" ? r.ym : r.date);
    return period && (period.slice(0, 7) === ym) && r.v === v;
  });
  if (matches.length !== 1) return out;
  const r = matches[0];
  return { ...out,
    ...(r.url ? { url: r.url } : {}), published: r.date,
    ...(r.fwStart ? { dateStart: r.fwStart } : {}),
    ...(r.fwEnd ? { dateEnd: r.fwEnd } : {}),
    n: r.n ?? null, ...(id === "nabBusiness" && r.n != null ? { sampleApprox: true } : {}),
    sourceNote: "Published sample and fieldwork details, where stated by this month’s source release.",
  };
}
const cycFacetData = (c) => {
  const range = cycFacetRange(c), ymIn = (ym) => (range.from || "").slice(0, 7) <= ym && ym <= (range.to || "9999-12").slice(0, 7);
  return {
    direction: CYC_DIRECTION_HISTORY.filter((p) => cycBetween(p.end, range)).map((p) => ({
      end: p.end, start: p.start || null, published: p.published || null, firm: p.pollster,
      right: p.right ?? null, wrong: p.wrong ?? null, unsure: p.unsure ?? null,
      n: p.sample ?? null, sampleEff: p.sampleEff ?? null, question: p.question || null, note: p.source || null,
      url: p.url || null, sampleUrl: p.sampleUrl || null, methodUrl: p.methodUrl || null,
      methodMode: typeof p.method === "string" ? p.method : p.method?.mode || null,
      methodSampling: typeof p.sampling === "string" ? p.sampling : null,
      methodWeighting: typeof p.weighting === "string" ? p.weighting : null,
    })),
    confidence: Object.entries(confDeep).flatMap(([id, points]) => points.map((p, i) => ({
      ym: p.ym, ...confidenceEvidence(id, p.ym, p.v),
      measure: id.toLowerCase().includes("business") ? "business" : "consumer",
      panel: id, family: p.family || null, v: p.v ?? null, chg: i ? r1(p.v - points[i - 1].v) : null,
    })).filter((p) => ymIn(p.ym))),
    demographics: CYC_DEM_HISTORY[c.year] || Object.values(CYC_DEM_HISTORY).find((t) => t.year === c.year) || null,
  };
};

/* MRP seat estimates of past terms (data/past-seat-estimates.json), keyed like cyclePolls. A `match` entry adds its
   seats to the cyclePolls row of the same firm and date; any other is a seat model with no stored vote figures,
   appended (after every cyclePolls row, so the finals' indices hold) for the Seats view alone. */
const PAST_SEATS = JUR ? {} : JSON.parse(fs.readFileSync(path.join(ROOT, "data", "past-seat-estimates.json"), "utf8"));
const SEATS_ONLY_NOTE = "A seat model whose national vote figures aren’t stored here, so it counts in no average; it appears in the Seats view only.";
const seatsOut = ({ source, ...seats }) => seats;
/* the client the house rules give a poll of that firm and day (cycleClient), unless the entry names one */
const seatClient = (s, c) => {
  const f = cycleClient({ firm: s.firm, date: s.date }, c);
  if (s.client) return { client: s.client, ...(s.outlet ? { outlet: s.outlet } : {}) };
  return { client: clientLabel(f.client) || f.client || null, ...(f.outlet ? { outlet: f.outlet } : {}), ...(f.noClient ? { noClient: true } : {}) };
};
const withPastSeats = (polls, c, mo) => {
  for (const s of PAST_SEATS[c.src] || []) {
    const firm = cycFirmLabel(s.firm), link = s.seats.source ? [{ label: "Seat estimates", url: s.seats.source }] : [];
    if (s.match) {
      const row = polls.find((r) => r.firm === firm && r.date === s.date);
      if (!row) throw new Error(`past-seat-estimates.json: no ${c.src} row for ${s.firm} ${s.date}`);
      row.seats = seatsOut(s.seats);
      if (link.length) row.sources = [...(row.sources || []), ...link];
      continue;
    }
    polls.push({
      date: s.date, ...(s.dateApprox ? { dateApprox: s.dateApprox } : {}), firm, m: mo(s.date),
      noAgg: true, noAggWhy: SEATS_ONLY_NOTE, ...seatClient(s, c),
      ...(s.sources?.length || link.length ? { sources: [...(s.sources || []), ...link] } : {}),
      ...(s.dateStart ? { dateStart: s.dateStart } : {}), ...(s.sample != null ? { sample: s.sample } : {}),
      ...(s.published ? { published: s.published } : {}),
      ...cycSampleEvidence(s, c),
      alp: null, lnp: null, grn: null, onp: null, oth: null,
      ...(s.sourceNote ? { sourceNote: s.sourceNote } : {}),
      ...(s.url ? { url: s.url } : {}), ...(s.releaseUrl ? { releaseUrl: s.releaseUrl } : {}),
      tpp_alp: null, tpp_lnp: null, seats: seatsOut(s.seats), seatsOnly: true,
    });
  }
  return polls;
};
for (const c of CYC_META) {
  if (c.current) continue;
  const mo = (d) => Math.round(monthsSince(d, c.eDate) * 10) / 10;
  const notes = {};
  const polls = (cyclePolls[c.src] || []).map((p) => {
    const finalMeta = cycFinalMeta(p, c), rawBase = cycRowBase(p, c);
    const base = finalMeta.und != null && rawBase.und == null ? { ...rawBase, und: finalMeta.und } : rawBase;
    const b = CYC_BASES[c.src + "|" + p.firm];
    const firm = cycFirmLabel(p.firm);
    const forcedResolve = cycResolveForcedChoice(p.firm);
    if (b && p.tppEra == null && (base.und != null || base.sum != null)) notes[firm] = typeof b === "string" ? b : b.note;
    const clientFields = cycleClient(p, c), earlyGallup = earlyGallupTableSource(c.src, p.firm, p.date) || gapGallupSource(c.src, p.firm, p.date) || laterVotingSource(c.src, p.firm, p.date);
    // a saved article we publish is filed on the poll itself (imports/publish-nielsen-scans.mjs)
    const ours = (p.sources || []).filter((s) => (s.label === "Self-hosted article PDF" && !/\/trove-demographics-/.test(s.url)) || copiesOf(s.url).length);
    // new Map keeps the LAST entry for a URL, so the exact per-wave report wins over generic and older evidence.
    const sources = [...new Map([...(clientFields.sources || []), ...(earlyGallup?.sources || []), ...(cycReportLinks(p, c).sources || []), ...ours].map((s) => [s.url, s])).values()];
    const row = {
      date: p.date, ...(earlyGallup?.dateApprox || p.dateApprox ? { dateApprox: earlyGallup?.dateApprox || p.dateApprox } : {}), firm, m: mo(p.date),
      ...(/exit/i.test(p.firm || "") ? { noAgg: true, noAggWhy: CYC_EXIT_NOTE } : {}),
      client: clientLabel(p.client) || clientFields.client || null, ...(clientFields.outlet ? { outlet: clientFields.outlet } : {}), ...(clientFields.noClient ? { noClient: true } : {}),
      ...(sources.length ? { sources } : {}),
      ...(p.dateStart ? { dateStart: p.dateStart } : earlyGallup?.dateStart ? { dateStart: earlyGallup.dateStart } : {}),
      ...(p.dateEnd ? { dateEnd: p.dateEnd } : earlyGallup?.dateEnd ? { dateEnd: earlyGallup.dateEnd } : {}),
      ...(p.fieldDays ? { fieldDays: p.fieldDays } : earlyGallup?.fieldDays ? { fieldDays: earlyGallup.fieldDays } : {}),
      ...(p.sample != null ? { sample: p.sample } : earlyGallup?.sample != null ? { sample: earlyGallup.sample } : {}),
      ...(p.sampleApprox || (p.sample == null && earlyGallup?.sampleApprox) ? { sampleApprox: true } : {}),
      ...(p.sampleEff != null ? { sampleEff: p.sampleEff } : {}),
      ...(p.sampleUnreported ? { sampleUnreported: true } : {}),
      ...(p.sampleBase ? { sampleBase: p.sampleBase } : {}), ...(p.published ? { published: p.published } : earlyGallup?.published ? { published: earlyGallup.published } : {}),
      ...cycHistoryMeta(p), ...cycWaveFacts(p, c), ...finalMeta, ...cycSampleEvidence(p, c),
      ...(forcedResolve ? { sampleBase: "F" } : {}),
      alp: p.alp ?? null, lnp: p.lnp ?? null, grn: p.grn ?? null,
      onp: p.onp ?? null, oth: p.oth ?? null,
      ...(p.cycleScope ? { cycleScope: p.cycleScope, ...(p.seatCount ? { seatCount: p.seatCount } : {}), scope: pollScope(p).short, noAgg: true, noAggWhy: pollScope(p).why } : {}),
      ...(p.othSubthreshold ? { othSubthreshold: p.othSubthreshold } : {}),
      ...(p.dlp != null ? { dlp: p.dlp } : {}), ...(p.dem != null ? { dem: p.dem } : {}),
      ...(p.sum != null ? { sum: p.sum } : {}), ...base,
      ...(p.undBasis ? { undBasis: p.undBasis } : {}),
      ...(() => {
        if (forcedResolve) return { undShown: { v: 0, label: "not allowed" } };
        const place = cycUndPlace({ ...p, ...finalMeta }, base);
        return place ? { undShown: { v: base.und, label: place } } : {};
      })(),
      ...(p.sourceNote || earlyGallup?.sourceNote ? { sourceNote: [p.sourceNote, earlyGallup?.sourceNote].filter(Boolean).join(" ") } : {}),
      ...(p.raw ? { raw: p.raw } : {}),
      ...(p.url ? { url: p.url } : {}), ...(p.releaseUrl ? { releaseUrl: p.releaseUrl } : {}),
      /* only what the pollster published: a figure we worked out (nearly every one before July 1987) is imp_alp alone */
      tpp_alp: tppIsOurs(p) ? null : p.tpp_alp ?? null, tpp_lnp: tppIsOurs(p) ? null : p.tpp_lnp ?? null,
      // a pair the house printed with its undecided removed, beside one printed with them kept in
      ...(p.tpp_rebased ? { tppRb: p.tpp_rebased } : {}),
      ...(p.tpp_alp_flow != null ? { tpp_alp_flow: p.tpp_alp_flow, tpp_lnp_flow: p.tpp_lnp_flow, tpp_alt_basis: p.tpp_alt_basis } : {}),
      // the figure the term's line is built from (cycleTppImp): each wave's
      // primaries at the opening election's flows; the house's own published
      // pair rides beside it for the download. A poll of part of the country has no
      // national implied 2PP either (its source row is still retained below).
      ...(() => {
        if (p.firm === "Election" || outOfNationalScope(p)) return {};
        const alp = cycleTppImp(p, { ...c, gov: "alp" });
        return alp == null ? {} : { imp_alp: r1(alp) };        // Coalition side is 100 − this
      })(),
    };
    return row;
  });
  cycleSource[c.year] = {
    ...cycFacetData(c),
    ...(troveByTerm && troveByTerm[c.year] ? { trove: troveByTerm[c.year] } : {}),
    polls: withCycleYard(withPastSeats(polls, c, mo)),
    ...(Object.keys(notes).length ? { notes } : {}),
    issues: (() => {
      const rows = [];
      for (const w of ISSUE_SOURCE_HISTORY.waves.filter((wave) => issueCycleFor(wave, CYC_META) === c.year)) {
        if (w.family !== "aes") { rows.push(w); continue; }
        /* Each AES native wave joins the cycle of the election it studies, and is
           filed nowhere else (issue-waves.mjs), so All holds each study once. */
        const aes = AES_ARCHIVE_ROWS.get(w.period.year);
        if (aes) rows.push({ ...w, ...aes });
      }
      const aes1987 = AES_ARCHIVE_ROWS.get(1987);
      if (aes1987 && issueCycleFor(aes1987, CYC_META) === c.year) rows.push(aes1987);
      return rows;
    })(),
    approval: (cycleAppr[c.appr] || []).map((r) => {
      const pmSplit = historicalFreshwaterSplit(r, "pm"), oppSplit = historicalFreshwaterSplit(r, "opp");
      const later = ["APOP Gallup", "Morgan Gallup"].includes(r.firm) && r.date >= "1942-01-01" && r.date <= "1985-12-31"
        ? laterLeadershipSource(c.appr, r.firm, r.date, r.pmNet, r.oppNet) : null;
      const sources = later ? [...new Map([...(r.sources || []), ...later.sources].map((s) => [s.url, s])).values()] : r.sources;
      return {
        date: r.date, firm: r.firm, m: mo(r.date),
        pmNet: r.pmNet ?? null, oppNet: r.oppNet ?? null,
        ...(pmSplit ? { pmSplit } : {}), ...(oppSplit ? { oppSplit } : {}),
        metric: r.metric || metricOf(r.firm, "alb"),
        /* who it was for, by the same rules as a vote. The page uses this only where no vote poll of the same days says */
        ...(({ client, outlet, noClient }) => ({ ...(client ? { client } : {}), ...(outlet ? { outlet } : {}), ...(noClient ? { noClient } : {}) }))(cycleClient({ ...r, firm: /Gallup$/.test(r.firm) ? "Morgan" : r.firm }, c)),
        ...(r.published || later?.published ? { published: r.published || later.published } : {}),
        ...(sources?.length ? { sources } : {}),
        ...(r.sourceNote || later?.sourceNote ? { sourceNote: [r.sourceNote, later?.sourceNote].filter(Boolean).join(" ") } : {}),
        ...(r.url ? { url: r.url } : {}),
        ...(r.cycleScope ? { cycleScope: r.cycleScope, scope: pollScope(r).short, noAgg: true, noAggWhy: pollScope(r).why } : {}),
        // preferred PM travels with the wave that asked it. Nothing charts it
        // for a past cycle yet; it rides out to the download so that when the
        // history is thick enough to plot, the data is already here.
        pmPpm: r.pmPpm ?? null, oppPpm: r.oppPpm ?? null,
        ...(r.dateApprox ? { dateApprox: r.dateApprox } : {}),
      };
    }),
  };
}
if (!JUR) {
  const enriched = applyHistoricalPublicationDates(cycleSource);
  Object.assign(cycleSource, enriched.source);
  // pages found since for polls that had none (data/poll-source-links.json)
  for (const [term, { polls = [], approval = [], issues = [], demographics }] of Object.entries(cycleSource)) {
    for (const [kind, rows] of [["vote", polls], ["leader", approval]])
      for (const r of rows) { const more = sourcesFor(term, kind, r.firm, r.date); if (more.length) r.sources = [...(r.sources || []), ...more]; }
    issues.forEach((w, i) => {
      const more = sourcesFor(term, "issues", w.firm, w.released || w.date || w.period?.sort);
      if (more.length) issues[i] = { ...w, links: [...(w.links || []), ...more.map(({ url }) => ({ k: "release", href: url }))] };
    });
    // a group table's poll keeps its page on every dot
    for (const sets of Object.values(demographics?.sets || {})) for (const { dots = [] } of Object.values(sets)) for (const dot of dots) {
      const [page] = sourcesFor(term, "dem", dot[2], dot[0]);
      if (page && dot[15] && !dot[15].source) dot[15].source = page.url;
    }
    // our copy of each saved article, after the address it stands for (poll-articles/README.md)
    const direction = cycleSource[term].direction || [];
    for (const r of [...polls, ...approval, ...direction]) {
      const cited = [...[r.url, r.releaseUrl].filter((u) => u && copiesOf(u).length && !(r.sources || []).some((x) => x.url === u)).map((url) => ({ url, label: "Source report" })),
        ...(r.methodUrl && copiesOf(r.methodUrl).length && !(r.sources || []).some((x) => x.url === r.methodUrl) ? [{ url: r.methodUrl, label: "Methodology" }] : []), ...(r.sources || [])];
      const all = withCopies(cited);
      if (all.length > cited.length) r.sources = all;
    }
    issues.forEach((w, i) => {
      const links = w.links || [], more = links.flatMap((l) => (l.href ? copiesOf(l.href).map((c) => ({ ...c, k: l.k || "release" })) : [])).filter((c) => !links.some((l) => l.href === c.url));
      if (more.length) issues[i] = { ...w, links: [...links, ...more.map(({ url, k }) => ({ k, href: url }))] };
    });
    for (const sets of Object.values(demographics?.sets || {})) for (const { dots = [] } of Object.values(sets)) for (const dot of dots) {
      const info = dot[15], cited = info?.sources?.length ? info.sources : info?.source && /^https:/.test(info.source) ? [{ label: "Source report", url: info.source }] : [];
      const all = withCopies(cited);
      if (all.length > cited.length) info.sources = all;
    }
  }
  finishLedger(cycleSource);
  let shown = 0;
  for (const [r, w] of cycUndReadings(cycleSource)) {
    if (r.undShown) continue;
    const u = cycUndFromReading(r, w);
    if (u) { r.undShown = u; shown++; }
  }
  console.log("past polls: printed undecided shares shown on", shown, "more rows");
}

/* ---- 8v. the vote charts' history: past terms drawn through the counts ----
   (user ask 2026-11-21: extend the primary vote chart back in time as the
   National direction and Economic sentiment charts are, without drawing
   the polls' known misses as if they were the vote.) The evidence behind
   every choice here is .build/analysis/poll-error-timing/README.md, run on
   the 21 elections since 1972 with this estimator:
     - a miss does not carry into the next term: the first polls after an
       election sit back on the count, plus the winner's honeymoon;
     - consecutive elections' misses are unrelated (r about 0);
     - a miss does not scale with how much a party really moved, so the
       correction is a drift over time, never a rescaling of the moves;
     - about 0.4 of a term's polling-day miss is already in its first
       polls (0.17–0.56 across windows and eras, wide intervals); when the
       rest arrived the record cannot say, so it is spread evenly - the
       expected correction at each date if it arrived at an unknown moment.
   So each completed term's monthly line - the site's own construction,
   readings less the term's house leans (houseEffectsFor, as debiasTerm),
   calendar months as the sitting term's are, sqrt(m) repeat deflation -
   is corrected by
       e × (VH_W0 + (1 − VH_W0) × f)
   where e is the production estimate on polling day (21-day window,
   recency weights, the term's leans) less the count, and f the share of
   the term elapsed. The line opens on one count and closes exactly on the
   next. Its band adds to the month's sampling interval the doubt about
   the bias left once the count is known: a bias b(t) that starts the term
   with variance VH_W0·V and drifts to V by polling day (V, the lane's mean
   squared miss over the record) has, given e, variance V·g(1 − g) with
   g = VH_W0 + (1 − VH_W0)·f - at mid-term (g = 0.7) about ±1.6 points for
   Labor and ±1.7 for the Coalition, shutting to nothing on the count. A term with no dated
   poll in its final three weeks (1954–63, the sparse Gallup years) has no
   polling-day estimate to measure: its line is the polls alone, its band
   the unmeasured bias's own, V·g.
   Lanes: Labor, the Coalition, and the Greens or One Nation in a term
   whose closing count lists the party and whose polls list it in at
   least two of every five (the Greens' 1993–96 polls: 104 of 209); everyone else is "others", in the polls and the counts
   alike, so a term's Others always means what its closing count means
   (One Nation sits inside it 2001–16, the Greens before 1993). A row
   whose base keeps undecided voters (cycUndPlace's "included") is put on a decided
   basis first, as poolPrim does the sitting term's. The 2PP is Labor's
   implied share at the opening election's flows (cycleTppImp, Past
   cycles' measure), scored on the counted 2PP. The sitting term is left
   exactly as it is: no count has measured it yet. */
const VH_W0 = 0.4;
export const voteHistory = JUR ? null : (() => {
  const SEP = ["alp", "lnp", "grn", "onp"];
  const MS_DAY = 86400000;
  const isoX = (ms) => dx(new Date(ms).toISOString().slice(0, 10));
  const terms = [];
  for (const c of CYC_META) {
    if (c.current || !c.src) continue;
    const eO = ELECTIONS["e" + c.year], eC = ELECTIONS["e" + c.src];
    if (!eO || !eC) continue;
    const tO = Date.parse(eO.date), tC = Date.parse(eC.date);
    const xO = dx(eO.date), xC = dx(eC.date);
    const src = (cyclePolls[c.src] || [])
      .filter((p) => p.firm !== "Election" && !/exit/i.test(p.firm || "") && !ACC_EXCLUDED.has(p.firm) && !outOfNationalScope(p))
      .filter((p) => { const t = Date.parse(p.date); return t > tO && t <= tC; });
    if (!src.length) continue;
    const lanes = SEP.filter((k) => k === "alp" || k === "lnp"
      || (eC[k] > 0 && src.filter((p) => p[k] != null).length >= 0.4 * src.length));
    const all = lanes.concat(["oth", "tpp"]);
    const countOf = (e, k) => {
      if (k === "tpp") return e.tpp_alp ?? null;
      if (k === "oth") return r2(100 - lanes.reduce((s, q) => s + (e[q] || 0), 0));
      return k === "alp" || k === "lnp" || e[k] > 0 ? e[k] : null;
    };
    // each poll's lane values, on a decided basis
    const read = src.map((p) => {
      const base = cycRowBase(p, c), und = cycUndPlace(p, base) === "included" ? base.und : null;
      const kk = und != null ? 100 / (100 - und) : 1;
      const v = {};
      for (const q of lanes) v[q] = p[q] != null ? p[q] * kk : null;
      v.oth = lanes.every((q) => v[q] != null) ? 100 - lanes.reduce((s, q) => s + v[q], 0) : null;
      v.tpp = cycleTppImp(p, { ...c, gov: "alp" });
      return { p, v, mid: Date.parse(p.date), ym: ymOf(p.date) };
    });
    const otherIncludes = (e) => SEP.filter((k) => e[k] > 0 && !lanes.includes(k));
    const otherIncludedVotes = (e) => Object.fromEntries(otherIncludes(e).map((k) => [k, e[k]]));
    /* a and b unrounded: the charts' term windows are the same dx of the same
       dates, and a ring a rounding outside its window is culled */
    const out = { year: c.year, src: c.src, gov: c.gov, pm: c.pm, a: xO, b: xC, lanes: all,
                  otherIncludes: { open: otherIncludes(eO), close: otherIncludes(eC) },
                  otherIncludedVotes: { open: otherIncludedVotes(eO), close: otherIncludedVotes(eC) },
                  miss: {}, open: {}, close: {}, n: src.length, series: {} };
    for (const k of all) {
      const rows = read.filter((r) => r.v[k] != null)
        .map((r) => ({ ym: r.ym, mid: r.mid, x: r.v[k], n: rowN(r.p), firm: r.p.firm, approx: !!r.p.dateApprox }));
      out.open[k] = countOf(eO, k);
      out.close[k] = countOf(eC, k);
      if (!rows.length) { out.miss[k] = null; out.series[k] = []; continue; }
      const he = houseEffectsFor(rows);
      /* polling day as the accuracy record reads it: a month-only mirror
         date can't be placed inside a three-week window */
      const day = weightedWithSe(nowcastPts(rows.filter((r) => !r.approx), he, tC, HEADLINE_K));
      out.miss[k] = day && out.close[k] != null ? r2(day.v - out.close[k]) : null;
      if (day) out.missK = Math.max(out.missK || 0, day.n);
      const byMonth = new Map();
      for (const r of rows) {
        if (!byMonth.has(r.ym)) byMonth.set(r.ym, []);
        byMonth.get(r.ym).push(r);
      }
      out.series[k] = [...byMonth.keys()].sort().map((ym) => {
        const inM = byMonth.get(ym), m = monthWithSe(inM, he, ym);
        let x = mx(ym);
        /* a month's point sits mid-month unless that puts it on the far
           side of the election the month's polls follow or precede; then
           it sits at their mean date */
        if (x > xC - 1 / 365 || x < xO + 1 / 365) {
          const mean = inM.reduce((s, r) => s + r.mid, 0) / inM.length;
          x = Math.min(xC - 0.5 / 365, Math.max(xO + 0.5 / 365, isoX(mean)));
        }
        return { ym, x: +x.toFixed(4), raw: m.v, se: m.se, k: m.n };
      });
    }
    terms.push(out);
  }
  /* V, each lane's mean squared miss over the elections whose final three
     weeks held two dated polls or more (a measured miss, not one poll's
     luck); the band's whole scale */
  const V = {};
  for (const k of ["alp", "lnp", "grn", "onp", "oth", "tpp"]) {
    const es = terms.filter((t) => t.miss[k] != null && (t.missK || 0) >= 2).map((t) => t.miss[k]);
    V[k] = es.length ? es.reduce((s, e) => s + e * e, 0) / es.length : null;
  }
  for (const t of terms) {
    for (const k of t.lanes) {
      const e = t.miss[k], Vk = V[k] ?? V.oth;
      t.series[k] = t.series[k].map((m) => {
        const f = Math.min(1, Math.max(0, (m.x - t.a) / (t.b - t.a)));
        const g = VH_W0 + (1 - VH_W0) * f;
        const biasVar = e != null ? Vk * g * (1 - g) : Vk * g;
        const v = e != null ? m.raw - e * g : m.raw;
        return [m.x, r2(v), r2(m.raw), r2(1.96 * Math.sqrt(m.se * m.se + biasVar)), m.k, r2(1.96 * m.se)];
      });
    }
    delete t.missK;
  }
  /* federal: the primaries' past terms on the site's model
     (.build/build-vote-history.mjs → data/vote-history-model.json): each
     term fitted as the sitting term is, then moved toward its closing count
     by the rule above on the model's log-ratio scale, so no share is moved
     below zero; from 1987 the 2PP too (the model's draws read through the
     opening election's flows, moved on the logit scale). Earlier terms'
     2PP lane stays this construction. Used only while the
     file is current with its inputs (cyclePolls, the elections, the bases);
     a stale file leaves the monthly averages in place and says so (and
     test-vote-history-model.mjs fails until it is rebuilt). */
  const VHM = (() => {
    try { return JSON.parse(fs.readFileSync(path.join(ROOT, "data", "vote-history-model.json"), "utf8")); } catch { return null; }
  })();
  const vhmInput = (() => { try { return voteHistoryStamp(D, ROOT); } catch { return null; } })();
  let vhmUsed = false;
  if (VHM && VHM.input === vhmInput) {
    for (const t of terms) {
      const m = VHM.terms.find((q) => q.year === t.year && q.src === t.src);
      if (!m) continue;
      for (const k of m.lanes) {
        if (!t.lanes.includes(k)) continue;
        t.series[k] = m.series[k]; t.miss[k] = m.miss[k]; t.open[k] = m.open[k]; t.close[k] = m.close[k];
      }
      t.model = true;
    }
    for (const k of ["alp", "lnp", "grn", "onp", "oth", "tpp"]) if (VHM.rms[k] != null) V[k] = VHM.rms[k] ** 2;
    vhmUsed = true;
  } else if (VHM) console.warn("voteHistory: data/vote-history-model.json is stale (run node .build/build-vote-history.mjs) – past terms drawn as monthly averages");
  console.log("voteHistory:", terms.length, "terms;", vhmUsed ? "primaries on the model;" : "",
    "rms miss " + Object.entries(V).map(([k, v]) => k + " " + (v == null ? "–" : Math.sqrt(v).toFixed(2))).join(", ") + ";",
    "unmeasured", terms.filter((t) => t.miss.alp == null).map((t) => t.year + "–" + String(t.src).slice(2)).join(" ") || "none");
  return { w0: VH_W0, rms: Object.fromEntries(Object.entries(V).map(([k, v]) => [k, v == null ? null : r2(Math.sqrt(v))])), terms, ...(vhmUsed ? { model: true } : {}) };
})();

/* Past cycles' vote lines are the vote history's (§8v): each past term's
   model line moved toward its closing count, the line the 2PP and primary
   charts draw for that term, so a term reads the same on both pages. Month
   m is the history read at that day, between its monthly points; month 0
   stays the opening count, and the lead-in from it to the first point is
   filled as before. The dots stay the polls themselves. A lane the history
   doesn't carry (One Nation where few polls named it) keeps the monthly
   average. */
if (voteHistory) for (const c of CYCLE_DEFS) {
  if (c.current) continue;
  const T = voteHistory.terms.find((t) => t.year === c.year);
  if (!T || !T.series.alp || !T.series.alp.length) continue;
  /* a history that starts well after the term's first poll would draw a
     straight lead-in over real polls: such a term keeps its monthly averages */
  const firstObs = c.obs.primary.indexOf(true);
  if (firstObs > 0 && T.series.alp[0][0] > dx(c.eDate) + (firstObs + 1.5) * MS_MONTH / 365.25) { console.warn("cycles: " + c.year + " vote history starts late – monthly averages kept"); continue; }
  const e0 = Date.parse(c.eDate);
  const xOf = (m) => dx(new Date(e0 + m * MS_MONTH * 86400000).toISOString().slice(0, 10));
  const read = (lane, flip) => {
    const S = T.series[lane];
    if (!S || !S.length) return null;
    const half = 0.5 / 12;
    const at = (x) => {
      if (x < S[0][0] - half || x > S[S.length - 1][0] + half) return null;
      if (x <= S[0][0]) return S[0][1];
      if (x >= S[S.length - 1][0]) return S[S.length - 1][1];
      let j = 0; while (S[j + 1][0] < x) j++;
      const a = S[j], b = S[j + 1];
      return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]);
    };
    return c.months.map((m) => { const v = at(xOf(m)); return v == null ? null : flip ? 100 - v : v; });
  };
  const put = (key, vals) => {
    if (!vals || !c[key]) return;
    const known = {};
    if (c[key][0] != null) known[0] = c[key][0];          // the opening count
    vals.forEach((v, i) => { if (v != null && i > 0) known[i] = v; });
    const ks = Object.keys(known).map(Number);
    if (ks.length < 2) return;
    const last = Math.max(...ks), first = Math.min(...ks);
    const filled = fillSeries(known, c.months.map((_, i) => i));
    c[key] = c.months.map((_, i) => (i < first ? null : i > last ? c[key][i] : r1(filled[i])));
  };
  put("primary", read(c.gov));
  put("oppr", read(c.opp));
  put("tpp", read("tpp", c.gov !== "alp"));
  if (T.lanes.includes("onp")) put("onp", read("onp"));
  c.voteModel = true;
}
