"""extract-all.py – every question in the Australian Election Study
integrated file 1967–2025 (v1, general release), as weighted distributions by
wave, by House first-preference vote and by the site's standard groups.

Input: 2_aes67to25_integrated_general_v1.dta (ADA, licensed – NOT committed;
only these derived tables are). Needs pandas (/usr/bin/python3, no -I) and
inventory.json (run inventory.py first, it carries the value labels):

    /usr/bin/python3 extract-all.py <integrated .dta>

Output: data/aes-all/index.json + data/aes-all/<variable>.json.

Rules
  - Valid answers are the positive codes, and 0 where the file gives 0 a meaning:
    "Not selected", "No", the bottom of a 0-10 scale (see ZERO). Negative codes (-9 not asked, -8
    changed format, -7 does not apply, -4 blank … -1 missing) are out of every
    base; a wave counts as "asked" only if it has valid answers.
  - Weight is `weight` (> 0), exactly as aes-groups/extract-aes-groups.py:
    waves where the release carries 1.0 for everyone are unweighted.
  - Categorical (≤ 30 distinct valid codes or value-labelled): percent of
    valid answers per code, one decimal, in `codes` order. Continuous: weighted
    mean and quartiles. `n` is the unweighted valid respondents in the cut.
  - Vote = vthor coded as extract-aes-groups (lnp = Liberal+National). Cuts use
    that script's groupings (age, generation, education, housing, working,
    state); a cut a wave cannot support is absent, never empty.
  - Tick boxes (0 "Not selected", 1 "Selected"): respondents who skipped the whole list are out of its
    base, the "item skipped" boxes themselves are not questions, and a wave that put the list to fewer
    than half its respondents is left out, because its base is not the other waves' base. The parties
    that made contact are asked of people who were contacted: that is the base at every election.
  - No cell is suppressed: read the n.
  - design-effects.json: by wave and cut, how many times the weights inflate a share's variance (Kish,
    n x sum of w squared / the square of sum of w). A cut that is absent has equal weights: 1.
"""
import json, os, sys
import numpy as np
import pandas as pd

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
OUT = os.path.join(REPO, "data/aes-all")


class g:
    """The standard groups. They were read from aes-groups/extract-aes-groups.py, which was never
    committed; these definitions reproduce every published cell (checked 23 Dec 2026)."""
    KEYS = ["alp", "lnp", "onp", "grn", "oth"]
    VOTE = {1: "lnp", 2: "alp", 3: "lnp", 4: "oth", 5: "grn", 6: "onp", 7: "oth", 8: "oth", 11: "oth", 19: "oth"}
    EDU = {1: "Year 12 or less", 2: "University", 3: "University", 4: "TAFE or trade", 5: "TAFE or trade",
           6: "TAFE or trade", 7: "TAFE or trade", 8: "TAFE or trade"}
    # 2001 filed its answers under other numbers
    EDU_2001 = {8: "Year 12 or less", 1: "University", 2: "University", 3: "TAFE or trade", 4: "TAFE or trade",
                5: "TAFE or trade", 6: "TAFE or trade", 7: "TAFE or trade"}
    STATE = {1: "NSW", 2: "Vic", 3: "Qld", 4: "SA", 5: "WA", 6: "ACT/NT/Tas", 7: "ACT/NT/Tas", 8: "ACT/NT/Tas"}
    ORDER = {"gender": ["Men", "Women"], "age": ["18–34", "35–54", "55+"],
             "generation": ["Gen Z", "Millennials", "Gen X", "Boomers"],
             "education": ["Year 12 or less", "TAFE or trade", "University"],
             "housing": ["Own outright", "Mortgage", "Renting"], "working": ["Full time", "Part time", "Retired"],
             "state": ["NSW", "Vic", "Qld", "SA", "WA", "ACT/NT/Tas", "Non-NSW/Vic/Qld"]}

    @staticmethod
    def age_band(a):
        return None if not 18 <= a <= 110 else "18–34" if a < 35 else "35–54" if a < 55 else "55+"

    @staticmethod
    def generation(b):
        for name, lo, hi in (("Boomers", 1946, 1964), ("Gen X", 1965, 1980), ("Millennials", 1981, 1996), ("Gen Z", 1997, 2012)):
            if lo <= b <= hi:
                return name
        return None


