/* Moves a poll to the fieldwork dates its own methodology statement gives, in every file that carries them.
   Used by extract-sampleeff.mjs for each new Essential poll, whose first dates are a guess (Josh, 28 December
   2026: "Yes, automate it"), and by imports/redate-polls-to-statements.mjs for the eight moved by hand that day.
   A move is { house, from: [start, end], to: [start, end] }. Files left alone: logs of what was known at the time
   (np-calibration.jsonl), and an Essential one-off's `waveDate`, which is its report's day. */
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { steady } from "./steady-json.mjs";
import { statementFits } from "./method-statements.mjs";

const DAY = 864e5, days = (a, b) => (Date.parse(a) - Date.parse(b)) / DAY;
/* the files besides polls.json, for a caller to commit; sampleeff-updater.sh lists them too */
export const DATED_STORES = ["data/demographics.json", "data/vote-switching.json", "data/issues.json", "data/essential-one-offs.json",
  "data/newspoll-one-offs.json", "data/essential-direction-groups.json", "data/changelog.json"];

/* The row Essential's newest statement describes, and the move that puts it on the statement's dates (null when it
   is there already). The guess can run up to two days late or one early; polls are weeks apart, so that is one row. */
export function essentialRow(polls, newest) {
  if (!newest?.end) return { row: null, move: null };
  const row = polls.find((p) => {
    const late = p.pollster === "Essential" && p.methodUrl == null ? days(p.date, newest.end) : NaN;
    return late >= -1 && late <= 2 && statementFits(newest, { ...p, date: newest.end, dateStart: newest.start ?? p.dateStart });
  }) ?? null;
  const length = newest.start ? days(newest.end, newest.start) : NaN;
  const off = row && (row.date !== newest.end || row.dateStart !== newest.start);
  return { row, move: off && length >= 1 && length <= 10 ? { house: "Essential", from: [row.dateStart, row.date], to: [newest.start, newest.end] } : null };
}

const moveOf = (moves, house, end, start) => moves.find((m) => m.house === house && m.from[1] === end && (start == null || start === m.from[0]));

/* polls.json, already read: the poll and its leader, direction and preferred PM rows */
export function redateRows(data, moves) {
  let n = 0;
  for (const set of ["polls", "approval", "direction", "ppm", "ppmHeadToHead", "altTpp"]) {
    const list = data[set] || [];
    for (const row of [...list]) {
      const m = moveOf(moves, row.pollster || row.firm, row.date, row.dateStart);
      if (!m) continue;
      row.date = m.to[1];
      if (row.dateStart) row.dateStart = m.to[0];
      /* the sets run in date order: a row steps over its neighbours only where the new day needs it to */
      const swap = (i, j) => { [list[i], list[j]] = [list[j], list[i]]; };
      let i = list.indexOf(row);
      while (i > 0 && list[i - 1].date > row.date && m.to[1] < m.from[1]) { swap(i, i - 1); i--; }
      while (i < list.length - 1 && list[i + 1].date < row.date && m.to[1] > m.from[1]) { swap(i, i + 1); i++; }
      n++;
    }
  }
  return n;
}

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/* "9–14 Dec", "30 Nov–4 Dec": as the change log writes a poll's fieldwork */
const label = ([a, b]) => {
  const mon = (d) => MON[+d.slice(5, 7) - 1];
  return a.slice(0, 7) === b.slice(0, 7) ? `${+a.slice(8)}–${+b.slice(8)} ${mon(b)}` : `${+a.slice(8)} ${mon(a)}–${+b.slice(8)} ${mon(b)}`;
};
const LAYOUTS = [(d) => JSON.stringify(d, null, 2) + "\n", (d) => JSON.stringify(d, null, 1) + "\n", (d) => JSON.stringify(d) + "\n", steady];

/* every other store under `root`; returns the ones it changed */
export function redateStores(root, moves) {
  const changed = [];
  const edit = (file, fn) => {
    const at = join(root, file);
    if (!existsSync(at)) return;
    const was = readFileSync(at, "utf8"), layout = LAYOUTS.find((f) => f(JSON.parse(was)) === was);
    if (!layout) throw new Error(`${file}: not in a layout redate-poll.mjs writes`);
    const data = JSON.parse(was);
    fn(data);
    const now = layout(data);
    if (now === was) return;
    writeFileSync(at + ".tmp", now);
    renameSync(at + ".tmp", at);
    changed.push(file);
  };
  const waves = (list) => {
    for (const w of list) {
      const m = moveOf(moves, w.pollster, w.date, w.dateStart);
      if (!m) continue;
      w.date = m.to[1]; w.dateStart = m.to[0];
      if (w.dateEnd) w.dateEnd = m.to[1];
    }
    return list;
  };
  const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.pollster.localeCompare(b.pollster));
  edit("data/demographics.json", (d) => waves(d.waves).sort(byDate));
  edit("data/vote-switching.json", (d) => waves(d.waves).sort(byDate));
  edit("data/issues.json", (d) => { waves(d.ownership); waves(d.salience || []); });
  edit("data/essential-one-offs.json", (d) => {
    for (const e of d.entries) {
      const m = e.dateStart && moveOf(moves, "Essential", e.dateEnd, e.dateStart);
      if (m) [e.dateStart, e.dateEnd] = m.to;
    }
  });
  edit("data/newspoll-one-offs.json", (d) => {
    for (const e of d.one_offs) {
      const m = e.fieldwork?.start && moveOf(moves, "Newspoll", e.fieldwork.end, e.fieldwork.start);
      if (m) { e.waveDate = m.to[1]; [e.fieldwork.start, e.fieldwork.end] = m.to; }
    }
  });
  edit("data/essential-direction-groups.json", (d) => {
    for (const w of Object.values(d.waves)) { const m = moveOf(moves, "Essential", w.dirRow); if (m) w.dirRow = m.to[1]; }
  });
  /* the log's list of known polls, so the new date isn't announced as a new poll, and the fieldwork its entries name */
  edit("data/changelog.json", (d) => {
    d.state.polls = d.state.polls.map((k) => { const [day, house] = k.split("|"), m = moveOf(moves, house, day); return m ? `${m.to[1]}|${house}` : k; }).sort();
    for (const e of d.entries) for (const m of moves) {
      const was = `${m.house} (fieldwork ${label(m.from)}`;
      if (e.text?.includes(was)) e.text = e.text.replace(was, `${m.house} (fieldwork ${label(m.to)}`);
    }
  });
  return changed;
}
