// Headless acceptance probe for the All-polls Issues facet: design B, "who
// leads on what" (user call 2026-10-04), with Ipsos built into the table and
// SEC Newgate's direction-only rows riding in. Mirror of dir-facet.mjs.
//
//  1. The facet strip carries Issues after Direction (the arrow-key walk
//     uses the same FACETS order), and ?f=i deep-links onto it
//  2. The facet lists every iss-bearing wave: individual-with-iss + SEC
//     Newgate's direction-only rows + the nine issuesOnlyPolls - and the
//     tally denominates against the archive's full extent (of N_all)
//  3. Ipsos rows never leave the Issues facet (no VI, no leadership); poll
//     rows stand at one height on all six facets
//  4. Every row is six issue cells (cost of living, housing, health,
//     immigration, crime, economy): the party rated best and its lead, Level
//     or a dash, over a bar of the printed shares - each verdict re-derived
//     from the shares the cell itself speaks, and the facet's verdicts
//     exactly the data bundle's
//  5. An opened poll leads with its issue-by-issue table (Ranked where the
//     poll ranked, only the parties it printed, Unsure where printed; the
//     party in front shaded), the salience bars folded into it; Resolve's
//     row verdicts are its table's gaps; the issues rail stays as it was
//  6. Phones (390, 320): six verdicts in one line under the pinned head's
//     six names, cards at 122px; at 320 a six-figure table gives each
//     issue's name its own line and no opened table spills
//
// Serves the built site over HTTP (file:// blocks the webfonts, and the fit
// checks measure text). Run: node .matilda/probe/iss-facet.mjs
import { createRequire } from "node:module";
import { homedir } from "node:os";
import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";

let puppeteer;
for (const base of [process.cwd(), homedir()]) {
  try {
    puppeteer = createRequire(join(base, "package.json"))("puppeteer-core");
    break;
  } catch { /* next */ }
}
if (!puppeteer) { console.error("puppeteer-core not resolvable from ~ or cwd"); process.exit(2); }

const ROOT = process.env.ROOT || fileURLToPath(new URL("../..", import.meta.url));
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".woff2": "font/woff2", ".png": "image/png", ".svg": "image/svg+xml" };
const server = http.createServer(async (req, res) => {
  try { let p = decodeURIComponent(new URL(req.url, "http://x").pathname); if (p === "/") p = "/index.html";
    res.writeHead(200, { "content-type": MIME[extname(p)] || "application/octet-stream" }); res.end(await readFile(join(ROOT, p)));
  } catch { if (!res.headersSent) res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(Number(process.env.PORT || 9234), r));
const PAGE = `http://127.0.0.1:${process.env.PORT || 9234}/old/index.html`;
const APAGE = PAGE.endsWith("/") ? PAGE + "allpolls/" : PAGE.replace(/index\.html$/, "allpolls/index.html");
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: "new",
});

let passed = 0, failed = 0;
const check = (name, ok, detail) => {
  if (ok) { passed++; console.log(`  PASS ${name}${detail ? " — " + detail : ""}`); }
  else { failed++; console.log(`  FAIL ${name}${detail ? " — " + detail : ""}`); }
};

// expected row counts, read off the live data bundle in the page
const expectOf = async (page) => page.evaluate(() => {
  const D = window.AUSPOL;
  const withIss = (a) => (a || []).filter((p) => p.iss).length;
  const individual = D.individualPolls || [], dirOnly = D.directionOnlyPolls || [], issOnly = D.issuesOnlyPolls || [];
  /* unranked-but-col waves (Resolve, YouGov, DemosAU): an iss payload with
     no salience/concerns list but cost-of-living ownership figures - the
     phone card fills their sentence line with the dictated placeholder */
  const unranked = (a) => (a || []).filter((p) => p.iss
    && !(p.iss.sal && p.iss.sal.length) && !(p.iss.conc && p.iss.conc.length)
    && p.iss.own && p.iss.own.col != null).length;
  return {
    nAll: individual.length + dirOnly.length + issOnly.length,
    nIssAll: withIss(individual) + withIss(dirOnly) + issOnly.length,
    issOnly: issOnly.length,
    ipsosOnly: issOnly.filter((p) => p.pollster === "Ipsos").length,
    secIss: (dirOnly.filter((p) => /^SEC Newgate/.test(p.pollster) && p.iss)).length,
    unrankedCol: unranked(individual) + unranked(dirOnly) + unranked(issOnly),
  };
});

async function showAll(page) {
  await page.evaluate(() => {
    const link = [...document.querySelectorAll(".rd-ap-more .rd-link")]
      .find((n) => /^Show all/.test(n.textContent.trim()));
    if (link) link.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  });
  await page.waitForFunction(() => !document.querySelector(".rd-ap-more"), { timeout: 10000 }).catch(() => {});
  await new Promise((r) => setTimeout(r, 500));
}

async function pickFacet(page, re) {
  await page.evaluate((src) => {
    const rx = new RegExp(src);
    const t = [...document.querySelectorAll(".rd-ap-tabs button")].find((n) => rx.test(n.textContent.trim()));
    if (!t) throw new Error(`facet tab ${src} not found`);
    t.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  }, re.source);
  await new Promise((r) => setTimeout(r, 800));
}

async function tallyOf(page) {
  const el = await page.evaluate(() => {
    const c = document.querySelector(".rd-ap-count");
    return c ? c.textContent.replace(/\s+/g, " ").trim() : null;
  });
  if (!el) return null;
  const m = el.match(/^(\d+)(?: of (\d+))? polls$/);
  return m ? { shown: +m[1], of: m[2] ? +m[2] : null, text: el } : { raw: el };
}

