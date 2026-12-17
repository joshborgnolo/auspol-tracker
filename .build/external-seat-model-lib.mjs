import { readFileSync } from "node:fs";
import { TZ } from "./dispatch-clock/clock.mjs";

export const SEATS = 150;

export const num = (value) => {
  const n = Number(String(value).replace(/[,“”\s]/g, "").replace(/%$/, ""));
  if (!Number.isFinite(n) || n < 0 || n > SEATS) throw new Error(`implausible seat figure: ${value}`);
  return n;
};

export const clean = (value) => String(value).replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
  .replace(/&#8211;|&#8212;|&ndash;|&mdash;/g, "–").replace(/\s+/g, " ").trim();

export const textOf = (html) => clean(String(html)
  .replace(/<(script|style|svg)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
  .replace(/<(?:br|p|div|section|article|li|h[1-6]|tr|table|button)\b[^>]*>|<\/(?:p|div|section|article|li|h[1-6]|tr|td|th|table|button|span|strong|b|a|label)>/gi, "\n")
  .replace(/<[^>]+>/g, " ")
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">"));

function defaultPartyKey(label) {
  const s = label.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim();
  const aliases = {
    alp: "ALP", labor: "ALP", lab: "ALP", "australian labor party": "ALP",
    lnp: "LNP", "l/np": "LNP", "l-nc": "LNP", "l–nc": "LNP", coalition: "LNP",
    "liberal/national coalition": "LNP", "liberal–national coalition": "LNP",
    "liberal-national coalition": "LNP", "liberal/national": "LNP",
    on: "ONP", onp: "ONP", "one nation": "ONP", "one nation party": "ONP",
    "pauline hanson": "ONP", "pauline hanson's one nation": "ONP",
    grn: "GRN", green: "GRN", greens: "GRN", "australian greens": "GRN",
    ind: "IND", independent: "IND", independents: "IND",
    "independent / crossbench": "IND",
    "independents & others": "XOTH", "crossbench": "XBK",
    oth: "OTH", other: "OTH", others: "OTH", "other parties": "OTH",
    lib: "LIB", liberal: "LIB", "liberal / lnp": "LIB",
    nat: "NAT", nationals: "NAT", "national party": "NAT",
    kap: "KAP", "katter's australian party": "KAP",
    ca: "CA", "centre alliance": "CA", csa: "CSA",
    "community strong australia": "CSA",
    uap: "UAP",
  };
  return aliases[s] || null;
}

export function stat(type, rows, { aliases = {}, total = SEATS, partial = false } = {}) {
  if (!Array.isArray(rows) || !rows.length) throw new Error(`${type}: no seat rows`);
  const parties = rows.map((row) => {
    const label = clean(row.label);
    const canonical = aliases[label] || defaultPartyKey(label);
    if (!canonical) throw new Error(`${type}: unmapped party "${label}"`);
    const seats = num(row.seats);
    const out = { label, canonical, seats };
    if (row.components) out.components = row.components.map((part) => ({
      label: clean(part.label),
      seats: num(part.seats),
      ...(part.range ? { range: part.range.map(num) } : {}),
    }));
    if (out.components && out.components.reduce((sum, part) => sum + part.seats, 0) !== seats) {
      throw new Error(`${type}: ${label} components do not match its total`);
    }
    if (row.range) {
      const range = row.range.map(num);
      if (range[0] > range[1]) throw new Error(`${type}: inverted range for ${label}`);
      out.range = range;
    }
    return out;
  });
  const totalSeats = parties.reduce((sum, row) => sum + row.seats, 0);
  const delta = total !== null ? totalSeats - total : 0;
  if (total !== null && Math.abs(delta) > 2 && !partial) {
    throw new Error(`${type}: parties total ${totalSeats}, expected ${total} (rounding tolerance 2)`);
  }
  return { type, parties, sum: totalSeats, expectedTotal: total, partial: partial || Math.abs(delta) > 2 };
}

export function groups(text, start, end) {
  const a = text.indexOf(start);
  if (a < 0) throw new Error(`missing section anchor "${start}"`);
  const b = end ? text.indexOf(end, a + start.length) : -1;
  return text.slice(a + start.length, b < 0 ? undefined : b);
}

export function linesAfter(text, ask) {
  const at = text.indexOf(ask);
  if (at < 0) throw new Error(`missing anchor "${ask}"`);
  return text.slice(at + ask.length).split("\n").map((s) => s.trim()).filter(Boolean);
}

const sydneyDateFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
});

export function sydneyDay(date) {
  const parts = Object.fromEntries(sydneyDateFmt.formatToParts(date).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function weekOf(date) {
  const local = new Date(`${sydneyDay(date)}T00:00:00.000Z`);
  const day = local.getUTCDay() || 7;
  local.setUTCDate(local.getUTCDate() - day + 1);
  return local.toISOString().slice(0, 10);
}

export function nextDoc(doc, health) {
  return {
    schemaVersion: 1,
    description: "Daily as-published Australian federal seat-model observations keyed by Sydney date; means, medians, favourites, central counts and MRP waves on separate records, with sourced manual history preserved.",
    sources: doc.sources || [],
    snapshots: doc.snapshots || [],
    health,
  };
}

export function loadDoc(path) {
  try {
    const doc = JSON.parse(readFileSync(path, "utf8"));
    if (doc.schemaVersion !== 1 || !Array.isArray(doc.snapshots) || typeof doc.health !== "object") throw new Error("invalid snapshot store schema");
    return doc;
  } catch (error) {
    if (error.code === "ENOENT") return nextDoc({ sources: [] }, {});
    throw error;
  }
}

export function mergeStore(doc, { source, results, collectedAt, now }) {
  if (!Array.isArray(results)) throw new Error(`${source.id}: results must be an array`);
  for (const result of results) {
    if (!result.error && (!Array.isArray(result.statistics) || result.statistics.length === 0)) throw new Error(`${source.id}: result has no statistics`);
  }
  const sources = [...doc.sources];
  if (!sources.some((item) => item.id === source.id)) {
    sources.push({ id: source.id, name: source.name, site: source.url, model: source.model });
    sources.sort((a, b) => a.id.localeCompare(b.id));
  }
  const before = doc.health[source.id] || {};
  const error = results.filter((row) => row.error).map((row) => row.error).join(" | ") || null;
  const health = {
    ...doc.health,
    [source.id]: {
      ...before,
      lastAttempt: collectedAt,
      lastSuccess: error ? before.lastSuccess || null : collectedAt,
      failures: error ? (before.failures || 0) + 1 : 0,
      error,
    },
  };
  const successes = results.filter((row) => !row.error);
  const incoming = successes.map((result) => ({
    week: weekOf(now),
    day: sydneyDay(now),
    collectedAt,
    source: source.id,
    model: source.model,
    publishedAt: result.publishedAt || null,
    inputThrough: result.inputThrough || null,
    periodLabel: result.periodLabel || null,
    scenarios: result.scenarios || null,
    url: result.url || source.url,
    statistics: result.statistics,
    ...(result.summary ? { summary: result.summary } : {}),
    proof: result.proof || null,
  }));
  const observationKey = (row) => row.day || row.week;
  const snapshots = doc.snapshots.filter((old) => !incoming.some((row) => row.source === old.source && row.model === old.model && observationKey(row) === observationKey(old)));
  const out = nextDoc({ sources }, health);
  out.snapshots = [...snapshots, ...incoming].sort((a, b) => observationKey(a).localeCompare(observationKey(b)) || a.source.localeCompare(b.source) || a.model.localeCompare(b.model));
  out.updatedAt = collectedAt;
  return out;
}
