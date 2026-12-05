"""find.py – does the repo hold a question? Searches data/aes-all/index.json
labels (case-insensitive, all words must match).

    python3 .build/analysis/aes-all/find.py how to vote
"""
import json, os, sys
idx = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", "data/aes-all/index.json")))
words = [w.lower() for w in sys.argv[1:]]
for k, v in idx["vars"].items():
    if all(w in (v["label"] + " " + k).lower() for w in words):
        ws = v["waves"]
        print(f"{k:10} {v['label'][:80]:80} {ws[0]}–{ws[-1]} ({len(ws)} waves)")
