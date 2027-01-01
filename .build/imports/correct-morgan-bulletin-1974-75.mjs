/* Morgan Gallup first preferences, June 1974 to November 1975, put right from The Bulletin's own tables.
   The mirror they came from added the DLP into the Coalition on most of these rows and filed the Australia
   Party's share as the DLP's; it had the late October 1974 figures wrong, and lacked five of the fortnights.
   Every line below was read off the National Library's page images on 1 January 2027.

     node .build/imports/correct-morgan-bulletin-1974-75.mjs [--apply] */
import fs from "node:fs";
import { FLOW_ERAS, impliedEraAlp2pp } from "../newtracker/flows.mjs";

const APPLY = process.argv.includes("--apply");
const PAGES = {
  mar75: ["nla.obj-1381915167", "1975-03-08", 13],
  oct74: ["nla.obj-1382626585", "1974-10-12", 17],
  dec74: ["nla.obj-1383066499", "1974-12-07", 12],
  jan75: ["nla.obj-1381722105", "1975-01-04", 22],
  jun75: ["nla.obj-1440480807", "1975-06-28", 20],
  sep75: ["nla.obj-1443273744", "1975-09-27", 20],
  nov75: ["nla.obj-1558730554", "1975-11-15", 13],
  dec75: ["nla.obj-1558929596", "1975-12-06", 18],
};
/* date, L-CP, DLP, ALP, Australia Party, independents and others, page */
const TABLE = [
  ["1974-06-15", 47, 2, 47, 3, 1, "oct74"],
  ["1974-07-15", 50, 2, 43, 3, 2, "oct74"],
  ["1974-08-15", 50, 3, 42, 3, 2, "oct74"],
  ["1974-09-14", 50, 2, 43, 3, 2, "dec74"],
  ["1974-09-21", 50, 4, 41, 3, 2, "dec74"],
  ["1974-10-08", 53, 3, 39, 3, 2, "dec74"],
  ["1974-10-22", 51, 2, 42, 3, 2, "dec74"],
  ["1974-11-08", 52, 3, 40, 3, 2, "dec74"],
  ["1974-11-23", 53, 4, 38, 3, 2, "dec74"],
  ["1974-12-15", 55, 2, 38, 3, 2, "jan75"],
  ["1975-01-15", 53, 2, 40, 3, 2, "jun75"],
  ["1975-02-08", 52, 1, 43, 3, 1, "mar75"],
  ["1975-02-22", 48, 3, 44, 4, 1, "jun75"],
  ["1975-03-22", 44, 3, 49, 2, 2, "jun75"],
  ["1975-04-05", 49, 2, 44, 3, 2, "jun75"],
  ["1975-04-19", 53, 2, 40, 4, 1, "jun75"],
  ["1975-05-03", 49, 3, 44, 3, 1, "jun75"],
  ["1975-05-17", 53, 3, 40, 2, 2, "jun75"],
  ["1975-05-31", 51, 3, 40, 3, 3, "jun75"],
  ["1975-06-14", 53, 3, 38, 3, 3, "jun75"],
  ["1975-07-06", 60, 1, 33, 3, 3, "sep75"],
  ["1975-07-19", 56, 2, 36, 3, 3, "sep75"],
  ["1975-08-02", 57, 3, 36, 2, 2, "sep75"],
  ["1975-08-16", 56, 2, 35, 4, 3, "sep75"],
  ["1975-08-30", 54, 3, 37, 4, 2, "sep75"],
  ["1975-09-13", 57, 2, 34, 3, 4, "sep75"],
  ["1975-10-11", 54, 2, 39, 2, 3, "nov75"],
  ["1975-10-19", 50, 2, 43, 2, 3, "nov75"],
  ["1975-10-26", 49, 1, 44, 2, 4, "nov75"],
  ["1975-11-08", 43, 3, 47, 4, 3, "dec75"],
  ["1975-11-15", 46, 3, 44, 2, 5, "dec75"],
  ["1975-11-22", 48, 3, 42, 1, 6, "dec75"],
];
/* the five fortnights the table lacked */
const NEW = {
  "1974-11-08": { sourceNote: "The Bulletin dates this poll only as early November 1974." },
  "1974-11-23": { dateStart: "1974-11-16", sample: 1783 },
  "1975-02-08": { dateStart: "1975-02-01", sample: 1729 },
  "1975-07-19": { dateStart: "1975-07-12" },
  "1975-08-16": { dateStart: "1975-08-09" },
};

