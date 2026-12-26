export const PERSON_ALIASES = {
  "anne-aly": { name: "Anne Aly", aliases: ["anne aly", "anna aly"] },
  "anthony-albanese": { name: "Anthony Albanese", aliases: ["anthony albanese"] },
  "angus-taylor": { name: "Angus Taylor", aliases: ["angus taylor"] },
  "clare-oneil": { name: "Clare O’Neil", aliases: ["clare o'neil", "claire o'neil"] },
  "jacinta-nampijinpa-price": { name: "Jacinta Nampijinpa Price", aliases: ["jacinta nampijinpa price", "jacinta n price", "jacinta n. price", "jacinta price"] },
  "kristy-mcbain": { name: "Kristy McBain", aliases: ["kristy mcbain", "kirsty mcbain"] },
  "madeleine-king": { name: "Madeleine King", aliases: ["madeleine king", "madelaine king"] },
  "michaelia-cash": { name: "Michaelia Cash", aliases: ["michaelia cash", "michelia cash"] },
};

const normal = (s) => s.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim();

export function personOf(label) {
  const printed = label.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\s+/g, " ").trim();
  const n = normal(printed);
  const found = Object.entries(PERSON_ALIASES).find(([, p]) => p.aliases.includes(n));
  const name = found?.[1].name || printed;
  return { id: found?.[0] || n.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""), name, printedName: name !== printed ? printed : undefined };
}

export const PARTY = { ALP: "ALP", LAB: "ALP", LIB: "LIB", LNP: "LNP", NAT: "NAT", CLP: "CLP", GRN: "GRN", IND: "IND", ON: "ON", ONE: "ON", ONP: "ON", JLN: "JLN", JLP: "JLN", KAP: "KAP", AV: "AV" };
const PERSON_PARTY = { "jacqui-lambie": "JLN", "jacinta-nampijinpa-price": "CLP", "fatima-payman": "AV" };

export function annualRowsOf(t) {
  const head = t.head.map((h) => h.trim().toLowerCase());
  const fi = head.indexOf("familiarity");
  const li = head.findIndex((h) => /likeability/.test(h));
  const pi = head.includes("party") ? head.indexOf("party") : li - 1;
  if (pi < 0 || fi < 0 || li < 0) return [];
  return t.rows.flatMap((r) => {
    const person = personOf(r[0] || ""), net = Number(r[li]), familiarity = Number(String(r[fi] || "").replace("%", ""));
    if (!person.id || !Number.isInteger(net) || !Number.isFinite(familiarity)) return [];
    const printedParty = String(r[pi] || "").trim().toUpperCase();
    const party = PERSON_PARTY[person.id] || PARTY[printedParty] || printedParty;
    return [{ ...person, party, ...(party !== printedParty ? { printedParty } : {}), net, familiarity }];
  });
}

export const annualCoreOf = (rows) => {
  const out = {};
  for (const r of rows) {
    const slot = r.id === "anthony-albanese" ? "alb" : r.id === "pauline-hanson" ? "han" : ["angus-taylor", "sussan-ley", "peter-dutton"].includes(r.id) ? "opp" : null;
    if (slot) out[slot] = r.net;
  }
  return out;
};
