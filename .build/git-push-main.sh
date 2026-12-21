# Shared push-with-retry for the *-updater.sh wrappers.
#
# Why this exists: every wrapper extracts, validates, builds, commits, then
# pushes to main. Another writer (a sibling house's CI run, the laptop's
# launchd copy, a human) can land a commit between our freshness pre-flight
# and our push — git rejects the push non-fast-forward. Writers no longer
# queue behind one another in CI (each house has its own concurrency group;
# a single shared group made GitHub cancel waiting runs), so this function is
# what makes concurrent writers safe, and it has three rungs:
#
#   1. Rebase onto origin/main with the GENERATED files (index.html, feed,
#      sitemap, robots, assets/, the gen-data dataset) resolved blindly — both
#      sides rebuilt them, a textual merge of two builds is meaningless, and
#      the next step regenerates them from the merged data anyway. Before
#      2026-09-25 those files conflicted on every race, so the retry failed
#      exactly when it was needed (DemosAU, 2026-09-17).
#   2. Rebuild against the merged tree (validate + refresh_site), amend,
#      push. A rebase that leaves nothing of ours — the other writer landed
#      the same wave — is success with nothing to push.
#   3. A rebase that conflicts on DATA (two houses' rows side by side in
#      polls.json), or a second rejection: reset to origin/main and re-run
#      the whole wrapper ONCE on the fresh base. The extractors are
#      idempotent, so the re-run re-derives our rows on top of theirs. Only
#      a race lost twice fails the slot, logged as "FAIL push race" — which
#      .build/classify-failure.mjs treats as transient, not as a defect.
#
# Source AFTER the wrapper defines REPO, LOG and log(). Usage:
#   push_main <commit-message> <file> [<file>...]   (a wrapper's FILES array:
#   its own paths + "${SITE_FILES[@]}", defined below)
# where <file>... is exactly the set the commit was staged from; the amend
# path re-stages it so regenerated artifacts land in the same commit. A list
# naming any generated file (index.html, assets/…) is the signal that the
# merged tree needs a rebuild before the retry.
#
# Agent sessions (AUSPOL_PR_GATE=1, set by agent-repair.yml's repair job and
# by newspoll-watch.yml's filer): the agent works credential-free and the
# calling workflow owns every remote op, so this function must NOT push — it
# leaves the commit local and returns success so the wrapper pipeline
# completes. agent-repair.yml's publish job then gates the commits in a
# fresh job and pushes them itself; the Newspoll filer's session instead
# runs on a repair branch its caller pushes afterwards.

# Generated paths a rebase may resolve blindly (rung 1), as gitattributes
# lines. prediction/ is NOT here: refresh-prediction.mjs, not build.mjs,
# writes it, so a conflict there takes rung 3 and the re-run regenerates it.
# vic/index.html IS here: BUILD_JUR=vic build.mjs writes it and refresh_site
# regenerates it on rung 2 like the rest.
push_main_regen_attrs() {
  printf '%s merge=auspol-regen\n' index.html feed.xml sitemap.xml robots.txt \
    old/index.html vic/index.html 'assets/**' '.build/newtracker/assets/**'
}

# The wrapper that sourced this file, and its arguments, for rung 3. Only a
# .build wrapper can be re-run; an inline workflow step that sources this
# file (citation-check, np-score) commits files nobody else writes, so it
# never needs to.
PUSH_MAIN_SELF=""
case "$0" in
  *-updater.sh|*prediction-refresh.sh|*seat-model-refresh.sh) PUSH_MAIN_SELF="${REPO:-.}/.build/$(basename "$0")" ;;
esac
PUSH_MAIN_ARGV=("$@")

# Torn-tree refusal — the last gate before main moves. The worktree checks
# can't see the deletion-only tear: refresh_site's check-asset-refs audits
# pages against files ON DISK, but `git add assets/` in stage_dataset also
# stages DELETIONS, and a file can be missing from the worktree while its
# pages sit unchanged in HEAD (2026-10-31: a sibling rebuild in the shared
# checkout re-hashed and swept late-css.deff1edb.js and
# rd-public-opinion.7f636c3b.js; the vic commit's assets/ staging carried
# the deletions, the federal pages pointing at them stayed on main, and the
# Now page rendered without its late styles until the files were restored).
# HEAD is by then exactly what would land, so audit ITS tree.
push_main_torn_guard() {
  local chk="${REPO:-.}/.build/check-asset-refs.mjs"
  # absent in test-push-main's toy repo, which carries this file alone
  [ -f "$chk" ] || return 0
  if ! node "$chk" --tree HEAD >> "$LOG" 2>&1; then
    log "FAIL asset-ref check on the committed tree: a page references a file the commit does not carry; refusing to push"
    return 1
  fi
  return 0
}

