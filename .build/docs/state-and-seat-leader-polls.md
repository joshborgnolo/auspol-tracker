# Leader polls of one state or a few seats

Seven polls that asked about the federal leaders but interviewed voters in one state, or in a few
seats, only. They sat in the national leader ratings for 2022 to 2025 (`cycleApproval["2022"]` in
`data/polls.json`) until 26 December 2026, when Josh asked for five of them to come out and for a record
of what each one polled. The other two, RedBridge/Accent's of February 2025, followed the next day. This
is that record. Nothing builds from it, and `.build/test-state-seat-leader-polls.mjs` fails if any of the
seven goes back into the national ratings.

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
fieldwork ended. The two RedBridge/Accent waves are still in the voting-intention list for that term
(`cyclePolls["2025"]`), where they count towards the national figures.

Another poll like these belongs here, not in the national ratings: add its row to the table and the
test covers it.
