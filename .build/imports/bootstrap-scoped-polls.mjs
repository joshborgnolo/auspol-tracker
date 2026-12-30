#!/usr/bin/env node
/* Polls of part of the country: marginal seats, the capital cities, or two States. They had been left out, or taken out,
   because they aren't national. Since 30 December 2026 they are listed and say who was sampled, and nothing national uses
   them (../cycle-scope.mjs). ANOP's two 1983 polls and JWS's 2010 one were already filed; this labels them too.
   ANOP's 1980 poll of 15 marginal seats is labelled in bootstrap-gaps-1972-91.mjs.
   Idempotent. node .build/imports/bootstrap-scoped-polls.mjs [--apply] */
import { readFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";

const apply = process.argv.includes("--apply");
const read = (f) => JSON.parse(readFileSync(`data/${f}.json`, "utf8"));
const trove = (id) => `https://trove.nla.gov.au/newspaper/article/${id}`;
const BOOK = "https://www.aei.org/wp-content/uploads/2017/03/Australia-at-the-Polls-1975_text.pdf#page=236";
const AGE_1975 = "https://auspoltracker.com/poll-articles/Polls_Age_1975-12-10_page-1.pdf";
const PDF = "https://6b72024e-077a-44e2-88f5-dc1a0ed81099.usrfiles.com/ugd/b86980_";
const ACCENT = "https://www.accent-research.com/projects/federal-election-key-seat-campaign-track";
const BLUDGER = "https://www.pollbludger.net/";
const seats = (n) => ({ cycleScope: `selected-seat-${n}`, seatCount: n });
const raw = (lnp, alp, dlp, oth, und) => ({ raw: { alp, lnp, ...(dlp == null ? {} : { dlp }), ...(oth == null ? {} : { oth }) }, und, undBasis: "raw" });

/* v: L/NP, ALP, DLP, others */
const ROWS = [
  { year: 1955, firm: "Morgan", start: "1955-11-19", date: "1955-11-20", published: "1955-11-26", v: [54, 46, null, null], ...raw(52, 42, null, null, 6), n: 420, ...seats(20), url: trove(266353272),
    note: "The Gallup Poll asked about 420 people in 20 marginal seats, all in the capital cities. It gave Liberal 54 and Labor 46 once the 6% undecided were shared out, and printed no other party. The weekend is counted back from the report.",
    evidence: "Daily News (Perth), 26 November 1955 (Trove 266353272) and 3 December 1955 (Trove 266354713): 20 marginal electorates in the capital cities, about 420 people; Liberal 52, Labor 42, undecided 6, or 54 and 46 with the undecided allocated. The 3 December report calls it two weeks ago, hence 19-20 November." },
  { year: 1955, firm: "Morgan", start: "1955-11-26", date: "1955-11-27", published: "1955-12-03", v: [53, 47, null, null], ...raw(48, 40, null, null, 12), n: 420, ...seats(20), url: trove(266354713),
    note: "The Gallup Poll went back to the same 20 marginal seats and asked about 420 people. It gave Liberal 53 and Labor 47 once the 12% undecided were shared out, and printed no other party. The weekend is counted back from the report.",
    evidence: "Daily News (Perth), 3 December 1955 (Trove 266354713): the same 20 marginal electorates a week ago, hence 26-27 November; Liberal 48, Labor 40, undecided 12, or 53 and 47 with the undecided allocated." },
  { year: 1972, firm: "Saulwick", start: "1972-10-28", date: "1972-10-29", published: "1972-11-04", v: [41.9, 51.9, 3.8, 2.4], ...raw(40.4, 50, 3.7, 2.3, 3.6), n: 2500, ...seats(25), url: trove(110618796),
    note: "The Australian Sales Research Bureau interviewed 2,500 people in 25 marginal seats for The Age, The Sydney Morning Herald, and The Canberra Times. The 3.6% who didn’t know were shared out.",
    evidence: "The Canberra Times, 4 November 1972 (Trove 110618796): 28-29 October, 2,500 voters in 25 marginal electorates; as answered L-CP 40.4, ALP 50.0, DLP 3.7, others 2.3, don't know 3.6; allocated 41.9, 51.9, 3.8, 2.4." },
  { year: 1972, firm: "Saulwick", start: "1972-11-25", date: "1972-11-26", published: "1972-11-30", v: [41.4, 50.3, 5, 3.3], ...raw(39.5, 48, 4.7, 3.2, 4.6), n: 2500, ...seats(25), url: trove(110623074),
    note: "The Australian Sales Research Bureau went back to the same 25 marginal seats a week before the election. The 4.6% who didn’t know were shared out. The Sydney Morning Herald re-interviewed about 250 of these voters on 29 November and reported it as its own final survey.",
    evidence: "The Canberra Times, 30 November 1972 (Trove 110623074 and 110623133): 25-26 November, 2,500 voters; as answered L-CP 39.5, ALP 48.0, DLP 4.7, others 3.2, don't know 4.6; allocated 41.4, 50.3, 5.0, 3.3. The Herald Survey of 29 November (SMH, 2 December 1972) is this poll with about 250 re-interviews, so it is not filed again. Table 8-2 of Australia at the Polls (1977) lists it as ASRB, marginal seats." },
  { year: 1974, firm: "Saulwick", start: "1974-04-27", date: "1974-04-28", published: "1974-05-04", v: [46.7, 44.7, 4.1, 3.8], n: 2000, ...seats(25), url: trove(110776633),
    note: "The Age Poll interviewed 2,000 people in 25 marginal seats in five States. Others is the Australia Party alone: the report printed no share for anyone else, so the parties add to 99.3.",
    evidence: "The Canberra Times, 4 May 1974 (Trove 110776633, dates in 110776937), and The Age, 4 May 1974, page 1: L-CP 46.7, ALP 44.7, DLP 4.1, Australia Party 3.8." },
  { year: 1974, firm: "Saulwick", start: "1974-05-11", date: "1974-05-12", published: "1974-05-16", v: [42, 52.2, 2.7, 3.1], ...raw(40.6, 50.5, 2.6, 3, 3.3), n: 2000, ...seats(25), url: trove(110778506),
    note: "The Age Poll went back to the same 25 marginal seats a week before the election. The 3.3% who didn’t know were shared out. Others is 2.1 for the Australia Party and 1.0 for everyone else.",
    evidence: "The Canberra Times, 16 May 1974 (Trove 110778506), and The Age, 16 May 1974, page 1: as answered L-CP 40.6, ALP 50.5, DLP 2.6, Australia Party 2.0, others 1.0, don't know 3.3; allocated 42.0, 52.2, 2.7, 2.1, 1.0. A second Canberra Times report (Trove 110778573) misprints Labor as 53.2. The errors in Table 8-2 of Australia at the Polls (1977) imply 43.1 and 51.3 for this poll; the newspapers' figures are kept." },
  { year: 1975, firm: "Saulwick", start: "1975-04-12", date: "1975-04-13", published: "1975-04-19", v: [45.7, 48.7, 1.2, 4.4], n: 2000, cycleScope: "capital-cities-newcastle", url: AGE_1975,
    note: "The Age Poll interviewed 2,000 people in the State capitals, Canberra, and Newcastle. Others is 3.1 for the Australia Party and 1.3 for everyone else.",
    evidence: "The Age, 10 December 1975, page 1, table 3, whose note says the April and October polls were of metropolitan electorates only; The Age, 19 April 1975, page 1, gives the dates, sample, and places. The table's June, August, November, and December columns are parts of national polls, so they are not filed." },
  { year: 1975, firm: "Saulwick", start: "1975-10-25", date: "1975-10-26", published: "1975-11-05", v: [47.3, 47.3, 1.3, 4.1], n: 2000, cycleScope: "capital-cities-newcastle", url: AGE_1975,
    note: "The Age Poll interviewed 2,000 people in the State capitals, Canberra, and Newcastle. Others is 2.0 for the Australia Party and 2.1 for everyone else.",
    evidence: "The Age, 10 December 1975, page 1, table 3, and The Age, 5 November 1975. See the April poll for the sample." },
  { year: 1975, firm: "ANOP", date: "1975-12-11", approx: "final", v: [52, 43, 1, 4], cycleScope: "capital-cities", url: BOOK,
    note: "ANOP’s last poll before the election. The fieldwork dates and sample are not known. The figures are worked out from a 1977 book, which gives each poll’s error to the whole point.",
    evidence: "Table 8-2 of Australia at the Polls: The National Elections of 1975 (American Enterprise Institute, 1977), page 221, note b: capital cities only. The book gives each poll's error in whole points against a rounded result; the poll is the result plus the error: L-NCP 52, ALP 43, DLP 1, Other 4." },
  { year: 1987, firm: "Saulwick", date: "1987-06-11", published: "1987-06-12", v: [36, 42, null, 1], dem: 2, und: 19, n: 600, client: "SMH", cycleScope: "nsw-vic",
    note: "The Herald Survey telephoned 600 voters in New South Wales and Victoria about the Liberals’ tax policy. The Coalition is 32 for the Liberals and 4 for the Nationals. The 19% undecided were left in.",
    evidence: "The Sydney Morning Herald, 12 June 1987, pages 1 and 9: Labor 42, Liberals 32, Nationals 4, Democrats 2, others 1, undecided 19. The undecided are in the base." },
  { year: 2013, firm: "JWS", date: "2013-01-17", v: [48.9, 33.5, null, 8.3], grn: 9.3, n: 3350, ...seats(54), url: BLUDGER + "2013/01/29/essential-research-54-46-to-coalition-10/",
    note: "JWS made automated calls to 3,350 people in the 54 seats held by 6% or less.",
    evidence: "Shares and end date from an earlier archive of ours (data/history-polls-2004-2025.json before cf6d4590b); Poll Bludger, 29 January 2013, describes the poll. JWS's own PDF is gone." },
  { year: 2013, firm: "JWS", start: "2013-03-26", date: "2013-03-27", published: "2013-03-28", v: [52.1, 32.2, null, 8.1], grn: 7.6, raw: { alp: 32.2, lnp: 52.1, grn: 7.6, oth: 8.1 }, und: 8, undBasis: "decided", n: 4070, ...seats(54), url: BLUDGER + "2013/03/28/bludgertrack-55-4-44-6-to-coalition/",
    note: "JWS made automated calls to 4,070 people in the 54 seats held by 6% or less. The 8% undecided were left out, so the shares already total 100. Poll Bludger wrote on Thursday 28 March that it was conducted on the Tuesday and Wednesday, which we take as 26 and 27 March.",
    evidence: "Shares from an earlier archive of ours (data/history-polls-2004-2025.json before cf6d4590b), which dated the poll 25 March; Poll Bludger, 28 March 2013. JWS's own PDF is gone." },
  ...[["2025-02-04", "2025-02-11", "2025-02-16", 1002, 892, [43, 33, 12, 7, 5, 48], "8a85ecf1fef14230b42941f0bce39566", "%3A-wave-1"],
    ["2025-02-20", "2025-02-25", "2025-03-02", 1004, 809, [41, 34, 12, 8, 5, 49.5], "af01b0636fd542a1841dc244e81cc942", "%3A-wave-2--"],
    ["2025-04-04", "2025-04-09", "2025-04-12", 1003, 862, [36, 35, 12, 7, 10, 52.5], "3f8090c4e66e44789190eaee9330ae0d", "-wave-three"],
    ["2025-04-09", "2025-04-15", "2025-04-19", 1000, 782, [34, 35, 13, 8, 10, 54.5], "d1751109d4144030996bda2245dfb8c7", "-wave-four"],
    ["2025-04-15", "2025-04-22", "2025-04-23", 1010, 835, [34, 35, 14, 7, 10, 54.5], "3ef3479e96344abf8e3c45fa7ad92031", "-wave-five"],
    ["2025-04-24", "2025-04-30", "2025-04-30", 1004, 784, [34, 33, 12, 6, 15, 53], "393eaa82078b4b22841044eeac6c1a24", "-wave-six"],
  ].map(([start, date, published, n, eff, [lnp, alp, grn, onp, oth, tpp], pdf, page], i) => ({
    year: 2025, firm: "RedBridge/Accent", start, date, published, n, eff, v: [lnp, alp, null, oth], grn, onp, tpp, base: "D+L", ...seats(20), url: PDF + pdf + ".pdf", page: ACCENT + page,
    note: `Wave ${["one", "two", "three", "four", "five", "six"][i]} of six in the pollsters’ Key Seat Campaign Track. The two-party figure is theirs, for these 20 seats.`,
    evidence: `Accent Research and RedBridge, Key Seat Campaign Track, wave ${i + 1} report, for News Corp Australia: online, 20 marginal seats, leaners asked and the undecided excluded. Shares for every wave, with One Nation apart from the others, are in figure 5 of the wave 6 report. The two-party figure is the pollsters' own. Tables that pool two waves are not used.` })),
];

const D = read("polls"), F = read("poll-wave-facts"), H = read("history-polls-2004-2025"), LEADS = read("poll-leads"), log = [];
const base = (year, firm, date, text) => {
  const k = `${year}|${firm}`, was = D.cyclePollBases[k], line = `[${date}] ${text}`;
  if (was && typeof was !== "string") throw new Error(`${k}: the basis is not a note`);
  if (!was?.includes(line)) D.cyclePollBases[k] = was ? `${was} ${line}` : line;
};
const label = (p, more) => { for (const [k, v] of Object.entries(more)) if (JSON.stringify(p[k]) !== JSON.stringify(v)) { p[k] = v; log.push(`${p.date || p.end} ${p.firm || p.house}: ${k}`); } };

for (const r of ROWS) {
  const rows = D.cyclePolls[r.year], [lnp, alp, dlp, oth] = r.v;
  if (!rows) throw new Error(`no term ${r.year}`);
  const p = { date: r.date, firm: r.firm, ...(r.start ? { dateStart: r.start } : {}), ...(r.approx ? { dateApprox: r.approx } : {}), ...(r.published ? { published: r.published } : {}), ...(r.client ? { client: r.client } : {}),
    lnp, alp, grn: r.grn ?? null, onp: r.onp ?? null, ...(r.year < 2005 ? { dem: r.dem ?? null, dlp } : {}), oth,
    tpp_lnp: r.tpp == null ? null : 100 - r.tpp, tpp_alp: r.tpp ?? null, ...(r.year < 2005 ? { primaryOnly: true } : {}),
    ...(r.n ? { sample: r.n } : {}), ...(r.eff ? { sampleEff: r.eff } : {}), ...(r.base ? { sampleBase: r.base } : {}),
    ...(r.raw ? { raw: r.raw } : {}), ...(r.und != null ? { und: r.und } : {}), ...(r.undBasis ? { undBasis: r.undBasis } : {}),
    cycleScope: r.cycleScope, ...(r.seatCount ? { seatCount: r.seatCount } : {}),
    ...(r.page ? { url: r.page, releaseUrl: r.url } : r.url ? { url: r.url } : {}), sourceNote: r.note };
  const i = rows.findIndex((x) => x.firm === p.firm && x.date === p.date);
  if (i >= 0 && !rows[i].cycleScope) throw new Error(`${p.date} ${p.firm}: a national poll already has this day`);
  if (i < 0) rows.push(p); else if (JSON.stringify(rows[i]) === JSON.stringify(p)) { base(r.year, r.firm, r.date, r.evidence); continue; } else rows[i] = p;
  log.push(`${r.year} ${p.firm} ${p.date}: L/NP ${lnp}, ALP ${alp}`);
  rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.firm === "Election" ? 1 : b.firm === "Election" ? -1 : 0));
  base(r.year, r.firm, r.date, r.evidence);
}

