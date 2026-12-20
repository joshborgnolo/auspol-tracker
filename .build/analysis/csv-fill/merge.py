# Merges the research files in ./research into data/poll-eras.json (period rules) and
# data/poll-wave-facts.json (single polls), both read by the downloads page.
# Run: python3 -I .build/analysis/csv-fill/merge.py
# It stops if a fact now in data/poll-wave-facts.json is in no research file; --drop removes such facts.
import json, re, sys, datetime as dt, collections, pathlib

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[2]
SETS = ["open-items", "newspoll", "modern", "fairfax", "small", "morgan", "waves", "base", "samples-2026-12-19"]
FIELDS = {"mode", "sampling", "weighting", "client", "base", "start", "published", "sample", "method_url"}
MODES = {"Online", "Telephone", "Automated telephone", "Face-to-face", "SMS"}
dropped = collections.Counter()

def url_of(source):
    for part in re.split(r"\s*;\s*|\s+and\s+", str(source)):
        if part.startswith("http"):
            return part.split()[0]
        if part.startswith("data/"):
            return "https://auspoltracker.com/" + part.split()[0]
    return None

def weak_rule(r):
    h, f = r["houses"], r["field"]
    if "Roy Morgan" in h and f == "client" and r["value"] == "\u2014" and r["from"] >= "2019":
        return "no client: bracketed between two end points only"
    if "Essential" in h and f == "client" and r["from"] == "2013-09-01":
        return "client rests on a passing retrospective remark"
    if "Resolve" in h and f == "sampling" and "kevinbonham" in str(r["source"]):
        return "undated field guide, and Resolve also telephoned"

def weak_wave(w):
    f, src, q = w["field"], str(w["source"]), str(w.get("quote", ""))
    if w["house"] in ("Morgan", "Roy Morgan") and f == "base" and w["value"] == "D" and "1997" <= w["end"] < "2005":
        return "Morgan base D conflicts with the final polls' D+L"
    if w["house"] == "Agenda C Synesis" and f == "base":
        return "search-result text only"
    if f == "published" and "nla.gov.au/nla.obj" in src:
        return "magazine cover date, not a publication date"
    if w["house"] == "AGB McNair" and f == "sample" and (w["end"] == "1992-03-25" or str(w["value"]) == "3000"):
        return "approximate or loosely matched sample"

def mode_ok(v):
    parts = [p.strip() for p in re.split(r",\s*(?:and\s+)?|\s+and\s+", v)]
    return all(p[:1].upper() + p[1:] in MODES or p in ("telephone", "face-to-face", "online", "automated telephone") or p == "SMS" for p in parts)

rules, waves, seen = [], [], {}
# Facts other scripts recorded straight into the file: kept as they stand, ahead of the research below.
for w in json.loads((HERE / "research" / "recorded.json").read_text())["waves"]:
    seen[(w["house"], w["end"], w["field"])] = dict(w)
    waves.append(seen[(w["house"], w["end"], w["field"])])
recorded = set(seen)
for name in SETS:
    path = HERE / "research" / (name + ".json")
    if not path.exists():
        continue
    d = json.loads(path.read_text())
    for r in d.get("rules", []):
        why = weak_rule(r)
        if why or r["field"] not in FIELDS or (r["field"] == "mode" and not mode_ok(r["value"])):
            dropped[why or "bad rule: " + r["field"] + " " + str(r["value"])] += 1
            continue
        value = "Random telephone numbers" if r["value"] == "Random digit dialling" else r["value"]
        out = {"field": r["field"], "houses": r["houses"], "from": r["from"], "to": r["to"], "value": value, "source": r["source"]}
        if r.get("outsideCampaigns"):
            out["outsideCampaigns"] = True
        if r.get("methodSource") and url_of(r["source"]):
            out["methodUrl"] = url_of(r["source"])
        rules.append(out)
    for w in d.get("waves", []):
        why = weak_wave(w)
        f, v = w["field"], w["value"]
        if why or f not in FIELDS or v in (None, ""):
            dropped[why or "bad wave field " + f] += 1
            continue
        try:
            if f == "sample":
                v = int(float(str(v).replace(",", "")))
                assert 100 <= v <= 120000
            if f in ("start", "published"):
                gap = (dt.date.fromisoformat(str(v)[:10]) - dt.date.fromisoformat(w["end"])).days
                assert (-45 <= gap <= 0) if f == "start" else (0 <= gap <= 30)
            if f == "mode":
                assert mode_ok(v)
            if f == "base":
                assert v in ("D", "D+L", "A", "F", "R")
            if f == "method_url":
                v = url_of(v)
                assert v
        except (AssertionError, ValueError):
            dropped["failed the %s check" % f] += 1
            continue
        key = (w["house"], w["end"], f)
        if key in seen:
            if key not in recorded and str(seen[key]["value"])[:10] != str(v)[:10]:
                seen[key]["clash"] = True
            continue
        seen[key] = {"house": w["house"], "end": w["end"], "field": f, "value": v}
        waves.append(seen[key])
dropped["two sources disagree"] = sum(1 for w in waves if w.get("clash"))
waves = [w for w in waves if not w.get("clash")]

# The first pass's own rules come last, so a researched rule for the same poll wins.
base_rules = json.loads((HERE / "first-pass-rules.json").read_text())
for r in base_rules:
    rules.append(r)

note = ("Period rules for the voting-intention CSV, used only where a poll has no figure of its own; every value filled "
        "from here is marked 'era'. The first rule that matches wins. Dates are inclusive. outsideCampaigns skips the 60 "
        "days before a federal election. A house or period no source settles has no rule. Built by "
        ".build/analysis/csv-fill/merge.py, which keeps each source's words beside it. Checked 2026-12-10.")
(ROOT / "data" / "poll-eras.json").write_text(json.dumps({"_note": note, "rules": rules}, indent=1, ensure_ascii=False) + "\n")
wnote = ("Facts about single polls (by pollster and last day of fieldwork) for blank cells in the voting-intention CSV. "
         "Sources and their words are in .build/analysis/csv-fill/research/. Built by merge.py. Checked 2026-12-10.")
waves = sorted(waves, key=lambda w: (w["house"].casefold(), w["end"], w["field"]))
store, kept = ROOT / "data" / "poll-wave-facts.json", {(w["house"], w["end"], w["field"]) for w in waves}
lost = [k for k in ((w["house"], w["end"], w["field"]) for w in json.loads(store.read_text())["waves"]) if k not in kept]
if lost and "--drop" not in sys.argv:
    sys.exit("%d facts in data/poll-wave-facts.json are in no research file. Add them to research/recorded.json, or pass --drop to remove them:\n%s"
             % (len(lost), "\n".join(" | ".join(k) for k in lost)))
store.write_text(json.dumps({"_note": wnote, "waves": waves}, indent=2, ensure_ascii=False) + "\n")
print(len(rules), "rules;", len(waves), "wave facts; dropped:", dict(dropped))
