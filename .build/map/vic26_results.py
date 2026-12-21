"""Readers for the VEC's final public 2026 result pages, shared by map and flows."""
import importlib.util
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", ".."))
SRC = os.path.join(REPO, ".build", "map", "src", "vic26")

spec = importlib.util.spec_from_file_location("vic_flow_readers", os.path.join(REPO, ".build", "parse-vic-state-flows.py"))
flow_readers = importlib.util.module_from_spec(spec)
spec.loader.exec_module(flow_readers)
spec = importlib.util.spec_from_file_location("vic22_map_readers", os.path.join(HERE, "build_vic22_data.py"))
vic22 = importlib.util.module_from_spec(spec)
spec.loader.exec_module(vic22)
flat_name = vic22.flat_name
bucket = vic22.bucket

# 2022's party vocabulary plus the 2026 ballot labels. Every unmapped label
# fails closed in party() rather than silently folding into Others.
PARTY = dict(vic22.PARTY)
PARTY.update({
    "Australian Labor Party": ("ALP", None),
    "One Nation Victoria": ("ONP", None),
    "Libertarian (formerly Liberal Democrats)": ("LBT", None),
    "Australian Democrats": ("DEM", None),
    "Christian Alliance Party - Reform AU": ("CAP", None),
    "Citizens Party": ("CIT", None),
    "Shooters, Fishers and Farmers Party Victoria": ("SFF", None),
    "Family First": ("FFP", None),
    "Liberal / The Nationals": ("LNP", None),
    "Other groups and ungrouped candidates": ("OTH", None),
    "Socialist Alliance": ("SAL", None),
    "Climate Action Now": ("CAN", None),
    "Free Palestine": ("FPA", None),
    "I'm Voting to Avoid the Fine": ("AVF", None),
    "Safety Victoria – Violent Crime Prevention": ("SV", None),
    "The Republican": ("REP", None),
    "The West Party": ("WEST", None),
    "Independent": ("IND", None),
})


def fail(msg):
    raise ValueError(f"vic26 {msg}")


def party(label):
    label = re.sub(r"\s+", " ", (label or "").strip())
    if label not in PARTY:
        fail(f"unmapped party {label!r}")
    return PARTY[label][0]


def integer(value, label):
    try:
        return int(re.sub(r"[,%\s]", "", value or ""))
    except (TypeError, ValueError):
        fail(f"non-integer {label}: {value!r}")


def result_file(slug, kind):
    files = {"results": ("results", slug + ".html"),
             "distribution": ("distributions", slug + "-results-distribution.html"),
             "voting-centre": ("voting-centre", slug + ".html"),
             "2cp": ("2cp", slug + "-2cp.html")}
    folder, name = files[kind]
    return os.path.join(SRC, folder, name)


def winner(page):
    match = re.search(r"<h2>Elected member</h2>\s*<p>\s*<b>(.*?)</b>\s*<br\s*/?>\s*<em>(.*?)</em>", page, re.S | re.I)
    if not match:
        fail("no elected-member block")
    return flat_name(flow_readers.html.unescape(match.group(1))), party(match.group(2))


def parse_distribution(path):
    names, fpv, transfers, final = [], None, [], None
    for rows in flow_readers.table_rows(path):
        if not rows or len(rows[0]) < 3:
            continue
        header = [c.strip() for c in rows[0]]
        if "first preference" not in " ".join(r[0].lower() for r in rows[:2]):
            continue
        names = [flow_readers.norm_name(c) for c in header[1:-1]]
        def align(row):
            if len(row) != len(names) + 2:
                fail(f"{path}: {len(row)} cells, expected {len(names) + 2}")
            return {names[i]: 0 if row[i + 1].strip().lower() in ("", "excluded", "—", "-") else integer(row[i + 1], path) for i in range(len(names))}
        for row in rows[1:]:
            label = row[0]
            if "first preference" in label.lower():
                fpv = align(row)
            match = re.match(r"[\d,]+ ballot papers transferred from \d+(?:st|nd|rd|th) excluded candidate, (.*)$", label, re.I)
            if match:
                transfers.append((flow_readers.norm_name(match.group(1)), align(row)))
            elif label.lower() == "final total":
                final = align(row)
        break
    if not names or fpv is None or final is None:
        fail(f"{path}: no complete 2026 distribution")
    return {"names": names, "fpv": fpv, "transfers": transfers, "final": final}


