/* worker.mjs: the /model2/ page's engine. It runs the model's own files (copied beside it by build.mjs) on a reader's
   numbers. In: { type:"init", inputs, senate } then { type:"run", id, now5, levels, draws }. Out: ready, progress, result, error. */
import { rankingsFrom } from "./senate-flows.mjs";
import { buildSeatsFrom, leverLevels } from "./seat-build.mjs";
import { runMany } from "./model-sim.mjs";
import { withTilt } from "./model.mjs";

let I = null, SEN = null, last = null;
const lg = (p) => Math.log(p / (1 - p));
const make = (levers) => buildSeatsFrom({ seats: I.seats, hist: I.build.hist, comp: I.build.comp, ST: I.build.ST, SEN, pre: I.pre }, { composition: true, levers });
/* the shifts that put the national levels where the reader set them: a seat average is not quite linear, so two corrections */
function seatsAt(levels) {
  const key = JSON.stringify(levels); if (last?.key === key) return last.seats;
  const d = {}; let seats = make(null);
  for (let i = 0; i < 3; i++) { const now = leverLevels(SEN, seats); let off = 0; for (const [k, t] of Object.entries(levels)) { const e = lg(t) - lg(now[k]); off = Math.max(off, Math.abs(e)); d[k] = (d[k] || 0) + e; } if (off < 0.004) break; seats = make(d); }
  last = { key, seats }; return seats;
}
self.onmessage = async ({ data: m }) => {
  try {
    if (m.type === "init") {
      const [a, b] = await Promise.all([m.inputs, m.senate].map((u) => fetch(u).then((r) => { if (!r.ok) throw new Error(u + " " + r.status); return r.json(); })));
      I = a; SEN = rankingsFrom(b); self.postMessage({ type: "ready" }); return;
    }
    const S = { ...I.settings.nowcast, ind: I.build.ind, uncertainty: true, polErrMult: 1, seatNoiseMult: 1, flowNoiseMult: 1, fade: null, now5: m.now5 };
    const r = runMany(withTilt(seatsAt(m.levels), S), S, { draws: m.draws, seed: 20261101, progressEvery: 50, onProgress: (p) => self.postMessage({ type: "progress", id: m.id, p }) });
    self.postMessage({ type: "result", id: m.id, result: { expected: r.expectedSeats, dist: r.seatDistribution, majority: r.majority, most: r.mostSeats } });
  } catch (e) { self.postMessage({ type: "error", message: String(e?.message || e) }); }
};
