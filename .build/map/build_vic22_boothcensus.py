#!/usr/bin/env python3
"""Booth-level census lanes (dec/demo) for the vic22 map frame — the nsw23
twin of build_nsw23_boothcensus.py, same discipline on the Victorian venue
roll (the demsausage election_id=34 place roll the vic22 data build rides).

The vic22 frame geolocates every polling place on the roll, so each venue
can be joined to the census area it stands in — the venue-proxy read the
federal map carries as its booths' `dec` (SEIFA deciles) and `demo` (people
cells) lanes. The VEC releases no votes-by-SA1 product, so the
voter-footprint lane (`vdec`) stays null; only the venue read exists. The
roll is all fixed venues (no mobile teams), and the script still carries
the nsw23 mobile guard — a ty==4 lane appearing on a future rebuild means
that lane has no fixed venue and no business carrying a census join.

  dec  — [irsad, irsd, ier, ieo] NATIONAL deciles of the booth's SA1, taken
         from the ABS SEIFA 2021 cube's own per-area decile columns (the
         column right of each score column, resolved by header title — the
         same titles the district SEIFA pipeline resolves by name; a decile
         is null where the cube publishes no score for the index)
  demo — the SA1's own people cells [lang, a65, a2034, fborn, uni, blue,
         null, null], computed from the 2021 Census GCP SA1 tables with the
         same member and column choices and the same ex-not-stated bases as
         the district people lanes (build_vic22_demo.py), so a booth's row is
         commensurate with its district's. A cell is null where its
         denominator is zero (a tiny SA1 can state no language/occupation).

Inputs (the seat-model/sa26 census pipelines' caches, git-ignored; refetch
manifests live in those pipelines' docstrings):
  .build/analysis/seat-model/cache/gcp-sa1-2021.zip           (GCP 2021 SA1 datapack)
  .build/analysis/seat-model/cache/SA1_2021_AUST_SHP_GDA2020.zip (SA1 2021 polygons)
  .matilda/seifa-irsad-abs/abs-seifa-2021-sa1-indexes.xlsx    (SEIFA 2021 SA1 cube)
  .build/map/vic22/data-vic22.json                            (the data build's
        staging file; this script splices the two lanes into it and rewrites
        it — it runs after build_vic22_data.py and is itself rerun after it
        whenever that build changes, since that build wipes the lanes)

Chain:
  python3 -I .build/map/build_vic22_demo.py
  python3 -I .build/map/build_vic22_seifa.py
  python3 -I .build/map/build_vic22_data.py .build/map/vic22
  python3 -I .build/map/build_vic22_boothcensus.py
  python3 -I .build/map/build_vic22_past.py .build/map/vic22
  node .build/map/geo_build.mjs .build/map/src/vic22 .build/map/vic22 map/data --years=vic22
  node .build/map/assemble.mjs

Deps: stdlib + openpyxl (the SEIFA pipelines' cube-reader library).
usage: python3 .build/map/build_vic22_boothcensus.py
"""
import functools
import json
import os
import sys

import openpyxl

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vic22_geo import DATA_JSON, read_sa1_polygons, in_geometry  # noqa: E402
import gcp_newlanes  # noqa: E402

REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
GCP_ZIP = os.path.join(REPO, ".build", "analysis", "seat-model", "cache", "gcp-sa1-2021.zip")
CUBE_XLSX = os.path.join(REPO, ".matilda", "seifa-irsad-abs", "abs-seifa-2021-sa1-indexes.xlsx")

IX = ["irsad", "irsd", "ier", "ieo"]
INDEX_TITLES = {
    "irsad": ("INDEX OF RELATIVE SOCIO-ECONOMIC ADVANTAGE AND DISADVANTAGE",),
    "irsd": ("INDEX OF RELATIVE SOCIO-ECONOMIC DISADVANTAGE",),
    "ier": ("INDEX OF ECONOMIC RESOURCES",),
    "ieo": ("INDEX OF EDUCATION AND OCCUPATION", "INDEX OF EMPLOYMENT AND OCCUPATION"),
}
CUBE_VIC_ROWS = 15040  # unknown-suppressed SA1s simply have no row; measured
# on the 2021 cube 2026-10-27 (the nsw23 pipeline's NSW pin is 18979)