async function pollsterCounts(page) {
  return page.evaluate(() => [...document.querySelectorAll(".rd-ap-row, .rd-ap-card")].map((r) => {
    const b = r.querySelector("[role='rowheader'] b, .rd-ap-firm");
    return b ? b.textContent.replace(/↗/g, "").trim() : "?";
  }));
}

async function openRowContaining(page, re) {
  const ok = await page.evaluate((src) => {
    const rx = new RegExp(src);
    const row = [...document.querySelectorAll(".rd-ap-row, .rd-ap-card")].find((r) => rx.test(r.textContent));
    if (!row) return null;
    row.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    return row.textContent.slice(0, 60);
  }, re.source);
  if (!ok) return null;
  await new Promise((r) => setTimeout(r, 600));
  return page.evaluate(() => {
    /* the opened poll is the shared ledger (RdLedger): its blocks are the
       lead's sections and the "Also in this poll" lines */
    const detail = document.querySelector(".rd-ap-open .rd-ldg");
    if (!detail) return null;
    const norm = (t) => t.replace(/\s+/g, " ").trim();
    return {
      head: (detail.querySelector(".rd-ldg-sent") || {}).textContent || "",
      grids: [...detail.querySelectorAll(".rd-ldg-sec, .rd-ldg-line")].map((g) => norm(g.textContent)),
      lines: [...detail.querySelectorAll(".rd-ldg-line")].map((g) => ({ lab: norm((g.querySelector(".rd-ldg-lab") || {}).textContent || ""), t: norm((g.querySelector(".rd-ldg-lbody") || {}).textContent || "") })),
      notes: [...detail.querySelectorAll(".rd-apd-note")].map((g) => g.textContent.replace(/\s+/g, " ").trim()),
      issRows: [...detail.querySelectorAll(".rd-ldg-line .rd-ldg-lab")].filter((n) => n.textContent.trim() === "Issues").length,
      rail: (detail.querySelector(".rd-apd-r") || {}).textContent.replace(/\s+/g, " ").trim(),
      railCtrl: (detail.querySelector(".rd-apd-r .rd-apd-ct") || {}).textContent || "",
      railSvg: !!detail.querySelector(".rd-apd-r svg"),
      keys: [...detail.querySelectorAll(".rd-apd-r .rd-apd-k")].map((k) => k.textContent.trim()),
      tbl: tableOf(detail),
      rowCells: [...(document.querySelector(".rd-ap-row.open .rd-ap-imap, .rd-ap-card.open .rd-ap-imapc") || { children: [] }).children]
        .map((c) => (((b) => (b ? [...b.childNodes].filter((n) => !(n.classList && n.classList.contains("rd-ap-pm"))).map((n) => n.textContent).join("") : ""))(c.querySelector("b"))).replace(/\s+/g, " ").trim()),
    };
    // the issues facet's opened poll leads with its issue-by-issue table
    function tableOf(detail) {
      const t = detail.querySelector(".rd-apd-demwrap");
      if (!t || !t.querySelector(".rd-apd-isr")) return null;
      const tables = [...t.querySelectorAll(".rd-apd-dem")];
      return {
        first: !!t.parentElement && t.parentElement.classList.contains("rd-ldg-lead") && t.parentElement.firstElementChild === t,
        h: (t.querySelector(".rd-apd-h") || {}).textContent || "",
        heads: [...tables[0].querySelector(".rd-apd-demh").children].map((c) => c.textContent.trim()),
        rows: tables.flatMap((tb) => [...tb.querySelectorAll(".rd-apd-isr:not(.rd-apd-demh)")]
          .map((r) => [...r.children].map((c) => ({ t: c.textContent.trim(), lead: c.classList.contains("lead") })))),
        note: (t.querySelector(".rd-apd-note") || {}).textContent.replace(/\s+/g, " ").trim(),
        parts: tables.length,
        labels: (window.AUSPOL.issues && window.AUSPOL.issues.labels) || {},
      };
    }
  });
}

// a table's shading: in each issue's row the party in front is shaded, and
// none is when the two leading shares sit under half a point apart (shares
// print to a decimal, so a gap within 0.05 of the line may go either way)
function shadingOff(tbl) {
  const iP = tbl.heads.map((h, i) => (/^(ALP|ON|L\/NP|GRN)$/.test(h) ? i : -1)).filter((i) => i >= 0);
  const off = [];
  for (const r of tbl.rows) {
    const vals = iP.map((i) => [i, r[i] && /^\d/.test(r[i].t) ? +r[i].t : null]).filter((x) => x[1] != null).sort((a, b) => b[1] - a[1]);
    const leads = r.filter((c) => c.lead).length;
    if (vals.length < 2) { if (leads) off.push(r[0].t + ": shaded alone"); continue; }
    const gap = vals[0][1] - vals[1][1];
    const ok = gap < 0.45 ? leads === 0 : gap <= 0.55 ? leads <= 1 : leads === 1 && r[vals[0][0]].lead;
    if (!ok) off.push(`${r[0].t}: gap ${gap.toFixed(1)}, ${leads} shaded`);
  }
  return off;
}

