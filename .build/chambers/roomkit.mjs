// The parts shared by the fourteen rooms under rooms/: frames, seats, desks, tables, floors.
// A room is laid out in the House's units (about 2.75 cm each, an estimate from the width of a seat).
// Its presiding officer is at the top, y runs down the page, x = 0 is the centre line,
// and side is -1 for the government (left as drawn) and +1 for the opposition.
import { arc, straight, box, line, path, rect, pt, mace } from './kit.mjs';
export { arc, straight, box, line, path, rect, pt, mace };
const f = (n) => (Math.round(n * 10) / 10).toString();
const rad = Math.PI / 180;

// The same frames, about a centre that is not the origin; and a straight frame turned to any angle:
// r runs outward along deg, t runs a quarter turn clockwise from it.
export const about = (F, cx, cy) => ({ ...F, p: (r, t) => { const [x, y] = F.p(r, t); return [x + cx, y + cy]; } });
export const along = (cx, cy, deg) => {
  const c = Math.cos(deg * rad), s = Math.sin(deg * rad);
  return { side: 1, curved: false, p: (r, t) => [cx + r * c - t * s, cy + r * s + t * c], dt: (l) => l, angle: () => deg };
};
export const circle = (cls, x, y, r, extra = '') => `<circle class="${cls}" cx="${f(x)}" cy="${f(y)}" r="${f(r)}"${extra}/>`;

// ---- seats -------------------------------------------------------------------------------
// Drawn once each, 20 by 20, facing down the page; placed with <use>, so a room's own colours reach them.
const back = (w, y0, dip, th) => `M${-w} ${y0}Q0 ${y0 - dip} ${w} ${y0}L${w - 1} ${y0 + th}Q0 ${y0 + th - dip * .8} ${-w + 1} ${y0 + th}Z`;
export const symbols = `<defs>
<g id="s-swivel" class="sy">${rect('shade', -9.4, -8.6, 20, 19.4, 4)}${rect('metal', -10, -5, 20, 11, 2.4)}${rect('hide', -7.4, -7.6, 14.8, 16.8, 3.2)}<path class="hide2" d="${back(8.6, -6.4, 5, 4)}"/></g>
<g id="s-high" class="sy">${rect('shade', -9.2, -9, 20, 20, 4)}${rect('hidearm', -10, -5.4, 3.2, 13, 1.5)}${rect('hidearm', 6.8, -5.4, 3.2, 13, 1.5)}${rect('hide', -7, -7, 14, 16.6, 2.6)}<path class="hide2" d="${back(8.8, -7.8, 3, 5.4)}"/><path class="crease" d="M-5.6 3.4Q0 4.6 5.6 3.4"/></g>
<g id="s-arm" class="sy">${rect('shade', -9.4, -9, 20.4, 20, 2)}${rect('hidearm', -10, -9.6, 20, 18.6, 2)}${rect('hide', -6.6, -4.6, 13.2, 14.4, 1.4)}${rect('hide2', -9.4, -9.6, 18.8, 5.4, 1.8)}<path class="crease" d="M0 -9.2V-4.6"/></g>
<g id="s-button" class="sy">${rect('shade', -9.2, -9, 20, 20, 3)}${rect('timber', -10, -6, 2.4, 13.4, 1)}${rect('timber', 7.6, -6, 2.4, 13.4, 1)}${rect('hide', -7.6, -7, 15.2, 16.4, 2.4)}<path class="hide2" d="${back(9, -7.6, 3.4, 5.6)}"/><path class="dots" d="M-6.6 -6.7Q0 -9 6.6 -6.7M-5.4 -4.6Q0 -6.6 5.4 -4.6"/></g>
<g id="s-side" class="sy">${rect('shade', -7, -7, 15, 15.4, 2)}${rect('timber', -8, -8, 16, 15.6, 2)}${rect('hide', -6.4, -4.6, 12.8, 11.6, 1.6)}${rect('hide2', -7, -8, 14, 3.4, 1.2)}</g>
<g id="s-throne" class="sy">${rect('shade', -13, -11, 28, 25, 2)}${rect('timber', -14, -13, 28, 6, 1.6)}${rect('timber', -14, -9, 4.6, 19, 1.6)}${rect('timber', 9.4, -9, 4.6, 19, 1.6)}${rect('hide', -9.4, -8, 18.8, 18.6, 1.8)}${rect('hide2', -9.4, -9, 18.8, 4.6, 1.4)}<path class="gild" d="M-12 -11.6H12M0 -13.6V-9.8"/></g>
</defs>`;
export const chair = (type, x, y, deg, w = 20, d = w, cls = '') =>
  `<use href="#s-${type}"${cls ? ` class="${cls}"` : ''} transform="translate(${f(x)} ${f(y)})${deg % 360 ? ` rotate(${f(deg)})` : ''}${w === 20 && d === 20 ? '' : ` scale(${+(w / 20).toFixed(3)} ${+(d / 20).toFixed(3)})`}"/>`;

