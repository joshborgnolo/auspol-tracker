/* Leader ratings and preferred prime minister by group from three houses' own
   printed tables of past terms: Nielsen (2008-14), the Essential Report's
   archive (2010-21) and Newspoll's quarters (2013-25). All were read into .build/leader-subgroups-src/,
   whose headers say how each line is laid out; this file only checks and
   shapes them. Nothing here goes near the network. */
import fs from "node:fs";
import { fileURLToPath } from "node:url";

export const SOURCE_DIR = ".build/leader-subgroups-src";
const src = (name) => fs.readFileSync(fileURLToPath(new URL(`./leader-subgroups-src/${name}`, import.meta.url)), "utf8");
const lines = (text) => text.split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
const num = (cell, where) => {
  if (cell === "-") return null;
  if (!/^\d{1,3}$/.test(cell) || +cell > 100) throw new Error(`${where}: "${cell}" is not a printed percentage`);
  return +cell;
};
const NAMES = {
  rudd: "Kevin Rudd", gillard: "Julia Gillard", nelson: "Brendan Nelson", turnbull: "Malcolm Turnbull", abbott: "Tony Abbott",
  shorten: "Bill Shorten", albanese: "Anthony Albanese", morrison: "Scott Morrison", dutton: "Peter Dutton",
};
const PM = "Prime Minister", OPP = "Leader of the Opposition";
const PMS = [["rudd", "2007-12-03"], ["gillard", "2010-06-24"], ["rudd", "2013-06-27"], ["abbott", "2013-09-18"], ["turnbull", "2015-09-15"], ["morrison", "2018-08-24"], ["albanese", "2022-05-23"]];
export const pmOn = (date) => PMS.filter(([, from]) => from <= date).at(-1)[0];
const person = (id, date, other) => {
  if (!NAMES[id]) throw new Error(`${date}: unknown leader ${id}`);
  return { leader: id, name: NAMES[id], roleAtWave: id === pmOn(date) ? PM : other ?? OPP };
};

/* A column whose answers can't be brought to 100 by rounding is a misprint in
   the source, and nothing says which figure is wrong: the whole column is left
   out and named in `withheld`. The approval questions are printed as totals of
   two rounded answers each, so they can miss by two; the rest by one. */
function columns(rows, keys, groups, slack, where) {
  for (const r of rows) if (r.length !== groups.length) throw new Error(`${where}: ${r.length} figures for ${groups.length} groups`);
  const cells = {}, withheld = [];
  groups.forEach((group, i) => {
    const values = rows.map((r) => r[i]);
    if (values.every((v) => v == null)) return;
    const sum = values.reduce((a, b) => a + (b ?? 0), 0);
    if (values.every((v) => v != null) && Math.abs(sum - 100) > slack) {
      withheld.push(`${group}: the table prints ${values.join(", ")}, which add to ${sum}`);
      return;
    }
    if (sum > 100 + slack) throw new Error(`${where} ${group}: answers add to ${sum}`);
    cells[group] = Object.fromEntries(keys.map((k, j) => [k, values[j]]));
  });
  return { cells, withheld };
}
const APPROVAL = ["approve", "disapprove", "dontKnow"];
const split = (cells, dims) => Object.fromEntries(Object.entries(dims)
  .map(([dim, groups]) => [dim, Object.fromEntries(groups.filter((g) => cells[g]).map((g) => [g, cells[g]]))])
  .filter(([, groups]) => Object.keys(groups).length));

