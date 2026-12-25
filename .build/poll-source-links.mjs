/* poll-source-links.mjs – data/poll-source-links.json, read by poll: pages found on 25 December 2026 for polls the
   ledger had no source for (.build/imports/find-poll-sources.mjs). Both this term's polls and the past terms' join it. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "data", "poll-source-links.json");
export const pollSourceLinks = () => (fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, "utf8")).sources : []);

let byPoll;
/* the pages that print one poll: term is the year it opened (or "now"), kind is vote, leader, dem or issues */
export function sourcesFor(term, kind, firm, date) {
  if (!byPoll) {
    byPoll = new Map();
    for (const s of pollSourceLinks()) for (const [id, { at }] of Object.entries(s.polls)) {
      if (!byPoll.has(id)) byPoll.set(id, []);
      byPoll.get(id).push({ url: s.url + (at ? "#" + at : ""), label: "Source report", publisher: s.publisher });
    }
  }
  return byPoll.get(`${term}|${kind}|${firm}|${date}`) || [];
}
