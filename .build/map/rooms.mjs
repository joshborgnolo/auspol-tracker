/* rooms.mjs: the fifteen chambers drawn in .build/chambers, one data file each for the map
   (map/data/room-<id>.json): node .build/map/rooms.mjs, then git add them and run assemble.mjs.

   A file holds the empty room as an SVG with its daylight and night colours, every member's seat in
   bench order, the presiding officer's chair, and, for a chamber with a filed seating plan, which
   drawn seat each of the plan's own places is. The page draws the members over the picture
   (app-9g-dawn-rooms.js), so a room is only ever drawn once. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { render, symbols, night, vars } from "../chambers/roomkit.mjs";
import * as house from "../chambers/house.mjs";
import { steady } from "../steady-json.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), "utf8"));
const css = (f) => fs.readFileSync(path.join(ROOT, ".build/chambers", f), "utf8");
export const ROOMS = ["house", "senate", "nsw-la", "nsw-lc", "vic-la", "vic-lc", "qld", "sa-ha", "sa-lc", "wa-la", "wa-lc", "tas-ha", "tas-lc", "nt", "act"];
/* where each side's curve turns: a out from the centre line, y down the room (traced off the drawings;
   the two councils without one run straight to the foot) */
const TURN = { "sa-ha": [80, 0], "sa-lc": [78, -14], "wa-la": [36, 22], nt: [0, -6], act: [32.4, 53.6] };
const STRAIGHT = new Set(["nsw-lc", "tas-lc"]);
/* the part of each drawing the map shows: out to its walls, without the margin the drawings keep for
   their own labels. The ACT's stops at the Bar: past it is the public gallery, whose rows of red seats
   would read as Labor's among members in their parties' colours */
const FRAME = {
  house: [-300, -397, 600, 697], senate: [-258, -394, 516, 652], "nsw-la": [-221, -339.5, 442, 602.5], "nsw-lc": [-176, -272, 336, 568],
  "vic-la": [-219, -319, 440, 563], "vic-lc": [-181, -360.5, 362, 639], qld: [-244, -254, 488, 556], "sa-ha": [-222, -358.5, 444, 500.5],
  "sa-lc": [-198, -296, 396, 430], "wa-la": [-206, -282, 412, 518], "wa-lc": [-180, -240, 360, 410], "tas-ha": [-176, -246, 352, 418],
  "tas-lc": [-156, -161, 312, 337], nt: [-182, -219, 364, 411], act: [-232.5, -360, 465, 574],
};
// what each room was drawn from, as the page says it (.build/chambers/rooms.md and house.md have the rest)
const FROM = {
  house: "the House’s seating plan and photographs", senate: "the Senate’s seating plan and a photograph", "nsw-la": "the Parliament’s chamber map and photographs",
  "nsw-lc": "the Parliament’s plan of the chamber and a photograph", "vic-la": "the Parliament’s seating plan and photographs", "vic-lc": "the Parliament’s seating plan and a photograph",
  qld: "a seat diagram and a photograph, so its distances are estimates", "sa-ha": "the Parliament’s chamber map and a photograph", "sa-lc": "the Parliament’s chamber map and a photograph",
  "wa-la": "a seat diagram and photographs, so its distances are estimates", "wa-lc": "a seat diagram and photographs, so its distances are estimates",
  "tas-ha": "the Parliament’s seating plan and a photograph", "tas-lc": "the Parliament’s seating plan and a photograph", nt: "the Assembly’s seating plan and a photograph, so its distances are estimates", act: "the Assembly’s floor plan and seating plans",
};
const r1 = (v) => Math.round(v * 10) / 10;

/* ----- the picture ----- */
// a room's own rules only: those whose last class is somewhere in its markup
function rulesFor(sheet, markup) {
  const has = new Set([...markup.matchAll(/class="([^"]+)"/g)].flatMap((m) => m[1].split(" ")));
  return [...sheet.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, sel, body]) => {
    const keep = sel.trim().split(",").filter((s) => { const last = s.trim().split(/\s+/).pop(), c = /\.([\w-]+)/.exec(last); return !c || has.has(c[1]); });
    return keep.length ? `${keep.join(",")}{${body}}` : "";
  }).join("");
}
const picture = (id, room) => {
  if (id !== "house") {
    const body = render({ ...room, colours: {} }, { mode: "light" }).replace(' style=""', ' style="{V}"');
    if (!body.includes('style="{V}"')) throw new Error(`${id}: no place for its colours`);
    return { svg: `<style>${rulesFor(css("rooms.css"), body + symbols + '<i class="sy">')}</style>${symbols}${body}`, light: vars(room.colours, "light"), dark: vars(room.colours, "dark") };
  }
  const [, v, rest] = css("house.css").match(/^\.hr\{([^}]*)\}\n([\s\S]*)$/), p = house.group;
  const body = `<g class="hr" style="{V}">${p.wall}${p.floor}${p.hansard}${p.furniture}${p.speaker}${p.table}</g>`;
  const list = v.split(";").filter(Boolean).map((x) => x.split(/:(.*)/));
  return { svg: `<style>${rulesFor(rest, body)}</style>${body}`, light: v, dark: list.map(([k, c]) => `${k}:${c[0] === "#" ? night(c) : c}`).join(";") };
};

