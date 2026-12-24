# Newspapers.com coverage audit

What was searched on newspapers.com for polls missing from `data/polls.json`, what was filed, and what is absent from the site. This audit is **not exhaustive**: newspapers.com search is page-level and loose, and several months below were checked by search counts alone, without opening every hit.

## Scope of the site

- Only **The Age** (to 2000) and **The Sydney Morning Herald** (to 2002) are Australian titles on newspapers.com for 1972 onward. Other Australian titles in its directory end by 1954, apart from The Australian (1824–48, 1878–88).
- The Bulletin, the Sun-Herald after 1954, The Australian after 1888 and the Australian Financial Review are not on the site. Morgan's Bulletin polls, Newspoll's own releases in The Australian, and ANOP's 1980 marginal-seat poll in the Financial Review cannot be reached here.
- No Australian pages from 2002 onward.

## Tests at the start of this audit

All of these exited 0 on `f1873526`: validate, build, check-asset-refs (and `--tree HEAD`), test-dawn, test-invariants, test-coverage, test-primary-history, test-2pp-history, test-vote-history-model, test-changelog, test-site-shell, test-downloads, test-historical-final-corrections, test-election-lean, test-demographic-gaps, test-trove-undecided, test-leaner-series, test-pollbludger, test-adjudicate, test-pv-recompute.

## Store activity by house, 1972–2002 (rows in `cyclePolls`)

Gaps are runs of more than 37 days between consecutive rows of the house. Long gaps are where a house did not poll or the paper did not print it.

| House | Rows | First | Last | Gaps over 37 days |
|---|---|---|---|---|
| Morgan | 777 | 1972-02 | 2002-12 | 11, all holiday breaks except 1972 (Feb–Apr, Apr–Jun) and 1972-11 to 1973-02 |
| Newspoll | 367 | 1985-11 | 2002-12 | 10, all January breaks except Jul–Aug 1987, Jun–Jul 1990, May–Jun 1991 |
| Saulwick | 152 | 1973-09 | 1994-11 | 46 (quarterly series; gaps are real between waves) |
| AGB McNair | 106 | 1990-02 | 1996-02 | 3, the large one 1990-03 to 1992-01 |
| ACNielsen | 61 | 1996-05 | 2001-11 | 19 (roughly bimonthly after 1997) |
| McNair Anderson | 18 | 1973-07 | 1987-07 | 12 (irregular) |
| Quadrant | 16 | 1988-11 | 1998-12 | 9 |
| Spectrum | 9 | 1983-02 | 1987-03 | 2 |
| ANOP | 6 | 1974-05 | 1983-02 | 3 |

## Searches run in this audit

| House and window | Search | Australian hits | Result |
|---|---|---|---|
| AGB McNair, 1990-04 to 1991-12 | `"AGB McNair"` | 74 matches, 10 listed | SMH 21 Nov 1990 p2 is a cosmetics story; Age 12 Mar 1991 p11 is a features page; pages 38–65 are TV-ratings sections and were not opened. No AGB McNair voting wave found. |
| McNair, Labor, Coalition, Hawke, 1990-04 to 1991-12 | all words | 3 matches (Age 12 Mar 1991 p11, Age 1 Nov 1990 p16, Age 1 Apr 1990 p14) | Only the first was opened; it is a media feature. |
| Saulwick, 1983-03 to 1984-06 | `Saulwick` | Age 2 Apr 1984 p10, SMH 10 Jan 1984 p35 | Age page is an AMA public-relations study quoting a Saulwick researcher, not a poll. SMH page is small print with no poll. **No Saulwick wave exists on the site for this window.** |
| Newspoll, 1987-07-10 to 1987-08-22 | `Newspoll` | 8 pages, all 10–13 Jul 1987 | All are election-eve and post-election pages. No August hits, so the Jul–Aug 1987 Newspoll gap is the post-election break, not a missing wave. |
| Newspoll, 1990-06-18 to 1990-07-28 | `Newspoll` | none | **No Australian page mentions Newspoll in the window.** The gap cannot be filled from the site. |
| Newspoll, 1991-05-20 to 1991-06-29 | `Newspoll` | 6 pages (SMH 27 May p6, 29 May p15, 3 Jun p5 and p7, 14 Jun p4; Age 27 May p10) | SMH 27 May 1991 p6 mentions Newspoll in running text; no figures were readable at the viewer's resolution. The rest were not opened. Earlier passes found June 1991 Newspoll hits to be state polls. |

## Earlier sweeps in this session (summarised from their reports)

- **Saulwick / Age Poll / Herald Survey:** 1973–1994 waves filed from the Age and SMH; the Age Poll leader tables 1971–1994 filed to `cycleApproval`. Nothing found for Oct 1982 to Feb 1983 or for 1995 onward.
- **McNair Anderson / APOP:** 1978–1985 waves filed; 5 Mar 1983 final hosted.
- **Morgan Gallup leaders:** six waves 1987–1992 filed where both approve and disapprove were printed; after 1992 the papers print approval only.
- **ANOP, Spectrum:** national waves for 1983 and 1984 filed; no federal Spectrum or ANOP hits for 1985–1996.
- **ACNielsen 1997–2001:** pages checked against the store; no missing waves; 1996 and mid-1997 pages did not return on search.
- **Quadrant:** three 1993 waves filed; Dec 1992 and Feb 1992 polls are reported without figures.

## Known absent from newspapers.com

- Morgan Gallup leader ratings 1985–2001 beyond the tables filed (published in the Bulletin).
- 1972–73 Gallup leader questions (in Trove).
- Newspoll federal waves for 1989–91 and the Jun–Jul 1990 window (The Australian is not held).
- Any Australian poll dated 2002 or later.

## Follow-up round (Australian-only filter, pages opened)

The result list shows only the first 10 hits and does not paginate, so searches were narrowed by date and by the `country=au` URL parameter.

| Search | Hits | What the pages were |
|---|---|---|
| `"AGB McNair" poll`, 1990-04 to 1991-12, Australia only | 8 pages: SMH 12 Dec 1991 p27, SMH 21 Dec 1990 p10, Age 1 Apr 1990 p14, SMH 29 Apr 1991 p2, SMH 17 Dec 1990 p23, SMH 10 Aug 1990 p27, SMH 19 Jul 1990 p35, SMH 21 Nov 1991 p6 | Opened Apr 1991 p2 (anti-abortion survey), Nov 1991 p6 (Spastic Centre disability poll), Dec 1990 p23 (media column). Each is a commissioned opinion survey or running-text mention, not a voting-intention or leader wave. Age 1 Apr 1990 p14 is a commentary on polling. The remaining four were not opened. |
| `Newspoll`, 1991-05-20 to 1991-06-29, Australia only | the same six pages as above | Result-card snippets read: Age 27 May p10 (a Newspoll in The Australian "with a two-percentage-point" gap, i.e. a reference to a wave, no table), SMH 27 May p6 (election post-mortem), SMH 3 Jun p7 (Newspoll for the Melbourne Sun on Kennett and Kirner, a Victorian state poll). No federal Newspoll table is printed. |
| `Nielsen poll`, 1996-08-26 to 1996-10-05, Australia only | SMH 29 Aug 1996 p4, Age 16 Sep 1996 p20 | Both opened: a Juanita Nielsen inquiry story and a court list. No poll. |
| `Nielsen poll`, 1997-02-17 to 1997-04-12, Australia only | SMH 7 Mar p22, 25 Feb p38, 10 Apr p37, 8 Apr p22 | Opened 25 Feb (court list) and 8 Apr (column). 7 Mar and 10 Apr not opened. No poll found. |

Result: no new wave was found, so nothing was filed this round. The six orphaned assets were removed in a separate commit after `check-asset-refs --tree HEAD` and `test-downloads` passed.

### Second follow-up round (windows, terms, hits, outcome)

| Window | Terms | Hits | Outcome |
|---|---|---|---|
| 1997-02-17 to 1997-04-12 | `Nielsen poll`, Australia | SMH 7 Mar p22, 25 Feb p38, 10 Apr p37, 8 Apr p22 | All four opened: company vote notice, court list, obituary notices, column. **No poll.** |
| 1997-05-26 to 1997-08-16 | `ACNielsen`, Australia | 16 matches, 10 listed; SMH pages 215–256 are classified ads, SMH 12 Aug p54 a dining supplement | **No poll.** The term returns research and recruitment notices, not Fairfax poll stories. |
| 1997-05-26 to 1997-08-16 | `Beazley Howard poll Coalition Labor`, Australia | 33 matches, 10 listed (SMH 28 May p2, 31 May p43, 4 Jul p19, 16 Aug p42; Age 29 May p6, 4 Jun p2, 5 Jul p29, 16 Aug p34) | SMH 28 May p2 is the Fairfax/ACNielsen wave of 23–25 May 1997 (columns Oct 1996, 25–27 Apr, 2–4 May, 23–25 May), already in the store as 1997-05-25. SMH 4 Jul p19 and Age 5 Jul p29 were opened but the image stayed too blurry to read; no ACNielsen wave is dated in the store between 25 May and 17 Aug, and ACNielsen polled about quarterly in 1997. **No missing wave shown; not proven.** |

Where this leaves the flagged gaps: the 10-hit limit can be beaten with narrow windows, but newspapers.com serves most 1990s Australian pages as blurred images with OCR text hidden, so each hit costs several viewer calls. The windows above show no missing ACNielsen wave for Feb–Aug 1997. These gaps have **no audit entry beyond the earlier rounds** and remain open: ACNielsen Aug 1997–2001; Quadrant before 1993; Saulwick 1985–86 and Age Poll/Herald Survey 1983–86; the unread 1978–86 Gallup, Morgan, McNair, Spectrum and ANOP pages; the per-house leader-rating sweep; the four unopened AGB McNair 1990–91 pages.

## Not done

- Four of the eight AGB McNair 1990–91 pages, and hits past the first ten (the list does not paginate).
- Single-month searches for the ACNielsen gaps from May 1997 to 2001, and two unopened pages in the Feb–Apr 1997 search.
- A month-by-month leader-rating sweep for every house family.
- Quadrant gaps before 1993.

The claim that nothing is missing is therefore supported for Saulwick and the 1983–86 Saulwick, Spectrum and ANOP waves, the Newspoll post-election break of 1987, and the 1990 Newspoll window. It is **not** shown for the items listed under "Not done".

## 1990–2001 (worker fork, partial)

Method: exact phrase "Nielsen poll", country=au, week-to-quarter windows; hits opened at the highlighted OCR match.

| Window | Hits | Outcome |
|---|---|---|
| 1997-06-01 → 10-14 | 7 | SMH 14 Oct 1997 p1 = filed 1997-10-12 (Coalition 40, Labor 36, 2PP 50-50). SMH 19 Aug 1997 p1 topical heroin poll. Rest not polls on their face. |
| Age 20 Oct 1997 p1 | – | = filed 1997-10-18 (2PP 53-47, 50-50 the week before). Age 17 Nov 1997 p1 is the Mitcham seat poll, not national. |
| 1998-10-05 → 12-20 | 6 | Age 5–8 Nov 1998: Victorian state poll and republic items; nothing federal. |
| 1999-01-01 → 02-26 | 4 | Age 26 Jan 1999 p1 republic poll; SMH 8 Feb p17 and Age 20 Feb p4 cite earlier polls only. No federal wave. |
| 1999-03-01 → 04-10 | 3 | Not opened (p4, p62, p73; no front-page hit). |
| 1999-06-06 → 07-17 | 2 | Not opened (Age 7 Jun p3, SMH 18 Jun p14). |
| 1999-08-16 → 10-09 | 5 | SMH 14 Sep 1999 p1 Timor poll (topical). Others not opened. |
| 1999-10-11 → 12-04 | 6 | Age 25 Oct p6 and 1 Nov p6 republic polls, no vote. Others not opened. |
| 1999-12-06 → 2000-02-12 | 3 | Not opened. |
| 2000-02-14 → 05-20 | 11 | Not opened (Age 15 Feb p1, SMH 15 Feb p2 and 28–29 Mar candidates). |
| 2000-05-22 → 09-23 | 7 | Not opened (SMH 24 Jul p1 candidate). |
| 2000-09-25 → 2001-02-10 | 4 | Not opened. |
| 2001-05-28 → 08-11 | 0 | Absent on newspapers.com. |

Filed: nothing. No row, leader reading or demographic table was verified in this slice.

### demographics
Pages read (SMH 14 Oct 1997 p1 and p10, Age 20 Oct 1997 p1, Age republic pages 1999) printed no vote or rating by sex, age, state, education or the like. p10 SMH carries only Beazley leadership attributes (Nov 96 v Oct 97), not a group table. Nothing to file or lead.

### Not done
1990–91 AGB McNair and Newspoll windows, Morgan and Galaxy 1996–2001, leader-month gaps, 1996 ACNielsen, and the unopened hits above.

## 1972–1989

Fork worker, 2026-12-13. Append-only. Search form: `"Age Poll"`, Australia, custom date window; pages opened with the phrase highlighted.

| Window / page | Term | Outcome |
|---|---|---|
| Age 4 May 1974 p1 | Age Poll | The known marginal-seat Age Poll, not national. No row. |
| Age 22 Apr 1974 p10; Age 24 May 1976 p1 | Age Poll | Topical stories, no table. No row. |
| Age 20 and 22 Jul 1974 (ids 121289202, 121294172, 121294292) | Age Poll | The Jul 1974 popularity table (p5 of 22 Jul) is already in the store (1974-07-07). |
| 1974-11-01 to 1974-11-30 (8 hits) | Age Poll | Age 18 Nov 1974 p1, p11 opened: **new** Nov 1974 leader reading (Whitlam 35/39, Snedden 23/47; Anthony 25), filed as 1974-11-10 (fieldwork "two weekends ago", inferred). Age 25 Nov 1974 p11 is a state-level economic-confidence poll (NSW/Vic tables, no national vote). Age 4/11/16/21 Nov hits not opened. |
| 1974-12-09 to 1974-12-18 (7 hits) | Age Poll | Age 16 Dec 1974 p4 opened: the NSW/Vic monthly state vote table (Oct–Dec 1974). The national wave of 8 Dec is already in the store. Age 14 Dec p1 is a news summary. Other hits not opened. |
| Age 7 Jul 1975 pp1, 5 | Age Poll | **New** Jun 1975 leader reading (Whitlam 33/44, Fraser 34/30, Anthony 28/38), filed as 1975-06-21 (the day of the existing voting row). |
| Age 15 Sep 1975 pp1, 13 | Age Poll | **New** Aug 1975 reading (Whitlam 24/25/50, Fraser 35/33/30, Anthony 23/31/43), filed as 1975-08-24. |

Filed: three cycleApproval rows, Saulwick, `data/newspapers-leader-ratings.csv` (8 rows), via `.build/imports/bootstrap-age-poll-leaders-1974-75.mjs`.

### Demographics

The Who-votes schema (`data/group-history-waves.json`, `data/demographics.json`) holds primary-vote tables from 2006, in the wave format with state/gender/age dims. It cannot take a 1970s leader-popularity breakdown or a pre-2006 table, so the breakdowns read on the pages above are recorded in `data/poll-leads.json` (leads dated 2026-12-13), not filed.

### Not done in this slice

Week windows for 1972–73 and 1976–89, Quadrant 1988–92, Gallup/Morgan 1983–86 month searches, the six uncited store rows (ANOP 1974-05-05, Spectrum 1987-03-22, Saulwick 1988-08-03, 1988-09-03, 1988-10-04, Quadrant 1989-10-23), and the cited 1978–86 pages. The claim of no missing polls is **not** shown for 1972–89 beyond the pages listed.

### 1972–1989, second pass (2026-12-13)

