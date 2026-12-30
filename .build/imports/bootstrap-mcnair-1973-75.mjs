#!/usr/bin/env node
/* McNair Anderson's Gallup Poll, August 1973 to October 1975, as The Sun-Herald printed it. The store had only July and October 1973 and July 1975;
   the paper repeated the whole run in tables (21 October 1973, 14 April 1974, 23 February 1975, 21 September 1975), read from
   Google's free scans and ProQuest pages saved by hand on 30 December 2026. The same pages give McNair Anderson's approval ratings.
   Also Spectrum's last poll of 1983, from The Age of 5 March 1983 and The Bulletin of 15 March 1983.
   Not added: April 1974 (45/47), which asked about the Senate; ANOP's 13-14 October 1980, of which only a two-party figure is known.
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
  { year: 1974, start: "1974-05-04", date: "1974-05-05", v: [45, 49, 1, 3, 2], n: 2020, url: pq("2525606546"), scan: "McNair-Anderson_Sun-Herald_1974-05-12_page-1.pdf", published: "1974-05-12",
    evidence: "The Sun-Herald, 12 May 1974, page 1: 2,020 people aged 18 and over in every electorate but the Northern Territory, on 'the first weekend in May'; ALP 49, Lib-CP 45, DLP 1, Australia Party 3, others 2." },
  { year: 1975, start: "1974-07-06", date: "1974-07-14", v: [45.4, 48.6, 1.9, 3.6, 0.5], url: JUL74, published: "1974-07-28",
    evidence: "The Sun-Herald, 28 July 1974, page 25: taken 'during the first two weekends of July'; ALP 48.6, Lib-CP 45.4, Australia Party 3.6, DLP 1.9, others 0.5." },
  { year: 1975, date: "1974-08-15", v: [51, 42, 3, 4, 0], url: FEB75, published: "1974-08-18" },
  { year: 1975, date: "1974-09-15", v: [51, 42, 2, 3, 2], url: FEB75 },
  { year: 1975, date: "1974-10-15", v: [52, 41, 3, 4, 0], n: 2044, url: FEB75, more: "The Sun-Herald of 27 October 1974 (page 25) reports another question from the same poll: 2,044 people aged 16 and over, in the first two weeks of October." },
  { year: 1975, date: "1974-11-15", v: [55, 39, 2, 3, 1], url: FEB75 },
  { year: 1975, date: "1974-12-15", v: [54, 39, 3, 3, 1], url: FEB75 },
  { year: 1975, start: "1975-02-08", date: "1975-02-16", v: [50, 43, 2, 4, 1], url: FEB75, published: "1975-02-23", more: "The report says it was taken 'last weekend and the previous weekend'." },
  { year: 1975, date: "1975-03-15", v: [50, 42, null, null, 8], url: MAR75, published: "1975-03-16",
    note: "The Gallup Poll for March 1975. Others include the DLP and the Australia Party, which the report didn’t separate.",
    evidence: "The Sun-Herald, 16 March 1975, page 2: Labor 42, Liberal-Country Party 50. Its table of 20 April 1975 (page 24) adds 8 for all others." },
  { year: 1975, date: "1975-04-15", v: [49, 44, 3, 3, 1], n: 2000, url: pq("2526033549"), scan: "McNair-Anderson_Sun-Herald_1975-04-20_page-24.pdf", published: "1975-04-20",
    evidence: "The Sun-Herald, 20 April 1975, page 24: 'exactly 2000 people aged 16 and over'; ALP 44, Lib-CP 49, Australia Party 3, DLP 3, others 1." },
  { year: 1975, date: "1975-05-15", v: [53, 41, 2, 3, 1], url: SEP75 },
  { year: 1975, date: "1975-06-15", v: [51, 41, 3, 4, 1], url: SEP75 },
  { year: 1975, date: "1975-07-15", v: [54, 39, 3, 3, 1], url: SEP75, replaces: true },
  { year: 1975, date: "1975-08-15", v: [57, 35, 3, 4, 1], url: SEP75, published: "1975-08-17" },
  { year: 1975, start: "1975-09-06", date: "1975-09-14", v: [57, 35, 3, 4, 1], url: SEP75, published: "1975-09-21", more: "The report says it was taken 'nation-wide over the first two weekends of September'." },
  { year: 1975, was: "1975-10-15", start: "1975-10-04", date: "1975-10-12", v: [55, 38, 3, 3, 1], n: 1968, url: pq("2525653391"), scan: "McNair-Anderson_Sun-Herald_1975-10-19_page-2.pdf", published: "1975-10-19",
    evidence: "The Sun-Herald, 19 October 1975, page 2: 1,968 people aged 18 and over, 'the first two weekends in October'; ALP 38, Lib-NCP 55, Australia Party 3, DLP 3, others 1. All but 5% recorded a formal vote." },
  { year: 1975, start: "1975-11-01", date: "1975-11-09", v: [48, 44, 3, 3, 2], n: 2057, url: pq("2525723177"), scan: "McNair-Anderson_Sun-Herald_1975-11-16_page-4.pdf", published: "1975-11-16",
    evidence: "The Sun-Herald, 16 November 1975, page 4: 2,057 people aged 16 and over, 'last weekend and the previous weekend', just before the dismissal; ALP 44, Lib-NCP 48, Australia Party 3, DLP 3, others 2." },
];
const D = read("polls"), LEADS = read("poll-leads"), F = read("poll-wave-facts"), FL = read("final-poll-links"), FM = read("final-poll-methods"), FB = read("final-poll-bases"), log = [], r1 = (x) => Math.round(x * 10) / 10;
const month = (d) => new Date(d).toLocaleString("en-AU", { month: "long", year: "numeric", timeZone: "UTC" });
for (const r of ROWS) {
  const [lnp, alp, dlp, ap, others] = r.v, full = dlp != null, era = r.year === 1974 ? "1972" : "1974", rows = D.cyclePolls[r.year], approx = !r.start;
  if (full && Math.abs(r1(lnp + alp + dlp + ap + others) - 100) > 1) throw new Error(`${r.date}: shares don't add to 100`);
  const p = { date: r.date, firm: FIRM, ...(r.start ? { dateStart: r.start } : {}), ...(approx ? { dateApprox: "month" } : {}), ...(r.published ? { published: r.published } : {}),
    lnp, alp, grn: null, onp: null, dem: null, dlp, oth: full ? r1(ap + others) : others, tpp_lnp: null, tpp_alp: null, ...(full ? { tppEra: era } : { primaryOnly: true }), ...(r.n ? { sample: r.n } : {}), url: r.url,
    ...(r.scan ? { sources: [{ label: "Self-hosted article PDF", url: `https://auspoltracker.com/poll-articles/${r.scan}`, publisher: "Sun-Herald" }] } : {}),
    sourceNote: r.note || `The Gallup Poll for ${month(r.date)}, from The Sun-Herald. Others include the Australia Party, on ${ap}%.` };
  if (full) { p.tpp_alp = r1(impliedEraAlp2pp(FLOW_ERAS[era], p)); p.tpp_lnp = r1(100 - p.tpp_alp); }
  if (r.replaces) p.sources = [{ label: "Papua New Guinea Post-Courier, 25 July 1975", url: "https://trove.nla.gov.au/newspaper/article/250392148" }];
  const i = rows.findIndex((x) => x.firm === FIRM && (x.date === r.date || x.date === r.was));
  if (i < 0) { rows.push(p); log.push(`${r.date}: L-CP ${lnp}, ALP ${alp}, 2PP ${p.tpp_alp}`); }
  else if (JSON.stringify(rows[i]) !== JSON.stringify(p)) { rows[i] = p; log.push(`${r.date}: updated, L-CP ${lnp}, ALP ${alp}, 2PP ${p.tpp_alp}`); }
  rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.firm === "Election" ? 1 : b.firm === "Election" ? -1 : 0));
  const k = `${r.year}|${FIRM}`, line = `[${r.date}] ${r.evidence || `${T[r.url]}: ALP ${alp}, L-CP ${lnp}, DLP ${dlp}, Australia Party ${ap}, others ${others}.`}${r.more ? ` ${r.more}` : ""}${full ? ` 2PP is implied last-election-flows (FLOW_ERAS[${era}]).` : ""}`;
  if (D.cyclePollBases[k] && typeof D.cyclePollBases[k] !== "string") throw new Error(`${k}: the basis is not a note`);
  const kept = (D.cyclePollBases[k] || "").split(/ (?=\[\d{4}-\d\d-\d\d\])/).filter((s) => s && !s.startsWith(`[${r.date}]`) && !(r.was && s.startsWith(`[${r.was}]`)) || s === line);
  D.cyclePollBases[k] = kept.includes(line) ? kept.join(" ") : [...kept, line].join(" ");
}
/* approve, disapprove, undecided: Whitlam, then Snedden (to March 1975) or Fraser */
const NOV75 = "The Sun-Herald, 16 November 1975, page 4, tables of each leader's scores", APPROVAL = [
  ["1974-07-14", [55, 39, 6]], ["1974-09-15", [45, 48, 7]], ["1974-10-15", [44, 51, 5]], ["1974-12-15", [39, 56, 5]],
  ["1975-02-16", [44, 50, 6], [36, 55, 9], "The Sun-Herald, 23 February 1975, page 2"], ["1975-03-15", [42, 52, 6], [31, 61, 8], "The Sun-Herald, 20 April 1975, page 24"],
  ["1975-04-15", [47, 46, 7], [47, 15, 38]], ["1975-05-15", [41, 54, 5], [55, 21, 24]], ["1975-07-15", [34, 61, 5], [64, 20, 16]], ["1975-08-15", [32, 63, 5], [59, 26, 15]],
  ["1975-09-14", [35, 62, 3], [59, 31, 10]], ["1975-10-12", [37, 59, 4], [54, 34, 12]], ["1975-11-09", [42, 53, 5], [34, 60, 6]] ];
