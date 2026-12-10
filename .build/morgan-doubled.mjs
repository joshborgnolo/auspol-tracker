/* The upstream "F2F Morgan" series from 4 July 1998 to September 2004 copies the series
   already filed as "Morgan" (face-to-face by then) with the Nationals counted twice in
   the Coalition: its shares add to about 103. assimilate-morgan-both-modes.mjs skips the quarantined
   rows; this keeps the general aeforecasts importer from filing them under "Morgan". */
export const doubledMorgan = (firm, date) => firm === "F2F Morgan" && date >= "1998-07-04" && date <= "2004-12-31";
