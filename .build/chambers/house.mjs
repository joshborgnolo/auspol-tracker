// The House of Representatives from above, in room units (about 2.75 cm each, an estimate).
// Origin: the centre of the curved rows. y runs down the page, away from the Speaker.
// Where each figure comes from: see house.md beside this file.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { arc, straight, box, bench, sofa, desk, chair, mace, person, seats, path, rect, pt } from './kit.mjs';
const here = dirname(fileURLToPath(import.meta.url)), root = join(here, '../..');

export const G = {
  deskR: [118.3, 160, 202, 244], deskD: 11.5, benchD: 23.5, screen: [272.4, 275.4],
  // desk units, degrees round from the side, each half: two photographs solved together
  deskT: [
    [[6.3, 39.4], [44.4, 78.1]],
    [[3.7, 21], [24.3, 40.7], [45.7, 61.7], [65.3, 81.5]],
    [[3.2, 20], [24.5, 41.1], [46.3, 62.8], [66.5, 83.2]],
    [[2.1, 19.9], [23.8, 41.2], [46.8, 63.7], [67.5, 84.5]],
  ],
  deskN: [3, 2, 2, 3],
  backT: [[2.1, 19.7], [24, 41], [46.5, 63.5], [67, 85.2]],
  straightX: [115.5, 156.6, 198.2, 240], straightBack: 275.4,
  tiers: [[-250.5, -207.5], [-191.8, -147], [-131.5, -85.5], [-71.3, -26]],
  sofa: [87, 104.4, -325, -38], sofaArc: [88.4, 107, 6.3, 78.1],
  officials: [-324, -291], screenY: -289,
  table: { headX: 40.4, headY: [-245, -202], bodyX: 30.7, bodyY: [-202, -107.3] },
};

// The front bench is one unbroken sofa; the official plan marks 16 places on the left and 15 on the right.
const FRONT = (side) => side < 0 ? 16 : 15;

// ---- places: every seat, with the name the drawing gives it -------------------------------
export const places = [];
const add = (kind, side, list, extra = {}) => list.forEach((s, i) => places.push({ kind, side, i, ...extra, ...s }));

function furniture() {
  const bk = [], fr = [], dk = [];                              // benches, front benches, desks
  for (const side of [-1, 1]) {
    const S = straight(side), A = arc(side), D = G.deskD, B = G.benchD;
    // straight part
    const [f0, f1, fy0, fy1] = G.sofa;
    fr.push(sofa(S, f0, f1, fy0, fy1));
    add('front', side, seats(S, f0 + 6, fy0, fy1, FRONT(side)));
    G.tiers.forEach(([y0, y1], tier) => G.straightX.forEach((x, col) => {
      dk.push(desk(S, x - D, x, y0, y1, 2));
      const back = col < 3 ? G.straightX[col + 1] - D : G.straightBack - 2.4;
      if (col === 3) bk.push(path('timber', box(S, back, G.straightBack, y0, y1)));
      bk.push(bench(S, back - B, back, y0, y1, 2));
      add('block', side, seats(S, back - B + 9, y0, y1, 2), { tier, col });
    }));
    // officials' advisers, behind their timber screen
    const [oy0, oy1] = G.officials;
    G.straightX.slice(0, 3).forEach((x, col) => {
      dk.push(desk(S, x - D, x, oy0, oy1, 2));
      const back = G.straightX[col + 1] - D;
      bk.push(bench(S, back - B, back, oy0, oy1, 2));
      add('official', side, seats(S, back - B + 9, oy0, oy1, 2), { col });
    });
    dk.push(path('timber', box(S, G.sofa[1], G.straightX[3], G.screenY - 1.4, G.screenY + 1.4)));
    // curved part
    fr.push(sofa(A, ...G.sofaArc));
    add('curve', side, seats(A, G.sofaArc[0] + 6, G.sofaArc[2], G.sofaArc[3], 5), { row: 1 });
    G.deskT.forEach((secs, r) => secs.forEach(([a, b]) => dk.push(desk(A, G.deskR[r] - D, G.deskR[r], a, b, G.deskN[r]))));
    const row = (n, back, secs, k) => secs.forEach(([a, b], sec) => {
      if (n === 5) dk.push(path('timber', box(A, ...G.screen, a, b)));
      const t = (i) => a + (b - a) * i / k;
      if (n === 5 && side > 0 && sec === 3) {                   // the Serjeant-at-Arms has the middle place here
        bk.push(bench(A, back - B, back, t(0), t(1), 1), bench(A, back - B, back, t(2), t(3), 1));
        dk.push(desk(A, back - B - 1, back - B + 8, t(1) + .5, t(2) - .5, 1, { mic: false }));
        const [x, y] = A.p(back - 7, (t(1) + t(2)) / 2);
        fr.push(chair(x, y, 180 + (t(1) + t(2)) / 2 - 90, { w: 14, d: 13 }));
        seats(A, back - B + 9, a, b, k).forEach((s, i) => places.push({ kind: i === 1 ? 'serjeant' : 'curve', side, row: n, sec, i, ...s }));
        return;
      }
      bk.push(bench(A, back - B, back, a, b, k));
      add('curve', side, seats(A, back - B + 9, a, b, k), { row: n, sec });
    });
    const inner = (r) => G.deskR[r] - D;
    row(2, inner(1), [[3.7, 40.7], [45.7, 81.5]], 3);
    row(3, inner(2), G.deskT[2], 2);
    row(4, inner(3), G.deskT[3], 2);
    row(5, G.screen[0], G.backT, 3);
  }
  return bk.join('') + fr.join('') + dk.join('');
}

