# Election graphics

How the "ELECTION 28" graphics on the Polls page are drawn: this term's and one for every election from 1943 to 2025, after a 1984 newspaper graphic.

## What is here

- `build.py`: redraws the graphics. `python3 build.py 96 07` writes those two to `out/`, no years means all 33 (about a minute), and `--check` compares each with `masters/`.
- `faces/`: the photo crops and the scripts that turn them into faces, in the groups they were drawn in. `outlines*.py` traces each head and face, `lines*.py` holds the strokes drawn by hand, `stencil.py` makes the shadow shapes, `make.py` or `compose.py` puts the graphic together, and `trace.py` turns it into an SVG. `FOLDER` in `build.py` says which group holds each year's current drawing.
- `masters/`: the finished graphics as large PNGs. When only one face was redrawn, the other half comes from here. The 28 is a slightly finer drawing than the one on the page.
- `phone/`: `art.py YY` makes the pale drawing (small screens in the dark theme) and the year alone (under 360px) from the masters, and `trace.py YY pale` or `trace.py YY year` turns them into SVGs in `svg/` (make that folder first). Run both from `phone/`.
- `checks/`: browser checks. `small.cjs URL TAG` and `wide.cjs URL TAG` go through every election in Chrome and WebKit, `edge.cjs URL` then `edge.py` looks for stray lines round the small version, and `contrast.cjs URL` measures the words over it. They need `playwright-core`.

The published files are `assets/election-YY.svg`, `-pale.svg` and `-year.svg`. The styles and photo credits are in `.build/dawn/template-polls.html`.

## The lettering

Helvetica Neue LT Std Black Condensed and Black Extended. The fonts are commercial, so they are not here. The scripts look in `~/Library/Fonts/`, or in the folder named by `ELECTION_FONTS`. Python also needs Pillow.

## Adding or redrawing one

- Use an openly licensed photo and capture the face about 1,000px wide. The weakest drawings came from captures of 200 to 320px.
- Keep the photo's own shadow shapes, and draw by hand only the mouth, teeth, brows, nose and glasses. Eyes drawn by hand look like a cartoon.
- The Coalition leader goes on the left and Labor's on the right.

## Photos

The photos in `faces/` are cropped, and most are stored in black and white. Each keeps its own licence, given on its linked page. The same credits appear on the Polls page.

- Election 43 graphic adapted from photos from the National Library of Australia, of [Arthur Fadden]() and [John Curtin]().
- Election 46 graphic adapted from photos of [Menzies]() and [Chifley]() from the National Library of Australia.
- Election 49 graphic adapted from photos from [the National Library of Australia]() and [the State Library of Queensland]().
- Election 51 graphic adapted from photos from [the National Archives of Australia]() ([CC BY 3.0 AU]()) and [the National Library of Australia]().
- Election 54 graphic adapted from photos by [an unknown photographer]() ([CC BY 3.0]()) and from [the Dutch National Archives]().
- Election 55 graphic adapted from photos by [Anefo, Dutch National Archives]() and [Max Dupain]().
- Election 58 graphic adapted from photos by [Abbie Rowe, White House Photographs]() and from [the Dutch National Archives]().
- Election 61 graphic adapted from photos from [the National Library of Australia]() and [the National Archives of Australia]().
- Election 63 graphic adapted from photos by [Ralph Seghers, US Department of Defense]() and [an unidentified Australian Government photographer]().
- Election 66 graphic adapted from photos by [Ronald Hall, US Department of Defense]() and [the Australian News and Information Bureau]().
- Election 69 graphic adapted from photos from [the National Library of Australia]() ([CC BY 3.0]()) and [the Australian Conservation Foundation](). The graphic is licensed [CC BY-SA 4.0]().
- Election 72 graphic adapted from photos by the Australian News and Information Bureau, of [William McMahon]() and [Gough Whitlam]().
- Election 74 graphic adapted from photos by [the Australian News and Information Bureau]() and [the Australian Government]().
- Election 75 graphic adapted from photos by the Australian Government, of [Malcolm Fraser]() and [Gough Whitlam](). The graphic is licensed [CC BY-SA 4.0]().
- Election 77 graphic adapted from photos from the National Archives of Australia, of [Malcolm Fraser]() ([CC BY 3.0 AU]()) and [Gough Whitlam]() ([CC BY 4.0]()).
- Election 80 graphic adapted from photos by [Thomas J. O’Halloran, U.S. News & World Report]() and [the Australian Information Service]().
- Election 83 graphic adapted from photos by [Marion S. Trikosko, Library of Congress]() and [Robert Ward, US Department of Defense]().
- Election 84 graphic adapted from photos by the Australian Government, of [Andrew Peacock]() and [Bob Hawke](). The graphic is licensed [CC BY-SA 4.0]().
- Election 87 graphic adapted from photos by [the Department of Foreign Affairs and Trade]() ([CC BY 4.0]()) and [the Australian Information Service]().
- Election 90 graphic adapted from photos by [the Department of Foreign Affairs and Trade]() ([CC BY 4.0]()) and [Robert D. Ward, US Department of Defense]().
- Election 93 graphic adapted from photos by [the National Archives of Australia]() ([CC BY 4.0]()) and [David Valdez, White House Photograph Office]().
- Election 96 graphic adapted from photos by [the National Archives of Australia]() ([CC BY 3.0 AU]()) and [Helene C. Stikkel, US Department of Defense]().
- Election 98 graphic adapted from photos by [the Department of Foreign Affairs and Trade]() ([CC BY 4.0]()) and [Helene C. Stikkel, US Department of Defense]().
- Election 01 graphic adapted from photos by [the Australian Government]() and [Jasabella](). The graphic is licensed [CC BY-SA 4.0]().
- Election 04 graphic adapted from photos by [the National Archives of Australia]() ([CC BY 4.0]()) and [the Government of India]().
- Election 07 graphic adapted from photos by [Jan Van de Vel]() and [the Australian Government](), both [CC BY 4.0]().
- Election 10 graphic adapted from photos by [MystifyMe Concert Photography]() ([CC BY 2.0]()) and [the National Archives of Australia]() ([CC BY 3.0 AU]()).
- Election 13 graphic adapted from photos by [Eva Rinaldi]() and [the office of Andrew Robb, Minister for Trade and Investment]() ([CC BY 4.0]()). The graphic is licensed [CC BY-SA 4.0]().
- Election 16 graphic adapted from photos by [Ross Caldwell]() and [Clydell Kinchen, US Department of Defense](). The graphic is licensed [CC BY-SA 4.0]().
- Election 19 graphic adapted from photos by [Arlington National Cemetery]() and [Yuki Iwamura]() ([CC BY 4.0]()).
- Election 22 graphic adapted from photos by [the Department of Foreign Affairs]() and [the Australian Government](), both [CC BY 4.0]().
- Election 25 graphic adapted from photos by [Simon Dawson / No 10 Downing Street]() ([CC BY 2.0]()) and [the Presidential Communications Office, Philippines]().
- Election 28 graphic adapted from photos by [Yu Chu Chin](), [the Prime Minister’s Office, India](), and [the US Embassy](). The graphic is licensed [CC BY-SA 4.0]().