inv = json.load(open(os.path.join(HERE, "inventory.json")))
df = pd.read_stata(sys.argv[1], convert_categoricals=False)
df["aeswave"] = df.aeswave.astype(int)
df = df[df.weight > 0].copy()

# 2001's eight leader qualities are filed under the wrong leader: Howard's ratings are in
# alpl* (Labor leader) and Beazley's in libl*. The AES's own report has them the right way
# round (Trends in Australian Political Opinion 1987-2025, "Leader characteristics": strong
# leadership, Howard 72 and Beazley 45), and only in 2001 does the file have each party's
# voters rating their own leader below the other side's. The 0-10 scores are not affected.
_w = df.aeswave == 2001
for _q in ("int", "comp", "sens", "strg", "hon", "know", "insp", "trus"):
    _a, _l = "alpl" + _q, "libl" + _q
    df.loc[_w, [_a, _l]] = df.loc[_w, [_l, _a]].values

# "Thought of changing vote": the code list moved. From 2013 the Nationals are 4 (filed as the Democrats,
# who had gone; Coalition voters give it), and in 2022 and 2025 Labor is 3 (filed as the Nationals; half
# of those giving it voted Greens or Independent, and nobody at all is left under Labor's code).
df.loc[(df.aeswave >= 2022) & (df.vtch == 3), "vtch"] = 2
df.loc[(df.aeswave >= 2013) & (df.vtch == 4), "vtch"] = 3

# From 2019 the previous-House-vote question's code 5 is the only non-major-party answer:
# it pools Greens, One Nation, other parties and independents. Keep that mixed category,
# rather than inventing a Greens share, under a derived code of our own (the file ends at 19).
df.loc[(df.aeswave >= 2019) & (df.prevthor == 5), "prevthor"] = 20
inv["vars"]["prevthor"]["values"]["20.0"] = "Greens, other parties and independents"

# ---- cut membership --------------------------------------------------------
y = df.aeswave.values
age = np.where((df.age >= 18) & (df.age <= 110), df.age, np.where((df.yrbth > 1880) & (df.yrbth <= y - 17), y - df.yrbth, np.nan))
by = np.where((df.yrbth > 1880) & (df.yrbth <= y - 17), df.yrbth, np.where((df.age >= 18) & (df.age <= 110), y - df.age, np.nan))
cut = {"all": np.ones(len(df), bool)}
vote = df.vthor.map(lambda v: g.VOTE.get(int(v)) if v == v else None)
for k in g.KEYS:
    cut[f"vote:{k}"] = (vote == k).values
cut["vote:any"] = vote.notna().values
def cat(name, series, groups):
    for gname in groups:
        cut[f"{name}:{gname}"] = (series == gname).values
cat("gender", df.sex.map({1: "Men", 2: "Women"}), g.ORDER["gender"])
cat("age", pd.Series([g.age_band(a) for a in age], index=df.index), g.ORDER["age"])
cat("generation", pd.Series([g.generation(b) for b in by], index=df.index), g.ORDER["generation"])
edu = np.where(df.aeswave == 2001, df.hiqual.map(g.EDU_2001), df.hiqual.map(g.EDU))
cat("education", pd.Series(edu, index=df.index), g.ORDER["education"])
cat("housing", df.ownhome.map({1: "Own outright", 2: "Mortgage", 3: "Renting", 4: "Renting"}), g.ORDER["housing"])
cat("working", df.mainstat.map({1: "Full time", 2: "Part time", 11: "Retired"}), g.ORDER["working"])
st = df.state.map(g.STATE)
cat("state", st, g.ORDER["state"][:-1])
cut["state:Non-NSW/Vic/Qld"] = st.isin(["SA", "WA", "ACT/NT/Tas"]).values
# 1996 has no state, 1967–79 have no education/housing/working/state: those cuts are empty there, dropped below.
CUTS = list(cut)

