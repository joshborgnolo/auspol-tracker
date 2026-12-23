#!/usr/bin/env node
/* The Age Poll's 1976-77 national voting-intention waves (Irving Saulwick and Associates with Beacon Research and
   the University of Melbourne's Department of Political Science, for The Age), read from newspapers.com page images.
   Five waves (Apr, Jun, Sep, Nov 1976, Mar 1977) come from the "Voting intentions" table printed with the Age's
   report of 4 Dec 1976 (page 1) and re-printed on 9 Jul 1977 (page 1); Mar 1977 and Jun 1977 are also read from their
   own reports (19 Mar 1977 page 1; 9 Jul 1977 page 1). The table prints the shares with the don't-knows distributed
   (the 4 Dec 1976 article gives the raw Nov wave as 46.0/41.2/2.0/2.6/2.1 with 6.1 per cent don't know, and
   46.0/0.939 = 49.0), which is the basis the store already uses for the Saulwick rows. Australia Party is kept inside
   'others' before its merger into the Australian Democrats (the Jun 1977 table row 'AP/Centre Party' is the new
   party and fills the Democrats lane). The 2PP is implied by last-election flows (FLOW_ERAS "1975"), as for the
   other Saulwick waves of the term. Idempotent: a row is added only if no row of that house sits on that date.
     node .build/imports/bootstrap-age-poll-1976-77.mjs          dry run
     node .build/imports/bootstrap-age-poll-1976-77.mjs --apply  write data/polls.json */
import { readFileSync } from "node:fs";
import { writeAtomic } from "../atomic-write.mjs";
import { FLOW_ERAS, impliedEraAlp2pp } from "../newtracker/flows.mjs";
const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
const HOUSE = "The Age Poll (Irving Saulwick and Associates in conjunction with Beacon Research and the University of Melbourne's Department of Political Science, for The Age)";
const WAVES = [
  { date: "1976-04-04", lnp: 50.4, alp: 43.2, dlp: 2.2, dem: null, oth: 4.2,
    note: `${HOUSE}, interviewed the weekend of 3-4 April 1976 among 2,000 voters of voting age in all States and the ACT (every Federal electorate but the Northern Territory); the figures are the April column of the 'Voting intentions' table in the Age of 4 December 1976 (page 1), the don't-knows distributed: Liberal/NCP 50.4, Labor 43.2, DLP 2.2, Australia Party 1.7 and others 2.5 (the last two folded into others, 4.2). The Age's own text gives the Government's lead as 7.2 per cent. The wave's own report (about 20 April) was not opened for the vote lane; the weekend dates come from the Age of 22 April 1976 (page 12).` },
  { date: "1976-06-15", dateApprox: "month", lnp: 50.6, alp: 44.1, dlp: 1.5, dem: null, oth: 3.8,
    note: `${HOUSE}, the June 1976 wave among 2,000 voters, from the 'Voting intentions' table in the Age of 4 December 1976 (page 1), the don't-knows distributed: Liberal/NCP 50.6, Labor 44.1, DLP 1.5, Australia Party 2.3 and others 1.5 (folded into others, 3.8); the Age's text gives the Government's lead as 6.5 per cent. The fieldwork weekend is not printed in anything opened, so the row carries the month (the date is mid-month).` },
  { date: "1976-09-19", lnp: 49.8, alp: 44.6, dlp: 1.6, dem: null, oth: 4.0,
    note: `${HOUSE}, interviewed the weekend of 18-19 September 1976 among 2,000 voters (Age of 5 October 1976, page 4, for the dates) as the 'Voting intentions' table in the Age of 4 December 1976 (page 1) prints it, the don't-knows distributed: Liberal/NCP 49.8, Labor 44.6, DLP 1.6, Australia Party 2.3 and others 1.7 (folded into others, 4.0); the Government's lead is 5.2 per cent.` },
  { date: "1976-11-21", lnp: 49.0, alp: 43.9, dlp: 2.1, dem: null, oth: 5.0, sample: 2000,
    note: `${HOUSE}, interviewed the weekend of 20-21 November 1976, a week before the 17.5 per cent devaluation, among 2,000 voters, reported in the Age of 4 December 1976 (page 1): raw Liberal/NCP 46.0, Labor 41.2, DLP 2.0, Australia Party 2.6, others 2.1 and 6.1 per cent don't know, and 49.0, 43.9, 2.1, 2.7 and 2.3 with the don't-knows distributed (Australia Party and others folded into others, 5.0). The store's row is the distributed figure.` },
  { date: "1977-03-06", lnp: 46.8, alp: 45.7, dlp: 2.7, dem: null, oth: 4.8, sample: 2000,
    note: `${HOUSE}, interviewed the weekend of 5-6 March 1977 (after Mr Hayden announced he would stand against Mr Whitlam), 2,000 voters, reported in the Age of 19 March 1977 (page 1): raw Liberal/NCP 44.0, Labor 43.0, DLP 2.5, Australia Party 2.7, others 1.8 and 6.0 per cent don't know; distributed 46.8, 45.7, 2.7, 2.9 and 1.9 (Australia Party and others folded into others, 4.8). The Government's lead is 1.1 per cent.` },
  { date: "1977-06-26", lnp: 39.4, alp: 46.5, dlp: 1.9, dem: 8.6, oth: 3.6, sample: 2000,
    note: `${HOUSE}, interviewed the weekend of 25-26 June 1977 (while Mr Fraser was in the United States, before Labor's Perth conference), 2,000 voters, reported in the Age of 9 July 1977 (page 1): Liberal/NCP 39.4, Labor 46.5, DLP 1.9, Australian Democrats 8.6 (the 'AP/Centre Party' row of the Age's table: Mr Chipp's party, which had absorbed the Australia Party) and others 3.6, don't-knows distributed. Labor leads by 7.1 per cent.` },
];
const rows = D.cyclePolls["1977"];
const changes = [];
for (const w of WAVES) {
  if (rows.some((p) => p.firm === "Saulwick" && p.date === w.date)) continue;
  const p = { date: w.date, firm: "Saulwick", lnp: w.lnp, alp: w.alp, grn: null, onp: null, dem: w.dem, dlp: w.dlp, oth: w.oth };
  p.sample = w.sample ?? 2000;
  if (w.dateApprox) p.dateApprox = w.dateApprox;
  p.tpp_alp = Math.round(impliedEraAlp2pp(FLOW_ERAS["1975"], p) * 10) / 10;
  p.tpp_lnp = Math.round((100 - p.tpp_alp) * 10) / 10;
  p.tppEra = "1975";
  const at = rows.findIndex((r) => r.date > w.date || (r.firm === "Election" && r.date >= w.date));
  rows.splice(at < 0 ? rows.length : at, 0, p);
  const k = "1977|Saulwick";
  const marker = `[${w.date}]`;
  const add = ` ${marker} ${w.note}`;
  const have = D.cyclePollBases[k];
  if (typeof have === "string" && !have.includes(marker)) D.cyclePollBases[k] = have + add;
  else if (have == null) D.cyclePollBases[k] = add.trim();
  changes.push(`${w.date} Saulwick ${w.lnp}/${w.alp}${w.dem != null ? "/" + w.dem : ""} 2PP ${p.tpp_alp}`);
}
console.log(changes.length ? changes.join("\n") : "no changes");
if (changes.length && process.argv.includes("--apply")) {
  for (const b of Object.keys(D.cyclePolls)) D.cyclePolls[b].sort((a, c) => (a.date < c.date ? -1 : a.date > c.date ? 1 : a.firm === "Election" ? 1 : c.firm === "Election" ? -1 : 0));
  writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
}