GCP_ROWS = 61844
GCP_VIC_ROWS = 15482  # SA1 codes starting "2" (a vic22_geo pin: 15,478 shaped + 4 sentinels)
GCP_MEMBER = "2021 Census GCP Statistical Area 1 for AUS/2021Census_G01_AUST_SA1.csv"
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
GCP_MEMBERS = (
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
)


def fail(msg):
    raise SystemExit(f"vic22-boothcensus: {msg}")


# ------------------------------------------------------------- census tables
@functools.lru_cache(maxsize=None)
def sa1_polygons():
    out = read_sa1_polygons()
    pre = {code: [(min(x for x, _ in o), min(y for _, y in o),
                   max(x for x, _ in o), max(y for _, y in o)) for o, _h in polys]
           for code, polys in out.items()}
    grid = {}
    step = 0.25  # the nsw23/booth-seifa store's static-grid recipe: polygon
    # bboxes bucketed in 0.25-degree cells, a point's cell plus its expanding
    # rings are its PIP shortlist
    for code, boxes in pre.items():
        for bb in boxes:
            x0 = int(bb[0] / step)
            y0 = int(bb[1] / step)
            x1 = int(bb[2] / step)
            y1 = int(bb[3] / step)
            for i in range(x0, x1 + 1):
                for j in range(y0, y1 + 1):
                    grid.setdefault((i, j), set()).add(code)
    return out, grid, step, pre


def pip(lon, lat):
    sa1, grid, step, boxes = sa1_polygons()
    ci, cj = int(lon / step), int(lat / step)
    # a polygon the point sits in always has grid cells within one ring of
    # the point's cell; the second ring is belt-and-braces for clipped bboxes
    for radius in (0, 1, 2):
        codes = set()
        for i in range(ci - radius, ci + radius + 1):
            for j in range(cj - radius, cj + radius + 1):
                codes |= grid.get((i, j), set())
        hits = [code for code in codes
                if any(bb[0] - 1e-9 <= lon <= bb[2] + 1e-9 and bb[1] - 1e-9 <= lat <= bb[3] + 1e-9
                       for bb in boxes[code])
                and in_geometry((lon, lat), sa1[code])]
        if hits:
            return sorted(hits)[0]
    return None


@functools.lru_cache(maxsize=None)
def seifa_deciles():
    """SA1 code -> {ix: national decile|None} from the ABS 2021 cube's own
    per-area decile columns. Columns resolved by header title (score column),
    the decile column verified to follow it — the nsw23 script's discipline."""
    if not os.path.exists(CUBE_XLSX):
        fail(f"missing SEIFA cube {CUBE_XLSX}")
    wb = openpyxl.load_workbook(CUBE_XLSX, read_only=True)
    sh = wb["Table 1"]
    hdr = list(sh.iter_rows(values_only=True, max_row=6))
    title_row, sub_row = list(hdr[4]), list(hdr[5])
    canon = lambda t: " ".join(str(t).upper().split())
    cols = {}
    for i, t in enumerate(title_row):
        if not t:
            continue
        for ix, wanted in INDEX_TITLES.items():
            if ix in cols:
                continue
            if any(w in canon(t) for w in wanted):
                cols[ix] = i
                break
    if set(cols) != set(IX):
        fail(f"cube header drift: resolved {sorted(cols)}, want {IX}")
    for ix, c in cols.items():
        hist = canon(sub_row[c + 1]) if c + 1 < len(sub_row) and sub_row[c + 1] else ""
        if "DECILE" not in hist:
            fail(f"cube {ix}: column {c + 1} after the score is not a Decile column ({sub_row[c + 1]!r})")
    out, n = {}, 0
    for row in sh.iter_rows(values_only=True, min_row=7):
        v = row[0] if row else None
        if isinstance(v, float):
            v = int(v)
        v = str(v) if v is not None else ""
        if not (len(v) == 11 and v.isdigit() and v.startswith("2")):
            continue
        rec = {}
        for ix, c in cols.items():
            s = row[c]
            d = row[c + 1]
            if not isinstance(s, (int, float)):
                rec[ix] = None
            elif not isinstance(d, (int, float)):
                fail(f"cube {v}: {ix} score {s} with no decile beside it")
            else:
                rec[ix] = int(d)
                if not 1 <= rec[ix] <= 10:
                    fail(f"cube {v}: {ix} decile {rec[ix]} outside 1..10")
        out[v] = rec
        n += 1
    if n != CUBE_VIC_ROWS:
        fail(f"cube VIC scored rows {n} != pin {CUBE_VIC_ROWS}")
    print(f"cube VIC deciles: {n} SA1s")
    return out


