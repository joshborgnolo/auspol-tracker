# auspol tracker

The root `index.html` and the page folders beside it (`polls/`, `mood/`, …) are
the site, built from `.build/dawn/` (trialled at /dawn/, the main site since
1 December 2026). The design before it lives on at `old/index.html`, built by
`.build/newtracker/` from the same data; the notes below about "the page" are
about that build.

`old/index.html` – a page aggregating published Australian federal
voting-intention polling. No framework to install and no server to run: serve
the repo root as static files. The page carries its own markup, styles, scripts
and the polling data itself; it fetches two things from alongside it, both from
this origin — the webfonts in `assets/fonts/`, and the past-cycle source rows,
which only the Past cycles tab asks for.

## Adding a poll

1. Edit **`data/polls.json`** – the canonical dataset. Field meanings are in
   `data/polls.schema.json`.
   - the poll itself → `polls[]` (`date` = fieldwork END, `dateStart` = start)
   - an ALP-v-One-Nation 2PP → `altTpp[]`
   - leader ratings → `approval[]` / `ppm[]`
   - right-direction / wrong-track → `direction[]`
2. Rebuild:

   ```
   node .build/newtracker/build.mjs
   ```

The build validates before it builds and refuses to produce a page from data
that fails a check. A clean run means clean: known-good oddities (Essential's
undecided-inclusive 2PP, two polls whose published shares don't total 100) are
recorded in the data as `pollsterRules` / `sumNote`, so anything it reports is
new and worth looking at.

### Demographic gaps

Under **Who votes for whom**, each party and facet shows an election-to-latest
finding only when the Bayesian model detects a change in a group’s support
relative to the national vote for that party. The model uses paired posterior
draws at the two dates. The 95% credible interval for the change factor must
exclude 1, and a conflicting same-house check withholds the finding. These
are individual intervals. The details show both vote shares and the interval.

The separate group-to-group time-series section appears only for facets with
a qualifying pair. Its approximate 95% screen widens both groups’ published
monthly margins for rounding and multiple months (Bonferroni), then checks
whether any constant share ratio is compatible with the full history. It is
conservative and applies per party and group pair. Every eligible reference is
selectable. Relative view defaults to comparison share divided by reference
share, with zero denominators omitted. Absolute view shows the same qualifying
parties in percentage points. Tooltips give both underlying shares.
Run `node .build/test-demographic-gaps.mjs` for the numeric and data checks.

### Pollster conventions worth knowing

- **Roy Morgan** publishes two ALP-v-L/NP 2PPs. The **respondent-allocated** one is
  the headline `tpp_alp`/`tpp_lnp`; the one **allocated on 2025-election preference
  flows** is stored beside it as `tpp_flows` (ALP share only). A release whose prose
  prints no flows pair simply leaves it off — absent, not zero, like `undecided`.
  Its combined "Independents/Other" goes in `ind` with `oth: null`.
- **Newspoll** and **Resolve** often publish no headline 2PP – leave `tpp_*` null
  rather than deriving one.
- **EMRS (Tas)** files `sample` as its federal vote-preference base (968 in August
  2026), distinct from the methodology's overall `sampleTotal` (1,000). The
  extractor derives `undecidedLeaner` from those printed counts and the
  rejected remainder is excluded from the reported primaries; it never borrows
  the 2PP section's different unsure share for that field.
- **RedBridge/Accent** rows cite the AFR write-up in `url`; the wave's own
  release page on accent-research.com goes beside it in `releaseUrl` (the
  extractor fills it for new waves, and the expanded poll shows it as
  "Pollster's release"). Absent, not zero: some waves never got an Accent page.
  Its respondent-allocated 2PP is the headline `tpp_alp`/`tpp_lnp` (the
  2025-flows pair goes in `tpp_flows`, as with Roy Morgan), and the allocation
  behind it — each first-preference cohort's share to Labor, printed as the
  report's Table 1 — is stored on the row as `tpp_split` (`grn`/`onp`/`oth`,
  ALP shares only), parsed from the PDF by the extractor along with the rest.
  Absent, not zero: reports from Jan 2026 and earlier print no Table 1.
  Table 1's other printed contest — "Labor vs. One Nation" — lands the same
  way on `tpp_split_on` (`lnp`/`grn`/`oth`, ALP shares only). Where a report
  splits the Coalition cohort into CLP/LNP/Nat + Liberal rows (Feb–Jun 2026),
  the extractor combines the two published sub-flows with the wave's own
  printed Coalition sub-primaries; a wave whose report never prints those
  sub-primaries (Jun 2026) omits the field.
