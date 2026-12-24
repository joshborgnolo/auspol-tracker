/* macro.mjs – builds data/macro.json, the ABS/OECD price, labour and output
   series behind the "Inflation & growth" view of the Snapshot's Economic
   sentiment panel (rd-panels.jsx RdConfidence's third tab), and its Info
   glossary entry. Twenty-four data lanes, seventeen data-API pulls plus
   one ABS spreadsheet and the OECD's monthly inflation release PDFs —
   all OFFICIAL publications, fetched from the ABS and OECD, never
   hand-entered:

     cpi        – all-groups CPI, Australia, annual change, quarterly 1949→.
                  ABS CPI dataflow: MEASURE 3 (percentage change to
                  corresponding period of previous year) is not published for
                  the old quarterly series, so history is derived here from
                  the ABS's own published INDEX NUMBERS (MEASURE 1,
                  INDEX 10001 "All groups CPI", original, eight capital
                  cities): v_t = idx_t / idx_{t−4} − 1. The ABS's own printed
                  y/y measure only begins with the complete monthly CPI era
                  and lives in cpiMonthly; the two lanes' overlap quarters are
                  cross-checked below (HANDOFF_DRIFT).
     cpiMonthly – the ABS's PRINTED monthly y/y measure (complete monthly
                  CPI, MEASURE 3 INDEX 10001), ~2025 →. The lane the panel's
                  read row and the current-era chart take from.
     ausGap     – Australia's own deviation from the inflation target: the
                  headline figure minus the RBA's 2–3% band at its midpoint
                  (2.5), computed here from the cpi/cpiMonthly rows over the
                  same quarter/month splice, from the band's adoption quarter
                  (Q3 1996, the August 1996 Statement on the Conduct of
                  Monetary Policy).
     gdppc      – real GDP per capita, Australia, annual change, quarterly.
                  ANA_AGG: M2 (chain-volume percentage changes) is quarterly
                  growth only, so the annual lane is derived from the ABS's
                  own chain-volume LEVELS (M1.GPM_PCA.20.AUS.Q, seasonally
                  adjusted): v_t = lvl_t / lvl_{t−4} − 1.
     rnndi      – real net national disposable income per capita, Australia,
                  annual change, quarterly. Same ANA_AGG derivation as
                  gdppc from the ABS's chain-volume levels
                  (M1.NNDI_PCA.20.AUS.Q), 1974→.
     hhdi       – real household disposable income per capita, Australia,
                  annual change, quarterly, 1974→ — COMPUTED, as the ABS
                  prints no real per-capita household series: household
                  gross disposable income (5206.0 Table 20, a spreadsheet
                  only — HH_GDI) over the household consumption deflator
                  (ANA_EXP HFCE current ÷ chain volume) and the ABS's own
                  population (ANA_AGG GDP ÷ GDP per capita), the RBA's
                  construction; hhdiLevel keeps the dollar level. Matches
                  the OECD's print of the same measure for Australia to
                  0.02pt on average (2026-11-16). Unlike national income
                  (rnndi) it leaves out company and government income.
     unemp      – unemployment rate, Australia, monthly, seasonally
                  adjusted, persons aged 15+. The ABS's PRINTED labour-
                  force measure (LF dataflow: M13 = "Unemployment rate",
                  persons, 15 and over, sa), 1978→; read straight off the
                  source and rounded to the publication's 1dp — the one
                  lane drawn as a level, not an annual change.
     underemp   – the ABS's printed underemployment rate (share of the labour
                  force with work who want more hours), monthly, 1978→; and
     empPop     – its employment to population ratio, 15 and over: both from
                  the Labour Force workbooks (ABS_BOOKS), 1dp.
     rent / rentLevel – the CPI's rents index, quarterly, 1972→, and its
                  annual change (CPI Table 18, ABS_BOOKS).
     oecdHhdi, oecdEmpMed, oecdRentMed / oecdRentWageMed / oecdRentGapMed,
     ausCci / oecdCci, ausBci / oecdBci – the economy tiles' OECD
                  comparisons (OECD_EXTRA).
     oecdCpi    – OECD total, all-items CPI, y/y, monthly; the OECD's printed
                  measure (DF_PRICES_ALL: OECD.M.N.CPI.PA._T.N.GY), no
                  arithmetic on our side.
     oecdCpiMed – OECD member-country MEDIAN all-items CPI y/y, monthly —
                  computed here: per month, the median of every OECD
                  member's headline print (committed allowlist of the 38;
                  a month files only when MED_MIN=25 or more members
                  report). Two source eras spliced at Dec 2025:
                    ≤ Dec 2025 – the OECD's DF_PRICES_ALL member series
                      (the same all-areas pull above; the member archive
                      is complete through 2025) — New Zealand never
                      appears there (quarterly CPI only).
                    Jan 2026 → – the member panel in Table 1 of the
                      OECD's monthly "Consumer Prices, OECD" release PDF
                      (per-country CPI/HICP table; parse in
                      parseReleaseTable1), because the OECD's member
                      archive stalls months behind its own aggregates.
                      Committed per reference month in
                      .build/macro-src/oecd-member-inflation.json when
                      the release carrying it parses (figures frozen
                      as-released, per the median-of-availability
                      convention; the committed cross-checks catch a
                      release whose member grid shifted). The
                      release-era panel includes New
                      Zealand, the archive era doesn't — overlap months
                      (Nov/Dec 2025 in both) are cross-checked below and
                      the measured drift (≤0.2pt) covers the handoff.
     oecdCpiGap – MEDIAN DEVIATION FROM INFLATION TARGET across the OECD,
                  monthly — computed here: per month, for every member
                  carrying both a CPI print and a formal central-bank
                  target that month, print minus the target's midpoint
                  (the CB_TARGETS table's conventions govern), the median
                  of those deviations; starts 1999-01 (nothing formal
                  before NZ's 1990 band, too few targeters before the
                  euro-bloc entry year), same eras spliced as the median
                  lane (a member with a print before its first target —
                  or Australia/NZ before monthly coverage exists — is
                  simply absent: the panel widens as targeting spread).
     giniHilda / giniSih – income inequality: the Gini coefficient of
                  equivalised disposable household income, annual from HILDA
                  (2003–04 →) and from the ABS's own income survey (1994–95 →
                  2019–20), read off the ABS's pages (GINI, absPageChart).
     oecdGdppc  – OECD total real GDP per capita, y/y, quarterly, 2008→ —
                  derived from the OECD's printed per-capita index (household
                  dashboard DF_HHDASH_INDIC: Q.OECD.B1GQ_R_POP, 2007-Q1 =
                  100; v_t = idx_t / idx_{t−4} − 1). Replaced the total-GDP
                  lane (DF_KEI, 1963→) on 2026-11-16 so the growth chart
                  compares per person with per person, at the cost of the
                  pre-2008 years and a quarter's extra lag.
     prod       – real GDP per hour worked, Australia, annual change,
                  quarterly. ANA_AGG GPM_PHW index (chain volume, seasonally
                  adjusted) → the same v_t = lvl_t / lvl_{t−4} − 1 as the
                  other output lanes (added 2026-11-16).
     prodLevel  – the ABS's printed GDP-per-hour-worked index itself,
                  quarterly — the level twin the panel's Actual switch draws,
                  so the flat post-2016 decade reads as a level, not a wiggle
                  (2026-11-16, user: the rate line hid the stagnation).
     aweReal    – real full-time adult ordinary-time weekly earnings,
                  Australia, annual change. The ABS's nominal seasonally
                  adjusted AWE deflated by the CPI index of each print's
                  quarter: quarterly February/May/August/November in the
                  archived era (August 1994–May 2012, committed extract of
                  the May 2012 Table 2 workbook), May/November thereafter.
                  The eras share their May 2012 point (current print wins)
                  and use one 12-month y/y derivation (archive extended
                  2026-12-04).
     aweRealLevel – the same joined real print in dollars a week, 1dp,
                  opening August 1994 — the earnings panel's Actual twin
                  to the annual-change lane (added 2026-12-04).
     wpiReal    – real Wage Price Index (total hourly rates of pay excluding
                  bonuses, original), annual change, quarterly from
                  September 1997: the ABS index over each quarter's CPI
                  index (realWpiLevels) → the ordinary 4-quarter y/y.
                  What the press and the RBA mean by "real wages" (AFR,
                  11 Nov 2026: back at 2011 levels); the AWE lane above
                  reads about 7 points higher over 2012–26 because hours
                  and the full-time mix move it (added 2026-12-04).
     wpiRealLevel – the same real index rebased so the June quarter 2012
                  reads 100 (1dp).
     oecdGdpMed – OECD member MEDIAN GDP per capita growth, quarterly —
                  computed: per member per quarter, (1 + DF_KEI GDP y/y) ÷
                  (1 + DF_POP_HIST population y/y, annual — the OECD's
                  quarterly population archive trails its GDP archive by
                  years, so a year's population change divides across the
                  year's four quarters), then the median where MED_MIN
                  members file both. Not an OECD-published aggregate; beside
                  it, oecdGdppc keeps the OECD-total aggregate line.
     oecdUnempMed – OECD MEDIAN harmonised unemployment rate, monthly:
                  the median of DF_IALFS_UNE_M member prints (persons, 15+,
                  seasonally adjusted) where MED_MIN members report.
     oecdProdMed – OECD MEDIAN output per person employed growth, quarterly:
                  the median of DF_PDB_ULC_Q GDPEMP prints ≥ MED_MIN. Per
                  WORKER for comparability — the ABS lane (prod) is per
                  HOUR; the difference is stated in the page's copy.
     oecdProd10Med – the same feed's average growth a year over TEN
                  years: each member's ten annual changes chained and
                  annualised, then the median (2dp) where MED_MIN members
                  have all ten.
     oecdWageMed – OECD MEDIAN real-wage growth, annual: per member, the
                  y/y change of the constant-price 2023-ppp average-wage
                  level (AV_AN_WAGE WG/USD_PPP/Q), then the median ≥
                  MED_MIN — a different measure from Australia's AWE lane
                  (annual gross wages per employee vs full-time adult
                  ordinary-time earnings, quarterly to May 2012 then
                  half-yearly; the page says so).
     oecdGiniMed – OECD MEDIAN Gini coefficient of disposable household
                  income, annual: the median of DF_IDD INC_DISP_GINI (2012
                  methodology, current definitions, whole population) ≥
                  MED_MIN. The OECD publishes no OECD-total Gini, so a
                  member median is the only honest country-context line;
                  filed at 3dp like the ABS survey prints.

   Runs itself: the daily crosstabs pass (.build/crosstabs-updater.sh) runs
   it; every run re-reads the full series (history is revision-bearing in
   national accounts), diffs, and writes only on a change.

   Automation contract (same as the other extractors):
   - idempotent: re-running with unchanged upstream data writes nothing
   - exit 0 = success (changed or not); final stdout line is
     `MACRO_STATUS {json}` with changed, added, rows, newest, stale, drift
   - exit 1 = fetch/parse error; exit 2 = a safety guard tripped (a lane
     emptied out or shrank its span badly, a figure outside its plausible
     band, dates out of order, or the quarterly/monthly CPI handoff drifted
     apart — the ABS restating its basis is the shape that trips)
   - --check computes everything, prints MACRO_STATUS, never writes
   - --fixture-dir <dir> reads source CSVs from a fixture directory instead
     of the live APIs: abs-cpi-index.csv, abs-cpi-yoy.csv, abs-gdppc.csv,
     abs-rnndi.csv, abs-gdp.csv, abs-hfce.csv, abs-hh-gdi.csv
     (TIME_PERIOD,OBS_VALUE), abs-mwm-gini.html, abs-sih-gini.html,
     abs-unemp.csv, abs-prod.csv, abs-awe.csv, abs-wpi.csv, abs-awe-archive.json,
     oecd-cpi.csv, oecd-gdppc.csv, oecd-gdp-growth.csv, oecd-pop.csv,
     oecd-unemp.csv, oecd-prod.csv, oecd-wage.csv, oecd-gini.csv (test seam;
     every file must be present, the run never falls back to live fetches
     in fixture mode; in fixture mode the release-PDF probe is skipped and
     the median lane's release era reads the committed store only) */
