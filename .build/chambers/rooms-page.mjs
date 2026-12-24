// The private page of all fifteen chambers, a screen to each: node rooms-page.mjs <folder>. Not part of the live site.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { render, symbols, room, night } from './roomkit.mjs';
import { group as g } from './house.mjs';
const here = dirname(fileURLToPath(import.meta.url)), out = process.argv[2];
if (!out) { console.error('Say which folder to write to: node rooms-page.mjs <folder>'); process.exit(1); }
const ORDER = [['senate', 'The Senate', 'Senate', 'senators'], ['nsw-la', 'NSW Legislative Assembly', 'NSW Assembly'], ['nsw-lc', 'NSW Legislative Council', 'NSW Council'], ['vic-la', 'Victorian Legislative Assembly', 'Vic Assembly'], ['vic-lc', 'Victorian Legislative Council', 'Vic Council'],
  ['qld', 'Queensland Legislative Assembly', 'Queensland'], ['sa-ha', 'SA House of Assembly', 'SA Assembly'], ['sa-lc', 'SA Legislative Council', 'SA Council'], ['wa-la', 'WA Legislative Assembly', 'WA Assembly'], ['wa-lc', 'WA Legislative Council', 'WA Council'],
  ['tas-ha', 'Tasmanian House of Assembly', 'Tas Assembly'], ['tas-lc', 'Tasmanian Legislative Council', 'Tas Council'], ['nt', 'NT Legislative Assembly', 'NT'], ['act', 'ACT Legislative Assembly', 'ACT']];
const SURE = { measured: 'Traced from an official plan', mixed: 'Seats from a plan or diagram, distances partly from photos', weaker: 'Distances judged by eye' };
const css = readFileSync(join(here, 'rooms.css'), 'utf8');
const [, houseVars, houseCss] = readFileSync(join(here, 'house.css'), 'utf8').match(/^\.hr\{([^}]*)\}\n([\s\S]*)$/);
const hv = houseVars.split(';').filter(Boolean).map((v) => { const [k, c] = v.split(/:(.*)/); return `${k}:${c[0] === '#' ? `light-dark(${c},${night(c)})` : c}`; }).join(';');
const labs = (r) => render({ ...r, L: { floor: '', seats: '', desks: '', front: '', table: '', chair: '' }, colours: {} }, { labels: true }).replace(' style=""', '');

const h = room(); // only its labels: the House is drawn by house.mjs
h.label('Speaker', 0, -350, 84, -366, 'start').label('Clerks', 14, -266, 78, -282, 'start').label('Dispatch boxes', 30, -217, 74, -232, 'start').label('Mace', -14, -113, -56, -62, 'end').label('Hansard', 0, -47, 40, 8, 'start');
const all = [{ id: 'house', name: 'House of Representatives', short: 'House', seats: 150, who: 'members', view: [-300, -398, 600, 700], sure: 'Measured from two photos and checked against the official plan',
  note: 'Grey-green carpet, red-brown timber and long ribbed front benches. Every one of the 150 members has a seat of their own on it.', body: `<g class="hr" style="${hv}">${g.wall}${g.floor}${g.hansard}${g.furniture}${g.speaker}${g.table}</g>`, lab: labs(h) }];
for (const [id, name, short, who] of ORDER) {
  const r = (await import(`./rooms/${id}.mjs`)).default;
  all.push({ id, name, short, who: who || 'members', seats: r.seats, view: r.view, sure: SURE[r.sure], note: r.note, body: render(r, { mode: 'both' }), lab: labs(r) });
}
const esc = (s) => s.replace(/&/g, '&amp;');
const tile = (r) => { const [x, y, w, d] = r.view, W = 604, H = 724; return `<a href="#${r.id}"><svg viewBox="${x + w / 2 - W / 2} ${y + d - H} ${W} ${H}" aria-hidden="true"><use href="#d-${r.id}"/></svg><span>${r.short}</span></a>`; };
const panel = (r) => `<section id="${r.id}" class="room" aria-labelledby="t-${r.id}"><h2 id="t-${r.id}">${r.name}</h2>
<svg class="pic" viewBox="${r.view.join(' ')}" role="img" aria-label="${r.name} from above, the ${/Senate|Council/.test(r.name) ? 'President' : 'Speaker'} at the top and the government on the left"><g id="d-${r.id}">${r.body}</g>${r.lab}</svg>
<div class="say"><p><b>${r.seats} ${r.who}.</b> ${esc(r.note)}</p><p class="sub">${r.sure}.</p></div>
<div class="act"><button class="lb" type="button" aria-pressed="true">Labels</button><a href="#all">All fifteen</a></div></section>`;

