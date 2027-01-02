# Adding a poll, and each pollster's conventions

Moved from the README on 23 December 2026, unchanged but for the note on who writes
`data/polls.json`.

## Adding a poll

The pollster updaters write `data/polls.json`. Do this by hand only for a poll no
updater can reach, or to correct a figure.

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

### Who a poll was for

Two fields, held apart since 30 December 2026: `client` is who the poll was for, and `publisher` is the outlet that put it
out, filed only where that isn't the client. A paper can publish a poll it never paid for. `client` has three cases, and
`.build/poll-client.mjs` turns each into what readers see:

| `client` | Means | The table says | An opened poll says |
|---|---|---|---|
| a name | the poll's own source names who it was for | "The Australian" | "commissioned and published by The Australian", or only "commissioned by" for a client that isn't an outlet (`NOT_OUTLETS`, `.build/dawn/poll-heading.mjs`: add any new one) |
| `"—"` | a source shows there was none | "No client" | "published by" and the pollster's name, then "with no client" |
| `null` | not recorded | "Client not stated" this term; blank for a past term | "client not stated" |

| with a `publisher` | The table says | An opened poll says |
|---|---|---|
| and a client | "Amplify, in the AFR" | "commissioned by Amplify, published in the AFR" |
| and `"—"` | "No client, in The Guardian" | "published in The Guardian, with no client" |
| and no client recorded | "On the Nine Network" | "published on the Nine Network, client not stated" |

A missing outlet is never mentioned. The table's words show on big screens only, under the pollster's name; a row with a flag
("Outside aggregate") takes "No client" on the flag's line, so that no row grows. Where a poll of part of the country sampled
("25 marginal seats") goes under its sample size, or under the name on a phone, which has no sample column.

On `/polls/`, "unknown client" finds the `null` rows and "no client" the `"—"` ones. "Unknown outlet" finds a poll with no
`publisher` whose client isn't an outlet or isn't recorded; "null outlet" finds every poll with no `publisher`. The other
fields, and their names, are the `MISSING` list in `.build/dawn/template-polls.html`: add a field there.

