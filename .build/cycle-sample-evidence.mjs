/* Read only numbers and date ranges explicitly printed in a wave's source.
   No effective n is calculated from raw n, weighted n, efficiency or a MoE. */
const flat = (s) => String(s || "").replace(/\s+/g, " ").trim();
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dayIso = (year, month, day) => `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
function dateEndOf(s) {
  const m = s.match(/(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]+)\s+(\d{4})/i);
  if (!m) return null;
  const mo = MONTHS.findIndex((x) => x.toLowerCase() === m[2].slice(0, 3).toLowerCase());
  return mo < 0 ? null : { iso: dayIso(Number(m[3]), mo + 1, Number(m[1])), month: mo + 1, year: Number(m[3]) };
}
export function fieldPeriodOf(text) {
  const label = text.match(/(?:fieldwork|conducted|interviewing)[\s\S]{0,170}/i)?.[0];
  if (!label) return null;
  const end = dateEndOf(label);
  if (!end) return null;
  // Accept 7–10 Dec, 30 Apr–1 May, 11 to 17 May, ordinal suffixes and
  // punctuation used by these public report tables.
  const re = /(\d{1,2})(?:st|nd|rd|th)?\s*(?:(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*)?\s*(?:-|–|to)\s*(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]+)\s+(\d{4})/i;
  const m = label.match(re);
  if (!m) return null;
  const sm = m[2] ? MONTHS.findIndex((x) => x.toLowerCase() === m[2].toLowerCase()) + 1 : end.month;
  const sy = sm > end.month ? end.year - 1 : end.year;
  return { start: dayIso(sy, sm, Number(m[1])), end: end.iso };
}
export function effectiveOf(text) {
  const lines = String(text).split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = flat(lines.slice(i, i + 4).join(" "));
    if (!/effective\s+(?:sample|number of|n\b)|effective\s+sample\s+size/i.test(line)) continue;
    if (/margin of error.*effective sample size|effective sample size.*margin of error/i.test(line)) continue;
    const m = line.match(/(?:effective\s+sample(?:\s+size)?|effective\s+number\s+of\s+(?:respondents|interviews))[^\d]{0,95}(\d[\d,]{2,})/i);
    if (!m) continue;
    const n = Number(m[1].replace(/,/g, ""));
    if (n > 20 && n <= 500000) return { n, quote: line };
  }
  return null;
}
export function sampleOf(text) {
  const lines = String(text).split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = flat(lines.slice(i, i + 3).join(" "));
    // Newspoll's regional-boost statement puts the total before its state-boost
    // paragraphs and before the printed "Sample size" label.
    const m = line.match(/\b(?:sample\s+size|total\s+sample\s+n|respondents|interviews\s+(?:conducted|completed))[^\dn%]{0,75}(\d[\d,]{2,})\s*(?:australian|electors|respondents|adults|\b|$)/i)
      || line.match(/(\d[\d,]*)\.\s+extra\s+interviews[\s\S]+?\bsample\s+size\b/i);
    if (!m) continue;
    const n = Number(m[1].replace(/,/g, ""));
    if (n > 50 && n < 500000) return { n, quote: line };
  }
  return null;
}
export function sampleEvidenceOf(text) {
  const sample = sampleOf(text), sampleEff = effectiveOf(text);
  return {
    ...(sample ? { sample: sample.n, sampleQuote: sample.quote } : {}),
    ...(sampleEff ? { sampleEff: sampleEff.n, sampleEffQuote: sampleEff.quote } : {}),
  };
}
export function essentialPeriodRow(text, link) {
  if (!link?.fieldStart || !link?.fieldEnd) return null;
  const iso = (s) => { const [y, m, d] = s.split("-").map(Number); return `${d}-${MONTHS[m - 1]}-${String(y).slice(2)}`; };
  const start = iso(link.fieldStart), end = iso(link.fieldEnd);
  for (const line of String(text).split(/\r?\n/).map(flat).filter(Boolean)) {
    if (!(line.startsWith(start + " " + end) || line.includes(" " + start + " " + end + " "))) continue;
    const m = line.match(/\b(\d[\d,]*)\s+\S+%\s+(\d[\d,]*)\s+(?:[-+−±±][\d.]+)%/);
    if (m) return { n: Number(m[2].replace(/,/g, "")), quote: `Essential exact-period row: ${start} to ${end}: ${line}` };
  }
  return null;
}