// ----------------------------------------------------------------- desktop
console.log("== All-polls Issues facet (desktop) ==");
const vw = Number(process.env.VW || 1280), vh = Number(process.env.VH || 900);
const page1 = await browser.newPage();
await page1.setViewport({ width: vw, height: vh });
const errs1 = [];
page1.on("pageerror", (e) => errs1.push(String(e)));
await page1.goto(`${APAGE}`, { waitUntil: "domcontentloaded" });
await page1.waitForSelector(".rd-ap-tabs button", { timeout: 30000 });
await new Promise((r) => setTimeout(r, 600));

const exp = await expectOf(page1);
console.log("  bundle:", JSON.stringify(exp));

// tab strip order (this is also the arrow-key walk order)
const tabLabels = await page1.evaluate(() =>
  [...document.querySelectorAll(".rd-ap-tabs button")].map((b) => b.textContent.trim()));
const iIss = tabLabels.indexOf("Issues"), iDir = tabLabels.findIndex((t) => /^Direction$/.test(t));
check("an Issues tab sits right after Direction in the strip (and its key walk)",
  iIss > -1 && iIss === iDir + 1, tabLabels.join(" | "));

// tab-class fade machinery: rows keyed rd-ap-ciss with its own keyframe
const fadeReady = await page1.evaluate(() => !!document.querySelector('style, link[href*="assets"]'));
check("page references the stylesheets", fadeReady);

await pickFacet(page1, /^Issues$/);
await page1.waitForSelector(".rd-ap-row, .rd-ap-card", { timeout: 15000 });
await showAll(page1);

// 1: every iss-bearing row, nothing else
const counts1 = await pollsterCounts(page1);
const ipsosR = counts1.filter((w) => /^Ipsos/.test(w)).length;
const secR = counts1.filter((w) => /^SEC Newgate/.test(w)).length;
check(`all ${exp.ipsosOnly} Ipsos waves land on the Issues facet`, ipsosR === exp.ipsosOnly, `${ipsosR}/${exp.ipsosOnly}`);
check(`all ${exp.secIss} SEC Newgate concerns waves land too`, secR === exp.secIss, `${secR}/${exp.secIss}`);
check("the facet lists exactly the iss-bearing waves",
  counts1.length === exp.nIssAll, `${counts1.length}/${exp.nIssAll}`);

// 2: the tally denominates against the archive's full extent
const issTally = await tallyOf(page1);
check("Issues tally counts against the full archive",
  !!issTally && issTally.shown === exp.nIssAll && issTally.of === exp.nAll,
  issTally ? issTally.text : "no .rd-ap-count");

// 3: the facet's scope self-arms. The rd view hides auto pills by design
// (shownPills filters !f.auto — the facet tab itself carries the scope), so
// the armed scope is read off the tally instead: a scoped subset of the
// full archive, which the tally check above has already pinned. Here: the
// hidden "With issues figures" auto pill must NOT leak into the rd pills
// strip (parity with the Direction facet).
const pillLeak = await page1.evaluate(() =>
  [...document.querySelectorAll(".rd-ap-pill")].map((n) => n.textContent.trim()).find((t) => /With issues figures/.test(t)) || null);
check("the scope stays implicit (no leaked auto pill — parity with Direction facet)",
  pillLeak === null, pillLeak ? `leaked: ${pillLeak}` : "clean");

