// The Australian Capital Territory's one chamber, every desk, chair, step and wall at its position in the Assembly's own
// floor plan, at 0.8 of the size it was read. Colours are the plan's and those of the photographs on its site.
// Each inner curve has two chairs, as in the Assembly's seating plans of 2025 and 2026; the floor plan has one.
import { room, arc, straight, about, box, path, rect, circle, line, pt, glass, chair, mace } from '../roomkit.mjs';
const R = room(), K = .8, X = (x) => (x - 656.5) * K, Y = (y) => (y - 460) * K, E = (a, b) => [Y(a), Y(b)];
export default Object.assign(R, {
  id: 'act', title: 'Legislative Assembly', where: 'Australian Capital Territory', seats: 25, view: [-236, -362, 472, 720],
  colours: { carpet: '#64769a', carpet2: '#5a6b8d', timber: '#c3b298', wood2: '#a8957a', trim: '#c3b298', nosing: '#8b9bbb', hide: '#3c3f42', hide2: '#26292b', hidearm: '#17191a', crease: '#6b7074', inlay: '#c4725a', tabletop: '#c4725a', wall: '#d9d6cd', wall2: '#b9b4a6', door: '#7c8a97' },
  sure: 'measured', chair: 'Speaker', note: 'Straight from the Assembly’s own floor plan, gallery and all. I found no source for where its mace sits, so there isn’t one.',
});
const side = [[373, 36], [373, 102], [388, 102], [388, 117], [373, 117], [373, 191], [389, 191], [389, 206], [373, 206], [390, 255], [373, 255], [373, 270], [391, 270], [373, 324], [388, 324], [388, 380], [373, 380], [393, 442], [373, 442], [373, 456], [394, 456], [373, 525], [390, 525], [390, 542], [373, 542], [373, 592], [392, 592], [392, 608], [373, 608], [391, 667], [373, 667], [373, 679], [391, 679], [373, 735], [392, 735], [392, 751], [373, 751], [373, 895]].map(([x, y]) => [X(x), Y(y)]);
const top = [[612, 33], [612, 17], [565, 36]].map(([x, y]) => [X(x), Y(y)]), mir = (a) => a.map(([x, y]) => [-x, y]);
const outline = 'M' + [...top, ...side, ...mir([...side].reverse()), ...mir([...top].reverse())].map(pt).join('L') + 'Z';
R.put('floor', `<path class="wall" d="${outline}" style="stroke:var(--wall);stroke-width:11;stroke-linejoin:round"/>`, path('carpet', outline));
// the paler track round the sunken middle
const oval = (x, a, b, r) => `M${-x} ${Y(a)}H${x}V${Y(527)}A${r} ${r} 0 0 1 ${x - r} ${b}H${r - x}A${r} ${r} 0 0 1 ${-x} ${Y(527)}Z`;
R.put('floor', path('nosing', oval(124, 182, Y(527) + 91, 91)), path('carpet2', oval(116, 191, Y(527) + 83, 83)));
R.put('floor', ...[[99, 124], [92, 117], [85.6, 109], [79, 98]].map(([x, y], i) => `<path class="${i % 2 ? 'carpet' : 'carpet2'}" d="M${-x} ${Y(36)}V${Y(y)}H${x}V${Y(36)}Z" style="stroke:var(--nosing);stroke-width:1.2"/>`));
const o = { type: 'swivel', w: 21, d: 21 }, D = { mic: true, board: 0, trim: true };
const top2 = (F, r0, r1, a, b, e = 6) => { const g = F.dt(e, (r0 + r1) / 2); R.put('desks', path('shade', box(F, r0, r1 + 1.6, a, b + g * .3)), path('timber', box(F, r0, r1, a, b)), path('inlay', box(F, r0 + e, r1 - e, a + g, b - g))); };
const mics = (F, r, ts) => R.put('desks', path('mic', ts.map((t) => line(F, r, t, r + 5, t - F.dt(2, r))).join('')));
for (const s of [-1, 1]) {
  const S = straight(s), A = about(arc(s), s * 32.4, Y(527)), iy = [260, 308, 355, 403, 451].map(Y);
  top2(S, 62, 92.4, ...E(229, 475)); mics(S, 70, iy); R.chairs(S, 103, iy, { ...o, row: 1 });
  for (const [a, b, ...c] of [[229, 330, 256, 300], [374, 475, 402, 447]]) { top2(S, 124.4, 155, ...E(a, b)); mics(S, 132, c.map(Y)); R.chairs(S, 166, c.map(Y), { ...o, row: 2 }); }
  top2(A, 29.6, 60, 0, 90); mics(A, 38, [22, 68]); R.chairs(A, 71, [22, 68], { ...o, row: 1 });
  R.put('desks', path('shade', box(A, 92, 124, 0, 90)), path('timber', box(A, 92, 122, 0, 90)), path('inlay', box(A, 98, 116, 2.4, 87.6))); mics(A, 100, [22.5, 46, 70]); R.chairs(A, 133, [22.5, 46, 70], { ...o, row: 2 });
  R.seat('attendant', 'swivel', s * 209, Y(631), s * 72 + 0, 20, 20);
  // gallery: red seats in five rows on steps
  for (const [y, n, x] of [[745, 7, 394], [783, 8, 375], [816, 8, 375], [849, 8, 375], [882, 9, 375]]) for (let i = 0; i < n; i++) { const cx = s * -(X(x) + 10 + i * 19.8), c = Y(y); R.put('seats', rect('shade', cx - 8.6, c - 8, 18.6, 18.6, 3), rect('galred', cx - 9.4, c - 9, 18.8, 18, 3), rect('galback', cx - 9.4, c + 3, 18.8, 6.4, 2.6)); }
  R.put('floor', path('nosing', [796, 829, 862].map((y) => `M${s * 46} ${Y(y)}H${s * 226}`).join('') + `M${s * 46} ${Y(789)}V${Y(895)}`), rect('wall2', s > 0 ? 38 : -80, Y(750), 42, 3));
}
top2(straight(-1), 124.4, 155, ...E(86, 123)); R.seat('official', 'swivel', -166, Y(104.5), -90, 21, 21); R.seat('official', 'swivel', X(623), Y(801), 180, 21, 21);
// the Bar
R.put('front', path('rail', `M-36 ${Y(715)}H36`), circle('brass', -36, Y(715), 3), circle('brass', 36, Y(715), 3));
// table, clerks, Speaker
for (const s of [-1, 1]) for (const y of [260, 314, 368]) R.seat('table', 'swivel', s * 40, Y(y), s * 90, 20, 20, 'table');
R.put('table', rect('shade', -28.4, Y(229) + 2, 59.2, 137), rect('timber', -29.6, Y(229), 59.2, 137), rect('tabletop', -23.6, Y(236), 47.2, 79), rect('tabletop', -23.6, Y(342), 47.2, 41));
for (const x of [-21, 21]) R.seat('clerk', 'swivel', x, Y(141), 0, 21, 21, 'table');
R.put('table', rect('shade', -44, Y(154) + 2, 91, 30), rect('timber', -45.4, Y(154), 90.8, 30), rect('tabletop', -38, Y(162), 77, 16), rect('silver', -45.4, Y(183), 90.8, 6.4), glass(28, Y(172)));
R.seat('chair', 'high', 0, Y(74), 0, 25, 25, 'chair');
R.put('chair', rect('shade', -24.6, Y(86) + 2, 51.2, 30), rect('timber', -25.6, Y(86), 51.2, 30), rect('tabletop', -21, Y(92), 42, 21), path('glasswall', `M-12 ${Y(44)}h24v3h-24zM-24 ${Y(49)}l11 -7l1.6 2.4l-11 7zM24 ${Y(49)}l-11 -7l-1.6 2.4l11 7z`));
R.label('Speaker', 0, Y(74), 62, -322, 'start').label('Clerks', 21, Y(141), 66, -248, 'start').label('The Bar', 20, Y(715), 0, 176).label('Public gallery', 130, Y(783), 130, 214);
