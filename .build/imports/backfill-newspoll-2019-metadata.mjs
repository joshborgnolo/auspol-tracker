import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { writeAtomic } from "../atomic-write.mjs";

export const NEWSPOLL_2019_FIELDWORK_FIXES = [
  {
    before: "2017-05-15", end: "2017-05-14", start: "2017-05-11", published: "2017-05-15",
    reason: "Poll Bludger's 14 May report says Thursday to Sunday; The Australian article is the following day's publication.",
    sources: [
      "https://www.pollbludger.net/2017/05/14/ipsos-53-47-labor/",
      "https://www.theaustralian.com.au/national-affairs/newspoll/newspoll-pms-budget-gamble-backfires/news-story/8461a7d602f23f8e2601ad87deb6eaf5",
    ],
  },
  {
    before: "2017-05-29", end: "2017-05-28", start: "2017-05-25", published: "2017-05-29",
    reason: "Poll Bludger's Sunday-night report says Thursday to Sunday; 29 May is The Australian's publication day, not a fieldwork day.",
    sources: [
      "https://www.pollbludger.net/2017/05/29/newspoll-53-47-labor-4/",
      "https://www.theaustralian.com.au/national-affairs/newspoll/newspoll-postbudget-bounce-still-eludes-turnbull/news-story/d13906248dfe5a26d0d849e22cea5843",
    ],
  },
  {
    before: "2017-09-02", aliases: ["2017-09-04"], end: "2017-09-03", start: "2017-08-31", published: "2017-09-03",
    reason: "The Conversation's contemporaneous report identifies 31 August–3 September; the 2 September VI row and 4 September leadership/archive rows are aliases of that wave.",
    sources: [
      "https://theconversation.com/newspoll-53-47-to-labor-but-turnbulls-better-pm-lead-blows-out-83153",
      "https://www.pollbludger.net/2017/09/03/newspoll-53-47-labor-9/",
    ],
  },
  {
    before: "2017-11-13", end: "2017-11-12", start: "2017-11-09", published: "2017-11-13",
    reason: "Poll Bludger and the contemporaneous marriage-survey polling table identify 9–12 November; The Australian's article is dated 13 November.",
    sources: [
      "https://www.pollbludger.net/2017/11/12/newspoll-55-45-labor/",
      "https://en.wikipedia.org/wiki/Australian_Marriage_Law_Postal_Survey",
      "https://www.theaustralian.com.au/national-affairs/newspoll-misery-for-malcolm-turnbull-in-horror-poll-slump/news-story/3abf4f7975381d5c9707ec23fc666e6c",
    ],
  },
  {
    before: "2018-02-03", aliases: ["2018-02-02"], end: "2018-02-04", start: "2018-02-01", published: "2018-02-04",
    reason: "The Conversation's contemporaneous report identifies 1–4 February 2018 and n=1,616.",
    sources: [
      "https://theconversation.com/turnbull-and-the-coalition-begin-the-year-on-a-positive-polling-note-but-its-still-all-about-the-economy-91215",
      "https://www.pollbludger.net/2018/02/04/newspoll-52-48-labor-7/",
    ],
  },
];

export const previousFieldworkDates = (fix) => [fix.before, ...(fix.aliases || [])];

export const NEWSPOLL_2019_PUBLICATIONS = {
  "2017-03-19": "2017-03-19",
  "2017-05-14": "2017-05-15",
  "2017-06-18": "2017-06-18",
  "2017-07-09": "2017-07-09",
  "2017-10-29": "2017-10-29",
  "2017-12-03": "2017-12-03",
  "2018-04-08": "2018-04-08",
  "2018-04-22": "2018-04-22",
  "2018-08-12": "2018-08-12",
  "2018-10-28": "2018-10-28",
  "2018-11-11": "2018-11-11",
  "2018-11-25": "2018-11-25",
  "2018-12-09": "2018-12-09",
  "2019-01-27": "2019-01-27",
  "2019-02-24": "2019-02-24",
  "2019-03-10": "2019-03-10",
  "2019-04-07": "2019-04-07",
  "2019-04-14": "2019-04-14",
  "2019-04-28": "2019-04-28",
  "2019-05-16": "2019-05-17",
};

