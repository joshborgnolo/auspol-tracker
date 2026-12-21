import { stat } from "./external-seat-model-lib.mjs";

const apiNumber = (value, field, { min = 0, max = Infinity, required = false } = {}) => {
  if (value == null) {
    if (required) throw new Error(`Poliwave: missing ${field}`);
    return null;
  }
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) {
    throw new Error(`Poliwave: invalid ${field}`);
  }
  return value;
};

const seatNumber = (value, field, options = {}) => apiNumber(value, field, { ...options, max: 150 });
const POLIWAVE_PARTY_ALIASES = { LP: "LIB", NP: "NAT", "I-TEAL": "IND", "I-CON": "IND", CLP: "L/NP" };

export function readPoliwaveProjection(payload) {
  const projection = payload?.projection;
  if (!projection || typeof projection !== "object") throw new Error("Poliwave: projection object missing");
  if (!Array.isArray(projection.parties) || projection.parties.length === 0) throw new Error("Poliwave: parties array missing or empty");

  const aliases = { ...POLIWAVE_PARTY_ALIASES };
  for (const party of projection.parties) {
    if (typeof party?.code === "string" && party.code.startsWith("I-")) aliases[party.code] = "IND";
  }

  const rows = projection.parties.map((party, index) => {
    const label = party.code || party.name || party.shortName || party.label || party.party;
    if (typeof label !== "string" || !label.trim()) {
      const fields = party && typeof party === "object" ? Object.keys(party).join(", ") : `type=${typeof party}`;
      throw new Error(`Poliwave: party ${index + 1} has no name; available fields: ${fields}`);
    }
    const low = seatNumber(party.seatsLow, `${label}.seatsLow`);
    const high = seatNumber(party.seatsHigh, `${label}.seatsHigh`);
    if ((low == null) !== (high == null)) throw new Error(`Poliwave: incomplete range for ${label}`);
    if (low != null && low > high) throw new Error(`Poliwave: inverted range for ${label}`);
    return {
      label: label.trim(),
      seats: seatNumber(party.seats, `${label}.seats`, { required: true }),
      ...(low != null ? { range: [low, high] } : {}),
      mean: seatNumber(party.seatsMean, `${label}.seatsMean`),
      votePct: apiNumber(party.votePct, `${label}.votePct`, { max: 100 }),
      change: apiNumber(party.change, `${label}.change`, { min: -150 }),
    };
  });

  const version = projection.version;
  if (!version || typeof version.builtAt !== "string" || Number.isNaN(Date.parse(version.builtAt))) {
    throw new Error("Poliwave: version.builtAt is missing or not parseable");
  }
  for (const field of ["version", "modelBuild", "baselineElection", "source"]) {
    const value = version[field];
    if (field === "modelBuild" && value == null) continue;
    if ((typeof value === "string" && value.trim()) || (typeof value === "number" && Number.isFinite(value))) continue;
    throw new Error(`Poliwave: version.${field} missing`);
  }
  const attribution = projection.attribution || payload.attribution;
  if (typeof attribution !== "string" || !attribution.trim()) throw new Error(`Poliwave: attribution required (${typeof attribution})`);
  const page = projection.page || payload.page;
  if (typeof page !== "string" || !page.startsWith("https://www.poliwave.com/")) throw new Error(`Poliwave: source page link required (${typeof page})`);

  const headerRows = rows.map((row) => {
    const { mean, votePct, change, ...publicRow } = row;
    return publicRow;
  });
  const totalSeats = seatNumber(projection.totalSeats, "totalSeats", { required: true });
  const statistics = [stat("projection", headerRows, { aliases, total: totalSeats })];
  const meanRows = rows.filter((row) => row.mean != null).map((row) => ({ label: row.label, seats: row.mean }));
  if (meanRows.length) statistics.push(stat("simulationMean", meanRows, { aliases, total: totalSeats, partial: meanRows.length < rows.length }));
  for (const measure of statistics) {
    for (const [index, byName] of measure.parties.entries()) {
      const source = rows[index];
      if (source.votePct != null) byName.votePct = source.votePct;
      if (source.change != null) byName.change = source.change;
    }
  }

  const majority = seatNumber(projection.majority, "majority", { required: true });
  const hasMajority = projection.hasMajority;
  const shortOfMajority = seatNumber(projection.shortOfMajority, "shortOfMajority", { required: true });
  if (typeof hasMajority !== "boolean") throw new Error("Poliwave: hasMajority must be boolean");
  const simulations = apiNumber(projection.simulations, "simulations", { required: true });
  const anyMajorityPct = apiNumber(projection.anyMajorityPct, "anyMajorityPct", { required: true, max: 100 });
  const leading = projection.leading;
  if (typeof leading !== "string" || !leading.trim()) throw new Error("Poliwave: leading party missing");
  if (projection.outcomes != null && !Array.isArray(projection.outcomes)) throw new Error("Poliwave: outcomes must be an array");

  return {
    publishedAt: version.builtAt,
    url: page,
    statistics,
    summary: {
      totalSeats, majority, leading, hasMajority, shortOfMajority,
      simulations, anyMajorityPct,
      ...(projection.outcomes ? { outcomes: projection.outcomes } : {}),
    },
    proof: {
      method: "licensed-api",
      license: "Authorised Poliwave projection API, headline totals only",
      endpoint: "https://www.poliwave.com/api/v1/projections/au/gen",
      page,
      attribution,
      builtAt: version.builtAt,
      version: version.version,
      ...(version.modelBuild == null ? {} : { modelBuild: version.modelBuild }),
      baselineElection: version.baselineElection,
      source: version.source,
      rangeBasis: "95% interval from simulation draws (2.5th–97.5th percentiles)",
    },
  };
}
