/* spend-functions.mjs – keeps data/spend-functions.json, behind the "where the federal dollar goes"
   chart on Dawn's economy page: the Australian Government's spending by what it is for, in $m, by
   financial year (named by its end: "2026" is 2025–26).
     1965–1995  cash outlays by function (Reserve Bank, Australian Economic Statistics 1949–1950 to
                1996–1997, Table 2.16, from the Budget papers)
     2000 on    accrual expenses by function (Treasury's Final Budget Outcomes)
   The filed years stand. Each run reads Appendix A of the newest Final Budget Outcome and files its
   two outcome years, so September's release adds a year by itself. */
import { existsSync, readFileSync } from "node:fs";
import { docXml, editionLinks, get, isDocx, linked, PAGES } from "./gov-spending.mjs";
import { steady } from "./steady-json.mjs";
import { writeAtomic } from "./extract-common.mjs";

const OUT = "data/spend-functions.json";
/* each part → the appendix row that states it */
const ROWS = { defence: "Defence", welfare: "Total social security and welfare", health: "Total health", education: "Total education",
  interest: "Public debt interest", states: "General purpose inter-government transactions", total: "Total expenses" };

const cellText = (c) => [...c.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((t) => t[1]).join("").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
/* the appendix's Word XML → { year: parts }, one entry per column headed "Outcome" */
export function functionYears(xml) {
  const out = {}, seen = {};
  for (const [tbl] of xml.matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>/g)) {
    const rows = [...tbl.matchAll(/<w:tr[ >][\s\S]*?<\/w:tr>/g)].map((r) => [...r[0].matchAll(/<w:tc>[\s\S]*?<\/w:tc>/g)].map((c) => cellText(c[0])));
    const yi = rows.findIndex((c) => c.filter((x) => /^\d{4}[–-]\d{2}$/.test(x)).length >= 2);
    if (yi < 0 || !rows[yi + 1]) continue;
    const cols = rows[yi].map((x, i) => ({ i, y: /^(\d{4})[–-]\d{2}$/.exec(x)?.[1], kind: rows[yi + 1][i] })).filter((c) => c.y && /^Outcome/.test(c.kind || ""));
    let carry = "";
    for (const c of rows.slice(yi + 2)) {
      /* a label too long for its cell runs on to the next row, which holds the figures */
      if (c.slice(1).every((x) => !x)) { carry = c[0] + " "; continue; }
      const label = (/^[a-z]/.test(c[0]) ? carry + c[0] : c[0]).trim(); carry = "";
      for (const [k, name] of Object.entries(ROWS)) {
        if (label !== name) continue;
        for (const col of cols) {
          const v = Number(String(c[col.i]).replace(/,/g, ""));
          if (!c[col.i] || !Number.isFinite(v)) throw new Error(`${name} ${col.y}: ${JSON.stringify(c[col.i])}`);
          const y = +col.y + 1;
          (out[y] ||= {})[k] = v;
          seen[y] = (seen[y] || 0) + 1;
        }
      }
    }
  }
  const ys = Object.keys(out);
  if (!ys.length) throw new Error("no outcome columns in the appendix");
  for (const y of ys) for (const k of Object.keys(ROWS)) if (out[y][k] == null) throw new Error(`${y}: no "${ROWS[k]}" row`);
  return out;
}
export function yearBad(y, r) {
  const named = r.defence + r.welfare + r.health + r.education + r.interest + r.states;
  if (!Object.values(r).every((v) => Number.isFinite(v) && v >= 0)) return y + ": a figure is missing or negative";
  return named > r.total ? y + ": the parts exceed the total" : null;
}

async function newest() {
  const page = (await get(PAGES.fbo)).toString("utf8"), { direct, archive } = editionLinks("fbo", page, PAGES.fbo);
  const sets = direct.length ? [direct] : [];
  if (archive) sets.push(linked((await get(archive)).toString("utf8"), archive, /href="(fbo\/download\/[^"/]+\.docx)"/g));
  const read = [];
  for (const set of sets) {
    for (const url of [...set].sort((a, b) => /appendix_a/i.test(b) - /appendix_a/i.test(a))) {
      const buf = await get(url);
      if (!isDocx(buf)) continue;
      const xml = docXml(buf);
      if (!xml.includes(">Total expenses<") || !/social security and welfare/i.test(xml)) continue;
      try { read.push({ url, years: functionYears(xml) }); break; } catch (e) { if (/appendix_a/i.test(url)) throw e; }
    }
  }
  if (!read.length) throw new Error("no Final Budget Outcome holds the function table");
  return read.sort((a, b) => Math.max(...Object.keys(b.years)) - Math.max(...Object.keys(a.years)))[0];
}

async function main() {
  const old = JSON.parse(readFileSync(OUT, "utf8"));
  const i = process.argv.indexOf("--fixture");
  const n = i >= 0 && existsSync(process.argv[i + 1]) ? { url: old.sources.newest, years: functionYears(readFileSync(process.argv[i + 1], "utf8")) } : await newest();
  const years = { ...old.years };
  for (const [y, r] of Object.entries(n.years)) years[y] = r;
  const bad = Object.entries(years).map(([y, r]) => yearBad(y, r)).filter(Boolean);
  if (Math.max(...Object.keys(n.years)) < Math.max(...Object.keys(old.years))) bad.push("the newest outcome is older than the file's");
  if (bad.length) { console.error(bad.join("\n")); process.exit(2); }
  const next = { _about: old._about, sources: { ...old.sources, newest: n.url }, years };
  const changed = JSON.stringify(old) !== JSON.stringify(next);
  if (changed && !process.argv.includes("--check")) writeAtomic(OUT, steady(next, { space: 1 }) + "\n");
  console.log("SPENDFN_STATUS " + JSON.stringify({ changed, newest: Math.max(...Object.keys(years).map(Number)) }));
}
if (process.argv[1] && process.argv[1].endsWith("spend-functions.mjs")) main().catch((e) => { console.error(e.message); process.exit(1); });