def parse_result(slug):
    path = result_file(slug, "results")
    tabs = flow_readers.table_rows(path)
    candidate_table = next((t for t in tabs if t and t[0][:3] == ["Candidate", "Party", "1st pref. votes"]), None)
    if candidate_table is None:
        fail(f"{slug}: no first-preference candidate table")
    cands = []
    for row in candidate_table[1:]:
        name = flat_name(row[0])
        if name.lower().startswith("total"):
            continue
        vote = integer(row[2], slug + " " + name)
        cands.append({"n": name, "key": flow_readers.norm_name(row[0]),
                      "ab": party(row[1]), "pn": row[1].strip() or "Independent", "v": vote})
    names = [c["n"] for c in cands]
    if len(names) != len(set(names)):
        fail(f"{slug}: duplicate candidates")
    total = sum(c["v"] for c in cands)
    page = open(path, encoding="utf-8").read()
    elected, ab = winner(page)
    if elected not in names or next(c for c in cands if c["n"] == elected)["ab"] != ab:
        fail(f"{slug}: elected member {elected}/{ab} contradicts the ballot roster")
    labels = {}
    for label in ("Total enrolled voters", "Formal votes", "Informal votes", "Total votes"):
        m = re.search(re.escape(label) + r":</p>\s*<p[^>]*>([\d,]+)(?:\s*\([^<]*\))?\s*</p>", page, re.S)
        if not m:
            fail(f"{slug}: missing {label}")
        labels[label] = integer(m.group(1), slug + " " + label)
    formal = labels["Formal votes"]
    if formal != total:
        fail(f"{slug}: primary sum {total} != formal {formal}")
    if formal + labels["Informal votes"] != labels["Total votes"]:
        fail(f"{slug}: formal + informal != total votes")
    dist = parse_distribution(result_file(slug, "distribution"))
    finals = [n for n, v in dist["final"].items() if v]
    if len(finals) != 2:
        fail(f"{slug}: final distribution has {len(finals)} live candidates, not two")
    flat = {}
    for nm in finals:
        hits = [c["n"] for c in cands if nm == c["key"] or nm.startswith(c["key"] + " ")]
        if len(hits) != 1:
            fail(f"{slug}: final candidate {nm} not uniquely matched to the ballot")
        flat[nm] = hits[0]
    ranked = sorted(flat.values(), key=lambda c: (-next(dist["final"][n] for n in finals if flat[n] == c), c))
    pair = ranked
    pair_votes = tuple(dist["final"][next(n for n in finals if flat[n] == c)] for c in pair)
    if sum(pair_votes) != formal:
        fail(f"{slug}: final pair total {sum(pair_votes)} != formal {formal}")
    if pair[0] != elected:
        fail(f"{slug}: final distribution winner {pair[0]} != declared member {elected}")
    heading = re.search(r"<h1[^>]*>\s*([^<]+?) District results\s*</h1>", page, re.S | re.I)
    name = heading.group(1).strip() if heading else next((d for d in vic22.EXPECTED_NAMES if d.lower().replace(" ", "-") == slug), None)
    if not name:
        fail(f"{slug}: no district name in the result page")
    return {"name": name,
            "cands": cands, "formal": formal, "informal": labels["Informal votes"],
            "total": labels["Total votes"], "enrolled": labels["Total enrolled voters"],
            "elected": elected, "electedAb": ab, "pair": pair, "pairVotes": pair_votes,
            "distribution": dist}


def parse_voting_centre(slug, result):
    path = result_file(slug, "voting-centre")
    tabs = flow_readers.table_rows(path)
    if len(tabs) != 1:
        fail(f"{slug}: voting-centre page has {len(tabs)} tables, expected one")
    rows = tabs[0]
    if len(rows) < 8:
        fail(f"{slug}: truncated voting-centre table")
    header = rows[0]
    count = len(result["cands"])
    if len(header) != count + 3 or header[-2:] != ["Informal votes", "Total votes polled"]:
        fail(f"{slug}: centre table has {len(header)} columns for {count} candidates")
    venues = []
    for row in rows[1:]:
        if not row or not row[0] or row[0].startswith(("Total first preference", "Percentage of formal", "Ordinary votes total")):
            continue
        if row[0] in ("Ordinary votes", "Declaration votes"):
            continue
        if row[0] == "Total":
            break
        # Only ordinary venues are dot-bearing booths; declaration piles sit
        # below Ordinary votes total and never create a venue coordinate.
        if any(x[0] == "Ordinary votes total" for x in rows[1:rows.index(row)]):
            break
        values = [integer(v, f"{slug} {row[0]}") for v in row[1:count + 3]]
        if len(values) != count + 2:
            fail(f"{slug} {row[0]}: venue has {len(values)} cells for {count} candidates")
        if sum(values[:-2]) + values[-2] != values[-1]:
            fail(f"{slug} {row[0]}: candidate votes + informal != total")
        venues.append({"n": row[0], "v": values[:-2], "inf": values[-2], "tot": values[-1]})
    if not venues:
        fail(f"{slug}: no ordinary voting centres")
    if len({v["n"] for v in venues}) != len(venues):
        fail(f"{slug}: duplicated voting-centre names")
    for i, c in enumerate(result["cands"]):
        if sum(v["v"][i] for v in venues) > c["v"]:
            fail(f"{slug}: fetched venues exceed {c['n']}'s total")
    return venues


