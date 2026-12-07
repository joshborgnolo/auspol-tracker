import { readFileSync, mkdirSync, writeFileSync, existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { applyMorganFinalCorrections } from "./morgan-final-corrections.mjs";
import { writeAtomic } from "./atomic-write.mjs";

export const FINAL_CORRECTIONS = [
  {
    bucket: "2013", firm: "Lonergan", dateBefore: "2013-09-03", date: "2013-09-05",
    patch: { alp: 34 },
    reason: "The Guardian's Lonergan-supplied report and graphic give Labor 34 on 4–5 September, not 35 on 3 September.",
    sources: [
      "https://www.theguardian.com/world/2013/sep/06/two-party-preferred-vote-narrows",
      "https://i.guim.co.uk/img/static/sys-images/Guardian/Pix/pictures/2013/9/6/1378450245200/2138cd34-234a-46ad-b036-3d6a79741745-bestSizeAvailable.jpeg?width=1200",
      "https://www.pollbludger.net/2013/09/06/galaxy-and-reachtel-53-47-essential-research-52-48/",
    ],
  },
  {
    bucket: "2013", firm: "ReachTEL", dateBefore: "2013-09-05", date: "2013-09-05",
    patch: { oth: 12.7 },
    reason: "ReachTEL's Other is PUP 7.0 + KAP 1.1 + Other 4.6 = 12.7. Its rounding note says tables need not total 100; 12.6 is only a residual forced by adjusting Other to make 100.",
    sources: ["https://web.archive.org/web/20130907161748id_/http://www.reachtel.com.au:80/blog/7-news-national-poll-5september13"],
  },
  {
    bucket: "2013", firm: "AMR", dateBefore: "2013-09-01", date: "2013-09-01",
    patch: { tpp_alp: 47, tpp_lnp: 53 },
    reason: "User accepted two independent corroborating accounts for this wave. ANU's table gives Coalition 53 and Kevin Bonham's contemporaneous report says AMR 53:47. AMR's own final tweet/report was not recovered, so this is a documented secondary-source adjudication, not a claim of reading AMR directly.",
    sources: [
      "https://press-files.anu.edu.au/downloads/press/p309171/pdf/ch081.pdf",
      "https://kevinbonham.blogspot.com/2013/09/poll-roundup-and-seat-betting-watch-all.html",
    ],
  },
];
const MORGAN_2010 = "https://web.archive.org/web/20100907200640/http://www.roymorgan.com/news/polls/2010/4571/";

export function correctOtherUpstream(c) {
  const fix = FINAL_CORRECTIONS.find((q) => q.bucket === c.date.slice(0, 4) && c.remote === q.firm && c.date === q.dateBefore);
  if (!fix) return c;
  return { ...c, date: fix.date, ...fix.patch };
}

export function applyHistoricalFinalCorrections(D, auxiliary) {
  const changes = applyMorganFinalCorrections(D);
  for (const fix of FINAL_CORRECTIONS) {
    const candidates = D.cyclePolls[fix.bucket].filter((p) => p.firm === fix.firm && [fix.dateBefore, fix.date].includes(p.date));
    if (candidates.length !== 1) throw new Error(`expected one ${fix.firm} correction target, found ${candidates.length}`);
    const row = candidates[0], before = { ...row };
    for (const [k, v] of Object.entries(fix.patch)) row[k] = v;
    row.date = fix.date;
    if (JSON.stringify(before) !== JSON.stringify(row)) changes.push({ target: `${fix.dateBefore}|${fix.firm}`, before, after: { ...row }, reason: fix.reason, sources: fix.sources });
    D.cyclePolls[fix.bucket].sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.firm.localeCompare(b.firm));
  }
  const row = auxiliary.polls.find((p) => p.house === "Roy Morgan" && p.method === "phone-live" && p.start === "2010-08-21" && p.end === "2010-08-21");
  if (!row) throw new Error("missing the auxiliary Morgan 2010-08-21 row");
  const before = { alp: row.alp, lnp: row.lnp, grn: row.grn };
  if (row.alp !== 38.5 || row.lnp !== 41.5 || row.grn !== 13) {
    Object.assign(row, { alp: 38.5, lnp: 41.5, grn: 13 });
    changes.push({ target: "history-polls-2004-2025|2010-08-21", before, after: { alp: row.alp, lnp: row.lnp, grn: row.grn }, reason: "The auxiliary download row mixed 20 August recontact figures into the election-day n=1,220 record. Morgan's 21 August table is the 4571 figure set.", sources: [MORGAN_2010] });
  }
  return changes;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const canonical = JSON.parse(readFileSync("data/polls.json", "utf8"));
  const auxiliary = JSON.parse(readFileSync("data/history-polls-2004-2025.json", "utf8"));
  const changes = applyHistoricalFinalCorrections(canonical, auxiliary);
  console.log(JSON.stringify({ apply: process.argv.includes("--apply"), changed: Boolean(changes.length), corrections: changes }, null, 2));
  if (changes.length && process.argv.includes("--apply")) {
    writeAtomic("data/polls.json", JSON.stringify(canonical, null, 2) + "\n");
    writeAtomic("data/history-polls-2004-2025.json", JSON.stringify(auxiliary) + "\n");
    mkdirSync(".build/aeforecasts-src", { recursive: true });
    const proofPath = ".build/aeforecasts-src/historical-final-correction-proof.json";
    const earlier = existsSync(proofPath) ? JSON.parse(readFileSync(proofPath, "utf8")).corrections || [] : [];
    const proof = new Map([...earlier, ...changes].map((c) => [c.target, c]));
    writeFileSync(proofPath, JSON.stringify({ corrections: [...proof.values()] }, null, 2) + "\n");
  }
}
