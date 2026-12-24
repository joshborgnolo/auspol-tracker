/* cyc-early-terms: the 1940–72 historical cycles, plus the 2026-12-10 source audit
   (data/polls.json and data/early-gallup-waves.json). Data pins, then the page:
   - e1951/e1954 carry the AEC pairs (ALP 49.3 / 50.7), and so do the two
     terms' Election sentinels and the cycle end results built from them;
   - every FLOW_ERAS set from 1943 to 1954 reproduces its own election
     (the one free constant solved), 1955 carries the pooled DLP 0.27 and
     lands 1958 exactly, and every era row's stored tpp is its set's figure;
   - the Trove corpus' final waves put 1946, 1951 and 1954 back into the
     accuracy record (.build/imports/bootstrap-trove-final-waves.mjs: firm "Morgan",
     tppEra-tagged, no dateApprox; exact-day Morgan waves now include
     1966 and 1969, while dates known only by month remain ineligible)
     at err 1946 +0.7 / 1951 −1.5 / 1954 −1.9, 1949 scores on
     its 1949-12-03 final, and 1977 scores Morgan's restored final 26–27
     Nov wave (the aeforecasts mirror dropped it; The Bulletin's 10 Dec
     1977 election-day trend table carries it – note on 1977|Morgan) at
     +3.2 on the standard 14-day window;
   - the source-polls CSV export marks month-placeholder dates in a
     date_approx column, fed by gen-data's dateApprox passthrough on the
     cycle-source rows;
   - the static results table names the side that formed government
     (1954, 1961, 1969, 1990, 1998 went to the 2PP loser), and the worst-
     miss sentence names the lone house instead of "every house";
   - the page itself: Past cycles renders in both designs without console
     errors, and a month-placeholder dot's tooltip label reads "May 1954"
     style (cycDotDate with approx).
   BASE=<checkout> overrides the default repo root. */
import http from "node:http";
import { readFile } from "node:fs/promises";
import { readFileSync, readdirSync } from "node:fs";
import { extname, join } from "node:path";
import puppeteer from "puppeteer-core";

const ROOT = process.env.BASE || (await import("node:url")).fileURLToPath(new URL("../../", import.meta.url));
const PORT = 8987;
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".xml": "application/xml", ".woff2": "font/woff2" };

let fails = 0;
const ok = (c, m) => { if (c) console.log("  ok   " + m); else { fails++; console.log("  FAIL " + m); } };

const pickAsset = (prefix, from = ".build/newtracker/assets") => {
  const hits = readdirSync(join(ROOT, from)).filter((f) => f.startsWith(prefix) && f.endsWith(".js"));
  if (hits.length !== 1) throw new Error(`${prefix}: ${hits.length} assets, expected 1`);
  return join(ROOT, from, hits[0]);
};
const D = JSON.parse(readFileSync(join(ROOT, "data/polls.json"), "utf8"));
const { FLOW_ERAS, impliedEraAlp2pp } = await import(join(ROOT, ".build/newtracker/flows.mjs"));
const bundle = readFileSync(pickAsset("9f09dca2-"), "utf8");
const grab = (name) => { const i = bundle.indexOf("const " + name + " = "); return JSON.parse(bundle.slice(i + name.length + 9, bundle.indexOf("\n", i)).replace(/;$/, "")); };

