#!/usr/bin/env python3
"""data/booth-demo-{1993,1996,1998}{,-c1}.json — the census-people
stores for the statistics-era federal frames at the start of the
people-interp family.

Sibling of derive-booth-demo-2001.py (the 2004 lane). The '90s
statistics-era frames have no AEC coordinate roll, so the venue side of
each store rides the identity-checked location store the map history
arc built (data/booth-locations-history.json, the map's own published
venue approximation: 6,540 of 8,431 records located for 1993). Each
store's venue rows carry that store's exact booth ids (the res frame's
own composite `id` scheme — division-id × 10,000 + place ordinal), so
the res-frame builder joins demo rows by boothId exactly like the
voter-era frames join them.

Every store is ONE CENSUS EDITION (the census the lane's vote-count
era sits in, never an intercensal blend — derive-booth-demo-interp.py
does the blending and lands the demoI blocks in the measured store):

  e1993 (13 Mar 1993): c0 = 1991 census → booth-demo-1993.json
                       c1 = 1996 census → booth-demo-1993-c1.json
  e1996  (2 Mar 1996): c0 = 1991 census → booth-demo-1996.json
                       c1 = 1996 census → booth-demo-1996-c1.json
  e1998  (3 Oct 1998): c0 = 1996 census → booth-demo-1998.json
                       c1 = 2001 census → booth-demo-1998-c1.json
                       income c0 = 1991 census →
                           booth-demo-1998-inc91.json (the 1996
                           edition prints no income table anywhere;
                           the frame's income lanes interpolate
                           1991↔2001 — derive-booth-demo-interp.py's
                           incomeBlock picks this store up)

A booth's demo block is the census's collection-district counts of the
CD the venue sits in (PIP of the venue's lat/lon on the census-era
district polygons of asgc{1991,1996}.gpkg and asgc2001.gpkg), the same
venue-neighbourhood doctrine the GCP-era lanes read. A division's row
is the exact census sum over the CDs whole-allocated to the era's
division polygon (seifa-src/cd-YYYY-ced-EEEEset.json via
derive-cd-91-96-ced-alloc.py — the machinery the 2004 lane rides).

The '90s census tallies are the AURIN lane extractions
(cache/bcp-{1991,1996}-aurin-tally.json via
extract-bcp-aurin-tally.py, six GCP-era lane fields per CD);
the sibling with religion/tenure select families beyond the GCP-four
is reserved for the 2001-and-later arcs — the '90s census-era lane
runs six lanes (persons, ages, language, birthplace, education,
blue-collar occupation), matching the lanes the 2001-extracted GCP
lane always had. COB/religion/tenure/y12/indig/one-parent keys are
absent on '90s stores by design; the front end hides what's absent
front the same count's era frames.

Guards fail loud: store counts pin the census tallies' registered
universe (31,401 / 34,327 / 35,289 CDs); the division set joins
NAME-EXACT against the election's certified record (the alloc files
already gate it); the national persons sum of the division rows plus
the lane's named offshore class equals the census's resident total
exactly.

Run:  python3 .build/analysis/seat-model/derive-booth-demo-90s.py
"""

import json
import math
from collections import defaultdict
from datetime import date
from pathlib import Path
import importlib.util

ROOT = Path(__file__).resolve().parent
while not (ROOT / ".git").exists():
    ROOT = ROOT.parent

SM = ROOT / ".build/analysis/seat-model"