@functools.lru_cache(maxsize=None)
def demo_cells():
    """SA1 code -> (demo row [lang, a65, a2034, fborn, uni, blue, None,
    None, y12, y10less, atsci, u15, onepar], cob row in COB_KEYS order, rel
    row in REL_KEYS order, ten row in TEN_KEYS order) with the district
    people lanes' exact bases (build_vic22_demo.py)."""
    import csv
    import io
    import zipfile
    if not os.path.exists(GCP_ZIP):
        fail(f"missing GCP input {GCP_ZIP}")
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
            if not code.startswith("2"):
                continue
            base[code] = (int(row["Tot_P_P"]),
                          int(row["Lang_used_home_Eng_only_P"]),
                          int(row["Lang_used_home_Oth_Lang_P"]),
                          tuple(int(row[c]) for c in agecols))
    if n != GCP_ROWS or len(base) != GCP_VIC_ROWS:
        fail(f"GCP G01 rows {n} (pin {GCP_ROWS}), VIC {len(base)} (pin {GCP_VIC_ROWS})")
    newl = gcp_newlanes.load(GCP_ZIP, prefix="2")
    arc = gcp_newlanes.load_arc31(GCP_ZIP, prefix="2", era="2021")
    lab = gcp_newlanes.load_lab(GCP_ZIP, prefix="2", era="2021")
    yth = gcp_newlanes.load_lab_youth(GCP_ZIP, prefix="2", era="2021")
    ind = gcp_newlanes.load_ind(GCP_ZIP, prefix="2", era="2021")
    # the Occupation classes (2026-11-19; None off the 2021 census)
    occ = gcp_newlanes.load_occ(GCP_ZIP, prefix="2", era="2021")
    mar = gcp_newlanes.load_mar(GCP_ZIP, prefix="2", era="2021")
    inc, inc_cutrec = gcp_newlanes.state_income(GCP_ZIP, "2021", "2")
    HL = gcp_newlanes.hl_alloc_of(2021, "m")
    extra = {}
    for tag, member, cols in GCP_MEMBERS:
        if member not in z.namelist():
            fail(f"GCP zip lacks {member}")
        d, m = {}, 0
        with io.TextIOWrapper(z.open(member), encoding="utf-8-sig") as fh:
            rdr = csv.DictReader(fh)
            miss = [c for c in ["SA1_CODE_2021", *cols] if c not in (rdr.fieldnames or [])]
            if miss:
                fail(f"GCP {tag} header drift, missing {miss}")
            for row in rdr:
                m += 1
                code = row["SA1_CODE_2021"]
                if code.startswith("2"):
                    d[code] = tuple(int(row[c]) for c in cols)
        if m != GCP_ROWS or len(d) != GCP_VIC_ROWS:
            fail(f"GCP {tag} rows {m}, VIC {len(d)}")
        extra[tag] = d
    out = {}
    for code, r in base.items():
        p, eng, oth, bands = r[0], r[1], r[2], r[3]
        f09 = extra["G09F"][code]
        g09 = extra["G09G"][code]
        h09 = extra["G09H"][code]
        aust = f09[0]
        tot, cobns = h09[0], h09[1]
        uni = sum(extra["G49B"][code][:3])
        eduns = extra["G49B"][code][3]
        oc = extra["G60B"][code]
        blue, occd = oc[2] + oc[6] + oc[7], sum(oc)
        bsum = sum(bands)
        pop15 = p - bands[0] - bands[1]

        def safe(num, den):
            # the nsw23 script's bounded(): a share of an ex-not-stated
            # basis is none when the basis is empty, AND none when census
            # perturbation of a tiny SA1 takes the arithmetic outside
            # [0,1] (cross-table cells disagree at population ~19) — emit
            # no number rather than clamp one
            if den <= 0:
                return None
            v = num / den
            return round(v, 4) if 0 <= v <= 1 else None
        den09 = tot - cobns
        cob = (f09[1], g09[0], f09[2], g09[1], h09[2], h09[3], h09[4],
               g09[2], h09[6], h09[5])
        sch6, indt, (relvec, relns, reltot), ten6, fam = newl[code]
        rel = [safe(v, reltot - relns) for v in relvec]
        own, mort, rent, rentpub, othtype, tenns = ten6
        tend = own + mort + rent + othtype
        ten = [safe(mort, tend), safe(rent, tend),
               safe(own, tend), safe(rentpub, tend)]
        citz, (ptn, ptt, ptns), (ceb3, cebns, cebt), \
            (ancv, ancp, ancns) = arc[code]
        hle = HL.get(code, {}).get("e", 0.0)
        uel, lfd = lab[code]
        yu = yth[code]
        yuN, yuD = yu[0] + yu[1], yu[2] + yu[3]
        iv, _ivns, _ivt = ind[code]
        ivd = sum(iv)
        indsh = [safe(v, ivd) for v in iv]
        ov = occ.get(code) if occ else None
        occsh = [safe(x, ov[1]) for x in ov[0]] if ov else None
        aud, lom, him, _med, _bands_ad, _hh, hiqm = inc[code]
        anc = [safe(v, ancp - ancns) for v in ancv]
        marv = mar[code]
        marsh = [safe(v, sum(marv)) for v in marv]
        out[code] = ([safe(oth, eng + oth),
                      safe(bands[8] + bands[9] + bands[10], bsum),
                      safe(bands[3] + bands[4], bsum),
                      safe(tot - cobns - aust, tot - cobns),
                      safe(uni, pop15 - eduns),
                      safe(blue, occd),
                      safe(lom, aud), safe(him, aud),
                      gcp_newlanes.y12_cell(sch6, safe),
                      gcp_newlanes.y10less_cell(sch6, safe),
                      safe(indt[0], indt[1]),
                      gcp_newlanes.u15_cell(bands, safe),
                      safe(fam[0], fam[1]),
                      safe(ptn, ptt - ptns),
                      safe(p - citz, p),
                      safe(ceb3, cebt - cebns),
                      safe(hle, p),
                      safe(hiqm, aud),
                      safe(uel, lfd), safe(yuN, yuD)],
                     [safe(c, den09) for c in cob],
                     rel, ten, anc, indsh, marsh, occsh)
    print(f"GCP demo cells: {len(out)} SA1s")
    return out


