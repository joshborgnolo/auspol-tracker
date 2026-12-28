#!/bin/bash
# Daily crosstabs catch-up: vote-switching.mjs + demographics.mjs + issues.mjs
# + confidence.mjs (ANZ–Roy Morgan consumer confidence + Roy Morgan business
# confidence, for the Snapshot's "Economic sentiment" panel)
# + macro.mjs (ABS CPI + GDP-per-capita + GDP-per-hour + the unemployment
# rate + real weekly earnings, and the OECD aggregates and member medians
# via their data APIs and the OECD's monthly inflation release PDFs, for
# that panel's "Inflation & growth" view)
# + bulk-billing.mjs (AIHW's national monthly GP bulk-billing rate, for Dawn's economy page)
# + abs-releases.mjs (when the ABS next publishes each series on
# /dawn/economy/, for that page's countdown)
# + population.mjs (ABS quarterly population, natural increase and net
# overseas migration, the ABS leading migration indicator and Treasury Budget
# migration forecasts, and new homes completed and approved, for Dawn's economy page)
# + homes-peers.mjs (New Zealand's and the United States' homes approved, for
# that page's comparison)
# + house-prices.mjs (the OECD's price-to-income ratio and the BIS's real
# house prices, for that page's house prices chart)
# + tax-burden.mjs (the OECD's tax as a share of GDP and the tax wedge on an
# average worker, for that page's tax chart)
# + public-debt.mjs (the IMF's government debt as a share of GDP, for that
# page's debt chart)
# + gov-spending.mjs (the IMF's government spending as a share of GDP, for
# that page's spending chart)
# + leader-groups-update.mjs (the leaders' ratings and preferred prime minister by
# group, every house: what the updaters saved, Freshwater's workbooks and Newspoll's
# quarters; after demographics.mjs, which refreshes DemosAU's trends page)
# + direction-groups-update.mjs (national direction by group: Freshwater's workbooks, and
# the alarm for any house's poll without them; after leader-groups-update, which finds the workbooks)
# -> if any file changed -> validate -> render-card -> build -> commit -> push.
# Run in CI by crosstabs-update.yml.
#
# Every YouGov/News24, DemosAU, RedBridge and Resolve update already reads
# its own wave's tables (refresh_crosstabs in git-push-main.sh), so most
# days this is a no-op. It exists for what those runs leave pending: a
# chart id the laptop's Chrome run records after the CI run, a report PDF a
# fetch didn't get, a table that didn't read cleanly. It also fetches Ipsos's
# Issues Monitor again behind the daily Ipsos run (.build/ipsos-updater.sh),
# as the backstop (extract-ipsos.mjs caches it, issues.mjs reads it), and
# likewise runs SEC Newgate's extractor again behind the daily
# secnewgate-updater.sh, as the direction panel's backstop and quiet alarm,
# and runs EMRS (Tas)'s extractor again behind the daily emrs-updater.sh,
# as that house's quiet alarm (QUIET_DAYS: ~6-monthly federal cadence).
# And it
# is the alarm for anything that stays unread: a wave still pending
# STALE_DAYS after its fieldwork closed (listed as `stale` in the scripts'
# status lines) fails the run – after committing whatever did land – so the
# failure email and agent-repair (.build/crosstabs-repair-prompt.md) take it
# from there. So does a group demographics.mjs lists as `dropped` (a house's
# newest wave missing a group it printed two waves running: a renamed column
# or chart the reader no longer finds, or a house that stopped). And so does
# a `reminder` demographics.mjs lists for the hand-entered houses (a
# Newspoll quarterly whose breakdowns were never entered, or a Roy Morgan
# wave whose findings cache prints a demographic table) – that is hand-entry
# work, or a KNOWN_SKIP mark once a wave is checked. A script
# that doesn't finish fails the run the same way.
#
# Every step logs one line to .build/logs/crosstabs.log.
set -uo pipefail

