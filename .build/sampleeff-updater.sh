#!/bin/bash
# Scheduled effective-sample-size update: extract-sampleeff -> if polls.json
# changed -> validate -> render-card -> build -> commit -> push. Statement
# sources change slowly (statements post with releases and stay put), so CI
# runs it weekly, plus hourly sweeps gated by sampleeff-pending.mjs on a
# recent wave still awaiting its statement. Installed locally via launchd
# like the other house jobs, and in CI by sampleeff-update.yml. Every step logs one line to
# .build/logs/sampleeff.log; any failure exits non-zero before any commit,
# leaving the working tree for manual review.
set -uo pipefail

REPO="$(cd "$(dirname "$0")/.." && pwd)"
cd "$REPO"

LOG_DIR=".build/logs"
LOG="$LOG_DIR/sampleeff.log"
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

EXTRACT_OUT="$(node .build/extract-sampleeff.mjs 2>&1)"
CODE=$?
LAST_LINE="$(echo "$EXTRACT_OUT" | tail -1)"
if [ $CODE -ne 0 ]; then
  # exit 1 = fetch/parse, exit 2 = a guard tripped on a candidate value
  log "FAIL extract (exit $CODE): $LAST_LINE"
  exit $CODE
fi
case "$LAST_LINE" in
  SAMPLEEFF_STATUS*) log "$LAST_LINE" ;;
  *) log "FAIL extract (no SAMPLEEFF_STATUS line): $LAST_LINE"; exit 1 ;;
esac

# Relay the extractor's per-item lines into the job log: stdout is captured
# in EXTRACT_OUT, so in CI these are otherwise invisible and a samples-pass
# write that fails to land leaves no trace.
echo "$EXTRACT_OUT" | grep -E '^  (redate|stamp|method|sample|leaner|undecided|warn|ERROR|AMBIGUOUS)' | while IFS= read -r l; do
  log "extract:$l"
done

if ! echo "$LAST_LINE" | grep -q '"changed":true'; then
  # Nothing new stamped: no rebuild, no commit. Rows still on the derived
  # convention stay there until the house's own statement shows up.
  exit 0
fi

log "new sampleEff stamp(s); running validate/build/commit/push"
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

# The other stores carry a poll's dates: an Essential poll's guess gives way to
# its statement's (DATED_STORES in redate-poll.mjs; changelog.json is a site file).
FILES=(data/polls.json .build/sampleeff-src/ data/demographics.json data/vote-switching.json data/issues.json
  data/essential-one-offs.json data/newspoll-one-offs.json data/essential-direction-groups.json "${SITE_FILES[@]}")
git add "${FILES[@]}" || { log "FAIL git add"; exit 1; }
# gen-data reweights from sampleEff where present, so the derived dataset and
# every inlined script can move too (the built assets/ and the compiled
# sources under .build/newtracker/assets/)
git add assets/ .build/newtracker/assets/ >> "$LOG" 2>&1 || { log "FAIL git add assets"; exit 1; }
# Staging diagnostics: samples-pass writes were vanishing before commit while
# the run log showed samples:1; pin down where the working tree stands here.
log "pre-commit porcelain: $(git status --porcelain | head -20 | tr '\n' ';')"
log "staged: $(git diff --cached --stat | tail -8 | tr '\n' ';')"
MSG="Update effective sample sizes $(date '+%Y-%m-%d')"
if ! git commit -m "$MSG" >> "$LOG" 2>&1; then
  log "FAIL git commit"
  exit 1
fi
if ! push_main "$MSG" "${FILES[@]}" assets/ .build/newtracker/assets/; then
  exit 1
fi
log "OK committed + pushed: $MSG"
exit 0