| Window / page | Term | Outcome |
|---|---|---|
| 1972-01-01 to 06-30 (45 hits, first 10 listed), 1972-07-01 to 12-31 (57), 1973-01-01 to 06-30 (10), 1973-07-01 to 12-31 (67) | `"Age Poll"`, Australia | Opened Age 15 and 20 Mar 1972 pp1, 5; 4 and 6 Nov 1972 pp1, 5; 29 Nov and 2 Dec 1972 p1; 18, 25 and 30 Jun 1973. The 1972 Age Poll was a Melbourne and Sydney (1,000 interviews) popularity poll plus a 25-marginal-seat voting survey, not national: not filed, recorded in `data/poll-leads.json` with the leader series (McMahon Mar 1972 18/46; Whitlam Aug 71 33/34, Nov 71 28/38, Mar 72 29/35, Jun 72 35/32, Oct 72 37/29). The Jun 1973 popularity reading is already in the store (1973-06-15). Hits beyond the first ten of each window not opened. |
| 1988-08-01 to 08-12, 09-01 to 09-12, 10-01 to 10-12 | `Saulwick`, Australia (23, 23, 20 hits) | Source check of the three Saulwick Herald Poll rows that came from Morgan's 1990 retrospective: SMH 5 Aug 1988 p5, SMH 2 Sep 1988 p11, SMH 7 Oct 1988 p5 (also Age 7 Oct p10, 5 Sep pp1, 3). Figures all match; dates corrected to the second fieldwork day (1988-08-02, 1988-08-31; 1988-10-04 kept); basis notes added. Script `.build/imports/fix-saulwick-1988-sources.mjs`. |
| 1989-10-18 to 11-05; 1988-10-28 to 11-15 | `Quadrant poll`, Australia | SMH 23 Oct 1989 p1 confirms the Quadrant row (47 Coalition, 38 ALP, for the Seven network); date moved to the 22nd (weekend). SMH 12 Nov 1988 p4 reports a Quadrant poll for Channel 7 on tax promises (no vote shares in the part read). Script `.build/imports/fix-quadrant-1989-source.mjs`. |
| 1988-01 to 1992-12 | `"Quadrant Research"`, Australia (20, 22, 9 and 3 hits across the windows used) | Opened 12 pages. Quadrant polls found: state and seat polls (Rockdale, Waverley and Sydney seats, Feb–Mar 1988; Sydney 300-voter poll, Mar 1990), a Wills by-election poll (SMH 2 Jun 1991 p2; 19 Feb 1992 p7), Dec 1991 five-capital poll of 1,234 voters with Hewson ahead as preferred PM (SMH 23 Dec 1991 p3; the voting row 1991-12-22 is in the store), and a Quadrant approval reading for Keating in the Melbourne Sunday Herald-Sun of 1 Mar 1992 (cited in SMH 3 Mar 1992 p7; the Sunday Herald-Sun article is not on newspapers.com, so no figures). None is a new national voting wave. |
| ANOP 1974-05-05 and Spectrum 1987-03-22 | store check | Already sourced: both rows cite self-hosted Trove reports (PNG Post-Courier 10 May 1974; Canberra Times 29 Mar 1987). No change. |
| Saulwick 1987-09 to 1987-12: SMH 5 Sep 1987 p4, SMH 2 Oct 1987 p4, Age and SMH 7 Nov 1987 pp5, 7, SMH 3 Dec 1987 p5 | `Saulwick` | **New** leader performance readings for the waves of 29–30 Sep 1987 (Hawke +27, Howard −3) and 4–5 Nov 1987 (Hawke +21, Howard −16), filed (script `.build/imports/bootstrap-saulwick-leaders-1987.mjs`). SMH 3 Dec 1987 p5 (wave of 30 Nov–1 Dec) prints voting only. The first wave (1-2 Sep 1987, SMH 5 Sep p4) says approval was asked and dropped among Liberal voters (Howard 62 to 45) but its table was not legible in the page image; not filed. |

Demographics for these pages are in `data/poll-leads.json` (Saulwick by-group tables Aug–Oct 1988, Age Poll leader breakdowns 1972–75); the Who-votes schema starts in 2006 and holds no earlier per-wave `dims`.

Still not done: week windows for 1976–89 beyond those above, the remaining Saulwick waves with voting but no leader reading (1976-06-15, 1980-10-15, 1985-03-31, 04-28, 05-26, 07-28, 08-31, 09-29, 11-30, 1986-05-25, 06-29, 09-28, 10-26, 11-30, 1987-02-28, 03-29, 04-26, 09-02, 12-01, 1988-02-02, 03-15, 05-04, 11-30, 1989-04-05, 08-02, 10-09), Gallup/Morgan 1983–86 month searches, the cited 1978–86 pages, and the unopened Nov–Dec 1974 hits (Age 4, 11, 16, 21, 25 Nov; 14 Dec).