push_main() {
  local msg="$1"; shift
  if [ "${AUSPOL_PR_GATE:-}" = "1" ]; then
    log "agent session (AUSPOL_PR_GATE=1): commit left local; the calling workflow owns the push"
    return 0
  fi
  push_main_torn_guard || return 1
  if git push origin HEAD:main >> "$LOG" 2>&1; then
    return 0
  fi
  log "push rejected; rebasing onto origin/main (generated files are rebuilt, not merged)"
  local f rebuild=false
  for f in "$@"; do
    case "$f" in index.html|old/index.html|feed.xml|sitemap.xml|robots.txt|vic/index.html|assets|assets/*) rebuild=true ;; esac
  done
  # rung 1 — the attributes live in a scratch file inside .git, named by -c
  # for this one command, so no human merge ever inherits the blind driver
  local attrs
  attrs="$(git rev-parse --git-dir)/auspol-regen.attributes"
  push_main_regen_attrs > "$attrs"
  if ! git -c core.attributesFile="$attrs" \
         -c merge.auspol-regen.name="generated file: rebuilt after the rebase" \
         -c merge.auspol-regen.driver=true \
         pull --rebase origin main >> "$LOG" 2>&1; then
    git rebase --abort >> "$LOG" 2>&1 || true
    push_main_rerun "the rebase onto origin/main conflicted on data"
    log "FAIL push race: the rebase onto origin/main conflicted on data (commit kept locally: $msg)"
    return 1
  fi
  # rung 2
  if [ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ]; then
    log "nothing of ours left after the rebase — origin/main already carries it; nothing to push"
    return 0
  fi
  if $rebuild; then
    if ! node .build/newtracker/validate.mjs >> "$LOG" 2>&1; then
      log "FAIL validate after rebase; retry abandoned (commit kept locally)"
      return 1
    fi
    # the full redraw, not a bare build: the merged tree may carry the other
    # writer's wave, which moves the card and favicon too
    if ! refresh_site; then
      log "FAIL build after rebase; retry abandoned (commit kept locally)"
      return 1
    fi
  fi
  if ! git add "$@" >> "$LOG" 2>&1; then
    log "FAIL git add after rebase"
    return 1
  fi
  if ! git commit --amend --no-edit >> "$LOG" 2>&1; then
    log "FAIL amend after rebase"
    return 1
  fi
  push_main_torn_guard || return 1
  if ! git push origin HEAD:main >> "$LOG" 2>&1; then
    push_main_rerun "the push after the rebase was rejected too"
    log "FAIL push race: the push after the rebase was rejected too (commit kept locally: $msg)"
    return 1
  fi
  return 0
}

# Rung 3: reset to origin/main and exec the wrapper again, once. Returns (1)
# only when a re-run is not possible — no wrapper to re-run, or this IS the
# re-run — so the caller falls through to its FAIL line.
push_main_rerun() {
  [ -n "$PUSH_MAIN_SELF" ] && [ -f "$PUSH_MAIN_SELF" ] || return 1
  [ "${AUSPOL_PUSH_RERUN:-}" = "1" ] && return 1
  log "push race ($1); resetting to origin/main and re-running $(basename "$PUSH_MAIN_SELF") once — the extractors are idempotent"
  git fetch -q origin main >> "$LOG" 2>&1 || true
  git reset -q --hard origin/main >> "$LOG" 2>&1 || return 1
  # exec skips the EXIT trap, so hand the writers lock back first — the
  # re-run takes it again
  [ -n "${SLOT_LOCK_DIR:-}" ] && rm -rf "$SLOT_LOCK_DIR"
  trap - EXIT
  export AUSPOL_PUSH_RERUN=1
  exec bash "$PUSH_MAIN_SELF" ${PUSH_MAIN_ARGV[@]+"${PUSH_MAIN_ARGV[@]}"}
}

# ---------------------------------------------------------------------------
# Slot lock — one repo-wide lock for every writing wrapper.
#
# Why: the launchd shim locks per-wrapper (it stops a job overlapping
# ITSELF), but several plists share the same calendar slot and every
# extractor does read-modify-write on data/polls.json in this one checkout.
# Two wrappers a minute apart could each append disjoint waves to their own
# in-memory copy, and the second write would silently clobber the first in
# the working file. mkdir is atomic, so it is the mutex; a pid file inside
# lets a later slot reap the lock of a wrapper that died mid-run.
#
# Usage: acquire_slot_lock   — takes the lock (waiting up to SLOT_LOCK_WAIT
# for a live holder) or exits 0 (slot skipped).
# The lock releases itself via an EXIT trap.
#
# SLOT_LOCK_MAX_AGE is the staleness ceiling: a live pid is NOT proof of a
# healthy holder — a wrapper wedged on a hung fetch or a stray Chrome would
# otherwise keep the lock (and silence every later slot) forever. Past the
# ceiling the lock is broken loudly. The pid itself is never killed: pid
# numbers recycle, and kill -0 cannot tell a wedged wrapper from an
# innocent process that inherited the number.
SLOT_LOCK_MAX_AGE=2700 # 45 min — the longest legitimate wrapper run is well under this
# SLOT_LOCK_WAIT: how long to wait for a LIVE holder before skipping. Several
# plists share morning slots, and skipping on first contact dropped real
# slots (2026-09-23 06:12: Roy Morgan and Resolve both skipped behind one
# holder). Waiting costs nothing — the waiter's freshness_sync runs after the
# holder's push. The lock probe sets 0 so it answers instantly.
SLOT_LOCK_WAIT="${SLOT_LOCK_WAIT:-900}"
SLOT_LOCK_POLL="${SLOT_LOCK_POLL:-20}"
SLOT_LOCK_DIR=""
acquire_slot_lock() {
  SLOT_LOCK_DIR="$REPO/.build/locks/writers.lock"
  # The locks parent is gitignored, so it never exists in a fresh checkout —
  # create it explicitly or the atomic mkdir below fails at every slot.
  mkdir -p "$(dirname "$SLOT_LOCK_DIR")" 2>/dev/null || true
  local waited=0 oldpid lock_mtime lock_age
  while :; do
    if [ -d "$SLOT_LOCK_DIR" ]; then
      oldpid=""
      [ -f "$SLOT_LOCK_DIR/pid" ] && oldpid="$(cat "$SLOT_LOCK_DIR/pid" 2>/dev/null)"
      lock_age=999999
      lock_mtime="$(stat -c %Y "$SLOT_LOCK_DIR" 2>/dev/null || stat -f %m "$SLOT_LOCK_DIR" 2>/dev/null)"
      [ -n "$lock_mtime" ] && lock_age=$(( $(date +%s) - lock_mtime ))
      # A holder mkdirs, then writes its pid: a pidless dir seconds old is
      # a live holder mid-acquire, not a stale lock to reap.
      if [ -z "$oldpid" ] && [ "$lock_age" -lt 10 ] && [ "$waited" -lt "$SLOT_LOCK_WAIT" ]; then
        sleep 1; waited=$(( waited + 1 ))
        continue
      fi
      if [ -n "$oldpid" ] && kill -0 "$oldpid" 2>/dev/null; then
        if [ "$lock_age" -lt "$SLOT_LOCK_MAX_AGE" ]; then
          if [ "$waited" -lt "$SLOT_LOCK_WAIT" ]; then
            [ "$waited" -eq 0 ] && log "writers lock held by pid $oldpid; waiting up to ${SLOT_LOCK_WAIT}s"
            sleep "$SLOT_LOCK_POLL"; waited=$(( waited + SLOT_LOCK_POLL ))
            continue
          fi
          log "another wrapper holds the writers lock (pid $oldpid); skipping slot"
          exit 0
        fi
        log "WARN writers lock held $(( lock_age / 60 ))min by live pid $oldpid (> $(( SLOT_LOCK_MAX_AGE / 60 ))min ceiling) — treating as wedged and breaking"
      else
        log "reaping stale writers lock (pid ${oldpid:-unknown} no longer running)"
      fi
      rm -rf "$SLOT_LOCK_DIR"
    fi
    if mkdir "$SLOT_LOCK_DIR" 2>/dev/null; then
      break
    fi
    # A sibling won the mkdir race between our check and our mkdir: its lock
    # dir now exists, so go round and wait on it. No dir at all means the
    # mkdir itself is broken — the 2026-09-05..07 outage signature the lock
    # probe greps for — so fail fast with that exact line.
    if [ -d "$SLOT_LOCK_DIR" ] && [ "$waited" -lt "$SLOT_LOCK_WAIT" ]; then
      sleep 1; waited=$(( waited + 1 ))
      continue
    fi
    log "writers lock lost to a concurrent wrapper; skipping slot"
    exit 0
  done
  [ "$waited" -gt 0 ] && log "writers lock acquired after waiting ${waited}s"
  echo $$ > "$SLOT_LOCK_DIR/pid"
  trap 'rm -rf "$SLOT_LOCK_DIR"' EXIT
  # The laptop's launchd jobs run in a clone nobody edits (run.sh sets
  # AUSPOL_RUNNER_CLONE=1; see .build/install-launchd.sh). A dirty tree
  # there can only be the leftovers of a run that died mid-write — a lid
  # closed mid-crawl — and the wrappers' dirty-tree guard would then refuse
  # every later slot. Discard them, under the lock so no live run is
  # touched. Never in a checkout people work in: there the guard stands.
  if [ "${AUSPOL_RUNNER_CLONE:-}" = "1" ] && ! { git diff --quiet && git diff --cached --quiet; }; then
    log "runner clone: discarding an interrupted run's uncommitted leftovers"
    git reset -q --hard HEAD >> "$LOG" 2>&1 || true
  fi
}

# ---------------------------------------------------------------------------
# freshness_sync — the pre-flight every writing wrapper used to copy-paste:
# fetch, ff-only onto origin/main, skip the slot if the local tree can't
# fast-forward. The old version had a wedge: when push_main's retry fails it
# keeps the commit locally, and from then on ff-only failed on EVERY slot —
# logged at exit 0, so the local job never contributed again and nothing
# ever said so. Now:
#   1. kept commit tree-identical to origin/main (the common case — the CI
#      twin won the race and landed the same rows) → reset to origin/main,
#      slot proceeds. Nothing is lost: identical trees, and the object
#      stays in the reflog.
#   2. genuinely diverged content → one rebase attempt; on conflict, abort
#      and skip the slot with a WARN so the log line greps differently.
# Callers expect: fresh tree check is the caller's job (dirty tree → no
# sync at all, as before); returns 0 when main is synced, 1 to skip.
freshness_sync() {
  # main only: in CI's depth-1 checkout a bare `git fetch origin` pulled the
  # other branches' whole history, 8–9s of every run (0.6s for main alone)
  git fetch -q origin main || true
  if git merge --ff-only origin/main >> "$LOG" 2>&1; then
    return 0
  fi
  # A failed ff with a clean tree means local main has commits origin lacks
  # (behind-only is a fast-forward, and clean was checked by the caller).
  if git diff --quiet origin/main HEAD; then
    log "local main's kept commit is tree-identical to origin/main (lost push race); resetting to origin/main"
    if git reset --hard origin/main >> "$LOG" 2>&1; then
      return 0
    fi
    log "WARN reset to origin/main failed; skipping slot"
    return 1
  fi
  log "local main diverged from origin/main; attempting one rebase recovery"
  if git rebase origin/main >> "$LOG" 2>&1; then
    log "rebased kept local commit(s) onto origin/main; continuing slot"
    return 0
  fi
  git rebase --abort >> "$LOG" 2>&1 || true
  log "WARN local main diverged from origin/main (kept commits conflict); skipping slot"
  return 1
}

# ---------------------------------------------------------------------------
# SITE_FILES — what refresh_site (below) writes that a data commit carries:
# the wrappers' `git add` and push_main lists are "<the house's own files>
# + ${SITE_FILES[@]}". One list beside the function that writes the files,
# instead of the same ten paths twice in each of eleven wrappers: when the
# favicon PNG joined the build (2026-09-19) its three files had to be added
# to all twenty-two copies by hand. stage_dataset also stages assets/ whole
# (hashed fonts and cycle-source rename themselves), so a file under assets/
# can't be left behind even if it's missing here. vic/index.html joined the
# list when refresh_site began regenerating /vic/ too (2026-10-09); the
# per-tab pages joined when the tabs became real pages (2026-10-10) — Vic's
# allpolls/info pair too (it has no cycles page until a term closes).
# shellcheck disable=SC2034 # read by the wrappers that source this file
# data/changelog.json joined when the Info-tab change log learned to append
# itself on every federal refresh (2026-10-12): gen-data writes it under
# AUSPOL_SITE_REFRESH, which only the two federal builds below set, so every
# data commit has to carry it or the tree stays dirty for the next slot.
# changelog/index.html joined the same day, when the change log became a
# page of its own – and stays on the list after 2026-10-15, when the change
# log moved out of Info into the ☰ menu as a tab page of the 5a block (the
# 5c satellite console page is gone; a quiet refresh writes the same
# bytes). flows-explained/index.html (the explainer as a main-build tab
# page) and its preference-flows/ redirect stub joined 2026-10-15 too.
# data/income-dist.json joined 2026-10-16 with the Who-votes Income tab's
# standardised pooling: gen-data reads it every build, so a data commit
# must carry it alongside the other generated files or a fresh clone's
# build emits the roster without the income tab. ad-hocs/index.html joined
# 2026-10-17 with the ☰ menu's Ad hocs catalogue page; hidden for part of
# its first day (user call), it rejoined when the page was re-shown. On
# 2026-10-18 the page became beyond-the-vote/index.html (curated and
# renamed) and ad-hocs/index.html a hand-kept redirect stub, which stays on
# the list like preference-flows/ (a quiet refresh writes the same bytes).
# On 2026-10-21 the URL moved to public-opinion/index.html and
# beyond-the-vote/index.html became a hand-kept redirect stub in its turn.
# assets/tile-art*.svg joined 2026-10-25: the tide band's recolour is
# computed at build time (build.mjs + tide-art.mjs, weekly vote-weighted
# draw) and the federal build rewrites both files, so a refresh commit that
# carried the rebuilt index.html but not them would split the two copies
# of the art (main page inline, satellites via these files).
# allpolls/retro/index.html joined 2026-11-08: the retro All polls page
# (.build/retro/allpolls.mjs), which the federal build writes from the same
# dataset, so every refresh rewrites it with the new poll's row.
# retro/index.html and cycles/retro/index.html joined 2026-11-09: the retro
# Now and Past cycles pages (.build/retro/now.mjs, cycles.mjs), read off the
# modern pages this build writes, so every refresh rewrites them too.
# info/retro/index.html joined the same day (.build/retro/info.mjs): Info's
# entries quote the live interval and final-poll record, so it moves too.
# Since 1 Dec 2026 the root index.html is the new site's front page (its other
# pages are staged by stage_dataset), and the tracker as it was lives in old/.
# The stubs at the addresses it left (allpolls/ and the rest) never move.
# 404.html joined the generated root-site files with Dawn's not-found page.
SITE_FILES=(index.html 404.html feed.xml sitemap.xml robots.txt vic/index.html
  old/index.html old/cycles/index.html old/allpolls/index.html old/allpolls/retro/index.html old/info/index.html
  old/retro/index.html old/cycles/retro/index.html old/info/retro/index.html
  old/disagreement/index.html old/leans/index.html old/flows/index.html
  old/flows-explained/index.html
  old/public-opinion/index.html beyond-the-vote/index.html ad-hocs/index.html
  vic/allpolls/index.html vic/info/index.html
  vic/disagreement/index.html vic/leans/index.html vic/flows/index.html
  old/changelog/index.html
  data/changelog.json data/demographic-loss-rankings.json data/demographic-loss-rankings.md
  data/income-dist.json data/vote-history-model.json data/vote-history-weekly.json
  assets/auspol-card.png assets/auspol-card.json assets/auspol-latest.json
  assets/favicon.svg assets/favicon-192.png assets/favicon-192.json favicon.ico
  assets/tile-art.svg assets/tile-art-dark.svg)
# vic/cycles/index.html joins the list only once it EXISTS: the vic build
# (build.mjs's 5a block) emits the page as soon as the Vic data records a
# past term, and the sitemap's VIC_TAB_IDS lists it from the same day — so a
# refresh commit must carry it or the live sitemap links a 404. The path is
# absent until then, and a plain member above would break every wrapper:
# `git add` errors on a pathspec with no match. Wrappers cd to $REPO before
# sourcing this file, so the -f test scopes exactly like SITE_FILES itself.
if [[ -f vic/cycles/index.html ]]; then
  SITE_FILES+=(vic/cycles/index.html)
fi

# ---------------------------------------------------------------------------
# refresh_site — the shared validate-then-write half of every data wrapper:
# build → gated share-card redraw → gated favicon redraw → restamp build →
# vic build.
#
# Why the builds and renders interleave this way: render-card draws from the
# BUILT page, so the build has to run first or the card previews yesterday's
# figures and gets committed a wave stale (the pre-2026-09-07 render-then-
# build order did exactly that — the stamp it committed was one wave behind
# the data). And og:image is stamped with the card's date at build time, so
# a redraw must be followed by a restamp build. render-card gates itself on
# assets/auspol-card.json vs assets/auspol-latest.json and no-ops before
# launching Chrome when nothing the card shows has moved; render-favicon does
# the same against the hash of assets/favicon.svg (the data glyph moves with
# every poll add or 2PP move, so the PNG Google Search crawls stays in step
# — the pre-gate PNG redraw was manual and drifted). Both renders are
# cheap no-ops when nothing moved, and a redraw failure warns rather than
# blocking the data commit over a preview image.
refresh_site() {
  # AUSPOL_SITE_REFRESH marks the two true federal refresh builds: gen-data
  # appends to data/changelog.json only under it (see §8d there) - never in
  # the vic build, never in push_main's rebase rebuild, never in tests.
  if ! AUSPOL_SITE_REFRESH=1 node .build/newtracker/build.mjs >> "$LOG" 2>&1; then
    log "FAIL build (pre-card)"; return 1
  fi
  if ! node .build/newtracker/render-card.mjs >> "$LOG" 2>&1; then
    log "WARN render-card failed; shipping with the previous card"
    echo "::warning::render-card failed; shipped the previous card"
  fi
  if ! node .build/newtracker/render-favicon.mjs >> "$LOG" 2>&1; then
    log "WARN render-favicon failed; shipping with the previous favicon PNG"
    echo "::warning::render-favicon failed; shipped the previous favicon PNG"
  fi
  if ! AUSPOL_SITE_REFRESH=1 node .build/newtracker/build.mjs >> "$LOG" 2>&1; then
    log "FAIL build (card restamp)"; return 1
  fi
  # /vic/ is this same build on Victorian data (BUILD_JUR=vic), and nothing
  # else writes vic/index.html – regenerate it on every refresh or the page
  # rots against the shared templates, assets and fonts. The worked failure
  # is the 2026-10-09 site-check red train: a federal font-list change swept
  # the italic-600 woff2 the five-day-old vic @font-face still pointed at,
  # and site-check failed class 2 on all fifteen pushes that day. Warn-only,
  # like the card and favicon renders: a vic break must never block a
  # federal data commit – test-vic-build (npm test) is the red surface.
  if ! BUILD_JUR=vic node .build/newtracker/build.mjs >> "$LOG" 2>&1; then
    log "WARN vic build failed; vic/index.html left stale"
    echo "::warning::vic build failed; vic/index.html left stale"
  fi
  # The last word before anything stages: every page's local asset refs must
  # resolve to tracked files. The 2026-10-28 seven-hour outage was a torn
  # COMMIT (partial add list carried the renamed data bundle while the tab
  # pages still pointed at the swept one) — nothing saw the tree as the live
  # site would. This check is the refusal: a torn tree cannot be committed
  # by any wrapper at all; npm test runs it too so a torn push goes red.
  if ! node .build/check-asset-refs.mjs >> "$LOG" 2>&1; then
    log "FAIL asset-ref check: a page references a file not in the tree; refusing to commit over a torn tree"
    return 1
  fi
  stage_dataset
  return 0
}

# ---------------------------------------------------------------------------
# stage_dataset — gen-data's two outputs are tracked, and every build
# rewrites them. A commit that carries the rebuilt index.html has to carry
# them too, or it leaves them modified in the working tree. A CI runner
# never notices; the laptop's next launchd slot finds the tree dirty and
# refuses to run, and so does every slot after it, until some unrelated
# commit happens to carry the files (2026-09-23: the 06:55 News24 commit
# left the dataset behind and the 12:00 slot refused). refresh_site and
# push_main's rebuild stage them; a wrapper that runs build.mjs itself calls
# this before committing.
# oneoffs-source.json joined the list 2026-10-29: gen-data rewrites it every
# build from the one-off stores, and the essential updater's one-offs sidecar
# (same day) is the first wrapper lane that can move it on a quiet slot — a
# commit that missed it left the tree dirty for the next launchd slot.
SITE_PAGE_DIRS="index.html 404.html polls/ next/ leadership-ratings/ mood/ public-opinion/ issues/ demographics/ past-cycles/ poll-disagreement/ polls-vs-results/ decidedness/ electoral-map/ contact/ feedback/ downloads/ aes-trends/ vote-switching/ preference-flows/ economy/ changelog/"
GEN_DATASET=".build/newtracker/assets/9f09dca2-bd46-49a8-8ae1-51847608cf92.js .build/newtracker/assets/cycle-source.json .build/newtracker/assets/oneoffs-source.json"
stage_dataset() {
  # shellcheck disable=SC2086 # three fixed paths, split on purpose
  git add $GEN_DATASET >> "$LOG" 2>&1 || true
  # build.mjs names cycle-source and the webfonts by content hash and sweeps
  # the old names; the wrappers' explicit add lists name neither, so a build
  # that renamed one would commit an index.html pointing at an unstaged
  # file. Stage assets/ whole (adds, renames and deletions) — the wrappers
  # only get here on a clean tree, so nothing foreign rides along.
  git add assets/ >> "$LOG" 2>&1 || true
  # The root pages joined 2026-11-25 as /dawn/ (the site's front pages since
  # 1 Dec 2026): every federal build writes them (.build/dawn/build.mjs) from
  # the dawn-*.json gen-data rewrites, so a commit that missed them would
  # leave the tree dirty for the next launchd slot. Stage each page's folder
  # whole, each hashed sidecar's adds and deletions, old/ and the
  # intermediates, each in its own add: a pathspec that matched nothing must
  # never cost the dataset above its staging.
  local p
  for p in $SITE_PAGE_DIRS 'hist.*.json' 'ghist.*.json' 'groups.*.json' 'issueshist.*.json' \
           'cycle-source.*.json' 'po.*.json' 'po-app.*.js' 'ticker.*.js' old/ '.build/newtracker/assets/dawn-*.json'; do
    git add -A -- "$p" >> "$LOG" 2>&1 || true
  done
}

# ---------------------------------------------------------------------------
# refresh_crosstabs — the Snapshot's crosstab panels ride along with a data
# update. .build/vote-switching.mjs ("Where One Nation's new voters came
# from") and .build/demographics.mjs ("The vote by age, gender and
# education") read the new wave's tables into data/vote-switching.json and
# data/demographics.json; call this before refresh_site so the page carries
# them, and stage those files with the rest.
#
# Non-fatal by design: a table that can't be read yet stays pending in the
# script and is retried by later runs and by the weekly crosstabs-update,
# whose wrapper (not this) fails once a wave has been pending too long. A
# VI update never waits on a crosstab. Each pending wave's reason goes to
# the log, then the script's status line.
#
# Usage: refresh_crosstabs vote-switching demographics
refresh_crosstabs() {
  local b out
  for b in "$@"; do
    if out="$(node ".build/$b.mjs" 2>&1)"; then
      echo "$out" | grep '^\(pending\|dropped\) ' | while IFS= read -r l; do log "$b: $l"; done
      log "$(echo "$out" | tail -1)"
    else
      log "WARN $b did not finish: $(node_error "$out")"
    fi
  done
  return 0
}

# The line worth logging from a node script that failed: the error it threw
# (Node prints the stack, then its own version, last), else its last line.
node_error() {
  printf '%s\n' "$1" | grep -m1 -E '^([A-Za-z]*Error|Error)\b' || printf '%s\n' "$1" | tail -1
}
