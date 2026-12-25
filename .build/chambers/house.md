# The House of Representatives, drawn from above

`house.mjs` holds every figure and draws the room; `kit.mjs` has the shared benches, desks, chairs and
mace; `house.css` the room's colours; `page.mjs` a private comparison page. The electoral map seats the
House in it: after a change, run `node .build/map/rooms.mjs`, `git add` what it writes, and rebuild. Check
it with `npm test -- chamber-house map-rooms`.

Units are the official plan's points, about 2.75 cm each (an estimate). The origin is the centre of the
curved rows, y runs away from the Speaker, and the government is on the left.

## Sources
- Official seating plan, 13 August 2026: aph.gov.au/About_Parliament/House_of_Representatives/House_of_Representatives_Seating_Plan
- JJ Harrison, photograph, 22 January 2012 (CC BY-SA 3.0): commons.wikimedia.org/wiki/File:Australian_House_of_Representatives_-_Parliament_of_Australia.jpg
- Fir0002, panoramas, 2005 (CC BY-NC or GFDL 1.2): commons.wikimedia.org/wiki/File:House_of_Reps_pano_bottom.jpg
- House of Representatives Practice, chapter 4 (clerks, dispatch boxes, Hansard, the Bar, the mace)

The photographs and the plan's artwork are not in the repo. Work from them; don't add them.

## Where each part comes from
**Measured.** One camera model was fitted to both photographs at once, left and right mirrored. Known
points land 1.8 pixels out in the 2012 photograph and 1.35 in the panorama, each 1,920 wide. That fixes
the desk units, front benches, aisles, table and Hansard desk. The fit was scaled so that the desk rows'
curves are the plan's. The back screen was left out of the fit and came out at 275, against 275.5 on the plan.

**The plan's fault.** Its arrangement is right, but its straight rows are drawn about a sixth too long
for its curve (0.836 together; 0.816 and 0.831 from each photograph alone), its centre aisle too narrow
(half-width 16 against 23) and its table and Hansard desk too wide. The drawing follows the photographs.

**Read from one photograph.** Dispatch boxes, sand-glasses, volumes, bookrests, mace rests, step nosings,
the timber rim (good to about 6 units), wall doors, the Speaker's dais and the ends of the benches.

**Estimated.** The mace's length, the inside of the Speaker's desk, the Serjeant-at-Arms' desk (the plan
shows one in the middle place of the last sector on the right; the 2012 photograph shows that place has
no bench) and where the carpet stops. Side walls, visitors' chairs and loose papers are left out.

**Seats.** Front bench 16 on the left and 15 on the right, as the plan marks them; 32 a side in the
straight rows; 5, 6, 8, 8 and 12 a side on the curve, less the Serjeant's; four chairs at the table.
All 150 members of `map/data/house-seating-plan-2026-08-13.json` match a place of their own.
