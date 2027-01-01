/* poll-term-files.mjs – the past terms' polls as the polls table reads them: a file for each term, so
   choosing one downloads that term and not all 32 (6.5 MB in one file until 24 Dec 2026). The terms
   before 1987 are a few kilobytes each and share one.

   The table never reads what is dropped here: the monthly lines behind the past terms' vote by group,
   the issue records' working notes, and the researchers' notes on a poll, whose reader's version is readerNote
   (data/poll-notes.json). The full record stays in .build/newtracker/assets/cycle-source.json. */
import { namesFor } from "../article-names.mjs";

const EARLY = 1987;
const UNREAD = ["adjudications", "sourceRefs", "sourceResolution", "canonicalElectionWaveId"];

export const RESEARCH = ["sourceNote", "sampleEffNote"];
const forReaders = (rows) => rows.map((p) => Object.fromEntries(Object.entries(p).filter(([k]) => !RESEARCH.includes(k))));

export function tableTerm({ trove, demographics, issues, notes, ...term }) {
  for (const part of ["polls", "approval", "confidence"]) if (term[part]) term[part] = forReaders(term[part]);
  /* the newspaper articles this term's links open, by name: "The Age, 8 October 1977, page 1" (shared/ledger-links.mjs) */
  const hrefs = JSON.stringify([term.polls, term.approval, term.direction, demographics, issues]).match(/https:[^"\\]+/g) || [], articles = namesFor(new Set(hrefs));
  return {
    ...term,
    ...(Object.keys(articles).length ? { articles } : {}),
    ...(issues ? { issues: issues.map((p) => Object.fromEntries(Object.entries(p).filter(([k]) => !UNREAD.includes(k)))) } : {}),
    ...(demographics?.sets ? { demographics: { sets: Object.fromEntries(Object.entries(demographics.sets).map(([dim, groups]) =>
      [dim, Object.fromEntries(Object.entries(groups).map(([group, series]) => [group, { dots: series.dots }]))])) } } : {}),
  };
}

/* [file stem, { year: term }], oldest first */
export function pollTermFiles(source) {
  const years = Object.keys(source).sort((a, b) => a - b), early = years.filter((y) => y < EARLY);
  const pick = (ys) => Object.fromEntries(ys.map((y) => [y, tableTerm(source[y])]));
  return [...(early.length ? [[`cycle-source.${early[0]}-${early.at(-1)}`, pick(early)]] : []),
    ...years.filter((y) => y >= EARLY).map((y) => [`cycle-source.${y}`, pick([y])])];
}