REPO="$(cd "$(dirname "$0")/.." && pwd)"
cd "$REPO"

LOG_DIR=".build/logs"
LOG="$LOG_DIR/crosstabs.log"
mkdir -p "$LOG_DIR"
log() { echo "$(date '+%Y-%m-%d %H:%M:%S') $*" | tee -a "$LOG"; }
. "$REPO/.build/git-push-main.sh"

# One repo-wide lock across all writing wrappers; freshness_sync (shared,
# with wedge recovery) refreshes onto origin/main first.
acquire_slot_lock

# A dirty tree means a human or a sibling agent is mid-edit: never write
# onto a base these scripts did not read.
if git diff --quiet && git diff --cached --quiet; then
  freshness_sync || exit 0
else
  log "FAIL working tree dirty (uncommitted changes present); refusing to write & commit on a dirty base"
  exit 1
fi

CHANGED=false
UNFINISHED=""
STALE=""
DROPPED=""
UNKNOWN=""
REMIND=""
# Ipsos's Issues Monitor reports (which issues matter, and which party is
# most capable on them) are fetched daily by .build/ipsos-updater.sh; this
# daily pass fetches them again, as the backstop, for issues.mjs to read.
# A page that won't load is a warning here – the cache stays, and issues.mjs
# fails the run once Ipsos has been quiet too long. A newly cached file is
# committed even when no figure moves, so the tree (the laptop clone's
# included) is never left dirty.
IPS="$(node .build/extract-ipsos.mjs 2>&1)"
log "$(echo "$IPS" | tail -1)"
# SEC Newgate's bi-monthly Mood of the Nation (national direction) is
# fetched daily by .build/secnewgate-updater.sh; this daily pass runs the
# extractor again, as the backstop, and is the alarm for the house gone
# quiet (QUIET_DAYS), which the extractor lists as `stale` in its status
# line. A page that won't load is a warning here – the cache stays.
SEC="$(node .build/extract-secnewgate.mjs 2>&1)"
SECLAST="$(echo "$SEC" | tail -1)"
log "$SECLAST"
case "$SECLAST" in
  SECNEWGATE_STATUS*)
    S="$(echo "$SECLAST" | sed -n 's/.*"stale":\[\([^]]*\)\].*/\1/p')"
    if [ -n "$S" ]; then STALE="$STALE secnewgate: $S"; fi
    ;;
  *)
    UNFINISHED="$UNFINISHED secnewgate"
    ;;
esac
# EMRS (Tas)'s federal voting-intention reports are fetched daily by
# .build/emrs-updater.sh; this daily pass runs the extractor again, as the
# backstop, and is the alarm for the house gone quiet (QUIET_DAYS), which
# the extractor lists as `stale` in its status line. A page or PDF that
# won't load is a warning here – the cache stays.
EMRS="$(node .build/extract-emrs.mjs 2>&1)"
EMRSLAST="$(echo "$EMRS" | tail -1)"
log "$EMRSLAST"
case "$EMRSLAST" in
  EMRS_STATUS*'"guard":true'*)
    # a canon mismatch or guard-tripping wave: the emrs-specific daily run
    # fails on it and agent-repair takes it; this run records the same
    UNFINISHED="$UNFINISHED emrs"
    ;;
  EMRS_STATUS*)
    S="$(echo "$EMRSLAST" | sed -n 's/.*"stale":\[\([^]]*\)\].*/\1/p')"
    if [ -n "$S" ]; then STALE="$STALE emrs: $S"; fi
    ;;
  *)
    UNFINISHED="$UNFINISHED emrs"
    ;;
