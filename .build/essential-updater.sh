#!/bin/bash
# Scheduled Essential Report update: extract -> assimilate (new waves when the
# CSV changed; retro-fill of late-arriving fields — e.g. a wave's releaseUrl
# once Essential publishes the release page after the charts — when the
# extractor reports the report index drifted) -> direction-groups pass (the
# CSV's national-mood breakdowns banked into data/essential-direction-groups.json,
# warn-only; a quiet-slot move takes the sidecar commit path) -> one-offs pass
# (.build/essential-oneoffs.mjs rebuilds data/essential-one-offs.json for the
# /public-opinion/ catalogue, warn-only; exit 2 = unadjudicated new question
# datasets, logged + a deduped ci-alert, the wave's store left at last good
# until a human admits the datasets into the MANIFEST) -> if anything changed ->
# validate -> render-card -> build -> commit -> push. Installed via launchd
# (plist copied to ~/Library/LaunchAgents/local.auspol.essential.plist from
# the copy in this directory). Every step logs one line to
# .build/logs/essential.log; any failure exits non-zero before any commit,
# leaving the working tree with just the extracted CSV for manual review.
set -uo pipefail

REPO="$(cd "$(dirname "$0")/.." && pwd)"
cd "$REPO"

LOG_DIR=".build/logs"
LOG="$LOG_DIR/essential.log"
mkdir -p "$LOG_DIR"
log() { echo "$(date '+%Y-%m-%d %H:%M:%S') $*" | tee -a "$LOG"; }
. "$REPO/.build/git-push-main.sh"

# One repo-wide lock across all writing wrappers; freshness_sync (shared,
# with wedge recovery) replaces the inline ff-only block below.
acquire_slot_lock

# GitHub Actions may push to main between local launchd slots. Refresh first;
# if the local tree can't fast-forward, skip this slot rather than commit on a
# stale base. Untracked files don't count as dirty. A dirty tree means a human
# or a sibling agent is mid-edit: refresh must not record a commit that
# sweeps in unrelated unstaged changes, and the extractor must not write
# polls.json onto a base it did not read, so ABORT rather than skip-sync.
if git diff --quiet && git diff --cached --quiet; then
  freshness_sync || exit 0
else
  log "FAIL working tree dirty (uncommitted changes present); refusing to write & commit on a dirty base"
  exit 1
fi

EXTRACT_OUT="$(node .build/extract-essential-report.mjs 2>&1)"
CODE=$?
LAST_LINE="$(echo "$EXTRACT_OUT" | tail -1)"
if [ $CODE -ne 0 ]; then
  # exit 1 = fetch/parse, exit 2 = merge-shrink guard; either way stop before write-up
  log "FAIL extract (exit $CODE): $LAST_LINE"
  exit $CODE
fi
case "$LAST_LINE" in
  ESSENTIAL_STATUS*) log "$LAST_LINE" ;;
  *) log "FAIL extract (no ESSENTIAL_STATUS line): $LAST_LINE"; exit 1 ;;
esac

# A warning the extractor logged but didn't exit on (a report that parsed
# zero cards, a page that never loaded) fails the run — but only AFTER
# anything that did land is committed and pushed, so the page never costs a
# wave. SEC Newgate established the pattern; WARN/ASSIM_WARN are honoured at
# every remaining exit-0 site by warn_check.
WARN="$(node .build/status-warn.mjs ESSENTIAL_STATUS "$LAST_LINE")"
ASSIM_WARN=""
warn_check() {
  [ -n "$WARN" ] && { log "FAIL extract (exit 1): $WARN"; exit 1; }
  [ -n "$ASSIM_WARN" ] && { log "FAIL assimilate (exit 1): $ASSIM_WARN"; exit 1; }
  return 0
}