const csvPath = "data/newspapers-leader-ratings.csv", q = (s) => `"${s.replace(/"/g, '""')}"`;
let csv = readFileSync(csvPath, "utf8");
for (const [date, pm, opp, src = NOV75] of APPROVAL) {
  const poll = D.cyclePolls[1975].find((x) => x.firm === FIRM && x.date === date), ca = D.cycleApproval[1974];
  if (!ca.some((r) => r.firm === FIRM && r.date === date)) {
    ca.push({ date, firm: FIRM, pmNet: pm[0] - pm[1], oppNet: opp ? opp[0] - opp[1] : null, pmPpm: null, oppPpm: null, ...(poll.dateApprox ? { dateApprox: "month" } : {}) });
    ca.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)); log.push(`approval ${date}`);
  }
  for (const [who, role, v] of [["gough_whitlam", "pm", pm], [date < "1975-03-21" ? "billy_snedden" : "malcolm_fraser", "opposition", opp]]) {
    if (!v || csv.includes(`\n${date},${who},${role},approve-disapprove,${v.join(",")},`)) continue;
    const id = src === NOV75 ? "2525723177" : src.includes("April") ? "2526033549" : "2525613666";
    csv += [date, who, role, "approve-disapprove", ...v, "all voters", poll.sample || "", "McNair Anderson (Gallup)", poll.dateApprox ? "printed-month" : "printed",
      q(`Approval of the leader: ${v[0]} approve, ${v[1]} disapprove, ${v[2]} undecided; The Gallup Poll (Australian Public Opinion Polls, the McNair Anderson house). ${src}`), id, pq(id)].join(",") + "\n";
  }
}
/* Spectrum's last poll of 1983 */
{ const rows = D.cyclePolls[1983], AGE = "https://www.newspapers.com/image/122129713/", BULL = "https://nla.gov.au/nla.obj-1604878659";
  const p = { date: "1983-03-02", firm: "Spectrum", published: "1983-03-05", lnp: 42, alp: 52, grn: null, onp: null, dem: 5, dlp: null, oth: 1, tpp_lnp: null, tpp_alp: null, tppEra: "1980", url: BULL,
    sources: [{ label: "The Age, 5 March 1983, page 14", url: AGE }],
    sourceNote: "Spectrum’s last poll before the election, by telephone on the Wednesday night, for The Australian. These are The Bulletin’s figures, which add to 100. The Age gave Labor 50 and the Government 40, before undecided voters were shared out." };
  p.tpp_alp = r1(impliedEraAlp2pp(FLOW_ERAS["1980"], p)); p.tpp_lnp = r1(100 - p.tpp_alp);
  const had = rows.findIndex((x) => x.firm === p.firm && x.date === p.date);
  if (had >= 0) rows[had] = p; else { rows.push(p); log.push(`1983 Spectrum 2PP ${p.tpp_alp}`); }
  // The Age's page prints the two before it as well, and the Herald of 4 March the poll of 27 February
  for (const [date, sources] of [["1983-02-23", p.sources], ["1983-02-27", [{ label: "The Sydney Morning Herald, 4 March 1983, page 2", url: "https://auspoltracker.com/poll-articles/Polls_SMH_1983-03-04_page-2.pdf" }, ...p.sources]]]) {
    const r = rows.find((x) => x.firm === "Spectrum" && x.date === date);
    r.sources = [...(r.sources || []), ...sources.filter((q) => !(r.sources || []).some((y) => y.url === q.url))];
  }
  rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.firm === "Election" ? 1 : b.firm === "Election" ? -1 : 0));
  const k = "1983|Spectrum", line = "[1983-03-02] The Age, 5 March 1983, page 14: the latest Spectrum poll, in that day's Australian, was taken on Wednesday night and had the ALP on 50 and the Government on 40. The Bulletin, 15 March 1983, prints it as a telephone survey of 2 March with ALP 52, L-NCP 42, Democrats 5, others 1; 50 and 40 come to that with about 4% undecided shared out. 2PP is implied last-election-flows (FLOW_ERAS[1980]).";
  if (!D.cyclePollBases[k].includes(line)) D.cyclePollBases[k] += ` ${line}`;
  const end = "1983-03-02"; if (!F.waves.some((w) => w.house === "Spectrum" && w.end === end && w.field === "mode")) { F.waves.push({ house: "Spectrum", end, field: "mode", value: "Telephone" }); F.waves.sort((a, b) => a.house.localeCompare(b.house) || a.end.localeCompare(b.end) || a.field.localeCompare(b.field)); }
  const at = (x) => x.polls.findIndex((y) => y.year === 1983 && y.firm === "Spectrum");
  FL.polls[at(FL)] = { year: 1983, firm: "Spectrum", url: AGE, title: "Labor remains the poll favorite — The Age, 5 March 1983, page 14", publisher: "The Age", published: "1983-03-05", fieldStart: end, fieldEnd: end,
    undecided: "The Age prints Labor 50 and the Government 40. The Bulletin’s figures (52, 42, 5, and 1) add to 100, so the undecided have been shared out; how isn’t stated.",
    evidence: "The Age of 5 March 1983 (page 14): 'The latest Spectrum poll, published in today's Australian, shows a 50 per cent vote for the ALP and 40 per cent for the Government. The poll was taken on Wednesday night.' The Bulletin of 15 March 1983 prints the same telephone poll of 2 March as ALP 52, L-NCP 42, Democrats 5, others 1. No sample is printed. Spectrum's wave of 27 February (2,000 people, 49 to 39) stays on file.", corroboration: BULL };
  FM.polls[at(FM)] = { year: 1983, firm: "Spectrum", mode: "Telephone", modeTier: "stated", sampling: null, weighting: null, weightingTier: null, methodUrl: BULL,
    evidence: "The Bulletin's 15 March 1983 post-election comparison identifies an Australian telephone survey conducted on 2 March, with ALP 52, L-NCP 42, Democrats 5 and Others 1. The Age of 5 March 1983 dates the poll to Wednesday night, 2 March. Neither gives a sample size, selection design or weighting.",
    sources: [{ url: AGE, label: "The Age, 5 Mar 1983" }, { url: BULL, label: "Bulletin, 15 Mar 1983 (2 Mar Spectrum telephone poll)" }] };
  const b = at(FB); if (b >= 0) FB.polls.splice(b, 1);
}
const list = Array.isArray(LEADS) ? LEADS : LEADS.leads || Object.values(LEADS).find(Array.isArray);
const lead = (house, year, patch) => { const x = list.find((y) => y.house === house && String(y.year) === String(year)); if (!x) throw new Error(`no lead ${year} ${house}`); if (x.status !== patch.status) { Object.assign(x, patch); log.push(`lead ${year} ${house}`); } };
lead("Count of the polls taken", "1974-77", { why: "The Sun-Herald's tables settled McNair Anderson's run: we now list 19 of its 20 for 1974-75, every month its tables print. Its table of 21 August 1977 prints five for 1976, all listed. None of ANOP's of 1976 and early 1977 is listed",
  status: "open: ANOP of 1976 and early 1977. ProQuest's Herald and Age carry no national figure for it. The book's twentieth McNair Anderson poll of 1974-75 and sixth of 1976 are in none of the paper's tables" });
