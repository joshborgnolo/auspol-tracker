import { adaptIssueSources } from "./issue-source-waves.mjs";

const SERIES = new Set(["3.1", "3.2", "3.3", "3.6", "3.8", "3.9"]);
const OWN_ISSUE = { "3.3": "economy", "3.6": "health", "3.8": "climate", "3.9": "immigration" };
const PARTY_ORDER = ["alp", "lnp", "grn", "onp", "oth"];
const isoDay = (iso) => new Date(Date.parse(iso + "T00:00:00Z") + 60 * 86400000).toISOString().slice(0, 10);

/* One display-only row: the established +60-day AES marker, not fieldwork.
   Shares stay as filed; the summary own map is a view of the printed policy
   batteries, not a renormalisation or an aggregate input. */
export function buildAesArchiveRow({ issues, groups, electionDay, year = 2025 }) {
  if (!issues || !groups || !electionDay) return null;
  const native = adaptIssueSources({ "aes-issues.json": issues }).waves
    .find((w) => w.family === "aes" && w.period?.year === year);
  if (!native) return null;
  native.batteries = native.batteries.filter((b) => SERIES.has(b.id));
  for (const b of native.batteries) if (OWN_ISSUE[b.id]) b.measure = "Preferred party policy response shares, including No difference";
  const own = {};
  for (const b of native.batteries) {
    const id = OWN_ISSUE[b.id];
    if (!id) continue;
    const values = { alp: b.rows[0].shares[b.responseOptions.indexOf("ALP")],
      lnp: b.rows[0].shares[b.responseOptions.indexOf("Coalition")] };
    const noDifference = b.responseOptions.indexOf("No difference");
    if (noDifference >= 0) values.equal = b.rows[0].shares[noDifference];
    own[id] = values;
  }
  const sourceLinks = [...native.links];
  if (groups.source && !sourceLinks.some((l) => l.href === groups.source))
    sourceLinks.push({ k: "tables", t: "AES 2025 respondent data", href: groups.source });
  const d = {}, gn = {};
  for (const [dim, rows] of Object.entries(groups.sets || {})) {
    d[dim] = [];
    for (const [label, values] of Object.entries(rows)) {
      d[dim].push([label, PARTY_ORDER.map((k) => values[k] ?? null)]);
      gn[label] = values.n;
    }
  }
  return {
    pollster: "AES",
    released: isoDay(electionDay),
    field: `${year} post-election study`, dateLabel: `${year} post-election study`,
    client: "Post-election study · recalled 2025 vote",
    sample: groups.respondents ?? null,
    p: {}, appr: {}, chg: null,
    noAgg: true,
    noAggWhy: "The AES is a post-election study, not a contemporaneous voting-intention poll; this row joins no aggregate or demographic trend model.",
    historyNote: "Australian Election Study 2025 post-election study. Its economic and non-economic issue batteries each ask for the single most important issue, not a top-three selection. Demographic figures are recalled formal House first preferences, weighted by the AES’s GREG weight; group n is unweighted respondents.",
    period: native.period,
    links: sourceLinks,
    iss: { ...native, own, top: "health" },
    grp: {
      r: "recalled 2025 formal House first preferences",
      note: "Recalled formal House first preferences at the 2025 election. Weighted by the AES’s GREG weight; each group’s n is its unweighted respondents. Informal votes, non-voters and missing responses are outside the base.",
      src: groups.source || null,
      d, gn, v: [], n: [],
      t: PARTY_ORDER.map((k) => groups.all?.[k] ?? null),
    },
  };
}
