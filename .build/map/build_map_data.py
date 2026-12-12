#!/usr/bin/env python3
"""Data for /map/, the Election map (.build/map/; the page is map/index.html).

Joins, per federal election 2004-2025, the repo's committed AEC lanes into
one compact JSON the page reads, and writes the "Now" overlay: the 2026
Farrer by-election (AEC event 31633) and every change of party in the
House since the 2025 election.

  divisions  candidates (all vote types), informal, 2CP + flows (division
             TCF product), 2PP + swing (TPP by division), AEC class,
             SEIFA (all four indexes, interpolated percentile where the
             store has one), vote-type split, 2PP history
  booths     ordinary-vote first preferences per candidate, informal,
             2CP + flows (TCF by polling place), 2PP + swing (TPP by
             polling place), coordinates, premises, SEIFA decile at the
             venue, SEIFA decile of where its voters live (2016+), and the
             census people around it (2006 census of the venue's own CD,
             2007-2010; 2011 census of its own SA1, 2013; 2021 census of
             where its voters live, 2016+)

Every booth sum is checked against the division's ordinary-vote oracle
before anything is written (the repo's recompose doctrine), and the
by-election's booth and declaration-vote piles against its own count.

The by-election's AEC downloads are kept beside this script, gzipped
(src/farrer-31633/: candidates, first preferences and general polling places
from the results page, the TCP-flow and distribution-of-preferences by
polling place from the "x" downloads).

usage: python3 -I .build/map/build_map_data.py <out_dir> [<farrer_dir>]
then:  node .build/map/geo_build.mjs <boundary_src_dir> <out_dir> map/data
"""
import csv, gzip, json, os, re, sys, collections

REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
SRC = REPO + "/.build/aec-flow-src"
BOOTH = SRC + "/booth"
OUT = sys.argv[1] if len(sys.argv) > 1 else REPO + "/map/data"
FARRER = sys.argv[2] if len(sys.argv) > 2 else os.path.join(REPO, ".build", "map", "src", "farrer-31633")
STATES = ["NSW", "VIC", "QLD", "WA", "SA", "TAS", "ACT", "NT"]
YEARS = [1996, 2001, 2004, 2007, 2010, 2013, 2016, 2019, 2022, 2025]
EVENT = {2004: 12246, 2007: 13745, 2010: 15508, 2013: 17496, 2016: 20499, 2019: 24310, 2022: 27966, 2025: 31496}
# 2001 and 1996 have no Virtual Tally Room event (ids start at 12246); their
# lanes ride the statistics-pack products instead (same role)
EVENT_STATS = 2001
DATE = {1996: "1996-03-02", 2001: "2001-11-10", 2004: "2004-10-09", 2007: "2007-11-24", 2010: "2010-08-21", 2013: "2013-09-07", 2016: "2016-07-02",
        2019: "2019-05-18", 2022: "2022-05-21", 2025: "2025-05-03"}
PREV = {1996: 1993, 2001: 1998, 2004: 2001, 2007: 2004, 2010: 2007, 2013: 2010, 2016: 2013, 2019: 2016, 2022: 2019, 2025: 2022}
# the member the new House elected Speaker at its first sitting
SPEAKER = {1996: "Casey", 2001: "Wakefield", 2004: "Wannon", 2007: "Scullin", 2010: "Scullin", 2013: "Mackellar", 2016: "Casey", 2019: "Casey",
           2022: "Oxley", 2025: "Oxley"}
COALITION = {"LP", "LNP", "NP", "CLP", "NAT", "LNQ"}
BUCKETS = ["alp", "lnp", "grn", "onp", "ind", "oth"]
# per-election state returns before 2001 live in the stats-pack era
TPP1993_AUS = 51.435  # canonical ALP 2PP drift-checked against data/division-results.json's 1993 block (51.4)
TPP1998_AUS = 50.98  # canonical 1998 ALP 2PP from data/polls.json
TPP2001_AUS = 49.05  # canonical 2001 ALP 2PP from data/polls.json


def bucket(ab):
    ab = (ab or "").upper()
    if ab == "ALP":
        return "alp"
    if ab in COALITION:
        return "lnp"
    if ab in ("GRN", "GWA", "TG", "GVIC", "AGV", "GA", "QG", "CCG", "ESG", "GDA", "GLO", "GSA", "RCG", "VGA", "WSG"):
        return "grn"
    if ab in ("ON", "HAN"):
        return "onp"
    if ab in ("IND", "", "NAFD", "HAR"):
        return "ind"
    return "oth"


def rows(path):
    op = gzip.open if path.endswith(".gz") else open
    with op(path, "rt", encoding="utf-8-sig", newline="") as f:
        first = f.readline()
        # every AEC download opens with a one-line banner above its header
        if first.startswith(("StateAb", "State,", "DivisionNm", "\"StateAb")):
            f.seek(0)
        return list(csv.DictReader(f))


def fnum(x):
    try:
        return float(x)
    except (TypeError, ValueError):
        return None


def fix_word(w):
    if w.isupper() and len(w) > 1:
        t = w.capitalize()
        for pre in ("Mc", "O'", "D'"):
            if t.startswith(pre) and len(t) > len(pre):
                t = pre + t[len(pre)].upper() + t[len(pre) + 1:]
        return t
    # the AEC record prints a few nominated names "McINTOSH"/"MacTIERNAN" (the
    # surname's own capital kept, the tail still in caps); those aren't
    # .isupper(), so normalise the caps tail here
    m = re.fullmatch(r"(Mc|Mac)([A-Z]{2,})", w)
    if m:
        return m.group(1) + m.group(2).capitalize()
    return w


def title_name(given, surname):
    s = surname or ""
    parts = []
    for w in s.split(" "):
        parts.append("-".join(fix_word(p) if p else p for p in w.split("-")))
    return ((given or "").strip() + " " + " ".join(parts)).strip()


def tcpflow_path(year):
    return REPO + "/data/aec-2025-tcp-flow-by-division.csv" if year == 2025 else SRC + f"/tcpflow-{year}.csv.gz"


def load_division_flows(year):
    out = {}
    for r in rows(tcpflow_path(year)):
        d = int(r["DivisionID"])
        e = out.setdefault(d, {"pair": [], "own": {}, "flow": collections.defaultdict(dict)})
        to = int(r["ToCandidateID"])
        n = int(r["TransferCount"])
        fr = int(r["FromCandidateID"])
        if to not in e["pair"]:
            e["pair"].append(to)
        if fr == 0:
            e["own"][to] = n
        else:
            e["flow"][fr][to] = n
    return out


def labor_swing(r, cols):
    """The AEC's Swing column is the swing of whichever party its file lists
    first (the Coalition in 2004, 2007, 2016, 2019 and 2022; Labor in 2010,
    2013 and 2025), and a swing equal to that party's share is the AEC's mark
    for "no comparable figure last time". Returns Labor's swing, or None."""
    lf = cols.index("Australian Labor Party Votes") < cols.index("Liberal/National Coalition Votes")
    sw = fnum(r["Swing"])
    first = fnum(r["Australian Labor Party Percentage" if lf else "Liberal/National Coalition Percentage"])
    if sw is None or (first is not None and abs(sw - first) < 0.011):
        return None
    return sw if lf else round(-sw, 2)


def load_tppdiv(year):
    out = {}
    R = rows(SRC + f"/tppdiv-{year}.csv")
    cols = list(R[0].keys())
    for r in R:
        d = int(r["DivisionID"])
        out[d] = {"alp": int(r["Australian Labor Party Votes"]), "coa": int(r["Liberal/National Coalition Votes"]),
                  "sw": labor_swing(r, cols), "name": r["DivisionNm"], "st": r["StateAb"]}
    return out