lead("Spectrum (The Australian), '2 March'", 1983, { why: "The Age of 5 March 1983 (page 14) dates it to Wednesday night, 2 March, with Labor 50 and the Government 40", status: "FILED 2026-12-30 as Spectrum's last poll of 1983" });
lead("ANOP (marginal seats, second wave)", 1980, { seen: "Two-party Labor 53.5, Liberal-NCP 46.5 in the 15 marginal seats, up 1.5 in two weeks (The Sydney Morning Herald, 17 October 1980, page 1)", why: "no first preferences are printed", status: "open: first preferences need The Australian Financial Review of 17 October 1980" });
lead("Spectrum (The Australian)", 1980, { status: "open: needs The Australian of 6 and 15 October 1980. Murray Goot (The Sydney Morning Herald, 30 October 1980, page 7) says it was national and by telephone, and had so many undecided that it was hard to call right or wrong; he gives no figures" });
lead("Ramis Corporation (Sunday Age)", 1993, { why: "300 people in Sydney and Melbourne on Friday 26 February 1993 (The Sun-Herald, 28 February 1993, page 8, NewsBank 11BC577FD52E5148); its polls of 14 February and 7 March were of four marginal seats", status: "settled: not a national poll" });
for (const x of [{ year: 1974, house: "McNair Anderson, April 1974", fieldwork: "30-31 Mar and 6-7 Apr 1974", published: "1974-04-14", seen: "ALP 45, L-CP 47, DLP 3, Australia Party 5; 1,907 people", source: APR74, why: "It asked how people would vote for the Senate, not the House", status: "settled: not listed as House voting intention" }])
  if (!list.some((y) => y.house === x.house)) { list.push(x); log.push(`lead ${x.house}`); }
console.log(log.join("\n") || "nothing to do");
if (apply) {
  for (const [f, d] of [["polls", D], ["poll-leads", LEADS], ["poll-wave-facts", F], ["final-poll-links", FL], ["final-poll-methods", FM], ["final-poll-bases", FB]]) writeAtomic(`data/${f}.json`, JSON.stringify(d, null, 2) + "\n");
  writeAtomic(csvPath, csv);
}