function floor() {
  const o = [], R = [275.4, 282.4];
  // carpet, open at the sides: the side walls are not surveyed
  const edge = 'M-300 -388H300V0A300 300 0 0 1 -300 0Z';
  o.push(`<path class="carpet" d="${edge}"/><clipPath id="hr-edge"><path d="${edge}"/></clipPath>`);
  // cloudy pile: the same blotches every time
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let a = '', b = '';
  for (let i = 0; i < 230; i++) {
    const x = -285 + rnd() * 570, y = -372 + rnd() * 645; if (y > 0 && Math.hypot(x, y) > 280) continue;
    const e = `<ellipse cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" rx="${(6 + rnd() * 22).toFixed(0)}" ry="${(3 + rnd() * 9).toFixed(0)}" transform="rotate(${(rnd() * 50 - 25).toFixed(0)} ${x.toFixed(0)} ${y.toFixed(0)})"/>`;
    if (i % 2) a += e; else b += e;
  }
  o.push(`<filter id="hr-soft" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="5"/></filter><g clip-path="url(#hr-edge)"><g filter="url(#hr-soft)"><g class="pile1">${a}</g><g class="pile2">${b}</g></g></g>`);
  // the timber edge of the top step: right round the curve, tapering up each side
  o.push(path('step', `M-277.6 -300L-276 -300L-275.4 0A275.4 275.4 0 0 0 275.4 0L276 -300L277.6 -300L282.4 0A282.4 282.4 0 0 1 -282.4 0Z`));
  // step nosings across the aisles, at the front edge of each desk row
  let n = '';
  G.deskR.forEach((r) => {
    const half = Math.acos(24 / (r - 9)) * 180 / Math.PI;
    n += `M${pt([24, Math.sin(half * Math.PI / 180) * (r - 9)])}A${r - 9} ${r - 9} 0 0 1 ${pt([-24, Math.sin(half * Math.PI / 180) * (r - 9)])}`;
  });
  for (const side of [-1, 1]) {
    const A = arc(side), sw = side > 0 ? 1 : 0;
    const across = (r, t0, t1) => { n += `M${pt(A.p(r, t0))}A${r} ${r} 0 0 ${sw} ${pt(A.p(r, t1))}`; };
    [[0, 39, 45], [1, 40, 46], [2, 19.5, 25], [2, 40.5, 47], [2, 62, 67], [3, 19.5, 24.2], [3, 40.8, 47], [3, 63.2, 68]].forEach(([k, t0, t1]) => across(G.deskR[k] - 9, t0, t1));
    G.straightX.forEach((x) => {
      const X = side * (x - 9);
      [[-208, -191], [-148, -131], [-86, -71]].forEach(([y0, y1]) => { n += `M${X} ${y0}V${y1}`; });
      n += `M${X} -27V9`; n += `M${X} -289V-250`;
    });
  }
  o.push(`<path class="nosing" d="${n}"/>`);
  // brass fittings of the Bar of the House, on the back screens either side of the centre aisle
  for (const s of [-1, 1]) o.push(rect('brass', s * 22 - 2.6, 266, 5.2, 3.4, 1));
  // timber floor under the Speaker's end
  o.push(rect('floorboard', -37.2, -331, 74.4, 91));
  return o.join('');
}