def load_fpvvt(year):
    divs = collections.OrderedDict()
    for r in rows(BOOTH + f"/oracle/fpvvt-{year}.csv.gz"):
        d = int(r["DivisionID"])
        e = divs.setdefault(d, {"id": d, "name": r["DivisionNm"], "st": r["StateAb"], "cands": [], "inf": None, "types": collections.Counter()})
        cid = int(r["CandidateID"])
        vt = {k: int(r[c]) for k, c in (("ord", "OrdinaryVotes"), ("abs", "AbsentVotes"), ("prov", "ProvisionalVotes"),
                                         ("pre", "PrePollVotes"), ("post", "PostalVotes"), ("tot", "TotalVotes"))}
        if cid == 999:
            e["inf"] = vt
            continue
        for k, v in vt.items():
            e["types"][k] += v
        e["cands"].append({"cid": cid, "bp": int(r["BallotPosition"]), "n": title_name(r["GivenNm"], r["Surname"]),
                           "ab": r["PartyAb"] or "IND", "pn": r["PartyNm"] or "Independent", "b": bucket(r["PartyAb"]),
                           "v": vt["tot"], "ord": vt["ord"], "sw": fnum(r["Swing"]),
                           "el": r.get("Elected") == "Y", "hel": r.get("HistoricElected") == "Y",
                           "sit": r.get("SittingMemberFl") == "#"})
    for e in divs.values():
        e["cands"].sort(key=lambda c: c["bp"])
    return divs


def load_booth_fpv(year):
    out = collections.OrderedDict()
    for st in STATES:
        for r in rows(BOOTH + f"/fpv/{year}-{st}.csv.gz"):
            k = (int(r["DivisionID"]), int(r["PollingPlaceID"]))
            e = out.setdefault(k, {"name": r["PollingPlace"], "st": r["StateAb"], "votes": {}, "inf": 0})
            cid = int(r["CandidateID"])
            n = int(r["OrdinaryVotes"])
            if cid == 999:
                e["inf"] = n
            else:
                e["votes"][cid] = n
    return out


def load_booth_tpp(year):
    out = {}
    R = rows(BOOTH + f"/tpp-pp/{year}.csv.gz")
    cols = list(R[0].keys())
    for r in R:
        k = (int(r["DivisionID"]), int(r["PollingPlaceID"]))
        out[k] = {"alp": int(r["Australian Labor Party Votes"]), "coa": int(r["Liberal/National Coalition Votes"]),
                  "sw": labor_swing(r, cols), "name": r["PollingPlace"]}
    return out


def load_booth_tcf(year):
    out = {}
    for st in STATES:
        for r in rows(BOOTH + f"/tcf/{year}-{st}.csv.gz"):
            pp = int(r["PPId"])
            if pp == 0:
                continue  # declaration-vote piles (ABSENT/POSTAL/...)
            k = (int(r["DivisionId"]), pp)
            e = out.setdefault(k, {"own": {}, "flow": collections.defaultdict(dict)})
            fr = int(r["FromCandidateId"])
            to = int(r["ToCandidateId"])
            n = int(r["TransferCount"])
            if fr == 0:
                e["own"][to] = n
            else:
                e["flow"][fr][to] = n
    return out


def load_gpp(path):
    out = {}
    for r in rows(path):
        k = (int(r["DivisionID"]), int(r["PollingPlaceID"]))
        out[k] = {"type": int(r["PollingPlaceTypeID"]), "prem": r["PremisesNm"].strip(),
                  "sub": r["PremisesSuburb"].strip().title(), "pc": r["PremisesPostCode"].strip(),
                  "lat": fnum(r.get("Latitude")), "lon": fnum(r.get("Longitude"))}
    return out


def gpp_path(year):
    d = REPO + f"/atlas/data/aec-{year}"
    f = next(x for x in os.listdir(d) if x.startswith("GeneralPollingPlacesDownload"))
    return d + "/" + f


def norm_pp(s):
    s = re.sub(r"\s*\([^)]*\)\s*$", "", s or "")
    return re.sub(r"[^a-z0-9]", "", s.lower())