console.log("data");
ok(D.elections.e1940 && D.elections.e1940.alp === 40.16 && D.elections.e1940.lnp === 43.75 && D.elections.e1940.tpp_alp === 50.3, "e1940 opens on the sourced 1940 primary and Mackerras-estimated 2PP");
ok(FLOW_ERAS[1940].oth === 0.6302 && FLOW_ERAS[1940].bt === 4.08, "the 1940 flow records its +4.08 right-edge backtest miss, not a fabricated match");
ok(D.cyclePolls["1943"].find((p) => p.firm === "Morgan" && p.date === "1943-08-20")?.lnp === 38, "closing-1943 has its real 20 Aug final alongside the three non-final waves");
const dec1955 = D.cyclePolls["1955"].find((p) => p.date === "1955-12-09");
ok(dec1955 && !D.cyclePolls["1958"].some((p) => p.date === "1955-12-15"), "the pre-election Dec 1955 final rekeys out of the 1958 bucket without a duplicate");
ok(dec1955?.dlp === null && dec1955?.oth === 5 && dec1955?.tppEra === "1954", "December 1955 follows 1954's no-DLP-lane rule, retaining Anti-Communist Labor in OTH5");
ok(dec1955?.raw?.dlp === 4 && dec1955?.raw?.oth === 1 && dec1955?.und === 7, "the printed 4/1 split and seven undecided stay verbatim in raw evidence");
ok(D.elections.e1951.tpp_alp === 49.3 && D.elections.e1951.tpp_lnp === 50.7, "e1951 ALP 49.3 / L-NP 50.7");
ok(D.elections.e1954.tpp_alp === 50.7 && D.elections.e1954.tpp_lnp === 49.3, "e1954 ALP 50.7 / L-NP 49.3");
for (const b of ["1951", "1954"]) {
  const s = D.cyclePolls[b].find((p) => p.firm === "Election");
  ok(s.tpp_alp === D.elections["e" + b].tpp_alp, `cyclePolls.${b} sentinel matches e${b}`);
}
for (const y of ["1940", "1943", "1946", "1949", "1951", "1954"]) {
  const e = D.elections["e" + y];
  const self = impliedEraAlp2pp(FLOW_ERAS[y], { alp: e.alp, oth: 100 - e.alp - e.lnp });
  ok(Math.abs(self - e.tpp_alp) < 0.01, `FLOW_ERAS[${y}] reproduces ${y} (${self.toFixed(2)} v ${e.tpp_alp})`);
}
ok(FLOW_ERAS[1955].dlp === 0.27, "FLOW_ERAS[1955] carries the pooled DLP 0.27");
ok(Math.abs(impliedEraAlp2pp(FLOW_ERAS[1955], { alp: 42.81, dlp: 9.41, oth: 1.23 }) - 45.9) < 0.01, "1955 set lands 1958 (DLP 9.41 itemised)");
let drift = 0;
for (const rows of Object.values(D.cyclePolls))
  for (const p of rows) if (p.tppEra != null) {
    const a = Math.round(impliedEraAlp2pp(FLOW_ERAS[p.tppEra], p) * 10) / 10;
    if (a !== p.tpp_alp) drift++;
  }
ok(drift === 0, `every era row's tpp is its set's figure (${drift} drifted)`);
ok(!D.cyclePolls["1951"].some((p) => p.date === "1949-12-15"), "the mis-dated 1949-12-15 wave left the 1949–51 term");
const fin = D.cyclePolls["1949"].find((p) => p.date === "1949-12-03");
ok(fin && fin.tppEra === "1946" && !fin.dateApprox, "1949's final wave sits in its own term, dated 1949-12-03");
/* The Trove finals (bootstrap-trove-final-waves.mjs): real publication weeks,
   so no dateApprox; primaries and era tags pinned here, their implied tpp
   covered by the drift loop above. */
for (const [b, date, alp, lnp, oth, era] of [
  ["1946", "1946-09-27", 54, 44, 2, "1943"],
  ["1951", "1951-04-22", 47, 52, 1, "1949"],
  ["1954", "1954-05-23", 48, 46, 1, "1951"],
]) {
  const r = D.cyclePolls[b].find((x) => x.date === date && x.firm === "Morgan");
  ok(r && r.alp === alp && r.lnp === lnp && r.oth === oth && r.tppEra === era && !r.dateApprox,
     `Trove final ${date}: ${alp}/${lnp}/${oth}, tppEra ${era}, no dateApprox`);
}