- **YouGov / News24** rows work the same way: `url` cites the media write-up;
  a wave YouGov self-released on yougov.com carries that release in
  `releaseUrl` (the extractor fills it when one surfaces). Absent, not zero:
  YouGov releases only a few waves per series.
- **Essential** rows cite the Guardian write-up (or the reports landing page)
  in `url`; the wave's own dated release page on essentialreport.com.au goes
  in `releaseUrl` (the extractor persists a publish-date → link index to
  `.build/essential-src/report-index.json`, and the VI assimilator stamps new
  rows from it). Absent, not zero: the curated row whose `url` already IS the
  wave's release page carries no `releaseUrl`. The house's rolling report
  collection page (Federal Political Insights) rides in
  `pollsterRules.Essential.releaseHub`; gen-data stamps it onto every
  Essential wave beside `releaseUrl`, the expanded poll shows both
  addresses under the one "Pollster's release" pointer, and the redesign's
  poll links list it as a "Running data series" link beside the dated
  release. Resolve carries one too — SMH's Resolve Political Monitor page
  in `pollsterRules.Resolve.releaseHub`; any house with a living
  collection page gets the same link the same way.
- **Provisional rows.** When a house's own extractor has not landed a wave
  within 18 hours of it appearing on Poll Bludger's poll-data feed, the
  fallback agent (`.build/extract-pollbludger.mjs`) files it into
  `fallbackPolls` — a separate array, same row shape, with a `provisional`
  stamp, no `published` clock, and the Independents/Other remainder in `ind`
  (`oth: null`). The page merges such a row only while no `polls[]` row of
  that house sits within a few days of it, and labels it provisional; the
  house's real row replaces it automatically. Never hand-edit the array.
  Leader satisfaction works the same way through `fallbackApproval`
  (`approval[]` shape), filed on its own whenever a wave has voting figures
  but no approval row — so a cloud-landed YouGov wave still shows its
  ratings until the laptop's Chrome run lands the real ones.
- Leadership rows must key to **fieldwork end**, matching their poll. An
  unexplained "leadership-only" row in the build output usually means a date has
  drifted off its poll, not that the firm skipped voting intention.
- **Per-wave MRP overlap override.** `includeAgg: true` admits a particular
  MRP to the aggregates even when its fieldwork contains its house's regular
  waves. It is a deliberate editorial exception (the December 2026
  RedBridge/Accent MRP, by user call 2026-12-16), not the default: every other
  MRP keeps its usual overlap exclusion, and it cannot coexist with `noAgg`.
- **Effective sample size** travels per poll as `sampleEff`, filled from the
  house's own Australian Polling Council methodology statement by
  `.build/extract-sampleeff.mjs` (Newspoll via Pyxis, YouGov's Sky/News24/Public
  Data series, Essential's disclosure table, DemosAU). Absent, not zero: Resolve
  files no per-poll figure, MRP statements print "n/a for MRP", and pollsters
  prune older statement PDFs — rows without one stay on the standing
  sample ÷ 1.6 convention. Where present it replaces the derived figure in the
  aggregate's weights (gen-data's `rowN`).
