/* One-off corrections found while filling the voting-intention CSV (2026-12-10).
   Evidence and quotes: ./research/*.json "conflicts". Safe to re-run.
     node .build/analysis/csv-fill/fix-data.mjs */
import fs from "node:fs";
const D = JSON.parse(fs.readFileSync("data/polls.json", "utf8"));
const raw = fs.readFileSync("data/history-polls-2004-2025.json", "utf8");
const H = JSON.parse(raw);
const n = {};
const count = (k, by = 1) => { n[k] = (n[k] || 0) + by; };

/* 1. The doubled Morgan face-to-face copies are held out by data/morgan-f2f-quarantine.json. */

/* 2. RedBridge/Accent's key-seat track waves polled 20 marginal electorates, not the
   nation (accent-research.com project pages); JWS's 2013 pair polled 54 marginal seats.
   Since 30 December 2026 the past terms list them again, marked with cycleScope, so only an unmarked row goes. */
const SEAT_WAVES = ["2025-02-11", "2025-02-25", "2025-04-15"];
const seatPoll = (firm, date) => /^RedBridge/.test(firm) && SEAT_WAVES.includes(date);
for (const group of [D.cyclePolls, D.cycleApproval]) {
  for (const [y, rows] of Object.entries(group)) {
    const keep = rows.filter((p) => p.cycleScope || !seatPoll(p.firm, p.date));
    count("seat-poll rows removed from the cycles", rows.length - keep.length);
    group[y] = keep;
  }
}
const before = H.polls.length;
H.polls = H.polls.filter((p) => !seatPoll(p.house, p.end) && !(p.house === "JWS" && ["2013-01-17", "2013-03-25"].includes(p.end)));
count("seat-poll rows removed from the archive", before - H.polls.length);

/* 3. Bases: what the releases themselves say was done with the undecided. */
const BASES = [
  ["Newspoll", "2004-01-01", "2019-11-30", "D", "D+L"],       // leaner asked, the rest excluded
  ["Essential", "2009-10-12", "2019-05-14", "D", "D+L"],      // the same, in Essential's own question
  ["Nielsen", "2005-01-01", "2012-02-28", "D", "R"],          // "Uncommitted voters were redistributed"
  ["YouGov", "2023-01-01", "2024-12-31", "D", "D+L"],
  ["YouGov", "2025-04-15", "2025-04-15", "D", "F"],           // "Forced choice. Undecided not an option"
];
for (const p of H.polls) {
  for (const [house, from, to, was, now] of BASES) {
    if (p.house === house && p.end >= from && p.end <= to && p.base === was) { p.base = now; count("base " + house); }
  }
}

/* 4. Publication dates. A source's date where one was read; otherwise a date that
   falls before fieldwork ended, or over a month after, is removed. */
const sourced = new Map();
for (const set of ["newspoll", "modern", "fairfax", "small", "waves", "morgan"]) {
  const R = JSON.parse(fs.readFileSync(`.build/analysis/csv-fill/research/${set}.json`, "utf8"));
  for (const w of R.waves || []) if (w.field === "published") sourced.set(w.house + "|" + w.end, String(w.value).slice(0, 10));
  for (const c of R.conflicts || []) {
    const m = String(c).match(/^(\w+) end (\d{4}-\d\d-\d\d): CSV published \S+ but .*?(?:post is dated|disclosure statement says) (\d{4}-\d\d-\d\d)/);
    if (m) sourced.set(m[1] + "|" + m[2], m[3]);
  }
}
for (const [k, v] of [["Galaxy|2011-10-16", "2011-10-17"], ["Galaxy|2012-01-28", "2012-01-29"], ["YouGov|2025-04-22", "2025-04-24"],
  ["ReachTEL|2013-05-03", "2013-05-06"], ["ReachTEL|2013-06-27", "2013-06-28"], ["ReachTEL|2013-07-18", "2013-07-19"]]) sourced.set(k, v);
const gap = (p, day) => (Date.parse(day) - Date.parse(p.end)) / 86400000;
const ok = (p, day) => gap(p, day) >= 0 && gap(p, day) <= 30;
for (const p of H.polls) {
  const have = p.published && String(p.published).slice(0, 10);
  if (!have) continue;
  const from = sourced.get(p.house + "|" + p.end);
  const recap = p.house === "AMR" && have === "2013-08-19" && p.end < "2013-08-01"; // dates of a later release that recapped them
  if (from && ok(p, from)) {
    if (from !== have && (!ok(p, have) || Math.abs(gap(p, have) - gap(p, from)) > 0)) { p.published = from; count("publication dates corrected"); }
  } else if (!ok(p, have) || recap) { delete p.published; count("publication dates removed"); }
}

/* 5. The smaller mismatches against the pollsters' own tables. */
const starts = { "2013-09-01": "2013-08-31", "2014-07-27": "2014-07-19", "2014-08-10": "2014-08-02", "2014-10-05": "2014-09-27",
  "2015-06-14": "2015-06-06", "2015-06-28": "2015-06-20", "2015-07-12": "2015-07-04", "2015-07-26": "2015-07-18",
  "2015-08-09": "2015-08-01", "2015-08-23": "2015-08-15", "2015-09-06": "2015-08-29" };
for (const p of H.polls) {
  if (p.house === "Roy Morgan" && starts[p.end] && p.start && p.start !== starts[p.end]) { p.start = starts[p.end]; count("Morgan fieldwork starts"); }
  if (p.house === "Nielsen" && p.end === "2009-11-28" && p.n === 1400) { p.n = 1200; count("Nielsen sample"); }
  if (p.house === "Ipsos" && ["2022-04-02", "2022-04-23", "2022-05-07"].includes(p.end) && p.method === "online") { p.method = "mixed:online+phone"; count("Ipsos mode"); }
  if (p.house === "ANU" && p.end.startsWith("2024-10") && p.method !== "online") { p.method = "online"; count("ANU mode"); }
}

fs.writeFileSync("data/polls.json", JSON.stringify(D, null, 2) + "\n");
fs.writeFileSync("data/history-polls-2004-2025.json", JSON.stringify(H) + (raw.endsWith("\n") ? "\n" : ""));
console.log(n);