const acc = grab("accuracy"), defs = grab("CYCLE_DEFS");
const years = acc.cycles.map((c) => c.year);
ok(acc.cycles.length === 30, `30 elections in the final-polls record (${acc.cycles.length}), including closing-1943/1955 and primary-only 1990`);
const primaryOnly = acc.cycles.find((c) => c.year === 1990);
ok(primaryOnly?.primaryOnly && primaryOnly.houses.length === 4 && primaryOnly.houses.every((h) => h.alp2pp === null && h.err === null && h.alp2ppImp === null && h.errImp === null), "1990's sourced primaries do not invent a two-party score");
for (const [year, date, err] of [[1966, "1966-11-20", -3.4], [1969, "1969-10-18", -1]]) {
  const c = acc.cycles.find((x) => x.year === year);
  ok(c?.houses[0]?.firm === "Roy Morgan" && c.houses[0].date === date && c.err === err,
   `${year}'s exact-day Morgan forecast scores at ${err}, not from a month placeholder`);
}
for (const [y, date, err] of [[1943, "1943-08-20", -2.5], [1946, "1946-09-27", 0.7], [1951, "1951-04-22", -1.5], [1954, "1954-05-23", -1.9], [1955, "1955-12-09", 0.5]]) {
  const c = acc.cycles.find((x) => x.year === y);
  ok(c && c.n === 1 && c.houses[0].firm === "Roy Morgan" && c.houses[0].date === date && c.houses[0].err === err && c.err === err,
     `${y} scores the source-proven ${date} final at err ${err}, not a nearby non-final wave or placeholder`);
}
/* 1977's restored final wave: the aeforecasts mirror ends 1977-11-20, but
   The Bulletin's 10 Dec 1977 issue printed one more trend-table line for the
   26–27 Nov fieldwork (filed by hand, note on 1977|Morgan); that lands in the
   standard 14-day window 13 days out, so the day-old 21-day override is gone.
   The later 3–4 December wave (The Australian 8–9 December, reported by the Age, 12 December) is now the scored wave; the Bulletin wave remains in the series. */
{
  const c = acc.cycles.find((x) => x.year === 1977);
  const morgan = c?.houses.find((h) => h.firm === "Roy Morgan");
  ok(c && c.n === 4 && c.err === 2.2 && morgan?.date === "1977-12-04" && morgan.err === 2.7,
     "1977 keeps Morgan's published 3–4 December final at +2.7 beside Saulwick, McNair/Anderson and ANOP; aggregate miss +2.2");
}
ok(years.includes(1949) && acc.cycles.find((c) => c.year === 1949).houses[0].date === "1949-12-03", "1949 scores on its 1949-12-03 final");
const datesScored = new Set(acc.cycles.flatMap((c) => c.houses.map((h) => c.year + "|" + h.date)));
let approxScored = 0;
for (const [b, rows] of Object.entries(D.cyclePolls)) for (const p of rows) if (p.dateApprox && datesScored.has(b + "|" + p.date)) approxScored++;
ok(approxScored === 0, "no dateApprox wave in the accuracy record");

const CS = JSON.parse(readFileSync(join(ROOT, ".build/newtracker/assets/cycle-source.json"), "utf8"));
/* The sidecar keys terms by the OPENING election (CYC_META.year), not the
   bucket year the poll buckets and accuracy record label by (c.src). */
