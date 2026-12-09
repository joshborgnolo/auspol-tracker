/* The change log page (/dawn/changelog/): data/changelog.json, the record gen-data §8d adds to on
   each site refresh (.build/changelog.mjs writes its sentences), drawn day by day, newest first.
   Within a day: a lead changing hands first (set in large type), then method changes, then new polls, confidence releases and findings. A poll or
   method entry shows its first sentence (the main site's menu gist, AP.changelogGist, less the
   asides it drops) with the rest opened on a press; every other entry is shown whole. Nothing is
   reworded: the only change to the log's text is the split into sentences. */
const MONF = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const longDay = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  return DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()] + " " + d + " " + MONF[m - 1] + " " + y;
};
export const dayWords = (iso) => +iso.slice(8, 10) + " " + MONF[+iso.slice(5, 7) - 1] + " " + iso.slice(0, 4);

/* the four filters, and which of the log's kinds each takes */
export const FILTERS = [["all", "Everything"], ["lead", "Leads"], ["poll", "New polls"], ["finding", "Findings"], ["conf", "Confidence"], ["method", "Method"]];
export const KIND = { meta: "method", flows: "method", seed: "method", lead: "lead", poll: "poll", conf: "conf", finding: "finding" };
const ORDER = { lead: -1, method: 0, poll: 1, conf: 2, finding: 3 };
const LABEL = { meta: "Method change", flows: "Preference flows", seed: "Recording began", lead: "Lead change", poll: "New poll", conf: "Confidence", finding: "Finding" };

/* a sentence ends at a full stop followed by a capital, a digit or an opening quote */
export const sentences = (s) => String(s || "").split(/(?<=\.)\s+(?=[A-Z0-9“‘(])/).filter(Boolean);

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/* each "from → to" pair set in figures that line up */
const lit = (s) => esc(s).replace(/([+−-]?\d[\d,]*(?:\.\d+)?[%×]?)\s→\s([+−-]?\d[\d,]*(?:\.\d+)?[%×]?)/g, '<span class="mv">$1 → <b>$2</b></span>');

const linksOf = (e) => {
  const ls = e.links && e.links.length ? e.links : e.url ? [{ url: e.url, name: "Release" }] : [];
  return ls.length ? '<p class="lg-src">' + ls.map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.name)} ↗︎</a>`).join("") + "</p>" : "";
};

export function entryParts(e, gist) {
  /* a lead changing hands is one short headline, its figures under it, set large by the page */
  if (e.kind === "lead") return { head: e.text, aside: e.detail || "", rest: [] };
  const all = sentences(e.text);
  if (e.kind !== "poll" && e.kind !== "meta" && e.kind !== "flows" && e.kind !== "seed") return { head: e.text, aside: "", rest: [] };
  const head = gist(e.text) + ".";
  /* the asides the gist drops are still said, under the line */
  const aside = [...(all[0] || "").matchAll(/\(((?:fieldwork [^)]*)|(?:(?:Labor v [^,)]+, )?(?:implied flows|published figures)))\)/g)].map((m) => m[1]);
  return { head, aside: aside.join(" · "), rest: all.slice(1) };
}

export function changelogMarkup(entries, gist) {
  const days = [];
  for (const e of [...entries].reverse()) {
    let d = days[days.length - 1];
    if (!d || d.date !== e.date) days.push((d = { date: e.date, items: [] }));
    d.items.push(e);
  }
  return days.map((d) => {
    const items = d.items.map((e, i) => [e, i]).sort(([a, i], [b, j]) => ORDER[KIND[a.kind] || "method"] - ORDER[KIND[b.kind] || "method"] || i - j).map(([e]) => e);
    return `<section class="lg-day" aria-label="${esc(longDay(d.date))}"><h3><time datetime="${d.date}">${esc(longDay(d.date))}</time></h3><ol>` + items.map((e) => {
      const k = KIND[e.kind] || "method", P = entryParts(e, gist);
      const more = P.rest.length
        ? `<details class="lg-more"><summary>${k === "poll" ? "What else moved" : "Details"}</summary><ul>${P.rest.map((t) => `<li>${lit(t)}</li>`).join("")}</ul>${linksOf(e)}</details>`
        : linksOf(e);
      return `<li class="lg-e k-${k}" data-k="${k}"><span class="lg-kind">${esc(LABEL[e.kind] || "Method change")}</span><p class="lg-head"${k === "lead" && e.party ? ` data-party="${esc(e.party)}"` : ""}>${lit(P.head)}</p>${P.aside ? `<p class="lg-aside">${esc(P.aside)}</p>` : ""}${more}</li>`;
    }).join("") + "</ol></section>";
  }).join("");
}

export function changelogData(log, gist) {
  const E = (log && log.entries) || [];
  const since = E.length ? E[0].date : null, newest = E.length ? E[E.length - 1].date : null;
  const counts = Object.fromEntries(FILTERS.map(([id]) => [id, id === "all" ? E.length : E.filter((e) => (KIND[e.kind] || "method") === id).length]));
  return {
    since, newest, counts, markup: changelogMarkup(E, gist),
    lede: since ? "What moved the figures, and which statistical findings appeared or fell away: recorded on every refresh since " + dayWords(since) + ". The newest entry is from " + dayWords(newest) + "." : "Nothing is recorded yet.",
    filters: FILTERS.map(([id, label]) => `<button type="button" role="radio" aria-checked="${id === "all"}" data-f="${id}">${esc(label)} <small>${counts[id]}</small></button>`).join(""),
  };
}
