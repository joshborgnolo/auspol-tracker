# Once-weekly, data-only refresh of the external seat-model comparison store.
# The caller is .github/workflows/external-models-update.yml via poll-agent.
set -uo pipefail
REPO="$(cd "$(dirname "$0")/.." && pwd)"
cd "$REPO"
LOG_DIR=".build/logs"
LOG="$LOG_DIR/external-models.log"
mkdir -p "$LOG_DIR"
log() { echo "$(date '+%Y-%m-%d %H:%M:%S') $*" | tee -a "$LOG"; }
. "$REPO/.build/git-push-main.sh"
acquire_slot_lock
if git diff --quiet && git diff --cached --quiet; then
  freshness_sync || exit 0
else
  log "FAIL working tree dirty (uncommitted changes present); refusing to write & commit"
  exit 1
fi

EXTRACT_OUT="$(node .build/external-seat-models.mjs --apply 2>&1)"
CODE=$?
printf '%s\n' "$EXTRACT_OUT" >> "$LOG"
LAST_LINE="$(printf '%s\n' "$EXTRACT_OUT" | tail -1)"
if [ "$CODE" -ne 0 ]; then
  log "FAIL extract (exit $CODE): $LAST_LINE"
  exit "$CODE"
fi
case "$LAST_LINE" in
  MODEL_STATUS*) ;;
  *) log "FAIL extract (no MODEL_STATUS line): $LAST_LINE"; exit 1 ;;
esac

if ! node .build/test-external-seat-models.mjs >> "$LOG" 2>&1; then
  log "FAIL reader/schema fixtures; no commit made"
  exit 1
fi
if ! node .build/newtracker/validate.mjs >> "$LOG" 2>&1; then
  log "FAIL validate; no commit made"
  exit 1
fi

CHANGED="$(printf '%s\n' "$LAST_LINE" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s.replace(/^MODEL_STATUS /,"")).changed))')"
FAILURES="$(printf '%s\n' "$LAST_LINE" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s.replace(/^MODEL_STATUS /,"")).failures.join(", ")))')"
if [ "$CHANGED" = true ]; then
  FILES=(data/external-seat-models.json)
  # the outside models' chart on /model2/ reads this at load; a failure leaves yesterday's
  if node .build/model2/outside.mjs >> "$LOG" 2>&1; then
    FILES+=(model2/data/outside.json)
  else
    log "WARN model2 outside models not refreshed"
    git checkout -- model2/data/outside.json 2>/dev/null
  fi
  git add "${FILES[@]}" || { log "FAIL git add"; exit 1; }
  MSG="Refresh external seat model snapshots $(date +%F)"
  if ! git commit -m "$MSG" >> "$LOG" 2>&1; then
    log "FAIL git commit"
    exit 1
  fi
  if ! push_main "$MSG" "${FILES[@]}"; then
    exit 1
  fi
  log "OK committed + pushed: $MSG"
fi
if [ -n "$FAILURES" ]; then
  log "FAIL sources requiring repair: $FAILURES (previous data retained; see data/external-seat-models.json health)"
  exit 1
fi
exit 0