ok(CS["1940"].polls.filter((p) => p.firm === "Morgan").length === 4, "sidecar 1940 term carries three non-final waves plus the true final");
ok(CS["1954"].polls.find((p) => p.date === "1955-12-09")?.oth === 5, "sidecar uses OTH5 for the rekeyed final, not the invalid distinct-DLP variant");
ok(CS["1954"].polls.find((p) => p.date === "1955-12-09")?.und === 7, "sidecar retains the printed seven undecided");
ok(CS["1954"].polls.find((p) => p.date === "1955-12-09")?.url?.endsWith(".build/poll-articles/Morgan Gallup articles/Gallup_DailyNews_1955-12-09_page-1.pdf"), "sidecar reaches its self-hosted report PDF");
ok(CS["1946"].polls.some((p) => p.dateApprox === "month"), "sidecar marks the 1946-term mirror's month-placeholder rows");
for (const [term, date] of [["1943", "1946-09-27"], ["1949", "1951-04-22"], ["1951", "1954-05-23"]]) {
  const w = CS[term].polls.find((p) => p.date === date);
  ok(w && !w.dateApprox, `sidecar ${term} term [${date}]: Trove final present, unflagged`);
}
const exportSource = readFileSync(pickAsset("d1a1d215-"), "utf8");
ok(exportSource.includes('"date_approx"'), "source-polls CSV export carries a date_approx column");
ok(exportSource.includes('"source_note"') && exportSource.includes('"source_url"') && exportSource.includes("p.sourceNote ?? null, p.url ?? null"), "source-polls CSV includes the archived wave note and self-hosted URL fields");
const end = (y) => defs.find((c) => c.year === y).endRes.tpp;
ok(end(1949) === 50.7 && end(1951) === 49.3, "1949–51 ends Menzies 50.7, 1951–54 ends Menzies 49.3");
const c1951 = defs.find((c) => c.year === 1951), c1949 = defs.find((c) => c.year === 1949);
ok(c1949.oppLead === "Chifley" && c1951.oppLead === "Chifley → Evatt", "Chifley → Evatt handover sits in the 1951 term");

console.log("static copy");
const html = readFileSync(join(ROOT, "old", "cycles", "index.html"), "utf8").replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, "");
const text = html.replace(/<[^>]+>/g, " ").replace(/&#8211;/g, "–").replace(/\s+/g, " ");
for (const [y, who] of [[1951, "Coalition"], [1954, "Coalition"], [1961, "Coalition"], [1969, "Coalition"], [1990, "Labor"], [1998, "Coalition"], [2010, "Labor"]])
  ok(new RegExp(`\\b${y} ${who} `).test(text), `results table: ${y} won by ${who}`);
const w = acc.worstCycle;
ok(w.n === 1 ? text.includes(`when ${w.houses[0].firm} was the only pollster`) && !/at \d{4} by [\d.]+, with every house/.test(text)
             : true, `worst miss (${w.year}, ${w.n} house) worded for its house count`);

console.log("page");
const server = http.createServer(async (req, res) => {
  try {
    let p = join(ROOT, decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/^\/+/, "") || "index.html");
    if (p.endsWith("/")) p += "index.html";
    const body = await readFile(p);
    res.writeHead(200, { "content-type": MIME[extname(p)] || "application/octet-stream" });
    res.end(body);
  } catch { res.writeHead(404); res.end("nf"); }
});
await new Promise((r) => server.listen(PORT, r));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox"] });
try {
  for (const design of ["new", "old"]) {
    const page = await browser.newPage();
    const errs = [];
    page.on("pageerror", (e) => errs.push(String(e)));
    page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
    await page.setViewport({ width: 1280, height: 900 });
    await page.goto(`http://localhost:${PORT}/old/cycles/${design === "old" ? "?design=old" : ""}`, { waitUntil: "networkidle0", timeout: 60000 });
    await page.waitForSelector("button.fresh-toggle", { visible: true });
    await page.click("button.fresh-toggle");
    await page.waitForFunction(() => document.body.classList.contains("ss-view"));
    await new Promise((r) => setTimeout(r, 400));
    const label = await page.evaluate(() => (typeof cycDotDate === "function" ? [cycDotDate("1954-05-15", "month"), cycDotDate("1972-11-25")] : null));
    if (design === "new") ok(label && /^May 1954$/.test(label[0]) && /^25 Nov/.test(label[1]), `dot date labels: ${JSON.stringify(label)}`);
    const hasCycles = await page.evaluate(() => document.body.innerText.includes("1940") && document.body.innerText.includes("1943"));
    ok(hasCycles, `${design} design: Past cycles lists the new 1940–43 term and 1943–46 term`);
    ok(errs.length === 0, `${design} design: no console errors${errs.length ? " – " + errs.slice(0, 2).join(" | ") : ""}`);
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
console.log(fails ? `\n${fails} FAIL` : "\nall ok");
process.exit(fails ? 1 : 0);
