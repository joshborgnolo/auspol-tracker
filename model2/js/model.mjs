/* model.mjs: what the /model2/ model changes, over the seat model's own engine (.build/analysis/seat-model,
   which it runs unedited). Pure: run.mjs (node) and the page's worker use this same file.

   1. Preferences: today's levels in place of the 2025 count's (levels.mjs reads them; run.mjs sets them).
   2. Education: when One Nation gains, the Coalition holds up better in seats with more degree-holders
      (education.mjs). Each Coalition candidate moves by `tilt` log-odds, per point of One Nation's change
      since 2025, per standard deviation of the seat's share of degree-holders. The change is the one at the
      centre of the run, not each simulation's own.
   3. One Nation's polling error, for an election held now.
   4. The extra seat-to-seat spread a falling party gets. */
export const RULES = {
  tilt: 0.0066,                              // education.mjs: 25 elections, 1996-2026
  kFall: 0.2,                                // 0.12 fitted on every election (0 to 0.28); 0.47 rested on one party at one election
  onPoll: 0.15,                              // a judgement: final-poll averages missed One Nation by 0.09 at the three elections it polled 15% or more, 0.18 at the five it polled 8% or more (run.mjs finals)
  flowOn: { nowcast: 0.2, forecast: 0.4 },   // how far One Nation's preferences may sit from the level (levels.mjs)
  flowAlp: 0.25,
};
const logit = (p) => Math.log(p / (1 - p)), ilogit = (x) => 1 / (1 + Math.exp(-x));

export function settings2(S, mode, R = RULES) {
  const on = mode === "forecast" ? "forecast" : "nowcast";
  const sigNat = S.sigNat.slice();
  if (on === "nowcast" && R.onPoll != null) sigNat[2] = R.onPoll;
  return { ...S, sigNat, kFall: R.kFall ?? S.kFall, flowNat: { ...S.flowNat, ...(R.flowOn ? { ON: R.flowOn[on] } : {}), ...(R.flowAlp ? { ALP: R.flowAlp } : {}) } };
}
/* One Nation's change since 2025 at the centre of a run, in points (a forecast's minor parties give some back) */
export function onChange(S) {
  const f = S.fade ? (S.fade.fixed ?? (S.fade.lo + S.fade.hi) / 2) : 0, a = logit(S.nat25[2]), b = logit(S.now5[2]);
  return 100 * (ilogit(b - f * (b - a)) - S.nat25[2]);
}
export function withTilt(seats, S, R = RULES) {
  if (!R.tilt) return seats;
  const k = R.tilt * onChange(S);
  return seats.map((s) => ({ ...s, cands: s.cands.map((c) => (c.fam === 1 && !c.free ? { ...c, adj: (c.adj || 0) + k * (s.z || 0) } : c)) }));
}