/* ANOP, 1983: six capital cities. The implied figure gives way to the split ANOP printed. */
const anop = (date) => D.cyclePolls[1983].find((p) => p.firm === "ANOP" && p.date === date);
label(anop("1983-02-13"), { dateStart: "1983-02-12", cycleScope: "capital-cities" });
const last = anop("1983-02-28");
label(last, { dateStart: "1983-02-27", sample: 1820, url: "https://auspoltracker.com/poll-articles/Polls_SMH_1983-03-04_page-2.pdf", tpp_lnp: 45.5, tpp_alp: 54.5, cycleScope: "capital-cities",
  sourceNote: "ANOP’s last poll before the election. The two-party figure is the one ANOP printed. The Sydney Morning Herald gave Labor 56.5." });
delete last.tppEra;
base(1983, "ANOP", "1983-02-28", "Since 30 December 2026 the row is marked as capital cities only, and carries ANOP's own printed two-party split, 54.5 to 45.5, instead of an implied one. The Bulletin of 15 March 1983 prints this wave as ALP 51.5, L-NCP 42, Democrats 5, Others 1.5; the Herald's 53.5, 40, 5.5, and 1 are kept.");

/* JWS, 2010: already marked; its note was written for us, not for readers */
const JWS_2010 = "JWS made automated calls to 28,000 people in the 54 seats it judged might change hands, not a national poll. It weighted them by age and gender. The Australian reported it on 19 August 2010.";
label(D.cyclePolls[2010].find((p) => p.firm === "JWS" && p.date === "2010-08-15"), { sourceNote: JWS_2010 });
label(H.polls.find((p) => p.house === "JWS" && p.end === "2010-08-15"), { sourceNote: JWS_2010 });

