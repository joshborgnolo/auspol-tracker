import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { writeAtomic } from "./atomic-write.mjs";
import { FLOW_ERAS, impliedEraAlp2pp } from "./newtracker/flows.mjs";

/* Morgan's contemporaneous tables settle two inherited mirror errors. oth is
   the era's residual minor-party lane; its 1975 value here includes Australia
   Party 1 plus Others 1, and is not an extra AP lane to be counted twice. */
export const MORGAN_FINAL_CORRECTIONS = Object.freeze({
  "1974-05-15|F2F Morgan": Object.freeze({
    bucket: "1974",
    alp: 49, lnp: 46, dlp: 1, oth: 4,
    reason: "The mirror filed the Senate final; Morgan's House-of-Representatives final is ALP 49, L-CP 46, DLP 1, Others 4.",
    sources: [
      "https://roymorgan-cms-dev.s3.ap-southeast-2.amazonaws.com/wp-content/uploads/2022/11/14050755/19751202-1.pdf",
      "https://nla.gov.au/nla.obj-1619223573",
    ],
  }),
  "1975-12-06|F2F Morgan": Object.freeze({
    bucket: "1975",
    alp: 41, lnp: 55, dlp: 2, oth: 2,
    reason: "Morgan prints Coalition 55, not 57, with DLP 2. Australia Party 1 and Others 1 form the residual oth lane.",
    sources: [
      "https://roymorgan-cms-dev.s3.ap-southeast-2.amazonaws.com/wp-content/uploads/2022/11/14050807/19751201-1.pdf",
      "https://nla.gov.au/nla.obj-1649048002",
    ],
  }),
  "1984-11-25|F2F Morgan": Object.freeze({
    bucket: "1984", restore: true,
    alp: 51, lnp: 40, dem: 7, oth: 2, tppEra: "1983",
    reason: "The 24–25 November Bulletin table is the final campaign wave, after the distinct 17–18 November poll. It prints ALP 51, L-NP 40, Democrats 7 and Others 2.",
    sources: ["https://nla.gov.au/nla.obj-1715928272"],
  }),
  "1987-07-05|F2F Morgan": Object.freeze({
    bucket: "1987", restore: true,
    alp: 48, lnp: 44, dem: 7, oth: 1, tppEra: "1984",
    reason: "The 4–5 July final campaign wave follows the distinct 27–28 June poll. The contemporaneous report prints ALP 48, Coalition 44, Democrats 7 and a 4,199-person sample.",
    sources: ["https://trove.nla.gov.au/newspaper/article/118142424"],
  }),
  "1996-02-29|Morgan Phone": Object.freeze({
    bucket: "1996",
    alp: 42, lnp: 45, grn: 2.5, oth: 12.5, tpp_alp: 50, tpp_lnp: 50,
    reason: "Morgan's own Table 3 prints Coalition 45, not the mirror's 43, for the 28–29 February telephone poll (n=1,657). The two-party table gives 50–50 and separates it from the preceding 24–25 February 49–51 wave.",
    sources: ["https://web.archive.org/web/20010216171445id_/http://www.roymorgan.com.au:80/polls/1996/2885/index.html"],
  }),
  "1996-03-01|Morgan Phone": Object.freeze({
    bucket: "1996", restore: true,
    alp: 38, lnp: 45, grn: 2.5, oth: 14.5, tpp_alp: 47.5, tpp_lnp: 52.5,
    reason: "Morgan's Table 3 has a later 1 March telephone poll (n=1,535) before the 2 March election: ALP 38, L-NP 45, Democrats 10, Greens 2.5, Others 4.5. Its 2PP table gives ALP 47.5 / L-NP 52.5. The subsequent 2–3 March face-to-face wave was taken on election day and is not a pre-election final poll.",
    sources: ["https://web.archive.org/web/20010216171445id_/http://www.roymorgan.com.au:80/polls/1996/2885/index.html"],
  }),
  "2013-09-06|Morgan Phone": Object.freeze({
    bucket: "2013",
    alp: 31.5, lnp: 44, grn: 10.5, oth: 14, tpp_alp: 46.5, tpp_lnp: 53.5,
    reason: "Morgan's final table prints Coalition 44 and Greens 10.5. Its headline respondent-allocated 2PP is ALP 46.5; its separately printed last-election-flows alternative (ALP 45.5) is a different measure. Other includes PUP 6.5 and independents/other 7.5.",
    sources: ["https://web.archive.org/web/20130909000722id_/http://www.roymorgan.com/findings/5169-morgan-poll-federal-election-2013-201309061457"],
  }),
});

