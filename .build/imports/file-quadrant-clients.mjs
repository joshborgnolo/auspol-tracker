#!/usr/bin/env node
/* Quadrant polls that named nobody, 31 December 2026. Two of the three were misdated in the archive they came from
   (Daniel Hirst's): its "28 December 1995" poll was in the Herald Sun of 11 December, and its "4 December 1998" poll was
   taken on 4 December 1997, so it sat in the wrong term. The reports also turned up two national-vote polls nobody had, November 1995 and May 2001.
   Every report was read. No vote figure changes.
   node .build/imports/file-quadrant-clients.mjs <retrieval folder> [--apply] */
import assert from "node:assert/strict";
import fs from "node:fs";
import { normaliseNewsBankReceipt } from "./newsbank-pdf-receipt.mjs";

const [FROM, APPLY] = [process.argv[2], process.argv.includes("--apply")];
const DIR = ".build/poll-articles/Quadrant articles", SITE = "https://auspoltracker.com/poll-articles/";
const AAP = "Australian Associated Press (Australia)", SMH = "Sydney Morning Herald, The (Australia)", AFR = "Australian Financial Review, The (Australia)";
const PAPERS = {
  aug95: ["182FD2326FD83EC8", "AAP", "1995-08-28", null, AAP, "VIC: QUADRANT POLL GIVES COALITION COMMANDING LEAD", "AAP"],
  nov95: ["182FF89DCFD28598", "AAP", "1995-11-19", null, AAP, "VIC: GOVERNMENT REGAINS LEAD OVER OPPOSITION, POLL", "AAP"],
  dec95: ["18300E51781C26A8", "AAP", "1995-12-10", null, AAP, "VIC: POLLS SHOW GOOD COALITION LEAD, BUT KEATING P", "AAP"],
  smh97: ["11BC9F74C1C0BEE8", "SMH", "1997-12-08", "14", SMH, "Govt's mid- term blues", "The Sydney Morning Herald"],
  aap97: ["182FAB4FF01DB408", "AAP", "1997-12-07", null, AAP, "FED: POLITICIANS PLAY DOWN OPINION POLLS", "AAP"],
  jan96: ["11BCA5876E3014D8", "SMH", "1996-02-03", "13", SMH, "First polls are glum reading for Labor - ELECTION '96", "The Sydney Morning Herald"],
  afr1: ["18BD508AC0450FB0", "AFR", "1993-02-01", "5", AFR, "LATEST POLL PUTS ALP AHEAD -BUT RESULTS ARE MIXED", "The Australian Financial Review"],
  aap01: ["182E7B5003246D98", "AAP", "2001-05-26", null, AAP, "Fed: Beazley surges over Howard in latest poll: re", "AAP"],
  st01: ["0FD32A53228D98DC", "SundayTelegraph", "2001-05-27", "4", "Sunday Telegraph (Sydney, Australia)", "Howard's Budget alienates middle Australia - Exclusive national poll", "The Sunday Telegraph"],
  afr2: ["18BD508719959368", "AFR", "1993-02-19", "19", AFR, "HOLES IN THE EARLY POLLS - ASSESSING VOTER INTENTIONS", "The Australian Financial Review"],
};
const name = (k) => `Quadrant_${PAPERS[k][1]}_${PAPERS[k][2]}_page-${PAPERS[k][3] ?? "none"}.pdf`, pdf = (k) => SITE + name(k);
const source = (k) => ({ label: "Self-hosted article PDF", url: pdf(k), publisher: PAPERS[k][6] });
const read = (f) => JSON.parse(fs.readFileSync(f, "utf8")), json = (v) => JSON.stringify(v, null, 2) + "\n";
const OPEN = ".build/analysis/csv-fill/research/open-items.json", LINKS = "data/poll-source-links.json", ADDR = ".build/poll-articles/addresses.json", PUBLIC = ".build/poll-articles/public.txt";
const D = read("data/polls.json"), F = read("data/poll-wave-facts.json"), O = read(OPEN), LEADS = read("data/poll-leads.json"), addresses = read(ADDR);
let links = fs.readFileSync(LINKS, "utf8");
const listed = fs.readFileSync(PUBLIC, "utf8");
const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.firm === "Election" ? 1 : b.firm === "Election" ? -1 : 0);
const find = (year, date) => D.cyclePolls[year].find((p) => p.firm === "Quadrant" && p.date === date);