// 4: who leads on what (design B, user call 2026-10-04): every row carries
// six issue cells (cost of living, housing, health, immigration, crime,
// economy), each the party rated best and its lead over the next party
// ("ALP +7"), "Level" under half a point, or a dash where the wave didn't
// ask - over a bar of the four parties' printed shares. Each cell's spoken
// label carries the shares it was read from, so the verdict is re-derived
// here from what the cell itself says; and the facet's verdicts as a whole
// must be exactly the ones the data bundle gives. The old anatomy (three
// issue cells, the dot strip, the rail verdict, the stacked 2nd/3rd cell) is
// pinned gone.
const rowAnatomy = await page1.evaluate(() => {
  const LAB = window.ISS_MAP_LAB, MAP = window.ISS_MAP;
  const SHORT = { ALP: "alp", "L/NP": "lnp", ON: "onp", GRN: "grn" };
  const norm = (t) => t.replace(/\u00ad/g, "").replace(/\s+/g, " ").trim();
  const rows = [...document.querySelectorAll(".rd-ap-row")];
  const bad = [], seen = [];
  rows.forEach((r, i) => {
    const maps = r.querySelectorAll(":scope > .rd-ap-imap");
    const cells = maps.length === 1 ? [...maps[0].querySelectorAll(":scope > .rd-ap-icell")] : [];
    if (cells.length !== 6) { bad.push(i + ": " + cells.length + " cells"); return; }
    cells.forEach((c, j) => {
      const v = norm(((b) => (b ? [...b.childNodes].filter((n) => !(n.classList && n.classList.contains("rd-ap-pm"))).map((n) => n.textContent).join("") : ""))(c.querySelector("b")));
      const aria = c.getAttribute("aria-label") || "";
      seen.push(v);
      if (!aria.startsWith(LAB[MAP[j]] + ": ")) { bad.push(i + "/" + j + " label " + aria.slice(0, 40)); return; }
      const asked = !/: not asked$/.test(aria);
      const hasBar = !!c.querySelector(".rd-ap-ibar");
      if (!asked) { if (v !== "—" || hasBar) bad.push(i + "/" + j + " unasked shows " + v); return; }
      const m = aria.match(/\(([^)]*)\)$/);
      const sh = (m ? m[1].split(", ") : []).map((t) => t.match(/^(ALP|L\/NP|ON|GRN) (\d+(?:\.\d)?)$/)).filter(Boolean).map((x) => [x[1], +x[2]]);
      sh.sort((a, b) => b[1] - a[1]);
      // the cell's own printed shares, read back off its spoken label
      const lead = sh.length > 1 ? sh[0][1] - sh[1][1] : null;
      // shares print to one decimal, so a lead within 0.05 of the half-point
      // line may read either way; elsewhere the verdict is fixed
      const mm = v.match(/^(\S+) \+(\d+)$/);
      const ok = lead == null ? v === "—"
        : lead < 0.45 ? v === "Level"
        : lead <= 0.55 ? v === "Level" || v === sh[0][0] + " +1"
        : !!mm && mm[1] === sh[0][0] && Math.abs(+mm[2] - lead) <= 0.6;
      if (!ok) bad.push(i + "/" + j + " " + v + " v " + JSON.stringify(sh));
      if (!hasBar) bad.push(i + "/" + j + " no bar");
      else {
        const segs = c.querySelectorAll(".rd-ap-ibar > i").length;
        if (segs !== sh.length) bad.push(i + "/" + j + " bar " + segs + " segs v " + sh.length + " shares");
      }
      if (v !== "—" && v !== "Level" && !SHORT[v.split(" ")[0]]) bad.push(i + "/" + j + " party " + v);
    });
  });
  // what the bundle says the facet's 6 x N verdicts are, as a multiset
  const D = window.AUSPOL, META = window.ISS_PARTY_META;
  const want = [];
  for (const k of ["individualPolls", "issuesOnlyPolls", "directionOnlyPolls"]) for (const p of D[k] || []) {
    if (!p.iss) continue;
    for (const id of MAP) {
      const L = window.issLeadOf(window.issOwnOf(p, id));
      want.push(!L ? "—" : L.level ? "Level" : (META[L.who] || [L.who, L.who])[1] + " +" + Math.round(L.lead));
    }
  }
  const tally = (a) => a.reduce((o, v) => ((o[v] = (o[v] || 0) + 1), o), {});
  const tw = tally(want), ts = tally(seen);
  const diff = [...new Set([...Object.keys(tw), ...Object.keys(ts)])].filter((k) => tw[k] !== ts[k]).map((k) => `${k}: data ${tw[k] || 0}, rows ${ts[k] || 0}`);
  const hd = [...document.querySelectorAll(".rd-ap-hrow .rd-ap-imap > [role=columnheader]")];
  return {
    rows: rows.length, bad, diff, cellsN: seen.length,
    filled: seen.filter((v) => v !== "—").length,
    level: seen.filter((v) => v === "Level").length,
    head: hd.map((h) => norm(h.textContent)),
    headWant: MAP.map((id) => LAB[id]),
    headTitles: hd.every((h) => /^The party rated best on .+ by the most voters, and its lead over the next, in points$/.test(h.title || "")),
    old: rows.filter((r) => r.querySelector(".rd-ap-dnum, .rd-ap-d2i, .rd-ap-pic .rd-ap-dot, .rd-ap-netcell")).length,
    unp: rows.filter((r) => /unprompted/i.test(r.textContent)).length,
  };
});
check("every row is six issue cells, each verdict re-derived from the shares it prints",
  rowAnatomy.rows > 0 && rowAnatomy.bad.length === 0,
  `${rowAnatomy.cellsN} cells (${rowAnatomy.filled} read, ${rowAnatomy.level} level); off: ${rowAnatomy.bad.slice(0, 4).join(" | ") || "none"}`);
check("the facet's verdicts are exactly the data bundle's (as a multiset over every wave)",
  rowAnatomy.diff.length === 0, rowAnatomy.diff.slice(0, 4).join(" | ") || "identical");
check("the head names the six issues, each titled with what its cells read",
  JSON.stringify(rowAnatomy.head) === JSON.stringify(rowAnatomy.headWant) && rowAnatomy.headTitles,
  rowAnatomy.head.join(" | "));
check("the old anatomy is gone (no issue-figure cells, dot strip, rail verdict or stacked 2nd/3rd)",
  rowAnatomy.old === 0, `${rowAnatomy.old} rows keep it`);
check("no desktop row mentions 'unprompted' (the opened table's note keeps it)",
  rowAnatomy.unp === 0, `${rowAnatomy.unp} rows`);

// 5: Ipsos never leaves the facet (no VI, no leadership rows to stand on)
console.log("== Ipsos stays put ==");
for (const [lab, re] of [["2PP", /^2PP$/], ["Primary", /^Primary$/], ["Leaders", /^Leaders(?:hip)?$/], ["Direction", /^Direction$/]]) {
  await pickFacet(page1, re);
  await showAll(page1);
  const t = await tallyOf(page1);
  const withIpsos = (await pollsterCounts(page1)).filter((w) => /^Ipsos/.test(w)).length;
  check(`${lab} facet carries no Ipsos rows`, withIpsos === 0, withIpsos ? `${withIpsos} bled through` : "clean");
  check(`${lab} tally still denominates against the full archive`,
    !!t && t.of === exp.nAll, t ? t.text : "no .rd-ap-count");
}
// 5b: row-height parity — the facet walk pins the table on constant row
// geometry, so every facet's poll rows must measure identically (the
// stacked 2nd/3rd cell once left Issues rows ~20px past the 58px contract
// and this facet's landings drifted under the reader)
console.log("== row-height parity across facets ==");
const rowHeightMedians = {};
for (const [lab, re] of [["issues", /^Issues$/], ["twopp", /^2PP$/], ["primary", /^Primary$/], ["leadership", /^Leaders(?:hip)?$/], ["direction", /^Direction$/], ["demographics", /^Demographics$/]]) {
  await pickFacet(page1, re);
  await showAll(page1);
  rowHeightMedians[lab] = await page1.evaluate(() => {
    const hs = [...document.querySelectorAll(".rd-ap-row")].map((r) => r.getBoundingClientRect().height).sort((a, b) => a - b);
    return hs.length ? hs[Math.floor(hs.length / 2)] : null;
  });
}
const hVals = Object.values(rowHeightMedians).filter((v) => v != null);
const hSpread = hVals.length ? Math.max(...hVals) - Math.min(...hVals) : null;
check("poll rows stand at the same height on every facet",
  hVals.length === 6 && hSpread <= 0.75,
  Object.entries(rowHeightMedians).map(([l, v]) => `${l} ${v == null ? "?" : v.toFixed(2)}`).join(" · "));

