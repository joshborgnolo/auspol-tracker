#!/usr/bin/env node
/* McNair Anderson's Gallup Poll, August 1973 to October 1975, as The Sun-Herald printed it. The store had only July and October 1973 and July 1975;
   the paper repeated the whole run in tables (21 October 1973, 14 April 1974, 23 February 1975, 21 September 1975), read from
   Google's free scans and one ProQuest page saved by hand on 30 December 2026.
   Not added: April 1974 (45/47), which asked about the Senate; early November 1975, whose Coalition share wasn't read.
   Idempotent. node .build/imports/bootstrap-mcnair-1973-75.mjs [--apply] */
import { readFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";
import { FLOW_ERAS, impliedEraAlp2pp } from "../newtracker/flows.mjs";

const apply = process.argv.includes("--apply"), FIRM = "McNair Anderson";
const read = (f) => JSON.parse(readFileSync(`data/${f}.json`, "utf8"));
const g = (id, sjid, pg) => `https://news.google.com/newspapers?id=${id}&sjid=${sjid}&pg=${pg}`;
const OCT73 = "https://auspoltracker.com/poll-articles/McNair-Anderson_Sun-Herald_1973-10-21_page-4.pdf";
const APR74 = g("HPljAAAAIBAJ", "BeUDAAAAIBAJ", "544,3924040"), JUL74 = g("sbEpAAAAIBAJ", "KeUDAAAAIBAJ", "640,9627520");
const FEB75 = g("mfxjAAAAIBAJ", "ZOYDAAAAIBAJ", "480,6364696"), MAR75 = g("O_xjAAAAIBAJ", "m-YDAAAAIBAJ", "736,4200570");
const SEP75 = g("wQRkAAAAIBAJ", "XuYDAAAAIBAJ", "512,4906160");
const pq = (id) => `https://www.proquest.com/docview/${id}`;
const T = { [OCT73]: "The Sun-Herald, 21 October 1973, page 4, table of 1973's Gallup Polls", [APR74]: "The Sun-Herald, 14 April 1974, page 2, table of Gallup Polls since April 1973",
  [FEB75]: "The Sun-Herald, 23 February 1975, page 2, table of Gallup Polls since July 1974", [SEP75]: "The Sun-Herald, 21 September 1975, page 2, table of Gallup Polls since May 1975" };

/* v: L-CP, ALP, DLP, Australia Party, others; null = not printed or not read */
const ROWS = [
  { year: 1974, date: "1973-08-15", v: [44, 47, 4, 4, 1], url: OCT73 },
  { year: 1974, date: "1973-09-15", v: [46, 46, 3, 4, 1], url: OCT73 },
  { year: 1974, date: "1973-11-15", v: [46, 44, 4, 5, 1], url: APR74 },
  { year: 1974, date: "1973-12-15", v: [48, 44, 4, 4, 0], url: APR74, published: "1973-12-21", more: "The Sydney Morning Herald of 21 December 1973 (page 10) prints the same figures." },
  { year: 1974, date: "1974-02-15", v: [46, 44, 4, 5, 1], url: APR74, published: "1974-02-24" },
  { year: 1974, date: "1974-03-15", v: [46, 44, 4, 5, 1], url: APR74 },
  { year: 1974, start: "1974-05-04", date: "1974-05-05", v: [45, 49, null, null, null], url: pq("2525606546"), published: "1974-05-12",
    note: "The Gallup Poll two weeks before the election. The minor parties’ shares have not been read.",
    evidence: "The Sun-Herald, 12 May 1974, page 1, and The Sydney Morning Herald, 13 May 1974, page 11 (ProQuest search extracts): ALP 49, Liberal-Country Party 45, taken 'last weekend'. The Sun-Herald went to press before the weekend of 11-12 May ended, so this is 4-5 May." },
  { year: 1975, start: "1974-07-06", date: "1974-07-14", v: [45.4, 48.6, 1.9, 3.6, 0.5], url: JUL74, published: "1974-07-28",
    evidence: "The Sun-Herald, 28 July 1974, page 25: taken 'during the first two weekends of July'; ALP 48.6, Lib-CP 45.4, Australia Party 3.6, DLP 1.9, others 0.5." },
  { year: 1975, date: "1974-08-15", v: [51, 42, 3, 4, 0], url: FEB75, published: "1974-08-18" },
  { year: 1975, date: "1974-09-15", v: [51, 42, 2, 3, 2], url: FEB75 },
  { year: 1975, date: "1974-10-15", v: [52, 41, 3, 4, 0], n: 2044, url: FEB75, more: "The Sun-Herald of 27 October 1974 (page 25) reports another question from the same poll: 2,044 people aged 16 and over, in the first two weeks of October." },
  { year: 1975, date: "1974-11-15", v: [55, 39, 2, 3, 1], url: FEB75 },
  { year: 1975, date: "1974-12-15", v: [54, 39, 3, 3, 1], url: FEB75 },
  { year: 1975, start: "1975-02-08", date: "1975-02-16", v: [50, 43, 2, 4, 1], url: FEB75, published: "1975-02-23", more: "The report says it was taken 'last weekend and the previous weekend'." },
  { year: 1975, date: "1975-03-15", v: [50, 42, null, null, null], url: MAR75, published: "1975-03-16",
    note: "The Gallup Poll for March 1975. The report gave only Labor and the Coalition.",
    evidence: "The Sun-Herald, 16 March 1975, page 2: 'if an election were held now, Labor would poll only 42 per cent of the votes and the Liberal-Country Party 50 per cent'." },
  { year: 1975, date: "1975-05-15", v: [53, 41, 2, 3, 1], url: SEP75 },
  { year: 1975, date: "1975-06-15", v: [51, 41, 3, 4, 1], url: SEP75 },
  { year: 1975, date: "1975-07-15", v: [54, 39, 3, 3, 1], url: SEP75, replaces: true },
  { year: 1975, date: "1975-08-15", v: [57, 35, 3, 4, 1], url: SEP75, published: "1975-08-17" },
  { year: 1975, start: "1975-09-06", date: "1975-09-14", v: [57, 35, 3, 4, 1], url: SEP75, published: "1975-09-21", more: "The report says it was taken 'nation-wide over the first two weekends of September'." },
  { year: 1975, date: "1975-10-15", v: [55, 38, null, null, null], url: pq("2525653391"), published: "1975-10-19",
    note: "The Gallup Poll for October 1975. The minor parties’ shares have not been read.",
    evidence: "The Sun-Herald, 19 October 1975, pages 1 and 2 (ProQuest search extracts): Labor 'would have received 38 per cent of the total vote compared with the Liberal-NCP coalition's 55 per cent'." },
];
const D = read("polls"), LEADS = read("poll-leads"), log = [], r1 = (x) => Math.round(x * 10) / 10;
const month = (d) => new Date(d).toLocaleString("en-AU", { month: "long", year: "numeric", timeZone: "UTC" });
for (const r of ROWS) {
  const [lnp, alp, dlp, ap, others] = r.v, full = dlp != null, era = r.year === 1974 ? "1972" : "1974", rows = D.cyclePolls[r.year], approx = !r.start;
  if (full && Math.abs(r1(lnp + alp + dlp + ap + others) - 100) > 1) throw new Error(`${r.date}: shares don't add to 100`);
  const p = { date: r.date, firm: FIRM, ...(r.start ? { dateStart: r.start } : {}), ...(approx ? { dateApprox: "month" } : {}), ...(r.published ? { published: r.published } : {}),
    lnp, alp, grn: null, onp: null, dem: null, dlp, oth: full ? r1(ap + others) : null, tpp_lnp: null, tpp_alp: null, ...(full ? { tppEra: era } : { primaryOnly: true }), ...(r.n ? { sample: r.n } : {}), url: r.url,
    sourceNote: r.note || `The Gallup Poll for ${month(r.date)}, from The Sun-Herald. Others include the Australia Party, on ${ap}%.` };
  if (full) { p.tpp_alp = r1(impliedEraAlp2pp(FLOW_ERAS[era], p)); p.tpp_lnp = r1(100 - p.tpp_alp); }
  const i = rows.findIndex((x) => x.firm === FIRM && x.date === r.date);
  if (i < 0) { rows.push(p); log.push(`${r.date}: L-CP ${lnp}, ALP ${alp}, 2PP ${p.tpp_alp}`); }
  else if (r.replaces && rows[i].primaryOnly) { p.sources = [{ label: "Papua New Guinea Post-Courier, 25 July 1975", url: rows[i].url }]; rows[i] = p; log.push(`${r.date}: minor parties added`); }
  rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.firm === "Election" ? 1 : b.firm === "Election" ? -1 : 0));
  const k = `${r.year}|${FIRM}`, line = `[${r.date}] ${r.evidence || `${T[r.url]}: ALP ${alp}, L-CP ${lnp}, DLP ${dlp}, Australia Party ${ap}, others ${others}.`}${r.more ? ` ${r.more}` : ""}${full ? ` 2PP is implied last-election-flows (FLOW_ERAS[${era}]).` : ""}`;
  if (D.cyclePollBases[k] && typeof D.cyclePollBases[k] !== "string") throw new Error(`${k}: the basis is not a note`);
  if (!D.cyclePollBases[k]?.includes(line)) D.cyclePollBases[k] = D.cyclePollBases[k] ? `${D.cyclePollBases[k]} ${line}` : line;
}
const list = Array.isArray(LEADS) ? LEADS : LEADS.leads || Object.values(LEADS).find(Array.isArray);
const lead = (house, year, patch) => { const x = list.find((y) => y.house === house && String(y.year) === String(year)); if (!x) throw new Error(`no lead ${year} ${house}`); if (x.status !== patch.status) { Object.assign(x, patch); log.push(`lead ${year} ${house}`); } };
lead("Count of the polls taken", "1974-77", { why: "The Sun-Herald's tables settled McNair Anderson's run: we now list 17 of its 20 for 1974-75. Its table of 21 August 1977 prints five for 1976, all listed. None of ANOP's of 1976 and early 1977 is listed",
  status: "open: McNair Anderson for April 1975 (The Sun-Herald, 20 April 1975, page 24) and early November 1975 (16 November 1975, page 4; Labor 44); the minor parties for 4-5 May 1974 (12 May 1974, page 1) and October 1975 (19 October 1975, page 2). ProQuest's Herald and Age carry no ANOP national figure for 1976 or early 1977" });