// ---- the room ----------------------------------------------------------------------------
export function room() {
  const L = { floor: '', seats: '', desks: '', front: '', table: '', chair: '' }, places = [], labels = [];
  const R = {
    L, places, labels,
    put(layer, ...s) { L[layer] += s.join(''); return R; },
    place(kind, side, x, y, angle, extra = {}) { places.push({ kind, side, x, y, angle, ...extra }); return R; },
    // one seat facing deg (0 is down the page)
    seat(kind, type, x, y, deg, w = 20, d = w, layer = 'seats', extra = {}) {
      L[layer] += chair(type, x, y, deg, w, d); return R.place(kind, Math.sign(x) || -1, x, y, deg - 90, extra);
    },
    // seats along a frame at radius r, at each t given
    chairs(F, r, ts, { type = 'high', w = 20, d = w, kind = 'member', layer = 'seats', ...extra } = {}) {
      for (const t of ts) { const [x, y] = F.p(r, t); R.seat(kind, type, x, y, F.angle(t) + 90, w, d, layer, { side: F.side, ...extra }); } return R;
    },
    // a padded bench for n: style is button, rib or plain; divide puts an armrest between places
    couch(F, r0, r1, t0, t1, n, { style = 'plain', kind = 'member', arms = true, divide = false, consoles = false, layer = 'seats', count = true, ...extra } = {}) {
      const d = r1 - r0, at = (k) => r0 + d * k, m = at(.5), e = F.dt(1, m), o = [];
      o.push(path('shade', box(F, r0 - 1, r1 + .6, t0, t1 + e * 1.2)), path('timber', box(F, at(.05), r1, t0, t1)));
      o.push(path('hide', box(F, r0, at(.62), t0 + e, t1 - e)), path('hide2', box(F, at(.6), r1 - 1.6, t0 + e, t1 - e)));
      const len = (t1 - t0) / F.dt(1, m);
      if (style === 'button') {
        const run = (r, a, b) => F.curved ? `M${pt(F.p(r, a))}A${f(r)} ${f(r)} 0 0 ${F.side > 0 ? 1 : 0} ${pt(F.p(r, b))}` : line(F, r, a, r, b);
        o.push(path('dots', run(at(.68), t0 + e * 3, t1 - e * 3) + run(at(.84), t0 + e * 4.6, t1 - e * 3)));
      } else if (style === 'rib') {
        let s = ''; const k = Math.round(len / 3.4); for (let i = 1; i < k; i++) { const t = t0 + (t1 - t0) * i / k; s += line(F, r0 + 1, t, r1 - 2, t); }
        o.push(path('crease', s));
      }
      let s = ''; if (style !== 'rib') for (let i = 1; i < n; i++) { const t = t0 + (t1 - t0) * i / n; s += line(F, r0 + 1, t, r1 - 1.8, t); }
      if (s) o.push(path('crease', s));
      const w = F.dt(3, m), cuts = [];
      if (arms) cuts.push(t0, t1 - w);
      if (divide) for (let i = 1; i < n; i++) cuts.push(t0 + (t1 - t0) * i / n - w / 2);
      for (const a of cuts) o.push(path('hidearm', box(F, at(.1), at(.66), a, a + w)));
      if (consoles) for (let i = 1; i < n; i++) { const c = F.dt(9, m), t = t0 + (t1 - t0) * i / n; o.push(path('hidearm', box(F, at(.16), at(.66), t - c / 2, t + c / 2)), path('crease', box(F, at(.22), at(.6), t - c / 2 + e, t + c / 2 - e))); }
      L[layer] += o.join('');
      if (count) for (let i = 0; i < n; i++) { const t = t0 + (t1 - t0) * (i + .5) / n, [x, y] = F.p(at(.42), t); R.place(kind, F.side, x, y, F.angle(t), extra); }
      return R;
    },
    // a desk for n, its upright front board at r0 (the inner edge)
    desk(F, r0, r1, t0, t1, n = 1, { board = 3, mic = true, trim = false, layer = 'desks', inlay = true, split = 0 } = {}) {
      const rm = (r0 + r1) / 2, e = F.dt(1.4, rm), g = F.dt(.9, rm), o = []; let m = '';
      o.push(path('shade', box(F, r0, r1 + 1.2, t0, t1 + e)), path('timber', box(F, r0, r1, t0, t1)));
      if (trim) o.push(path('trim', box(F, r0 + board, r1, t0, t1)));
      if (board) o.push(path('wood2', box(F, r0, r0 + board * .72, t0, t1)));
      for (let i = 0; i < n; i++) {
        const a = t0 + (t1 - t0) * i / n + (i ? g : e), b = t0 + (t1 - t0) * (i + 1) / n - (i < n - 1 ? g : e);
        if (inlay) o.push(path('inlay', box(F, r0 + board + 1, r1 - 1.3, a, b)));
        if (mic) { const t = b - (b - a) * .2; m += line(F, r0 + board * .5, t, r0 + board + 3.6, t - F.dt(1.8, rm)); }
      }
      if (m) o.push(path('mic', m));
      L[layer] += o.join(''); return R;
    },
    // plain board or screen
    board(F, r0, r1, t0, t1, cls = 'timber', layer = 'seats') { L[layer] += path('shade', box(F, r0, r1 + 1, t0, t1)) + path(cls, box(F, r0, r1, t0, t1)); return R; },
    label(text, x, y, lx, ly, anchor = 'middle') { labels.push({ text, x, y, lx, ly, anchor }); return R; },
  };
  return R;
}

