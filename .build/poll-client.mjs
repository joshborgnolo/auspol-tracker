/* poll-client.mjs: who a poll was for, and how a row in data/polls.json says so. Three cases, kept apart:
     a name      the client the poll's own source names ("AFR", "Capital Brief")
     NO_CLIENT   "—": a source shows the pollster ran and published the poll itself
     null        not recorded. The page says "publisher not stated", never that the pollster published it.
   So "—" is a finding, not a blank: file it only once a release, a report or a methodology statement shows it. */
export const NO_CLIENT = "—";
export const SELF_PUBLISHED = "Self-published";

/* what the page's data carries: a name, "Self-published", or null for not recorded */
export const clientLabel = (client) => (client === NO_CLIENT ? SELF_PUBLISHED : client || null);

/* The "Client commissioning the research" field of a methodology statement. DemosAU prints a name, "Self-initiated",
   "Self Generated", or "Conducted in association with Capital Brief" ("assoication" in two of them). */
export function statementClient(field, house) {
  const raw = String(field ?? "").replace(/\s{2,}.*$/s, "").trim();
  if (!raw) return null;
  if (raw === NO_CLIENT || /^self[- ]/i.test(raw) || raw.toLowerCase() === String(house || "").toLowerCase()) return NO_CLIENT;
  const partner = raw.match(/^(?:conducted |produced )?in ass\w+ with (.+)$/i);
  return partner ? partner[1].trim() : raw;
}

/* A client carried over from the house's other polls, for a provisional row. A house that has named a client in any
   poll can't lend "no client" to the next one. */
export function carriedClient(rows) {
  const last = rows.at(-1)?.client ?? null;
  return last === NO_CLIENT && rows.some((r) => r.client && r.client !== NO_CLIENT) ? null : last;
}

/* words in a pollster's own report that say someone else paid for it, or asked for it */
export const NAMES_A_CLIENT = /\b(?:commissioned by|on behalf of|(?:conducted|prepared|produced|undertaken) for|in (?:partnership|association|conjunction) with|client\s*:)/i;
