# State and Senate results, 1943 to 2001

What the polls table's election row opens to, for the elections the AEC's downloads
(2004 on, `data/primary-history.json`, `data/2pp-history.json`) do not reach.
`node .build/election-state-results.mjs` turns these files into
`data/election-state-results.json`; only `.build/dawn/election-refs.mjs` reads that, so
nothing here can move another page.

From 2004 the row's figures are `data/primary-history.json`'s, which leaves out a party under 4%.
The same script adds One Nation's share at any size, House and Senate, from the AEC files in
`.build/aec-flow-src/fpv/`, so that a party with a column in a term's polls always has its figure
in that term's count. In 2007, for example, it won 32,650 votes, 0.26%.

- `house-votes.csv`, `senate-votes.csv`: first preference votes by party and state.
- `state-2pp.csv`: Labor's share of the two-party vote by state. `estimate` before 1983,
  when preferences were not all counted; `count` from 1983. None exists for 1943 or 1946.

## Source

Stephen Barber, *Federal election results 1901–2010* (Parliamentary Library, research paper 6,
2011–12), read 24 December 2026 at
<https://prsa.org.au/federal_elections_to_2010_parl_library.pdf>: Senate pages 77 to 99,
two-party votes pages 137 and 138. The House tables were read from the same paper and its later
editions on aph.gov.au (to 2013 and to 2016), whose pages have since been taken down. The paper's
licence is non-commercial and bars altered copies, so the figures are here and the paper is not.

Joint Senate tickets and the parties on them are one row here (`LP-CP` and so on), as the paper's
own national column has them.

## Five misprints put right

Every table adds up down its columns and across its rows, except for one cell in each of these,
where both sums give the same other figure:

| Table | Cell | Printed | Used |
|---|---|---|---|
| House 1954 | Others, Qld | 24,598 | 24,596 |
| House 1961 | ALP, ACT | 17,144 | 17,114 |
| House 1980 | ALP, WA | 286,529 | 286,259 |
| House 1980 | Democrats, Tas | 3,722 | 3,732 |
| Senate 1951 | Formal, Tas | 140,108 | 140,208 |

## Checked against

- House 1983 to 1990: the per-seat counts in `.build/aec-flow-src/psephos/`. House 1993 to 2001:
  the AEC's candidate files (`hcands-*.txt`). Every state's formal vote, Labor, Coalition,
  Democrats and DLP agree to the vote (`.build/test-election-state-results.mjs`).
- House 1943 to 1980: fourteen state tables and the 1954 and 1955 national ones in the Australian
  Politics and Elections Archive (australianelectionarchive.com), which cites Hughes and Graham's
  handbook and an earlier edition of the paper, so it is only partly independent. Twelve of the
  fourteen agree to the vote. Victoria 1943 gives the Country Party 26,479 more, votes the paper
  has in Others. WA 1980 gives the National Country Party 8,915 more, the breakaway National
  Party's, which the paper has in Others. For 1954 nationally it prints the Liberals 11,000 lower, but its own six state tables
  add up to the paper's 1,756,808.
- Senate: national totals in Wikipedia's election tables, and its state tables for 1980 to 1990.

## The site's national figures put right, 24 December 2026

| Election | Was | Now | Why |
|---|---|---|---|
| 1954 | L/NP 47.57, ALP 50.07 | 47.07, 50.03 | The old pair came from a table whose votes add up to 4,527,651. The formal vote was 4,557,288, which is also what the AEC's votes cast less the recorded 1.35% informal gives. |
| 1987 | L/NP 45.90, ALP 45.90 | 46.08, 45.83 | The old table gives Labor 6,100 votes too many and the Nationals 5,708 too few, against the 148 seat counts, and leaves out the NT Nationals' 10,273. |
| 2010 | L/NP 43.32 | 43.61 | The old figure leaves out the WA Nationals' 43,101, which the site counts in every other year. The AEC's file gives 5,408,630 of 12,402,363. |

L/NP takes in every party the AEC or the paper counts as Liberal, National or Country Liberal,
whether or not it sat with the Coalition. Without the NT Nationals 1987 would be 45.97.

## Party groups

As on the rest of the page: L/NP is the Liberal and Country or National parties, the CLP, and in
1943 the UAP and its state allies (LCL, Country-National, Nationalist-Country). The Queensland
Country Party of 1943, a rival to the Country-National organisation, is in Others. DLP takes in
the Anti-Communist Labor Party (1955) and, as the paper has it, the Queensland Labor Party.
Until 1963 the national House line is the six states': the site's own record leaves the
territories out then, because their members had no full vote in the House.
