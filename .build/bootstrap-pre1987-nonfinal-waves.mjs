#!/usr/bin/env node
/* Pre-1987 non-final waves from houses other than Morgan, read from the Canberra Times' own poll reports on
   Trove (page scans hosted in data/). Each row carries the figures the report prints; nothing is inferred from
   a neighbouring poll. Where the report omits Democrats/others the lane stays null and the 2PP stays null
   (primaryOnly) rather than being implied from an incomplete row. Idempotent: a row is added only if no row of
   that house sits on that date; a house×cycle note gets its sentence appended once (marker-guarded).
     node .build/bootstrap-pre1987-nonfinal-waves.mjs          dry run
     node .build/bootstrap-pre1987-nonfinal-waves.mjs --apply  write data/polls.json */
import { readFileSync } from "node:fs";
import { writeAtomic } from "./atomic-write.mjs";
import { FLOW_ERAS, impliedEraAlp2pp } from "./newtracker/flows.mjs";
const H = "https://auspoltracker.com/data/";
const D = JSON.parse(readFileSync("data/polls.json", "utf8"));
const WAVES = [
  { bucket: "1975", date: "1975-11-27", firm: "McNair Anderson", lnp: 51, alp: 42, dem: null, oth: null, primaryOnly: true,
    key: "McNair Anderson",
    note: "The McNair poll published on Thursday 27 November 1975, as the Canberra Times of 29 November (page 2) reports it: Liberal-NCP 51 per cent, Labor 42. No Democrat or other figure, fieldwork dates, sample size or 2PP is printed, so those lanes are blank and the row carries no two-party figure. The date is the publication date.",
    src: "CanberraTimes_1975-11-29_page-2_polls.pdf" },
  { bucket: "1977", date: "1977-11-27", firm: "Saulwick", lnp: 44.3, alp: 42.9, dem: 9.7, dlp: 1.6, oth: 1.5, tpp: [48.6, 51.4], era: "1975",
    key: "Saulwick",
    note: "The earlier Age/Sydney Morning Herald poll (Irving Saulwick and Associates), fieldwork the weekend of 26-27 November 1977 and published 30 November, as the Canberra Times of 1 December (page 1) reports it: Liberal-NCP 44.3, Labor 42.9, Democrats 9.7, DLP 1.6, others 1.5 after don't-knows were distributed, and 51.4 Government, 48.6 Labor on 2PP (the 7 December wave filed above is the later one). The NSW sub-sample was 746; the national sample is not printed.",
    src: "CanberraTimes_1977-12-01_page-1_polls.pdf" },
  { bucket: "1980", date: "1980-09-28", firm: "ANOP", lnp: 44, alp: 48, dem: null, oth: null, primaryOnly: true,
    key: "ANOP",
    note: "ANOP's 3 October 1980 poll (fieldwork the weekend of 27-28 September), as the Canberra Times of 4 October (page 1) reports it: Labor 48 per cent of the primary vote, the coalition 44. No Democrat or other-party figure, sample size or 2PP is printed, so those lanes are blank and the row carries no two-party figure.",
    src: "CanberraTimes_1980-10-04_page-1_polls.pdf" },
  { bucket: "1980", date: "1980-10-05", firm: "McNair Anderson", lnp: 43, alp: 49, dem: 6, oth: 2, tpp: [53, 47], era: "1977",
    key: "McNair Anderson",
    note: "The earlier McNair Gallup poll, published in the Melbourne Sun News-Pictorial on 10 October 1980 and reported by the Canberra Times of 11 October (page 1): ALP 49, Liberal-NCP 43, Democrats 6, others 2, and 53 Labor, 47 Coalition after minor-party preferences. It pools the weekends of 27-28 September and 4-5 October; the report gives the 4-5 October weekend alone as about 51-49 on 2PP, without primaries. The row is dated by the second weekend. No sample size is printed.",
    src: "CanberraTimes_1980-10-11_page-1_polls.pdf" },
  { bucket: "1983", date: "1983-03-04", firm: "McNair Anderson", lnp: 43, alp: 51, dem: 5, oth: 1, era: "1980", key: "McNair Anderson",
    note: "The McNair APOP Gallup poll taken by telephone on Thursday night and Friday 3-4 March 1983 'on a fairly small sample' (no number printed), as the Sydney Morning Herald of Saturday 5 March (page 1, hosted here) reports it: Labor 51, Government 43, Democrats 5, others 1, against Labor 52 and Government 41 in the same survey the weekend before. The Bulletin's 15 March comparison prints the same figures. No 2PP is printed, so it is implied by last-election flows (FLOW_ERAS[1980]). This is the house's last wave before the election. The date is the second fieldwork day.",
    src: "Polls_SMH_1983-03-05_page-1.pdf" },
  { bucket: "1983", date: "1983-02-06", firm: "McNair Anderson", lnp: 42, alp: 50, dem: 8, oth: 0, era: "1980",
    key: "McNair Anderson",
    note: "The Gallup Poll (Australian Public Opinion Polls) published in the Sydney Sun on 17 February 1983, as the Canberra Times of 18 February (page 2) reports it: about 1,000 interviews on each of the weekends of 5-6 and 12-13 February. The first weekend, just after the election was called, gave Labor 50, the coalition 42, Democrats 8; the second Labor 51, coalition 45, Democrats 4; the two together Labor 51, coalition 43, Democrats 6. The two weekends are filed as separate waves and the pooled figure is not filed. 2PP is implied by last-election flows.",
    src: "CanberraTimes_1983-02-18_page-2_polls.pdf" },
  { bucket: "1983", date: "1983-02-13", firm: "McNair Anderson", lnp: 45, alp: 51, dem: 4, oth: 0, era: "1980", key: "McNair Anderson", src: "CanberraTimes_1983-02-18_page-2_polls.pdf", noteSkip: true },
  { bucket: "1983", date: "1983-02-20", firm: "Spectrum", lnp: 41, alp: 45, dem: null, oth: null, primaryOnly: true,
    key: "Spectrum",
    note: "The earlier Spectrum Research poll published in The Australian on 23 February 1983 (fieldwork the weekend of 19-20 February), as the Canberra Times of 24 February (page 13) reports it: the Government 41 per cent, Labor 45. No Democrat or other-party figure, undecided share, sample size or 2PP is printed, so those lanes are blank and the row carries no two-party figure.",
    src: "CanberraTimes_1983-02-24_page-13_polls.pdf" },
  { bucket: "1980", date: "1978-03-19", firm: "Saulwick", lnp: 44.2, alp: 42.5, dem: 9.5, dlp: 1.8, oth: 2.0, era: "1977", sample: 2000,
    key: "Saulwick",
    note: "The Herald Survey (Irving Saulwick and Associates in conjunction with Beacon Research and the University of Melbourne's Department of Political Science, for the Sydney Morning Herald and The Age), interviewed the weekend of 18-19 March 1978 among 2,000 voters of voting age in all States and the ACT (every Federal electorate but the Northern Territory), published in the Sydney Morning Herald of 17 April 1978 (page 1): Liberal/NCP 44.2, Labor 42.5, Australian Democrats 9.5, DLP 1.8, others 2.0, the don't-knows distributed in line with each party's existing support. No 2PP is printed, so the 2PP is implied last-election-flows (FLOW_ERAS[1977]). The article's raw shares were Liberal-NCP 41.3, Labor 39.7, Democrats 8.9, DLP 1.7, others 1.9, don't know 6.5. The date is the second fieldwork day.",
    src: "SMH 1978-04-17 p1 (newspapers.com)" },
  { bucket: "1980", date: "1978-11-19", firm: "Saulwick", lnp: 40.0, alp: 50.4, dem: 5.6, dlp: 2.6, oth: 1.4, era: "1977", sample: 1993,
    key: "Saulwick",
    note: "The Herald Survey (Irving Saulwick and Associates in conjunction with Beacon Research and the University of Melbourne's Department of Political Science, for the Sydney Morning Herald and The Age), interviewed the weekend of 18-19 November 1978 among 1,993 voters of voting age in all States and the ACT (every Federal electorate but the Northern Territory), published in the Sydney Morning Herald of 2 December 1978 (page 1, with the table on page 4): Liberal/NCP 40.0, Labor 50.4, Australian Democrats 5.6, DLP 2.6, others 1.4, the don't-knows distributed in line with each party's existing support. No 2PP is printed, so the 2PP is implied last-election-flows (FLOW_ERAS[1977]). The date is the second fieldwork day.",
    src: "SMH 1978-12-02 p1 (newspapers.com)" },
  { bucket: "1980", date: "1979-04-22", firm: "Saulwick", lnp: 43.6, alp: 48.0, dem: 6.1, dlp: 1.6, oth: 0.7, era: "1977", sample: 2000,
    key: "Saulwick",
    note: "The Herald Survey (Irving Saulwick and Associates in conjunction with Beacon Research and the University of Melbourne's Department of Political Science, for the Sydney Morning Herald and The Age), interviewed the weekend of 21-22 April 1979 among 2,000 voters of voting age in all States and the ACT (every Federal electorate but the Northern Territory), published in the Sydney Morning Herald of 11 May 1979 (page 1): Liberal/NCP 43.6, Labor 48.0, Australian Democrats 6.1, DLP 1.6, others 0.7, the don't-knows distributed in line with each party's existing support. No 2PP is printed, so the 2PP is implied last-election-flows (FLOW_ERAS[1977]). The raw shares were Liberal/NCP 39.6, Labor 43.6, Democrats 5.5, DLP 1.4, others 0.7, don't know 9.2. The date is the second fieldwork day.",
    src: "SMH 1979-05-11 p1 (newspapers.com)" },
  { bucket: "1980", date: "1979-09-16", firm: "Saulwick", lnp: 39.6, alp: 50.3, dem: 6.4, dlp: 2.9, oth: 0.8, era: "1977", sample: 2000,
    key: "Saulwick",
    note: "The Herald Survey (Irving Saulwick and Associates in conjunction with Beacon Research and the University of Melbourne's Department of Political Science, for the Sydney Morning Herald and The Age), interviewed the weekend of 15-16 September 1979 among 2,000 voters of voting age in all States and the ACT (every Federal electorate but the Northern Territory), published in the Sydney Morning Herald of 2 October 1979 (page 1): Liberal/NCP 39.6, Labor 50.3, Australian Democrats 6.4, DLP 2.9, others 0.8, the don't-knows distributed in line with each party's existing support. No 2PP is printed, so the 2PP is implied last-election-flows (FLOW_ERAS[1977]). The date is the second fieldwork day.",
    src: "SMH 1979-10-02 p1 (newspapers.com)" },
  { bucket: "1980", date: "1979-11-18", firm: "Saulwick", lnp: 41.8, alp: 49.4, dem: 4.6, dlp: 3.0, oth: 1.2, era: "1977", sample: 2000,
    key: "Saulwick",
    note: "The Herald Survey (Irving Saulwick and Associates in conjunction with Beacon Research and the University of Melbourne's Department of Political Science, for the Sydney Morning Herald and The Age), interviewed the weekend of 17-18 November 1979 among 2,000 voters of voting age in all States and the ACT, published in the Sydney Morning Herald of 1 December 1979 (page 1): raw Liberal-NCP 38.2, Labor 45.1, Democrats 4.3, DLP 2.7, others 1.2, don't know 8.5; with the don't-knows distributed in line with each party's existing support, Liberal/NCP 41.8, Labor 49.4, Democrats 4.6, DLP 3.0, others 1.2. The Age's own tables label this wave Nov '79 (The Age, 28 April 1980 p3 and 9 September 1981 p18). No 2PP is printed, so the 2PP is implied last-election-flows (FLOW_ERAS[1977]). The date is the second fieldwork day.",
    src: "SMH 1979-12-01 p1 (newspapers.com)" },
  { bucket: "1980", date: "1978-10-15", firm: "McNair Anderson", lnp: 40, alp: 49, dem: 8, dlp: 1, oth: 2, era: "1977", sample: 1983,
    key: "McNair Anderson",
    note: "The Gallup Poll of Australian Public Opinion Polls (the McNair Anderson house, 'the Gallup method'), interviewed on the first two weekends of October 1978 among 1,983 people aged 16 and over in all 124 Federal electorates (except the Northern Territory), each handed a ballot paper, published in the Sydney Morning Herald of 22 October 1978 (page 23): Liberal-NCP 40, Labor 49, Australian Democrats 8, DLP 1, others 2. No 2PP is printed, so the 2PP is implied last-election-flows (FLOW_ERAS[1977]). The article says the Labor lead was 5 per cent more than in the August Gallup Poll. The date is the last fieldwork day.",
    src: "SMH 1978-10-22 p23 (newspapers.com)" },
  { bucket: "1980", date: "1979-08-12", firm: "McNair Anderson", lnp: 41, alp: 48, dem: 8, dlp: 1, oth: 2, era: "1977", sample: 1941,
    key: "McNair Anderson",
    note: "The Gallup Poll of Australian Public Opinion Polls (the McNair Anderson house, 'the Gallup method'), interviewed on the weekends of 4-5 and 11-12 August 1979 among 1,941 people aged 18 and over in all 124 Federal electorates (except the Northern Territory), each handed a ballot paper, published in the Sydney Morning Herald of 18 August 1979 (page 1): Liberal-NCP 41, Labor 48, Australian Democrats 8, DLP 1, others 2. No 2PP is printed, so the 2PP is implied last-election-flows (FLOW_ERAS[1977]). The date is the last fieldwork day.",
    src: "SMH 1979-08-18 p1 (newspapers.com)" },
  { bucket: "1980", date: "1979-10-14", firm: "McNair Anderson", lnp: 44, alp: 46, dem: 6, dlp: 1, oth: 3, era: "1977", sample: 1923,
    key: "McNair Anderson",
    note: "The Gallup Poll of Australian Public Opinion Polls (the McNair Anderson house, 'the Gallup method'), interviewed on the first two weekends of October 1979 (6-7 and 13-14), after the South Australian election among 1,923 people aged 18 and over in all 124 Federal electorates (except the Northern Territory), each handed a ballot paper, published in the Sydney Morning Herald of 23 October 1979 (page 10): Liberal-NCP 44, Labor 46, Australian Democrats 6, DLP 1, others 3. No 2PP is printed, so the 2PP is implied last-election-flows (FLOW_ERAS[1977]). The date is the last fieldwork day.",
    src: "SMH 1979-10-23 p10 (newspapers.com)" },
  { bucket: "1980", date: "1980-09-14", firm: "McNair Anderson", lnp: 46, alp: 44, dem: 7, oth: 3, era: "1977", sample: 1969,
    key: "McNair Anderson",
    note: "The Gallup Poll of Australian Public Opinion Polls (the McNair Anderson house, 'the Gallup method'), interviewed on the first two weekends of September 1980 (6-7 and 13-14), before the election date was announced among 1,969 people aged 18 and over in all 124 Federal electorates (except the Northern Territory), each handed a ballot paper, published in the Sydney Morning Herald of 21 September 1980 (page 2): Liberal-NCP 46, Labor 44, Australian Democrats 7, others 3. No 2PP is printed, so the 2PP is implied last-election-flows (FLOW_ERAS[1977]). The table groups the DLP with others; 5 per cent recorded no vote. The date is the last fieldwork day.",
    src: "SMH 1980-09-21 p2 (newspapers.com)" },
  { bucket: "1980", date: "1980-05-11", firm: "McNair Anderson", lnp: 44, alp: 47, dem: null, oth: null, primaryOnly: true, sample: 1933,
    key: "McNair Anderson",
    note: "The Gallup Poll of Australian Public Opinion Polls (the McNair Anderson house), interviewed on the first two weekends of May 1980 among 1,933 people aged 18 and over in all Federal electorates and published in the Sydney Morning Herald of 21 May 1980 (page 3): Labor 47 per cent, Liberal-NCP 44; Labor's lead of 3 was 1 point up on the April Gallup Poll. No Democrat or other-party figure or 2PP is printed in the text read, so those lanes are blank. The date is the last fieldwork day.",
    src: "SMH 1980-05-21 p3 (newspapers.com)" },
  { bucket: "1980", date: "1980-04-13", firm: "Saulwick", lnp: 41.7, alp: 48.1, dem: 5.5, oth: 4.7, era: "1977", sample: 2000,
    key: "Saulwick",
    note: "The Age Poll (Irving Saulwick and Associates, for The Age), taken the weekend of 12-13 April 1980 among 2,000 voters of voting age in all States and the ACT, published in The Age of 28 April 1980 (page 3, voting intentions) and 29 April (page 4, leaders' ratings): Liberal/NCP 41.7, Labor 48.1, Australian Democrats 5.5, others 4.7 (the Age's own later table groups the DLP with others), the don't-knows distributed in line with each party's existing support, as the Age's table of 9 September 1981 (page 18) lists it. No 2PP is printed, so the 2PP is implied last-election-flows (FLOW_ERAS[1977]).",
    src: "The Age 1980-04-28 p3 (newspapers.com)" },
  { bucket: "1980", date: "1980-09-28", firm: "Saulwick", lnp: 38.7, alp: 54.6, dem: 6.0, oth: 0.7, tpp: [57.4, 42.6], era: "1977", sample: 2000,
    key: "Saulwick",
    note: "The Age Poll (Irving Saulwick and Associates, for The Age), taken the weekend of 27-28 September 1980 among 2,000 voters and published in The Age of 4 October 1980 (page 1, 'Poll shows Labor is...'): Liberal/NCP 38.7, Labor 54.6, Australian Democrats 6.0, others 0.7, and 57.4 Labor / 42.6 Coalition 'after preference distribution' as printed. The Age cautions that the sample over-represented blue-collar workers (a sampling anomaly that it says overstated Labor and understated the coalition) and offers 53 Labor / 40 Liberal-NCP as closer to the true figures; the row keeps the printed table.",
    src: "The Age 1980-10-04 p1 (newspapers.com)" },
  { bucket: "1983", date: "1981-08-23", firm: "Saulwick", lnp: 32.7, alp: 52.6, dem: 13.0, oth: 1.7, era: "1980", sample: 2000,
    key: "Saulwick",
    note: "The Age Poll (Irving Saulwick and Associates, for The Age), taken the weekend of 22-23 August 1981 among 2,000 voters of voting age in all States and the ACT and published in The Age of 9 September 1981 (page 18, 'Federal Labor vote rises'): with the don't-knows (8.5 per cent) distributed in line with each party's existing support, Labor 52.6, Liberal/NCP 32.7, Australian Democrats 13, others 1.7 (raw: Labor 48.1, Liberal-NCP 30.0, Democrats 11.9, others 1.5). No 2PP is printed, so the 2PP is implied last-election-flows (FLOW_ERAS[1980]). The same weekend's Victorian state poll ran in the Age of 7 and 8 September.",
    src: "The Age 1981-09-09 p18 (newspapers.com)" },
  { bucket: "1983", date: "1981-05-03", firm: "Saulwick", lnp: 40.3, alp: 49.9, dem: 8.4, oth: 1.4, tpp: [55, 45], era: "1980", sample: 2000,
    key: "Saulwick",
    note: "The Age Poll (Irving Saulwick and Associates, for The Age), interviewed the weekend of 2-3 May 1981 among 2,000 voters of voting age in all States and the ACT (every Federal electorate but the Northern Territory), published in The Age of 20 May 1981 (page 4): Liberal/NCP 40.3, Labor 49.9, Australian Democrats 8.4, others 1.4, and Labor 55, Government parties 45 on a two-party basis from second preferences. The date is the end of the fieldwork weekend. Interview mode is not stated.",
    src: "The Age 1981-05-20 p4 (newspapers.com)" },
  { bucket: "1983", date: "1981-11-22", firm: "Saulwick", lnp: 38.8, alp: 50.5, dem: 9.2, oth: 1.5, era: "1980",
    key: "Saulwick",
    note: "The Age Poll (Irving Saulwick and Associates, for The Age), taken the weekend of 21-22 November 1981 and published in The Age of 9 December 1981 (page 4): Liberal/NCP 38.8, Labor 50.5, Australian Democrats 9.2, others 1.5 (the table's Voting Intentions 1). The sample size and a printed 2PP were not read from the page, so 2PP is implied by the 1980 flows. The date is the second fieldwork day.",
    src: "The Age 1981-12-09 p4 (newspapers.com)" },
  { bucket: "1983", date: "1982-05-02", firm: "Saulwick", lnp: 40.4, alp: 49.3, dem: 8.8, oth: 1.5, era: "1980", sample: 2000,
    key: "Saulwick",
    note: "The Age Poll (Irving Saulwick and Associates, for The Age), taken the weekend of 1-2 May 1982 among 2,000 voters and published in The Age of 14 May 1982 (page 4): Liberal/NCP 40.4, Labor 49.3, Australian Democrats 8.8, others 1.5. No 2PP was read from the page, so it is implied by the 1980 flows.",
    src: "The Age 1982-05-14 p4 (newspapers.com)" },
  { bucket: "1983", date: "1982-08-29", firm: "Saulwick", lnp: 41.7, alp: 48.3, dem: 8.8, oth: 1.2, era: "1980", sample: 2000,
    key: "Saulwick",
    note: "The Age Poll (Irving Saulwick and Associates, for The Age), taken the weekend of 28-29 August 1982 among 2,000 voters, 10-11 days after the Budget, published in The Age of 11 September 1982 (page 6): Liberal/NCP 41.7, Labor 48.3, Australian Democrats 8.8, others 1.2. No 2PP was read from the page, so it is implied by the 1980 flows.",
    src: "The Age 1982-09-11 p6 (newspapers.com)" },
  { bucket: "1984", date: "1984-11-04", firm: "Spectrum", lnp: 38, alp: 50, dem: 3, oth: 2, era: "1983",
    key: "Spectrum",
    note: "Spectrum Research's poll for The Australian, published 7 November 1984 (fieldwork 3-4 November), as the Canberra Times of 9 November (page 2) reports it: Labor 50, Liberal and National parties 38, Australian Democrats 3, others 2, with the remaining 7 per cent not indicating a preference (left out, not allocated). 2PP is implied by last-election flows. Later Spectrum waves (10-11 and 17-18 November) are reported only in part and are not filed.",
    src: "CanberraTimes_1984-11-09_page-2_polls.pdf" },
  { bucket: "1984", date: "1984-11-11", firm: "Saulwick", lnp: 36, alp: 55, dem: 8, oth: 1, era: "1983",
    key: "Saulwick",
    note: "The earlier Herald Survey (Irving Saulwick and Associates, in conjunction with SRG Australia and the Melbourne University Political Science Department, for the Sydney Morning Herald), with fieldwork printed as November 2-4 and 9-11 in the Herald's 23 November 1984 table (page 6, hosted here): Labor 55, Liberal/National 36, Democrats 8, others 1. The report prints no 2PP or sample size for this wave, so the 2PP is the implied one under the 1983 flows. The date is the end of the second fieldwork block; the table gives one set of figures for both.",
    src: "Polls_SMH_1984-11-23_page-6.pdf" },
  { bucket: "1984", date: "1984-11-18", firm: "Saulwick", lnp: 38, alp: 55, dem: 6, oth: 1, tpp: [58, 42], era: "1983", sample: 2000,
    key: "Saulwick",
    note: "The latest Herald Survey (Irving Saulwick and Associates, in conjunction with SRG Australia and the Melbourne University Political Science Department, for the Sydney Morning Herald), taken the weekend of 16-18 November 1984 among 2,000 voters, published 23 November (page 6, hosted here): Labor 55, Liberal/National 38, Democrats 6, others 1, and 58 Labor, 42 Coalition on two-party, as the Herald prints it. Interview mode and the treatment of undecided voters are not stated.",
    src: "Polls_SMH_1984-11-23_page-6.pdf" },
  { bucket: "1984", date: "1984-11-25", firm: "McNair Anderson", lnp: 38, alp: 54, dem: 6, oth: null, era: "1983",
    key: "McNair Anderson",
    note: "The Australian Public Opinion Polls (Gallup) poll published in the Melbourne Herald in the last week of the campaign, taken the weekend of 24-25 November before the Canberra debate, as the Canberra Times of 29 November (page 1) reports it: Labor 54, coalition 38, Australian Democrats 6. No others figure or sample size is printed. 2PP is implied by last-election flows. The Herald's earlier 1984 waves are described only as a table average (Labor 54, coalition 38 over seven polls) and are not filed.",
    src: "CanberraTimes_1984-11-29_page-1_polls.pdf" },
  { bucket: "1983", date: "1983-02-13", firm: "ANOP", lnp: 42, alp: 51.5, dem: null, oth: null, primaryOnly: true, sample: 1020,
    key: "ANOP",
    note: "The Australian Nationwide Opinion Polls telephone survey 'carried out last weekend' (12-13 February 1983) and published in the National Times that weekend, as the Sydney Morning Herald of 19 February (page 6) reports it: Labor 51.5, the Government 42, from 1,020 voters in six capital cities (sampling error about 3.5 per cent). No Democrat or other figure or 2PP is printed, so those lanes are blank and the row carries no two-party figure. The date is the second fieldwork day.",
    src: "SMH 1983-02-19 p6 (newspapers.com)" },
  { bucket: "1983", date: "1983-02-14", firm: "Spectrum", lnp: 36, alp: 47, dem: null, oth: null, primaryOnly: true,
    key: "Spectrum",
    note: "The Spectrum Research telephone survey of Monday 14 February 1983, reported only as the comparison in the Sydney Morning Herald of 19 February (page 6, newspapers.com): Labor 47 per cent of intended votes, the Government 36. No sample size, Democrat or other figure or 2PP is printed, so those lanes are blank and the row carries no two-party figure.",
    src: "SMH 1983-02-19 p6 (newspapers.com)" },
  { bucket: "1983", date: "1983-02-16", firm: "Spectrum", lnp: 38, alp: 48, dem: null, oth: null, primaryOnly: true, sample: 1871,
    key: "Spectrum",
    note: "The Spectrum Research random national telephone survey (1,871) of Wednesday night 16 February 1983, published in the Weekend Australian of 19 February, as the Sydney Morning Herald of that day (page 6, newspapers.com) reports it: Labor 48 per cent of intended votes, the Government 38, against 47 and 36 in a similar survey the Monday before. No Democrat or other figure or 2PP is printed, so those lanes are blank and the row carries no two-party figure.",
    src: "SMH 1983-02-19 p6 (newspapers.com)" },
  { bucket: "1984", date: "1984-11-11", firm: "Spectrum", lnp: 38, alp: 49, dem: null, oth: null, primaryOnly: true,
    key: "Spectrum",
    note: "Spectrum Research's poll for The Australian taken the weekend of 10-11 November 1984, as The Age of 15 November (page 1, newspapers.com) reports it: Labor 49 per cent, against 50 the week before, and the coalition steady at 38. No Democrat or other figure, sample size or 2PP is printed, so those lanes are blank and the row carries no two-party figure.",
    src: "Age 1984-11-15 p1 (newspapers.com)" },
  { bucket: "1987", date: "1985-05-26", firm: "Saulwick", lnp: 44, alp: 46, dem: 8, oth: 2, era: "1984", sample: 2000,
    key: "Saulwick",
    note: "The Herald Survey (Irving Saulwick and Associates, for the Sydney Morning Herald, in conjunction with SRG Australia), interviewed the weekends of 18-19 and 25-26 May 1985 among some 2,000 voters throughout Australia, published in the Sydney Morning Herald of 3 June 1985 (page 4, newspapers.com): Labor 46, Liberal/National 44, Democrats 8, others 2 after the uncommitted were distributed in line with everyone else. The original intentions were Labor 41, Liberal/National 39, Democrats 7, others 2, not sure 11. The page's table also prints the March 1985 (48/43/7/2) and April 1985 (46/44/7/3) waves, whose fieldwork dates it does not give and which are not filed. No 2PP is printed, so it is implied by last-election flows (FLOW_ERAS[1984]). The date is the last fieldwork day.",
    src: "SMH 1985-06-03 p4 (newspapers.com)" },
  { bucket: "1987", date: "1985-07-28", firm: "Saulwick", lnp: 51, alp: 42, dem: 6, oth: 1, era: "1984", sample: 2000,
    key: "Saulwick",
    note: "The Herald Survey (Irving Saulwick and Associates, for the Sydney Morning Herald, in conjunction with SRG Australia), taken during the last two weekends of July 1985 among 2,000 voters throughout Australia, published in the Sydney Morning Herald of 6 August 1985 (page 1, newspapers.com): Labor 42, Liberal/National 51, Democrats 6, others 1, with the 16 per cent who did not know distributed proportionally (original intentions Labor 35, Liberal/National 43, Democrats 5, others 1, don't know 16). The table also prints a June 1985 wave (44/47/8/1), whose fieldwork is not given and which is not filed. No 2PP is printed, so it is implied by last-election flows (FLOW_ERAS[1984]). The date is the last weekend of July.",
    src: "SMH 1985-08-06 p1 (newspapers.com)" },
  { bucket: "1987", date: "1986-08-31", firm: "Saulwick", lnp: 45, alp: 43, dem: 10, oth: 2, era: "1984", sample: 2000,
    key: "Saulwick",
    note: "The Herald Survey (Irving Saulwick and Associates, for the Sydney Morning Herald, in conjunction with SRG Australia), interviewed in two phases of 1,000 on the weekends of 23-24 and 30-31 August 1986 and published in the Sydney Morning Herald of 6 September 1986 (page 5, newspapers.com): the average of the two weekends was Labor 43, Liberal 38 and National 7 (Liberal/National 45), Democrats 10, others 2. The page's table prints a column for each weekend and an average, but the column headings and the text disagree, so only the average the article states is filed; the article says Labor's vote slumped to 42 in the second weekend. The same table prints a July 1986 wave (44/45/9/2) that is not filed. No 2PP is printed, so it is implied by last-election flows (FLOW_ERAS[1984]). The date is the last fieldwork day.",
    src: "SMH 1986-09-06 p5 (newspapers.com)" },
  { bucket: "1987", date: "1986-10-26", firm: "Saulwick", lnp: 46, alp: 44, dem: 8, oth: 2, era: "1984",
    key: "Saulwick",
    note: "The Herald Survey (Irving Saulwick and Associates, for the Sydney Morning Herald, in conjunction with SRG Australia), a poll conducted on the last two weekends of October 1986 (the second month in succession showing the Government would lose), published in the Sydney Morning Herald of 1 November 1986 (page 3, newspapers.com): Labor 44, Liberal/National 46, Democrats 8, with the no answers distributed in proportion to each party's primary vote; the others figure (2) is from the 6 December 1986 table. No 2PP is printed, so it is implied by last-election flows (FLOW_ERAS[1984]). The date is the last weekend of October.",
    src: "SMH 1986-11-01 p3 (newspapers.com)" },
  { bucket: "1987", date: "1986-11-30", firm: "Saulwick", lnp: 48, alp: 42, dem: 8, oth: 1, era: "1984", sample: 2000,
    key: "Saulwick",
    note: "The Herald Survey (Irving Saulwick and Associates, for the Sydney Morning Herald, in conjunction with SRG Australia), taken on the last two weekends of November 1986 among 2,000 randomly selected voters in all Federal electorates and published in the Sydney Morning Herald of 6 December 1986 (page 2, newspapers.com): Coalition 48, Labor 42, Democrats 8, other minor parties 1, undecided down from 10 per cent in October to 6 and distributed. The table prints the July 1985, February 1986, August, September and October 1986 waves alongside. No 2PP is printed, so it is implied by last-election flows (FLOW_ERAS[1984]). The date is the last weekend of November.",
    src: "SMH 1986-12-06 p2 (newspapers.com)" },
  { bucket: "1987", date: "1985-03-31", firm: "Saulwick", lnp: 43, alp: 48, dem: 7, oth: 2, era: "1984", sample: 2000,
    key: "Saulwick",
    note: "The Herald Survey (Irving Saulwick and Associates, for the Sydney Morning Herald, in conjunction with SRG Australia), taken on the last two weekends of March 1985 among some 2,000 voters drawn from every Federal electorate and published in the Sydney Morning Herald of 6 April 1985 (page 5, newspapers.com): Labor 48, Liberal/National 43, Democrats 7, others 2 after the 10 per cent who were undecided were distributed proportionally (before that, 43 per cent said Labor). No 2PP is printed, so it is implied by last-election flows (FLOW_ERAS[1984]). The date is the last fieldwork day.",
    src: "SMH 1985-04-06 p5 (newspapers.com)" },
  { bucket: "1987", date: "1985-04-28", firm: "Saulwick", lnp: 44, alp: 46, dem: 7, oth: 3, era: "1984", sample: 2027,
    key: "Saulwick",
    note: "The Herald Survey (Irving Saulwick and Associates, for the Sydney Morning Herald, in conjunction with SRG Australia), taken on the last two weekends of April 1985 among 2,027 voters from every Federal electorate and published in the Sydney Morning Herald of 7 May 1985 (page 4, newspapers.com): Labor 46 (down 2 since the end of March), Liberal/National 44, Democrats 7, others 3. No 2PP is printed, so it is implied by last-election flows (FLOW_ERAS[1984]). The date is the last weekend of April.",
    src: "SMH 1985-05-07 p4 (newspapers.com)" },
  { bucket: "1987", date: "1986-03-30", firm: "Saulwick", lnp: 43, alp: 50, dem: 6, oth: 1, era: "1984", sample: 2000,
    key: "Saulwick",
    note: "The Herald Survey (Irving Saulwick and Associates, for the Sydney Morning Herald, in conjunction with SRG Australia), taken on the last two weekends of March 1986 among 2,000 respondents and published in the Sydney Morning Herald of 7 April 1986 (page 1, newspapers.com): Labor 50, Liberal/National 43, Democrats 6, others 1, with the 11 per cent who gave no answer (7 per cent in February) distributed; raw Labor 44, Liberal/National 38, Democrats 5. The page says the results were very similar to the February poll, and later Herald Survey tables label these same figures February 1986, so a separate February wave is not filed. No 2PP is printed, so it is implied by last-election flows (FLOW_ERAS[1984]). The date is the last weekend of March.",
    src: "SMH 1986-04-07 p1 (newspapers.com)" },
  { bucket: "1987", date: "1987-02-28", firm: "Saulwick", lnp: 47, alp: 43, dem: 8, oth: 2, era: "1984", sample: 2000,
    key: "Saulwick",
    note: "The Age Poll (Irving Saulwick and Associates, the Herald Survey carried in The Age), conducted among 2,000 randomly selected voters covering all Federal electorates over the last two weekends in February 1987 and published in The Age of 7 March 1987 (page 6, newspapers.com): Labor 43, Liberal 35 and National 12 (Liberal/National 47), Democrats 8, others 2, after the undecided were distributed in proportion to each party's primary vote. No 2PP is printed, so it is implied by last-election flows (FLOW_ERAS[1984]). The date is the last weekend of February.",
    src: "Age 1987-03-07 p6 (newspapers.com)" },
  { bucket: "1987", date: "1987-06-24", firm: "Saulwick", lnp: 40, alp: 48, dem: 8, oth: 4, era: "1984", sample: 1000,
    key: "Saulwick",
    note: "The Herald Survey (Irving Saulwick and Associates, for the Sydney Morning Herald), a telephone survey of 1,000 people in all States and Territories conducted on the night of Wednesday 24 June 1987, the first after the Labor policy speech, and published in the Sydney Morning Herald of 25 June 1987 (page 1, newspapers.com): Labor 48, Liberal/National 40, Democrats 8, others 4. The week before the figures were Labor 48, Liberal/National 41, Democrats 7, others 4. No 2PP is printed, so it is implied by last-election flows (FLOW_ERAS[1984]). The date is the night the survey was taken, as the page says 'last night'.",
    src: "SMH 1987-06-25 p1 (newspapers.com)" },
];
const changes = [];
for (const w of WAVES) {
  const rows = D.cyclePolls[w.bucket];
  if (rows.some((p) => p.firm === w.firm && p.date === w.date)) continue;
  const p = { date: w.date, firm: w.firm, lnp: w.lnp, alp: w.alp, grn: null, onp: null, dem: w.dem, dlp: w.dlp ?? null, oth: w.oth };
  if (w.sample) p.sample = w.sample;
  if (w.primaryOnly) { p.tpp_lnp = null; p.tpp_alp = null; p.primaryOnly = true; }
  else if (w.tpp) { p.tpp_lnp = w.tpp[1]; p.tpp_alp = w.tpp[0]; p.tppEra = w.era; }
  else {
    p.tpp_alp = Math.round(impliedEraAlp2pp(FLOW_ERAS[w.era], p) * 10) / 10;
    p.tpp_lnp = Math.round((100 - p.tpp_alp) * 10) / 10; p.tppEra = w.era;
  }
  const at = rows.findIndex((r) => r.date > w.date || r.firm === "Election" && r.date >= w.date);
  rows.splice(at < 0 ? rows.length : at, 0, p);
  const k = `${w.bucket}|${w.key}`;
  if (!w.noteSkip) {
    const marker = `[${w.date}]`;
    const add = ` ${marker} ${w.note}`;
    const have = D.cyclePollBases[k];
    if (typeof have === "string" && !have.includes(marker)) D.cyclePollBases[k] = have + add;
    else if (have == null) D.cyclePollBases[k] = add.trim();
  }
  changes.push(`${w.date} ${w.firm} ${w.lnp}/${w.alp}${p.tpp_alp != null ? " 2PP " + p.tpp_alp : ""}`);
}
console.log(changes.length ? changes.join("\n") : "no changes");
if (changes.length && process.argv.includes("--apply")) {
  for (const b of Object.keys(D.cyclePolls)) D.cyclePolls[b].sort((a, c) => (a.date < c.date ? -1 : a.date > c.date ? 1 : a.firm === "Election" ? 1 : c.firm === "Election" ? -1 : 0));
  writeAtomic("data/polls.json", JSON.stringify(D, null, 2) + "\n");
}
