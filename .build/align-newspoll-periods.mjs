import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { readSource } from "./backfill-newspoll-2016-cycle.mjs";
import { writeAtomic } from "./atomic-write.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));
export const NEWSPOLL_END_CORRECTIONS = {
  "2014-09-23": "2014-09-21",
  "2014-10-21": "2014-10-19",
  "2014-11-04": "2014-11-02",
  "2014-11-18": "2014-11-16",
  "2014-12-15": "2014-12-14",
  "2015-05-04": "2015-05-03",
  "2015-06-02": "2015-05-31",
  "2015-06-16": "2015-06-14",
  "2016-05-08": "2016-05-07",
  "2019-09-29": "2019-09-28",
  "2019-10-20": "2019-10-19",
  "2020-04-03": "2020-04-04",
  "2021-05-15": "2021-05-16",
  "2022-01-30": "2022-01-28",
  "2025-04-25": "2025-04-24",
};

export const UNVERIFIED_PUBLICATION_DATES = new Set(["2016-03-20", "2016-05-22", "2016-06-05"]);

const NEWSPOLL_2025_RELEASES = [
  {
    end: "2025-04-04", published: "2025-04-06",
    witness: "https://www.pollbludger.net/2025/04/06/newspoll-52-48-to-labor-open-thread-4/",
    primary: "https://www.theaustralian.com.au/nation/politics/newspoll-labor-extends-poll-lead-over-coalition-edges-towards-majority-government/news-story/25f57e1d26f06c919c17fc97eabae860",
  },
  {
    end: "2025-04-10", published: "2025-04-13",
    witness: "https://www.pollbludger.net/2025/04/13/newspoll-52-48-to-labor-open-thread-5/",
    primary: "https://www.theaustralian.com.au/nation/politics/newspoll-hung-parliament-looms-as-coalitions-primary-vote-drops/news-story/1143a6aa7958c52cd5674a1754f9a9c0",
  },
  {
    end: "2025-04-24", published: "2025-04-27",
    witness: "https://www.pollbludger.net/2025/04/27/newspoll-52-48-to-labor-open-thread-7/",
    primary: "https://www.theaustralian.com.au/nation/politics/hung-parliament-looms-as-possible-outcome-newspoll-shows/news-story/8c05951a5a65e6309a053f26c1a0abab",
  },
];

async function publicationWitness(source, row, poll) {
  const file = path.join(ROOT, ".build", "newspoll-2016-src", source.end + ".json");
  let record;
  if (fs.existsSync(file)) {
    record = JSON.parse(fs.readFileSync(file, "utf8"));
  } else {
    const api = `https://www.pollbludger.net/wp-json/wp/v2/posts?per_page=20&after=${source.published}T00:00:00&before=${source.published}T23:59:59`;
    const response = await fetch(api, { signal: AbortSignal.timeout(35000), headers: { "User-Agent": "auspol-historical-metadata/1.0" } });
    if (!response.ok) throw new Error(`${source.end}: release witness HTTP ${response.status}`);
    const posts = (await response.json()).filter((post) => post.content.rendered.includes(source.primary));
    if (posts.length !== 1) throw new Error(`${source.end}: the release witness does not link the exact Australian report`);
    record = { url: source.witness, primary: source.primary, end: source.end, published: posts[0].date.slice(0, 10), text: posts[0].content.rendered };
  }
  if (record.url !== source.witness || record.primary !== source.primary || record.end !== source.end || record.published !== source.published || record.published < source.end) {
    throw new Error(`${source.end}: release witness identity or publication date changed`);
  }
  const sample = `${Number(row.n).toLocaleString("en-AU")}`;
  if (poll.url !== source.primary || !new RegExp(`sample\\s+of\\s+(?:${row.n}|${sample})\\b`, "i").test(String(record.text).replace(/<[^>]+>/g, " "))) {
    throw new Error(`${source.end}: release witness does not reproduce its exact report link and raw sample`);
  }
  return record;
}