/* MACRO_LIB=1: import the pure helpers (tests) without running the pulls. */
import { readFileSync, existsSync, mkdirSync, writeFileSync, unlinkSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { get as httpsGet } from "node:https";
import { setTimeout as sleep } from "node:timers/promises";
import { TRACKER_UA, FETCH_TRIES, FETCH_TIMEOUT_MS, writeAtomic } from "./extract-common.mjs";

const argv = process.argv.slice(2);
const CHECK = argv.includes("--check");
const FIXTURE_DIR = argv.includes("--fixture-dir") ? argv[argv.indexOf("--fixture-dir") + 1] : null;
const OUT = "data/macro.json";

// ---------------------------------------------------------------- sources
const ABS_BF = "https://data.api.abs.gov.au/rest/data";
const OECD_BF = "https://sdmx.oecd.org/public/rest/data";
const SOURCES = {
  cpiIndex: {
    fixture: "abs-cpi-index.csv",
    url: `${ABS_BF}/ABS,CPI,2.0.0/1.10001.10.50.Q`,
    accept: "application/vnd.sdmx.data+csv",
    cite: "ABS CPI (cat 6401.0), All groups CPI, index numbers, quarterly, eight capital cities — data API ABS,CPI measure 1, index 10001, original",
  },
  cpiYoy: {
    fixture: "abs-cpi-yoy.csv",
    url: `${ABS_BF}/ABS,CPI,2.0.0/3.10001.10.50.M`,
    accept: "application/vnd.sdmx.data+csv",
    cite: "ABS complete monthly CPI (cat 6401.0), all items CPI, percentage change to corresponding month of previous year — data API ABS,CPI measure 3, index 10001, original",
  },
  gdppcLvl: {
    fixture: "abs-gdppc.csv",
    url: `${ABS_BF}/ABS,ANA_AGG,1.0.0/M1.GPM_PCA.20.AUS.Q`,
    accept: "application/vnd.sdmx.data+csv",
    cite: "ABS Australian National Accounts (cat 5204.0/06), GDP per capita, chain volume measures, seasonally adjusted — data API ABS,ANA_AGG measure M1, item GPM_PCA",
  },
  rnndipcLvl: {
    fixture: "abs-rnndi.csv",
    url: `${ABS_BF}/ABS,ANA_AGG,1.0.0/M1.NNDI_PCA.20.AUS.Q`,
    accept: "application/vnd.sdmx.data+csv",
    cite: "ABS Australian National Accounts (cat 5204.0/06), real net national disposable income per capita, chain volume measures, seasonally adjusted — data API ABS,ANA_AGG measure M1, item NNDI_PCA",
  },
  /* the household income lane's two data-API inputs (its third, the
     household income account itself, is not on the API — see HH_GDI):
     GDP's chain-volume level, which over the GDP-per-capita level gives
     the ABS's own population basis, and household consumption at current
     prices and chain volume, whose ratio is the consumption deflator at
     full precision (the API's printed deflator, DCH, carries one decimal
     — ~1% steps on the 1970s' index of 9-10) */
  gdpLvl: {
    fixture: "abs-gdp.csv",
    url: `${ABS_BF}/ABS,ANA_AGG,1.0.0/M1.GPM.20.AUS.Q`,
    accept: "application/vnd.sdmx.data+csv",
    cite: "ABS Australian National Accounts (cat 5206.0), GDP, chain volume measures, seasonally adjusted — data API ABS,ANA_AGG measure M1, item GPM",
  },
  hfce: {
    fixture: "abs-hfce.csv",
    url: `${ABS_BF}/ABS,ANA_EXP,1.0.0/C+VCH.FCE.PHS.20.AUS.Q`,
    accept: "application/vnd.sdmx.data+csv",
    cite: "ABS Australian National Accounts (cat 5206.0), household final consumption expenditure, current prices and chain volume measures, seasonally adjusted — data API ABS,ANA_EXP measures C and VCH, item FCE, sector PHS",
  },
  unemp: {
    fixture: "abs-unemp.csv",
    url: `${ABS_BF}/ABS,LF,1.0.0/M13.3.1599.20.AUS.M`,
    accept: "application/vnd.sdmx.data+csv",
    cite: "ABS Labour Force (cat 6202.0), unemployment rate, persons, 15 and over, seasonally adjusted — data API ABS,LF measure M13",
  },
  youthUnemp: {
    fixture: "abs-youth-unemp.csv",
    url: `${ABS_BF}/ABS,LF_AGES,1.0.0/M13.3.1524.20.AUS.M`,
    accept: "application/vnd.sdmx.data+csv",
    cite: "ABS Labour Force: Age Groups (cat 6202.0), unemployment rate, persons, 15–24, seasonally adjusted — data API ABS,LF_AGES measure M13",
  },
  /* One all-areas pull of the CPI dataflow reads the OECD and G20 totals
     AND every member country's series (the all-areas response carries all
     50+ reference areas) — three lanes off a single request. */
  oecdCpi: {
    fixture: "oecd-cpi.csv",
    url: `${OECD_BF}/OECD.SDD.TPS,DSD_PRICES@DF_PRICES_ALL,1.0/.M.N.CPI.PA._T.N.GY/all`,
    accept: "text/csv",
    cite: "OECD Data Explorer, consumer prices: all-items CPI, percentage change on the same period of the previous year (DF_PRICES_ALL), all reference areas — the OECD and G20 totals plus every member-country series",
  },
  /* OECD-total real GDP PER PERSON: the OECD's household dashboard
     prints it as an index (2007-Q1 = 100), the only quarterly per-capita
     OECD aggregate with a current edge (its national accounts table's
     per-capita total runs 2010-Q3 on and trails further). The dashboard
     trails the ABS by about a quarter. */
  oecdGdppc: {
    fixture: "oecd-gdppc.csv",
    url: `${OECD_BF}/OECD.SDD.NAD,DSD_HHDASH@DF_HHDASH_INDIC,1.1/Q.OECD.B1GQ_R_POP.`,
    accept: "text/csv",
    cite: "OECD Household dashboard (DF_HHDASH_INDIC): OECD total, real GDP per capita, index 2007-Q1 = 100, seasonally adjusted",
  },
  /* OECD member GDP growth, quarterly, all areas (the same all-areas
     pattern as the CPI pull — the aggregate OECD row rides too): the GDP
     side of the member per-capita median lane (population side: oecdPop). */
  oecdGdpGrowth: {
    fixture: "oecd-gdp-growth.csv",
    url: `${OECD_BF}/OECD.SDD.STES,DSD_KEI@DF_KEI,4.0/.Q.B1GQ_Q.GR._T.Y.GY/all`,
    accept: "text/csv",
    cite: "OECD Key short-term economic indicators (DF_KEI): GDP volume, growth on the same quarter of the previous year, all reference areas",
  },
  /* OECD member populations, annual: DF_POP_HIST carries every member's
     total persons — the population side of the per-capita median (the
     OECD's quarterly population archive stalls years behind its GDP one,
     so the yearly series divides each quarter's four prints by the
     year they fall in — the national accounts' own annual-average
     population convention). */
  oecdPop: {
    fixture: "oecd-pop.csv",
    url: `${OECD_BF}/OECD.ELS.SAE,DSD_POPULATION@DF_POP_HIST,1.0/.POP.PS._T._T.H`,
    accept: "text/csv",
    cite: "OECD Historical population data (DF_POP_HIST): total population, persons, annual — all member countries",
  },
  /* OECD member harmonised unemployment rates: monthly, seasonally
     adjusted, persons 15+, every member — the median of them is the
     unemployment panel's international line. */
  oecdUnemp: {
    fixture: "oecd-unemp.csv",
    url: `${OECD_BF}/OECD.SDD.TPS,DSD_LFS@DF_IALFS_UNE_M,1.0/.UNE_LF_M.PT_LF_SUB._Z.Y._T.Y_GE15._Z.M/all`,
    accept: "text/csv",
    cite: "OECD Monthly unemployment rates (DF_IALFS_UNE_M): unemployed persons share of the labour force, persons, 15 and over, seasonally adjusted, monthly — all member countries",
  },
  /* OECD member output per person employed, growth y/y, seasonally
     adjusted, quarterly: the OECD's published quarterly labour
     productivity print; the median of them is the growth panel's
     international productivity line. */
  oecdProd: {
    fixture: "oecd-prod.csv",
    url: `${OECD_BF}/OECD.SDD.TPS,DSD_PDB@DF_PDB_ULC_Q,1.0/.Q.GDPEMP._T.PA.Q.GY.S../`,
    accept: "text/csv",
    cite: "OECD Productivity and unit labour costs (DF_PDB_ULC_Q): GDP per person employed, growth on the same quarter of the previous year, seasonally adjusted — all member countries",
  },
  /* Japan's and Korea's output per person employed as the OECD's own seasonally adjusted index
     (2015 = 100), quarterly — the levels behind oecdProd's growth rates, for two Asian economies
     beside Australia's productivity. Per WORKER: the OECD files no quarterly per-hour series. */
  oecdProdIdx: {
    fixture: "oecd-prod-idx.csv",
    url: `${OECD_BF}/OECD.SDD.TPS,DSD_PDB@DF_PDB_ULC_Q,1.0/JPN+KOR.Q.GDPEMP._T.IX.._Z.S.NC/`,
    accept: "text/csv",
    cite: "OECD Productivity and unit labour costs (DF_PDB_ULC_Q): GDP per person employed, index (2015 = 100), seasonally adjusted — Japan and Korea",
  },
  /* Australia's output per hour split by who produces it. Gross value added by industry (chain
     volume measures, $ million, seasonally adjusted; ABS National Accounts, GDP(P)) over hours
     actually worked by industry (ABS Labour Account, thousand hours, seasonally adjusted). */
  absGvaInd: {
    fixture: "abs-gva-ind.csv",
    url: `${ABS_BF}/ABS,ANA_IND_GVA,1.0.0/VCH.GPM.SSS.20..AUS.Q`,
    accept: "application/vnd.sdmx.data+csv",
    cite: "ABS Australian National Accounts (cat 5204.0), gross value added by industry, chain volume measures, seasonally adjusted, $ million — data API ABS,ANA_IND_GVA measure VCH",
  },
  absHoursInd: {
    fixture: "abs-hours-ind.csv",
    url: `${ABS_BF}/ABS,LABOUR_ACCT_Q,1.0.0/M28.AUS..20.Q`,
    accept: "application/vnd.sdmx.data+csv",
    cite: "ABS Labour Account Australia, quarterly (cat 6150.0), hours actually worked in all jobs by industry, seasonally adjusted, thousand hours — data API ABS,LABOUR_ACCT_Q measure M28",
  },
  /* OECD member real average wages, annual: constant-price gross wages
     per employee in the OECD's ppp standard basket; each member's y/y
     change feeds the median (growth is comparable across the PPP unit
     even though levels differ in scale). */
  oecdWage: {
    fixture: "oecd-wage.csv",
    url: `${OECD_BF}/OECD.ELS.SAE,DSD_EARNINGS@AV_AN_WAGE,1.0/.WG.USD_PPP.A.Q.MEAN._Z`,
    accept: "text/csv",
    cite: "OECD Average annual wages (AV_AN_WAGE): gross wage per full-time-equivalent employee, constant prices (2023 USD PPPs), annual — all member countries",
  },
  /* The OECD's Gini coefficient of equivalised disposable household
     income, current methodology and definitions (the same 0–1 scale the
     ABS prints): a member MEDIAN of coefficients joins the Gini panel —
     the OECD publishes no OECD-wide total, so none is computed here. */
  oecdGini: {
    fixture: "oecd-gini.csv",
    url: `${OECD_BF}/OECD.WISE.INE,DSD_WISE_IDD@DF_IDD,1.0/.A.INC_DISP_GINI._Z.0_TO_1._T.METH2012.D_CUR._Z`,
    accept: "text/csv",
    cite: "OECD Income distribution database (DF_IDD): Gini coefficient, disposable income, whole population — 2012 methodology, current definitions — all member countries, annual",
  },
  /* ABS real GDP per hour worked: ANA_AGG carries the printed chain-
     volume index M5 (labour productivity, seasonally adjusted). */
  absProd: {
    fixture: "abs-prod.csv",
    url: `${ABS_BF}/ABS,ANA_AGG,1.0.0/M5.GPM_PHW.20.AUS.Q`,
    accept: "application/vnd.sdmx.data+csv",
    cite: "ABS Australian National Accounts (cat 5204.0/06), GDP per hour worked, index numbers, seasonally adjusted — data API ABS,ANA_AGG measure M5, item GPM_PHW",
  },
  /* ABS full-time adult average weekly ORDINARY TIME earnings, persons,
     private and public sectors, all industries, Australia, seasonally
     adjusted — semi-annual (May / November) since 2012. */
  absAwe: {
    fixture: "abs-awe.csv",
    url: `${ABS_BF}/ABS,AWE,1.0.0/3.1.3.7.TOT.20.AUS.S`,
    accept: "application/vnd.sdmx.data+csv",
    cite: "ABS Average Weekly Earnings (cat 6302.0), full-time adult average weekly ordinary time earnings, persons, total private and public sectors, all industries, Australia, seasonally adjusted — data API ABS,AWE measure 3, semi-annual",
  },
  /* ABS Wage Price Index (cat 6345.0): total hourly rates of pay excluding
     bonuses, private and public sectors, all industries, Australia,
     original — quarterly. A price index for the same jobs over time, so it
     does not move with hours or with who holds full-time work. */
  absWpi: {
    fixture: "abs-wpi.csv",
    url: `${ABS_BF}/ABS,WPI/1.THRPEB.7.TOT.10.AUS.Q`,
    accept: "application/vnd.sdmx.data+csv",
    cite: "ABS Wage Price Index (cat 6345.0), total hourly rates of pay excluding bonuses, persons, total private and public sectors, all industries, Australia, original, index numbers, quarterly — data API ABS,WPI measure 1, index THRPEB",
  },
  gdpNominalLvl: {
    fixture: "abs-gdp-nominal.csv",
    url: `${ABS_BF}/ABS,ANA_AGG,1.0.0/M3.GPM.20.AUS.Q`,
    accept: "application/vnd.sdmx.data+csv",
    cite: "ABS Australian National Accounts (cat 5206.0), GDP, current prices, seasonally adjusted — data API ABS,ANA_AGG measure M3, item GPM",
  },
  employment: {
    fixture: "abs-employment.csv",
    url: `${ABS_BF}/ABS,LF,1.0.0/M3.3.1599.20.AUS.M`,
    accept: "application/vnd.sdmx.data+csv",
    cite: "ABS Labour Force (cat 6202.0), employed persons, 15 and over, seasonally adjusted — data API ABS,LF measure M3",
  },
};

/* What the economy tiles' OECD view sets Australia against, where no lane above does it. Unlike SOURCES,
   a feed here that can't be read leaves its filed rows standing (extraPending): five more OECD pulls
   must not be five more ways to hold back the whole update. */
const OECD_EXTRA = {
  hhdi: {
    fixture: "oecd-hhdi.csv",
    url: `${OECD_BF}/OECD.SDD.NAD,DSD_HHDASH@DF_HHDASH_INDIC,1.1/Q.OECD.B6GS1M_R_POP.`,
    accept: "text/csv",
    cite: "OECD Household dashboard (DF_HHDASH_INDIC): OECD total, real household gross disposable income per capita, index 2007-Q1 = 100, seasonally adjusted",
  },
  emp: {
    fixture: "oecd-emp.csv",
    url: `${OECD_BF}/OECD.SDD.TPS,DSD_LFS@DF_IALFS_EMP_WAP_Q,1.0/.EMP_WAP.PT_WAP_SUB._Z.Y._T.Y_GE15._Z.Q`,
    accept: "text/csv",
    cite: "OECD Employment rate (DF_IALFS_EMP_WAP_Q): persons 15 and over, seasonally adjusted, quarterly — all member countries",
  },
  /* rents sit in two flows while countries move from the 1999 to the 2018 classification of spending */
  rent99: {
    fixture: "oecd-rent99.csv",
    url: `${OECD_BF}/OECD.SDD.TPS,DSD_PRICES@DF_PRICES_ALL,1.0/.Q.N.CPI.PA.CP041.N.GY`,
    accept: "text/csv",
    cite: "OECD consumer prices, COICOP 1999 (DF_PRICES_ALL): actual rentals for housing (CP041), change on a year earlier, quarterly — all member countries",
  },
  rent18: {
    fixture: "oecd-rent18.csv",
    url: `${OECD_BF}/OECD.SDD.TPS,DSD_PRICES_COICOP2018@DF_PRICES_C2018_ALL,1.0/.Q.N.CPI.PA.CP041.N.GY`,
    accept: "text/csv",
    cite: "OECD consumer prices, COICOP 2018 (DF_PRICES_C2018_ALL): actual rentals for housing (CP041), change on a year earlier, quarterly — all member countries",
  },
  earnings: {
    fixture: "oecd-earnings.csv",
    url: `${OECD_BF}/OECD.SDD.TPS,DSD_EAR@DF_HOU_EAR,1.0/.EAR.IX....Q`,
    accept: "text/csv",
    cite: "OECD Hourly earnings (DF_HOU_EAR): index, quarterly, private sector or manufacturing — all member countries",
  },
  confidence: {
    fixture: "oecd-confidence.csv",
    url: `${OECD_BF}/OECD.SDD.STES,DSD_STES@DF_CLI,4.1/OECD+AUS.M.CCICP+BCICP......`,
    accept: "text/csv",
    cite: "OECD Consumer and business confidence indicators (DF_CLI): amplitude adjusted, long-term average = 100, monthly — Australia and the OECD total",
  },
};

/* Household gross disposable income: the ABS publishes the household
   income account (5206.0 Table 20) as a spreadsheet only — the data API
   carries no sector income accounts. The release's own page links the
   current workbook (its path names the reference quarter, so it is found
   there rather than guessed); the series is read by its ABS series ID
   through the workbook's named range (`<id>_Data`), which survives the ABS
   reordering columns. Fixture mode reads a two-column CSV
   (TIME_PERIOD,OBS_VALUE) instead. */
const HH_GDI = {
  fixture: "abs-hh-gdi.csv",
  page: "https://www.abs.gov.au/statistics/economy/national-accounts/australian-national-accounts-national-income-expenditure-and-product/latest-release",
  file: "5206020_Household_Income.xlsx",
  series: "A2302939L",   // GROSS DISPOSABLE INCOME, $ millions, current prices, seasonally adjusted
  cite: "ABS Australian National Accounts (cat 5206.0) Table 20, Household Income Account: gross disposable income, current prices, seasonally adjusted — series A2302939L",
};
/* Three more series read from the ABS's own workbooks, by series ID the same way: the share of the
   labour force who have work and want more hours, the share of people 15 and over with a job, and
   rents in the CPI (the quarterly table, which runs back to 1972; the monthly one starts in 2022).
   A workbook that can't be read leaves its filed rows standing (booksPending). */
const LF_PAGE = "https://www.abs.gov.au/statistics/labour/employment-and-unemployment/labour-force-australia/latest-release";
const ABS_BOOKS = {
  underemp: {
    fixture: "abs-underemp.csv", page: LF_PAGE, file: "62020X29.xlsx", series: "A85255725J", monthly: true,
    cite: "ABS Labour Force (cat 6202.0) Table X29: underemployment rate (proportion of labour force), persons, seasonally adjusted — series A85255725J",
  },
  empPop: {
    fixture: "abs-emp-pop.csv", page: LF_PAGE, file: "62020001.xlsx", series: "A84423054K", monthly: true,
    cite: "ABS Labour Force (cat 6202.0) Table 1: employment to population ratio, persons, 15 and over, seasonally adjusted — series A84423054K",
  },
  rents: {
    fixture: "abs-rents.csv", page: "https://www.abs.gov.au/statistics/economy/price-indexes-and-inflation/consumer-price-index-australia/latest-release",
    file: "6401018.xlsx", series: "A2331876F",
    cite: "ABS Consumer Price Index (cat 6401.0) Table 18: rents, index numbers, weighted average of eight capital cities, quarterly, original — series A2331876F",
  },
};
/* Income inequality: the Gini coefficient of equivalised disposable
   household income. Neither survey carrying it is on the data API; the
   ABS prints both series as charts on its own pages, each chart's figures
   embedded as JSON in the page (the "Download table as CSV" button builds
   its file from them in the browser):
     hilda – the HILDA survey, annual, 2003–04 → (the Melbourne Institute's
             custom analysis for the ABS's Measuring What Matters
             indicator; refreshed with each year's indicators). The only
             yearly series, and the newer one.
     sih   – the ABS Survey of Income and Housing, the official measure,
             roughly every second year 1994–95 → 2019–20 (the ABS lists
             its next release as "Unknown"; a new cycle replaces the
             release page's chart and files here on its own).
   The two surveys differ in level (the ABS's runs about 0.02 above
   HILDA's), so they stay two lines, never spliced. Each chart is found by
   its caption and its column by header, so a reordered page still reads.
   Fixture mode reads a saved page (or a stub holding just the chart). */
const GINI = {
  hilda: {
    fixture: "abs-mwm-gini.html",
    page: "https://www.abs.gov.au/statistics/measuring-what-matters/measuring-what-matters-themes-and-indicators/prosperous/income-and-wealth-inequality",
    caption: /^Gini coefficient for income\b/, column: /^HILDA\b/,
    cite: "ABS Measuring What Matters, Income and wealth inequality: Gini coefficient for equivalised disposable household income, HILDA survey (custom analysis)",
  },
  sih: {
    fixture: "abs-sih-gini.html",
    page: "https://www.abs.gov.au/statistics/economy/finance/household-income-and-wealth-australia/latest-release",
    caption: /^Graph \d+\. Gini coefficient of equivalised disposable household income\b/, column: /^Gini coefficient$/,
    cite: "ABS Household Income and Wealth, Australia (Survey of Income and Housing): Gini coefficient of equivalised disposable household income",
  },
};
const xmlText = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
const colNum = (letters) => [...letters].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
/* Read one series out of an ABS time-series workbook's XML parts: the
   named range `<series>_Data` gives sheet, column and row span; each row's
   date is column A's Excel serial (the ABS stamps the quarter's last
   month, first day). Returns [{TIME_PERIOD: "YYYY-Qn", OBS_VALUE}] — the
   SDMX row shape the lane helpers take. Pure: the tests feed it strings. */
function xlsxSeriesRows({ workbook, rels, sheets }, series, monthly = false) {
  const dn = new RegExp(`<definedName name="${series}_Data">([^<]+)</definedName>`).exec(workbook);
  if (!dn) throw new Error(`workbook names no ${series}_Data range`);
  const ref = /^'?([^'!]+)'?!\$([A-Z]+)\$(\d+):\$([A-Z]+)\$(\d+)$/.exec(xmlText(dn[1]));
  if (!ref || ref[2] !== ref[4]) throw new Error(`${series}_Data is not one column: ${dn[1]}`);
  const [, sheetName, col, r0, , r1] = ref;
  const sh = new RegExp(`<sheet [^>]*name="${sheetName}"[^>]*r:id="([^"]+)"`).exec(workbook);
  if (!sh) throw new Error(`workbook has no sheet ${sheetName}`);
  const tg = new RegExp(`Id="${sh[1]}"[^>]*Target="([^"]+)"|Target="([^"]+)"[^>]*Id="${sh[1]}"`).exec(rels);
  const target = tg && (tg[1] || tg[2]).replace(/^\/?(xl\/)?/, "");
  const xml = target && sheets[target];
  if (!xml) throw new Error(`sheet ${sheetName} (${target}) missing from the workbook`);
  const want = colNum(col), out = [];
  for (const m of xml.matchAll(/<row r="(\d+)"[^>]*>(.*?)<\/row>/gs)) {
    const r = +m[1];
    if (r < +r0 || r > +r1) continue;
    let serial = null, v = null;
    for (const c of m[2].matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>(.*?)<\/c>)/gs)) {
      if (/t="s"/.test(c[2])) continue;  // shared strings never hold the figures
      const val = c[3] && /<v>([^<]*)<\/v>/.exec(c[3]);
      if (!val) continue;
      const n = colNum(c[1]);
      if (n === 1) serial = +val[1];
      else if (n === want) v = +val[1];
    }
    if (!Number.isFinite(serial) || !Number.isFinite(v)) continue;
    const d = new Date(Date.UTC(1899, 11, 30) + serial * 864e5);
    const mo = d.getUTCMonth() + 1;
    if (monthly) { out.push({ TIME_PERIOD: `${d.getUTCFullYear()}-${String(mo).padStart(2, "0")}`, OBS_VALUE: String(v) }); continue; }
    if (mo % 3) throw new Error(`${series} row ${r}: ${d.toISOString().slice(0, 10)} is not a quarter's last month`);
    out.push({ TIME_PERIOD: `${d.getUTCFullYear()}-Q${mo / 3}`, OBS_VALUE: String(v) });
  }
  return out;
}
function unzipParts(buf, names) {
  const p = `${tmpdir()}/macro-abs-${process.pid}.xlsx`;
  writeFileSync(p, buf);
  try {
    const list = execFileSync("unzip", ["-Z1", p], { encoding: "utf8" }).split("\n").filter(Boolean);
    const out = {};
    for (const n of list.filter(names)) out[n] = execFileSync("unzip", ["-p", p, n], { encoding: "utf8", maxBuffer: 64 << 20 });
    return out;
  } finally {
    try { unlinkSync(p); } catch { /* temp cleanup best-effort */ }
  }
}
async function readAbsBook(spec) {
  if (FIXTURE_DIR) {
    const p = `${FIXTURE_DIR}/${spec.fixture}`;
    if (!existsSync(p)) throw new Error(`fixture missing: ${p}`);
    return parseSdmxCsv(readFileSync(p, "utf8"));
  }
  const page = await httpGetBin(spec.page);
  if (page.status !== 200) throw new Error(`${spec.page} → HTTP ${page.status}`);
  const href = new RegExp(`href="([^"]*/${spec.file})"`).exec(page.body.toString("utf8"));
  if (!href) throw new Error(`${spec.page} links no ${spec.file}`);
  const url = new URL(href[1], spec.page).href;
  const wb = await httpGetBin(url);
  if (wb.status !== 200 || !wb.body.subarray(0, 2).equals(Buffer.from("PK"))) throw new Error(`${url} → HTTP ${wb.status}, not a workbook`);
  const parts = unzipParts(wb.body, (n) => /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|worksheets\/sheet\d+\.xml)$/.test(n));
  const sheets = {};
  for (const [n, x] of Object.entries(parts)) if (n.startsWith("xl/worksheets/")) sheets[n.slice(3)] = x;
  return xlsxSeriesRows({ workbook: parts["xl/workbook.xml"], rels: parts["xl/_rels/workbook.xml.rels"], sheets }, spec.series, spec.monthly);
}
/* One chart's column off an ABS web page: the chart's hidden data block
   (<pre class="chart-caption|chart-headers|chart-data">) matched by
   caption, the column by its header. Categories are financial years
   ("2022-23"), filed at the year's end (30 June) as {date, v} rows, v at
   the 3dp the ABS's own tables print. Pure: the tests feed it strings. */
