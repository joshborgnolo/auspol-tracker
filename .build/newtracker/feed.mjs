/* feed.mjs: feed.xml, one item for each poll release. A reader follows the site by it, so an item is a poll and
   not a change to a page, and it links to the pollster's own release where there is one. */
import fs from "node:fs";
import path from "node:path";
import { pollsterLabel } from "../dawn/poll-heading.mjs";

const XML_ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" };
const xesc = (v) => String(v).replace(/[&<>"']/g, (c) => XML_ESC[c]);
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const fieldLabel = (p) => {
  const [, em, ed] = p.date.split("-").map(Number);
  if (!p.dateStart) return `${ed} ${MONTHS_SHORT[em - 1]}`;
  const [, sm, sd] = p.dateStart.split("-").map(Number);
  return sm === em ? `${sd}–${ed} ${MONTHS_SHORT[em - 1]}`
                   : `${sd} ${MONTHS_SHORT[sm - 1]} – ${ed} ${MONTHS_SHORT[em - 1]}`;
};
// noon UTC: a date-only fieldwork end has no time of day, and midnight would
// land readers in the previous day west of Greenwich
const rfc822 = (iso) => new Date(iso + "T12:00:00Z").toUTCString();

/* DATA is data/polls.json; updatedISO dates the feed */
export function buildFeed({ DATA, root, SITE_URL, updatedISO }) {
/* One item is a RELEASE WAVE: every measure the tracker holds for one house's
   one release rides a single item – voting intention, alternate two-party
   matchups, leader ratings and preferred PM, national direction, the issues
   (salience and best party), the vote by group, the switch from the 2025
   vote, undecided and soft shares, sample and fieldwork. Waves with no
   voting-intention figure – SEC Newgate's direction-only releases, the Ipsos
   Issues Monitor – get an item of their own rather than none. */
const ISSUES = JSON.parse(fs.readFileSync(path.join(root, "data", "issues.json"), "utf8"));
const DEMO = JSON.parse(fs.readFileSync(path.join(root, "data", "demographics.json"), "utf8"));
const SWITCH = JSON.parse(fs.readFileSync(path.join(root, "data", "vote-switching.json"), "utf8"));
const waves = new Map(); // `${house}|${date}` -> every measure on record for the wave
const waveOf = (house, date, dateStart) => {
  const k = `${house}|${date}`;
  let w = waves.get(k);
  if (!w) waves.set(k, (w = { house, date, dateStart }));
  if (!w.dateStart && dateStart) w.dateStart = dateStart;
  return w;
};
for (const p of DATA.polls) if (!p.isElection) waveOf(p.pollster, p.date, p.dateStart).poll = p;
for (const a of DATA.approval || []) waveOf(a.firm, a.date).approval = a;
for (const m of DATA.ppm || []) waveOf(m.firm, m.date).ppm = m;
for (const h of DATA.ppmHeadToHead || []) waveOf(h.firm, h.date).h2h = h;
for (const t of DATA.altTpp || []) waveOf(t.firm, t.date).alt = t;
for (const d of DATA.direction || []) waveOf(d.pollster, d.date, d.dateStart).dir = d;
for (const s of ISSUES.salience || []) waveOf(s.pollster, s.date, s.dateStart).sal = s;
for (const o of ISSUES.ownership || []) waveOf(o.pollster, o.date, o.dateStart).own = o;
for (const g of DEMO.waves || []) waveOf(g.pollster, g.date).demo = g;
for (const v of SWITCH.waves || []) waveOf(v.pollster, v.date).sw = v;
const feedWaves = [...waves.values()]
  .sort((a, b) => b.date.localeCompare(a.date) || a.house.localeCompare(b.house))
  .slice(0, 40);

const PARTY = { alp: "ALP", lnp: "L/NP", grn: "GRN", onp: "ON", ind: "IND", oth: "OTH" };
const r1 = (v) => Math.round(v * 10) / 10;
const shareLine = (p) => {
  const bits = [["ALP", p.alp], ["L/NP", p.lnp], ["GRN", p.grn], ["ON", p.onp],
                ["Ind/Oth", (p.ind ?? 0) + (p.oth ?? 0) || null]]
    .filter(([, v]) => v != null).map(([k, v]) => `${k} ${v}`);
  return bits.join(", ");
};
// `GRN 6 · IND 3` out of any {code: pct} bag; unknown codes print as-is.
// YouGov prints Community Strong as its own column, which files as the
// machine codes community-strong[-australia] – fold those into OTH, as
// gen-data's switching/flow reads do, and drop the und/dnr residue cells the
// houses exclude from their totals rather than leaking raw codes to readers
const bits = (o) => {
  const flat = new Map();
  for (const [k, v] of Object.entries(o)) {
    if (v == null || k === "und" || k === "dnr") continue;
    const key = k.startsWith("community-strong") ? "oth" : k;
    flat.set(key, (flat.get(key) || 0) + v);
  }
  return [...flat].map(([k, v]) => `${PARTY[k] || k} ${r1(v)}`).join(" · ");
};

const items = feedWaves.map((w) => {
  const p = w.poll || null, year = w.date.slice(0, 4);
  // a row can file tpp_alp with no pair complement (share2pp treats it as a
  // legitimate schema state) - print the figure that exists, not "L/NP null"
  const tpp = p && p.tpp_alp != null
    ? `ALP ${p.tpp_alp}` + (p.tpp_lnp != null ? ` – L/NP ${p.tpp_lnp}` : "")
    : null;
  const prim = p ? shareLine(p) : "";
  const head = tpp ? `2PP ${tpp}`
    : prim || (w.dir ? `Right ${w.dir.right} · Wrong track ${w.dir.wrong}`
    : w.sal || w.own ? "the issues"
    : w.sw ? "vote switching"
    : w.demo ? "the vote by group"
    : "polling release");
  const title = `${pollsterLabel(w.house, w.date, w.dateStart)}, ${fieldLabel(w)} ${year} – ${head}`;
  const parts = [];
  if (p) {
    if (prim) parts.push(`Primary vote: ${prim}.`);
    if (prim) parts.push(tpp ? `Two-party preferred: ${tpp}.` : "No two-party figure published.");
    if (p.tpp3) parts.push(`Three-way (ALP v L/NP v ON): ALP ${p.tpp3.alp} · L/NP ${p.tpp3.lnp} · ON ${p.tpp3.onp}.`);
    if (p.undecided != null) parts.push(`Undecided ${p.undecided}%.`);
    if (p.soft != null)
      parts.push(`Soft vote ${p.soft}%` +
        (p.softAge ? ` by age (${Object.entries(p.softAge).map(([a, v]) => `${a}: ${v}%`).join(", ")})` : "") + ".");
  }
  if (w.alt) {
    const alts = [];
    if (w.alt.alpVsOnp_alp != null) alts.push(`ALP ${r1(w.alt.alpVsOnp_alp)} – ON ${r1(100 - w.alt.alpVsOnp_alp)}`);
    if (w.alt.lnpVsOnp_lnp != null) alts.push(`L/NP ${r1(w.alt.lnpVsOnp_lnp)} – ON ${r1(100 - w.alt.lnpVsOnp_lnp)}`);
    if (alts.length) parts.push(`Other two-party contests: ${alts.join(" · ")}.`);
  }
  if (w.ppm) parts.push(`Preferred PM: Albanese ${w.ppm.alb} – ${w.ppm.oppName || "opposition leader"} ${w.ppm.opp}` +
    (w.ppm.han != null ? ` – Hanson ${w.ppm.han}` : "") + ".");
  if (w.h2h) parts.push(`Preferred PM, Albanese v Hanson: ${w.h2h.alb} – ${w.h2h.han}.`);
  if (w.approval) {
    const det = w.approval.detail || {};
    const seg = (name, net, d) =>
      `${name} ${net >= 0 ? "+" : ""}${net} net${d ? ` (${d.app}% approve, ${d.dis}% disapprove)` : ""}`;
    const ratings = [seg("Albanese", w.approval.alb, det.alb),
                     seg(w.approval.oppName || "Opposition leader", w.approval.opp, det.opp)];
    if (w.approval.han != null) ratings.push(seg("Hanson", w.approval.han, det.han));
    parts.push(`Satisfaction: ${ratings.join("; ")}.`);
  }
  if (w.dir)
    parts.push(`National direction: right direction ${w.dir.right}% · wrong track ${w.dir.wrong}%` +
               (w.dir.unsure != null ? ` · unsure ${w.dir.unsure}%` : "") + ".");
  if (w.sal) {
    const seen = Object.entries(w.sal.issues).map(([k, v]) => {
      const lab = ISSUES.issues[k] || k;
      const t3 = v.top3 != null ? `${r1(v.top3)}% in the top three` : null;
      const first = v.r1 != null ? `${r1(v.r1)}% rank it first` : null;
      return `${lab}: ${[t3, first].filter(Boolean).join(", ") || "no figure"}`;
    });
    parts.push(`The issues, what voters say matters: ${seen.join("; ")}.`);
  }
  if (w.own) {
    const OPT = { alp: "ALP", lnp: "L/NP", onp: "ON", grn: "GRN", oth: "other",
                  equal: "all equal", none: "neither", unsure: "unsure" };
    const seen = Object.entries(w.own.issues).map(([k, v]) => {
      const lab = ISSUES.issues[k] || k;
      const shares = Object.entries(v).filter(([, x]) => x != null)
        .map(([kk, x]) => `${OPT[kk] || kk} ${r1(x)}%`);
      return `${lab}: ${shares.join(" · ")}`;
    });
    parts.push(`And the party voters see as best on each: ${seen.join("; ")}.`);
  }
  if (w.demo) {
    const dims = Object.entries(w.demo.dims).map(([dim, groups]) =>
      `${dim} – ${Object.entries(groups).map(([g, parties]) => `${g}: ${bits(parties)}`).join("; ")}`);
    parts.push(`The vote by group (${Object.keys(w.demo.dims).join(", ")}): ${dims.join(". ")}.`);
  }
  if (w.sw) {
    const moves = Object.entries(w.sw.rows).map(([grp, row]) =>
      `2025 ${PARTY[grp] || grp} voters now: ${bits(row)}`);
    parts.push(`Where the 2025 vote has moved: ${moves.join(". ")}.`);
  }
  const n = p?.sample ?? w.sal?.sample ?? w.own?.sample ?? w.demo?.sample ?? w.sw?.sample;
  if (n != null) parts.push(`Sample ${n.toLocaleString("en-AU")}.`);
  parts.push(`Fieldwork ${fieldLabel(w)} ${year}.`);
  const link = p?.url || w.dir?.url || w.sal?.source || w.own?.source
             || w.demo?.article || w.demo?.source || w.sw?.article || w.sw?.source || SITE_URL;
  return `    <item>
      <title>${xesc(title)}</title>
      <link>${xesc(link)}</link>
      <guid isPermaLink="false">auspol-tracker:${xesc(w.date + "|" + w.house)}</guid>
      <pubDate>${rfc822(w.date)}</pubDate>
      <description>${xesc(parts.join(" "))}</description>
    </item>`;
}).join("\n");
const feed = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>auspol tracker – new polls</title>
    <link>${SITE_URL}</link>
    <atom:link href="${SITE_URL}feed.xml" rel="self" type="application/rss+xml"/>
    <description>Every national polling release as it enters the tracker – voting intention, leader ratings, national direction, the issues and vote breakdowns included. Items link to the pollster's own release.</description>
    <language>en-AU</language>
    <lastBuildDate>${rfc822(updatedISO)}</lastBuildDate>
${items}
  </channel>
</rss>
`;
return { feed, waves: feedWaves };
}