const r1 = (v) => Math.round(v * 10) / 10;

/* Apply the primary-source figures to a candidate about to be compared with
   the curated rows, so a mirror refresh dedupes instead of restoring either
   defective wave. The mirror CSV itself stays a byte-faithful record. */
export function correctMorganUpstream(c) {
  const fix = MORGAN_FINAL_CORRECTIONS[c.date + "|" + c.remote];
  if (!fix) return c;
  return { ...c, alp: fix.alp, lnp: fix.lnp, grn: fix.grn ?? null, onp: fix.onp ?? null,
    rawDlp: fix.dlp ?? null, rawOth: fix.oth ?? null, oth: (c.dem ?? 0) + (fix.dlp ?? 0) + (fix.onp ?? 0) + (fix.oth ?? 0),
    ...(fix.tpp_alp == null ? {} : { tpp_alp: fix.tpp_alp, tpp_lnp: fix.tpp_lnp }) };
}

export function applyMorganFinalCorrections(D) {
  const changes = [];
  for (const [target, fix] of Object.entries(MORGAN_FINAL_CORRECTIONS)) {
    const date = target.split("|")[0];
    let row = D.cyclePolls[fix.bucket]?.find((p) => p.firm === "Morgan" && p.date === date), restored = false;
    if (!row) {
      if (!fix.restore) throw new Error("missing Morgan correction target: " + target);
      row = { date, firm: "Morgan", lnp: fix.lnp, alp: fix.alp, grn: fix.grn ?? null, onp: fix.onp ?? null,
        oth: fix.oth ?? null, tpp_lnp: null, tpp_alp: null };
      if (fix.dem !== undefined || fix.dlp !== undefined) { row.dem = fix.dem ?? null; row.dlp = fix.dlp ?? null; }
      if (fix.tppEra) row.tppEra = fix.tppEra;
      (D.cyclePolls[fix.bucket] ||= []).push(row);
      D.cyclePolls[fix.bucket].sort((a, b) => a.date.localeCompare(b.date));
      restored = true;
    }
    const before = restored ? null : Object.fromEntries(["dem", "alp", "lnp", "grn", "dlp", "oth", "tpp_alp", "tpp_lnp"].map((k) => [k, row[k]]));
    for (const k of ["dem", "alp", "lnp", "grn", "dlp", "oth"]) if (fix[k] !== undefined) row[k] = fix[k];
    if (fix.tppEra) row.tppEra = fix.tppEra;
    if (fix.tpp_alp != null && fix.tpp_lnp != null) {
      row.tpp_alp = fix.tpp_alp; row.tpp_lnp = fix.tpp_lnp;
    } else {
      if (!FLOW_ERAS[row.tppEra]) throw new Error("missing implied-flow era on " + target);
      const alp = r1(impliedEraAlp2pp(FLOW_ERAS[row.tppEra], row));
      row.tpp_alp = alp; row.tpp_lnp = r1(100 - alp);
    }
    const after = Object.fromEntries(["dem", "alp", "lnp", "grn", "dlp", "oth", "tpp_alp", "tpp_lnp"].map((k) => [k, row[k]]));
    if (restored || JSON.stringify(before) !== JSON.stringify(after)) changes.push({ target, restored, before, after, reason: fix.reason, sources: fix.sources });
  }
  return changes;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
  const changes = applyMorganFinalCorrections(D);
  console.log(JSON.stringify({ apply: process.argv.includes("--apply"), changed: Boolean(changes.length), corrections: changes }, null, 2));
  if (changes.length && process.argv.includes("--apply")) {
    writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
    mkdirSync(".build/aeforecasts-src", { recursive: true });
    writeFileSync(".build/aeforecasts-src/morgan-final-correction-proof.json", JSON.stringify({ corrections: changes }, null, 2) + "\n");
  }
}