# ------------------------------------------------------------------ the join
def main():
    decs = seifa_deciles()
    demos = demo_cells()
    path = DATA_JSON
    if not os.path.exists(path):
        fail(f"missing {path} — run build_vic22_data.py .build/map/vic22 first")
    with open(path) as f:
        data = json.load(f)
    if data.get("year") != "vic22":
        fail(f"{path} is not the vic22 frame")
    B = data["booths"]
    n = len(B["id"])
    if not (len(B["lat"]) == n and len(B["lon"]) == n and len(B["ty"]) == n):
        fail(f"vic22: booth lane lengths drifted")
    owned = sum(1 for k in B["dec"] if k is not None)
    if owned:
        fail(f"vic22: {owned} dec rows already filled — the lane is not this script's on a stale data build "
             f"(rerun build_vic22_data.py .build/map/vic22 first)")
    if data.get("cobKeys"):
        fail(f"vic22: cobKeys already set — the lane is not this script's on a stale data build "
             f"(rerun build_vic22_data.py .build/map/vic22 first)")
    out_sa1, suppressions = set(), 0
    counts = {"pip": 0, "noscore": 0, "demo": 0, "mobile": 0}
    occ_col = []
    dec_col, demo_col, cob_col, rel_col, ten_col, anc_col, ind_col, mar_col = \
        [], [], [], [], [], [], [], []
    for k in range(n):
        lat, _lon, ty = B["lat"][k], B["lon"][k], B["ty"][k]
        if ty == 4:
            counts["mobile"] += 1
            dec_col.append(None)
            demo_col.append(None)
            cob_col.append(None)
            rel_col.append(None)
            ten_col.append(None)
            anc_col.append(None)
            ind_col.append(None)
            occ_col.append(None)
            mar_col.append(None)
            continue
        if lat is None:
            fail(f"vic22 booth {B['n'][k]!r}: no coordinates — every fixed booth must carry the venue roll's coords before the census join")
        code = pip(B["lon"][k], lat)
        if code is None:
            fail(f"vic22 booth {B['n'][k]!r} at {lat},{B['lon'][k]}: inside no SA1 polygon — an offshore or misplaced venue needs an explicit guard, never a silent miss")
        counts["pip"] += 1
        out_sa1.add(code)
        d = decs.get(code)
        if d is None:
            counts["noscore"] += 1
            dec_col.append(None)
        else:
            if all(v is None for v in d.values()):
                counts["noscore"] += 1
            suppressions += sum(1 for v in d.values() if v is None)
            dec_col.append([d[ix] for ix in IX])
        dm = demos.get(code)
        if dm is None:
            fail(f"vic22 booth {B['n'][k]!r}: SA1 {code} has no GCP row (the GCP and SA1 packs must cover the same codes)")
        counts["demo"] += 1
        demo_col.append(list(dm[0]))
        cob_col.append(list(dm[1]))
        rel_col.append(list(dm[2]))
        ten_col.append(list(dm[3]))
        anc_col.append(list(dm[4]))
        ind_col.append(list(dm[5]))
        occ_col.append(list(dm[7]) if dm[7] is not None else None)
        mar_col.append(list(dm[6]))
    B["dec"] = dec_col
    B["vdec"] = [None] * n  # the VEC releases no votes-by-SA1 product; the
    # voter-footprint lane is a federal AEC read and stays empty by design
    B["demo"] = demo_col
    B["cob"] = cob_col
    B["rel"] = rel_col
    B["ten"] = ten_col
    B["anc"] = anc_col
    B["ind"] = ind_col
    # the Occupation classes (2026-11-19): 2021-census frames only
    if any(v is not None for v in occ_col):
        B["occ"] = occ_col
    B["mar"] = mar_col
    data["cobKeys"] = COB_KEYS
    data["relKeys"] = list(gcp_newlanes.REL_KEYS)
    data["tenKeys"] = ["mort", "rent", "own", "rentPub"]
    data["ancKeys"] = list(gcp_newlanes.ANC_KEYS)
    data["indKeys"] = list(gcp_newlanes.IND_KEYS)
    if "occ" in B:
        data["occKeys"] = list(gcp_newlanes.OCC_KEYS)
    data["marKeys"] = list(gcp_newlanes.MAR_KEYS)
    _unused_inc, inc_cutrec = gcp_newlanes.state_income(GCP_ZIP, "2021", "2")
    data["incomeCuts"] = inc_cutrec
    with open(path, "w") as f:
        json.dump(data, f, separators=(",", ":"), ensure_ascii=False)
    print(f"vic22: {counts['pip']} booths joined to {len(out_sa1)} SA1s "
          f"({counts['noscore']} in SA1s the cube does not score, "
          f"{suppressions} suppressed index cells, {counts['mobile']} mobile teams null) "
          f"-> {path} ({os.path.getsize(path)} bytes)")


main()
