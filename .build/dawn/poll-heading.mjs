const BARE = { "News24": 1, "Capital Brief": 1, "News.com.au": 1, "News Australia": 1, Amplify: 1, Crikey: 1 };
const COMMISSIONED = { "Blueprint Institute": 1, "Climate Council": 1, "Australia Inst.": 1, Amplify: 1 };
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], N = v => Number(v).toLocaleString("en-AU");
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const client = name => /^the /i.test(name) || BARE[name] ? name : "the " + name;
const out = stamp => {
  if (!stamp) return null;
  const d = new Date(String(stamp).slice(0, 10) + "T00:00:00Z");
  if (Number.isNaN(d.getTime())) return null;
  let s = DAY[d.getUTCDay()] + " " + d.getUTCDate() + " " + MONTH[d.getUTCMonth()];
  const m = /T(\d{2}):/.exec(stamp);
  if (m) s += ", " + (Number(m[1]) % 12 || 12) + (Number(m[1]) < 12 ? " am" : " pm");
  return s;
};

export function houseName(house) {
  // Newspoll-YouGov is the brand Newspoll in its YouGov years: one brand, the firm named on the row (20 Dec 2026)
  return house === "EMRS (Tas)" ? "EMRS" : house === "Newspoll-YouGov" ? "Newspoll" : house;
}

export function sampleBase(code) {
  return `<span class="sample-base">${esc(code)}</span>`;
}

/* Where each house files its APC methodology statements: a pending ("TBC") or
   missing effective sample links there, so the reader can see whether the
   statement has been posted. Houses with no such page stay unlinked. */
const EFF_FILED_AT = {
  YouGov: "https://yougov.com/about/methodology/australian-polling-council",
  Essential: "https://essentialreport.com.au/methodology",
  Newspoll: "https://pyxispolling.com/apc",
  DemosAU: "https://demosau.com/methodology-statements/",
  "RedBridge/Accent": "https://www.accent-research.com/projects",
};
/* the tag word of a TBC/missing effective sample, linked to where it is filed */
export function effWord(p) {
  const url = EFF_FILED_AT[p.h];
  return url
    ? `<a class="eff-link" href="${url}" target="_blank" rel="noopener noreferrer" title="Where ${esc(houseName(p.h))} files its methodology statements">${p.eb}</a>`
    : p.eb;
}

/* The main ledger's rdPollHead, over Dawn's schema. An effective sample is
   shown only when the house publishes it. */
export function pollHeading(p) {
  let sample = "an unpublished sample";
  if (p.n != null) {
    // ns: the release stated no sample; n is the house's usual count
    const efficiency = p.ns ? "(sample undisclosed)" : p.se != null ? "(eff. " + N(p.se) + ")" : p.eb === "TBC" || p.eb === "missing" ? "(eff. " + effWord(p) + ")" : "(eff. undisclosed)";
    sample = `a sample of <span class="nocaps">${p.ns ? "~" : ""}${N(p.n)}${p.b ? ` (${sampleBase(p.b)})` : ""} ${efficiency}</span>`;
  }
  const self = p.conf || (p.c && /^self/i.test(p.c));
  const by = !p.c && !p.conf ? "publisher not stated"
    : (!self && COMMISSIONED[p.c] ? "commissioned by " : "published by ") + (self ? houseName(p.h) : client(p.c));
  const when = out(p.pub);
  const field = p.tbc ? "dates TBC" : esc(p.f || (Number(p.d.slice(8, 10)) + " " + MONTH[Number(p.d.slice(5, 7)) - 1]));
  return `Conducted on ${field} from ${sample}, ${esc(by)}${when ? " on " + when : ""}.`;
}