// A table from any outline: a shadow, the timber, a moulding, then leather panels.
export function table(points, panels, { cls = 'tabletop' } = {}) {
  const d = 'M' + points.map(pt).join('L') + 'Z';
  return `<path class="shade" d="${d}" transform="translate(1.2 1.8)"/>${path('timber', d)}${path('moulding', d)}` +
    panels.map(([x, y, w, h]) => rect(cls, x, y, w, h, .8)).join('');
}
export const both = (half) => [...half, ...half.map(([x, y]) => [-x, y]).reverse()];
// A row of books or files on a table, spines along y
export function books(x, y, w, h, n) {
  let d = ''; for (let i = 1; i < n; i++) d += `M${f(x)} ${f(y + h * i / n)}h${f(w)}`;
  return rect('shade', x + .8, y + 1, w, h) + rect('book', x, y, w, h, .5) + path('bookedge', d) + rect('bookspine', x + w / 2 - 1, y, 2, h);
}
export const box2 = (x, y, w = 14, h = 9) => rect('shade', x - w / 2 + .8, y - h / 2 + 1, w, h, .8) + rect('dbox', x - w / 2, y - h / 2, w, h, .8) + rect('dboxlid', x - w / 2 + 1.8, y - h / 2 + 1.8, w - 3.6, h - 3.6, .4);
export const glass = (x, y) => circle('glass', x, y, 2) + circle('sand', x, y, .9);
// The Black Rod: ebony, gold at both ends and the middle
export const blackRod = (x, y, len, deg = 0) => `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(deg)})"><path class="rodshade" d="M${-len / 2} 1.4H${len / 2}"/><path class="rod" d="M${-len / 2} 0H${len / 2}"/><path class="rodgold" d="M${-len / 2 - 2} 0h7M${len / 2 - 4} 0h5M-2 0h4"/><circle class="macehead" cx="${-len / 2 - 3}" r="2.2"/></g>`;
// A maker of repeatable scatter, for carpets
export const scatter = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// ---- colour ------------------------------------------------------------------------------
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mixed = (a, b, k) => '#' + hex(a).map((v, i) => Math.round(v * (1 - k) + hex(b)[i] * k).toString(16).padStart(2, '0')).join('');
// Each room gives its daylight colours; the night ones are the same, turned down.
export const night = (h) => mixed(h, '#0a0c0c', .3);
export const vars = (c, mode = 'both') => Object.entries(c).map(([k, v]) => `--${k}:${mode === 'both' ? `light-dark(${v},${night(v)})` : mode === 'dark' ? night(v) : v}`).join(';');

export function render(r, { mode = 'light', labels = false } = {}) {
  const L = r.L, lab = labels ? `<g class="lab">${r.labels.map((l) => `<path d="M${f(l.x)} ${f(l.y)}L${f(l.lx)} ${f(l.ly)}"/><circle cx="${f(l.x)}" cy="${f(l.y)}" r="2.4"/><text x="${f(l.lx)}" y="${f(l.ly)}" text-anchor="${l.anchor}" dy="${l.ly < l.y ? -3 : 11}">${l.text}</text>`).join('')}</g>` : '';
  return `<g class="rm" style="${vars(r.colours, mode)}">${L.floor}${L.seats}${L.desks}${L.front}${L.table}${L.chair}${lab}</g>`;
}

