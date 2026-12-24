/* What the 25 December 2026 review of the Morgan Gallup leader ratings changed, and why.
   data/bulletin-leader-approval.csv is read from The Bulletin's OCR by
   .build/imports/extract-bulletin-gallup.mjs, one row for each label it finds. A label printed
   wrongly, or with its year left off, therefore made a second copy of a survey already filed.
   The extractor applies this list to what it reads; test-later-gallup-sources.mjs checks the
   list, and every rating on the site, against the saved Bulletin pages.
   `date` is the row the label made; `sameAs` is the survey it really was. */

const FEB_1979 = "The table of 13 February 1979 heads its 1978 rows with '1978' on a line the OCR split, so they were read as 1976.";
export const NOT_A_WAVE = [
  // 1978's ratings, filed two years early
  { date: "1976-02-04", role: "pm", sameAs: "1978-02-04", why: FEB_1979 },
  { date: "1976-08-12", role: "pm", sameAs: "1978-08-12", why: FEB_1979 },
  { date: "1976-08-19", role: "pm", sameAs: "1978-08-19", why: FEB_1979 },
  { date: "1976-10-28", role: "pm", sameAs: "1978-10-28", why: FEB_1979 },
  { date: "1976-11-11", role: "pm", sameAs: "1978-11-11", why: FEB_1979 },
  { date: "1976-11-25", role: "pm", sameAs: "1978-11-25", why: FEB_1979 },
  { date: "1976-12-09", role: "pm", sameAs: "1978-12-09", why: FEB_1979 },
  // the same slip in other issues
  { date: "1979-02-04", role: "pm", sameAs: "1978-02-04", why: "'1978 Jan 28,' and 'Feb 4' are on two lines; the second was read as 1979." },
  { date: "1979-02-04", role: "opposition", sameAs: "1978-02-04", why: "'1978 Jan 28,' and 'Feb 4' are on two lines; the second was read as 1979." },
  { date: "1976-12-13", role: "pm", sameAs: "1975-12-13", why: "The issue of 18 December 1976 opens its table with the 1975 election-day rating, 'Dec 13', and no year; the next issue prints 'Dec 13, 1975'." },
  { date: "1976-12-13", role: "opposition", sameAs: "1975-12-13", why: "The issue of 18 December 1976 opens its table with the 1975 election-day rating, 'Dec 13', and no year; the next issue prints 'Dec 13, 1975'." },
  // misprinted labels
  { date: "1976-03-29", role: "pm", sameAs: "1976-03-20", why: "'Mar 13, 29' is a misprint of 'Mar 13, 20'." },
  { date: "1977-01-24", role: "pm", sameAs: "1977-01-22", why: "One issue prints 'Jan 17,24'; sixteen others print 'Jan 15,22' with the same figures." },
  { date: "1977-01-24", role: "opposition", sameAs: "1977-01-22", why: "One issue prints 'Jan 17,24'; fourteen others print 'Jan 15,22' with the same figures." },
  { date: "1977-03-06", role: "pm", sameAs: "1977-03-05", why: "'Feb 26, Mar 6' is a misprint of 'Feb 26, Mar 5', as the table beside it prints." },
  { date: "1977-10-29", role: "pm", sameAs: "1977-10-30", why: "'October 29' is the weekend later issues print as 'Oct 29,30'." },
  { date: "1977-11-15", role: "opposition", sameAs: "1977-11-13", why: "'1977 November' in later summaries is Whitlam's rating of 12 and 13 November. It was filed under Hayden, who was not yet leader." },
  { date: "1978-01-14", role: "opposition", sameAs: "1978-01-21", why: "'January 14,' lost its second date, 21." },
  { date: "1980-01-09", role: "opposition", sameAs: "1980-01-19", why: "'Jan 12,9' is a misprint of 'Jan 12,19'." },
  { date: "1980-02-03", role: "pm", sameAs: "1980-02-02", why: "'Jan 26, 28- Feb 2, 3' gives both days of each weekend that other issues print as 'Jan 26, Feb 2'." },
  { date: "1982-06-20", role: "pm", sameAs: "1982-06-19", why: "'June 12, June 20' is the survey other issues print as 'June 12,19'." },
  { date: "1983-08-14", role: "opposition", sameAs: "1983-08-13", why: "'Aug 6/7 & 13/14' gives both days of each weekend printed elsewhere as 'August 6/13'." },
  { date: "1984-04-17", role: "opposition", sameAs: "1984-04-07", why: "'Mar 31/Apr 17' is a misprint of 'Mar 31/Apr 7'." },
  { date: "1984-10-06", role: "opposition", sameAs: "1984-10-07", why: "'Oct 6/6' is a misprint of 'Oct 6/7'." },
  { date: "1984-10-12", role: "pm", sameAs: "1984-10-21", why: "'Oct 20/12' is a misprint of 'Oct 20/21'." },
  // one survey, its figures worked out twice
  { date: "1974-08-15", role: "opposition", sameAs: "1974-08-07", revised: true, why: "The issue of 31 August 1974 calls the month's one survey 'Mid Aug' (Snedden 37/42/21); the September and October tables call it early August (38/42/20)." },
  { date: "1977-08-20", role: "pm", sameAs: "1977-08-27", revised: true, why: "'Aug 13,20' was printed on 3 September 1977. A week later the paper split it at the Budget, into 'Aug 13' and 'Aug 20,27', and dropped it from later tables; both are filed, so this counted the same interviews twice." },
  { date: "1977-08-20", role: "opposition", sameAs: "1977-08-27", revised: true, why: "'Aug 13,20' was printed on 3 September 1977. A week later the paper split it at the Budget, into 'Aug 13' and 'Aug 20,27', and dropped it from later tables; both are filed, so this counted the same interviews twice." },
];

