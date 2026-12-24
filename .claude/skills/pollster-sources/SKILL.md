---
name: pollster-sources
description: Who published or commissioned each pollster's federal polls, period by period, and where the original or the best second-hand report can be read (Trove, Google's newspaper scans, ProQuest, NewsBank, EBSCO, the Wayback Machine, pollsters' own sites). Use before looking for a poll's original report, a missing client, or fieldwork dates or a sample size that only the report gives.
---

# Where to find a poll's original report

1. Look up the pollster and fieldwork date in `data/pollster-sources.csv`. It has one row per pollster and period:
   who published the polls, where the original is, whether it is free, and the best second-hand source if it isn't.
   `site_names` holds the name the site prints on a poll, from `houseName()` in `.build/dawn/poll-heading.mjs`.
2. Check what is already saved before searching anywhere: the poll's own links, `.build/poll-articles/`
   (a folder a pollster; its README says how to add a scan), `data/historical-polls/`, `archives/`, and `data/trove-poll-articles.csv` (every Trove article naming a pollster).
3. Then use the table below. It was checked on 23 December 2026.

## What each archive holds

| Archive | Access | What it has | What it lacks |
|---|---|---|---|
| Trove | Free | The Canberra Times 1926–1995; Papua New Guinea Post-Courier 1969–81; Tribune 1939–91; The Bulletin to 25 December 1984; the Gallup Poll's six newspapers to 1954 | Most papers after 1954. Trove labels The Herald and The Sun News-Pictorial "to 1966", but both stop at 1954 |
| Google News Archive | Free page scans, poor search | [The Age](https://news.google.com/newspapers?nid=MDQ-9Oe3GGUC) and [The Sydney Morning Herald](https://news.google.com/newspapers?nid=lL5f5cZgq8MC), with The Sun-Herald on Sundays, to 31 December 1989 | Many issues: it has about 40–90% of a year's, fewest after 1976 for The Age and after 1983 for the Herald |
| Sydney Morning Herald Archive | Library login, page images | [Every issue of the Herald and The Sun-Herald](https://www.slq.qld.gov.au/eresources/sydney-morning-herald-archives), 1955 – February 1995 | Its site was down on 23 December 2026, and the State Library of NSW has replaced it with ProQuest |
| Newspapers.com | Subscription, page images | The Age to 2000; The Sydney Morning Herald, with The Sun-Herald, to 2002. `data/newspapers-coverage-audit.md` lists what has been searched | Every other paper after 1954 |
| ProQuest Historical Newspapers | Library login, page images | The Age 1854–2000; The Sydney Morning Herald to 2000, 2006–08, and from 2015 | The Australian, The Bulletin, Time |
| NewsBank | Library login, mostly text | The Sydney Morning Herald from 1987 or earlier; The Australian Financial Review 1987–; The Age 1991–; The Australian 1998–; Herald Sun 1999– | Page images before recent years |
| ProQuest Newsstream | Library login, text | The Age and The Sydney Morning Herald 1996–; The Australian from 1996 or 2001 (libraries' guides differ); Herald Sun, The Courier-Mail, and The Daily Telegraph 2001– | Anything earlier |
| EBSCO Australia/New Zealand Reference Centre | Library login (some council libraries have it), text | The Bulletin 1997 – February 2008; Time's Australian edition 1996– | Both magazines before those dates |
| Wayback Machine | Free | Roy Morgan's releases from 1997; Newspoll's site 1998–2020; Galaxy's 2005–19; ReachTEL's blog; Essential's PDF reports | It refuses rapid requests: go slowly and retry |
| National Library of Australia | In print; takes scan orders | [Every Gallup finding](https://catalogue.nla.gov.au/catalog/1383334), 1941–73; [every Morgan Gallup finding](https://catalogue.nla.gov.au/catalog/2889505), 1973 – April 1992; [Morgan's later findings](https://catalogue.nla.gov.au/catalog/2676472); [The Age's reprints of its Age Poll articles](https://catalogue.nla.gov.au/catalog/618549) | |
| University of Melbourne Archives | Reading room | [Saulwick's full tables](https://archives.library.unimelb.edu.au/nodes/view/70659), 1971–2000 | |
| Australian Data Archive | Some files open, others by request | Answer files for Gallup surveys, some of 1943–68 and most of 1975–87: `.build/gallup-issues-src/datacite.json` | Published figures |

Not online anywhere we have found: The Australian before the mid-1990s, The National Times, The Bulletin 1985–96,
Time before 1996, and the Gallup Poll's newspapers from 1955 to the 1990s, except The Sun-Herald.

The Sun-Herald was an authorised first printing of the Gallup Poll. To open one date in Google's scans, use
`https://news.google.com/newspapers?nid=lL5f5cZgq8MC&dat=19661120&printsec=frontpage`; a 404 means it lacks that issue.
Its list of issues shows only some of each month.
`data/sun-herald-gallup.json` holds the thirty voting reports of 1958–73 already read, each with its page link and
figures. Pages 1–9 of about 430 of the 654 Sundays held have been searched; the rest, mostly months with no poll on the
site, have not. Google refuses a fast reader: about one page image every three seconds was let through.

## Working in a library's databases

- The user signs in. Never enter their login.
- Read one search or article at a time, and agree the size of a big job with the user first. Libraries suspend
  accounts for bulk access.
- In the CSV, give the paper, date, and page. A library's own login address works for nobody else, and the test refuses it.
- `.matilda/skills/auto-skill-newsbank-chrome-search-protocol/` and `.matilda/skills/auto-skill-auspol-trove-archive/`
  have the working steps.

## Keeping the CSV right

- Edit the CSV when a pollster changes publisher, a new pollster appears, or you find a better source. Close the old
  row's `to` date and start a new row; `from` and `to` are fieldwork dates.
- Every claim needs its page or file in `evidence`. Where nothing settles it, write "Not established".
- Run `node .build/test-pollster-sources.mjs`. It fails if a past poll falls in no row or in two, and warns about this
  term's polls that need one.
