# auspol-tracker — repo orientation for Matilda

`README.md` is the short map of the repo: folders, datasets and what writes
each, and the commonest jobs. These are the long notes. Much of what follows,
and most of `.matilda/skills/`, was written for the previous design at `/old/`
and the Victorian edition at `/vic/`. Both were frozen on 23 Dec 2026 and
their code removed: see `.build/docs/frozen-pages.md`. A note that names
`template.html`, an `rd-*.jsx` file, `rd.css`, `.build/retro/`, `vic-watch` or
a hashed asset (`73de0c58`, `d1a1d215`, `a11e1559`, `08b413e7`) means that
code. The live site is `.build/dawn/`.

## Layout

- `.build/dawn/` — the site's renderer. `build.mjs` writes the root
  `index.html`, its `PAGE_DESC` page family, and the `noindex` 404 page (not
  in the sitemap or `SHELL_PAGES`); `copy.mjs` writes the data-derived heads;
  `.build/data-step/write-live.mjs` supplies its required assets. The shared
  `site-card.json` supplies share-card metadata. A data or render failure
  stops the build rather than retaining a stale site. All of its pages are
  GENERATED: never hand-edit one.
  Page design default: panels that snap, one screen each (see PRODUCT.md,
  Design Defaults).
- `.build/newtracker/` — the full build and the data pipeline:
  - `gen-data.mjs` — runs `.build/data-step/*.mjs`, one file a topic, in
    order. The aggregation estimator is in `averages.mjs`. "gen-data §N" and
    line numbers in notes written before 23 Dec 2026 mean the one file those
    were cut from
  - `build.mjs` — builder; rebuild with `node .build/newtracker/build.mjs`.
    It checks the data, works out the figures, writes the shared site files
    (header, favicon, share card, feed, sitemap), then runs the Dawn build
  - `validate.mjs` — validation: `node .build/newtracker/validate.mjs`
    (errors are repeated after the documented-exceptions block — CI keeps
    log tails, where ~270 exception lines had pushed ERRORS out of view)
  - `render-card.mjs` — og:share card redraw (needs `puppeteer-core` +
    `CHROME` env)
- `data/polls.json` — canonical poll rows. The extractors write it; hand-edit
  only a poll no extractor can reach or a wrong figure, by the steps in
  `.build/docs/polls.md`, then run `node .build/newtracker/validate.mjs`
- `data/vic-polls.json` — the Victorian polls to the election of 28 Nov 2026,
  which the seat models read through `.build/vic/to-main-schema.mjs`.
