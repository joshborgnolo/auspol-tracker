import { readFileSync, mkdirSync, writeFileSync, existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { applyMorganFinalCorrections } from "./morgan-final-corrections.mjs";
import { writeAtomic } from "./atomic-write.mjs";

export const FINAL_CORRECTIONS = [
  {
    bucket: "2013", firm: "Lonergan", dateBefore: "2013-09-03", date: "2013-09-05",
    patch: { alp: 34 },
    reason: "The Guardian's Lonergan-supplied report and graphic give Labor 34 on 4–5 September, not 35 on 3 September.",
    sources: [
      "https://www.theguardian.com/world/2013/sep/06/two-party-preferred-vote-narrows",
      "https://i.guim.co.uk/img/static/sys-images/Guardian/Pix/pictures/2013/9/6/1378450245200/2138cd34-234a-46ad-b036-3d6a79741745-bestSizeAvailable.jpeg?width=1200",
      "https://www.pollbludger.net/2013/09/06/galaxy-and-reachtel-53-47-essential-research-52-48/",
    ],
  },
  {
    bucket: "2013", firm: "ReachTEL", dateBefore: "2013-09-05", date: "2013-09-05",
    patch: { oth: 12.7 },
    reason: "ReachTEL's Other is PUP 7.0 + KAP 1.1 + Other 4.6 = 12.7. Its rounding note says tables need not total 100; 12.6 is only a residual forced by adjusting Other to make 100.",
    sources: ["https://web.archive.org/web/20130907161748id_/http://www.reachtel.com.au:80/blog/7-news-national-poll-5september13"],
  },
  {
    bucket: "2013", firm: "AMR", dateBefore: "2013-09-01", date: "2013-09-01",
    patch: { tpp_alp: 47, tpp_lnp: 53 },
    reason: "User accepted two independent corroborating accounts for this wave. ANU's table gives Coalition 53 and Kevin Bonham's contemporaneous report says AMR 53:47. AMR's own final tweet/report was not recovered, so this is a documented secondary-source adjudication, not a claim of reading AMR directly.",
    sources: [
      "https://press-files.anu.edu.au/downloads/press/p309171/pdf/ch081.pdf",
      "https://kevinbonham.blogspot.com/2013/09/poll-roundup-and-seat-betting-watch-all.html",
    ],
  },
];

const HISTORICAL_FINAL_ADDITIONS = [
  {
    bucket: "1980",
    row: { date: "1980-10-15", firm: "Saulwick", lnp: 40.8, alp: 49.6, grn: null, onp: null, dem: 9, dlp: null, oth: 0.6, sample: 2000, tpp_lnp: 45.8, tpp_alp: 54.2, tppEra: "1977" },
    basis: "The Age Poll, associated with Irving Saulwick in the University of Melbourne's archive. The Age, 17 Oct 1980, p1 prints ALP 49.6, Liberal-NCP 40.8, Australian Democrats 9.0 and others 0.6, and 54.2 Labor / 45.8 Coalition on 2PP. It redistributes don't-knows in line with the preferences of other voters but provides no whole-wave share or preference-flow assumption. Page 4 explicitly says Age Poll interviewed 2,000 people on 11–12 October in all six states and the ACT, including every federal electorate except the Northern Territory; its demographic table prints 2000 (1,001 men, 999 women). Fifteen October's 229 re-interviews are a later subgroup, not a multiplication from its approximate 'more than 11 per cent' wording nor the whole-sample n. ANOP's 15 marginal-seat figures are not national readings and are not entered as such.",
    reason: "Use The Age's original Age Poll pages, with the printed 2,000 sample and 11–12 October base fieldwork plus 229 re-interviews on 15 October. The McNair Gallup poll is a separate wave with its own figures (49/43, 53/47) and is filed as its own record; the original SMH front page of 17 October prints it beside the Age Poll's 54.2. ANOP's 15 marginal-seat figures are not national and are not entered.",
    sources: [
      "https://auspoltracker.com/data/Saulwick_AgePoll_1980-10-17_page-1-poll-focus.jpg",
      "https://auspoltracker.com/data/Saulwick_AgePoll_1980-10-17_page-4-sample-focus.jpg",
      "https://auspoltracker.com/data/McNairAnderson_CanberraTimes_1980-10-18_page-18.pdf",
      "https://archives.library.unimelb.edu.au/nodes/view/327678",
      "https://doi.org/10.26193/cjrstr",
    ],
  },
  {
    bucket: "1980",
    row: { date: "1980-10-17", firm: "McNair Anderson", lnp: 43, alp: 49, grn: null, onp: null, dem: null, dlp: null, oth: 8, tpp_lnp: 47, tpp_alp: 53, tppEra: "1977" },
    basis: "The McNair Gallup poll (Australian Public Opinion Polls, the McNair Anderson house of the 1977 and 1983 tables), published in Melbourne's Sun News-Pictorial on Friday 17 October 1980. The Sydney Morning Herald, 17 Oct 1980, p1 lists it with the ANOP marginal-seats poll as one of 'two other check-back polls published today', so it re-interviewed earlier respondents, and says the McNair Gallup poll has Labor 'holding its lead of 53 pc-47 pc', separately from the Age Poll's 54.2. The Canberra Times, 18 Oct 1980, p18 gives Labor 49 and Liberal-NCP 43 per cent of the total vote and a two-party estimate of 53 Labor, 47 Coalition after minor-party preferences. These toplines equal the 10 October wave's; it is filed as its own wave because two papers report it, a week later, as a fresh check-back poll, though no report prints its fieldwork. Other is the 8-point remainder, not a printed figure: the reports give no Democrat, other-party or undecided figure, no sample size and no fieldwork dates. The date is the publication date.",
    reason: "The Canberra Times lists four separate polls on 18 October 1980: the Sun News-Pictorial's McNair Gallup (49/43, 53/47), the Age Poll (54.2), Morgan Gallup and ANOP's marginal seats. The SMH's own 17 October front page, now read in the original, prints McNair Gallup at 53-47 alongside the Age Poll's 54.2, so the McNair figures are not the Age Poll's repeated and the poll is a distinct wave. Goot (2021) counts three national final polls in 1980, only two with a 2PP; the third is not located here.",
    sources: [
      "https://auspoltracker.com/data/Polls_SMH_1980-10-17_page-1.pdf",
      "https://auspoltracker.com/data/McNairAnderson_CanberraTimes_1980-10-18_page-18.pdf",
      "https://auspoltracker.com/data/Polls_SMH_1980-10-10_page-1.pdf",
    ],
  },
];
const MORGAN_2010 = "https://web.archive.org/web/20100907200640/http://www.roymorgan.com/news/polls/2010/4571/";

export function correctOtherUpstream(c) {
  const fix = FINAL_CORRECTIONS.find((q) => q.bucket === c.date.slice(0, 4) && c.remote === q.firm && c.date === q.dateBefore);
  if (!fix) return c;
  return { ...c, date: fix.date, ...fix.patch };
}

export function applyHistoricalFinalCorrections(D, auxiliary) {
  const changes = applyMorganFinalCorrections(D);
  for (const fix of FINAL_CORRECTIONS) {
    const candidates = D.cyclePolls[fix.bucket].filter((p) => p.firm === fix.firm && [fix.dateBefore, fix.date].includes(p.date));
    if (candidates.length !== 1) throw new Error(`expected one ${fix.firm} correction target, found ${candidates.length}`);
    const row = candidates[0], before = { ...row };
    for (const [k, v] of Object.entries(fix.patch)) row[k] = v;
    row.date = fix.date;
    if (JSON.stringify(before) !== JSON.stringify(row)) changes.push({ target: `${fix.dateBefore}|${fix.firm}`, before, after: { ...row }, reason: fix.reason, sources: fix.sources });
    D.cyclePolls[fix.bucket].sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.firm.localeCompare(b.firm));
  }
  const row = auxiliary.polls.find((p) => p.house === "Roy Morgan" && p.method === "phone-live" && p.start === "2010-08-21" && p.end === "2010-08-21");
  if (!row) throw new Error("missing the auxiliary Morgan 2010-08-21 row");
  const before = { alp: row.alp, lnp: row.lnp, grn: row.grn };
  if (row.alp !== 38.5 || row.lnp !== 41.5 || row.grn !== 13) {
    Object.assign(row, { alp: 38.5, lnp: 41.5, grn: 13 });
    changes.push({ target: "history-polls-2004-2025|2010-08-21", before, after: { alp: row.alp, lnp: row.lnp, grn: row.grn }, reason: "The auxiliary download row mixed 20 August recontact figures into the election-day n=1,220 record. Morgan's 21 August table is the 4571 figure set.", sources: [MORGAN_2010] });
  }
  for (const addition of HISTORICAL_FINAL_ADDITIONS) {
    const key = `${addition.bucket}|${addition.row.firm}`;
    if (D.cyclePollBases[key] != null && !D.cyclePollBases[key].startsWith(addition.basis)) throw new Error(`${key} has a different basis note; adjudicate before replacing it`);
    const existing = D.cyclePolls[addition.bucket].filter((p) => p.firm === addition.row.firm && p.date === addition.row.date);
    if (existing.length > 1) throw new Error(`${key} has duplicate final-wave rows`);
    if (existing.length && Object.hasOwn(existing[0], "n")) {
      if (existing[0].n !== addition.row.sample) throw new Error(`${key} carries a different n; adjudicate it rather than replacing it`);
      const before = { ...existing[0] };
      delete existing[0].n;
      existing[0].sample = addition.row.sample;
      changes.push({ target: `${addition.row.date}|${addition.row.firm}`, before, after: { ...existing[0] }, reason: "The cycle-poll schema calls the non-vote sample field sample, not n. Preserve the exact 2,000 sample while moving it to the valid key; n stays in the Dawn source metadata.", sources: addition.sources });
    }
    if (existing.length && existing[0].tppEra == null && addition.row.tppEra != null) {
      const before = { ...existing[0] };
      existing[0].tppEra = addition.row.tppEra;
      changes.push({ target: `${addition.row.date}|${addition.row.firm}`, before, after: { ...existing[0] }, reason: "Apply the cycle's 1977 comparison-flow marker, matching Morgan, without replacing the Age's own published 54.2/45.8 two-party figures.", sources: addition.sources });
    }
    if (existing.length && Object.entries(addition.row).some(([k, v]) => v !== existing[0][k])) throw new Error(`${key} already exists with different figures; do not silently overwrite them`);
    if (!existing.length) {
      D.cyclePollBases[key] = addition.basis;
      D.cyclePolls[addition.bucket].push({ ...addition.row });
      D.cyclePolls[addition.bucket].sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.firm.localeCompare(b.firm));
      changes.push({ target: `${addition.row.date}|${addition.row.firm}`, before: null, after: { ...addition.row }, reason: addition.reason, sources: addition.sources });
    }
  }
  return changes;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const canonical = JSON.parse(readFileSync("data/polls.json", "utf8"));
  const auxiliary = JSON.parse(readFileSync("data/history-polls-2004-2025.json", "utf8"));
  const changes = applyHistoricalFinalCorrections(canonical, auxiliary);
  console.log(JSON.stringify({ apply: process.argv.includes("--apply"), changed: Boolean(changes.length), corrections: changes }, null, 2));
  if (changes.length && process.argv.includes("--apply")) {
    writeAtomic("data/polls.json", JSON.stringify(canonical, null, 2) + "\n");
    writeAtomic("data/history-polls-2004-2025.json", JSON.stringify(auxiliary) + "\n");
    mkdirSync(".build/aeforecasts-src", { recursive: true });
    const proofPath = ".build/aeforecasts-src/historical-final-correction-proof.json";
    const earlier = existsSync(proofPath) ? JSON.parse(readFileSync(proofPath, "utf8")).corrections || [] : [];
    const proof = new Map([...earlier, ...changes].map((c) => [c.target, c]));
    writeFileSync(proofPath, JSON.stringify({ corrections: [...proof.values()] }, null, 2) + "\n");
  }
}