export const NEWSPOLL_2019_SAMPLE_FIXES = {
  "2017-11-12": {
    n: 1625,
    reason: "Poll Bludger and the contemporaneous marriage-survey table both print 1,625. The auxiliary value 1,624 is a digit error; The Conversation's 1,630 remains a noted outlier.",
    sources: [
      "https://www.pollbludger.net/2017/11/12/newspoll-55-45-labor/",
      "https://en.wikipedia.org/wiki/Australian_Marriage_Law_Postal_Survey",
    ],
  },
  "2019-05-05": {
    n: 2003,
    reason: "The archived Australian article says 'between May 2 and May 5 on a survey sample of 2003 voters nationally', correcting the auxiliary 1,846.",
    sources: [
      "https://web.archive.org/web/20190519022750/https://www.theaustralian.com.au/nation/politics/newspoll-promises-fail-to-prevent-bill-shortens-slide-in-popularity/news-story/51ca4e3f1405aaa275022e0e2a2b6ef0",
      "https://www.pollbludger.net/2019/05/05/ipsos-52-48-labor-3/",
    ],
  },
  "2019-05-16": {
    n: 3008,
    reason: "The archived Australian article says the poll was based on 3,008 voters, correcting the auxiliary 3,038 digit error.",
    sources: [
      "https://web.archive.org/web/20190518220253/https://www.theaustralian.com.au/nation/politics/election-2019-electioneve-newspoll-sees-labor-widen-lead/news-story/0a9d12394f20bb990606e3fa435e089d",
      "https://www.pollbludger.net/2019/05/17/newspoll-51-5-48-5-labor/",
    ],
  },
};

export const NEWSPOLL_2019_PRIMARY_SOURCES = {
  "2016-10-09": "https://www.theaustralian.com.au/national-affairs/newspoll-labor-still-leading-100-days-since-election/news-story/4e5bfd043153de2dfbfb877c822909d2",
  "2016-10-23": "https://www.theaustralian.com.au/national-affairs/newspoll/turnbull-hits-lowest-rating-as-labor-maintains-lead-says-newspoll/news-story/597f0c5e467b37f7f81269ac11f1e6cf",
  "2016-11-20": "https://www.theaustralian.com.au/national-affairs/newspoll/newspoll-another-labor-win-as-turnbull-loses-his-economic-touch/news-story/c587b4df4a3f655feb96eeecffa3a0a2",
  "2017-02-05": "https://www.theaustralian.com.au/national-affairs/newspoll-coalition-loses-more-ground-amid-tensions-between-pm-and-tony-abbott/news-story/b663ad837c3a47bac74dde409b21ee3a",
  "2017-06-18": "https://theaustralianatnewscorpau.files.wordpress.com/2017/06/web_newspoll_leaders.pdf",
  "2017-12-03": "https://www.news.com.au/national/politics/newspoll-coalition-gains-ground-on-labor-with-turnbull-still-preferred-prime-minister/news-story/e1e8f0319ce017d03a00661b2eac09b0",
  "2018-04-08": "https://www.theaustralian.com.au/national-affairs/newspoll/prime-minister-malcolm-turnbull-hits-30-straight-newspoll-losses/news-story/386d5f79a71c6de3184bc60f6b225399",
  "2019-05-05": "https://www.theaustralian.com.au/nation/politics/newspoll-promises-fail-to-prevent-bill-shortens-slide-in-popularity/news-story/51ca4e3f1405aaa275022e0e2a2b6ef0",
};

const one = (rows, predicate, label) => {
  const found = rows.filter(predicate);
  if (found.length !== 1) throw new Error(`${label}: expected one record, found ${found.length}`);
  return found[0];
};

function record(changes, target, object, patch, reason, sources = []) {
  const before = Object.fromEntries(Object.entries(patch).map(([k]) => [k, object[k] ?? null]));
  if (Object.entries(patch).every(([k, v]) => object[k] === v)) return;
  Object.assign(object, patch);
  changes.push({ target, before, after: patch, reason, sources });
}