# Runs the assimilator, teeing output to the log. Sets ASSIM_LAST to the
# run's ASSIMILATE_STATUS line; non-zero return means failure (already
# logged). A no-op run writes nothing (no CSV rewrite, no proof-file
# timestamp churn), so it can run on index drift without dirtying the tree
# for the cleanliness pre-flight above.
run_assimilator() {
  ASSIM_OUT="$(node .build/assimilate-essential-vi.mjs --apply 2>&1)"
  local code=$?
  echo "$ASSIM_OUT" >> "$LOG"
  if [ $code -ne 0 ]; then
    log "FAIL assimilate (exit $code); no commit made"
    return $code
  fi
  ASSIM_LAST="$(echo "$ASSIM_OUT" | tail -1)"
  case "$ASSIM_LAST" in
    ASSIMILATE_STATUS*)
      log "$ASSIM_LAST"
      ASSIM_WARN="$(node .build/status-warn.mjs ASSIMILATE_STATUS "$ASSIM_LAST")"
      return 0 ;;
    *) log "FAIL assimilate (no ASSIMILATE_STATUS line): $ASSIM_LAST"; return 1 ;;
  esac
}

# Three data-change triggers: a changed CSV (a new wave has landed), a
# recent row still waiting on its Guardian url (below), or a
# drifted report index (Essential published the wave's release page after
# the charts updated, so retro-fill can now complete the row). Retro-fill is
# gated on the extractor's actual index-rewrite line rather than run every
# slot — there is no other between-waves data source, and the gating keeps
# the wrapper's log honest about why the assimilator ran.
DATA_CHANGED=false
MSG="Update Essential Report data $(date '+%Y-%m-%d')"
if echo "$LAST_LINE" | grep -q '"changed":true'; then
  log "changed rows detected; assimilating new VI waves into polls.json"
  run_assimilator || exit 1
  DATA_CHANGED=true
elif echo "$EXTRACT_OUT" | grep -q '^updated .*report-index\.json'; then
  log "report index drifted; running assimilator retro-fill"
  run_assimilator || exit 1
  if echo "$ASSIM_LAST" | grep -q '"changed":true'; then
    DATA_CHANGED=true
    MSG="Retro-fill late-arriving Essential fields $(date '+%Y-%m-%d')"
  else
    # No row needed the drift (e.g. a slug rename, or a record for a wave
    # outside the curated horizon): nothing to rebuild, but commit the
    # refreshed index so the tree is clean for the next slot's pre-flight
    # and other machines get the provenance.
    IDX_FILES=(.build/essential-src/report-index.json .build/essential-src/site-fingerprint.json)
    if [ -f .build/essential-src/question-index.json ]; then
      git add .build/essential-src/question-index.json || exit 1
      IDX_FILES+=(.build/essential-src/question-index.json)
    fi
    git add .build/essential-src/report-index.json .build/essential-src/site-fingerprint.json 2>/dev/null \
      || git add .build/essential-src/report-index.json
    IDX_MSG="Refresh Essential report index $(date '+%Y-%m-%d')"
    if git commit -m "$IDX_MSG" >> "$LOG" 2>&1; then
      if push_main "$IDX_MSG" "${IDX_FILES[@]}"; then
        log "OK committed + pushed: $IDX_MSG"
      else
        log "FAIL git push (commit kept locally)"
      fi
    else
      log "index commit produced nothing; carrying on"
    fi
  fi
elif node -e '
  // A third trigger: the Guardian write-up lands hours after the charts, and
  // neither the CSV nor the report index moves when it does, so a row filed
  // on chart night kept its synthetic published stamp (label day + 1) and no
  // url (2026-11-24 wave: stamped 26 Nov, a day in the future). While a
  // recent assimilated row still lacks its Guardian url, re-run retro-fill.
  const d = JSON.parse(require("fs").readFileSync("data/polls.json", "utf8"));
  const cut = new Date(Date.now() - 21 * 864e5).toISOString().slice(0, 10);
  process.exit(d.polls.some((p) => p.pollster === "Essential" && p.assimilated && !p.url && p.date >= cut) ? 0 : 1);