function absPageChart(html, caption, column) {
  const re = /<pre class="chart-caption">([^<]*)<\/pre>\s*<pre class="chart-headers">([^<]*)<\/pre>\s*<pre class="chart-data">([^<]*)<\/pre>/g;
  for (const m of html.matchAll(re)) {
    if (!caption.test(xmlText(m[1]).trim())) continue;
    const heads = JSON.parse(xmlText(m[2])), data = JSON.parse(xmlText(m[3]));
    const j = heads.findIndex((h, i) => i > 0 && column.test(String(h).trim()));
    if (j < 0) throw new Error(`chart "${xmlText(m[1]).trim()}" has no column ${column} (${heads.join(" | ")})`);
    const cats = data[0], col = data[j];
    if (!Array.isArray(cats) || !Array.isArray(col) || cats.length !== col.length) throw new Error(`chart "${xmlText(m[1]).trim()}": categories and column ${j} differ in length`);
    const out = [];
    cats.forEach((c, i) => {
      const v = Array.isArray(col[i]) ? col[i][0] : col[i];
      if (v == null || v === "") return;
      const fy = /^(\d{4})[-\u2013](\d{2})$/.exec(String(c).trim());
      if (!fy || (+fy[1] + 1) % 100 !== +fy[2]) throw new Error(`chart category "${c}" is not a financial year`);
      if (!Number.isFinite(+v)) throw new Error(`chart value ${JSON.stringify(v)} at ${c} is not a number`);
      out.push({ date: `${+fy[1] + 1}-06-30`, v: Math.round(+v * 1000) / 1000 });
    });
    return out;
  }
  throw new Error(`page carries no chart captioned ${caption}`);
}
async function readGini(spec) {
  let html;
  if (FIXTURE_DIR) {
    const p = `${FIXTURE_DIR}/${spec.fixture}`;
    if (!existsSync(p)) throw new Error(`fixture missing: ${p}`);
    html = readFileSync(p, "utf8");
  } else {
    const page = await httpGetBin(spec.page);
    if (page.status !== 200) throw new Error(`${spec.page} → HTTP ${page.status}`);
    html = page.body.toString("utf8");
  }
  return absPageChart(html, spec.caption, spec.column);
}
/* Real household disposable income per person, dollars a quarter in the
   consumption deflator's reference-year prices — the RBA's construction
   (household gross disposable income deflated by the household
   consumption deflator, per head). Per quarter t:
     deflator_t = HFCE current / HFCE chain volume
     population_t = GDP chain volume / GDP per capita chain volume
     v_t = GDI_t / deflator_t / population_t
   all three seasonally adjusted. The population is the ABS's own (the
   one its per-capita aggregates divide by), so this line and GDP per
   person share a denominator. Returns level rows in the SDMX shape. */
function hhIncomeLevels(gdiRows, hfceRows, gdpRows, gdppcRows) {
  const by = (rows, pick) => new Map(rows.filter(pick).map((r) => [r.TIME_PERIOD, parseFloat(r.OBS_VALUE)]));
  const gdi = by(gdiRows, () => true);
  const cur = by(hfceRows, (r) => r.MEASURE === "C"), vol = by(hfceRows, (r) => r.MEASURE === "VCH");
  const gdp = by(gdpRows, () => true), pc = by(gdppcRows, () => true);
  const out = [];
  for (const [t, g] of gdi) {
    const c = cur.get(t), k = vol.get(t), y = gdp.get(t), p = pc.get(t);
    if (![g, c, k, y, p].every((x) => Number.isFinite(x) && x > 0)) continue;
    out.push({ TIME_PERIOD: t, OBS_VALUE: String((g / (c / k)) / (y / p)) });
  }
  return out.sort((a, b) => periodOrd(a.TIME_PERIOD) - periodOrd(b.TIME_PERIOD));
}

/* OECD member countries (the 38 of the 2020s) — the membership the median
   lane medians over. Membership is constant by construction (a country's
   pre-accession series rides too), keeping the median composition-stable;
   in the DF_PRICES_ALL era (≤ Dec 2025) New Zealand never appears
   (quarterly CPI only). In the release-PDF era the panel is the OECD's
   own Table 1, all 38 rows where printed. */
const OECD_MEMBERS = new Set(
  "AUS AUT BEL CAN CHE CHL COL CRI CZE DEU DNK ESP EST FIN FRA GBR GRC HUN IRL ISL ISR ITA JPN KOR LTU LUX LVA MEX NLD NOR NZL POL PRT SVK SVN SWE TUR USA".split(" ")
);
/* Release Table 1 spells member names in prose form; the parse matches
   names against THIS allowlist only (aggregate rows — OECD, G7, euro
   area, EU — are never allowed to enter the median). Kerning gaps in the
   PDF's text layer split names mid-word ("Norw ay", "Colom bia"), so the
   matcher tolerates internal whitespace. */
const MEMBER_NAMES = {
  AUS: "Australia", AUT: "Austria", BEL: "Belgium", CAN: "Canada", CHE: "Switzerland", CHL: "Chile", COL: "Colombia", CRI: "Costa Rica",
  CZE: "Czechia", DEU: "Germany", DNK: "Denmark", ESP: "Spain", EST: "Estonia", FIN: "Finland", FRA: "France", GBR: "United Kingdom",
  GRC: "Greece", HUN: "Hungary", IRL: "Ireland", ISL: "Iceland", ISR: "Israel", ITA: "Italy", JPN: "Japan", KOR: "Korea", LTU: "Lithuania",
  LUX: "Luxembourg", LVA: "Latvia", MEX: "Mexico", NLD: "Netherlands", NOR: "Norway", NZL: "New Zealand", POL: "Poland", PRT: "Portugal",
  SVK: "Slovak Republic", SVN: "Slovenia", SWE: "Sweden", TUR: "Türkiye", USA: "United States",
};
/* Central-bank inflation targets behind the oecdCpiGap lane — each
   member's entries are [fromRef, midpoint] segments, the midpoint the
   target's point value or band midpoint (the RBA's 2–3% → 2.5 convention).
   HAND-ENTERED from the banks' own publications (as-at November 2026);
   a bank restating its framework needs this table updated — precedent:
   Norges Bank 2.5→2% (2018), BoK 2% flat goal (2016), BCCR's formal
   adoption (2018). A member enters the gap panel at its first formal
   target — months before that, the member wasn't a targeter, so the
   median correctly ignores it (no implicit 2% anywhere).
   Conventions, each deliberately documented:
   - ECB members ride the ECB's 2% from their euro entry. The pre-July-2021
     "below, but close to, 2%" aim is flattened to the same 2.0 — a
     documented choice, never a claim the ECB's formulation changed.
   - Denmark is EXCLUDED: Danmarks Nationalbank's mandate is the krone
     peg, not a CPI target.
   - BoK's 1999–mid-2000s targets were framed on CORE CPI and the UK's
     pre-Dec-2003 targets on RPIX — both eras ride those members' headline
     CPI prints here anyway; the basis switches are noted, not smoothed.
   - Annual-resolution targets (TCMB, CNB, NBP, Banxico, BanRep, BanCol
     early years) dive in steps each January the print year changes —
     the OECD's own annual CPI fractions, not interpolation.
   Sources by cluster: NZL RBNZ PTA history (0–2 Apr 1990 → 0–3 Dec 1996 →
   1–3 Sep 2002); AUS Statement on the Conduct of Monetary Policy 14 Aug
   1996 (2–3% over the cycle); CAN joint BoC–government targets (3% within
   2–4% by 1992 → 1–3% from Dec 1995); GBR Bank of England targets (1–4%
   RPIX Oct 1992 → 2.5±1 May 1997 → 2% CPI Dec 2003); SWE Riksbank 2%±1
   (announced Jan 1993, in force Jan 1995); FIN Suomen Pankki 2% (Feb 1993)
   then ECB 1999; CHE SNB price stability <2% (mid of 0–2, from 2000);
   ISR BoI long-term 1–3% frame (2003); ISL CBI 2.5% (27 Mar 2001,
   tolerance band added later); NOR NBU 2.5% (Mar 2001) → 2% (Mar 2018);
   JPN BoJ 2% (22 Jan 2013); USA FOMC 2% longer-run goal (Jan 2012);
   KOR BoK targets (3±1% core at adoption 1999 → 2% from 2016, with the
   interim core/headline wobble years in between — comment above);
   CHL BCCh 2–4% from Sep 1999; MEX Banxico annuals (13/10/6.5/4.5 → 3±1
   from 2004); COL BanRep annuals declining → 3±1 from 2010; CRI BCCR
   flexible regime 3%±1, formally adopted Feb 2018 after a transition
   from 2005; POL MPC letters (NBP: 6.6–7.8% 1999 → 2.5%±1 constant from
   2004); CZE CNB targets Jan 1998 on (net-inflation bands → continuous
   3±1 from 2002 → 2±1 from 2010); HUN MNB year-end targets from Jun
   2001 → 3%±1 from Jan 2007; TUR TCMB declared annuals (35/20/12/8/5/4/
   6.5 → 5%±2 from 2012). */
const CB_TARGETS = {
  AUS: [["1996-08", 2.5]],
  AUT: [["1999-01", 2]],
  BEL: [["1999-01", 2]],
  CAN: [["1991-02", 3], ["1995-01", 2]],
  CHE: [["2000-01", 1]],
  CHL: [["1999-09", 3]],
  COL: [["2000-01", 10], ["2001-01", 8], ["2002-01", 6], ["2003-01", 5.5], ["2004-01", 5], ["2008-01", 4], ["2009-01", 4.5], ["2010-01", 3]],
  CRI: [["2018-02", 3]],
  CZE: [["1998-01", 6], ["1999-01", 4.5], ["2000-01", 4.5], ["2001-01", 3], ["2002-01", 3], ["2010-01", 2]],
  DEU: [["1999-01", 2]],
  ESP: [["1999-01", 2]],
  EST: [["2011-01", 2]],
  FIN: [["1993-02", 2], ["1999-01", 2]],
  FRA: [["1999-01", 2]],
  GBR: [["1992-10", 2.5], ["2003-12", 2]],
  GRC: [["2001-01", 2]],
  HUN: [["2001-06", 5], ["2004-01", 3.5], ["2007-01", 3]],
  IRL: [["1999-01", 2]],
  ISL: [["2001-03", 2.5]],
  ISR: [["2003-01", 2]],
  ITA: [["1999-01", 2]],
  JPN: [["2013-01", 2]],
  KOR: [["1999-01", 3], ["2016-01", 2]],
  LTU: [["2015-01", 2]],
  LUX: [["1999-01", 2]],
  LVA: [["2014-01", 2]],
  MEX: [["1999-01", 13], ["2000-01", 10], ["2001-01", 6.5], ["2002-01", 4.5], ["2003-01", 4], ["2004-01", 3]],
  NLD: [["1999-01", 2]],
  NOR: [["2001-03", 2.5], ["2018-03", 2]],
  NZL: [["1990-04", 1], ["1996-12", 1.5], ["2002-09", 2]],
  POL: [["1999-01", 7.2], ["2000-01", 6.1], ["2001-01", 7], ["2002-01", 5], ["2003-01", 5], ["2004-01", 2.5]],
  PRT: [["1999-01", 2]],
  SVK: [["2009-01", 2]],
  SVN: [["2007-01", 2]],
  SWE: [["1995-01", 2]],
  TUR: [["2002-01", 35], ["2003-01", 20], ["2004-01", 12], ["2005-01", 8], ["2006-01", 5], ["2007-01", 4], ["2009-01", 6.5], ["2012-01", 5]],
  USA: [["2012-01", 2]],
};
/* A member's target midpoint at a reference month, or null where the
   central bank had no formal target that month. */
function targetOf(iso, ref) {
  const e = CB_TARGETS[iso];
  if (!e) return null;
  let t = null;
  for (const [f, v] of e) { if (f <= ref) t = v; else break; }
  return t;
}
/* A month files as the median's store entry only when this many member
   countries parse with a figure (the release panel has printed 35–38 rows
   through 2026 — a layout the reader can't square to that scale is a
   parse failure, never a thin month). */
const MED_MIN = 25;
/* A month of the deviation lane needs at least this many members carrying
   both a print and a formal target that month. Measured on the live feeds
   (2026-11-09): with-both runs 18–19 at the 1999-01 start, 27 by 2003,
   31+ by 2012 — 15 keeps the user-set 1999 start with headroom and still
   guards a composition collapse. */
const DEV_MIN = 15;
/* The median lane handoff: DF_PRICES_ALL era ≤ Dec 2025, release-PDF era
   Jan 2026 →. Their two shared reference months (Nov/Dec 2025, in both)
   must sit within this drift — measured 0.1–0.2pt on the live parses
   (2026-11-09), where the release panel adds New Zealand's median-lifting
   membership to the archive's 37. */
const MED_HANDOFF = 0.5;
/* A filing release's member median must sit near the OECD-total headline
   the same Table 1 prints — a column-shifted parse would drift far past
   this (measured gap on the 2026 releases: 0.9–1.5pt). */
const MED_AGG_DRIFT = 2.0;
// The committed release-era store and the OECD DAM paths it probes.
const MED_STORE = ".build/macro-src/oecd-member-inflation.json";
const MED_DAM = (ry, rm) =>
  `https://www.oecd.org/content/dam/oecd/en/data/insights/statistical-releases/${ry}/${rm}/consumer-prices-oecd-${String(rm).padStart(2, "0")}-${ry}.pdf`;

// Plausible annual-change bands per display lane (a breach guards, never
// files): Australia 1947→ sees CPI ~18% (1975) and ~−2% (1997/2020);
// RNNDI's terms-of-trade swings run wider than GDP pc (1974 peak ~+18%);
// OECD histories are tamer but padded on the same logic. The gap lane is
// MEASURED on its computation (2026-11-09): −2.2 (2015's oil crash) to
// +7.9 (mid-2022's energy spike) — the band pads both tails.
// The household income band is measured on its live derivation
// (2026-11-16): −6.2 (March 2023) to +7.5 (June 2004) a year; the level,
// $7,548 to $16,174 a quarter in 2023–24 prices — both bands pad the tails.
// OECD GDP per person measured −11.2 (2020) to +13.7 (2021) a year
// (2026-11-16); its ±15 band pads both.
// The unemployment band is measured on its live series too (2026-11-10):
// 3.4 (Oct 2022) to 11.2 (Dec 1992) — the band pads both tails.
const BAND = { cpi: [-5, 30], cpiMonthly: [-5, 30], ausGap: [-5, 10], gdppc: [-12, 15], rnndi: [-12, 25], unemp: [0, 20], youthUnemp: [0, 35], cashRate: [0, 25], cashRateSmooth: [0, 25], tsyCpi: [-5, 30], oecdCpi: [-5, 30], oecdCpiMed: [-5, 30], oecdCpiGap: [-5, 15], oecdGdppc: [-15, 15], gdppcLevel: [5000, 60000], rnndiLevel: [5000, 60000], hhdi: [-12, 15], hhdiLevel: [3000, 40000], giniHilda: [0.2, 0.45], giniSih: [0.2, 0.45], prod: [-12, 15], prodLevel: [40, 150], aweReal: [-10, 12], aweRealLevel: [300, 6000], wpiReal: [-10, 10], wpiRealLevel: [60, 140], prodEaLevel: [10, 400], prodUsLevel: [10, 400], prodJpLevel: [10, 400], prodKrLevel: [10, 400], prodMarketLevel: [10, 400], prodNonMarketLevel: [10, 400], oecdGdpMed: [-20, 20], oecdUnempMed: [0, 20], oecdProdMed: [-20, 25], oecdProd10Med: [-5, 8], oecdWageMed: [-10, 12], oecdGiniMed: [0.2, 0.45] };
const MIN_ROWS = { cpi: 250, cpiMonthly: 6, ausGap: 125, gdppc: 200, rnndi: 200, unemp: 550, youthUnemp: 550, cashRate: 400, cashRateSmooth: 400, tsyCpi: 2, oecdCpi: 60, oecdCpiMed: 600, oecdCpiGap: 310, oecdGdppc: 60, gdppcLevel: 200, rnndiLevel: 200, hhdi: 200, hhdiLevel: 200, giniHilda: 20, giniSih: 16, prod: 170, prodLevel: 180, aweReal: 90, aweRealLevel: 90, wpiReal: 90, wpiRealLevel: 90, prodEaLevel: 100, prodUsLevel: 300, prodJpLevel: 150, prodKrLevel: 140, prodMarketLevel: 100, prodNonMarketLevel: 100, oecdGdpMed: 110, oecdUnempMed: 330, oecdProdMed: 110, oecdProd10Med: 80, oecdWageMed: 30, oecdGiniMed: 12 };
/* the median/gap lanes' newest reference month trails the others by the
   release lag (~2 months) plus the daily run's day: ~75d steady state,
   ~90d across a slow December/January stretch — 110d trips only when the
   monthly release feed has truly died. */
const STALE_DAYS = { cpi: 210, cpiMonthly: 75, ausGap: 75, gdppc: 210, rnndi: 210, unemp: 75, youthUnemp: 75, cashRate: 75, cashRateSmooth: 75, tsyCpi: 240, oecdCpi: 95, oecdCpiMed: 110, oecdCpiGap: 110, oecdGdppc: 300, gdppcLevel: 210, rnndiLevel: 210, hhdi: 210, hhdiLevel: 210, giniHilda: 1460, giniSih: 4000, prod: 210, prodLevel: 210, aweReal: 270, aweRealLevel: 270, wpiReal: 210, wpiRealLevel: 210, prodEaLevel: 210, prodUsLevel: 210, prodJpLevel: 210, prodKrLevel: 210, prodMarketLevel: 210, prodNonMarketLevel: 210, oecdGdpMed: 430, oecdUnempMed: 110, oecdProdMed: 210, oecdProd10Med: 210, oecdWageMed: 450, oecdGiniMed: 1300 };
Object.assign(BAND, { underemp: [0, 20], empPop: [40, 80], rent: [-10, 30], rentLevel: [1, 1000] });
Object.assign(MIN_ROWS, { underemp: 550, empPop: 550, rent: 200, rentLevel: 200 });
Object.assign(STALE_DAYS, { underemp: 75, empPop: 75, rent: 210, rentLevel: 210 });
Object.assign(BAND, { oecdHhdi: [-15, 15], oecdEmpMed: [40, 75], oecdRentMed: [-5, 20], oecdRentWageMed: [-10, 25], oecdRentGapMed: [-20, 20], ausCci: [85, 110], oecdCci: [85, 110], ausBci: [85, 110], oecdBci: [85, 110] });
Object.assign(MIN_ROWS, { oecdHhdi: 65, oecdEmpMed: 90, oecdRentMed: 60, oecdRentWageMed: 60, oecdRentGapMed: 60, ausCci: 400, oecdCci: 400, ausBci: 400, oecdBci: 400 });
// The rents medians wait for the 25th country to file, so they run two or three quarters behind.
Object.assign(STALE_DAYS, { oecdHhdi: 300, oecdEmpMed: 210, oecdRentMed: 400, oecdRentWageMed: 400, oecdRentGapMed: 400, ausCci: 200, oecdCci: 110, ausBci: 200, oecdBci: 110 });
Object.assign(BAND, { oecdWage10Med: [-5, 8], oecdRent10Med: [-5, 15] });
Object.assign(MIN_ROWS, { oecdWage10Med: 20, oecdRent10Med: 60 });
Object.assign(STALE_DAYS, { oecdWage10Med: 450, oecdRent10Med: 400 });
Object.assign(BAND, { employmentGrowth: [-15, 20], realGdpFy: [-30, 40], nominalGdpFy: [-30, 40], wpiNominal: [-10, 20], wpiNominalLevel: [1, 1000] });
Object.assign(MIN_ROWS, { employmentGrowth: 180, realGdpFy: 50, nominalGdpFy: 50, wpiNominal: 100, wpiNominalLevel: 100 });
// Financial-year averages necessarily finish on the latest complete
// June year; their cadence must not be judged like the quarterly level rows.
Object.assign(STALE_DAYS, { employmentGrowth: 180, realGdpFy: 500, nominalGdpFy: 500, wpiNominal: 210, wpiNominalLevel: 210 });
// The quarterly derived CPI lane and the monthly printed one measure the
// same series on different bases; overlap quarter-ends must sit within this
// drift or the ABS has restated a basis we shouldn't silently splice.
const HANDOFF_DRIFT = 1.5;
/* Australia's deviation-from-target lane: CPI y/y minus the RBA's 2–3%
   band at its midpoint, whole-lane at quarter ends and riding the printed
   monthly series from the complete-monthly CPI era — the CPI lane's own
   quarter/month splice, rebased. The line opens with the band itself:
   the August 1996 statement adopting 2–3% on average over the cycle
   (Statement on the Conduct of Monetary Policy, 14 Aug 1996) settles
   Q3 1996 as the first covered quarter. */
