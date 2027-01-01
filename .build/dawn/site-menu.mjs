/* The ☰ menu, the same on every page. A template marks its place with
   <!--@menu base="../" here="mood"-->: `base` is the way to the site's root and `here` the page's own entry.
   Its looks are in site-menu.css; menuSky, inlined into each page, draws what the sky needs as it opens. */
const GROUPS = [
  ["vote", "The vote", [["#votes", "Votes"], ["vote-switching/", "Vote switching"], ["preference-flows/", "Preference flows"], ["demographics/", "Demographics"], ["decidedness/", "Decidedness"], ["electoral-map/", "Electoral map"]]],
  ["country", "The country", [["leadership-ratings/", "Leadership ratings"], ["issues/", "Issues"], ["mood/", "Mood"], ["economy/", "Economy"], ["public-opinion/", "Public opinion"], ["aes-trends/", "AES trends"]]],
  ["polls", "The polls", [["polls/", "Polls"], ["past-cycles/", "Past cycles"], ["poll-disagreement/", "Poll disagreement"], ["polls-vs-results/", "Polls vs results"]]],
  ["site", "This site", [["changelog/", "Changelog"], ["downloads/", "Downloads"], ["contact/", "Contact"]]],
];
export function siteMenu(base = "../", here = "") {
  const known = GROUPS.flatMap(([, , pages]) => pages.map(([to]) => to.replace(/[#/]/g, "")));
  if (here && !known.includes(here)) throw new Error(`dawn: no menu entry for "${here}"`);
  const link = ([to, name]) => {
    const own = to.replace(/[#/]/g, "") === here;
    /* a page with a sunrise goes back to it; Votes is a panel of its page, and Polls has no #top */
    const href = own && !/^(#votes|polls\/)$/.test(to) ? "#top" : base + to;
    return `<li><a href="${href}"${own ? ' aria-current="page"' : ""}>${name}</a></li>`;
  };
  return `<div class="menu" id="menu" role="dialog" aria-modal="true" aria-label="More" hidden>
  <div class="menu-sky" aria-hidden="true"><div class="menu-sun"><i class="menu-halo"></i><i class="menu-limb"></i><i class="menu-core"></i></div></div>
  <div class="menu-in">
    <div class="menu-groups">
${GROUPS.map(([id, name, pages]) => `      <div class="menu-group menu-${id}"><p class="menu-gh" id="menu-gh-${id}">${name}</p><ul aria-labelledby="menu-gh-${id}">${pages.map(link).join("")}</ul></div>`).join("\n")}
    </div>
    <div class="menu-foot"></div>
  </div>
</div>`;
}
export const fillMenu = (html) => html.replace(/<!--@menu base="([^"]*)" here="([^"]*)"-->/g, (m, base, here) => siteMenu(base, here));

export function menuSky(menu) {
  const doc = menu.ownerDocument, win = doc.defaultView;
  const sky = menu.querySelector('.menu-sky'), sun = menu.querySelector('.menu-sun'), foot = menu.querySelector('.menu-foot');
  let drawn = 0;
  /* a few faint stars and the hero's film grain, from one seed */
  function draw() {
    const W = sky.clientWidth, H = sky.clientHeight, dpr = Math.min(2, win.devicePixelRatio || 1);
    if (drawn === W) return;
    drawn = W;
    let g = 99;
    const r = () => (g = g * 16807 % 2147483647) / 2147483647;
    sky.querySelectorAll('canvas').forEach((c) => c.remove());
    const c = doc.createElement('canvas');
    c.width = W * dpr; c.height = H * dpr;
    const x = c.getContext('2d');
    if (!x) return;
    x.scale(dpr, dpr); x.fillStyle = '#fff';
    for (let i = Math.round(Math.min(130, 30 + W / 14)); i--;) {
      x.globalAlpha = .12 + r() * .2;
      x.beginPath(); x.arc(r() * W, r() ** 1.5 * H * .6, .6 + r() * .6, 0, 7); x.fill();
    }
    sky.prepend(c);
    const n = doc.createElement('canvas'), N = n.width = n.height = 256, y = n.getContext('2d'), im = y.createImageData(N, N), d = im.data;
    for (let i = 0; i < d.length; i += 4) {
      const v = Math.sqrt(-2 * Math.log(r())) * Math.cos(6.2832 * r());
      d[i] = d[i + 1] = d[i + 2] = v > 0 ? 255 : 0; d[i + 3] = Math.min(255, Math.abs(v) * (v > 0 ? 26 : 34));
    }
    y.putImageData(im, 0, 0);
    sky.style.setProperty('--grain', `url(${n.toDataURL()})`);
  }
  /* the sun rests in the room left under the list, its glow clear of the last row */
  function place() {
    const d = sun.offsetWidth, room = menu.clientHeight - (foot.getBoundingClientRect().bottom - menu.querySelector('.menu-in').getBoundingClientRect().top + menu.querySelector('.menu-in').offsetTop);
    const crest = Math.max(-.3 * d, Math.min(.55 * d, room - .15 * d));
    sun.style.setProperty('--y', Math.round(d / 2 - crest) + 'px');
  }
  function opened() {
    menu.querySelector('.menu-in').scrollTop = 0;
    draw(); place();
    if (!sun.animate || win.matchMedia('(prefers-reduced-motion:reduce)').matches) return;
    /* it sinks from where the page's own sun stands, when that is on screen */
    const own = doc.getElementById('sun'), a = own && own.getBoundingClientRect(), b = sun.getBoundingClientRect();
    const up = a && a.width && a.bottom > 0 && a.top < win.innerHeight ? a.top - b.top : -b.width * .25;
    sun.animate([{ translate: `0 ${up}px` }, { translate: '0 0' }], { duration: 800, easing: 'cubic-bezier(.3,.8,.3,1)' });
  }
  new win.MutationObserver(() => { if (!menu.hidden) opened(); }).observe(menu, { attributes: true, attributeFilter: ['hidden'] });
  win.addEventListener('resize', () => { if (!menu.hidden) { draw(); place(); } });
}
