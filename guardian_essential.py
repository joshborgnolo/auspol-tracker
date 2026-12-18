#!/usr/bin/env python3
"""Find The Guardian's article for each 2022-25 Essential poll still linked to Poll Bludger.

Run from the repo root (after `git pull`):
    python3 guardian_essential.py
Writes guardian_essential.json beside data/; commit and push it, and the
session will check the figures and swap the links. Standard library only.
Uses the Guardian Open Platform's public "test" key (rate-limited, so it
waits about a second between requests; ~1-2 minutes in all).
"""
import json, time, urllib.parse, urllib.request
from datetime import date, timedelta

KEY = "8f4650ce-2fa3-4e75-b302-9dc4abedec80"  # or your own free key from open-platform.theguardian.com
API = "https://content.guardianapis.com/search"

def search(frm, to):
    q = urllib.parse.urlencode({
        "q": '"Essential poll"', "from-date": frm, "to-date": to,
        "order-by": "oldest", "page-size": 20,
        "show-fields": "headline,trailText,bodyText", "api-key": KEY})
    with urllib.request.urlopen(f"{API}?{q}", timeout=30) as r:
        return json.load(r)["response"]["results"]

rows = json.load(open("data/polls.json"))["cyclePolls"]["2025"]
todo = [p for p in rows if p.get("firm") == "Essential"
        and "pollbludger" in (p.get("url") or "")]
print(f"{len(todo)} Essential polls to look up")

out = []
for p in todo:
    end = date.fromisoformat(p["date"])
    try:
        res = search(end.isoformat(), (end + timedelta(days=6)).isoformat())
    except Exception as e:
        print(p["date"], "ERROR", e); out.append({"date": p["date"], "error": str(e)}); time.sleep(2); continue
    hits = [r for r in res if "essential" in r["fields"].get("headline", "").lower()
            or "essential poll" in r["fields"].get("trailText", "").lower()
            or "essential poll" in r["fields"].get("bodyText", "")[:3000].lower()]
    out.append({
        "date": p["date"],
        "stored": {k: p.get(k) for k in ("alp", "lnp", "grn", "onp", "oth", "tpp_alp", "tpp_lnp")},
        "candidates": [{"url": r["webUrl"], "published": r["webPublicationDate"],
                        "headline": r["fields"].get("headline"),
                        "body": r["fields"].get("bodyText", "")[:4000]} for r in hits[:3]],
    })
    print(p["date"], f"{len(hits)} candidate(s)", hits[0]["webUrl"] if hits else "")
    time.sleep(1.1)

json.dump(out, open("guardian_essential.json", "w"), indent=1, ensure_ascii=False)
print("Saved guardian_essential.json")