// A carpet with a repeating motif: the floor's outline, the tile's size, what is on it.
export const carpet = (id, d, w, h, motif, scale = 1, soft = 1) => path('carpet', d) +
  `<pattern id="cp-${id}" width="${w}" height="${h}" patternUnits="userSpaceOnUse"${scale === 1 ? '' : ` patternTransform="scale(${scale})"`}>${motif}</pattern><path d="${d}" style="fill:url(#cp-${id})${soft === 1 ? '' : `;opacity:${soft}`}"/>`;
// Pigeon-holes: a dark open rack running down a table
export function rack(x, y, w, h, n) {
  let d = ''; for (let i = 1; i < n; i++) d += `M${f(x + 1)} ${f(y + h * i / n)}h${f(w - 2)}`;
  return rect('shade', x + 1, y + 1.4, w, h) + rect('timber', x, y, w, h, .6) + rect('rackin', x + 1.4, y + 1.4, w - 2.8, h - 2.8) + path('rackbar', d);
}
export const lectern = (x, y, w, h) => rect('shade', x - w / 2 + 1, y - h / 2 + 1.4, w, h, .8) + rect('wood2', x - w / 2, y - h / 2, w, h, .8) + path('moulding', `M${f(x - w / 2 + 1.4)} ${f(y - h / 2 + 1.4)}h${f(w - 2.8)}v${f(h - 2.8)}h${f(-w + 2.8)}Z`);
export const jug = (x, y) => circle('shade', x + .8, y + 1, 4.4) + circle('silver', x, y, 4.4) + circle('glass', x, y, 1.8);
export const rope = (...p) => path('rope', 'M' + p.map(pt).join('L')) + p.map(([x, y]) => circle('brass', x, y, 1.9)).join('');

// A line through points, smoothed: for rails and rows that are neither straight nor circular.
export const smooth = (ps) => ps.slice(1).reduce((d, p, i) => {
  const a = ps[i - 1] || ps[i], b = ps[i], c = ps[i + 2] || p, k = 1 / 6;
  return d + `C${pt([b[0] + (p[0] - a[0]) * k, b[1] + (p[1] - a[1]) * k])} ${pt([p[0] - (c[0] - b[0]) * k, p[1] - (c[1] - b[1]) * k])} ${pt(p)}`;
}, `M${pt(ps[0])}`);
// A timber ledge of width w along such a line, with a paler front board on the given side
export const ledge = (ps, w, extra = '') => { const d = smooth(ps); return `<path class="ledgeshade" d="${d}" style="stroke-width:${w}" transform="translate(1 1.6)"/><path class="ledge" d="${d}" style="stroke-width:${w}"${extra}/><path class="ledgein" d="${d}" style="stroke-width:${f(w * .42)}"/>`; };
// Seats at the points of a run, each turned square to it, their backs away from (cx, cy)
export function run(R, type, ps, [cx, cy], w, d, extra = {}, layer = 'seats') {
  ps.forEach((p, i) => {
    const a = ps[Math.max(0, i - 1)], b = ps[Math.min(ps.length - 1, i + 1)];
    let n = ps.length < 2 ? 0 : Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI + 90; const o = [Math.cos(n * Math.PI / 180), Math.sin(n * Math.PI / 180)];
    if (o[0] * (p[0] - cx) + o[1] * (p[1] - cy) < 0) n += 180;
    R.seat('member', type, p[0], p[1], ((n + 90) % 360 + 360) % 360, w, d, layer, { side: Math.sign(p[0]), ...extra });
  });
}
// A black swan on the carpet, its beak toward (0, -10)
export const swan = (x, y, deg, k = 1) => `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(deg)}) scale(${k})"><path class="swan" d="M-1 11Q-9 9 -8 1Q-7 -4 -1 -3Q6 -3 7 4Q8 9 11 11Q5 13 -1 11Z"/><path class="swanneck" d="M-5 1Q-9 -6 -3 -7Q2 -8 0 -12"/><path class="beak" d="M-1 -12.4l1.2 -4l1.4 3.6z"/><path class="feather" d="M-3 3q4 -2 7 3M-2 6q4 -1 7 3"/></g>`;
