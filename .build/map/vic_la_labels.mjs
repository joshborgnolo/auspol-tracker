/* vic_la_labels.mjs: where the Legislative Assembly's own seating plan prints each member's name.

   Reads the surname page (the second) of .build/map/src/vic22-seating/la-seating-2026-08-11.pdf with
   pdftotext and writes each member's `label` into map/data/la-seating-plan-vic-2026-08-11.json: the
   middle of their name, in points from the page's top left. rooms.mjs seats them in the drawn chamber
   by it. (The file's older `desk` figures don't agree with the page: they put Jacinta Allan at
   357, 225, and the plan prints the name at 65, 196.) Run: node .build/map/vic_la_labels.mjs */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");
const PDF = path.join(ROOT, ".build/map/src/vic22-seating/la-seating-2026-08-11.pdf"), OUT = path.join(ROOT, "map/data/la-seating-plan-vic-2026-08-11.json");
let text = fs.readFileSync(OUT, "utf8"); const plan = JSON.parse(text);
const words = [...execFileSync("pdftotext", ["-bbox", "-f", "2", "-l", "2", PDF, "-"], { encoding: "utf8" }).matchAll(/<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)<\/word>/g)]
  .map(([, x0, y0, x1, y1, t]) => ({ x0: +x0, y0: +y0, x1: +x1, y1: +y1, t: t.replace(/’/g, "'") }));
// a name is one word, or two or three side by side ("Bull J", "De Martino")
const names = [];
for (const w of words.sort((p, q) => p.y0 - q.y0 || p.x0 - q.x0)) {
  const on = names.find((n) => Math.abs(n.y0 - w.y0) < .5 && w.x0 - n.x1 > 0 && w.x0 - n.x1 < 5);
  if (on) { on.t += ` ${w.t}`; on.x1 = w.x1; } else names.push({ ...w });
}
const printed = new Map(names.map((n) => [n.t.toLowerCase(), n])), used = new Set();
for (const [div, m] of Object.entries(plan.divisions)) {
  if (m.speaker) continue;
  // (the surname is the longest ending of the name the plan prints: "De Martino", "Tak")
  const parts = m.m.toLowerCase().split(" "), n = parts.slice(1).flatMap((_, k) => { const last = parts.slice(k + 1).join(" "); return [printed.get(`${last} ${parts[0][0]}`), printed.get(last)]; }).find(Boolean);
  if (!n || used.has(n)) throw new Error(`${div}: no name on the plan for ${m.m}`);
  used.add(n);
  // (written into the file's own text, so nothing else in it changes)
  const from = text.indexOf(`\n  "${div}": {`), to = text.indexOf("\n  }", from), at = [(n.x0 + n.x1) / 2, (n.y0 + n.y1) / 2].map((v) => v.toFixed(1));
  text = text.slice(0, from) + text.slice(from, to).replace(/,\n   "label": \[[^\]]*\]/, "") + `,\n   "label": [\n    ${at.join(",\n    ")}\n   ]` + text.slice(to);
}
if (used.size !== 87) throw new Error(`${used.size} members found on the plan, 87 expected`);
JSON.parse(text); fs.writeFileSync(OUT, text);
console.log("labels for", used.size, "members");
