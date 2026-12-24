// node draw.mjs <room> <file.svg> [light|dark] [labels]: one room on its own, for looking at.
import { readFileSync, writeFileSync } from 'node:fs';
import { render, symbols } from './roomkit.mjs';
const [, , id, out, mode = 'light', lab] = process.argv;
const r = (await import(`./rooms/${id}.mjs`)).default;
const css = readFileSync(new URL('./rooms.css', import.meta.url), 'utf8');
writeFileSync(out, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${r.view.join(' ')}"><style>${css}</style><g class="sy">${symbols}</g>${render(r, { mode, labels: lab === 'labels' })}</svg>\n`);
const k = {}; for (const p of r.places) k[p.kind] = (k[p.kind] || 0) + 1; console.log(id, k);
