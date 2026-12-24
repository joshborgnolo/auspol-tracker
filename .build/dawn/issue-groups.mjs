/* "What matters to whom" on the Issues page: the words and the table, written at build from the figures
   of ../newtracker/issue-groups.mjs. issue-groups-chart.js draws the rows and swaps these on a new view.

   The head names the widest gap in the view that passes its test (Holm-adjusted over every pair of groups
   on every issue), by its two groups' figures. None passes: it says no gap is significant. */
import { GRP_HEADS } from "./group-labels.mjs";

const SETS = {
  generation: { label: "Generation", between: "generations" },
  gender: { label: "Gender", between: "women and men" },
  education: { label: "Education", between: "levels of education" },
  housing: { label: "Housing", between: "housing tenures" },
  location: { label: GRP_HEADS["Seat type"], between: "seat types" },
  vote: { label: "Vote", between: "parties’ voters" },
};
/* each group as a head names it ("53% of …"), and the shorter label the key and chart use where the pollster's is long */
const WHO = {
  "Gen Z": "Gen Zers", Millennials: "Millennials", "Gen X": "Gen Xers", Boomers: "Boomers", Women: "women", Men: "men",
  "Below Year 12": "those without Year 12", "Year 12": "those with only Year 12", "TAFE or trade": "TAFE- or trade-qualified voters", University: "graduates",
  "Own outright": "outright homeowners", Mortgage: "mortgage holders", "Renting and other": "renters",
  "Inner metro": "inner-metro voters", "Outer metro": "outer-metro voters", Provincial: "provincial voters", Rural: "rural voters",
  Labor: "Labor voters", Coalition: "Coalition voters", "One Nation": "One Nation voters", Greens: "Greens voters",
};
const SHORT = { "Below Year 12": "Pre-Year 12", "Renting and other": "Renting" };
const PARTY = { Labor: "alp", Coalition: "lnp", "One Nation": "on", Greens: "grn" };
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const month = iso => `${MONTHS[+iso.slice(5, 7) - 1]} ${iso.slice(0, 4)}`;
const lower = s => s.charAt(0).toLowerCase() + s.slice(1);
const pct = n => n.toFixed(1) + "%";

/* the row a view opens on, and its head: the widest gap that passes */
export function whomLead(set) {
  return set.rows.filter(r => r.pairs.length).sort((a, b) => b.pairs[0].gap - a.pairs[0].gap)[0] || null;
}
export function whomHead(set, name) {
  const row = whomLead(set);
  if (!row) return `No significant gap in priorities between ${SETS[set.id].between}`;
  const { hi, lo } = row.pairs[0], n = i => Math.round(row.cells[i].v);
  return `${n(hi)}% of ${WHO[set.groups[hi]]} put ${lower(name(row.id))} in their top three, against ${n(lo)}% of ${WHO[set.groups[lo]]}`;
}
/* each view as the chart reads it, or null where no poll has a table by group */
export function whomView(data) {
  const w = data?.whom;
  if (!w?.sets?.length) return null;
  const name = id => data.list.find(i => i.id === id).label;
  return { sets: w.sets.map(set => ({
    id: set.id, label: SETS[set.id].label, head: whomHead(set, name), open: (whomLead(set) || set.rows[0]).id,
    note: `Average gaps in ${w.house}’s ${w.polls} polls since ${month(w.from)}, set on today’s estimates. `
      + (set.rows.some(r => r.pairs.length) ? "A bar joins the widest significant gap (95%, adjusted for all pairs)."
        : "No gap is significant (95%, adjusted for all pairs)."),
    groups: set.groups.map((g, i) => ({ name: SHORT[g] || g, colour: PARTY[g] ? `--${PARTY[g]}` : `--wg${i}` })),
    rows: set.rows.map(r => ({ id: r.id, name: name(r.id), all: r.all, v: r.cells.map(c => c.v), join: r.pairs.length ? [r.pairs[0].lo, r.pairs[0].hi] : null })),
    table: `<caption>% naming each issue among their three most important, with 95% credible intervals</caption><tr><th>Issue</th><th>All voters</th>${set.groups.map(g => `<th>${g}</th>`).join("")}</tr>`
      + set.rows.map(r => `<tr><td>${name(r.id)}</td><td>${pct(r.all)}</td>${r.cells.map(c => `<td>${pct(c.v)} (${pct(c.lo)}–${pct(c.hi)})</td>`).join("")}</tr>`).join(""),
  })) };
}
export function whomMarkup(data) {
  const view = whomView(data), first = view?.sets[0];
  return {
    whomHidden: () => (first ? "" : " hidden"),
    whomHead: () => first?.head || "What matters to whom",
    whomDek: () => "% naming each issue in their top three",
    whomOptions: () => (view?.sets || []).map(s => `<option value="${s.id}">${lower(s.label)}</option>`).join(""),
    whomNote: () => first?.note || "",
    whomTable: () => first?.table || "",
  };
}
