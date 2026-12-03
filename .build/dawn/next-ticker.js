/* the main site's next-polls countdown (NextPollTicker, d1a1d215…js), in the /dawn/ bar.

   build.mjs wraps np-project.js, the cadence tables, the ABS release dates and this file into one sidecar,
   dawn/ticker.<hash>.js, which every dawn page loads. Inside the wrapper `window` is a private
   { AP } object, so the projection can't clobber a page's own window.AP; `doc` is the page and
   `home` the address of dawn/. The roll and every phrase in it are np-project.js's own
   (nextPollItems), so this bar and the main site's name the same houses on the same days.

   Its styles are next-ticker.css, which build.mjs puts in each page's head: the script adds no
   styles to a page already drawn.

   As on the main site it shows on wide screens only, and it seats as many houses as the gap
   between the name and the links holds, nearest first (overdue ahead of everything).

   The economy page (its script tag says data-ticker="economy") counts down the releases it
   charts instead: the ABS's publications, on the dates the Bureau has announced
   (data/abs-releases.json), among the four confidence surveys the main site's Release calendar
   projects. An ABS date goes through the same roll as a poll slot, as a day with an hour and no
   doubt about it, so the two are worded and ordered alike. */
(function () {
  const AP = window.AP;
  const nav = doc.querySelector(".nav"), links = nav && nav.querySelector(".links");
  if (!links || !AP.nextPollItems) return;
  const DAY = 86400000, ABS_MINS = 11 * 60 + 30;   // 11.30 am, Canberra time
  const SURVEYS = {
    "ANZ–Roy Morgan Consumer Confidence": "ANZ–Roy Morgan confidence",
    "Westpac–MI Consumer Sentiment": "Westpac–MI sentiment",
    "Roy Morgan Business Confidence": "Roy Morgan business",
    "NAB Monthly Business Survey": "NAB business",
  };
  const surveyRoll = () => {
    const proj = AP.nextPolls(null, { horizonDays: 62, includeTracked: true });
    const t0 = proj.t0 || 0, now = easternNow(), today = t0 || now.day;
    const nowMs = t0 ? proj.nowMs : today + now.mins * 60000;
    const rows = proj.rows.filter((r) => r.tracked === "confidence");
    const titles = {};
    /* each publication's next date: today's until it is out */
    for (const p of abs) {
      const next = p.releases.find((r) => {
        const day = Date.parse(r.date);
        return day > today || (day === today && nowMs <= day + ABS_MINS * 60000);
      });
      if (!next) continue;
      const day = Date.parse(next.date);
      titles[p.name] = next.title + " (ABS)";
      rows.push({ pollster: p.name, site: p.url, release: day, releaseDow: new Date(day).getUTCDay(),
        releaseMins: ABS_MINS, releaseFrom: ABS_MINS, releaseTo: ABS_MINS, winHalf: 0, spread: 0,
        spreadEarly: 0, spreadLate: 0, slotEarly: 0, slotLate: 0, ahead: 0, loose: false, missed: false,
        cadence: 30 });
    }
    return AP.nextPollItems({ rows, t0: today, nowMs })
      .map((it) => ({ ...it, firm: SURVEYS[it.firm] || it.firm, title: titles[it.firm] }));
  };
  const economy = kind === "economy";
  const roll = economy ? surveyRoll : () => AP.nextPollItems(AP.nextPolls());
  const el = (tag, cls, text) => {
    const e = doc.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  const box = el("div", "dnx dnx-none");
  box.title = economy
    ? "ABS dates are the ones the Bureau has announced, out at 11.30 am Canberra time. Survey dates are projected from each series' recent releases: the earliest each could land"
    : "Projected from each house's recent publication intervals – the earliest each wave could land, not the likeliest. "
      + "A dated slot that passes unrecorded counts up as overdue for two days, then the expectation moves on to the house's next plausible date";
  /* the polls have a page of their own to go to; the economy releases don't */
  const label = el(economy ? "span" : "a", "dnx-lab", economy ? "Next releases" : "Next polls");
  if (!economy) label.href = home + "next/";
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
    const items = roll();
    /* redrawn only when the words change, so a link under the pointer or holding focus stays */
    const key = JSON.stringify(items);
    if (key === last) return;
    last = key;
    while (box.lastChild !== label) box.removeChild(box.lastChild);
    for (const it of items) {
      const item = el("span", "dnx-item"), firm = el("span", "dnx-firm");
      if (it.site) {
        const a = el("a", null, it.firm), mark = el("span", "dnx-mark", "↗︎");
        a.href = it.site; a.target = "_blank"; a.rel = "noopener noreferrer"; a.title = it.title || "Where " + it.firm + " publishes";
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
