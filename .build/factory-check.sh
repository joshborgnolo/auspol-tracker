#!/usr/bin/env bash
# factory-check.sh – runs the tests on a committed checkout and leaves it as it was.
#   bash .build/factory-check.sh             every test
#   bash .build/factory-check.sh repo map    the data check, the build and those areas
# The build and some tests rewrite tracked files, and i247 refuses a checkout that
# changed during its check. This one must start clean, so whatever differs at the
# end was written by the run: it is named, then put back.
set -uo pipefail
cd "$(dirname "$0")/.." || exit 2
if [ -n "$(git status --porcelain)" ]; then
  echo "factory-check: commit your work first; this run puts tracked files back afterwards." >&2
  git status --short >&2
  exit 2
fi
# GitHub tests on the Node in .nvmrc; use it here too when Homebrew has it
want=$(cat .nvmrc); brewed="/opt/homebrew/opt/node@$want/bin"
if [ -x "$brewed/node" ]; then export PATH="$brewed:$PATH"; fi
case "$(node -v)" in v"$want".*) ;; *) echo "factory-check: needs Node $want, found $(node -v)" >&2; exit 2 ;; esac
if [ ! -e node_modules ]; then npm ci --ignore-scripts --no-audit --no-fund || exit 2; fi
restore() {
  local changed; changed=$(git diff --name-only)
  [ -n "$changed" ] || return 0
  echo "factory-check: the run rewrote these tracked files, now put back. If your change should have altered them, rebuild and commit them:"
  printf '%s\n' "$changed" | head -40
  git restore --worktree .
}
trap restore EXIT
if [ $# -eq 0 ]; then npm test; exit; fi
areas=(area:build)
for a in "$@"; do areas+=("area:$a"); done
npm test -- "${areas[@]}"