/* the articles */
const added = [];
for (const [k, [id, , issue, page, paper, title]] of Object.entries(PAPERS)) {
  const file = name(k), url = `https://infoweb-newsbank-com.ezproxy.sl.nsw.gov.au/explore/document?p=AWGLNB&docref=news%2F${id}`;
  if (fs.existsSync(`${DIR}/${file}`)) continue;
  const saved = fs.readdirSync(`${FROM}/pdf/${id}`).filter((n) => /\.pdf$/i.test(n));
  assert.equal(saved.length, 1, `${k}: one saved PDF`);
  added.push(file);
  if (!APPLY) continue;
  fs.copyFileSync(`${FROM}/pdf/${id}/${saved[0]}`, `${DIR}/${file}`, fs.constants.COPYFILE_EXCL);
  const published = new Date(`${issue}T00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
  normaliseNewsBankReceipt({ pdf: `${DIR}/${file}`, product: "Access Global NewsBank", docref: `news/${id}`, title, published, source: paper, page, documentUrl: url },
    { root: ".", receiptPath: `${DIR}/${file.replace(/\.pdf$/, ".receipt.json")}`, write: true });
  addresses[file] = url;
}

/* the two misdated polls */
const dec95 = find(1996, "1995-12-28");
if (dec95) {
  assert.deepEqual([dec95.alp, dec95.lnp], [43, 45]);
  Object.assign(dec95, { date: "1995-12-11", published: "1995-12-11", sources: [source("dec95")],
    sourceNote: "The Herald Sun published this poll on 11 December 1995. AAP’s report doesn’t give the days it was taken, so it is listed by that date. An archive had dated it 28 December." });
}
const dec97 = find(2001, "1998-12-04");
if (dec97) {
  assert.deepEqual([dec97.alp, dec97.lnp], [50, 39]);
  D.cyclePolls[2001].splice(D.cyclePolls[2001].indexOf(dec97), 1);
  D.cyclePolls[1998].push(Object.assign(dec97, { date: "1997-12-04", dateStart: "1997-12-04", published: "1997-12-07", sources: [source("smh97"), source("aap97")],
    sourceNote: "Taken on the night of Thursday 4 December 1997 and published that Sunday. An archive had dated it 4 December 1998, after the election." }));
}
for (const [was, now] of [["1993|vote|Quadrant|1995-12-28", "1993|vote|Quadrant|1995-12-11"], ["1998|vote|Quadrant|1998-12-04", "1996|vote|Quadrant|1997-12-04"]]) links = links.replace(`"${was}"`, `"${now}"`);

/* the poll nobody had, and what the February 1993 one sampled */
if (!find(1996, "1995-11-20")) D.cyclePolls[1996].push({ date: "1995-11-20", firm: "Quadrant", published: "1995-11-20", lnp: 44, alp: 45, grn: null, onp: null, dem: null, dlp: null, oth: 11, tpp_lnp: 49, tpp_alp: 51, sample: 1209,
  cycleScope: "capital-cities", sources: [source("nov95")],
  sourceNote: "Quadrant asked 1,209 voters in the five mainland capitals. AAP’s report says only that it was taken “last week”, so it is listed by the day it was published. The other 11 is what the two parties leave." });
Object.assign(find(1993, "1993-02-07"), { cycleScope: "capital-cities", sources: [source("afr2")], sourceNote: "Quadrant sampled the mainland capitals only, Murray Goot wrote in The Australian Financial Review of 19 February 1993." });
if (!find(2001, "2001-05-27")) D.cyclePolls[2001].push({ date: "2001-05-27", firm: "Quadrant", published: "2001-05-27", lnp: 35, alp: 47, grn: 4, onp: 3, dem: 7, oth: 4, tpp_lnp: null, tpp_alp: null, sources: [source("st01"), source("aap01")],
  sourceNote: "A national poll taken after the May 2001 Budget and published that Sunday. The reports don’t give the days or the sample." });
for (const y of [1996, 1998, 2001]) D.cyclePolls[y].sort(byDate);

/* leaders */
const rating = (r, year = 1996) => { const list = D.cycleApproval[year]; if (!list.some((x) => x.firm === "Quadrant" && x.date === r.date)) { list.push(r); list.sort(byDate); } };
rating({ date: "1995-08-27", dateStart: "1995-08-24", firm: "Quadrant", pmNet: -22, oppNet: 8, cycleScope: "capital-cities",
  sourceNote: `${pdf("aug95")}: Keating 35 approve, 57 disapprove; Howard 50 approve, 42 disapprove. 1,219 people in the five mainland capitals.` });
rating({ date: "1995-12-11", firm: "Quadrant", pmNet: null, oppNet: null, pmPpm: 48, oppPpm: 42, sourceNote: `${pdf("dec95")}: preferred Prime Minister, Keating 48, Howard 42.` });

rating({ date: "2001-05-27", firm: "Quadrant", pmNet: null, oppNet: null, pmPpm: 44, oppPpm: 56, sourceNote: `${pdf("aap01")}: preferred Prime Minister, Beazley 56, Howard 44.` }, 2001);

/* who each was for, or who published it */
const fact = (end, field, value, k, quote) => {
  F.waves = F.waves.filter((w) => !(w.house === "Quadrant" && w.end === end && w.field === field));
  F.waves.push({ house: "Quadrant", end, field, value });
  if (k && !O.waves.some((w) => w.house === "Quadrant" && w.end === end && w.field === field)) O.waves.push({ house: "Quadrant", end, field, value, source: pdf(k), quote });
};
const HS = "and Quadrant in The Herald-Sun, Melbourne";
fact("1993-02-07", "publisher", "Herald Sun", "afr1", HS);
/* The Age says only that the January 1993 poll was in the Herald-Sun, so that is the publisher, not the client */
F.waves = F.waves.filter((w) => !(w.house === "Quadrant" && w.end === "1993-01-18" && w.field === "client"));
fact("1993-01-18", "publisher", "Herald Sun", "afr1", HS);
fact("1995-11-20", "client", "Herald Sun", "nov95", "according to the poll conducted for the Herald Sun");
fact("1995-12-11", "client", "Herald Sun", "dec95", "The Quadrant Poll conducted for the Herald Sun");
fact("1996-01-27", "client", "Daily Telegraph", "jan96", "conducted the same weekend by Quadrant for The Daily Telegraph");
fact("1997-12-04", "client", "Sunday Telegraph", "aap97", "The Sunday Telegraph Quadrant Poll");
fact("2001-05-27", "client", "Sunday Telegraph", "st01", "According to The Sunday Telegraph/Quadrant national poll");
F.waves.sort((a, b) => a.house.localeCompare(b.house) || a.end.localeCompare(b.end) || a.field.localeCompare(b.field));

const base = (year, text) => { const k = `${year}|Quadrant`, was = D.cyclePollBases[k]; if (!was?.includes(text)) D.cyclePollBases[k] = was ? `${was} ${text}` : text; };
base(1996, "[1995-12-11] Filed until 31 December 2026 as 28 December 1995, from Daniel Hirst's archive. AAP of 11 December 1995 prints the same shares (Labor 43, Coalition 45) as that day's Herald Sun poll, and no poll was found at the end of the month. AAP does not print a 2PP: 48.5 is the archive's. [1995-11-20] AAP, 20 November 1995: five mainland capitals, 1,209 voters, for the Herald Sun; Labor 45, Coalition 44, 2PP 51/49.");
base(1998, "[1997-12-04] Filed until 31 December 2026 as 4 December 1998, after the election, from Daniel Hirst's archive. The Sydney Morning Herald of 8 December 1997 (page 14) puts it on 'last Thursday night' with the same shares (Labor 50, Coalition 39); AAP the same day calls it the Sunday Telegraph's.");
base(1993, "[1993-02-07] The Australian Financial Review of 1 February 1993 (page 5) says Quadrant's poll ran in the Herald-Sun, Melbourne. Murray Goot, in the same paper on 19 February, says this one sampled the mainland capitals only.");

const list = Array.isArray(LEADS) ? LEADS : LEADS.leads || Object.values(LEADS).find(Array.isArray);
if (!list.some((x) => x.house === "Quadrant, 1995")) list.push({ year: 1996, house: "Quadrant, 1995", fieldwork: "24-27 August and October 1995", published: "1995-08-29",
  seen: "August: 2PP Coalition 53, Labor 47, 1,219 people in five mainland capitals; no first preferences printed. October: only the changes to November (Labor up one to 45, Coalition down one to 44, 2PP unchanged at 51/49). July: Howard approval 52, Keating 36.",
  source: pdf("aug95"), why: "The Herald Sun ran the poll about monthly in 1995, and the reports read give no first preferences for August and no report of October's or July's", status: "open: the Herald Sun's own pages are not in NewsBank for 1995" });

if (APPLY) {
  fs.writeFileSync("data/polls.json", json(D)); fs.writeFileSync("data/poll-wave-facts.json", json(F)); fs.writeFileSync("data/poll-leads.json", json(LEADS)); fs.writeFileSync(LINKS, links);
  fs.writeFileSync(OPEN, JSON.stringify(O, null, OPEN_INDENT()) + "\n");
  fs.writeFileSync(ADDR, JSON.stringify(Object.fromEntries(Object.entries(addresses).sort(([a], [b]) => (a < b ? -1 : 1))), null, 1) + "\n");
  fs.appendFileSync(PUBLIC, added.filter((n) => !listed.includes(n)).map((n) => `${n}  # a report of Quadrant's polls, published by the owner's request of 30 December 2026\n`).join(""));
}
function OPEN_INDENT() { return fs.readFileSync(OPEN, "utf8").match(/^\s*[{[]\n( +)/)?.[1].length ?? 1; }
console.log({ applied: APPLY, added });
