import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { writeAtomic } from "../atomic-write.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const UNRESOLVED = ["2012-03-25", "2012-04-15", "2012-06-24", "2012-07-08", "2012-09-02"];

export const PRIMARY_LINKS = new Map(Object.entries({
  "2010-10-24": "http://www.theaustralian.com.au/national-affairs/coalition-takes-lead-newspoll/story-fn59niix-1225943446993",
  "2010-11-21": "http://www.theaustralian.com.au/national-affairs/julia-gillard-and-labor-improve-standing-newspoll/story-fn59niix-1225958834857",
  "2011-03-06": "http://www.theaustralian.com.au/national-affairs/record-labor-low-on-carbon-fury-newspoll/story-fn59niix-1226017350966",
  "2011-05-29": "http://www.theaustralian.com.au/national-affairs/coalition-maintains-big-lead-newspoll/story-fn59niix-1226065992783",
  "2011-06-12": "http://www.theaustralian.com.au/national-affairs/julia-gillards-support-hits-record-low-newspoll/story-fn59niix-1226075299938",
  "2011-09-18": "http://www.theaustralian.com.au/national-affairs/record-newspoll-low-puts-alp-level-with-minor-parties-and-independents/story-fn59niix-1226141278793",
  "2011-10-23": "http://www.theaustralian.com.au/national-affairs/coalition-and-carbon-support-fall-newspoll/story-fn59niix-1226175717066",
  "2011-11-06": "http://www.theaustralian.com.au/national-affairs/julia-gillard-lifts-labor-off-floor-in-latest-newspoll/story-fn59niix-1226188213141",
  "2011-11-20": "http://www.theaustralian.com.au/national-affairs/globetrotting-julia-gillard-overtakes-tony-abbott-but-no-bounce-for-labor-newspoll/story-fn59niix-1226201888321",
  "2011-12-04": "http://www.theaustralian.com.au/national-affairs/tony-abbotts-support-at-lowest-level-as-leader/story-fn59niix-1226213680136",
  "2012-01-29": "http://www.theaustralian.com.au/national-affairs/julia-gillard-and-labor-flatlining-with-voters-newspoll/story-fn59niix-1226257786926",
  "2012-08-19": "http://www.theaustralian.com.au/national-affairs/labor-bounce-hits-2012-high-in-latest-newspoll/story-fn59niix-1226454483097",
  "2012-10-07": "http://www.theaustralian.com.au/national-affairs/tony-abbott-bashing-fails-to-lift-alp-newspoll/story-fn59niix-1226491009474",
  "2013-02-03": "http://www.theaustralian.com.au/national-affairs/labor-slumps-as-campaign-starts-newspoll/story-fn59niix-1226568212251",
  "2013-02-24": "http://www.theaustralian.com.au/national-affairs/tony-abbott-leads-pm-as-labor-mired-at-31-newspoll/story-fn59niix-1226585484272",
  "2013-03-10": "http://www.theaustralian.com.au/national-affairs/glimmer-of-hope-for-labor-mps-in-newspoll/story-fn59niix-1226595119502",
  "2013-04-07": "http://www.theaustralian.com.au/national-affairs/crisis-averted-labor-steadies-but-stays-on-course-for-rout-in-latest-newspoll/story-fn59niix-1226615304190",
  "2013-04-21": "http://www.theaustralian.com.au/national-affairs/voters-unmoved-by-gonski-reforms-as-coalition-retains-big-lead-in-latest-newspoll/story-fn59niix-1226626667531",
  "2013-05-05": "http://www.theaustralian.com.au/national-affairs/labor-fails-to-convert-widespread-support-for-ndis-to-ballot-box/story-fn59niix-1226636380425",
  "2013-05-19": "http://www.theaustralian.com.au/national-affairs/treasury/labor-base-rejects-wayne-swan-budget-as-alp-vote-refuses-to-budge/story-fnhi8df6-1226646351323",
  "2013-06-02": "http://www.theaustralian.com.au/national-affairs/both-sides-buckled-on-party-funding-but-voters-punished-julia-gillard/story-fn59niix-1226656560806",
  "2013-06-23": "https://www.theaustralian.com.au/national-affairs/tony-abbott-widens-gap-as-preferred-pm-over-julia-gillard-in-latest-newspoll/story-fn59niix-1226668507117",
  "2013-06-30": "http://www.theaustralian.com.au/national-affairs/labor-out-of-the-doldrums-in-newspoll-as-kevin-rudd-picks-up-where-he-left-off/story-fn59niix-1226672261175",
  "2013-07-07": "http://www.theaustralian.com.au/national-affairs/election-race-neck-and-neck-as-kevin-rudd-streaks-away-from-tony-abbott/story-fn59niix-1226676231604",
  "2013-07-21": "http://www.theaustralian.com.au/national-affairs/after-the-coup-the-resurrection-comes-to-halt-newspoll/story-fn59niix-1226683443409",
  "2013-08-04": "http://www.theaustralian.com.au/national-affairs/polling/underdog-pm-alp-fade-with-the-voters/story-fnc6vkbc-1226691098961",
  "2013-08-18": "http://www.theaustralian.com.au/national-affairs/election-2013/kevin-rudd-support-sinks-to-record-low-in-latest-newspoll/story-fn9qr68y-1226699575981",
  "2013-08-25": "http://www.theaustralian.com.au/national-affairs/election-2013/alp-vote-recovers-but-defeat-looming-newspoll-figures-show/story-fn9qr68y-1226703816948",
  "2013-09-01": "https://www.theaustralian.com.au/national-affairs/polling/tony-abbott-overtakes-kevin-rudd-as-voters-favoured-leader-as-labor-sinks-to-33pc/story-fnc6vkbc-1226708661603",
  "2013-09-05": "http://www.theaustralian.com.au/national-affairs/election-2013/newspoll-predicts-tony-abbott-on-course-for-40-seat-win/story-fn9qr68y-1226713844693",
}));