# The file's value labels are wrong for some questions: they repeat a neighbour's.
# inventory.json stays the record of what the file says; the correction is here.
# imginc is filed as agree/disagree, but the questionnaire asks "Do you think the
# number of immigrants allowed into Australia nowadays should be reduced or
# increased?", and only the answers below give the AES's own increase, same and
# reduce totals (Trends in Australian Political Opinion 1987-2025, chart 133).
FIXES = {
    "imginc": {"label": "Increase or reduce the number of immigrants",
               "values": {1: "Increased a lot", 2: "Increased a little", 3: "Remain about the same", 4: "Reduced a little", 5: "Reduced a lot"},
               # the names a phone's chart has room for: cut to 11 letters, both reductions read "Reduced a…"
               "short": ["Up a lot", "Up a little", "The same", "Cut a little", "Cut a lot"]},
    # The next four are checked against the Australian Data Archive's codebook for each wave
    # (its Dataverse page, Export Metadata, DDI HTML Codebook): the codes, and the means.
    # 1993 f5, 1996 e11. Filed with the prices-or-environment scale of the question before it.
    "worenvp5": {"values": {1: "More worried", 2: "Less worried", 3: "About the same"},
                 "short": ["More", "Less", "The same"]},
    # 2004 and 2007 f7. Filed with the approve/disapprove scale of f6.
    "iraqcost": {"values": {1: "Worth it", 2: "Not worth it"}, "short": ["Worth it", "Not worth"]},
    # 2004 and 2007 f8, "Threat of terrorism against Australia increased". Here the answers are right and
    # the file's question is wrong: it says f6, approval of Howard's handling of the war, which has four
    # answers (17, 35, 18 and 30% in 2004) and is not in the file. These figures are f8's: 68, 31 and 1%
    # (Gibson and McAllister, "Defence, security and the Iraq war", 2007, note 7).
    "apphiraq": {"label": "Effect of the Iraq war on the terrorist threat to Australia",
                 "values": {1: "Increased", 2: "Stayed about the same", 3: "Decreased"},
                 "short": ["Increased", "The same", "Decreased"]},
    # 2013 e4, 2016 E5: "What do you think is the best way to handle the processing and resettlement of
    # asylum seekers who come by boat and manage to reach Australian waters?" Filed with the
    # favour/oppose scale of the same-sex marriage question before it. 2019 has no codebook to read
    # online; its questionnaire (ADA.QUESTIONNAIRE.01446.pdf, E5) asks the same with the same four answers.
    "hdlbtrfg": {"label": "Best way of handling asylum seekers who come by boat",
                 "values": {1: "Process and resettle offshore", 2: "Process offshore but resettle in Australia",
                            3: "Process and resettle onshore in Australia", 4: "None of these options"},
                 "short": ["Offshore", "A mix", "Onshore", "None"]},
}

# a labelled 0 is an answer, bar the occupation codes' "Inadequately Described"; mobphcnt is a plain count
ZERO = {k for k, m in inv["vars"].items() if any(float(c) == 0 and l != "Inadequately Described" for c, l in m["values"].items())} | {"mobphcnt"}
TICK = {k for k in ZERO if inv["vars"][k]["values"].get("0.0") == "Not selected"}
SKIPPED = {"cont": "contskip", "web": "webskip", "onprt": "onprtskp", "onuno": "onprtskp", "prevt": "prevtskp", "ben": "benskip"}
SKIP = {"ID", "aeswave", "weight", "wtcdvdbt"} | set(SKIPPED.values())
# "None" of the parties made contact: from 2019 a separate question asks that, and only people contacted see this list
SKIP |= {"contno"}
W = df.weight.values.astype(float)
WAVES = sorted(df.aeswave.unique())
idx = {w: np.where(y == w)[0] for w in WAVES}
if len(sys.argv) > 2:
    OUT = sys.argv[2]