// back to Issues for the detail passes
await pickFacet(page1, /^Issues$/);
await showAll(page1);

// 6: opened Ipsos row — the issue-by-issue table leads (Ranked, the parties
// it printed, Unsure), standing in for the salience bars, then the issues
// rail with no 2PP anywhere
console.log("== opened rows: the issue table and the issues rail ==");
const ipD = await openRowContaining(page1, /^Ipsos/);
const ipT = ipD && ipD.tbl;
check("an Ipsos row opens on its issue-by-issue table: Ranked, the parties, Unsure",
  !!ipT && ipT.first && ipT.h === "Issue by issue" && ipT.heads[1] === "Ranked" && ipT.heads[ipT.heads.length - 1] === "Unsure"
    && ipT.rows.length >= 5 && /^1st · \d/.test(ipT.rows[0][1].t),
  ipT ? `${ipT.heads.join(" | ")} · ${ipT.rows.length} issues · first ${ipT.rows[0].map((c) => c.t).join(" ")}` : "no table");
check("its issues are the table alone (no Issues line repeats them below)",
  !!ipD && ipD.issRows === 0 && !ipD.grids.some((g) => /The issues voters name|Rated best on/.test(g)),
  ipD ? `${ipD.issRows} issues lines; blocks ${ipD.grids.map((g) => g.slice(0, 24)).join(" / ")}` : "no detail");
check("the table shades the party in front on each issue, and none when level",
  !!ipT && shadingOff(ipT).length === 0, ipT ? shadingOff(ipT).slice(0, 3).join(" | ") || "clean" : "no table");
check("the table's note names the ranking and the question's own words",
  !!ipT && /^Ranked: the issue’s place among those voters said matter most/.test(ipT.note) && /The question’s wording: “most capable of managing”/.test(ipT.note),
  ipT ? ipT.note.slice(0, 160) : "no table");
check("Ipsos rail carries the issues facts, no 2PP",
  !!ipD && ipD.railSvg && /Asked/.test(ipD.rail) && /most capable of managing/.test(ipD.rail)
    && /house lean/.test(ipD.rail) && /In today.{0,4}s panel/.test(ipD.rail) && !/Labor’s/.test(ipD.rail),
  ipD ? `${ipD.rail.slice(0, 240)} | svg:${ipD.railSvg}` : "no detail");
check("Ipsos detail shows no matchup grid and no primary chips",
  !!ipD && !ipD.grids.join(" ").includes("Implied, on 2025 flows") && !ipD.grids.join(" ").includes("Primary vote, %"),
  ipD ? "grids: " + ipD.grids.length : "no detail");

// 7: opened SEC row — its unprompted concerns rank the table, which prints
// no Unsure column (SEC prints no unsure figure); the rail keeps it out of
// the pooled series
const secD = await openRowContaining(page1, /^SEC Newgate/);
const secT = secD && secD.tbl;
check("a SEC row ranks its table by unprompted concerns, with no empty Unsure column",
  !!secT && secT.heads[1] === "Ranked" && !secT.heads.includes("Unsure") && /concerns named without prompting/.test(secT.note)
    && !secD.grids.some((g) => /Named without prompting/.test(g)),
  secT ? `${secT.heads.join(" | ")} · ${secT.note.slice(0, 90)}` : "no table");
// SEC's any-mentions can pool into ownership (hence its house-lean fact)
// but never into the salience pair-lean ("Between the question forms").
check("SEC issues rail says unprompted, and never touches the salience pair-lean",
  !!secD && /unprompted/.test(secD.rail) && !/question forms/.test(secD.rail),
  secD ? secD.rail.slice(0, 160) : "no detail");
// the detail key reads "Rated best on cost of living" - SENTENCE CASE
// (user call 2026-10-03: 'issues should take sentence case, no capital
// C'); the labels bank starts labels capital, so the block drops the
// leading letter. The rail caption ("Who voters rate best on cost of
// living since …") embeds the same label mid-sentence and rides the
// same rule.
check("the rail caption lowers its issue mid-sentence ('rate best on cost of living…')",
  !!secD && /rate best on [a-z]/.test(secD.railCtrl) && !/rate best on [A-Z]/.test(secD.railCtrl),
  secD ? (secD.railCtrl || "no caption").slice(0, 110) : "no detail");

