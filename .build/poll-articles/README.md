# The articles behind the old polls

Every saved newspaper page, article PDF, and picture that a past poll was read from, with its text and receipt beside
it.

**Every original article is published** (the owner's rule, 30 December 2026): if the PDF is the publisher's own article,
whether a scan of the page or the text NewsBank holds, readers get it, even where they could also open it on Trove or
Newspapers.com. Browser-printed page captures count too; a retained OCR rendition is the fallback where linked poll
sources have no page capture. Not published: a second copy of the same article, or derived evidence that no poll links.

- One folder for each pollster or archive. `Several pollsters` holds pages that report more than one, or whose file name
  doesn't say. File names are unique across all the folders, so code finds an article by name alone.
- `addresses.json` gives each scan the address of the same article elsewhere: Trove, Google News, Newspapers.com, or
  NewsBank. That address is what a poll links to. `null` means we don't know of one.
- `public.txt` names the published files, with the reason. Those, and only those, are served from their own site,
  `https://articles.auspoltracker.com/<file name>` (the repo `joshborgnolo/auspol-tracker-articles`, with that custom
  domain configured in GitHub Pages and a Squarespace `articles` CNAME pointing to `joshborgnolo.github.io`).
  In this repo, write the address as `https://auspoltracker.com/poll-articles/<file name>`: the deploy swaps in the other
  one, and the 404 page forwards old links. If the site gains readers, the owner may ask for those links to
  come off the polls, leaving the address only.
- `.build/poll-articles-web/` holds a lighter copy of each heavy page scan, the same size in pixels. Readers get
  that one; the scan here stays as it was saved. Pages publishes 1 GB at most, for each site.
- A poll that links to an article's address gets our copy beside it when the site is built (`withCopies` in
  `.build/poll-articles.mjs`). `data/saved-articles.csv`, on the downloads page, lists every one.

## Adding a scan

1. Put the file in its pollster's folder, with any `.html`, `.txt`, and `.receipt.json` of the same name.
2. Add its name to `addresses.json`, in alphabetical order, with the article's own address.
3. Link the poll in `data/polls.json` to that address.
4. Run `node .build/imports/publish-article-scans.mjs --apply`: it adds the file to `public.txt`, makes the lighter copy,
   updates the list, and sends the file to the articles' site (`send-articles.mjs`). If the sending fails, the deploy
   carries the file itself until it is sent. To take an article down, remove it from `public.txt` and its links, then run
   `node .build/imports/send-articles.mjs --remove`. A link names itself: the paper, date and page from the file's name, then "(our copy)" or the
   archive's name (`.build/article-names.mjs`), so name the file `<Pollster>_<Paper>_<date>_page-<n>.pdf`.
5. Run `npm test -- poll-articles stage-site ledger-links downloads`.

Don't put a PDF or picture in `data/` or `downloads/`: the test fails, and the deploy leaves it out.

In code, `articleLink(name)` in `.build/poll-articles.mjs` gives the address a page should use.

Some of the scripts in `.build/imports/` have already been run and still name the folders used before
25 December 2026: `data/early-gallup/`, `data/historical-polls/newsbank/`, and `downloads/APOP gallup articles/`.
