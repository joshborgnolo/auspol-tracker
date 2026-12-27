/* How the leader stores take in a new poll (data/leader-rating-subgroups.json, preferred-pm-subgroups.json,
   leader-question-subgroups.json). Each house is rebuilt from its sources and held to what is on file:

     a figure, question, answer or person on file never changes or goes by itself
     a reading may gain figures the source has added since
     its fieldwork start, sample and article follow data/polls.json, where they are kept
     DemosAU's trends page tells less about a poll once the next is out, so what was read then is kept

   A house that fails keeps what it has on file and is reported in `problems`; the others still take their new polls.
   `unknown` names what a reader left out because it doesn't know it (someone has to map it), `waiting` what the
   source hasn't printed yet. */
const LOOSE = new Set(["dateStart", "sample", "sampleEff", "article", "notes"]);
const KEEPS_FULLER = new Set(["DemosAU"]);
const strict = (r) => Object.fromEntries(Object.entries(r).filter(([k]) => !LOOSE.has(k)));
const same = (a, b) => JSON.stringify(sortKeys(a)) === JSON.stringify(sortKeys(b));
const sortKeys = (v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])])) : v);
/* everything in `less` is in `more`, unchanged */
export function within(less, more) {
  if (less == null) return true;
  if (typeof less !== "object" || Array.isArray(less)) return JSON.stringify(less) === JSON.stringify(more);
  return !!more && typeof more === "object" && Object.entries(less).every(([k, v]) => within(v, more[k]));
}
const provenance = (r) => (r.leader && typeof r.leader === "object" ? r.leader.source : r.source);
const without = (r) => (r.leader && typeof r.leader === "object" ? { ...r, leader: { ...r.leader, source: null, notes: null } } : { ...r, source: null });

/* one reading: `old` as filed, `next` as read now. Returns the one to file, or throws. */
export function settle(old, next, { id, house }) {
  if (!next) { if (KEEPS_FULLER.has(house)) return old; throw new Error(`${id}: a stored reading has gone (previously stored record disappeared)`); }
  const [a, b] = [strict(old), strict(next)];
  if (same(a, b)) return next;
  if (within(a, b)) return next;
  // a figure taken from a news article gives way to the pollster's own table, if the two agree
  if (provenance(a)?.kind === "article" && within(without(a), without(b))) return next;
  if (KEEPS_FULLER.has(house) && within(without(b), without(a))) return { ...old, ...Object.fromEntries([...LOOSE].filter((k) => next[k] != null).map((k) => [k, next[k]])) };
  throw new Error(`${id}: a stored reading has changed (live source figures, labels or provenance drifted)`);
}

/* houses: { name: async (notice) => readings }. idOf(reading) names one; previous is what's on file. */
export async function mergeHouses({ houses, previous = [], idOf, houseOf, accept = false }) {
  const out = [], problems = [], unknown = [], waiting = [], added = [];
  for (const [house, build] of Object.entries(houses)) {
    const before = previous.filter((r) => houseOf(r) === house), own = { unknown: [], waiting: [] };
    const notice = (text, { waiting: later = false } = {}) => { const list = later ? own.waiting : own.unknown; if (!list.includes(text)) list.push(text); };
    try {
      const now = await build(notice), byId = new Map();
      for (const r of now) {
        if (houseOf(r) !== house) throw new Error(`${idOf(r)}: not one of ${house}'s`);
        if (byId.has(idOf(r))) throw new Error(`${idOf(r)}: the same reading twice (duplicate leader-rating record)`);
        byId.set(idOf(r), r);
      }
      const kept = [];
      for (const old of before) {
        const id = idOf(old), next = byId.get(id);
        byId.delete(id);
        try { kept.push(settle(old, next, { id, house })); }
        catch (e) { if (!accept) throw e; if (next) kept.push(next); }
      }
      out.push(...kept, ...byId.values());
      if (before.length) added.push(...byId.keys());
    } catch (e) {
      out.push(...before);
      problems.push(`${house}: ${String(e.message || e).slice(0, 300)}`);
    }
    unknown.push(...own.unknown); waiting.push(...own.waiting);
  }
  // a house nobody rebuilds any more keeps what it has
  out.push(...previous.filter((r) => !(houseOf(r) in houses)));
  return { readings: out, problems, unknown, waiting, added };
}