os.makedirs(OUT, exist_ok=True)
index = {}

def wq(v, w, q):
    o = np.argsort(v); v, w = v[o], w[o]
    c = np.cumsum(w) / w.sum()
    return float(v[np.searchsorted(c, q)])

for name, meta in inv["vars"].items():
    if name in SKIP:
        continue
    if name in FIXES:
        meta = {**meta, **FIXES[name]}
    vals = pd.to_numeric(df[name], errors="coerce").values
    labels = {float(k): v for k, v in meta["values"].items() if float(k) > 0}
    valid = (vals >= 0) if name in ZERO else (vals > 0)
    if name in ZERO:
        labels.update({float(k): v for k, v in meta["values"].items() if float(k) == 0})
    if name in TICK:
        for stem, flag in SKIPPED.items():
            if name.startswith(stem):
                valid &= ~(df[flag].values == 1)
        if name.startswith("cont"):
            valid &= ~(df["contno"].values == 1)
        for w in WAVES:
            if not name.startswith("cont") and valid[idx[w]].sum() < len(idx[w]) / 2 and (vals[idx[w]] == 0).any():
                valid[idx[w]] = False
    codes_present = np.unique(vals[valid]) if valid.any() else []
    continuous = len(codes_present) > 30 or (not labels and len(codes_present) > 12)
    if not valid.any():
        continue
    codes = [] if continuous else sorted(set(labels) | set(float(c) for c in codes_present))
    out = {"label": meta["label"], "kind": "num" if continuous else "cat", "waves": {}}
    if not continuous:
        out["codes"] = [int(c) if c == int(c) else c for c in codes]
        out["names"] = [labels.get(c, "") for c in codes]
        if "short" in meta:
            out["short"] = meta["short"]
    for w in WAVES:
        ii = idx[w]
        if not valid[ii].any():
            continue
        wb = {}
        for cn in CUTS:
            m = ii[valid[ii] & cut[cn][ii]]
            if len(m) == 0:
                continue
            ww = W[m]; vv = vals[m]
            cell = {"n": int(len(m))}
            if continuous:
                cell["mean"] = round(float((vv * ww).sum() / ww.sum()), 2)
                cell["q"] = [round(wq(vv, ww, q), 2) for q in (0.25, 0.5, 0.75)]
            else:
                tot = ww.sum()
                cell["d"] = [round(100 * float(ww[vv == c].sum() / tot), 1) for c in codes]
            wb[cn] = cell
        out["waves"][str(w)] = wb
    json.dump(out, open(os.path.join(OUT, name + ".json"), "w"), separators=(",", ":"), ensure_ascii=False)
    index[name] = {"label": meta["label"], "kind": out["kind"], "waves": [int(k) for k in out["waves"]]}
json.dump({"_about": "Every question in the Australian Election Study integrated file 1967–2025 (v1 general release): weighted distributions by wave, vote and standard group. See .build/analysis/aes-all/extract-all.py for the rules.", "cuts": CUTS, "waves": [int(w) for w in WAVES], "vars": index}, open(os.path.join(OUT, "index.json"), "w"), ensure_ascii=False, separators=(",", ":"))
deff = {}
for w in WAVES:
    for cn in CUTS:
        ww = W[idx[w][cut[cn][idx[w]]]]
        k = len(ww) * (ww ** 2).sum() / ww.sum() ** 2 if len(ww) else 1
        if k > 1.0005:
            deff.setdefault(str(w), {})[cn] = round(float(k), 3)
json.dump(deff, open(os.path.join(OUT, "design-effects.json"), "w"), ensure_ascii=False, separators=(",", ":"))
print(len(index), "variables written")
