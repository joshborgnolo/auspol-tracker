#!/usr/bin/env node
/* Six final pre-election polls the store lacked, found 30 December 2026 by checking it against Table 8-2 of Australia at
   the Polls: The National Elections of 1975 (ed. Howard R. Penniman, American Enterprise Institute, 1977, p. 221; PDF page 236),
   which gives each poll's error against a rounded result, from the pollsters' own press releases: poll = result + error.
   Gallup's 1958 and 1963 finals are printed outright in Roy Morgan's December 1975 papers, as is McNair Anderson's 1975 one.
   For the other three no source read gives a fieldwork day, so they carry dateApprox "final": the last poll before that
   election, scored as such, its day shown as unknown. `date` is then only a place in the order, two days before the count.
   The same table's marginal-seat (ASRB 1972, 1974) and capital-city (ANOP 1975) polls are not national: see bootstrap-scoped-polls.mjs.
   Idempotent. node .build/imports/bootstrap-finals-1958-75.mjs [--apply] */
import { readFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";
import { FLOW_ERAS, impliedEraAlp2pp } from "../newtracker/flows.mjs";

const apply = process.argv.includes("--apply");
const read = (f) => JSON.parse(readFileSync(f, "utf8"));
const MORGAN = "https://roymorgan-cms-dev.s3.ap-southeast-2.amazonaws.com/wp-content/uploads/2022/11/";
const RECORD = MORGAN + "14050755/19751202-1.pdf", POLLS_1975 = MORGAN + "14050807/19751201-1.pdf", REVIEW = MORGAN + "14045241/19850901-1.pdf";
const BOOK = "https://www.aei.org/wp-content/uploads/2017/03/Australia-at-the-Polls-1975_text.pdf#page=236";
const BOOK_NAME = "Australia at the Polls: The National Elections of 1975 (American Enterprise Institute, 1977), page 221";
const T = "The book gives each poll's error in whole points against a rounded result, from the pollsters' press releases; the poll is the result plus the error.";

const FINALS = [
  { year: 1958, era: "1955", firm: "Morgan", start: "1958-11-15", date: "1958-11-16", v: [46, 46, 7, 1], url: RECORD, title: "Election Predictions by the Australian Gallup Poll — Roy Morgan Research Centre, December 1975, page 2", publisher: "Roy Morgan",
    note: "Gallup’s final poll, taken the weekend before the election: Liberal-Country 46, Labor 46, DLP 7, others 1, from Roy Morgan’s own record of its election polls. The weekend is counted back from that record and The Canberra Times of 2 December 1972, which say final polls were taken about a week before voting.",
    evidence: "Roy Morgan's December 1975 record prints 1958's final Gallup Poll as L-CP 46, DLP 7, A.L.P. 46, Others 1, beside a semi-final of 46/9/44/1 (the 1-2 November poll). It says each final survey was a week before the election; the Canberra Times of 2 December 1972 (Trove 110623427) says six days. Australia at the Polls (1977), Table 8-2, gives the same shares. No undecided share is printed." },
  { year: 1963, era: "1961", firm: "Morgan", start: "1963-11-23", date: "1963-11-23", v: [44, 49, 6, 1], url: RECORD, title: "Election Predictions by the Australian Gallup Poll — Roy Morgan Research Centre, December 1975, page 2", publisher: "Roy Morgan",
    note: "Gallup’s final poll, taken on 23 November 1963, the day President Kennedy’s assassination was reported in Australia: Liberal-Country 44, Labor 49, DLP 6, others 1, from Roy Morgan’s own record of its election polls.",
    evidence: "Roy Morgan's December 1975 record prints 1963's final Gallup Poll as L-CP 44, DLP 6, A.L.P. 49, Others 1, beside a semi-final of 45/7/47/1 (the 9-10 November poll). Its September 1985 review says the poll was conducted on Saturday 23 November. Australia at the Polls (1977), Table 8-2, gives the same shares. No undecided share is printed." },
  { year: 1972, era: "1969", firm: "ANOP", date: "1972-11-30", v: [43, 49, 5, 3], url: BOOK,
    note: "ANOP’s final poll before the election: Liberal-Country 43, Labor 49, DLP 5, others 3. The fieldwork dates and sample are not known. It re-interviewed undecided and swinging voters up to election eve. The figures are worked out from a 1977 book, which gives each poll’s error to the whole point." },
  { year: 1974, era: "1972", firm: "ANOP", date: "1974-05-16", v: [44, 51, 1, 4], url: BOOK,
    note: "ANOP’s final poll before the election: Liberal-Country 44, Labor 51, DLP 1, others 4. The fieldwork dates and sample are not known. The figures are worked out from a 1977 book, which gives each poll’s error to the whole point." },
  { year: 1974, era: "1972", firm: "McNair Anderson", date: "1974-05-16", v: [43, 52, 1, 4], url: BOOK,
    note: "The Gallup Poll’s final before the election: Liberal-Country 43, Labor 52, DLP 1, others 4. The fieldwork dates and sample are not known. The figures are worked out from a 1977 book, which gives each poll’s error to the whole point.",
    more: " The Papua New Guinea Post-Courier of 17 May 1974 (Trove 250552639) prints an unnamed final poll of Labor 52, Liberal-Country 46, DLP 1 and Australia Party 3. That adds to 102, so its 46 is probably a misprint of this poll's 43; it is not used." },
  { year: 1975, era: "1974", firm: "McNair Anderson", start: "1975-12-06", date: "1975-12-10", published: "1975-12-12", n: 2168, v: [52, 42, 1, 5], url: POLLS_1975, title: "The Polls on the Federal Election, December 1975 — Roy Morgan Research Centre", publisher: "Roy Morgan",
    note: "The Gallup Poll’s final before the election: 2,168 people interviewed on 6 December gave Liberal-NCP 53, Labor 40, DLP 2, others 5. It was revised to 52, 42, 1, and 5 on 12 December, after 156 swinging voters in Sydney and Melbourne were re-interviewed by telephone on 9 and 10 December.",
    evidence: "Roy Morgan's December 1975 paper on the polls prints McNair-Anderson's 6 December survey as L-NCP 53, DLP 2, ALP 40, AP 1, Others 4, and its adjusted figures as 52, 1, 42, 1 and 4, changed on Friday 12 December after telephone re-interviews on 9 and 10 December with 156 people classified as swinging voters; 2,168 were interviewed on 6 December. Australia at the Polls (1977), Table 8-2, scores the adjusted figures." },
];

const D = read("data/polls.json"), L = read("data/final-poll-links.json"), M = read("data/final-poll-methods.json");
const log = [];
for (const f of FINALS) {
  const rows = D.cyclePolls[f.year], [lnp, alp, dlp, oth] = f.v, site = f.firm === "Morgan" ? "Roy Morgan" : f.firm;
  if (lnp + alp + dlp + oth !== 100) throw new Error(`${f.year} ${f.firm}: shares add to ${lnp + alp + dlp + oth}`);
  const evidence = f.evidence || `Table 8-2 of ${BOOK_NAME}. ${T} This one is L-NCP ${lnp}, ALP ${alp}, DLP ${dlp}, Other ${oth}. No fieldwork date, sample, or undecided share is given.${f.more || ""}`;
  if (!rows.some((r) => r.firm === f.firm && r.date === f.date)) {
    const p = { date: f.date, firm: f.firm, lnp, alp, grn: null, onp: null, dem: null, dlp, oth, tpp_lnp: null, tpp_alp: null, tppEra: f.era,
      ...(f.start ? { dateStart: f.start } : { dateApprox: "final" }), ...(f.published ? { published: f.published } : {}), ...(f.n ? { sample: f.n } : {}), url: f.url, sourceNote: f.note };
    p.tpp_alp = Math.round(impliedEraAlp2pp(FLOW_ERAS[f.era], p) * 10) / 10;
    p.tpp_lnp = Math.round((100 - p.tpp_alp) * 10) / 10;
    rows.push(p);
    rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.firm === "Election" ? 1 : b.firm === "Election" ? -1 : 0));
    const k = `${f.year}|${f.firm}`, text = `[${f.date}] ${evidence} 2PP is implied last-election-flows (FLOW_ERAS[${f.era}]).`;
    D.cyclePollBases[k] = D.cyclePollBases[k] ? `${D.cyclePollBases[k]} ${text}` : text;
    log.push(`${f.year} ${f.firm} ${f.date}: L/NP ${lnp}, ALP ${alp}, 2PP ${p.tpp_alp}`);
  }
  const put = (list, entry) => {
    const i = list.findIndex((x) => x.year === f.year && x.firm === site);
    if (i >= 0) { if (JSON.stringify(list[i]) !== JSON.stringify(entry)) list[i] = entry; }
    else { const at = list.findIndex((x) => x.year < f.year); list.splice(at < 0 ? list.length : at, 0, entry); }
  };
  put(L.polls, { year: f.year, firm: site, url: f.url, title: f.title || BOOK_NAME, publisher: f.publisher || "American Enterprise Institute", ...(f.published ? { published: f.published } : {}),
    ...(f.start ? { fieldStart: f.start, fieldEnd: f.date } : {}), ...(f.n ? { n: f.n } : {}), evidence });
  const gallup = f.firm === "Morgan", src = (url, label) => ({ url, label });
  put(M.polls, { year: f.year, firm: site,
    ...(f.year === 1975 ? { mode: null, modeTier: null } : { mode: "Face-to-face", modeTier: "era" }),
    ...(gallup ? { sampling: "Quota sample", samplingTier: "era" } : { sampling: null }), weighting: null, weightingTier: null, methodUrl: gallup ? RECORD : f.year === 1975 ? POLLS_1975 : BOOK,
    evidence: gallup ? "Roy Morgan's December 1975 record says each election survey was about 2,000 personal in-home interviews, and that all Gallup Polls until 1964 were quota samples. It describes the series, not this poll alone."
      : f.year === 1975 ? "Roy Morgan's December 1975 paper says 2,168 people were interviewed on 6 December and 156 re-interviewed by telephone on 9 and 10 December. It doesn't say how the first interviews were done. Table 8-5 of Australia at the Polls (1977) describes McNair Gallup's usual method: about 2,200 people, in clusters of 10 dwellings in census districts in every electorate, voting in a simulated ballot box."
      : f.firm === "ANOP" ? "Table 8-5 of Australia at the Polls (1977) describes ANOP's usual method about 1975: face-to-face questions to about 2,000 electors drawn from the roll. It describes the series, not this poll."
      : "McNair Anderson's polls of 1973 to 1983 were face-to-face (data/poll-eras.json). Table 8-5 of Australia at the Polls (1977) describes its usual method: about 2,200 people, in clusters of 10 dwellings in census districts in every electorate, voting in a simulated ballot box. Neither describes this poll alone.",
    sources: gallup ? [src(RECORD, "Roy Morgan, Dec 1975"), src(REVIEW, "Roy Morgan, Sept 1985")] : f.year === 1975 ? [src(POLLS_1975, "Roy Morgan, Dec 1975"), src(BOOK.replace("236", "238"), "Australia at the Polls, 1977, p. 223")] : [src(BOOK.replace("236", "238"), "Australia at the Polls, 1977, p. 223")] });
}
console.log(log.join("\n") || "no new polls");
if (apply) for (const [f, d] of [["polls", D], ["final-poll-links", L], ["final-poll-methods", M]]) writeAtomic(`data/${f}.json`, JSON.stringify(d, null, 2) + "\n");
