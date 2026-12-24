#!/usr/bin/env node
/* The 19 Morgan voting polls of 1983-84 that The Bulletin printed and the site lacked, added by request on
   25 December 2026. Each figure was read on the scan of the page, and all but one agree with the aeforecasts file
   (poll-data-fed.csv, which has Labor 51 for 10/17 December 1983 where The Bulletin prints 52, and adds to 99).
   Writes data/polls.json, .build/later-gallup-voting-sources.json, and the articles' addresses.json and public.txt.
   Idempotent. node .build/imports/add-morgan-bulletin-1983-84.mjs */
import fs from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";
import { FLOW_ERAS, impliedEraAlp2pp } from "../newtracker/flows.mjs";

const nla = (id) => `https://nla.gov.au/nla.obj-${id}`;
/* the page we host for each issue: its address at the National Library (the article where we know it, or the issue and
   the page number), and the saved packet its words are quoted from */
const ISSUES = {
  "1983-02-15": { at: 1314273548, packet: 1314273548, page: 23 },
  "1983-05-03": { at: 1932036843, packet: 1923534194 },
  "1983-05-31": { at: 1312369871, packet: 1312369871, page: 23 },
  "1983-07-05": { at: 1314392584, packet: 1314392584 },
  "1983-08-02": { at: 1639525856, packet: 1401699600 },
  "1983-09-13": { at: 1940474231, packet: 1923509119 },
  "1983-10-11": { at: 1652289576, packet: 1453497372 },
  "1983-11-22": { at: 1605076262, packet: 1314073794 },
  "1984-01-10": { at: 1647608190, packet: 1453622183 },
  "1984-02-28": { at: 1607609880, packet: 1315483362 },
  "1984-03-27": { at: 1608348620, packet: 1315862696 },
  "1984-05-22": { at: 1613728070, packet: 1323663064 },
  "1984-06-05": { at: 1613220987, packet: 1323778776 },
  "1984-08-14": { at: 1768793357, packet: 1768793357 },
  "1984-10-02": { at: 1504841560, packet: 1504841560 },
  "1984-10-23": { at: 1505163419, packet: 1505163419 },
  "1984-11-06": { at: 1707943665, packet: 1505582795 },
  "1984-11-27": { at: 1505859240, packet: 1505859240, page: 27 },
};
/* end, start, Labor, Coalition, Democrats, others, sample, issue we host, the row's words there, and
   first: the earlier issue that first printed it, where the page we host is a later table */
const POLLS = [
  ["1983-01-29", "1983-01-22", 48, 43, 7, 2, 1808, "1983-02-15", "January 22/29 48 43 7 2", { packet: 1311899419, basis: "The Bulletin's table of 19 April 1983, columns ALP, L-NP, Democrats, others. The issue of 15 February, which first printed the poll, puts the Coalition first: Jan 22/29 43 48 7 2" }],
  ["1983-02-13", "1983-02-12", 52, 41, 5, 2, null, "1983-05-03", "February 12/13 52 41 5 2", { firstUnseen: true, note: "Read from The Bulletin's later tables; the issue that first printed this poll hasn't been found. Its tables of 31 May and 7 June 1983 slip a line and give this poll the figures of 19–20 February (Labor 52, Coalition 42); five others print it as here." }],
  ["1983-04-16", "1983-04-09", 56, 37, 5, 2, 1878, "1983-05-03", "April 9/16 56 37 5 2"],
  ["1983-05-14", "1983-05-07", 55, 38, 5, 2, 2029, "1983-05-31", "May 7/14 55 38 5 2"],
  ["1983-06-18", "1983-06-11", 52, 40, 6, 2, 2290, "1983-07-05", "June 11/18 52 40 6 2"],
  ["1983-07-16", "1983-07-09", 51, 42, 5, 2, 1972, "1983-08-02", "Jul 9/16 51 42 5 2"],
  ["1983-08-21", "1983-08-20", 50, 43, 5, 2, 1057, "1983-09-13", "August 20/21 50 43 5 2"],
  ["1983-09-24", "1983-09-17", 51, 42, 5, 2, 2106, "1983-10-11", "Sept 17/24 51 42 5 2"],
  ["1983-10-22", "1983-10-15", 51, 42, 5, 2, 1789, "1983-11-22", "Oct 15/22 51 42 5 2", { first: ["1983-11-08", 1605041615] }],
  ["1983-12-17", "1983-12-10", 52, 41, 5, 2, 2193, "1984-01-10", "Dec 10/17 52 41 5 2"],
  ["1984-02-11", "1984-02-04", 57, 37, 4, 2, 2143, "1984-02-28", "Feb 4/11 57 37 4 2"],
  ["1984-03-10", "1984-03-03", 55, 39, 5, 1, 2809, "1984-03-27", "March 3/10 55 39 5 1"],
  ["1984-04-21", "1984-04-14", 55, 39, 3, 3, 1628, "1984-05-22", "April 14/21 55 39 3 3", { first: ["1984-05-08", 1609025007] }],
  ["1984-05-19", "1984-05-12", 54, 39, 5, 2, 2070, "1984-06-05", "May 12/19 54 39 5 2"],
  ["1984-07-14", "1984-07-07", 51, 42, 4, 3, 2034, "1984-08-14", "July 7/14 51 42 4 3", { first: ["1984-07-31", 1705683386] }],
  ["1984-09-16", "1984-09-15", 51, 42, 5, 2, 1012, "1984-10-02", "Sept 15/16 51 42 5 2"],
  ["1984-10-07", "1984-10-06", 55, 37, 5, 3, 1109, "1984-10-23", "Oct 6/7 55 37 5 3"],
  ["1984-10-21", "1984-10-20", 50, 41, 5, 4, 1397, "1984-11-06", "Oct 20/21 50 41 5 4"],
  ["1984-11-11", "1984-11-10", 53, 38, 5, 4, null, "1984-11-27", "Nov 10/11 53 38 5 4"],
];
const COLUMNS = "The Bulletin's House of Representatives table, columns ALP, L-NP, Democrats, others";
const read = (f) => JSON.parse(fs.readFileSync(f, "utf8")), byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
const pdf = (issue) => `Morgan_Bulletin_${issue}.pdf`;

