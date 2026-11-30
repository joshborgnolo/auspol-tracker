/* the main site's next-polls countdown (NextPollTicker, d1a1d215…js), in the /dawn/ bar.

   build.mjs wraps np-project.js, the page's cadence table and this file into one sidecar,
   dawn/ticker.<hash>.js, which every dawn page loads. Inside the wrapper `window` is a private
   { AP } object, so the projection can't clobber a page's own window.AP; `doc` is the page and
   `home` the address of dawn/. The roll and every phrase in it are np-project.js's own
   (nextPollItems), so this bar and the main site's name the same houses on the same days.

   As on the main site it shows on wide screens only, and it seats as many houses as the gap
   between the name and the links holds, nearest first (overdue ahead of everything). */
(function () {
  const AP = window.AP;
  const nav = doc.querySelector(".nav"), links = nav && nav.querySelector(".links");
  if (!links || !AP.nextPollItems) return;
  const el = (tag, cls, text) => {
    const e = doc.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  const style = el("style");
  style.textContent = [
    ".dnx{display:none}",
    "@media (min-width:1100px){",
    /* it takes only the room left over, so it can never move the name or the links */
    ".dnx{display:flex;flex:1 1 0;min-width:0;align-items:baseline;justify-content:center;gap:16px;margin:0 28px;padding:4px 0;overflow:hidden;white-space:nowrap;font:400 13px/1.4 var(--sans);font-variant-numeric:tabular-nums}",
    "}",
    ".dnx.dnx-none{visibility:hidden}",
    /* dawn lets every box shrink (*{min-width:0}): here that would squash the words into each other */
    ".dnx>*{flex:none}",
    ".dnx a{color:inherit;text-decoration:none}",
    ".dnx a:hover,.dnx a:focus-visible{text-decoration:underline;text-underline-offset:3px}",
    ".dnx a:focus-visible{outline-offset:-2px}",
    /* quieter by opacity, so both inks hold: light over the sky, dark past it */
    ".dnx-lab,.dnx-when,.dnx-mark{opacity:.72}",
    ".dnx-item{display:inline-flex;align-items:baseline;gap:6px}",
    ".dnx-firm{font-weight:600}",
    ".dnx-mark{font-size:.85em;margin-left:1px}",
    ".dnx-when.dnx-late{opacity:1;font-weight:600;color:var(--alp)}",
    ".nav.over .dnx-when.dnx-late{color:#ff9d8f}",
    ".dnx-item.dnx-park{display:none}",
  ].join("\n");
  doc.head.appendChild(style);

  const box = el("div", "dnx dnx-none");
  box.title = "Projected from each house's recent publication intervals – the earliest each wave could land, not the likeliest. "
    + "A dated slot that passes unrecorded counts up as overdue for two days, then the expectation moves on to the house's next plausible date";
  const label = el("a", "dnx-lab", "Next polls");
  label.href = home + "next/";
  box.appendChild(label);
  nav.insertBefore(box, links);

  const fit = () => {
    const items = box.querySelectorAll(".dnx-item");
    items.forEach((it) => it.classList.remove("dnx-park"));
    const gap = parseFloat(getComputedStyle(box).columnGap) || 0;
    let used = label.offsetWidth, shown = 0;
    const widths = Array.from(items, (it) => it.offsetWidth);
    while (shown < widths.length && used + gap + widths[shown] <= box.clientWidth) used += gap + widths[shown++];
    items.forEach((it, i) => it.classList.toggle("dnx-park", i >= shown));
    /* with room for no house, the label alone would announce an empty list */
    box.classList.toggle("dnx-none", !shown);
  };
  let last = null;
  const render = () => {
    const items = AP.nextPollItems(AP.nextPolls());
    /* redrawn only when the words change, so a link under the pointer or holding focus stays */
    const key = JSON.stringify(items);
    if (key === last) return;
    last = key;
    while (box.lastChild !== label) box.removeChild(box.lastChild);
    for (const it of items) {
      const item = el("span", "dnx-item"), firm = el("span", "dnx-firm");
      if (it.site) {
        const a = el("a", null, it.firm), mark = el("span", "dnx-mark", "↗");
        a.href = it.site; a.target = "_blank"; a.rel = "noopener noreferrer"; a.title = "Where " + it.firm + " publishes";
        mark.setAttribute("aria-hidden", "true");
        a.appendChild(mark); firm.appendChild(a);
      } else firm.textContent = it.firm;
      item.appendChild(firm);
      item.appendChild(el("span", "dnx-when" + (it.overdue ? " dnx-late" : ""), it.when + (it.maybe ? " (maybe)" : "")));
      box.appendChild(item);
    }
    fit();
  };
  render();
  /* the words count down ("3 days", "any moment now") */
  setInterval(render, 60000);
  doc.addEventListener("visibilitychange", () => { if (!doc.hidden) render(); });
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(fit).observe(box);
  if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(fit);
})();