/* ----- the seats, in the order the benches run ----- */
/* down the government's side from the chair, round the foot, and up the opposition's: s is the
   distance along that walk, u the same from 0 to 1 */
function order(id, seats) {
  const [a, cy] = TURN[id] || [0, 0], low = Math.max(...seats.map((c) => c.y));
  const bend = seats.filter((c) => c.y > cy), R = STRAIGHT.has(id) ? 0 : bend.reduce((t, c) => t + Math.hypot(Math.abs(c.x) - a, c.y - cy), 0) / bend.length;
  const half = STRAIGHT.has(id) ? low + 150 : R * Math.PI / 2 + a;
  const down = (c) => {
    const x = Math.abs(c.x);
    // (a bench across the foot of a straight-sided room reads on from its side's last place)
    if (STRAIGHT.has(id)) return c.row === "cross" ? low + 150 - x : c.y;
    if (c.y <= cy) return c.y - cy;
    return x < a ? R * Math.PI / 2 + a - x : R * Math.atan2(c.y - cy, x - a);
  };
  for (const c of seats) c.s = c.x < 0 ? down(c) : 2 * half - down(c);
  seats.sort((p, q) => p.s - q.s || (p.x < 0 ? 1 : -1) * (Math.abs(q.x) - Math.abs(p.x)) || p.y - q.y);
  return { turn: STRAIGHT.has(id) ? null : [a, cy, r1(R)], half: r1(half) };
}

