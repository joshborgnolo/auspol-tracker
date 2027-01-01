"""estimate-coal-onp-flows.py – where Labor, Greens and other voters' ballots
ended in state seats that finished Coalition v One Nation, with the test of
the estimate on the federal seats the AEC counted.

estimate-state-flows.py's sibling contest, on its readers, its fit and its
replay (see its notes for the two-class pile model). Two readings of each
count: the model's, which tells an excluded candidate's own ballots from
those it inherited, and the plain replay's, which doesn't. Here the estimate
is their MIDPOINT. In the four federal seats that ended Coalition v One
Nation (Blair 1998, Maranoa 2016, 2019 and 2025) the model read Labor's
voters up to 9 points too low for the Coalition and the Greens' up to 9 too
high, and the replay missed both the other way; the midpoint was never
more than about 5 out for any group. Those four are single seats, and the
count here is twenty, so err below is if anything wide.

err is the midpoint's largest miss in either test, by group.

The fit pools every election the other script does except Victoria 2014, 2018
and 2022, whose older spreadsheets need a reader (xlrd) this one does
without. They only steady the contrast between own and inherited ballots: the
classic flows come out within 0.1 of state-flows-est.csv, which `same` records.

Writes data/coalition-onp-flows.json. Usage (repo root, about 5 minutes):
  python3 .build/estimate-coal-onp-flows.py
"""
import collections
import gzip
import importlib.util
import json
import os
import sys
import types

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "coalition-onp-flows.json")
SHOWN = (("vic", 2026), ("sa", 2026))
GROUPS = ("alp", "grn", "oth")
LEFT_OUT = (2014, 2018, 2022)

sys.modules.setdefault("xlrd", types.ModuleType("xlrd"))
_spec = importlib.util.spec_from_file_location("esf", os.path.join(ROOT, ".build", "estimate-state-flows.py"))
E = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(E)
_load = E._load


def load_without_xls(name, rel):
    m = _load(name, rel)
    if name == "pv":
        m.YEARS = [y for y in m.YEARS if y not in LEFT_OUT]
    return m


E._load = load_without_xls
pct = E.pct


def index(evs):
    d = collections.defaultdict(dict)
    for e in evs:
        d[e["seat"]][e["x"]] = e
    return d


def finals(seats, other=None):
    """(key, seat, the Coalition finalist, the other) where the Coalition met a non-Labor finalist (or `other`)"""
    for k, s in seats.items():
        fin = s["final"]
        bs = [s["cands"][c][0] for c in fin]
        if len(fin) != 2 or "alp" in bs or bs.count("coal") != 1 or (other and other not in bs):
            continue
        c = fin[bs.index("coal")]
        yield k, s, c, fin[1 - bs.index("coal")]


def piles(s, params, ev, c, o):
    """{group: [model to the Coalition, model to the other, replay to the Coalition, replay to the other]}"""
    m, r = E.replay(s, params, ev), E.replay(s)
    return {b: [m[c].get(b, 0.0), m[o].get(b, 0.0), r[c].get(b, 0.0), r[o].get(b, 0.0)]
            for b in ("alp", "grn", "onp", "oth") if b != s["cands"][o][0]}


def reading(g):
    a, b = pct(g[:2]), pct(g[2:4])
    return {"model": round(a, 2), "replay": round(b, 2), "est": round((a + b) / 2, 2)}


def counted(y):
    """{division: {group: [to the Coalition, to the other finalist]}} from the AEC's count of each first preference"""
    out = collections.defaultdict(lambda: collections.defaultdict(lambda: [0.0, 0.0]))
    if y in E.PACK_YEARS:
        for d, v in json.load(gzip.open(os.path.join(E.BUILD, "aec-flow-src", f"tcp-{y}.json.gz"))).items():
            fin = [E.aec_bucket(c) for c in v["pair"]]
            if fin.count("coal") != 1 or "alp" in fin:
                continue
            a = fin.index("coal")
            for code, t1, t2 in v["from"]:
                out[d][E.aec_bucket(code)][0] += (t1, t2)[a]
                out[d][E.aec_bucket(code)][1] += (t1, t2)[1 - a]
        return out
    for r in E._aec_rows(E.fed_paths(y)[1]):
        if r["FromCandidateID"] != "0":
            to = 0 if E.aec_bucket(r["ToCandidatePartyAb"]) == "coal" else 1
            out[r["DivisionNm"]][E.aec_bucket(r["FromCandidatePartyAb"])][to] += float(r["TransferCount"])
    return out