/* ---- Nielsen ------------------------------------------------------------- */
const NIELSEN_DIMS = {
  state: ["NSW", "Victoria", "Queensland", "SA/NT", "WA"], location: ["Capital cities", "Elsewhere"],
  gender: ["Men", "Women"], age: ["18-24", "25-39", "40-54", "55+"],
};
const NIELSEN_GROUPS = ["Total", ...Object.values(NIELSEN_DIMS).flat()];
export function readNielsen(text = src("nielsen.txt")) {
  const polls = [];
  for (const line of lines(text)) {
    if (line.startsWith("@")) {
      const [date, dateStart, sample, url, pm, opp] = line.slice(1).split("|");
      if (!/^\d{4}-\d\d-\d\d$/.test(date) || !(dateStart <= date) || !(+sample > 0) || !(/^https?:\/\//.test(url) || /^data\/acnielsen\//.test(url))) throw new Error(`Nielsen: bad poll line ${line}`);
      polls.push({ date, dateStart, sample: +sample, url, pm, opp, rows: {} });
      continue;
    }
    const [key, ...cells] = line.replaceAll("|", " ").split(/\s+/);
    if (!/^(pm[adu]|ol[adu]|pp[mou])$/.test(key)) throw new Error(`Nielsen: unknown answer ${key}`);
    const poll = polls.at(-1);
    if (poll.rows[key]) throw new Error(`Nielsen ${poll.date}: ${key} twice`);
    poll.rows[key] = cells.map((c) => num(c, `Nielsen ${poll.date} ${key}`));
  }
  return polls;
}
const nielsenSource = (p) => (/^https?:/.test(p.url) ? { kind: "table", url: p.url } : { kind: "pdf", path: p.url });
const nielsenWave = (p, measure, question, rest) => ({
  house: "Nielsen", pollster: "Nielsen", date: p.date, dateStart: p.dateStart, sample: p.sample, sampleEff: null, article: null, measure, question, ...rest,
});
export function nielsenRatingWaves(polls = readNielsen()) {
  return polls.map((p) => {
    const leaders = [["pm", p.pm, PM], ["ol", p.opp, OPP]].flatMap(([prefix, id, role]) => {
      const rows = ["a", "d", "u"].map((s) => p.rows[prefix + s]);
      if (rows.every((r) => !r)) return [];
      const { cells, withheld } = columns(rows, APPROVAL, NIELSEN_GROUPS, 1, `Nielsen ${p.date} ${id}`);
      return [{ ...person(id, p.date), roleAtWave: role, source: nielsenSource(p), total: cells.Total, dims: split(cells, NIELSEN_DIMS), ...(withheld.length ? { withheld } : {}) }];
    });
    return nielsenWave(p, "approval", "Approval of the leader's performance (approve, disapprove, uncommitted)", { leaders });
  });
}
export function nielsenPreferredWaves(polls = readNielsen()) {
  return polls.filter((p) => p.rows.ppm).map((p) => {
    const { cells, withheld } = columns([p.rows.ppm, p.rows.ppo, p.rows.ppu], [p.pm, p.opp, "uncommitted"], NIELSEN_GROUPS, 1, `Nielsen ${p.date} preferred PM`);
    return nielsenWave(p, "preferred-pm", "Preferred prime minister", {
      options: [person(p.pm, p.date), person(p.opp, p.date)], source: nielsenSource(p),
      total: cells.Total, dims: split(cells, NIELSEN_DIMS), ...(withheld.length ? { withheld } : {}),
    });
  });
}

/* ---- Essential's archive -------------------------------------------------- */
const ARCHIVE = "https://essentialvision.com.au/";
const CUTS = {
  vote: { voting_intention: ["Labor", "Liberal/National", "Greens", "Other"] },
  "gender+age": { gender: ["Male", "Female"], age: ["18-34", "35-54", "55+"] },
  gender: { gender: ["Men", "Women"] },
};
export function readEssentialArchive(text = src("essential-archive.txt")) {
  return lines(text).map((line) => {
    const [when, measure, who, page, cut, figures, base] = line.split("|");
    const m = /^(\d{4}-\d\d-\d\d)(p?)$/.exec(when);
    if (!m || !["approval", "preferred-pm"].includes(measure) || !CUTS[cut] || !/^[\w./-]+$/.test(page) || base === undefined) throw new Error(`Essential archive: bad line ${line}`);
    const where = `Essential ${m[1]} ${measure} ${who} ${cut}`;
    const rows = figures.split(" / ").map((r) => r.trim().split(/\s+/).map((c) => num(c, where)));
    if (rows.length !== 3) throw new Error(`${where}: ${rows.length} answers`);
    return { date: m[1], dateIsPublication: m[2] === "p", measure, who: who.split(","), page, cut, rows, where,
      bases: base ? base.trim().split(/\s+/).map(Number) : null };
  });
}
function essentialTable(r, keys) {
  const groups = ["Total", ...Object.values(CUTS[r.cut]).flat()];
  const { cells, withheld } = columns(r.rows, keys, groups, r.measure === "approval" ? 2 : 1, r.where);
  if (r.bases) {
    if (r.bases.length !== groups.length || r.bases.some((n) => !(n > 0))) throw new Error(`${r.where}: respondents don't match the groups`);
  }
  const bases = r.bases ? Object.fromEntries(groups.slice(1).map((g, i) => [g, r.bases[i + 1]])) : null;
  if (!cells.Total) throw new Error(`${r.where}: no national figure`);
  return { total: cells.Total, dims: split(cells, CUTS[r.cut]), sample: r.bases ? r.bases[0] : null,
    extra: { ...(bases ? { bases } : {}), ...(withheld.length ? { withheld } : {}) } };
}
const essentialWave = (r, sample, rest) => ({
  house: "Essential", pollster: "Essential", date: r.date, dateStart: null, sample, sampleEff: null, article: ARCHIVE + r.page, measure: r.measure, ...rest,
  ...(r.dateIsPublication ? { dateIsPublication: true } : {}),
});
export function essentialArchiveRatingWaves(readings = readEssentialArchive()) {
  const byKey = new Map();
  for (const r of readings.filter((q) => q.measure === "approval")) {
    const key = `${r.date}|${r.who[0]}`, t = essentialTable(r, APPROVAL);
    if (!byKey.has(key)) byKey.set(key, { r, sample: t.sample, leader: { ...person(r.who[0], r.date), source: { kind: "archive", url: ARCHIVE + r.page }, total: t.total, dims: t.dims, ...t.extra } });
    else {
      // the men and women figures of 2020-21 come from a later page than the vote's
      const have = byKey.get(key);
      for (const [dim, groups] of Object.entries(t.dims)) { if (have.leader.dims[dim]) throw new Error(`${r.where}: ${dim} twice`); have.leader.dims[dim] = groups; }
      if (JSON.stringify(t.total) !== JSON.stringify(have.leader.total)) throw new Error(`${r.where}: its two pages give different totals`);
      if (t.sample) have.sample = t.sample;
      if (t.extra.bases) have.leader.bases = t.extra.bases;
      (have.leader.source.also ??= []).push(ARCHIVE + r.page);
    }
  }
  const waves = new Map();
  for (const { r, sample, leader } of byKey.values()) {
    if (!waves.has(r.date)) waves.set(r.date, essentialWave({ ...r, page: r.page }, sample, { question: "Do you approve or disapprove of the job the leader is doing in that office?", leaders: [] }));
    const wave = waves.get(r.date);
    wave.sample ??= sample;
    wave.leaders.push(leader);
  }
  for (const wave of waves.values()) wave.leaders.sort((a, b) => (a.roleAtWave === PM ? 0 : 1) - (b.roleAtWave === PM ? 0 : 1));
  return [...waves.values()].sort((a, b) => a.date.localeCompare(b.date));
}
export function essentialArchivePreferredWaves(readings = readEssentialArchive()) {
  return readings.filter((r) => r.measure === "preferred-pm").map((r) => {
    if (r.who.length !== 2) throw new Error(`${r.where}: two people expected`);
    const t = essentialTable(r, [...r.who, "dontKnow"]);
    return essentialWave(r, t.sample, {
      question: "Who do you think would make the better Prime Minister?", options: r.who.map((id) => person(id, r.date)),
      source: { kind: "archive", url: ARCHIVE + r.page }, total: t.total, dims: t.dims, ...t.extra,
    });
  });
}

/* ---- Newspoll's quarters --------------------------------------------------- */
const NEWSPOLL_KINDS = {
  old: { state: ["NSW", "Vic", "Qld", "SA", "WA"], gender: ["Men", "Women"], age: ["18–34", "35–49", "50+"], location: ["Five capital cities", "Elsewhere"] },
  new: {
    state: ["NSW", "Vic", "Qld", "SA", "WA", "Tas"], gender: ["Men", "Women"], age: ["18–34", "35–49", "50–64", "65+"], education: ["No tertiary", "TAFE", "University"],
    income: ["Under $50k", "$50–99k", "$100–149k", "$150k+"], working: ["Full time", "Part time", "Retired", "Other"], language: ["English only", "Other language"],
    religion: ["Christian", "No religion"], housing: ["Owned Outright", "Owned with Mortgage", "Rented"],
  },
};
export function readNewspoll(text = src("newspoll.txt")) {
  const polls = [], isDay = (d) => /^\d{4}-\d\d-\d\d$/.test(d);
  for (const line of lines(text)) {
    if (line.startsWith("@")) {
      const [date, first, sample, pm, opp, kind, table] = line.slice(1).split("|");
      const dateStart = first === "-" ? null : first;
      if (!isDay(date) || (dateStart && !(isDay(dateStart) && dateStart <= date)) || !(sample === "-" || +sample > 0) || !NEWSPOLL_KINDS[kind] || !(table === "-" ? kind === "new" : /^https:\/\//.test(table))) throw new Error(`Newspoll: bad poll line ${line}`);
      polls.push({ date, dateStart, sample: sample === "-" ? null : +sample, pm, opp, kind, table: table === "-" ? null : table, charts: {}, rows: {} });
      continue;
    }
    const poll = polls.at(-1), chart = /^(pm|ol|pp) (https:\/\/e\.infogram\.com\/[\w/-]+)$/.exec(line);
    if (chart) { poll.charts[chart[1]] = chart[2]; continue; }
    const [key, ...cells] = line.replaceAll("|", " ").split(/\s+/);
    if (!/^(pm[adu]|ol[adu]|pp[mou])$/.test(key)) throw new Error(`Newspoll: unknown answer ${key}`);
    if (poll.rows[key]) throw new Error(`Newspoll ${poll.date}: ${key} twice`);
    poll.rows[key] = cells.map((c) => num(c, `Newspoll ${poll.date} ${key}`));
  }
  return polls;
}
/* One poll (September 2013) among pools of several; the site calls the pools "Newspoll (pooled)". */
const newspollWave = (p, measure, question, rest) => ({
  house: "Newspoll", pollster: p.dateStart && Date.parse(p.date) - Date.parse(p.dateStart) <= 5 * 864e5 ? "Newspoll" : "Newspoll (pooled)", date: p.date, dateStart: p.dateStart, sample: p.sample, sampleEff: null,
  article: null, measure, question, ...rest, ...(p.dateStart ? {} : { note: "The table names this period by its months only; it is dated to the last Newspoll of the period." }),
});
const newspollBlock = (p, block, answers, keys) => {
  const rows = answers.map((k) => p.rows[k]);
  if (rows.every((r) => !r)) return null;
  const where = `Newspoll ${p.date} ${block}`, dims = NEWSPOLL_KINDS[p.kind], url = p.table ?? p.charts[block];
  if (rows.some((r) => !r) || !url) throw new Error(`${where}: an answer or its address is missing`);
  const { cells, withheld } = columns(rows, keys, ["Total", ...Object.values(dims).flat()], 1, where);
  if (!cells.Total) throw new Error(`${where}: no national figure`);
  return { source: { kind: p.table ? "table" : "infogram", url }, total: cells.Total, dims: split(cells, dims), ...(withheld.length ? { withheld } : {}) };
};
/* The table names its leader; for July to September 2015 that is still Tony Abbott. */
const newspollPerson = (id, role) => ({ leader: id, name: NAMES[id], roleAtWave: role });
export function newspollPastRatingWaves(polls = readNewspoll()) {
  return polls.map((p) => {
    const leaders = [["pm", p.pm, PM], ["ol", p.opp, OPP]].flatMap(([block, id, role]) => {
      const t = newspollBlock(p, block, ["a", "d", "u"].map((s) => block + s), ["satisfied", "dissatisfied", "uncommitted"]);
      return t ? [{ ...newspollPerson(id, role), ...t }] : [];
    });
    return newspollWave(p, "satisfaction", "Are you satisfied or dissatisfied with the way the leader is doing his job as Prime Minister (Leader of the Opposition)?", { leaders });
  }).filter((w) => w.leaders.length);
}
export function newspollPastPreferredWaves(polls = readNewspoll()) {
  return polls.flatMap((p) => {
    const t = newspollBlock(p, "pp", ["ppm", "ppo", "ppu"], [p.pm, p.opp, "uncommitted"]);
    return t ? [newspollWave(p, "preferred-pm", "Who do you think would make the better prime minister?", { options: [newspollPerson(p.pm, PM), newspollPerson(p.opp, OPP)], ...t })] : [];
  });
}
