#!/usr/bin/env node
/** Assimilate the cached Freshwater XLSX workbooks' leadership figures.
 * All arithmetic and source joins are checked before canonical polls.json is
 * rewritten. This script never changes an existing printed reading.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CACHE, modernWorkbookData } from "../extract-freshwater-issues.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
const POLLS = process.env.FRESHWATER_POLLS_PATH || path.join(ROOT, "data", "polls.json");
const rounded = (v) => Math.round(v);

function one(rows, test, label) {
  const found = rows.filter(test);
  if (found.length !== 1) throw new Error(`${label}: expected exactly one canonical row, got ${found.length}`);
  return found[0];
}

function sameReading(existing, replacement, label) {
  if (existing != null && JSON.stringify(existing) !== JSON.stringify(replacement)) {
    throw new Error(`${label}: existing canonical reading differs from the workbook: ${JSON.stringify(existing)} != ${JSON.stringify(replacement)}`);
  }
}

export function backfillLeadership(doc, modern) {
  const out = structuredClone(doc);
  for (const [month, meta] of Object.entries(modern.metadata)) {
    const poll = one(out.polls, (p) => p.pollster === "Freshwater" && p.date === meta.fieldworkEnd, `${month} voting-intention row`);
    if (poll.dateStart !== meta.fieldworkStart) throw new Error(`${month}: workbook fieldwork ${meta.fieldworkStart} != poll's ${poll.dateStart}`);
    if (poll.sample !== meta.sample) throw new Error(`${month}: workbook sample ${meta.sample} != poll's ${poll.sample}`);
    const approval = one(out.approval, (r) => r.firm === "Freshwater" && r.date === meta.fieldworkEnd, `${month} favourability row`);
    const ratings = modern.leadership[month];
    const slots = [["Albanese", "alb"], [approval.oppName, "opp"], ["Hanson", "han"]];
    const detail = {};
    for (const [leader, slot] of slots) {
      const source = ratings[leader];
      if (!source) {
        if (approval[slot] != null) throw new Error(`${month}: canonical ${slot} net ${approval[slot]} has no workbook rating`);
        continue;
      }
      const printedNet = modern.leadershipNets[month]?.[leader];
      if (!Number.isFinite(printedNet)) throw new Error(`${month}: no printed NET reading for ${leader}`);
      const net = rounded(printedNet);
      if (approval[slot] != null && approval[slot] !== net) throw new Error(`${month}: ${slot} net ${approval[slot]} != workbook's rounded ${net}`);
      if (approval[slot] == null) approval[slot] = net;
      const split = { app: source.app, dis: source.dis, neutral: source.neutral, neverHeard: source.neverHeard };
      const total = Object.values(split).reduce((a, b) => a + b, 0);
      if (Math.abs(total - 100) > 0.2) throw new Error(`${month}: ${slot} rating cells total ${total}, not 100`);
      detail[slot] = split;
    }
    if (approval.detail != null) sameReading(approval.detail, detail, `${month} approval.detail`);
    approval.detail = detail;

    const ppmSource = modern.preferredPm[month];
    if (!Number.isFinite(ppmSource.Albanese) || !Number.isFinite(ppmSource[approval.oppName])) {
      throw new Error(`${month}: preferred-PM table lacks ${approval.oppName || "the opposition leader"}`);
    }
    const ppm = { alb: rounded(ppmSource.Albanese), opp: rounded(ppmSource[approval.oppName]) };
    const existing = out.ppm.find((r) => r.firm === "Freshwater" && r.date === meta.fieldworkEnd);
    if (existing) {
      sameReading({ alb: existing.alb, opp: existing.opp }, ppm, `${month} preferred PM`);
      if (existing.oppName !== approval.oppName) throw new Error(`${month}: preferred-PM opponent slot mismatch`);
    } else {
      out.ppm.push({ date: meta.fieldworkEnd, firm: "Freshwater", alb: ppm.alb, opp: ppm.opp, han: null, oppName: approval.oppName, extra: null });
    }
  }
  out.ppm.sort((a, b) => a.date.localeCompare(b.date));
  return out;
}

export function render(doc) {
  return `${JSON.stringify(doc, null, 2)}\n`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const before = JSON.parse(fs.readFileSync(POLLS, "utf8"));
  const modern = modernWorkbookData(CACHE);
  const after = backfillLeadership(before, modern);
  const next = render(after), previous = render(before);
  if (next === previous) {
    console.log("freshwater workbooks: canonical leadership unchanged");
  } else if (process.argv.includes("--check")) {
    console.error("freshwater workbooks: canonical leadership is stale; rerun without --check");
    process.exitCode = 1;
  } else {
    fs.writeFileSync(POLLS, next);
    console.log(`freshwater workbooks: wrote ${POLLS}`);
  }
}
