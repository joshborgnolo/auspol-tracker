// The undecided share an APC methodology statement prints in its "How were
// undecided voters handled?" row, read off the pdftotext -layout text the
// statement passes cache under .build/sampleeff-src/.
//
// YouGov's statements fill that row in several ways, and only some carry a
// figure:
//   "Voters were given an option to select “Don’t know”, 8% selected this
//    option, and were excluded from final figures"         (News24, 3 Nov 2026)
//   "… “Don’t know”, the 9% who selected this option were excluded …"
//                                                         (News24, 15 Dec 2026)
//   "8% - excluded from the voting intention figures"      (Mar 2025)
//   "Undecided respondents who answered “don’t know” were asked a leaner
//    question … 7% were thus excluded …"                   (Public Data, Dec 2023)
//   "… “Don’t know” and were excluded from final figures"  (most waves: none)
//   "Forced choice. Undecided not an option" / "NA"        (none)
// A figure is taken only from that row, never estimated from the party
// shares, and a row with no figure reads as null (absent, not zero).
//
// basis: "leaner" when the row says the undecided were asked a leaner (the
// share still undecided after it), otherwise "first" (can't say, asked once)
// – the two questions the Decidedness panel keeps apart.

const LABEL = /How were undecided\s+voters(?:\s+handled\??)?/i;
// The APC template's other field labels: a line opening with one of these at
// the margin starts the next row.
const NEXT_FIELD = /^\s{0,4}(?:2PP calculation|Full question text|Positioning of voting|Source of online|Weighting method|Quotas and weighting|Margin of error|Effective sample|Is voting intention|Long Methodology|Short Methodology|Sample size|Target population|Mode of data|Fieldwork dates)/i;
const FOOTER = /\bABN\b|Pty\s+Ltd/i;
/* A left-column label in the two-column layout: margin text, a gap of three
   or more spaces, then the value column. The undecided row's own label wrap
   ("handled?") is not one; a margin line with no gap is a wrapped value
   (Newspoll's statements run the value straight after the label). */
const leftLabel = (line) => {
  if (NEXT_FIELD.test(line)) return true;
  const m = line.match(/^\s{0,4}(\S.*?)\s{3,}\S/);
  return !!m && !/^handled\??$/i.test(m[1].trim());
};
const marginText = (line) => /^\s{0,4}\S/.test(line);

/* The row's text, label removed. pdftotext puts the value in a right-hand
   column that can start on the label's line, wrap under it, or (the Dec 2023
   template) start a line or two above it; the row ends at a blank line or at
   the next left-column label ("2PP calculation method"). */
export function undecidedRow(txt) {
  const lines = String(txt).split("\n");
  const at = lines.findIndex((l) => LABEL.test(l));
  if (at < 0) return null;
  let a = at, b = at;
  // above the label: only value-column lines (indented, no margin text), and
  // never the page footer a row can sit under
  while (a > 0 && lines[a - 1].trim() && !marginText(lines[a - 1]) && !FOOTER.test(lines[a - 1])) a--;
  while (b + 1 < lines.length && lines[b + 1].trim() && !leftLabel(lines[b + 1]) && !FOOTER.test(lines[b + 1])) b++;
  // the label's own line keeps only what sits right of the label
  const row = lines.slice(a, b + 1).map((l, i) => (a + i === at ? l.replace(LABEL, " ") : l)).join(" ")
    .replace(/(^|\s)handled\?(?=\s|$)/i, " ")
    .replace(/\s+/g, " ").trim();
  return row || null;
}

/* { value, basis, quote } where the row prints one undecided share;
   { value: null, quote } where it prints none; { error } where it prints
   two different shares (ambiguous: never pick one); null with no row. */
export function parseUndecidedHandling(txt) {
  const quote = undecidedRow(txt);
  if (quote == null) return null;
  const pcts = [...new Set([...quote.matchAll(/(?<![\d.])(\d{1,2}(?:\.\d)?)\s?%/g)].map((m) => +m[1]))];
  if (!pcts.length) return { value: null, quote };
  if (pcts.length > 1) return { error: `more than one share in the undecided row: ${pcts.join(", ")}%`, quote };
  // the share has to be the undecided one: the row names "don't know",
  // "undecided" or "excluded", and the figure is a plausible share
  if (!/don.?t\s*know|undecided|exclu/i.test(quote)) return { error: "a share in the undecided row names no undecided answer", quote };
  const value = pcts[0];
  if (!(value > 0 && value < 40)) return { error: `undecided share ${value}% out of range`, quote };
  return { value, basis: /\blean(?:er|ing)\b/i.test(quote) ? "leaner" : "first", quote };
}