const D = read("data/polls.json"), S = read(".build/later-gallup-voting-sources.json");
let added = 0;
for (const [date, dateStart, alp, lnp, dem, oth, sample, issue, quote, more = {}] of POLLS) {
  const closing = date <= "1983-03-05" ? "1983" : "1984", era = closing === "1983" ? "1980" : "1983";
  const rows = D.cyclePolls[closing];
  if (!rows.some((r) => r.firm === "Morgan" && r.date === date)) {
    const row = { date, dateStart, firm: "Morgan", lnp, alp, grn: null, onp: null, dem, dlp: null, oth, ...(sample ? { sample } : {}), tppEra: era };
    const tpp = Math.round(impliedEraAlp2pp(FLOW_ERAS[era], row) * 10) / 10;
    delete row.tppEra;
    rows.splice(rows.findIndex((r) => r.date > date), 0, { ...row, tpp_lnp: Math.round((100 - tpp) * 10) / 10, tpp_alp: tpp, tppEra: era });
    added++;
  }
  const host = ISSUES[issue], [firstDate, firstId] = more.first || [issue, host.at];
  const wave = {
    cycle: era, date, firm: "Morgan", alp, lnp, oth, dem, dlp: null, sample, dateStart, published: null,
    source: { articleId: `nla.obj-${firstId}`, url: nla(firstId), title: "The Bulletin, Morgan Gallup Poll column", publisher: "The Bulletin", published: firstDate,
      ...(more.firstUnseen ? { laterTable: true } : {}), ...(!more.first && host.page ? { page: host.page } : {}), pdf: null, html: null },
    ourCopy: { file: pdf(issue), published: issue, url: nla(host.at) },
    relation: "printed", note: more.note || null,
    evidence: [{ quote, check: { alp, lnp, dem, oth }, basis: more.basis || COLUMNS, packet: `nla.obj-${more.packet || host.packet}` }],
  };
  const at = S.waves.findIndex((w) => w.cycle === era && w.date === date && w.firm === "Morgan");
  if (at >= 0) S.waves[at] = wave; else S.waves.push(wave);
}
S.waves.sort((a, b) => a.cycle - b.cycle || byDate(a, b));
const NOTE = " [25 Dec 2026] The waves the mirror held and this table lacked were added from The Bulletin's own pages (.build/later-gallup-voting-sources.json).";
for (const c of ["1983", "1984"]) if (!D.cyclePollBases[`${c}|Morgan`].includes(NOTE)) D.cyclePollBases[`${c}|Morgan`] += NOTE;

const addrFile = ".build/poll-articles/addresses.json", pubFile = ".build/poll-articles/public.txt";
const addresses = read(addrFile);
let open = fs.readFileSync(pubFile, "utf8").trimEnd().split("\n");
for (const [issue, h] of Object.entries(ISSUES)) {
  addresses[pdf(issue)] = nla(h.at);
  const dates = POLLS.filter((p) => p[7] === issue).map((p) => p[0]);
  open = open.filter((l) => !l.startsWith(pdf(issue)));
  open.push(`${pdf(issue)}  # beside the National Library's page by request, 25 December 2026, for the poll${dates.length > 1 ? "s" : ""} ${dates.join(" and ")} Morgan`);
}
const key = (s) => s.split("  #")[0], sorted = (a) => a.sort((x, y) => (key(x) < key(y) ? -1 : 1));
writeAtomic(addrFile, JSON.stringify(Object.fromEntries(sorted(Object.keys(addresses)).map((k) => [k, addresses[k]])), null, 1) + "\n");
writeAtomic(pubFile, sorted(open).join("\n") + "\n");
writeAtomic(".build/later-gallup-voting-sources.json", JSON.stringify(S, null, 2) + "\n");
writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
console.log(`${added} polls added; ${S.waves.length} waves in the evidence file; ${open.length} public scans`);