- `.build/extract-*.mjs` + `.build/*-updater.sh` — pollster extractors and
  their scheduled pipelines. GitHub Actions runs them: `poll-agent.yml`
  (reusable) driven by fifteen caller workflows (eleven houses — Roy
  Morgan's, SEC Newgate's and EMRS (Tas)'s included — plus the crosstabs,
  sample-size, Poll Bludger fallback and daily Ipsos jobs);
  `coverage-check.yml` is the gap watchdog whose failure emails a
  missing-poll alert. Local launchd jobs mirror these as backup.
  - Writers queue PER HOUSE (`writers-<house>`), never in one shared group:
    GitHub keeps one pending run per group and cancels the rest, which cost
    29 runs in Sep 2026 under the old `main-writers` group. Cross-house push
    races are `push_main`'s job (`.build/git-push-main.sh`): the rebase
    rebuilds generated files instead of merging them, and a data conflict
    re-runs the wrapper once. `test-push-main.mjs` races two clones through
    it. Every writer — new ones included — pushes through `push_main`, and
    commits the generated files by the shared `SITE_FILES` list defined
    beside `refresh_site` (add a new generated file there, once). push_main
    refuses to push a torn tree (2026-10-31): refresh_site's check-asset-refs
    worktree check can't see `git add assets/` carrying DELETIONS whose
    pages rode the same commit unchanged — a sibling rebuild in this
    checkout swept the live late-css/public-opinion hashes and the vic
    commit's staging shipped the deletion, 404ing the Now page's late
    styles live. `push_main_torn_guard` now audits HEAD's own tree
    (check-asset-refs --tree) before every push; build.mjs's hashed-asset
    sweeps never delete a file HEAD's documents reference; both plus the
    npm-test pin (test-asset-refs.mjs) share `.build/asset-refs.mjs`, which
    finds loader-config refs (window.AP_LATE et al.) an attribute scan
    misses.
  - A run that fails because the pollster was down or walled, or that lost
    a push race twice, ends GREEN with a warning (`.build/classify-failure.mjs`);
    `.build/transient-streak.sh` turns it red only after 12h of that, and
    only then does agent-repair see it. The watchdogs use the same script
    for their "inconclusive" verdicts (`STREAK_KIND=inconclusive`): a
    site-check class 1 that lasts 12h, or a coverage class 1 on a third
    straight day (coverage-check's `blind` job — an email, not repair
    work), goes red. Both watchdogs sat green and blind for 12–19 days in
    Sep 2026. Callers grant `actions: read` for the
    streak check — the caller's `permissions:` is the ceiling for
    poll-agent's job (`test-workflows.mjs` pins it).
  - The cron block between `# tune-schedules:begin/end` in each caller is
    GENERATED: `.build/tune-schedules.mjs` measures every house's weekday
    and release hours from the `published` clock times in polls.json and
    rewrites it (`--apply`; `--check` for drift); `schedule-tune.yml` runs
    it after every updater completes and weekly for the DST offset, pushing
    under the `SCHEDULE_TUNER_TOKEN` PAT (GITHUB_TOKEN can't touch workflow
    files; the weekly run warns three weeks before it expires). Recipes
    beyond the dense comb: `slip` (a lighter every-20-min comb the day
    after the habit day — Roy Morgan and Resolve, whose releases
    sometimes slip a day) and `medianComb` (DemosAU's daily comb over
    Capital Brief's filing minutes). Never
    hand-edit inside the markers — change the recipe in the script.
  - GitHub's cron ran those blocks 2–5h late at the median in Sep 2026. The
    tuner also writes `.build/dispatch-clock/schedule.json` (the same slots,
    Sydney wall-clock), which the Cloudflare Worker in `.build/dispatch-clock/`
    turns into on-time `workflow_dispatch` runs — live since 2026-09-24
    (README there). The cron blocks stay as the backup, and
    `.build/dispatch-clock/served.mjs` keeps both honest: poll-agent's
    `clock` job skips a cron run's update when the clock already served
    every slot of its cron line (any doubt runs it), and coverage-check's
    heartbeat job goes red when under half the clock's slots in 24h were
    dispatched (its token is a PAT that will expire). The table's
    `generatedAt` gates what the heartbeat judges, so a retune can't
    masquerade as a day of misses; the Worker's table read is retried
    in-tick; and the FIXED_SLOTS ledgers' own cron lines ride the current
    offset behind `tune-fixed` markers the tuner rewrites.
  - The launchd jobs run in their own clone,
    `~/Library/Application Support/auspol-agents/repo` — never in this
    checkout, whose edits made them refuse 51 of ~148 slots in Sep 2026. Its
    `.build/logs` links here. `bash .build/install-launchd.sh` installs or
    updates the clone, run.sh (tracked as `.build/launchd/run.sh`), the
    shims and the plists; `--check` reports drift. run.sh runs the Node
    major `.nvmrc` pins, as CI does (Homebrew's keg-only `node@<major>`;
    `--check` flags it when that isn't installed). The ONE exception is
    `worktree-sweep` (`.build/worktree-sweep.sh`, Sundays 04:45 via the
    installer): it deliberately runs in THIS checkout, not the clone — it
    removes abandoned worktrees (clean + fully merged into origin/main +
    idle ≥2d + not detached) and merged `worktree-*` branch husks, 1.16GB
    of which had accumulated in five days of Oct 2026 before anyone swept
    (dry-run default, `--apply` to act; test-worktree-sweep.mjs).
- `.build/extract-pollbludger.mjs` + `pollbludger-updater.sh` +
  `pollbludger-fallback.yml` — the LAST-RESORT poll agent. Reads
  BludgerTrack's poll-data feed (pollbludger.net …/xml/current.xml) four
  times a day and files any wave missing from `polls[]` for 18h+ as a
  PROVISIONAL row in `data/polls.json`'s `fallbackPolls` array — never into
  `polls[]` (extractors dedupe against it and never overwrite). gen-data
  merges unshadowed rows into the page marked provisional; validate.mjs
  check 12 gates the array; the agent prunes a row once the house's real
  one lands. To keep a feed wave out, list its feed Id in
  `.build/pollbludger-src/ignore.json` with a reason. It also files leader
  SATISFACTION splits (`fallbackApproval`, from the feed's <leaders> table,
  independent of the VI row — a cloud-landed YouGov row has none) for
  non-favourability houses; never preferred-PM. The coverage doctor
  knows about these rows: a witness-listed wave the fallback has on the
  page is class 3 (green, warning + deduped ci-alert issue), not class 2.
- WAVE ADJUDICATION (LLM, CI-only): the two judgement calls the Roy Morgan
  and Poll Bludger extractors used to punt (RM's same-week double releases
  and figure-diverging reissues; PB's in-grace pending waves and
  near-canonical mismatches) are CASES the extractor emits under
  `--adjudicate` instead of answering alone. Case/decision shapes, the
  vote constants (RM_DOUBLE_DAYS=4, RM_REISSUE_PT=0.5, PB_MISMATCH_PT=1.0),
  validateCases and the caseJson evidence-size cap (a case too big to
  judge stays deterministic that run) live in
  `.build/adjudicate-cases.mjs`; the extractors gate emission on the
  constants + size cap, and adjudicate.mjs owns verdict validation (an
  extractor trusts a --decisions file because only validated verdicts are
  ever handed to it). The wrapper then runs `.build/adjudicate.mjs` — one
  pinned matilda CLI call with NO tool surface (no --yolo; shell/write/
  edit excluded — the evidence bundle is complete and the job holds a
  contents:write credential), ≤5 cases, evidence-only JSON (figures are
  POISON_KEYS, never routing answers), invalid emission = deterministic
  no-op, always exit 0 — and re-runs the extractor with `--decisions`.
  Terminal verdicts and anti-spam `asked` marks persist in each house's
  committed `<house>-src/adjudicated.json` ledger (the wrapper pushes a
  ledger-only commit when nothing else changed). A PB row filed by a
  distinct_wave verdict records `against: <canonical-date>` so the prune
  keeps it beside exactly that row but still prunes it when the house's
  real row lands. RM reissue `heal_absent` may fill ONLY
  tpp_flows/undecided/published/sample on an existing row — a figure
  correction is escalate (= nothing; repair-agent or human work).
  poll-agent.yml passes `MATILDA_API_KEY`; without it (forks, PRs, the
  laptop launchd copies) every case is skipped and the extractors behave
  exactly as before. Pinned by `test-adjudicate.mjs`.
- LLM READERS (cite-then-verify; shipped 2026-10-04/05 by a second
  agent): where a source's figures defeat a regex parser, the FILING
  path runs Matilda — but Matilda never supplies a number the pipeline
  keeps. `.build/<house>-read-prompt.md` has the model cite, per figure,
  the paragraph (or OCR line) and the exact words;
  `.build/<house>-read.mjs` keeps a figure only if (1) the quote is
  verbatim in the cited text, (2) the figure is among the quote's
  numbers, (3) the sentence — or the one before, for a pronoun — names
  what it measures (never an issue-rating sentence, never the
  three-way PPM for the two-way), and (4) the printed change it reports
  reconciles with the PREVIOUS committed wave ("fell from 29 to 27",
  OCR'd "(+1)" brackets); arithmetic checks (sat−dis = net, Σ ≤ 100)
  run behind. An unverified figure files NOTHING — the deterministic
  path (regex parser, house PDF, exit-3 hand-entry prompt) continues as
  before. `.build/matilda-json.mjs` is the shared call: the CLI on PATH,
  else the pinned package where MATILDA_API_KEY is set, one retry;
  unavailable → deterministic fallback, never a hard dependency. Houses:
  - NEWSPOLL — `newspoll-read.mjs` (+`test-newspoll-read.mjs`), used for
    stories on a wave not yet on the site, ≤6 reads a run, publisher
    first, readings cached in `newspoll-src/readings/`; the regex parser
    still supplies date window and sample and is the whole fallback
    (no CLI, or `NP_READER=regex`), and the merge, Infogram and
    cross-outlet guards stand unchanged behind it. Backtest Jul
    2025–Sep 2026: verified figures 174 right / 0 wrong (regex: 95/34).
    The laptop job reads The Australian through the user's Chrome
    (newspoll-updater.sh sets NEWSIE_CHROME=1); the topic page — free
    headlines behind the same cookie check as News24's — reads through
    `fetchWithCookies`, and committed-wave stories are skipped, so a
    quiet laptop run opens no Chrome tabs.
  - DEMOSAU — `demosau-read.mjs` (+`test-demosau-read.mjs`): the Capital
    Brief article (free text, ~18h before DemosAU's methodology PDF)
    FILES the wave when all five primaries reconcile with the previous
    wave (every primary needs the quoted change, or a second verbatim
    quote's change phrase; prose alone never files a figure). The row
    carries `fieldworkPending: true` with a provisional window
    (CB_FIELD_LAG/CB_FIELD_SPAN = the Jul–Sep release habit) that places
    it on the charts and in the headline — every visible fieldwork
    label instead says "TBC", linked to the house's
    methodology-statements page (gen-data §6 emits fieldPending/fieldUrl
    on individualPolls and pollsterTable); ONLY the masthead's phone
    compact line sheds the word (user call 2026-10-12: the short form
    leaves TBC out; the big-screen meta block keeps it, linked) — and
    `samplePending: true`
    when the article states no n. When the PDF lands the match writes
    the real window and sample IN PLACE and drops the flags
    (status.fieldworkFilled). validate.mjs excuses `fieldwork-pending`
    and FAILS the flag on a row that already has its methodUrl. The
    quarterly MRP runs in the same Capital Brief section with its changes
    on the previous MRP: an article that says it is an MRP reconciles with
    the previous `DemosAU (MRP)` row and files as one (2026-10-12), its
    window the months it states (`fieldworkOf`; the window is what keeps it
    out of the aggregates via reusesWaves). Follow-up pieces within
    FOLLOWUP_DAYS of the newest release that state no figures, or only
    figures on file, are set aside (status.cb_followups), not prompted;
    demosau-updater.sh commits their cached readings so later slots don't
    re-ask Matilda. Rules: planCapitalBrief. Such an MRP row then waits
    for its report: the hourly sweep runs for it (demosau-pending.mjs), and
    the extractor also asks DemosAU's WordPress media library for MRP PDFs
    (May–Jul 2026's report never reached the methodology index); a match
    writes the report's fieldwork and its seat projection
    (demosau-seats.mjs reads both report layouts, + test-demosau-seats.mjs).
    The match also links the PDF (methodUrl, and releaseUrl if none); while
    it waits, DemosAU's own write-up (found via the site's posts API, must
    name the MRP and state the row's ALP/L-NP/ON figures) becomes its
    releaseUrl, "DemosAU's release". MRPs that reuse the house's waves get
    their own Latest polls row beside the house's (gen-data §7, 2026-10-12).
  - REDBRIDGE/ACCENT — `extract-redbridge-afr.mjs` (+`test-redbridge-afr.mjs`,
    `.build/ocr-image.swift`): AFR's Sunday 18:00 article, 4–6 days
    before Accent's PDF; the key figures (Coalition primary, Other, the
    ALP-v-Coalition 2PPs) exist only as pixels in the chart image.
    Images are read by macOS Vision OCR (compiled on demand; at 1600px —
    at 960 it once read "9 (0)" as "90"; a lone "O" is a zero). Matilda
    names WHICH OCR LINE holds each figure; a headline figure is kept
    only if its printed bracketed change reconciles with the previous
    committed wave — a printed change that does NOT reconcile rejects
    outright (leader figures and the ALP-v-ON 2PP may instead be backed
    by a prose sentence stating the same number; primaries and the
    ALP-v-Coalition 2PPs may not). Filing then needs all five primaries
    plus the respondent 2PP verified AND extract-redbridge.mjs's own
    guardNewWave (RB_LIB lib mode — the healer's import pattern);
    anything less files nothing and the Accent PDF fills the wave as
    before (its pass matches the wave, verifies field by field, and
    firstSight-fills tpp_flows, favourability detail and missing leader
    rows). Settled articles sit in `redbridge-src/afr-seen.json` so
    slots don't reopen them. In CI (2026-10-05): a ~1s Ubuntu `afr-gate`
    job (`--discover-only`) starts the `afr` job's macos-15 runner only
    when a story is pending — poll-agent.yml gained a pinned `runner`
    input for this (default ubuntu-24.04; test-workflows pins both
    labels) — and `redbridge-afr-updater.sh` runs the usual
    discover → chart → validate → build → push_main path. The laptop job
    stays installed; whichever files first wins, the other finds the
    wave committed.
- `.build/extract-essential-report.mjs` runs a PREFLIGHT before its crawl:
  the REST listings' (id, modified) pairs are hashed into
  `.build/essential-src/site-fingerprint.json` (committed by the wrapper);
  the crawl runs only when that moved, the newest report is under 3 days
  old, or `--force`. Since 2026-10-05 the crawl is INCREMENTAL: the
  fingerprint keeps every page's `modified`, and a crawl re-reads only the
  pages that moved plus reports inside RECENT_REPORT_DAYS (3d — a
  Flourish chart can fill after the post); the merge is a union, so rows
  from unre-read pages stand. A quiet or release-night run now takes
  seconds, not the ~10-minute full crawl of ~1,050 pages every run used
  to cost (its long writers-queue holds got other houses' runs
  cancelled). A FULL crawl still runs on `--force`, with no per-page
  record, or when the last one is FULL_EVERY_DAYS (7) old — the net for
  a Flourish chart edited on a page whose `modified` never moved.
  Status: `crawl: "full" | "incremental" | "skipped"`.
- `.build/extract-roymorgan-demo.mjs` + `rm-demo-parse.mjs` — Roy Morgan's
  demographic tables machine reader (2026-10-09): the fortnightly releases
  began carrying "Primary Vote by State" / "Primary Vote by CITY/COUNTRY"
  table PNGs with finding 10363 (29 Sep 2026), figures that exist ONLY as
  pixels (the PDF they came from is a private S3 object). The reader OCRs
  them with macOS Vision (`.build/ocr-image.swift`, scale 3 + `fast`:
  native scale drops figure cells, `.accurate` wedges), writes
  `data/roymorgan-demo.json`, and `demographics.mjs` merges its waves
  beneath ROYMORGAN_DEMO's hand-entered keys (a hand-entered date always
  wins — 10363's own wave stays hand-owned because the OCR provably drops
  its Vic Independents/Others "9"; a dropped cell is a GUARD, never
  completed from the row sum). Machine-filed waves are re-read from their
  recorded image URLs every run (drift = guard, never a rewrite), and
  hand-owned waves get a read-only cell-by-cell recon (disagreements
  surface as RMD_NOTE lines). Filing needs the whole-wave gate: no dropped
  or colliding cells, every state/group column sums ≈100±1, and the city
  table's printed TOTAL column equals the poll row's primaries.
  "Independents/Others" rides the poll row's `ind` (row.oth is null); the
  city table files as the `location` dim with its printed group names, the
  release content comes from the VI extractor's committed findings cache
  (read-only here; live fetch when a healer-filed row has none, and —
  since the 2026-10-10 hardening — when the cache is corrupt: noted and
  re-fetched live once, never re-read silently run after run; a
  contentless read is a note and a next-run retry, never a none-mark),
  and a release with no caption is remembered in the store's `none` so
  the slot doesn't re-check it every run — but a caption paired with an
  <img> the parser can't resolve to a .png is a GUARD (the layout
  shifted; a none-mark there would blind the wave for good), a wave
  filing off ONE resolved table is noted with its partner's cross-checks
  vacated, and the store's own shape is validated at load (a drifted
  data/roymorgan-demo.json guards rather than being silently reset and
  rewritten; the OCR temp dir is swept at every exit). macOS-only — any
  other platform
  notes and exits 0 changed:false, so the CI twin of roymorgan-updater.sh
  is unaffected; the wrapper runs the pass warn-only (a guard trip never
  blocks the poll pipeline) before its changed:false early-exit and
  commits a moved demo store with the poll files, or alone via
  validate+rebuild on a quiet fortnight. Pinned by test-roymorgan-demo.mjs
  (the committed OCR reads of 10363's two tables are the oracles);
  demo-watch.mjs's (c) reminder is now the backstop for a reader guard
  trip or a table shape the agent doesn't read (country tables stay
  hand-entry).
- Wikipedia's federal polling table is read by TWO scripts — `check-coverage`
  (dates only) and `extract-news24` (YouGov's News24-only waves). Its layout
  changed on 2026-09-11 (rowspan data-cell dates; IND+OTH merged into one
  "Others" cell split by an {{efn}} footnote) and both went silently blind
  for twelve days. Both now read either layout, pinned by
  `test-coverage.mjs` and `test-news24-wiki.mjs`; a future change is fixed
  in the parser AND pinned with a new fixture form.
  check-coverage also reads the table's PLAIN-TEXT firm cells (DemosAU's
  and RedBridge/Accent's rows are unlinked) to gap-check those houses,
  and emits every name it cannot map as FIRST_CONTACT {json} +
  status.first_contact — ALWAYS unfiltered; detection, never a decision.
- FIRST CONTACT, when a pollster canon has never seen appears on the
  witness table: the daily `first-contact.yml` gate is the decision
  layer. `node .build/first-contact.mjs pick` drops names the committed
  `.build/first-contact-seen.json` already records and any shell-hostile
  name (those get a deduped ci-alert instead), caps a run at three,
  records the fired ones `pending`, and pushes that file via push_main —
  the fire-once memory (repair-gate's 3-sessions-a-day breaker guards
  the spend). One credential-free `contact/<name>-<runid>` branch per
  name, sequential: the agent (`.build/first-contact-prompt.md`, modelled
  on the Newspoll filer's) studies the house, imports every corroborable
  current-cycle wave (adding its pollsterRules entry and check-coverage
  HOUSE alias so validate and the watchdog accept it), and leaves an
  UNWIRED `extract-<house>.mjs` prototype plus a scout report in
  `.build/first-contact-reports/`; the workflow pushes the branch and
  files the review-request ci-alert, and merging flips the verdict to
  `imported`. Nothing filed → `attempted` + ci-alert; retrying or
  closing out is a human edit of the seen file (`ignore` verb to close),
  never a refire. Pinning the deterministic pipeline afterwards (the
  extractor + updater + plist + workflow + repair-prompt kit, modelled
  on Spectre's a584829) is human work — agent as scaffolding, not
  permanent infrastructure.
- `news24-update.yml` (2026-09-22) runs the YouGov updater in the cloud.
  News24's "Nocookies" wall is an Akamai COOKIE-CHECK redirect (a 302 to
  /remote/check_cookie.html that sets a cookie and redirects back), passed
  since 2026-10-05 by `fetchWithCookies` in `extract-common.mjs` (a
  per-call cookie jar + manual redirects — `test-fetch-cookies.mjs`);
  Chrome stays the fallback (off under GITHUB_ACTIONS), and the launchd
  job with Chrome upgrades News24-only rows in place later. Discovery no
  longer waits on Wikipedia either: `pulseWaves()` reads News24's own
  Pulse topic page and a story whose Infogram embeds carry voting
  intention plus a fieldwork window becomes a wave through the same
  merge, enrichment, cross-checks and guard as a Wikipedia-found one. A
  wave whose article states no sample files with `samplePending`;
  `extract-sampleeff.mjs` fills n from YouGov's APC methodology
  statement — the only authority for YouGov samples (no Wikipedia or
  prose stand-in).
- `.github/workflows/agent-repair.yml` — the CENTRAL Matilda repair agent.
  A watched workflow failing on main triggers it (workflow_run); tests,
  site-check, newspoll-watch, citation-check and schedule-tune are
  deliberately unwatched. Four jobs (report added 2026-10-13):
  - `gate` maps the workflow to a house prompt (`.build/*-repair-prompt.md`;
    generic `.build/agent-repair-prompt.md` fallback), skips failures that
    are not repair work (coverage-check's heartbeat), and runs the circuit
    breaker `.build/repair-gate.sh` — 3 agent SESSIONS per workflow per 24h,
    counted from runs whose `repair` job actually ran (it used to count the
    ~150 skipped runs a day and stayed shut).
  - `repair` runs headless Matilda with a read-only token and no git
    credentials (retried once on a non-zero exit — np-score's 2026-10-12
    context overflow showed a transient can kill a session mid-diagnosis),
    and hands its commits over as a git bundle artifact. Its full report is
    teed to `.build/agent-repair-report.txt` and leaves as the
    repair-report artifact.
  - `report` fires when the agent ran but no commits will be pushed (crash
    or can't-fix verdict) and files the report as a deduped ci-alert issue
    ("Repair diagnosis: <wf>") — before this, a crashed agent took its
    whole diagnosis down with the CI log and a human re-diagnosed by hand.
  - `publish`, on a fresh runner, applies the gate — forbidden paths
    (`.github/`, manifests, CNAME, the clock, the laptop installer, and the
    repair machinery itself), syntax checks, validate.mjs — then discards
    every generated file the commits carry, rebuilds the site from the
    repaired sources, and pushes through `push_main` (scripts taken from
    main, not the agent's tree). `.build/alert-issue.sh` files deduped
    ci-alert issues when it blocks; `.build/resolve-alerts.sh`
    (coverage-check's daily `alerts` job) closes them once the workflow has
    run green since. This repo blocks Actions from opening PRs, so nothing
    here — nor newspoll-watch's filer, which pushes a `repair/` branch and
    files a review-request issue — can open one.
- `.github/workflows/healer.yml` + `.build/healer.mjs` — the LAYOUT HEALER,
  wave-level first aid for the exit-2 failure class (page fetched fine,
  anchors gone — the 12-day Wikipedia blindness of Sep 2026). agent-repair
  fixes the parser CODE over hours; the healer stands in for the DATA in
  the same slot, for `roymorgan-update` and `news24-update` (v1 houses).
  Its `gate` reuses classify-failure.mjs on the failed run's log and only
  an exit-2 guard trip passes — transients and races are never healer work
  — and it stands down while an unreviewed `repair/healer-<house>-*` branch
  exists. Its `file` job re-fetches the source into
  `.build/healer-src/evidence/` (gitignored; the manifest records the
  house's existing (pollster, date) list so the agent needs no shell),
  runs a headless session in the adjudicator's exact posture
  (`--exclude-tools shell,write,edit`, no `--yolo`, no git credentials) —
  the model reads the evidence and its FINAL MESSAGE is the JSON filing,
  which the workflow redirects into `.build/healer-out/<house>.json` —
  then `healer.mjs --accept` decides: the house's OWN guard functions
  (imported from the extractor — RM_LIB/N24_LIB lib modes, never a
  weakened check), (pollster, date) dedupe, the faithfulness firewall
  (every figure verbatim AND token-bounded in the fetched text — "152%"
  never vouches for 52), and for the wiki house the extractor's own
  MAX_WIKI_ADDS new-wave cap (the healer can't file the overflow the
  extractor refused). Accepted rows get extractor-parity sidecars and a
  run proof in `.build/healer-src/*-proof.json`, then the normal
  validate+build path commits row + proof + SITE_FILES on the review
  branch — a pre-accept `git checkout` restores the wave-touching data
  paths to HEAD first, and the push step re-checks the branch doesn't
  exist yet (a re-run of the same healer run generates the same branch
  name, so without the check it would re-push the filing). The
  alert-issue.sh call files the deduped review issue. A merged healer row
  IS the canonical one (no provisional stamp), which is why it waits on a
  human — and the fixed extractor dedupes by pollster+date if agent-repair
  lands first. Pinned
  by `test-healer.mjs`; healer.yml's own watch list is pinned by
  `test-workflows.mjs` and it is NOT in agent-repair's (no repairs of
  repairs).
- The Snapshot's "The issues" panel (before Undecided): what voters say
  matters and which party they think is best on each issue.
  `.build/issues.mjs` (readers in `issues-parse.mjs`, pinned by
  `test-issues.mjs`) writes `data/issues.json` from RedBridge's report text
  (salience "rank your top 3" of 14, summary tables from April 2026 which
  also reprint the month before; earlier months from each issue's table by
  group; best party on 6–9 issues), Resolve's `party_attributes` rows in
  `data/resolve-political-monitor.csv` (monthly since 2021; One Nation an
  option from July 2026 – that month's rows count it twice and the reader
  subtracts it), YouGov's occasional News24 Pulse "best at handling"
  chart, DemosAU's one "trust more to handle" table (Feb 2026, 12 issues,
  read from its cached report text; its updater runs issues.mjs so a repeat
  joins with the wave), and Ipsos's Issues Monitor (monthly since Dec 2025: all 19 issues
  "pick three facing Australia", best party on the month's five top issues,
  One Nation an option from June 2026; `.build/extract-ipsos.mjs` caches
  the national reports and methodology statements as text in
  `.build/ipsos-src/`, fetched daily by `ipsos-update.yml`
  (`.build/ipsos-updater.sh`) and again by the daily crosstabs run. No
  voting intention, so deliberately not on Next expected polls).
  gen-data §7h pools ownership only as Labor/Coalition/One Nation shares
  of those naming one of the three (the one part every house's question
  shares), six-week window, each house's lean removed by houseEffectsFor
  (estimable since Ipsos made a third regular house; shrunk, so small at
  first). Salience pools RedBridge and Ipsos, each wave moved half the
  pair's measured gap toward the other (pairLeanFor: their wording sets
  them a steady distance apart – RedBridge ~14 points higher on health);
  salience-by-group, and its all-voters row, are RedBridge alone. DemosAU
  and Spectre ask salience too but aren't pooled (Info cites them as
  checks). The RedBridge, Resolve and News24 updaters run issues.mjs
  (refresh_crosstabs), the daily Ipsos run does whenever it caches a new
  file (failing, once, on a new report that doesn't read), and the daily
  crosstabs run fails on a stale wave, an unmapped label, or Ipsos quiet
  for 90 days. See the
  auspol-issues-panel skill.
- Pre-1987 past-cycle leadership lines come from The Bulletin's Morgan
  Gallup column (harvest → extract → assimilate scripts named
  `*-bulletin-gallup.mjs`; CSV `data/bulletin-leader-approval.csv`; rows
  land in `cycleApproval.1972…1983` as firm "Morgan Gallup", the 1984 term
  from Newspoll). The Trove SPA's public client key rotates — re-capture per
  the harvester header when the search API 401s.
- `assets/<hash>.js` — compiled asset layers (regenerated by the build)
- EXTERNAL SEAT-MODEL SNAPSHOTS — `data/external-seat-models.json` (generated by
  `.build/external-seat-models.mjs --apply`; sourced manual history is the only
  exception to hand-editing, and existing values must never be rewritten without
  fresh source evidence) records one successful daily observation per model/projection
  per Sydney day, keyed by `day` with the older `week` kept for compatibility.
  Collection time stays apart from the publisher's model/input dates, and means,
  medians, favoured-seat and scenario outputs stay distinct. `sydneyDay`
  uses the dispatch clock's Australia/Sydney zone, including DST, and
  same-day reruns de-dupe only their own observation. Source definitions
  and pure readers are `.build/external-seat-model-readers.mjs`; schema,
  normalisation and daily merging are `external-seat-model-lib.mjs`, with
  live-text fixtures in `.build/external-seat-model-fixtures/` and
  `.build/test-external-seat-models.mjs`. Manual 6 News history carries
  `proof.method: user-transcribed`, proof URLs and `independentImageVerified`
  only where the full published graphic actually matched. (`proof.note`
  explains a source correction.) Its `health.lastHandEntry` survives later
  automated failures via the merge's `...before`; an unmodified OCR error in
  `health.error` isn't erased or mistaken for a successful automated read.
  `.github/workflows/external-models-update.yml` runs daily at 00:00 Sydney
  through the Cloudflare dispatch clock (`FIXED_SLOTS` in tune-schedules.mjs,
  generated schedule.json; its generated UTC Cron twin is the backup) on Ubuntu
  24.04, using `.build/external-models-updater.sh`. It carries dataset+health only;
  Chromium path selection includes the CI Linux binaries. `sourceSupportedOn`
  leaves the macOS-only 6 News reader out of the cloud run (reported
  `MODEL_STATUS.manualOnly`, not a failed capture or a fake reading), so its sourced
  manual history survives instead of forcing a laptop dependency or OCR bypass.
  No refresh_site because this research store is deliberately not a UI. A failed
  source keeps its prior snapshot and its health error — healthy sources still
  publish — but the wrapper fails visibly for agent-repair (prompt:
  `external-models-repair-prompt.md`). DemosAU is read from the committed
  canonical MRP row (built by demosau-seats.mjs), not a second seat estimate.
  Poliwave reads its licenced `/api/v1/projections/au/gen` endpoint via
  `poliwave-api.mjs`, with `POLIWAVE_API_KEY` injected by poll-agent only as a
  Bearer header — never a URL, logged value or committed credential. Preserve
  its returned party totals, simulation mean/range, version and attribution/page;
  `version.builtAt` is the model's date, not the collection date. Do NOT substitute
  historical-result endpoints or try CAPTCHA/token workarounds if the key is
  unavailable. There is no per-seat result or underlying scenario export in the
  store. The remaining 6 News native OCR issue is recorded separately, and all
  six user-sourced snapshots are preserved; never residual seat arithmetic or
  LLM-supplied numbers. Native source evidence is never silently reset when
  parsing fails.
  The LaunchAgent `local.auspol.external-models` is the laptop backup, weekly
  Tuesday 05:37 laptop time through the managed agent clone
  (`.build/local.auspol.external-models.plist`, installed by
  `.build/install-launchd.sh`, checked with `--check`).  It uses the same
  wrapper and `push_main` path; its real log is `.build/logs/external-models.log`.
  Uninstall with `launchctl bootout gui/$(id -u)/local.auspol.external-models && rm ~/Library/LaunchAgents/local.auspol.external-models.plist`.

## Skills

Domain knowledge lives in `.matilda/skills/auto-skill-*/SKILL.md` — read the
relevant one before touching an area. Most load-bearing:

- `auto-skill-auspol-build-pipeline` — build system map
- `auto-skill-roymorgan-release-extraction` — Roy Morgan extractor internals
- `auto-skill-launchd-scheduled-data-pipeline` — scheduled-job conventions
- `auto-skill-shared-repo-concurrency` — multiple sessions share this repo;
  verify git state before staging/committing
- `.claude/skills/pollster-sources/SKILL.md` — who published each pollster's
  polls and where to read them (`data/pollster-sources.csv`); check it before
  looking for a poll's original report

## Rules

1. Never hand-edit the Dawn root or its generated page directories — edit
   sources, rebuild, review the diff. `old/` and `vic/` are frozen: leave them.
2. Run `node .build/newtracker/validate.mjs` before committing data changes.
3. Never weaken extractor guard checks.
4. Pollster copy/methodology text often lives in 2–4 places that must move
   together — check the relevant skill before editing copy.
5. The previous design is frozen and its code removed
   (`.build/docs/frozen-pages.md`): make no copy, layout or data change to it.
6. An LLM may LOCATE evidence but never supply a figure on the filing
   path: every number it touches is re-read from the cited text and
   verified deterministically before it can land (see LLM READERS);
   weakening that verification IS weakening a guard check (rule 3).
7. For work you implement and own in this repo, once the change's relevant
   verification passes, commit only the reviewed, owned paths and push
   directly to `origin/main` without asking for further confirmation
   (standing user authorisation, 2026-12-21; an explicit no-push request
   overrides it). Before staging, inspect git state and never sweep up
   sibling WIP or pre-staged work. Stop and report failed tests or ambiguous
   ownership. Never force-push. If origin has advanced, integrate or re-apply
   your commit onto the latest `origin/main`, regenerate affected outputs,
   rerun the affected verification, then push again; verify `origin/main`
   contains the commit before reporting success. Full `npm test` remains a
   CI check and a local check for cross-cutting or high-risk changes, not a
   mandatory pre-push gate for every localised change. This rule does not
   bypass `validate.mjs` for data changes or other risk-based safeguards.
   For routine localised work, it supersedes older repo-skill instructions
   requiring full `npm test` on every land or another push confirmation.