'; then
  log "a recent Essential row still lacks its Guardian url; running assimilator retro-fill"
  run_assimilator || exit 1
  if echo "$ASSIM_LAST" | grep -q '"changed":true'; then
    DATA_CHANGED=true
    MSG="Retro-fill late-arriving Essential fields $(date '+%Y-%m-%d')"
  fi
fi

# Direction-groups pass: Essential's national-mood breakdowns (Men/Women,
# 18–34/35–54/55+, per wave) live in the same committed CSV the extractor
# refreshes, so .build/extract-essential-direction.mjs re-banks them into
# data/essential-direction-groups.json every slot. Runs here — after the
# assimilator, so a new wave's direction row is on file for the reconcile —
# and warn-only like the poll pipeline's other sidecars: a guard trip is
# logged, never blocks a poll commit.
EDIR_MOVED=false
EDIR_OUT="$(node .build/extract-essential-direction.mjs --apply 2>&1)"
EDIR_CODE=$?
EDIR_LAST="$(echo "$EDIR_OUT" | tail -1)"
if [ $EDIR_CODE -ne 0 ]; then
  # exit 2 = guard trip (band cell gone, wave cluster broke, reconcile fail)
  log "WARN direction-groups extract (exit $EDIR_CODE): $EDIR_LAST"
  echo "$EDIR_OUT" | grep '^ESS_DIR_GUARD ' | while IFS= read -r l; do log "direction-groups: $l"; done
elif ! echo "$EDIR_LAST" | grep -q '^ESS_DIR_STATUS '; then
  log "WARN direction-groups extract (no ESS_DIR_STATUS line): $EDIR_LAST"
else
  log "$EDIR_LAST"
  if echo "$EDIR_LAST" | grep -q '"changed":true'; then
    EDIR_MOVED=true
  fi
fi

if [ "$DATA_CHANGED" = false ] && [ "$EDIR_MOVED" = true ]; then
  # Sidecar wave: mood breakdowns banked on an otherwise quiet slot. They
  # land in the page build, so validate + rebuild exactly like a poll change
  # and commit the store alone.
  log "direction-groups store moved; running validate/build/commit/push"
  if ! node .build/newtracker/validate.mjs >> "$LOG" 2>&1; then
    log "FAIL validate (direction-groups); no commit made"
    exit 1
  fi
  if ! refresh_site; then
    log "FAIL build (direction-groups); no commit made"
    exit 1
  fi
  EDIR_FILES=(data/essential-direction-groups.json "${SITE_FILES[@]}")
  git add "${EDIR_FILES[@]}" || { log "FAIL git add"; exit 1; }
  EDIR_MSG="Update Essential mood breakdowns $(date '+%Y-%m-%d')"
  if ! git commit -m "$EDIR_MSG" >> "$LOG" 2>&1; then
    log "FAIL git commit (direction-groups)"
    exit 1
  fi
  if ! push_main "$EDIR_MSG" "${EDIR_FILES[@]}"; then
    exit 1
  fi
  log "OK committed + pushed: $EDIR_MSG"
  EDIR_MOVED=false
fi

# Public-opinion one-offs pass: .build/essential-oneoffs.mjs rebuilds
# data/essential-one-offs.json (the /public-opinion/ page's Essential
# catalogue) from the same committed CSV the extractor refreshed. Warn-only
# like the other sidecars — but with extra steps on its exit 2, which means
# the wave carries question datasets nobody has adjudicated into the
# builder's MANIFEST yet. The script wrote the pending datasets' case file
# on the way out; .build/essential-oneoffs-adjudicate.mjs puts them to
# Matilda (routing only, question words in — never figures), the builder
# re-runs with --decisions and files what validates, and only when ALL of
# that fails does a deduped ci-alert email the wave needs a human
# (2026-10-27's wave sat a full day for exactly this reason).
ONEOFF_MOVED=false
OO_CASES=.build/essential-src/oneoffs-cases.json
OO_VERDICT=.build/essential-src/oneoffs-verdict.json
OO_LEDGER=.build/essential-oneoffs-adjudicated.json
OO_QIDX=.build/essential-src/question-index.json
rm -f "$OO_CASES" "$OO_VERDICT"
ONEOFF_OUT="$(node .build/essential-oneoffs.mjs --cases "$OO_CASES" 2>&1)"
ONEOFF_CODE=$?
echo "$ONEOFF_OUT" >> "$LOG"
if [ $ONEOFF_CODE -eq 0 ]; then
  if [ -n "$(git status --porcelain -- data/essential-one-offs.json "$OO_LEDGER" "$OO_QIDX")" ]; then
    ONEOFF_MOVED=true
    log "one-offs store moved"
  else
    log "one-offs: store unchanged"
  fi