function wall() {
  const o = [rect('wall', -300, -396, 600, 8)];
  for (let x = -276; x <= 276; x += 24) o.push(rect('walljoint', x - .3, -396, .6, 8));
  for (const s of [-1, 1]) o.push(rect('door', s > 0 ? 32 : -53.5, -396.6, 21.5, 9.2));
  return o.join('');
}

function speaker() {
  return '<g id="hr-speaker">' +
    path('shade', 'M-28.5 -350V-318C-28.5 -298 -15 -283 0 -283S30 -298 30 -318V-350Z') +
    path('stepwood', 'M-28.5 -352V-319C-28.5 -299 -15 -285 0 -285S28.5 -299 28.5 -319V-352Z') +
    path('grain', 'M-24.6 -340H-20.4M-24.6 -333H-20.4M24.6 -340H20.4M24.6 -333H20.4') +
    path('wood2', 'M-21 -346V-317C-21 -304 -11 -296.5 0 -296.5S21 -304 21 -317V-346H17.6V-318C17.6 -307.5 9.5 -300 0 -300S-17.6 -307.5 -17.6 -318V-346Z') +
    path('pit', 'M-17.6 -346V-318C-17.6 -307.5 -9.5 -300 0 -300S17.6 -307.5 17.6 -318V-346Z') +
    path('inlay', 'M-17.6 -319C-17.6 -307.5 -9.5 -300 0 -300S17.6 -307.5 17.6 -319H12.4C12.4 -311 6.8 -306.6 0 -306.6S-12.4 -311 -12.4 -319Z') +
    rect('screenpc', -12.6, -309, 8, 1.8, .6, ' transform="rotate(18 -8.6 -308)"') + rect('screenpc', 4.6, -309, 8, 1.8, .6, ' transform="rotate(-18 8.6 -308)"') +
    chair(0, -329, 0, { w: 19, d: 19 }) +
    rect('panel', -25.5, -349.6, 51, 5.4, 1) +
    path('wattle', 'M-13 -345.4Q-6.5 -347.8 0 -345.4Q6.5 -347.8 13 -345.4') + '</g>';
}

function table() {
  const { headX: hx, headY: [h0, h1], bodyX: bx, bodyY: [b0, b1] } = G.table, o = [];
  const outline = (e) => `M${-hx - e} ${h0 - e}H${hx + e}V${h1 + e}H${bx + e}V${b1 + e}H${-bx - e}V${h1 + e}H${-hx - e}Z`;
  // the seats round it go under its edge
  const seat = (x, y, d, kind, side) => { places.push({ kind, side, i: 0, r: Math.abs(x), t: y, xy: [x, y], angle: side < 0 ? 180 : 0 }); return chair(x, y, d); };
  o.push(seat(-17, -266, 0, 'clerk', -1), seat(17, -266, 0, 'clerk', 1));
  for (const y of [-191, -164]) o.push(seat(-41, y, -90, 'table', -1), seat(41, y, 90, 'table', 1));
  o.push(path('shade', outline(1.6)), path('timber', outline(0)), path('moulding', outline(-1.5)));
  // leather: three panels at the head, two by three down the body
  const w = (2 * (hx - 5) - 5) / 3;
  for (let i = 0; i < 3; i++) o.push(rect('inlay', -hx + 5 + i * (w + 2.5), h0 + 5, w, h1 - h0 - 10));
  const top = h1 + 1, ph = (b1 - 4.5 - top - 3) / 3;
  for (let r = 0; r < 3; r++) for (const s of [-1, 1]) o.push(rect('inlay', s < 0 ? -bx + 4.5 : 1.7, top + r * (ph + 1.5), bx - 6.2, ph));
  // the two open files of volumes, with a bookrest at the end of each
  for (const s of [-1, 1]) {
    const x = s * 9.2; let d = '';
    o.push(rect('shade', x - 6.2, -198, 14, 51), rect('book', x - 6.4, -199, 12.8, 50));
    for (let y = -195.5; y < -150; y += 3.1) d += `M${x - 6.4} ${y.toFixed(1)}H${x + 6.4}`;
    o.push(path('bookedge', d), rect('bookspine', x - 2.2, -199, 4.4, 50));
    o.push(rect('gilt', x - 6.8, -147.5, 13.6, 9.5, 1), rect('giltedge', x - 6.8, -140.4, 13.6, 2.4, 1));
  }
  // dispatch boxes at the head's near corners: from above, a dark lid with a gilt border and its handle
  for (const s of [-1, 1]) {
    const x = s * 29, c = [[-7.2, -220.8], [7.2, -220.8], [-7.2, -213], [7.2, -213]];
    o.push(rect('shade', x - 7.6, -221, 17.4, 11.2, .8), rect('dbox', x - 8.7, -222.3, 17.4, 10.8, .8), rect('dboxlid', x - 6.6, -220.2, 13.2, 6.6, .4));
    for (const [dx, y] of c) o.push(`<circle class="dboss" cx="${x + dx}" cy="${y}" r=".7"/>`);
    o.push(path('dhandle', `M${x - 3.2} -216.9H${x + 3.2}`));
  }
  // the three sand-glasses on their stand
  o.push(rect('gilt', -11, -228.4, 22, 9, .8), rect('timber', -8.6, -226.6, 17.2, 5.2, .6));
  for (const x of [-5.4, 0, 5.4]) o.push(`<circle class="glass" cx="${x}" cy="-224" r="1.9"/><circle class="sand" cx="${x}" cy="-224" r=".8"/>`);
  // the mace on its two rests, head to the government side
  for (const x of [-11, 11]) o.push(rect('rest', x - 1, -116, 2, 5.4, .6));
  o.push(mace(0, -113.3, 46));
  return `<g id="hr-table">${o.join('')}</g>`;
}