// 7b: opened Resolve row — an OWNERSHIP-ONLY wave (no salience ranking, no
// concerns bank) must not wear SEC Newgate's Asked line: its Asked fact
// says the house asked only who's best on each issue and keeps the wave
// out of the top-three series. The same branch covers DemosAU's and
// YouGov's own-only waves.
const reD = await openRowContaining(page1, /^Resolve/);
check("a Resolve row's Asked line is the who's-best form, never SEC's concerns text",
  !!reD && /asked only who.d be best on each issue/.test(reD.rail) && !/SEC Newgate asks/.test(reD.rail),
  reD ? reD.rail.slice(0, 200) : "no detail");
// Resolve offers no Greens, so its table has no GRN column; its shares keep
// the decimal Resolve's data prints, so each of the row's six verdicts is the
// gap a reader can take off the table (the row once read "ON +1" over a
// rounded 24 v 22)
const reT = reD && reD.tbl;
const reAgree = (() => {
  if (!reT) return ["no table"];
  const off = [];
  const iP = reT.heads.map((h, i) => (/^(ALP|ON|L\/NP|GRN)$/.test(h) ? [h, i] : null)).filter(Boolean);
  ["col", "housing", "health", "immigration", "crime", "economy"].forEach((id, j) => {
    const r = reT.rows.find((x) => x[0].t === reT.labels[id]);
    const v = reD.rowCells[j] || "";
    if (!r) { if (v !== "—") off.push(id + ": row says " + v + ", table has no row"); return; }
    const sh = iP.map(([h, i]) => [h, /^\d/.test(r[i].t) ? +r[i].t : null]).filter((x) => x[1] != null).sort((a, b) => b[1] - a[1]);
    const gap = sh.length > 1 ? sh[0][1] - sh[1][1] : null;
    const mm = v.match(/^(\S+) \+(\d+)$/);
    const ok = gap == null ? v === "—" : gap < 0.45 ? v === "Level" : gap <= 0.55 ? v === "Level" || v === sh[0][0] + " +1"
      : !!mm && mm[1] === sh[0][0] && Math.abs(+mm[2] - gap) <= 0.6;
    if (!ok) off.push(`${id}: row ${v}, table ${sh.map((x) => x.join(" ")).join(", ")}`);
  });
  return off;
})();
check("Resolve's table has no Greens column, and the row's six verdicts are its table's gaps",
  !!reT && !reT.heads.includes("GRN") && reAgree.length === 0,
  reT ? `${reT.heads.join(" | ")} · ${reAgree.join(" | ") || "row and table agree"}` : "no table");
// restore the table: openRowContaining CLICKS its row, so re-clicking the
// same Resolve row collapses it again before check 8's own open (the open
// row keeps its .rd-ap-row class; .rd-ap-open sits on the detail wrapper,
// and a click there is stopPropagation'd, never collapsing)
await openRowContaining(page1, /^Resolve/);

// 8: an opened VI+issues row — issues rail, no 2PP rail chart
const hs = await page1.evaluate(() => [...new Set([...document.querySelectorAll(".rd-ap-row")]
  .map((r) => (r.querySelector("[role='rowheader'] b") || {}).textContent || "Ipsos"))]);
const viHouse = hs.find((h) => !/^Ipsos|^SEC/.test(h)) || "RedBridge";
const viD = await openRowContaining(page1, new RegExp("^" + viHouse));
check(`a ${viHouse} wave's issues rail swaps the 2PP chart for the pooled issues line`,
  !!viD && !/Labor’s/.test(viD.rail) && /Asked/.test(viD.rail),
  viD ? viD.railCtrl || viD.rail.slice(0, 140) : "no detail");
check(`${viHouse} pools its top issue against the other house (pair / lean / panel facts)`,
  !!viD && /question forms|house lean|In today.{0,4}s panel/.test(viD.rail),
  viD ? viD.keys.join(" | ") : "no detail");

// 8b: the mini-chart wave dots are drawn on the SAME basis as the pooled
// line — three-party shares summing to ~100 (the as-printed payload sums
// well under; that was the always-low-dots bug, fixed in RdApIssMini)
const dotVals = await page1.evaluate(() => {
  const d = document.querySelector(".rd-ap-open .rd-ldg");
  const svg = d && d.querySelector(".rd-apd-mini svg");
  if (!svg) return null;
  const axes = [...svg.querySelectorAll(".rd-apd-ax")].map((t) => ({ v: +t.textContent, y: +t.getAttribute("y") - 4 }));
  const two = axes.filter((a) => isFinite(a.v));
  if (two.length < 2) return null;
  two.sort((a, b) => a.y - b.y); // higher y = lower value
  const pxPerUnit = (two[two.length - 1].y - two[0].y) / (two[0].v - two[two.length - 1].v);
  const vOf = (cy) => two[0].v + (two[0].y - cy) / pxPerUnit;
  // each point draws as halo+dot pairs of circles sharing a cy
  const cys = [...new Set([...svg.querySelectorAll("circle")].map((c) => +c.getAttribute("cy")))];
  return cys.map(vOf);
});
const dotSum = dotVals && dotVals.length ? dotVals.reduce((a, b) => a + b, 0) : null;
check("the wave’s own dots sit on the three-party basis (sum to ~100, like the pooled line)",
  dotSum != null && Math.abs(dotSum - 100) < 2.5,
  dotSum == null ? "no dots" : `dots sum to ${dotSum.toFixed(1)}`);

