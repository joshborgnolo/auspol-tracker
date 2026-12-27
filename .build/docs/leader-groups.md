# Leader ratings and preferred prime minister by group

A new poll's breakdowns arrive by themselves. Each pollster's updater saves the poll's own tables; the build
reads them into the stores as it publishes the poll, and `.build/leader-groups-update.mjs` does it again every
day at 11:40 am Sydney (in `crosstabs-updater.sh`) and fails if a poll's tables are overdue.

| Pollster | Ratings | Preferred PM | Read from |
|---|---|---|---|
| Resolve | every poll | every poll | `data/resolve-political-monitor.csv`, saved by its updater |
| DemosAU | every poll | every poll | its trends page, or the poll's own interactive, in `.build/demosau-src/` |
| RedBridge/Accent | every poll with a report | the same | the report's text in `.build/redbridge-src/`. A poll reported only in the AFR has none |
| Freshwater Strategy | every national poll | the same | the workbook behind its post, found by `freshwater-workbooks.mjs` and kept in `.build/freshwater-src/` |
| Essential | now and then | not since 2022 | `data/essential-report.csv`. Its monthly approval question is printed without groups |
| Newspoll | each quarter | each quarter | the quarter's tables PDF, or its charts, where they can be opened: see below |

YouGov, Roy Morgan, Fox & Hedgehog and Morning Consult publish no leader ratings by group, and Spectre only a
picture of a chart by vote. Resolve's pooled quarters stay out: they are the same interviews as its monthly polls.

**Newspoll's quarterly** sits in a story for The Australian's subscribers. It files itself when the quarter's
tables PDF is at The Australian's usual address, or when `newspoll-updater.sh` runs on the laptop, signed in, and
reads the story's charts. Otherwise the `quarterly` job of `newspoll-watch.yml` fails on the day the story is
listed, with what to do.

## The rules

They are in `.build/leader-store-merge.mjs`:

- a figure on file never changes or goes by itself. `--accept` on the store's script takes a pollster's correction;
- a house that can't be read keeps what it has, and the others carry on;
- each new poll's national figures must be the ones the site shows for it;
- a person or group a reader doesn't know is left out and named, never guessed;
- only polls in `data/polls.json`'s national list get in, so a state or seat poll can't.

A new house gets a reader (`leader-subgroups-<house>.mjs`), a line in `HOUSES` or `PREFERRED_HOUSES`, a line in
`EVERY_POLL` if it prints groups every time, and a replay in `test-leader-groups-replay.mjs`.
