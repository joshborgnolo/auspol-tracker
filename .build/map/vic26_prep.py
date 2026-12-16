#!/usr/bin/env python3
"""Offline source preparation for Victoria 2026, never a map-frame builder.

The VEC feed is a series of result snapshots, not a final-results API. A
contest's Declared flag may be true while counting continues, and the feed
omits preference distributions. This reader validates detailed verbose EML
without translating a partial count into a finished map.
"""
import argparse
import datetime as dt
import hashlib
import json
import os
import urllib.request
import xml.etree.ElementTree as ET

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_MANIFEST = os.path.join(HERE, "src", "vic26", "manifest.json")
FIRST_KINDS = ("Candidate", "Group", "UngroupedCandidate")


def tag(el):
    return el.tag.rsplit("}", 1)[-1]


def child(el, name):
    return next((x for x in el if tag(x) == name), None)


def text(el, name, required=False):
    node = child(el, name)
    value = None if node is None else (node.text or "").strip()
    if required and not value:
        raise ValueError(f"missing {name}")
    return value or None


def number(el, name, required=False):
    value = text(el, name, required)
    if value is None:
        return None
    try:
        n = int(value)
    except ValueError:
        raise ValueError(f"{name} is not an integer: {value!r}") from None
    if n < 0:
        raise ValueError(f"{name} is negative: {value!r}")
    return n


def identifier(el):
    for name in ("CandidateIdentifier", "GroupIdentifier", "PollingPlaceIdentifier", "PollingLocationIdentifier"):
        node = child(el, name)
        if node is not None and node.get("Id"):
            return node.get("Id")
    return None


def one_result_file(path):
    root = ET.parse(path).getroot()
    if tag(root) != "MediaFeed" or root.get("Verbose") != "true":
        raise ValueError(f"{os.path.basename(path)} is not a verbose VEC MediaFeed document")
    if not root.get("Created"):
        raise ValueError(f"{os.path.basename(path)} lacks its Created timestamp")
    elections = [x for x in root if tag(x) == "Election"]
    if len(elections) != 1:
        raise ValueError(f"{os.path.basename(path)} carries {len(elections)} houses, expected one")
    house_node = child(elections[0], "ElectionIdentifier")
    if house_node is None or house_node.get("Id") not in ("L", "U"):
        raise ValueError(f"{os.path.basename(path)} lacks a lower/upper-house election identifier")
    return root, elections[0], house_node.get("Id")


def check_totals(fp, where, errors):
    candidates = [x for x in fp if tag(x) in FIRST_KINDS]
    votes, seen = [], set()
    for c in candidates:
        ident = identifier(c)
        if not ident:
            errors.append(f"{where}: a {tag(c)} result has no identifier")
        elif ident in seen:
            errors.append(f"{where}: duplicate result identifier {ident}")
        seen.add(ident)
        value_field = "GroupVotes" if tag(c) == "Group" else "Votes"
        wrapper = child(c, value_field) if tag(c) == "Group" else c
        total = number(wrapper, "Votes", True)
        votes.append(total)
        by_type = child(wrapper, "VotesByType")
        if by_type is not None:
            parts = [int((v.text or "0").strip() or 0) for v in by_type if tag(v) == "Votes"]
            if sum(parts) != total:
                errors.append(f"{where}/{ident}: vote types sum to {sum(parts)}, not {total}")
    return sum(votes)