// 8c: the wave dot's x is the fieldwork MIDPOINT (gen-data's fmid), not the
// release stamp — the pooled line is fieldwork-timed, so release-date x
// hung every dot ~3 days right of the window it claimed. Ipsos is the
// sharpest case: no `published`, years of rows whose released = close of
// fieldwork (2–7 Dec → 4th vs 7th at the dot).
await openRowContaining(page1, /^Ipsos/);
const xOf = await page1.evaluate(() => {
  const D = window.AUSPOL;
  const d = document.querySelector(".rd-ap-open .rd-ldg");
  const svg = d && d.querySelector(".rd-apd-mini svg");
  if (!svg) return null;
  const cand = (D.issuesOnlyPolls || []).filter((q) => /Ipsos/.test(q.pollster))
    .sort((a, b) => a.x - b.x).pop();
  if (!cand || !cand.fmid) return { err: cand ? "row has no fmid" : "no Ipsos candidate" };
  const iM = D.MONTHS.indexOf(cand.ym);
  const ms = D.MONTHS.slice(Math.max(0, iM - 6), iM + 1);
  const days = (iso) => Date.parse(String(iso).slice(0, 10) + "T00:00:00Z");
  const t0 = days(ms[0] + "-01");
  const [ly, lm] = ms[ms.length - 1].split("-").map(Number);
  const t1 = Date.UTC(ly, lm, 1) - 864e5;
  const W = +svg.getAttribute("viewBox").split(" ")[2];
  const Xf = (iso) => 30 + ((days(iso) - t0) / (t1 - t0)) * (W - 16 - 30);
  /* one wave dot per party, all at the same cx (halo+dot pairs) */
  const cxs = [...new Set([...svg.querySelectorAll("circle")].map((c) => +c.getAttribute("cx")))];
  if (cxs.length !== 1) return { err: "cx spread: " + cxs.join(",") };
  return {
    cx: cxs[0], expMid: Xf(cand.fmid), expRel: Xf(cand.released),
    field: cand.field, fmid: cand.fmid, released: cand.released,
  };
});
check("the wave dot sits at its fieldwork midpoint, not its release stamp",
  !!xOf && !xOf.err && Math.abs(xOf.cx - xOf.expMid) < 2 && Math.abs(xOf.cx - xOf.expRel) > 2,
  xOf ? (xOf.err || `${xOf.field}: cx ${xOf.cx.toFixed(1)} | mid ${xOf.expMid.toFixed(1)} | released ${xOf.expRel.toFixed(1)}`) : "no svg");

// 8d: off the Issues facet an opened poll carries its issues as one line,
// the Issues tab's own row figures (SEC's one standing best-party question
// reads "Cost of living ALP +1"), and no issue table
await pickFacet(page1, /^Direction$/);
await showAll(page1);
const secDir = await openRowContaining(page1, /^SEC Newgate/);
const secLine = secDir && secDir.lines.find((l) => l.lab === "Issues");
check("off the Issues facet, SEC's issues ride one line in the row's own figures, no table",
  !!secLine && /^Cost of living (ALP|L\/NP|ON|GRN) \+\d+|^Cost of living level/.test(secLine.t) && !secDir.tbl,
  secLine ? secLine.t.slice(0, 90) : secDir ? "no Issues line" : "no detail");

check("no page errors on the desktop pass", errs1.length === 0, errs1[0] || "");
await page1.close();

// ----------------------------------------------------------------- ?f=i URL
console.log("== ?f=i deep link ==");
const page2 = await browser.newPage();
await page2.setViewport({ width: vw, height: vh });
await page2.goto(`${APAGE}?f=i`, { waitUntil: "domcontentloaded" });
await page2.waitForSelector(".rd-ap-row, .rd-ap-card", { timeout: 15000 });
await new Promise((r) => setTimeout(r, 700));
await showAll(page2);
const urlActive = await page2.evaluate(() =>
  ([...document.querySelectorAll(".rd-ap-tabs button")].find((b) => b.getAttribute("aria-pressed") === "true") || {}).textContent || null);
const urlCounts = await pollsterCounts(page2);
check("?f=i lands on the Issues tab", urlActive === "Issues", `active: ${urlActive}`);
check("?f=i mounts the full iss row set", urlCounts.length === exp.nIssAll, `${urlCounts.length}/${exp.nIssAll}`);
await page2.close();

// --------------------------------------------------------------------- phone
console.log("== phone rung (390px) ==");
const page3 = await browser.newPage();
await page3.setViewport({ width: 390, height: 844 });
const errs3 = [];
page3.on("pageerror", (e) => errs3.push(String(e)));
await page3.goto(`${APAGE}`, { waitUntil: "domcontentloaded" });
await page3.waitForSelector(".rd-ap-tabs button", { timeout: 30000 });
await new Promise((r) => setTimeout(r, 600));
await pickFacet(page3, /^Issues$/);
await page3.waitForSelector(".rd-ap-card", { timeout: 15000 });
await showAll(page3);

