#!/usr/bin/env python3
"""extract-population-history.py: data/population-history.json, Australia's calendar years from
1860 to 1981, from the ABS's Historical population, 2021 data cubes. A one-off: these years are
closed, and the quarterly series (population.mjs) carries on from 1981.

  python3 .build/extract-population-history.py <dir holding HPDC1.xlsx HPDC4.xlsx HPDC5.xlsx HPDC7.xlsx>

The cubes: https://www.abs.gov.au/statistics/people/population/historical-population/2021/HPDC<n>.xlsx
  HPDC1 Table 1  population at 31 December
  HPDC4 Table 1  births registered
  HPDC5 Table 1  deaths registered
  HPDC7 Table 4  net overseas migration, year ended 31 December
"""
import json
import re
import sys
import xml.etree.ElementTree as ET
import zipfile

FIRST, LAST = 1860, 1981
NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
REL = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"


def sheet(path, name):
    """the sheet's rows as {row number: {column letters: text}}"""
    z = zipfile.ZipFile(path)
    strings = ["".join(t.text or "" for t in si.iter(NS + "t"))
               for si in ET.fromstring(z.read("xl/sharedStrings.xml"))]
    rels = {r.get("Id"): r.get("Target") for r in ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))}
    for s in ET.fromstring(z.read("xl/workbook.xml")).iter(NS + "sheet"):
        if s.get("name") != name:
            continue
        target = rels[s.get(REL)].lstrip("/")
        target = target if target.startswith("xl/") else "xl/" + target
        out = {}
        for row in ET.fromstring(z.read(target)).iter(NS + "row"):
            cells = {}
            for c in row.iter(NS + "c"):
                v = c.find(NS + "v")
                if v is not None:
                    col = re.match(r"[A-Z]+", c.get("r")).group()
                    cells[col] = strings[int(v.text)] if c.get("t") == "s" else v.text
            out[int(row.get("r"))] = cells
        return out
    sys.exit(f"{path}: no sheet {name}")


def series(path, name, first, second):
    """one row's figures by year: the row whose columns A and B start with these"""
    rows = sheet(path, name)
    years = rows[5]
    hit = [r for n, r in rows.items()
           if n > 5 and r.get("A", "").startswith(first) and r.get("B", "").startswith(second)]
    if len(hit) != 1:
        sys.exit(f"{path} {name}: {len(hit)} rows for {first} / {second}")
    return {int(years[c]): int(float(v)) for c, v in hit[0].items()
            if years.get(c, "").isdigit() and re.fullmatch(r"-?\d+(\.\d+)?", v)}


def main(src):
    pop = series(f"{src}/HPDC1.xlsx", "Table 1", "Person", "Australia")
    births = series(f"{src}/HPDC4.xlsx", "Table 1", "Person", "Australia")
    deaths = series(f"{src}/HPDC5.xlsx", "Table 1", "Person", "Australia")
    nom = series(f"{src}/HPDC7.xlsx", "Table 4", "Australia", "NOM")
    rows = [[y, pop[y], births[y], deaths[y], nom[y]] for y in range(FIRST, LAST + 1)]
    about = ("Australia by calendar year, 1860–1981: [year, population at 31 December, births registered, "
             "deaths registered, net overseas migration], people. ABS Historical population, 2021: HPDC1 Table 1, "
             "HPDC4 Table 1, HPDC5 Table 1, HPDC7 Table 4. Aboriginal and Torres Strait Islander people are in the "
             "population from 1961 (births from 1966); to 1970 the population counts the people present, from "
             "1971 the estimated resident population. Built by .build/extract-population-history.py, never hand-edit.")
    body = ",\n  ".join(json.dumps(r, separators=(",", ":")) for r in rows)
    with open("data/population-history.json", "w", encoding="utf-8") as f:
        f.write('{\n "_about": ' + json.dumps(about, ensure_ascii=False) + ',\n "rows": [\n  ' + body + "\n ]\n}\n")
    print(len(rows), "years")


if __name__ == "__main__":
    main(sys.argv[1])