lead("Spectrum (The Australian), '2 March'", 1983, { status: "open: The Age of 5 March 1983 (page 14, ProQuest 2521211801, search extract) says a last Spectrum poll was in The Australian that day, with a figure of 50 per cent, against '51-37' the weekend before. So there was a final poll we don't list; the page gives its figures" });
lead("Ramis Corporation (Sunday Age)", 1993, { why: "300 people in Sydney and Melbourne on Friday 26 February 1993 (The Sun-Herald, 28 February 1993, page 8, NewsBank 11BC577FD52E5148); its polls of 14 February and 7 March were of four marginal seats", status: "settled: not a national poll" });
for (const x of [{ year: 1974, house: "McNair Anderson, April 1974", fieldwork: "30-31 Mar and 6-7 Apr 1974", published: "1974-04-14", seen: "ALP 45, L-CP 47, DLP 3, Australia Party 5; 1,907 people", source: APR74, why: "It asked how people would vote for the Senate, not the House", status: "settled: not listed as House voting intention" }])
  if (!list.some((y) => y.house === x.house)) { list.push(x); log.push(`lead ${x.house}`); }
console.log(log.join("\n") || "nothing to do");
if (apply) for (const [f, d] of [["polls", D], ["poll-leads", LEADS]]) writeAtomic(`data/${f}.json`, JSON.stringify(d, null, 2) + "\n");
