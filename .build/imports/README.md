# Finished imports

Scripts that brought old polls into `data/`, or corrected them once. They have
been run. They stay as the record of where the figures came from, and nothing
scheduled or in the build uses them; a few are read by tests that check the data
still matches its evidence. Run one from the repo root, as its header says. Most
print what they would change and need `--apply` to write, and running one again
over today's data may undo later corrections, so read the dry run first. Some
read scratch files that only the Mac holds.

| Names | What they imported |
|---|---|
| `bootstrap-*` | The first polls of each past term, by pollster or paper: Gallup, Morgan, Saulwick, the Age Poll, McNair, ANOP |
| `assimilate-<year>-cycle-csv` | Each past term's table of polls, 1987 to 2007 |
| `assimilate-*` (the rest) | One source each: early Gallup, The Bulletin, Galaxy, Freshwater's workbooks, Resolve's soft votes, Trove |
| `admit-newsbank-*`, `newsbank-*`, `apply-newsbank-*` | Newspoll and other reports from NewsBank, by year |
| `backfill-*`, `normalise-*`, `repair-*`, `align-*`, `enrich-*` | Details added to polls already filed: links, methods, dates, samples |
| `historical-*`, `prepare-*`, `replay-*`, `audit-*`, `verify-*` | The evidence manifest for past polls (`data/historical-poll-waves.json`) |
| `fix-*`, `migrate-*` | Single corrections |
| `mine-*`, `harvest-*`, `extract-*` | Readers for sources that are closed: AGB McNair, The Bulletin, AC Nielsen |

Imports that an updater or the build still uses are in `.build/` itself, such as
`assimilate-essential-vi.mjs`, `assimilate-resolve-vi.mjs` and
`backfill-direction-history.mjs`.
