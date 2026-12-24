// The private comparison page: node page.mjs <folder>. Not part of the live site.
import { copyFileSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { group as g, people, members, planOutline } from './house.mjs';
const here = dirname(fileURLToPath(import.meta.url)), out = process.argv[2];
if (!out) { console.error('Say which folder to write to: node page.mjs <folder>'); process.exit(1); }
mkdirSync(out, { recursive: true });
const [, lightVars, css] = readFileSync(join(here, 'house.css'), 'utf8').match(/^\.hr\{([^}]*)\}\n([\s\S]*)$/);
// The same room at night: every colour the drawing names, dimmed. Kept on :root so that <use> copies inherit it.
const night = { shade: 'rgb(0 0 0/.42)', carpet: '#5f635d', pile1: '#72766f', pile2: '#50544e', timber: '#6f2f0e', wood2: '#8d4318', stepc: '#9a4e20', leather: '#4f6a69', rib: '#64787a', ribback: '#5a6e6b', fabric: '#939ca0', fabricback: '#838c91', band: '#547170', inlay: '#758988', wall: '#6b7376', door: '#6e7f70', chair: '#43504a', brass: '#b88d36' };
const vars = lightVars.split(';').filter(Boolean).map((v) => { const [k, c] = v.split(/:(.*)/); return `${k}:light-dark(${c},${night[k.slice(2)]})`; }).join(';');

const labels = [
  [-329, 21, 'Speaker’s chair', 'behind a curved timber desk', -329],
  [-266, 25, 'Clerk, Deputy Clerk', 'in front of the Speaker', -272],
  [-224, 11, 'Three sand-glasses', 'to time the bells', -240],
  [-217, 38, 'Dispatch boxes', 'one at each near corner', -209],
  [-191, 49, 'Chairs at the table', 'two a side', -178],
  [-172, 15.6, 'Two files of volumes', 'down the middle', -146],
  [-113, 23, 'The mace', 'crown to the government side', -113],
  [-47, 26, 'Hansard', 'two reporters, one desk', -47],
].map(([y, x, a, b, ty]) => `<path class="lead" d="M${x} ${y}L64 ${ty - 3}H70"/><circle class="leaddot" cx="${x}" cy="${y}" r="1.5"/><text x="73" y="${ty}"><tspan class="la">${a}</tspan><tspan class="lb" x="73" dy="10.5">${b}</tspan></text>`).join('');

const rooms = [[
  ['Senate', '#a4373a', 'Red', 'Official plan in the same style as the House’s'],
  ['NSW Legislative Assembly', '#3f7a4d', 'Green', 'Official chamber map; seats aren’t marked one by one'],
  ['NSW Legislative Council', '#8f1f2b', 'Red, with burgundy benches', 'Official layout plan'],
  ['Victorian Legislative Assembly', '#3f7a4d', 'Green', 'Official seating plan, August 2026'],
  ['Victorian Legislative Council', '#a02a2e', 'Red', 'Official seating plan, October 2026'],
  ['Queensland Legislative Assembly', '#3f7a4d', 'Green', 'Official seating plan; I could read its names but not see its layout yet'],
], [
  ['SA House of Assembly', '#3f7a4d', 'Green, with a red border', 'Official chamber map, October 2026'],
  ['SA Legislative Council', '#a02a2e', 'Red', 'Official chamber map, October 2026'],
  ['WA Legislative Assembly', '#2f5f9e', 'Blue, not green', 'Official seating plan listed, not opened yet'],
  ['WA Legislative Council', '#a02a2e', 'Red', 'Official numbered chart; my copy is from an earlier parliament'],
  ['Tasmanian House of Assembly', '#2f6a45', 'Deep green', 'Official floor plan with every seat, and an overhead photo'],
  ['Tasmanian Legislative Council', '#a02a2e', 'Red', 'Official floor plan with every seat'],
  ['NT Legislative Assembly', '#c98f3c', 'Pale carpet, golden timber, green walls', 'Official seating plan, 2026'],
  ['ACT Legislative Assembly', '#b4623c', 'Terracotta and tan on its own drawing', 'Official layout drawing; colours not checked in a photo'],
]].map((l) => `<ul class="rooms">${l.map(([n, c, k, s]) => `<li><i style="background:${c}"></i><b>${n}</b><span>${k}. ${s}.</span></li>`).join('')}</ul>`);

