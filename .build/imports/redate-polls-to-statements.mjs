// One-off, 28 December 2026: eight polls of 2026 whose stored fieldwork was about a day off the pollster's own
// methodology statement, moved to the statement's dates in every store that carries them. Safe to run again.
// Not touched: logs of what was known at the time (np-calibration.jsonl) and Essential's `waveDate`, its report's day.
import fs from "node:fs";
import { steady } from "../steady-json.mjs";

const MOVES = [ // pollster, stored start and end, the statement's start and end
  ["Newspoll", "2026-01-12", "2026-01-16", "2026-01-12", "2026-01-15"],
  ["Essential", "2026-01-20", "2026-01-23", "2026-01-19", "2026-01-23"],
  ["Essential", "2026-05-20", "2026-05-24", "2026-05-20", "2026-05-25"],
  ["YouGov", "2026-08-04", "2026-08-10", "2026-08-04", "2026-08-11"],
  ["Essential", "2026-09-24", "2026-09-29", "2026-09-23", "2026-09-28"],
  ["Essential", "2026-10-22", "2026-10-27", "2026-10-21", "2026-10-26"],
  ["Essential", "2026-11-19", "2026-11-24", "2026-11-18", "2026-11-23"],
  ["Essential", "2026-12-10", "2026-12-15", "2026-12-09", "2026-12-14"],
];
const read = (f) => fs.readFileSync(f, "utf8");
const counts = {};
const done = (what) => { counts[what] = (counts[what] || 0) + 1; };
function save(file, data) {
  const was = read(file), now = [JSON.stringify(data, null, 2) + "\n", JSON.stringify(data, null, 1) + "\n", JSON.stringify(data) + "\n", steady(data)];
  const before = JSON.parse(was);
  const at = [JSON.stringify(before, null, 2) + "\n", JSON.stringify(before, null, 1) + "\n", JSON.stringify(before) + "\n", steady(before)].indexOf(was);
  if (at < 0) throw new Error(`${file}: not in a layout this script writes`);
  if (now[at] !== was) fs.writeFileSync(file, now[at]);
}
const moveOf = (house, date, start) => MOVES.find((m) => m[0] === house && m[2] === date && (start == null || start === m[1]));

const polls = JSON.parse(read("data/polls.json"));
for (const set of ["polls", "approval", "direction", "ppm", "ppmHeadToHead", "altTpp"]) {
  const list = polls[set];
  for (const row of [...list]) {
    const m = moveOf(row.pollster || row.firm, row.date, row.dateStart);
    if (!m) continue;
    row.date = m[4];
    if (row.dateStart) row.dateStart = m[3];
    /* the sets run in date order: a row steps over its neighbours only where the new day needs it to */
    let i = list.indexOf(row);
    while (i > 0 && list[i - 1].date > row.date && m[4] < m[2]) { [list[i - 1], list[i]] = [list[i], list[i - 1]]; i--; }
    while (i < list.length - 1 && list[i + 1].date < row.date && m[4] > m[2]) { [list[i + 1], list[i]] = [list[i], list[i + 1]]; i++; }
    done(`polls.json ${set}`);
  }
}
save("data/polls.json", polls);

for (const [file, set] of [["data/demographics.json", "waves"], ["data/vote-switching.json", "waves"], ["data/issues.json", "ownership"]]) {
  const store = JSON.parse(read(file));
  for (const w of store[set]) {
    const m = moveOf(w.pollster, w.date, w.dateStart);
    if (!m) continue;
    w.date = m[4]; w.dateStart = m[3];
    if (w.dateEnd) w.dateEnd = m[4];
    done(file);
  }
  if (set === "waves") store.waves.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.pollster.localeCompare(b.pollster)));
  save(file, store);
}

const essential = JSON.parse(read("data/essential-one-offs.json"));
for (const e of essential.entries) {
  const m = moveOf("Essential", e.dateEnd, e.dateStart);
  if (m) { e.dateStart = m[3]; e.dateEnd = m[4]; done("essential-one-offs.json"); }
}
save("data/essential-one-offs.json", essential);

const newspoll = JSON.parse(read("data/newspoll-one-offs.json"));
for (const e of newspoll.one_offs) {
  const m = moveOf("Newspoll", e.fieldwork?.end, e.fieldwork?.start);
  if (m) { e.waveDate = m[4]; e.fieldwork.start = m[3]; e.fieldwork.end = m[4]; done("newspoll-one-offs.json"); }
}
save("data/newspoll-one-offs.json", newspoll);

/* the log's list of known polls, so the new dates aren't announced as new polls, and the fieldwork its entries name */
const log = JSON.parse(read("data/changelog.json"));
const day = (iso) => +iso.slice(8), mon = (iso) => ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+iso.slice(5, 7) - 1];
const label = (a, b) => `${day(a)}–${day(b)} ${mon(b)}`;
log.state.polls = log.state.polls.map((k) => { const [d, h] = k.split("|"), m = moveOf(h, d); if (m) done("changelog state"); return m ? `${m[4]}|${h}` : k; }).sort();
for (const e of log.entries) for (const m of MOVES) {
  const was = `${m[0]} (fieldwork ${label(m[1], m[2])}`;
  if (e.text?.includes(was)) { e.text = e.text.replace(was, `${m[0]} (fieldwork ${label(m[3], m[4])}`); done("changelog entries"); }
}
save("data/changelog.json", log);
console.log(counts);