- **APC methodology statement** travels per poll as `methodUrl`, stamped by
  the same extractor: YouGov rows link the wave's statement PDF on YouGov's
  document host, Newspoll rows the wave's pyxispolling.com statement page
  (waves through Jan 2026 — the old CMS keeps those pages online) or the
  statement PDF on the new CMS (Feb 2026 on — no statement pages there; the
  extractor enumerates Pyxis's live collection JSON API, not the
  sitemap.xml that froze in the migration), and RedBridge/Accent rows the
  wave's methodology-report PDF on usrfiles.com (re-read from the RedBridge
  extractor's own caches — an Accent project page only yields that URL to a
  clicked document widget; the May 2026 MRP wave included), and DemosAU
  rows the statement PDF off the house's own methodology-statements
  index (demosau.com — plain HTML, no rendering; the two filed MRP
  statements link too, though they print "n/a for MRP" for effective
  sample). Essential's waves carry ONE shared link — the disclosure-
  statement PDF on essentialreport.com.au, a living document the house
  appends each wave to and re-uploads (the extractor re-reads the href
  off /methodology weekly and refreshes every covered wave's link, so
  the newest wave stays unlinked until the PDF adds it). Absent, not
  zero: only YouGov, Newspoll, RedBridge/Accent, DemosAU and Essential
  have a statement source to link, commissioned YouGov waves
  file none, Accent waves with no Accent project page (the 2025 AFR-only
  releases, Mar + Aug 2026) stay unlinked, and so do DemosAU waves with
  no statement on the index (2025-07-06, Jan/Feb/Jul-08 2026, and the
  Jul 2026 MRP — never filed). The polls tables render it beside
  the pollster name as "APC methodology".
