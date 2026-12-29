/* poll-client.mjs: who a poll was for, and how a row in data/polls.json says so. Three cases, kept apart:
     a name      the client the poll's own source names ("AFR", "Capital Brief")
     NO_CLIENT   "—": the poll's own release shows no one else asked for it. The page says "with no client".
     null        not recorded. The page says "client not stated", never that there was none.
   A poll with no client can still have been published first by an outlet; `publisher` on the row names it.
   So "—" is a finding, not a blank: file it only once a release, a report or a methodology statement shows it. */
export const NO_CLIENT = "—";
export const SELF_PUBLISHED = "Self-published";

/* what the page's data carries: a name, "Self-published", or null for not recorded */
export const clientLabel = (client) => (client === NO_CLIENT ? SELF_PUBLISHED : client || null);
/* who the page says published a poll: the outlet that ran it first, the client, or the pollster itself */
export const publisherLabel = (p) => p.publisher || clientLabel(p.client);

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
