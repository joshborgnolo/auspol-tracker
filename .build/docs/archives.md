# Poll archives and the historical series

Moved from the README on 23 December 2026, unchanged.

`archives/` holds one page per house whose own record has gone offline, kept so
the sources behind the past-cycle rows stay reachable. They are standalone
pages: the newtracker build does not touch them, but `build.mjs` does carry
their sitemap entries, so a new one needs a line there and a tab added to the
other pages' `<nav class="tabs">`.

- **Newspoll**, **AC Nielsen** – hand-maintained; the AC Nielsen PDFs are
  mirrored under `data/acnielsen/` and transcribed by
  `.build/imports/extract-acnielsen-archive.mjs`.
- **Morgan** – `node .build/refresh-morgan-archive.mjs` re-fetches roymorgan.com's
  reference tables into `data/roymorgan/*.csv` and regenerates the page.
- **Galaxy** – the house's site is gone entirely, so the archive is a
  reconstruction rather than a mirror, and the page carries the method:

  ```
  node .build/extract-galaxy-archive.mjs --apply --verify
  node .build/assimilate-galaxy-cycle-csv.mjs --apply
  node .build/refresh-galaxy-archive.mjs
  ```

  The first rebuilds `data/galaxy-release-index.csv` from the Internet Archive
  and re-checks every figure in `data/galaxy-federal-pre2012.csv` against the
  page it was read off (21/21 at last run). The second merges the qualifying
  waves into `cyclePolls`; a wave whose Greens share was never published stays
  a transcript rather than gaining an invented one, which is why 18 of the 21
  are in the tracker and 3 are on the page only. The third writes the page.
- **Approve and disapprove shares behind past leader ratings** – most past
  terms are filed as net ratings alone. `.build/extract-leader-splits.mjs`
  builds `data/leader-splits.csv` from the extracts in
  `.build/leader-splits-src/` (Newspoll's archived releases and tables, Wikipedia,
  AEForecasts, the Resolve, Essential and Trove files, and checked press and
  blog reports; `adjudicated.csv` settles disagreements; its header lists each
  source). The leadership model attaches a split only to a
  net rating it reproduces, and only the Dawn page's approval and disapproval
  views read it. Some ratings still have none, chiefly Newspoll's opposition
  leader in 2004–06 and Essential's prime minister in early 2008.

- **Each vote group's share of voters** – the faint long-dashed line on the
  Dawn page's group chart, going back as far as its data does.
  `node .build/extract-group-pop-shares.mjs --fetch` reads the AEC's yearly
  enrolment counts (needs `pdftotext`; the pre-2010 ones from the Internet
  Archive, so slow; set `AUSPOL_ROLL_CACHE` to keep downloads) and builds
  `data/group-pop-shares.json`. The roll gives state (every House election
  since 1949), seat type (since 1983: the AEC's class lists begin in 1996, so
  earlier divisions take their 1996 namesake's class), gender (the 1998 close
  of rolls, then 2007) and age and generation (the 2004 election, then
  yearly from 2007). Before the roll has an age or gender count the line is
  the ABS's residents aged 18 and over, scaled to the roll where it begins.
  The pre-2002 roll counts are in `.build/group-pop-src/roll-pre2002.json`
  (read once; each count's source is in it). The income groups are by
  definition. The rest come from the ABS (`--fetch-census` re-reads only
  these, no login): education from the 2001–2021 censuses (the census
  time-series tables on the ABS data API, 2021 matching TableBuilder's count
  in `census-2021.json`); full and part time from the Labour Force survey
  (monthly since 1978), benchmarked to those censuses; language at home from
  TableBuilder's counts of citizens at each census 2006–2021
  (`census-language.json`, read by hand: it needs a login); retired from the
  retirement survey (1983 on; the 1983–94 surveys' full-time-work measure
  scaled to the later one at 1997); own outright, mortgage and renting from
  the Survey of Income and Housing (1994–95 to 2019–20, households), moved to
  adults by 2011's persons-by-tenure count (`census-2011-tenure.json`, the
  only census TableBuilder Basic counts adults by tenure). English only (82%)
  is left off because it would flatten the party lines. A new roll count: add
  its file to `SNAPSHOTS` and rerun with `--fetch`; a new census: add its
  counts to the two TableBuilder files and its year to `NIGHT`.

- **The Bulletin's Morgan Gallup Poll (leader ratings, 1973–1984)** – the
  pre-1987 terms' approval lines. The column printed fortnightly trend
  tables of PM and opposition-leader approve/disapprove, and the NLA
  digitised The Bulletin through 1984 as a Trove magazine. The pipeline:

  ```
  node .build/imports/harvest-bulletin-gallup.mjs        # Trove magazine search → issue OCR (scratch)
  node .build/imports/extract-bulletin-gallup.mjs        # tables → data/bulletin-leader-approval.csv
  node .build/imports/assimilate-bulletin-gallup.mjs --apply   # → cycleApproval.1972…1983 (+ Newspoll for 1984)
  ```

  Each wave is majority-voted across the three to six issues that reprinted
  it (`printings`/`agreeing`/`disputed` columns say so per row), and the
  series checks out against the Canberra Times readings mined independently
  from Trove (35 of 47 comparable figures exact, 39 within a point). Dates:
  the last printed fieldwork day; a month-only label is the 15th
  (`date_basis`). Better-PM was not asked in that era, so `pmPpm`/`oppPpm`
  stay null there. The 1984 term's back half comes from Newspoll's own
  archive, as the 1987 term does.
- **Trove** – every newspaper article in the National Library's Trove archive
  matching "poll", harvested through the site's own search API. The crawler
  lives in `.build/harvest-trove.mjs` (its header documents the endpoint, the
  public apikey header and the 5000-record window-splitting), writes local
  JSONL under `.matilda/trove-harvest/`, and
  `node .build/refresh-trove-archive.mjs` turns that into
  `data/trove-mentions-monthly.csv`, `data/trove-poll-articles.csv` and the
  page. Per-term newspaper-mention counts are also injected into the
  past-cycles cycle-source sidecar by `gen-data.mjs`.