function hansard() {
  const o = [];
  for (const x of [-13, 13]) { places.push({ kind: 'hansard', side: Math.sign(x), i: 0, r: 13, t: -25, xy: [x, -25], angle: 90 }); o.push(chair(x, -26.5, 180, { w: 18, d: 16 })); }
  o.push(rect('shade', -26, -59, 54, 25.6), rect('timber', -26, -60.5, 52, 25.3, .8), rect('moulding', -24.8, -59.3, 49.6, 3.6), rect('inlay', -23.4, -53.8, 46.8, 15.4));
  o.push(rect('screenpc', -8.5, -53, 17, 2.4, .6), rect('keys', -6.5, -47, 13, 4.4, .6));
  return `<g id="hr-hansard">${o.join('')}</g>`;
}

const parts = { floor: floor(), wall: wall(), table: table(), hansard: hansard(), furniture: furniture(), speaker: speaker() };
places.push({ kind: 'speaker', side: -1, i: 0, r: 0, t: -327, xy: [0, -327], angle: -90 });

// ---- who sits where: each member of the official plan to the nearest drawn place ----------
// The plan's own position of each place, so the match is made on the plan and not on the redrawing.
const AX = 296.8, CY = 550;
export function onPlan(p) {
  const S = p.side;
  if (p.kind === 'front') return [AX + S * 92.3, 164 + (p.i + .5) * 344.5 / FRONT(S)];
  if (p.kind === 'block') { const x = [135.7, 178.6, 220.9, 263][p.col], y = [240, 308.3, 376.5, 454.5][p.tier]; return [AX + S * x, y + (p.i + .5) * 27]; }
  if (p.kind === 'curve' || p.kind === 'serjeant') { const r = [0, 92, 132, 174, 216, 260][p.row]; const t = p.t * Math.PI / 180; return [AX + S * r * Math.cos(t), CY + r * Math.sin(t)]; }
  if (p.kind === 'table') return [AX + S * 48, p.t < -180 ? 353 : 394];
  if (p.kind === 'speaker') return [AX, 147];
  return null;
}
export const plan = JSON.parse(readFileSync(join(root, 'map/data/house-seating-plan-2026-08-13.json'), 'utf8'));
export function seatMembers() {
  const ms = plan.rows.flatMap((r) => r.seats.map((s) => ({ ...s, row: r.row })));
  const open = places.filter((p) => ['front', 'block', 'curve', 'table', 'speaker'].includes(p.kind)).map((p) => ({ p, at: onPlan(p) }));
  // The plan's coordinates are where each printed name begins, a little up and left of its seat.
  let off = [-8, -6], to;
  for (let k = 0; k < 6; k++) {
    to = assign(ms.map((m) => open.map((o) => (m.x - off[0] - o.at[0]) ** 2 + (m.y - off[1] - o.at[1]) ** 2)));
    const med = (g) => ms.map(g).sort((a, b) => a - b)[75];
    off = [med((m, i) => m.x - open[to[i]].at[0]), med((m, i) => m.y - open[to[i]].at[1])];
  }
  return ms.map((m, i) => ({ ...m, place: open[to[i]].p, miss: Math.hypot(m.x - off[0] - open[to[i]].at[0], m.y - off[1] - open[to[i]].at[1]) }));
}
// Least-cost matching of n rows to m >= n columns (the Hungarian method).
export function assign(c) {
  const n = c.length, m = c[0].length, u = Array(n + 1).fill(0), v = Array(m + 1).fill(0), p = Array(m + 1).fill(0), way = Array(m + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    p[0] = i; let j0 = 0; const min = Array(m + 1).fill(Infinity), used = Array(m + 1).fill(false);
    do {
      used[j0] = true; const i0 = p[j0]; let d = Infinity, j1 = 0;
      for (let j = 1; j <= m; j++) if (!used[j]) {
        const cur = c[i0 - 1][j - 1] - u[i0] - v[j];
        if (cur < min[j]) { min[j] = cur; way[j] = j0; }
        if (min[j] < d) { d = min[j]; j1 = j; }
      }
      for (let j = 0; j <= m; j++) if (used[j]) { u[p[j]] += d; v[j] -= d; } else min[j] -= d;
      j0 = j1;
    } while (p[j0] !== 0);
    do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
  }
  const out = []; for (let j = 1; j <= m; j++) if (p[j]) out[p[j] - 1] = j - 1; return out;
}