esac
# The Scanlon Index (Dawn's social cohesion panel) comes out once a year.
# A new report that doesn't read cleanly (pending) fails the run, as does
# none read by mid-December (stale); a page that won't load is a warning.
SCAN="$(node .build/extract-scanlon-cohesion.mjs 2>&1)"
SCANLAST="$(echo "$SCAN" | tail -1)"
echo "$SCAN" | grep '^\(pending\|restated\|warning\) ' | while IFS= read -r l; do log "scanlon-cohesion: $l"; done
log "$SCANLAST"
case "$SCANLAST" in
  SCANLON_COHESION_STATUS*)
    S="$(echo "$SCANLAST" | sed -n 's/.*"stale":\[\([^]]*\)\].*/\1/p')"
    if [ -n "$S" ]; then STALE="$STALE scanlon: $S"; fi
    if echo "$SCANLAST" | grep -q '"pending":\["'; then UNFINISHED="$UNFINISHED scanlon-cohesion"; fi
    ;;
  *)
    UNFINISHED="$UNFINISHED scanlon-cohesion"
    ;;
esac
for b in vote-switching demographics issues confidence macro bulk-billing population homes-peers house-prices tax-burden public-debt gov-spending spend-functions abs-releases leader-groups-update direction-groups-update; do
  OUT="$(node ".build/$b.mjs" 2>&1)"
  CODE=$?
  LAST="$(echo "$OUT" | tail -1)"
  echo "$OUT" | grep '^\(pending\|dropped\|reminder\|warning\) ' | while IFS= read -r l; do log "$b: $l"; done
  case "$LAST" in
    VS_STATUS*|DEMO_STATUS*|ISSUES_STATUS*|CONFIDENCE_STATUS*|MACRO_STATUS*|BULKBILLING_STATUS*|POPULATION_STATUS*|HOMESPEERS_STATUS*|HOUSEPRICES_STATUS*|TAXBURDEN_STATUS*|PUBLICDEBT_STATUS*|GOVSPEND_STATUS*|SPENDFN_STATUS*|ABSREL_STATUS*|LEADERGROUPS_STATUS*|DIRGROUPS_STATUS*) ;;
    *) [ $CODE -eq 0 ] && CODE=1 ;;
  esac
  if [ $CODE -ne 0 ]; then
    log "FAIL $b (exit $CODE): $(node_error "$OUT")"
    UNFINISHED="$UNFINISHED $b"
    continue
  fi
  log "$LAST"
  if echo "$LAST" | grep -q '"changed":true'; then CHANGED=true; fi
  # leader-groups-update and direction-groups-update keep a house that threw as it was and file the rest: committed, then red
  if echo "$LAST" | grep -q '"problems":\["'; then UNFINISHED="$UNFINISHED $b"; fi
  S="$(echo "$LAST" | sed -n 's/.*"stale":\[\([^]]*\)\].*/\1/p')"
  if [ -n "$S" ]; then STALE="$STALE $b: $S"; fi
  D="$(echo "$LAST" | sed -n 's/.*"dropped":\[\([^]]*\)\].*/\1/p')"
  if [ -n "$D" ]; then DROPPED="$DROPPED $b: $D"; fi
  # an issue label no reader maps is left out of the figures: someone maps it
  U="$(echo "$LAST" | sed -n 's/.*"unknown":\[\([^]]*\)\].*/\1/p')"
  if [ -n "$U" ]; then UNKNOWN="$UNKNOWN $b: $U"; fi
  # a hand-entered house's release needs hand-entry or a KNOWN_SKIP mark
  R="$(echo "$LAST" | sed -n 's/.*"reminders":\[\([^]]*\)\].*/\1/p')"
  if [ -n "$R" ]; then REMIND="$REMIND $b: $R"; fi
done

HISTORY="$(node .build/ipsos-issues-history.mjs 2>&1)"
HCODE=$?
HISTORY_LAST="$(echo "$HISTORY" | tail -1)"
log "$HISTORY_LAST"
case "$HISTORY_LAST" in
  IPHISTORYDATA_STATUS*) ;;
  *) [ $HCODE -eq 0 ] && HCODE=1 ;;