const AUS_TARGET_MID = 2.5;               // band midpoint, RBA 2–3%
const AUS_TARGET_FROM = "1996-09-30";     // the adoption quarter's end
function ausGapLane(cpi, cpiMonthly) {
  const r = (v) => Math.round((v - AUS_TARGET_MID) * 10) / 10;
  const monthlyFirst = cpiMonthly.length ? cpiMonthly[0].date : null;
  const out = [];
  for (const x of cpi) {
    if (x.date >= AUS_TARGET_FROM && (!monthlyFirst || x.date < monthlyFirst)) out.push({ date: x.date, v: r(x.v) });
  }
  for (const x of cpiMonthly) if (x.date >= AUS_TARGET_FROM) out.push({ date: x.date, v: r(x.v) });
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

// ------------------------------------------------------------ csv parsing
// node:https, not undici fetch: OECD's NSI backend answers undici requests
// for CSV with deterministic HTTP 500s (diagnosed 2026-10-31 — same Accept
// and UA via node:https returns the CSV fine). ABS is indifferent; keep one
// code path for both.
function httpGet(url, accept, redirects = 5) {
  return new Promise((resolve, reject) => {
    const req = httpsGet(url, {
      headers: { "user-agent": TRACKER_UA, Accept: accept },
      timeout: FETCH_TIMEOUT_MS,
    }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
        res.resume();
        if (redirects <= 0) return reject(new Error(`redirect chain: ${url.slice(0, 110)}…`));
        return resolve(httpGet(new URL(res.headers.location, url).href, accept, redirects - 1));
      }
      let body = "";
      res.on("data", (c) => (body += c));
      res.on("end", () => resolve({ status: res.statusCode, body, retryAfter: parseInt(res.headers["retry-after"] || "", 10) || null }));
    });
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", reject);
  });
}

async function fetchCsv(url, accept) {
  let err = null;
  // OECD's NSI answers ANY burst (even a separate prior session's) with 429
  // over a minutes-scale cooling window — FETCH_TRIES at 1.5s never escapes.
  // 429s therefore get their own patient budget beyond the usual retries.
  const SLACK_429 = [10, 30, 60, 90, 150];
  for (let t = 0, t429 = 0;; t++) {
    try {
      const { status, body, retryAfter } = await httpGet(url, accept);
      if (status >= 200 && status < 300) {
        // Deterministic (retry-proof) failures: stale keys and changed
        // response shapes — throw straight through without the retry loop.
        if (/^NoRecordsFound/i.test(body.trim())) throw Object.assign(new Error(`no records: ${url.slice(0, 110)}…`), { fatal: true });
        if (accept === "application/json") {
          try { JSON.parse(body); }
          catch { throw Object.assign(new Error(`not JSON: ${url.slice(0, 110)}… (${body.slice(0, 60).trim()})`), { fatal: true }); }
        } else if (!/^DATAFLOW,/m.test(body)) throw Object.assign(new Error(`not an SDMX CSV: ${url.slice(0, 110)}… (${body.slice(0, 60).trim()})`), { fatal: true });
        return body;
      }
      err = Object.assign(new Error(`fetch ${url.slice(0, 110)}… → HTTP ${status}`), { httpStatus: status });
      if (status === 429) {
        if (t429 >= SLACK_429.length) break;
        await sleep(Math.max(retryAfter || 0, SLACK_429[t429++]) * 1000);
        continue;
      }
    } catch (e) {
      if (e.fatal) throw e;
      err = e;
    }
    if (t < FETCH_TRIES - 1) await sleep(1500);
    else break; // non-429 failures stay on the usual FETCH_TRIES budget
  }
  throw err;
}

const readSource = async (spec) => {
  if (FIXTURE_DIR) {
    const p = `${FIXTURE_DIR}/${spec.fixture}`;
    if (!existsSync(p)) throw new Error(`fixture missing: ${p}`);
    return readFileSync(p, "utf8");
  }
  return fetchCsv(spec.url, spec.accept);
};

/* Split an SDMX-CSV download into row objects keyed by the column names it
   declares. Values are NOT numerically coerced here. */
function parseSdmxCsv(text) {
  const lines = text.trim().split(/\r?\n/);
  const head = lines[0].split(",");
  return lines.slice(1).filter((l) => l.length).map((l) => {
    const cells = l.split(",");
    const o = {};
    head.forEach((h, i) => (o[h] = cells[i] ?? ""));
    return o;
  });
}

// last calendar day of a quarter "2026-Q3", a month "2026-09", a
// semi-annual half "2026-S1" (ABS AWE: S1 = May, S2 = November), or a
// year "2026" → ISO
function periodEnd(period) {
  let m = /^(\d{4})-Q([1-4])$/.exec(period);
  if (m) {
    const last = [31, 30, 30, 31][+m[2] - 1];
    return `${m[1]}-${String(+m[2] * 3).padStart(2, "0")}-${String(last).padStart(2, "0")}`;
  }
  m = /^(\d{4})-(\d{2})$/.exec(period);
  if (m) return new Date(Date.UTC(+m[1], +m[2], 0)).toISOString().slice(0, 10);
  m = /^(\d{4})-S([12])$/.exec(period);
  if (m) return m[1] + (m[2] === "1" ? "-05-31" : "-11-30");
  if (/^\d{4}$/.test(period)) return period + "-12-31";
  return null;
}
// ordinal for arithmetic: quarter → year*4+qtr, month → year*12+mo,
// semi-annual half → year*12+4 (May) or +10 (November), year → year*12+11
function periodOrd(period) {
  let m = /^(\d{4})-Q([1-4])$/.exec(period);
  if (m) return +m[1] * 4 + (+m[2] - 1);
  m = /^(\d{4})-(\d{2})$/.exec(period);
  if (m) return +m[1] * 12 + (+m[2] - 1);
  m = /^(\d{4})-S([12])$/.exec(period);
  if (m) return +m[1] * 12 + (m[2] === "1" ? 4 : 10);
  if (/^\d{4}$/.test(period)) return +period * 12 + 11;
  return NaN;
}

/* A lane of {date, v} rows from level observations: every row's annual
   change relative to its own prior-year observation of the same period.
   step = ordinals per year (4 for quarters, 12 for months). */
function yoyFromLevels(levelRows, step) {
  const byOrd = new Map();
  for (const r of levelRows) {
    const o = periodOrd(r.TIME_PERIOD);
    const obs = parseFloat(r.OBS_VALUE);
    if (Number.isFinite(o) && Number.isFinite(obs) && obs > 0) byOrd.set(o, obs);
  }
  const out = [];
  const ords = [...byOrd.keys()].sort((a, b) => a - b);
  const qLabel = (o, s) => (s === 4 ? `${Math.floor(o / 4)}-Q${(o % 4) + 1}` : `${Math.floor(o / 12)}-${String((o % 12) + 1).padStart(2, "0")}`);
  for (const o of ords) {
    if (!byOrd.has(o - step)) continue;
    const v = (byOrd.get(o) / byOrd.get(o - step) - 1) * 100;
    out.push({ date: periodEnd(qLabel(o, step)), v: Math.round(v * 10) / 10 });
  }
  return out;
}

/* A lane of {date, v} rows straight from the publisher's printed measure. */
function printedRows(rows) {
  return rows
    .map((r) => ({ date: periodEnd(r.TIME_PERIOD), v: parseFloat(r.OBS_VALUE) }))
    .filter((x) => x.date && Number.isFinite(x.v))
    .sort((a, b) => a.date.localeCompare(b.date));
}

const RBA_CASH = {
  fixture: "rba-cash.json",
  url: "https://www.rba.gov.au/statistics/tables/xls/f01hist.xlsx",
};
/* The RBA's own workbook carries the full-precision values its CSV rounds.
   Pin the series metadata as well as the values: a matching numeric row from
   another rate is not the cash-rate target. */
function rbaCashSource({ workbook, rels, sharedStrings, sheets }) {
  const strings = [...sharedStrings.matchAll(/<si(?:\s[^>]*)?>(.*?)<\/si>/gs)].map((m) =>
    [...m[1].matchAll(/<t(?:\s[^>]*)?>(.*?)<\/t>/gs)].map((t) => xmlText(t[1])).join(""));
  const sh = /<sheet [^>]*name="Data"[^>]*r:id="([^"]+)"/.exec(workbook);
  if (!sh) throw new Error("RBA workbook has no Data sheet");
  const tg = new RegExp(`Id="${sh[1]}"[^>]*Target="([^"]+)"|Target="([^"]+)"[^>]*Id="${sh[1]}"`).exec(rels);
  const target = tg && (tg[1] || tg[2]).replace(/^\/?(xl\/)?/, "");
  const xml = target && sheets[target];
  if (!xml) throw new Error(`RBA Data sheet (${target}) missing from the workbook`);
  const cells = new Map();
  for (const m of xml.matchAll(/<c r="([A-Z]+)(\d+)"([^>]*?)(?:\/>|>(.*?)<\/c>)/gs)) {
    const v = m[4] && /<v>([^<]*)<\/v>/.exec(m[4]);
    if (!v) continue;
    const value = /t="s"/.test(m[3]) ? strings[Number(v[1])] : xmlText(v[1]);
    cells.set(m[1] + m[2], value);
  }
  const identity = {
    A1: "F1.1 INTEREST RATES AND YIELDS – MONEY MARKET",
    B2: "Cash Rate Target",
    B3: "Cash Rate Target; monthly average",
    B4: "Monthly",
    B6: "Per cent",
    B9: "RBA",
    B11: "FIRMMCRT",
  };
  for (const [cell, want] of Object.entries(identity)) {
    if (cells.get(cell) !== want) throw new Error(`RBA cash-rate series identity/units changed at ${cell}`);
  }
  const pm = /^(\d{2})-(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)-(\d{4})$/.exec(cells.get("B10") || "");
  if (!pm) throw new Error("RBA cash-rate publication date missing");
  const publishedAt = `${pm[3]}-${String(["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].indexOf(pm[2]) + 1).padStart(2, "0")}-${pm[1]}`;
  const rows = [];
  for (const m of xml.matchAll(/<row r="(\d+)"[^>]*>(.*?)<\/row>/gs)) {
    const r = +m[1];
    if (r < 12) continue;
    const serial = Number(cells.get(`A${r}`)), raw = cells.get(`B${r}`), v = Number(raw);
    if (raw == null || raw === "" || raw === "NA" || !Number.isFinite(serial) || !Number.isFinite(v)) continue;
    const date = new Date(Date.UTC(1899, 11, 30) + serial * 864e5).toISOString().slice(0, 10);
    if (date !== periodEnd(date.slice(0, 7))) throw new Error(`RBA cash-rate row ${r} is not a month end`);
    rows.push({ date, v });
  }
  return { rows, publishedAt };
}
async function readRbaCash() {
  if (FIXTURE_DIR) {
    const p = `${FIXTURE_DIR}/${RBA_CASH.fixture}`;
    if (!existsSync(p)) throw new Error(`fixture missing: ${p}`);
    return JSON.parse(readFileSync(p, "utf8"));
  }
  let err = null, wb = null;
  for (let t = 0; t < FETCH_TRIES; t++) {
    try {
      const got = await httpGetBin(RBA_CASH.url);
      if (got.status !== 200 || !got.body.subarray(0, 2).equals(Buffer.from("PK"))) {
        throw new Error(`RBA F1.1 workbook → HTTP ${got.status}, not a workbook`);
      }
      wb = got.body;
      break;
    } catch (e) { err = e; }
    if (t < FETCH_TRIES - 1) await sleep(1500);
  }
  if (!wb) throw err;
  const parts = unzipParts(wb, (n) => /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/sheet\d+\.xml)$/.test(n));
  const sheets = {};
  for (const [n, x] of Object.entries(parts)) if (n.startsWith("xl/worksheets/")) sheets[n.slice(3)] = x;
  return rbaCashSource({ workbook: parts["xl/workbook.xml"], rels: parts["xl/_rels/workbook.xml.rels"], sharedStrings: parts["xl/sharedStrings.xml"], sheets });
}
const CASH_SMOOTH_DAYS = 60;
/* Symmetric exponential kernel over the monthly target readings. The
   last point uses only the readings that exist and renormalises their
   weights; it is not a trailing average pretending to be symmetric. */
function smoothRateRows(rows, halfLifeDays = CASH_SMOOTH_DAYS) {
  return rows.map((p, i) => {
    let sw = 0, sv = 0;
    for (let j = 0; j < rows.length; j++) {
      const w = Math.exp(-Math.LN2 * Math.abs(Date.parse(rows[j].date) - Date.parse(p.date)) / 86400000 / halfLifeDays);
      if (w < 0.02) continue;
      sw += w; sv += w * rows[j].v;
    }
    return { date: p.date, v: Math.round(sv / sw * 100) / 100 };
  });
}

/* Median of a set of figures, rounded so the filed precision stays
   honest (OURS, never a publisher print): 1 decimal on the per-cent
   lanes; the Gini median takes 3 (a 0–1 coefficient's 10ths would
   empty it). */
function medianOf(vs, dp = 1) {
  const s = [...vs].sort((a, b) => a - b);
  const m = s.length >> 1;
  const f = 10 ** dp;
  return Math.round((s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) * f) / f;
}

/* Any member-median lane from an all-areas pull: per period, the median
   of every OECD_MEMBERS country's value where MED_MIN or more report;
   rows sorted by date (a pull's row order isn't contracted). The CPI
   median's general form, since 2026-11 shared by the unemployment,
   output-per-worker and Gini medians. */
function medianLane(rows, dp = 1) {
  const byPeriod = new Map();
  for (const r of rows) {
    if (!OECD_MEMBERS.has(r.REF_AREA)) continue;
    const v = parseFloat(r.OBS_VALUE);
    if (!Number.isFinite(v)) continue;
    let arr = byPeriod.get(r.TIME_PERIOD);
    if (!arr) byPeriod.set(r.TIME_PERIOD, (arr = []));
    arr.push(v);
  }
  const out = [];
  for (const [p, vs] of byPeriod) {
    if (vs.length < MED_MIN) continue;
    out.push({ date: periodEnd(p), v: medianOf(vs, dp) });
  }
  return out.filter((x) => x.date).sort((a, b) => a.date.localeCompare(b.date));
}

/* Rents against wages in the median country: per quarter, each member's rents rise, its rise in hourly
   earnings, and how much faster rents rose, over the members with both; then the median of each. A
   country's earnings are its whole private sector's where it files them, manufacturing's otherwise,
   seasonally adjusted for choice, and always the one series at both ends of the year. */
const EARNINGS_ORDER = ["_Z|S1D|Y", "_Z|S1D|N", "C|S1D|Y", "C|S1|Y", "C|S1D|N", "C|S1|N"];
function rentWageMedians(rentRows, earRows) {
  const num = (r) => (OECD_MEMBERS.has(r.REF_AREA) && Number.isFinite(parseFloat(r.OBS_VALUE)) ? parseFloat(r.OBS_VALUE) : null);
  const ear = new Map(), rents = new Map();
  for (const r of earRows) {
    const v = num(r), i = EARNINGS_ORDER.indexOf([r.ACTIVITY, r.SECTOR, r.ADJUSTMENT].join("|"));
    if (v === null || i < 0) continue;
    const c = ear.get(r.REF_AREA) || ear.set(r.REF_AREA, EARNINGS_ORDER.map(() => new Map())).get(r.REF_AREA);
    c[i].set(r.TIME_PERIOD, v);
  }
  for (const r of rentRows) { const v = num(r); if (v !== null) (rents.get(r.TIME_PERIOD) || rents.set(r.TIME_PERIOD, new Map()).get(r.TIME_PERIOD)).set(r.REF_AREA, v); }
  const out = { rent: [], wage: [], gap: [] };
  for (const p of [...rents.keys()].sort()) {
    const was = +p.slice(0, 4) - 1 + p.slice(4), got = [];
    for (const [c, rent] of rents.get(p)) {
      const s = (ear.get(c) || []).find((m) => m.has(p) && m.has(was));
      if (s) { const w = s.get(p) / s.get(was); got.push({ rent, wage: (w - 1) * 100, gap: ((1 + rent / 100) / w - 1) * 100 }); }
    }
    if (got.length >= MED_MIN) for (const k of Object.keys(out)) out[k].push({ date: periodEnd(p), v: medianOf(got.map((g) => g[k]), k === "gap" ? 2 : 1) });
  }
  return out;
}

/* The median country's average growth a year over ten years: each member's own ten same-quarter
   annual changes chained together and annualised, then the median where MED_MIN members have all
   ten. Chaining the yearly medians instead would follow no country, since a different one sits in
   the middle each year. */
function medianTenYearLane(rows, dp = 2) {
  const by = new Map();
  for (const r of rows) {
    const v = parseFloat(r.OBS_VALUE);
    if (!OECD_MEMBERS.has(r.REF_AREA) || !Number.isFinite(v)) continue;
    if (!by.has(r.REF_AREA)) by.set(r.REF_AREA, new Map());
    by.get(r.REF_AREA).set(r.TIME_PERIOD, v);
  }
  const out = [];
  for (const p of new Set([...by.values()].flatMap((m) => [...m.keys()]))) {
    const ten = Array.from({ length: 10 }, (_, i) => +p.slice(0, 4) - i + p.slice(4)), vs = [];
    for (const m of by.values()) {
      if (ten.every((q) => m.has(q))) vs.push((ten.reduce((g, q) => g * (1 + m.get(q) / 100), 1) ** 0.1 - 1) * 100);
    }
    if (vs.length >= MED_MIN) out.push({ date: periodEnd(p), v: medianOf(vs, dp) });
  }
  return out.filter((x) => x.date).sort((a, b) => a.date.localeCompare(b.date));
}

/* annual levels as year changes, the shape medianTenYearLane reads */
function yoyByMember(rows) {
  const at = new Map(rows.filter((r) => parseFloat(r.OBS_VALUE) > 0).map((r) => [r.REF_AREA + "|" + r.TIME_PERIOD, parseFloat(r.OBS_VALUE)]));
  return rows.map((r) => ({ ...r, OBS_VALUE: (at.get(r.REF_AREA + "|" + r.TIME_PERIOD) / at.get(r.REF_AREA + "|" + (+r.TIME_PERIOD - 1)) - 1) * 100 }))
    .filter((r) => Number.isFinite(r.OBS_VALUE));
}
function extraLanes(x, filed) {
  const rw = x.rent99 && x.rent18 && x.earnings ? rentWageMedians([...x.rent99, ...x.rent18], x.earnings) : null;
  const conf = (key, m, area) => (x.confidence
    ? printedRows(x.confidence.filter((r) => r.MEASURE === m && r.REF_AREA === area)).map((r) => ({ date: r.date, v: Math.round(r.v * 100) / 100 })) : filed(key));
  return {
    oecdHhdi: x.hhdi ? yoyFromLevels(x.hhdi.filter((r) => r.REF_AREA === "OECD" && r.MEASURE === "B6GS1M_R_POP"), 4) : filed("oecdHhdi"),
    oecdEmpMed: x.emp ? medianLane(x.emp) : filed("oecdEmpMed"),
    oecdRentMed: rw ? rw.rent : filed("oecdRentMed"),
    oecdRent10Med: x.rent99 && x.rent18 ? medianTenYearLane([...x.rent99, ...x.rent18]) : filed("oecdRent10Med"),
    oecdRentWageMed: rw ? rw.wage : filed("oecdRentWageMed"),
    oecdRentGapMed: rw ? rw.gap : filed("oecdRentGapMed"),
    ausCci: conf("ausCci", "CCICP", "AUS"), oecdCci: conf("oecdCci", "CCICP", "OECD"),
    ausBci: conf("ausBci", "BCICP", "AUS"), oecdBci: conf("oecdBci", "BCICP", "OECD"),
  };
}

