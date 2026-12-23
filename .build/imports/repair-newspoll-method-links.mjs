import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { writeAtomic } from "../atomic-write.mjs";

export const NEWSPOLL_METHOD_LINKS = {
  "2025-07-17": {
    url: "https://pyxispolling.com/api.php/images/document/20561117/NewspollMethodologyStatement21July2025byPyxis-SImhtUbwZiA4HHfya-ue4g.pdf",
    start: "2025-07-14", sample: 1264, sampleEff: 958,
  },
  "2025-08-14": {
    url: "https://pyxispolling.com/api.php/images/document/20561119/NewspollMethodologyStatement18August2025byPyxis-n2fPGo2gWlz8M1toqdzpmA.pdf",
    start: "2025-08-11", sample: 1283, sampleEff: 1062,
  },
  "2025-09-11": {
    url: "https://pyxispolling.com/api.php/images/document/20561120/NewspollMethodologyStatement15September2025byPyxis-iUCy8eabqUsqYEW2-5RWeQ.pdf",
    start: "2025-09-08", sample: 1264, sampleEff: 1052,
  },
  "2025-10-02": {
    url: "https://pyxispolling.com/api.php/images/document/20561123/NewspollMethodologyStatement6October2025byPyxis-ooVhK16pxDY2gP6j4oH0Gg.pdf",
    start: "2025-09-29", sample: 1264, sampleEff: 1053,
  },
  "2025-10-30": {
    url: "https://pyxispolling.com/api.php/images/document/20561126/NewspollMethodologyStatement3November2025byPyxis-KSckfRDkzX1SNTWS4MGUQw.pdf",
    start: "2025-10-27", sample: 1265, sampleEff: 1137,
  },
  "2025-11-20": {
    url: "https://pyxispolling.com/api.php/images/document/21147953/NewspollMethodologyStatement24November2025byPyxis-Zyh2Ba8QeSnIzyojqPi5rA.pdf",
    start: "2025-11-17", sample: 1245, sampleEff: 1000,
  },
  "2026-01-16": {
    url: "https://pyxispolling.com/api.php/images/document/22677095/NewspollMethodologyStatement19January2026byPyxis-Ql0O1AuArCba2lD9SEC6-A.pdf",
    start: "2026-01-12", sample: 1224, sampleEff: 1051,
  },
};

export function repairMethodLinks(data) {
  const changes = [];
  for (const [end, statement] of Object.entries(NEWSPOLL_METHOD_LINKS)) {
    const rows = data.polls.filter((p) => p.pollster === "Newspoll" && p.date === end);
    if (rows.length !== 1) throw new Error(`${end}: expected one Newspoll row, found ${rows.length}`);
    const row = rows[0];
    if (row.dateStart !== statement.start || row.sample !== statement.sample || row.sampleEff !== statement.sampleEff) {
      throw new Error(`${end}: row and methodology statement disagree on fieldwork or sample`);
    }
    if (row.methodUrl === statement.url) continue;
    row.methodUrl = statement.url;
    changes.push({ date: end, methodUrl: statement.url });
  }
  return changes;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..", "data", "polls.json");
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  const before = data.polls.map((p) => p.methodUrl);
  const changes = repairMethodLinks(data);
  if (process.argv.includes("--apply")) {
    if (changes.length) writeAtomic(file, JSON.stringify(data, null, 2) + "\n");
    console.log(JSON.stringify({ apply: true, links: changes }, null, 2));
  } else {
    console.log(JSON.stringify({ apply: false, count: changes.length, links: changes, before: before.filter(Boolean).length }, null, 2));
  }
}
