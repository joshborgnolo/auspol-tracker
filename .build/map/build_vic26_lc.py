#!/usr/bin/env python3
"""Victoria's 61st-Parliament Legislative Council, from final VEC sources.

No current seating plan is assumed: the app's sorted Victorian Council floor
is used until the Parliament publishes a plan and vic26_lc_seating.mjs reads it.
Run: python3 .build/map/build_vic26_lc.py map/data
"""
import collections
import datetime as dt
import importlib.util
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, HERE)
import build_vic22_lc as old_lc  # noqa: E402
from build_vic22_lc import REGIONS, REGION_NAME, dop_elected, norm  # noqa: E402
from vic26_results import party  # noqa: E402

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(REPO, "map", "data")
XLC = os.path.join(REPO, ".build", "map", "src", "vic26", "lc")
SUMMARY = os.path.join(REPO, ".build", "map", "src", "vic26", "council-summary.html")


def fail(msg):
    raise SystemExit(f"vic26-lc: {msg}")


def main():
    old_lc.XLC = XLC
    page = open(SUMMARY, encoding="utf-8").read()
    updated = re.search(r"Last updated:\s*[^,]+,\s*(\d{2}\s+[A-Z][a-z]+\s+\d{4})", page, re.I)
    if not updated:
        fail("council summary lacks its Last updated date")
    as_of = dt.datetime.strptime(updated.group(1), "%d %B %Y").date().isoformat()
    votes_table = None
    spec = importlib.util.spec_from_file_location("flow_readers", os.path.join(REPO, ".build", "parse-vic-state-flows.py"))
    readers = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(readers)
    for table in readers.table_rows(SUMMARY):
        if table and table[0][:2] == ["Group", "First pref. votes counted"]:
            votes_table = table
            break
    if votes_table is None:
        fail("council summary has no party primary table")
    votes = {}
    for label, count in ((r[0], int(r[1].replace(",", ""))) for r in votes_table[1:]):
        if label == "Total":
            formal = count
            continue
        ab = party(label)
        votes[ab] = votes.get(ab, 0) + count
    if sum(votes.values()) != formal:
        fail("party primaries do not sum to the Council's formal total")

    roster = {}
    for area in re.split(r"data-area-name=\"", page)[1:]:
        title_match = re.match(r"([^<]+?) Region\"", area)
        if not title_match:
            continue
        name = title_match.group(1).strip()
        people = re.findall(r"<span class=\"results-area__elected-name\">\s*(.*?)\s*</span>", area[:area.find("htvc-area-row") if "htvc-area-row" in area else len(area)], re.S)
        if name in roster or not people:
            continue
        roster[name] = [x.strip() for x in people]
    if set(roster) != set(REGION_NAME.values()):
        fail(f"elected-region roster drift: {sorted(roster)}")
    old = json.load(open(os.path.join(OUT, "senate-vic22.json")))
    if sum(old["votes"].values()) != old["formal"]:
        fail("the 2022 Council comparator's party votes no longer sum to its formal total")
    senators = []
    informal = 0
    for slug in REGIONS:
        region = REGION_NAME[slug]
        declared, _ = dop_elected(slug)
        actual = roster[region]
        if len(declared) != 5 or len(actual) != 5:
            fail(f"{region}: {len(declared)}/{len(actual)} elected, expected five")
        declared_names = {norm(n): n for n in declared}
        for raw in actual:
            member, party_label = raw.rsplit(",", 1)
            key = norm(member)
            if key not in declared_names:
                fail(f"{region}: {member} is not returned by the VEC distribution")
            ab = party(party_label)
            body = ab if member.strip() else party_label.strip()
            senators.append({"n": member.strip(), "st": "VIC", "rg": region, "ab": ab,
                             "pn": party_label.strip() or "Independent",
                             "elected": 2026, "term": 2030})
        dop = __import__("xlrd").open_workbook(os.path.join(XLC, slug + "-dop.xls"))
        sheet = dop.sheet_by_index(0)
        marker = next((r for r in range(sheet.nrows) if str(sheet.cell_value(r, 0)).startswith("Informal Ballot Papers:")), None)
        if marker is None:
            fail(f"{slug}: distribution lacks its informal total")
        informal += int(sheet.cell_value(marker, 0).split(":", 1)[1].replace(",", ""))
        declared_names.clear()
    if len(senators) != 40:
        fail(f"elected {len(senators)}, expected 40")
    tally = dict(sorted(collections.Counter(s["ab"] for s in senators).items()))
    out = {"year": "vic26", "lc": True, "asOf": as_of, "date": "2026-11-28", "dd": False,
           "later": 2030, "nextPending": True, "seatsN": 40, "gov": "lnp", "prev": 2022,
           "source": "Victorian Electoral Commission: final Legislative Council distributions and elected roster, 2026",
           "senators": senators, "votes": votes, "pvotes": old["votes"],
           "formal": formal, "pformal": old["formal"], "inf": informal,
           "note": "No seating plan is assigned: the 61st Parliament's plan has not been transcribed here."}
    with open(os.path.join(OUT, "senate-vic26.json"), "w") as handle:
        json.dump(out, handle, separators=(",", ":"), ensure_ascii=False)
        handle.write("\n")
    print("senate-vic26.json:", tally, f"| formal {formal}, informal {informal}, previous {old['formal']}")


if __name__ == "__main__":
    main()