| Saulwick waves of 1988: SMH 5 Feb p3, Age 16 Mar p4, Age 6 May p4, SMH 2 Dec 1988 p4 | `Saulwick`, windows 1988-02-03 to 02-08 (8 hits), 03-16 to 03-21 (10), 05-05 to 05-10 (8), 12-01 to 12-06 (16) | Opened the voting reports of the waves of 2 Feb, 15 Mar, 4–5 May and 28–30 Nov 1988. Voting tables and by-group tables only on the parts read (the 28 and 30 Nov wave: 40/43/11/6 against 47/39/8/6 a month earlier, matching the store's 1988-11-30 row); no leader table seen on those pages, so no reading filed. The lower halves of the Feb, Mar and May pages were not scrolled. |

### 1990–2001, second pass (2026-12-13)

| Window / item | Terms | Hits | Outcome |
|---|---|---|---|
| 1999-02-27 → 2000-02-13 ACNielsen | "Nielsen poll" | 3–6 per window | Every wave is already filed; the Herald table (SMH 15 Feb 2000 p2) lists them all from the Oct 1998 election: Feb 25-27, Apr 9-11, May 14-16, Jun 3-5, Jul 16-18, Aug 13-15, Oct 8-10, Dec 2-5 1999, Feb 11-13 2000. No wave between Oct 1998 and Feb 1999: genuine break. |
| 2000-02-14 → 05-20 | "Nielsen poll" | 11 | Age 15 Feb 2000 p1 = filed 2000-02-13 (38/44, 2PP 45-55). Age 6 Apr p17 and Age 28–29 Mar items cite earlier polls. Nothing new. |
| 2000-05-22 → 09-23 | "Nielsen poll" | 7 | SMH 24 Jul 2000 p1 and p4 are the GM-food poll (topical, by sex and age; no vote). SMH 3 Jun p2 Harbour Bridge walk poll, Age 20 Jun p2 Victorian state poll, Age 19 Jul p17 football poll: topical. |
| 2000-09-25 → 2001-02-10 | "Nielsen poll", loose | 4 and 16 | Age 17 Oct 2000 p17 cites Age-AC Nielsen 26 Sep (filed 2000-09-24). Age 7–13 Nov 2000 = filed 2000-11-05 and the Victorian state poll. Dec–Jan hits are on pages 23–69: no front-page poll, summer break. |
| 2001-05-28 → 08-11 | "Nielsen poll", loose | 0 and 1 | SMH 29 Jun 2001 p28 is a web-ratings item. Gap unclosable on newspapers.com. |
| 1996-08-26 → 10-05 | loose | 2 | SMH 29 Aug 1996 p4 (Juanita Nielsen case), Age 16 Sep p20 (law list). Nothing. |
| 1996-12-02 → 1997-01-18 | loose | 8 | Pages 26–41 only; not opened, none front page. |
| 1997-02-17 → 04-12 | loose | 4 | SMH 25 Feb p38 bridge results, 7 Mar p22 Tower Corp notice, 8 Apr p22 TV ratings, 10 Apr p37 deaths. Nothing. |
| AGB McNair 1990-04 → 1991-12 | "McNair poll", 4-month windows | 4, 2, 3, 3, 1, 2 | Age 1 Apr 1990 p14 is a letter on the 1990 election polls (AGB McNair named, no new wave). Others are TV ratings, an anti-abortion survey (SMH 29 Apr 1991 p2), a disability survey, an RAC mining survey, radio audiences. No national AGB McNair voting wave after the 1990 election: gap 1990-03-22 → 1992-01-06 stands. |
| Newspoll 1991-05-20 → 06-29 | "Newspoll" | 6 | Mentions of the NSW election result and the 31 May Sunday Herald-Sun leadership poll (lead filed). No extra voting wave; Newspoll ran monthly then (21 Apr, 19 May, 30 Jun). |
| Newspoll 1989-12-11 → 1990-02-17 | "Newspoll" | 4 | SMH 14 Dec 1989 p1 cites the Newspoll of 13 Dec (filed 1989-12-10 wave). Rest commentary. |
| Newspoll 1990-06-18 → 07-28, 1990-12-10 → 1991-02-23 | "Newspoll" | 0, 0 | Absent from newspapers.com. |
| Newspoll 1991-12-09 → 1992-01-18 | "Newspoll" | 7 | Age/SMH 11 Dec 1991 cite the 8 Dec wave (filed). SMH 18 Jan 1992 p1 is The Entrance by-election seat poll. |
| Newspoll 1989-03-20 → 04-23 | "Newspoll" | 1 | SMH 13 Apr 1989 p35: not a poll. |
| Morgan 1996–2001 | store check | – | 169 first-series rows with no gap over 35 days; second series gaps (1996-02 → 06, 1998-06 → 09) are covered by the first series. SMH 19 Jul 1998 p1 and Age 6 Jul p1 report waves already filed (1998-07-12). |
| Galaxy 1991–2001 | "Galaxy poll" | 0 | Absent from newspapers.com. |
| Leader ratings: month check | cycleApproval v cyclePolls | – | Newspoll none missing; ACNielsen 1998-04; AGB McNair 1990-02/03, 1995-01, 1996-01/02; Morgan never carries leader rows by design (approval-only, see poll-leads). Saulwick: 34 voting waves 1988–94 with no leader row within 10 days. Pages for Aug 1989, Oct 1989 and Jun 1990 opened; blurred lower halves and an inconsistent print (Peacock minus 29) kept them out. Lead filed with the list. |

#### demographics
ACNielsen Feb 2000 by-area table (city v rural) and the Saulwick Herald Poll group tables of 1989–90 (sex, collar, Sydney/Melbourne) are in data/poll-leads.json with page citations: data/group-history-waves.json starts in 2006 and the group model needs several waves per house, so a one-off 2000 wave would not be read. No Morgan or Newspoll group tables were seen in the pages opened.

Filed to data/polls.json: nothing. Unfinished: the Saulwick leader rows (needs PDF downloads), AGB McNair 1995–96 months, ACNielsen 1998-04.

### 1972–1989, third pass (2026-12-13)

| Window / page | Outcome |
|---|---|
| 1974-11-01 to 11-12 (2 hits), 1974-10-14 to 10-31 (10 hits), Age 16 Nov 1974 pp1, 11; 21 Nov p9; 11 Nov p4; 4 Nov p4 | **Two missing national voting waves filed**: Oct 1974 (Age 19 Oct 1974 p1: ALP 40.3, Liberal/CP 51.6, taken 18 days after the Budget; dated 1974-10-06, inferred) and Nov 1974 (Age 16 Nov 1974 p1: ALP 41.3, Liberal/CP 50.5, AP 2.9, DLP 1.3, others 4.0; 1974-11-10), script `.build/imports/bootstrap-age-poll-1974-waves.mjs`. Age 4 Nov p4 (economic confidence), 11 Nov p4 (wage indexation, with by-sex/occupation/vote tables) and 21 Nov p9 (cigarette advertising) are topical. Age 14 Oct and 21 Oct p1 are news-summary teasers; Age 28 Oct p1/p4 the leader-popularity teaser for the wave filed earlier. |
| 1975-01-01 to 03-15 (7 hits), 03-16 to 05-31 (15), 09-16 to 11-25 (28) | Opened Age 19 Apr 1975 pp1, 3; 5, 12, 15, 26 May; 30 Oct, 3, 4 Nov. The Apr–Nov 1975 Age Poll ran in the capital cities, not nationally: leads only. The Jan–Mar 1975 hits (pp22–30) were not opened. |
| 1972 archive | The six two-city readings (Whitlam Aug 1971 to Oct 1972; McMahon Mar 1972) are in `data/newspapers-leader-ratings.csv` (voters in Melbourne and Sydney, not in `cycleApproval`). |

### 1972–1989, candidate leader pages re-opened (2026-12-13)

| Page | Outcome |
|---|---|
| SMH 5 Feb 1988 p3 (121098875), Age 16 Mar 1988 p4 (120542392), Age 6 May 1988 p4 (120624238) | News stories (ALP secretary race, Queensland inquiry), no poll table; the 1988-02-02, 03-15 and 05-04 Saulwick waves still have no leader reading found. Age 6 Apr 1985 pp1, 4 is the 1985-03-31 voting wave already filed (Mar 1983/Dec 1984/Mar 1985 columns, no leader table); Age 30 Apr 1985 p3 is the Vietnam-war topical. **Unclosed:** about 24 Saulwick waves with voting but no leader reading (list in the 1985–89 rows above); the group-tables evidence file already holds the Aug–Oct 1988 tables. |

### 1972–1989, Saulwick leader-gap sweep (2026-12-13)

Method: for each wave without a leader row, the SMH/Age publication week was searched for `"Herald Survey" Hawke`, and year windows for `Hawke Howard "very poor" "very good"` (which surfaces the 5-point rating tables); every hit page was opened. **Most of the 24 "gaps" were not gaps**: the readings were already filed, but on month-middle dates (`printed-month`) rather than the wave dates.

| Wave(s) | Finding | Action |
|---|---|---|
| 1985-06-30, 08-31, 09-29 | Already filed as 06-23, 08-15, 09-15 from the trend table (SMH 8 Oct 1985 p3, Age 8 Oct p5: Hawke Nov84/Jun/Aug/Sep, Peacock Nov84/Jun/Aug, Howard Sep) | dates moved to the wave dates (`.build/imports/fix-saulwick-1985-approval-dates.mjs`) |
| 1985-03-31, 04-28, 05-26, 07-28, 11-30 | The Oct 1985 table lists only Nov 84, June, Aug, Sep columns; the May/Jun/Aug and Dec 1985 Herald Survey reports (SMH 7 May p4, 3 Jun p4, 6 Aug p1, 16 Dec p3 and the follow-up topicals) carry tax-mix, pension, Australia Card-type topicals, no leader table | **genuinely absent** |
| 1986-04-27, 07-27, 11-30 | Already filed as 04-15, 07-15, 11-15 (Age 6 May 1986 p19 'last two weekends of April'; Age 4 Aug p5 July v April; Age 8 Dec p3 late Nov) | dates moved |
| 1986-05-25, 06-29, 09-28, 10-26 | The Age 4 Aug 1986 table is July v April only; the 8 Dec 1986 text compares Nov with the Sep-8 poll as the previous reading | **genuinely absent** (no leader question) |
| 1987-02-28, 03-29 | Already filed as 02-15, 03-15 (Age 9 Mar 1987 p4; Age 6 Apr 1987 p5; SMH 14 Mar 1988 'a year ago' column equals the Feb 1987 row) | dates moved |
| 1987-04-26 | Age 6 Jun 1987 p4 prints 'today' (May) and 'three months ago' (March) only | **genuinely absent** |
| 1987-09-02 | SMH 5 Sep 1987 p4 text: approval Hawke 45 (48 on election eve), Howard 29 (36); the table is blurred and the Age version is not on newspapers.com; PDF download refused ('too many download requests') | archive CSV rows, approval only; **no net, so no cycleApproval row** |
| 1987-12-01 | SMH 4 Dec 1987 p7 'Approval rating of the leaders' (Total column): Hawke 10/31/39/11/7, Howard 3/18/44/21/12 | **filed** +23 / −12 |
| 1988-02-02 | 'A month ago' column of SMH 14 Mar 1988 p4 (printed net Hawke +28, though the rounded shares give +26; Howard −14) | **filed** (printed nets) |
| 1988-03-09 (was dated 03-15) | SMH 14 Mar 1988 p4 / Age 14 Mar p5: fieldwork 7–9 March 1988, n=1,000; Hawke 12/26/37/13/11, Howard 3/15/46/21/12 | **voting row re-dated 03-15 → 03-09; leader row filed** +14 / −15 |
| 1988-05-04 | Age 7 May 1988 p4 text: Hawke +21, Howard −24 (shares not in the legible part) | **filed**, net only |
| 1988-11-30 | SMH 6 Dec 1988 p6: Hawke 11/34/34/12/7, Howard 3/13/44/24/14 (printed +26, −22) | **filed** |
| 1989-04-05 | SMH 8 Apr 1989 p6 'How the leaders rate': Hawke 7/28/41/14/8, Howard 2/13/44/26/13 | **filed** +13 / −24 |
| 1989-08-02 | SMH 5 Aug 1989 p3 text: Hawke 37 good-or-better / 25 poor-or-worse, Peacock 17 / 38 | **filed** +12 / −21 (Peacock) |
| 1989-10-09 | SMH 12 Oct 1989 p1 text: Peacock net −29, Hawke +5 (down 11) | **filed**, net only |

`cycleApproval["1987"]` Saulwick rows: 18 → 26. Still open from this slice: 1976-06 and 1980-10 (Age Poll waves, searched next).

### 1972–1989, further sweeps (2026-12-13)

| Window / page | Outcome |
|---|---|
| Age Poll Oct 1980 (11–12 Oct fieldwork): Age 14, 15 Oct 1980 pp1, 4; SMH 16 Oct p10 | The voting row stays on its report date 1980-10-15 (the final-poll correction script pins it; a basis note records the 11–12 Oct fieldwork); **leader reading filed** on 1980-10-12 from the Herald Survey 'Leaders' performance' table (Fraser 11/24/32/15/18, Hayden 15/29/38/10/6; +2 / +28), script `.build/imports/bootstrap-saulwick-1980-10.mjs` |
| Age Poll June 1976 (1976-06-15 voting row): `"Age Poll"` 1 Jun–15 Aug 1976 returns no matches; Age 19, 21, 23 Jun pp1, 11 opened (Whitlam profile, Italian election) | **No leader reading obtainable**: the June 1976 wave exists only in the Age's 4 Dec 1976 trend table; no June report is indexed |
| Age 14, 16, 18 Dec 1974 pp1, 4 | The Dec 1974 national wave (ALP 41.3, L-CP 50.8) is already filed as 1974-12-08; the 16 Dec p4 state table (NSW base 678, Vic 503) is a lead only; 14 and 18 Dec are teasers; the Nov 1974 wave filed earlier (50.5 / 41.3) agrees with the Dec report's 'up 0.3' |
| Age Poll hits 20 Jan–3 Feb 1975 (7) | Reader polls on the football finals venue; not political |
| Morgan Gallup March 1985 (8 hits), June 1983, June 1984, March 1986 (3 hits) | Hits are a job advertisement, a NSW state Morgan Gallup graph and letter (SMH 23 Mar 1985 pp7, 22), a TV capital-punishment poll (SMH 3 Mar 1986 p1) and retrospective comparisons; SMH 10 Mar 1986 p1 quotes the mid-Feb 1986 Morgan Gallup (Labor 48, Coalition 46), identical to the stored 1986-02-12 row. No national Morgan wave missing from the store was found; the stored Morgan series is the aeforecasts mirror, and newspaper pages carry only incidental mentions (the national releases ran in The Bulletin) |
| Week windows for McNair/Spectrum/ANOP/Newspoll/Quadrant 1976–89, further Gallup/Morgan months | **Not swept**: the keyword hits for these houses outside the Age/SMH poll weeks are incidental, and no new national wave was found in the samples above; the 1985 Herald Survey pages (SMH 7 May, 3 Jun, 6 Aug, 16 Dec 1985) were opened for topical content only |

### 1976 state series (2026-12-13)

Age 4 Dec 1976 p4 (id 828528195) 'Liberals, Labor both lose ground': the state-by-state voting table (Dec 75 actual; Apr, Jun, Sep, Nov 1976 intended; bases 744/719/713 NSW, 548/508/494 Vic, 294/273/268 Qld) is appended to `data/newspapers-group-tables.json` `stateSeries` (`agepoll-1976-12-state`; SA, WA and Tas columns not read; WA and Tas figures from the text). The national Dec 1976 p1 table is the already-filed Apr/Jun/Sep/Nov 1976 national series. **Not done:** the by-sex/age/occupation voting tables of the 1976–77 Age Poll waves (Age 4 Dec 1976 p4 text, Mar/Jun/Nov 1977 pages) were not transcribed; the Age's text on them is in the audit and lead rows above.

### 1990–2001, Saulwick leader gaps (2026-12-14)
Read the 'How the leaders rate' tables on newspapers.com viewer pages (SMH/Age) for the Saulwick waves in the 34-wave lead and filed 21 waves (`.build/imports/bootstrap-saulwick-leaders-1988-94.mjs`: 1990-05-02 and 05-30, 1991-02-06, 07-17, 1992-01-30, 04-03, 05-28, 07-02, 07-30, 10-02, 1993-02-10, 04-28, 06-02, 07-01 [text figures only], 07-28, 1994-03-30, 04-27, 06-29, 07-27, 10-26; the four 1988-89 waves were already filed by another worker) plus the previously missing 30 Apr–2 May 1990 VI wave. Printed-v-text rule: 1991-02 Hawke net filed at the text's +8 (table +9). 12 Oct 1989 Peacock −29 v 'down four points' stays unresolved (printed pair filed). Not filed: 1994-06-01 Downer (print too dark), 1990 Feb–Mar, Jul, Aug, Oct, 1992-12-21, 1993-02-27 and 03-12 (no federal leader table found; pages listed in data/poll-leads.json). NSW state Fahey/Carr tables on SMH 28 Feb, 1 Aug and 3 Oct 1992 are not federal. Demographics: the 5 Oct 1990 sex/collar vote table is recorded as a lead (pre-2006). Tests: every `npm test` command run one by one; only `test-acc-basis.mjs` fails ("pre-1993 era rows: 1990 Saulwick pub 53.6 vs imp 51.2"), and it fails the same on unmodified origin/main. Not done: AGB McNair leader months 1995–96, ACNielsen Apr 1998, Dec 1996–Jan 1997 hits.

### 1972–1989, fourth pass (worker fork, 2026-12-13)
| Window / page | Result |
|---|---|
| SMH 5 Sep 1987 p4 (id 120569546), re-read at viewer zoom with find-text and scrolling | The Saulwick Herald Poll's first telephone wave (1–2 Sep 1987) prints only approval in the text (Hawke 45, Howard 29; election eve 48 / 36) and no leader table on this page; no disapproval or net is printed here, so **no cycleApproval row** is possible from SMH. The Age edition is not on newspapers.com. Closed as unobtainable. |
| `McNair Anderson poll voting` 1977–78, 1979–80, 1981–82 (hits: SMH 3 Sep 1977 p49, 9 Jul 1977 p75, 5 Aug 1978 p109, 1 Nov 1978 p6, 18 Nov 1978 p54, 7/13 Oct 1980, SMH 6 Apr 1981 p4, Age 18 Jul, 10 and 22 Sep 1981, SMH 31 Dec 1982 p10) | Opened 3 Sep 1977, 5 Aug 1978, 1 Nov 1978, 6 Apr 1981, 31 Dec 1982, Age 10 Sep 1981: all public notices, a letter, readership/radio-ratings or TV-ratings mentions, none a voting-intention table. 7/13 Oct 1980 are the stored 1980-10-05 wave. 18 Nov 1978 is the stored Saulwick 1978-11-19. |
| `McNair poll Labor Liberal` 1976 (Age 28 Feb p8 and p17, 22 Mar p11, 28 Jun p8, 17 Dec p8; SMH 7 and 31 Jan) | No national McNair wave in 1976 is stored and the hits are not poll pages in the sampled results; Age 17 Dec 1976 p8 sits beside the Age 4 Dec state table already filed. Not opened further. |
| `Spectrum` 1976–89 | Every hit is Feb–Mar 1983 (stored 1983-02-14 to 02-27 waves) or 3 Dec 1984 / 28 Mar 1987 (stored 1984-11 and 1987-03-22 Spectrum waves). Nothing new. |
| `ANOP` 1976–89 | SMH 26 Oct 1978 p7: Ernest Chaples article on the NSW state election (his own household interviews), not a national poll. SMH 19 Aug 1987 p1: ANOP poll of NSW seats for the Liberals, state not federal. SMH 15 Jul 1982 p1 (id 126011342): ANOP poll for the Labor Party in the Hawke campaign (more than 50 per cent pick Hawke as PM, Hayden under 10) plus ABC TV Nationwide telephone poll of 608 in Sydney and Melbourne (55 Labor under Hawke v 41 Liberal-NCP under Fraser; hypothetical leader), neither a standard voting-intention wave, so **not filed** (lead only). Age 5 Dec and 15 Dec 1977 are the stored 1977-12-02 ANOP wave. |
| `Quadrant` 1976–89 | Hits are Quadrant magazine mentions (Mar 1988) and the stored 1988-11-05 / 1989-10-22 Quadrant waves; nothing new. |
| Age 4 Dec 1976 p4 SA/WA/Tas | The printed table stops at NSW, Vic and Qld. SA, WA and Tasmania appear in the text only (WA Government 46.9 / Labor 41.1; Tasmania, very small sample, Labor 50.9 / Government 45.8; SA "both major parties lost support"). Nothing more to read. |
| Age 4 Dec 1976 p4 sex and occupation | Printed in the text only: Lib/NCP women 50.6, men 47.5, white-collar 62.6, blue-collar 36.9; Labor men 45.2, women 42.5, blue-collar 56.7, white-collar 29.3. Appended as `agepoll-1976-11-text-groups` in `data/newspapers-group-tables.json`. Fits DEMO_SETS sex (men/women) only; no age table. |

Not swept in this pass, for the record: the McNair/APOP/Gallup/Morgan/Newspoll week-window grid for 1976–89 was sampled by whole-period keyword searches (first ten hits each) rather than week by week; the Gallup/Morgan months of 1983–86 beyond the sample already logged; the cited 1978–86 pages in polls.json basis notes beyond those listed above; the 1976–77 by-age voting tables (the Age 1976 pages print no age table in the text read).

### 1972–1989, fifth pass: Newspoll (worker fork, 2026-12-13)
`Newspoll` searched on newspapers.com (SMH/Age, country=au) in windows of 1.5 months (Oct 1985–Mar 1986: no good matches), then Mar 1985–Jun 1986 (1 hit), Jul 1986–Mar 1987 (10), Apr–Dec 1987 (10), 1988 (10), 1989 (10). These windows are wider than 7 days and the last four hit the 10-hit cap, so they are samples, not a complete sweep. Opened: SMH 4 Nov 1986 p13 (Newspoll Budget-reaction survey: 57 per cent thought it a good Budget; not voting intention), SMH 6 Nov 1986 p14 (letter quoting the Weekend Australian Queensland state Newspoll: National 37.5, ALP 41.5; state, not federal), SMH 10 Jan 1986 p7 (source list), Age 14 Oct 1986 p18 (Kakadu mining survey). None is a national voting-intention wave missing from the store; the stored Newspoll series comes from The Australian, which is not on newspapers.com. Unopened hits: the Jun–Jul 1987 election-campaign pages (stored Newspoll waves 1987-06 to 07-09), the Feb–Mar 1988 and Mar 1987 pages, and the 1989 pages.
Morgan Gallup 1983–86 by week, McNair/APOP/Gallup/Spectrum/ANOP/Quadrant 1976–89 by week, and the remaining cited 1978–86 pages were not swept (Chrome extension dropped twice during the pass).

### 1972–1989, sixth pass: named pages and Newspoll hits (worker fork, 2026-12-13)
Opened in the viewer (SMH/Age, find-text on the search term):
| Page | Result |
|---|---|
| SMH 9 Jul 1977 p75; SMH 18 Nov 1978 p54; SMH 5 Aug 1978 p109 | "McNair Anderson" in Sydney TV-prize notices. Not a poll. |
| SMH 13 Oct 1980 p7 (id 123917131) | Campaign preview: Herald will publish another Saulwick poll Wednesday, ANOP in the Financial Review, McNair Gallup in The Bulletin mid-week, Morgan poll closer to election day. No figures. |
| Age 18 Jul 1981 p37; Age 22 Sep 1981 p12; Age 10 Sep 1981 p42; SMH 6 Apr 1981 p4; SMH 31 Dec 1982 p10 | Death notice; a letter citing McNair Nov 1980 and Morgan Jan 1981 on Saturday shopping; radio-ratings mentions; TV ratings. Not voting intention. |
| SMH 21 Mar 1988 p8 (id 122831684) | NSW state election final polls (Morgan, Newspoll, McNair, Saulwick): state, not federal. |
| Age 10 Aug 1988 p6; SMH 18 Oct 1988 p20; Age 27 Aug 1988 p5 | Newspoll on Asian immigration (77 per cent agreed it should be slowed) and on the four referendum questions: issues, not voting intention. |
| SMH 13 Apr 1989 p35; SMH 7 Jul 1989 p7 | Newspoll for Finpac (ozone-friendly packaging); SBS audience survey. Not voting intention. |
| SMH 4 Nov 1986 p13; SMH 6 Nov 1986 p14; SMH 10 Jan 1986 p7; Age 14 Oct 1986 p18 (fifth pass) | Newspoll Budget survey; Queensland state Newspoll in a letter; source list; mining survey. |
| SMH 10 Aug 1989 p10 (id 120938579) | A column says the Saulwick Herald Poll showed the ALP slightly ahead (40 per cent) of the Coalition (39) and a Newspoll showed a Labor lead for the first time since Peacock became leader. The stored Saulwick 1989-08-02 row is Labor 39, Coalition 40, read from the SMH 4 Aug 1989 p4 "How you would vote" table (group table saulwick-1989-08), so the store follows the primary table and the column's 40/39 is treated as a transposition. The Newspoll Labor lead is the stored 1989-07-23 wave (42 v 41). No change. |

Newspoll hit lists for Jun–Jul 1987 and the 1988–89 months otherwise fall on dates just after stored Sunday waves (coverage of waves already filed); the unmatched ones are the pages above.

Not done: SMH 12 Dec 1977 p15 and p18 (ids 126179278, 126179240) were located but not opened because the browser extension dropped; the 17 Oct 1980 McNair search returned nothing for that day; the 1976–77 by-age table download was not attempted. The 30 page citations for 1977–1990 in polls.json basis notes are the sources the rows were filed from; no other genuinely unread page was identified from them.

### 1990–2001, AGB McNair 1995–96, ACNielsen Apr 1998, Dec 1996–Jan 1997 (2026-12-14)
Four Herald-AGB McNair weekend waves of the 1996 campaign (Feb 2–4, 9–11, 16–18, 23–25) were missing from cyclePolls and are filed from the SMH 1 Mar 1996 p28 table (`.build/imports/bootstrap-agb-1996-campaign-waves.mjs`). AGB asked preferred PM only in Jan 1995 and Jan–Feb 1996, so no leader-approval reading exists to file for those months; ACNielsen Apr 1998 (SMH 21 Apr p4) is already filed and its Howard/Beazley performance lines are dashes for April; the eight Dec 1996–Jan 1997 hits are sport and gossip pages. Still open: the remaining Saulwick waves 1990 Mar/Jul/Aug/Oct, 1992-12-21, 1993-02-27, 03-12, 1994-06-01 (the Mar 1 1990 p4 Saulwick piece is life-satisfaction from the Feb 5 and 7 wave already filed); the Chrome extension dropped repeatedly during this pass.

### 1990–2001, Saulwick leader gaps, second pass (2026-12-14)

Viewer reads, no downloads. Decisions:

- 9 Mar 1990 wave (SMH 12 Mar p7, image 122671014): lower half read; voting-intention and preference text only, no leader table. Leader readings absent.
- 23 Mar 1990 wave (SMH 24 Mar p11, image 126015213): voting-intention table and trends (Labor 40, Lib/Nat 39, Democrat 15, Other 5), 2PP Labor 53.6; no leader table on the page. Leader readings absent from p11; p1 not re-opened.
- 4 Jul 1990 wave (Age 6 Jul p1/p7, 7 Jul p2, 9 Jul p5): p7 table is voting intention by sex and state (national Labor 34, Lib/Nat 42, Democrat 13, Other 11; fieldwork 2 and 4 July, n 1,000). The 7 Jul page is commentary, 9 Jul p5 is surrogacy. Leader readings absent. The repo row has oth 24; the printed split is Dem 13 + Other 11 (not yet split in the row).
- 22 Aug 1990 wave (Age 24 Aug p3): Budget reaction poll, no leader table. SMH 24 Aug p4 and p12 seen earlier, none federal. Leader readings absent from the pages opened; 25 and 26 Aug pages not opened.
- Still open (not read this pass): 21 Dec 1992, 27 Feb 1993, 12 Mar 1993 (pre-election, needs hosted page PDF), and the 1 Jun 1994 Downer disapproval figure (Age 6 Jun 1994 p7, image 123071580, needs zoom).

### 1990–2001, Saulwick leader gaps, third pass (2026-12-14)

- 1 Jun 1994 (Age 6 Jun p7, image 123071580): read in the viewer. Text sums printed: Keating approval 32, disapproval 36; Downer approval 29, disapproval 'a low seven per cent', don't-know 33. Filed as `performance-rating-5pt` rows (Keating 32/36/31, Downer 29/7/31; fair read from dark print); cycleApproval 1994-06-01 pm −4, opp +22 (`bootstrap-saulwick-leaders-1988-94.mjs`, 1803ad42).
- Jul 1990 row split: Age 6 Jul p7 prints Democrat 13 and Other 11 (Labor 34, Lib/Nat 42; fieldwork 2 and 4 Jul); row now dem 13, oth 11, dateStart 1990-07-02. Same split for 2 Aug 1990 (Dem 12, Other 6) and 22 Aug 1990 (Dem 8, Other 8), printed on SMH 25 Aug 1990 p11 (`fix-saulwick-1990-07-lanes.mjs`).
- Aug 1990 leader readings: SMH 25 Aug p11, Age 25 Aug p16 (voting story, no leader table), Age 26 Aug p18 (baby-boomer feature) read. Absent.
- 21 Dec 1992: SMH 21 Dec p1 (image 829141463) carries a Hewson article saying his leadership rating 'has fallen to its lowest point in the Herald Saulwick poll', so a leader reading exists for that wave, but the poll's own article/table page was not found; the viewer stalled before SMH 21 Dec inside pages, 23 Dec p1 (829140498) and Age 23 Dec p3 (123349520) could be opened. Open lead, not filed.
- Not read: 27 Feb 1993 and 12 Mar 1993 (pages listed in poll-leads.json); the Chrome tab stopped loading new pages (renderer frozen), so these remain open.

### 1990–2001, Saulwick leader gaps, final pass (2026-12-14)

Decisions (viewer reads; each page opened):
- 21 Dec 1992: SMH 23 Dec p1 (829140498) is the snap poll on the relaunched Fightback (Dec 2 v Dec 21 trend table, VI only: Labor 41, Lib/Nat 48, Dem 4, Ind 5, Other 2). The 'lowest point' Hewson remark on SMH 21 Dec p1 cites the Dec 2 poll, whose leader reading (8 Dec, oppNet −20) is already filed. Leader reading for the 21 Dec wave: absent. Lanes split for 2 and 21 Dec (dem 4; Ind + Other 13 and 7).
- 27 Feb 1993: SMH 1 Mar p1 (VI 47 v 42) and p6 (GST poll, 'About the poll' lists better/worse off, GST, vote and leaning questions, no leader question). Leader reading: absent.
- 12 Mar 1993: SMH 13 Mar p1 reports the final poll (Labor 46, Coalition 44, 51–49 after preferences). Already filed and hosted (`.build/poll-articles/Saulwick articles/Saulwick_SMH_1993-03-13_page-8.pdf`, final-poll-links/bases entries exist), so the download I made of p1 was not needed. No leader reading found on the final poll pages.
- 22 Mar 1990 final poll (SMH 24 Mar p1): already hosted as `.build/poll-articles/Several pollsters/Polls_SMH_1990-03-24_page-1.pdf` with final-poll-links entry; p11 has no leader table.
- SMH 22 Aug 1990 p7: ICAC performance question (state), not federal leaders. Absent.
- Test run: full `npm test` list run command by command on the rebuilt tree: 169 of 170 pass; `test-macro.mjs` fails on CPI store guards (oecdCpiMed, cpiMonthly), unrelated to poll data, not touched. `test-acc-basis.mjs` passed this time.

### 1972–1989, seventh pass: sweeps in the viewer (worker fork, 2026-12-14)
SMH 12 Dec 1977 p15 and p18 (ids 126179278, 126179240) opened: TV-guide pages ("McNair's" in film listings). Nothing to file.
Searches ran on newspapers.com (SMH/Age, country=au, viewer only, no downloads). Windows were 1.5–6 months, not 2 weeks (broader windows kept under the 10-hit cap or were the only way to finish in the session); hits whose dates sat next to a stored wave of the same house were treated as coverage of that wave, the rest were opened.
| House | Years searched | Result |
|---|---|---|
| Morgan Gallup (`"Morgan Gallup" Labor`) | 1976–79, 1980–82 (3-year windows, 10 hits each, capped); 1983 (4 windows), 1984 (4), 1985 (3), 1986 (2), all 10 hits or fewer | Opened SMH 22 Oct 1983 p1 and 18 Oct 1983 p1 (Queensland state election), SMH 10 Apr 1983 p4 (commentary), SMH 15 Sep 1983 p9 (Wran popularity, NSW), SMH 3 and 7 Mar 1984 p1 (NSW state Morgan, Feb 1984: ALP 54 / Coalition 39), Age 6 Aug 1985 p5 (SA state June Morgan: ALP 41, Liberal-National 46, Democrats 8). No federal wave missing from the store; other hits fall on stored wave dates or were not opened (see "Not covered"). |
| McNair (`McNair Anderson poll`) | 1976, 1977–78, 1979–80, 1981–82, 1983–85, 1986–89 | Opened Jun 1986 p1 (Channel 9 NSW Labor leadership poll), Age 5 Nov 1989 p8 (AGB-McNair Queensland), plus the 1977–82 notices and letters in the sixth pass. No federal wave missing. |
| Spectrum (`Spectrum poll Labor`) | 1976–82, 1983, 1984–86, 1987–89 | Radio-spectrum and science hits (Age 22 Aug 1977 p3, 14 May 1979 p11); Age 24 Oct 1988 p13 (essay); SMH 28 Apr 1989 p2 (AGB-Spectrum Goldstein seat poll); SMH 14 Oct 1989 p7 (Saulwick Herald Poll special Melbourne and Sydney sample of 600 on Mr Peacock's tax and welfare package, 13 Oct 1989; voting intention question listed but no result figures printed; city sample, not national: lead only); Age 6 Jun 1987 p4 (Age Poll 23–31 May 1987: Labor 44, Liberal 33, National 10, Democrat 6, other 1, don't know 8, the stored Saulwick 1987-05-31). The 1983 and 1984–86 Spectrum hits are the stored Spectrum waves. |
| ANOP | 1983–89 | SMH 19 Aug 1987 p1 (NSW seats, state), others 1983 and 1987–89 pages not opened; SMH 15 Jul 1982 p1 hypothetical-leader poll already logged as a lead. |
| Quadrant | 1985–89 | Quadrant magazine mentions (SMH 8 Aug 1985 p9, Age 16 Jul 1986 p13, SMH 12 Dec 1986 p11) and the stored 1988-11-05 / 1989-10-22 Quadrant waves. |
| Newspoll | Mar 1985–Dec 1989 (fifth and sixth passes) | Only incidental issue, state or audience surveys opened; see those passes. |
**Not covered (unopened hits):** Morgan 1976–82 hits other than those already cross-checked to stored dates (SMH/Age Nov 1977, Nov 1978, Jul and Aug 1979, Oct 1980 pages); Morgan 1983–86 hits that fell on a stored date (not opened); 1986 Morgan hits (Jan–Dec 1986: 20 hits, none opened); ANOP 1983, 1988–89 hits; McNair 1983–85 hits (Mar 1984, Apr–May 1984, Jul 1984, Nov 1984); the 1976–77 by-age voting table (no download: downloads silently fail). Week-by-week windows were not run.

### 1972–1989, eighth pass: opened hits (worker fork, 2026-12-14)
Every page below was opened in the viewer (find-text on the search term). **Filed:** a basis note on `cyclePollBases["1983|ANOP"]` (`.build/imports/bootstrap-anop-1983-final-note.mjs`): SMH 8 Mar 1983 p12 ('ANOP detected late swing') quotes ANOP's Rod Cameron on the final survey (Sunday and Monday nights before the election, published in The National Times): 5 per cent swing to Labor, two-party 54.5 to 45.5 as ANOP printed it, about 1 per cent swing back to the Coalition on the second day. The stored 1983-02-28 row keeps the Herald table's primaries and the implied 2PP. No new voting rows: every federal wave in these hits was already stored.

| Hit set | Pages opened | What they were |
|---|---|---|
| Morgan Gallup 1986 (all 20 hits across the Jan–Jun and Jul–Dec windows) and Sep–Dec 1985 (10 hits) | SMH 30 Jan p3, 27 Feb p5, 20 Feb p3, 16 Jan p3, 10 Mar p1, 7 Jun p26, 6 Sep p5, 1 Oct p3, 15 Oct p3, 3 Nov p2, 29 Aug p11, 19 Dec p4; Age 20 Feb p18, 26 Jun p24, 22 May p15, 15 Feb p3, 6 Sep p3, 17 Jul p15, 23 Oct p16, 30 Dec p11; 1985: SMH 11 Dec p1, 21 Sep p26, 4 Nov p1, 28 Dec p10, 27 Oct p60; Age 14 Dec p24, 21 Oct p13, 30 Oct p2, 26 Nov p13, 19 Dec p13 | Reports of stored waves (Jan 1986 ALP 50, Liberals 43; Feb 1986 ALP 48, Coalition 46; mid-Sep 1986 ALP 42, Coalition 48), leader-approval items (Howard 33 per cent in Jan, 22 per cent in Feb), and Victorian, Tasmanian, WA, SA and Queensland state Morgans; trade-union and Queensland-election items; Don Aitkin's 30 Dec 1986 column on the weekly Morgan series. None is a wave missing from the store. |
| Morgan Gallup 1983 | SMH 10 Apr p4, 15 Sep p9, 22 Oct p1, 18 Oct p1, 12 Aug p9, 31 Jul p46, 26 May p7, 25 Jun p12, 24 Aug p6, 21 Jul p2, 23 Apr p13; Age 7 May p10, 5 May p17, 11 Jun p65, 20 Aug p10, 13 Aug p10, 24 Aug p19, 12 Aug p6 | State (NSW, Victoria, Queensland) polls, commentary, a Morgan Hawke-approval item (Age 12 Aug: 56 to 47 per cent between 23–24 and 30–31 July, matching the stored 1983-08-10 wave), an advertisement. |
| Morgan Gallup 1984–85 | SMH 3 and 7 Mar 1984 p1, Age 6 Aug 1985 p5 | NSW and South Australian state polls. |
| McNair 1983–85 | SMH 15 Mar 1984 p1, Age 23 Jan 1985 p8, SMH 9 Apr 1984 p4 ('How the polls performed' at the 1983 election: matches stored), Age 7 Mar 1983 p19, SMH 8 Jul 1984 p13, SMH 6 May 1983 p7, SMH 8 May 1984 p4, 21 May 1984 p1, 23 Nov 1984 p1 | NSW state, gambling, immigration, flag, and 1983-election retrospectives. None a missing federal wave. |
| ANOP 1983, 1987–89 | SMH 10 Mar 1983 p6 and 8 Mar 1983 p12 (above), Age 2 Apr 1988 p3, SMH 1 Jun 1988 p7, Age 19 Apr 1989 p10, SMH 19 Dec 1987 p29, Age 8 Jul 1987 p17 | Commentary and ANOP corporate stories. |
| Newspoll Jul 1986–Dec 1989 | SMH 26, 19 and 12 Jun and 3, 6 and 10 Jul 1987 (Ernie Chapple 'Poll Watch' tables of Newspoll, Morgan Gallup, Saulwick and others; main-series figures match the stored waves, marginal-seat and Adelaide Advertiser polls are not national); Age 6 May, 20 Jun, 4 and 11 Jul 1987; SMH 29 Feb, 24 Feb, 7 Mar 1988 and Age 21 Mar, 3 Oct 1988 (NSW and Victorian state polls); Age 10 and 27 Aug 1988, SMH 18 Oct 1988 (immigration, referendum); SMH 24 Jul, 30 Jun, 29 and 28 Jun 1989 (SBS and ABT surveys), SMH 14 Dec 1988 p1 (Newspoll Coalition ahead 2 points: the stored wave), SMH 11 Dec 1988 p6 (Cain rating), SMH 13 Apr 1989 p35 (Finpac); Age 18 Feb, SMH 20 Feb, Age 4 and 20 Mar 1987 (Feb 1987 hypothetical 'Sir Joh as leader', Coalition 52 per cent; Mar 1987 Newspoll Government 45, Opposition 46, Liberals 33, Nationals 13 = stored 1987-03-01); Age 22 and 25 Sep 1986 | All consistent with stored waves, or non-federal. |
| SMH 14 Oct 1989 p7 special Saulwick Herald Poll | Read in full | 600 voters, Melbourne and Sydney, 13 Oct 1989, on Mr Peacock's tax and welfare package: 23 per cent better off, 15 worse off, 43 no difference; the voting-intention question is listed in the methodology box but no vote shares are printed. No national voting or leader table. Nothing filed. |

**Still unopened in the windows searched:** Morgan Gallup 1984 (about 30 hits) and Jan–Aug 1985 (about 20 hits), and the 1976–82 Morgan hits (about 20, each within days of a stored Morgan wave date). Week-by-week windows were not run (wider windows were used throughout).

## Ninth pass: Morgan Gallup 1984-85 and Gallup (APOP) 1985 (SMH / Age, newspapers.com)

Searched 'Gallup' by window (split under the 10-hit cap) over 1984 (Jan-Dec), 1985 (Jan-Aug, plus Dec) and opened every hit.

- Morgan Gallup 1984 (Bulletin): no federal wave missing. Every federal voting and approval reading matches a stored row. One unresolved item: SMH 14 Sep 1984 reports coalition 43 against stored 41 for the nearest Morgan wave.
- Morgan Gallup 1985 Jan-Aug: all hits opened (SMH 4, 6, 22, 23 May, 3, 13 Jun, 4, 8, 10, 12, 15, 17, 18 Jul and the classified 'part-time interviewers' ads; Age 15, 22, 23 May, 13 Jun and others). Voting figures agree with stored waves: 8 May 43/49 (SMH 22 and 23 May, Age 23 May 'puts the Government at 43 and the Opposition at 49'), May poll Labor 40 in NSW, Jul 41 (SMH 12 Jul 'Labor 41, eight points behind'). No missing federal Morgan wave.
- Morgan approval, Dec 1984 - Aug 1985: Bulletin readings appear only as prose in the Age/SMH (Hawke 52 steady, Peacock up to 48, Age 23 May 1985 p3; Hawke 55 / Peacock 47, Age 25 Apr 1985 p5). The Bulletin CSV and cycleApproval stop at 1984-11-25 and these are single net figures without the approve/disapprove split the CSV requires, so they are listed as leads, not filed.
- NEW, filed: Gallup Poll (Australian Public Opinion Polls, McNair Anderson house) of the weekend 11-12 May 1985, Sun-Herald 19 May 1985 p13 (id 121128114): Labor 45, coalition 45, others 10, n=1,974; row 1985-05-12 (McNair Anderson), 2PP 49.5 implied. The March 1985 comparison wave (Labor 50) was not found in the index. Also in 1984: three Sun-Herald waves filed in 5ba74781 (Jun, Aug, Sep).
- Evidence not filed (Senate or regional): Morgan Senate Nov 1984 (n=1109 ALP 43, Lib 25, Nat 11, Dem 10, NDP 8; NSW 24-25 Nov ALP 40, Dem 10, NDP 12); Morgan Melbourne region Labor 58 (SMH 30 Nov 1984 p11); Gallup Sep 1984 age fragments; Morgan Victorian state poll (SMH 2 Mar 1985 p5: Labor 51, Liberal 41, Nat 7); NSW Wran approval series (SMH 21 Feb, 16 Mar, 23 Mar 1985).
- Other hits, no poll: ads, Thatcher/UK Gallup (SMH 17-18 May 1985), 1967 Roy Morgan reference (SMH 30 Apr 1985), AES/Morgan essays (Age 21 Oct, 26 Nov, SMH 14 Dec 1985), Age 19 Jul 1985 p13 (Morgan Gallup gender gap article, no new wave).
- Not covered in this pass: 1976-82 Morgan Gallup hits (see the next entry if present) and the March 1985 APOP wave.
- Cause of the first all-FAIL test run: macOS has no `timeout`; the loop prefixed every test with it. Reruns without it pass.

## Ninth pass, part two: Morgan Gallup 1976-82 (SMH / Age, newspapers.com)

Searched 'Morgan Gallup Bulletin' by calendar year 1976-1982 (each year under the 10-hit cap except 1977, 1980 and 1982 at exactly 10, so those years may hide further hits) and opened the news hits: 1976 828639843; 1977 121233100, 121353546 (referendum), 122605965, 126185920, 828657111, 828660075 (ads 828533247, 828535941, 828538107, 828711604); 1978 121175116 (state), 121231792, 121510936, 122622950, 123335980; 1979 121182761, 121243145, 121244203, 121906894, 121907747, 121959673; 1980 121402052, 121982317, 123499613, 123802229, 123807028, 123917126, 123917131, 123917204, 123917260; 1981 121841792, 121927553, 121931363, 121937700, 122633154, 123435102, 123469174; 1982 122030778, 122078782, 122123065, 122296685, 122297280, 122593583, 122621513, 122658210 (page image blank in the viewer), 126011161. 122679588 (SMH 3 Apr 1982 p13) did not load and is not read.

- Federal voting waves compared against stored rows and agreeing: Nov 1977 (Labor 45, coalition 40, Dem 8), Dec 1977 (43/46), Aug 1978 (51/39), Nov 1978 (51/41), Jul 1979 (52/40), Sep-Oct 1982 (51/40 then 47/45), plus approval rows for Jul 1982 (Hayden 38 net-of-table, Bulletin CSV) and Sep 1981.
- NEW, filed: Morgan Gallup of 4-5 Oct 1980, Bulletin 14 Oct 1980, reported SMH 15 Oct 1980 p1 (123917204) and 16 Oct 1980 p1 (123917260): Labor 49, Liberal/NCP 43, Democrats 7, others 1; row 1980-10-05 Morgan, 2PP 53.0 implied. The stored Morgan 1980-10-12 row (46.5/44.5/8.5) is a different wave.
- Not filed (state polls): Morgan Victorian polls (Age 11 Feb, 5 Apr, 8 Oct, 10 Oct 1981-82; SMH 14 Sep 1978 NSW Opposition 29, Age 13 Aug 1981 Thompson approval 62), Wilkes disapproval (Age 13 Dec 1980).
- Not covered: 1977, 1980 and 1982 searches returned the cap of 10, so unseen hits are possible there; 122679588 unread; March 1985 APOP wave not found.

### Ninth pass, part two addendum (half-year splits of the capped years)

Re-ran 1977 (Jan-Jun, Jul-Dec), 1980 (Jan-Aug, Sep-Oct, Nov-Dec) and 1982 (Jan-Jun, Jul-Dec) as half-year windows, all under the cap, and opened every additional hit: 1977 121216972, 121378350, 126186875, 126192734; 1980 123879976, 121987052, 828494569, 828676412 (ad); 1982 122115872, 122136688, 122679588, 122681745, 122682663, 122687358, 122145568, 122198288, 122297579, 122655653, 123393912.
- All agree with stored federal waves or are Victorian-state / non-voting (Falklands, abortion, IVF items): Nov 1977 (coalition 47, Labor 40), 20 Nov 1977 (46/42), late Jul 1980 (43/49), Dec 1982 (Labor 50, coalition 41), Sep-Oct 1982.
- Lead, not changed: SMH 1 Sep 1977 p4 (id 121378350) prints Morgan fieldwork of 13 and 20 Aug 1977, n=1,734: ALP 45, Liberal-NCP 41 (down 2), DLP 3, Australia Party 1, Democrats 7. The stored Morgan 1977-08-24 row reads 45/40/8/5 and 1977-08-13 reads 44/43/7/3, so neither matches the printed figures exactly. Possibly the same wave read differently by the mirror; left unchanged pending a second print source.
- With this addendum the 1976-82 Morgan windows are exhausted for the 'Morgan Gallup Bulletin' query. Not covered: other query wordings for 1976-79 ('Gallup Poll' without Morgan/Bulletin) and the McNair Anderson/APOP series in the Sun and Sun-Herald before 1984.

## Tenth pass: follow-ups from the coordinator (SMH / Age, newspapers.com)

1. SMH 14 Sep 1984 p9 (122723988), coalition 43 v stored Morgan 1984-09-05 coalition 41 (ALP 50 matches): a column on Hawke's popularity ('latest Morgan Gallup figures, stands at 50 per cent, compared to the coalition's 43'), with Hawke approval 69 v Peacock 37. No second print found (Age 12 Sep 1984 p12, 126651829, cites only the June poll). One un-sourced journalist's figure against a mirror row that sums to 100: left unchanged.
2. Aug 1977 Morgan (SMH 1 Sep 1977 p4, 121378350: fieldwork 13 and 20 Aug, n=1,734, ALP 45, L-NCP 41, DLP 3, Aust Party 1, Dem 7): searched 'Gallup poll' for 28 Aug-6 Sep 1977; Age 29-31 Aug and 3-5 Sep hits are ads, a Morgan uranium-policy poll (also SMH 31 Aug p8) and an unrelated book review. No second print of the voting figures. Stored rows left unchanged; logged.
3. March 1985 Gallup (APOP) comparison wave (ALP 50 per the 19 May 1985 report): searched 'Gallup poll' 10-31 Mar 1985 (SMH 16, 17, 23 (x3), 24, 26, 31 Mar; Age 26, 30 Mar); all are Morgan/NSW-state items, an American poll or essays. Not found.
4. Sun-Herald / Herald Gallup (APOP / McNair Anderson) waves 1976-83, searched with 'Gallup Poll Labor Government election' by quarter and 'Gallup Poll "total vote"' by half-year, plus 'Gallup "Public Opinion Polls"' by two-year windows (the last returned the 10-hit cap in every window, so more hits exist). FILED (10 waves, bootstrap-gallup-1976-82-herald.mjs): 1976-08-15 (SMH 22 Aug 1976 p7, 122636594), 1977-02-13 (20 Feb 1977 p2, 123125630), 1977-11-13 (19 Nov 1977 p4, 121218897), 1978-08-13 (20 Aug 1978 p33, 121499571), 1980-06-15 (24 Jun 1980 p15, 123994866; table in 123914403), 1980-07-13 (20 Jul 1980 p5, 123914403), 1981-10-11 (18 Oct 1981 p2, 122624547), 1982-02-14 (21 Feb 1982 p2, 122648854), 1982-08-08 (15 Aug 1982 p3, 122701709), 1982-11-14 (21 Nov 1982 p2, 122658640).
   Already stored and agreeing: 1977-12-04 (SMH 10 Dec 1977 p6), 1978-10-15 (21 Oct 1978 p4), 1979-08-12 (18 Aug 1979 p1), 1980-05-11, 1980-09-14, 1980-10-05, 1983 Feb waves (12, 19, 20 Feb 1983).
   Leads not filed: May 1978 Gallup (Lib-NCP 50, ALP 36, Dem 10, DLP 1, other 3; printed only as the comparison column in the 20 Aug 1978 table, report not found); Dec 1976 Gallup (Gov 49, Labor 45; SMH 2 Jan 1977 p21, 122602792, comment only); Aug 1981 Gallup (gap 5 per 18 Oct 1981); Oct 1982 (ALP 46, Gov 44, inferred from the 21 Nov 1982 'up 5 / down 3'); Gallup leader approvals (SMH 25 Jun 1977 p4: Fraser 44, Whitlam 45; 22 Oct 1978 p23: Fraser 35, Hayden 56; 20 Feb 1983 p2); Sun-Herald Gallup for most other months 1976-83 not surfaced by the index.
