# The articles behind the old polls

Every saved newspaper page, article PDF, and picture that a past poll was read from, with its text and receipt beside
it. Nothing under `.build` is published, so this folder can grow without the site growing.

- One folder for each pollster or archive. `Several pollsters` holds pages that report more than one, or whose file name
  doesn't say. File names are unique across all the folders, so code finds an article by name alone.
- `addresses.json` gives each scan the address of the same article elsewhere: Trove, Google News, Newspapers.com, or
  NewsBank. That address is what a poll links to. `null` means we don't know of one.
- `public.txt` names the few scans that readers can't open anywhere else, with the reason. The deploy copies those,
  and only those, to `https://auspoltracker.com/poll-articles/<file name>`. One exception, by request of 25 December
  2026: the `Morgan_Bulletin_…` pages behind 19 Morgan polls of 1983–84 are there too, though readers can also open
  them at the National Library, and each of those polls links to both. It covers those polls only.
  A second, by request of 27 December 2026: the article PDFs behind Nielsen and McNair polls are published and linked
  from their polls (`.build/imports/publish-nielsen-scans.mjs`), alongside each article's NewsBank address. If the
  site gains readers, the owner may ask for those links to come off the polls, leaving the address only.

## Adding a scan

1. Put the file in its pollster's folder, with any `.html`, `.txt`, and `.receipt.json` of the same name.
2. Add its name to `addresses.json`, in alphabetical order, with the article's own address.
3. Link the poll in `data/polls.json` to that address.
4. If no reader could open it there (NewsBank needs a library login, or there's no address at all), and the poll has no
   other source, add the name to `public.txt` with the reason, and link the poll to
   `https://auspoltracker.com/poll-articles/<file name>`.
   Either way the link names itself: the paper, date and page from the file's name, then "(our copy)" or the archive's
   name (`.build/article-names.mjs`), so name the file `<Pollster>_<Paper>_<date>_page-<n>.pdf`.
5. Run `npm test -- poll-articles stage-site ledger-links`.

Don't put a PDF or picture in `data/` or `downloads/`: the test fails, and the deploy leaves it out.

In code, `articleLink(name)` in `.build/poll-articles.mjs` gives the address a page should use.

Some of the scripts in `.build/imports/` have already been run and still name the folders used before
25 December 2026: `data/early-gallup/`, `data/historical-polls/newsbank/`, and `downloads/APOP gallup articles/`.
