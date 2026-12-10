/* The items left open by fix-data.mjs, checked 2026-12-10. Safe to re-run.
     node .build/analysis/csv-fill/fix-open-items.mjs
   (JWS's mostly-marginal 2010 poll stays, on the owner's call.) */
import fs from "node:fs";
const D = JSON.parse(fs.readFileSync("data/polls.json", "utf8"));
const raw = fs.readFileSync("data/history-polls-2004-2025.json", "utf8");
const H = JSON.parse(raw);
const n = {};
const count = (k, by = 1) => { n[k] = (n[k] || 0) + by; };

/* AGB McNair 1993: each of these is the Canberra Times write-up of a wave already filed
   at its fieldwork midpoint (same shares; the article text matches). */
const COPIES = ["1993-01-23", "1993-02-01", "1993-04-17"];
/* and two write-ups that are the only copy of their wave: dated to the fieldwork midpoint */
const REDATE = { "1993-05-01": "1993-04-15", "1993-05-15": "1993-04-28" };
for (const [y, rows] of Object.entries(D.cyclePolls)) {
  const keep = rows.filter((p) => !(p.firm === "AGB McNair" && COPIES.includes(p.date)));
  count("AGB McNair copies removed", rows.length - keep.length);
  let moved = 0;
  for (const p of keep) if (p.firm === "AGB McNair" && REDATE[p.date]) { p.date = REDATE[p.date]; moved++; }
  if (moved) { keep.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)); count("AGB McNair rows redated", moved); }
  D.cyclePolls[y] = keep;
}

/* The mid-May wave the redated rows had kept the general importer from filing. The Canberra
   Times of 26 May 1993 (Trove 126991118) prints Labor 48, Coalition 41 for mid-May. */
if (!D.cyclePolls["1996"].some((p) => p.firm === "AGB McNair" && p.date === "1993-05-12")) {
  const rows = D.cyclePolls["1996"];
  const at = rows.findIndex((p) => p.date > "1993-05-12");
  rows.splice(at < 0 ? rows.length : at, 0, { date: "1993-05-12", firm: "AGB McNair", lnp: 41, alp: 48, grn: null, onp: null, oth: 11, tpp_lnp: null, tpp_alp: null });
  count("AGB McNair wave added");
}

/* ReachTEL "2 May 2013" repeats the 12 April figures; its 3 May release compares with 12 April. */
const before = H.polls.length;
H.polls = H.polls.filter((p) => !(p.house === "ReachTEL" && p.end === "2013-05-02"));
count("ReachTEL phantom removed", before - H.polls.length);

/* Essential before the era rule: its reports from April 2008 ask a leaner and drop the
   rest (D+L); for the weeks before, no report was read, so no base. */
for (const p of H.polls) {
  if (p.house !== "Essential" || p.base !== "D" || p.end >= "2009-10-12") continue;
  if (p.end >= "2008-04-13") { p.base = "D+L"; count("Essential D+L"); }
  else { delete p.base; count("Essential base cleared"); }
}

fs.writeFileSync("data/polls.json", JSON.stringify(D, null, 2) + "\n");
fs.writeFileSync("data/history-polls-2004-2025.json", JSON.stringify(H) + (raw.endsWith("\n") ? "\n" : ""));
console.log(n);
