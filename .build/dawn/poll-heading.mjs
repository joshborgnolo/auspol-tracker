const BARE = { "News24": 1, "Capital Brief": 1, "News.com.au": 1, "News Australia": 1, "Fair Go Australia": 1, Amplify: 1, Crikey: 1,
  Time: 1, "Time magazine/Channel 7": 1, "Seven News": 1, "Nine News": 1, "Sky News": 1, "Gazette News": 1, "News Corp": 1, "News Limited": 1, Fairfax: 1, "Fairfax Media": 1,
  "Fifty Acres": 1, "GetUp!": 1, Bloomberg: 1, Greenpeace: 1 };
/* clients that are not outlets, so they paid for a poll but someone else published it */
const NOT_OUTLETS = { "Blueprint Institute": 1, "Climate Council": 1, "Australia Inst.": 1, "The Australia Institute": 1, Amplify: 1, "Fair Go Australia": 1, "Fifty Acres": 1, "GetUp!": 1, GIIA: 1, Greenpeace: 1 };
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], N = v => Number(v).toLocaleString("en-AU");
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const client = name => /^the /i.test(name) || BARE[name] ? name : "the " + name;
/* where a poll was published: "in The Guardian", "on the Nine Network" */
export const outletIn = name => (/Network|Channel|News24|Sky|Bloomberg|\.com/.test(name) ? "on " : "in ") + client(name);
/* when it was published, to the minute on file; a stamp on the hour reads "5 pm" (owner's call, 29 Dec 2026) */
const out = stamp => {
  if (!stamp) return null;
  const d = new Date(String(stamp).slice(0, 10) + "T00:00:00Z");
  if (Number.isNaN(d.getTime())) return null;
  let s = DAY[d.getUTCDay()] + " " + d.getUTCDate() + " " + MONTH[d.getUTCMonth()];
  const m = /T(\d{2}):(\d{2})/.exec(stamp);
  if (m) s += ", " + (Number(m[1]) % 12 || 12) + (m[2] === "00" ? "" : ":" + m[2]) + (Number(m[1]) < 12 ? " am" : " pm");
  return s;
};

/* The name a past poll goes by (owner's call, 20 Dec 2026). The data files keep the names the models and sources
   are keyed on; this is the name a reader sees.
   - Gallup was the newspapers' own poll. Roy Morgan ran it to June 1973 and McNair Anderson from July, so the firm is
     always named with it: from July 1973 Roy Morgan published a rival under the same name, the Morgan Gallup Poll.
   - Roy Morgan takes in that poll and the second series Morgan ran beside its main one in 1996-98. The poll stored
     as 15 June 1973 is a Morgan Gallup Poll (The Bulletin, 21 July 1973).
   - Two McNair Anderson polls keep the firm's name, as no report on file calls them Gallup.
   - A firm that changed its name goes by the name it had when it took the poll (owner's call, 23 Dec 2026), whichever
     spelling the row is stored under. The Sydney Morning Herald ran its "Herald/ACNielsen poll" on
     13 August 2007 and its "Herald/Nielsen poll" from the next, on 10 September 2007. YouGov bought Galaxy on 11 December 2017 and
     ran it as YouGov Galaxy (YouGov's stock exchange notice). With no date, each goes by its later name.
   - The Age Poll was run by the Australian Sales Research Bureau (ASRB) to its poll of 25-26 October 1975, and by Irving
     Saulwick and Associates from the next, on 29-30 November (The Age, 9 December 1975, page 5) (owner's call, 31 Dec
     2026). With no date it goes by the later name.
   - AGB McNair keeps the name its polls were printed under. So do the polls of May 1996 to May 1997, stored as
     ACNielsen after Nielsen's own yearly tables (owner's call, 27 Dec 2026): the Herald and The Age printed them as
     AGB McNair to 28 May 1997, and as AC Nielsen-McNair from August.
   - Newspoll's tables of each group's vote, stored as "Newspoll (pooled)", are Newspoll (quarterly) (owner's call, 28 Dec
     2026), but for a release that covers no quarter, which its dates show: the one to three weeks of a campaign, or the
     four months of April to July 2007 and July to December 2022. Pass the fieldwork's start with its end.
   Self-contained, because the downloads page carries a copy of this function's text. */
export function pollsterLabel(house, date, start) {
  const day = String(date || "").slice(0, 10), gallup = /^(APOP )?Gallup$/.test(house);
  if (house === "Resolve (pooled)") return "Resolve (quarterly)";
  if (house === "Newspoll (pooled)") {
    const days = day && start ? (Date.parse(day) - Date.parse(String(start).slice(0, 10))) / 86400000 : 90;
    return days >= 30 && days <= 100 ? "Newspoll (quarterly)" : house;
  }
  if (gallup || /^(Roy )?Morgan( Gallup)?$/.test(house)) {
    if (day && day < "1973-07-01" && day !== "1973-06-15") return "Gallup (Roy Morgan)";
    return !gallup ? "Roy Morgan" : day ? "Gallup (McNair Anderson)" : house;
  }
  if (house === "Morgan (second series)") return "Roy Morgan";
  if (house === "McNair Anderson") return !day || ["1987-07-01", "1987-07-09"].includes(day) ? house : "Gallup (McNair Anderson)";
  if (house === "Saulwick") return day && day < "1975-11-15" ? "ASRB" : house;
  if (/^(AC)?Nielsen$/.test(house)) return day && day < "1997-06-01" ? "AGB McNair" : day && day < "2007-09-01" ? "ACNielsen" : "Nielsen";
  if (/^(YouGov-)?Galaxy$/.test(house)) return day && day < "2017-12-11" ? "Galaxy" : "YouGov Galaxy";
  return house;
}
/* why McNair Anderson's poll, and not Roy Morgan's, is called Gallup after June 1973 */
export const GALLUP_NOTE = "From July 1973 two polls used the Gallup name: McNair Anderson’s, for the newspapers that owned the original, and Roy Morgan’s, in The Bulletin. By convention, only McNair Anderson’s is called Gallup here.";

