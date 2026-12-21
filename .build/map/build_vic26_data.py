#!/usr/bin/env python3
"""data-vic26.json for /map/, from the audited public VEC 2026 result pages.

Run: python3 .build/map/build_vic26_data.py .build/map/vic26
Then: node .build/map/geo_build.mjs .build/map/src/vic26 .build/map/vic26 map/data --years=vic26
"""
import collections
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from build_vic22_data import BUCKETS, EXPECTED_NAMES, bucket  # noqa: E402
from vic26_results import SRC, parse_booth_tcp, parse_result, parse_voting_centre  # noqa: E402

REPO = os.path.abspath(os.path.join(HERE, "..", ".."))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(REPO, "map", "data")
DEMO_STORE = os.path.join(REPO, "data", "vic22-demo.json")
SEIFA_STORE = os.path.join(REPO, "data", "vic22-seifa.json")
ELECTION = "2026-11-28"
EXPECTED_SEATS = {"ALP": 3, "GRN": 9, "LIB": 63, "NAT": 11, "ONP": 2}


def fail(msg):
    raise SystemExit(f"vic26: {msg}")


def store(file, key, year="vic22"):
    data = json.load(open(file))
    if data.get("year") != year:
        fail(f"{file}: year {data.get('year')} != {year}")
    rows = data.get(key) or {}
    if set(rows) != set(EXPECTED_NAMES):
        fail(f"{file}: district roster drift")
    return data, rows


def main():
    os.makedirs(OUT, exist_ok=True)
    demo_meta, demo = store(DEMO_STORE, "demo")
    _, seifa = store(SEIFA_STORE, "seifa")
    if demo_meta.get("demoBasis") != "sa1":
        fail("the shared 2021-census SA1 basis drifted")
    slugs = sorted(f[:-5] for f in os.listdir(os.path.join(SRC, "results")) if f.endswith(".html"))
    if slugs != sorted(x.lower().replace(" ", "-") for x in EXPECTED_NAMES):
        fail("result-page roster differs from the 88-district boundary roster")
    divs, seats, prim = [], collections.Counter(), collections.Counter()
    formal = informal = enrolled = 0
    tpp_tot = [0, 0]
    booth_keys = ("d", "id", "n", "ty", "prem", "sub", "pc", "lat", "lon",
                  "v", "inf", "tpp", "tcp", "fl", "dec", "vdec", "demo", "cob", "rel", "ten", "anc")
    booths = {key: [] for key in booth_keys}
    for di, slug in enumerate(slugs):
        result = parse_result(slug)
        venues = parse_voting_centre(slug, result)
        annex = parse_booth_tcp(slug, result, venues)
        rows = sorted(result["cands"], key=lambda r: (-r["v"], r["n"]))
        lookup = {r["n"]: i for i, r in enumerate(rows)}
        a, b = (lookup[n] for n in result["pair"])
        tcp = [[a, result["pairVotes"][0]], [b, result["pairVotes"][1]]]
        pair_buckets = {bucket(r["ab"]) for r in rows if r["n"] in result["pair"]}
        rec = {"id": di, "n": result["name"], "st": "VIC",
               "c": [[r["n"], r["ab"], r["pn"], bucket(r["ab"]), r["v"], 0,
                      1 if r["n"] == result["elected"] else 0, 0] for r in rows],
               "inf": result["informal"], "tcp": tcp, "fl": [], "h": [],
               "enrolled": result["enrolled"], "demo": demo[result["name"]], "seifa": seifa[result["name"]]}
        if pair_buckets == {"alp", "lnp"}:
            av = result["pairVotes"][next(i for i in (0, 1) if bucket(rows[a if i == 0 else b]["ab"]) == "alp")]
            bv = result["pairVotes"][next(i for i in (0, 1) if bucket(rows[a if i == 0 else b]["ab"]) == "lnp")]
            rec["tpp"] = [av, bv, None]
            tpp_tot[0] += av
            tpp_tot[1] += bv
        for bk, venue in enumerate(venues):
            per_name = dict(zip([c["n"] for c in result["cands"]], venue["v"]))
            cells = {"d": di, "id": f"vic26-{di}-{bk}", "n": venue["n"], "ty": 1,
                     "prem": None, "sub": None, "pc": None, "lat": None, "lon": None,
                     "v": [per_name[r["n"]] for r in rows], "inf": venue["inf"],
                     "tpp": None, "tcp": list(annex[venue["n"]]) if annex else None,
                     "fl": None, "dec": None, "vdec": None,
                     "demo": None, "cob": None, "rel": None, "ten": None, "anc": None}
            for key in booth_keys:
                booths[key].append(cells[key])
        divs.append(rec)
        seats[result["electedAb"]] += 1
        formal += result["formal"]
        informal += result["informal"]
        enrolled += result["enrolled"]
        for r in rows:
            prim[bucket(r["ab"])] += r["v"]
    got_seats = dict(sorted(seats.items()))
    if got_seats != EXPECTED_SEATS:
        fail(f"seat counts {got_seats} != declared {EXPECTED_SEATS}")
    aggregate = {"prim": {k: prim[k] for k in BUCKETS}, "formal": formal, "inf": informal,
                 "enrolled": enrolled, "tpp": [*tpp_tot, None], "seats": got_seats}
    out = {"year": "vic26", "date": ELECTION, "prev": None, "jurisdiction": "VIC",
           "demoBasis": "sa1", "agg": {"AUS": aggregate, "VIC": dict(aggregate)},
           "divs": divs, "booths": booths}
    destination = os.path.join(OUT, "data-vic26.json")
    with open(destination, "w") as handle:
        json.dump(out, handle, separators=(",", ":"), ensure_ascii=False)
        handle.write("\n")
    print(f"vic26: {len(divs)} districts, {len(booths['id'])} ordinary booths, seats {got_seats}; "
          f"formal {formal}, informal {informal}, enrolled {enrolled} -> {destination}")


if __name__ == "__main__":
    main()
