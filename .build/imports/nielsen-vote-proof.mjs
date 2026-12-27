import { printedFigure } from "./newspoll-native-evidence.mjs";

const PRIMARY = /\bprimary(?:\s+vote(?:s)?|\s+support)\b|\bfirst[- ]preference|\bvoting intentions?\b|\bwould vote\b/i;
const PARTY = { alp: "(?:ALP|Labor(?:'s)?)", lnp: "(?:Coalition(?:'s)?|Liberal[- ]National)" };

// The sentence that shows a wave's primary figure for one major party.
export function nielsenPrimaryProof(text, field, value, equalMajors = false) {
  const proof = printedFigure(text, field, value);
  if (proof && proof.printed === value) {
    if (PRIMARY.test(proof.quote)) return proof.quote;
    if (equalMajors && /parties?[^.!?]{0,100}\b(?:even|tied)\b/i.test(proof.quote) && /Coalition|Labor/i.test(proof.quote) && !/two[- ]party/i.test(proof.quote)) return proof.quote;
  }
  // Reports often drop "per cent": "the Coalition primary vote has risen 3 points to 47".
  // Only a sentence about the primary vote counts, never a two-party one.
  const figure = new RegExp(`${PARTY[field]}[^.;!?]{0,80}?\\b(?:to|at|on)\\s+${value}(?!\\d|\\.\\d|-|\\s*points?\\b|\\s*to\\b)`, "i");
  const primary = text.split(/(?<=[.!?])\s+/).filter(sentence => /\bprimary\b|\bfirst[- ]preference/i.test(sentence) && !/two[- ]party|preferred/i.test(sentence));
  const named = primary.find(sentence => figure.test(sentence));
  if (named || field !== "lnp") return named || null;
  // "The Government is holding only 34 per cent of the primary vote, the Labor Party has 42":
  // the Government is the Coalition only where Labor has a figure of its own beside it.
  const government = new RegExp(`\\bGovernment(?:'s)?\\b[^.;!?]{0,80}?\\b(?:to|at|on|holding(?:\\s+only)?)\\s+${value}(?!\\d|\\.\\d|-|\\s*points?\\b|\\s*to\\b)`, "i");
  return primary.find(sentence => government.test(sentence) && /\bLabor\b(?!\s+Government)[^.;!?]{0,80}?\b\d{2}\b/i.test(sentence)) || null;
}
