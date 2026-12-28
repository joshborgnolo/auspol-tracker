# National direction by group

The mood page's opening figures and its direction chart can be read among one group of voters. A group's right, wrong
and unsure are all voters' figures with the group's own gap added, and the gap comes from every poll that prints the
question by group. The method is at the top of `.build/newtracker/direction-groups.mjs`.

| Pollster | Groups | Store | Filed by |
|---|---|---|---|
| Essential | men, women, three ages, every poll | `data/essential-direction-groups.json` | its updater |
| Freshwater Strategy | sex, age, income, state and vote, every poll with a workbook | `data/freshwater-direction-groups.json` | `.build/direction-groups-update.mjs`, daily at 11:40 am Sydney |
| RedBridge/Accent | sex, generation, education, place, housing, vote and more, every poll with a report | `data/redbridge-direction-groups.json` | its updater |
| Roy Morgan | men and women, and voters by party, in some releases (August and September 2026) | `data/roymorgan-direction-groups.json` | its updater |

SEC Newgate, Spectre Strategy, Ipsos and McKinnon print this question for all voters only. `data/sec-direction-states.json` is
SEC Newgate's other question, whether people's own **state** is heading in the right direction: never read it as the
nation's direction by state.

## Which groups are offered

A group is on the menu when two pollsters have asked it this term, either share is known to within 4.5 points of all
voters' at the group's own level, and the pollsters don't plainly disagree. It joins or leaves by itself. On 28 December 2026: men, women, 18–34,
35–54, 55+, and Labor's, the Coalition's and One Nation's voters. The Greens' voters have three pollsters but a margin of 5
points. States wait for a second pollster beside Freshwater; generation, education, place, housing and language
for a second beside RedBridge/Accent.

## Voters by party

A party's voters are the people who told that poll they'd vote for it, so the crowd changes over a term; the chart's note says
so. Tables by how people voted at the last election (Freshwater's to January 2026) are other people and never join. The
parties are fitted apart from the other groups, because their gaps are many times wider. Roy Morgan prints the wrong share
alone for every party but Labor: it is read as a balance through the group's own unsure share, and not at all for One Nation's
voters, where wrong leaves almost nobody. RedBridge's two Coalition rows (to May 2026) are joined at its own split of the vote.
With one pollster left out, the others missed a party's balance by 0.23 against 1.08 with no gap at all. A row of a table
by vote that nobody has placed is named by the daily update: add it to `VOTE` in `.build/newtracker/direction-groups.mjs`.

## A new poll

`direction-groups-update.mjs` fails the daily crosstabs job when a poll on the site still has no tables by group 10 to 14
days after fieldwork. A poll whose tables a person has to fetch goes in its `WAITING` list, so the job keeps trying without failing:
Freshwater's of 26 August 2026 is there, because its site gives the job a web page in place of the workbook. A Freshwater poll's row in `polls.json` is entered by hand: link its workbook in `url` and the
tables are fetched and read from there. A figure on file never changes by itself; `node .build/freshwater-direction-groups.mjs --accept`
takes a pollster's correction. A new pollster needs a store and a line in `pollsOf` (`.build/newtracker/direction-groups.mjs`),
in `EVERY_POLL` if it prints groups every time, and in `.build/test-mood-direction-groups.mjs`.