def audit_result(path, expected_house):
    root, election, actual_house = one_result_file(path)
    if actual_house != expected_house:
        raise ValueError(f"{os.path.basename(path)} is house {actual_house}, not {expected_house}")
    out = {"house": actual_house, "created": root.get("Created"), "contests": [], "errors": []}
    contests = next((x for x in election.iter() if tag(x) == "Contests"), None)
    if contests is None:
        out["errors"].append("no Contests collection")
        return out
    for contest in contests:
        if tag(contest) != "Contest":
            continue
        name_node = child(contest, "ContestIdentifier")
        name = text(name_node, "ContestName", True) if name_node is not None else "Unnamed contest"
        row = {"name": name, "declared": text(contest, "Declared") == "true",
               "positions": number(contest, "NumberOfPositions"), "places": 0, "pendingPlaces": 0, "maverick": False}
        fp = child(contest, "FirstPreferences")
        if fp is None:
            out["errors"].append(f"{name}: no contest FirstPreferences")
        else:
            formal = number(child(fp, "Formal"), "Votes", True)
            informal = number(child(fp, "Informal"), "Votes", True)
            total = number(child(fp, "Total"), "Votes", True)
            primaries = check_totals(fp, name, out["errors"])
            if primaries != formal:
                out["errors"].append(f"{name}: first preferences sum to {primaries}, not formal {formal}")
            if total != formal + (0 if informal is None else informal):
                out["errors"].append(f"{name}: total {total} != formal + informal")
            row["formal"] = formal
            row["votesByType"] = sorted({v.get("Type") for v in fp.iter() if tag(v) == "Votes" and v.get("Type")})
        if actual_house == "L":
            tcp = child(contest, "TwoCandidatePreferred")
            if tcp is None:
                out["errors"].append(f"{name}: no TwoCandidatePreferred result")
            else:
                row["maverick"] = tcp.get("Maverick") == "true"
                pair = [x for x in tcp if tag(x) == "Candidate"]
                if not row["maverick"] and len(pair) != 2:
                    out["errors"].append(f"{name}: expected two 2CP candidates, found {len(pair)}")
                if row["maverick"] and pair:
                    out["errors"].append(f"{name}: Maverick masking must not carry 2CP candidate votes")
                for c in pair:
                    check_totals(tcp, f"{name} 2CP", out["errors"])
                    break
                row["tcpVotes"] = sum(number(c, "Votes", True) for c in pair)
                if "formal" in row and row["tcpVotes"] > row["formal"]:
                    out["errors"].append(f"{name}: 2CP exceeds formal first preferences")
        elif child(contest, "TwoCandidatePreferred") is not None:
            out["errors"].append(f"{name}: an upper-house contest carries 2CP")
        places = child(contest, "PollingPlaces")
        if places is not None:
            for place in places:
                if tag(place) != "PollingPlace":
                    continue
                row["places"] += 1
                ident = child(place, "PollingPlaceIdentifier")
                row.setdefault("placeIds", []).append(ident.get("Id") if ident is not None else None)
                pfp = child(place, "FirstPreferences")
                if pfp is None or pfp.get("Updated") == "" or child(pfp, "Formal") is None:
                    row["pendingPlaces"] += 1
                else:
                    label = (ident.get("Name") if ident is not None else None) or f"{name} place {row['places']}"
                    pformal = number(child(pfp, "Formal"), "Votes", True)
                    pvotes = check_totals(pfp, label, out["errors"])
                    if pvotes != pformal:
                        out["errors"].append(f"{label}: polling-place primaries {pvotes} != formal {pformal}")
        out["contests"].append(row)
    return out


def locations(path):
    root = ET.parse(path).getroot()
    out = {}
    for node in root.iter():
        if tag(node) != "PollingLocation":
            continue
        node_id = identifier(node)
        if not node_id:
            raise ValueError("polling location lacks its identifier")
        if node_id in out:
            raise ValueError(f"duplicate polling location {node_id}")
        marker = child(node, "PollingLocationIdentifier")
        if marker is None:
            marker = child(node, "PollingPlaceIdentifier")
        if marker is None:
            raise ValueError(f"{node_id}: missing location marker")
        where = marker.get("Name")
        address = child(node, "Address")
        lat_node = child(address, "AddressLatitude") if address is not None else None
        lon_node = child(address, "AddressLongitude") if address is not None else None
        lat = float(lat_node.text) if lat_node is not None and (lat_node.text or "").strip() else None
        lon = float(lon_node.text) if lon_node is not None and (lon_node.text or "").strip() else None
        out[node_id] = {"name": where, "class": marker.get("Classification"), "lat": lat, "lon": lon}
    return out