/* The per-capita member-median GDP growth lane: per member per quarter,
   (1 + GDP y/y) ÷ (1 + population y/y) − 1 (population is ANNUAL — the
   OECD's quarterly population archive stalls years behind its GDP one —
   so the year's growth divides out across its four quarters, the
   national accounts' own annual-average-population convention), then
   the period median where MED_MIN members file both figures. */
function medianGdpPcLane(growthRows, popRows) {
  const pop = new Map();
  for (const r of popRows) {
    if (!OECD_MEMBERS.has(r.REF_AREA)) continue;
    if (r.MEASURE && r.MEASURE !== "POP") continue;
    if (r.SEX && r.SEX !== "_T") continue;
    if (r.AGE && r.AGE !== "_T") continue;
    const v = parseFloat(r.OBS_VALUE);
    if (!Number.isFinite(v) || v <= 0) continue;
    pop.set(r.REF_AREA + "|" + r.TIME_PERIOD, v);
  }
  const popYoy = new Map();
  for (const [k, v] of pop) {
    const [ref, y] = k.split("|");
    const prev = pop.get(`${ref}|${+y - 1}`);
    if (prev) popYoy.set(k, v / prev - 1);
  }
  const byPeriod = new Map();
  for (const r of growthRows) {
    if (!OECD_MEMBERS.has(r.REF_AREA)) continue;
    const g = parseFloat(r.OBS_VALUE);
    if (!Number.isFinite(g)) continue;
    const p = popYoy.get(`${r.REF_AREA}|${r.TIME_PERIOD.slice(0, 4)}`);
    if (p == null) continue;
    let arr = byPeriod.get(r.TIME_PERIOD);
    if (!arr) byPeriod.set(r.TIME_PERIOD, (arr = []));
    arr.push(((1 + g / 100) / (1 + p) - 1) * 100);
  }
  const out = [];
  for (const [p, vs] of byPeriod) {
    if (vs.length < MED_MIN) continue;
    out.push({ date: periodEnd(p), v: medianOf(vs) });
  }
  return out.filter((x) => x.date).sort((a, b) => (a.date > b.date ? 1 : a.date < b.date ? -1 : 0));
}

/* Median of members' year changes from ANNUAL LEVELS: each member's own
   y/y change (skipping a year with no predecessor on file), then the
   period median where MED_MIN members change. Real wages ride PPP
   levels — comparable across the unit, but each member's change rails
   against its own prior year. */
function medianYoyLane(rows, dp = 1) {
  const byRef = new Map();
  for (const r of rows) {
    if (!OECD_MEMBERS.has(r.REF_AREA)) continue;
    const v = parseFloat(r.OBS_VALUE);
    if (!Number.isFinite(v) || v <= 0) continue;
    let map = byRef.get(r.REF_AREA);
    if (!map) byRef.set(r.REF_AREA, (map = new Map()));
    map.set(r.TIME_PERIOD, v);
  }
  const byPeriod = new Map();
  for (const map of byRef.values()) {
    for (const [t, v] of map) {
      const prev = map.get(String(+t - 1));
      if (prev == null) continue;
      let arr = byPeriod.get(t);
      if (!arr) byPeriod.set(t, (arr = []));
      arr.push((v / prev - 1) * 100);
    }
  }
  const out = [];
  for (const [p, vs] of byPeriod) {
    if (vs.length < MED_MIN) continue;
    out.push({ date: periodEnd(p), v: medianOf(vs, dp) });
  }
  return out.filter((x) => x.date).sort((a, b) => a.date.localeCompare(b.date));
}

const AWE_STORE = ".build/macro-src/abs-awe-archive.json";

/* The current ABS API series starts in May 2012; its May 2012 release's
   Table 2 carries the same seasonally adjusted series quarterly from
   August 1994. That release is frozen, so a provenance-bearing extract
   rides in the repo and needs no XLS reader on the daily CI runner. */
function readAweArchive() {
  const p = FIXTURE_DIR ? `${FIXTURE_DIR}/abs-awe-archive.json` : AWE_STORE;
  const doc = JSON.parse(readFileSync(p, "utf8"));
  const rows = doc.rows || [];
  if ((doc.source || {}).seriesId !== "A2772123T") throw new Error(`${p}: wrong AWE archive series`);
  if (rows.length < 4) throw new Error(`${p}: only ${rows.length} AWE archive rows`);
  let previous = -Infinity;
  for (const r of rows) {
    const o = periodOrd(r.TIME_PERIOD), v = parseFloat(r.OBS_VALUE);
    if (!/^(\d{4})-Q[1-4]$/.test(r.TIME_PERIOD) || !Number.isFinite(v) || v <= 0 || o <= previous) {
      throw new Error(`${p}: invalid or unordered AWE archive row ${r.TIME_PERIOD}`);
    }
    previous = o;
  }
  return rows;
}

/* Nominal AWE → real levels: deflate each print by the CPI index of its
   reference quarter. The archived era prints quarterly in February, May,
   August and November (Q1–Q4); the current era's S1/S2 are May/November. */
function realAweLevels(aweRows, cpiLevels) {
  const idx = new Map(cpiLevels.map((r) => [r.TIME_PERIOD, parseFloat(r.OBS_VALUE)]));
  const out = [];
  for (const r of aweRows) {
    const q = /^(\d{4})-Q([1-4])$/.exec(r.TIME_PERIOD);
    const s = /^(\d{4})-S([12])$/.exec(r.TIME_PERIOD);
    const v = parseFloat(r.OBS_VALUE);
    if ((!q && !s) || !Number.isFinite(v) || v <= 0) continue;
    const cpiPeriod = q ? r.TIME_PERIOD : `${s[1]}-Q${s[2] === "1" ? 2 : 4}`;
    const ix = idx.get(cpiPeriod);
    if (!Number.isFinite(ix) || ix <= 0) continue;
    out.push({ TIME_PERIOD: r.TIME_PERIOD, OBS_VALUE: String(v / (ix / 100)) });
  }
  return out;
}

/* Put both cadences on the reference-month ordinal before the ordinary
   12-month y/y derivation. The current series wins their May 2012
   overlap (the archive prints $1,351.20, the current API $1,349.20). */
function spliceAweLevels(archiveRows, currentRows, cpiLevels) {
  const byMonth = new Map();
  for (const r of [...realAweLevels(archiveRows, cpiLevels), ...realAweLevels(currentRows, cpiLevels)]) {
    const q = /^(\d{4})-Q([1-4])$/.exec(r.TIME_PERIOD);
    const s = /^(\d{4})-S([12])$/.exec(r.TIME_PERIOD);
    const month = q ? +q[2] * 3 - 1 : s ? (s[2] === "1" ? 5 : 11) : null;
    if (!month) continue;
    const period = `${(q || s)[1]}-${String(month).padStart(2, "0")}`;
    byMonth.set(period, { TIME_PERIOD: period, OBS_VALUE: r.OBS_VALUE });
  }
  return [...byMonth.values()].sort((a, b) => periodOrd(a.TIME_PERIOD) - periodOrd(b.TIME_PERIOD));
}

/* Average only complete calendar quarters. A partial quarter at either
   edge is omitted; one inside the record is a source discontinuity, not
   a reason to shrink the denominator. */
function quarterMeans(rows, quarterly = false) {
  const width = quarterly ? 1 : 3, groups = new Map();
  for (const r of rows) {
    const m = /^(\d{4})-(\d{2})-\d{2}$/.exec(r.date || "");
    if (!m) throw guard(`quarter average: invalid row ${r.date}`);
    const y = Number(m[1]), month = Number(m[2]), q = Math.floor((month - 1) / 3) + 1, key = `${y}-Q${q}`;
    const start = `${y}-${String((q - 1) * 3 + 1).padStart(2, "0")}-01`, end = periodEnd(key);
    if (!end || r.date < start || r.date > end || !Number.isFinite(r.v)) throw guard(`quarter average: invalid row ${r.date}`);
    const g = groups.get(key) || [];
    if (g.some((p) => p.date === r.date)) throw guard(`quarter average: duplicate month ${r.date}`);
    g.push({ date: r.date, ord: y * 12 + month - 1, v: r.v });
    groups.set(key, g);
  }
  const keys = [...groups.keys()].sort();
  return keys.map((key) => {
    const g = groups.get(key), start = Number(key.slice(0, 4)) * 12 + Number(key.at(-1)) * 3 - width;
    if (g.length !== width) {
      if (key !== keys[0] && key !== keys.at(-1)) throw guard(`quarter average: incomplete interior quarter ${key}`);
      return null;
    }
    if (g.some((p, i) => p.ord !== start + i)) throw guard(`quarter average: incomplete interior quarter ${key}`);
    return { date: periodEnd(key), v: g.reduce((s, p) => s + p.v, 0) / width };
  }).filter(Boolean);
}

/* Treasury's GDP forecast compares a financial year's average level with
   the preceding financial year's average, not June-quarter point growth. */
function financialYearGrowthRows(rows) {
  const years = new Map();
  for (const q of quarterMeans(rows, true)) {
    const y = Number(q.date.slice(0, 4)) + (Number(q.date.slice(5, 7)) > 6 ? 1 : 0);
    const g = years.get(y) || [];
    g.push(q);
    years.set(y, g);
  }
  const keys = [...years.keys()].sort((a, b) => a - b);
  const out = [];
  for (const y of keys) {
    const g = years.get(y);
    if (g.length !== 4) {
      if (y === keys[0] || y === keys.at(-1)) continue;
      throw guard(`financial-year mean: incomplete year ${y - 1}–${String(y).slice(2)}`);
    }
    const mean = g.reduce((s, q) => s + q.v, 0) / 4;
    if (!(mean > 0)) throw guard(`financial-year mean: non-positive level in ${y - 1}–${String(y).slice(2)}`);
    const prior = years.get(y - 1);
    if (prior && prior.length === 4) {
      const last = prior.reduce((s, q) => s + q.v, 0) / 4;
      out.push({ date: `${y}-06-30`, v: Math.round((mean / last - 1) * 1000) / 10 });
    }
  }
  return out;
}

/* Real Wage Price Index: each quarter's printed index over that quarter's
   CPI index, then rebased so WPI_BASE_Q reads 100 (the two indexes carry
   different base periods, so the bare ratio means nothing; the rebase is
   what lets the line say "back where it was in 2011"). Quarters missing
   from either index are skipped. */
const WPI_BASE_Q = "2012-Q2";
function realWpiLevels(wpiRows, cpiLevels) {
  const idx = new Map(cpiLevels.map((r) => [r.TIME_PERIOD, parseFloat(r.OBS_VALUE)]));
  const raw = [];
  for (const r of wpiRows) {
    const w = parseFloat(r.OBS_VALUE), c = idx.get(r.TIME_PERIOD);
    if (/^\d{4}-Q[1-4]$/.test(r.TIME_PERIOD) && Number.isFinite(w) && w > 0 && Number.isFinite(c) && c > 0) raw.push({ TIME_PERIOD: r.TIME_PERIOD, v: w / c });
  }
  const base = raw.find((r) => r.TIME_PERIOD === WPI_BASE_Q);
  if (!base) return [];
  return raw.map((r) => ({ TIME_PERIOD: r.TIME_PERIOD, OBS_VALUE: String((r.v / base.v) * 100) }))
    .sort((a, b) => periodOrd(a.TIME_PERIOD) - periodOrd(b.TIME_PERIOD));
}

/* Productivity abroad. Three feeds, each its own measure, none rebased or blended here:
   Eurostat's euro-area real GDP per HOUR worked (namq_10_lp_ulc RLPR_HW, 2020 = 100, seasonally
   and calendar adjusted, the current 21-country aggregate back to 1995); the BLS's output per hour
   for the nonfarm BUSINESS sector (series PRS85006093, 2017 = 100 — not whole-economy GDP, which
   the BLS does not publish per hour); and the OECD's per-WORKER index for Japan and Korea. The BLS
   key-less API answers ten years a call, so its history is walked in ten-year windows. */
const EUROSTAT_PROD = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/namq_10_lp_ulc?format=JSON&lang=EN&geo=EA21&na_item=RLPR_HW&unit=I20&s_adj=SCA";
const BLS_PROD = "https://api.bls.gov/publicAPI/v2/timeseries/data/PRS85006093";
const BLS_FIRST_YEAR = 1947;
async function fetchJson(url) {
  let err = null;
  for (let t = 0; t < FETCH_TRIES; t++) {
    try {
      const { status, body } = await httpGet(url, "application/json");
      if (status >= 200 && status < 300) return JSON.parse(body);
      err = new Error(`fetch ${url.slice(0, 110)}… → HTTP ${status}`);
    } catch (e) { err = e; }
    if (t < FETCH_TRIES - 1) await sleep(1500);
  }
  throw err;
}
/* the JSON-stat answer's one series (a single geo, so the time axis is the only open one) */
function eurostatRows(doc) {
  const times = Object.entries(doc.dimension.time.category.index).sort((a, b) => a[1] - b[1]).map((e) => e[0]);
  const vals = doc.value || {};
  return times.map((t, i) => ({ TIME_PERIOD: t, OBS_VALUE: String(Array.isArray(vals) ? vals[i] : vals[i]) }))
    .filter((r) => r.OBS_VALUE !== "undefined" && r.OBS_VALUE !== "null" && /^\d{4}-Q[1-4]$/.test(r.TIME_PERIOD));
}
/* BLS responses (one per ten-year window): quarterly observations only, the annual-average rows out */
function blsRows(responses) {
  const byQ = new Map();
  for (const doc of responses) {
    if (doc.status !== "REQUEST_SUCCEEDED") throw new Error(`BLS: ${doc.status} ${(doc.message || []).join(" ")}`);
    for (const ser of doc.Results.series) for (const d of ser.data) {
      const m = /^Q0([1-4])$/.exec(d.period);
      if (m && d.value !== "-" && Number.isFinite(parseFloat(d.value))) byQ.set(`${d.year}-Q${m[1]}`, d.value);
    }
  }
  return [...byQ].map(([TIME_PERIOD, OBS_VALUE]) => ({ TIME_PERIOD, OBS_VALUE }))
    .sort((a, b) => periodOrd(a.TIME_PERIOD) - periodOrd(b.TIME_PERIOD));
}
async function readEurostatProd() {
  if (FIXTURE_DIR) {
    const p = `${FIXTURE_DIR}/eurostat-prod.json`;
    if (!existsSync(p)) throw new Error(`fixture missing: ${p}`);
    return JSON.parse(readFileSync(p, "utf8"));
  }
  return fetchJson(EUROSTAT_PROD);
}
async function readBlsProd() {
  if (FIXTURE_DIR) {
    const p = `${FIXTURE_DIR}/bls-prod.json`;
    if (!existsSync(p)) throw new Error(`fixture missing: ${p}`);
    return [JSON.parse(readFileSync(p, "utf8"))];
  }
  const out = [], now = new Date().getUTCFullYear();
  for (let y = BLS_FIRST_YEAR; y <= now; y += 10) {
    out.push(await fetchJson(`${BLS_PROD}?startyear=${y}&endyear=${Math.min(y + 9, now)}`));
    await sleep(400);
  }
  return out;
}

/* Market and non-market productivity. Non-market is the three industries whose output the national
   accounts largely measure by what goes into it — public administration and safety (O), education
   and training (P), health care and social assistance (Q); market is every other industry (A to N,
   R, S: all but ownership of dwellings and taxes less subsidies, which carry no hours). Gross
   value added per hour worked is the group's industries' chain-volume value added over their hours,
   in dollars an hour. Chain-volume figures do not add exactly across industries (the ABS says so),
   and the groups' sum falls short of the whole-economy figure for the excluded items, so the lines
   are read for their movement, never added up to the headline. */
const NON_MARKET_IND = ["O", "P", "Q"];
const MARKET_IND = "ABCDEFGHIJKLMNRS".split("");
function sectorProductivity(gvaRows, hoursRows, codes, industryKey = "INDUSTRY") {
  if (hoursRows.some((r) => String(r.UNIT_MULT) !== "3")) throw new Error("labour account hours are no longer in thousands — the per-hour scale needs a look");
  const by = (rows, key) => {
    const m = new Map();
    for (const r of rows) {
      const v = parseFloat(r.OBS_VALUE);
      if (!codes.includes(r[key]) || !Number.isFinite(v) || v <= 0) continue;
      if (!m.has(r.TIME_PERIOD)) m.set(r.TIME_PERIOD, new Map());
      m.get(r.TIME_PERIOD).set(r[key], v);
    }
    return m;
  };
  const gva = by(gvaRows, industryKey), hrs = by(hoursRows, "LABOURACCT_IND");
  const out = [];
  for (const [q, g] of gva) {
    const h = hrs.get(q);
    if (!h || g.size !== codes.length || h.size !== codes.length) continue;   // a quarter only counts with every industry in both
    const sum = (m) => [...m.values()].reduce((a, b) => a + b, 0);
    out.push({ TIME_PERIOD: q, OBS_VALUE: String((sum(g) / sum(h)) * 1000) });   // $ million over thousand hours → dollars an hour
  }
  return out.sort((a, b) => periodOrd(a.TIME_PERIOD) - periodOrd(b.TIME_PERIOD));
}

/* The OECD member-country median lane from the all-areas DF_PRICES_ALL
   pull (the lane's ≤ Dec 2025 era): per month, the median of every
   OECD_MEMBERS country's printed value, filed only where MED_MIN or more
   members report. */
function medianCpiLane(rows) {
  const byMonth = new Map();
  for (const r of rows) {
    if (!OECD_MEMBERS.has(r.REF_AREA)) continue;
    const v = parseFloat(r.OBS_VALUE);
    if (!Number.isFinite(v)) continue;
    let arr = byMonth.get(r.TIME_PERIOD);
    if (!arr) byMonth.set(r.TIME_PERIOD, (arr = []));
    arr.push(v);
  }
  const out = [];
  for (const [p, vs] of byMonth) {
    if (vs.length < MED_MIN) continue;
    out.push({ date: periodEnd(p), v: medianOf(vs) });
  }
  return out.filter((x) => x.date && Number.isFinite(x.v)).sort((a, b) => a.date.localeCompare(b.date));
}

/* A month of the deviation lane from an {ISO → headline CPI} map: the
   median of (print minus target midpoint) over members carrying both —
   never a printless/targetless member. Returns null below DEV_MIN. */
function medianGapFor(figures, ref) {
  const devs = [];
  for (const [iso, v] of Object.entries(figures)) {
    if (!OECD_MEMBERS.has(iso)) continue;
    const t = targetOf(iso, ref);
    if (t == null || !Number.isFinite(v)) continue;
    const d = Math.round((v - t) * 100) / 100;
    if (d < -70 || d > 80) continue; // rogue cells can't ride a median month
    devs.push(d);
  }
  if (devs.length < DEV_MIN) return null;
  return { v: medianOf(devs), n: devs.length };
}

/* The deviation lane's ≤ Dec 2025 era from the all-areas DF_PRICES_ALL
   pull: group to a {ISO → value} map per month, then the same
   medianGapFor the release era uses. */
function devGapLane(rows) {
  const byMonth = new Map();
  for (const r of rows) {
    if (!OECD_MEMBERS.has(r.REF_AREA)) continue;
    const v = parseFloat(r.OBS_VALUE);
    if (!Number.isFinite(v)) continue;
    let figures = byMonth.get(r.TIME_PERIOD);
    if (!figures) byMonth.set(r.TIME_PERIOD, (figures = {}));
    figures[r.REF_AREA] = v;
  }
  const out = [];
  for (const [ref, figures] of byMonth) {
    const g = medianGapFor(figures, ref);
    if (g) out.push({ date: periodEnd(ref), v: g.v });
  }
  return out.filter((x) => x.date && Number.isFinite(x.v)).sort((a, b) => a.date.localeCompare(b.date));
}