def main():
    states = {}
    for f in (E.vic_elections, E.wa_elections, E.qld_elections, E.sa_elections, E.nt_elections, E.nsw_elections):
        states.update(f())
    fed = {y: E.fed_election(y)[0] for y in E.FED_YEARS}
    every = {**states, **{("fed", y): s for y, s in fed.items()}, **{("fedh", y): E.hist_election(y)[0] for y in E.HIST_YEARS}}
    evs = {k: E.events(v) for k, v in every.items()}
    params = E.fit(evs, {k: E.lam_of(v) for k, v in every.items()})

    by_year, by_seat, miss = {}, {}, collections.defaultdict(list)
    for y, seats in fed.items():
        T, ix, agg, n = counted(y), index(evs[("fed", y)]), collections.defaultdict(lambda: [0.0] * 6), 0
        for k, s, c, o in finals(seats):
            n += 1
            for b, g in piles(s, params[("fed", y)], ix[k], c, o).items():
                t = T.get(k, {}).get(b)
                if not t or not sum(t) or not sum(g[:2]) or not sum(g[2:]):
                    continue
                for j, v in enumerate(g + t):
                    agg[b][j] += v
                if s["cands"][o][0] == "onp":
                    by_seat.setdefault(f"{k} {y}", {})[b] = {**reading(g), "counted": round(pct(t), 2), "ballots": round(sum(t))}
        by_year[str(y)] = {"seats": n, **{b: {**reading(g), "counted": round(pct(g[4:]), 2), "ballots": round(sum(g[4:]))}
                                           for b, g in agg.items() if b in GROUPS}}
    for rows in (by_year, by_seat):
        for r in rows.values():
            for b in GROUPS:
                # an election's handful of ballots is no test of its flow
                if b in r and r[b]["ballots"] >= 3000:
                    miss[b].append(abs(r[b]["est"] - r[b]["counted"]))

    out = {}
    for jur, y in SHOWN:
        ix, agg, names = index(evs[(jur, y)]), collections.defaultdict(lambda: [0.0] * 4), []
        for k, s, c, o in finals(states[(jur, y)], "onp"):
            names.append(k)
            for b, g in piles(s, params[(jur, y)], ix[k], c, o).items():
                for j, v in enumerate(g):
                    agg[b][j] += v
        out[f"{jur}-{y}"] = {"seats": len(names), **{b: {**reading(agg[b]), "ballots": round(sum(agg[b][:2]))} for b in GROUPS}}
    same = {f"{j}-{y}": {b: round(pct(v[:2]), 2) for b, v in E.flows(states[(j, y)], evs[(j, y)], params[(j, y)]).items()} for j, y in SHOWN}
    with open(OUT, "w") as f:
        json.dump({"_about": "The share of each group's ballots that reached the Coalition rather than One Nation in state seats that finished that way, "
                             "estimated from the published distributions of preferences by .build/estimate-coal-onp-flows.py (its notes say how). est is used; "
                             "err is its largest miss on federal seats the AEC counted (by_year: every seat where the Coalition met a non-Labor finalist; "
                             "by_seat: those that ended Coalition v One Nation). same: Labor v Coalition flows from this fit, to hold beside state-flows-est.csv.",
                   "elections": out, "err": {b: round(max(v), 2) for b, v in miss.items()}, "by_year": by_year, "by_seat": by_seat, "same": same}, f, indent=1)
        f.write("\n")
    print(json.dumps({"elections": out, "err": {b: round(max(v), 2) for b, v in miss.items()}, "by_seat": by_seat, "same": same}, indent=1))


if __name__ == "__main__":
    main()
