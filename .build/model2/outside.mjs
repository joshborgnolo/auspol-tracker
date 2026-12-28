#!/usr/bin/env node
/* outside.mjs: other people's seat models for the /model2/ page, from data/external-seat-models.json (collected daily by
   .build/external-models-updater.sh). Writes model2/data/outside.json: each model's Labor, Coalition and One Nation
   seats a day, and the median of them.
   The collector's own medians take whichever sites answered that run, so a site missing for a night moves them. Here
   a model keeps its last figure for up to seven days after it was last read. A model the collector calls stale is out of the
   medians and out of the list, as are sites giving no central figure. */
import fs from "node:fs";
const D = JSON.parse(fs.readFileSync("data/external-seat-models.json", "utf8"));
const CENTRAL = new Set(["average", "central", "centralProjection", "estimate", "interval", "median", "projection", "scenario"]), COAL = new Set(["LIB", "LNP", "NAT", "L/NP"]), KEEP = 7;
const MEDIAN_EXCLUDE = new Set(["aef-regular|regular"]);
const med = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : null; };
const num = (d) => Date.parse(d + "T00:00:00Z") / 864e5, r1 = (x) => (x == null ? null : Math.round(x * 10) / 10);
/* who was in the collector's medians on or before a day, within the week: its test of freshness, not a second one */
const runs = D.ensembleMedians.map((m) => ({ day: m.day, ids: new Set(Object.values(m.parties).flatMap((p) => p.models.map((q) => q.source + "|" + q.model))) }));
const figures = (snap) => {
  const s = snap.statistics.find((q) => CENTRAL.has(q.type)); if (!s) return null;
  const sum = (f) => { const r = s.parties.filter(f); return r.length ? r.reduce((a, b) => a + b.seats, 0) : null; };
  return { alp: sum((p) => p.canonical === "ALP"), lnp: sum((p) => COAL.has(p.canonical)), on: sum((p) => p.canonical === "ONP") };
};
const days = [...new Set(runs.map((r) => r.day))].sort(), name = Object.fromEntries(D.sources.map((s) => [s.id + "|" + s.model, s]));
const snaps = {}; for (const s of D.snapshots) if (s.day) { const id = s.source + "|" + s.model, f = figures(s); if (f && (f.alp != null || f.lnp != null)) (snaps[id] ||= []).push({ day: s.day, at: s.collectedAt, url: s.url, ...f }); }
for (const a of Object.values(snaps)) a.sort((x, y) => x.at.localeCompare(y.at));
const median = [], models = {};
for (const d of days) {
  const live = new Set(runs.filter((r) => num(r.day) <= num(d) && num(d) - num(r.day) < KEEP).flatMap((r) => [...r.ids])), now = {};
  for (const id of live) {
    const q = snaps[id]?.filter((s) => s.day <= d).at(-1);
    if (q && num(d) - num(q.day) < KEEP) {
      (models[id] ||= { id, name: name[id]?.name || id, url: name[id]?.site || q.url, days: [] }).days.push({ d, alp: r1(q.alp), lnp: r1(q.lnp), on: r1(q.on) });
      // The aeforecasts 2028 forecast is a different estimand from its nowcast and remains comparison-only.
      if (!MEDIAN_EXCLUDE.has(id)) now[id] = q;
    }
  }
  const v = (k) => Object.values(now).map((q) => q[k]).filter((x) => x != null);
  median.push({ d, n: Object.keys(now).length, alp: r1(med(v("alp"))), lnp: r1(med(v("lnp"))), on: r1(med(v("on"))) });
}
const last = days.at(-1), list = Object.values(models).filter((m) => m.days.at(-1).d === last).sort((a, b) => a.name.localeCompare(b.name));
fs.mkdirSync("model2/data", { recursive: true });
fs.writeFileSync("model2/data/outside.json", JSON.stringify({ _about: "outside.mjs: seat models published elsewhere, read daily; the median of their Labor, Coalition and One Nation seats, and each model's own. Australian Election Forecasts' 2028 forecast is displayed but not counted in the median.", from: days[0], to: last, median, models: list }));
console.log(median.map((m) => `${m.d} n=${m.n} L ${m.alp} C ${m.lnp} ON ${m.on}`).join("\n")); console.log(list.map((m) => { const q = m.days.at(-1); return `${m.name}: ${q.alp} ${q.lnp} ${q.on}`; }).join("\n"));