A past term's poll takes both from `data/poll-eras.json` (periods) and `data/poll-wave-facts.json` (single polls). A single
poll whose source names an outlet and no client doesn't take its period's usual client: Roy Morgan's last poll of 1990 went
out on Nine, in The Bulletin's years. Direction-only and issues-only polls published by the pollster say only that: nobody has
checked each for a client (they carry no `nc` in the page's data).

"Published in The Bulletin" isn't proof that it paid. A paper that ran a pollster's series for years under an arrangement or
contract counts as its client; a report of one poll doesn't. Essential's polls have no client: its APC statements say "End
client/Commissioned by: n/a", and Murray Goot (Inside Story, 2019) counts The Guardian, and Crikey before it, among outlets
that get "first access to polls they have neither purchased from an outside provider nor conducted in-house".

Where the only source for a pollster's own poll is one of its people's accounts, name them: `"publisherPerson": "Amir Daftari"`
beside `"client": "—"`, a name with no title. The poll then says "published by YouGov’s Amir Daftari". Leave the field off
where the firm released the poll or filed a statement for it, as YouGov did for the poll of 30 September 2025 that he also
posted. The build stops if the field sits beside a named client.

An opened poll prints the time in `published` to the minute ("9:38 am"; "5 pm" on the hour), so file the release's own
time. If you only know the day, store the day: never a report's time, a later edit's, or the updater's.

Never file `"—"` for a client you couldn't find. An outlet reporting a poll isn't proof that it was the client: look for
the methodology statement's "Client commissioning the research", or whose name is on the report. DemosAU's MRP of
January to March 2026 ran first in Capital Brief, but its statement says "Self-initiated", so it is `"—"` with a `publisher`.
DemosAU's poll of 5–6 January 2026 stays Capital Brief's: its statement says "Self-initiated" too, but Capital Brief's
story says it was "conducted exclusively for Capital Brief", so "no client" can't be claimed.

This term's 71 polls with `"—"` were checked on 29 December 2026. Four gained a client: RedBridge/Accent, 19 March 2026
(the report is titled "Australian Financial Review, RedBridge Group and Accent Research", and the AFR carried it),
and DemosAU's MRPs of July, September, and December 2026 (their statements say "in association with Capital Brief"; an
earlier copy of July's said "Self-initiated"). The other 67 are the pollsters' own: Roy Morgan (56), Spectre Strategy (4),
and EMRS (3) in releases on their own sites that name no client; DemosAU's three "Self-initiated" or "Self Generated"
by their statements; and YouGov's of 30 September 2025, whose statement is filed as "Public Data" with the client left empty.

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
  YouGov releases only a few waves per series. "YouGov (pooled)" is one
  release, the post of 4 November 2025 combining its polls of 25 September
  to 29 October (n = 4,578); it counts nowhere (`NO_AGG_HOUSES`). Wikipedia
  lists it as an Australia Institute poll of 23–30 October, so
  `isPooledRelease` in `extract-news24.mjs` keeps the updaters from filing it.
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
- **Notes, links, and dates are checked before a poll goes up** (Josh, 2 January 2027: "make it so that there's no future
  regression on this front"). `.build/ledger-faults.mjs` holds the rules below, and both builds end by running it on every
  poll in the table: a fault stops the build, so an updater never commits it. The message says what to fix; never loosen
  a rule to get a build through. `test-poll-ledger.mjs` plants each fault to see it caught, opens every poll to read its
  words, and holds how many polls have an original and a note, so none is lost. What no check can know is whether an
  article prints the poll it is linked to: open it before linking it. A page linked to three past polls or more has its
  count in `data/poll-shared-pages.json`, raised only after reading the page.
- **What a poll's links are called.** Never by hand: `.build/shared/ledger-links.mjs` names every link in an opened
  poll from the page it opens, this term's and past terms' alike. The label says whose page it is ("AFR report", "Roy
  Morgan's release"), then in brackets where it is kept when that isn't the publisher's own site ("(our copy)", "(Trove)",
  "(NewsBank, library sign-in)"). A page that backs only part of the poll says which first ("Direction figures: …",
  "Leader ratings: …"). Newspaper pages get their paper, date and page from `.build/article-names.mjs`.
  A new site needs a line in the first file; `test-ledger-links.mjs` fails until it has one.
- **A poll is filed once**, in `cyclePolls` under the election that closed its term, never also under the next.
  The build stops on one filed before its term opened.
- **Who a poll was for** (Josh, 2 January 2027). A page that says only that is never listed with the poll's reports: it is
  linked in the sentence above them, on the words it backs ("commissioned and published by The Bulletin"). A second page
  goes on "commissioned" or "with no client", and a third isn't shown. `clientLinks` in the same file picks them, and
  the link is never a bare name, which would read as that paper's own page. The pages come from `data/poll-eras.json`.
- **Which link is the original, and what the others add** (Josh, 1 January 2027). The same file decides it. The original is
  the earliest report, within 45 days, in a paper that published that pollster then, or the pollster's own release where
  it published its own; it comes first. Every other link opens with what it is: "Also published", "Pollster's own
  figures", "Also reported", "Summary", "Later report", "Table of past polls", "Compiled later". Copies of one article
  share its line. Who published whom, and when, is the column `papers` of `data/pollster-sources.csv`, spelt as the links
  spell it ("SMH"; `self` for the pollster); `papers_said` is how a sentence names them when the original isn't linked.
  A page that prints only part of a poll says which part, in `data/poll-link-parts.json`.
  A pollster's own page with no day on it that also prints polls of months later is a "Later report": its day goes in
  `LINK_NOT_BEFORE` in the same file, and the build says when one is missing.
- **What an opened past poll says in words** is `data/poll-notes.json`, for readers: `figures` stands beside the figures it
  explains (how the undecided were treated, what others holds), `source` under "Sources and fieldwork". The `sourceNote` on
  a record is the researchers' working note and is never shown, so write a reader's note too where a reader needs one.
  Say "No newspaper report of this poll has been found, so its figures are unconfirmed." only where that is true.
- **A past poll's publication day** is the day it was first published, never the day of a later table.
  `.build/poll-ledger.mjs` takes it from the original's date and drops one over 45 days on. `test-poll-ledger.mjs`
  holds all of this.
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
- Votes and leader ratings here are **national**. A poll of one state or a few seats goes in
  [state-and-seat-leader-polls.md](state-and-seat-leader-polls.md) instead, with who it polled.
- **A federal poll of part of the country** (marginal seats, the capital cities, two States) goes in
  `cyclePolls` with a `cycleScope` (`.build/cycle-scope.mjs`). The polls page and the download say where it
  sampled, in words, and nothing national uses it: no average, trend, house lean, or score. Give it a
  two-party figure only where the pollster printed one, never an implied one, and no `tppEra`. List it
  whether it is of seats or of cities; don't remove a poll for its scope. Its leader ratings in `cycleApproval` carry the
  same `cycleScope`, so no leader figure uses them either.
- Leadership rows must key to **fieldwork end**, matching their poll. An
  unexplained "leadership-only" row in the build output usually means a date has
  drifted off its poll, not that the firm skipped voting intention.
  A past term's poll moved to new dates takes its keys in `data/poll-source-links.json` with it, or it loses the
  sources filed there (`test-poll-source-links.mjs` names the first one left behind).
- **Per-wave MRP overlap override.** `includeAgg: true` admits a particular
  MRP to the aggregates even when its fieldwork contains its house's regular
  waves. It is a deliberate editorial exception (the December 2026
  RedBridge/Accent MRP, by user call 2026-12-16), not the default: every other
  MRP keeps its usual overlap exclusion, and it cannot coexist with `noAgg`.
- **Past terms' MRP seats** live in `data/past-seat-estimates.json`, not in `cyclePolls`: an entry with
  `match: true` adds seats to the stored poll of that firm and date; any other is a seat model shown in the
  Seats view alone (no vote figures, no average). MRPs only (Josh, 31 Dec 2026): leave out seat counts
  simulated from one ordinary poll and journalists' uniform-swing readings. Where the source printed ranges
  only, keep `rangeOnly` and no `est`; the table shows the midpoint and says so. A current-term seat count
  that isn't an MRP carries its own `seats.method`, and the Basis cell then says "Swing".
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
  sample). Essential uploads its disclosure statement again for each wave;
  the copy then on its /methodology page goes only to the newest wave in its
  table, and what it says is filed in `.build/sampleeff-src/statements-read.json`.
  **A poll links only its own statement** (Josh, 28 December 2026: "nothing
  should be linked until it is" out). `.build/method-statements.mjs` holds the
  rule: the statement's fieldwork dates and sample must be the poll's, and
  exactly so for a Newspoll quarterly, which ends on the same day as an
  ordinary Newspoll. The extractor, `validate.mjs` and
  `.build/test-method-statements.mjs` all ask it. Until its statement is out
  a poll shows the house's usual method in words, says that it is that, and
  links nothing (`data/poll-methods.json`, where `of` names the one poll an
  entry was read from, or `general`). Pyxis had never listed a statement for a
  quarterly by 28 December 2026; the weekly sweep links one if it ever does.
  A statement linked by hand needs its text kept, or its dates and sample
  added to `statements-read.json`. The statement also settles the fieldwork
  dates. An assimilated Essential row's dates are a guess, the day before the
  chart's label and five days back; the run that links its statement moves it
  to the statement's dates in every file that carries them
  (`.build/redate-poll.mjs`, which lists those files; Josh, 28 December 2026).
  For another pollster use the same functions by hand, as
  `.build/imports/redate-polls-to-statements.mjs` does.
  Absent, not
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