const polls = JSON.parse(fs.readFileSync("data/polls.json", "utf8"));
const linksRaw = fs.readFileSync("data/poll-source-links.json", "utf8");
const links = JSON.parse(linksRaw);
const rows = polls.cyclePolls["1975"];
const changed = [], added = [];
for (const [date, lnp, dlp, alp, ap, ind] of TABLE) {
  const oth = ap + ind;
  if (lnp + dlp + alp + oth !== 100) throw new Error(date + " does not add to 100");
  const tpp_alp = Math.round(impliedEraAlp2pp(FLOW_ERAS[1974], { alp, dlp, oth }) * 10) / 10;
  const figures = { lnp, alp, dlp, oth, tpp_lnp: Math.round((100 - tpp_alp) * 10) / 10, tpp_alp };
  let row = rows.find((r) => r.firm === "Morgan" && r.date === date);
  if (!row) {
    if (!NEW[date]) throw new Error("no row for " + date);
    row = { date, firm: "Morgan", lnp, alp, grn: null, onp: null, dem: null, dlp, oth, tpp_lnp: figures.tpp_lnp, tpp_alp, tppEra: "1974", ...NEW[date] };
    const at = rows.findIndex((r) => r.date > date);
    rows.splice(at < 0 ? rows.length : at, 0, row);
    added.push(date);
  } else if (["lnp", "alp", "dlp", "oth"].some((k) => row[k] !== figures[k])) {
    Object.assign(row, figures);
    delete row.sourceNote;
    changed.push(date);
  }
}

/* A page that prints a superseded figure is no longer a source for the row; the Bulletin's is. */
const moved = new Set(changed);
for (const s of links.sources) {
  for (const [id, prints] of Object.entries(s.polls)) {
    const [, kind, firm, date] = id.split("|");
    if (kind !== "vote" || firm !== "Morgan" || !moved.has(date)) continue;
    if (s.publisher === "The Bulletin") {
      const r = rows.find((x) => x.firm === "Morgan" && x.date === date);
      Object.assign(prints, { alp: r.alp, lnp: r.lnp });
    } else delete s.polls[id];
  }
}
links.sources = links.sources.filter((s) => Object.keys(s.polls).length);
const term = (date) => (date > "1974-05-18" ? "1974" : "1972");
for (const [date, lnp, , alp, , , key] of TABLE) {
  if (!key || !(changed.includes(date) || added.includes(date))) continue;
  const [obj, issued, page] = PAGES[key], url = "https://nla.gov.au/" + obj, id = `${term(date)}|vote|Morgan|${date}`;
  let s = links.sources.find((x) => x.url === url);
  if (!s) links.sources.push((s = { url, publisher: "The Bulletin", date: issued, page, read: "Read on the National Library's page image; matched on both first-preference figures", polls: {} }));
  s.polls[id] = { alp, lnp };
}
console.log(`corrected ${changed.length}: ${changed.join(" ")}\nadded ${added.length}: ${added.join(" ")}`);
if (!changed.length && !added.length) console.log("nothing to do");
else if (APPLY) {
  fs.writeFileSync("data/polls.json", JSON.stringify(polls, null, 2) + "\n");
  fs.writeFileSync("data/poll-source-links.json", JSON.stringify(links, null, linksRaw.includes('\n "sources"') ? 1 : 2) + "\n");
}
