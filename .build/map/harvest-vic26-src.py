#!/usr/bin/env python3
"""Mirror the VEC's final 2026 result pages and workbooks for the vic26 build.

The public DownloadXls endpoint can leave an old primary workbook beside a
newer result page (Albert Park's 1 December workbook did not match the final
18 December count). District evidence is therefore the result and
preference-distribution pages themselves; no workbook is preferred to a
newer page. Council reports come from the same public download page.
Re-running refreshes missing files only; --refresh replaces them and the
source receipts deliberately record a new retrieval.
"""
import concurrent.futures
import datetime as dt
import hashlib
import importlib.util
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request

REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
OUT = os.path.join(REPO, ".build", "map", "src", "vic26")
BASE = "https://www.vec.vic.gov.au"
REFRESH = "--refresh" in sys.argv[1:]

spec = importlib.util.spec_from_file_location("vic22_sources", os.path.join(REPO, ".build", "map", "harvest-vic22-src.py"))
vic22_sources = importlib.util.module_from_spec(spec)
spec.loader.exec_module(vic22_sources)
DISTRICTS = vic22_sources.DISTRICTS
REGIONS = vic22_sources.REGIONS
assert len(DISTRICTS) == 88 and len(REGIONS) == 8
CONTEXT = "{5A3B3705-8EE1-42FB-8C8C-AF3D6479EF60}"


def fetch(url, dest):
    if os.path.exists(dest) and not REFRESH:
        body = open(dest, "rb").read()
        if b"This report isn't available for this election" in body:
            os.unlink(dest)
            return {"url": url, "unavailable": True}
        return {"url": url, "path": os.path.relpath(dest, OUT), "bytes": len(body),
                "sha256": hashlib.sha256(body).hexdigest(), "cached": True}
    last = None
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "auspol-tracker vic26 source mirror"})
            with urllib.request.urlopen(req, timeout=90) as response:
                body = response.read()
            if b"This report isn't available for this election" in body:
                if os.path.exists(dest):
                    os.unlink(dest)
                return {"url": url, "unavailable": True}
            if len(body) < 100 or body.startswith(b"<!DOCTYPE html") and b"Page not found" in body:
                raise ValueError(f"empty or error response: {url}")
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            tmp = dest + ".tmp"
            with open(tmp, "wb") as handle:
                handle.write(body)
            os.replace(tmp, dest)
            return {"url": url, "path": os.path.relpath(dest, OUT), "bytes": len(body),
                    "sha256": hashlib.sha256(body).hexdigest(), "retrievedAt": dt.datetime.now(dt.timezone.utc).isoformat()}
        except Exception as err:
            last = err
            if os.path.exists(dest):
                raise
            if attempt < 2:
                time.sleep(1 + attempt * 2)
    raise RuntimeError(f"{url}: {last}")


def district_url(name, leaf):
    slug = name.lower().replace(" ", "-")
    title = name.replace(" ", "-")
    return f"{BASE}/results/2026-results/district-election-page/results-by-district/{slug}-district-results/{leaf.replace('{D}', title)}"


def main():
    jobs = []
    for district in DISTRICTS:
        slug = district.lower().replace(" ", "-")
        result = district_url(district, "")
        result_path = os.path.join(OUT, "results", slug + ".html")
        fetch(result, result_path)
        # VEC publishes the booth-level 2CP attachment only for districts
        # whose contest requires one. The page's own link is authoritative;
        # an absence is a documented coverage gap, never a guessed 404 chain.
        jobs.append((result, result_path))
        if "2cp-results-by-voting-centre" in open(result_path, encoding="utf-8").read().lower():
            jobs.append((district_url(district, "{D}-2cp-results-by-voting-centre"),
                         os.path.join(OUT, "2cp", slug + "-2cp.html")))
        jobs.append((district_url(district, "{D}-results-distribution"),
                     os.path.join(OUT, "distributions", slug + "-results-distribution.html")))
        jobs.append((district_url(district, "{D}-District-results-by-voting-centre"),
                     os.path.join(OUT, "voting-centre", slug + ".html")))
    for region in REGIONS:
        for suffix, tag in (("Votes Received", "votes"), ("Distribution of Preferences", "dop"),
                            ("Results by Voting Centre", "voting-centre")):
            query = urllib.parse.urlencode({"fileName": f"{region} Region-{suffix}.xls", "contextItemId": CONTEXT})
            jobs.append((BASE + "/api/sitecore/Downloads/DownloadXls?" + query,
                         os.path.join(OUT, "lc", region.lower().replace(" ", "-") + "-" + tag + ".xls")))
    jobs.extend([
        (BASE + "/results/2026-results/district-election-page", os.path.join(OUT, "assembly-summary.html")),
        (BASE + "/results/2026-results/region-election-page", os.path.join(OUT, "council-summary.html")),
    ])
    receipts = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        futures = [pool.submit(fetch, url, dest) for url, dest in jobs]
        for future in concurrent.futures.as_completed(futures):
            receipt = future.result()
            receipts.append(receipt)
            if receipt.get("unavailable"):
                continue
            print(receipt["path"], receipt["bytes"])
    receipts.sort(key=lambda x: x.get("path", "unavailable/" + x["url"]))
    boundary_dst = os.path.join(OUT, "n-vic26.geojson")
    boundary_url = "https://opendata.maps.vic.gov.au/geoserver/wfs?" + urllib.parse.urlencode({
        "service": "WFS", "version": "2.0.0", "request": "GetFeature",
        "typeName": "open-data-platform:state_assembly_2022", "outputFormat": "application/json"})
    raw = open(boundary_dst, "rb").read() if os.path.exists(boundary_dst) else b""
    def checked_boundary(document):
        features = document["features"]
        by_official_case = {d.upper(): d for d in DISTRICTS}
        if len(features) != 88 or {f["properties"].get("district", f["properties"].get("name")).upper() for f in features} != set(by_official_case):
            raise ValueError("official WFS boundary roster drifted")
        for feature in features:
            feature["properties"] = {"name": by_official_case[feature["properties"].get("district", feature["properties"].get("name")).upper()]}
        return document
    try:
        boundary = checked_boundary(json.loads(raw))
        valid = True
    except (ValueError, KeyError, TypeError):
        valid = False
    if REFRESH or not valid:
        request = urllib.request.Request(boundary_url, headers={"User-Agent": "auspol-tracker vic26 boundary mirror"})
        with urllib.request.urlopen(request, timeout=180) as response:
            raw = response.read()
        boundary = checked_boundary(json.loads(raw))
        raw = json.dumps(boundary, separators=(",", ":")).encode()
        with open(boundary_dst, "wb") as handle:
            handle.write(raw)
    else:
        raw = json.dumps(boundary, separators=(",", ":")).encode()
    receipts.append({"url": boundary_url,
                     "path": "n-vic26.geojson", "bytes": len(raw),
                     "sha256": hashlib.sha256(raw).hexdigest(), "cached": True})
    report = {"retrievedAt": dt.datetime.now(dt.timezone.utc).isoformat(), "files": receipts}
    with open(os.path.join(OUT, "receipts", "public-mirror.json"), "w") as handle:
        json.dump(report, handle, indent=2)
        handle.write("\n")
    print(f"vic26: {len(receipts)} evidence files mirrored")


if __name__ == "__main__":
    main()
