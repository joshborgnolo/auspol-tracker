import { adaptIssueSources } from "./issue-source-waves.mjs";
import { impliedAlp2pp, impliedLefAlp2pp, FLOW_LEF } from "./flows.mjs";

const OWN_ISSUE = { "3.3": "economy", "3.6": "health", "3.8": "climate", "3.9": "immigration" };
const PARTY_ORDER = ["alp", "lnp", "grn", "onp", "oth"];
const CUT_GROUP = {
  Men: "Male", Women: "Female", "18–34": "Age 18-34", University: "University",
  "Year 12 or less": "No tertiary", "TAFE or trade": "TAFE/Tech",
  "Own outright": "Own outright", Mortgage: "Mortgage", Renting: "Rent",
  "Full time": "Full time", "Part time": "Part time",
};
const CELL_GROUP = {
  gender: { Men: "sex.m", Women: "sex.f" },
  age: { "18–34": "age.y", "35–54": "age.m", "55+": "age.o" },
  education: { University: "deg.1" },
  housing: { "Own outright": "ten.own", Mortgage: "ten.mort", Renting: "ten.rent" },
};
/* Where readers reach each study's respondent data. 1987–2022 figures come
   from the integrated time series file, 2025's from the 2025 release; both
   are ADA Dataverse records, linked by DOI so a Dataverse move can't strand
   them. groups.source in data/aes-groups-history.json is a description, not
   an address: before 25 Dec 2026 its leading "https://dataverse.ada.edu.au (…)"
   was taken for a link, and 13 rows linked to that sentence, which opens nothing. */
export const AES_DATA_DOI = Object.freeze({
  integrated: "https://doi.org/10.26193/HJ3KT1",
  2025: "https://doi.org/10.26193/A9VEXA",
});
export const aesDataUrl = (year) => AES_DATA_DOI[year] || AES_DATA_DOI.integrated;
export function linkable(href) {
  if (typeof href !== "string" || !/^https:\/\/\S+$/.test(href)) return false;
  try { return new URL(href).href.length > 0; } catch { return false; }
}
/* When each study was in the field, written as a poll's dates are. A year is listed only where its own documentation
   gives the dates; the others are told as following their election.
   2007: CSES Module 3 codebook, Australia election study notes (23 November 2007 to 14 March 2008).
   2013: CSES Module 4 codebook, dates of fieldwork by polity (6 September 2013 to 6 January 2014).
   2025: AES 2025 Technical Report (ADA 100279), main fieldwork 5 May to 5 September 2025. */
export const AES_FIELDWORK = Object.freeze({
  2007: "23 Nov–14 Mar",
  2013: "6 Sep–6 Jan",
  2025: "5 May–5 Sep",
});
const isoDay = (iso) => new Date(Date.parse(iso + "T00:00:00Z") + 60 * 86400000).toISOString().slice(0, 10);
const atPath = (object, path) => path.split(".").reduce((value, key) => value?.[key], object);

export function aesReleaseMap(store) {
  const releases = new Map();
  for (const e of store.entries || []) {
    const year = Number(e.waveDate.slice(0, 4)), release = { url: e.url, published: e.published };
    if (releases.has(year) && JSON.stringify(releases.get(year)) !== JSON.stringify(release))
      throw new Error(`Conflicting AES ${year} publication metadata`);
    releases.set(year, release);
  }
  return releases;
}

function matchingCell(record, values, scale = 100) {
  if (!record || record.n !== values.n) return false;
  return PARTY_ORDER.every((party) => values[party] == null || record[party] == null
    || Math.abs(record[party] * scale - values[party]) <= 0.06);
}

/* One display-only record per election study, shared by Issues and
   Demographics. The marker is the established election+60 convention, not
   fieldwork. Recalled-vote and report-table samples retain separate bases. */
