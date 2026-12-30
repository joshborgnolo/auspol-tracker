/* The polls vs results page's figures (/dawn/polls-vs-results/): the main site's "How the final
   polls have done" (Past cycles, AccuracyPanel), from the same D.accuracy and by the same picks.
   Both readings are worked out here, as published and with every final poll's primaries put
   through the previous election's flows, so the page only draws them. */
import { pollsterLabel, GALLUP_NOTE } from "./poll-heading.mjs";
import { copiesOf } from "../poll-articles.mjs";

/* A final poll's row is named as the polls page names that poll (pollsterLabel), where that differs from the firm
   it is filed under. Roy Morgan's 1998 finals were two polls, by telephone on election day and face to face the
   weekend before, so each says which it was. */
const SECOND = "Roy Morgan (second series)";
export function finalLabel(h, houses) {
  if (h.firm === SECOND) return "Roy Morgan (face-to-face)";
  if (h.firm === "Roy Morgan" && houses.some((q) => q.firm === SECOND)) return "Roy Morgan (telephone)";
  const label = pollsterLabel(h.firm, h.date);
  return label === h.firm ? null : label;
}
/* the name a sentence or a record over several elections uses: the firm that ran the poll. ACNielsen and Nielsen
   are one company */
const sayFirm = (firm) => pollsterLabel(firm, null);
/* one election's poll takes the name it had then */
/* a poll as a headline names it: "Newspoll’s final poll", "Roy Morgan’s telephone poll" */
const pollOf = (r) => { const m = /^(.+) \((telephone|face-to-face)\)$/.exec(said(r)); return m ? `${m[1]}’s ${m[2]} poll` : said(r) + "’s final poll"; };
const said = (r) => (/^Roy Morgan \(|Nielsen|Galaxy/.test(r.label || r.firm) ? r.label || r.firm : sayFirm(r.firm));

const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve",
  "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];
const nw = (n) => WORDS[n] ?? String(n);
const cap = (s) => s[0].toUpperCase() + s.slice(1);
/* a missing figure stays missing. Arithmetic reads null as 0, which once drew the average misses of 1974, 1984 and
   1990 as dead on the result, so rounding passes it through and printing it is an error (23 Dec 2026) */
/* ties round away from zero whichever way they were reached: an exact 1.95 held as 1.9499999 is still 2.0, so the chart,
   the tables and the record (accuracy.mjs) print the same miss */
const tidy = (v, by) => (v == null ? null : Math.sign(v) * Math.round(+(Math.abs(v) * by).toFixed(6)) / by + 0);
const r2 = (v) => tidy(v, 100);
const r1 = (v) => tidy(v, 10);
const f1 = (v) => {
  if (v == null || Number.isNaN(v)) throw new Error("dawn results: a missing figure has no number to print");
  return Math.abs(r1(v)).toFixed(1);
};
const pts = (v) => f1(v) + (f1(v) === "1.0" ? " point" : " points");
const mean = (a) => a.reduce((t, v) => t + v, 0) / a.length;
const list = (a) => (a.length < 3 ? a.join(" and ") : a.slice(0, -1).join(", ") + ", and " + a[a.length - 1]);

/* one election's final polls taken together: the average of the two-party figures they gave, one value a house (a
   house with two series, Roy Morgan in 1998, counts once), and its miss with the direction kept. A final poll that gave
   primary votes only has no figure to add and is left out, never counted as zero; with none at all there is no average */
export function pollAverage(houses, result) {
  const by = new Map();
  for (const h of houses) if (h.alp != null) by.set(h.group || h.firm, [...(by.get(h.group || h.firm) || []), h.alp]);
  if (!by.size) return { mean: null, err: null, oneWay: false };
  const m = mean([...by.values()].map(mean)), errs = houses.filter((h) => h.err != null).map((h) => h.err);
  return { mean: r1(m), err: r1(m - result), oneWay: errs.length > 1 && (errs.every((e) => e > 0) || errs.every((e) => e < 0)) };
}

/* one reading of the record: "pub" the two-party figure each house printed, "imp" its primaries
   on the previous election's flows */
export function reading(A, basis) {
  const imp = basis === "imp";
  const cycles = [...A.cycles].sort((a, b) => b.year - a.year).map((c) => {
    const houses = c.houses.filter((h) => h.alp2pp != null && (!imp || h.errImp != null))
      .map((h) => ({ firm: h.firm, label: finalLabel(h, c.houses), group: h.group || h.firm, date: h.date, alp: imp ? h.alp2ppImp ?? h.alp2pp : h.alp2pp, err: r2(imp ? h.errImp : h.err) }))
      .sort((a, b) => b.err - a.err);
    /* the final polls that gave no two-party figure, which the page names */
    const without = c.houses.filter((h) => h.alp2pp == null).map((h) => finalLabel(h, c.houses) || h.firm);
    return { year: c.year, date: c.eDate, result: c.result, ...pollAverage(houses, c.result), houses, ...(without.length ? { without } : {}) };
  }).filter((c) => c.houses.length);
  const all = cycles.flatMap((c) => c.houses.map((h) => ({ c, h })));
  const wrongSide = ({ c, h }) => (h.alp - 50) * (c.result - 50) < 0;
  /* best and worst rank only elections with more than one pollster: one poll on the result is
     luck, not a field that did well */
  const multi = cycles.filter((c) => c.houses.length > 1)
    .map((c) => {
      /* one value per house: a house that ran two series (Roy Morgan's, 1998 and 2004) counts once, at the mean of its series */
      const g = new Map();
      for (const h of c.houses) g.set(h.group, [...(g.get(h.group) || []), Math.abs(h.err)]);
      return { year: c.year, n: g.size, miss: mean([...g.values()].map(mean)) };
    })
    .sort((a, b) => a.miss - b.miss);
  const firms = [...new Set((imp ? A.firmsImp || A.firms : A.firms).map((f) => sayFirm(f.firm)))].map((name) => {
    const hs = all.filter(({ h }) => sayFirm(h.firm) === name), es = hs.map(({ h }) => h.err);
    return { name, n: es.length, miss: r2(mean(es.map(Math.abs))), lean: r2(mean(es)), wrong: hs.filter(wrongSide).length,
      s: hs.map(({ c, h }) => [c.year, h.err]).reverse() };
  }).sort((a, b) => a.miss - b.miss || b.n - a.n);
  /* every pollster of the last election, over its whole record, one election or twenty-eight */
  const last = cycles[0], lastFirms = new Set(last.houses.map((h) => sayFirm(h.firm)));
  const current = firms.filter((f) => lastFirms.has(f.name));
  return {
    /* the size of each election's average miss, direction dropped, averaged over the elections */
    meanAbs: r1(mean(cycles.map((c) => Math.abs(c.err)))),
    cycles, polls: all.length,
    high: all.filter(({ h }) => h.err > 0).length, low: all.filter(({ h }) => h.err < 0).length,
    wrong: all.filter(wrongSide).length, level: all.filter(({ h }) => h.alp === 50).length,
    resultDev: r2(mean(cycles.map((c) => Math.abs(c.result - 50)))),
    best: multi[0] || null, worst: multi.length > 1 ? multi[multi.length - 1] : null,
    current, repeat: firms.filter((f) => f.n > 1),
  };
}

/* the elections in which every pollster missed the same way: do they run both ways? */
export const bothWays = (R) => R.cycles.some((c) => c.oneWay && c.err > 0) && R.cycles.some((c) => c.oneWay && c.err < 0);

/* the number is the size of the averages' misses, not of each poll's, which is bigger (misses either side of a result cancel in its average) */
export function recordHead(R) {
  return "The final polls’ average has missed by " + pts(R.meanAbs) + " an election" + (bothWays(R) ? ", in both directions" : "");
}
export function recordDek(R) {
  const last = R.cycles[0], out = [];
  if (last.oneWay) out.push(`In ${last.year} all ${nw(last.houses.length)} pollsters ${last.err < 0 ? "understated" : "overstated"} Labor, by ${pts(last.err)} on average`);
  const other = last.oneWay ? R.cycles.slice(1).find((c) => c.oneWay && Math.sign(c.err) !== Math.sign(last.err)) : null;
  if (other) out.push(`in ${other.year} all ${nw(other.houses.length)} ${other.err < 0 ? "understated" : "overstated"} it`);
  if (out.length) return out.join("; ") + ".";
  const off = f1(last.err);
  return `In ${last.year} the final polls’ average ${off === "0.0" ? "matched the result" : `${last.err < 0 ? "understated" : "overstated"} Labor by ${pts(last.err)}`}.`;
}

/* a pollster is only called closest, or furthest out, when its misses differ from every other ranked pollster's by more
   than chance: a paired t-test at 95% on the elections the two both polled, since some elections are harder than others.
   Two that share fewer than three elections can't be told apart */
const T975 = [null, 12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201, 2.179, 2.16, 2.145, 2.131, 2.12, 2.11, 2.101, 2.093, 2.086, 2.08, 2.074, 2.069, 2.064, 2.06, 2.056, 2.052, 2.048, 2.045, 2.042];
const missByYear = (f) => {
  const by = new Map();
  for (const [year, err] of f.s) by.set(year, [...(by.get(year) || []), Math.abs(err)]);
  return new Map([...by].map(([year, m]) => [year, mean(m)]));
};
export function closerThan(a, b) {
  const A = missByYear(a), B = missByYear(b), d = [...A.keys()].filter((y) => B.has(y)).map((y) => B.get(y) - A.get(y)), n = d.length;
  if (n < 3) return false;
  const m = mean(d), sd = Math.sqrt(d.reduce((t, x) => t + (x - m) ** 2, 0) / (n - 1));
  return m > 0 && m > (T975[n - 1] || 1.96) * sd / Math.sqrt(n);
}
/* ranks pollsters with two elections or more; names level to the tenth the page prints share a place. A pollster on one
   election is listed but not ranked, so nothing is said of a place its row would visibly take */
export function pollsterHead(rows) {
  const ranked = rows.filter((f) => f.n > 1);
  if (ranked.length < 2) return "How each pollster has done";
  const at = (v) => ranked.filter((f) => f1(f.miss) === f1(v)), lo = at(ranked[0].miss), hi = at(ranked[ranked.length - 1].miss);
  const lone = rows.filter((f) => f.n < 2).map((f) => +f1(f.miss));
  const loTrue = lone.every((m) => m > +f1(ranked[0].miss)), hiTrue = lone.every((m) => m < +f1(ranked[ranked.length - 1].miss));
  const best = loTrue && lo.length === 1 && ranked.every((f) => f === lo[0] || closerThan(lo[0], f));
  const worst = hiTrue && hi.length === 1 && ranked.every((f) => f === hi[0] || closerThan(f, hi[0]));
  if (best) return `${lo[0].name} has come closest` + (worst ? `; ${hi[0].name} has missed by most` : "");
  if (worst) return `${hi[0].name} has missed by most`;
  if (!loTrue || lo.length > 2 || lo.length === ranked.length) return "No pollster’s record stands apart";
  return `${list(lo.map((f) => f.name))} ${lo.length > 1 ? "have" : "has"} the smallest average miss, but not by more than chance`;
}
export function pollsterDek(set, R) {
  return set === "current"
    ? `Average miss in points, ignoring direction, for ${R.cycles[0].year}’s pollsters over their whole record.`
    : "Average miss in points, ignoring direction, for every pollster with two elections or more.";
}

/* ---- each final poll's primary votes ----
   D.accuracy carries only the two-party figure, so each final poll is found again in data/polls.json
   by its pollster and date (the record's own pick: the last row of that day with a two-party figure).
   Figures stay as published. The Australian Democrats and the DLP are in a poll's Others, as they
   are in the count's. */
export const PRIM = ["alp", "lnp", "grn", "onp", "oth"];
const WHOM = { alp: "Labor", lnp: "the Coalition", grn: "the Greens", onp: "One Nation", oth: "other parties" };
/* under this total a poll has left its undecided in; they are shared out before it is scored, and
   sharedOut says so. A share the record supplies (a link's und) leaves sharedOut as the figures set it:
   a poll whose shares already total 100 had nothing left to share out (2026-12-21) */
const SHORT = 98;

export function primaryRow(p, result) {
  /* a report that printed only some parties leaves Other unknown: the gap to 100 holds the smaller parties as well as
     any undecided, so it is neither a zero nor an undecided share, and the poll's own figures are scored as they stand */
  const partial = p.oth == null && p.dem == null && p.dlp == null;
  const v = { alp: p.alp, lnp: p.lnp, grn: p.grn ?? null, onp: p.onp ?? null, oth: partial ? null : (p.oth || 0) + (p.dem || 0) + (p.dlp || 0) };
  const sum = PRIM.reduce((t, k) => t + (v[k] || 0), 0), und = !partial && sum < SHORT ? r2(100 - sum) : null, scale = und ? 100 / sum : 1;
  /* a party only one side names sits in the other side's Others: both Others are widened to match */
  const lone = (a, b) => ["grn", "onp"].reduce((t, k) => t + (a[k] != null && b[k] == null ? a[k] : 0), 0);
  const miss = Object.fromEntries(PRIM.map((k) => {
    if (v[k] == null || result[k] == null) return [k, null];
    return [k, r2(k === "oth" ? (v.oth + lone(v, result)) * scale - (result.oth + lone(result, v)) : v[k] * scale - result[k])];
  }));
  const share = Object.fromEntries(PRIM.map((k) => [k, v[k] == null ? null : (k === "oth" ? v.oth + lone(v, result) : v[k]) * scale]));
  return { v, miss, share, und, ...(partial ? { partial } : {}), sharedOut: scale !== 1, avg: r2(mean(Object.values(miss).filter((m) => m != null).map(Math.abs))) };
}

/* the count as the primaries panel reads it: a party with no vote recorded had none to poll */
export function primaryResult(e) {
  return { alp: e.alp, lnp: e.lnp, grn: e.grn || null, onp: e.onp || null, oth: e.oth };
}

/* one value a house: Roy Morgan's two final polls of 1998 count once, as in the two-party average */
const houseMean = (rows, f) => {
  const by = new Map();
  for (const r of rows) by.set(r.group || r.firm, [...(by.get(r.group || r.firm) || []), f(r)]);
  return mean([...by.values()].map(mean));
};
/* the final polls' average, printed under them so the headline's figure can be read off the table. A party some of
   them left out has none, and neither does Other where they folded different parties into it */
export function averageRow(rows, result, tpp) {
  if (rows.length < 2) return null;
  const all = (f) => rows.every((r) => f(r) != null), same = (k) => new Set(rows.map((r) => r.v[k] == null)).size === 1;
  const at = (k, f) => (all((r) => r.miss[k]) && (k !== "oth" || (same("grn") && same("onp"))) ? r1(houseMean(rows, f)) : null);
  const two = tpp && tpp.map(([mean, err]) => (rows.every((r) => r.tpp.pub[0] != null) ? [mean, err] : [null, null]));
  return { v: Object.fromEntries(PRIM.map((k) => [k, at(k, (r) => r.v[k])])), miss: Object.fromEntries(PRIM.map((k) => [k, at(k, (r) => r.miss[k])])),
    ...(two ? { tpp: { pub: two[0], imp: two[1] } } : {}) };
}

export function primaryHead(year, rows) {
  const parties = PRIM.map((k) => ({ k, m: rows.map((r) => r.miss[k]) })).filter((p) => p.m.every((m) => m != null))
    .map((p) => ({ ...p, avg: houseMean(rows, (r) => r.miss[p.k]) })).sort((a, b) => Math.abs(b.avg) - Math.abs(a.avg));
  const top = parties[0], n = rows.length;
  const way = (v) => (v > 0 ? "overstated" : "understated");
  if (n === 1) return +f1(top.avg) < 1
    ? `In ${year} ${pollOf(rows[0])} was within a point on every primary vote`
    : `In ${year} ${pollOf(rows[0])} missed most on ${WHOM[top.k]}, by ${pts(top.avg)}`;
  if (+f1(top.avg) < 1) return `In ${year} the final polls’ average was within a point on every primary vote`;
  const allOne = top.m.every((m) => m > 0) || top.m.every((m) => m < 0);
  if (allOne) return `In ${year} ${n === 2 ? "both" : "all " + nw(n)} final polls ${way(top.avg)} ${WHOM[top.k]}${/s$/.test(WHOM[top.k]) ? "’" : "’s"} vote, by ${pts(top.avg)} on average`;
  return `In ${year} the final polls’ biggest primary miss was on ${WHOM[top.k]}: ${pts(top.avg)} too ${top.avg > 0 ? "high" : "low"} on average`;
}
/* the caution every poll-against-result comparison on the page carries (the footnote after the headline) */
export const CAVEAT = [
  "A final poll’s estimate should be compared with the election result only with caution. Comparison makes two bold assumptions: (1) that voters do not materially change their voting intentions between responding to pollsters and casting their votes; and (2) that any undecided voters excluded from the figures ultimately distribute their votes between the parties in the same proportions as decided voters.",
  "A poll’s estimates are also subject to several sources of uncertainty and error. These include statistical sampling error (the random variation inherent in probability sampling), nonresponse bias, selection bias arising from non-probability sampling, and other sources of survey error, including measurement and weighting error. The conventional statistical margin of error does not capture all these sources of uncertainty and is not strictly applicable to non-probability samples."];
const FN_AT = /(?:over|under)stated|missed most|primary miss|within a point|nearest|closest|the wrong party/;
/* a headline as markup, with the footnote marker after the word that makes the comparison */
export function headHtml(head, controls) {
  const html = String(head).replace(/&/g, "&amp;").replace(/</g, "&lt;"), m = FN_AT.exec(html);
  if (!m) return html;
  /* the word and its marker are one unbreakable piece, so the marker can't start a line */
  const end = m.index + m[0].length, at = end + /^[,.]?/.exec(html.slice(end))[0].length, word = html.lastIndexOf(" ", at - 1) + 1;
  return html.slice(0, word) + '<span class="fn-w">' + html.slice(word, at) + '<sup class="fn"><button type="button" class="fn-b" aria-expanded="false" aria-controls="' + controls + '" aria-label="Caveat on comparing polls with the result">1</button></sup></span>' + html.slice(at);
}
export function primaryDek(rows) {
  const one = rows.length === 1;
  return one ? "The final poll, with its miss in points." : "Each final poll, closest first, with its miss in points.";
}

/* ---- each final poll's error across its primary votes, five ways ----
   Within an election every poll is scored on the same parties: those the count and every poll give
   separately, the rest summed into Other. The poll and the count are each scaled to total 100 over
   them, so the misses cancel (as a misallocated share needs) and both are distributions (as the
   divergence needs); undecided left in a poll is shared out by the same step. */

export function errorParties(rows, result) {
  const whole = rows.filter((r) => !r.partial);
  return PRIM.filter((k) => k === "oth" || (result[k] != null && whole.every((r) => r.v[k] != null)));
}

const sharesOf = (o, parties) => {
  const a = parties.map((k) => (k === "oth" ? PRIM.filter((q) => q === "oth" || !parties.includes(q)).reduce((t, q) => t + (o[q] || 0), 0) : o[k]));
  const sum = a.reduce((t, x) => t + x, 0);
  return a.map((x) => (100 * x) / sum);
};

/* ---- sampling error, from the poll's own sample size ----
   A party's 95% margin is 1.96 x sqrt(p(1-p)/n) with n the poll's respondents and p the share it found
   for that party. It is the margin of a simple random sample: weighting and panel designs widen a real
   poll's, so a miss inside it is not proof of a good poll. */
export const Z95 = 1.96;
export const moeOf = (shareP, n) => (n > 0 && shareP != null ? Z95 * Math.sqrt((shareP / 100) * (1 - shareP / 100) / n) * 100 : null);
/* the average miss across parties has sampling noise of its own. With the count as the truth, each
   party's miss is about normal with its standard error, and an absolute normal has variance
   (1 - 2/pi) of its square; treating the parties as independent, the average's sd follows. */
export function maeNoise(result, parties, n) {
  if (!(n > 0)) return null;
  const c = sharesOf(result, parties);
  return Math.sqrt(c.reduce((t, x) => t + (1 - 2 / Math.PI) * (x * (100 - x)) / n, 0)) / parties.length;
}

export function errorsOf(v, result, parties, n) {
  const p = sharesOf(v, parties), c = sharesOf(result, parties), e = p.map((x, i) => x - c[i]), abs = e.map(Math.abs), top = abs.indexOf(Math.max(...abs));
  /* Kullback-Leibler of the count from the poll, natural log, times 100; a party the poll gave
     nothing and the count gave something has no finite value */
  const kl = p.some((x, i) => x <= 0 && c[i] > 0) ? null : 100 * c.reduce((t, x, i) => t + (x > 0 ? (x / 100) * Math.log(x / p[i]) : 0), 0);
  const r4 = (x) => Math.round(x * 1e4) / 1e4;
  return { mis: r4(abs.reduce((t, x) => t + x, 0) / 2), mae: r4(mean(abs)), rmse: r4(Math.sqrt(mean(e.map((x) => x * x)))),
    max: r4(abs[top]), maxAt: parties[top], maxUp: e[top] > 0, kl: kl == null ? null : r4(kl), maeSd: maeNoise(result, parties, n) };
}

/* the poll or polls with the least of the vote misallocated, level as printed. Misallocated and MAE are the same misses
   divided differently, so within an election they always rank the polls alike: counting both, as "closest on three of
   the five measures" did until 24 Dec 2026, counted one measure twice */
export function errorLeaders(rows) {
  const at = (r) => r1(r.err.mis), low = Math.min(...rows.map(at));
  return rows.filter((r) => at(r) === low).map((r) => r.firm);
}
/* a lead is only called "closest" when the leaders' average miss beats the best of the rest by more than sampling noise
   could produce (95%, from the two polls' own sample sizes). "clear": it does; "within": it does not; "unknown": a
   sample size is missing so it can't be tested */
export function errorGate(rows) {
  const lead = errorLeaders(rows);
  if (rows.length === 1 || lead.length > 2) return null;
  const rest = rows.filter((r) => !lead.includes(r.firm));
  if (!rest.length) return null;
  const L = rows.filter((r) => lead.includes(r.firm)), worst = L.reduce((a, b) => (b.err.mae > a.err.mae ? b : a)), best = rest.reduce((a, b) => (b.err.mae < a.err.mae ? b : a));
  if (worst.err.maeSd == null || best.err.maeSd == null) return "unknown";
  return best.err.mae - worst.err.mae > Z95 * Math.hypot(worst.err.maeSd, best.err.maeSd) ? "clear" : "within";
}
export function errorHead(year, rows) {
  if (!rows.length) return `In ${year} no final poll reported enough party votes to score`;
  const share = f1(rows.find((r) => r.firm === errorLeaders(rows)[0]).err.mis) + "% of the vote with the wrong party";
  if (rows.length === 1) return `In ${year} ${pollOf(rows[0])} put ${share}`;
  const first = errorLeaders(rows).map((f) => rows.find((r) => r.firm === f)), lead = first.map(said), gate = errorGate(rows);
  if (!gate) return lead.length === rows.length && rows.length === 2 ? `In ${year} both final polls put ${share}` : `In ${year} no one final poll came closest`;
  const who = lead.length > 1 ? `${list(lead)} were` : `${pollOf(first[0])} was`;
  if (gate === "clear") return `In ${year} ${who} closest, with ${share}`;
  return gate === "within" ? `In ${year} ${who} nearest, but not by more than sampling error` : `In ${year} ${who} nearest, with ${share}`;
}
export function errorDek(rows) {
  if (rows.length === 1) return "How far the final poll’s primary votes were from the count. Smaller is closer.";
  const base = "Primary votes against the count. Smaller is closer.";
  return errorGate(rows) === "unknown" ? base + " Without every sample size, the lead can’t be tested against sampling error." : base;
}

/* the site's own aggregate going into an election: the vote history's polling-day estimate (its term's
   readings less house leans, 21-day window, recency weights), which is the count plus the miss the
   history records. The count-corrected line is not this; an election with no dated final poll in its
   last three weeks has none. Parties the history folds into Others are scored as the polls' are. */
export function aggregate(D, year, result) {
  const t = ((D.voteHistory && D.voteHistory.terms) || []).find((q) => q.src === year);
  if (!t || t.miss.alp == null || t.miss.lnp == null || t.miss.oth == null) return null;
  const at = (k) => (t.lanes.includes(k) && t.miss[k] != null ? r2(t.close[k] + t.miss[k]) : null);
  const row = primaryRow({ alp: at("alp"), lnp: at("lnp"), grn: at("grn"), onp: at("onp"), oth: at("oth") }, result);
  /* the model's own 95% margin on each line: the half-width of its last point (1.96 x the month's standard error), which is the estimate the row prints */
  const half = (k) => { const m = t.series && t.series[k] && t.series[k].at(-1); return m && m[5] != null ? r2(m[5]) : null; };
  const moe = Object.fromEntries([...PRIM, "tpp"].map((k) => [k, half(k)]));
  return { v: row.v, miss: row.miss, moe, tpp: t.miss.tpp == null ? null : [r2(t.close.tpp + t.miss.tpp), r2(t.miss.tpp)] };
}

const key = (s) => String(s).toLowerCase().replace(/[^a-z]/g, "");
const cleanLink = (v) => {
  const at = typeof v === "string" && /^https?:\/\/\S+$/.test(v.trim()) ? v.trim() : null;
  /* a newspaper page that needs an account to read opens our copy of it */
  return at && /newspapers\.com|newsbank|proquest/.test(at) ? copiesOf(at)[0]?.url || at : at;
};
const FIELD_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function fieldworkOf({ fieldStart, fieldEnd } = {}) {
  const date = (iso) => Number(iso.slice(8)) + " " + FIELD_MONTHS[Number(iso.slice(5, 7)) - 1] + " " + iso.slice(0, 4);
  if (!fieldStart && fieldEnd) return "to " + date(fieldEnd);
  if (!fieldStart || !fieldEnd) return null;
  if (fieldStart === fieldEnd) return date(fieldStart);
  const sameYear = fieldStart.slice(0, 4) === fieldEnd.slice(0, 4), sameMonth = sameYear && fieldStart.slice(0, 7) === fieldEnd.slice(0, 7);
  const first = Number(fieldStart.slice(8)) + (sameMonth ? "" : " " + FIELD_MONTHS[Number(fieldStart.slice(5, 7)) - 1]) + (sameYear ? "" : " " + fieldStart.slice(0, 4));
  return first + "–" + date(fieldEnd);
}
/* what a poll's published shares are OF (data/final-poll-bases.json): codes stay in the data, with /polls/' phrases for display */
export const BASES = [["D", "undecided excluded"], ["D+L", "undecided excluded after leaner"], ["A", "undecided included"], ["F", "No undecided (choice forced)"], ["R", "undecided redistributed by the pollster"]];

function completePrimary(out) {
  const { rows, result, agg } = out, errParties = errorParties(rows, result), scored = rows.filter((r) => !r.partial);
  /* a party is past its margin when the miss, to the tenth shown, is bigger than the margin shown */
  const past = (r) => errParties.filter((k) => r1(Math.abs(r.miss[k])) > r1(r.moe[k])).length;
  for (const r of rows) {
    r.err = r.partial ? { mis: null, mae: null, rmse: null, max: null, maxAt: null, kl: null, maeSd: null } : errorsOf(r.v, result, errParties, r.n);
    r.err.out = r.n && !r.partial ? past(r) : null;
  }
  /* the site's estimate goes through the same five measures, where it gives every party the polls are scored on */
  if (agg && errParties.every((k) => agg.v[k] != null)) agg.err = { ...errorsOf(agg.v, result, errParties, null), out: errParties.every((k) => agg.moe[k] != null) ? past(agg) : null };
  /* a party only the count names is in every poll's Other, so the table folds it into the count's Other too rather
     than keep a column of blanks */
  const named = (k) => k === "alp" || k === "lnp" || k === "oth" || rows.some((r) => r.v[k] != null) || (agg && agg.v[k] != null);
  const folded = PRIM.filter((k) => result[k] != null && !named(k));
  Object.assign(out, { parties: PRIM.filter((k) => named(k)), folded, shown: { ...result, oth: r2(result.oth + folded.reduce((t, k) => t + result[k], 0)) },
    avg: averageRow(rows, result, out.tppAvg),
    head: primaryHead(out.year, rows), dek: primaryDek(rows), errParties, errHead: errorHead(out.year, scored), errDek: errorDek(scored) });
  delete out.tppAvg;
  out.headHtml = headHtml(out.head, "pv-caveat-p"); out.errHeadHtml = headHtml(out.errHead, "pv-caveat-e");
  return out;
}

export function primaries(D, source, sizes = {}, bases = {}, links = {}, methods = {}) {
  const sizeOf = (year, firm) => (sizes.polls || []).find((s) => s.year === year && key(s.firm) === key(firm)) || null;
  const baseOf = (year, firm) => (bases.polls || []).find((s) => s.year === year && key(s.firm) === key(firm)) || null;
  const linkOf = (year, firm) => (links.polls || []).find((s) => s.year === year && key(s.firm) === key(firm)) || null;
  const methodOf = (year, firm) => (methods.polls || []).find((s) => s.year === year && key(s.firm) === key(firm)) || null;
  const canon = (D.electionLean && D.electionLean.canon) || {};
  return [...D.accuracy.cycles].sort((a, b) => b.year - a.year).map((c) => {
    const result = primaryResult(source.elections["e" + c.year]);
    const rows = c.houses.map((h) => {
      const p = (source.cyclePolls[c.year] || []).filter((q) => (canon[q.firm] || q.firm) === h.firm && q.date === h.date && (q.tpp_alp != null || q.primaryOnly === true)).pop();
      if (!p) throw new Error(`dawn results: no primary votes for ${h.firm}, ${h.date}`);
      const size = sizeOf(c.year, h.firm), base = baseOf(c.year, h.firm), link = linkOf(c.year, h.firm), method = methodOf(c.year, h.firm), n = link?.n ?? size?.n ?? null, label = finalLabel(h, c.houses);
      const row = { firm: h.firm, ...(h.group ? { group: h.group } : {}), label, ...(label === "Gallup (McNair Anderson)" ? { nameNote: GALLUP_NOTE } : {}), date: h.date, n,
        sampleEff: method?.sampleEff ?? p.sampleEff ?? link?.sampleEff ?? null, sampleEffQuote: method?.sampleEffQuote || null,
        base: base?.code || null, basePhrase: base?.phrase || BASES.find(([k]) => k === base?.code)?.[1] || null,
        mode: method?.mode || null, modeTier: method?.modeTier || null, sampling: method?.sampling || null, samplingTier: method?.samplingTier || null, weighting: method?.weighting || null, weightingTier: method?.weightingTier || null,
        methodUrl: cleanLink(method?.methodUrl), methodEvidence: method?.evidence || null,
        /* every document the Details panel cites: the method's own sources (url + short label), else the method URL and its alternate */
        methodLinks: ((method?.sources || [{ url: method?.methodUrl }, { url: method?.alternateMethodUrl }]).map((q) => ({ url: cleanLink(q.url), label: typeof q.label === "string" ? q.label.trim() : "" })).filter((q) => q.url)),
        url: cleanLink(link?.url) || cleanLink(p.releaseUrl) || cleanLink(p.url) || (size?.source || []).map(cleanLink).find(Boolean) || null,
        field: fieldworkOf(link || {}), published: link?.published || null, nText: link?.nText || null, nApprox: link?.nApprox === true, undText: link?.undText || null, ...primaryRow(p, result), tpp: { pub: [h.alp2pp, h.err], imp: [h.alp2ppImp, h.errImp] } };
      if (link?.und != null) { row.und = link.und; row.sourcedUnd = true; }
      if (row.field && row.field.endsWith(" " + c.year)) row.field = row.field.slice(0, -5);
      row.moe = Object.fromEntries(PRIM.map((k) => [k, moeOf(row.share[k], n)]));
      row.tmoe = { pub: moeOf(h.alp2pp, n), imp: moeOf(h.alp2ppImp, n) };
      return row;
      /* closest first; a poll that printed only two parties can't be ranked with the rest, so it comes last */
    }).sort((a, b) => !!a.partial - !!b.partial || a.avg - b.avg || a.firm.localeCompare(b.firm));
    /* both readings of the two-party average, as the chart above has them */
    const tppAvg = [["alp2pp", "err"], ["alp2ppImp", "errImp"]].map(([v, m]) => {
      const a = pollAverage(c.houses.map((h) => ({ firm: h.firm, group: h.group, alp: h[v], err: h[m] })), c.result);
      return [a.mean, a.err];
    });
    return completePrimary({ id: String(c.year), year: c.year, tppAvg, result, agg: aggregate(D, c.year, result), tpp: c.result, rows });
  });
}

const pollEnd = (p) => p.fieldEnd || p.fwEnd;
const pollStart = (p) => p.fieldStart || p.fwStart;
/* YouGov's Victorian release has a statewide topline as well as seat-level MRP: use the former. */
const pollFirm = (p) => p.firmRaw === "YouGov (MRP)" ? "YouGov" : p.firmRaw || p.firm;

/* one final reading per house, by the page's ordinary 14-day rule. Seat-level MRP is not a final poll. */
export function statePolls(election, polls) {
  const day = 86400000, end = Date.parse(election.date + "T00:00:00Z"), last = new Map();
  for (const p of polls) {
    const firm = pollFirm(p), date = pollEnd(p);
    if (!firm || !date || /\bMRP\b/i.test(firm)) continue;
    const age = (end - Date.parse(date + "T00:00:00Z")) / day;
    if (age < 0 || age > 14) continue;
    if (!last.has(firm) || date > pollEnd(last.get(firm))) last.set(firm, p);
  }
  return [...last.values()];
}

export function statePrimaries(states = {}, vicSource = {}) {
  return Object.fromEntries(Object.entries(states).filter(([id]) => !id.startsWith("_")).map(([id, e]) => {
    const votes = e.resultVotes, total = PRIM.reduce((t, k) => t + (votes[k] || 0), 0);
    if (total !== votes.formal) throw new Error(`dawn results: ${id} result parties total ${total}, not ${votes.formal}`);
    /* four decimals avoids double-rounding a two-decimal intermediate in the one-decimal table */
    const result = primaryResult(Object.fromEntries(PRIM.map((k) => [k, Math.round(votes[k] * 1e6 / votes.formal) / 1e4])));
    const polls = id === "vic2026" ? (vicSource.polls || []) : (e.polls || []), selected = statePolls(e, polls);
    if (!selected.length) throw new Error(`dawn results: no final state polls for ${id}`);
    const rows = selected.map((p) => {
      const firm = pollFirm(p), n = p.sample ?? null, how = { ...p, ...(e.methods?.[firm] || {}) }, methodUrl = cleanLink(how.source) || cleanLink(p.methodUrl);
      const primary = { ...p.primary, oth: (p.primary.oth || 0) + (p.primary.ind || 0) };
      const methodEvidence = p.methodEvidence || (id === "vic2026" && firm === "YouGov"
        ? "The published statewide voting-intention figures from YouGov’s 6–23 November release, not its seat-level MRP projections or a derived seat average." : null);
      const row = { firm, label: p.label || null, date: pollEnd(p), n,
        sampleEff: how.sampleEff ?? null, sampleEffQuote: p.sampleEffQuote || null,
        mode: how.mode || null, modeTier: how.mode ? "stated" : null, sampling: how.sampling || null, samplingTier: how.sampling ? "stated" : null, weighting: how.weighting || null, weightingTier: how.weighting ? "stated" : null,
        methodUrl, methodEvidence, methodLinks: methodUrl ? [{ url: methodUrl, label: e.methods?.[firm]?.label || "Method" }] : [],
        url: cleanLink(p.releaseUrl) || cleanLink(p.sourceUrl) || cleanLink(p.url) || methodUrl,
        field: fieldworkOf({ fieldStart: pollStart(p), fieldEnd: pollEnd(p) }),
        ...primaryRow(primary, result), tpp: { pub: [null, null], imp: [null, null] }, tmoe: { pub: null, imp: null } };
      const und = e.undecided?.[firm] ?? p.undecided;
      if (und != null) {
        if (!(und > 0 && und < 100)) throw new Error(`dawn results: ${id} has an invalid undecided share for ${firm}`);
        /* explicitly published supplements only: a rounded primary total never supplies an undecided share */
        Object.assign(row, { und, sourcedUnd: true, base: "D+L", basePhrase: BASES.find(([k]) => k === "D+L")[1] });
      }
      if (und == null && how.base) Object.assign(row, { base: how.base, basePhrase: BASES.find(([k]) => k === how.base)[1] });
      if (row.field && row.field.endsWith(" " + e.year)) row.field = row.field.slice(0, -5);
      row.moe = Object.fromEntries(PRIM.map((k) => [k, moeOf(row.share[k], n)]));
      return row;
    }).sort((a, b) => a.avg - b.avg || a.firm.localeCompare(b.firm));
    return [id, completePrimary({ id, state: true, label: e.label, name: e.name, date: e.date, year: e.year,
      result, agg: null, tpp: null, resultUrl: cleanLink(e.resultUrl), resultLabel: e.resultLabel, resultNote: e.resultNote, rows })];
  }));
}

export function resultsData(D, source, sizes, bases, links = {}, methods = {}, states = {}, vicSource = {}) {
  const A = D.accuracy;
  const R = { pub: reading(A, "pub"), imp: reading(A, "imp") };
  const heads = Object.fromEntries(Object.entries(R).map(([b, r]) => [b, {
    elections: { head: recordHead(r), dek: recordDek(r) },
    pollsters: Object.fromEntries(["current", "repeat"].map((s) => [s, { head: pollsterHead(r[s]), dek: pollsterDek(s, r) }])),
  }]));
  return { v: 1, asOf: D.latest.updatedISO, latestPoll: { h: D.latest.newest.pollster }, windowDays: A.windowDays, readings: R, heads,
    primaries: primaries(D, source, sizes, bases, links, methods), statePrimaries: statePrimaries(states, vicSource) };
}

/* the opening panel, as published */
export function resultsMarkup(P) {
  const R = P.readings.pub, last = R.cycles[0], n = R.cycles.length, first = R.cycles[n - 1].year;
  const row = (k, b, v, small) => `<li><span class="cy-k">${k}<b>${b}</b></span><span class="cy-v"><b>${v}</b><small>${small}</small></span></li>`;
  const off = f1(last.err), dir = off === "0.0" ? "Matched the result" : last.err < 0 ? "Understated Labor" : "Overstated Labor";
  return {
    chapeau: `${f1(R.meanAbs)} points: the average miss`,
    tally: `How far the polls’ average was out, either way. Of ${R.polls} final polls, ${R.high} were too high on Labor and ${R.low} too low.`,
    stats: [
      row(`In ${last.year}, the ${nw(last.houses.length)} final polls’ average`, dir, off, last.oneWay ? "points, all one way" : "points"),
      row("Wrong side ahead", "Put the two-party loser in front", R.wrong, `of ${R.polls} polls`),
      R.best ? row("Closest election", `${R.best.year}, ${nw(R.best.n)} pollsters`, f1(R.best.miss), "points off per poll") : "",
      R.worst ? row("Furthest election", `${R.worst.year}, ${nw(R.worst.n)} pollsters`, f1(R.worst.miss), "points off per poll") : "",
    ].join(""),
    lede: `Each pollster’s last two-party figure in the ${P.windowDays} days before polling day against the count, at ${n} federal elections since ${first}.`,
  };
}
