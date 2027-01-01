# auspol tracker: start here

`README.md` is the map: what each folder is, where each dataset lives and what writes it, and
the commonest jobs. Read it first.

- The live site is `.build/dawn/`. `.build/data-step/` works out its figures, one file a topic,
  and `.build/newtracker/gen-data.mjs` runs those files in order: each may import only from ones
  above it in that list.
  A note that gives a `gen-data.mjs` line or section means one of those files: search for the name.
  Most of `MATILDA.md` and `.matilda/skills/` is about the previous design, whose code is gone.
- `old/` and `vic/` are frozen snapshots that nothing builds. Leave them alone:
  `.build/docs/frozen-pages.md`.
- Never edit a page or a hashed file that a build writes. Change the source and rebuild.
- Commit everything a build changes, deletions included. The builds write figures at nine
  significant digits (`.build/steady-json.mjs`), so an unchanged input gives unchanged files on
  any machine; an unrelated page in the diff means its data, or the date, has moved. Write new
  data files with `steady()` too.
- `data/polls.json` is normally written by the updaters. A hand edit is for a poll no updater can
  reach or a figure that is wrong; follow `.build/docs/polls.md`, then run
  `node .build/newtracker/validate.mjs`.
- Before looking for a poll's original report, read `.claude/skills/pollster-sources/SKILL.md`.
- Run `npm test -- <words>` for what you touched. A new test goes in `.build/tests.txt`, under
  its area.
- `main` publishes itself, and updaters push to it all day. Never push to it directly: commit, then
  run `bash .build/land.sh` in the background. It rebases, runs the tests on a branch (about
  10 minutes) and lands the change if they pass; if they fail, fix them and run it again. In a new
  clone, first run `git config core.hooksPath .githooks`. Never force-push `main`.
- The issue "Main is broken" lists what is failing on `main` now. If it's open, fix that first.
- Scans and article PDFs for old polls go in `.build/poll-articles/<Pollster> articles/`, never in `data/` or
  `downloads/`. They aren't published: link the poll to the article's own address outside. The steps,
  and the exception for a scan readers can open nowhere else, are in `.build/poll-articles/README.md`.
  Small text evidence still goes under `data/historical-polls/`, published only if a page or data file links to it.
