/* The questions behind the mood page's charts, as each survey asks them. Read by the live mood and
   polls pages (.build/dawn/build.mjs) and spliced into the old design's rd-panels.jsx by its build. */

/* How each survey asks (RdTrustModel), read from each source 2026-11-23:
   ANU's June 2026 report, Scanlon's 2026 report (Figure 8 and its method),
   the AES 2025 report (Figure 5.1 note, survey notes), McKinnon's 2025
   detailed findings and 2026 key findings, Edelman's 2012–2026 reports,
   Essential's report data (E1008, E309). `paraphrase`: the source prints no
   verbatim wording, so the question is described, not quoted. */
export const TRUST_HOUSE_NOTES = {
  anupoll: {
    paraphrase: true,
    question: "How much confidence people have in the Federal Government in Canberra, asked beside the public service and their own state or territory government.",
    answers: "Its reports print the share with “a great deal” or “quite a lot” of confidence, the share counted here; they don’t list the other answers or say how non-answers are counted.",
    method: "Online. The Social Research Centre’s Life in Australia panel, recruited at random, October 2019 – January 2024; since October 2024 an opt-in panel run with the Online Research Unit. About 3,500 adults a wave (3,543 from 18 June to 6 July 2026), weighted to age, sex, education and employment.",
    role: "ref",
  },
  scanlon: {
    question: "How often do you think the government in Canberra can be trusted to do the right thing for the Australian people?",
    answers: "Almost always, most of the time, only some of the time, almost never; the first two count. The few who don’t answer (under 1%) are left out of the base.",
    method: "Telephone surveys from 2007 to 2018; since 2018 the Life in Australia panel, recruited at random and 99% online, each June–July (2018 was run both ways). Since 2025 it adds Online Research Unit respondents so the sample matches the 2025 vote: over 10,000 adults in 2026.",
    role: "scanlon",
  },
  aes: {
    question: "In general, do you feel that the people in government are too often interested in looking after themselves, or do you feel that they can be trusted to do the right thing nearly all the time?",
    answers: "Usually look after themselves, sometimes look after themselves, sometimes can be trusted, usually can be trusted; the last two count. Don Aitkin’s 1969 and 1979 surveys, before the AES, offered only the two ends. The report doesn’t say how non-answers are counted. The 1999 dot is the Constitutional Referendum Study, which asked the same question after the republic referendum (37%, from Murray Goot’s tables).",
    method: "A self-completion survey after each election, by post and, since 2019, push-to-web: 2,070 responses in 2025, weighted to the electorate. Dated to the month after polling day.",
    role: "level",
  },
  "oecd-au": {
    question: "On a scale of 0 to 10, how much do you trust the national government?",
    answers: "0 to 10; 6 to 10 count, the OECD’s “high or moderately high” trust. How it counts don’t-knows is unverified.",
    method: "The OECD’s Trust Survey, about 2,000 Australian adults a round (2021, 2023, 2025), as the APSC reports it. The OECD average across the countries taking part is drawn dashed.",
    role: "level",
  },
  edelman: {
    question: "Below is a list of institutions. For each one, please indicate how much you trust that institution to do what is right, using a nine-point scale where one means that you “do not trust them at all” and nine means that you “trust them a great deal.” (Government in general)",
    answers: "1 to 9; 6 to 9 count (its “top 4 box”), 5 is neutral. The reports don’t say how don’t-knows are counted.",
    method: "Online, about 1,150 Australian adults a year (1,000 to the 2015 Barometer, 1,204 in 2026), each October–November before the year the Barometer is named for. Its average across its 26 to 28 countries is drawn dashed.",
    role: "level",
  },
  mckinnon: {
    question: "On a scale of 0-10 where 0 means not at all and 10 means completely, how much do you trust the Federal Government?",
    answers: "0 to 10; 6 to 10 count (“high or moderately high”), 5 is neutral. “Don’t know” is a separate answer, kept in the base.",
    method: "Roy Morgan’s online panel, recruited by probability methods, each winter: 4,416 adults from 9 to 31 July 2025, 4,273 from 19 June to 21 July 2026.",
    role: "level",
  },
  essential: {
    paraphrase: true,
    question: "How much people trust the national government, asked beside corporations and family.",
    answers: "A lot, quite a bit, not that much, none at all; the first two count. No unsure share is printed: the four sum to 100.",
    method: "Essential’s online panel, about 1,000 adults (October 2024; 18–23 February 2026).",
    role: "level",
  },
  "essential-parliament": {
    paraphrase: true,
    question: "How much people trust the federal parliament, in a list of institutions.",
    answers: "A lot, some, little, none at all, and unsure, each printed; a lot or some counts, with the unsure (6% in December 2023) kept in the base.",
    method: "Essential’s online panel, about 1,000 adults; six waves, August 2020 – December 2023.",
    role: "other",
  },
  australiascan: {
    question: "How much confidence do you have in each of the following? Would you say you had a great deal of confidence, some confidence or little or no confidence in the federal government?",
    answers: "A great deal, some, little or none; the first two count. Murray Goot’s tables don’t say how non-answers were counted.",
    method: "AMR–Quantum Harris’s AustraliaSCAN (later Quantum Australia), from Goot’s Table 6a: national surveys of adults aged 18+ are documented for 1994/95–1999; 1993’s population and fieldwork months aren’t stated, so its dot sits at mid-year. Fieldwork was December–February in 1994–95 and 1995/96, then July–September. The printed n is the wave sample size; this battery’s mode and weighting are unverified. The last report is AustraliaSCAN 2000* (* probable correction: Goot repeats AustraliaSCAN 1999 for both 1998 and 1999, but separately cites the 2000 Management Report; the original report was not inspected).",
    role: "soft",
  },
};

