/* A selected-seat aggregate belongs in the source ledger, not in a national
   estimator. Marking a wave's cycleScope explicitly lets any consumer retain
   it for download without treating its respondents as a national probability
   sample. This predicate deliberately tests the wave rather than pollster:
   JWS and other houses may file conventional national polls too. */
export const outOfNationalScope = (p) => typeof p?.cycleScope === "string" && p.cycleScope.startsWith("selected-seat-");