/* Whitlam's and Snedden's ratings of late July 1974 are one survey (17 August 1974 prints 'Late July' for both). */
export const MOVED = [{ from: "1974-07-15", date: "1974-07-24", role: "opposition", label: "Late July", first_issue: "1974-08-17", issue: "nla.obj-1340002835" }];

/* Printed beside a rating already filed, but missed by the OCR reader. */
export const FILLED = [
  { date: "1975-01-15", leader: "whitlam", role: "pm", approve: 39, disapprove: 48, undecided: 13, label: "Jan 75", basis: "month", first_issue: "1975-03-08", issue: "nla.obj-1381695996" },
  { date: "1975-02-08", leader: "whitlam", role: "pm", approve: 40, disapprove: 48, undecided: 12, label: "Feb 1,8", basis: "printed", first_issue: "1975-03-08", issue: "nla.obj-1381695996" },
  { date: "1975-02-22", leader: "whitlam", role: "pm", approve: 41, disapprove: 46, undecided: 13, label: "Feb 15,22", basis: "printed", first_issue: "1975-03-08", issue: "nla.obj-1381695996" },
  { date: "1975-06-14", leader: "fraser", role: "opposition", approve: 45, disapprove: 21, undecided: 34, label: "June 7,14", basis: "printed", first_issue: "1975-08-02", issue: "nla.obj-1442880036" },
  { date: "1975-07-06", leader: "fraser", role: "opposition", approve: 52, disapprove: 17, undecided: 31, label: "July 5,6", basis: "printed", first_issue: "1975-08-02", issue: "nla.obj-1442880036" },
  { date: "1978-09-02", leader: "hayden", role: "opposition", approve: 48, disapprove: 24, undecided: 28, label: "Aug 26, Sept 2", basis: "printed", first_issue: "1978-10-10", issue: "nla.obj-1589770088" },
  { date: "1978-09-16", leader: "hayden", role: "opposition", approve: 45, disapprove: 24, undecided: 31, label: "Sept 9, 16", basis: "printed", first_issue: "1978-10-10", issue: "nla.obj-1589770088" },
  { date: "1981-12-19", leader: "hayden", role: "opposition", approve: 39, disapprove: 35, undecided: 26, label: "Dec 12,19", basis: "printed", first_issue: "1982-04-27", issue: "nla.obj-1310753276" },
];

/* Tables that disagree: the source is the first issue to print the figures we file. The row's own
   first issue can print others, or, in April 1974, a different survey. */
export const FIRST_PRINTED = [
  { date: "1974-04-15", role: "pm", first_issue: "1974-07-06", issue: "nla.obj-1340002650" }, // 27 April 1974 prints an earlier survey, 47/39/14
  { date: "1974-04-15", role: "opposition", first_issue: "1974-07-06", issue: "nla.obj-1340002650" }, // and 33/46/21
  { date: "1982-01-30", role: "pm", first_issue: "1982-04-27", issue: "nla.obj-1310753276" }, // 30 March 1982 prints 38/46/17, which makes 101
  { date: "1983-08-21", role: "opposition", first_issue: "1983-10-11", issue: "nla.obj-1453497372" },
  // Both issues of April 1978 print 39/16/45. In October that became 38/16/45, which makes 99, and from January 1979 38/16/46.
  { date: "1978-02-04", role: "opposition", approve: 39, disapprove: 16, undecided: 45, first_issue: "1978-04-04", issue: "nla.obj-1551206409" },
];

/* The person, where a later summary's heading named the next leader. */
export const LEADER = [{ date: "1977-12-04", role: "opposition", leader: "whitlam" }];

/* The CSV's rows (objects keyed by its header) with the list applied. Safe to run twice. */
export function correctBulletinRows(rows) {
  const drop = new Set(NOT_A_WAVE.map((x) => `${x.date}|${x.role}`));
  let out = rows.filter((r) => !drop.has(`${r.date}|${r.role}`)).map((r) => {
    const m = MOVED.find((x) => x.from === r.date && x.role === r.role), l = LEADER.find((x) => x.date === r.date && x.role === r.role);
    if (m) r = { ...r, date: m.date, label: m.label, date_basis: "late", first_issue: m.first_issue, issues: [...new Set([m.issue, ...r.issues.split(" ")])].join(" ") };
    const p = FIRST_PRINTED.find((x) => x.date === r.date && x.role === r.role);
    if (p) r = { ...r, first_issue: p.first_issue, ...(p.approve == null ? {} : { approve: p.approve, disapprove: p.disapprove, undecided: p.undecided, net: p.approve - p.disapprove, agreeing: 2 }) };
    return l ? { ...r, leader: l.leader } : r;
  });
  const have = new Set(out.map((r) => `${r.date}|${r.role}`));
  for (const f of FILLED) if (!have.has(`${f.date}|${f.role}`)) out.push({
    date: f.date, leader: f.leader, role: f.role, approve: f.approve, disapprove: f.disapprove, undecided: f.undecided, net: f.approve - f.disapprove,
    printings: 1, agreeing: 1, disputed: 0, date_basis: f.basis, label: f.label, first_issue: f.first_issue, issues: f.issue,
  });
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.leader.localeCompare(b.leader));
}
