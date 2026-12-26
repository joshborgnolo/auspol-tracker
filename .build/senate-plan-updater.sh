#!/bin/bash
# Daily APH Senate roster/seating refresh. Quiet runs fetch two small JSON files.
set -uo pipefail
REPO="$(cd "$(dirname "$0")/.." && pwd)"
cd "$REPO"
LOG_DIR=".build/logs"
LOG="$LOG_DIR/senate-plan.log"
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

OUT="$(node .build/map/senate-refresh.mjs --apply 2>&1)"
CODE=$?
printf '%s\n' "$OUT" >> "$LOG"
LAST_LINE="$(printf '%s\n' "$OUT" | tail -1)"
if [ "$CODE" -ne 0 ]; then log "FAIL refresh (exit $CODE): $LAST_LINE"; exit "$CODE"; fi
STATUS="${LAST_LINE#SENATE_PLAN_STATUS }"
if [ "$STATUS" = "$LAST_LINE" ]; then log "FAIL refresh (no SENATE_PLAN_STATUS): $LAST_LINE"; exit 1; fi
read -r APPLIED AS_OF PLAN < <(printf '%s' "$STATUS" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const x=JSON.parse(s);console.log(x.applied,x.asOf,x.plan);})')
if [ "$APPLIED" != true ]; then exit 0; fi

if ! SENATE_PLAN="$PLAN" node .build/map/senate.mjs >> "$LOG" 2>&1; then log "FAIL Senate generator"; exit 1; fi
if ! node .build/test-senate-refresh.mjs >> "$LOG" 2>&1; then log "FAIL refresh fixtures"; exit 1; fi
if ! node .build/map/assemble.mjs >> "$LOG" 2>&1; then log "FAIL map assembly"; exit 1; fi
if ! node .build/test-map-senate.mjs >> "$LOG" 2>&1; then log "FAIL Senate test"; exit 1; fi
if ! refresh_site; then log "FAIL site refresh"; exit 1; fi

FILES=("$PLAN" "map/data/senate-now.json" "map/data/senate-floor-$AS_OF.json"
  "map/map.js" "map/index.html" "electoral-map/index.html")
MSG="Update Senate seating plan $AS_OF"
if ! git add "${FILES[@]}" "${SITE_FILES[@]}"; then log "FAIL git add"; exit 1; fi
if ! git commit -m "$MSG" >> "$LOG" 2>&1; then log "FAIL git commit"; exit 1; fi
if ! push_main "$MSG" "${FILES[@]}"; then exit 1; fi
log "OK committed + pushed: $MSG"