const html = `<!DOCTYPE html>
<html lang="en-AU"><head><meta charset="utf-8"><title>House chamber redrawn</title>
<meta name="claude:search" content="A top-down drawing of the House of Representatives chamber: benches, desks, table, dispatch boxes, mace, clerks, Hansard and Speaker's chair in the room's own colours. Compares the electoral map's earlier drawing with the new one, overlays the official plan, and lists sources for every other Australian parliament chamber. One screen per panel.">
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&display=swap">
<style>
:root{color-scheme:light dark;--bg:light-dark(#faf6f0,#1a1612);--ink:light-dark(#241f1a,#f3ede4);--ink2:light-dark(#645c53,#b3a99c);--rule:light-dark(#ddd4c7,#3c352d);--plan:light-dark(#0b2bff,#ffe14a);${vars}}
:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}
*{box-sizing:border-box;min-width:0}
html,body{height:100%;margin:0}
body{background:var(--bg);color:var(--ink);font:16px/1.45 "IBM Plex Sans",system-ui,sans-serif}
main{height:100%;overflow-y:auto;overflow-x:hidden;scroll-snap-type:y mandatory}
section{height:100%;scroll-snap-align:start;scroll-snap-stop:always;display:flex;flex-direction:column;gap:10px;padding:20px max(18px,calc(50% - 540px)) 18px}
section.tall{height:auto;min-height:100%}
h1,h2{margin:0;font-weight:600;font-size:clamp(25px,4vw,42px);line-height:1.08;letter-spacing:-.01em;text-wrap:balance}
p{margin:0;max-width:62ch}.sub{color:var(--ink2);text-wrap:pretty}
.pic{flex:1;min-height:0;width:100%;display:block}
.seg{display:flex;gap:0;align-self:flex-start;border:1px solid var(--ink);border-radius:999px;overflow:hidden}
.seg button{min-height:44px;padding:0 18px;border:0;background:none;color:var(--ink);font:500 15px/1 inherit;font-family:inherit;cursor:pointer}
.seg button[aria-pressed=true]{background:var(--ink);color:var(--bg)}
.seg button:focus-visible{outline:3px solid var(--plan);outline-offset:-4px}
.say{min-height:1.45em;color:var(--ink2);font-size:15px}.say b{color:var(--ink);font-weight:600}
.duo{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px}
figure{margin:0;display:flex;flex-direction:column;gap:6px;min-height:0}figcaption{font-weight:600}
.box{flex:1;min-height:0;position:relative}.box>*{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;object-position:top}
ul{margin:0;padding:0;list-style:none}
.gap li{padding:7px 0;border-top:1px solid var(--rule);font-size:15px;line-height:1.35}.gap b{font-weight:600}
.lead{fill:none;stroke:var(--ink);stroke-width:.7}.leaddot{fill:var(--ink)}
.la{font:600 9.6px "IBM Plex Sans",sans-serif;fill:var(--ink)}.lb{font:400 8.9px "IBM Plex Sans",sans-serif;fill:var(--ink2)}
.plan{fill:none;stroke:var(--plan);stroke-width:2.2;stroke-linejoin:round}
.faint{opacity:.55}
.sure{flex:1;display:flex;flex-direction:column;justify-content:space-evenly;gap:8px}
.sure h3{margin:0 0 2px;font-size:19px;font-weight:600}.sure p{font-size:15.5px}.sure div{border-top:1px solid var(--rule);padding-top:9px}
.rooms{flex:1;display:flex;flex-direction:column;justify-content:space-between}
.rooms li{display:grid;grid-template-columns:44px minmax(0,1fr);column-gap:14px;align-content:center;padding:8px 0;border-top:1px solid var(--rule)}
.rooms i{grid-row:1/3;border-radius:6px;min-height:44px}.rooms b{font-weight:600;line-height:1.25}.rooms span{color:var(--ink2);font-size:14.5px;line-height:1.35}
.old-d{display:none}
:root[data-theme=dark] .old-d{display:block}:root[data-theme=dark] .old-l{display:none}
@media(prefers-color-scheme:dark){:root:not([data-theme=light]) .old-d{display:block}:root:not([data-theme=light]) .old-l{display:none}}
@media(max-width:759px){.duo{flex:none}.box{flex:none;aspect-ratio:600/700}.cmp .gap{flex:1;display:flex;flex-direction:column;justify-content:space-evenly}}
@media(min-width:760px){section{padding-top:34px;padding-bottom:28px;gap:14px}.cmp{display:grid;grid-template-columns:minmax(0,1.7fr) minmax(0,1fr);grid-template-rows:auto minmax(0,1fr);column-gap:36px}.cmp h2{grid-column:1/3}.cmp .gap{align-self:center}.gap li{font-size:16.5px;padding:11px 0}.rooms{display:grid;grid-template-columns:1fr 1fr;column-gap:36px;align-content:space-evenly}}
@media(max-height:620px){section{gap:7px;padding-top:12px;padding-bottom:10px}.sure p,.gap li{font-size:14px}}
${css}</style></head><body>
<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
<g id="room" class="hr">${g.wall}${g.floor}${g.hansard}${g.furniture}${g.speaker}${g.table}</g>
<g id="ppl" class="hr">${people()}</g>
</defs></svg>
<main tabindex="0">
<section aria-labelledby="a"><h1 id="a">The House of Representatives from above</h1>
<div class="seg" role="group" aria-label="What to show"><button id="bEmpty" aria-pressed="true">Empty room</button><button id="bWho" aria-pressed="false">Who sits where</button></div>
<svg class="pic" id="pic" viewBox="-300 -398 600 700" role="img" aria-label="Plan of the chamber: the Speaker at the top, the table below, government benches on the left, opposition on the right and curved rows at the foot"><use href="#room"/><use href="#ppl" id="on" style="display:none"/><circle id="ring" r="11" fill="none" stroke="#fff" stroke-width="2.6" style="display:none"/></svg>
<p class="say" id="say" aria-live="polite">The room’s own colours, from photographs.</p></section>

<section class="cmp" aria-labelledby="b"><h2 id="b">Old drawing, new drawing</h2>
<div class="duo"><figure><figcaption>Old</figcaption><div class="box"><img class="old-l" src="old-house-light.png" alt="The electoral map’s earlier drawing of the chamber"><img class="old-d" src="old-house-dark.png" alt="The electoral map’s earlier drawing of the chamber, dark"></div></figure>
<figure><figcaption>New</figcaption><div class="box"><svg viewBox="-300 -398 600 700" preserveAspectRatio="xMidYMin meet" role="img" aria-label="The new drawing with members seated"><use href="#room"/><use href="#ppl"/></svg></div></figure></div>
<ul class="gap"><li><b>Desks:</b> the old one had none. They’re most of the furniture.</li><li><b>Front benches:</b> long ribbed sofas, not rows of chairs.</li><li><b>Shape:</b> the straight rows were too long and the centre aisle too narrow.</li><li><b>Table:</b> the dispatch boxes, sand-glasses, books and leather top were missing.</li><li><b>Colour:</b> grey-green carpet, pale grey seats and red-brown timber, not mint.</li></ul></section>

<section aria-labelledby="c"><h2 id="c">The table, up close</h2>
<svg class="pic" viewBox="-66 -392 262 386" role="img" aria-label="The Speaker’s chair, clerks, table, dispatch boxes, mace and Hansard desk, labelled"><defs><clipPath id="cl"><rect x="-62" y="-388" width="124" height="378" rx="3"/></clipPath></defs><g class="hr" clip-path="url(#cl)">${'<rect class="carpet" x="-62" y="-388" width="124" height="378"/>'}<rect class="floorboard" x="-37.2" y="-331" width="74.4" height="91"/>${g.hansard.replace(/ id="[^"]+"/, '')}${g.speaker.replace(/ id="[^"]+"/, '')}${g.table.replace(/ id="[^"]+"/, '')}</g>${labels}</svg></section>

<section aria-labelledby="d"><h2 id="d">The official plan stretches the room</h2>
<p class="sub">Lines: Parliament’s own seating plan. Its curve matches the photographs, but its straight rows run about a sixth too long. I followed the photographs.</p>
<svg class="pic" viewBox="-302 -440 604 742" role="img" aria-label="The official plan’s outline laid over the new drawing"><g class="faint"><use href="#room"/></g><path class="plan" d="${planOutline()}"/></svg></section>

<section aria-labelledby="e"><h2 id="e">How sure I am of each part</h2>
<div class="sure"><div><h3>Measured</h3><p>Rows, desks, front benches, aisles, table and Hansard desk. I solved two photographs together, and they agree to about two pixels in a picture 1,900 wide.</p></div>
<div><h3>Checked against the official plan</h3><p>Every bench and place. All 150 members land on a seat of their own.</p></div>
<div><h3>Read from one photograph</h3><p>Dispatch boxes, sand-glasses, books, step edges, wall doors and the timber rim.</p></div>
<div><h3>Estimated</h3><p>The mace’s length, the inside of the Speaker’s desk and the Serjeant-at-Arms’ desk. I left out the side walls and visitors’ chairs, because no source fixes them.</p></div>
<div><p class="sub">Sources: the House seating plan of 13 August 2026, and photographs by JJ Harrison (2012) and Fir0002 (2005). None is reproduced here. The table’s books and chairs move.</p></div></div></section>

<section class="tall" aria-labelledby="f"><h2 id="f">Six more chambers</h2>${rooms[0]}</section>
<section class="tall" aria-labelledby="h"><h2 id="h">And another eight</h2>${rooms[1]}</section>
</main>
<script>{
const M=${JSON.stringify(members().map((m) => [m.x, m.y, m.name, m.div, m.party]))};
const P={ALP:'Labor',LP:'Liberal',LNP:'Liberal National',NP:'Nationals',IND:'Independent',CSA:'Community Strong',ON:'One Nation',XEN:'Centre Alliance',GRN:'Greens',KAP:'Katter’s Australian Party'};
const $=i=>document.getElementById(i),idle='The room’s own colours, from photographs.',ask='Members as at 13 August 2026. Tap one for their name.';
let who=false;
const set=v=>{who=v;$('on').style.display=v?'':'none';$('ring').style.display='none';$('bWho').setAttribute('aria-pressed',v);$('bEmpty').setAttribute('aria-pressed',!v);$('say').textContent=v?ask:idle};
$('bWho').onclick=()=>set(true);$('bEmpty').onclick=()=>set(false);
$('pic').onclick=e=>{const s=$('pic'),p=new DOMPoint(e.clientX,e.clientY).matrixTransform(s.getScreenCTM().inverse());
 let b=null,d=26;for(const m of M){const q=Math.hypot(m[0]-p.x,m[1]-p.y);if(q<d){d=q;b=m}}
 if(!b)return;if(!who)set(true);const r=$('ring');r.setAttribute('cx',b[0]);r.setAttribute('cy',b[1]);r.style.display='';
 const t=document.createElement('b');t.textContent=b[2];$('say').replaceChildren(t,', '+b[3]+', '+P[b[4]])};
}</script></body></html>`;
writeFileSync(join(out, 'index.html'), html);
for (const t of ['light', 'dark']) copyFileSync(join(here, `page/old-house-${t}.png`), join(out, `old-house-${t}.png`));
console.log((html.length / 1024).toFixed(0) + ' KB');
