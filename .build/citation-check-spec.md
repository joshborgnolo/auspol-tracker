# The citation checker (spec)

Drafted 2026-09-01. A slow watchdog over the archive's outbound links — the
provenance every row rests on, and the one thing in `data/polls.json` that
nothing verifies.

## The surface

175 unique URLs across 28 hosts, in three fields (measured off the built
ledger, 2026-09-01):

| field | unique URLs | what it is |
|---|---|---|
| `polls[].url` | 146 | the citation for the wave |
| `polls[].releaseUrl` | 22 | the pollster's own release, beside the coverage link |
| `pollsterRules.*.site` | 7 | the publisher index — **load-bearing** (10 deployments, 7 unique) |
| `pollsterRules.*.releaseHub` | 1 | the house's rolling report collection page (Essential's Federal Political Insights) — roving, swept for drift like `site` |
| `polls[].tablesUrl` | ~6 | Newspoll (pooled)'s demographic-tables supplement PDF on The Australian's origin CDN — a rot there would sit silent beside the article citation (joined 2026-10-12) |
| vic-polls.json (`polls`/`threeParty`/`leadership`).`sourceUrl` | few | the second jurisdiction's provenance rows, tagged `vic.sourceUrl`; earliest citing date taken as `date || approxDate || fwEnd` (joined 2026-10-12) |

Post-census: `polls[].methodUrl` joined the sweep 2026-09-02 (the YouGov /
Newspoll APC statement links — YouGov's CloudFront
document host and pyxispolling.com statement pages/PDFs; the Newspoll
enumerator switched to Pyxis's live collection API the same day when the
sitemap.xml enumeration turned out to have frozen at Jan 2026 in a CMS
migration → 36 URLs on the sweep at close of day), and the RedBridge /
Accent leg landed later the same day — nine usrfiles.com report PDFs
re-read from the extract-redbridge.mjs caches, plus two from a one-off
CDP-click probe → 45 URLs on the sweep — and the DemosAU leg closed the
day: seven wave statement PDFs read off demosau.com's plain-HTML
methodology-statements index (both filed MRP statements among them; five
waves have no statement to link) → 52 URLs on the sweep, plus Essential's
living disclosure-statement PDF shared across eleven covered waves (the
2026-08-31 release joins them once the house appends it to the PDF) →
63 sweep entries, though Essential's eleven resolve to one URL.

Top hosts: roymorgan.com 44, theaustralian.com.au 15, smh.com.au 15,
afr.com 14, essentialreport.com.au 13, skynews.com.au 13, demosau.com 11,
accent-research.com 9, theguardian.com 6, drive.google.com 4,
news24.com.au 4, cdn.australiainstitute.org.au 3 (the institute moved its
uploads to a CDN on 2026-08-18 — see the adjudicated-baseline note below;
the census was refreshed against the post-rewrite ledger the same day).
The tail includes a Wix
`usrfiles.com` file host, one x.com status, and a string of News Corp
mastheads (`heraldsun`, `dailytelegraph`, `couriermail`, `thechronicle`,
`news.com.au` — one each).

`pollsterRules.*.site` deserves emphasis: `essential-confirm-skip.mjs` and
`demosau-confirm-skip.mjs` verify absence against the publisher index. If one of
those moves, a skip-confirm agent doesn't fail loudly — it loses its evidence
source. These seven are infrastructure, not decoration.

## Why a naive checker is worse than none

Status codes lie in **both directions** on this archive, and the two most-cited
walled publishers lie in opposite ones. Measured 2026-09-01:

| host | what an anonymous GET returns | truth |
|---|---|---|
| News Corp mastheads (20: `theaustralian.com.au` ×15, `heraldsun`, `dailytelegraph`, `couriermail`, `thechronicle`, `news.com.au` ×1 each) | **403** + a 1.3 KB "You might have been detected and blocked as a crawler bot!" page | alive; News Corp's own bot wall. Browserish UAs get the older **200** + `<title>No Cookies` incarnation |
| `news24.com.au` (4) | **404** + `<title>Nocookies` | alive; 404 is the bot wall |
| `skynews.com.au` (13) | **404** after 3 redirects → `news24.com.au/nocookies` | alive, via the rebrand redirect |
| `thenewdaily.com.au` (1) | **403** + Cloudflare "Just a moment…" shell | alive; the challenge eventually yields |
| `x.com` (1) | 200, JS shell | a deleted post looks identical |
| `drive.google.com` (4) | 200, viewer page | an access-denied page looks identical |

That is ~43 of 175 URLs — roughly a quarter of the archive — where the HTTP
status is not evidence. A checker that trusts status codes would report 16 dead
links that are fine (13 skynews + 3 walls it read at face value) and pass 26
walled ones it never actually saw.