export function houseName(house, date, start) {
  // Newspoll-YouGov is the brand Newspoll in its YouGov years: one brand, the firm named on the row (20 Dec 2026)
  return house === "EMRS (Tas)" ? "EMRS" : house === "Newspoll-YouGov" ? "Newspoll" : pollsterLabel(house, date, start);
}

export function sampleBase(code) {
  return `<span class="sample-base">${esc(code)}</span>`;
}

const APC_EFFECTIVE_FROM = "2021-06-01";
const PRE_APC_EFFECTIVE = new Set([
  "Newspoll|2021-05-16",
  "Newspoll-YouGov|2021-05-16",
  "Essential|2021-05-23",
]);
export function hidePreApcEffective(p) {
  // AES studies keep their own unweighted or Kish bases; the APC-era poll rule
  // does not erase a source-supported recalled-vote effective sample.
  if (p.sampleBases) return false;
  return Boolean(p.d && p.d < APC_EFFECTIVE_FROM && !PRE_APC_EFFECTIVE.has(`${p.h}|${p.d}`));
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
   shown only when the house publishes it. A firm publishes its own poll, not
   one of its series: "by YouGov", not "by YouGov (pooled)". Where only one of its people put the poll out,
   that person is named with it: "by YouGov’s Amir Daftari".
   who: the pages that back who the poll was for (clientLinks in ../shared/ledger-links.mjs), linked on the words they back. */
export function pollHeading(p, who = {}) {
  const cite = (k, words) => who[k] ? `\u0001${k}\u0002${words}\u0003` : words, both = (words) => who.why ? words : cite("by", words);
  let sample = "an unpublished sample";
  if (p.n != null) {
    // ns: the release stated no sample; n is the house's usual count
    const efficiency = p.ns ? "(sample unreported)" : hidePreApcEffective(p) ? "" : p.se != null ? "(eff. " + N(p.se) + ")" : p.eb === "TBC" || p.eb === "missing" ? "(eff. " + effWord(p) + ")" : "(eff. unreported)";
    sample = `a sample of <span class="nocaps">${p.ns ? "~" : ""}${N(p.n)}${p.b ? ` (${sampleBase(p.b)})` : ""}${efficiency ? ` ${efficiency}` : ""}</span>`;
  }
  const self = p.conf || (p.c && /^self/i.test(p.c));
  /* no date where it isn't this publication's: one over 60 days after the fieldwork is a later printing, as the table's date
     column says, and a network's poll is dated by the newspaper that reported it */
  const reprint = p.pub && p.d && (Date.parse(String(p.pub).slice(0, 10)) - Date.parse(p.d)) / 864e5 > 60;
  const when = reprint || /Network/.test(p.o || "") ? null : out(p.pub), on = when ? " on " + when : "";
  /* who it was for and who published it, held apart (Josh, 30 Dec 2026). c is the client, and o the outlet where that is not
     the client: "commissioned and published by The Australian", "published in The Guardian, with no client", "commissioned by
     Amplify, published in the AFR". "With no client" only where a source shows there was none (nc 1); "client not stated"
     where nobody has recorded one. A missing outlet is not mentioned. The date comes last, as in the sentence he approved:
     "published by YouGov's Amir Daftari, with no client, on Tue 4 Nov, 9:38 am." */
  const noClient = p.nc ? ", " + cite("why", "with no client") : "", split = (words) => who.why ? cite("by", words) : words;
  const by = p.o ? (p.c && !self ? cite("why", "commissioned by " + client(p.c)) + ", " : "") + both(split("published " + outletIn(p.o)) + noClient) + (p.nc ? on && "," : "") + on + (p.c || p.conf ? "" : ", client not stated")
    : p.c && !self ? (NOT_OUTLETS[p.c] ? cite("by", "commissioned by " + client(p.c)) + (on && ", published") : both(cite("why", "commissioned") + " and " + split("published by " + client(p.c)))) + on
    : !p.c && !p.conf ? (when ? "published" + on + ", " : "") + "client not stated"
    : both(split("published by " + houseName(p.h, p.d).replace(/ \((pooled|MRP|SMS)\)$/, "") + (p.pubBy ? "’s " + p.pubBy : "")) + noClient) + (p.nc ? on && "," : "") + on;
  const linked = esc(by).replace(/\u0001(by|why)\u0002([^\u0003]*)\u0003/g, (_, k, words) => `<a href="${esc(who[k].href)}" target="_blank" rel="noopener" title="${esc(who[k].t)}">${words}</a>`);
  const field = p.tbc ? "dates TBC" : esc(p.f || (Number(p.d.slice(8, 10)) + " " + MONTH[Number(p.d.slice(5, 7)) - 1]));
  /* a poll known only to its month is "in February"; one whose day nobody printed says so */
  const taken = p.tbc || /\d/.test(field) ? "on " + field : /unknown/i.test(field) ? "on a day not recorded" : "in " + field;
  return `Conducted ${taken} from ${sample}, ${linked}.`;
}