/* The deviation lane spliced at the same eras as the median lane (store
   era Jan 2026 →, overlap refs cross-checked within MED_HANDOFF). */
function spliceGapLane(dfRows, store) {
  const rows = dfRows.filter((x) => x.date <= "2025-12-31");
  const byRef = new Map(rows.map((x) => [x.date.slice(0, 7), x.v]));
  let handoff = null;
  for (const [ref, e] of Object.entries(store.releases).sort(([a], [b]) => a.localeCompare(b))) {
    const g = medianGapFor(e.figures, ref);
    if (!g) throw guard(`oecdCpiGap store ${ref}: committed panel reaches no deviation (${Object.keys(e.figures).length} member figures)`);
    if (ref <= "2025-12") {
      if (byRef.has(ref)) {
        const d = Math.abs(g.v - byRef.get(ref));
        handoff = Math.max(handoff ?? 0, d);
      }
      continue; // DF era owns the overlap
    }
    rows.push({ date: periodEnd(ref), v: g.v });
  }
  for (let i = 1; i < rows.length; i++) {
    if (rows[i].date <= rows[i - 1].date) throw guard(`oecdCpiGap: dates not ascending at splice (${rows[i].date})`);
  }
  return { rows, handoff };
}

// ---------------------------------------------------------------- release parse
/* pdftotext -layout text of one "Consumer Prices, OECD" release → the
   Table 1 member panel: { ref: "2026-03", figures: {AUS: 4.6, …},
   median, oecd: the OECD-total print}. Returns null when the release
   doesn't parse cleanly — a layout the reader can't square to a ≥MED_MIN
   grid is a parse failure, never a thin month.

   Table 1 carries every OECD member plus aggregate rows (OECD, G7,
   euro area, EU); only MEMBER_NAMES rows may enter the median. The CPI
   "All items" block is leftmost; within it the reference month's value
   sits at the first date-token equal to the reference month in the
   table's OWN header (editions differ: the year-end release prepends
   annual-average columns), and every member row must present the same
   token count as that header — a row whose grid shifted drops, and
   figures are re-checked against a wide member band. Country names in
   the PDF text layer carry kerning gaps ("Norw ay"), so the allowlist
   match tolerates internal whitespace. */
const MED_MEMBER_RE = Object.entries(MEMBER_NAMES).map(([iso, name]) => ({
  iso,
  re: new RegExp("^\\s*" + [...name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")].join("\\s*") + "(?=\\s|$)"),
}));
const MED_MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const MED_FIG_BAND = [-15, 100];
function parseReleaseTable1(text) {
  const lines = text.split("\n");
  const ti = lines.findIndex((l) => /^Table 1\s*[–-]\s*CPI and HICP/.test(l.trim()));
  if (ti < 0) return null;
  let te = lines.findIndex((l, i) => i > ti && /^Table 2\s*[–-]/.test(l.trim()));
  if (te < 0) te = lines.length;
  const block = lines.slice(ti, te);
  const sub = block.find((l) => /^[A-Z][a-z]+ \d{4}, year-on-year inflation rate/.test(l.trim()));
  const sm = sub && sub.trim().match(/^([A-Z][a-z]+) (\d{4}), /);
  if (!sm) return null;
  const mon = MED_MONTHS[sm[1].slice(0, 3).toLowerCase()];
  if (!mon) return null;
  const [y, m] = [+sm[2], mon];
  const ref = `${y}-${String(m).padStart(2, "0")}`;
  const refTok = `${sm[1].slice(0, 3)}-${String(y).slice(2)}`;

  // The CPI "All items" block is leftmost, and every regular row shares the
  // edition's cell count: 16 (year-ago, prior, reference CPI months …) in
  // the standard layout, 17 in the year-end edition that prepends two
  // annual-average columns. The headline sits at token 2 (or 4); the
  // header's own first three MMM-YY date tokens must read [ref−12, ref−1,
  // ref] as a cross-check. Rows that don't match the edition's count drop.
  const MED_OECD_ROW = /^OECD(?:-Total)?(\s|\d)/; // "OECD" / "OECD-Total" era spelling
  const headEnd = block.findIndex((l) => MED_OECD_ROW.test(l.trim()));
  if (headEnd < 0) return null;
  const toks = [];
  for (const l of block.slice(block.indexOf(sub) + 1, headEnd)) {
    toks.push(...l.trim().split(/\s+/).filter(Boolean));
  }
  const MYY = /^[A-Z][a-z]{2}-\d{2}$/;
  const myy = toks.filter((t) => MYY.test(t));
  const tokOf = (yyy, mm) => "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ")[mm - 1] + "-" + String(yyy).slice(2);
  const [prevY, prevM] = m === 1 ? [y - 1, 12] : [y, m - 1];
  const [agoY] = [y - 1];
  if (myy.length < 3 || myy[2] !== refTok || myy[1] !== tokOf(prevY, prevM) || myy[0] !== tokOf(agoY, m)) return null;
  // Grid from the first data row (the OECD aggregate itself): exactly the
  // two editions we can align the CPI headline in.
  const trow = (s) => s.trim().replace(/^OECD(?:-Total)?\b/, "").replace(/^\s*\d+(,\s*\d+)*/, "").trim().split(/\s+/);
  const t0 = trow(block[headEnd]);
  const k = t0.length === 16 ? 2 : t0.length === 17 ? 4 : null;
  if (k == null) return null;

  const num = (t) => {
    const s = t.replace(/e$/, "");
    return /^-?\d+(\.\d+)?$/.test(s) ? parseFloat(s) : null;
  };
  const figures = {};
  let oecd = null;
  for (const l of block.slice(headEnd)) {
    const t = l.trim();
    let rest = null, iso = null;
    if (MED_OECD_ROW.test(t)) {
      rest = t.replace(/^OECD(?:-Total)?\b/, "");
      iso = "OECD";
    } else {
      for (const { iso: i, re } of MED_MEMBER_RE) {
        const mm = t.match(re);
        if (mm) { rest = t.slice(mm[0].length); iso = i; break; }
      }
    }
    if (!iso) continue;
    rest = rest.replace(/^\s*\d+(,\s*\d+)*/, "").trim();
    const toks = rest ? rest.split(/\s+/) : [];
    if (toks.length !== t0.length) continue; // grid-shifted row: drop
    const v = num(toks[k]);
    if (v == null) continue; // `..`/`…` — member didn't print this month
    if (v < MED_FIG_BAND[0] || v > MED_FIG_BAND[1]) return null; // misaligned grid read
    if (iso === "OECD") oecd = v;
    else figures[iso] = v;
  }
  const n = Object.keys(figures).length;
  if (n < MED_MIN) return null;
  const median = medianOf(Object.values(figures));
  // The OECD-total cross-check only binds where the release printed it —
  // the US-shutdown era releases carried `..` for the aggregate; a null
  // aggregate never vetoes the median (the member grid + band + date
  // triplet + MED_MIN floor still stand).
  if (oecd != null && Math.abs(median - oecd) > MED_AGG_DRIFT) return null; // column shift
  return { ref, figures, median, oecd };
}

// ---------------------------------------------------- median store + splice
function readMedianStore() {
  const base = { _about: "OECD member-country headline CPI y/y per reference month, parsed by .build/macro.mjs from Table 1 of each monthly 'Consumer Prices, OECD' release (the member panel the OECD's SDMX member archive stalls behind). Figures are the release print, frozen — a filed reference month is never re-read. Built and extended by .build/macro.mjs — never hand-edit.", releases: {} };
  if (!existsSync(MED_STORE)) return base;
  const s = JSON.parse(readFileSync(MED_STORE, "utf8"));
  if (!s || typeof s !== "object" || !s.releases || typeof s.releases !== "object") throw guard(`${MED_STORE}: drifted shape`);
  for (const [ref, e] of Object.entries(s.releases)) {
    if (!/^\d{4}-\d{2}$/.test(ref) || !e || typeof e.median !== "number" || !e.figures || typeof e.figures !== "object") throw guard(`${MED_STORE} ${ref}: drifted entry`);
  }
  return s;
}

/* The median lane as spliced from its two eras: DF_PRICES_ALL rows (≤ Dec
   2025) plus the store's release-era medians (Jan 2026 →). Shared
   reference months (Nov/Dec 2025) are median-vs-lane cross-checks, and
   each store entry's median is recomputed from its own figures — the
   store's own printed median is never trusted blindly. Returns {rows,
   handoff, corrupt} — the caller guards handoff drift and any entry whose
   committed median doesn't recompute. */
function spliceMedianLane(sdmxRows, store) {
  const rows = sdmxRows.filter((x) => x.date <= "2025-12-31");
  const byRef = new Map(rows.map((x) => [x.date.slice(0, 7), x.v]));
  let handoff = null;
  const corrupt = [];
  for (const [ref, e] of Object.entries(store.releases).sort(([a], [b]) => a.localeCompare(b))) {
    const med = medianOf(Object.values(e.figures));
    if (Math.abs(med - e.median) > 0.05) { corrupt.push(ref); continue; }
    if (ref <= "2025-12") {
      if (byRef.has(ref)) {
        const d = Math.abs(med - byRef.get(ref));
        handoff = Math.max(handoff ?? 0, d);
      }
      continue; // DF_PRICES_ALL owns the overlap era
    }
    rows.push({ date: periodEnd(ref), v: med });
  }
  for (let i = 1; i < rows.length; i++) {
    if (rows[i].date <= rows[i - 1].date) throw guard(`oecdCpiMed: dates not ascending at splice (${rows[i].date}) — store overlaps the DF_PRICES_ALL era?`);
  }
  return { rows, handoff, corrupt };
}

/* Live mode: probe the OECD DAM for releases beyond the store's newest
   reference month (release of month R covers reference month R−2 — the
   URL is derived, never fetched from the walled insights HTML index),
   parse any new ones, and file them into the committed store. Pending
   months stay pending: a 404/not-yet-published release is not an error,
   and a release that fails parseReleaseTable1 just notes and waits. */
function monthAdd(mkey, delta) {
  let [y, m] = mkey.split("-").map(Number);
  m += delta;
  y += Math.floor((m - 1) / 12);
  m = ((m - 1) % 12) + 1;
  return `${y}-${String(m).padStart(2, "0")}`;
}
function httpGetBin(url, redirects = 5) {
  return new Promise((resolve, reject) => {
    const req = httpsGet(url, {
      headers: { "user-agent": TRACKER_UA },
      timeout: FETCH_TIMEOUT_MS,
    }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
        res.resume();
        if (redirects <= 0) return reject(new Error(`redirect chain: ${url.slice(0, 110)}…`));
        return resolve(httpGetBin(new URL(res.headers.location, url).href, redirects - 1));
      }
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => resolve({ status: res.statusCode, body: Buffer.concat(chunks) }));
    });
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", reject);
  });
}
function pdfText(buf) {
  const p = `${tmpdir()}/macro-oecd-rel-${process.pid}.pdf`;
  writeFileSync(p, buf);
  try {
    return execFileSync("pdftotext", ["-layout", p, "-"], { encoding: "utf8", maxBuffer: 8 << 20 });
  } finally {
    try { unlinkSync(p); } catch { /* temp cleanup best-effort */ }
  }
}
async function refreshMedianStore(store, { medParsed }) {
  if (FIXTURE_DIR || CHECK) return store;
  const refs = Object.keys(store.releases).sort();
  const newestRef = refs.length ? refs.at(-1) : "2025-10"; // releases from Dec 2025
  // candidate release months: ref+2 for every ref after newestRef, up to
  // and including this calendar month's release (lookahead of one month
  // over the newest possible reference month costs one 404).
  const now = new Date();
  let rel = monthAdd(newestRef, 2);
  let probed = 0;
  const cur = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  while (rel <= cur) {
    const [ry, rm] = rel.split("-").map(Number);
    probed++;
    let parsed = null;
    try {
      const { status, body } = await httpGetBin(MED_DAM(ry, rm));
      if (status >= 200 && status < 300 && body.subarray(0, 5).equals(Buffer.from("%PDF-"))) {
        try {
          parsed = parseReleaseTable1(pdfText(body));
        } catch {
          // pdftotext not on PATH this run — the parser keeps the rest of
          // the extractor alive; the release stays pending for a host
          // that has poppler.
        }
      }
    } catch (e) {
      console.log(`oecd-median: probe ${rel} failed (${e.message}); pending`);
    }
    if (parsed && !store.releases[parsed.ref]) {
      store.releases[parsed.ref] = { release: rel, url: MED_DAM(ry, rm), oecd: parsed.oecd, median: parsed.median, figures: parsed.figures };
      medParsed.push(parsed.ref);
      console.log(`oecd-median: filed ${parsed.ref} (${Object.keys(parsed.figures).length} members, median ${parsed.median}, OECD ${parsed.oecd}) from the ${rel} release`);
    }
    rel = monthAdd(rel, 1);
    if (probed > 15) break; // bounded: steady state is 1–2 candidates a run
  }
  return store;
}

// Row from an ABS CSV with the exact key-parts filter attached to the URL we
// fetched. The endpoint already filters, but a flow/DSD change could widen a
// response — the assertion keeps a surprise from landing silently.
function absFiltered(rows, want) {
  return rows.filter((r) => Object.entries(want).every(([k, v]) => String(r[k]) === String(v)));
}

function laneGuards(name, rows) {
  if (!rows.length) throw guard(`${name}: EMPTY lane`);
  if (rows.length < MIN_ROWS[name]) throw guard(`${name}: only ${rows.length} rows (< ${MIN_ROWS[name]}) — upstream span changed?`);
  const [lo, hi] = BAND[name];
  const off = rows.find((x) => x.v < lo || x.v > hi);
  if (off) throw guard(`${name} ${off.date}: ${off.v} outside band [${lo}, ${hi}]`);
  for (let i = 1; i < rows.length; i++) {
    if (rows[i].date <= rows[i - 1].date) throw guard(`${name}: dates not ascending at ${rows[i].date}`);
  }
}
function guard(msg) {
  console.error("GUARD TRIP: " + msg);
  process.exit(2);
}

// ------------------------------------------------------------------- main
const MACRO_KEYS = ["cpi", "cpiMonthly", "ausGap", "gdppc", "rnndi", "realGdpFy", "nominalGdpFy", "unemp", "youthUnemp", "underemp", "empPop", "rent", "rentLevel", "oecdHhdi", "oecdEmpMed", "oecdRentMed", "oecdWage10Med", "oecdRent10Med", "oecdRentWageMed", "oecdRentGapMed", "ausCci", "oecdCci", "ausBci", "oecdBci", "employmentGrowth", "cashRate", "cashRateSmooth", "tsyCpi", "oecdCpi", "oecdCpiMed", "oecdCpiGap", "oecdGdppc", "gdppcLevel", "rnndiLevel", "hhdi", "hhdiLevel", "giniHilda", "giniSih", "prod", "prodLevel", "aweReal", "aweRealLevel", "wpiReal", "wpiRealLevel", "wpiNominal", "wpiNominalLevel", "prodEaLevel", "prodUsLevel", "prodJpLevel", "prodKrLevel", "prodMarketLevel", "prodNonMarketLevel", "oecdGdpMed", "oecdUnempMed", "oecdProdMed", "oecdProd10Med", "oecdWageMed", "oecdGiniMed"];
function macroLaneState(doc, now = Date.now()) {
  const daysAgo = (d) => (now - Date.parse(d + "T00:00:00Z")) / 864e5;
  const rows = Object.fromEntries(MACRO_KEYS.map((k) => [k, doc[k].rows.length]));
  const newest = Object.fromEntries(MACRO_KEYS.map((k) => [k, doc[k].rows.at(-1)?.date ?? null]));
  const stale = MACRO_KEYS.filter((k) => {
    const lane = doc[k].rows;
    return lane.length && daysAgo(doc[k].asOf || lane.at(-1).date) > STALE_DAYS[k];
  });
  return { rows, newest, stale };
}
function macroOutageStatus(doc, now = Date.now()) {
  return {
    changed: false,
    added: Object.fromEntries(MACRO_KEYS.map((k) => [k, []])),
    ...macroLaneState(doc, now),
    blocked: ["abs"],
  };
}

export { xlsxSeriesRows, ABS_BOOKS, readAbsBook, OECD_EXTRA, SOURCES, readSource, yoyByMember, extraLanes, rentWageMedians, hhIncomeLevels, absPageChart, GINI, parseSdmxCsv, periodEnd, periodOrd, yoyFromLevels, printedRows, quarterMeans, financialYearGrowthRows, rbaCashSource, smoothRateRows, CASH_SMOOTH_DAYS, medianOf, medianCpiLane, medianLane, medianTenYearLane, medianGdpPcLane, medianYoyLane, realAweLevels, spliceAweLevels, realWpiLevels, eurostatRows, blsRows, sectorProductivity, MARKET_IND, NON_MARKET_IND, ausGapLane, AUS_TARGET_MID, AUS_TARGET_FROM, parseReleaseTable1, spliceMedianLane, readMedianStore, monthAdd, absFiltered, OECD_MEMBERS, MEMBER_NAMES, MED_MIN, CB_TARGETS, targetOf, medianGapFor, devGapLane, spliceGapLane, DEV_MIN, MED_HANDOFF, MED_AGG_DRIFT, HANDOFF_DRIFT, MIN_ROWS, BAND, STALE_DAYS, macroOutageStatus };

