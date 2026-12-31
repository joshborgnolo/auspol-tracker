/* Polls that sampled part of the country: marginal seats, the capital cities, or a few States. The polls page and the
   download list them and say who was sampled; no average, trend, house lean, or comparison with a result uses them
   (Josh, 30 Dec 2026). The wave carries the scope, not the pollster: JWS, Saulwick, ANOP, and RedBridge all ran national
   polls too. `cycleScope` is "selected-seat-N" beside `seatCount: N`, or one of the places below. The build prints this
   function into the downloads page, so it stands alone. */
export function pollScope(p) {
  const scope = p?.cycleScope;
  if (typeof scope !== "string") return null;
  const seats = scope.match(/^selected-seat-(\d+)$/), places = {
    "capital-cities": ["Capital cities only", "the capital cities"],
    "capital-cities-newcastle": ["Capital cities and Newcastle only", "the capital cities and Newcastle"],
    "nsw-vic": ["NSW and Victoria only", "New South Wales and Victoria"],
    "sydney-melbourne": ["Sydney and Melbourne only", "Sydney and Melbourne"],
  };
  const [short, where] = seats ? [`${seats[1]} marginal seats only`, `${seats[1]} marginal seats`] : places[scope] || [];
  if (!short) throw new Error(`cycle-scope: unknown cycleScope "${scope}"`);
  return { short, where, why: `It sampled voters in ${where}, not the whole country, so no average, trend, or comparison with a result uses it.` };
}
export const outOfNationalScope = (p) => pollScope(p) !== null;