5. Morgan approval Dec 1984-Aug 1985: the convention for Morgan rows is net = approve minus disapprove (nets-only, pmPpm null; a row may carry only one leader). The 1985 prints give approval alone: Hawke 58 (Mar), 55 (Age 25 Apr 1985 p5, 122210866), 52 (Age 23 May p3), 47 (Age 3 Jul p1, 122208638); Peacock 56 (peak), 47 (Apr), 48 (May), 48 (Jul). Without the disapproval figure no net can be formed, so nothing is filed; the Age 26 Jan 1985 p1 (122126488) table gives Victorian Cain/Kennett approvals only. Open for a source printing the full breakdown.

Tenth pass, addendum (Gallup 'Poll ALP' two-to-four-month windows, SMH, Jan 1978-Dec 1979): no further voting-intention waves surfaced beyond those filed or already stored (12 Aug 1979, 21 Oct 1978, 10 Dec 1977). Gallup leader/approval leads (not filed; leader-ratings series): SMH 2 Jul 1978 p18 (121256883, best ministers: Fraser 29 'good', Peacock 26), SMH 21 Apr 1979 p2 (121303706, Hayden approve 53 / disapprove 29; Fraser approve 41 / disapprove 51), SMH 30 Sep 1979 p29 (121403638, most-admired person: Hawke v Buttrose). Not voting polls: SMH 16 Jul 1978 p5 (budget deficit), 4 Sep 1979 p11 (unions), 1 Oct 1979 p10 (refugees), 30 Apr 1979 p4 (British poll). Mar 1979 p7 is a British item.

