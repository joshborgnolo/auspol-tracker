#!/usr/bin/env node
/* build.mjs: the /model2/ page, from template.html and model2/data/*.json. The page is orphaned on purpose: nothing links to
   it, it carries noindex, and it is in no menu, sitemap or PAGE_DESC list. Its look is the site's own: the shared blocks of
   .build/dawn/template.html (styles, sky, dates, nav), read the way dawn/build.mjs reads them. Every heading that states a
   figure is written here from the data. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sharedBlock } from "../dawn/build.mjs";
import { themeHeadScript } from "../dawn/theme-toggle.mjs";
import { fillMenu, menuSky } from "../dawn/site-menu.mjs";
import { ensureGoogleTag } from "../google-tag.mjs";
import { fdate } from "../dawn/copy.mjs";
import { RULES } from "./model.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", ".."), DAWN = path.join(ROOT, ".build", "dawn"), HERE = path.join(ROOT, ".build", "model2"), OUT = path.join(ROOT, "model2");
const J = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), "utf8")), T = (f) => fs.readFileSync(path.join(DAWN, f), "utf8");
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const NAME = { alp: "Labor", lnp: "the Coalition", on: "One Nation", grn: "the Greens", member: "independents" }, cap = (s) => s[0].toUpperCase() + s.slice(1), in100 = (p) => (p > 0.995 ? "more than 99" : p < 0.005 ? "fewer than 1" : String(Math.round(100 * p)));

/* ---- headings, by rule ---- */
export function heroHead(r) {
  const [a, b] = Object.entries(r.expected).filter(([k]) => ["alp", "lnp", "on"].includes(k)).sort((x, y) => y[1] - x[1]).map(([k]) => k), p = r.most[a], none = r.majority.noMajority;
  const lead = p >= 0.9 ? `${cap(NAME[a])} would very likely win the most seats` : p >= 0.6 ? `${cap(NAME[a])} would probably win the most seats` : `${cap(NAME[a])} and ${NAME[b].replace(/^the /, a === "lnp" ? "" : "the ")} are close for the most seats`;
  return none >= 0.9 ? lead + ", and a majority is very unlikely" : none >= 0.6 ? lead + ", and a majority is unlikely" : lead;
}
export function majorityHead(r) {
  const m = r.majority; if (m.noMajority >= 0.5) return `No party wins a majority in ${in100(m.noMajority)} of 100 elections`;
  const [k, p] = [["alp", m.alp], ["lnp", m.coalition], ["on", m.on]].sort((x, y) => y[1] - x[1])[0]; return `${cap(NAME[k])} ${k === "lnp" || k === "alp" || k === "on" ? "wins" : "win"} a majority in ${in100(p)} of 100 elections`;
}
const moved = (steps, i, k) => steps[i].expected[k] - steps[i - 1].expected[k];
export function changesHead(R) {
  const size = (i) => ["alp", "lnp", "on"].reduce((s, k) => s + Math.abs(moved(R.steps, i, k)), 0), all = R.steps.slice(1).map((_, i) => size(i + 1)), top = all.indexOf(Math.max(...all)) + 1, rest = all.reduce((a, b) => a + b, 0) - all[top - 1];
  return top === 1 && all[0] > rest ? "Almost all of the difference from the current model is preferences" : `The biggest change is step ${top}`;
}
export function recordHead(B) {
  const was = B.federal.reduce((s, f) => s + f.was.brier, 0) / 3, now = B.federal.reduce((s, f) => s + f.now.brier, 0) / 3, d = was - now, better = B.federal.filter((f) => f.was.brier - f.now.brier > 0.002).length, worse = B.federal.filter((f) => f.now.brier - f.was.brier > 0.002).length;
  return better === 3 ? "The changes improve every past election tested" : worse === 3 ? "The changes make every past election tested worse" : Math.abs(d) < 0.005 ? "On past federal elections, the changes make little difference" : d > 0 ? "On past federal elections, the changes help a little" : "On past federal elections, the changes hurt a little";
}
export function partiesHead(R) {
  const up = [["ALP|CO", "Labor"], ["GRN|CO", "Greens"]].filter(([k]) => R.targets[k] - R.was[k] >= 0.02).map(([, n]) => n);
  return up.length ? `${up.join(" and ")} voters now put the Coalition ahead of One Nation more often` : "What each party’s voters do with their preferences";
}
export function vicHead(B) {
  const V = B.victoria, short = Math.round(V.actual.lnp - V.now.expected.lnp);
  return Math.abs(short) < 2 ? "Given Victoria’s real vote, the changes get the Coalition’s seats about right" : `Given Victoria’s real vote, the changes still leave the Coalition ${Math.abs(short)} seats too ${short > 0 ? "low" : "high"}`;
}