def parse_booth_tcp(slug, result, venues):
    """Where VEC publishes a booth 2CP annex, read its pair and ordinary rows.

    This is a separate VEC count product. Its district total need not equal
    the final preference distribution to the vote, so the pair totals are
    never substituted for result['pairVotes'].
    """
    path = result_file(slug, "2cp")
    if not os.path.exists(path):
        return None
    tabs = flow_readers.table_rows(path)
    if len(tabs) != 1:
        fail(f"{slug}: 2CP page has {len(tabs)} tables, expected one")
    rows = tabs[0]
    if len(rows) < 8:
        fail(f"{slug}: truncated 2CP table")
    pair = []
    for cell in rows[0][1:3]:
        hits = [c["n"] for c in result["cands"] if cell.upper() == c["key"] or cell.upper().startswith(c["key"] + " ")]
        if len(hits) != 1:
            fail(f"{slug}: unknown 2CP header {cell!r}")
        pair.append(hits[0])
    if set(pair) != set(result["pair"]):
        # VEC's indicative count can pair different finalists from the final
        # distribution (Ashwood is Labor/Liberal on the annex, not Liberal/
        # Tim Randall). It never becomes this seat's final TCP booth lane.
        return None
    out, ri = {}, 4
    while ri < len(rows) and rows[ri][0] != "Ordinary votes total":
        row = rows[ri]
        ri += 1
        if not row[0]:
            continue
        try:
            values = [integer(v, f"{slug} {row[0]}") for v in row[1:6]]
        except ValueError:
            fail(f"{slug}: odd 2CP venue row {row!r}")
        if len(values) != 5 or sum(values[:3]) + values[3] != values[4]:
            fail(f"{slug}: 2CP row does not reconcile ({row!r})")
        if row[0] in out:
            fail(f"{slug}: 2CP venue {row[0]!r} repeated")
        out[row[0]] = tuple(values[:3])
    if ri >= len(rows) or not out:
        fail(f"{slug}: no ordinary 2CP venue rows")
    subtotal = [integer(x, slug + " ordinary subtotal") for x in rows[ri][1:6]]
    ordinary = [(v["n"], v["v"], v["inf"], v["tot"]) for v in venues]
    if set(out) != {v[0] for v in ordinary}:
        fail(f"{slug}: 2CP and primary booth sets disagree")
    # Candidate pair counts, mis-sorts, informal and total share the same
    # five-cell grammar. Compare inf/total against primary booths directly.
    for name, votes, inf, total in ordinary:
        a, b, ms = out[name]
        if a + b + ms + inf != total:
            fail(f"{slug}: {name}'s 2CP and primary totals disagree")
    if subtotal != [sum(out[n][0] for n in out), sum(out[n][1] for n in out),
            sum(out[n][2] for n in out), sum(v["inf"] for v in venues), sum(v["tot"] for v in venues)]:
        fail(f"{slug}: 2CP ordinary subtotal mismatch")
    return out


def state_flow_2026(slug):
    result = parse_result(slug)
    first = {c["key"]: (flow_readers.bucket_for(c["pn"]), c["v"]) for c in result["cands"]}
    party_by_candidate = {}
    for normalised in result["distribution"]["names"]:
        hits = [c for c in result["cands"] if normalised == c["key"] or normalised.startswith(c["key"] + " ")]
        if len(hits) != 1:
            fail(f"{slug}: chain candidate {normalised} not on the ballot")
        party_by_candidate[normalised] = flow_readers.bucket_for(hits[0]["pn"])
    return {"fpv": first, "chain": {"names": result["distribution"]["names"],
            "fpv": result["distribution"]["fpv"], "party": party_by_candidate,
            "transfers": result["distribution"]["transfers"], "final": result["distribution"]["final"]}}