elif [ $ONEOFF_CODE -eq 2 ]; then
  log "WARN one-offs builder needs adjudication (exit 2); trying Matilda's routing call:"
  echo "$ONEOFF_OUT" | grep -iE "unadjudicated|guard" | while IFS= read -r l; do log "one-offs: $l"; done
  ONEOFF_SETTLED=false
  if [ -s "$OO_CASES" ]; then
    # Matilda's routing call: cases (question words only) -> stanzas to
    # fold into the adjudicated ledger. Skip reasons (no CLI, no key) are
    # logged and the ci-alert below carries the wave as before.
    ADJ_OUT="$(node .build/essential-oneoffs-adjudicate.mjs --cases "$OO_CASES" --out "$OO_VERDICT" 2>&1)"
    echo "$ADJ_OUT" >> "$LOG"
    ADJ_LAST="$(echo "$ADJ_OUT" | tail -1)"
    log "$ADJ_LAST"
    if echo "$ADJ_LAST" | grep -q '"applied":true'; then
      log "one-offs: Matilda settled stanzas; re-running the builder with --decisions"
      RE_OUT="$(node .build/essential-oneoffs.mjs --cases "$OO_CASES" --decisions "$OO_VERDICT" 2>&1)"
      RE_CODE=$?
      echo "$RE_OUT" >> "$LOG"
      if [ $RE_CODE -eq 0 ]; then
        log "one-offs: adjudication accepted; rebuilt clean"
        ONEOFF_SETTLED=true
        [ -n "$(git status --porcelain -- data/essential-one-offs.json "$OO_LEDGER" "$OO_QIDX")" ] && ONEOFF_MOVED=true
      else
        log "one-offs: builder still red after the verdict (exit $RE_CODE); the alert below lists what stayed out"
      fi
    else
      log "one-offs: Matilda unavailable or could not settle the wave; the alert below lists what stayed out"
    fi
  fi
  if [ "$ONEOFF_SETTLED" = false ]; then
    # One ci-alert issue per wave, filed once across all lanes (an open issue
    # with the same title suppresses a re-file from a later slot, calling and
    # checking follow alert-issue.sh's own title dedupe). On the laptop gh
    # carries the repo's ambient login; on CI the update job's token has no
    # issues scope, so the create fails visibly in the log and the laptop's
    # next slot lands the issue (only the first lane to succeed creates it).
    ONEOFF_WAVE="$(node -e 'const I=require("./.build/essential-src/report-index.json");const ks=Object.keys(I).sort();console.log(ks[ks.length-1]||"unknown")' 2>/dev/null || echo unknown)"
    ONEOFF_TITLE="Essential one-offs: adjudication needed (wave $ONEOFF_WAVE)"
    ONEOFF_REPO="${GITHUB_REPOSITORY:-$(git remote get-url origin 2>/dev/null | sed -E 's#.*github\.com[:/]##; s#\.git$##')}"
    ONEOFF_ALERT_BODY="essential-oneoffs.mjs exited 2 on $(date '+%Y-%m-%d %H:%M %Z'): a new Essential wave carries question datasets not yet adjudicated into the MANIFEST, and the Matilda routing call could not settle them. The store was left at its last good state, so nothing new shows on /public-opinion/ until these are admitted.

