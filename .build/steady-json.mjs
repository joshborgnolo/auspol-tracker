/* steady-json.mjs – JSON.stringify for generated files, with every figure
   written to nine significant digits.

   Exponentials and logs differ in their last digits between the owner's Mac and
   the Linux machines the updaters run on. Written out in full, the same data
   therefore gave different files on each, the files' hashed names changed with
   them, and every build elsewhere rewrote a dozen untouched pages (measured
   23 Dec 2026: all the differences lay past the ninth digit). Nothing on the
   site shows more than a few digits. Whole numbers are never touched. */
export const steady = (value, { space } = {}) => JSON.stringify(value,
  (k, v) => (typeof v === "number" && Number.isFinite(v) && !Number.isInteger(v) ? Number(v.toPrecision(9)) : v), space);