/* one poll's own facts, for the waves that had none on file */
const fact = (house, end, field, value) => {
  if (F.waves.some((w) => w.house === house && w.end === end && w.field === field)) return;
  F.waves.push({ house, end, field, value }); log.push(`fact ${house} ${end} ${field}`);
};
for (const r of ROWS.filter((x) => x.year === 2025)) {
  fact(r.firm, r.date, "client", "News Corp");
  fact(r.firm, r.date, "method_url", r.page);
  fact(r.firm, r.date, "mode", "Online");
  fact(r.firm, r.date, "sampling", "Quota sample from an online panel");
  fact(r.firm, r.date, "weighting", "Weighted on age, gender, education, religion, and location (multilevel calibration)");
}
for (const r of ROWS.filter((x) => x.year === 2013)) fact("JWS", r.date, "mode", "Automated telephone");
fact("Saulwick", "1987-06-11", "mode", "Telephone");

F.waves.sort((a, b) => a.house.localeCompare(b.house) || a.end.localeCompare(b.end) || a.field.localeCompare(b.field));

/* the leads that said these were set aside */
const DONE = "filed 30 December 2026 as a poll of part of the country (imports/bootstrap-scoped-polls.mjs)";
const list = Array.isArray(LEADS) ? LEADS : LEADS.leads || Object.values(LEADS).find(Array.isArray);
for (const x of list) {
  const s = JSON.stringify(x);
  if (/filed 30 December 2026 as a poll of part/.test(s)) continue;
  if ((/capital cities\)|marginal seats\)/.test(x.house) && /Saulwick/.test(x.house)) || (x.house === "Herald Survey" && /600 registered voters in NSW and Victoria/.test(x.seen)) || (x.house === "Herald Survey (SMH)" && x.year === 1972) || (x.house === "Age Poll (Saulwick)" && /Apr 1975 and 25-26 Oct 1975/.test(x.seen))) {
    x.status = DONE; log.push(`lead: ${x.house} ${x.year ?? ""}`);
  }
}
console.log(log.join("\n") || "nothing to do");
if (apply) for (const [f, d] of [["polls", D], ["poll-wave-facts", F], ["history-polls-2004-2025", H], ["poll-leads", LEADS]]) writeAtomic(`data/${f}.json`, JSON.stringify(d, null, 2) + "\n");