const FAMILY = { ALP: 'alp', LP: 'lnp', LNP: 'lnp', NP: 'lnp', GRN: 'grn', ON: 'on', IND: 'ind', CSA: 'csa', XEN: 'xen', KAP: 'kap' };
export const members = () => seatMembers().map((m) => ({
  x: +m.place.xy[0].toFixed(1), y: +m.place.xy[1].toFixed(1), a: +m.place.angle.toFixed(1), party: m.party, fam: FAMILY[m.party], name: m.member, div: m.division,
}));
export const people = () => members().map((m) => person(m.x, m.y, m.a, m.fam)).join('');

// The official plan's own outline, as measured on it, in the same units: its curve is the room's curve.
export function planOutline() {
  let d = ''; const Y = (y) => y - CY, r = (x0, x1, y0, y1) => { for (const s of [-1, 1]) d += box(straight(s), x0, x1, Y(y0), Y(y1)); };
  r(85.8, 118.3, 164, 508.5);
  for (const [y0, y1] of [[240, 293.8], [308.3, 362.2], [376.5, 430.3], [454.5, 508.5]]) for (const [a, b] of [[124.3, 160.1], [166.8, 202.3], [208.8, 244.4], [250.8, 275.3]]) r(a, b, y0, y1);
  const c = (x) => x - AX;
  d += `M${c(250.7)} ${Y(265.3)}H${c(342.5)}V${Y(323.5)}H${c(334.3)}V${Y(426.8)}H${c(259.3)}V${Y(323.5)}H${c(250.7)}Z`;
  d += `M${c(264.7)} ${Y(472)}H${c(329.3)}V${Y(502.5)}H${c(264.7)}Z`;
  d += `M${c(262.7)} ${Y(120)}V${Y(186)}A34 34 0 0 0 ${c(330.9)} ${Y(186)}V${Y(120)}Z`;
  for (const s of [-1, 1]) for (const R of [85.8, 118.3, 160, 202.2, 244.4, 275.5]) {
    const A = arc(s), t0 = Math.asin(9 / R) * 180 / Math.PI, t1 = Math.acos(16.3 / R) * 180 / Math.PI;
    d += `M${pt(A.p(R, t0))}A${R} ${R} 0 0 ${s > 0 ? 1 : 0} ${pt(A.p(R, t1))}`;
  }
  return d.replace(/-?\d+\.\d{3,}/g, (n) => (+n).toFixed(1));
}

export const group = parts;
export const svg = (people = '') =>
  `<g class="hr">${parts.wall}${parts.floor}${parts.hansard}${parts.furniture}${parts.speaker}${parts.table}${people}</g>`;

// node house.mjs <file.svg> writes the empty room on its own.
if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv[2]) {
  const css = readFileSync(join(here, 'house.css'), 'utf8');
  writeFileSync(process.argv[2], `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-300 -398 600 700"><style>${css}</style>${svg()}</svg>\n`);
}
