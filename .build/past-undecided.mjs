/* past-undecided.mjs – where a past poll's undecided voters are, one rule for
   the polls page, the votes chart's dots (gen-data) and the past terms' trend
   lines (build-vote-history.mjs), so a dot and its line never read a poll two
   ways (2026-12-21). undecidedWaves reads the printed readings
   (data/undecided-history.json); undInBase gives the share a past poll kept
   in its figures, to be rebased away, or null. */
import fs from "node:fs";
import path from "node:path";

const CYC_LANES = ["alp", "lnp", "grn", "onp", "oth", "dem", "dlp"];
export const undecidedWaves = (root) => {
  try { return JSON.parse(fs.readFileSync(path.join(root, "data", "undecided-history.json"), "utf8")).waves; } catch { return null; }
};
/* what the trend lines' input stamp covers of the readings: only what the join and the rule read */
export const undecidedStamp = (W) => (W || []).map((w) => [w.house, w.end, w.und, w.basis, w.dateBasis ?? null, w.n ?? null]);
/* the past terms' model's input stamp (data/vote-history-model.json "input"): one definition for the
   model, gen-data's staleness checks and the tests */
import { createHash } from "node:crypto";
export const voteHistoryStamp = (D, root) => createHash("sha1")
  .update(JSON.stringify({ e: D.elections, c: D.cyclePolls, b: D.cyclePollBases, u: undecidedStamp(undecidedWaves(root)) })).digest("hex").slice(0, 12);

/* Where a past row's undecided voters are (2026-12-21), for the dots drawn on
   a decided basis and for the polls page's undecided column:
     included   in the shares' base, so the shares fall short of 100 by them:
                a declared base's residual (cycRowBase), or a printed share
                beside the raw intentions it was printed with;
     excluded   set aside: the shares already total 100 without them;
     allocated  shared out among the parties by the pollster before it
                printed, so its shares total 100 too.
   A printed share (p.und) sits beside the row's raw intentions (p.raw). Where
   the row shows those raw figures, the undecided are in its base; where it
   shows others, those are the house's allocation (Gallup's estimates of the
   1940s and '50s, the Age Poll's). The Herald's Saulwick poll of 9 February
   1990 printed its figures with "3% who did not give a first preference
   distributed according to intended party support", so the raw block it
   carries is already the allocated table. Only "included" is rescaled: a
   share set aside or allocated is already out of the figures. */
export const UND_SHARED_OUT = new Set(["historical:1990:1990-02-07:Saulwick"]);
export const undPlace = (p, base) => {
  if (base.und == null) return null;
  if (p.und == null) return "included";
  if (p.undBasis === "decided") return "excluded";
  if (!p.undBasis) return Math.abs(CYC_LANES.reduce((s, k) => s + (p[k] ?? 0), 0) - 100) > 2 ? "included" : "excluded";
  return p.raw && p.raw.alp === p.alp && p.raw.lnp === p.lnp && !UND_SHARED_OUT.has(p.sourceId) ? "included" : "allocated";
};
/* The printed undecided shares on file for the past terms' polls
   (data/undecided-history.json, the Decidedness panel's readings), each put on
   the poll it was read from: the same house and the same last day of
   fieldwork, or a day either side for a reading dated by its fieldwork when
   the house has no other poll within a week. A sample the reading names picks
   between two polls of one day. A reading that fits two different polls, or
   two readings that disagree about one poll, are left out. */
const UND_HOUSE_FIRMS = { "Roy Morgan": ["Morgan", "Morgan (second series)", "Roy Morgan"], "Morgan Gallup": ["Morgan"], "APOP Gallup": ["Morgan"],
  Gallup: ["Morgan"], Nielsen: ["ACNielsen", "Nielsen"], Newspoll: ["Newspoll", "Newspoll-YouGov"], RedBridge: ["RedBridge Group", "RedBridge/Accent"] };
export const undReadings = (rows, W) => {
  const out = new Map();
  if (!W) return out;
  const day = (s) => Math.round(Date.parse(s) / 864e5), byFirm = new Map();
  for (const r of rows) {
    if (r.firm === "Election") continue;
    if (!byFirm.has(r.firm)) byFirm.set(r.firm, []);
    byFirm.get(r.firm).push(r);
  }
  const same = (a, b) => a.firm === b.firm && a.date === b.date && (a.sample ?? null) === (b.sample ?? null) && CYC_LANES.every((k) => (a[k] ?? null) === (b[k] ?? null));
  const claims = new Map();
  for (const w of W) {
    if (w.und == null || (w.basis !== "first" && w.basis !== "leaner")) continue;
    const e = day(w.end);
    const near = (UND_HOUSE_FIRMS[w.house] || [w.house]).flatMap((f) => byFirm.get(f) || []).filter((r) => Math.abs(day(r.date) - e) <= 7);
    let cand = near.filter((r) => r.date === w.end), exact = true;
    if (!cand.length && (w.dateBasis == null || w.dateBasis === "fieldwork")) {
      const one = near.filter((r) => Math.abs(day(r.date) - e) === 1);
      // Morgan Gallup waves are filed under their last Saturday and read to the Sunday: the one a full week off is the next wave
      const rivals = w.house === "Morgan Gallup" ? near.filter((r) => Math.abs(day(r.date) - e) < 7) : near;
      if (one.length && one.length === rivals.length) { cand = one; exact = false; }
    }
    if (cand.length > 1 && w.n && !cand.every((r) => same(r, cand[0]))) {
      const byN = cand.filter((r) => r.sample === w.n);
      if (byN.length) cand = byN;
    }
    if (!cand.length || !cand.every((r) => same(r, cand[0]))) continue;
    for (const r of cand) { if (!claims.has(r)) claims.set(r, []); claims.get(r).push({ w, exact }); }
  }
  for (const [r, cl] of claims) {
    const best = cl.some((x) => x.exact) ? cl.filter((x) => x.exact) : cl;
    if (new Set(best.map((x) => x.w.und)).size === 1) out.set(r, best[0].w);
  }
  return out;
};
/* a reading's place, read as undPlace reads a printed share: shares that
   total 100 set it aside, or allocated it where the pollster redistributed its
   undecided (base R) or printed Gallup's allocated estimates (1946–55); shares
   short of 100 by exactly it kept it in. A reading taken before a leaner
   question the poll then asked (base D+L) is not what the poll set aside, and
   a base that keeps the undecided in (A) or forces a choice (F) contradicts a
   total of 100: neither is shown. */
export const undFromReading = (r, w) => {
  const sum = CYC_LANES.reduce((s, k) => s + (r[k] ?? 0), 0), b = r.sampleBase || null;
  if (Math.abs(sum - 100) <= 2) {
    if ((w.basis === "first" && b === "D+L") || b === "A" || b === "F") return null;
    if (b === "R" || w.house === "APOP Gallup" || w.house === "Gallup") return { v: w.und, label: "allocated" };
    return { v: w.und, label: "excluded", ...(w.basis === "leaner" ? { leaner: true } : {}) };
  }
  return Math.abs(sum + w.und - 100) <= 2 ? { v: w.und, label: "included" } : null;
};

/* the share a past poll kept in its figures: a declared base's residual
   (decl, as gen-data's cycRowBase and the model compute it), a printed share
   beside the raw intentions, or a reading whose poll's shares fall short of 100
   by it; null where the undecided were set aside or allocated */
export const undInBase = (p, decl, reading) => {
  if (p.und != null) return undPlace(p, { und: p.und }) === "included" ? p.und : null;
  if (decl != null) return decl;
  const u = reading ? undFromReading(p, reading) : null;
  return u && u.label === "included" ? u.v : null;
};
