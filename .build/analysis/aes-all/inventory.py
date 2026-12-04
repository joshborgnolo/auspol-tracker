"""inventory.py – every variable in the AES integrated file 1967–2025 (v1,
general release): label, value labels, the waves it was asked in (any
non-missing value), and respondents per wave. Respondent file is ADA-licensed
and NOT committed; only this inventory is written.

    /usr/bin/python3 inventory.py <2_aes67to25_integrated_general_v1.sav>
Output: inventory.json beside this script.
"""
import json, os, sys
import pandas as pd
import pyreadstat  # not in system python: pip install pyreadstat in a venv

src = sys.argv[1]
df, meta = pyreadstat.read_sav(src)  # the .sav carries variable + value labels
labels = meta.column_names_to_labels
vlabs = meta.variable_value_labels
waves = sorted(int(w) for w in df["aeswave"].dropna().unique())
out = {"waves": waves, "n": int(len(df)), "vars": {}}
for c in df.columns:
    if c in ("aeswave",):
        continue
    s = df[c]
    per = {}
    for w in waves:
        n = int(s[df["aeswave"] == w].notna().sum())
        if n:
            per[str(w)] = n
    vl = vlabs.get(c, {})
    out["vars"][c] = {
        "label": labels.get(c) or "",
        "numeric": bool(pd.api.types.is_numeric_dtype(s)),
        "distinct": int(s.nunique()),
        "values": {str(k): v for k, v in vl.items()},
        "asked": per,
    }
json.dump(out, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "inventory.json"), "w"), indent=0)
print(len(out["vars"]), "variables;", len(waves), "waves")