/* ----- the filed plans' own places ----- */
// each of the plan's places to a drawn seat, one to one, the whole set as close as it can be; throws
// if any is a stretch
function nearest(id, want, seats, far) {
  const to = house.assign(want.map((w) => seats.map((c) => (w.x - c.x) ** 2 + (w.y - c.y) ** 2))), ids = {}; let worst = 0;
  want.forEach((w, i) => { ids[w.id] = to[i]; worst = Math.max(worst, Math.hypot(w.x - seats[to[i]].x, w.y - seats[to[i]].y)); });
  if (new Set(Object.values(ids)).size !== want.length || worst > far) throw new Error(`${id}: the plan's places don't fit the drawing: the worst is ${worst.toFixed(1)} from its seat`);
  return { ids, worst };
}
const PLANS = {
  // the House's ids count along each run, so they carry straight over; the front bench is one long
  // sofa, and whoever a plan puts on it is spread along it (arms, below)
  house(seats) {
    const ids = {}, at = (f) => { const k = seats.findIndex(f); if (k < 0) throw new Error("house: a place is missing"); return k; };
    for (const [L, side] of [["L", -1], ["R", 1]]) {
      for (let col = 0; col < 4; col++) for (let j = 0; j < 8; j++) ids[`${L}Rb${col + 2}${j}`.replace("Rb", "b")] = at((c) => c.p.kind === "block" && c.p.side === side && c.p.col === col && c.p.tier === j >> 1 && c.p.i === j % 2);
      for (const c of seats) if (c.p.kind === "curve" && c.p.side === side && c.p.row > 1) ids[`${L}c${c.p.row}${"abcd"[c.p.sec]}${c.p.i}`] = seats.indexOf(c);
      for (const [j, y] of [-191, -164].entries()) ids[`${L}t${j}`] = at((c) => c.p.kind === "table" && c.p.side === side && c.y === y);
    }
    return { ids, worst: 0 };
  },
  // the Senate's drawing is its own plan's outline, to a smaller scale
  senate: (seats) => {
    const now = read("map/data/senate-now.json"), floor = read(`map/data/${now.floor}`).seats.filter((c) => c.row >= 0);
    return fit("senate", floor.map((c) => ({ id: c.id, x: c.x, y: c.y })), seats, 9);
  },
  "vic-lc": (seats) => {
    const p = read("map/data/lc-seating-plan-vic-2026-10-27.json").seats, at = read("map/data/seats-vic22-lc.json").at;
    return nearest("vic-lc", Object.values(at).map((id) => ({ id, x: (p[id].x - 580) * .37, y: (p[id].y - 1066) * .37 })), seats, 8);
  },
  // Spring Street's plan prints each member's name over their chair (vic_la_labels.mjs)
  "vic-la": (seats) => {
    const d = read("map/data/la-seating-plan-vic-2026-08-11.json").divisions, at = read("map/data/seats-vic22.json").at;
    return fit("vic-la", Object.entries(d).filter(([, v]) => v.label).map(([n, v]) => ({ id: at[n], x: v.label[0], y: v.label[1] })), seats, 15);
  },
  "sa-ha": (seats) => runs("ha", seats), "sa-lc": (seats) => runs("lc", seats),
  // Tasmania's plans number their places: the Assembly's 14 round the front row from the Premier's, then the back row
  // the other way; the Council's down the President's right, then down the left
  "tas-ha": (seats) => numbered("tas-ha", [seats.filter((c) => c.row === 1), seats.filter((c) => c.row === 2).reverse()], seats),
  "tas-lc": (seats) => numbered("tas-lc", [-1, 1].map((x) => seats.filter((c) => Math.sign(c.x) === x).sort((p, q) => p.y - q.y)), seats),
  // the ACT's too: the government's at the table, behind it and in the back row, the opposition's the same, then the two curves
  act(seats) {
    const col = (x, row, bend) => seats.filter((c) => Math.sign(c.x) === x && c.row === row && c.y > TURN.act[1] === !!bend).sort((p, q) => p.y - q.y), ids = {};
    const give = (from, xs) => xs.forEach((c, i) => { ids[from + i] = seats.indexOf(c); });
    give(2, col(-1, 1)); give(5, col(-1, 2)); give(10, col(-1, 3).slice(0, 2)); give(12, col(1, 1)); give(15, col(1, 2).slice(0, 4)); give(19, col(1, 3).slice(0, 1));
    give(20, col(-1, 2, true)); give(22, col(1, 2, true).reverse()); give(24, [col(-1, 3, true)[1], col(1, 3, true)[1]]);
    if (Object.keys(ids).length !== 24) throw new Error("act: a place is missing");
    return { ids, worst: 0 };
  },
  // the Territory's plan is a grid: each side's front row (f) and back row (b), counted from the Speaker's end and on round
  // the curve. The Serjeant sits at the top of the opposition's back curve now, and sat at its foot in 2020
  nt(seats, places) {
    const ids = {}, extra = {}, sj = places.find((p) => p.kind === "serjeant"), all = [...seats, { x: sj.x, y: sj.y, a: ((sj.angle % 360) + 360) % 360, row: 2, extra: true }];
    for (const [L, x] of [["L", -1], ["R", 1]]) for (const [r, row] of [["f", 1], ["b", 2]]) all.filter((c) => Math.sign(c.x) === x && c.row === row).sort((p, q) => p.y - q.y)
      .forEach((c, i) => { if (c.extra) extra[`${L}${r}${i + 1}`] = [r1(c.x), r1(c.y), r1(c.a), c.row]; else ids[`${L}${r}${i + 1}`] = seats.indexOf(c); });
    if (Object.keys(ids).length !== 25 || !extra.Rb5) throw new Error("nt: a place is missing");
    return { ids, extra, worst: 0 };
  },
};
const numbered = (id, runs, seats) => { const xs = runs.flat(); if (xs.length !== seats.length) throw new Error(`${id}: ${xs.length} of ${seats.length} places numbered`); return { ids: Object.fromEntries(xs.map((c, i) => [i + 1, seats.indexOf(c)])), worst: 0 }; };
// a plan drawn to another scale: laid over the room by its spread, then settled by the pairs it finds
function fit(id, want, seats, far) {
  const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length, lo = (a) => Math.min(...a), hi = (a) => Math.max(...a);
  const at = {}, lay = () => want.map((w) => ({ id: w.id, x: w.x * at.x[0] + at.x[1], y: w.y * at.y[0] + at.y[1] }));
  for (const ax of ["x", "y"]) { const p = want.map((w) => w[ax]), q = seats.map((c) => c[ax]), k = (hi(q) - lo(q)) / (hi(p) - lo(p)); at[ax] = [k, lo(q) - k * lo(p)]; }
  for (let j = 0; j < 12; j++) {
    const got = nearest(id, lay(), seats, Infinity).ids;
    for (const ax of ["x", "y"]) {
      const p = want.map((w) => [w[ax], seats[got[w.id]][ax]]), mx = mean(p.map((q) => q[0])), my = mean(p.map((q) => q[1]));
      const k = p.reduce((s, q) => s + (q[0] - mx) * (q[1] - my), 0) / p.reduce((s, q) => s + (q[0] - mx) ** 2, 0);
      at[ax] = [k, my - k * mx];
    }
  }
  return nearest(id, lay(), seats, far);
}
// South Australia's plans name their desks down each column and round each curve, as the drawing runs
function runs(key, seats) {
  const src = fs.readFileSync(path.join(ROOT, ".build/map/app/app-3c-sa.js"), "utf8").match(/@sa-cells-begin[\s\S]*?\*\/([\s\S]*?)\/\* @sa-cells-end \*\//)[1];
  const { SAF } = new Function(`${src}; return { SAF };`)(), F = SAF[key], ids = {};
  for (const [L, side] of [["L", -1], ["R", 1]]) {
    const lists = {};
    for (const b of [...F.straight, ...F.arcs, ...(F.singles || [])]) (lists[b.row] ??= []).push(...b[L].split(" "));
    for (const [row, names] of Object.entries(lists)) {
      // (the council's curve and its lone seat are the drawing's rows 3 and 4)
      const drawn = seats.filter((c) => Math.sign(c.x) === side && (key === "lc" && row === "2" ? c.p.row > 1 : c.p.row === +row)).sort((p, q) => p.n - q.n);
      const want = names.filter((n) => n !== "-");
      if (drawn.length !== want.length) throw new Error(`sa-${key} ${L}${row}: ${want.length} desks, ${drawn.length} drawn`);
      want.forEach((n, i) => { ids[n] = seats.indexOf(drawn[i]); });
    }
  }
  return { ids, worst: 0 };
}

export async function makeRoom(id) {
  const room = id === "house" ? null : (await import(`../chambers/rooms/${id}.mjs`)).default;
  const places = (id === "house" ? house.places.map((p) => ({ ...p, x: p.xy[0], y: p.xy[1] })) : room.places);
  // (the ACT's leaders sit at its table, three a side: its first row)
  const member = (p) => p.kind === "member" || (id === "act" && p.kind === "table") || (id === "house" && ["front", "block", "curve", "table"].includes(p.kind));
  const row = (p) => (id === "act" ? (p.kind === "table" ? 1 : p.row + 1) : id !== "house" ? p.row : p.kind === "front" ? 1 : p.kind === "table" ? 0 : p.kind === "block" ? p.col + 2 : p.row);
  const seats = places.filter(member).map((p, n) => ({ n, p, x: p.x, y: p.y, a: ((p.angle % 360) + 360) % 360, row: row(p) }));
  const chair = places.find((p) => p.kind === (id === "house" ? "speaker" : "chair"));
  const walk = order(id, seats), pic = picture(id, room);
  const out = { id, view: FRAME[id], from: FROM[id], chair: [r1(chair.x), r1(chair.y), 270], ...walk,
    // x, y, the way the seat's back points (degrees), its row from the table out, and s
    seats: seats.map((c) => [r1(c.x), r1(c.y), r1(c.a), c.row === "cross" ? 9 : c.row, r1(c.s)]) };
  if (id === "house") {
    // the front sofa, straight and curved: x, from, to; radius, from, to (degrees round from the side)
    const [x0, , y0, y1] = house.G.sofa, [r0, , t0, t1] = house.G.sofaArc;
    out.arms = { x: x0 + 6, y0, y1, r: r0 + 6, t0, t1 };
  }
  let worst = null;
  if (PLANS[id]) { const p = PLANS[id](seats, places); out.ids = p.ids; if (p.extra) out.extra = p.extra; worst = p.worst; }
  return { ...out, light: pic.light, dark: pic.dark, svg: pic.svg, worst };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const id of ROOMS) {
    const { worst, ...room } = await makeRoom(id), text = steady(room) + "\n";
    fs.writeFileSync(path.join(ROOT, `map/data/room-${id}.json`), text);
    console.log(`room-${id}.json`.padEnd(18), String(text.length).padStart(7), "bytes", String(room.seats.length).padStart(4), "seats", room.ids ? `${Object.keys(room.ids).length} plan places, the furthest ${worst.toFixed(1)} from its seat` : "");
  }
}
