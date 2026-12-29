# Polls of one state or a few seats

Seven polls that asked about the federal leaders but interviewed voters in one state, or in a few
seats, only. They sat in the national leader ratings for 2022 to 2025 (`cycleApproval["2022"]` in
`data/polls.json`) until 26 December 2026, when Josh asked for five of them to come out and for a record
of what each one polled. The other two, RedBridge/Accent's of February 2025, followed the next day, and on
28 December he had them taken out of that term's voting polls (`cyclePolls["2025"]`) as well, which moved
the term's lines by no more than 0.24 of a point (the Coalition's, in February 2025). On
30 December he chose to list such voting polls after all, labelled with where they sampled and used in nothing
national (`cycleScope`, see [polls.md](polls.md)), so those two waves are back in `cyclePolls["2025"]` with the
track's other four. Their leader ratings stay out.

This is that record. Nothing builds from it, and `.build/test-state-seat-leader-polls.mjs` fails if any of the
seven goes back into the national ratings, or into the voting polls without its label.

| Pollster | Fieldwork | Voters polled | Sample | Albanese | Dutton | Preferred PM (Albanese, Dutton) | Filed as | Source |
|---|---|---|---|---|---|---|---|---|
| Freshwater | 13 to 16 October 2022 | New South Wales | 1,042 | 50 favourable, 26 unfavourable: +24 | 33 favourable, 34 unfavourable: -1 | not on file | 2022-10-16 | [Poll Bludger](https://www.pollbludger.net/2022/10/18/freshwater-strategy-54-46-to-labor-in-new-south-wales/) |
| RedBridge | 4 to 16 October 2024 | Queensland | 2,315 | 34 favourable, 53 unfavourable: -19 | 39 favourable, 42 unfavourable: -3 | not on file | 2024-10-16 | [Poll Bludger](https://www.pollbludger.net/2024/10/29/morgan-50-5-49-5-to-labor-open-thread/) |
| RedBridge/Accent | 4 to 11 February 2025 | 20 key seats across the country, wave 1 of its Key Seat Campaign Track | 1,002 | net -16 | net -11 | not on file | 2025-02-11 | [Accent Research](https://www.accent-research.com/projects/federal-election-key-seat-campaign-track%3A-wave-1) |
| RedBridge/Accent | to 25 February 2025 | The same 20 key seats, wave 2 | 1,004 | net -13 | net -4 | not on file | 2025-02-25 | [Accent Research](https://www.accent-research.com/projects/federal-election-key-seat-campaign-track%3A-wave-2--) |
| Freshwater | 5 to 7 March 2025 | Six seats held by independents: Wentworth, Warringah and Mackellar (Sydney), Goldstein and Kooyong (Melbourne), Curtin (Perth) | 830 | not on file | not on file | 39, 39 | 2025-03-07 | [Poll Bludger](https://www.pollbludger.net/2025/03/13/federal-polls-morgan-freshwater-teal-seats-poll-open-thread/) |
| DemosAU | 17 to 21 March 2025 | Victoria | 1,006 | not on file | not on file | 40, 37 | 2025-03-21 | [DemosAU](https://demosau.com/news/victorian-poll/) |
| DemosAU | 24 to 26 March 2025 | New South Wales | 1,013 | not on file | not on file | 39, 38 | 2025-03-29 | [DemosAU](https://demosau.com/news/nsw-poll-march-2025/) |

"Filed as" is the date the row carried. DemosAU's New South Wales poll was filed three days after its
fieldwork ended.

What the two RedBridge/Accent waves found on the vote, in those 20 seats, as it was filed:

| Filed as | Labor | Coalition | Greens | Others | Two-party, Labor to Coalition |
|---|---|---|---|---|---|
| 2025-02-11 | 33 | 43 | 12 | 12 | 48 to 52 |
| 2025-02-25 | 34 | 41 | 12 | 13 | 49.5 to 50.5 |

Another leader poll like these belongs here, not in the national ratings: add its row to the table and the
test covers it.