/* How each pollster asks the direction question, and what the model does
   with its answers (gen-data §5m). Checked 2026-11-22 against the sources
   linked: Roy Morgan's live table and releases, Essential's report data,
   SEC Newgate's, Spectre's and Ipsos's reports, RedBridge's questionnaire,
   the Lowy Institute Poll's notes and McKinnon's report. `role`:
     level – one of the pollsters asking the standard question, whose leans
             average zero: together they set the line's level;
     lean  – shifted by a lean of its own and never setting the level.
   `unsure` says whether the pollster's undecided share feeds the line's. */
export const DIRECTION_HOUSE_NOTES = {
  "Roy Morgan": {
    question: "Generally speaking, do you feel that things in Australia are heading in the right direction or would you say things are seriously heading in the wrong direction?",
    answers: "Right direction and wrong direction, with a third column printed as “Can’t say / no answer”.",
    method: "Face-to-face to March 2020, then multi-mode to May 2022; its table records no method since August 2022. Each of the three runs has its own lean, the earlier two placed on today’s scale through the pollsters that polled across each change.",
    role: "level", unsure: true,
    url: "https://www.roymorgan.com/morgan-poll/government-confidence-rating",
  },
  Essential: {
    question: "In general, would you say that Australia is heading in the right direction or on the wrong track?",
    answers: "Right direction, wrong track and unsure, each printed. The February–May 2022 reports asked “or is it off on the wrong track?”.",
    role: "level", unsure: true,
    url: "https://essentialreport.com.au/wp-content/uploads/2026/10/Essential-Report-Disclosure-Statement-Full-Questionnaire-.pdf",
  },
  "SEC Newgate": {
    question: "Overall, do you think Australia, (state/territory), and your local area are heading in the right direction or the wrong direction? (The Australia item is used.)",
    answers: "Right direction and wrong direction only, summing to 100. Its reports print a “Don’t know” column for other questions but none for this one, so it is treated as a forced choice.",
    role: "level", unsure: false,
    url: "https://www.secnewgate.com.au/wp-content/uploads/2026/09/SEC-Newgate-Mood-of-the-Nation-September-2026-Report.pdf",
  },
  "RedBridge/Accent": {
    question: "Would you say that things in Australia are… generally headed in the right direction; generally headed in the wrong direction; not sure.",
    answers: "Right direction, wrong direction and not sure, offered as answers (single select; the first two in random order).",
    role: "level", unsure: true,
    url: "https://6b72024e-077a-44e2-88f5-dc1a0ed81099.usrfiles.com/ugd/b86980_ab6caba0abb44d15a1268fde42f282d5.pdf",
  },
  "Spectre Strategy": {
    question: "In your view, is Australia heading in the right direction, or the wrong direction at this time?",
    answers: "Right direction, wrong direction and unsure, each printed. The 2025 wording is unverified.",
    role: "level", unsure: true,
    url: "https://www.spectrestrategy.com/s/Political-Update-November-26-Spectre-Strategy.pdf",
  },
  Freshwater: {
    question: "Generally speaking, do you think that Australia is currently heading in the right direction, or the wrong direction?",
    answers: "Right direction and wrong direction; the rest (about 13%) is read as unsure. The third answer’s label is not on file, and the 2023–24 wording is unverified.",
    role: "level", unsure: true,
    url: "https://freshwaterstrategy.com/wp-content/uploads/Data-Tables-News-Australia-Freshwater-Strategy-Aus-Polling-150526.xlsx",
  },
  Ipsos: {
    question: "Generally speaking, would you say things in this country are heading in the right direction, or are they off on the wrong track?",
    answers: "Right direction and wrong track, summing to 100: Ipsos notes that its totals can leave out “don’t know” or not-stated answers, so no undecided share is printed.",
    method: "Ipsos Online Panel, about 1,000 Australians aged 16–74 a month (16–64 from March to July 2019).",
    role: "level", unsure: false,
    url: "https://resources.ipsos.com/rs/297-CXJ-795/images/What-Worries-the-World-October-26.pdf?version=0",
  },
  "Lowy Institute": {
    question: "Overall, are you satisfied or dissatisfied with the way things are going in Australia today?",
    answers: "Satisfied and dissatisfied. “Don’t know” or “no view” was recorded only when volunteered, never offered, which leaves 5% in each wave.",
    method: "Telephone in 2017; 600 online and 600 telephone responses, weighted and blended, in 2018.",
    role: "lean", unsure: false,
    url: "https://www.lowyinstitute.org/publications/2018-lowy-institute-poll",
  },
  McKinnon: {
    question: "All things considered, how satisfied are you with the way Australia is heading?",
    answers: "Satisfied and dissatisfied (each aggregating two strengths), a neutral middle answer (“neither satisfied nor dissatisfied”, about 15%) and a separate “don’t know” (about 1%).",
    method: "Online, about 4,300–4,400 Australians aged 18 and over a year.",
    role: "lean", unsure: false,
    url: "https://apo.org.au/sites/default/files/resource-files/2025-11/apo-nid332763_1.pdf",
  },
  ANUpoll: {
    question: "All things considered, are you satisfied or dissatisfied with the way the country is heading?",
    answers: "Very satisfied, satisfied, dissatisfied and very dissatisfied; no neutral or unsure option. ANU charts the combined positive share; the two negative categories are its complement among people answering the item.",
    method: "ANU’s randomly recruited Life in Australia panel through January 2024; ORU’s opt-in online panel from October 2024, including the 2024–25 EMSS-branded waves. The two panel eras have separate leans and noise in the model.",
    role: "lean", unsure: false,
    url: "https://polis.cass.anu.edu.au/research/publications/new-low-wellbeing-democratic-attitudes-and-views-population-gender-and",
  },
};
