# The frozen pages: `/old/` and `/vic/`

On 23 December 2026 the previous design (`/old/`) and the Victorian edition (`/vic/`)
became final snapshots. They stay at their addresses, each with a line at the top saying
it has stopped, and nothing rebuilds them. The code that drew them is gone from the tree
and whole in git at commit `de4823b47`, which drew the pages as they stand.

## What stopped

- `/old/` and its tabs, and the retro pages under `/old/…/retro/`: 14 pages, last drawn from
  that day's polls. `/old/feedback/` now opens `/contact/`.
- `/vic/` and its five pages: the final polls before the election of 28 November 2026.
- The daily Victorian poll watch (`.build/vic-watch.mjs`, `vic-watch.yml`) and `npm run build:vic`.

The frozen pages load their own scripts, styles and data from `assets/`. The build never
sweeps a file that a committed page names, so those stay as long as the pages do.

On 25 December 2026 two of those data files (`assets/cycle-source.3dbc93d2.json` and
`assets/group-history.529eed0d.json`) were edited in place, names kept: the poll scans left the site, so
their links to our copies now go to the same articles elsewhere. No figure changed.

## What was kept

- `data/vic-polls.json`, `.build/vic/to-main-schema.mjs` and `.build/vic/model-2026/`: the
  election models read them.
- What the outlying pages' header took from the old design: its words and links are in
  `.build/shared/site-header.mjs`, its styles in `site-header.css`.
- The electoral map's retro view: `.build/map/retro/`.

The root's old addresses open the live pages: `/cycles/`, `/allpolls/`, `/disagreement/`,
`/leans/`, `/flows/`. Info and the preference-flow explainer have no newer page, so `/info/`
and `/flows-explained/`, and the header's links to them, still open the frozen copies.

## The Victorian 2026 results on the map

Adding them needs nothing that was frozen: that work is in `.build/map/`, the data and the
live build. If `vic-polls.json` changes, rerun `.build/seat-model-refresh.sh`; `/vic/` will not follow.

## To redraw a frozen page once

Build in a copy of the old commit with today's data, and bring back the pages:

```sh
git worktree add ../auspol-frozen de4823b47
cp -R data/. ../auspol-frozen/data/
cd ../auspol-frozen
node .build/newtracker/build.mjs      # /old/
npm run build:vic                     # /vic/, after the line above
```

Copy `old/` or `vic/` back, with the files in `assets/` that its pages name, then put the
note back at the top of each page (`.build/test-frozen-pages.mjs` says what it must hold).
`node .build/check-asset-refs.mjs` lists anything missing.

## To bring them back for good

Revert the commit titled "Freeze the old design and Victoria". It restores the code, its
tests, the watch and the lines in `git-push-main.sh` that commit the pages. Then run both builds.

Older notes and comments name files that went with it: `template.html`, `rd-*.jsx`, `rd.css`,
`pv-agg.js`, `.build/retro/`, and the hashed names `08b413e7`, `73de0c58`, `a11e1559` and
`d1a1d215`. Read them with `git show de4823b47:.build/newtracker/assets/rd-allpolls.jsx`.
