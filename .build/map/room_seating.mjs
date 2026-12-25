/* room_seating.mjs: where members sit in the parliaments whose own seating plans say, place by place, for the Dawn
   map's chambers: map/data/seats-<election>.json, or -lc.json for an upper house. Transcribed from:
     Tasmania's House of Assembly, 10 August 2026 (read 25 December 2026, as was everything here)
       https://www.parliament.tas.gov.au/__data/assets/pdf_file/0020/109127/Seating-Plan-10.8.26.pdf
     Tasmania's Legislative Council, undated
       https://www.parliament.tas.gov.au/legislative-council/chamberlc
     the ACT's Assembly, January 2025, and the Northern Territory's, 26 September 2016, November 2020 (the date of the
     file) and 15 October 2024: each soon after its election, from the Wayback Machine's copies (the links are below)
   The drawn rooms carry each plan's places (rooms.mjs): the numbers printed on Tasmania's and the ACT's, and for the
   Territory's grid of portraits the side of the chair, front or back row, and the count from the Speaker's end.
     node .build/map/room_seating.mjs, then git add the files */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { steady } from "../steady-json.mjs";

const DATA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../map/data"), read = (f) => JSON.parse(fs.readFileSync(path.join(DATA, f), "utf8"));
const from = (n, text) => Object.fromEntries(text.split(", ").map((x, i) => [x, String(n + i)]));

/* ----- numbered plans, by member ----- */
const TAS = "Jeremy Rockliff, Guy Barnett, Eric Abetz, Bridget Archer, Felix Ellis, Gavin Pearce, Roger Jaensch, Rosalie Woodruff, Vica Bayley, Shane Broad, Dean Winter, Ella Haddad, Janie Finlay, Josh Willie, Meg Brown, Anita Dow, Jen Butler, Brian Mitchell, Jess Greene, Craig Garland, David O'Byrne, Helen Burnet, Cecily Rosol, Tabatha Badger, Kristie Johnston, George Razay, Peter George, Carlo Di Falco, Mark Shelton, Michael Ferguson, Rob Fairs, Madeleine Ogilvie, Jane Howlett, Marcus Vermey";
// (the ninth place is Clare Glade-Wright's, who won Huon from Dean Harriss in May 2026: Harriss sits there in the 2025 council)
const TAS_LC = "Tania Rattray, Kerry Vincent, Jo Palmer, Luke Edmunds, Meg Webb, Mike Gaffney, Cassy O'Connor, Ruth Forrest, Dean Harriss, Sarah Lovell, Bec Thomas, Casey Hiscutt, Rosemary Armitage, Nick Duigan";
// (1 is the Speaker's chair; 1a, kept for the Speaker on the floor, stays empty)
const ACT = "Andrew Barr, Yvette Berry, Rachel Stephen-Smith, Tara Cheyne, Chris Steel, Suzanne Orr, Michael Pettersson, Marisa Paterson, Caitlin Tough, Taimus Werner-Gibbings, Leanne Castley, Jeremy Hanson, Ed Cocks, Peter Cain, Deborah Morris, James Milligan, Chiaka Barry, Elizabeth Lee, Shane Rattenbury, Laura Nuttall, Andrew Braddock, Jo Clay, Fiona Carrick, Thomas Emerson";

/* ----- the Territory's, by electorate: each side's front row and back row from the Speaker's end, the last two in front
   and the last three behind on the curve ("-" is the place kept for the Speaker or the Serjeant) ----- */
const grid = ([Lf, Lb, Rf, Rb]) => Object.fromEntries(Object.entries({ Lf, Lb, Rf, Rb }).flatMap(([row, text]) => text.split(", ").map((n, i) => [n, `${row}${i + 1}`])).filter(([n]) => n !== "-"));
const NT = {
  nt16: ["Nightcliff, Fannie Bay, Wanguri, Barkly, Johnston, Sanderson", "Port Darwin, Casuarina, Drysdale, Braitling, Arnhem, Katherine, Fong Lim", "Spillett, Daly, Nelson, Arafura, Brennan, Karama", "Nhulunbuy, Araluen, -, Blain, -, Namatjira, Stuart"],
  nt20: ["Nightcliff, Fannie Bay, Wanguri, Drysdale, Casuarina, Port Darwin", "Fong Lim, Arnhem, Gwoja, Sanderson, Johnston, Arafura, Blain", "Barkly, Spillett, Nelson, Brennan, Araluen, -", "Braitling, Daly, Katherine, Namatjira, Mulka, Goyder, -"],
  nt24: ["Barkly, Spillett, Nelson, Brennan, Sanderson, Fong Lim", "Braitling, Namatjira, Katherine, Port Darwin, Casuarina, Goyder, Blain", "Daly, Arnhem, Mulka, -, Drysdale, Fannie Bay", "Arafura, Gwoja, Johnston, Nightcliff, -, Karama, Wanguri"],
};

const WB = (at, url) => `https://web.archive.org/web/${at}/${url}`, NTP = "https://parliament.nt.gov.au/__data/assets/pdf_file/";
const PLANS = {
  tas25: ["10 August 2026", "https://www.parliament.tas.gov.au/__data/assets/pdf_file/0020/109127/Seating-Plan-10.8.26.pdf", from(1, TAS), "Jacquie Petrusma"],
  "tas25-lc": ["December 2026", "https://www.parliament.tas.gov.au/legislative-council/chamberlc", from(1, TAS_LC), "Craig Farrell"],
  act24: ["January 2025", WB(20250115150828, "https://www.parliament.act.gov.au/__data/assets/pdf_file/0003/2628840/Eleventh-Assembly-seating-plan-Jan-2025-version.pdf"), from(2, ACT), "Mark Parton"],
  nt16: ["26 September 2016", WB(20170306175938, NTP + "0007/375289/seating_plan.pdf"), grid(NT.nt16), "Goyder"],
  nt20: ["November 2020", WB(20210327131240, NTP + "0016/932101/Seating-plan.pdf"), grid(NT.nt20), "Karama"],
  nt24: ["15 October 2024", WB(20250305131120, NTP + "0016/932101/One-page-seating-plan-Dec-2024.pdf"), grid(NT.nt24), "Araluen"],
};

// everyone elected is on the plan, once, or in the chair
const plain = (n) => { const [s, g] = n.split(", "); return g ? `${g} ${s}` : s; }, low = (xs) => xs.map((n) => n.toLowerCase()).sort().join("; ");
function members(key) {
  if (key.endsWith("-lc")) return read(`senate-${key.slice(0, -3)}.json`).senators.map((s) => s.n);
  const d = read(`res-${key}.json`).divs;
  return key.startsWith("nt") ? d.map((x) => x.n) : d.flatMap((x) => x.c.filter((c) => c[6] === 1).map((c) => plain(c[0])));
}
for (const [key, [plan, source, at, chair]] of Object.entries(PLANS)) {
  const a = low([...Object.keys(at), chair]), b = low(members(key));
  if (a !== b) throw new Error(`${key}: the plan has ${a}; the members are ${b}`);
  if (new Set(Object.values(at)).size !== Object.keys(at).length) throw new Error(`${key}: two members in one place`);
  fs.writeFileSync(path.join(DATA, `seats-${key}.json`), steady({ plan, source, at }));
  console.log(`seats-${key}.json`, Object.keys(at).length);
}