$(echo "$ONEOFF_OUT" | grep -iE "unadjudicated|guard failure" | head -20)

Adjudication: add MANIFEST stanzas (id, ds, optional also/note) in .build/essential-oneoffs.mjs, then any slot (or \"node .build/essential-oneoffs.mjs\" + commit) files them — the essential updater re-tries the builder (and Matilda's routing call) every slot."
    if command -v gh >/dev/null 2>&1 && [ -n "$ONEOFF_REPO" ]; then
      OPEN_CNT="$(gh issue list --repo "$ONEOFF_REPO" --state open --label ci-alert --search "in:title \"$ONEOFF_TITLE\"" --json number --jq length 2>>"$LOG" || echo 0)"
      if [ "$OPEN_CNT" = "0" ]; then
        if GITHUB_REPOSITORY="$ONEOFF_REPO" GH_TOKEN="${GH_TOKEN:-${GITHUB_TOKEN:-}}" bash .build/alert-issue.sh "$ONEOFF_TITLE" "$ONEOFF_ALERT_BODY" >> "$LOG" 2>&1; then
          log "one-offs adjudication ci-alert filed: $ONEOFF_TITLE"
        else
          log "WARN one-offs ci-alert failed to file (next slot retries)"
        fi
      else
        log "one-offs adjudication ci-alert already open for $ONEOFF_WAVE; not refiling"
      fi
    else
      log "one-offs adjudication alert skipped (no gh on PATH / no repo resolvable)"
    fi
  fi
else
  log "WARN one-offs builder guard/failure (exit $ONEOFF_CODE): $(echo "$ONEOFF_OUT" | tail -1)"
fi

if [ "$DATA_CHANGED" = false ] && [ "$ONEOFF_MOVED" = true ]; then
  # Sidecar wave: the catalogue moved on an otherwise quiet slot. It lands
  # in the page build, so validate + rebuild exactly like a poll change.
  log "one-offs store moved; running validate/build/commit/push"
  if ! node .build/newtracker/validate.mjs >> "$LOG" 2>&1; then
    log "FAIL validate (one-offs); no commit made"
    exit 1
  fi
  if ! refresh_site; then
    log "FAIL build (one-offs); no commit made"
    exit 1
  fi
  ONEOFF_FILES=(data/essential-one-offs.json .build/newtracker/assets/oneoffs-source.json "${SITE_FILES[@]}")
  [ -f "$OO_LEDGER" ] && ONEOFF_FILES+=("$OO_LEDGER")
  [ -f "$OO_QIDX" ] && ONEOFF_FILES+=("$OO_QIDX")
  git add "${ONEOFF_FILES[@]}" || { log "FAIL git add"; exit 1; }
  ONEOFF_MSG="Update Essential public-opinion one-offs $(date '+%Y-%m-%d')"
  if ! git commit -m "$ONEOFF_MSG" >> "$LOG" 2>&1; then
    log "FAIL git commit (one-offs)"
    exit 1
  fi
  if ! push_main "$ONEOFF_MSG" "${ONEOFF_FILES[@]}"; then
    exit 1
  fi
  log "OK committed + pushed: $ONEOFF_MSG"
  ONEOFF_MOVED=false
fi

# The crawl preflight's fingerprint (extract-essential-report.mjs) lives in
# the repo: a fresh CI runner has no other memory of what it last read, so
# a fingerprint that moved without any data change is committed on its own —
# otherwise every following slot re-crawls the whole site for nothing.
FP=.build/essential-src/site-fingerprint.json
if [ "$DATA_CHANGED" = false ] && [ -f "$FP" ] && { ! git diff --quiet -- "$FP" || [ -n "$(git ls-files --others --exclude-standard "$FP")" ]; }; then
  log "site fingerprint moved with no data change; committing it alone"
  git add "$FP"
  FP_MSG="Refresh Essential site fingerprint $(date '+%Y-%m-%d')"
  if git commit -m "$FP_MSG" >> "$LOG" 2>&1; then
    if push_main "$FP_MSG" "$FP"; then
      log "OK committed + pushed: $FP_MSG"
    else
      log "FAIL git push (commit kept locally)"
    fi
  fi