const html = `<!DOCTYPE html>
<html lang="en-AU"><head><meta charset="utf-8"><title>Every chamber from above</title>
<meta name="claude:search" content="Top-down drawings of all fifteen Australian parliament chambers, federal, state and territory, upper and lower houses: seats, desks, the table, mace or Black Rod, clerks, and the Speaker's or President's chair, in each room's own colours. One screen per chamber, with how sure each drawing is.">
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&display=swap">
<style>
:root{color-scheme:light dark;--bg:light-dark(#faf6f0,#1a1612);--ink:light-dark(#241f1a,#f3ede4);--ink2:light-dark(#645c53,#b3a99c);--rule:light-dark(#ddd4c7,#3c352d)}
:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}
*{box-sizing:border-box;min-width:0}
html,body{height:100%;margin:0}
body{background:var(--bg);color:var(--ink);font:16px/1.42 "IBM Plex Sans",system-ui,sans-serif}
main{height:100%;overflow-y:auto;overflow-x:hidden;scroll-snap-type:y mandatory}main:focus{outline:none}
section{height:100%;scroll-snap-align:start;scroll-snap-stop:always;display:flex;flex-direction:column;gap:9px;padding:16px max(16px,calc(50% - 560px)) 12px}
h1,h2{margin:0;font-weight:600;font-size:clamp(23px,3.4vw,40px);line-height:1.1;letter-spacing:-.01em;text-wrap:balance}
p{margin:0;max-width:62ch;text-wrap:pretty}b{font-weight:600}.sub{color:var(--ink2)}
.pic{flex:1;min-height:0;width:100%;display:block}
.say{font-size:15px;display:grid;gap:3px}
.act{display:flex;justify-content:space-between;align-items:center;gap:12px}
.act button,.act a{min-height:44px;display:inline-flex;align-items:center;font:500 15px/1 "IBM Plex Sans",system-ui,sans-serif;color:var(--ink)}
.act button{padding:0 18px;border:1px solid var(--ink);border-radius:999px;background:none;cursor:pointer}
.act button[aria-pressed=true]{background:var(--ink);color:var(--bg)}
.act a{text-underline-offset:4px}
:focus-visible{outline:3px solid light-dark(#0b2bff,#ffe14a);outline-offset:3px}
main.plain .lab{display:none}
.grid{flex:1;min-height:0;display:grid;grid-template:repeat(5,minmax(0,1fr))/repeat(3,minmax(0,1fr));gap:4px 10px}
.grid a{display:flex;flex-direction:column;align-items:center;gap:2px;color:var(--ink);text-decoration:none;font-size:13px;font-weight:500;line-height:1.2;text-align:center}
.grid svg{flex:1;min-height:0;width:100%}.grid a:hover span{text-decoration:underline}
.sure{flex:1;display:flex;flex-direction:column;justify-content:space-evenly;gap:8px}
.sure h3{margin:0 0 2px;font-size:18px;font-weight:600}.sure p{font-size:15px}.sure div{border-top:1px solid var(--rule);padding-top:8px}
@media(min-width:760px){section{padding-top:32px;padding-bottom:26px;gap:14px}
.room{display:grid;grid-template:auto minmax(0,1fr) auto/minmax(0,1.55fr) minmax(0,1fr);column-gap:44px;align-content:stretch}
.room .pic{grid-area:1/1/4/2;height:100%}.room h2{grid-area:1/2;align-self:start}.room .say{grid-area:2/2;font-size:17px;align-content:start;gap:12px;padding-top:6px}.room .act{grid-area:3/2}
.grid{grid-template:repeat(3,minmax(0,1fr))/repeat(5,minmax(0,1fr));gap:12px 18px}.grid a{font-size:15px}}
@media(max-height:620px){.say{font-size:14px}.sure p{font-size:14px}section{gap:6px;padding-top:10px;padding-bottom:6px}}
${houseCss}
${css}</style></head><body>
<svg width="0" height="0" style="position:absolute" aria-hidden="true"><g class="sy">${symbols}</g></svg>
<main tabindex="-1">
<section id="all" aria-labelledby="a"><h1 id="a">Every chamber from above</h1><p class="sub">All fifteen at roughly one scale, set by the width of a seat. Tap one, or scroll.</p><nav class="grid" aria-label="Chambers">${all.map(tile).join('')}</nav></section>
${all.map(panel).join('\n')}
<section aria-labelledby="z"><h2 id="z">How sure I am of each one</h2><div class="sure">
<div><h3>Strongest</h3><p>The House, the Senate, both Victorian chambers and the ACT. All but the House are traced from official plans. The House is measured from two photos and checked against its plan.</p></div>
<div><h3>Good, with gaps</h3><p>NSW, SA, WA and Tasmania. The seats follow a plan or diagram, and photos set some distances. The NSW plans show benches without places. WA’s official plans wouldn’t open here, so its rows follow diagrams on Wikipedia.</p></div>
<div><h3>Weakest</h3><p>Queensland, because its Parliament’s site is down until January. The NT, because its official plan is a grid of portraits.</p></div>
<div><h3>Read by eye in every room</h3><p>Colours, carpet patterns, books and small things on the table, and the edges of the room.</p></div>
<div><p class="sub">Drawn from each parliament’s plans and pages, Wikipedia, Wikimedia Commons and visitors’ photos. No plan or photo is reproduced here.</p></div></div></section>
</main>
<script>{
const m=document.querySelector('main'),bs=[...document.querySelectorAll('.lb')];
for(const b of bs)b.onclick=()=>{const off=m.classList.toggle('plain');bs.forEach(x=>x.setAttribute('aria-pressed',!off))};
// labels stay about the same size to the eye whatever the room's size
const fit=()=>{for(const s of document.querySelectorAll('.pic')){const v=s.viewBox.baseVal,k=Math.min(s.clientWidth/v.width,s.clientHeight/v.height);if(k)s.style.setProperty('--ls',(Math.max(11.5,Math.min(15,innerWidth/70))/13/k).toFixed(3))}};
fit();addEventListener('resize',fit);
for(const a of document.querySelectorAll('a[href^="#"]'))a.onclick=e=>{e.preventDefault();document.getElementById(a.hash.slice(1)).scrollIntoView({behavior:'instant'})};
}</script></body></html>`;
mkdirSync(out, { recursive: true }); writeFileSync(join(out, 'index.html'), html); console.log((html.length / 1024).toFixed(0) + ' KB');
