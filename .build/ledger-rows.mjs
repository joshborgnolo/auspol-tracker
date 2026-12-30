/* ledger-rows.mjs – every row the polls page can draw, this term's and every past term's, read the way the page reads
   them: for tests and imports that ask what an opened poll shows. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { ledgerLinks } from "./shared/ledger-links.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");

export function ledgerRows() {
  const page = read("polls/index.html"), D = JSON.parse(/<script id="polls-data" type="application\/json">([\s\S]*?)<\/script>/.exec(page)[1]);
  const tpl = read(".build/dawn/template-polls.html"), start = tpl.indexOf("const WAVE_META="), end = tpl.indexOf("let allRows=", start);
  assert.ok(start > 0 && end > start, "the template keeps the code that reads past terms together");
  const terms = Object.assign({}, ...[...new Set(Object.values(D.cycleSources))].map((f) => JSON.parse(read(f.slice(1)))));
  const at = tpl.indexOf("function cycleSourceYear(");
  const past = vm.runInNewContext(`const PK=['alp','lnp','onp','grn','oth'],MONF=[],FINALS=new Set(),fday=(iso)=>iso;${tpl.slice(at, tpl.indexOf("\n", at))}
${tpl.slice(start, end)};mapHistory(${JSON.stringify(terms)},"all")`, { console });
  const articles = Object.assign({}, ...Object.values(terms).map((t) => t.articles || {}));
  const rows = [...D.polls, ...D.conf, ...past];
  return { page, rows, articles, linksOf: (p) => ledgerLinks(p.links, { articles, methodUrl: p.methodUrl, house: p.h }) };
}
/* does an opened poll show a page that prints it? Not one that only says who paid for it, how it was done, or where
   its whole series is kept. */
export const isSource = (l) => !["client", "method", "series"].includes(l.k) && !l.pending;
