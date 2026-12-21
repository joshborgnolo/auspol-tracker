# Victoria 2026 (`vic26`)

Official VEC final public result and preference-distribution pages are the
authority for this frame, not the credentialed Media Feed snapshots. The
manifest's EML-native sources remain separate from this complete mirror.

## Reproduce

From the repository root, with `xlrd` available:

```sh
python3 .build/map/harvest-vic26-src.py
python3 .build/map/build_vic26_data.py .build/map/vic26
python3 .build/map/build_vic26_past.py .build/map/vic26
python3 .build/map/build_vic26_lc.py map/data
node .build/map/geo_build.mjs .build/map/src/vic26 .build/map/vic26 map/data --years=vic26
node .build/map/assemble.mjs
python3 .build/parse-vic-state-flows.py 2026
python3 .build/estimate-state-flows.py
python3 .build/state-lc-primaries/parse-vic-lc.py
node .build/newtracker/build.mjs
```

`geo_build.mjs` uses its existing mapshaper resolver. On a machine without
`node_modules/.bin/mapshaper`, use
`npx --yes --package=mapshaper -- node .build/map/geo_build.mjs …`.
For the aggregate water join use
`MAPSHAPER=mapshaper npx --yes --package=mapshaper -- node .build/map/water_build.mjs`,
then assemble again. That refresh includes all previously shipped frames;
this dependency is not installed by `npm init` and is not committed.

The source workbooks `District-Results by Voting Centre.xls` can be older
than their published result page (Albert Park was four days older). The
harvester therefore keeps the final HTML result and DOP pages as authority.
Where these differ from the indicative 2CP annex, the final DOP pair decides.
Booth TCP only uses a 2CP annex if its pair matches the final one; 57 of 88
ordinary-booth sets have that final pairing.

Council `Votes Received` and `Results by Voting Centre` workbooks report
"This report isn't available for this election". The harvester records and
removes those rather than carrying placeholders as evidence. Its eight
final DOP workbooks are valid and cross-check the five members in each
region. Public `reference` samples and `receipts/public-mirror.json` preserve
provenance and byte digests.

## What is reused

- The 2022 split boundaries stay unchanged for the 2026 election. Their
  official WFS layer is `open-data-platform:state_assembly_2022` on
  `opendata.maps.vic.gov.au`, with name normalisation done by the harvester's
  roster-and-geometry-prechecks.
- `data/vic22-demo.json` and `data/vic22-seifa.json` remain the identical
  SA1/2021-Census per-district records; their year stays `vic22`, as the
  geojson-anchored CPI/interpolation stores in the wider pipeline require.
- The 2022 election join for swings, past totals and the Council's previous
  totals uses the existing `res-vic22.json` and `senate-vic22.json`, not new
  estimates.
- No 61st-Parliament seating plan is asserted. The app's sorted Victorian
  Council arrangement applies until an authoritative plan is transcribed.
- Voting centres carry their official ordinary-vote and DCP split values;
  venue `lat`/`lon`, sub-division and coordinate-supplied demographics are
  null when no approved roll supplies them. Do not infer coordinates.

The 2026 flow-series cross-check uses the existing Victorian 24-classic-seat
flow gate; 30 district finals qualify. The whole-state preference replay
appears only in parser output; `/preference-flows/` uses the calibrated
uncertainty model output in `data/state-flows-est.csv`.

Verification: `node .build/test-vic26-prep.mjs`,
`node .build/test-vic26-frame.mjs`, `node .build/test-map-water.mjs`,
`node .build/test-state-flows.mjs`, and `node .build/test-primary-history.mjs`.
The frame test is included in `npm test`.
