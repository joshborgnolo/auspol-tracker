# The agent factory

[i247](https://github.com/maddevsio/i247) runs approved GitHub issues through agents in T3 Code.
`i247.yaml` is its configuration.

| Role | Who | Does |
|---|---|---|
| Supervisor | Sonnet 5.6, its own chat | Talks to the owner, turns requests into issues, asks before anything publishes |
| Coordinator | Sonnet 5.6, its own chat | Assigns issues, follows them through, merges |
| Implementer | Matilda K3.1 Pro | Writes the code on a branch and opens the pull request |
| Reviewer | Opus 5.6 | Reviews the exact commit, and can't be the one who wrote it |

An issue goes: approved → Matilda's pull request → `factory-check` and Opus's review → the owner's
yes → merged, which publishes the site. One issue at a time.

## Everyday

- **Ask for work** in the supervisor's chat. Nothing starts without the `ready` label, and only
  the owner's account counts when it is added. Editing the issue afterwards means adding it again.
- **See where things are:** `i247 board`.
- **Check a branch:** commit, then `make quick AREAS="map"` (the areas are in `.build/tests.txt`).
  GitHub runs every area on the exact merge.
- **Stop it:** tell the supervisor to stop, and pause the two scheduled tasks in T3 Code.

## Worth knowing

- The agents act as the owner's GitHub account and run on the owner's Mac, so the limits in
  `i247.yaml` are instructions, not locks.
- i247 needs Node 22; its command is `~/.local/share/i247/runtime/bin/i247`.
- `factory-check.yml` must keep the same groups of areas as `tests.yml`; `test-run-tests.mjs` checks.
- The issue-by-issue rules are `operatingRules` in `i247.yaml`.
