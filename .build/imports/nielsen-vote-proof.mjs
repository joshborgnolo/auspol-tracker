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
  const figure = new RegExp(`${PARTY[field]}[^.;!?]{0,80}?\\b(?:to|at|on)\\s+${value}(?![\\d.]|\\s*-?\\s*(?:points?|to\\b|-))`, "i");
  return text.split(/(?<=[.!?])\s+/).find(sentence => /\bprimary\b/i.test(sentence) && !/two[- ]party|preferred/i.test(sentence) && figure.test(sentence)) || null;
}
