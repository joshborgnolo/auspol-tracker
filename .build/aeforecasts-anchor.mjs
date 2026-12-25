/* The id of one poll's row on archives/aeforecasts/, so a poll in the ledger can link to its own line there. */
export const pollAnchor = (p) => `p${p.MidDate}-${p.Firm.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/-$/, "")}`;
