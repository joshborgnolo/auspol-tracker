# auspol tracker

Every published Australian federal voting-intention poll in one place, at
[auspoltracker.com](https://auspoltracker.com/).
Plain static files on GitHub Pages: no server, and nothing to install to build it.

## The five commonest jobs

| Job | How |
|---|---|
| Add or fix a poll | The updaters normally write `data/polls.json`. Edit it by hand only for a poll no updater can reach or a figure that is wrong, following [polls.md](.build/docs/polls.md), then rebuild |
| Change a live page's look or words | Edit `.build/dawn/`, then `node .build/dawn/build.mjs` (seconds; uses the data from the last full build) |
| Rebuild everything | `node .build/newtracker/build.mjs` (about 3 minutes: checks the data, works out the averages, writes the live site) |
| Test | `npm test` runs every test and lists what failed at the end. `npm test -- issues map` runs just those areas, and any test with either word in its name; `.build/tests.txt` lists the areas. Browser tests need `puppeteer-core` and Chrome, so on a machine without them run the `tests` workflow on your branch |
| Add a scan or article PDF behind an old poll | Put it in the pollster's folder in `.build/poll-articles/` and link the poll to the article's own address, never to our copy: the steps are in [its README](.build/poll-articles/README.md) |
| Publish | Commit, then `bash .build/land.sh`: it runs the tests on a branch and pushes to `main` if they pass. `pages-deploy.yml` publishes it, leaving out scans, and evidence files nothing links to (`.build/stage-site.mjs`). It stops if the site is over the size limit set there |

Never edit a page the build writes: the next build replaces it.

## Where things are

| Folder | What it is |
|---|---|
| `.build/dawn/` | The live site's pages: `index.html`, `404.html`, `polls/`, `next/`, `leadership-ratings/`, `mood/`, `public-opinion/`, `issues/`, `demographics/`, `vote-switching/`, `past-cycles/`, `poll-disagreement/`, `polls-vs-results/`, `decidedness/`, `preference-flows/`, `economy/`, `electoral-map/`, `aes-trends/`, `downloads/`, `contact/`, `changelog/` |
| `.build/data-step/` | The site's figures, one file a topic: averages, leaders, direction, groups, issues, past terms and so on. `.build/newtracker/gen-data.mjs` runs them in order and says what each one does |
| `.build/shared/` | What more than one page draws from: question wording, past events, the outlying pages' header, and the scripts that work figures out in the page |
| `.build/newtracker/` | The full build, the data check (`validate.mjs`), the statistical models and the share card |
| `old/`, `vic/` | The previous design and the Victorian edition, frozen on 23 December 2026. Nothing rebuilds them: [frozen-pages.md](.build/docs/frozen-pages.md) says what went and how to bring it back |
| `.build/map/`, `.build/model/`, `.build/model2/` | The electoral map (`map/`) and the two election models (`model/`, `model2/`) |
| `.build/*-updater.sh` | One updater per pollster: fetch, check, rebuild, push. Run by `.github/workflows/` and by the Mac (`.build/launchd/`) |
| `.build/extract-*.mjs` | What each updater reads a pollster's release with |
| `.build/imports/` | Imports of old polls that have been run, kept as the record of where the figures came from ([what each is](.build/imports/README.md)). The few that an updater or the build still uses stay in `.build/` |
| `.build/poll-articles/` | The newspaper scans and article PDFs behind the old polls, a folder a pollster. Not published, except the few in its `public.txt` that readers can open nowhere else |
| `.build/*-src/` | Saved copies of what the extractors read |
| `.build/analysis/` | Research behind the models |
| `.build/chambers/` | Top-down drawings of the fifteen parliament chambers, which the electoral map seats its members in (`.build/map/rooms.mjs` files them for it): [house.md](.build/chambers/house.md), [rooms.md](.build/chambers/rooms.md) |
| `.build/test-*.mjs`, `.build/tests.txt` | The tests, and the list `npm test` runs. A new test must be added to the list, under its area |
| `data/` | Every dataset (below) and the evidence for old polls (`historical-polls/`, `early-gallup/`, the PDFs) |
| `archives/`, `provenance/` | Past Newspoll, AC Nielsen, Morgan, Galaxy, AE Forecasts and Trove records: [archives.md](.build/docs/archives.md) |
| `prediction/`, `atlas/`, `lef-success/` | Pages outside the main build. `prediction/` is written by `.build/refresh-prediction.mjs`; the other two are edited directly |
| `assets/`, and hashed files such as `hist.<hash>.json` | Written by the build and named by their contents. Never delete one by hand: the build removes it once no page names it |
| `cycles/`, `flows/`, `info/`, `dawn/`, `maps/` and other tiny folders | Redirects from old addresses |

## Where each dataset lives

| Data | File in `data/` | Written by |
|---|---|---|
| Polls, leader ratings, direction | `polls.json` (fields: `polls.schema.json`) | the pollster updaters; by hand as above |
| Victorian polls | `vic-polls.json` | by hand; final since the November 2026 election |
| Who published each pollster, and where to read it | `data/pollster-sources.csv` | by hand |
| Vote by group | `demographics.json` | `.build/demographics.mjs` |
| Leader ratings by group | `leader-rating-subgroups.json`, `newspoll-quarterly-leadership.json`; preferred prime minister and other questions: `preferred-pm-subgroups.json`, `leader-question-subgroups.json` | `.build/leader-rating-subgroups.mjs`, `.build/newspoll-quarterly-leadership.mjs`, `.build/leader-questions-by-group.mjs`, all run daily by `.build/leader-groups-update.mjs`, which is also the alarm for a poll whose tables never came: `.build/docs/leader-groups.md` |
| National direction by group | `essential-direction-groups.json`, `freshwater-…`, `redbridge-…`, `roymorgan-…` | each pollster's updater; Freshwater's by `.build/direction-groups-update.mjs`, daily, also the alarm: `.build/docs/direction-groups.md` |
| Issues | `issues.json`, `<pollster>-issues.json` | `.build/issues.mjs`; each pollster's extractor |
| Confidence, vote switching, economy | `confidence.json`, `vote-switching.json`, `macro.json` | `.build/confidence.mjs`, `vote-switching.mjs`, `macro.mjs` |
| Past terms | `historical-poll-waves.json`, `history-polls-2004-2025.json`, `trove-*`, `newspapers-*`, `newspoll-*` | the one-off imports |
| Election results and preference flows | `2pp-history.json`, `primary-history.json`, `division-results.json`, `*-flows*.json` | `.build/aec-*.py`, `.build/extract-division-results.mjs` |
| Coalition v One Nation flows, state seats (estimated) | `coalition-onp-flows.json` | `.build/estimate-coal-onp-flows.py`, by hand |
| State and Senate results before 2004, and One Nation's share at any size since, for the polls table's election row | `election-state-results.json` | `.build/election-state-results.mjs`, from the counts in `.build/election-state-src/` and the AEC files in `.build/aec-flow-src/fpv/` |
| First preferences by seat type, for the election row under Demographics by place | `place-results.json` | `.build/extract-place-results.py`, from the counts `aec-primary-history.py` reads |
| Who won each federal election since 1943, in words on the polls table's election row, with its sources | `election-winners.json` | By hand, after each election |
| Seat models | `seat-model-*`, `external-seat-models.json` | `.build/seat-model-refresh.sh`, `.build/external-seat-models.mjs` |
| Past terms' MRP seat estimates (the polls table's Seats view, 2019–25) | `past-seat-estimates.json` | By hand, from each MRP's own release |
| Map and census figures | `*-demo.json`, `*-seifa.json`, `booth-*` | `.build/map/build_*.py`, `.build/analysis/seat-model/derive-booth-*.py` |
| Citation checks | `link-health.json` | `.build/check-citations.mjs` |

## More detail

- [polls.md](.build/docs/polls.md): adding a poll, and each pollster's conventions
- [state-and-seat-leader-polls.md](.build/docs/state-and-seat-leader-polls.md): polls of one state or a few seats, kept out of the national votes and leader ratings
- [leader-groups.md](.build/docs/leader-groups.md), [direction-groups.md](.build/docs/direction-groups.md): leader ratings and national direction by group of voters
- [archives.md](.build/docs/archives.md): the archive pages and old polls
- [build-notes.md](.build/docs/build-notes.md): page weight, share card, fonts and method
- [factory.md](.build/docs/factory.md): the agent factory (`i247.yaml`), where Matilda writes and Opus reviews
- [frozen-pages.md](.build/docs/frozen-pages.md): `/old/` and `/vic/`
- [MATILDA.md](MATILDA.md): long working notes for coding agents, mostly on the previous design
- [PRODUCT.md](PRODUCT.md): who the site is for and what it promises
