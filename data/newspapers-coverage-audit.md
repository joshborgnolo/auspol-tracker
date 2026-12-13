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

Filed: three cycleApproval rows, Saulwick, `data/newspapers-leader-ratings.csv` (8 rows), via `.build/bootstrap-age-poll-leaders-1974-75.mjs`.

### Demographics

The Who-votes schema (`data/group-history-waves.json`, `data/demographics.json`) holds primary-vote tables from 2006, in the wave format with state/gender/age dims. It cannot take a 1970s leader-popularity breakdown or a pre-2006 table, so the breakdowns read on the pages above are recorded in `data/poll-leads.json` (leads dated 2026-12-13), not filed.

### Not done in this slice

Week windows for 1972–73 and 1976–89, Quadrant 1988–92, Gallup/Morgan 1983–86 month searches, the six uncited store rows (ANOP 1974-05-05, Spectrum 1987-03-22, Saulwick 1988-08-03, 1988-09-03, 1988-10-04, Quadrant 1989-10-23), and the cited 1978–86 pages. The claim of no missing polls is **not** shown for 1972–89 beyond the pages listed.