export function buildPage() {
  const R = J("model2/data/results.json"), E = J("model2/data/evidence.json"), B = J("model2/data/backtest.json"), TPL = T("template.html"), shared = (n) => sharedBlock(TPL, n);
  fs.mkdirSync(path.join(OUT, "js"), { recursive: true });
  for (const f of ["seat-engine", "senate-flows", "seat-build", "model-sim"]) fs.copyFileSync(path.join(ROOT, ".build/analysis/seat-model", f + ".mjs"), path.join(OUT, "js", f + ".mjs"));
  for (const f of ["model", "worker"]) fs.copyFileSync(path.join(HERE, f + ".mjs"), path.join(OUT, "js", f + ".mjs"));
  const font = "/assets/fonts/" + fs.readdirSync(path.join(ROOT, "assets", "fonts")).find((f) => /^commissioner-latin\.[0-9a-f]+\.woff2$/.test(f));
  const now = E.onNow.all, rise = R.nowcast.onChange, tiltNow = RULES.tilt * rise, on15 = E.finals.filter((f) => f.poll >= 15), rms = (a) => Math.sqrt(a.reduce((s, f) => s + f.miss ** 2, 0) / a.length);
  const words = {
    FONT: font, asOf: fdate(R.asOf), draws: R.nowcast.draws.toLocaleString("en-AU"), heroHead: heroHead(R.nowcast), changesHead: changesHead(R), recordHead: recordHead(B), partiesHead: partiesHead(R), vicHead: vicHead(B),
    onHead: `About ${Math.round(100 * now.v)} in 100 One Nation voters now put Labor ahead of the Coalition`, onLast: String(R.was["ON|AC"] * 100), onNow: (100 * now.v).toFixed(0), onLo: (100 * now.lo).toFixed(0), onHi: (100 * now.hi).toFixed(0), onSet: String(Math.round(100 * R.targets["ON|AC"])),
    onCounts: (100 * E.onNow.counts.v).toFixed(0), onSurveys: (100 * E.onNow.surveys.v).toFixed(0), on28lo: (100 * E.onNow.y2028.lo).toFixed(0), on28hi: (100 * E.onNow.y2028.hi).toFixed(0),
    eduR: E.education.r.toFixed(2), eduN: String(E.education.rows.length), eduBetter: String(E.education.held.better), eduBig: String(E.education.held.elections), tiltPts: (100 * R.now5[1] * (1 - R.now5[1]) * tiltNow).toFixed(1), newInd: "about " + R.nowcast.seats.reduce((a, s) => a + (s.win["member:challenge"] || 0), 0).toFixed(0), rise: rise.toFixed(0), tilt: String(RULES.tilt), tiltSd: tiltNow.toFixed(2),
    miss15: rms(on15).toFixed(2), miss8: rms(E.finals).toFixed(2), n15: String(on15.length), n8: String(E.finals.length),
  };
  const data = { asOf: R.asOf, R: { ...R, heads: { nowcast: majorityHead(R.nowcast), forecast: majorityHead(R.forecast) } }, E, B };
  let h = fillMenu(fs.readFileSync(path.join(HERE, "template.html"), "utf8"))
    .replace(/\/\*\{\{SHARED:([a-z]+)\}\}\*\//g, (m, k) => shared(k)).replace(/\/\*\{\{FILTERSCSS\}\}\*\//g, "").replace("/*{{CAPTIONFIT}}*/", () => T("caption-fit.js").replace(/<\/script/gi, "<\\/script")).replace("/*{{STARS}}*/", () => T("stars.js").trim())
    .replace(/\{\{([A-Za-z0-9]+)\}\}/g, (m, k) => (k in words ? esc(words[k]) : m)).replace("{{DATA}}", () => JSON.stringify(data).replace(/</g, "\\u003c"));
  const left = h.match(/\{\{[A-Za-z0-9:]+\}\}/); if (left) throw new Error("model2: placeholder left unfilled: " + left[0]);
  const menuJs = T("menu-shortcuts.mjs").replaceAll("export function", "function"), theme = T("theme-toggle.mjs").replace(/^export const .*\n/gm, "").replaceAll("export function", "function");
  h = h.replace("<head>", () => "<head>\n" + themeHeadScript).replace("</head>", () => `<style>\n${T("site-menu.css")}${T("theme-toggle.css")}</style>\n</head>`)
    .replace("</body>", () => `<script>const clearPageNumber=(()=>{${menuJs}\nreturn menuPageShortcuts(document.getElementById("menu"));})();\n(()=>{${theme}\nmenuThemeSwitch(document.getElementById("menu"));\n(${menuSky})(document.getElementById("menu"));})();</script>\n</body>`);
  fs.writeFileSync(path.join(OUT, "index.html"), ensureGoogleTag(h));
  return { bytes: Buffer.byteLength(h), words };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) { const r = buildPage(); console.log(`model2/index.html ${(r.bytes / 1024).toFixed(0)} KB\n` + Object.entries(r.words).filter(([k]) => /Head$/.test(k)).map(([k, v]) => k + ": " + v).join("\n")); }