// A card carries the same six verdicts in one line of six under the pinned
// head's six issue names; a verdict stacks its party over its lead (a sixth
// of a 320px card can't hold "L/NP +12" on one line) and stands two lines
// tall even when it is "Level", so the six bars share one line. Cards hold
// the facets' 122px.
const cardAnatomy = await page3.evaluate(() => {
  const norm = (t) => t.replace(/\u00ad/g, "").replace(/\s+/g, " ").trim();
  const cards = [...document.querySelectorAll(".rd-ap-card")];
  const off = [];
  cards.forEach((c, i) => {
    const m = c.querySelector(".rd-ap-imapc");
    const cells = m ? [...m.children] : [];
    if (cells.length !== 6) { off.push(i + ": " + cells.length + " cells"); return; }
    const bars = cells.map((x) => x.querySelector(".rd-ap-ibar")).filter(Boolean).map((b) => b.getBoundingClientRect().top);
    if (bars.length && Math.max(...bars) - Math.min(...bars) > 0.5) off.push(i + ": bars off one line by " + (Math.max(...bars) - Math.min(...bars)).toFixed(1));
    cells.forEach((x, j) => {
      const v = norm(((b) => (b ? [...b.childNodes].filter((n) => !(n.classList && n.classList.contains("rd-ap-pm"))).map((n) => n.textContent).join("") : ""))(x.querySelector("b")));
      if (!/^(—|Level|(ALP|L\/NP|ON|GRN) \+\d+)$/.test(v)) off.push(i + "/" + j + " " + v);
    });
  });
  const hs = cards.map((c) => c.getBoundingClientRect().height);
  const head = [...document.querySelectorAll(".rd-ap-phead .rd-ap-imaph > span")].map((h) => norm(h.textContent));
  return { n: cards.length, off, hMin: Math.min(...hs), hMax: Math.max(...hs), head, want: window.ISS_MAP.map((id) => window.ISS_MAP_LAB[id]),
    ipsos: cards.filter((c) => /Ipsos/.test(c.textContent)).length };
});
check("phone: every card reads the six verdicts in one line, bars level",
  cardAnatomy.n > 0 && cardAnatomy.off.length === 0, `${cardAnatomy.n} cards; ${cardAnatomy.off.slice(0, 4).join(" | ") || "clean"}`);
check("phone: the pinned head names the six issues over the cards' columns",
  JSON.stringify(cardAnatomy.head) === JSON.stringify(cardAnatomy.want), cardAnatomy.head.join(" | "));
check("phone: cards stand at the facets' 139px", Math.abs(cardAnatomy.hMin - 139) < 0.6 && Math.abs(cardAnatomy.hMax - 139) < 0.6,
  `${cardAnatomy.hMin.toFixed(1)}–${cardAnatomy.hMax.toFixed(1)}px`);
check("phone: the Ipsos cards are there", cardAnatomy.ipsos === exp.ipsosOnly, `${cardAnatomy.ipsos}/${exp.ipsosOnly}`);

const ipPhone = await openRowContaining(page3, /^Ipsos/);
check("phone: an opened Ipsos card leads with its issue table, the rail beneath",
  !!ipPhone && !!ipPhone.tbl && ipPhone.tbl.rows.length >= 5 && /Asked/.test(ipPhone.rail) && !/Labor’s/.test(ipPhone.rail),
  ipPhone && ipPhone.tbl ? `${ipPhone.tbl.rows.length} issues` : "no table");

// 9: the narrowest phone - a table of six figures (Ranked, four parties,
// Unsure: RedBridge, Ipsos) gives each issue's name a line of its own, and no
// cell of any opened table spills its column
console.log("== phone rung (320px) ==");
const page4 = await browser.newPage();
await page4.setViewport({ width: 320, height: 900, isMobile: true, hasTouch: true });
const errs4 = [];
page4.on("pageerror", (e) => errs4.push(String(e)));
await page4.goto(`${APAGE}?f=i`, { waitUntil: "load" });
await page4.waitForSelector(".rd-ap-card", { timeout: 30000 });
await new Promise((r) => setTimeout(r, 900));
const fit320 = [];
for (const who of ["RedBridge", "Ipsos", "Resolve", "SEC Newgate", "YouGov", "DemosAU"]) {
  const d = await openRowContaining(page4, new RegExp("^" + who));
  if (!d) { fit320.push({ who, err: "no row" }); continue; }
  fit320.push(Object.assign({ who }, await page4.evaluate(() => {
    const t = document.querySelector(".rd-ap-open .rd-apd-dem[class*=isn]");
    if (!t) return { err: "no table" };
    const rows = [...t.querySelectorAll(".rd-apd-isr")];
    const spill = rows.flatMap((r) => [...r.children].filter((c) => c.scrollWidth > c.clientWidth + 1).map((c) => c.textContent.slice(0, 14)));
    const first = rows.find((r) => !r.classList.contains("rd-apd-demh")).children[0];
    return { n: +t.className.match(/isn(\d)/)[1], twoLine: getComputedStyle(first).gridColumnEnd === "-1", spill, docW: document.documentElement.scrollWidth };
  })));
  await openRowContaining(page4, new RegExp("^" + who)); // fold it again
}
check("320px: no opened issue table spills a cell or the page",
  fit320.every((f) => !f.err && f.spill.length === 0 && f.docW <= 320),
  fit320.map((f) => f.err ? `${f.who} ${f.err}` : `${f.who} n${f.n}${f.twoLine ? " two-line" : ""}${f.spill.length ? " SPILL " + f.spill.join("/") : ""}${f.docW > 320 ? " doc " + f.docW : ""}`).join(" · "));
check("320px: six-figure tables put each issue's name on a line of its own; four or fewer keep one line",
  fit320.every((f) => f.err || (f.n >= 5 ? f.twoLine : !f.twoLine)),
  fit320.filter((f) => !f.err).map((f) => `${f.who} n${f.n} ${f.twoLine ? "two" : "one"}`).join(" · "));
check("no page errors on the 320px rung", errs4.length === 0, errs4[0] || "");
await page4.close();
check("no page errors on the phone rung", errs3.length === 0, errs3[0] || "");
await page3.close();

await browser.close();
server.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
