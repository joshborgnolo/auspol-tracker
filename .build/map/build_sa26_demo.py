#!/usr/bin/env python3
"""data/sa26-demo.json — per-district 2021-census people figures for the SA
2026 state election map (the sa26 frame on /map/).

The federal seats' census lanes ride booth-level stores (booth-seifa-voter-*,
booth-demo-*) because the AEC tells the site where each booth's voters live.
South Australia's 2026 state election is a districts-only product (the ECSA
releases district totals, no polling-place rows), so there is no voter join
to ride. What does exist is the SA1 census geometry the voter footprint work
uses: SA1s nest far below SA's 47 state districts, so each district's figures
are pooled directly from the ABS 2021 Census GCP SA1 tables, at the same
ex-not-stated bases as .build/analysis/seat-model/derive-booth-seifa-voter.py
(the G01/G09F/G09H/G49B/G60B member and column choices are identical, so a
federal figure and an sa26 figure are commensurate).

Method: every SA1 entirely inside a district would be exact; to avoid partial
SA1 splits the assignment is by the SA1's own polygon CENTROID — the SA1
counts to the district its centroid lies in, whole. Boundary-straddling SA1s
land on the side their centre of population sits, not by area; the effect is
only where a district edge crosses an SA1, and the state total never moves
(every SA SA1 counts to exactly one district).

Inputs (the two zip caches are the voter-footprint/sa1 pipeline's, git-ignored;
the district geojson is SA's own State Electorates 2026 file, 42MB, kept out of
the repo for size like the federal n-YYYY.geojson era files):
  .build/map/sa26/StateElectorates2026_GDA2020.geojson        (47 districts, GDA2020)
  .build/analysis/seat-model/cache/gcp-sa1-2021.zip           (GCP 2021 SA1 datapack)
  .build/analysis/seat-model/cache/SA1_2021_AUST_SHP_GDA2020.zip (SA1 2021 polygons)
  .build/map/sa26/data-sa26.json                              (the build's own product: name identity)

Re-fetch manifest when a cache is missing:
  GCP zip:   https://www.abs.gov.au/census/find-census-data/datapacks/download/2021_GCP_SA1_for_AUS_short-header.zip
  SA1 zip:   https://www.abs.gov.au/statistics/standards/australian-statistical-geography-standard-asgs/edition-3-july-2021-june-2026/access-and-downloads/digital-boundary-files/SA1_2021_AUST_SHP_GDA2020.zip
  districts: data.sa.gov.au "State Electorates 2026" (GDA2020 geojson)

Deps: python3 stdlib only. Guards fail loud.
Test: npm test's .build/test-map-page.mjs data pin; the served page contract
is probed with .matilda/sa26-demo-probe.mjs (people + SEIFA lanes end to end).
usage: python3 -I .build/map/build_sa26_demo.py
then:  python3 -I .build/map/build_sa26_data.py .build/map/sa26
then:  node .build/map/geo_build.mjs .build/map/sa26 .build/map/sa26 map/data --years=sa26
"""
import csv
import hashlib
import io
import json
import os
import sys
import zipfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sa26_geo import (DIST_GEOJSON, SA1_ZIP, SA_SENTINELS, assign_sa1,  # noqa: E402
                      load_districts, read_sa1_polygons, write_assign_map,
                      load_assign_map)
import gcp_newlanes  # noqa: E402

REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
GCP_ZIP = os.path.join(REPO, ".build", "analysis", "seat-model", "cache", "gcp-sa1-2021.zip")
DATA_JSON = os.path.join(REPO, ".build", "map", "sa26", "data-sa26.json")
OUT = os.path.join(REPO, "data", "sa26-demo.json")

GCP_MEMBER = "2021 Census GCP Statistical Area 1 for AUS/2021Census_G01_AUST_SA1.csv"
GCP_ROWS = 61844
GCP_SA_ROWS = 4329
GCP_SA_PERSONS_MIN, GCP_SA_PERSONS_MAX = 1_700_000, 1_900_000
# GCP 2021 tallies 3,389 persons in SA's migratory/offshore SA1s (people at
# sea on census night) — they carry no polygon and sit outside the join
SA_SENTINEL_PERSONS = 3389

