#!/usr/bin/env bash
# land.sh – tests what you have committed on a branch, then puts it on main.
#   bash .build/land.sh        about 10 minutes: run it in the background
# It rebases on main, pushes to a land/… branch, runs the `tests` workflow there and
# pushes to main only if that is green. Changes that `tests` doesn't run for on main
# (its `paths`) go straight on. If main moves meanwhile, it rebases again: a clean
# rebase lands, and tests.yml tests the result on main; a conflict stops.
set -uo pipefail
cd "$(git rev-parse --show-toplevel)" || exit 2
POLL="${LAND_POLL:-20}"; LIMIT="${LAND_LIMIT:-2700}"
say() { echo "land: $*"; }
die() { echo "land: $*" >&2; exit 1; }

[ -z "$(git status --porcelain --untracked-files=no)" ] || die "commit your changes first"
rebase() {
  git fetch -q origin main || die "couldn't fetch main"
  git rebase -q origin/main || { git rebase --abort; die "this conflicts with main. Rebase on origin/main yourself, rebuild rather than merging built files, and run this again"; }
}
rebase
[ "$(git rev-parse HEAD)" != "$(git rev-parse origin/main)" ] || { say "nothing to land"; exit 0; }

# the same paths as tests.yml's push trigger
if git diff --name-only origin/main HEAD | grep -qE '^(\.build/|data/|\.github/workflows/|package[^/]*\.json$)'; then
  branch="land/$(git rev-parse --short HEAD)"
  git push -q -f origin "HEAD:refs/heads/$branch" || die "couldn't push $branch"
  trap 'git push -q origin --delete "$branch" 2>/dev/null' EXIT
  tested=$(git rev-parse HEAD)
  gh workflow run tests.yml --ref "$branch" >/dev/null || die "couldn't start the tests"
  id=""; waited=0
  while [ "$waited" -le "$LIMIT" ]; do
    if [ -z "$id" ]; then
      id=$(gh run list -w tests.yml -b "$branch" -e workflow_dispatch -L 1 --json databaseId,headSha --jq ".[]|select(.headSha==\"$tested\")|.databaseId" 2>/dev/null)
      [ -n "$id" ] && say "testing on $branch: $(gh run view "$id" --json url --jq .url)"
    fi
    if [ -n "$id" ]; then
      state=$(gh run view "$id" --json status,conclusion --jq '.status+" "+.conclusion' 2>/dev/null)
      case "$state" in "completed "*) break ;; esac
    fi
    sleep "$POLL"; waited=$((waited + POLL))
  done
  case "${state:-}" in
    "completed success") say "tests passed" ;;
    "completed "*)
      gh run view "$id" --log-failed 2>/dev/null | grep -oE 'FAILED  .*' | sort -u | head -20 >&2
      die "not landed: the tests ended in ${state#completed }. Fix it, commit and run this again" ;;
    *) die "not landed: no result after $((LIMIT / 60)) minutes" ;;
  esac
fi

for _ in 1 2 3; do
  rebase
  node .build/check-asset-refs.mjs --tree HEAD >/dev/null || die "not landed: a page names a file the commit doesn't have. Rebuild, commit and run this again"
  if AUSPOL_WRITER=1 git push -q origin HEAD:main; then say "on main: $(git rev-parse --short HEAD)"; exit 0; fi
done
die "main kept moving; run this again"