esac
if [ $HCODE -ne 0 ]; then UNFINISHED="$UNFINISHED ipsos-history"; fi
if echo "$HISTORY_LAST" | grep -q '"changed":true'; then CHANGED=true; fi

if [ -n "$(git status --porcelain -- .build/ipsos-src .build/ipsos-history-src .build/secnewgate-src .build/emrs-src data/polls.json data/sec-direction-states.json data/sec-issues.json data/sec-social-cohesion.json data/scanlon-cohesion.json data/ipsos-issues-history.json .build/freshwater-src .build/freshwater-direction-src data/freshwater-direction-groups.json .build/newspoll-quarterly-src)" ]; then CHANGED=true; fi

if $CHANGED; then
  log "crosstab tables changed; running validate/build/commit/push"
  if ! node .build/newtracker/validate.mjs >> "$LOG" 2>&1; then
    log "FAIL validate (errors above); no commit made"
    exit 1
  fi
  # Fresh build → gated share-card redraw → og restamp: refresh_site in
  # git-push-main.sh owns the order render-card needs the page built first.
  if ! refresh_site; then
    log "FAIL build; no commit made"
    exit 1
  fi
  FILES=(data/newspoll-quarterly-leadership.json data/vote-switching.json data/demographics.json data/issues.json data/confidence.json data/macro.json data/bulk-billing.json data/population.json data/nom-outlook.json data/homes-peers.json data/house-prices.json data/tax-burden.json data/public-debt.json data/gov-spending.json data/spend-functions.json data/abs-releases.json data/polls.json data/sec-direction-states.json data/sec-issues.json data/sec-social-cohesion.json data/scanlon-cohesion.json data/ipsos-issues-history.json data/ipsos-worries.json .build/ipsos-src .build/ipsos-history-src .build/secnewgate-src .build/emrs-src .build/macro-src .build/newspoll-quarterly-src "${SITE_FILES[@]}")
  # there from the first workbook Freshwater puts out after May 2026
  if [ -d .build/freshwater-src ]; then FILES+=(.build/freshwater-src); fi
  FILES+=(data/freshwater-direction-groups.json)
  if [ -d .build/freshwater-direction-src ]; then FILES+=(.build/freshwater-direction-src); fi
  git add "${FILES[@]}" || { log "FAIL git add"; exit 1; }
  MSG="Update crosstab tables $(date '+%Y-%m-%d')"
  if ! git commit -m "$MSG" >> "$LOG" 2>&1; then
    log "FAIL git commit"
    exit 1
  fi
  if ! push_main "$MSG" "${FILES[@]}"; then
    exit 1
  fi
  log "OK committed + pushed: $MSG"
fi

if [ -n "$UNFINISHED" ]; then
  log "FAIL did not finish:$UNFINISHED (output above)"
  echo "::error::crosstab script(s) did not finish:$UNFINISHED"
  exit 1
fi
if [ -n "$STALE" ]; then
  log "FAIL stale – waves still unread long after fieldwork closed:$STALE (reasons in the pending lines above)"
  echo "::error::crosstab tables still unread:$STALE"
  exit 1
fi
if [ -n "$UNKNOWN" ]; then
  log "FAIL unknown labels – left out of the figures until someone maps them (issues: issues-parse.mjs; leaders: the reader the line names):$UNKNOWN"
  echo "::error::labels not mapped:$UNKNOWN"
  exit 1
fi
if [ -n "$REMIND" ]; then
  log "FAIL reminders – hand-entered houses' releases waiting on hand-entry or a KNOWN_SKIP mark:$REMIND"
  echo "::error::hand-entry reminders:$REMIND"
  exit 1
fi
if [ -n "$DROPPED" ]; then
  log "FAIL dropped – groups missing from a house's newest wave:$DROPPED (fix the reader, or record a real stop in KNOWN_DROP)"
  echo "::error::crosstab groups dropped:$DROPPED"
  exit 1
fi
exit 0
