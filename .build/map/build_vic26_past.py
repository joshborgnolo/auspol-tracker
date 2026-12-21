#!/usr/bin/env python3
"""Join Victoria 2022 into the 2026 frame, without inventing old comparisons."""
import json
import os
import sys

REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))


def main():
    root = sys.argv[1] if len(sys.argv) > 1 else os.path.join(REPO, ".build", "map", "vic26")
    path = os.path.join(root, "data-vic26.json")
    frame = json.load(open(path))
    if frame.get("prev") is not None:
        raise SystemExit("vic26-past: previous-election join already applied; regenerate the base frame first")
    prior = json.load(open(os.path.join(REPO, "map", "data", "res-vic22.json")))
    by_name = {d["n"]: d for d in prior["divs"]}
    n_candidates = n_pairs = 0
    for district in frame["divs"]:
        old = by_name.get(district["n"])
        if old is None:
            raise SystemExit(f"vic26-past: {district['n']} has no 2022 record")
        previous_votes = {row[0]: row[4] for row in old["c"]}
        primary_formal = sum(previous_votes.values())
        current_formal = sum(c[4] for c in district["c"])
        names = set(c[0] for c in old["c"])
        # History rows are [year, Labor 2PP share, winner's party, winner's name].
        winner = next(c for c in old["c"] if c[6])
        labor_tpp = None
        if old.get("tpp"):
            labor_tpp = round(1000 * old["tpp"][0] / sum(old["tpp"][:2])) / 10
        district["h"] = [[2022, labor_tpp, winner[1], winner[0]]]
        for candidate in district["c"]:
            if candidate[0] in names and primary_formal and current_formal:
                # c[5] is a primary-share change in points, comparing each
                # candidate's published totals at the pair of elections.
                candidate[5] = round((candidate[4] / current_formal - previous_votes[candidate[0]] / primary_formal) * 1000) / 10
                n_candidates += 1
            if old.get("tpp") and district.get("tpp"):
                skim = round((district["tpp"][0] - old["tpp"][0]) * 10) / 10
                if skim != 0.0:
                    district["tpp"][2] = skim
                    n_pairs += 1
    if not n_pairs:
        raise SystemExit("vic26-past: no classic-pair swing was joined")
    previous_agg = prior["agg"]["VIC"]
    for key in ("AUS", "VIC"):
        frame["agg"][key]["pprim"] = previous_agg["prim"]
        frame["agg"][key]["pformal"] = previous_agg["formal"]
    frame["prev"] = 2022
    frame["prevSrc"] = "Victorian Electoral Commission: 2022 final district results, joined by district and candidate names"
    with open(path, "w") as handle:
        json.dump(frame, handle, separators=(",", ":"), ensure_ascii=False)
        handle.write("\n")
    print(f"vic26-past: {n_candidates} primary-change cells, {n_pairs} comparable classic pairs, "
          f"previous formal {previous_agg['formal']} -> {path}")


if __name__ == "__main__":
    main()