def dec_of_pct(p):
    if p is None:
        return None
    return min(10, max(1, int(-(-p * 10 // 1))))


# census people measures: 2016+ the 2021 census of where a place's voters
# live (vote-weighted); 2007-2013 the venue proxy — 2006 census of the CD
# the venue itself stands in (2007/2010), 2011 census of its SA1 (2013),
# the AEC's Votes-by-SA1 product starting 2016:
# [language other than English at home, aged 65 and over, aged 20 to 34,
#  born overseas, university educated, blue-collar occupation,
#  low-household-income share, top-band household-income share], each a
# share of residents (uni of the aged-15+ basis, blue of employed people
# with a stated occupation — trades + drivers + labourers of the eight
# stated ANZSCO major groups — the income shares of ADULTS in income-stated
# households); all ex-not-stated. The income cells keep their own nulls
# per row (tiny census areas the ABS perturbs the tables out of) — a
# null there never sinks the row's other lanes. The year's cuts and
# dollar epoch ride the store's incomeCuts record, echoed per year at
# the top of the data-<year>.json this builds.
def demo_cells(dm):
    if not dm or dm.get("langOther") is None or dm.get("fborn") is None \
            or dm.get("uni") is None or dm.get("blue") is None \
            or not dm.get("age"):
        return None
    a = dm["age"]
    # the pair of schooling lanes that replaced year-12-or-less on the
    # page (2026-11-11): highest school year completed is Year 12, and
    # Year 10 or less
    return [dm["langOther"], round(a["65_74"] + a["75_84"] + a["85ov"], 4), round(a["20_24"] + a["25_34"], 4),
            dm["fborn"], dm["uni"], dm["blue"], dm.get("loinc"), dm.get("hiinc"),
            dm.get("y12"), dm.get("y10less"), dm.get("atsci"), dm.get("u15"), dm.get("onepar"),
            dm.get("pt"), dm.get("noncit"), dm.get("bigfam"), dm.get("hl"),
            dm.get("hiqinc"), dm.get("unemp"), dm.get("uny")]


def cob_cells(dm, keys):
    """A booth's birthplace-country row, positional in the year's cobKeys
    order (None slots where the underlying share is None); None when no
    demo block (or cob lane) exists."""
    if not dm:
        return None
    c = dm.get("cob")
    if not c:
        return None
    return [c.get(k) for k in keys]


def select_cells(dm, lane, keys):
    """The Religion/Housing-tenure menu rows, positional in the year's
    relKeys/tenKeys order; None when the block has no lane at all."""
    if not dm:
        return None
    c = dm.get(lane)
    if not c:
        return None
    return [c.get(k) for k in keys]


# the Age family (the merged Household-age lens, the same idiom as the
# income lane's): medians and the band-share views from the packed
# demo.age band dicts at every record, plus the national-age marker
AGE_BANDS = [("0_4", 0, 4), ("5_14", 5, 14), ("15_19", 15, 19), ("20_24", 20, 24),
             ("25_34", 25, 34), ("35_44", 35, 44), ("45_54", 45, 54), ("55_64", 55, 64),
             ("65_74", 65, 74), ("75_84", 75, 84), ("85ov", 85, None)]
AGE_BAND_KEYS = [k for k, _, _ in AGE_BANDS]
# the 18-19 share of the 15-19 band: two years of five split linearly —
# the census grid's own constant, the label admits it
AGE_1824_OF_1519 = 2 / 5
# the 15-18 share of the same band for the 0-18 read: four years of five,
# split the same linear way (the printed ranges count 18s on both ends —
# the menu's age bands overlap by design)
AGE_0018_OF_1519 = 4 / 5


def age_median(age):
    """Median age of a packed band dict: linear inside the median band;
    None when the basis is empty or the median lands in the open 85+
    band (an open-band tail would be a fabricated year, never a read)."""
    if not age:
        return None
    tot = sum(age.get(k) or 0.0 for k in AGE_BAND_KEYS)
    if tot <= 0:
        return None
    half = tot / 2.0
    acc = 0.0
    for (k, lo, hi) in AGE_BANDS:
        m = age.get(k) or 0.0
        if acc + m >= half:
            if hi is None or m <= 0:
                return None
            # floored, never rounded: a median whose point lands inside
            # the printed band never wears the next band's year — the
            # 85+ open band would otherwise collect rounded-up 84.9s
            return min(hi, int(lo + (hi + 1 - lo) * (half - acc) / m))
        acc += m
    return None


# the Age lens's band-share views, in menu order: median age and the demo
# tuple's a65/a2034 ride beside them (a2034 is now a defunct view — its
# tuple cell 2 stays put, every DM slot is positional)
AGE_SHARE_KEYS = ("a0018", "a1824", "a1834", "a3554", "a55", "a75", "a85")


def age_shares(age):
    """The Age lens's band-share views from the packed band dict, as a
    {view id: fraction} dict ({} on an empty basis); a65/a2034 already
    ride the demo tuple. The new views of 2026-11-13: a0018 (18 and
    under), a1834 (18 to 34, 20-34's replacement), a55, a85 — every one a
    linear re-sum of the same eleven bands, the 15-19 band split into
    single years where a printed range cuts inside it."""
    if not age:
        return {}
    def b(k):
        return age.get(k) or 0.0
    tot = sum(b(k) for k in AGE_BAND_KEYS)
    if tot <= 0:
        return {}
    return {"a0018": round((b("0_4") + b("5_14") + AGE_0018_OF_1519 * b("15_19")) / tot, 4),
            "a1824": round((AGE_1824_OF_1519 * b("15_19") + b("20_24")) / tot, 4),
            "a1834": round((AGE_1824_OF_1519 * b("15_19") + b("20_24") + b("25_34")) / tot, 4),
            "a3554": round((b("35_44") + b("45_54")) / tot, 4),
            "a55": round((b("55_64") + b("65_74") + b("75_84") + b("85ov")) / tot, 4),
            "a75": round((b("75_84") + b("85ov")) / tot, 4),
            "a85": round(b("85ov") / tot, 4)}


# the Immigration lens's arrived-in-the-last-decade read (2026-11-12):
# the era print grids' arrival-band spans, the open first band marked
# None like ageMed's 85+ (interpolation there would fabricate a year).
# Keyed by grid shape — the labels describe themselves
_ARR_SPANS = {
    "bef41": (None, 1940), "41_50": (1941, 1950), "51_60": (1951, 1960),
    "61_70": (1961, 1970), "71_80": (1971, 1980), "81_90": (1981, 1990),
    "91_00": (1991, 2000), "01_10": (2001, 2010), "01_05": (2001, 2005), "06_11": (2006, 2011),
    "11_15": (2011, 2015), "16_21": (2016, 2021),
    "bef46": (None, 1945), "46_55": (1946, 1955), "56_65": (1956, 1965),
    "66_75": (1966, 1975), "76_85": (1976, 1985), "86_95": (1986, 1995),
    "96_05": (1996, 2005), "06_10": (2006, 2010), "11_16": (2011, 2016),
    "bef51": (None, 1950),
    "bef91": (None, 1990), "91_95": (1991, 1995),
    "96_00": (1996, 2000), "01_06": (2001, 2006), "01": (2001, 2001),
    "bef81": (None, 1980), "81_85": (1981, 1985),
    "86_90": (1986, 1990), "91_96": (1991, 1996),
}


def arr_decade(arrv, keys):
    """Share of the stated-arrival overseas-born who arrived in the
    census's own final ten years: the band keys whose whole span sits
    inside (censusYear-10, censusYear] summed over the band dict —
    the window rides each print's own edition, no hand year."""
    if not arrv:
        return None
    spans = [_ARR_SPANS.get(k) for k in keys]
    if any(s is None for s in spans):
        return None
    end = max(s[1] for s in spans)
    cut = end - 10
    r = sum((arrv.get(k) or 0.0) for k in keys
            if _ARR_SPANS[k][0] is not None and _ARR_SPANS[k][0] >= cut)
    tot = sum((arrv.get(k) or 0.0) for k in keys)
    return round(r / tot, 4) if tot > 0 else None


def arr_median(shares, keys):
    """Median year of arrival of a band-share dict: linear inside the
    median band like age_median's; None when the basis is empty or the
    median lands in the open first band (an open tail's year would be
    fabricated, never a read — the ageMed doctrine). The app computes
    pooled medians the same way through its arrMedian helper."""
    if not shares:
        return None
    spans = [_ARR_SPANS.get(k) for k in keys]
    if any(s is None for s in spans):
        return None
    tot = sum((shares.get(k) or 0.0) for k in keys)
    if tot <= 0:
        return None
    half, acc = tot / 2.0, 0.0
    for k, (lo, hi) in zip(keys, spans):
        m = shares.get(k) or 0.0
        if acc + m >= half:
            if lo is None or m <= 0:
                return None
            return lo + (hi + 1 - lo) * (half - acc) / m
        acc += m
    return None


def seifa_cells(sf):
    S = {}
    for ix in ("irsad", "irsd", "ier", "ieo"):
        c = sf.get(ix)
        if not c:
            continue
        p = c.get("pcti", c.get("pct"))
        S[ix] = {"v": c.get("value"), "pct": p, "dec": dec_of_pct(p)}
    return S


def demo_interp_of(dm, di):
    """The demo cells' counterpart of seifa_cells' pcti-before-pct: a
    store's demoI block interpolates the people lanes between the
    year's bracketing censuses to election day, and a lane null there
    falls back to the measured value for that lane (never a one-sided
    figure under the blend's label). persons/cov stay the measured
    side's — they're a pool weight and a coverage, not displayed
    census figures."""
    # A frame can provide the interpolated block without a direct
    # counterpart, as 1993 does, so use that rather than erase every lane.
    if not dm and not di:
        return None
    if not di:
        return dict(dm)
    m = dict(dm or {})
    for k, v in di.items():
        if k in ("persons", "cov"):
            continue
        if k in ("age", "rel", "ten", "anc", "ind", "occ", "mar"):
            # dict lanes fall back per option: a select option missing on
            # either census side shows the measured option's figure
            if v is not None:
                base = dict(m.get(k) or {})
                base.update({bk: bv for bk, bv in v.items()
                             if bv is not None})
                m[k] = base
            continue
        if v is not None:
            m[k] = v
    return m


# ---------------------------------------------------------------- history
def build_history():
    """per division NAME: [year, Labor 2PP, winner party, winner name]. The
    winner is the 2CP leader in the division TCP-flow product (2004's
    candidate file carries no Elected column, so the count decides)."""
    hist = collections.defaultdict(list)
    # The statistics-era frames join the same name-based history, including
    # when a later election's card shows the seat's earlier results.
    for hy in (1993, 1998):
        with open(SRC + f"/divs-{hy}.txt") as f:
            ds = {r['Division']: r for r in csv.DictReader(f, delimiter=';')}
        with open(SRC + f"/hcands-{hy}.txt") as f:
            for c in csv.DictReader(f, delimiter=';'):
                if c['Member'] != '#':
                    continue
                d = ds[c['Division']]
                a, co = int(d['ALP TPP Vote'] or 0), int(d['Coalition TPP Vote'] or 0)
                sur, _, given = c['Candidate'].partition(', ')
                hist[c['Division']].append([hy, round(100*a/(a+co), 2) if a+co else None,
                                           c['Party'] or 'IND', title_name(given, sur)])
    for hy in YEARS:
        tp = load_tppdiv(hy)
        tot = collections.defaultdict(collections.Counter)
        meta = {}
        for r in rows(tcpflow_path(hy)):
            d = int(r["DivisionID"])
            to = int(r["ToCandidateID"])
            tot[d][to] += int(r["TransferCount"])
            meta[(d, to)] = (r["ToCandidatePartyAb"] or "IND", title_name(r["ToCandidateGivenNm"], r["ToCandidateSurname"]), r["DivisionNm"])
        for d, c in tot.items():
            w = max(c, key=lambda k: c[k])
            ab, nm, dn = meta[(d, w)]
            t = tp.get(d)
            a2 = round(100 * t["alp"] / (t["alp"] + t["coa"]), 2) if t and t["alp"] + t["coa"] else None
            hist[dn].append([hy, a2, ab, nm])
    for v in hist.values():
        v.sort()
    return hist


# ---------------------------------------------------------------- 2001 baselines for 2004's swings
def load_2001():
    prim = collections.defaultdict(collections.Counter)
    with open(SRC + "/hcands-2001.txt", encoding="utf-8-sig") as f:
        for r in csv.DictReader(f, delimiter=";"):
            v = int(r["Vote"])
            b = bucket(r["Party"])
            prim[r["State"]][b] += v
            prim["AUS"][b] += v
    tpp = {}
    with open(REPO + "/atlas/data/all_elections_2PP_by_state.csv", encoding="utf-8-sig") as f:
        for r in csv.DictReader(f):
            if r["Year"] == "2001":
                tpp[r["State"]] = float(r["Labor_2PP_percent"])
    tpp["AUS"] = TPP2001_AUS
    names = set()
    with gzip.open(BOOTH + "/fpv/2001.csv.gz", "rt", encoding="utf-8-sig") as f:
        for r in csv.DictReader(f, delimiter=";"):
            names.add((r["Division"], norm_pp(r["Polling Place"])))
    return prim, tpp, names


def load_1998():
    """The 1998 federal election in the stats-pack era (load_2001's mirror):
    hcands-1998.txt for state primaries, the atlas 2PP-by-state CSV for
    per-state Labor 2PP, and fpv/1998.csv.gz for the place-continuity set
    (the era members sit under the same haul - README-haul-1983-2007.md)."""
    prim = collections.defaultdict(collections.Counter)
    with open(SRC + "/hcands-1998.txt", encoding="utf-8-sig") as f:
        for r in csv.DictReader(f, delimiter=";"):
            if r["Party"]:
                v = int(r["Vote"])
                b = bucket(r["Party"])
                prim[r["State"]][b] += v
                prim["AUS"][b] += v
    assert set(prim) - {"AUS"} == set(STATES), sorted(set(prim) - {"AUS"})
    tpp = {}
    with open(REPO + "/atlas/data/all_elections_2PP_by_state.csv", encoding="utf-8-sig") as f:
        for r in csv.DictReader(f):
            if r["State"] != "AUS" and r["Year"] == "1998":
                tpp[r["State"]] = float(r["Labor_2PP_percent"])
    tpp["AUS"] = TPP1998_AUS
    names98 = set()
    with gzip.open(BOOTH + "/fpv/1998.csv.gz", "rt", encoding="utf-8-sig") as f:
        for r in csv.DictReader(f, delimiter=";"):
            names98.add((r["Division"], norm_pp(r["Polling Place"])))
    return prim, tpp, names98


def load_1993():
    """The 1993 federal election, load_1998's mirror: hcands-1993.txt for
    state primaries, the same atlas 2PP-by-state CSV for per-state Labor
    2PP, and fpv/1993.csv.gz for the place-continuity set. National 2PP
    rides TPP1993_AUS (the certified division-summed figure from
    data/division-results.json; canonical polls.json prints 51.4)."""
    prim = collections.defaultdict(collections.Counter)
    with open(SRC + "/hcands-1993.txt", encoding="utf-8-sig") as f:
        for r in csv.DictReader(f, delimiter=";"):
            if r["Party"]:
                v = int(r["Vote"])
                b = bucket(r["Party"])
                prim[r["State"]][b] += v
                prim["AUS"][b] += v
    assert set(prim) - {"AUS"} == set(STATES), sorted(set(prim) - {"AUS"})
    tpp = {}
    with open(REPO + "/atlas/data/all_elections_2PP_by_state.csv", encoding="utf-8-sig") as f:
        for r in csv.DictReader(f):
            if r["State"] != "AUS" and r["Year"] == "1993":
                tpp[r["State"]] = float(r["Labor_2PP_percent"])
    tpp["AUS"] = TPP1993_AUS
    names93 = set()
    with gzip.open(BOOTH + "/fpv/1993.csv.gz", "rt", encoding="utf-8-sig") as f:
        for r in csv.DictReader(f, delimiter=";"):
            names93.add((r["Division"], norm_pp(r["Polling Place"])))
    return prim, tpp, names93


def build_year(year, hist, base2001):
    prev = PREV[year]
    divs = load_fpvvt(year)
    divs_prev = load_fpvvt(prev) if prev >= 2004 else None
    tppd = load_tppdiv(year)
    tppd_prev = load_tppdiv(prev) if prev >= 2004 else None
    dflow = load_division_flows(year)
    bfpv = load_booth_fpv(year)
    btpp = load_booth_tpp(year)
    btcf = load_booth_tcf(year)
    gpp = load_gpp(gpp_path(year))
    cls = json.load(open(REPO + "/data/division-classifications.json"))["elections"].get(str(year)) or {}
    # some elections have no division SEIFA block yet (1996's rides the
    # AURIN-eld homeland; the frame ships with seifa cells null)
    seifa = json.load(open(REPO + "/data/division-seifa-indexes.json"))["elections"].get(str(year)) or {}
    bseifa = {(b["divId"], b["boothId"]): b for b in json.load(open(REPO + f"/data/booth-seifa-{year}.json"))["booths"]}
    vpath = REPO + f"/data/booth-seifa-voter-{year}.json"
    vstore = json.load(open(vpath)) if os.path.exists(vpath) else None
    census_basis = "voter"
    if vstore is None:
        # 2004-2013 predate the AEC's Votes-by-SA1 product, so no voter
        # footprint exists: read the venue-proxy store instead — a booth's
        # figures are the census area its premises stand in (2001 census
        # CD at 2004, 2006 census CD at 2007/2010, 2011 census SA1 at
        # 2013), a seat's the exact census sum over its areas (real
        # headcounts, never vote-weighted pseudo-populations)
        p = REPO + f"/data/booth-demo-{year}.json"
        if os.path.exists(p):
            vstore = json.load(open(p))
            census_basis = "venue"
    bvoter = {(b["divId"], b["boothId"]): b for b in vstore["booths"]} if vstore else {}
    # None-when-absent (the stats builder's convention since the SEIFA-90s
    # arc): an era frame with no such lane emits null keys, never empty
    # menus (the read side treats both identically; the absent-lens signal
    # stays truthful). The 2026-10-31 lanes arc's own anckeys keeps refu's
    # [] default by design — every frame rides an ancestry row.
    cobkeys = (vstore.get("cobKeys") or None) if vstore else None
    relkeys = (vstore.get("relKeys") or None) if vstore else None
    tenkeys = (vstore.get("tenKeys") or None) if vstore else None
    anckeys = vstore.get("ancKeys", []) if vstore else []
    # the Industry picker's division ids for this frame — the GCP-era
    # stores' ANZSIC-2006 nineteen (the 2026-11-11 arc); the 2004
    # frame's store prints the ANZSIC-1993 seventeen of B 26B and rides
    # that list itself, so the frame's own list is always the read —
    # like every select lane, the app copies it verbatim onto the menu
    indkeys = vstore.get("indKeys", []) if vstore else []
    # the Occupation classes (2026-11-19): the 2021-census voter stores
    # alone print occKeys; None elsewhere keeps the menu entry off
    occkeys = (vstore.get("occKeys") or None) if vstore else None
    # the Marital status select menu's five options (2026-11-11;
    # None-when-absent like the other era-gated lanes)
    markeys = (vstore.get("marKeys") or None) if vstore else None
    # the Immigration arrival lanes' own grid keys (2026-11-12 arc) —
    # empty where the frame's print family never carried the lanes
    # (the '91-side frames; the GCP-era arcs carry them throughout)
    arrkeys = vstore.get("arrKeys", []) if vstore else []
    # the previous election's ordinary first preferences at each polling
    # place, summed to the family's shares — the same-place read every booth's
    # primary-change number (and the booth card's change column) reads off
    prev_fp = None
    if divs_prev is not None:
        fam_of = {c["cid"]: c["b"] for e in divs_prev.values() for c in e["cands"]}
        bfpv_prev = load_booth_fpv(prev)
        by_pp = collections.defaultdict(dict)
        for (d, pp), b in bfpv_prev.items():
            by_pp[pp][d] = b
        dup = {pp for pp, ds in by_pp.items() if len(ds) > 1}
        assert not dup, f"{prev}: polling-place ids stand in more than one division ({sorted(dup)[:5]})"
        prev_fp = {}
        for pp, ds in by_pp.items():
            b = next(iter(ds.values()))
            fam = collections.Counter()
            for cid, n in b["votes"].items():
                fam[fam_of[cid]] += n
            tot = sum(fam.values())
            if tot:
                prev_fp[pp] = {k: round(100 * fam[k] / tot, 2) for k in BUCKETS}

    # ---- recompose: booth ordinary FPV must sum to the division oracle ----
    sums = collections.defaultdict(collections.Counter)
    for (d, pp), b in bfpv.items():
        for cid, n in b["votes"].items():
            sums[d][cid] += n
        sums[d][999] += b["inf"]
    bad = sum(1 for d, e in divs.items() for c in e["cands"] if sums[d][c["cid"]] != c["ord"])
    bad += sum(1 for d, e in divs.items() if sums[d][999] != e["inf"]["ord"])
    assert bad == 0, f"{year}: {bad} booth/division ordinary-vote mismatches"

    # ---- the winner: the 2CP leader (2004 has no Elected column) ----
    for d, e in divs.items():
        fl = dflow[d]
        tcp = {cid: fl["own"].get(cid, 0) + sum(t.get(cid, 0) for t in fl["flow"].values()) for cid in fl["pair"]}
        w = max(tcp, key=lambda k: tcp[k])
        for c in e["cands"]:
            if year == 2004:
                c["el"] = c["cid"] == w
            elif c["el"] != (c["cid"] == w):
                raise SystemExit(f"{year} {e['name']}: Elected flag disagrees with the count")

    # ---- SEIFA decile cut points (venue store) to place voter-footprint scores ----
    cuts = {}
    for ix in ("irsad", "irsd", "ier", "ieo"):
        lo = collections.defaultdict(list)
        for b in bseifa.values():
            s = b.get("seifa")
            if s and s.get(ix) is not None and (s.get("dec") or {}).get(ix):
                lo[s["dec"][ix]].append(s[ix])
        cuts[ix] = [round((max(lo[k]) + min(lo[k + 1])) / 2, 1) for k in range(1, 10)] if all(lo[k] for k in range(1, 11)) else None

    def dec_of(ix, score):
        if score is None or not cuts[ix]:
            return None
        return 1 + sum(1 for c in cuts[ix] if score >= c)

    # early-voting-centre share of ordinary votes (booth type 5 = PPVC)
    ppvc = collections.Counter()
    for (bd, pp), b in bfpv.items():
        if gpp.get((bd, pp), {}).get("type") == 5:
            ppvc[bd] += sum(b["votes"].values())  # formal, as every other pile in vt is

    D = []
    div_index = {}
    # the national-age marker pools in flight beside the divisions: the
    # pool weight times each band share — ageCuts' national line down
    # at the out assembly, same pooling the legend pools use elsewhere
    age_bands_w = [0.0, [0.0] * len(AGE_BANDS)]
    for d, e in divs.items():
        name = e["name"]
        fl = dflow[d]
        pair = fl["pair"]
        cidx = {c["cid"]: i for i, c in enumerate(e["cands"])}
        tcp = {cid: fl["own"].get(cid, 0) + sum(t.get(cid, 0) for t in fl["flow"].values()) for cid in pair}
        flows = [[cidx[fr], t.get(pair[0], 0), t.get(pair[1], 0)] for fr, t in fl["flow"].items() if fr in cidx]
        tp = tppd[d]
        cl = cls.get(name) or {}
        vt = e["types"]
        rec = {
            "id": d, "n": name, "st": e["st"],
            "cls": cl.get("classification"),
            "c": [[c["n"], c["ab"], c["pn"], c["b"], c["v"], c["sw"], 1 if c["el"] else 0, 1 if c["sit"] else 0] for c in e["cands"]],
            "inf": e["inf"]["tot"],
            "vt": {"ord": vt["ord"], "pre": vt["pre"], "post": vt["post"], "abs": vt["abs"], "prov": vt["prov"], "ppvc": ppvc[d]},
            "tcp": [[cidx[pair[0]], tcp[pair[0]]], [cidx[pair[1]], tcp[pair[1]]]],
            "fl": flows,
            "tpp": [tp["alp"], tp["coa"], tp["sw"]],
            "seifa": seifa_cells(seifa.get(name) or {}),
            "h": hist.get(name, []),
        }
        if vstore:
            dd = next((x for x in vstore.get("divisions", []) if x.get("div") == name), None)
            dm = demo_interp_of(dd, (dd or {}).get("demoI"))
            dc = demo_cells(dm)
            if dm:
                # the Immigration arrival reads (2026-11-12): the
                # share-of-last-decade and the median-year read are
                # computed from the packed band dicts like the
                # income/age lanes before them; the open first band
                # holds the '06-print-grid frames' medians away (the
                # read reports null there, never a fabricated year)
                arrv = dm.get("arrv")
                if isinstance(arrv, dict) and arrkeys:
                    dm["arr10"] = arr_decade(arrv, arrkeys)
                    dm["arrMed"] = arr_median(arrv, arrkeys)
                if isinstance(dm.get("prof"), dict) and dm["prof"].get("limited") is not None:
                    dm["engpoor"] = dm["prof"]["limited"]
            if dc:
                # p: the store's pool weight — vote-weighted pseudo-population
                # on the voter store, real census headcount on the venue proxy.
                # The income shares are per-adult (they ride as cells 6/7);
                # medIncWeekly is the household-basis band-interpolated median
                # — medians don't pool, so it never joins a state aggregate
                rec["demo"] = {"lang": dc[0], "a65": dc[1], "a2034": dc[2], "fborn": dc[3], "uni": dc[4], "blue": dc[5], "p": dd["persons"],
                               "loinc": dc[6], "hiinc": dc[7], "hiqinc": dc[17], "medIncWeekly": dm.get("incMed"), "ageMed": age_median(dm.get("age")),
                               **age_shares(dm.get("age")), "cob": dd.get("cob"),
                               "y12": dc[8], "y10less": dc[9], "atsci": dc[10], "u15": dc[11], "onepar": dc[12],
                               "pt": dc[13], "noncit": dc[14], "bigfam": dc[15], "hl": dc[16],
                               "unemp": dc[18], "uny": dc[19],
                               "rel": (dm or {}).get("rel"), "ten": (dm or {}).get("ten"),
                               "anc": (dm or {}).get("anc"),
                               "ind": (dm or {}).get("ind"),
                               "occ": (dm or {}).get("occ"),
                               "mar": (dm or {}).get("mar"),
                               "arrv": (dm or {}).get("arrv"),
                               "arr10": (dm or {}).get("arr10"),
                               "arrMed": (dm or {}).get("arrMed"),
                               "engpoor": (dm or {}).get("engpoor"),
                               "prof": (dm or {}).get("prof")}
                if dm.get("age") and dm.get("persons"):
                    age_bands_w[0] += dm["persons"]
                    for i, k in enumerate(AGE_BAND_KEYS):
                        age_bands_w[1][i] += dm["persons"] * (dm["age"].get(k) or 0.0)
        div_index[d] = len(D)
        D.append(rec)

    # ---- booths ----
    B = collections.defaultdict(list)
    n_coords = 0
    for (d, pp), b in bfpv.items():
        e = divs[d]
        cidx = {c["cid"]: i for i, c in enumerate(e["cands"])}
        g = gpp.get((d, pp)) or {}
        sv = bseifa.get((d, pp)) or {}
        lat = sv.get("lat", g.get("lat"))
        lon = sv.get("lon", g.get("lon"))
        if lat in (0, None) or lon in (0, None):
            lat = lon = None
        else:
            n_coords += 1
        votes = [b["votes"].get(c["cid"], 0) for c in e["cands"]]
        t = btpp.get((d, pp))
        f = btcf.get((d, pp))
        tcp = flows = None
        if f:
            pair = dflow[d]["pair"]
            tc = {cid: f["own"].get(cid, 0) + sum(x.get(cid, 0) for x in f["flow"].values()) for cid in pair}
            tcp = [tc[pair[0]], tc[pair[1]]]
            flows = [[cidx[fr], x.get(pair[0], 0), x.get(pair[1], 0)] for fr, x in f["flow"].items() if fr in cidx]
        seif = sv.get("seifa") or {}
        dec = (seif.get("dec") or {}) if seif else {}
        vs = (bvoter.get((d, pp)) or {}).get("seifa") or {}
        B["d"].append(div_index[d])
        B["id"].append(pp)
        if prev_fp is not None:
            B["prevFp"].append(prev_fp.get(pp))
        B["n"].append(b["name"])
        B["ty"].append(g.get("type", 0))
        B["prem"].append(g.get("prem", ""))
        B["sub"].append(g.get("sub", ""))
        B["pc"].append(g.get("pc", ""))
        B["lat"].append(round(lat, 5) if lat is not None else None)
        B["lon"].append(round(lon, 5) if lon is not None else None)
        B["v"].append(votes)
        B["inf"].append(b["inf"])
        B["tpp"].append([t["alp"], t["coa"], t["sw"]] if t else None)
        B["tcp"].append(tcp)
        B["fl"].append(flows)
        B["dec"].append([dec.get("irsad"), dec.get("irsd"), dec.get("ier"), dec.get("ieo")] if dec else None)
        B["vdec"].append([dec_of(ix, vs.get(ix)) for ix in ("irsad", "irsd", "ier", "ieo")] if vs else None)
        bv = bvoter.get((d, pp)) or {}
        # the demo row blends like the SEIFA lanes (people-interp block
        # per-lane-preferred); the cob row rides the MEASURED demo only
        # (the birthplace lane never joins the blend: the 2006/2011
        # editions don't print England/Scotland and a union-read from
        # one census edition could never keep the sub-view copy exact) —
        # a partially-null census block's cob is withheld with it, so
        # the booth "no census figures" copy and the birthplace view
        # agree on which booths carry census people figures
        dmd = bv.get("demo")
        dcrow = demo_cells(demo_interp_of(dmd, bv.get("demoI")))
        B["demo"].append(dcrow)
        B["cob"].append(cob_cells(dmd, cobkeys) if dcrow else None)
        # the Religion and Housing-tenure menu rows blend per option like
        # the age bands — interp possible only inside their stores (each
        # edition covers all options), so no measured-only doctrine needed
        dirow = demo_interp_of(dmd, bv.get("demoI"))
        B["rel"].append(select_cells(dirow, "rel", relkeys) if dcrow else None)
        B["ten"].append(select_cells(dirow, "ten", tenkeys) if dcrow else None)
        B["anc"].append(select_cells(dirow, "anc", anckeys) if dcrow else None)
        # the Industry picker menu rows blend per option inside their
        # stores like Religion's (interp possible only where the side
        # prints the key — the 2001→2006 blend's era-only keys stay
        # null on the other side's read, like every one-sided lane)
        B["ind"].append(select_cells(dirow, "ind", indkeys) if dcrow else None)
        # the Occupation classes ride the measured 2021 block (one-sided
        # interp blocks print occ null, so a demoI read falls back per
        # option to the measured figure like every select lane)
        B["occ"].append(select_cells(dirow, "occ", occkeys) if dcrow and occkeys else None)
        # the Marital status menu rows ride the same per-option blend
        # doctrine (every side that covers it covers all five options)
        B["mar"].append(select_cells(dirow, "mar", markeys) if dcrow else None)
        # the household-median lane is dollars, not a share, so it never
        # joins the demo cell tuple: a parallel lane, interp per the
        # nearest-side convention like the rest of the dollar figures;
        # a no-census block withholds it like the cob row
        B["medinc"].append(dirow.get("incMed") if dcrow else None)
        # the Age family rides the same doctrine in parallel lanes off
        # the packed age dicts: median in years (never a share) and the
        # seven share views as fractions, like the second menu rows
        agev = age_shares(dirow.get("age")) if dcrow else {}
        B["ageMed"].append(age_median(dirow.get("age")) if dcrow else None)
        for ak in AGE_SHARE_KEYS:
            B[ak].append(agev.get(ak))

    if not any(B["demo"]):
        del B["demo"]  # the year's store didn't exist (pre-2004, absent
        # venue rows untouched — the people floor is the 2004 election)
    if not any(B["cob"]):
        del B["cob"]
    if not any(B["rel"]):
        del B["rel"]
    if not any(B["ten"]):
        del B["ten"]
    if not any(B["anc"]):
        del B["anc"]
    if not any(B["ind"]):
        del B["ind"]
    if not any(B["occ"]):
        del B["occ"]
    if not any(B["mar"]):
        del B["mar"]
    if not any(B["medinc"]):
        del B["medinc"]
    for k in ("ageMed",) + AGE_SHARE_KEYS:
        if not any(B[k]):
            del B[k]

    # ---- state + national aggregates (all vote types) ----
    def agg(st):
        ds = [e for e in divs.values() if st == "AUS" or e["st"] == st]
        prim = collections.Counter()
        formal = inf = 0
        for e in ds:
            for c in e["cands"]:
                prim[c["b"]] += c["v"]
                formal += c["v"]
            inf += e["inf"]["tot"]
        tp = [x for x in tppd.values() if st == "AUS" or x["st"] == st]
        alp = sum(x["alp"] for x in tp)
        coa = sum(x["coa"] for x in tp)
        if divs_prev is not None:
            pds = [e for e in divs_prev.values() if st == "AUS" or e["st"] == st]
            pprim = collections.Counter()
            pformal = 0
            for e in pds:
                for c in e["cands"]:
                    pprim[c["b"]] += c["v"]
                    pformal += c["v"]
            ptp = [x for x in tppd_prev.values() if st == "AUS" or x["st"] == st]
            palp = sum(x["alp"] for x in ptp)
            pcoa = sum(x["coa"] for x in ptp)
            p2 = 100 * palp / (palp + pcoa)
        else:
            pprim = base2001[0][st]
            pformal = sum(pprim.values())
            p2 = base2001[1][st]
        seats = collections.Counter()
        for e in ds:
            w = next(c for c in e["cands"] if c["el"])
            seats[w["ab"]] += 1
        return {"prim": {k: prim[k] for k in BUCKETS}, "pprim": {k: pprim[k] for k in BUCKETS},
                "formal": formal, "pformal": pformal, "inf": inf,
                "tpp": [alp, coa, round(100 * alp / (alp + coa) - p2, 2)], "seats": dict(seats)}

    A = {st: agg(st) for st in ["AUS"] + STATES}
    # the national household median per census epoch rides incomeCuts so
    # the income lens's median spectrum can mark the country line; interp
    # years pin it to the nearest census side like every dollar figure
    incuts = (vstore.get("incomeCutsI") or vstore.get("incomeCuts")) if vstore else None
    if incuts is not None:
        incuts = dict(incuts)
        cnts = vstore.get("counts") or {}
        natrec = next((n for n in ((cnts.get("demoI") or {}).get("national"),
                                  (cnts.get("demo") or {}).get("national"),
                                  cnts.get("national"))
                       if n and n.get("incMed") is not None), None)
        if natrec is not None:
            incuts["medWeekly"] = natrec["incMed"]
    # the national-age marker beside it: the pool-weighted share of the
    # pooled band histogram is a share of every voter-weighted seat, and
    # its median is the legend's Australia line for the Age family
    agecuts = None
    if age_bands_w[0] > 0:
        nat_age = {k: age_bands_w[1][i] / age_bands_w[0] for i, k in enumerate(AGE_BAND_KEYS)}
        agecuts = {"medAge": age_median(nat_age), **age_shares(nat_age),
                   "basis": "pool-weighted share of the packed census age bands over every seat"}
    out = {"year": year, "event": EVENT.get(year) or None, "date": DATE[year], "prev": prev, "speaker": SPEAKER[year],
           "agg": A, "divs": D, "booths": B, "seifaCuts": cuts,
           # what a demo row describes: where voters live (2016+) vs the
           # venue's own census neighbourhood (2013) — null when no lane
           "demoBasis": census_basis if vstore else None,
           # the income lanes' own definitions (national low cut in
           # weekly dollars, top-band edge and epoch year) from the
           # store that year read — verbatim, so the app's copy always
           # names the same cuts the numbers were built on. interp years
           # carry incomeCutsI: the nearest census side's dollar epoch,
           # both sides' cuts under sides
           "incomeCuts": incuts,
           # the Age family's national-age marker: pool-weighted median
           # and the share views' national reads from the pooled bands;
           # null on frames whose stores carry no age dicts (the state
           # frames' GCP lanes today)
           "ageCuts": agecuts,
           # the birthplace-country sub-view country order the B["cob"]
           # rows and rec.demo.cob dicts follow (10 keys from 2016 /
           # the state frames' GCP basis, 8 on the 2006/2011
           # venue-proxy editions — England/Scotland unreadable there)
           "cobKeys": cobkeys,
           # the Religion and Housing-tenure select menus' option orders
           # (B["rel"]/B["ten"] rows and rec.demo.rel/ten dicts follow;
           # identical across the whole census era)
           "relKeys": relkeys,
           "tenKeys": tenkeys,
           # the Ancestry select menu's twelve options (B["anc"] rows +
           # rec.demo.anc dicts follow; the 2026-10-31 lanes arc)
           "ancKeys": anckeys if vstore else None,
           # the Industry picker's nineteen ANZSIC-2006 divisions
           # (B["ind"] rows + rec.demo.ind dicts follow; the 2026-11-11
           # arc — 17 division ids on the 2001-print stores like every
           # select lane's own-era order)
           "indKeys": indkeys if vstore else None,
           # the Occupation classes' seven keys (B["occ"] rows +
           # rec.demo.occ dicts follow; 2021-census voter stores only)
           "occKeys": occkeys if vstore else None,
           # the Marital status select menu's five options, B["mar"] rows
           # and rec.demo.mar dicts follow (2026-11-11)
           "marKeys": markeys if vstore else None,
           # the Immigration lens's arrival lanes (2026-11-12): the
           # frame's OWN census print grid (this store's era's arrv
           # band keys) beside the proficiency pair — never carried to
           # a res file whose stores never print them (the '91-hole
           # frames and any forecast-era frame)
           "arrKeys": (vstore.get("arrKeys") if vstore else None),
           "profKeys": (vstore.get("profKeys")
                        if vstore else None)}
    # Older federal frames publish no Occupation menu, not a null index.
    if not occkeys:
        out.pop("occKeys", None)
    if vstore and vstore.get("demoInterp"):
        # the people-interp blend record (f, c0/c1, nearestSide,
        # nullRule) on interpolated years; the app's demo copy reads
        # "interpolated between censuses to election day" from it
        out["demoInterp"] = vstore["demoInterp"]
    names = {x["n"] for x in D}
    assert SPEAKER[year] in names, f"{year}: speaker seat {SPEAKER[year]} not in the House"
    if year == 1996:
        from historical_booth_locations import apply_locations
        apply_locations(out)
        n_coords = sum(x is not None for x in B["lat"])
    p = os.path.join(OUT, f"data-{year}.json")
    with open(p, "w") as f:
        json.dump(out, f, separators=(",", ":"), ensure_ascii=False)
    fp_join = sum(1 for x in (B.get("prevFp") or []) if x is not None)
    print(year, "divisions", len(D), "booths", len(B["id"]), "with coords", n_coords, ",", fp_join, "fp-joined" if prev_fp is not None else "", "->", os.path.getsize(p), "bytes",
          "| 2PP", round(100 * A["AUS"]["tpp"][0] / (A["AUS"]["tpp"][0] + A["AUS"]["tpp"][1]), 2), "swing", A["AUS"]["tpp"][2],
          "| informal", round(100 * A["AUS"]["inf"] / (A["AUS"]["inf"] + A["AUS"]["formal"]), 2))
    return out


# ---------------------------------------------------------------- the Farrer by-election (event 31633)
def build_farrer(y2025):
    def frows(name):
        return rows(os.path.join(FARRER, name + ".gz"))
    cand_rows = frows("HouseCandidatesDownload-31633.csv")
    fp = frows("HouseStateFirstPrefsByPollingPlaceDownload-31633-NSW.csv")
    tcf = frows("HouseTcpFlowByPPDownload-31633-NSW.csv")
    dop = frows("HouseDopByPPDownload-31633-NSW.csv")
    gpp = load_gpp(os.path.join(FARRER, "GeneralPollingPlacesDownload-31633.csv.gz"))

    # candidates in ballot order (the FP file carries the ballot position)
    bp = {}
    for r in fp:
        if int(r["CandidateID"]) != 999:
            bp[int(r["CandidateID"])] = int(r["BallotPosition"])
    cands = []
    for r in cand_rows:
        cid = int(r["CandidateID"])
        cands.append({"cid": cid, "bp": bp[cid], "n": title_name(r["GivenNm"], r["Surname"]), "ab": r["PartyAb"] or "IND",
                      "pn": r["PartyNm"] or "Independent", "b": bucket(r["PartyAb"]), "el": r["Elected"] == "Y"})
    cands.sort(key=lambda c: c["bp"])
    cidx = {c["cid"]: i for i, c in enumerate(cands)}

    # every pile's first preferences (ordinary booths + declaration piles) from the DOP's count 0
    total = collections.Counter()
    by_pp_count0 = collections.defaultdict(collections.Counter)
    for r in dop:
        if r["CountNum"] == "0" and r["CalculationType"] == "Preference Count":
            total[int(r["CandidateId"])] += int(r["CalculationValue"])
            by_pp_count0[(int(r["PPId"]), r["PPNm"])][int(r["CandidateId"])] += int(r["CalculationValue"])
    # booths: ordinary first preferences and informal
    booths = collections.OrderedDict()
    for r in fp:
        pp = int(r["PollingPlaceID"])
        e = booths.setdefault(pp, {"name": r["PollingPlace"], "votes": {}, "inf": 0, "sw": {}})
        cid = int(r["CandidateID"])
        n = int(r["OrdinaryVotes"])
        if cid == 999:
            e["inf"] = n
        else:
            e["votes"][cid] = n
    # recompose: the booths' ordinary piles must equal the DOP's per-booth count 0
    for pp, e in booths.items():
        dk = next((k for k in by_pp_count0 if k[0] == pp), None)
        assert dk is not None and all(by_pp_count0[dk][cid] == n for cid, n in e["votes"].items()), f"Farrer booth {pp} disagrees with the DOP"
    # flows: TCF by polling place (PPId 0 = declaration piles, which still count toward the division)
    pair = []
    own = collections.Counter()
    flow = collections.defaultdict(collections.Counter)
    bt = collections.defaultdict(lambda: {"own": collections.Counter(), "flow": collections.defaultdict(collections.Counter)})
    for r in tcf:
        to = int(r["ToCandidateId"])
        fr = int(r["FromCandidateId"])
        n = int(r["TransferCount"])
        pp = int(r["PPId"])
        if to not in pair:
            pair.append(to)
        if fr == 0:
            own[to] += n
            if pp:
                bt[pp]["own"][to] += n
        else:
            flow[fr][to] += n
            if pp:
                bt[pp]["flow"][fr][to] += n
    assert len(pair) == 2
    tcp = {cid: own[cid] + sum(t[cid] for t in flow.values()) for cid in pair}
    # informal: the declaration piles' informal ballots are not in the booth file, so the
    # division's total is the AEC's final 7,599 (turnout 108,885 less 101,286 formal)
    formal = sum(total.values())
    inf_booths = sum(e["inf"] for e in booths.values())

    # 2025 at the same booths (by polling place ID) for primary swings by party
    prev_div = next(x for x in y2025["divs"] if x["n"] == "Farrer")
    pi = y2025["divs"].index(prev_div)
    B25 = y2025["booths"]
    prev_b = {}
    for j in range(len(B25["id"])):
        if B25["d"][j] == pi:
            prev_b[B25["id"][j]] = j

    D = {
        "id": 118, "n": "Farrer", "st": "NSW", "cls": prev_div["cls"],
        "c": [[c["n"], c["ab"], c["pn"], c["b"], total[c["cid"]], None, 1 if c["el"] else 0, 0] for c in cands],
        "inf": None,
        "tcp": [[cidx[pair[0]], tcp[pair[0]]], [cidx[pair[1]], tcp[pair[1]]]],
        "fl": [[cidx[fr], t[pair[0]], t[pair[1]]] for fr, t in flow.items()],
        "tpp": None,
        "seifa": prev_div["seifa"],
        "demo": prev_div.get("demo"),
        "h": prev_div["h"] + [[2026, None, next(c["ab"] for c in cands if c["el"]), next(c["n"] for c in cands if c["el"]), "by"]],
    }
    # booth columns, the 2025 store's SEIFA deciles carried by polling place ID where the place returns
    Bb = collections.defaultdict(list)
    for pp, e in booths.items():
        g = gpp.get((118, pp)) or {}
        lat, lon = g.get("lat"), g.get("lon")
        if lat in (0, None) or lon in (0, None):
            lat = lon = None
        f = bt.get(pp)
        btcp = bfl = None
        if f:
            tc = {cid: f["own"][cid] + sum(x[cid] for x in f["flow"].values()) for cid in pair}
            btcp = [tc[pair[0]], tc[pair[1]]]
            bfl = [[cidx[fr], x[pair[0]], x[pair[1]]] for fr, x in f["flow"].items()]
        j25 = prev_b.get(pp)
        Bb["d"].append(0)
        Bb["id"].append(pp)
        Bb["n"].append(e["name"])
        Bb["ty"].append(g.get("type", 0))
        Bb["prem"].append(g.get("prem", ""))
        Bb["sub"].append(g.get("sub", ""))
        Bb["pc"].append(g.get("pc", ""))
        Bb["lat"].append(round(lat, 5) if lat is not None else None)
        Bb["lon"].append(round(lon, 5) if lon is not None else None)
        Bb["v"].append([e["votes"].get(c["cid"], 0) for c in cands])
        Bb["inf"].append(e["inf"])
        Bb["tpp"].append(None)
        Bb["tcp"].append(btcp)
        Bb["fl"].append(bfl)
        Bb["dec"].append(B25["dec"][j25] if j25 is not None else None)
        Bb["vdec"].append(B25["vdec"][j25] if j25 is not None else None)
        Bb["demo"].append(B25["demo"][j25] if j25 is not None else None)
        Bb["cob"].append(B25["cob"][j25] if j25 is not None else None)
        Bb["prev"].append(j25)  # index into the 2025 booths, for swings at the same place
    print("Farrer by-election: formal", formal, "booth informal", inf_booths, "2CP",
          {cands[cidx[c]]["n"]: tcp[c] for c in pair}, "booths", len(booths))
    return {"div": D, "booths": Bb, "formal": formal, "informal": 7599, "enrolment": 124447, "turnout": 108885}


def main():
    os.makedirs(OUT, exist_ok=True)
    hist = build_history()
    # stats-era base lanes for previous-election comparisons below the VTR
    # era: 2001 the existing lane, 1998 its mirror for the 2001 frame
    base_by_prev = {1993: load_1993(), 1998: load_1998(), 2001: load_2001()}
    out = {}
    for y in YEARS:
        out[y] = build_year(y, hist, base_by_prev.get(PREV[y], base_by_prev[2001]))
    far = build_farrer(out[2025])
    now = {
        "asOf": "2026-10-25",
        # every change in the House since the 2025 election (dates: AEC, APH, the parties)
        "changes": [
            {"div": "New England", "date": "2025-11-27", "kind": "left", "who": "Barnaby Joyce", "from": "NP", "to": "IND",
             "text": "Barnaby Joyce left the Nationals to sit as an independent"},
            {"div": "New England", "date": "2025-12-08", "kind": "joined", "who": "Barnaby Joyce", "from": "IND", "to": "ON",
             "text": "Barnaby Joyce joined One Nation"},
            {"div": "Farrer", "date": "2026-02-27", "kind": "resigned", "who": "Sussan Ley", "from": "LP", "to": None,
             "text": "Sussan Ley resigned from Parliament"},
            {"div": "Farrer", "date": "2026-05-09", "kind": "by-election", "who": "David Farley", "from": None, "to": "ON",
             "text": "David Farley won the by-election for One Nation"},
            {"div": "Wentworth", "date": "2026-06-25", "kind": "founded", "who": "Allegra Spender", "from": "IND", "to": "CSA",
             "text": "Allegra Spender co-founded Community Strong Australia"},
            {"div": "Warringah", "date": "2026-06-25", "kind": "founded", "who": "Zali Steggall", "from": "IND", "to": "CSA",
             "text": "Zali Steggall co-founded Community Strong Australia"},
        ],
        # every change in the Senate since the 2025 election (dates: APH Parliamentary Handbook's
        # casual-vacancies list and the members' own announcements, verified 2026-11-26)
        "senChanges": [
            {"date": "2025-05-08", "kind": "joined", "who": "Jacinta Nampijinpa Price", "st": "NT", "to": "LP",
             "text": "Jacinta Nampijinpa Price moved from the Nationals to the Liberal party room"},
            {"date": "2025-05-27", "kind": "replaced", "who": "Josh Dolega", "st": "TAS", "to": "ALP", "replaces": "Anne Urquhart",
             "text": "Josh Dolega joined Labor in the Senate, replacing Anne Urquhart"},
            {"date": "2025-06-02", "kind": "left", "who": "Dorinda Cox", "st": "WA", "from": "GRN", "to": "ALP",
             "text": "Dorinda Cox left the Greens for Labor"},
            {"date": "2025-09-18", "kind": "replaced", "who": "Sean Bell", "st": "NSW", "to": "ON", "replaces": "Warwick Stacey",
             "text": "Sean Bell replaced Warwick Stacey for One Nation"},
            {"date": "2026-05-14", "kind": "joined", "who": "Tammy Tyrrell", "st": "TAS", "to": "ALP",
             "text": "Tammy Tyrrell, an ex-Lambie independent, joined Labor"},
            {"date": "2026-08-13", "kind": "replaced", "who": "Chris Gatenby", "st": "TAS", "to": "LP", "replaces": "Wendy Askew",
             "text": "Chris Gatenby replaced Wendy Askew for the Liberals"},
            {"date": "2026-08-20", "kind": "replaced", "who": "Vanessa Bleyer", "st": "TAS", "to": "GRN", "replaces": "Peter Whish-Wilson",
             "text": "Vanessa Bleyer replaced Peter Whish-Wilson for the Greens"},
            {"date": "2026-11-26", "kind": "left", "who": "Leah Blyth", "st": "SA", "from": "LP", "to": "ON",
             "text": "Leah Blyth left the Liberals for One Nation"},
        ],
        # who holds each changed seat today
        "holders": {"New England": {"n": "Barnaby Joyce", "ab": "ON"}, "Farrer": {"n": "David Farley", "ab": "ON"},
                    "Wentworth": {"n": "Allegra Spender", "ab": "CSA"}, "Warringah": {"n": "Zali Steggall", "ab": "CSA"}},
        "byelections": {"Farrer": {"date": "2026-05-09", "event": 31633, **far}},
    }
    p = os.path.join(OUT, "data-now.json")
    with open(p, "w") as f:
        json.dump(now, f, separators=(",", ":"), ensure_ascii=False)
    print("now ->", os.path.getsize(p), "bytes")


if __name__ == "__main__":
    main()