export async function alignNewspollPeriods({ apply = false } = {}) {
  const data = read("data/polls.json"), history = read("data/history-polls-2004-2025.json");
  const changes = [], unresolved = [], publicationProof = [];
  const update = (target, key, after) => {
    if (after !== undefined && target[key] !== after) changes.push({ target, key, before: target[key] ?? null, after });
  };
  for (const year of ["2016", "2019", "2022", "2025"]) {
    const approvalYear = year === "2016" ? "2013" : "2019";
    for (const p of data.cyclePolls[year].filter((r) => ["Newspoll", "Newspoll-YouGov"].includes(r.firm))) {
      const targetEnd = NEWSPOLL_END_CORRECTIONS[p.date] || p.date;
      const matches = history.polls.filter((h) => h.house === "Newspoll" && h.end === targetEnd);
      if (matches.length !== 1) unresolved.push({ year, end: targetEnd, duplicateMatches: matches.length });
      const h = matches[0];
      if (h) {
        const missingMetadata = ["start", "n"].filter((k) => !h[k]);
        if (missingMetadata.length) unresolved.push({ year, end: targetEnd, fields: missingMetadata });
        update(p, "date", h.end);
        update(p, "published", h.published);
        for (const approval of data.cycleApproval[approvalYear] || []) {
          if (approval.firm === "Newspoll" && approval.date === p.date) update(approval, "date", h.end);
        }
      }
    }
  }

  for (const source of NEWSPOLL_2025_RELEASES) {
    const h = history.polls.find((r) => r.house === "Newspoll" && r.end === source.end);
    const p = data.cyclePolls["2025"].find((r) => ["Newspoll", "Newspoll-YouGov"].includes(r.firm) && r.date === source.end);
    if (!h || !p) throw new Error(`${source.end}: no exact history and cycle row for the release witness`);
    const proof = await publicationWitness(source, h, p);
    publicationProof.push(proof);
    update(h, "published", proof.published);
    update(p, "published", proof.published);
  }

  const july = history.polls.find((r) => r.house === "Newspoll" && r.end === "2020-07-18");
  if (july && !july.published) {
    try {
      const response = await fetch("https://www.pollbludger.net/wp-json/wp/v2/posts?per_page=30&after=2020-07-18T00:00:00&before=2020-07-20T23:59:59", { signal: AbortSignal.timeout(35000) });
      if (!response.ok) throw new Error(`posts ${response.status}`);
      const matches = (await response.json()).filter((p) => /newspoll/i.test(p.content.rendered) && /1,?850\b/.test(p.content.rendered));
      if (matches.length !== 1) throw new Error(`expected one explicit Newspoll wave, found ${matches.length}`);
      const witness = await readSource(matches[0].link, "2020-07-18");
      if (witness.published !== "2020-07-19") throw new Error(`release witness ${witness.published}`);
      update(july, "published", "2020-07-19");
      update(data.cyclePolls["2022"].find((r) => r.firm === "Newspoll-YouGov" && r.date === "2020-07-18"), "published", "2020-07-19");
    } catch (error) {
      unresolved.push({ date: "2020-07-18", field: "published", reason: error.message });
    }
  }

  for (const c of changes) c.target[c.key] = c.after;
  if (apply) {
    for (const year of ["2016", "2019", "2022", "2025"]) data.cyclePolls[year].sort((a, b) => a.date.localeCompare(b.date) || a.firm.localeCompare(b.firm));
    for (const year of ["2013", "2019"]) if (data.cycleApproval[year]) data.cycleApproval[year].sort((a, b) => a.date.localeCompare(b.date) || a.firm.localeCompare(b.firm));
    writeAtomic(path.join(ROOT, "data/polls.json"), JSON.stringify(data, null, 2) + "\n");
    writeAtomic(path.join(ROOT, "data/history-polls-2004-2025.json"), JSON.stringify(history, null, 2) + "\n");
    for (const proof of publicationProof) {
      const file = path.join(ROOT, ".build", "newspoll-2016-src", proof.end + ".json");
      fs.mkdirSync(path.dirname(file), { recursive: true });
      writeAtomic(file, JSON.stringify(proof, null, 2) + "\n");
    }
    for (const name of ["newspoll-primary-vote.csv", "newspoll-two-party-preferred.csv", "newspoll-better-pm.csv", "newspoll-leader-net-satisfaction.csv"]) {
      let text = fs.readFileSync(path.join(ROOT, "data", name), "utf8");
      for (const [oldDate, end] of Object.entries(NEWSPOLL_END_CORRECTIONS)) text = text.split("\n").map((line) => line.startsWith(oldDate + ",") ? end + line.slice(oldDate.length) : line).join("\n");
      writeAtomic(path.join(ROOT, "data", name), text);
    }
  }
  const missing = [];
  for (const year of ["2016", "2019", "2022"]) {
    for (const p of data.cyclePolls[year].filter((r) => ["Newspoll", "Newspoll-YouGov"].includes(r.firm))) {
      const h = history.polls.find((h) => h.house === "Newspoll" && h.end === p.date);
      if (!h || !h.start || !h.n) throw new Error(`${year} ${p.date}: sample or fieldwork missing`);
      if (!p.published && !UNVERIFIED_PUBLICATION_DATES.has(p.date)) missing.push({ year, date: p.date });
    }
  }
  if (missing.length) throw new Error(`unresolved publication candidates outside the reviewed list: ${JSON.stringify(missing)}`);
  return { apply, changes, unresolved };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  alignNewspollPeriods({ apply: process.argv.includes("--apply") }).then((r) => console.log(JSON.stringify(r, null, 2))).catch((e) => { console.error(e); process.exitCode = 1; });
}
