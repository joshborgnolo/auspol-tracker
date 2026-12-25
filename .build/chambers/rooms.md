# The other fourteen chambers, drawn from above

One file a room under `rooms/`, each opening with what its figures were read from. `roomkit.mjs` has the
seats, benches, desks, tables and carpets they share, `rooms.css` the styles. `node draw.mjs <room>
<file.svg> [light|dark] [labels]` draws one; `node rooms-page.mjs <folder>` writes the private page of all
fifteen, the House from `house.mjs`. The electoral map seats its members in these rooms: after a change to
one, run `node .build/map/rooms.mjs`, `git add` the `map/data/room-*.json` it writes, and rebuild. Check with
`npm test -- chamber map-rooms`.

The presiding officer is at the top and the government on the left. Units are about 2.75 cm, set by the
width of a seat, so sizes from room to room are only roughly comparable.

| Room | Layout from | Detail and colour from | Weakest part |
| --- | --- | --- | --- |
| Senate | Its seating plan, a vector drawing (`map/src/senate-aph-2026-11-26`) | JJ Harrison's photo, Wikimedia Commons | Edge of the room |
| NSW Assembly | The Parliament's chamber map | Two photos on its site, one straight down on the table | Places along each bench: the map marks none |
| NSW Council | The Parliament's layout (`map/src/nsw23-lc-plan`) | Photo on its page | The same |
| Vic Assembly | Architect's drawing in the seating plan PDF (`map/src/vic22-seating`) | Photos on the Parliament's page | Table fittings |
| Vic Council | The Parliament's interactive plan (`map/src/vic22-lc-plan`) | Photo on its page | Small desks |
| Queensland | Seat diagram on Wikipedia; the Parliament's site was down until after 4 January 2027 | A 2008 photo there | Table, dais and walls are estimates |
| SA Assembly | Chamber map (`map/src/sa-hoa-2024-12-28`) | Photo on its site | Width of the floor: the map narrows it |
| SA Council | Chamber map (`map/src/sa-chambers`) | Photo on its site | Distances between rows |
| WA Assembly | Seat diagram on Wikipedia; the Parliament's site would not open | Two gallery photos there (2012) | Depth of the rows |
| WA Council | The same | Overhead photos on a visitor's blog, aholeinmyshoe.com | Places the diagram leaves out |
| Tas Assembly | The Parliament's seating plan, a diagram | Photo beside it | The curves |
| Tas Council | The Parliament's seating plan | One photo on a visitor's blog | How the couches are grouped |
| NT | The Assembly's seating plan (September 2026), a grid of portraits | One small photo on its page | Every distance |
| ACT | The Assembly's floor plan; its seating plans (2025, 2026) for the two places at each inner curve | The same, and photos on its site | No mace: nothing found says where it sits |

Places drawn, with the chair, against members: Senate 93/76, NSW 95/93 and 65/42, Victoria 106/88 and 45/40,
Queensland 93/93, SA 62/47 and 29/22, WA 67/59 and 41/37, Tasmania 35/35 and 15/15, NT 26/25, ACT 29/25 and six more at
its table, where the leaders sit.
Where the source marks single places, the drawing has those places.

The photographs and the plans' artwork are not here. Work from them; don't add them.