fi

if [ "$DATA_CHANGED" = false ]; then
  # No new CSV wave and no retro-fill changes: give the skip-confirm a go.
  # It verifies — from the
  # extractor's own status emitted a moment ago, not a cached state file —
  # that the publisher's newest report predates a passed projection slot and
  # that it's at least 5am Sydney the day after; exit 3 means a slot got
  # recorded in pollsterRules.skippedSlots, which then needs a rebuild and a
  # commit like any other data change. Anything else is a silent no-op.
  STATUS_JSON="${LAST_LINE#ESSENTIAL_STATUS }"
  node .build/essential-confirm-skip.mjs "$STATUS_JSON" >> "$LOG" 2>&1
  CONFIRM=$?
  if [ $CONFIRM -eq 3 ]; then
    log "skip confirmed; validating and rebuilding next-polls data"
    if ! node .build/newtracker/validate.mjs >> "$LOG" 2>&1; then
      log "FAIL validate after skip-confirm; skipping slot"
      exit 1
    fi
    # refresh_site + SITE_FILES like the wave path below, not a bare build
    # with a partial add list: the skip moves the data bundle's content hash
    # too, and the same partial list in demosau-updater's skip path left
    # every tab page pointing at the old, swept data-*.*.js asset — 404 on
    # all nine live tab documents (2026-10-28, commit 83cb2ed4).
    if ! refresh_site; then
      log "FAIL build after skip-confirm; skipping slot"
      exit 1
    fi
    SKIP_FILES=(data/polls.json "${SITE_FILES[@]}")
    git add "${SKIP_FILES[@]}" || true
    SKIP_ISO="$(git diff --cached -U0 data/polls.json | grep -o '+ *"20[0-9-]*"' | tr -d '+ " ' | head -1)"
    MSG="Confirm skipped Essential slot $SKIP_ISO"
    if git diff --cached --quiet; then
      log "skip-confirm recorded slot $SKIP_ISO but nothing staged to commit; leaving tree for review"
      exit 1
    fi
    if ! git commit -m "$MSG" >> "$LOG" 2>&1; then
      log "FAIL git commit after skip-confirm; no commit made"
      exit 1
    fi
    if push_main "$MSG" "${SKIP_FILES[@]}"; then
      log "OK committed + pushed: $MSG"
    else
      log "FAIL git push (commit kept locally)"
    fi
  elif [ $CONFIRM -ne 0 ]; then
    log "skip-confirm refused (see above); human review needed"
  fi
  warn_check # everything any commit carried is already pushed
  exit 0
fi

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

# essential-src has no tracked files (the extractor writes the CSV directly);
# add it only if this run produced snapshots, so a fresh checkout doesn't fail
# the add with "pathspec did not match". The direction-groups and one-offs
# stores ride the poll commit when their waves land together; the adjudicated
# ledger rides either when Matilda's routing call settled this run.
ESS_FILES=(data/essential-report.csv data/polls.json data/essential-direction-groups.json data/essential-one-offs.json "${SITE_FILES[@]}")
[ -f "$OO_LEDGER" ] && ESS_FILES+=("$OO_LEDGER")
git add "${ESS_FILES[@]}" || { log "FAIL git add"; exit 1; }
[ -d .build/essential-src ] && git add .build/essential-src/ || true
if ! git commit -m "$MSG" >> "$LOG" 2>&1; then
  log "FAIL git commit"
  exit 1
fi
[ -d .build/essential-src ] && ESS_FILES+=(.build/essential-src/)
if ! push_main "$MSG" "${ESS_FILES[@]}"; then
  exit 1
fi
log "OK committed + pushed: $MSG"
warn_check # the alarms, last: everything that landed is committed and pushed
exit 0
