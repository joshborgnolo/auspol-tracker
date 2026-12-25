#!/usr/bin/env node
/* The map's chambers (map/data/room-<id>.json, from .build/map/rooms.mjs): each file is what its drawing gives
   today, small enough for a phone, with a place for every member elected at each of its elections and for every
   desk of the seating plans filed for it. */
import assert from "node:assert/strict";
import fs from "node:fs";
import zlib from "node:zlib";
import { makeRoom, ROOMS } from "./map/rooms.mjs";
import { steady } from "./steady-json.mjs";

const DATA = new URL("../map/data/", import.meta.url), text = (f) => fs.readFileSync(new URL(f, DATA), "utf8"), read = (f) => JSON.parse(text(f)), files = fs.readdirSync(DATA);
const rooms = {};
await Promise.all(ROOMS.map(async (id) => {
  const { worst, ...room } = await makeRoom(id), filed = text(`room-${id}.json`);
  assert.ok(filed === steady(room) + "\n", `room-${id}.json isn't what its drawing gives: run node .build/map/rooms.mjs`);
  assert.ok(zlib.gzipSync(filed).length < 32e3, `room-${id}.json is too heavy for a phone`);
  rooms[id] = room;
}));
assert.deepEqual(files.filter((f) => f.startsWith("room-")).sort(), ROOMS.map((id) => `room-${id}.json`).sort());

for (const [id, r] of Object.entries(rooms)) {
  const [x, y, w, h] = r.view, inside = ([a, b]) => a > x && a < x + w && b > y && b < y + h;
  assert.ok(inside(r.chair) && r.seats.every(inside), `${id}: a seat outside the frame`);
  assert.ok(r.seats.every((c, k) => !k || c[4] >= r.seats[k - 1][4]), `${id}: seats out of bench order`);
  assert.ok(r.seats[0][0] < 0 && r.seats[r.seats.length - 1][0] > 0, `${id}: the benches run from the government's side to the opposition's`);
  assert.ok(r.light && r.dark && r.light !== r.dark && r.svg.includes("{V}"), `${id}: its day and night colours`);
  // (two classes of colour in one page would paint one room in another's)
  assert.ok(/^<style>/.test(r.svg) && !/<script|<image|https?:\/\/(?!www\.w3\.org)/.test(r.svg), `${id}: a picture on its own`);
  assert.ok(r.from && !/[.;]$/.test(r.from), `${id}: what it was drawn from`);
}

/* everyone elected has a place, with one more in the chair */
const jur = (y) => (/^\d+$|^now$/.test(y) ? "fed" : y.match(/^[a-z]+?(?=\d|now)/)[0]);
const roomOf = (y, up) => { const j = jur(y); return j === "fed" ? (up ? "senate" : "house") : ["qld", "nt", "act"].includes(j) ? j : `${j}-${up ? "lc" : j === "sa" || j === "tas" ? "ha" : "la"}`; };
let n = 0;
for (const f of files) {
  const lower = f.match(/^core-(\w+)\.json$/), upper = f.match(/^senate-(now|\d+|[a-z]+\d\d)\.json$/); if (!lower && !upper) continue;
  const y = (lower || upper)[1], id = roomOf(y, !!upper), d = read(f), room = rooms[id];
  const members = upper ? d.senators.length : /^(tas|act)/.test(y) ? d.divs.reduce((t, x) => t + x.c.filter((c) => c[6] === 1).length, 0) : d.divs.length;
  assert.ok(members >= 15, `${y}: its members`);
  assert.ok(room, `${y}: no room for ${upper ? "its upper" : "its lower"} house`);
  assert.ok(room.seats.length + 1 >= members, `${y}: ${members} members and ${room.seats.length} seats in ${id}`);
  n++;
}

/* a filed plan's own places are the drawing's, one to one (the House's front bench is one long sofa, shared out as it's drawn) */
let plans = 0;
for (const f of files) {
  const m = f.match(/^seats-(\w+?)(-lc)?\.json$/); if (!m) continue;
  const id = roomOf(m[1], !!m[2]), { ids, extra = {}, seats } = rooms[id], desks = Object.entries(read(f).at), taken = new Set();
  for (const [who, desk] of desks) {
    if (id === "house" && /^[LR](a\d+|c1a\d+)$/.test(desk)) continue;
    assert.ok(ids && (desk in ids || desk in extra), `${f}: ${who}'s desk, ${desk}, isn't in ${id}`);
    const at = (extra[desk] || seats[ids[desk]] || assert.fail(`${f}: ${desk} has no seat`)).slice(0, 2).join();
    assert.ok(!taken.has(at), `${f}: two members in one seat of ${id}`);
    taken.add(at);
  }
  plans++;
}
assert.ok(plans >= 18, "the filed seating plans");
console.log(`ok: ${ROOMS.length} rooms, ${n} parliaments with a seat for everyone, ${plans} seating plans`);
