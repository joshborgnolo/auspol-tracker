---
name: newsbank-chrome-search-protocol
description: Recover historical Newspoll PDFs and metadata using SL NSW NewsBank through a dedicated Chrome profile; includes the proven saved-login flow, strict 6-second throttle, three-hour suspension cooldown, and automatic native launchd resumption. Use for NewsBank retrieval, recovery, and resume scheduling.
---

# NewsBank Chrome search protocol

**Purpose:** resumable, primary-source recovery from *The Australian*/*Weekend Australian*, through the user's authorised SL NSW session. It keeps the browser login separate from the evidence pipeline and never turns an LLM suggestion into a poll figure.

**This is a native-Chrome + CDP workflow, not raw `fetch` and not a default-profile debug-port hack.** Use the dedicated visible profile so it does not disturb ordinary Chrome or other agents. It works without Chrome's JavaScript-from-Apple-Events toggle. The saved-login keyboard interaction does require the user's macOS System Events/Automation permissions.

## Files

- `launch-dedicated-chrome.sh` — dedicated profile at `.matilda/newsbank-1998-2010/chrome-profile`, CDP `http://127.0.0.1:9223`.
- `cdp-chrome.mjs` — navigation, serial page loading, downloads and URL guards.
- `login.mjs` — SSO and Chrome's saved-login interaction when a fresh login is necessary.
- `schedule.mjs` / `native-schedule.mjs` — native timed recovery setup.
- `native-run.mjs` — the actual lifecycle wrapper and cleanup around the retriever.
- `retrieve.mjs` — per-wave search/cache/resume/verification path.
- `work/records.json` — incremental, resumable accepted-wave state.
- `work/results/`, `work/documents/` — cached search results and article bodies.
- `work/schedule.json` and `run.log` — real scheduler lifecycle and progress, not a claim inferred from a created plist.
- `verify-bundle.mjs` — local bundle verification.

These paths below are relative to `.matilda/newsbank-1998-2010/`. The profile, work state, logs, credentials and cookies are all local and ignored by git. Do not relocate this workflow into the ordinary browser profile or open the profile DB to extract credentials.

## Browser/session setup

1. If Chrome is not running with this dedicated profile, use the launcher, not default-Chrome CDP. Recent Chrome versions reject a debug port on the default profile.
2. Add no alternate debug ports to the user's normal Chrome profile. Use the dedicated visible profile at `127.0.0.1:9223`.
3. Preserve the user session. New tabs must be closed only when this automation created them; never close other tabs/windows or the user's whole browser. Do not enumerate browser history, passwords or unrelated tabs.
4. Respect site throttling:
   - **Six seconds between page loads**, as currently implemented in `withPage`.
   - One serial retrieval flow, not parallel requests. Do not increase download speed to fit a queue before a limit window.
   - Cache year result pages and document bodies so resume does not redownload accepted material.

## Search navigation

Use the NewsBank controller on the **authorised HTTPS host** `infoweb-newsbank-com.ezproxy.sl.nsw.gov.au`.

For the yearly Newspoll search, the URL carries:
- `p=AWGLNB`
- the user-supplied publication family filter for *The Australian*, *Weekend Australian* and *Australian Magazine*
- `year:<year>` with its matching year
- `val-base-0=newspoll`, `fld-base-0=alltext`
- `sort=YMD_date:A`
- `maxresults=100`
- the normal `page` parameter when needed.

Follow the expected result count and pagination; don't silently accept an empty, repeated or prematurely truncated result page. A wave candidate must be a **national federal Newspoll**, not a state poll with a similar headline. Preserve one suitable primary report per exact-wave identity; don't turn all search results into duplicate wave rows.

For stored links, use the clean article form:
`https://infoweb-newsbank-com.ezproxy.sl.nsw.gov.au/explore/document?p=AWGLNB&docref=news%2F<doc-id>`.

Do **not** persist search-session state, `attemptId`, credentials, cookies, `set-cookie`, `session` or authentication `token` parameters. A document title can be the article headline, not "NewsBank"; do not make a NewsBank literal title a validity requirement.

## Explicit article/publication checks

Read `Date:` metadata and article text from the actual document. Document publication dates are **sourced from the article's own `Date:` line**, not guessed from the canonical wave date or current clock.

Fieldwork starts remain unknown unless printed or specifically supported:
- Prefer an explicit printed fieldwork range.
- For an explicitly referenced two-day weekend, compute the preceding **Saturday** only when poll-specific wording (`taken`/`conducted`/`held` etc. `on the weekend` or `last weekend`) and the publication date tie it to the **same Sunday-ending weekend**.
- Store that as `basis: "two-day-weekend"` with its exact supporting sentence, not as if the range were literally printed. Weekend meaning and arithmetic alone are **not** permission to infer dates from publication day.
- A specific two-day inference is allowed only where no stronger exact start exists. Never replace documented longer periods, including **Friday–Sunday** ranges (e.g. `2001-10-05`–`2001-10-07`). Preserve their exact retained start and source. Hypothetical `would be` polling is not fieldwork.
- Keep that citation/basis on replay; don't lose it because the value has now been stored.

Samples, fieldwork starts and dimensions stay null when no evidence identifies them. Never fill a missing sample or start from house habit, date alone or an LLM guess. **Articles can all have publication dates while other metadata remains absent.** Unknown values are not zero.

For a retained original PDF, require all of:
- a real `%PDF-` file, not a generated-download error page (existing files are normally >10 KB);
- the document title matching the article title (use the actual document title, not browser chrome near its start);
- source `Date:` support, article text identity and the original docref;
- PDF and extracted-text SHA-256, wrapped in a receipt alongside the docref, title, source publication, printed date, page/section/edition, author and word count.

Write through exclusive/atomic-copy semantics (`COPYFILE_EXCL`/atomic replacement): an existing identical hash is okay, a differing same-name file needs a docref suffix. Never overwrite originals. Mirror NewsBank PDFs in **`~/Downloads/Newspoll articles/`**, not loose in Downloads. The ProQuest private export stays private; do not publicly host its restricted full text or PDF. Its permitted record URL and metadata remain a different evidence kind.

## Fresh login: what actually works

Only run this when authentication is required; don't re-login a healthy session. The ordinary link is **Log in**, not **Public library log in**.

The working sequence uses the actual nested member SSO form:
- ordinary member option: `input[name=login_option][value=member]`
- iframe: `#member-sso-login-frame` — find the frame whose URL contains `/embed/login`
- username input **inside the iframe**: `input[name=username]`

**The outer `input[name=user]` belongs to the public-library flow. Do not click it.**

Use Chrome's stored-login flow through the browser, without reading its credentials:
1. Focus the framed username field via CDP (`p.click("input[name=username]")`).
2. Select the offered Chrome saved login using the native arrow key (`System Events key code 125`) then **Return (`key code 36`)**. Do not derive names or keystrokes from password storage; this is merely activating Chrome's offered saved credential.
3. On the same frame, verify only username/password value **lengths**, never their contents.
4. Check for `saved-login-not-populated` if the offer cannot be used. Don't endlessly ask the user or select the wrong login form.
5. Submit the same frame's `button[type=submit]` — a missing final submit/navigation was a real previous failure mode. Do not open and immediately close the login page.
6. Wait up to 45 seconds for either the results title `Access Global NewsBank | Results: newspoll` **or `Account suspended`**. A transient navigation timeout is not automatically a failed login.

If autofill is unavailable or a CAPTCHA appears, report the blocker and ask the user. Never read/store passwords, print credential values, bypass CAPTCHA, rotate identities to evade limits, or keep retrying a blocked account.

If no stored credential can fill both fields, this protocol does not offer automatic login; preserve state and require a manual login, then continue through the same script. Do not read the user/password manually from the browser credential database.

## Suspension: wait **three full hours**

At an explicit account-access-limit message (`Account suspended` or the existing suspension controls):

1. **Stop immediately.** Preserve the current downloaded files, hashes and incremental resume state. Never turn a suspension/login/error response page into a PDF or a new unresolved-wave decision.
2. Don't retry during suspension, speed up, use another login, rotate IP addresses or start a parallel batch. Rate limits are a boundary, not a parsing bug.
3. Schedule the next native run for **suspension_time + 3 hours** (`3 * 60 * 60 * 1000 ms`). Any explicit later publisher restoration window takes precedence. Never shorten it to "wait 5 minutes and have another go".
4. Resume through the same cache/state and saved-login flow. If authentication is needed again, use `login.mjs`, not a manual-password work-around or repeated user prompt.
5. **Log UTC and local time separately** (a `Z` suffix is UTC). For an evening AEDT example, a limit at **10:33 AEDT** means a family-wide cooldown ending at **13:34 AEDT**, **not merely one hour**. Convert timestamps correctly; don't present UTC displayed as local time.

Use one bounded resumable actor for this logic; no independent per-wave queues that overload the blocked account.

## Native automatic restart

**Do not trust a future Promise callback to stay scheduled forever or merely `nohup` to be enough self-scheduling.** A plain Node timer proved unreliable: `waiting` persisted without the callback running. Use native `launchd StartInterval` instead, not `StartCalendarInterval` and not the `loop` service for a one-shot wake-up.

- Build the resume time as an ISO timestamp **with an explicit UTC offset**, and base the interval on remaining seconds from awakening. To schedule the normal next run, `schedule.mjs --at <ISO>` generates the appropriate native configuration; don't hardcode dates in this memory.
- Label: `local.auspol.newsbank-historic-recovery`
- Arguments run the **native wrapper `native-run.mjs`**, using `caffeinate -i node`.
- Use `RunAtLoad=false` so a registration cannot start early, and `KeepAlive=false` so it cannot restart forever or grow a stack of overlapping scheduled writers.
- Lifecycle status is scheduled/running/completed/failed with an actual exit signal and timeline. Shutdown/unload only the services this protocol owns; never kill an unrelated `caffeinate`.
- Handle CLI launchd lifecycle: a completed one-shot agent may have unloaded itself, so a later `kickstart` on its label can say the service no longer exists. **A named plist on disk is not proof of execution.** Confirm the child started, emitted progress, exited, and ran cleanup.
- Before running the real delayed job, use the exact probe configuration, with label `local.auspol.newsbank-historic-recovery-test` and its one-shot status. A successful check means `work/schedule-probe.json` records `probe-complete`. The timer alone is not enough.

**Proven practical pattern:** native `StartInterval` in `native-schedule.mjs`, matching the supplied example label/test service. One-shot completions unload; no perpetual Node timer and no recurring battery of short generation jobs.

The saved-login path runs on resumption only if SSO presents it, without asking a second time for help unnecessarily. The retrieval helper uses the dedicated, visible Chrome session rather than locking access to an unattended CLI browser profile.

### Safe resumption and lifecycle checks

`retrieve.mjs --apply` resumes accepted waves from local caches; avoid a cold re-download of an existing completed corpus. Cross-check progress with actual new records/PDF hashes and generated `work/last-report.json`. `last-report.json` not existing means a run did not complete — not that all gaps finished.

When complete, local verification includes:
- retained receipt passing `.build/test-newsbank-receipts.mjs` and `node --check` on the changed runner files;
- expected wave identities, docref uniqueness and document-date availability;
- zero duplicate wave ends and no forced default dates/samples;
- local PDF extraction with `pdftotext -layout`, receipt hashes and Download-copy hashes agreeing;
- and, when integrating into the tracker: its evidence tests, `validate.mjs`, site build and required relevant checks.

## Automatic does not mean unreviewed

- No retrieval schedule is allowed to **commit, push or deploy** by itself. That still requires a separate reviewed integration and explicit normal Git operation.
- Retrieval does not rewrite vote figures, use approximations as exact sample sizes, overwrite stronger metadata, or forget retained source ID semantics.
- Automatic cooldown recovery is not permission to bypass a service restriction, library permissions, CAPTCHA or authentication walls. It automates only the authorised profile's existing saved-login UI and intended article access.

Canonical memory path:
`.matilda/newsbank-1998-2010/`.