DEMO_BANDS = ["0_4", "5_14", "15_19", "20_24", "25_34", "35_44", "45_54",
              "55_64", "65_74", "75_84", "85ov"]
GCP_G60B_OCCS = ["P_Tot_Managers", "P_Tot_Professionals",
                 "P_Tot_TechnicTrades_W", "P_Tot_CommunPersnlSvc_W",
                 "P_Tot_ClericalAdminis_W", "P_Tot_Sales_W",
                 "P_Tot_Mach_oper_drivers", "P_Tot_Labourers"]
# the G09 top-country columns surfaced on /map/ as birthplace sub-views
# (the federal stores' COB_KEYS — site-key order, 2021 national shares)
COB_KEYS = ["eng", "ind", "chn", "nzl", "phl", "vnm", "zaf", "ita",
            "lka", "sct"]
GCP_G09F_COLS = ["P_Australia_Tot", "P_England_Tot", "P_China_Tot"]
GCP_G09G_COLS = ["P_India_Tot", "P_New_Zealand_Tot", "P_Italy_Tot"]
GCP_G09H_COLS = ["P_Tot_Tot", "P_COB_NS_Tot", "P_Philippines_Tot",
                 "P_Vietnam_Tot", "P_South_Africa_Tot", "P_Scotland_Tot",
                 "P_Sri_Lanka_Tot"]


def fail(msg):
    raise SystemExit(f"sa26-demo: {msg}")