**I made exactly this mistake while scoping this work**: I reported all
skynews citations as dead 404s. They redirect to News24 and hit its cookie
wall. Encode the rules or don't build the checker.

**And I made the second mistake too**: the first table draft pinned the
Australian's wall to `200 + No Cookies` because that's what a browser UA saw
in the morning. The afternoon's sweep — honest UA, no cookies — got a hard
403 with a *different* wall page. A status-pinned title rule silently matched
nothing, and 21 URLs reported `error` until the rule moved to the page body,
the one thing both incarnations share. Key wall rules on **content**, not
status — statuses are the most-volatile part of a bot wall.

## Verdicts

- `ok` — resolved, and (for PDFs) `content-type: application/pdf` with non-zero
  length.
- `wall` — matched a known wall rule. **Indeterminate, never an alarm.**
- `moved` — resolved, but the final URL differs from the recorded one. Record
  the final URL, the redirect count, and (for chains longer than one hop) the
  intermediate `hops`. Not a failure.
- `gone` — a real 404/410 from a host with no wall rule, or a wall-ruled host
  returning something that is neither the wall nor the page.
- `error` — DNS, TLS, timeout, 429. Never `gone`; retry next run.

Wall rules key off page **content**, so the fetch needs the first ~16 KB of
the body (`Range: bytes=0-16383` — the title alone wasn't enough once News
Corp's 403 page shipped without one), not just headers:

```
theaustralian.com.au + News Corp mastheads
                            body matches /crawler bot|no cookies/i   -> wall (any status)
news24.com.au, skynews.com.au  404 + /nocookies/i in <title>         -> wall
thenewdaily.com.au            <title> matches /^just a moment/i      -> wall
x.com, drive.google.com       any 2xx                                -> wall (unverifiable)
```

These are the same detections `auto-skill-newspoll-extraction` and
`auto-skill-news24-extraction` already carry, plus the News Corp block page as
measured above. Read them; don't re-derive.

## The signal that actually matters: redirect drift

The 13 skynews citations are alive **only because News Corp still redirects the
retired Sky News paths to News24**. Redirects get retired. The valuable output of
this agent is not "is it 200 today" but "this citation now resolves via 3 hops to
a different host" — which is the window in which you can rewrite them to
`news24.com.au` while the mapping still exists, rather than discovering it after
the redirect is dropped and the original article is unfindable.

Trace one of those chains and the first hop is a clean **301**: the skynews
citation maps 1:1 onto the same article path on `news24.com.au`, and only the
*next* hop 302s into the cookie-check machinery that ends on the
`/nocookies?a=…` wall. So a `moved` entry whose chain ran more than one hop
records the intermediate URLs as `hops` — original and terminal are already
`url`/`finalUrl`, so `hops` holds exactly what's between them, first hop's
Location first. `hops[0]` is the publisher's own permanent mapping: the rewrite
candidate a human acts on, which recording only the wall-endpoint `finalUrl`
would throw away. (The `/nocookies?a=…` token was checked stable across
fetches before this ledgered anything — a volatile terminal URL would churn
the write-only-on-change rule weekly; it does not.)

So `moved` entries are the report's headline, not its footnote.

## Never rewrite the data

The agent proposes; a human disposes. It must not edit `polls.json`. A citation
is provenance, and a redirect can land somewhere subtly wrong — a section index,
a paywall interstitial, a rebranded article with a different ID. This is the same
discipline the Infogram net-sat reconciliation follows: read-only, report
divergence, let a person adjudicate. That rule earned its keep when the
publisher's own chart turned out to be wrong and the tracker right.

## State and cadence

- `data/link-health.json`: one entry per URL — `{url, fields, lastChecked,
  verdict, finalUrl, redirects, status, note}`, plus `hops` (the intermediate
  redirect URLs) when the chain ran longer than one hop.
- **Write only when an entry's verdict, finalUrl, redirect count or hops
  change.** `lastChecked` alone must never dirty the file, or the weekly run
  commits 175 timestamp churns into a repo that already takes concurrent
  pushes. Same rule `np-score.mjs` follows for its identity tuple.
- Weekly, not daily. Link rot is slow, and 175 requests a day at other people's
  publishers is rude. Sequential with a small delay, one host at a time, honest
  User-Agent, back off on 429.

## Exit codes

Following `coverage-doctor.mjs` (`check-coverage`'s `3` already means
"actionable gap" — don't reuse it):

- `0` — no citation newly `gone`. `moved` and `wall` are report-only.
- `1` — inconclusive: too many `error`s to judge (e.g. >20% of the sweep).
- `2` — at least one URL is `gone` that the ledger did not already record as
  `gone`. It outranks `1`: the ledger records the 404 either way, so an alarm
  withheld in a bad week would never be raised.

A link already known dead and recorded stays reported, not re-alarmed, or the
light is permanently red. A link that was dead when it was added does fire
(30 Dec 2026): Wolf & Smith's 13 May link was mistyped on 17 Dec, and two
sweeps recorded it as `gone` in silence because it had never been `ok`. Only
the first sweep of all, with no ledger, fires nothing.

## New links, as they are pushed (added 2026-12-30)

`link-check.yml` runs beside each Pages deploy, which every commit gets, a
person's or an updater's. It hands the script the data files of the commit it
last checked (`CITATION_CHECK_BASE`), and the script asks for only the URLs
added since. A 404 is asked for again after 30 seconds. One that stays dead
fails the run; paywalls, redirects and timeouts pass. It never writes the
ledger, so the weekly sweep says it once more if nobody has fixed it.

It covers what the main sweep covers: this term's polls, the issues waves and
Victoria.

## Past terms' links (added 2026-12-31)

The weekly workflow's second job, `past-terms`, runs the script with
`CITATION_CHECK_PAST=1` over every link in the built `cycle-source.json`: polls,
approval, direction, issues and groups. Sites are asked side by side, each one
link at a time. `data/link-health-past.json` lists the dead links only, with the
poll each is on; a dead link that is not on it fails the run. Delete a line, or
the file, to have it said again. NewsBank links are skipped (they open a
library's login), as are archive.org's (it blocked the first sweep after 100
requests, and its captures last), and a site that refuses ten running is left alone, so links to
The Australian and newspapers.com are not judged. Nothing is archived: 3,800 saves
would crowd out this term's.

Last stdout line: `LINK_STATUS {json}` with counts per verdict and the list of
new `gone` and new `moved` entries.

## Verification recipe

- Fixture the wall rules first, offline: a saved News Corp 403 crawler-bot
  page must classify `wall`, not `error` (no `<title>` to lean on — the body
  regex is the detector); a saved News24 `Nocookies` 404 must classify
  `wall`, not `gone`. These are the whole point.
- A genuinely dead URL on a plain host must classify `gone`.
- A known-good redirect (any skynews citation) must classify `moved` with
  `redirects: 3`, `finalUrl` on the `news24.com.au` wall endpoint and
  `hops[0]` on the `news24.com.au` article path — and must NOT be `gone`.
- Run the full sweep once against live: expect ~30 `wall`, 13 `moved`, and
  zero `gone` entries (the three Australia Institute briefs were
  adjudicated — below), and confirm a second immediate run writes nothing
  to `link-health.json`.

## Adjudicated baseline: the three gone Australia Institute briefs

The 2026-09-01 baseline recorded three institute PDFs — citations on YouGov
(2025-10-30, 2026-03-19) and Redbridge (2026-02-12) waves — as `gone`
(404 with or without a Range header, so genuinely absent). Three consecutive
briefs suggested a reorganisation, not individual deletions, and that is
what it was: the institute migrated `wp-content/uploads/…` to
`cdn.australiainstitute.org.au/<YYYY/MM>/<id>/…` on 2026-08-18 (CDN
last-modified headers) without redirects from the old paths.

Adjudicated the same day (the agent proposes; a human disposes): all three
citations were rewritten in `polls.json` to the same filenames on the CDN —
`2025/11/18020544/Aus-Institute-Poll-on-US-Oct25-summary-30102025.pdf`,
`2026/02/18022711/Polling-brief-One-Nation-voters-and-gas-exports-Web.pdf`,
`2026/03/18023552/Aus-Institute-Mar26-poll-summary-20032026-votingintention_GAS.pdf`
— each verified live (200, `application/pdf`) before the edit. The
replacement paths surfaced from the institute's own post pages and WP
media API, not guesses; the canonical CDN copy was preferred over a
Wayback snapshot. The standing `gone` count is now zero; the next `gone`
this ledger ever logs is a genuine regression by construction.

## The Wayback archiving pass (added 2026-10-09)

Detection without a copy is only half the job: a `gone` transition with no
archived page is a citation you can mourn but not repair. (The Galaxy
archive is the post-mortem path — a dead house CAN be rebuilt from the
Wayback CDX, but only from what the crawler happened to catch on its own.)
So the sweep gained a second half: after classification lands, every
ok/wall/moved entry without a wayback stamp is submitted to
`web.archive.org/save/<url>`, and a 2xx/3xx answer (SPN's normal answer is
a redirect to the fresh capture) earns the entry a `wayback: "YYYY-MM-DD"`
stamp in the ledger.

Contract:

- **Off by default; on in CI.** `CITATION_CHECK_WAYBACK` gates it — a bare
  manual sweep never fires 300 saves; the weekly workflow sets it on the
  step.
- **The citation URL goes in, not finalUrl.** Wayback follows whatever
  chain exists today; the capture lands where a reader clicking the link
  would land.
- **Stamps ride the identity tuple**, so the weekly commit-on-change lands
  exactly the new stamps and a quiet week stays byte-identical. Once
  stamped, an entry is never re-saved: old captures don't expire, and
  courtesy is the scarce resource. (The stamps carry-forward lives beside
  the hops one in main() — entries are rebuilt from scratch every run, and
  any new per-entry field must be explicitly carried off `base`; the first
  version of this pass forgot, re-stamped nothing, and re-saved every
  living link every run. test-wayback-save.mjs's pre-stamped case pins it.)
- **Failures are insurance, not evidence.** Budget-capped (30 min
  default), concurrency 3, one retry on 429/5xx/network; a save failure
  never changes an exit class, and an inconclusive (>20% error) sweep
  fires none at all. `LINK_STATUS` carries
  `wayback: {attempted, saved, failed, pending}` only when the pass ran.
- **Resumable by construction**: whatever the budget cuts stays unstamped
  for next week — the mechanism, not any single run, is the backfill. The
  ~300-URL backlog from day one retires over the first couple of runs.
- Walled pages archive as whatever the Wayback crawler sees at that moment
  — honest, since a walled citation serves a walled page to readers too.
- Save latency measured live 2026-10-09: ~5–40 s per URL, so the pass is
  the slow half; the workflow timeout went 25 → 75 min to fit it.

Known edge, deliberately unhandled: a LIVING document that keeps updating
under one URL (Essential's shared disclosure-statement PDF, appended to
each wave) is stamped once and never re-saved, so its capture drifts
behind the live file. Re-saving belongs to a scheduler this watch doesn't
have; if the document rots, the sweep still flags `gone` and the last live
capture stands.

## The availability pre-check (added 2026-10-12)

Anonymous SPN saves throttle hard (~80% of attempts; 31 of 180 saved on
the 2026-10-12 sweep), so save-only backfill converged in months, not
runs. But this archive cites *published* coverage other people wanted
archived too: before spending a save, the pass now asks
`archive.org/wayback/available?url=<url>` whether a capture already
exists — one cheap JSON call, no submission budget at all.

A capture counts only if it is a copy of *this* content:

- `available === true` with a 14-digit timestamp and a 2xx capture
  `status`;
- and, when the URL is cited by a dated row (a wave's
  `url`/`releaseUrl`/`methodUrl`/`tablesUrl`, an issues/direction row,
  a vic row), the capture's timestamp must sit at or after the
  **earliest citing date** across the census — anyone's capture of the
  page as it stood when we cited it. Undated hub links
  (`site`/`releaseHub`) carry no floor: any capture counts.

A hit stamps the capture's *own* date (so the display layer's dated
playback URL lands exactly on the live capture) and spends no save. A
miss, a stale capture, or the API being down (one retry, tallied) falls
through to the usual save, never blocks it. The tally gains `existing`
beside `{attempted, saved, failed, pending}`; a run where archive.org
found the copies reads `existing` in the dozens and `saved` near zero.
Off only when `CITATION_CHECK_WAYBACK_AVAIL=0` (the fixture suites pin
it so their save stubs never see the pre-check);
`CITATION_CHECK_WAYBACK_AVAIL_BASE` points the call at a fixture.
Pinned by `test-wayback-save.mjs`'s `availability pre-check` battery.

## The display half: archived-copy fallbacks (added 2026-10-12)

Detection and stamping now meet in the ledger, so the ledger feeds the
page. `gen-data.mjs` §6a loads `data/link-health.json` (optional at
build; a clone without it builds the links as before) and
`waybackAnnotate()` marks each emitted link in `linksOf`:

- stamped **and** failing (`wall`/`moved`/`gone`) → `l.wb` =
  `/web/<yyyymmdd>/<url>` (the dated playback URL, resolving to the
  very capture the pass secured) + a title naming the capture date;
- failing but **unstamped** → `l.wb` = `/web/2/<url>` (archive.org's
  latest-capture form) + a hedged "latest capture it holds, if any"
  title — the fallback is offered wherever the live link can fail the
  reader, not only where the backlog has retired;
- `ok`/`error`/unledgered/pending links earn nothing.

`rdPollLinks` (rd-polls.jsx — one renderer, both poll-detail homes)
emits a muted twin after any annotated link: "Archived copy" ↗ with the
title as its tooltip, styled `body.rd .rd-link-arch` in rd.css. Net
effect at ship: ~60 of 322 ledgered citations show the twin — 54
walled, 4 moved, 3 gone — and every fresh stamp deepens a fallback that
already exists for every failing link on the page.