def audit_package(manifest_file):
    with open(manifest_file) as f:
        spec = json.load(f)
    root_dir = os.path.dirname(os.path.abspath(manifest_file))
    known = {"finalReviewCompleted", "distributionsLower", "distributionsUpper", "boundariesReviewed"}
    release = spec.get("release", {})
    if set(release) != known:
        raise ValueError(f"release must carry exactly {sorted(known)}")
    files = spec["sources"]
    args = [os.path.join(root_dir, files["lower"]), os.path.join(root_dir, files["upper"])]
    errors, reports = [], []
    for path, house in zip(args, ("L", "U")):
        if not os.path.exists(path):
            errors.append(f"missing {house} verbose results: {os.path.basename(path)}")
            continue
        try:
            reports.append(audit_result(path, house))
        except (ET.ParseError, ValueError) as e:
            errors.append(f"{os.path.basename(path)}: {e}")
    for report in reports:
        expected_house = spec["houses"][report["house"]]
        contests = report["contests"]
        if len(contests) != expected_house["contests"]:
            errors.append(f"{report['house']}: {len(contests)} contests, expected {expected_house['contests']}")
        for row in contests:
            if row["positions"] != expected_house["positionsPerContest"]:
                errors.append(f"{row['name']}: positions {row['positions']} != {expected_house['positionsPerContest']}")
            if not row["declared"]:
                errors.append(f"{row['name']}: not declared")
        errors.extend(report["errors"])
    loc_file = os.path.join(root_dir, files["locations"])
    coverage = {"registered": 0, "matched": 0, "coordinates": 0}
    if not os.path.exists(loc_file):
        errors.append("missing polling locations")
    elif reports:
        try:
            places = locations(loc_file)
            coverage["registered"] = len(places)
            for report in reports:
                for row in report["contests"]:
                    for ident in row.get("placeIds", []):
                        place = places.get(ident)
                        if place is None:
                            errors.append(f"{row['name']}: polling place {ident} is not in the locations file")
                        else:
                            coverage["matched"] += 1
                            if place["lat"] is not None and place["lon"] is not None:
                                coverage["coordinates"] += 1
        except (ET.ParseError, ValueError) as e:
            errors.append(f"locations: {e}")
    for key, label in (("distributionsLower", "Assembly preference distributions"),
                       ("distributionsUpper", "Council preference distributions"),
                       ("boundariesReviewed", "boundary/census review"),
                       ("finalReviewCompleted", "final counting review")):
        if release[key] is not True:
            errors.append(f"{label} outstanding")
    return {"ready": not errors, "errors": errors, "houses": reports, "pollingPlaces": coverage}


def mirror(manifest_file, only_reference=False):
    with open(manifest_file) as f:
        spec = json.load(f)
    base = os.path.dirname(os.path.abspath(manifest_file))
    receipts = []
    for entry in spec.get("mirrors", []):
        if only_reference and not entry.get("reference"):
            continue
        if not entry.get("url"):
            receipts.append({"id": entry["id"], "status": "no public production URL configured"})
            continue
        dest = os.path.join(base, entry["path"])
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        with urllib.request.urlopen(entry["url"], timeout=90) as r:
            body = r.read()
            content_type = r.headers.get("Content-Type")
        with open(dest, "wb") as f:
            f.write(body)
        proof = {"id": entry["id"], "url": entry["url"], "bytes": len(body),
                 "sha256": hashlib.sha256(body).hexdigest(), "contentType": content_type,
                 "retrievedAt": dt.datetime.now(dt.timezone.utc).isoformat()}
        os.makedirs(os.path.join(base, "receipts"), exist_ok=True)
        proof_path = os.path.join(base, "receipts", entry["id"] + ".json")
        with open(proof_path, "w") as f:
            json.dump(proof, f, indent=2)
            f.write("\n")
        receipts.append(proof)
    return receipts


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    sub = ap.add_subparsers(dest="command", required=True)
    for name in ("audit", "mirror"):
        p = sub.add_parser(name)
        p.add_argument("manifest", nargs="?", default=DEFAULT_MANIFEST)
        if name == "mirror":
            p.add_argument("--reference-only", action="store_true")
    args = ap.parse_args()
    if args.command == "mirror":
        print(json.dumps(mirror(args.manifest, args.reference_only), indent=2))
        return
    report = audit_package(args.manifest)
    print(json.dumps(report, indent=2))
    if not report["ready"]:
        raise SystemExit(2)


if __name__ == "__main__":
    main()