## Eleventh pass: Gallup (APOP / McNair Anderson) leader readings and 1976-77 table

- SMH 21 Aug 1977 p37 (121330088, Sun-Herald 'How the parties fared'): a table of every Gallup first-preference result April 1976-August 1977 (Apr, Jun, Aug, Oct, Dec 1976; Feb, Apr, May, Jun, Aug 1977). Filed with the dated waves (bootstrap-gallup-1976-79-table.mjs): 1976-12-12 (SMH 26 Dec 1976 p5, 122729642), 1977-04-03 (17 Apr 1977 p55, 121256184), 1977-06-12 (fieldwork and n=2,035 from 25 Jun 1977 p4, 121385156), 1977-08-14 (the table article, n=1,933); Apr, Jun and Oct 1976 and May 1977 are month-only (dateApprox month, mid-month date). Apr 1979 wave (SMH 21 Apr 1979 p2, 121303706) has only ALP 45, Lib-NCP 44 printed: filed primaryOnly, month-approx.
- Gallup 'approve or disapprove of the way X is handling his job' as nets in cycleApproval (firm McNair Anderson, bucket 1975 for 1976-77, bucket 1977 for Apr 1979) and in newspapers-leader-ratings.csv: Fraser/Whitlam Apr 1976 (+22/-8, month-approx), Aug 1976 (+6/-6), Dec 1976 (0/0), Apr 1977 (-10/-18), Jun 1977 (-5/-2), Aug 1977 (-6/-5), Nov 1977 (-10/-11; table in SMH 20 Nov 1977 p7, 121223165); Apr 1979 Fraser -10 / Hayden +24 (month-approx). Dec 1975 (Fraser 54/37, Whitlam 40/55, the election-time reading) is in the same table but undated, so left out; the SMH 6 Dec 1975 p5 report of a Sun poll (ALP 40; fieldwork the last two weeks of November) is a lead against stored McNair 1975-11-27 (51/42): not resolved.
- Not nets (approve only, no disapprove printed): SMH 22 Oct 1978 p23 (121167970: Fraser 35, Hayden 56), 2 Jul 1978 p18 best-ministers table (no leader readings). Not polls: SMH 14 Feb 1978 p2 (Bulletin covers), 16 Mar 1979 p4 and 20 Mar 1979 p9 (British Gallup, Dr Gallup), 20 Oct 1979 p91 (Morgan Gallup interviewer advert), 9 Dec 1979 p64 (State premiers' ratings), 18 Feb 1980 p4 (Canadian poll).

Eleventh pass, part two (Gallup/APOP sweeps 1978-83, SMH): searched 'Gallup Fraser Hayden approve' by year 1978-82, 'Australian Public Opinion Polls' by half-year 1978-81 (the credit line on every APOP article), 'voting intentions Federal election held today Gallup' by year 1978-83, and 'Gallup Poll Labor Liberal' for Jan-Jun 1981 and Nov 1981-Jul 1982. Every hit opened. Result: the May 1980 row completed (SMH 22 May 1980 p9: Lib-NCP 44, ALP 47, Dem 6, DLP 1, others 2). Apart from that, no further voting waves: hits were APOP issue polls (NSW upper house SMH 12 Mar 1978 p5; freeways 30 Apr 1978 p37; women bosses 7 May 1978 p107; death penalty 21 Oct 1979 p30; police guns 11 Nov 1979 p46; MPs' pay disclosure McNair Anderson 21 May 1981 p10), Morgan/Bulletin items (SMH 3 Sep 1978 p53 Morgan Gallup: Labor 51, Lib-NCP 39, Fraser approval 31/Hayden up; 28 Mar 1982 p21, 24 Jul 1982 p12, 15 May 1982 p13), foreign polls, or State polls. Approve-only (no disapprove, so no nets): SMH 17 May 1981 p2 (122700794: Fraser 31, Hayden 48), 22 May 1980 p9 (Fraser 45, Hayden 44), 22 Oct 1978 p23 (Fraser 35, Hayden 56). Open leads, not found in the index: Apr 1978 and Jun 1978 APOP voting waves (May 1978 prints only as the comparison column in the Aug 1978 table); any Gallup voting wave between Oct 1978 and May 1980 other than 15 Oct 1978, 12 Aug 1979, 14 Oct 1979, Apr 1979 (primaryOnly); 1981 waves other than Oct 1981; 1983 Mar-Dec; 1984 Jan-May, Jul, Oct-Dec; 1985 Jan-Apr, Jun-Dec; 1986-87 (not swept in this pass).

Eleventh pass, part three (McNair Anderson 1986-87, SMH): 'McNair Anderson poll Labor Coalition' by half-year 1986-87. Filed: McNair Anderson 1987-07-01 (Melbourne Sun national phone poll, n=1,212: ALP 47, Lib 37, Nat 8, Dem/Other 8; SMH 6 Jul 1987 p13, 121151762). Already stored: McNair Anderson 1987-07-09 (exit poll, SMH 13 Jul 1987 p11 discusses it: ~2,000 voters in 40 of 148 seats, forecast a 1-point swing to the Government). Not filed (marginal-seat or non-national): Reark/Times on Sunday (8 marginal seats) and Reark/Sun-Herald (Barton and Lowe) 1-2 July 1987, McNair Anderson three-marginal-seats survey (SMH 15 Jun 1987 p6), Newspoll weighted Barton/Chisholm/Stirling 29-30 June; McNair Anderson Queensland National Party survey for Sir Joh (SMH 2 May 1987 p2, no figures). SMH 4 Nov 1986 p13 'The perils of polls' only cites McNair uranium results.

## Twelfth pass (Gallup/APOP summary tables, 1975–83)

- SMH 21 Sep 1980 p2 (123805805) prints every Gallup first-preference wave May 1978 – Sep 1980. Filed the seven missing waves (May 1978, Dec 1978, Feb 1979, May 1979, Feb 1980, Apr 1980, Aug 1980; month-only dates) and completed April 1979 (was primaryOnly; now Dem 8, DLP 1, other 2). `.build/imports/bootstrap-gallup-1978-80-table.mjs`.
- McNair 1975-11-27 (51/42, Canberra Times) v SMH 6 Dec 1975 p5 (123964839): different waves. The Sun poll published 5 Dec (fieldwork last two weeks of Nov) is Lib-NCP 53, ALP 40, AP 2, DLP 2, others 3; filed as 1975-11-30. `.build/imports/bootstrap-gallup-1975-nov-sun.mjs`.
- Opened and rejected: SMH 21 May 1980 p3 (122608418, May wave already filed), 15 Oct 1980 p1 (Morgan), 21 Feb 1982 p2 (122648854, Morgan/Bulletin-style state test poll), 5 Mar 1983 p1 (123937282, APOP 43/51 matches filed 4 Mar), 3 Apr 1982 p13 (Victorian State polls), 18 Apr/18 May 1981, 27 Mar/15 May 1982 (commentary; 18 May 1981 p1 122700481 cites a Gallup leader-preference only: Hawke 59 v Hayden 31, no VI).
- Still no VI wave found for 1981 Jan–Sep/Nov–Dec, 1982 Mar–Jul/Sep–Oct/Dec, 1983 Mar–Dec (post-election), 1984–87 beyond those filed; no later summary table of APOP waves exists in search results for 1981–85.

## Thirteenth pass (Gallup/APOP 1981–87 sweep)

- Filed three 1985 Gallup (McNair Anderson) waves: Sep (47/44, n 2,125; Sun-Herald 22 Sep p3, 123642186), Nov (47/44, Dem 7; Sun-Herald 17 Nov p22, 126166096) and Dec (50/40, Dem 9; SMH 27 Dec p3, 126018419, which also counts "eight surveys" in 1985). `.build/imports/bootstrap-gallup-1985-waves.mjs`. The 1985 Gallup Sep approvals (Howard 50, Hawke 66) print no disapproval, so no leader row.
- Filed the May 1981 Gallup leader-choice readings as `party-leader-choice` at 1981-05-10 (Peacock 42 v Fraser 39 as better PM; Hawke 59 v Hayden 31): SMH 16 May 1981 p5 (122701191), 18 May p1 (122700481). Fraser approval 31 and Hayden 48 (SMH 17 May 1981 p2, 122700794) print no disapproval, so no approve-disapprove row. No voting-intention print for that wave was found.
- Opened and rejected (Morgan/Bulletin, state, issue or foreign Gallup): SMH 1981 Apr 18 p7, Jul 19 p6, Aug 15 p4, Oct 31 p71, Nov 1 p74; 1982 Mar 27/28, Apr 3, May 15, Jun 20, Jul 8/13/24, Sep 10/26, Oct 5/7/22, Nov 18/26, Dec 3; 1983 Apr 23/28, May 15, Jun 4/12/25, Jul 28, Aug 12, Oct 8, Nov 14; 1984 Mar 4/15/21/23, Sep 27, Oct 9/18, Nov 15/28; 1985 Jan 26, Feb 21, Mar 23, Apr 3/14/25, Aug 20, Sep 2/4, Nov 4/11/27/28; 1986 Jan 1/18, Mar 13/20, Jun 30, Aug 14, Oct 15/30, Nov 4/10. Of these the 25 Apr 1985, 20 Aug 1985, 30 Jun 1986, 30 Oct 1986 and 10 Nov 1986 pages are McNair issue polls (no voting intention).
- No all-wave retrospective table after SMH 21 Sep 1980 turned up in 1981–86 searches ('Gallup' with first-preference/since/Government wording); the 18 Aug–Dec 1985 hits are single-wave reports.
- Not found: any APOP voting-intention wave in 1981 (Jan–Sep, Nov–Dec), 1982 (Mar–Jul, Sep–Oct, Dec), 1983 after the election, 1984 (Jan–May, Jul, Oct–Dec; filed Jun/Aug/Sep/Nov exist), 1985 Jan–Apr, Jun, Aug, Oct, and 1986 (no APOP voting intention printed; only issue polls).

## Fourteenth pass (Gallup 1985 count, 1984, 1987)

- Filed the August 1985 Gallup wave (ALP 45, Liberal-NP 44, Dem 9, others 2; Sun-Herald 18 Aug p2, 123461551). That makes six of the eight 1985 Gallup surveys SMH 27 Dec 1985 counts (May, Jul, Aug, Sep, Nov, Dec). The May report says Labor was down 5 on a March poll (so March is a seventh): the March wave and the eighth were not found: SMH 24/25 Mar and 2/16 Mar pages are Morgan, April's Gallup is a tax-mix issue poll (Sun-Herald 28 Apr p2, 121035711; Herald 25 Apr p1, 121027521) with no voting intention, and nothing in Jan–Feb, Jun or Oct.
- 1984 Jan–Jul: SMH 5 Feb p16, 17/20 Feb, 4/8/15/21/23 Mar are Morgan Gallup or the NSW state poll; no federal APOP wave.
- 1987 (Jan–Jun): "Gallup" pages 2 Jan p9, 21 Feb p26, 1 Apr p1, 5/7/12/17/19/26 Jun are Morgan-Gallup, UK Gallup or Cameron's research; the 19 and 26 Jun 'What this week's polls say' tables list Newspoll, Morgan-Gallup, Saulwick and the Advertiser poll, no McNair Anderson. No APOP voting-intention print after Dec 1985 was found.
- 1983 early-March and Nov–Dec 1984 'poll of polls' graphics: searches ('polls' Gallup Spectrum Saulwick, 1983-02-20..03-04 and 1984-11-01..12-12) returned no pages.

## Fifteenth pass (Aug 1987–1989 houses lists, March 1985)

- Aug–Dec 1987 and 1988–89: McNair Anderson hits are NSW state or issue polls (SMH 14 Aug 1987 p2 Darling Harbour; 23 Feb 1988 p4 and 21 Mar 1988 p8 NSW state election; 19 May 1988 p1 tertiary fees; 1 Jun 1988 p7 ANOP; 7 Jul 1989 p7 SBS audience; 9 Dec 1989 p6 radio ratings). No federal McNair/APOP voting intention was found after Dec 1985. Stored 1987 (from 15 Jul)–1989 houses: Morgan, Newspoll, Saulwick, Quadrant.
- 'This week's polls say' tables are indexed only for June 1987 (SMH 19 and 26 Jun, list Newspoll, Morgan-Gallup, Saulwick, Advertiser); for 1988–89 the phrase returned only SMH 21 Mar 1988 p8 (NSW) and 10 Aug 1989 p10 (Morgan Gallup, Coalition 43 v ALP 44, already a Morgan wave). Morgan 24 Feb and 29 Sep 1988 pages are Morgan waves.
- March 1985 Gallup wave: Sundays 3, 10, 17, 24, 31 Mar and Mondays/Tuesdays after searched ('Gallup poll' by three-day window, 'Gallop'): 17 Mar p16 (US poll), 24 Mar p16 and 25 Mar p41 (Morgan), 26 Mar p6 (NSW police), 31 Mar p44 (1981 Morgan) only. The March wave the May 1985 report cites is not in the index text.

## Sixteenth pass (Morgan/Newspoll/Saulwick 1987–89 against polls.json)

Stored 1987-01 → 1989-12: Morgan 26–32 a year (fortnightly), Newspoll 6–13 a year (monthly from 1988), Saulwick 4–11 a year, plus Spectrum 1, Quadrant 2, McNair 2; cycleApproval Saulwick 1987–89 monthly-ish and Newspoll 1987–89 monthly.
- Saulwick gap months searched (Age Poll, Aug and Oct 1987, Jan, Apr, Jul, Sep and Dec 1988): every Age/SMH hit was an already stored wave — Age 5 Apr 1988 p1 'Labor trailing by 12 per cent' (stored 1988-03-30, 36/48), Age 4 Jul 1988 p3 (poll published Saturday 2 Jul, Hawke 52, Howard 17: the stored 1988-06-28 wave and its leader rows), Age 5 Sep 1988 p1 (1988-08-31), Age 2 Dec 1988 p1 'Coalition takes the lead' (Labor 47→40, Coalition 43, stored 1988-11-30), SMH 5 Oct 1987 p2 (privatisation questions of the 1987-09-30 wave). No Saulwick wave in Aug 1987, Jan 1988, Jan 1989 appears in the index.
- Newspoll: published in The Australian, which newspapers.com does not index for these years; searches for the gap months (Jan 1987, late Apr 1987, Aug–mid-Sep 1987, Jan 1988, Apr 1988, Jan–mid-Feb 1989) returned no SMH/Age page, so no stored Newspoll wave could be checked or added.
- Morgan: stored dates are 14 days apart; the only long gaps are the Christmas breaks (9 Dec 1987→13 Jan 1988, 14 Dec 1988→11 Jan 1989). SMH 16 Dec 1987 p4 is the NSW state Morgan; SMH 5 Jan 1989 p3 (Coalition up 2 to 45, level with the Government) matches stored 1989-01-11 (45/45); SMH 14 Dec 1989 p1 (Government 2.5 behind) matches stored 1989-12-03 (42/44.5). No missing or conflicting Morgan wave found.
- Dec 1984–Aug 1985 Morgan approval: the only Morgan approve/disapprove table indexed is Victorian (Age 26 Jan 1985 p1, Cain/Kennett, quarterly); no federal print with both approve and disapprove found.
- Not done: a month-by-month open of every SMH/Age Morgan mention (several hundred pages) and any Newspoll/Morgan approval re-check beyond the stored rows.

## Seventeenth pass: Canberra Times (Trove) cross-check, 1985 and Jan 1987 leads

- Trove Canberra Times, March 1985 "Gallup poll" search: one hit (article 122503149, 14 Mar 1985 p7). It reports a Morgan Gallup (Bulletin) poll taken 23–24 Feb and 2–3 Mar: ALP 46, Coalition 46, Democrats 7. Stored 1985-02-27 Morgan row is 46/46/7, so it matches. It is not the missing APOP/McNair March 1985 wave.
- Trove's year filter did not hold on a second query (decade only) and its bot check makes bulk sweeps impractical; no further Canberra Times waves were listed. Nothing is filed to poll-leads.json from Trove.
- SMH 29 Jan 1987 p1 (121502253): "latest Morgan Gallup poll figures ... coalition three points ahead of the Government in the first poll of the new year; Howard approval rose three points to 31." That matches the stored 1987-01-14 row (Coalition 47, ALP 44), the first poll of the year, not the 28 Jan tie (46/46). Howard's 31 is approve-only, so it is not filed (Hawke 53 precedent).
- Stored Morgan rows from 1987-07-22 (cycle 1990) carry dem/dlp null and oth set (Dem/Other combined, e.g. 10) with no 2PP. This matches the Herald's phone-survey tables, which print Dem/Other as one figure from the 8–9 July 1987 wave (see the 1987|Morgan basis note). It is a printing convention carried from the source mirror, not a data flaw. Rows from 1988-05-21 onwards that itemise Democrats come from the 1990 retrospective.

## Eighteenth pass: coordinator conflicts, Saulwick spot check, 1985 Sundays

- McNair 12–13 Feb 1983 (Age 5 Mar 1983 p14 table 51/43/6 v stored 1983-02-13 51/45/4): resolved, no change. Sun-Herald 20 Feb 1983 p1–2 (126095946, 126095931), "Hawke leads Fraser as better PM": the Gallup poll over the last two weekends, 2,095 interviews, put Labor 51, Coalition 43 (the pooled figure the Age table shows); the first-weekend sample of 1,096 was Labor 50, Coalition 42 (stored 1983-02-06, confirmed by Sun-Herald 13 Feb p2, 126102879); the Labor lead was cut from 8 to 6 in a week. A 6-point single-weekend lead matches the stored 45/51/4 for 12–13 Feb, so the stored row is the second weekend alone and the Age table is the two-weekend pool. SMH 14 Feb p13 (126100465) is the Melbourne Herald repeat of the 6 Feb poll (50/42/8).
- Morgan Sep 1984 (SMH 14 Sep p9, 122723988, Steketee column: Morgan Gallup "stands at 50 per cent, compared to the coalition's 43"; stored 1984-09-05 50/41/5/4): NOT resolved. Searched "Morgan" 3–14 Sep, and "Morgan Gallup Labor" 3 Sep–1 Oct 1984; the SMH/Age hits were classified pages, a Victorian state poll (Age 22 Sep p10), the Morgan Ryan court case, and the Morgan poll of 15–16 Sep (SMH 28 Sep p9, SMH 29 Sep p13: Peacock approval 25; fieldwork weekends 15–16 and 22–23 Sep). No print of the early-Sep national table was found. The column's 50/43 leaves 7 for Democrats and Others, whereas the stored row has 41/5/4; either the column quotes a different wave from 5 Sep, or the stored Coalition and Other are wrong by 2. Left unchanged.
- Saulwick 1989-04-05 (stored 45/33): Age 7 Apr 1989 p1 (123068024) prints the Age Poll as Opposition 45, Government 33, so it matches. The poll is dated 5 Apr in the store and printed 7 Apr. SMH/Age 5 Apr and 5 Jul 1989 hits were not the poll tables (Age Poll cited in feature copy only).
- 1987–89 Newspoll/Morgan/Saulwick row-by-row comparison: NOT done beyond the above. Newspoll runs in The Australian and Morgan in The Bulletin, so neither is printed on the SMH/Age pages; only the Saulwick dates (37 stored rows, 1987-02-28 to 1989-12-06) can be compared and one was.
- 1985 Sundays: one search (Gallup Poll Labor, 1 Mar–30 Apr 1985) returned no Sun-Herald hits; the March APOP wave and the eighth 1985 wave remain unfound. 1981–84 gap-month Sunday search: not done.

## Nineteenth pass: Saulwick 1987–89 citations, Morgan Sep 1984 fix, 1985 and early-1984 Sundays

- Saulwick 1987–89 (36 stored rows): 33 already carry a bracketed basis note citing the SMH/Age page they were filed from (checked against `cyclePollBases` in this pass; numbers were verified when filed). The three without: 1987-07-10 (final wave, note sits in the 1987|Saulwick header: Herald 13 Jul 1987 table, kept); 1988-06-28 now cites SMH 1 Jul 1988 p8 (120445351) and Age 1 Jul p7 (120558838): Labor 44, Liberal 32, National 7 (L/NP 39), Democrats 11, others 6; earlier columns 45/43/8/4 and 39/46/8/7: matches stored 39/44/17; the row keeps the first fieldwork day (28 Jun; Tuesday and Wednesday evenings were 28–29 Jun) to avoid reshuffling derived files; 1989-10-09 now cites SMH 11 Oct 1989 p7 (123454986, Steketee): 2, 4 and 9 Oct, Labor 38, Coalition 41, Democrats 10, others 11: matches. 1989-04-05 had matched on Age 7 Apr p1.
- Morgan 1984-09-05 FIXED: Age 8 Sep 1984 p10 (121123106, Broadbent: 'This week's Bulletin poll has the Government at 50 per cent and the Opposition at 43') and SMH 14 Sep p9 (122723988) both print 50/43. Stored Coalition 41, others 4 became 43 and 2 (Democrats 5 kept; others the remainder to 100), 2PP re-implied (53.8). Age 4 and 5 Sep Gallup hits were Canadian polls.
- Sun-Herald Sundays searched one day at a time with 'Gallup' (hits opened; none carried a national voting-intention table unless noted): 1985 Jan 6, 13 (no hits), 20 (p45 Youth Survey), 27 (p8 McNair Anderson Gallup, 70% back the death penalty, n 2,020; p16 NSW state poll cite); Feb 3, 10 ('Gallup Labor': none), 17 (p53 Victorian state Gallup); Feb 24, Mar 3, 10 (none); Mar 17 (p16 American poll), 24 (p16 Greiner approval, Morgan), 31 (p44 'Morgan Gallup Poll (April 1981)'); Apr 7 (none), 14 (p43 Hawke factor chart, Morgan), 21 (p21 republic support, APOP issue poll), 28 (p1–2 Gallup on tax: 46 per cent prefer indirect taxes, issue poll only); Jun 2, 9, 16, 23, 30 (none); Oct 6, 13, 20 (none), 27 (p60 Morgan youth essay). 1984 Jan 1, 8, 15, 22 (none), 29 (p64/66 cricket 'Gallop'); Feb 5 (p16 Newsweek/Gallup on Reagan), 12, 19, 26 (none); Mar 4 (p2 NSW Morgan Gallup, Wran 52), 11 (p2 NSW polls), 18, 25 (none); Apr 1, 8, 15, 22, 29 (none). No new federal APOP/McNair Anderson wave was found; the March 1985 and eighth 1985 waves remain unfound, as do all other 1981–84 gap-month Sundays not listed.

## Twentieth pass: Sun-Herald Sunday sweep, 1981 to 1985 (single-day 'Gallup' searches)

- Searched one Sunday at a time with 'Gallup' (hits opened only where the page could carry a national voting-intention report). 1985 Feb 3, 10, 24 redone with the looser query: none. 1984 May to Dec and 1983 Apr to Dec: every Sunday searched, no federal voting-intention wave not already stored (hits were issue polls, state polls or inside pages; 21 Oct 1984 p3 prints Gallup approval only, Peacock 23, Hawke 74).
- 1982 (Mar 7 to Jul 25, Sep 5 to Dec 26): hits only on Mar 28 p21, May 23 p32, Jun 20 p40/p41, Sep 26 p3 (Royal pops poll), Oct 17 p24, Nov 7 p46, Nov 21 p2, Nov 28 p3, Dec 19 p3. Opened: Sep 26 (Queen/royals popularity), Nov 21 (Labor 51, Government 41, the 13-14 Nov wave, already stored as McNair Anderson 1982-11-14), Nov 28 (65 per cent favour a wage freeze), Dec 19 (Franklin dam opposition). No new wave.
- 1981 (all Sundays Jan 4 to Dec 27 except Oct 18, already stored): hits on Feb 15 p109, Mar 29 p4 and p104, Apr 5 p62, May 3 p20/p92, May 10 p17, May 17 p2, Jul 19 p6, Aug 9 p85, Sep 27 p24, Nov 1 p74; opened Mar 29 (82 per cent colour TV), May 17 (Fraser approval 31 per cent, Hayden 48 per cent approve, no disapproval and no voting intention, so not filed under the approve-only rule), Jul 19 (Sinai force poll). No new wave.
- Not done: the 'poll' fallback on Sundays with no 'Gallup' hit. Result: no new voting-intention row from this sweep; the March 1985 and eighth 1985 APOP waves remain unfound.

## Twenty-first pass: 'poll' fallback on Sundays without a 'Gallup' hit

- Method: single-day 'poll' search per Sunday (SMH/Sun-Herald), page-ranked hits, front-section hits (p1 to p5) opened. Positive controls, where a stored wave's publication Sunday was searched: 1981-10-18 p2, 1982-02-21 p2, 1982-11-21 p2 and 1984-09-16 p3 all came back under 'poll' as well as 'Gallup', so the fallback loses nothing the Gallup search found. 'McNair' as a keyword is not useful: it found nothing on 1984-09-16 and only unrelated pages on 1982-11-21.
- Coverage: every Sunday of 1981 (Jan 4 to Dec 27; Oct 18 as control), 1982 Jan 3 to Apr 18, and 1984 Jul 8, 15, 22, 29, Oct 14 and 21. Opened and rejected (not a national voting-intention report): 1981 Feb 1 p5 (Tasmanian party-funding inquiry), Feb 8 p11 (Telesay), Feb 22 p2, Mar 1 p1 (Levita telephone poll on Prince Charles as Governor-General), Mar 29 p4, Apr 12 p4/p5/p7, Apr 19 p1, May 10 p2/p5 (Sun-Herald radar poll, police poll), Aug 2 p2, Aug 23 p1/p2 (NSW state poll 57-37), Aug 30 p4, Sep 13 p4 (Manly by-election), Sep 20 p2/p3, Nov 29 p4; 1982 Jan 17 p1/p2 (Lowe by-election), Mar 7 p1/p3 (Levita breath-test poll), Mar 14 p4, Mar 21 p1/p2 (Victorian state polls), Mar 28 p2, Apr 18 p3 (NSW by-election); 1984 Oct 14 p4/p5.
- Result: no federal voting-intention wave found that is not already stored. The August 1981 wave (cited in the Sun-Herald of 18 Oct 1981 as the 5-point baseline) did not appear in any 'poll' or 'Gallup' hit on 9, 16, 23 or 30 August or 6 September 1981; it is probably in a paper or date this index does not read.
- Not done: 'poll' on Sundays 1982 Apr 25 to Dec 26, all of 1983, 1984 Jan to Jun, Aug to Sep and Nov to Dec, and 1985 Jan to Apr.

## Twenty-second pass: 'poll' fallback, 1982 Apr to 1985 Apr

- Method as in the twenty-first pass: single-day 'poll' search per Sunday (SMH/Sun-Herald), front-section hits and plausible inside-page hits opened.
- Coverage: every Sunday 1982 Apr 25 to Dec 26, 1983 Jan to Dec 25, 1984 Jan to Dec 30 (Sep 9 and 16 and Oct 7 to 28 were covered in earlier passes), 1985 Jan to Apr.
- Found: one wave not stored. Sun-Herald 21 Aug 1983 p3 prints the Gallup Poll (APOP) as 'According to the Gal-lup poll' (hyphenated across a line, so the 'Gallup' keyword search misses it): Labor 51, coalition 40, Democrats 8, with 49.5 at the election. Filed as McNair Anderson 1983-08-14 (.build/imports/bootstrap-gallup-1983-aug.mjs). No other 1983 APOP wave surfaced between March and December.
- Opened and rejected (not a national voting-intention report): 1983 Jun 12 p3 (sports poll), Jun 26 p4 (Hawke and 5 March polls, retrospective), Jul 10 p2/p3 (NSW early-election talk, religion survey), Jul 17 p2, Oct 9 p4, Oct 16 p4, Oct 23 p1/p2 (Queensland state election), Nov 13 p4, Nov 27 p3, Dec 18 p4; 1984 Aug 26 p2, Sep 2 p5, Sep 23 p3 (cites the Morgan Gallup in The Bulletin, already stored), Sep 30 p6, Nov 4 p7 (US poll), Nov 11 p1/p2 (doctors dispute polls), Nov 25 p4 (seat analysis), Dec 2 p2 (McNair Anderson election-day survey of voter groups, no voting-intention figures).
- Not done: the August 1981 weekday search (Aug 10 to Sep 8 1981), the March 1985 and eighth 1985 APOP waves remain unfound.

## Twenty-third pass: variant spellings control, August 1981 weekdays, June and October 1985

- Control for variant spellings: searching 1-31 Aug 1983 on 'Gal-lup', "Gallup Poll", "McNair Anderson" and 'poll Labor Liberal' did not return the Sun-Herald of 21 Aug 1983 p3 (image 122668623, filed in the twenty-second pass; its text hyphenates 'Gal-lup'). 'Gal-lup' and "McNair Anderson" returned nothing; the other two return about ten hits per window, so a month window is truncated. Only the single-day 'poll' search finds it. Variant-spelling month searches were therefore not run for other years.
- August 1981 weekdays (single-day 'poll', SMH and Age): Aug 10, 11, 12, 17, 18, 19, 24, 25, 26, 31 and Sep 1, 2, 7, 8. Opened and rejected: Aug 10 Age p1 (Richmond council poll) and p3 (air traffic controllers' opinion poll), Aug 11 SMH p5 (France) and Age p6, Aug 17 Age p1 (Kew by-election) and SMH p4 (Indonesia), Aug 19 SMH p6, Aug 24 Age p1 (Ulster) and SMH p3 (Hayden: Fraser won't call a poll), Aug 31 SMH p2 (NSW referendum), Sep 1 SMH p1 (bridge as an election issue), Sep 7 Age p1 (Victorian poll, Thompson/Wilkes), Sep 8 Age p1 ('Age Poll', Victorian). No national voting-intention wave; the August 1981 APOP wave is still unfound.
- 1985: Sundays Jun 2, 9, 16 and Oct 6, 13, 20 (single-day 'poll'). Opened and rejected: Jun 9 p1 and p2 (Sun-Herald exclusive survey on the tax white paper: 46 per cent agree with the shift to indirect taxation, 28.5 per cent better off; no voting intention). Jun 2, Jun 16 and Oct 6 hits are all on pages 14 and later; Oct 13 and 20 returned nothing. The March 1985 wave was covered in the twenty-second pass (Mar 3 to 31, none).
- Not done: gap-month Sundays 1976-80 and 1986-89 (stored McNair Anderson/AGB McNair months are listed in data/polls.json; about 130 Sundays fall outside them), and the Sundays after each election and budget in that period.

## Closing note (2026-12-15): what this audit does not show, and where to look next

The newspapers.com goal (no missing polls: voting intention, leadership ratings, demographic breakdowns) was stopped here by the user. It was not met and cannot be certified: every sweep kept finding waves earlier sweeps had missed (31 Mar 1993, Spectrum 23 Feb 1983, Sept 1977 Age Poll, ten Gallup waves 1976-82, 1985 Gallup waves, the Aug 1983 wave).

Known gaps
- Gallup/APOP: August 1981 (cited in the Sun-Herald of 18 Oct 1981 as the 5-point baseline), March 1985 and one more 1985 wave (eight surveys that year, six stored). 1981 (only Oct stored), 1982 Mar-Jul/Sep-Oct/Dec, 1983 Apr-Dec (Aug filed) and 1984 Jan-May/Jul remain thin.
- Not swept: Sundays 1976-80 and 1986-89 (about 130) with the single-day 'poll' search; Sundays after each election and budget first.
- Inside-page hits (p20 and later) on the Sunday sweeps were mostly not opened.
- 1996 Mar-Dec Newspoll and Morgan rows have no indexed print source (Age 27 Sep p6 and 28 Oct p12 AgePoll pages unopened). Newspoll (The Australian) and Morgan (the Bulletin) are not on newspapers.com, so their 1987-2001 rows can only be checked against Age/SMH reprints.
- Left as stored: Newspoll 23 Sep 2001 (no print source, no 2PP); approval-only prints not filed as nets (Morgan 1985 Hawke/Peacock, Howard 31 Jan 1987, others).
- Group tables: 1996-2001 pages mostly carry no sex/age/state columns (checked: SMH 14 Oct 1997, Age 5 Oct 1998, SMH 10 Apr and 30 Oct 2001); 1972-86 pollster group tables mostly unfiled.

Search-method lessons
- The index drops hyphenated 'Gal-lup', and month-wide windows return only ~10 hits, so a 'Gallup' or month search gives false all-clears. Single-day 'poll' searches found the hyphenated wave; use one with a stored wave's Sunday as a positive control.
- 'McNair' is useless as a keyword. Image pages have no text layer: read tables from screenshots (zoom out 3 clicks if blurred).
- Printed all-wave retrospective tables are the best gap detector (election-eve, year-end, anniversary pieces): SMH 21 Aug 1977 p37, SMH 21 Sep 1980 p2, Age 5 Mar 1983 p14, SMH 1 Oct 1998 p12, SMH 1 Mar 1996 p28. Look for more (1972, 1974, 1975, 1984, 1987, 1990, 1993, 1996, 2001 election-eve pieces).
- Downloads: 'Save as JPG' (Print/Download, Entire Page) works until the rate limit trips (~10 pages); one page per download, 60 s gaps. Do not bulk-crawl the account.

Potentially fruitful areas
- Other retrospective tables as above; Age Poll/Herald Survey anniversary and election-eve pieces.
- Saulwick Oct-Dec 1996 AgePoll pages.
- Gallup/APOP Sun-Herald Sundays in the thin months above, via single-day 'poll'.
- The Age and SMH (Sun-Herald) are the only Australian titles covering 1972+; no Australian pages after about 2001-02.

## Trove corpus recall, imports and remaining boundary (2026-12-15)

This section concerns Trove, not the newspapers.com sweeps above. It records both what is now filed and what is still unproven.

### Corpus and imports

- The full local metadata harvest holds 3,047,929 rows and 3,047,897 distinct article ids in 2,676 completed months. All 7,868 pollster-shortlisted OCR texts from the original search were checked against the current stores, not just the 3,167-row `data/trove-text.jsonl` sample.
- Voting intention: the ASRB 25–26 Nov 1972 wave (Trove 110623133), ALP 51.9 / L-CP 41.9 / DLP 3.8 / Others 2.4, is now in `data/trove-primary-vote.csv`. Its source polled 25 marginal electorates in every State, so it is raw scoped evidence and is explicitly excluded from national cycle aggregates.
- Leadership: 232 source-verified records were added to `data/trove-leader-approval.csv` and `data/trove-preferred-pm.csv` (187 approval/party-choice and 45 preferred-PM). Another 52 all-voter waves or supplements now land in `cycleApproval` through the idempotent `.build/assimilate-trove-leadership.mjs`. Other measures, incomplete approval rows, `base != all` and the distinct 5–6 Aug 1989 single-week sample stay raw-only. Its pooled-wave preferred-PM comparison, Hawke 57 / Peacock 29 from Trove 122275160, supplements rather than replaces the existing pooled wave. Plainly printed number words were re-read and filed; damaged or conflicting tokens remain excluded in the source ledger.
- Demographics: 65 inert evidence tables (19 voting/decidedness and 46 leadership/preferred-PM), 48 primary sources and 515 verbatim numeric cells were generated into `data/newspapers-group-tables.json`. Single-party, Senate, ACL, 2PP and partial cells are labelled, never arithmetically completed or silently added to the live vote-by-group model.
- National direction: all 536,970 metadata records dated 1940–95 and 6,144 dated 1996–2025 were screened for country-direction wording and historic variants, plus every currently cached OCR text. No qualifying Australian national-direction reading is missing. Economic confidence, issue-specific direction, government performance, personal-life measures and foreign/state polls were not relabelled as national direction.

### Known remaining boundary — not an all-clear

- `refresh-trove-archive.mjs` previously matched raw search-result markup, missing genuine candidates whose pollster names were split by `<em>` or entities. `.build/trove-candidates.mjs` now normalises that text and adds conservative house aliases plus federally contextual unbranded reports. The selection expands from 7,868 to 19,891 reports.
- Only 7,870 OCR texts are currently cached. Another 12,021 nominated reports have no cached official OCR. Direct fetches, an isolated headless browser and the user's Chrome all returned Trove's Anubis/bot-check page instead of source text on 15 Dec 2026. Those wall pages were never imported as evidence. `fetch-trove-source.mjs` can replay the existing cache using `TROVE_OFFLINE=1` and `TROVE_CACHE_DIR`; it requires a real zone-based OCR document and generates text-rendition PDFs without pretending they are newspaper facsimiles.
- The expanded OCR census is therefore unfinished. The initial 7,868-text audit and full-metadata direction check do not prove that there are no further federal voting, leadership or demographic records inside those 12,021 unread reports.
- The remaining source conflicts and explicit scope exclusions are preserved in `.build/trove-leadership-src/unresolved.json` and `.build/trove-demographics-src/unresolved.json`; they are not resolved by arithmetic, party sums or model memory.

### Replay and checks

- `node .build/test-trove-candidates.mjs`, `.build/test-fetch-trove-source.mjs`, `.build/test-trove-primary-vote.mjs`, `.build/test-trove-leadership.mjs`, `.build/test-trove-leadership-assimilation.mjs`, `.build/test-leader-splits.mjs`, `.build/test-trove-demographics.mjs` and `.build/test-newspapers-group-tables.mjs` pin the recall logic, source quotes, figures, schemas, cycle gating and generation idempotence. The split archive also carries all 94 eligible all-voter ratings, with subgroup bases filtered out.
- `node .build/newtracker/validate.mjs` reports zero errors after the imports; the history and rebuilt-site assets reconcile, and `--tree HEAD` asset-reference checks pass.
- Next action for a genuinely complete Trove answer: when Trove supplies real OCR again, run `.build/harvest-trove-text.mjs` to resume the 12,021 pending texts, then adjudicate those against these newly filed records instead of starting from the old 7,868-row shortlist.

## Expanded Trove retrieval and source-linked reconciliation (later on 2026-12-15)

### Retrieval is no longer the blocker of the old section

The earlier 12,021-pending figure above is a historical record of the wall-blocked run, not the present state. The recovered session-based harvest fetched every one of the 19,891 selected articles' corrected-OCR files; no selected id now lacks a cached file. There are 19,894 cached texts in total, including three additional directly pursued reports. A cached file alone is not eligibility evidence: some are foreign, state/local or non-political reprints, and a damaged or blank OCR region must be checked against a readable facsimile if its metadata suggests a relevant table.

### Source-verified additions beyond the figures in the previous section

- The Morgan Gallup Poll of **3–5 January 1992**, [Trove 118164139](https://trove.nla.gov.au/newspaper/article/118164139), is now represented by a complete printed national primary vector: ALP 35, Lib/Nat 49, Democrats 7, Other 9. Its source has no printed sample, undecided or disapproval figure. The same image prints Keating approval 25 and Hewson approval 62, kept as approval-only raw ratings rather than preferred-PM or complete net ratings. The retained native PDF and transcription are `.build/poll-articles/Trove articles/trove-118164139-native.pdf` and `-voter-intents-transcript.html`; the latter links back to the Trove article. The manifest retains both `articleUrl`/`externalUrl` and the self-hosted PDF, rather than losing the primary link. This wave is in the repository's **1993 cycle**, whose boundary runs from the 1990 election to the 1993 election; it is not an additional 1990-cycle wave.
- A July 1947 table is represented on both of its printed bases through [Trove 245092250](https://trove.nla.gov.au/newspaper/article/245092250): raw Labor 49, Liberal-Country 40, Independents 3, uncertain 8, and a separate allocated 53/44/3 account. The raw undecided share is not replaced by the allocation. That added source brings the corroborated Trove undecided input to 36 waves and the model store to 1,465 waves over 21 terms. Its late-term confidence band is broad—1947-07 is modelled at 8.2 (6.6–10.1), and the following October's upper band reaches 30.9—not a falsely precise estimate. The model validator retains the raw-share range and tests confidence intervals on their proper finite 0–100% share scale; a general 30% confidence-band ceiling was not a mathematical constraint on a percentage.
- Four additional ordinary historical waves are now in `cyclePolls`, supported by the December 1985 generic-Gallup wave, two complete September/October 1989 Morgan waves and the illustrated January 1992 Morgan wave. The manifest replays to **71 canonical waves, 13 enrichments, 228 exclusions and 84 retained source groups**. Re-running the governed addition produces no further rows; it does not allocate unprinted cells or overwrite a mirror conflict.
- Eleven further verified Morgan approval/PPM records were added or supplemented in their correct 1989–90 cycle dates. Repeated leadership assimilation is idempotent: all **110** applicable records are identical and none awaits application. Current derived leadership data contain all **153 eligible all-voter Trove ratings** in **3,344 waves**. The new raw CSV stores contain 83 voting-intention records, 591 leadership-rating/other-specified-leadership records and 123 preferred-PM records; every data row retains its direct Trove article URL. `cycleApproval` does not inherit approve-only, alternate-matchup, subgroup or unknown-base rows.
- Current demographic evidence preserves all 69 original voting and 18 original leader tables, and totals **113 voting tables (44 Trove additions), 102 leadership tables (84 additions), four switch tables and ten inert raw tables**, with **1,240 checked numeric cells**. Raw demographic, recalled-vote and conditional-leadership data are kept at their stated bases. They are not promoted to complete party vectors or national group-history waves merely because partial data exist.

### Deliberate exclusions and still-open review

The native-image fallbacks that prompted blank-OCR checks were also individually classified where necessary: [Trove 245297300](https://trove.nla.gov.au/newspaper/article/245297300) is a holiday-intentions report, [Trove 266646466](https://trove.nla.gov.au/newspaper/article/266646466) is British housing satisfaction, and [Trove 283156854](https://trove.nla.gov.au/newspaper/article/283156854) is a local garbage-scheme poll announcement, not one of the target national poll results. These are not treated as missing poll waves.

The **expanded-corpus final adjudication is still open**. Retrieval completion is not census completion. The era-bounded review checks newly available corrected-OCR source bodies against all voting-intention, leadership/preferred-PM, demographic and genuinely national-direction stores. It preserves foreign/state-only, issue-only, party-choice-only, already-represented, partial-base and damaged-OCR distinctions instead of reducing them to one catch-all absence claim. The explicit unresolved/conflict ledgers remain in `.build/trove-leadership-src/unresolved.json`, `.build/trove-demographics-src/unresolved.json`, the VI exclusions and these notes; no unadjudicated candidate is to be converted into an assertoric “not polled” conclusion. **A complete-coverage claim is not warranted until the remaining era reconciliation has been independently checked and reconciled to those statuses.**

## Supplemental recall, later imports and corpus reconciliation

### Current verified data state

- November 1947, [Trove 230560271](https://trove.nla.gov.au/newspaper/article/230560271), supplies the raw 44 Labor / 45 Liberal-Country / 3 Independent figures and eight undecided, plus a distinct recall-conditioned 49/48/3 allocation. The January 1948 reprint explains that earlier adjusted figures complied with revised statistics. The existing adjusted 46/50/4 canonical allocation now carries that raw source and the undecided share rather than inventing a second aggregate wave. February and November 1947 therefore remain separate raw observations, with the raw undecided series supporting 1,466 wave records over 21 modelled terms.
- The checked VI store now has **85 data rows**, while the raw leadership stores have **715 rating/leadership rows and 149 preferred-PM rows**. Those totals intentionally include incomplete, subgroup, party-choice and other scoped records; they are not counts of complete national waves. Independent parsing confirmed a canonical direct Trove article URL on all **949** raw records. The source-qualified later leadership batches added a further **16** cycle additions or supplements, after which governed replay produces zero new rows.
- The derived leadership splits total **3,355 waves**, with all **166 eligible complete all-voter Trove job ratings** represented. An exact same-house/date corroboration may supply a missing leader label, but never change a figure; the test also proves that a conflicting reading cannot borrow its named leader. Unstated respondent bases and approve-only or different-measure rows stay outside the national aggregate.
- Demographic evidence has grown to **115 voting tables (46 Trove additions), 105 leadership/action tables (87 additions), four switching/recall matrices and 13 inert raw tables**, with **1,416 source-checked numeric cells**. All original 69 Newspapers.com voting tables and 18 ASRB leadership tables are preserved. Commonwealth-scope marginal-electorate, Senate, conditional and damaged-cell findings remain scoped raw evidence rather than silently becoming national House toplines or complete model vectors.
- The regular historical manifest remains at **71 waves, 13 enrichments, 228 exclusions and 84 retained source groups**. Additional raw-only candidate evidence is not mistaken for aggregate admission. The full `npm test`, validation, historical replay, generated-data build and asset-link regressions passed after these imports; the separate CPI guard warnings do not originate in this work.

### What “retrieval complete” covers now

- `data/trove-poll-articles.csv` has **20,160 unique current candidate IDs**. All 7,868 original IDs are retained. Every one of those selected IDs has a local corrected-OCR file; the final 20 were retrieved with `node .build/harvest-trove-text.mjs`, after which the missing-file count was zero. The committed `data/trove-text.jsonl` is still only the documented 8 MB capped sample, not the complete corpus or a sufficient source adjudication.
- A separate audit of the 3,047,897 unique metadata articles led to **258 additional reviewed sources** beyond the original pollster-name selection. Those IDs and their metadata are retained by the archive generator through the three `trove-coverage-review-extra-*.json` ledgers. Where the metadata supplies no pollster, the archive explicitly says `Unattributed in metadata`; a review does not invent a house. `supplementalTroveIds()` requires every declared review target to reconcile once to a reviewed record, preventing an unreviewed leftover from being hidden by the counts.
- The native 1992 table is still an explicitly evidenced facsimile transcription, not corrected OCR. The one November 1947 raw/allocation distinction is likewise preserved rather than smoothed into the canonical allocation. The restricted 1972 ASRB marginal-electorate results, one-sided PPM, approve-only job ratings, party-leader choices and subgroup measurements all retain their own printed populations and measure names.

### Residual review and remaining boundary

The next nominal-ID reconciliation was deliberately kept independent of number inference. A residue review covers **7,168** articles: 6,586 non-eligible, 492 already represented/reprinted, **70 raw/eligible candidates** and **20 unresolved**. All 7,168 assigned IDs, source links and 7,248 quoted fragments pass independent validation; an initial eleven missing disposition reasons are repaired by the owner. A first-half measure-cue review covers **784** more: 661 non-eligible, 91 represented/reprinted, **30 raw/eligible candidates** and **two unresolved**, again with every assigned ID and quotation verified.

The remaining review and import boundary is **not closed**. The initial second-half report inadvertently split the unfiltered list. Its corrected version contains the required 784 records: 736 non-eligible, 31 represented/reprinted, **12 raw/eligible candidates and five unresolved**. The distinct unfiltered-offset set is retained separately and its quotation checks also pass: 721 non-eligible, 38 represented/reprinted, **22 eligible candidates and three unresolved**. Its 22 eligible IDs include seven already in the residue and three already in the first-half set, so the four reviews together leave **124 distinct eligible source IDs and 30 distinct unresolved IDs** to reconcile against the actual stores. No double counting is permitted merely because an article appeared in more than one review.

`.build/test-trove-coverage-ledgers.mjs`, now in `npm test`, pins exact selected-ID order as well as canonical links, reason text and contiguous quotations. It replays 18,659 quoted fragments when the local corpus is available, handles the older nested-ledger shapes and maintains a separately declared structural-only check when the local OCR cache is absent. New raw candidates are being checked against the existing stores and may be imported only with a literal source, exact printed scope/base and a compatible schema. No leader counterfactual, economic confidence, issue-only result, foreign/state reading, publication-day fabrication, unexplained sample or numerical residual can enter a different national series on the strength of these lists alone.

These source reviews remain bounded by what Trove and the saved metadata return, the photographed/OCR content actually available and the stated alias/metadata recall passes. Neither keyword selection nor the existence of a large ledger proves gross absence, and full OCR retrieval does not prove that every printed poll is compatible with a national model. The objective warrants a no-further-eligible-records conclusion only when the outstanding candidates and unresolved source cases have evidence-backed dispositions in the right store or explicit unresolved ledgers, with their quotations independently replayed. **The present work is a broadened, source-linked reconciliation with verified additions, not yet an exhaustiveness guarantee.**

## Two ancillary captures and a poll-specific chronology correction

The two source-capture failures outside the 20,160-ID metadata-selected index were separately recovered into their existing documented captures:

- [Trove 110671548](https://trove.nla.gov.au/newspaper/article/110671548), *The Canberra Times*, 31 August 1971, retains both corrected OCR and a native page capture. Its ANOP report is a distinct national party-support vector: **ALP 45, Government 47, DLP 6, Independents 2**, for the weekend before Gorton's March prime-ministerial replacement, identified by the existing historical research as ending 7 March. The previous wave had inherited 7–8 August from the article's separately reported Gallup comparison around Gorton leaving the Defence ministry. The chronology correction is now scoped to the Gallup reading only. `RE_IDENTIFIED_WAVES` migrates the existing ANOP row rather than adding an extra wave, and requires every vote, sample and raw figure to be identical. Historical replay consequently remains **71 waves, 13 enrichments, 228 exclusions and 84 retained source groups**, with the original Trove link intact; the repeated update adds nothing.
- The same article's damaged Gallup average-cell OCR cannot be completed arithmetically. Its available facsimile cuts off in that portion of the discussion, so the unverified DLP digit remains null instead of becoming an inferred nine or ten. The independently printed local sample counts are not silently converted into a normal survey wave or merged with another Morgan observation. The separate secondary month summaries and retrospective election-result comparisons retain their own limitations rather than becoming new national series.
- [Trove 282085883](https://trove.nla.gov.au/newspaper/article/282085883), *Queanbeyan Age*, 22 August 1973, supplies a **recent ANOP Labor 51 / Opposition 43** comparison. The contemporaneous Bulletin corroboration identifies its late-July Labor 51 as national House first preferences, so it is primary-vote evidence, not PPM or an endorsement poll. The existing historical adjudication deliberately records July at printed-month basis and leaves minor parties, sample and exact fieldwork day unprinted; it remains outside the national cycle wave because a majors-only month reading does not meet that model's base and period requirements.

Neither ancillary article supplies a new eligible national-direction observation: political criticism, economic-commentary context, party support and state-election advocacy are not country-direction measures. The source-specific recovery is distinct from the ongoing raw-record imports and does not, by itself, establish completeness over undocumented or as-yet-unreviewed OCR text. The two clearly identified ANOP readings are now represented in the primary CSV. The damaged two-weekend Gallup average and secondary month summaries are instead explicit open entries in `data/poll-leads.json`, with the same Trove article link, so missing labels and unresolved wave identities are not silently omitted or fabricated.

## Second-half materialisation and coverage ledger

The first-half and second-half candidate batches are now both materialised, rather than merely reviewed:

- `data/trove-primary-vote.csv` has **112 rows**. This includes the two clearly identified ANOP recoveries, six first-half primary additions and four accepted B observations. The latter are the separately sourced AGB-McNair and Morgan February 1993 rows, Morgan's exact 45.5/45.5 tie in March 1987 and Gallup's one-sided approximately-55 Government support in March 1950. No unprinted counterpart, sample or residual party is inferred from these partial observations.
- `data/trove-leader-approval.csv` contains **753 raw approval, performance, party-choice and leader-related rows**, and `data/trove-preferred-pm.csv` contains **155 rows**. These include different measures and respondent bases; they are not counts of national all-voter series. The curated leader builder accepts 632 approval-format and 142 preferred-PM observations, leaving **133 complete job-rating records and 121 complete preferred-PM pairs for main review**. Derived `data/leader-splits.csv` contains **3,359 waves**, and all **170 eligible** all-voter Trove job ratings are represented. Subgroup, government-performance, alternative-matchup and unknown-base records remain out of the national aggregate path.
- The two additional compatible preferred-PM observations are now in the cycle-opening 1990 series: AGB McNair **38 Keating / 34 Hewson on 21 November 1992** and Morgan **39 Keating / 47 Hewson on 8 March 1993**. The publisher-style labels `AGB-Bulletin` and `Morgan (Time magazine)` join those established houses only; their literal raw labels are retained. Literal KGB McNair, unnamed-Herald and government-performance sources were not renamed to manufacture an aggregate. Curator-specified `cycleEligible:false` exclusions now survive through explicit signature checks, even though that flag is not a CSV column.
- `data/newspapers-group-tables.json` now has **63 inert raw tables**. Across all generated source-evidence tables there are **202 voting/leader/switch/raw records and 1,800 checked numeric cells**, excluding 69 preserved Newspapers.com voting tables and 18 preserved ASRB leader tables. The complete core store has **289 tables across those lanes**, and all 63 pre-2006 live group reconciliations remain unchanged. Newly scoped B evidence comprises twelve inert tables, 58 rows, 144 row cells and three separately quoted sample counts; it does not generate group-history or cycle aggregates. The ASRB 25-marginal-seat readings remain raw and subgroup-scoped, not national undecided observations.
- `data/undecided-history.json` contains **1,468 waves** and `data/undecided-history-model.json` retains **21 terms**. Thirty-nine source-explicit Trove undecided observations feed it, including nationwide 10% in May 1948. The source-specific ASRB/25-seat exclusions prevent another opaque local base becoming a national percentage.
- Historical primary replay remains **71 waves, 13 enrichments, 228 exclusions and 84 retained source groups**. The erroneous ANOP date was re-identified to 7 March 1971 **without changing any vote or raw figure**; the different Gallup paragraph’s August chronology was not applied to that ANOP poll. Repeated replay and cycle-leadership application are zero-change/idempotent.

### Candidate disposition and source preservation

The bounded residual/measure reviews reported **70 eligible and 20 unresolved residue sources**, then **32 first-half source cases**, plus **42 proper-B and alternate-B source ids**. Their overlap-aware initial ledger had **124 nominal eligible source ids and 30 explicit unresolved ids**; each is now either source-qualified raw evidence, a checked duplicate/no-op, an appropriate scoped table or a retained unresolved disposition. One further source that initially appeared usable, `127223003`, is explicitly date-unresolved rather than arbitrarily assigning it a polling month. Current disposition reports have **70 duplicate rows in 32 sources** and **217 unresolved rows in 110 source groups**. Those totals deliberately include both complete and partial measurements, not new waves.

Examples of the retained boundary are:

- [247304074](https://trove.nla.gov.au/newspaper/article/247304074) restates the May 1948 Gallup/APOP national distribution and allocation already supplied by [228810785](https://trove.nla.gov.au/newspaper/article/228810785). Its separate seat-band cohort detail is retained, but there is no second national wave or duplicate undecided observation.
- [133930376](https://trove.nla.gov.au/newspaper/article/133930376) has Keating 35 versus 45 with Hewson 49 in related Morgan PPM printings; no preferred-PM value was selected. [200473300](https://trove.nla.gov.au/newspaper/article/200473300) retains incompatible/unattributed Newspoll-time evidence and does not produce a wave.
- The Henty Group B sum of 110, mixed Morgan/Newspoll attribution, Senate/local percentages, conditional counterfactual questions and OCR-damaged approval strings stay at their printed scopes. No residual is supplied by subtraction, and the literal KGB/Herald and party-choice labels are not silently rewritten into eligible national poll series.
- The [1971 ANOP/Gallup analysis](https://trove.nla.gov.au/newspaper/article/110671548) contains a damaged two-weekend average and secondary month summaries whose party wording/base is unresolved. Those remain openly linked leads; no missing party name, DLP digit or exact survey date was inferred.
- The [1973 ANOP report](https://trove.nla.gov.au/newspaper/article/282085883) supplies the clearly labelled Labor 51 / Opposition 43 pair, corroborated as national House first preferences in the contemporaneous Bulletin. Its month placement and missing minors/sample remain explicit rather than being upgraded into a majors-only cycle wave.

The 42 second-half source inputs also have **42 retained HTML/PDF evidence pairs** under `.build/poll-articles/Trove articles/trove-remaining-b-&lt;article-id&gt;.html` and `.pdf`. They are captured corrected-OCR and text-rendition PDFs, **not native facsimiles**, prepared through the existing offline source helper. Other sources retain their native facsimile or explicitly transcribed evidence, including the 1992 image-backed Morgan table; no poll figure is supplied by an LLM without a verbatim source replay. The 1992 native-image receipt has not been replaced by plain text.

### Country direction and the limit of this census

The expanded selected-corpus screen still finds no eligible national **country-direction** wave to import. Economic confidence, in particular [122274329](https://trove.nla.gov.au/newspaper/article/122274329) on whether the economy is heading in the right direction, is not national right-direction/wrong-track. Party support, personal leadership ratings, issue-specific opinion, foreign/state polls and local government results are not substituted for country direction.

Full local retrieval now covers every one of the **20,160 metadata-selected ids**, including the reviewed 258-source supplemental recall. The cached monthly index still represents **3,047,897 unique article ids across 2,676 completed months**. That retrieval is independently checked by the ledgers: cached source text is read, every proposed figure is replayed to its literal printed source where possible, and duplicate republishing is not a new poll.

This is not an assertion that every newspaper poll ever published is discoverable through the chosen selectors, or that all images are legible. `data/trove-text.jsonl` remains an **8 MB capped sample**, not the entire corpus; local OCR-corpus `.matilda` caches are scratch not published data. Unreadable facsimile/DLP cells, unknown respondent bases, conflicting mirrors and secondary unattributed summaries remain distinctive holds. The result is a source-linked reconciliation of the nominated and supplementary samples, not an unbounded completeness guarantee beyond the available corrected OCR and metadata search classes.

Focused checks already verify the 112 primary rows and their canonical Trove links, **176 source digests**, the **10,106 leadership assertions**, the **301 residue assertions**, the demographic source tables and 1,800 checked cells, model idempotence, the 71-wave historical replay and the undecided/leader derived stores. Whole-repository/site testing is reported separately with its actual completion state and any unrelated warnings.
