/* Explicit source adjudications which the verifier still must prove verbatim.
   Dates moved only where the named event and its authoritative date are separate
   from publication. Existing midpoint/collision rows are never overwritten. */
const RAW_COMPONENTS = new Map([
  ["trove-The-Canberra-Times-1973-04-20-136971420|1973-03-31", { ap: 4, oth: 2 }],
]);
const POCKET_CORRECTIONS = new Map([
  ["trove-The-Canberra-Times-1971-08-31-110671548|1971-03-07", {
    firm: "Gallup",
    date: "1971-08-08", dateStart: "1971-08-07",
    chronologyReview: "Only the separate Gallup paragraph refers to Gorton's removal from the ministry. The Parliamentary Handbook (Ministry/48) dates that Defence-ministry departure to 12 August 1971, making the preceding weekend 7–8 August; this does not re-date the ANOP paragraph's clearly separate March dismissal comparison.",
  }],
  ["nla.obj-1638878363|1979-02-03", { dlp: 1, oth: 2 }],
  ["nla.obj-1638987138|1979-03-03", { dlp: 1, oth: 2 }],
  ["nla.obj-1758857152|1979-04-14", { dlp: 1, oth: 2 }],
]);

const WITHHELD = new Map([
  ["trove-The-Canberra-Times-1973-06-16-110714790|1973-06-03|Saulwick", "printed allocation conflict: table Coalition 45.4 versus narrative 45.5; do not silently select one"],
  ["nla.obj-1617370667 (issue OCR nla.obj-1336596040)|1974-04-25|Morgan", "same date/firm already carries the source's Senate lane; this House lane must be adjudged separately without overwriting it"],
  ["trove-The-Canberra-Times-1985-12-30-118182189|1985-12-15|Gallup", "the same survey as McNair Anderson's December 1985 Gallup Poll (the Sydney Morning Herald of 27 December 1985, page 3, names McNair Anderson: first two weekends of December, Government 50, Opposition 40, down 4 from November's 44), already its own row, redated to 15 December; it is not an additional survey (owner's call, 20 Dec 2026)"],
  ["trove-The-Canberra-Times-1989-11-15-120860034|1989-11-05|Morgan", "existing 1989-11-01 midpoint-keyed wave; it is not an additional survey"],
  ["trove-The-Canberra-Times-1990-02-21-131180529|1990-02-11|Morgan", "existing 1990-02-07 midpoint-keyed wave; it is not an additional survey"],
  ["trove-Hanho-Times-reprinting-The-Sydney-Morning-Herald-table-1991-08-23-282060403|1991-08-23|Saulwick", "publication date only; fieldwork timing unresolved"],
  ["trove-The-Canberra-Times-1992-04-08-122408663|1992-04-07|Saulwick", "publication date only; fieldwork timing unresolved"],
  ["trove-The-Canberra-Times-1992-11-07-126953979|1992-11-07|Saulwick", "publication week only; fieldwork timing unresolved"],
  ["trove-The-Canberra-Times-1993-01-19-126970231|1993-01-18|Quadrant", "publication day only, rather than fieldwork date"],
  ["web-The-Poll-Bludger-William-Bowe-2004-09-07-Poll-Bludger-permalink-2004-09-07-and-another-one|2004-09-07|Galaxy", "publication day only; secondary midpoint disagrees and does not establish fieldwork"],
]);

const UNPRINTED_RESIDUALS = new Set(["Galaxy|2004-08-08", "Galaxy|2004-08-22", "Galaxy|2004-09-07"]);

export function holdReasonFor(candidate, sourceId) {
  return candidate.exclusionReason || WITHHELD.get(`${candidate.documentSourceId || sourceId}|${candidate.date}|${candidate.firm}`) || null;
}

export function curateCandidate(candidate, sourceId) {
  const key = `${candidate.documentSourceId || sourceId}|${candidate.date}`;
  const raw = RAW_COMPONENTS.get(key);
  const { firm: scopedFirm, ...correction } = POCKET_CORRECTIONS.get(key) || {};
  const output = {
    ...candidate, ...(!scopedFirm || scopedFirm === candidate.firm ? correction : {}),
    ...(raw ? { raw: { ...candidate.raw, ...raw } } : {}),
  };
  const pair = output.published2pp;
  if (pair && typeof pair === "object" && !Array.isArray(pair)) {
    if (Object.keys(pair).sort().join() !== "alp,lnp" || ![pair.alp, pair.lnp].every((n) => Number.isFinite(n) && n >= 0 && n <= 100) || Math.abs(pair.alp + pair.lnp - 100) > 0.05)
      throw new Error(`${candidate.date}|${candidate.firm}: malformed published 2PP pair`);
    output.published2pp = pair.alp;
    output.pairedLnp = pair.lnp;
  }
  if (!UNPRINTED_RESIDUALS.has(`${candidate.firm}|${candidate.date}`)) return output;
  return {
    ...output,
    dem: null, dlp: null, onp: null, grn: null, oth: null,
    raw: { ...output.raw, dem: null, dlp: null, onp: null, grn: null, oth: null, und: null },
    ...(candidate.date === "2004-08-08" ? { sample: null } : {}),
    basisQualifier: "Only the printed majors and published two-party result; Other, minors and undecided are not printed.",
  };
}
