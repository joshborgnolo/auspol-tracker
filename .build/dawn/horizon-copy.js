/* horizon-copy.js – the hero's corner note: how far away the election is,
   and what polls that far out have said about results. Plain script, inlined
   into the page at its HZCOPY slot and run by test-dawn in a vm.

   H is poll-horizon.mjs's table (signal, raw, partialK, closeK, closeMiss,
   months[]), E the next election ({ date, announced }), today the reader's
   Sydney date as YYYY-MM-DD. Returns null once polling day has passed.

   The countdown: unannounced, the date is the latest legal one, so "at most"
   (months from 2 up, then weeks, then days); announced, "in N weeks" from 14
   days, "in N days", "tomorrow", "today".
   The claim, by whole months left (days / 30.44, rounded – the backtest's
   windows sit on whole months):
     beyond H.signal   do not predict (no significant swing correlation)
     beyond H.raw      partly predict; the share of their swing that lasted
     H.raw or nearer   their average miss; the share of their swing that faded
   Shares are said in words: "less than half"/"about half"/"more than half"
   for what lasted, the nearest simple fraction for what faded. */
function horizonNote(H, E, today) {
  if (!H || !E || !E.date || !today) return null;
  var DAY = 86400000, MONTH = 30.44;
  var days = Math.round((Date.parse(E.date + "T00:00:00Z") - Date.parse(today + "T00:00:00Z")) / DAY);
  if (!(days >= 0)) return null;
  var plural = function (n, w) { return n + " " + w + (n === 1 ? "" : "s"); };
  var lead;
  if (E.announced) {
    lead = days >= 14 ? "The election is in " + plural(Math.round(days / 7), "week") + "."
      : days >= 2 ? "The election is in " + days + " days."
      : days === 1 ? "The election is tomorrow." : "The election is today.";
  } else {
    var mo = Math.round(days / MONTH);
    lead = mo >= 2 ? "The election is at most " + mo + " months away."
      : days >= 14 ? "The election is at most " + plural(Math.round(days / 7), "week") + " away."
      : days >= 2 ? "The election is at most " + days + " days away."
      : days === 1 ? "The election is tomorrow at the latest." : "The election is today.";
  }
  var m = Math.round(days / MONTH), since = "Since " + H.firstYear + ", ";
  var lasted = function (k) { return k < 0.45 ? "less than half" : k <= 0.55 ? "about half" : "more than half"; };
  var fraction = function (x) {
    var F = [[1 / 5, "a fifth"], [1 / 4, "a quarter"], [1 / 3, "a third"], [2 / 5, "two-fifths"], [1 / 2, "half"], [3 / 5, "three-fifths"], [2 / 3, "two-thirds"], [3 / 4, "three-quarters"]];
    var best = F[0];
    for (var i = 1; i < F.length; i++) if (Math.abs(F[i][0] - x) < Math.abs(best[0] - x)) best = F[i];
    return "about " + best[1];
  };
  var band, body;
  if (m > H.signal) {
    band = "none";
    body = "History shows that polls conducted this far out have little predictive value. " + since + "the swing implied by polling at this stage has not been significantly correlated with the swing at the election.";
  } else if (m > H.raw) {
    band = "partial";
    body = "Polls this far out partly predict election results. " + since + lasted(H.partialK) + " the swing they’ve implied has lasted to the election.";
  } else {
    band = "close";
    var pts = Math.round(H.closeMiss);
    body = "Polls this close to the election have missed the result by about " + plural(pts, "point") + " on average. Even so, " + fraction(1 - H.closeK) + " of the swing they’ve implied has faded by the election.";
  }
  /* the working: the test behind the claim, with this month's own figures */
  var row = H.months[Math.min(m, H.months.length - 1)];
  var fmt = function (x, d) { return x.toFixed(d); };
  var pTxt = row.pSwing < 0.001 ? "p < 0.001" : "p = " + fmt(row.pSwing, row.pSwing < 0.01 ? 3 : 2);
  /* the correlation in words: strength by |r| (under 0.3 weak, under 0.5 moderate, else strong),
     significance by p < .05, joined by "but" where they pull apart */
  var words = ["", "", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
  var ar = Math.abs(row.rSwing), sig = row.pSwing < 0.05;
  var strength = (ar < 0.3 ? "weak" : ar < 0.5 ? "moderate" : "strong") + (row.rSwing < 0 ? " negative" : "");
  var verdict = strength + (sig ? (ar < 0.3 ? " but" : " and") + " statistically significant" : (ar < 0.3 ? " and" : " but") + " not statistically significant");
  var how = "Tested on the " + H.elections + " federal elections from " + H.firstYear + " to " + H.lastYear + ", using the polls’ implied two-party-preferred (2PP) vote (calculated from the polls’ primary votes and the preference flows at the last election)."
    + " For each whole number of months before election day, polls dated within a month either side (a two-month window) were averaged, and that estimate was compared with the eventual result."
    + " The polls’ swing from the last election is significantly correlated with the swing recorded at the next election (p < 0.05) only within about " + H.signal + " months of election day."
    + " However, the polls’ 2PP estimates consistently outperform a baseline forecast of no change from the last election only in the final " + (H.raw === 1 ? "month" : (words[H.raw] || H.raw) + " months") + "."
    + (row.m === 0 ? " In the final month" : " At " + plural(row.m, "month") + " out") + ", the correlation is " + verdict + " (r = " + fmt(row.rSwing, 2) + ", " + pTxt + "; n = " + row.n + ").";
  return { band: band, days: days, lead: lead, body: body, how: how };
}
if (typeof module !== "undefined") module.exports = { horizonNote: horizonNote };