def _lib(name, path):
    spec = importlib.util.spec_from_file_location(name, SM / path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


hist = _lib("hist", "derive-booth-seifa-hist.py")
fail = hist.fail
hash16 = hist.hash16
ilanes = _lib("ilanes", "income_lanes.py")
d13 = _lib("d13", "derive-booth-demo-2013.py")
STATE_ORDER = d13.STATE_ORDER
BANDS = ("0_4", "5_14", "15_19", "20_24", "25_34", "35_44", "45_54",
         "55_64", "65_74", "75_84", "85ov")

VENUE_LOCATIONS = ROOT / "data/booth-locations-history.json"
RESULTS = ROOT / "data/division-results.json"

# (year, census-edition-of-store, allocation file, census tally file,
#  output path)
STORES = (
    (1993, 1991, "cd-1991-ced-1993set", "bcp-1991-aurin-tally",
     "booth-demo-1993.json"),
    (1993, 1996, "cd-1996-ced-1993set", "bcp-1996-aurin-tally",
     "booth-demo-1993-c1.json"),
    (1996, 1991, "cd-1991-ced-1996set", "bcp-1991-aurin-tally",
     "booth-demo-1996.json"),
    (1996, 1996, "cd-1996-ced-1996set", "bcp-1996-aurin-tally",
     "booth-demo-1996-c1.json"),
    (1998, 1996, "cd-1996-ced-1998set", "bcp-1996-aurin-tally",
     "booth-demo-1998.json"),
    (1998, 2001, "cd-2001-ced-1998set", "bcp-2001-cd-tally",
     "booth-demo-1998-c1.json"),
    # 1998's income c0: the 1991-edition income store on the 1998
    # frame — the 1996 edition its measured store sits on prints no
    # income table at all, so the frame's income lanes interpolate
    # 1991↔2001 (derive-booth-demo-interp.py's incomeBlock)
    (1998, 1991, "cd-1991-ced-1998set", "bcp-1991-aurin-tally",
     "booth-demo-1998-inc91.json"),
)
# the birthplace-country menu per census edition (the GCP-era doctrine
# where the map's cob lane rides the measured census side of every
# frame; the '91-era BCP prints England+Scotland inside united_kingdom
# and no India/Sri Lanka, the '96 print has them both; menu rows are
# the printed intersections; null reads on an era stay null cells)
COB91_MENU = ["uk", "chn", "nzl", "phl", "vnm", "zaf", "ita"]
COB96_MENU = ["uk", "ind", "chn", "nzl", "phl", "vnm", "zaf", "ita",
              "lka"]
COB01_MENU = COB96_MENU
COB_MENU_FOR_CENSUS = {1991: COB91_MENU, 1996: COB96_MENU,
                       2001: COB01_MENU}
REL_KEYS = ["norel", "cath", "angl", "unch", "pres", "orth", "budd",
            "isl", "hind", "jew"]
TEN_KEYS = ["mort", "rent", "own", "rentPub"]
# the industry picker's ANZSIC-1993 seventeen (mirrors
# gcp_newlanes.IND_KEYS93; the '90s/2001 prints all use the 1993
# edition divisions). The '91 AURIN workspace prints no industry
# table, so the 1991-census side's lane is whole-null like labour's
IND93_KEYS = ["ag", "mining", "manuf", "utils", "constr", "whole",
              "retail", "accom", "transport", "comms", "fin",
              "propbiz", "pubadm", "educ", "health", "arts",
              "othersvc"]
# the Marital status menu's key order (2026-11-11): the five printed
# categories of the era marital prints (1991's B06 and 1996's B04 —
# both registered marital status — and the 2001 BCP's B 04), of people
# aged 15+ with a stated status; no era print carries a not-stated
# column, so the five categories' own sum is the stated basis
MAR_KEYS = ["marr", "never", "sep", "div", "wid"]

UNIT_COUNT = {1991: 31401, 1996: 34327, 2001: 35289}
STATE_OF_ID = {1: "ACT", 2: "NSW", 3: "VIC", 4: "QLD", 5: "WA",
               6: "SA", 7: "TAS", 8: "NT"}
# '90s venue rescue cap (metres): the statistics-era location store's
# matched-venue coordinates ride the much later address-era geocodes'
# premises-points, while the era census district linework stops at survey
# drafts magnitude ±150m; measured over the missed set, point-in-poly
# resolution medians ~150m and 85% of misses land within 500m of the era
# neighbouring district's boundary. Assign the era-nearest CD within
# NEAREST_CAP_M of its boundary where no polygon contains the point —
# beyond 1,500m the venue's country itself (or the epoch of the CD
# about the assignment) can't carry the demographic meaning of the lane
# doctrine, and the booth stands unassigned exactly like the GCP-era
# short-table CDs (demo:null, no in-between figure).
NEAREST_CAP_M = 1500

# the 1991 BCP's yearly household-income bands (annual dollars per
# household), converted to weekly equivalents at WEEKS_PER_YEAR for the
# map's weekly lens (the era prints no weekly edition)
WEEKS_PER_YEAR = 52.1758
INC91_ANNUAL_EDGES = (
    (0, 3001), (3001, 5001), (5001, 8001), (8001, 12001),
    (12001, 16001), (16001, 20001), (20001, 25001), (25001, 30001),
    (30001, 35001), (35001, 40001), (40001, 50001), (50001, 60001),
    (60001, 70001), (70001, 80001), (80001, 100001), (100001, 120001),
    (120001, 150001), (150001, None),
)
INC_WEEK_EDGES = tuple((lo / WEEKS_PER_YEAR, None if hi is None else
                        hi / WEEKS_PER_YEAR) for lo, hi in INC91_ANNUAL_EDGES)

# the era's income quantiles: the low lane rides the national 25th-
# percentile cut, the HIGH lane the 75th-percentile (top-quartile)
# cut — the edition-semantic quantile doctrine income_lanes.py runs
# on the GCP-era grids; the era's own top edge ($150k+/yr) stays the
# record's hiEdgeWeekly, but that open tail is never cuttable as a
# share comparison across editions
LO_QUANTILE = 0.25
HI_QUANTILE = 0.75


def cum_share_at(cell_counts, tot, edge_weekly):
    """The share of households lying at-or-below a weekly-dollars cut,
    interpolated piecewise-uniform inside the band it falls in (the
    income_lanes engine's own band-integral convention, era-mapped onto
    the 1991 annual print's converted edges). tot folds the partial- and
    no-incomes-stated rows into the denominator, the print's own
    pr100 basis — same fold policy as the GCP fleets' not-stated rows."""
    if tot <= 0:
        return None
    acc = 0.0
    for n, (lo, hi) in zip(cell_counts, INC_WEEK_EDGES):
        lo_v = lo
        hi_v = hi if hi is not None else float('inf')
        if edge_weekly <= lo_v:
            break
        seg = n if hi is None else (
            n * min(1.0, (edge_weekly - lo_v) / (hi_v - lo_v)))
        acc += seg
        if edge_weekly < hi_v:
            break
    return acc / tot


def inc_median_weekly(cell_counts, tot):
    """The interpolated 50% point in weekly dollars of a converted
    histogram; None where the median sits on an open or zeroed band."""
    if tot <= 0:
        return None
    half = tot / 2.0
    acc = 0.0
    for n, (lo, hi) in zip(cell_counts, INC_WEEK_EDGES):
        if n <= 0:
            continue
        nxt = acc + n
        if nxt >= half:
            if hi is None:
                return round(lo, 2)
            return round(lo + (hi - lo) * (half - acc) / n, 2)
        acc = nxt
    return None


def era_cut_at(hist, tot, q):
    """The q-quantile weekly cut of the era histogram, interpolated
    piecewise-uniform inside the band it lands in (the same walk the
    loQuantile-0.25 cut has always ridden); the era print's open top
    band holds under a percent, so any q <= 0.99 lands in a closed
    band. The era convention lands on the band's lo should a cut ever
    sit on the open edge (never observed in the era's prints)."""
    target = q * tot
    acc = 0.0
    cut = None
    for n, (lo, hi) in zip(hist, INC_WEEK_EDGES):
        if n <= 0:
            continue
        nxt = acc + n
        if nxt >= target:
            cut = lo if hi is None else (
                lo + (hi - lo) * (target - acc) / n)
            break
        acc = nxt
    return cut


def era_inc_cuts(hist, tot):
    """The census-print's own national cuts record (loQuantile-0.25's
    interpolated weekly cut, hiQuantile-0.75's top-quartile cut — the
    edition-semantic high lane the other era engines carry — the open
    top band's edge, its national share), where the era carries an
    income print at all — None on a income-less edition (the 1996
    AURIN workspace lists no household income table anywhere in its
    b01..b32 layer set)."""
    if tot <= 0 or sum(hist) <= 0:
        return None
    lo_cut = era_cut_at(hist, tot, LO_QUANTILE)
    hiq_cut = era_cut_at(hist, tot, HI_QUANTILE)
    hi_edge = INC_WEEK_EDGES[-1][0]
    return {"loQuantile": LO_QUANTILE,
            "loCutWeekly": round(lo_cut, 2) if lo_cut is not None else None,
            "hiQuantile": HI_QUANTILE,
            "hiQCutWeekly": round(hiq_cut, 2) if hiq_cut is not None else None,
            "hiEdgeWeekly": round(hi_edge, 2),
            "hiNationalShare": round(hist[-1] / tot, 6),
            "dollarsYear": 1991,
            "basis": "households",
            "unitsNote": ("weekly-equivalent conversion of the 1991 "
                          "BCP's annual-dollar family-income print at "
                          "52.1758 wk/yr; the era prints no weekly "
                          "edition; shares are household shares, not "
                          "the GCP-era adult shares"),
            "adultsWeights": None,
            "medianBasis": "households (shares are households)"}


def inc_lanes_for(cell_counts, tot, cuts):
    """(loinc, hiinc, hiqinc, incMed) for one CD sum or CD row against
    the census decade's own national cuts; None all through on an
    income-less era or a household-universe-less row — never a zero."""
    if cuts is None or tot <= 0:
        return None, None, None, None
    lo = cum_share_at(cell_counts, tot, cuts["loCutWeekly"]) \
        if cuts["loCutWeekly"] is not None else None
    hi = cell_counts[-1] / tot if sum(cell_counts) > 0 else None
    hiq = (1 - cum_share_at(cell_counts, tot, cuts["hiQCutWeekly"])) \
        if cuts.get("hiQCutWeekly") is not None else None
    med = inc_median_weekly(cell_counts, tot)
    if hi is not None:
        hi = round(hi, 4)
    if lo is not None:
        lo = round(lo, 4)
    if hiq is not None:
        hiq = round(max(0.0, hiq), 4)
    med = int(round(med)) if med is not None else None
    return lo, hi, hiq, med


def load_venues(year):
    """The frame's authoritative place registry from the published
    location store: ordered dict of boothId -> place row, in raw-order
    keyed by the registry's own place-key walk."""
    loc = json.loads(VENUE_LOCATIONS.read_text())["elections"][str(year)]
    places = loc["places"]
    out = []
    for key, rec in places.items():
        bid = int(key)
        if bid < 1000000:
            fail(f"{year}: place key {key} below the composite scheme")
        div_id, ordinal = bid // 10000, bid % 10000
        st = STATE_OF_ID.get(div_id // 100)
        if st is None:
            fail(f"{year}: odd division id {div_id}")
        match = rec.get("match") or {}
        lat, lon = match.get("lat"), match.get("lon")
        out.append({"div": rec["division"], "divId": div_id,
                    "state": st, "boothId": bid,
                    "booth": rec["name"], "type": "Polling place",
                    "_lat": lat, "_lon": lon,
                    "_status": rec.get("status")})
    return out


def shares(r):
    """One demo block out of a per-CD tally record — the 2004-era
    share recipe on the six '90s lanes. A row whose own census-
    published bases are self-inconsistent at the share level (a
    venue-adjacent zero-resident registry pseudo, or the tiny census-
    era ghost classes whose BCP quals lane outrows its persons-table
    lane — never an invented share) says nothing, not a polite clamp
    — an out-of-range figure is the census-era-of-era telling you the
    lane is meaningless here, exactly like the 2001-era balance
    classes."""
    per = r["pers"]
    if per == 0:
        return None
    eo = r["eng"] + r["oth"]
    fb = r["totc"] - r["cobns"]
    p15 = per - r["bands"][0] - r["bands"][1]
    uden = p15 - r["eduns"]
    bsum = sum(r["bands"])
    if bsum <= 0:
        return None
    vals = {
        "persons": per,
        "cov": 1.0,
        "langOther": round(r["oth"] / eo, 4) if eo > 0 else None,
        "fborn": round((fb - r["aus"]) / fb, 4) if fb > 0 else None,
        "uni": round(r["uni"] / uden, 4) if uden > 0 else None,
        "blue": round(r["bluen"] / r["occd"], 4)
        if r["occd"] > 0 else None,
        "age": {b: round(r["bands"][i] / bsum, 4)
                for i, b in enumerate(BANDS)},
        "u15": round((r["bands"][0] + r["bands"][1]) / bsum, 4),
    }
    # the pt (journey-to-work) and citizenship cohorts ride both '90s
    # prints; pt's era contracts differ (1991 single-method only, 1996
    # with multi-method legs) — recorded per-era in the store note
    pt_den = (r.get("ptot") or 0) - (r.get("ptns") or 0)
    if r.get("ptn") is not None and pt_den > 0:
        vals["pt"] = round(r["ptn"] / pt_den, 4)
    else:
        vals["pt"] = None
    if r.get("citz") is not None:
        vals["noncit"] = round((per - r["citz"]) / per, 4)
    else:
        vals["noncit"] = None
    # the labour-force lane (2026-11-10): the '96 AURIN print's b18b
    # reads; None where the archived workspace prints no labour table
    # (the '91 editions) — same null contract as the era holes
    if r.get("labU") is not None and (r.get("labLF") or 0) > 0:
        vals["unemp"] = round(r["labU"] / r["labLF"], 4)
    else:
        vals["unemp"] = None
    lab_y = r.get("labY")
    if lab_y is not None and sum(lab_y[2:]) > 0:
        vals["uny"] = round(sum(lab_y[:2]) / sum(lab_y[2:]), 4)
    else:
        vals["uny"] = None
    for k in ("langOther", "fborn", "uni", "blue", "u15", "pt", "noncit",
              "unemp", "uny"):
        x = vals[k]
        if x is not None and not (0 <= x <= 1):
            return None
    return vals


def lane_shares(c):
    """The share block of the follow-on cohorts (booth or division-sum
    equally): null where the census's print doesn't read (hind at the
    '91 print, rentPub at '96's dwelling-table lineage), and never a
    polite clamp on an out-of-range figure — the lane recipe's same
    policy as the 2001-era balance classes."""
    if c is None or c.get("cob") is None:
        return {"cob": None, "rel": None, "ten": None, "atsci": None,
                "onepar": None, "ind": None, "mar": None}

    def _bounded(v):
        return None if v is None or not (0 <= v <= 1) else round(v, 4)

    def _share_of(num, den):
        if num is None:
            return None
        if not den:
            return None
        return _bounded(num / den)
    cobden = c["cobDen"]
    relden = c["relDen"]
    tenden = c["tenDen"]
    atscid = c["atsciD"]
    onepard = c["oneparD"]
    indden = c.get("indDen")
    return {
        "cob": {k: _share_of(v, cobden)
                for k, v in (c["cob"] or {}).items()},
        "cobDen": cobden,
        "rel": {k: _share_of(v, relden)
                for k, v in (c["rel"] or {}).items()},
        "relDen": relden,
        "ten": {k: _share_of(v, tenden)
                for k, v in (c["ten"] or {}).items()},
        "tenDen": tenden,
        "atsci": _share_of(c["atsciN"], atscid),
        "atsciD": atscid,
        "onepar": _share_of(c["oneparN"], onepard),
        "oneparD": onepard,
        # the industry picker (2026-11-11): each ANZSIC-1993 division's
        # share of the divisions' own sum, whole-null where the census
        # print carries no industry table ('91 AURIN) or the record
        # never entered the lane pool
        "ind": (None if not indden else
                {k: _share_of(v, indden)
                 for k, v in (c["ind"] or {}).items()}),
        "indDen": indden,
        "mar": ({k: _share_of(c["mar"][i], c["marDen"])
                 for i, k in enumerate(MAR_KEYS)}
                if c.get("mar") is not None else None),
        "marDen": c.get("marDen"),
    }


def _era_holes(row, census):
    """The era print's holes read null at every level, never the
    sums-collapse zero: the 1991 BCP prints no Hindu row, the 1996
    dwelling table no rental landlord arm. Same-marks as the
    GCP-era cohort stores' null contracts."""
    if census == 1991:
        if isinstance(row.get("rel"), dict):
            row["rel"]["hind"] = None
    if census == 1996:
        if isinstance(row.get("ten"), dict):
            row["ten"]["rentPub"] = None


def lane_cohorts(r, census):
    """One follow-on cohort block out of a per-CD tally record, the
    map-people-fill arc's cob/rel/ten/atsci/onepar lanes on the
    census-edition's own print contract. Returned dicts numerate the
    menu option keys with the cohort denominator inside the record —
    share readers never sense which print family wrote the numbers.
    A lane its census print doesn't carry is None all through (never
    an invented slot); the 1991 BCP prints no Hindu, no Sri Lanka and
    no India birthplace row, the 1996 BCP no rental-authority arm of
    its dwelling table, and the year-of-schooling lane has no era
    edition before the 2006 census by print history."""
    if census in (1991, 1996):
        cobv = r.get("cob")
        cob_den = None
        if cobv is not None:
            cob_den = r["totc"] - r["cobns"] - (r.get("cobOV") or 0)
        out = {"cob": {k: _num_or_none(cobv.get(k) if cobv else None)
                       for k in COB_MENU_FOR_CENSUS[census]},
                "cobDen": cob_den if cobv is not None else None,
                "rel": r.get("rel"),
                "relDen": ((r.get("relTot") or 0) - (r.get("relNS") or 0)
                           - (r.get("relOV") or 0)),
                "ten": r.get("ten"),
                "tenDen": ((r.get("tenTot") or 0) - (r.get("tenNS") or 0)),
                "atsciN": r.get("atsciN"),
                "atsciD": r["atsciD"] if census == 1991 else r["pers"],
                "oneparN": r.get("oneparN"),
                "oneparD": r.get("oneparD"),
                "mar": r.get("mar"),
                "marDen": (sum(r["mar"]) if r.get("mar") is not None
                           else None),
                }
        if census == 1996:
            out["cobDen"] = r["totc"] - r["cobns"] \
                - (r.get("cobOV") or 0)
            # cd_b19a's ANZSIC-1993 industry vector (the 1991 workspace
            # prints no industry table: the lane is whole-null there)
            indv = r.get("inds96")
            if indv is not None:
                out["ind"] = {k: indv[i] for i, k in enumerate(
                    IND93_KEYS)}
                out["indDen"] = sum(indv)
            else:
                out["ind"] = None
                out["indDen"] = None
        else:
            out["ind"] = None
            out["indDen"] = None
        return out
    if census == 2001:
        # the c1-of-1998 reader's own tallies ride extract-bcp-2001-
        # tally.py's vector rows (its per-CD contracted orders)
        t01 = r.get("ten01") or []
        ten = None
        ten_den = None
        cobv = {}
        for i, k in enumerate(COB01_MENU):
            cv = (r.get("cobn") or [None] * len(COB01_MENU))[i]
            cobv[k] = cv
        cob_den = r["totc"] - r["cobns"] \
            if r.get("cobns") is not None else None
        relv = {}
        for i, k in enumerate(REL_KEYS):
            rv = (r.get("rel01") or [None] * 10)[i]
            relv[k] = rv
        if len(t01) == 6:
            ten = {"mort": t01[1], "rent": t01[2], "own": t01[0],
                   "rentPub": t01[3]}
            ten_den = t01[0] + t01[1] + t01[2] + t01[4]
        fam = r.get("fam01") or []
        indv01 = r.get("inds01")
        ind01 = indd01 = None
        if indv01 is not None:
            ind01 = {k: indv01[i] for i, k in enumerate(IND93_KEYS)}
            indd01 = sum(indv01)
        return {"cob": cobv, "cobDen": cob_den,
                "rel": relv,
                "relDen": ((r.get("rel01tot") or 0)
                           - (r.get("rel01ns") or 0)),
                "ten": ten, "tenDen": ten_den,
                "atsciN": r.get("ind01"),
                "atsciD": (r.get("b1Persons") or 0) - (r.get("b1ov") or 0),
                "oneparN": fam[2] if len(fam) > 4 else None,
                "oneparD": fam[4] if len(fam) > 4 else None,
                "ind": ind01, "indDen": indd01,
                "mar": r.get("mar01"),
                "marDen": (sum(r["mar01"]) if r.get("mar01") is not None
                           else None)}
    fail(f"lane_cohorts has no lane read on census {census}")


def _num_or_none(v):
    return v if v is not None else None


def ct_index(era_polys):
    """CD polys boxed on a 1-degree lat/lon grid for venue PIP."""
    buckets = defaultdict(list)
    for code, box, rings in era_polys:
        flat = []
        for r in rings:
            flat.append(r)
        for key in _tiles(box):
            buckets[key].append((code, box, flat))
    return buckets


def _tiles(box):
    x0, y0 = int(math.floor(box[0])), int(math.floor(box[1]))
    x1, y1 = int(math.floor(box[2])), int(math.floor(box[3]))
    for tx in range(x0, x1 + 1):
        for ty in range(y0, y1 + 1):
            yield (tx, ty)


def _pip(lat, lon, buckets):
    """Point-in-poly over the bucketed CD polys; returns CD code or
    None."""
    key = (int(math.floor(lon)), int(math.floor(lat)))
    for code, box, rings in buckets.get(key, ()):
        if not (box[0] <= lon <= box[2] and box[1] <= lat <= box[3]):
            continue
        if _inside(lon, lat, rings):
            return code
    return None


def _nearest_within(lat, lon, polys, cap_m):
    """Nearest-ring-vertex era-census CD within cap_m metres (the '90s
    era-linework rescue — see NEAREST_CAP_M), else None. Returns
    (code, dist_m)."""
    best = (None, 1e18)
    coslat = math.cos(math.radians(lat))
    for code, box, rings in polys:
        if box[0] - 0.05 > lon or box[2] + 0.05 < lon \
                or box[1] - 0.05 > lat or box[3] + 0.05 < lat:
            continue
        for ring in rings:
            for i in range(0, len(ring), 2):
                dx = (ring[i] - lon) * coslat * 111320
                dy = (ring[i + 1] - lat) * 110540
                dd = dx * dx + dy * dy
                if dd < best[1]:
                    best = (code, dd)
    if best[0] is None or math.sqrt(best[1]) > cap_m:
        return None, None
    return best[0], math.sqrt(best[1])


def _inside(x, y, rings):
    hit = False
    for ring in rings:
        j = len(ring) - 2
        for i in range(0, len(ring), 2):
            yi, yj = ring[i + 1], ring[j + 1]
            if (yi > y) != (yj > y):
                xi, xj = ring[i], ring[j]
                if x < xi + (y - yi) / (yj - yi) * (xj - xi):
                    hit = not hit
    return hit


def era_polygons(census):
    """[(code, box, rings)] for the census's era CD layer."""
    if census in (1991, 1996):
        return _geo_cd_aurin(census)
    if census == 2001:
        polys, _nulls = hist._geo_cd2001(hist.DL / "asgc2001.gpkg")
        return polys
    fail(f"no polygon source for census {census}")


def _geo_cd_aurin(year):
    """CD polygons out of the snake-case asgc gpkg, in the same
    loader shape as hist._geo_cd2001: [(code, box, rings)]."""
    import sqlite3
    from array import array
    import struct
    gpkg = hist.DL / f"asgc/asgc{year}.gpkg"
    if not gpkg.exists():
        fail(f"missing {gpkg}")

    def wkb(b):
        if b[:2] != b"GP":
            fail("gpkg: bad blob magic")
        env = (b[3] >> 1) & 7
        off = 8 + {0: 0, 1: 32, 2: 48, 3: 48, 4: 64}[env]
        if b[off] != 1:
            fail("gpkg: big-endian WKB")
        t = struct.unpack_from("<I", b, off + 1)[0]
        off += 5

        def polygon(o):
            if b[o] != 1 or struct.unpack_from("<I", b, o + 1)[0] != 3:
                fail("gpkg: polygon part broken")
            (nr,) = struct.unpack_from("<I", b, o + 5)
            o += 9
            rings = []
            for _ in range(nr):
                (n,) = struct.unpack_from("<I", b, o)
                o += 4
                pts = array("d", struct.unpack_from(f"<{n * 2}d", b, o))
                o += 16 * n
                rings.append(pts)
            return rings, o

        if t == 3:
            rings, _ = polygon(off)
            return [rings]
        if t == 6:
            (npol,) = struct.unpack_from("<I", b, off)
            off += 4
            polys = []
            for _ in range(npol):
                rings, off = polygon(off)
                polys.append(rings)
            return polys
        fail(f"gpkg: WKB type {t}")

    conn = sqlite3.connect(str(gpkg))
    tab = f"census_collection_district_{year}"
    polys, nulls = [], 0
    for code, blob in conn.execute(
            f"SELECT CD_CODE_{year}, shape FROM {tab}"):
        if blob is None:
            nulls += 1
            continue
        rings_by_poly = wkb(blob)
        box = [1e9, 1e9, -1e9, -1e9]
        flat = []
        for rings in rings_by_poly:
            for r in rings:
                flat.append(r)
                for i in range(0, len(r), 2):
                    x, y = r[i], r[i + 1]
                    if x < box[0]: box[0] = x
                    if y < box[1]: box[1] = y
                    if x > box[2]: box[2] = x
                    if y > box[3]: box[3] = y
        polys.append((code, box, flat))
    conn.close()
    exp = {1991: 31315, 1996: 34405}[year]
    if len(polys) != exp:
        fail(f"cd{year}: polygons {len(polys)} != {exp} "
             f"(null {nulls})")
    print(f"cd{year}: {len(polys)} polygons, "
          f"{nulls} null-spatial")
    return polys


def build_store(year, census, alloc_name, tally_name, out_name):
    alloc_p = SM / f"seifa-src/{alloc_name}.json"
    tally_p = SM / f"cache/{tally_name}.json"
    alloc_d = json.loads(alloc_p.read_text())
    alloc, unit = alloc_d["alloc"], alloc_d["unit"]
    people = json.loads(tally_p.read_text())["tally"]
    if len(people) != UNIT_COUNT[census]:
        fail(f"{census} tally universe {len(people)} != "
             f"{UNIT_COUNT[census]}")
    if census == 2001:
        # the 2001 BCP tally's own vector-list contract (extract-bcp-
        # 2001-tally.py): tw01 is [short-list-pt-journeys, jtw-universe,
        # not-stated] per CD, cit01 the australian-citizens count, and
        # (2026-11-10) lab01 the labour lane's [unemployed, stated
        # labour force] — bridge them onto the 1991/1996 cohort names
        # so shares() never senses which print family wrote the numbers
        for r in people.values():
            tw = r.get("tw01")
            if tw is not None and len(tw) == 3:
                r["ptn"], r["ptot"], r["ptns"] = tw[0], tw[1], tw[2]
            if r.get("cit01") is not None:
                r["citz"] = r["cit01"]
            lb = r.get("lab01")
            if lb is not None and len(lb) == 2:
                r["labU"], r["labLF"] = lb[0], lb[1]
            ly = r.get("labY01")
            if ly is not None and len(ly) == 4:
                r["labY"] = ly
            elif not r.get("shortCd"):
                fail("2001 tally lacks labY01; rerun "
                     "extract-bcp-2001-tally.py before this store")
            # mar01 the marital lane's five counts — same bridging
            # onto the era name (extract-bcp-2001-tally.py's B 04)
            mar01 = r.get("mar01")
            if mar01 is not None and len(mar01) == 5:
                r["mar"] = mar01
    venues = load_venues(year)
    polys = era_polygons(census)
    buckets = ct_index(polys)

    # the income print's census-decade cuts: the whole-nation household
    # histogram where the era prints income (1991's annual-dollar
    # family print; the 2001 BCP's B 30/B 31 tables through the shared
    # engine — the 1996 CSV workspace carries no income table, so its
    # era's income lane reads None from here on)
    nat_inc_hist = [0] * len(INC_WEEK_EDGES)
    nat_inc_tot = 0
    for r in people.values():
        n = r.get("inc")
        if n is not None:
            for i in range(len(INC_WEEK_EDGES)):
                nat_inc_hist[i] += n[i]
        nat_inc_tot += r.get("incTot") or 0
    inc_map = None
    nat_inc01 = None
    if census == 1991:
        era_inc = era_inc_cuts(nat_inc_hist, nat_inc_tot)
    elif census == 2001:
        # the 2004 lane's row fold over the same tally (derive-booth-
        # demo-2001.py): the 13-row B 30/B 31 vectors fold neg/nil
        # into band 0, the engine returns adults masses per CD
        ad, nonfam = ilanes.income_factors()
        inc_rows = {}
        for code, r in people.items():
            if not r.get("fiTot01"):
                continue
            fi, hh, mixraw = r["fiTot01"], r["hiTot01"], r["fiMix01"]
            inc_rows[code] = (
                [hh[0] + hh[1]] + hh[2:],
                [fi[0] + fi[1]] + fi[2:],
                [[mixraw[0 + k] + mixraw[4 + k] for k in range(4)]] +
                [[mixraw[8 + g * 4 + k] for k in range(4)]
                 for g in range(11)])
        inc_map, inc_cut, inc_hishare, inc_hiqcut = ilanes.engine(
            inc_rows, ilanes.INC_BANDS_01, ad, nonfam, "01")
        era_inc = {
            "loQuantile": ilanes.INC_LO_Q,
            "loCutWeekly": inc_cut,
            "hiQuantile": ilanes.INC_HI_Q,
            "hiQCutWeekly": inc_hiqcut,
            "hiEdgeWeekly": ilanes.INC_BANDS_01[-1][0],
            "hiNationalShare": inc_hishare,
            "dollarsYear": 2001,
            "adultsWeights": "data/income-dist.json",
            "medianBasis": "households (shares are per-adult)",
        }
        nat_inc01 = (
            sum(v[0] for v in inc_map.values()),
            sum(v[1] for v in inc_map.values()),
            sum(v[2] for v in inc_map.values()),
            sum(v[5] for v in inc_map.values()),
            [sum(v[4][i] for v in inc_map.values())
             for i in range(len(ilanes.INC_BANDS_01))],
        )
        print(f"income: B 30/B 31 CD, {len(inc_rows)} rows, "
              f"national 25% cut ${inc_cut:.0f}/wk, 75% cut "
              f"${inc_hiqcut:.0f}/wk; top band {inc_hishare:.4f} "
              f"of adults")
    else:
        era_inc = None

    def inc_pack(code, acc):
        """(loinc, hiinc, hiqinc, incMed) for a venue row (code)
        or a division accumulator (acc): the 1991 household print
        reads the annual vector via inc_lanes_for; the 2001 store
        the shared engine's adults masses against its own cuts."""
        if census == 2001:
            if acc is not None:
                tsum, lo, hi, hiq, hhh = (acc["incT"], acc["incLo"],
                                          acc["incHi"], acc["incHiQ"],
                                          acc["incHH"])
            else:
                inc = (inc_map or {}).get(code)
                if inc is None:
                    return None, None, None, None
                tsum, lo, hi, hiq, hhh = inc[0], inc[1], inc[2], \
                    inc[5], inc[4]
            if tsum <= 0:
                return None, None, None, None
            med = ilanes.band_median(
                list(hhh) if not isinstance(hhh, list) else hhh,
                ilanes.INC_BANDS_01)
            return (round(lo / tsum, 4), round(hi / tsum, 4),
                    round(hiq / tsum, 4),
                    int(round(med)) if med is not None else None)
        if acc is None:
            r = people.get(code)
            cell = (r.get("inc") if r else None) \
                or [0] * len(INC_WEEK_EDGES)
            tot = (r.get("incTot") if r else 0) or 0
        else:
            cell, tot = acc["inc"], acc["incTot"]
        return inc_lanes_for(cell, tot, era_inc)

    # division sums over the alloc. Cohort fields ride the same names
    # as the tally records so lane_cohorts reads the aggregates with
    # no census remap (each cohort keeps its denominator parts summed
    # per lane recipe: cob ns/ov, rel tot/ns/ov, ten tot/ns, atsci and
    # onepar num/den)
    menu = COB_MENU_FOR_CENSUS[census]
    divsum = defaultdict(lambda: {
        "pers": 0, "bands": [0] * 11,
        "eng": 0, "oth": 0, "aus": 0,
        "totc": 0, "cobns": 0, "uni": 0,
        "eduns": 0, "bluen": 0, "occd": 0,
        "cob": {k: 0 for k in menu}, "cobDen": 0,
        "rel": {k: 0 for k in REL_KEYS}, "relDen": 0,
        "ten": {k: 0 for k in TEN_KEYS}, "tenDen": 0,
        "atsciN": 0, "atsciD": 0, "oneparN": 0, "oneparD": 0,
        "citz": 0, "ptn": 0, "ptot": 0, "ptns": 0,
        "labU": 0, "labLF": 0, "labY": [0] * 4,
        "ind": {k: 0 for k in IND93_KEYS}, "indDen": 0,
        "mar": [0] * len(MAR_KEYS), "marDen": 0,
        "inc": [0] * len(INC91_ANNUAL_EDGES), "incTot": 0,
        "incT": 0.0, "incLo": 0.0, "incHi": 0.0, "incHiQ": 0.0,
        "incHH": [0] * len(ilanes.INC_BANDS_01),
    })
    for code, dv in alloc.items():
        r = people.get(code)
        if r is None:
            continue
        acc = divsum[dv]
        acc["pers"] += r["pers"]
        if r.get("shortCd"):
            # the 2001 BCP's truncated-workbook balance classes: people
            # counted, no demographic lanes tabled (2004 lane's
            # contract)
            continue
        for i in range(11):
            acc["bands"][i] += r["bands"][i]
        for k in ("eng", "oth", "aus", "totc", "cobns", "uni",
                  "eduns", "bluen", "occd"):
            acc[k] += r[k]
        for k in ("citz", "ptn", "ptot", "ptns", "labU", "labLF",
                  "incTot"):
            acc[k] += r.get(k) or 0
        if r.get("labY") is not None:
            for i in range(4):
                acc["labY"][i] += r["labY"][i]
        if r.get("inc") is not None:
            for i in range(len(INC91_ANNUAL_EDGES)):
                acc["inc"][i] += r["inc"][i]
        if census == 2001:
            inc = inc_map.get(code)
            if inc is not None:
                acc["incT"] += inc[0]
                acc["incLo"] += inc[1]
                acc["incHi"] += inc[2]
                acc["incHiQ"] += inc[5]
                for i in range(len(ilanes.INC_BANDS_01)):
                    acc["incHH"][i] += inc[4][i]
        cohort = lane_cohorts(r, census)
        if cohort is not None and cohort.get("cob") is not None:
            for k, v in cohort["cob"].items():
                acc["cob"][k] += v or 0
            acc["cobDen"] += cohort["cobDen"] or 0
            for k, v in cohort["rel"].items():
                acc["rel"][k] += v or 0
            acc["relDen"] += cohort["relDen"] or 0
            for k, v in cohort["ten"].items():
                acc["ten"][k] += v or 0
            acc["tenDen"] += cohort["tenDen"] or 0
            acc["atsciN"] += cohort["atsciN"] or 0
            acc["atsciD"] += cohort["atsciD"] or 0
            acc["oneparN"] += cohort["oneparN"] or 0
            acc["oneparD"] += cohort["oneparD"] or 0
            if cohort.get("ind") is not None:
                for k, v in cohort["ind"].items():
                    acc["ind"][k] += v or 0
                acc["indDen"] += cohort["indDen"] or 0
            if cohort.get("mar") is not None:
                for i in range(len(MAR_KEYS)):
                    acc["mar"][i] += cohort["mar"][i]
                acc["marDen"] += cohort["marDen"] or 0

    # venue geo blocks (PIP first, then the era-linework nearest
    # rescue within NEAREST_CAP_M metres — see its note)
    geo_missing = geo_empty = geo_hit = geo_near = 0
    near_dists = []
    out_booths = []
    for vb in venues:
        rec = {k: vb[k] for k in ("div", "divId", "state", "boothId",
                                  "booth", "type")}
        lat, lon = vb["_lat"], vb["_lon"]
        if lat is None or lon is None:
            rec["demo"] = None
            geo_missing += 1
        else:
            code = _pip(lat, lon, buckets)
            if code is None:
                code, near_m = _nearest_within(lat, lon, polys,
                                               NEAREST_CAP_M)
                if code is not None:
                    geo_near += 1
                    near_dists.append(near_m)
            r = people.get(code) if code else None
            if r is None:
                rec["demo"] = None
                geo_empty += 1
            else:
                d = shares(r)
                if d is not None:
                    ls = lane_shares(lane_cohorts(r, census))
                    for lane_k in ("cob", "rel", "ten", "atsci", "onepar",
                                   "ind", "mar"):
                        d[lane_k] = ls[lane_k]
                    d["loinc"], d["hiinc"], d["hiqinc"], \
                        d["incMed"] = inc_pack(code, None)
                    _era_holes(d, census)
                rec["demo"] = d
                geo_hit += 1
        out_booths.append(rec)

    divname_of = {b["div"]: b["state"] for b in out_booths}
    divisions = []
    for name in sorted(divsum, key=lambda n: (
            STATE_ORDER[divname_of[n]], n)):
        row = {"div": name, "state": divname_of[name],
               **shares(divsum[name])}
        ls = lane_shares(divsum[name])
        for lane_k in ("cob", "rel", "ten", "atsci", "onepar", "ind",
                       "mar"):
            row[lane_k] = ls[lane_k]
        acc = divsum[name]
        row["loinc"], row["hiinc"], row["hiqinc"], row["incMed"] = \
            inc_pack(None, acc)
        _era_holes(row, census)
        divisions.append(row)

    nat = defaultdict(int)
    nat["bands"] = [0] * 11
    nat["cob"] = defaultdict(int)
    nat["rel"] = defaultdict(int)
    nat["ten"] = defaultdict(int)
    nat["ind"] = defaultdict(int)
    for dv in divsum.values():
        for k in ("pers", "eng", "oth", "aus", "totc", "cobns", "uni",
                  "eduns", "bluen", "occd", "cobDen", "relDen", "tenDen",
                  "atsciN", "atsciD", "oneparN", "oneparD",
                  "citz", "ptn", "ptot", "ptns", "labU", "labLF",
                  "indDen",
                  "marDen"):
            nat[k] += dv[k]
        nat.setdefault("labY", [0] * 4)
        for i in range(4):
            nat["labY"][i] += dv["labY"][i]
        for i in range(11):
            nat["bands"][i] += dv["bands"][i]
        for lane_set, lane_key in (("cob", "cob"), ("rel", "rel"),
                                   ("ten", "ten"), ("ind", "ind")):
            for k in dv[lane_key]:
                nat[lane_key][k] += dv[lane_key][k]
        for i in range(len(MAR_KEYS)):
            nat.setdefault("mar", [0] * len(MAR_KEYS))
            nat["mar"][i] += dv["mar"][i]
    off = alloc_d.get("offshoreClass", {}) or {}
    off_pop = sum(v.get("population", 0) for v in off.values())
    census_nat = sum(r["pers"] for r in people.values())
    if nat["pers"] + off_pop != census_nat:
        fail(f"{year} c{census}: division+offshore "
             f"{nat['pers'] + off_pop} != census resident "
             f"{census_nat} (alloc covers no square census people)")
    eo = nat["eng"] + nat["oth"]
    fb = nat["totc"] - nat["cobns"]
    p15 = nat["pers"] - nat["bands"][0] - nat["bands"][1]
    national = {
        "persons": nat["pers"],
        "langOther": round(nat["oth"] / eo, 4),
        "fborn": round((fb - nat["aus"]) / fb, 4),
        "uni": round(nat["uni"] / (p15 - nat["eduns"]), 4),
        "blue": round(nat["bluen"] / nat["occd"], 4),
        "age0_14": round((nat["bands"][0] + nat["bands"][1])
                         / nat["pers"], 4),
        "age65ov": round(sum(nat["bands"][8:]) / nat["pers"], 4),
        "u15": round((nat["bands"][0] + nat["bands"][1])
                     / nat["pers"], 4),
    }
    # the follow-on cohorts' national shares (same per-cohort sums as
    # the divisions, computed off the whole-country aggregations)
    nshare_cobden = nat["cobDen"]
    nshare_relden = nat["relDen"]
    nshare_tenden = nat["tenDen"]
    national.update({
        "cob": {k: (round(nat["cob"][k] / nshare_cobden, 4)
                    if nshare_cobden else None)
                for k in menu},
        "cobDen": nshare_cobden,
        "rel": {k: (round(nat["rel"][k] / nshare_relden, 4)
                    if nshare_relden else None)
                for k in REL_KEYS},
        "relDen": nshare_relden,
        "ten": {k: (round(nat["ten"][k] / nshare_tenden, 4)
                    if nshare_tenden else None)
                for k in TEN_KEYS},
        "tenDen": nshare_tenden,
        "atsci": (round(nat["atsciN"] / nat["atsciD"], 4)
                  if nat["atsciD"] else None),
        "atsciD": nat["atsciD"],
        "onepar": (round(nat["oneparN"] / nat["oneparD"], 4)
                   if nat["oneparD"] else None),
        "oneparD": nat["oneparD"],
        "pt": (round(nat["ptn"] / (nat["ptot"] - nat["ptns"]), 4)
               if nat["ptot"] - nat["ptns"] > 0 else None),
        "noncit": (round((nat["pers"] - nat["citz"]) / nat["pers"], 4)
                   if nat["pers"] > 0 else None),
        "unemp": (round(nat["labU"] / nat["labLF"], 4)
                  if nat["labLF"] > 0 else None),
        "uny": (round((nat["labY"][0] + nat["labY"][1])
                      / (nat["labY"][2] + nat["labY"][3]), 4)
                if nat["labY"][2] + nat["labY"][3] > 0 else None),
        # the industry picker's national profile (1996/2001 prints);
        # the '91 workspace prints no industry table, so null there
        "ind": ({k: round(nat["ind"][k] / nat["indDen"], 4)
                 for k in IND93_KEYS}
                if nat["indDen"] else None),
        "mar": ({k: round(nat["mar"][i] / nat["marDen"], 4)
                 if nat["marDen"] else None
                 for i, k in enumerate(MAR_KEYS)}
                if nat["mar"] else None),
    })
    if era_inc is not None:
        if census == 2001:
            t01, lo01, hi01, hiq01, hhh01 = nat_inc01
            if t01 > 0:
                national["loinc"] = round(lo01 / t01, 4)
                national["hiinc"] = round(hi01 / t01, 4)
                national["hiqinc"] = round(hiq01 / t01, 4)
                med01 = ilanes.band_median(hhh01, ilanes.INC_BANDS_01)
                national["incMed"] = (int(round(med01))
                                      if med01 is not None else None)
        else:
            national["loinc"], national["hiinc"], national["hiqinc"], \
                national["incMed"] = inc_lanes_for(
                    nat_inc_hist, nat_inc_tot, era_inc)
    _era_holes(national, census)
    about = (
        "Census-people basis store for the " + str(year) + " federal "
        "election (the " + str(census) + "-census side of the "
        "people-interp lane for that frame — "
        "derive-booth-demo-90s.py's seven-store output; "
        "see its header). The people-smallest-area is a "
        + str(census) + "-census collection district: a booth's demo "
        "block is that CD's census counts pinned to the venue's "
        "approximate location from data/booth-locations-history.json "
        "(the map's own published history-venue store; pre-2001 "
        "elections have no AEC coordinate roll), a division's the "
        "exact census sum over the CDs whole-allocated to the era's "
        "division set (seifa-src/" + alloc_name + ".json — the "
        "Parliamentary Handbook era polygons, the map's published "
        "era set). Venue-to-CD mapping is point-in-poly where the "
        "venue point sits inside a district, and the era-nearest CD "
        "along the era's own survey-draft linework within "
        "1,500 m (counts.boothsGeoNearest, those venues' median "
        "rescue distance counts.geoNearestDistP50, p95 "
        "counts.geoNearestDistP95) where no district contains it — "
        "the era boundaries' drafting vintage puts most venue points "
        "within a couple of hundred metres of the printed line. "
        "The '90s lane reads the GCP-era six lanes plus the "
        "follow-on people cohorts on the census's own AURIN Basic "
        "Community Profile (extract-bcp-aurin-tally.py): persons, "
        "ages, home-language share, birthplace, education level, "
        "blue-collar occupation, birthplace-country menu (cob, the "
        "measured census side's own menu era — " +
        str(census) + " ), religion (rel), housing tenure (ten), "
        "the Indigenous status and one-parent lanes. The industry "
        "picker (ind) reads the edition's own industry-of-employment "
        "print — the ANZSIC-1993 divisions at cd_b19a (1996) and the "
        "2001 BCP's B 26B sheet — as shares of employed people with a "
        "stated industry (not-stated and non-classifiable responses "
        "sit out beside every lane's read); the 1991 AURIN workspace "
        "prints no industry table, so ind stays whole-null on "
        "'91-side stores like the labour lane. The era's "
        "print holes read null at every level rather than a "
        "cross-era substitute: the 1991 BCP prints no Hindu row "
        "and no India/Sri Lanka birthplace, the 1996 BCP's "
        "dwelling tenure table carries no landlord arm (rentPub), "
        "and the year-of-schooling GP lane has no era edition "
        "before the 2006 census by print history, so y12less "
        "stays absent on the '90s-era frames. Ancestry has no "
        "print before the 2001 census's own and no era-mate on "
        "the '90s sides at all, so ancKeys/car lanes stay null. "
        "The journey-to-work lane (pt) rides each era's own "
        "JTW print: the 1991 BCP publishes single-method legs "
        "only (its pt share counts residents whose ONE stated "
        "method was train, bus or ferry+tram), the 1996 BCP its "
        "one/two/three-method blocks (its pt share includes legs "
        "paired with any other method, with the printed caveat "
        "that its two-method train+bus pair row is unpublished "
        "and the train+bus traveller joins both columns of the "
        "pair). The citizenship lane (noncit) rides each era's "
        "australian-citizens counts over the whole residency. "
        + (
            "Household income rides this edition's own B 30/B 31 "
            "family- and household-income tables through "
            "income_lanes.py's shared engine (the same recipe the "
            "2004-election lane runs on the same tally): the "
            "store's loinc/hiqinc/hiinc shares and its incomeCuts "
            "record are per-ADULT shares in 2001 dollars exactly as "
            "the GCP-era fleet computes them, each quantile cut "
            "interpolated inside its own band of the edition's "
            "grid. The census's "
            if census == 2001 else
            "Household income survives ONLY at the 1991 print, in "
            "annual dollars (the 1996 BCP workspace lists no income "
            "table): that era's loinc/hiqinc/hiinc/incMed lanes and "
            "its incomeCuts record are weekly-equivalent "
            "conversions at "
            "52.1758 wk/yr of household shares — household-basis, "
            "never the GCP era's adult shares. The census's ")
        + "ABS-filed balance classes named "
        "offshoreClass in the allocation file are dropped here "
        "entirely by ABS's own filing.")
    out = {
        "_about": about,
        "_provenance": {
            "files": {
                str(alloc_p.relative_to(ROOT)): hash16(alloc_p),
                str(tally_p.relative_to(ROOT)): hash16(tally_p),
                "data/booth-locations-history.json":
                    hash16(VENUE_LOCATIONS),
            },
            "extractedAt": str(date.today()),
        },
        "election": year,
        "censusEdition": census,
        "cobKeys": list(menu),
        "relKeys": list(REL_KEYS),
        "tenKeys": list(TEN_KEYS),
        # the industry picker's division ids this edition prints
        # (whole-null at '91: its AURIN workspace has no industry
        # table — every level's ind lane reads null there)
        "indKeys": list(IND93_KEYS) if census != 1991 else None,
        "marKeys": list(MAR_KEYS),
        **({"incomeCuts": era_inc} if era_inc is not None else {}),
        "deliveryBasis": (
            f"venue PIP of the history-location-store coordinates "
            f"over the {census}-census CD polygons; exact CD sum per "
            f"division (seifa-src/{alloc_name}.json)"),
        "counts": {
            "booths": len(out_booths),
            "boothsGeo": geo_hit,
            "boothsGeoNearest": geo_near,
            "boothsGeoMissing": geo_missing,
            "boothsGeoEmpty": geo_empty,
            "geoNearestCapM": NEAREST_CAP_M,
            "geoNearestDistP50": (sorted(near_dists)[len(near_dists) // 2]
                                  if near_dists else None),
            "geoNearestDistP95": (sorted(near_dists)[int(
                0.95 * len(near_dists))] if near_dists else None),
            "divisions": len(divisions),
            "cdsTally": len(people),
            "cdsAlloc": len(alloc),
            "offshorePop": off_pop,
            "national": national,
        },
        "divisions": divisions,
        "booths": out_booths,
    }
    out_p = ROOT / f"data/{out_name}"
    out_p.write_text(json.dumps(out, indent=2, ensure_ascii=False)
                     + "\n", encoding="utf-8")
    print(f"OK -> {out_p} (booths {len(out_booths)} "
          f"[geo {geo_hit}, nearest {geo_near}, missing {geo_missing}, "
          f"empty {geo_empty}], divisions {len(divisions)}, "
          f"national {national['persons']:,} + offshore "
          f"{off_pop:,} = census-resident {census_nat:,})")


def main():
    certified = json.loads(RESULTS.read_text())["elections"]
    era_set_cached = {}
    for year, census, alloc_name, tally_name, out_name in STORES:
        era_names = certified[str(year)]
        alloc_names = set(json.loads(
            (SM / f"seifa-src/{alloc_name}.json").read_text())["divisions"])
        if set(era_names) != alloc_names:
            fail(f"{year} e{census}: division-name set drift "
                 f"(alloc-only {sorted(alloc_names - set(era_names))[:4]}, "
                 f"certified-only {sorted(set(era_names) - alloc_names)[:4]})")
        build_store(year, census, alloc_name, tally_name, out_name)


if __name__ == "__main__":
    main()