def hash16(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()[:16]


# ---------------------------------------------------------------- GCP (SA rows)
def load_gcp_sa():
    """Same table/column map as derive-booth-seifa-voter.py load_gcp21,
    SA rows only (SA1 codes start "4")."""
    if not os.path.exists(GCP_ZIP):
        fail(f"missing GCP input {GCP_ZIP} (see docstring refetch)")
    agecols = [f"Age_{b}_yr_P" for b in DEMO_BANDS[:-1]] + ["Age_85ov_P"]
    want = ["SA1_CODE_2021", "Tot_P_P", "Lang_used_home_Eng_only_P",
            "Lang_used_home_Oth_Lang_P", *agecols]
    base = {}
    n = 0
    z = zipfile.ZipFile(GCP_ZIP)
    with io.TextIOWrapper(z.open(GCP_MEMBER), encoding="utf-8-sig") as fh:
        rdr = csv.DictReader(fh)
        miss = [c for c in want if c not in (rdr.fieldnames or [])]
        if miss:
            fail(f"GCP G01 header drift, missing {miss}")
        for row in rdr:
            n += 1
            code = row["SA1_CODE_2021"]
            if not code.startswith("4"):
                continue
            if code in base:
                fail(f"GCP G01 dup SA code {code}")
            base[code] = (int(row["Tot_P_P"]),
                          int(row["Lang_used_home_Eng_only_P"]),
                          int(row["Lang_used_home_Oth_Lang_P"]),
                          tuple(int(row[c]) for c in agecols))
    if n != GCP_ROWS:
        fail(f"GCP G01 rows {n} != pin {GCP_ROWS}")
    if len(base) != GCP_SA_ROWS:
        fail(f"GCP SA rows {len(base)} != pin {GCP_SA_ROWS}")
    persons = sum(r[0] for r in base.values())
    if not (GCP_SA_PERSONS_MIN <= persons <= GCP_SA_PERSONS_MAX):
        fail(f"GCP SA persons {persons} outside {GCP_SA_PERSONS_MIN}..{GCP_SA_PERSONS_MAX}")
    print(f"GCP G01 SA: {len(base)} SA1s, {persons} persons")

    extra = {}
    for tag, member, cols in (
        ("G09F", "2021 Census GCP Statistical Area 1 for AUS/2021Census_G09F_AUST_SA1.csv",
         GCP_G09F_COLS),
        ("G09G", "2021 Census GCP Statistical Area 1 for AUS/2021Census_G09G_AUST_SA1.csv",
         GCP_G09G_COLS),
        ("G09H", "2021 Census GCP Statistical Area 1 for AUS/2021Census_G09H_AUST_SA1.csv",
         GCP_G09H_COLS),
        ("G49B", "2021 Census GCP Statistical Area 1 for AUS/2021Census_G49B_AUST_SA1.csv",
         ["P_PGrad_Deg_Total", "P_GradDip_and_GradCert_Total",
          "P_BachDeg_Total", "P_Lev_Edu_NS_Total"]),
        ("G60B", "2021 Census GCP Statistical Area 1 for AUS/2021Census_G60B_AUST_SA1.csv",
         GCP_G60B_OCCS),
    ):
        if member not in z.namelist():
            fail(f"GCP zip lacks {member}")
        d = {}
        m = 0
        with io.TextIOWrapper(z.open(member), encoding="utf-8-sig") as fh:
            rdr = csv.DictReader(fh)
            miss = [c for c in ["SA1_CODE_2021", *cols]
                    if c not in (rdr.fieldnames or [])]
            if miss:
                fail(f"GCP {tag} header drift, missing {miss}")
            for row in rdr:
                m += 1
                code = row["SA1_CODE_2021"]
                if not code.startswith("4"):
                    continue
                if code in d:
                    fail(f"GCP {tag} dup SA code {code}")
                d[code] = tuple(int(row[c]) for c in cols)
        if m != GCP_ROWS:
            fail(f"GCP {tag} rows {m} != pin {GCP_ROWS}")
        if len(d) != len(base):
            fail(f"GCP {tag}: {len(d)} SA rows != G01's {len(base)}")
        extra[tag] = d
        print(f"GCP {tag} SA: {len(d)} SA1s")

    out = {}
    for code, r in base.items():
        f09 = extra["G09F"].get(code)
        g09 = extra["G09G"].get(code)
        h09 = extra["G09H"].get(code)
        e49 = extra["G49B"].get(code)
        o60 = extra["G60B"].get(code)
        if f09 is None or g09 is None or h09 is None or e49 is None \
                or o60 is None:
            fail(f"GCP SA1 set mismatch at {code}")
        # the ten-country cob tuple, in COB_KEYS order, indexed on the
        # GCP_G09{F,G,H}_COLS orders above
        cob = (f09[1], g09[0], f09[2], g09[1], h09[2], h09[3], h09[4],
               g09[2], h09[6], h09[5])
        out[code] = r + (f09[0], h09[0], h09[1],
                         e49[0] + e49[1] + e49[2], e49[3],
                         o60[2] + o60[6] + o60[7], sum(o60)) + (cob,)
    print(f"GCP demo SA: {len(out)} rows, persons {persons}")
    return out, persons



# ------------------------------------------------------------------ assemble
def main():
    gcp, sa_persons = load_gcp_sa()
    nlt = gcp_newlanes.load(GCP_ZIP, prefix="4")
    arc = gcp_newlanes.load_arc31(GCP_ZIP, prefix="4", era="2021")
    lab = gcp_newlanes.load_lab(GCP_ZIP, prefix="4", era="2021")
    yth = gcp_newlanes.load_lab_youth(GCP_ZIP, prefix="4", era="2021")
    ind = gcp_newlanes.load_ind(GCP_ZIP, prefix="4", era="2021")
    # the Occupation classes (2026-11-19; None off the 2021 census)
    occ = gcp_newlanes.load_occ(GCP_ZIP, prefix="4", era="2021")
    mar = gcp_newlanes.load_mar(GCP_ZIP, prefix="4", era="2021")
    inc, _inc_cutrec = gcp_newlanes.state_income(GCP_ZIP, "2021", "4")
    HL = gcp_newlanes.hl_alloc_of(2021, "m")
    sa1 = read_sa1_polygons()
    cache = gcp_newlanes.cached_boundary("sa26", DIST_GEOJSON)
    if cache:
        districts, order = cache["districts"], cache["names"]
    else:
        districts, order = load_districts()

    # every GCP SA row must have a polygon (minus the null sentinels) and
    # every polygon a GCP row
    missing = set(gcp) - SA_SENTINELS - set(sa1)
    extra = set(sa1) - set(gcp)
    if missing:
        fail(f"GCP SA1s without a polygon: {sorted(missing)[:5]} ({len(missing)})")
    if extra:
        fail(f"SA1 polygons without a GCP row: {sorted(extra)[:5]} ({len(extra)})")

    assign = gcp_newlanes.check_cached_assignment(
        load_assign_map(), sa1, SA_SENTINELS, cache) if cache \
        else assign_sa1(sa1, districts)

    # hand the join to the map's cache: the SEIFA pipeline computes its own
    # per-SA1 pools against the SAME assignment, never a re-derived one
    write_assign_map(assign)

    # sentinel persons are the only SA census persons not joined
    sentinel_persons = sum(gcp[c][0] for c in SA_SENTINELS)
    if sentinel_persons != SA_SENTINEL_PERSONS:
        fail(f"unjoined sentinel SA1 persons {sentinel_persons} != pin {SA_SENTINEL_PERSONS}")

    # pool
    acc = {}
    for code, dist in assign.items():
        a = acc.setdefault(dist, {"p": 0, "eng": 0, "oth": 0, "aust": 0,
                                  "tot": 0, "cobns": 0, "uni": 0, "eduns": 0,
                                  "pop15": 0, "blue": 0, "occd": 0,
                                  "cobN": [0] * len(COB_KEYS),
                                  "bands": [0] * len(DEMO_BANDS), "n": 0,
                                  "ylN": 0, "ylD": 0, "y12n": 0, "y10n": 0, "atN": 0, "atD": 0,
                                  "relN": [0] * len(gcp_newlanes.REL_KEYS),
                                  "relNS": 0, "relTot": 0,
                                  "tenN": [0] * 6, "famN": 0, "famD": 0,
                                  "citz": 0, "ptn": 0, "ptt": 0, "ptns": 0,
                                  "ceb3": 0, "cebns": 0, "cebt": 0,
                                  "ancN": [0] * len(gcp_newlanes.ANC_KEYS),
                                  "ancP": 0, "ancNS": 0,
                                  "incAud": 0.0, "incLo": 0.0, "incHi": 0.0, "incHiQ": 0.0, "incBandH": [0] * len(gcp_newlanes.INC_BANDS),
                                  "ueN": 0.0, "lfD": 0.0, "yuN": 0.0, "yuD": 0.0,
                                  "indN": [0.0] * len(gcp_newlanes.IND_KEYS),
                                  "occN": [0.0] * len(gcp_newlanes.OCC_KEYS), "occD": 0.0,
                                  "marN": [0] * len(gcp_newlanes.MAR_KEYS),
                                  "hlE": 0.0})
        r = gcp[code]
        a["p"] += r[0]
        a["eng"] += r[1]
        a["oth"] += r[2]
        for i in range(len(DEMO_BANDS)):
            a["bands"][i] += r[3][i]
        a["aust"] += r[4]
        a["tot"] += r[5]
        a["cobns"] += r[6]
        a["uni"] += r[7]
        a["eduns"] += r[8]
        a["blue"] += r[9]
        a["occd"] += r[10]
        for i in range(len(COB_KEYS)):
            a["cobN"][i] += r[11][i]
        a["pop15"] += r[0] - r[3][0] - r[3][1]
        a["n"] += 1
        sch6, indt, (relvec, relns, reltot), ten6, fam = nlt[code]
        a["ylN"] += sum(sch6[1:])
        a["y12n"] += sch6[0]
        a["y10n"] += sum(sch6[2:])
        a["ylD"] += sum(sch6)
        a["atN"] += indt[0]
        a["atD"] += indt[1]
        for i in range(len(gcp_newlanes.REL_KEYS)):
            a["relN"][i] += relvec[i]
        a["relNS"] += relns
        a["relTot"] += reltot
        for i in range(6):
            a["tenN"][i] += ten6[i]
        a["famN"] += fam[0]
        a["famD"] += fam[1]
        citz, (ptn, ptt, ptns), (ceb3, cebns, cebt), \
            (ancv, ancp, ancns) = arc[code]
        a["citz"] += citz
        a["ptn"] += ptn
        a["ptt"] += ptt
        a["ptns"] += ptns
        a["ceb3"] += ceb3
        a["cebns"] += cebns
        a["cebt"] += cebt
        for i in range(len(gcp_newlanes.ANC_KEYS)):
            a["ancN"][i] += ancv[i]
        a["ancP"] += ancp
        aud, lom, him, _med, bands_ad, hh, hiqm = inc[code]
        a["incAud"] += aud
        a["incLo"] += lom
        a["incHi"] += him
        a["incHiQ"] += hiqm
        for ii in range(len(gcp_newlanes.INC_BANDS)):
            a["incBandH"][ii] += hh[ii]
        a["ancNS"] += ancns
        labU, labLF = lab[code]
        a["ueN"] += labU
        a["lfD"] += labLF
        yu = yth[code]
        a["yuN"] += yu[0] + yu[1]
        a["yuD"] += yu[2] + yu[3]
        iv, _ivns, _ivt = ind[code]
        for i in range(len(gcp_newlanes.IND_KEYS)):
            a["indN"][i] += iv[i]
        ov = occ.get(code) if occ else None
        if ov is not None:
            for i in range(len(gcp_newlanes.OCC_KEYS)):
                a["occN"][i] += ov[0][i]
            a["occD"] += ov[1]
        for i in range(len(gcp_newlanes.MAR_KEYS)):
            a["marN"][i] += mar[code][i]
        a["hlE"] += HL.get(code, {}).get("e", 0.0)
    for dist, _bb, _polys in districts:
        if dist not in acc:
            fail(f"district {dist} has no SA1 assigned")

    def shares(a):
        bsum = sum(a["bands"])
        fb_den = a["tot"] - a["cobns"]
        uni_den = a["pop15"] - a["eduns"]
        for nm, v in (("bands", bsum), ("fb_den", fb_den),
                      ("uni_den", uni_den), ("occd", a["occd"]),
                      ("eng+oth", a["eng"] + a["oth"])):
            if v <= 0:
                return None, nm
        indden = sum(a["indN"])
        tn = a["tenN"]
        tend = tn[0] + tn[1] + tn[2] + tn[4]
        mard = sum(a["marN"])
        s = {
            "lang": round(a["oth"] / (a["eng"] + a["oth"]), 4),
            "a65": round((a["bands"][8] + a["bands"][9] + a["bands"][10]) / bsum, 4),
            "a2034": round((a["bands"][3] + a["bands"][4]) / bsum, 4),
            "fborn": round((fb_den - a["aust"]) / fb_den, 4),
            "uni": round(a["uni"] / uni_den, 4),
            "blue": round(a["blue"] / a["occd"], 4),
            "cob": {k: round(a["cobN"][i] / fb_den, 4)
                    for i, k in enumerate(COB_KEYS)},
            "u15": round((a["bands"][0] + a["bands"][1]) / bsum, 4),
            "y12less": round(a["ylN"] / a["ylD"], 4) if a["ylD"] else None,
            "y12": round(a["y12n"] / a["ylD"], 4) if a["ylD"] else None,
            "y10less": round(a["y10n"] / a["ylD"], 4) if a["ylD"] else None,
            "atsci": round(a["atN"] / a["atD"], 4) if a["atD"] else None,
            "onepar": round(a["famN"] / a["famD"], 4) if a["famD"] else None,
            "rel": {k: (round(a["relN"][i] / (a["relTot"] - a["relNS"]), 4)
                        if a["relTot"] - a["relNS"] > 0 else None)
                    for i, k in enumerate(gcp_newlanes.REL_KEYS)},
            "ten": {k: (round({"mort": tn[1], "rent": tn[2],
                               "own": tn[0], "rentPub": tn[3]}[k] / tend, 4)
                        if tend > 0 else None)
                    for k in ["mort", "rent", "own", "rentPub"]},
            "pt": (round(a["ptn"] / (a["ptt"] - a["ptns"]), 4)
                   if a["ptt"] - a["ptns"] > 0 else None),
            "noncit": round((a["p"] - a["citz"]) / a["p"], 4) if a["p"] else None,
            "bigfam": (round(a["ceb3"] / (a["cebt"] - a["cebns"]), 4)
                       if a["cebt"] - a["cebns"] > 0 else None),
            "hl": round(a["hlE"] / a["p"], 4) if a["p"] else None,
            "unemp": round(a["ueN"] / a["lfD"], 4) if a["lfD"] else None,
            "uny": round(a["yuN"] / a["yuD"], 4) if a["yuD"] else None,
            # the industry picker (2026-11-11): ANZSIC-2006 division
            # shares over the divisions' own summed counts
            "ind": ({k: round(a["indN"][i] / indden, 4)
                     for i, k in enumerate(gcp_newlanes.IND_KEYS)}
                    if indden else None),
            # the Occupation classes (2026-11-19): each class over the stated-
            # occupation workers; never a partition (19 sub-majors unclassed)
            **({"occ": ({k: round(a["occN"][i] / a["occD"], 4)
                         for i, k in enumerate(gcp_newlanes.OCC_KEYS)}
                        if a["occD"] else None)} if occ else {}),
            "anc": {k: (round(a["ancN"][i] / (a["ancP"] - a["ancNS"]), 4)
                        if a["ancP"] - a["ancNS"] > 0 else None)
                    for i, k in enumerate(gcp_newlanes.ANC_KEYS)},
            "mar": {k: (round(a["marN"][i] / mard, 4)
                        if mard > 0 else None)
                    for i, k in enumerate(gcp_newlanes.MAR_KEYS)},
        }
        if a.get("incAud", 0) > 0:
            s["loinc"] = round(a["incLo"] / a["incAud"], 4)
            s["hiinc"] = round(a["incHi"] / a["incAud"], 4)
            s["hiqinc"] = round(a["incHiQ"] / a["incAud"], 4)
            med = gcp_newlanes.band_median(a["incBandH"],
                                           gcp_newlanes.INC_BANDS)
            s["medIncWeekly"] = int(round(med)) if med is not None else None
        return s, None

    demo = {}
    for dist, _bb, _polys in districts:
        a = acc[dist]
        s, why = shares(a)
        if s is None:
            fail(f"{dist}: zero denominator on {why}")
        demo[dist] = {**s, "p": a["p"], "n": a["n"]}

    state = {"p": sum(a["p"] for a in acc.values()), "n": sum(a["n"] for a in acc.values())}
    st_acc = {"p": 0, "eng": 0, "oth": 0, "aust": 0, "tot": 0, "cobns": 0,
              "uni": 0, "eduns": 0, "pop15": 0, "blue": 0, "occd": 0,
              "cobN": [0] * len(COB_KEYS),
              "bands": [0] * len(DEMO_BANDS), "n": 0,
              "ylN": 0, "ylD": 0, "y12n": 0, "y10n": 0, "atN": 0, "atD": 0,
              "relN": [0] * len(gcp_newlanes.REL_KEYS),
              "relNS": 0, "relTot": 0, "tenN": [0] * 6,
              "famN": 0, "famD": 0,
              "citz": 0, "ptn": 0, "ptt": 0, "ptns": 0,
              "ceb3": 0, "cebns": 0, "cebt": 0,
              "ancN": [0] * len(gcp_newlanes.ANC_KEYS),
              "ancP": 0, "ancNS": 0,
              "incAud": 0.0, "incLo": 0.0, "incHi": 0.0, "incHiQ": 0.0,
              "incBandH": [0] * len(gcp_newlanes.INC_BANDS),
              "ueN": 0.0, "lfD": 0.0, "yuN": 0.0, "yuD": 0.0,
              "indN": [0.0] * len(gcp_newlanes.IND_KEYS),
              "occN": [0.0] * len(gcp_newlanes.OCC_KEYS), "occD": 0.0,
              "marN": [0] * len(gcp_newlanes.MAR_KEYS),
              "hlE": 0.0}
    for a in acc.values():
        for k2, v2 in a.items():
            if k2 == "bands":
                for i in range(len(DEMO_BANDS)):
                    st_acc["bands"][i] += v2[i]
            elif k2 in ("cobN", "relN", "tenN", "ancN", "incBandH",
                        "indN", "occN", "marN"):
                for i in range(len(v2)):
                    st_acc[k2][i] += v2[i]
            else:
                st_acc[k2] += v2
    st_shares, why = shares(st_acc)
    if st_shares is None:
        fail(f"state: zero denominator on {why}")
    if state["p"] + sentinel_persons != sa_persons:
        fail(f"partition drift: districts {state['p']} + sentinels {sentinel_persons} != GCP SA {sa_persons}")
    print("state:", {**st_shares, "persons": state["p"], "sa1": state["n"]})

    out = {
        "year": "sa26",
        "jurisdiction": "SA",
        "date": "2026-03-21",
        "demoBasis": "sa1",
        "cobKeys": COB_KEYS,
        "relKeys": list(gcp_newlanes.REL_KEYS),
        "tenKeys": ["mort", "rent", "own", "rentPub"],
        "ancKeys": list(gcp_newlanes.ANC_KEYS),
        # the Industry picker's nineteen ANZSIC-2006 divisions
        "indKeys": list(gcp_newlanes.IND_KEYS),
        **({"occKeys": list(gcp_newlanes.OCC_KEYS)} if occ else {}),
        "marKeys": list(gcp_newlanes.MAR_KEYS),
        "demo": {n: demo[n] for n in order},
        "state": {**st_shares, "persons": state["p"], "sa1": state["n"],
                  "sentinelSa1": len(SA_SENTINELS), "sentinelPersons": sentinel_persons},
        "src": {
            "districtGeojson": gcp_newlanes.boundary_provenance("sa26", DIST_GEOJSON, hash16),
            "gcp": {"path": os.path.relpath(GCP_ZIP, REPO), "sha16": hash16(GCP_ZIP),
                    "members": ["G01", "G07", "G09F", "G09G", "G09H", "G14",
                                "G32", "G37", "G46B", "G49B", "G60B"]},
            "sa1Shp": {"path": os.path.relpath(SA1_ZIP, REPO), "sha16": hash16(SA1_ZIP)},
            "gcpRows": GCP_ROWS,
        },
        "about": ("2021 Census GCP G01/G07/G09F/G09G/G09H/G14/G32/G37/G46B/G49B/G60B SA1 tables, pooled to South "
                  "Australia's 47 state electoral districts for the 21 March 2026 election. "
                  "Each SA1 counts whole to the district its polygon centroid lies in "
                  "(boundary SA1s are not split; the state total is never moved). Bases match "
                  "the federal stores (ex-not-stated): language other than English over "
                  "English-only+other stated; age shares renormalised over G01's 11 bands "
                  "(which exclude age-not-stated); overseas-born over country-stated, and "
                  "the ten curated birthplace-country shares (cob, order in cobKeys) riding "
                  "the same country-stated basis; "
                  "university (bachelor and above) over the G01 aged-15+ population less "
                  "level-of-education-not-stated; blue-collar (trades, machinery operators "
                  "and drivers, labourers) over the eight stated ANZSCO groups; the new "
                  "lane set mirrors the federal stores (year-12-or-less over G01's six "
                  "printed stated schooling levels; G07 Tot-row "
                  "Indigenous/Indigenous-plus-non-Indigenous; G14's Religion menu ten "
                  "shares (rel, key order in relKeys) over the "
                  "ex-affiliation-not-stated persons basis; G37's Housing-tenure menu four "
                  "shares (ten, key order in tenKeys) over the "
                  "ex-tenure-not-stated occupied-private-dwellings basis; G32's "
                  "one-parent share of families; the under-15 share of the stated ages), "
                  "and G54's industry-of-employment nineteen ANZSIC-2006 divisions (ind, "
                  "key order in indKeys) each shared over the divisions' own summed "
                  "counts. "
                  "p is census "
                  "persons; n the SA1 count. The four SA sentinel SA1s (migratory/offshore) "
                  "carry no polygon and sit outside the join, holding "
                  f"{sentinel_persons} persons statewide."),
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w") as f:
        json.dump(out, f, separators=(",", ":"), ensure_ascii=False)
    print(f"-> {OUT} ({os.path.getsize(OUT)} bytes)")


main()