export function applyNewspoll2019Metadata({ polls, history, finalLinks }) {
  const changes = [];
  for (const fix of NEWSPOLL_2019_FIELDWORK_FIXES) {
    const sources = fix.sources, superseded = previousFieldworkDates(fix);
    const vi = polls.cyclePolls["2019"].find((p) => p.firm === "Newspoll" && superseded.includes(p.date));
    if (vi) record(changes, `cyclePolls.2019|${vi.date}|Newspoll`, vi, { date: fix.end }, fix.reason, sources);
    const approval = polls.cycleApproval["2016"].find((p) => p.firm === "Newspoll" && superseded.includes(p.date));
    if (approval) record(changes, `cycleApproval.2016|${approval.date}|Newspoll`, approval, { date: fix.end }, fix.reason, sources);
    const historic = history.polls.find((p) => p.house === "Newspoll" && superseded.includes(p.end));
    if (historic) record(changes, `history-polls|${historic.end}|Newspoll`, historic, { start: fix.start, end: fix.end, published: fix.published }, fix.reason, sources);
  }
  polls.cyclePolls["2019"].sort((a, b) => a.date.localeCompare(b.date) || a.firm.localeCompare(b.firm));
  polls.cycleApproval["2016"].sort((a, b) => a.date.localeCompare(b.date) || a.firm.localeCompare(b.firm));

  const national = polls.cyclePolls["2019"].filter((p) => p.firm === "Newspoll");
  if (national.length !== 59) throw new Error(`expected 59 2019-cycle Newspoll rows, found ${national.length}`);
  for (const row of national) {
    const h = one(history.polls, (p) => p.house === "Newspoll" && p.end === row.date, `history match ${row.date}`);
    if (NEWSPOLL_2019_PUBLICATIONS[row.date]) {
      const published = NEWSPOLL_2019_PUBLICATIONS[row.date];
      record(changes, `history-publication|${row.date}|Newspoll`, h, { published }, "The Australian report, corroborated by the contemporaneous Poll Bludger release where available.", row.url ? [row.url] : []);
    }
    const sample = NEWSPOLL_2019_SAMPLE_FIXES[row.date];
    if (sample) record(changes, `history-sample|${row.date}|Newspoll`, h, { n: sample.n }, sample.reason, sample.sources);
    const primary = NEWSPOLL_2019_PRIMARY_SOURCES[row.date];
    if (primary && !row.releaseUrl) record(changes, `source-link|${row.date}|Newspoll`, row, { releaseUrl: primary }, "Restore the contemporaneous Australian/News Corp source alongside the existing Poll Bludger citation.", [primary]);
    if (!h.start || !h.end || !Number.isInteger(h.n) || h.n <= 0 || !h.published) {
      throw new Error(`${row.date}: incomplete metadata after reconciliation: ${JSON.stringify(h)}`);
    }
    if (h.end < h.start || h.published < h.end) throw new Error(`${row.date}: invalid start/end/publication ordering`);
  }

  const final = one(finalLinks.polls, (p) => p.year === 2019 && p.firm === "Newspoll", "final 2019 Newspoll link");
  record(changes, "final-poll-links|2019|Newspoll", final, {
    fieldEnd: "2019-05-16",
    published: "2019-05-17",
    evidence: "The Australian's sample was 3,008 nationally; 2,108 interviews were completed in the 24 hours to midday on 16 May. Its article:published_time metadata dates publication to 17 May, so 'midday yesterday' identifies 16 May. The inquiry's conflicting tables are not used to infer a new fieldwork start.",
  }, "The archived Australian article's own sample sentence and publication metadata supersede the 17 May fieldwork-end note.", final.url ? [final.url] : []);
  return changes;
}

function correctCsvDates(text, housePrefix) {
  let out = text;
  for (const fix of NEWSPOLL_2019_FIELDWORK_FIXES) for (const before of previousFieldworkDates(fix)) {
    const prefix = before + housePrefix;
    const oldLines = out.split("\n").filter((line) => line.startsWith(prefix));
    if (oldLines.length > 1) throw new Error(`${prefix}: duplicate historical CSV rows`);
    if (oldLines.length === 1) out = out.replace(prefix, fix.end + housePrefix);
  }
  return out;
}

export const correctNewspollCsvDates = (text) => correctCsvDates(text, ",");

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const read = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));
  const polls = read("data/polls.json");
  const history = read("data/history-polls-2004-2025.json");
  const finalLinks = read("data/final-poll-links.json");
  const finalSize = one(read("data/final-poll-sizes.json").polls, (p) => p.year === 2019 && p.firm === "Newspoll", "final 2019 Newspoll size");
  if (finalSize.n !== 3008) throw new Error(`final-poll-sizes has ${finalSize.n}, expected 3008`);
  const changes = applyNewspoll2019Metadata({ polls, history, finalLinks });
  const csvFiles = ["newspoll-primary-vote.csv", "newspoll-two-party-preferred.csv", "newspoll-better-pm.csv", "newspoll-leader-net-satisfaction.csv"];
  const csv = Object.fromEntries(csvFiles.map((name) => {
    const file = `data/${name}`, before = fs.readFileSync(path.join(ROOT, file), "utf8"), after = correctNewspollCsvDates(before);
    return [file, { before, after, changed: before !== after }];
  }));
  console.log(JSON.stringify({ apply: process.argv.includes("--apply"), rows: 59, publications: Object.keys(NEWSPOLL_2019_PUBLICATIONS).length, changes, csv: Object.fromEntries(Object.entries(csv).map(([k, v]) => [k, v.changed])) }, null, 2));
  if (process.argv.includes("--apply")) {
    if (changes.length) {
      writeAtomic(path.join(ROOT, "data/polls.json"), JSON.stringify(polls, null, 2) + "\n");
      writeAtomic(path.join(ROOT, "data/history-polls-2004-2025.json"), JSON.stringify(history, null, 2) + "\n");
      writeAtomic(path.join(ROOT, "data/final-poll-links.json"), JSON.stringify(finalLinks, null, 2) + "\n");
    }
    for (const [file, update] of Object.entries(csv)) if (update.changed) writeAtomic(path.join(ROOT, file), update.after);
  }
}