export const COMMENTARY = [
  { end: "2011-05-01", url: "http://www.theaustralian.com.au/national-affairs/commentary/abbotts-play-lifts-him-from-doldrums/story-e6frgd0x-1226048720623", role: "A same-wave Australian commentary, not the original results article" },
  { end: "2012-06-10", url: "http://www.theaustralian.com.au/national-affairs/polling/im-unpopular-because-im-the-bearer-of-bad-tidings-says-abbott/story-fnc6vkbc-1226392562712", role: "A follow-up on 2012-06-12, not the original results article" },
  { end: "2012-08-05", url: "http://www.theaustralian.com.au/national-affairs/labors-newspoll-rise-is-due-to-the-distraction-of-the-olympic-games-says-coalition/story-fn59niix-1226444602747", role: "A follow-up on 2012-08-07, not the original results article" },
  { end: "2013-08-11", url: "https://www.theaustralian.com.au/opinion/columnists/coalition-in-poll-position-as-kevin-rudd-slumps/story-e6frg75f-1226695158550", role: "Same-wave Dennis Shanahan commentary, not the original results article" },
];

export const UNRESOLVED_ORIGINALS = [...UNRESOLVED];

export function applyNewspoll2013PrimaryLinks({ apply = false, inputData = null } = {}) {
  assert.equal(PRIMARY_LINKS.size, 30);
  assert.equal(COMMENTARY.length, 4);
  assert.equal(UNRESOLVED.length, 5);
  const file = path.join(ROOT, "data/polls.json");
  const data = inputData ? structuredClone(inputData) : JSON.parse(fs.readFileSync(file, "utf8"));
  const rows = data.cyclePolls["2013"].filter((p) => p.firm === "Newspoll");
  assert.equal(rows.length, 69);
  const before = new Map(rows.map((r) => [r.date, structuredClone(r)]));
  const changes = [];
  for (const [fieldEnd, url] of PRIMARY_LINKS) {
    const candidates = rows.filter((r) => r.date === fieldEnd);
    assert.equal(candidates.length, 1, `${fieldEnd}: exact Newspoll identity`);
    const row = candidates[0];
    if (row.url !== url) changes.push({ end: fieldEnd, field: "url", before: row.url, after: url });
    row.url = url;
  }
  const remaining = rows.filter((r) => !r.url);
  assert.deepEqual(remaining.map((r) => r.date).sort(), [...COMMENTARY.map((r) => r.end), ...UNRESOLVED].sort());
  for (const row of rows) {
    assert(!row.releaseUrl || row.releaseUrl.includes("pollbludger.net"), `${row.date}: secondary URL role preserved`);
    const beforeRow = before.get(row.date);
    for (const key of ["firm", "date", "dateStart", "published", "sample", "sampleEff", "alp", "lnp", "grn", "onp", "oth", "tpp_alp", "tpp_lnp"]) {
      assert.deepEqual(row[key], beforeRow[key], `${row.date}: no figure or fieldwork change at ${key}`);
    }
  }
  if (apply) writeAtomic(file, JSON.stringify(data, null, 2) + "\n");
  return { applied: apply, changes, primaryLinks: rows.filter((r) => r.url).length, commentary: COMMENTARY, unresolved: UNRESOLVED, rows };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { rows, ...result } = applyNewspoll2013PrimaryLinks({ apply: process.argv.includes("--apply") });
  console.log(JSON.stringify(result, null, 2));
}