export function buildAesArchiveRow({ issues = null, groups, electionDay = null, year = null,
  demographicCells = null, demographicCuts = null, sourceUrl = null, release = null }) {
  year = Number(year ?? groups?.date?.slice(0, 4));
  electionDay ||= groups?.date || null;
  if (!groups || !electionDay || !Number.isFinite(year)) return null;
  const native = issues ? adaptIssueSources({ "aes-issues.json": issues }).waves
    .find((w) => w.family === "aes" && w.period?.year === year) : null;
  if (issues && !native && year !== 1987) return null;
  const batteries = native?.batteries || [];
  for (const b of batteries) if (OWN_ISSUE[b.id]) b.measure = "Preferred party policy response shares, including No difference";
  const own = {};
  for (const b of batteries) {
    const id = OWN_ISSUE[b.id];
    if (!id) continue;
    const values = { alp: b.rows[0].shares[b.responseOptions.indexOf("ALP")],
      lnp: b.rows[0].shares[b.responseOptions.indexOf("Coalition")] };
    const noDifference = b.responseOptions.indexOf("No difference");
    if (noDifference >= 0) values.equal = b.rows[0].shares[noDifference];
    own[id] = values;
  }
  const weighted = groups.weighted ?? (year === 1993 || year >= 2010);
  const period = native?.period || { label: String(year), basis: "year", year, sort: String(year) };
  const sourceLinks = [...(native?.links || [])];
  if (release?.url && !sourceLinks.some((l) => l.href === release.url))
    sourceLinks.unshift({ k: "release", t: `AES ${year}${year >= 2019 ? " election report" : " study"}`, href: release.url });
  const source = linkable(sourceUrl) ? sourceUrl : linkable(groups.source) ? groups.source : null;
  if (source && !sourceLinks.some((l) => l.href === source))
    sourceLinks.push({ k: "tables", t: `AES ${year} respondent data`, href: source });

  const d = {}, gn = {}, ge = {};
  const demographicN = groups.all?.n ?? null;
  const allCell = year === 2025 ? demographicCuts?.all : demographicCells?.all;
  const supportedAll = allCell?.n === demographicN ? allCell.neff ?? null : null;
  const demographicEff = weighted ? supportedAll : demographicN;
  for (const [dim, rows] of Object.entries(groups.sets || {})) {
    d[dim] = [];
    for (const [label, values] of Object.entries(rows)) {
      d[dim].push([label, PARTY_ORDER.map((k) => values[k] ?? null)]);
      gn[label] = values.n ?? null;
      let effective = null;
      if (!weighted) effective = values.n ?? null;
      else if (year === 2025) {
        const cell = demographicCuts?.groups?.[CUT_GROUP[label]];
        if (matchingCell(cell, values, 1)) effective = cell.neff ?? null;
      } else {
        const path = CELL_GROUP[dim]?.[label];
        const cell = path ? atPath(demographicCells, path) : null;
        if (matchingCell(cell, values, 100)) effective = cell.neff ?? null;
      }
      if (effective != null) ge[label] = effective;
    }
  }
  const weighting = weighted
    ? year === 2025 ? "weighted by the AES’s GREG weight" : "weighted by the AES release weight"
    : "unweighted in the AES release";
  const issueSampleNote = native
    ? `The study interviewed ${Number(groups.respondents).toLocaleString("en-AU")} respondents, but the published aggregate issue tables do not state each battery’s response-base n or effective sample.`
    : null;
  const demographicSampleNote = demographicEff != null
    ? `The recalled-vote base is ${Number(demographicN).toLocaleString("en-AU")} formal first-preference respondents${weighted ? `; its Kish effective sample is ${Math.round(demographicEff).toLocaleString("en-AU")}` : "; unweighted, so its effective sample equals that n"}.`
    : "The recalled-vote base has no supported overall effective sample in the committed stores.";
  const primaries = Object.fromEntries(PARTY_ORDER.map((party) => [party, groups.all?.[party] ?? null]));
  const implied2pp = year === 2025 ? impliedAlp2pp(primaries) : impliedLefAlp2pp(FLOW_LEF[year], primaries);
  const recalledBasis = { sample: demographicN, sampleEff: demographicEff, note: demographicSampleNote };
  const historyNote = `Australian Election Study ${year} post-election study.`
    + (native ? " Its economic and non-economic issue batteries each ask for the single most important issue, not a top-three selection." : "")
    + ` Demographic figures are recalled formal House first preferences at the ${year} election, ${weighting}; group n is unweighted respondents.`
    + (issueSampleNote ? ` ${issueSampleNote}` : "") + ` ${demographicSampleNote}`
    + ` Its implied Labor–Coalition two-party figure applies the ${year} election’s preference flows; AES publishes no two-party figure.`;
  const top = ["health", "economy", "immigration", "climate"].find((id) => own[id]) || null;
  return {
    pollster: "AES",
    family: "aes", firm: native?.firm || "Australian Election Study",
    released: isoDay(electionDay),
    ...(release?.published ? { published: release.published } : {}),
    field: `${year} post-election study`, dateLabel: `${year} post-election study`,
    electionDay, ...(AES_FIELDWORK[year] ? { fielded: AES_FIELDWORK[year] } : {}),
    client: null,
    sample: groups.respondents ?? null,
    sampleBases: {
      ...(native ? { issues: { sample: groups.respondents ?? null, sampleEff: null, note: issueSampleNote } } : {}),
      primary: recalledBasis, twopp: recalledBasis,
      demographics: recalledBasis,
    },
    p: primaries, alpImp: implied2pp == null ? null : Math.round(implied2pp * 10) / 10,
    tppFlowYear: year,
    appr: {}, chg: null,
    noAgg: true,
    noAggWhy: "The Australian Election Study asks people after the election how they voted, so it is neither an exit poll nor a poll of voting intention, and it does not count towards any aggregates.",
    historyNote,
    period,
    studyKey: `aes|${period.year}`,
    batteries,
    notes: native?.notes || [],
    links: sourceLinks,
    ...(native ? { iss: { ...native, own, top } } : {}),
    grp: {
      r: `recalled ${year} formal House first preferences`,
      note: `Recalled formal House first preferences at the ${year} election, ${weighting}. Each group’s n is its unweighted respondents. Informal votes, non-voters and missing responses are outside the base. ${demographicSampleNote}`,
      src: source,
      d, gn, ge, v: [], n: [],
      sample: demographicN, sampleEff: demographicEff,
      t: PARTY_ORDER.map((k) => groups.all?.[k] ?? null),
    },
  };
}