if (!process.env.MACRO_LIB) {
  // Serial, with a breath between hosts: the OECD's NSI gates parallel
  // callers with 429s (firing five data pulls at once tripped it on
  // 2026-10-31), and six small CSVs don't earn fetch fan-out.
  const texts = {};
  for (const [k, spec] of Object.entries(SOURCES)) {
    try { texts[k] = await readSource(spec); }
    catch (e) {
      // A blocked feed is not a new reading. Keep the verified file; its
      // ordinary stale alarms still fire if the outage lasts too long.
      if (FIXTURE_DIR || e.httpStatus !== 503 || !spec.url.startsWith(`${ABS_BF}/`) || !existsSync(OUT)) throw e;
      console.log(`warning ABS API: ${e.message}; the filed macro rows are kept`);
      console.log("MACRO_STATUS " + JSON.stringify(macroOutageStatus(JSON.parse(readFileSync(OUT, "utf8")))));
      process.exit(0);
    }
    await sleep(400);
  }
  /* the workbook rides the ABS website, not the data API: a failed read
     leaves the household lanes on their last filed rows (logged as
     pending, which the daily wrapper surfaces; the stale mark catches a
     failure that lasts) rather than holding back every other lane */
  let hhGdiRows = null, hhPending = null;
  try { hhGdiRows = await readAbsBook(HH_GDI); }
  catch (e) {
    if (FIXTURE_DIR) throw e;
    hhPending = e.message;
    console.log(`pending hhdi: household income workbook unread (${e.message}); keeping the filed rows`);
  }
  const books = {}, booksPending = {};
  for (const [k, spec] of Object.entries(ABS_BOOKS)) {
    try { books[k] = await readAbsBook(spec); }
    catch (e) {
      if (FIXTURE_DIR) throw e;
      booksPending[k] = e.message;
      console.log(`pending ${k}: workbook unread (${e.message}); keeping the filed rows`);
    }
  }
  const extra = {}, extraPending = {};
  for (const [k, spec] of Object.entries(OECD_EXTRA)) {
    try { extra[k] = parseSdmxCsv(await readSource(spec)); }
    catch (e) {
      if (FIXTURE_DIR) throw e;
      extraPending[k] = e.message;
      console.log(`pending oecd ${k}: feed unread (${e.message}); keeping the filed rows`);
    }
    if (!FIXTURE_DIR) await sleep(400);
  }
  /* the Gini pages ride the ABS website too, with the same fallback:
     an unread page keeps that survey's filed rows (giniPending) */
  const giniRows = {}, giniPending = {};
  for (const [k, spec] of Object.entries(GINI)) {
    try { giniRows[k] = await readGini(spec); }
    catch (e) {
      if (FIXTURE_DIR) throw e;
      giniPending[k] = e.message;
      console.log(`pending gini ${k}: page unread (${e.message}); keeping the filed rows`);
    }
  }
  const filedDoc = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : {};
  const filedRows = (k) => (filedDoc[k] || {}).rows || [];
  const to1 = (rows) => printedRows(rows).map((x) => ({ date: x.date, v: Math.round(x.v * 10) / 10 }));
  const underemp = books.underemp ? to1(books.underemp) : filedRows("underemp");
  const empPop = books.empPop ? to1(books.empPop) : filedRows("empPop");
  const rentLevel = books.rents ? printedRows(books.rents) : filedRows("rentLevel");
  const rent = books.rents ? yoyFromLevels(books.rents, 4) : filedRows("rent");
  const { oecdHhdi, oecdEmpMed, oecdRentMed, oecdRent10Med, oecdRentWageMed, oecdRentGapMed, ausCci, oecdCci, ausBci, oecdBci } = extraLanes(extra, filedRows);
  const giniHilda = giniRows.hilda || ((filedDoc.giniHilda || {}).rows || []);
  const giniSih = giniRows.sih || ((filedDoc.giniSih || {}).rows || []);
  const absCpiIdx = texts.cpiIndex, absCpiYoy = texts.cpiYoy, absGdp = texts.gdppcLvl, absRnndi = texts.rnndipcLvl, absUnemp = texts.unemp;
  const oecdCpiRows = texts.oecdCpi;

  // cpi — quarterly, derived from the ABS's own quarterly index numbers.
  const cpiLevels = absFiltered(parseSdmxCsv(absCpiIdx), { MEASURE: 1, INDEX: 10001, TSEST: 10, REGION: 50 });
  if (cpiLevels.length < 250) throw guard(`cpi index levels: ${cpiLevels.length} rows — key/basis changed upstream?`);
  const cpi = yoyFromLevels(cpiLevels, 4);

  // cpiMonthly — the ABS's printed monthly y/y measure (complete monthly CPI era).
  const cpiPrinted = absFiltered(parseSdmxCsv(absCpiYoy), { MEASURE: 3, INDEX: 10001, TSEST: 10, REGION: 50 });
  const cpiMonthly = printedRows(cpiPrinted);

  // ausGap — Australia's own deviation lane: headline CPI minus the RBA
  // band's 2.5 midpoint, same quarter/month seam as the CPI lane.
  const ausGap = ausGapLane(cpi, cpiMonthly);

  // gdppc — quarterly, derived from SA chain-volume GDP-per-capita levels.
  const gdpLevels = absFiltered(parseSdmxCsv(absGdp), { MEASURE: "M1", DATA_ITEM: "GPM_PCA", TSEST: 20, REGION: "AUS" });
  if (gdpLevels.length < 200) throw guard(`gdppc levels: ${gdpLevels.length} rows — key/basis changed upstream?`);
  const gdppc = yoyFromLevels(gdpLevels, 4);

  // rnndi — quarterly, derived from SA chain-volume RNNDI-per-capita levels.
  const rnndiLevels = absFiltered(parseSdmxCsv(absRnndi), { MEASURE: "M1", DATA_ITEM: "NNDI_PCA", TSEST: 20, REGION: "AUS" });
  if (rnndiLevels.length < 200) throw guard(`rnndi levels: ${rnndiLevels.length} rows — key/basis changed upstream?`);
  const rnndi = yoyFromLevels(rnndiLevels, 4);

  // gdppcLevel / rnndiLevel — the same two series as their printed
  // levels: chain-volume dollars per person per quarter, seasonally
  // adjusted, whole dollars as the ABS prints them. The page's growth
  // chart can show these in place of the annual change.
  const gdppcLevel = printedRows(gdpLevels).map((x) => ({ date: x.date, v: Math.round(x.v) }));
  const rnndiLevel = printedRows(rnndiLevels).map((x) => ({ date: x.date, v: Math.round(x.v) }));

  // hhdi / hhdiLevel — real household disposable income per person: the
  // household income account's gross disposable income over the
  // consumption deflator and the ABS's population (hhIncomeLevels), as
  // whole dollars a quarter and as its annual change.
  const hfceRows = absFiltered(parseSdmxCsv(texts.hfce), { DATA_ITEM: "FCE", SECTOR: "PHS", TSEST: 20, REGION: "AUS" });
  const gdpTotRows = absFiltered(parseSdmxCsv(texts.gdpLvl), { MEASURE: "M1", DATA_ITEM: "GPM", TSEST: 20, REGION: "AUS" });
  const realGdpFy = financialYearGrowthRows(printedRows(gdpTotRows));
  const nominalGdpLevels = absFiltered(parseSdmxCsv(texts.gdpNominalLvl), { MEASURE: "M3", DATA_ITEM: "GPM", TSEST: 20, REGION: "AUS" });
  const nominalGdpFy = financialYearGrowthRows(printedRows(nominalGdpLevels));
  let hhdi, hhdiLevel;
  if (hhGdiRows) {
    const hhLevels = hhIncomeLevels(hhGdiRows, hfceRows, gdpTotRows, gdpLevels);
    if (hhLevels.length < 200) throw guard(`hhdi levels: ${hhLevels.length} rows — a household income input changed basis or span upstream?`);
    hhdi = yoyFromLevels(hhLevels, 4);
    hhdiLevel = printedRows(hhLevels).map((x) => ({ date: x.date, v: Math.round(x.v) }));
  } else {
    const filed = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : {};
    hhdi = (filed.hhdi || {}).rows || [];
    hhdiLevel = (filed.hhdiLevel || {}).rows || [];
  }

  // unemp — the ABS's printed monthly unemployment rate, seasonally
  // adjusted. The API's OBS_VALUE carries full precision; the ABS prints
  // the rate at 1dp (its download's DECIMALS=1), so the lane rounds to
  // what the publication prints.
  const unempRows = absFiltered(parseSdmxCsv(absUnemp), { MEASURE: "M13", SEX: 3, AGE: 1599, TSEST: 20, REGION: "AUS" });
  const unemp = printedRows(unempRows).map((x) => ({ date: x.date, v: Math.round(x.v * 10) / 10 }));
  // The detailed age flow is where the 15–24 seasonally adjusted rate
  // lives; the all-age headline flow carries no youth series.
  const youthRows = absFiltered(parseSdmxCsv(texts.youthUnemp), { MEASURE: "M13", SEX: 3, AGE: 1524, TSEST: 20, REGION: "AUS" });
  const youthUnemp = printedRows(youthRows).map((x) => ({ date: x.date, v: Math.round(x.v * 10) / 10 }));
  const employmentLevels = absFiltered(parseSdmxCsv(texts.employment), { MEASURE: "M3", SEX: 3, AGE: 1599, TSEST: 20, REGION: "AUS" });
  const employmentGrowth = yoyFromLevels(quarterMeans(printedRows(employmentLevels)).map((r) => ({ TIME_PERIOD: r.date.slice(0, 4) + "-Q" + Math.ceil(Number(r.date.slice(5, 7)) / 3), OBS_VALUE: r.v })), 4);
  const cashSource = await readRbaCash();
  const cashRate = cashSource.rows;
  const cashRateSmooth = smoothRateRows(cashRate);
  const tsyDoc = JSON.parse(readFileSync(new URL("./macro-src/forecasts.json", import.meta.url), "utf8")).treasury;
  if (!tsyDoc || !/^\d{4}-\d{2}-\d{2}$/.test(tsyDoc.asOf || "") || !Array.isArray(tsyDoc.cpi) || !tsyDoc.cpi.length)
    throw guard("Treasury forecast: missing publication date or CPI rows");
  const tsyCpi = tsyDoc.cpi.map((r) => ({ date: r.date, v: +r.v })).filter((r) => r.date > cpiMonthly.at(-1).date);

  // OECD lanes off the one all-areas pull: the aggregate total is a
  // printed measure (no arithmetic); the member median and the median
  // target deviation are computed here and spliced with the release-PDF
  // era from the committed store.
  const oecdAreas = parseSdmxCsv(oecdCpiRows);
  const oecdCpi = printedRows(oecdAreas.filter((r) => r.REF_AREA === "OECD"));
  const oecdPcLevels = parseSdmxCsv(texts.oecdGdppc).filter((r) => r.REF_AREA === "OECD" && r.MEASURE === "B1GQ_R_POP");
  if (oecdPcLevels.length < 64) throw guard(`oecdGdppc index: ${oecdPcLevels.length} rows — key/basis changed upstream?`);
  const oecdGdppc = yoyFromLevels(oecdPcLevels, 4);

  // prod — quarterly, derived from the ABS's SA GDP-per-hour-worked
  // index (M5, the index-number measure of labour productivity); the
  // printed index itself also files so the panel's Actual switch can show
  // the decade that went nowhere as a level, not a wiggle.
  const prodLevels = absFiltered(parseSdmxCsv(texts.absProd), { MEASURE: "M5", DATA_ITEM: "GPM_PHW", TSEST: 20, REGION: "AUS" });
  if (prodLevels.length < 150) throw guard(`prod levels: ${prodLevels.length} rows — key/basis changed upstream?`);
  const prod = yoyFromLevels(prodLevels, 4);
  const prodLevel = printedRows(prodLevels);

  // aweReal — the archived quarterly era (August 1994–May 2012) plus
  // the current semi-annual era, both seasonally adjusted and deflated
  // by their reference quarter's CPI before the annual derivation.
  const aweNom = absFiltered(parseSdmxCsv(texts.absAwe), { MEASURE: 3, ESTIMATE_TYPE: 1, SEX: 3, SECTOR: 7, INDUSTRY: "TOT", TSEST: 20, REGION: "AUS" });
  const aweArchive = readAweArchive();
  if (!FIXTURE_DIR && (aweArchive.length !== 72 || aweArchive[0].TIME_PERIOD !== "1994-Q3" || aweArchive.at(-1).TIME_PERIOD !== "2012-Q2")) {
    throw guard(`awe archive: expected 72 rows, 1994-Q3→2012-Q2; got ${aweArchive.length}, ${aweArchive[0]?.TIME_PERIOD}→${aweArchive.at(-1)?.TIME_PERIOD}`);
  }
  const aweRealLvls = spliceAweLevels(aweArchive, aweNom, cpiLevels);
  if (aweRealLvls.length < 18) throw guard(`awe real levels: ${aweRealLvls.length} rows — the AWE key/basis changed upstream?`);
  const aweReal = yoyFromLevels(aweRealLvls, 12);
  const aweRealLevel = printedRows(aweRealLvls).map((r) => ({ ...r, v: Math.round(r.v * 10) / 10 }));

  // wpiReal — the Wage Price Index (hourly rates of pay, the measure
  // economists and the press mean by "real wages") deflated by the same
  // quarterly CPI index, quarterly from September 1997; wpiRealLevel is
  // that real index with June quarter 2012 = 100.
  const wpiRows = absFiltered(parseSdmxCsv(texts.absWpi), { MEASURE: 1, INDEX: "THRPEB", SECTOR: 7, INDUSTRY: "TOT", TSEST: 10, REGION: "AUS" });
  const wpiNominal = yoyFromLevels(wpiRows, 4);
  const wpiNominalLevel = printedRows(wpiRows);
  const wpiRealLvls = realWpiLevels(wpiRows, cpiLevels);
  if (wpiRealLvls.length < 100) throw guard(`wpi real levels: ${wpiRealLvls.length} rows — the WPI key/basis changed upstream, or the ${WPI_BASE_Q} base quarter is missing?`);
  const wpiReal = yoyFromLevels(wpiRealLvls, 4);
  const wpiRealLevel = printedRows(wpiRealLvls).map((r) => ({ ...r, v: Math.round(r.v * 10) / 10 }));

  // productivity abroad: each feed's own index, 2dp. A feed that can't be read keeps its last
  // filed rows (logged as pending, the stale mark catching one that lasts); the OECD pair rides
  // the serial SOURCES loop and fails the run like every other OECD lane.
  const prodAbroadPending = {};
  const prodIdx = (rows) => printedRows(rows).map((r) => ({ ...r, v: Math.round(r.v * 100) / 100 }));
  const keepFiled = async (key, load) => {
    try { return prodIdx(await load()); }
    catch (e) {
      if (FIXTURE_DIR || !(((filedDoc[key] || {}).rows || []).length)) throw e;
      prodAbroadPending[key] = e.message;
      console.log(`pending ${key}: feed unread (${e.message}); keeping the filed rows`);
      return filedDoc[key].rows;
    }
  };
  const prodEaLevel = await keepFiled("prodEaLevel", async () => eurostatRows(await readEurostatProd()));
  const prodUsLevel = await keepFiled("prodUsLevel", async () => blsRows(await readBlsProd()));
  const oecdIdxRows = parseSdmxCsv(texts.oecdProdIdx);
  const prodJpLevel = prodIdx(absFiltered(oecdIdxRows, { REF_AREA: "JPN" }));
  const prodKrLevel = prodIdx(absFiltered(oecdIdxRows, { REF_AREA: "KOR" }));

  // Australia's market and non-market output per hour, dollars an hour at 2dp
  const gvaInd = absFiltered(parseSdmxCsv(texts.absGvaInd), { MEASURE: "VCH", DATA_ITEM: "GPM", SECTOR: "SSS", TSEST: 20, REGION: "AUS" });
  const hoursInd = absFiltered(parseSdmxCsv(texts.absHoursInd), { MEASURE: "M28", ASGS_2016: "AUS", TSEST: 20 });
  const prodMarketLevel = prodIdx(sectorProductivity(gvaInd, hoursInd, MARKET_IND));
  const prodNonMarketLevel = prodIdx(sectorProductivity(gvaInd, hoursInd, NON_MARKET_IND));

  // the OECD member medians: per-capita GDP growth (GDP growth ÷ annual
  // population growth), harmonised unemployment, output per worker,
  // real-wage growth, and the Gini coefficient.
  const oecdGdpMed = medianGdpPcLane(parseSdmxCsv(texts.oecdGdpGrowth), parseSdmxCsv(texts.oecdPop));
  const oecdUnempMed = medianLane(parseSdmxCsv(texts.oecdUnemp));
  const oecdProdMed = medianLane(parseSdmxCsv(texts.oecdProd));
  const oecdProd10Med = medianTenYearLane(parseSdmxCsv(texts.oecdProd));
  const oecdWageMed = medianYoyLane(parseSdmxCsv(texts.oecdWage));
  const oecdWage10Med = medianTenYearLane(yoyByMember(parseSdmxCsv(texts.oecdWage)));
  const oecdGiniMed = medianLane(parseSdmxCsv(texts.oecdGini), 3);
  const medParsed = [];
  const medStore = await refreshMedianStore(readMedianStore(), { medParsed });
  const medSplice = spliceMedianLane(medianCpiLane(oecdAreas), medStore);
  const oecdCpiMed = medSplice.rows;
  if (medSplice.corrupt.length) throw guard(`oecdCpiMed store: committed median ≠ its own figures at ${medSplice.corrupt.join(", ")} — hand-edit? rebuild the store`);
  if (medSplice.handoff != null && medSplice.handoff > MED_HANDOFF) throw guard(`oecdCpiMed release/archive handoff drift ${medSplice.handoff.toFixed(1)}pt > ${MED_HANDOFF} — the release table reads a different panel?`);
  const gapSplice = spliceGapLane(devGapLane(oecdAreas), medStore);
  const oecdCpiGap = gapSplice.rows;
  if (gapSplice.handoff != null && gapSplice.handoff > MED_HANDOFF) throw guard(`oecdCpiGap release/archive handoff drift ${gapSplice.handoff.toFixed(1)}pt > ${MED_HANDOFF} — the release table reads a different panel?`);
  const medStoreNext = JSON.stringify(medStore, null, 1) + "\n";
  const medStoreChanged = !existsSync(MED_STORE) || readFileSync(MED_STORE, "utf8") !== medStoreNext;
  if (medStoreChanged && !CHECK) {
    mkdirSync(".build/macro-src", { recursive: true });
    writeAtomic(MED_STORE, medStoreNext);
  }

  for (const [k, rows] of Object.entries({ cpi, cpiMonthly, ausGap, gdppc, rnndi, realGdpFy, nominalGdpFy, unemp, youthUnemp, underemp, empPop, rent, rentLevel, oecdHhdi, oecdEmpMed, oecdRentMed, oecdWage10Med, oecdRent10Med, oecdRentWageMed, oecdRentGapMed, ausCci, oecdCci, ausBci, oecdBci, employmentGrowth, cashRate, cashRateSmooth, tsyCpi, oecdCpi, oecdCpiMed, oecdCpiGap, oecdGdppc, gdppcLevel, rnndiLevel, hhdi, hhdiLevel, giniHilda, giniSih, prod, prodLevel, aweReal, aweRealLevel, wpiReal, wpiRealLevel, wpiNominal, wpiNominalLevel, prodEaLevel, prodUsLevel, prodJpLevel, prodKrLevel, prodMarketLevel, prodNonMarketLevel, oecdGdpMed, oecdUnempMed, oecdProdMed, oecdProd10Med, oecdWageMed, oecdGiniMed })) laneGuards(k, rows);

  // Handoff cross-check: where the printed monthly series covers a quarter
  // end (Mar/Jun/Sep/Dec rows), it must sit near the quarterly derived row.
  let drift = null;
  {
    const qByDate = new Map(cpi.map((x) => [x.date, x.v]));
    const diffs = cpiMonthly.filter((m) => qByDate.has(m.date)).map((m) => Math.abs(m.v - qByDate.get(m.date)));
    if (diffs.length) {
      drift = Math.max(...diffs);
      if (drift > HANDOFF_DRIFT) throw guard(`cpi quarterly/monthly handoff drift ${drift.toFixed(1)}pt > ${HANDOFF_DRIFT} — ABS basis restated?`);
    }
  }

  const prev = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : null;
  const doc = {
    _about: "Official price and output series behind the Economic sentiment panel's 'Inflation & growth' view. cpi: all-groups CPI Australia, annual change, quarterly — derived here from the ABS's published quarterly index numbers (1949→; v = idx_t/idx_{t−4}−1, rounded to 1dp). cpiMonthly: the ABS's printed monthly all-items y/y measure, complete monthly CPI era (1dp as printed). ausGap: Australia's own deviation from the inflation target — the headline figure minus the RBA's 2–3% band at its midpoint (2.5), computed here from the same rows, from the band's adoption quarter (Q3 1996, the August 1996 Statement on the Conduct of Monetary Policy) and riding the monthly series from the complete-monthly CPI era. gdppc: real GDP per capita Australia, annual change, quarterly — derived from the ABS's SA chain-volume per-capita levels (v = lvl_t/lvl_{t−4}−1, rounded to 1dp). rnndi: real net national disposable income per capita Australia, annual change, quarterly — derived from the ABS's SA chain-volume per-capita levels (NNDI_PCA), the same derivation. unemp: unemployment rate Australia, monthly, seasonally adjusted, persons aged 15+ — the ABS's printed labour-force measure (LF dataflow measure M13), rounded to the publication's 1dp; youthUnemp is the same printed, rounded 15–24 measure from the ABS,LF_AGES dataflow (age 1524, seasonally adjusted); both are levels, not annual changes. underemp and empPop: the ABS's printed underemployment rate (proportion of the labour force) and employment to population ratio (15 and over), monthly, seasonally adjusted, 1dp, from the Labour Force workbooks. rentLevel / rent: the quarterly CPI rents index as printed (6401.0 Table 18, eight capital cities) and its annual change, derived here. oecdHhdi, oecdEmpMed, oecdRentMed, oecdWage10Med, oecdRent10Med, oecdRentWageMed, oecdRentGapMed, ausCci, oecdCci, ausBci and oecdBci: the OECD comparisons on the economy page's tiles and ten-year charts, each labelled on its own lane. cashRate is the RBA F1.1 monthly Cash Rate Target (FIRMMCRT, per-cent), retained unsmoothed for the latest-read display alongside the cashRateSmooth plot series (a symmetric exponential kernel with a 60-day half-life, edge weights renormalised; 2dp), read directly from the RBA's F1.1 workbook with its publication date recorded on the lane's basis. tsyCpi is Treasury's then-current MYEFO CPI forecast at the published June-quarter end, year-ended financial-year basis, with its publication date, name, source and URL carried on the lane; the renderer draws a visual connector from the last measured print only — the connector is no additional observation. Levels elsewhere are labelled explicitly. oecdCpi: OECD total all-items CPI y/y, OECD's printed monthly measure (values carry the OECD's own decimals; the page rounds to 1dp). oecdCpiMed: the median of the OECD member countries' all-items CPI y/y prints, computed here (rounded to 1dp; not an OECD-published aggregate — a month files only when ≥25 members report; ≤ Dec 2025 from the OECD's DF_PRICES_ALL member series, Jan 2026→ from the member panel of the OECD's monthly 'Consumer Prices, OECD' release PDF, committed per reference month in .build/macro-src/oecd-member-inflation.json). oecdCpiGap: the MEDIAN DEVIATION FROM INFLATION TARGET across the OECD, computed here — per month, the median of (member CPI print minus that member's own central-bank target midpoint), over members carrying both that month (the hand-entered CB_TARGETS table in .build/macro.mjs records each bank's target history; band targets at midpoint, a member absent before its first formal target; from 1999-01; rounded to 1dp; the same era splice as oecdCpiMed). oecdGdppc: OECD total real GDP per capita, annual change, quarterly 2008→ — derived from the OECD's printed per-capita index (household dashboard DF_HHDASH_INDIC, B1GQ_R_POP, 2007-Q1 = 100; the same y/y derivation, rounded to 1dp). gdppcLevel / rnndiLevel: the ABS's printed SA chain-volume per-capita levels behind gdppc and rnndi, dollars per person per quarter (whole dollars as printed). hhdi / hhdiLevel: real household disposable income per capita Australia — computed here, as the ABS prints no real per-capita household series: household gross disposable income (5206.0 Table 20, series A2302939L, current prices, SA) divided by the household consumption deflator (HFCE current prices over chain volume, SA) and by the ABS's population (GDP chain volume over GDP per capita chain volume); hhdiLevel in whole dollars per person per quarter at the deflator's 2023–24 reference prices, hhdi its annual change (same derivation as gdppc). Cross-checked 2026-11-16 against the OECD's own print of the same measure for Australia (household dashboard, B6GS1M_R_POP, 2008→): annual changes agree to 0.02pt on average, 0.2pt at most. giniHilda / giniSih: the Gini coefficient of equivalised disposable household income (0 = every household the same income, 1 = one household holds it all), as the ABS prints it, read off the charts on its own pages — giniHilda the HILDA survey's annual series (2003–04 →, the Melbourne Institute's custom analysis for the ABS's Measuring What Matters indicator), giniSih the ABS Survey of Income and Housing's (1994–95 → 2019–20, roughly every second year; the 2007–08 cycle changed the income standards); two surveys, never spliced (the ABS's runs about 0.02 above HILDA's); dated at each financial year's end, 3dp as printed. prod: real GDP per hour worked Australia, annual change, quarterly — derived from the ABS's SA chain-volume labour-productivity index (GPM_PHW, the same y/y derivation, 1dp). aweReal: real full-time adult ordinary-time weekly earnings Australia, annual change — the ABS's nominal seasonally adjusted AWE deflated by each print's reference-quarter CPI, quarterly February/May/August/November from August 1994 to May 2012 (committed extract of the May 2012 Table 2 workbook, series A2772123T) then half-yearly May/November from the current API; the current print wins May 2012, the eras' one overlap ($1,349.20 vs the archive's $1,351.20). aweReal is each real print over its same-reference-month print a year earlier, 1dp; aweRealLevel is the deflated print itself in real dollars a week, 1dp, opening August 1994. The ABS publishes no real-dollar print of its own. wpiReal / wpiRealLevel: the ABS Wage Price Index (total hourly rates of pay excluding bonuses, original, all sectors, quarterly from September 1997) deflated by the CPI index of each quarter — the measure the press and the RBA mean by real wages; wpiReal its annual change (1dp), wpiRealLevel the real index with the June quarter 2012 = 100 (1dp). It prices the same jobs over time, so unlike aweReal it does not move with hours or with who holds full-time work; the two diverge by about 7 points between 2012 and 2026. prodEaLevel / prodUsLevel / prodJpLevel / prodKrLevel: productivity abroad, each feed\u2019s own quarterly index at 2dp — Eurostat\u2019s euro-area real GDP per hour worked (2020 = 100, 1995\u2192), the BLS\u2019s nonfarm-business output per hour (2017 = 100, 1947\u2192; the business sector, not whole-economy GDP) and the OECD\u2019s GDP per person employed for Japan and Korea (2015 = 100; per worker, the OECD files no quarterly per-hour figure); never rebased or blended here. prodMarketLevel / prodNonMarketLevel: Australia\u2019s gross value added per hour worked in real dollars an hour, computed from the ABS\u2019s industry value added (chain volume, seasonally adjusted, $ million) over the Labour Account\u2019s hours actually worked by industry (seasonally adjusted, thousand hours), quarterly from September 1994 — non-market the three industries whose output is largely measured by its inputs (public administration and safety, education and training, health care and social assistance), market every other industry A to N, R and S; chain-volume figures do not add exactly across industries, so read the lines for their movement. oecdGdpMed: OECD member-country MEDIAN GDP per capita growth, quarterly — computed here: per member per quarter, (1 + the OECD's printed GDP y/y, DF_KEI) ÷ (1 + population y/y from the OECD's historical population file, annual — its quarterly population archive stalls years behind, so a year's growth divides out across its four quarters, the national accounts' annual-average-population convention), then the median of every member filing both (≥25 members or the quarter doesn't file; 1dp; not an OECD-published aggregate). oecdUnempMed: MEDIAN harmonised unemployment rate across the members, monthly — median of the OECD's DF_IALFS_UNE_M prints (15+, seasonally adjusted; ≥25 members; 1dp). oecdProdMed: MEDIAN output per person employed growth, quarterly — median of the OECD's DF_PDB_ULC_Q prints (≥25 members; 1dp; per WORKER — the ABS lane above is per HOUR, the different bases printed in the page's copy). oecdProd10Med: the same prints as an average growth a year over ten years — each member's ten annual changes chained and annualised, then the median (≥25 members with all ten; 2dp). oecdWageMed: MEDIAN real-wage growth, annual — per member, the y/y change of the OECD's constant-price 2023-ppp average-wage level (AV_AN_WAGE WG/USD_PPP/Q), then the median ≥25 members — a different measure than the ABS's AWE lane (annual gross wages per employee vs full-time adult ordinary-time earnings, quarterly to May 2012 then half-yearly; the page's copy says so). oecdGiniMed: MEDIAN Gini coefficient of disposable household income, annual — median of members' DF_IDD INC_DISP_GINI (2012 methodology, current definitions, whole population; ≥25 members or the year doesn't file; filed at 3dp like the surveys'). Rows: {date: ISO period end, v: percent, dollars on the two level lanes, or the 0–1 coefficient on the Gini lanes}. Sources in .build/macro.mjs (ABS Cat. 6401.0 CPI, 5204.0/06 National Accounts and 6302.0 AWE via data.api.abs.gov.au, Table 20 of 5206.0 from the release's spreadsheet; OECD DF_PRICES_ALL, DF_HHDASH_INDIC, DF_KEI, DF_POP_HIST, DF_IALFS_UNE_M, DF_PDB_ULC_Q, DSD_EARNINGS@AV_AN_WAGE and DF_IDD via sdmx.oecd.org). Built by .build/macro.mjs — never hand-edit.",
    cpi: { label: "Inflation (headline CPI)", basis: "derived from ABS index numbers", rows: cpi },
    cpiMonthly: { label: "Inflation (monthly CPI)", basis: "ABS printed measure", rows: cpiMonthly },
    ausGap: { label: "Australia over its target", basis: "headline CPI minus the RBA's 2–3% band midpoint (computed)", rows: ausGap },
    gdppc: { label: "GDP per capita (annual change)", basis: "derived from ABS levels (chain volume, seasonally adjusted)", rows: gdppc },
    rnndi: { label: "Real net national disposable income per capita (annual change)", basis: "derived from ABS levels (chain volume, seasonally adjusted)", rows: rnndi },
    realGdpFy: { label: "Real GDP (financial-year average growth)", basis: "Four-quarter mean of ABS chain-volume GDP levels versus the previous financial-year mean (ABS ANA_AGG, M1, GPM)", rows: realGdpFy },
    nominalGdpFy: { label: "Nominal GDP (financial-year average growth)", basis: "Four-quarter mean of ABS current-price GDP levels versus the previous financial-year mean (ABS ANA_AGG, M3, GPM)", rows: nominalGdpFy },
    unemp: { label: "Unemployment rate", basis: "ABS printed measure (seasonally adjusted)", rows: unemp },
    youthUnemp: { label: "Youth unemployment rate (15–24)", basis: "ABS printed measure (seasonally adjusted)", rows: youthUnemp },
    underemp: { label: "Underemployment rate", basis: "ABS printed measure, proportion of the labour force (seasonally adjusted)", rows: underemp },
    empPop: { label: "Employment to population ratio", basis: "ABS printed measure, persons 15 and over (seasonally adjusted)", rows: empPop },
    rent: { label: "Rents (annual change)", basis: "derived from the ABS's quarterly CPI rents index", rows: rent },
    rentLevel: { label: "Rents (index)", basis: "ABS printed quarterly CPI rents index, eight capital cities (original)", rows: rentLevel },
    oecdHhdi: { label: "OECD real household disposable income per capita (annual change)", basis: "derived from the OECD's printed index for the OECD total (household dashboard)", rows: oecdHhdi },
    oecdEmpMed: { label: "OECD median employment to population ratio, 15 and over", basis: "median of the member countries' printed quarterly rates (computed)", rows: oecdEmpMed },
    oecdRentMed: { label: "OECD median rents (annual change)", basis: "median of the member countries with both rents and hourly earnings (computed)", rows: oecdRentMed },
    oecdWage10Med: { label: "OECD median real average wage (average annual change over ten years)", basis: "each member country's ten annual changes chained and annualised, then their median (computed)", rows: oecdWage10Med },
    oecdRent10Med: { label: "OECD median rents (average annual change over ten years)", basis: "each member country's ten annual changes chained and annualised, then their median (computed)", rows: oecdRent10Med },
    oecdRentWageMed: { label: "OECD median hourly earnings (annual change)", basis: "median of the same countries as oecdRentMed, private sector or manufacturing (computed)", rows: oecdRentWageMed },
    oecdRentGapMed: { label: "OECD median rise in rents over wages", basis: "each country's rents rise over its earnings rise, then the median (computed)", rows: oecdRentGapMed },
    ausCci: { label: "OECD consumer confidence indicator, Australia", basis: "OECD printed measure, long-term average = 100", rows: ausCci },
    oecdCci: { label: "OECD consumer confidence indicator, OECD total", basis: "OECD printed measure, long-term average = 100", rows: oecdCci },
    ausBci: { label: "OECD business confidence indicator, Australia", basis: "OECD printed measure, long-term average = 100", rows: ausBci },
    oecdBci: { label: "OECD business confidence indicator, OECD total", basis: "OECD printed measure, long-term average = 100", rows: oecdBci },
    employmentGrowth: { label: "Employment (annual change through to the quarter)", basis: "ABS monthly employed persons, seasonally adjusted, averaged within each complete three-month quarter (LF M3)", rows: employmentGrowth },
    cashRate: { label: "RBA cash-rate target", basis: `RBA F1.1 FIRMMCRT, monthly per-cent (RBA publication date ${cashSource.publishedAt})`, rows: cashRate },
    cashRateSmooth: { label: "RBA cash-rate target, smoothed", basis: `symmetric exponential kernel, ${CASH_SMOOTH_DAYS}-day half-life over the monthly RBA F1.1 FIRMMCRT target`, rows: cashRateSmooth },
    tsyCpi: { label: "Treasury CPI forecast", basis: "through-the-year growth to the June quarter, 2026–27 MYEFO Table 1.1", asOf: tsyDoc.asOf, sourceName: tsyDoc.name, source: tsyDoc.source, url: tsyDoc.url, rows: tsyCpi },
    oecdCpi: { label: "OECD average inflation", basis: "OECD printed measure", rows: oecdCpi },
    oecdCpiMed: { label: "OECD median inflation", basis: "median of the 38 member countries' prints (computed)", rows: oecdCpiMed },
    oecdCpiGap: { label: "Median deviation from inflation target", basis: "median of members' prints minus their own central-bank targets (computed; band targets at midpoint)", rows: oecdCpiGap },
    oecdGdppc: { label: "OECD real GDP per capita (annual change)", basis: "derived from the OECD's printed per-capita index (household dashboard)", rows: oecdGdppc },
    gdppcLevel: { label: "GDP per capita (dollars a quarter)", basis: "ABS printed level (chain volume, seasonally adjusted)", rows: gdppcLevel },
    rnndiLevel: { label: "Real net national disposable income per capita (dollars a quarter)", basis: "ABS printed level (chain volume, seasonally adjusted)", rows: rnndiLevel },
    hhdi: { label: "Real household disposable income per capita (annual change)", basis: "household gross disposable income over the household consumption deflator and the ABS's population (computed from ABS figures, seasonally adjusted)", rows: hhdi },
    hhdiLevel: { label: "Real household disposable income per capita (dollars a quarter, 2023–24 prices)", basis: "household gross disposable income over the household consumption deflator and the ABS's population (computed from ABS figures, seasonally adjusted)", rows: hhdiLevel },
    giniHilda: { label: "Gini coefficient of equivalised disposable household income (HILDA survey)", basis: "as printed by the ABS (Measuring What Matters, HILDA custom analysis), annual, financial years", rows: giniHilda },
    giniSih: { label: "Gini coefficient of equivalised disposable household income (ABS Survey of Income and Housing)", basis: "ABS printed measure, survey years, financial years", rows: giniSih },
    prod: { label: "GDP per hour worked (annual change)", basis: "derived from ABS levels (chain volume, seasonally adjusted)", rows: prod },
    prodLevel: { label: "GDP per hour worked (index)", basis: "ABS printed chain-volume index numbers (seasonally adjusted)", rows: prodLevel },
    aweReal: { label: "Real full-time adult ordinary-time weekly earnings (annual change)", basis: "nominal ABS prints deflated by the CPI index (computed; seasonally adjusted; quarterly to May 2012, then half-yearly May/November)", rows: aweReal },
    aweRealLevel: { label: "Real full-time adult ordinary-time weekly earnings (dollars a week)", basis: "nominal ABS prints deflated by the CPI index (computed; seasonally adjusted; quarterly to May 2012, then half-yearly May/November)", rows: aweRealLevel },
    wpiNominal: { label: "Wage price index (nominal annual change)", basis: "ABS nominal Wage Price Index numbers (original, quarterly)", rows: wpiNominal },
    wpiNominalLevel: { label: "Wage price index (nominal index)", basis: "ABS printed index numbers (total hourly rates excluding bonuses, original)", rows: wpiNominalLevel },
    wpiReal: { label: "Real wage price index, hourly rates of pay (annual change)", basis: "ABS Wage Price Index (total hourly rates excluding bonuses, original) deflated by the quarterly CPI index (computed)", rows: wpiReal },
    prodEaLevel: { label: "Euro area real GDP per hour worked (index, 2020 = 100)", basis: "Eurostat namq_10_lp_ulc, real labour productivity per hour worked, seasonally and calendar adjusted, euro area (21 countries)", rows: prodEaLevel },
    prodUsLevel: { label: "United States output per hour, nonfarm business sector (index, 2017 = 100)", basis: "BLS labor productivity, nonfarm business sector, seasonally adjusted (PRS85006093) — the business sector, not whole-economy GDP", rows: prodUsLevel },
    prodJpLevel: { label: "Japan GDP per person employed (index, 2015 = 100)", basis: "OECD DF_PDB_ULC_Q, seasonally adjusted — per worker, not per hour", rows: prodJpLevel },
    prodKrLevel: { label: "Korea GDP per person employed (index, 2015 = 100)", basis: "OECD DF_PDB_ULC_Q, seasonally adjusted — per worker, not per hour", rows: prodKrLevel },
    prodMarketLevel: { label: "Australia market-industry gross value added per hour worked (real dollars an hour)", basis: "ABS industry value added (chain volume, seasonally adjusted) over Labour Account hours actually worked, industries A to N, R and S (computed)", rows: prodMarketLevel },
    prodNonMarketLevel: { label: "Australia non-market-industry gross value added per hour worked (real dollars an hour)", basis: "ABS industry value added (chain volume, seasonally adjusted) over Labour Account hours actually worked, public administration and safety, education and training, health care and social assistance (computed)", rows: prodNonMarketLevel },
    wpiRealLevel: { label: "Real wage price index, hourly rates of pay (June quarter 2012 = 100)", basis: "ABS Wage Price Index (total hourly rates excluding bonuses, original) deflated by the quarterly CPI index, rebased to the June quarter 2012 (computed)", rows: wpiRealLevel },
    oecdGdpMed: { label: "OECD median GDP per capita (annual change)", basis: "median of the 38 member countries' GDP growth over population growth, per quarter (computed — not an OECD-published aggregate)", rows: oecdGdpMed },
    oecdUnempMed: { label: "OECD median unemployment rate", basis: "median of the member countries' harmonised monthly rates (computed)", rows: oecdUnempMed },
    oecdProdMed: { label: "OECD median GDP per person employed (annual change)", basis: "median of the member countries' printed quarterly growth (computed)", rows: oecdProdMed },
    oecdProd10Med: { label: "OECD median GDP per person employed (average annual change over ten years)", basis: "each member country's ten annual changes chained and annualised, then their median (computed)", rows: oecdProd10Med },
    oecdWageMed: { label: "OECD median real average wage (annual change)", basis: "median of the member countries' real-wage year changes on the OECD's 2023 ppp wage levels (computed)", rows: oecdWageMed },
    oecdGiniMed: { label: "OECD median Gini coefficient (disposable household income)", basis: "median of the member countries' coefficients, 2012 methodology, current definitions (computed — no OECD-wide total exists)", rows: oecdGiniMed },
  };
  const next = JSON.stringify(doc, null, 1) + "\n";
  const changed = !prev || readFileSync(OUT, "utf8") !== next;
  const KEYS = MACRO_KEYS;
  const prevByKey = new Map(KEYS.flatMap((k) => (((prev || {})[k] || {}).rows || []).map((x) => [k + "|" + x.date, true])));
  const added = {};
  for (const k of KEYS) added[k] = doc[k].rows.filter((x) => !prevByKey.has(k + "|" + x.date)).map((x) => x.date);
  if (changed && !CHECK) writeAtomic(OUT, next);
  console.log("MACRO_STATUS " + JSON.stringify({
    changed, added,
    ...macroLaneState(doc),
    cpiHandoffDrift: drift,
    medParsed,
    medHandoffDrift: medSplice.handoff,
    devGapHandoffDrift: gapSplice.handoff,
    hhPending,
    prodAbroadPending: Object.keys(prodAbroadPending).length ? prodAbroadPending : null,
    booksPending: Object.keys(booksPending).length ? booksPending : null,
    extraPending: Object.keys(extraPending).length ? extraPending : null,
    giniPending: Object.keys(giniPending).length ? giniPending : null,
  }));
}
