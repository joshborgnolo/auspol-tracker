#!/usr/bin/env node
// Publish the saved article PDFs behind Nielsen and McNair polls, and link each from its poll
// (owner's call, 27 Dec 2026: the site is for his own use; if it gains readers, unlink them).
import fs from "node:fs";
import path from "node:path";
import { ARTICLES, SITE, PUBLIC_DIR, articleAddresses, articleFiles, parsePublic } from "../poll-articles.mjs";

const APPLY = process.argv.includes("--apply");
const read = file => JSON.parse(fs.readFileSync(file, "utf8"));
const data = read("data/polls.json"), history = read("data/history-polls-2004-2025.json");
const publicFile = `${ARTICLES}/public.txt`, prefix = `${SITE}${PUBLIC_DIR}/`;
const files = articleFiles(), byAddress = new Map();
for (const [name, address] of Object.entries(articleAddresses())) if (address && /\.pdf$/i.test(name)) byAddress.set(address, [...(byAddress.get(address) || []), name]);
const open = new Set(parsePublic(fs.readFileSync(publicFile, "utf8")).map(r => r.name));
const added = new Set();
let links = 0;
const rows = [...Object.values(data.cyclePolls).flat(), ...history.polls].filter(row => /Nielsen|McNair/.test(row.firm || row.house));
for (const row of rows) {
  const held = [row.url, row.releaseUrl, ...(row.sources || []).map(s => s.url)].filter(Boolean);
  const names = new Set(held.flatMap(url => url.startsWith(prefix) ? [url.slice(prefix.length)] : byAddress.get(url) || []));
  for (const name of names) {
    if (!files.has(name) || !/^[A-Za-z0-9_.-]+$/.test(name)) continue;
    if (!open.has(name)) { open.add(name); added.add(name); }
    const url = prefix + name;
    if (held.includes(url)) continue;
    const publisher = (row.sources || []).find(s => (byAddress.get(s.url) || []).includes(name))?.publisher;
    row.sources = [...(row.sources || []), { label: "Self-hosted article PDF", url, ...(publisher ? { publisher } : {}) }];
    links++;
  }
}
// a filed group figure names its report by the article's link: move it to our copy too
const addresses = articleAddresses(), groupFile = "data/group-history-waves.json";
let groups = fs.readFileSync(groupFile, "utf8");
const ours = new Set(fs.readFileSync(publicFile, "utf8").split("\n").filter(line => line.includes("a Nielsen or McNair poll's report")).map(line => line.split("#")[0].trim()));
for (const name of [...ours, ...added]) if (addresses[name]) groups = groups.replaceAll(JSON.stringify(addresses[name]), JSON.stringify(prefix + name));
if (APPLY) {
  fs.writeFileSync(groupFile, groups);
  const serialise = value => JSON.stringify(value, null, 2) + "\n";
  fs.writeFileSync("data/polls.json", serialise(data));
  fs.writeFileSync("data/history-polls-2004-2025.json", serialise(history));
  if (added.size) fs.appendFileSync(publicFile, [...added].sort().map(name => `${name}  # a Nielsen or McNair poll's report, published by the owner's request of 27 December 2026\n`).join(""));
}
console.log(JSON.stringify({ applied: APPLY, published: added.size, links }));