- **Voting consideration** travels per poll as `consideration` — a wave's
  "which parties would you consider voting for" figures, keyed
  `alp`/`lnp`/`grn`/`onp`/`oth`/`none` (plus `ind` on YouGov (MRP)'s
  Blueprint Institute wave, the only one that offered an Independent
  option); a multi-select, so the shares sum past 100 and carry no base
  discipline. Four sources: YouGov's News24/serious waves, Essential's
  consideration module, YouGov (MRP)'s Climate Council and Blueprint
  Institute waves, and RedBridge/Accent's April 2026 0–10 propensity
  battery ("how likely are you to vote for each party", asked only of
  non-voters of that party). Two houses file banded questions tiered, the
  sanctioned derivations in this field: the RedBridge row's
  `consideration` is the share rating 7–10 of 10 (the serious end), with
  three extra tier maps — `considerationLoose` (4 or more of 10),
  `considerationNot` (3 or fewer of 10, the would-not-consider end) and
  `considerationNever` (0 of 10) — every share rebased to all voters as
  `primary + (100 − primary) × share_among_asked`; Essential's Feb and
  June 2026 waves banded every voter definitely/open-to/never, so their
  `consideration` is the "would definitely vote" band, `considerationLoose`
  the definitely + open sum and `considerationNever` the "would never
  vote" band (already over all voters, no rebase). Every row also carries
  `consBasis`, the short basis label printed by the figures (under them
  on a wide screen, at the phone card's top right): "Would consider",
  "Would seriously consider", "Would definitely vote", "Would ever
  support", the RedBridge tiers' range brackets.
  The Blueprint wave published consideration only — no voting intention —
  so its row's primary fields are null. Absent, not zero: a wave that
  asked no consideration question omits it. The All polls table's Primary
  facet can switch into it, and the expanded poll lists it under "Also in
  this poll"; the aggregate never sees any of it.

## Layout

```
index.html               the front page (generated by .build/dawn/ – do not hand-edit)
old/index.html           the design before it (generated – do not hand-edit)
assets/fonts/*.woff2     the three faces (generated; hashed – see Payload)
assets/cycle-source.*.json  past-cycle source rows (generated; hashed, fetched
                         by the Past cycles tab alone – see Payload)
data/polls.json          canonical dataset (edit this)
data/polls.schema.json   field documentation
data/pollster-sources.csv  who published each pollster's polls, period by period, and
                         where to read them (edit by hand; checked by
                         .build/test-pollster-sources.mjs)
.build/newtracker/
  build.mjs              validate -> derive -> transpile -> inline -> build/
  validate.mjs           integrity gate
  gen-data.mjs           derives aggregates, series, change indicators
  template.html          page shell + all CSS
  assets/*.js|jsx        app source (JSX, transpiled at build time)
  assets/9f09dca2-*.js   the derived dataset (generated by gen-data.mjs)
  assets/cycle-source.json  past-cycle source rows (generated; see Payload)
  fonts/                 subsetted woff2, emitted to assets/fonts at build time
  vendor/                react production + babel (BUILD TIME ONLY, never shipped)
archives/<house>/        satellite archive pages (generated or hand-maintained;
                         outside the newtracker pipeline – see Poll archives)
```

### Poll archives

`archives/` holds one page per house whose own record has gone offline, kept so
the sources behind the past-cycle rows stay reachable. They are standalone
pages: the newtracker build does not touch them, but `build.mjs` does carry
their sitemap entries, so a new one needs a line there and a tab added to the
other pages' `<nav class="tabs">`.

- **Newspoll**, **AC Nielsen** – hand-maintained; the AC Nielsen PDFs are
  mirrored under `data/acnielsen/` and transcribed by
  `.build/extract-acnielsen-archive.mjs`.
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
  node .build/harvest-bulletin-gallup.mjs        # Trove magazine search → issue OCR (scratch)
  node .build/extract-bulletin-gallup.mjs        # tables → data/bulletin-leader-approval.csv
  node .build/assimilate-bulletin-gallup.mjs --apply   # → cycleApproval.1972…1983 (+ Newspoll for 1984)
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

Two markers in `template.html` are load-bearing – `build.mjs` throws if either
goes missing: `<!--STATIC_SUMMARY-->` (replaced by the article version of the
page: headline figures, methodology and sources as real text, outside `#root`,
clipped by `body.js` once the app mounts – it is what reader mode and assistive
tech read) and `<!--SCRIPTS-->` (replaced by every inlined script).

### Where it's published

`build.mjs` writes absolute `og:url`, `og:image` and `<link rel="canonical">`
from one constant, `SITE_URL`, currently `https://auspoltracker.com/` – the
custom domain in `CNAME`, which the two must agree on. Open Graph requires
absolute URLs – a relative `og:image` is invalid and most scrapers decline it.
If the site moves, change `SITE_URL` (or set it in the environment):

```
SITE_URL=https://example.org/ node .build/newtracker/build.mjs
```

### Payload

Two things used to travel inside the HTML that had no reason to, and between
them they were nearly half of what a first visit cost (~490KB over the wire,
now ~280KB).

**The three webfonts** were base64'd into the stylesheet. woff2 is already
compressed, so base64 added a third to each file and gzip could not win it
back: they blocked the first paint and were re-downloaded on every visit,
because they had no URL of their own to be cached under. They are files again
under `assets/fonts/`, named by a hash of their own bytes — so a browser can
keep them forever and still pick up a new cut the moment one ships. The build
sweeps names nothing points at. The two faces that paint text on the way in are
`<link rel=preload>`ed; the italic serif sets a handful of small labels and can
arrive with the rest of the page.

**The past-cycle source rows** (~240KB) are read by the Past cycles tab alone —
its dots, and its "Source polls" CSV. They were an inert
`<script type="application/json">` block: cheap to parse, since the HTML parser
skips it, but every visitor still paid to *download* it. They are now a hashed
file that the tab fetches when it opens, via `D.loadCycleSource()`. The
synchronous `D.cycleSource` getter stays, answering `{}` until the file lands,
so the render path is unchanged and a failed fetch is not fatal — the lines
still draw from the aggregates and the CSV comes out short rather than the tab
dying.

`individualPolls` deliberately stays in the JS module: the Snapshot scatter
plots it on load.

### Share card

`assets/auspol-card.png` (1200x630) is the `og:image`: a stadium scoreboard
carrying the live reading. It shows the two-party score against the rival the
site leads with, the verdict on that lead, the move on a month ago, and the
first-preference ladder. Every value is read from the same `window.AUSPOL` the
page renders from, so the card cannot contradict the page it previews. It keeps
the page's rules too. A lead inside its margin reads TOO CLOSE TO CALL. A
month's move is called significant only when it clears its own margin. Parties
share a ladder place (=1) when the gap between them is inside the margin.

Because it carries figures it can be **wrong**, which the previous generic card
could not be. Two things guard that:

- `assets/auspol-card.json` records what the card was drawn for: the newest
  poll's publication date, and a fig block holding everything the card prints
  plus a hash of `make-card.js` and its font, so a redesign redraws it too.
  `build.mjs` writes the same block for the current data into
  `assets/auspol-latest.json` and prints a loud notice when the two diverge. It
  does not fail the build, because the card is not load-bearing; the hourly
  card-watch job redraws it.
- `og:image` carries `?v=<that date>-<hash of the fig block>`. Scrapers key
  their caches on the full URL, so a redraw is a new URL and they refetch
  instead of serving the old card.

`build.mjs` cannot draw it: there is no rasteriser in the toolchain. Instead
`.build/newtracker/make-card.js` builds the card as HTML inside the built page,
and `.build/newtracker/render-card.mjs` photographs it there:

```
node .build/newtracker/render-card.mjs   # rewrites the png and its stamp
node .build/newtracker/build.mjs         # re-stamps og:image to match
```

It serves the repo on an ephemeral port, opens the page in headless Chrome and
screenshots the card. Chrome and `puppeteer-core` are all it needs, and neither
is a build dependency (`build.mjs` never imports it). On a machine without them,
the console steps in the `make-card.js` header still work.

The card's one face is Doto, a dot-matrix font under the SIL Open Font
License. `.build/newtracker/fonts/doto-card.woff2` is a static instance (ROND
100, wght 900) cut by Google Fonts' `text=` subsetter down to A–Z, 0–9 and the
few marks the card prints. `make-card.js` loads it and refuses to build the
card if it fails. The page never loads it, so it is not in `build.mjs`'s
`FONTS` list. Doto has no ± and no arrows, and it draws "." as a cross, so the
card draws those as dots on the font's own grid.

Keep the PNG under about 300 KB, which some chat apps reportedly take as the
limit for a link preview's image. The blurred glow is what costs bytes, so only
the two scores carry the wide halo; `render-card.mjs` warns when a card comes
out heavier.

### Fonts

`fonts/` holds subsetted copies, not the upstream files. Newsreader is a
two-axis variable font (`wght` 200-800, `opsz` 6-72) and the axis deltas, not
the outlines, are the bulk of its weight – so the saving comes from narrowing
`wght` to the range the CSS actually declares, not from dropping glyphs.
Character coverage is every codepoint the built page and `data/polls.json` can
produce, plus Latin-1 accents as insurance for future pollster and event names.
`opsz` is kept in full; the design relies on optical sizing.

|                    | before | after |
|--------------------|--------|-------|
| newsreader         | 128KB  | 76KB  |
| newsreader-italic  | 143KB  | 81KB  |
| publicsans         | 26KB   | 20KB  |

Regenerate with fontTools (`pyftsubset` + `brotli`) from the upstream faces;
narrow `wght` to `400:600` roman, `400:500` italic. Public Sans is left at full
axis range – its default position is `wght=100`, which fontTools cannot move
without a newer instancer than 4.25.

Arrows, triangles and box-drawing characters (`→ ▲ ▼ ─`) are absent from all
three faces upstream and always were; the page falls back to a system font for
them. That is not a subsetting regression.

## Method

The 2PP aggregate is a sample- and recency-weighted, house-effect-adjusted mean
(21-day window, 7-day half-life). The headline carries a 95% interval taken as
the larger of how far the polls in the window disagree and their own sampling
error – and the page labels a month-on-month move that doesn't clear it. No
aggregate can measure error shared across the whole industry, and this one
doesn't claim to.
