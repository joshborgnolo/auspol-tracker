#!/usr/bin/env node
// Offline native-evidence test: no HTTP requests and no extractor/store imports.
import assert from "node:assert/strict";
import {
  CATALOGUE, buildCatalogue, CatalogueSourceError,
  PRIMARY_KEYS, PREFERRED_PM_KEYS, PERFORMANCE_KEYS,
} from "./resolve-quarterly-catalogue.mjs";

const SMH = "https://www.smh.com.au/politics/federal/";
const D = (id) => `https://datawrapper.dwcdn.net/${id}/dataset.csv`;
const tsv = (...lines) => lines.map((line) => Array.isArray(line) ? line.join("\t") : line).join("\n");
const rows = (...lines) => tsv(...lines);

// These are native raw snippets, not a projection from CATALOGUE. Keeping the
// source shapes (transposes, hierarchical gender rows and period labels) here
// means the verifier is being tested against evidence rather than its own JSON.
const NATIVE = {
  [D("kAXLV/1")]: rows(
    ["", "2019 Election", "Apr-Jun 2021", "Jul-Sep 2021"],
    ["Liberal-National Coalition", "41%", "39%", "39%"], ["Labor Party", "33%", "35%", "33%"],
    ["Green", "10%", "11%", "11%"], ["One Nation", "3%", "4%", "3%"],
    ["Independents", "3%", "8%", "9%"], ["Others", "8%", "4%", "5%"], ["Incumbent Lead", "8", "5", "6"],
  ),
  [D("ODu87/3")]: rows(
    ["", "Liberal-National Coalition", "Labor Party", "Green", "One Nation", "Independents", "Others"],
    "MALE", ["Jul-Sep 2021", "40%", "32%", "10%", "3%", "8%", "6%"],
    "FEMALE", ["Jul-Sep 2021", "38%", "33%", "13%", "3%", "9%", "4%"],
  ),
  [D("8sq9N/1")]: rows(
    ["", "Good", "Very good", "TOTAL GOOD", "Poor", "Very poor", "Undecided", "TOTAL POOR", "Net (Good - Poor)"],
    "Morrison's Performance", ["Jul-Sep 2021", "33%", "13%", "47%", "21%", "25%", "7%", "46%", "1"],
    "Albanese's Performance", ["Jul-Sep 2021", "26%", "4%", "30%", "27%", "20%", "24%", "46%", "-17"],
  ),
  [D("7Yrtn/2")]: rows(
    ["Party", "% primary vote 2019 Election", "% primary vote Jan-Mar 2022"],
    ["Liberal-National Coalition", "41%", "34%"], ["Labor Party", "33%", "36%"], ["Green", "10%", "11%"],
    ["One Nation", "3%", "3%"], ["United Australia", "3%", "3%"], ["Independents", "3%", "10%"], ["Others", "5%", "4%"],
  ),
  [D("3bvvh/1")]: rows(
    ["Party", "% primary vote Jan-Mar 2022"], ["Liberal-National Coalition", "36%"], ["Labor Party", "36%"],
    ["Green", "10%"], ["One Nation", "1%"], ["United Australia", "3%"], ["Independents", "10%"], ["Others", "5%"],
  ),
  [D("zdxyS/1")]: rows(
    ["Party", "% primary vote Jan-Mar 2022"], ["Liberal-National Coalition", "32%"], ["Labor Party", "36%"],
    ["Green", "11%"], ["One Nation", "1%"], ["United Australia", "5%"], ["Independents", "11%"], ["Others", "5%"],
  ),
  [D("0BO3r/1")]: rows(
    ["Party", "% primary vote Jan-Mar 2022"], ["Liberal-National Coalition", "33%"], ["Labor Party", "31%"],
    ["Green", "14%"], ["One Nation", "9%"], ["United Australia", "3%"], ["Independents", "8%"], ["Others", "2%"],
  ),
  [D("0mUx8/1")]: rows(
    ["Party", "% primary vote Jan-Mar 2022"], ["Liberal-National Coalition", "33%"], ["Labor Party", "43%"],
    ["Green", "9%"], ["One Nation", "5%"], ["United Australia", "2%"], ["Independents", "8%"], ["Others", "1%"],
  ),
  [D("eeTK2/1")]: rows(
    ["Party", "% primary vote Jan-Mar 2022"], ["Liberal-National Coalition", "34%"], ["Labor Party", "40%"],
    ["Green", "7%"], ["One Nation", "0%"], ["United Australia", "3%"], ["Independents", "10%"], ["Others", "5%"],
  ),
  [D("Y96Lq/2")]: rows(
    ["Federal Primary Vote", "2022 Election", "December 2022 quarter", "December 2023 quarter"],
    ["Labor Party", "33%", "40%", "37%"], ["Liberal-National Coalition", "36%", "31%", "32%"],
    ["Green", "12%", "12%", "12%"], ["One Nation", "5%", "4%", "6%"], ["United Australia", "4%", "2%", "1%"],
    ["Independents", "5%", "8%", "9%"], ["Others", "5%", "3%", "3%"],
  ),
  [D("RLTEY/2")]: rows(
    ["T17-19 Oct-Dec 2022 (latest)", "NSW", "Victoria", "Queensland", "WA", "SA"],
    ["Labor Party", "39%", "42%", "37%", "38%", "46%"], ["Liberal-National Coalition", "32%", "29%", "35%", "30%", "26%"],
    ["Green", "11%", "11%", "12%", "14%", "14%"], ["One Nation", "6%", "3%", "5%", "4%", "3%"],
    ["United Australia", "2%", "3%", "2%", "1%", "1%"], ["Independents", "8%", "9%", "6%", "11%", "8%"], ["Others", "2%", "4%", "3%", "3%", "2%"],
  ),
  [D("T1P41/1")]: rows(
    ["Marginals", "2022 Election (actual and T12-14)", "T17-19 Oct-Dec 2022 (latest)"],
    ["Labor Party", "27%", "35%"], ["Liberal-National Coalition", "41%", "35%"], ["Green", "12%", "13%"],
    ["One Nation", "4%", "4%"], ["United Australia", "7%", "2%"], ["Independents", "4%", "11%"], ["Others", "5%", "2%"],
  ),
  [D("Yv31I/3")]: rows(
    ["T17-19 Oct-Dec 2022 (latest)", "Total", "Male", "Female", "18-34 years", "35-54 years", "55+ years"],
    ["Anthony Albanese", "53%", "55%", "51%", "59%", "53%", "48%"], ["Undecided", "28%", "23%", "32%", "27%", "31%", "25%"],
    ["Peter Dutton", "19%", "21%", "17%", "14%", "16%", "26%"],
  ),
  [D("FhZ7p/1")]: rows(
    ["18-34 years", "2022 Election", "December 2022 quarter", "December 2023 quarter"],
    ["Labor Party", "31%", "42%", "38%"], ["Liberal-National Coalition", "27%", "21%", "22%"], ["Green", "22%", "24%", "24%"],
    ["One Nation", "3%", "2%", "4%"], ["United Australia", "4%", "3%", "2%"], ["Independents", "7%", "6%", "7%"], ["Others", "5%", "2%", "3%"],
  ),
  [D("8a54g/1")]: rows(
    ["35-54 years", "2022 Election", "December 2022 quarter", "December 2023 quarter"],
    ["Labor Party", "34%", "40%", "34%"], ["Liberal-National Coalition", "32%", "27%", "32%"], ["Green", "12%", "11%", "11%"],
    ["One Nation", "7%", "5%", "7%"], ["United Australia", "5%", "3%", "1%"], ["Independents", "5%", "9%", "11%"], ["Others", "6%", "4%", "4%"],
  ),
  [D("odzP1/1")]: rows(
    ["55+ years", "2022 Election", "December 2022 quarter", "December 2023 quarter"],
    ["Labor Party", "33%", "38%", "38%"], ["Liberal-National Coalition", "46%", "42%", "40%"], ["Green", "5%", "3%", "3%"],
    ["One Nation", "4%", "5%", "6%"], ["United Australia", "6%", "1%", "1%"], ["Independents", "2%", "9%", "9%"], ["Others", "4%", "2%", "3%"],
  ),
  [D("FjEmR/2")]: rows(
    ["", "2022 Election", "December 2022 quarter", "December 2023 quarter"],
    ["Very good", "7%", "18%", "9%"], ["Good", "31%", "41%", "31%"], ["Poor", "27%", "14%", "21%"],
    ["Very poor", "20%", "11%", "25%"], ["Undecided", "15%", "16%", "15%"],
  ),
  [D("QaR89/2")]: rows(
    ["", "2022 Election (Scott Morrison)", "December 2022 quarter (Peter Dutton)", "December 2023 quarter (Peter Dutton)"],
    ["Very good", "12%", "5%", "8%"], ["Good", "31%", "25%", "25%"], ["Poor", "22%", "19%", "18%"],
    ["Very poor", "28%", "23%", "24%"], ["Undecided", "8%", "29%", "25%"],
  ),
  [D("r42Ey/1")]: rows(
    ["T23-25 Apr-Jun 2023 (latest quarter)", "NSW", "Victoria", "Queensland", "WA", "SA", "National"],
    ["Labor Party", "43%", "42%", "34%", "46%", "46%", "41%"], ["Liberal-National Coalition", "31%", "27%", "33%", "29%", "22%", "29%"],
    ["Green", "9%", "13%", "14%", "12%", "14%", "12%"], ["One Nation", "6%", "4%", "9%", "3%", "6%", "5%"],
    ["United Australia", "1%", "2%", "2%", "1%", "0%", "1%"], ["Independents", "8%", "8%", "7%", "7%", "8%", "8%"], ["Others", "2%", "3%", "2%", "2%", "4%", "2%"],
  ),
  [D("G5mrq/1")]: rows(
    ["Marginals", "2022 Election (actual and T12-14)", "T17-19 Oct-Dec 2022 (latest)", "Jun Quarter"],
    ["Labor Party", "27%", "35%", "41%"], ["Liberal-National Coalition", "41%", "35%", "29%"], ["Green", "12%", "13%", "12%"],
    ["One Nation", "4%", "4%", "5%"], ["United Australia", "7%", "2%", "1%"], ["Independents", "4%", "11%", "8%"], ["Others", "5%", "2%", "2%"],
  ),
  [D("ISqRl/1")]: rows(
    ["18-34 years", "Labor Party", "Liberal-National Coalition", "Green", "One Nation", "United Australia", "Independents", "Others"],
    ["Oct-Dec 2022", "42%", "21%", "24%", "2%", "3%", "6%", "2%"], ["Apr-Jun 2023", "44%", "19%", "23%", "4%", "2%", "6%", "2%"],
  ),
  [D("HBit5/1")]: rows(
    ["35-54 years", "Labor Party", "Liberal-National Coalition", "Green", "One Nation", "United Australia", "Independents", "Others"],
    ["Oct-Dec 2022", "40%", "27%", "11%", "5%", "3%", "9%", "4%"], ["Apr-Jun 2023", "39%", "29%", "11%", "7%", "2%", "9%", "3%"],
  ),
  [D("9uBm7/1")]: rows(
    ["55+ years", "Labor Party", "Liberal-National Coalition", "Green", "One Nation", "United Australia", "Independents", "Others"],
    ["Oct-Dec 2022", "38%", "42%", "3%", "5%", "1%", "9%", "2%"], ["Apr-Jun 2023", "42%", "37%", "4%", "5%", "1%", "9%", "2%"],
  ),
  [D("MvgI2/2")]: rows(
    ["T23-25 Apr-Jun 2023 (latest quarter)", "National", "Male", "Female", "18-34 years", "35-54 years", "55+ years"],
    ["Anthony Albanese", "54%", "57%", "51%", "59%", "54%", "49%"], ["Undecided", "26%", "21%", "30%", "28%", "26%", "23%"],
    ["Peter Dutton", "21%", "22%", "19%", "13%", "20%", "28%"],
  ),
  [D("R3due/1")]: rows(
    ["December 2023 quarter", "NSW", "Victoria", "Queensland", "WA", "SA"],
    ["Labor Party", "36%", "38%", "33%", "34%", "43%"], ["Liberal-National Coalition", "34%", "30%", "35%", "37%", "24%"],
    ["Green", "12%", "12%", "12%", "13%", "11%"], ["One Nation", "5%", "7%", "8%", "2%", "7%"],
    ["United Australia", "1%", "2%", "1%", "2%", "2%"], ["Independents", "9%", "8%", "8%", "9%", "7%"], ["Others", "3%", "4%", "2%", "3%", "6%"],
  ),
  [D("4Q9xZ/1")]: rows(
    ["December 2023 quarter", "Anthony Albanese", "Undecided", "Peter Dutton"],
    ["National", "43%", "30%", "27%"], ["Male", "44%", "27%", "28%"], ["Female", "42%", "33%", "25%"],
    ["18-34 years", "46%", "34%", "19%"], ["35-54 years", "44%", "33%", "24%"], ["55+ years", "40%", "25%", "35%"],
  ),
  [D("o0KBr/3")]: rows(
    ["", "2022 election", "Apr-Jun 2023", "Jul-Sep 2023", "Oct-Dec 2023", "Feb-Apr 2024"],
    ["Men Labor", "33", "42", "39", "37", "31"], ["Men Coalition", "37", "30", "34", "33", "39"],
    ["Women Labor", "33", "41", "37", "36", "33"], ["Women Coalition", "34", "28", "31", "31", "33"],
  ),
  [D("d9eKF/4")]: rows(
    ["Federal primary vote", "2022 election", "Apr-Jun 2023", "Jul-Sep 2023", "Oct-Dec 2023", "Feb-Apr 2024"],
    ["Labor Party", "27%", "39%", "36%", "33%", "29%"], ["Liberal-National Coalition", "41%", "32%", "37%", "37%", "38%"],
    ["Green", "12%", "12%", "11%", "11%", "13%"], ["One Nation", "4%", "5%", "5%", "5%", "5%"],
    ["United Australia", "7%", "1%", "1%", "2%", "1%"], ["Independents", "4%", "7%", "9%", "8%", "10%"], ["Others", "5%", "2%", "2%", "3%", "3%"],
  ),
  [D("J0t6V/2")]: rows(
    ["Federal Primary Vote", "2022 election", "December 2023 quarter", "September 2024 quarter"],
    ["Labor Party", "33%", "37%", "28%"], ["Liberal-National Coalition", "36%", "32%", "37%"],
    ["Greens", "12%", "12%", "13%"], ["One Nation", "5%", "6%", "6%"], ["United Australia", "4%", "1%", "1%"],
    ["Independents", "5%", "9%", "11%"], ["Others", "5%", "3%", "3%"],
  ),
  [D("RvXKw/1")]: rows(
    ["Federal primary vote by state (September 2024 quarter)", "NSW", "Victoria", "Queensland", "WA", "SA"],
    ["Labor Party", "29%", "30%", "25%", "29%", "28%"], ["Liberal-National Coalition", "38%", "35%", "42%", "35%", "36%"],
    ["Greens", "12%", "14%", "11%", "16%", "14%"], ["One Nation", "5%", "5%", "9%", "5%", "6%"],
    ["United Australia", "1%", "2%", "2%", "1%", "2%"], ["Independents", "11%", "12%", "10%", "11%", "8%"], ["Others", "3%", "3%", "2%", "3%", "5%"],
  ),
  [D("FtOxT/1")]: rows(
    ["Preferred PM (September 2024 quarter)", "Anthony Albanese", "Peter Dutton", "Undecided"],
    ["National", "35%", "35%", "30%"], ["Male", "36%", "40%", "25%"], ["Female", "34%", "30%", "36%"],
    ["18-34 years", "40%", "25%", "35%"], ["35-54 years", "35%", "30%", "35%"], ["55+ years", "31%", "46%", "23%"],
  ),
  [D("lk9W8/3")]: rows(
    ["", "National", "NSW", "Victoria", "Queensland", "WA", "SA"],
    ["Labor Party", "29%", "29%", "29%", "26%", "30%", "27%"], ["Liberal-National Coalition", "38%", "38%", "38%", "41%", "37%", "34%"],
    ["Greens", "12%", "11%", "13%", "11%", "12%", "12%"], ["One Nation", "6%", "7%", "4%", "7%", "5%", "8%"],
    ["Independents", "11%", "11%", "10%", "10%", "10%", "16%"], ["Others", "4%", "3%", "5%", "5%", "6%", "3%"],
  ),
  [D("qnaL5/2")]: rows(
    ["", "National", "NSW", "Victoria", "Queensland", "WA", "SA"],
    ["Anthony Albanese", "37%", "38%", "36%", "35%", "34%", "33%"], ["Peter Dutton", "36%", "36%", "34%", "38%", "36%", "37%"],
    ["Undecided", "28%", "26%", "30%", "27%", "30%", "30%"],
  ),
  [D("3d5gS/1")]: rows(
    ["2025 Jul-Sep", "<b>National", "<b>NSW", "<b>Victoria", "<b>Queensland"],
    ["Labor Party", "36%", "36%", "35%", "35%"], ["Liberal-National Coalition", "28%", "30%", "29%", "29%"],
    ["Green", "12%", "11%", "13%", "10%"], ["One Nation", "10%", "11%", "8%", "10%"],
    ["Independents", "8%", "7%", "6%", "9%"], ["Others", "7%", "5%", "8%", "6%"],
  ),
  [D("IkgKj/1")]: rows(
    ["2025 Jul-Sep 2025 Sussan Ley", "<b>National", "<b>Trade qualification", "<b>Higher education", "<b>Lower income", "<b>Middle income", "<b>Higher income"],
    ["Good", "39%", "35%", "49%", "34%", "39%", "44%"], ["Poor", "30%", "31%", "27%", "32%", "30%", "30%"],
    ["Undecided", "31%", "35%", "24%", "33%", "31%", "26%"],
  ),
  [D("Tg93r/2")]: rows(
    ["2026 Oct - Dec", "Male", "Female"], ["Green", "12%", "13%"], ["Labor Party", "27%", "27%"],
    ["Independents", "6%", "6%"], ["Others", "4%", "6%"], ["Liberal-National Coalition", "25%", "22%"], ["One Nation", "26%", "25%"],
  ),
  [D("ULy5H/1")]: rows(
    ["2026 Oct - Dec", "18-34 years", "35-54 years", "55+ years"], ["Green", "24%", "12%", "5%"],
    ["Labor Party", "33%", "28%", "23%"], ["Independents", "5%", "6%", "7%"], ["Others", "6%", "6%", "4%"],
    ["Liberal-National Coalition", "17%", "22%", "30%"], ["One Nation", "16%", "27%", "32%"],
  ),
  [D("bRo6W/1")]: rows(
    ["2026 Oct - Dec", "Lower income", "Middle income", "Higher income"], ["Green", "10%", "13%", "14%"],
    ["Labor Party", "25%", "28%", "31%"], ["Independents", "7%", "6%", "5%"], ["Others", "6%", "4%", "4%"],
    ["Liberal-National Coalition", "24%", "22%", "24%"], ["One Nation", "27%", "27%", "21%"],
  ),
  [D("BKsxW/4")]: rows(
    ["Date", "Men", "Women"], ["Election 2025", "7", "6"], ["July-Spetember 2025", "10", "9"],
    ["October-December 2025", "12", "14"], ["January-March 2026", "22", "22"], ["April-May 2026", "22", "24"],
  ),
  [D("ah4lz/2")]: rows(
    ["Date", "18-34 years", "35-54 years", "55+ years"], ["Election 2025", "4", "7", "7"],
    ["July-Spetember 2025", "7", "11", "11"], ["October-December 2025", "8", "14", "17"],
    ["January-March 2026", "13", "23", "28"], ["April-May 2026", "15", "22", "31"],
  ),
  [D("8dvWZ/2")]: rows(
    ["Date", "Inner City", "Suburban", "Regional", "Rural"], ["Election 2025", "2", "7", "8", "9"],
    ["July-Spetember 2025", "7", "9", "10", "13"], ["October-December 2025", "12", "12", "15", "15"],
    ["January-March 2026", "16", "22", "26", "27"], ["April-May 2026", "18", "24", "25", "27"],
  ),
  [D("VdZUx/2")]: rows(
    ["Date", "Lower income", "Middle income", "Higher income"], ["Election 2025", "6", "10", "4"],
    ["July-Spetember 2025", "12", "12", "7"], ["October-December 2025", "16", "13", "11"],
    ["January-March 2026", "26", "21", "20"], ["April-May 2026", "29", "24", "19"],
  ),
};

function stateTable(rowsForState) {
  return rows(["State", "2022 Election", "Apr-Jun 2023", "Jul-Sep 2023", "Oct-Dec 2023", "Feb-Apr 2024"], ...rowsForState);
}
function partyTable(period) {
  return (one, two, green, nation, uap, ind, other) => [one, two, green, nation, uap, ind, other];
}
for (const [id, data] of Object.entries({
  "kd0aQ/1": [["Labor Party", "33%", "43%", "40%", "36%", "32%"], ["Liberal-National Coalition", "37%", "31%", "34%", "34%", "36%"], ["Green", "10%", "9%", "10%", "12%", "11%"], ["One Nation", "5%", "6%", "6%", "5%", "5%"], ["United Australia", "8%", "1%", "1%", "1%", "1%"], ["Independents", "4%", "8%", "8%", "9%", "11%"], ["Others", "4%", "2%", "2%", "3%", "3%"]],
  "naLRZ/2": [["Labor Party", "33%", "42%", "40%", "38%", "33%"], ["Liberal-National Coalition", "33%", "27%", "29%", "30%", "34%"], ["Green", "14%", "13%", "13%", "12%", "12%"], ["One Nation", "4%", "4%", "4%", "7%", "5%"], ["United Australia", "7%", "2%", "2%", "2%", "3%"], ["Independents", "6%", "8%", "9%", "8%", "10%"], ["Others", "4%", "3%", "3%", "4%", "4%"]],
  "k8PKK/2": [["Labor Party", "27%", "34%", "30%", "33%", "29%"], ["Liberal-National Coalition", "40%", "33%", "37%", "35%", "40%"], ["Green", "13%", "14%", "12%", "12%", "12%"], ["One Nation", "7%", "9%", "8%", "8%", "9%"], ["United Australia", "2%", "2%", "2%", "1%", "2%"], ["Independents", "5%", "7%", "9%", "8%", "7%"], ["Others", "6%", "2%", "2%", "2%", "2%"]],
  "CrFGp/2": [["Labor Party", "37%", "46%", "34%", "34%", "32%"], ["Liberal-National Coalition", "35%", "29%", "35%", "37%", "35%"], ["Green", "13%", "12%", "13%", "13%", "13%"], ["One Nation", "4%", "3%", "3%", "2%", "6%"], ["United Australia", "2%", "1%", "1%", "2%", "1%"], ["Independents", "2%", "7%", "11%", "9%", "10%"], ["Others", "7%", "2%", "2%", "3%", "4%"]],
  "T0wyb/1": [["Labor Party", "35%", "46%", "43%", "43%", "34%"], ["Liberal-National Coalition", "36%", "22%", "24%", "24%", "32%"], ["Green", "13%", "14%", "11%", "11%", "17%"], ["One Nation", "5%", "6%", "7%", "7%", "3%"], ["United Australia", "4%", "0%", "3%", "2%", "0%"], ["Independents", "3%", "8%", "10%", "7%", "11%"], ["Others", "6%", "4%", "2%", "6%", "1%"]],
  "yfMPj/2": [["Labor Party", "31%", "44%", "39%", "38%", "35%"], ["Liberal-National Coalition", "27%", "19%", "23%", "22%", "24%"], ["Green", "22%", "23%", "24%", "24%", "21%"], ["One Nation", "3%", "4%", "4%", "4%", "4%"], ["United Australia", "4%", "2%", "2%", "2%", "3%"], ["Independents", "7%", "6%", "6%", "7%", "8%"], ["Others", "5%", "2%", "2%", "3%", "3%"]],
  "DTow9/2": [["Labor Party", "34%", "39%", "36%", "34%", "31%"], ["Liberal-National Coalition", "32%", "29%", "32%", "32%", "34%"], ["Green", "12%", "11%", "11%", "11%", "14%"], ["One Nation", "7%", "7%", "7%", "7%", "7%"], ["United Australia", "5%", "2%", "2%", "1%", "1%"], ["Independents", "5%", "9%", "11%", "11%", "10%"], ["Others", "6%", "3%", "2%", "4%", "3%"]],
  "a1maH/2": [["Labor Party", "33%", "42%", "38%", "38%", "30%"], ["Liberal-National Coalition", "46%", "37%", "40%", "40%", "46%"], ["Green", "5%", "4%", "3%", "3%", "4%"], ["One Nation", "4%", "5%", "5%", "6%", "5%"], ["United Australia", "6%", "1%", "1%", "1%", "0%"], ["Independents", "2%", "9%", "10%", "9%", "12%"], ["Others", "4%", "2%", "2%", "3%", "2%"]],
})) NATIVE[D(id)] = stateTable(data);

const smruGData = rows(
  ["", "", "2019 Election", "Apr-Jun 2021", "Change "],
  "Liberal-National Coalition", ["Male", "", "42%", "41%", "-1%"], ["Female", "", "41%", "37%", "-4%"],
  "Labor Party", ["Male", "", "33%", "34%", "1%"], ["Female", "", "33%", "35%", "2%"],
  "Green", ["Male", "", "8%", "10%", "2%"], ["Female", "", "13%", "13%", ""],
  "One Nation", ["Male", "", "3%", "4%", "1%"], ["Female", "", "3%", "4%", "1%"],
  "independents", ["Male", "", "3%", "8%", "5%"], ["Female", "", "4%", "7%", "3%"],
  "Others", ["Male", "", "11%", "4%", "-7%"], ["Female", "", "5%", "3%", "-2%"],
);
NATIVE["https://datawrapper.dwcdn.net/smruG/4/"] = `window.__DW_SVELTE_PROPS__ = JSON.parse(${JSON.stringify(JSON.stringify({ data: { chartData: smruGData } }))});`;

// Native article excerpts underpin all article-sourced fields and partial
// subgroup rows. They are independently repeated here so an errant catalogue
// number cannot manufacture its own passing fake source.
const PROSE = {
  "2021-q2": [
    "The quarterly analysis is based on surveys conducted in April, May and June with responses from 5228 eligible voters, with the figures collated to show results by age and gender.",
    "the margin of error in the quarterly analysis is 1.4 per cent for the national primary vote and 1.9 per cent for the results by gender.",
    "the Coalition's primary vote has fallen from 41 to 39 per cent nationwide since the election.",
    "Mr Morrison has a clear advantage over Labor leader Anthony Albanese as preferred prime minister across the board, ahead 45 per cent to 22 per cent among women and 49 per cent to 26 per cent among men.",
    "The Coalition also lost ground among voters aged from 35 to 54, sliding from a primary vote of 39 per cent at the election to 35 per cent during the quarter.",
    "Labor did not benefit from the change, however, with its primary vote falling from 41 to 36 per cent in this age group as voters moved to the Greens, One Nation and others.",
    "Labor increased its primary vote from 23 to 30 per cent among people aged 55 and over. The Coalition's support among this group slipped from 52 to 51 per cent within the margin of error.",
  ],
  "2021-q3": [
    "The exclusive results compile responses over the past three months from 4820 voters in the Resolve Political Monitor conducted for The Sydney Morning Herald and The Age, producing estimates with a margin of error of 1.4 per cent.",
    "remains behind Mr Morrison as preferred prime minister nationwide, with a gap of 45 to 25 per cent over three surveys in the quarter to the end of September.",
    "Primary vote support for the federal government has fallen to 40 per cent in NSW and 37 per cent in Victoria amid disputes.",
    "But Labor has also lost ground in the two states since the election, down from 35 to 32 per cent in NSW and 37 to 35 per cent in Victoria.",
    "The government's primary vote in Queensland remains below the 44 per cent result at the last election but rose from 39 in the June quarter to 42 per cent in the September quarter.",
    "The Resolve results for the September quarter suggest 39 per cent support for the Coalition, 33 per cent for Labor and 28 per cent for all others.",
    "NSW voters consider Mr Morrison their preferred prime minister, giving him a lead of 46 to 26 per cent over Labor leader Anthony Albanese.",
    "But Victorians consider Mr Morrison their preferred prime minister over Labor leader Anthony Albanese, by a margin of 41 to 27 per cent during the last three months.",
    "Mr Morrison has improved, with Queensland voters who consider him their preferred prime minister by 51 to 18 per cent over Mr Albanese.",
    "42 per cent of Victorian voters said it was \"good\" in the September quarter, down from 49 per cent in the previous period. The number who rated him \"poor\" rose to 50 per cent from 41 per cent.",
    "30 per cent of Victorian voters said it was \"good\" in the September quarter, down from 32 per cent in the previous period. The number who said it was \"poor\" rose to 47 per cent from 44 per cent.",
    "47 per cent of NSW voters said it was \"good\" in the September quarter, down from 56 per cent in the previous quarter. The number who said it was \"poor\" rose to 46 per cent from 35 per cent in the previous quarter.",
    "54 per cent of Queensland voters said it was \"good\" compared to 49 per cent who said the same in the previous quarter. The number who said it was \"poor\" fell slightly to 38 per cent compared to 39 per cent, with the rest undecided.",
    "This meant Mr Albanese had negative performance ratings in the three big east-coast states: minus 26 percentage points in Queensland, minus 17 in Victoria and minus 13 in his home state of NSW.",
    "compared to a positive rating of 1 percentage point in NSW and minus 8 in Victoria.",
    "Mr Morrison had a net positive rating of 16 percentage points among voters in Queensland.",
    "When Queensland voters rated Mr Albanese, 25 per cent considered his performance to be \"good\" while 52 per cent said it was \"poor\".",
  ],
  "2022-q1": [
    "is based on responses from 4578 voters from the middle of January to the days after the federal budget on March 29.",
    "starts the campaign with a Coalition primary vote of 34 per cent nationwide.",
    "Labor has lifted its national primary vote from 33 per cent at the last election to 36 per cent in the new Resolve quarterly analysis.",
    "the margin of error in the quarterly analysis is 1.4 per cent for the national primary vote.",
    "the state results were based on 347 respondents.",
    "the margin of error for the Western Australia results is 5.3 per cent and for the South Australian results is 6.2 per cent.",
  ],
  "2022-q4": [
    "is based on responses from 4608 voters over three surveys from October to December.",
    "The final responses came before Albanese unveiled price caps on coal and gas with state premiers on December 9.",
    "with a lead of 53 to 19 per cent.",
    "has lifted the party's primary vote to 40 per cent nationwide.",
    "its primary vote falling from 36 per cent at the election to 31 per cent in the quarterly analysis.",
    "The Greens have held their vote steady at 12 per cent while the primary vote for independent candidates has risen from 5 per cent at the election to 8 per cent in the quarterly report.",
    "the margin of error in the quarterly analysis is 1.4 per cent for the national primary vote.",
    "the state results were based on 484 respondents.",
  ],
  "2023-q2": [
    "based on responses from 4587 voters from April to June.",
    "Labor increased its primary vote to 41 per cent nationwide over the three months to June, up from 40 per cent in the three months to December last year.",
    "Voters favour Albanese over Dutton as preferred prime minister by 54 to 21 per cent nationwide.",
    "its primary vote falling from 36 per cent at the election to 31 per cent in the December quarter and 29 per cent in the June quarter.",
    "the margin of error in the quarterly analysis is 1.4 per cent for the national primary vote.",
  ],
  "2023-q4": [
    "is based on responses from 4818 voters over three surveys from October to December.",
    "while the Coalition's primary vote has fallen to 32 per cent from 36 per cent at the election.",
    "Albanese has retained his advantage as preferred prime minister, favoured by 43 per cent of voters compared to 27 per cent who back Opposition Leader Peter Dutton.",
    "where 39 per cent prefer Albanese and 32 per cent name Dutton.",
    "40 per cent of men considered Albanese's performance to be good and 49 per cent said it was poor, resulting in a net rating of minus 9 percentage points.",
    "Among women, however, 39 per cent considered his performance to be good and 42 per cent thought it was poor, resulting in a net rating of minus 3 per cent.",
    "Thirty-six per cent of men said Dutton's performance was good and 45 per cent said it was poor, generating a net rating of minus 9 per cent.",
    "Among women, 31 per cent said his performance was good and 39 per cent said it was poor, resulting in a net rating of minus 8 per cent.",
  ],
  "2024-q2": [
    "The Resolve quarterly analysis is based on responses from 4614 voters over three surveys from February to April.",
    "Labor's core support has fallen from 34 per cent in February to 32 per cent in March and 30 per cent in April, giving it a primary vote of 32 per cent over the quarter. The Coalition primary vote over the last three months is 36 per cent nationwide.",
    "with a national lead of 40 to 31 per cent.",
    "he is now the preferred prime minister by a margin of 40 to 34 per cent.",
  ],
  "2024-q3": [
    "is based on responses from 4620 voters from July to September.",
    "with 35 per cent support each, while 30 per cent of voters are undecided.",
    "Albanese has a slight edge, ahead by 39 to 33 per cent in Victoria and 36 to 34 per cent in NSW.",
    "he leads as preferred prime minister by 40 to 29 per cent.",
    "a margin of error of 1.4 percentage points.",
  ],
  "2024-q4": [
    "is based on responses from 4831 voters from October to December 2024.",
    "with 37 per cent support for Albanese and 36 per cent for Dutton.",
    "The quarterly survey shows the Greens have kept their primary vote at 12 per cent nationally.",
    "a margin of error of 1.4 percentage points for the national findings.",
  ],
  "2025-q3": [
    "is based on responses from 5911 voters from July to September. It has a margin of error of 1.3 per cent.",
    "Labor's national primary vote has increased by one percentage point – from 35 to 36 per cent – since the last election.",
    "The Coalition's national primary vote has slipped four percentage points in the same time – from 32 per cent to 28 per cent.",
    "The Greens' overall share of the national vote has held steady at 12 per cent since the election, but its support in former inner-city strongholds has slipped 4 percentage points from 16 to 12 per cent.",
    "Labor's improved from 32 to 35 per cent.",
    "has overseen a decline in the party's primary vote among women from 31 per cent to 26 per cent.",
    "One Nation's share of the national primary vote has increased by 4 per cent since the last election, from 6 to 10 percentage points.",
  ],
  "2026-rolling": [
    "The Resolve analysis covers 12 months of polling from May 2025 to May 2026 and is broken up into quarterly data. The sample size for each set of quarterly data is about 5400 people, and has a margin of error of about 1.3 per cent.",
    "Twelve months ago, just after the last election, 7 per cent of men and 6 per cent of women said they would vote for One Nation. Since then, support among men has risen to 22 per cent and among women it has risen to 24 per cent.",
    "In the most recent Resolve Political Monitor, One Nation recorded 24 per cent of the primary vote, just four percentage points behind Labor's 28 per cent and ahead of the Coalition on 23 per cent.",
    "The huge rise in support for One Nation among those aged over 55 has come equally from Labor and Coalition, with support for the government falling 8 percentage points to 24 per cent and 11 percentage points to 29 per cent for the Coalition.",
    "According to Resolve, people with a higher education who now say they support One Nation has grown from 2 per cent to 15 per cent, while among people with a high school education support has risen from 8 to 26 per cent and from 8 to 28 per cent for people with a trade qualification.",
    "Almost one in three retirees, 29 per cent, now support One Nation, up from 7 per cent a year ago, while 22 per cent of both unemployed and employed people back the party.",
  ],
};
PROSE["2026-q4"] = [
  "The margin of error in the year's quarterly polls was 1.3 per cent in the March and June quarterly results, based on a sample size of 5400 people, while the margin of error in the September and December polls was 1.2 per cent, based on a sample of 6750 people.",
  "By the December quarter of 2026, that primary vote was down to just 27 per cent.",
  "By the end of 2026, it had improved by just 1 point to 24 per cent in the December quarter.",
  "The Coalition's support crashed nine percentage points from 32 per cent at the last election to 23 per cent by the March quarter of 2026.",
  "Taylor's results were the most volatile, starting with a preferred-PM rating of 31 per cent in the March 2026 quarter poll – four points behind Albanese.",
  "In the June quarter, Taylor was one percentage point ahead of Albanese, leading 33-32 as preferred prime minister, but with 36 per cent of voters undecided.",
  "After Hanson entered the race, Taylor fell by 13 percentage points, and in the September quarter, only 20 per cent of Australians wanted him to be prime minister, while Hanson was the preferred leader of Australia for 26 per cent of respondents.",
  "But by the December quarter, as Labor's economic woes increased, Taylor recovered 4 percentage points to end the year on 24 per cent.",
  "Albanese's standing as preferred prime minister has taken a hit since the May 2025 election, tumbling from 47 per cent down to 30 per cent in the December quarter of this year.",
  "One in four Australians want her to be prime minister – a remarkable result for a third-party candidate in a two-party political system.",
  "The populist party's climb from negligible 6 per cent support just after the last federal election to 25 per cent now is the story of the political year.",
  "support for the ALP among men falling to 31 per cent in the March quarter of this year and then diving to 27 per cent by December.",
  "by December, the Coalition still won only 22 per cent of women's first preferences in the Resolve poll. Earlier, the figure had plunged to 22 per cent in the March 2026 quarter.",
  "Male Coalition voters have remained steady on 25 per cent throughout the year.",
  "One Nation began the year with a 28 per cent primary vote among over 55s, one percentage point behind the Coalition on 29 per cent.",
  "Labor is the most popular party with high-income earners (31 per cent), despite its roots as the party of the working class, ahead of 24 per cent for the Coalition, 21 per cent for One Nation and a 4 per cent primary vote for the Greens.",
  "Labor is performing well in Queensland, a state it had struggled in for years at a federal level until the last election, recording a 28 per cent primary vote. That's one point ahead of One Nation (27 per cent) by year's end, while the Liberal National Party trails on 21 per cent.",
  "the federal Coalition is leading with a primary vote of 28 per cent, ahead of Labor (25 per cent) and One Nation (25 per cent).",
  "where federal Labor (28 per cent) is neck and neck with One Nation (27 per cent) and well ahead of the Coalition (23 per cent).",
  "Labor's support has fallen dramatically in the suburbs from 31 per cent to 24 per cent in just one year, while support for the Coalition has climbed. Support for the Coalition rose two percentage points to 26 per cent over the year and One Nation's support grew to 26 per cent.",
  "support for Labor has barely shifted in 2026, falling two points from 33 to 31 per cent.",
  "Support for Labor in rural and regional areas has barely moved, sitting at 30 per cent. The Coalition's support has also barely shifted in these areas, ending the year on 22 per cent each.",
];

const CONFIGS = {
  "2021-q3": { 3768: ["kAXLV"], 3770: ["8sq9N"] },
  "2022-q1": { 6567: ["7Yrtn"], 6568: ["3bvvh", "zdxyS", "0BO3r", "0mUx8", "eeTK2"] },
  "2022-q4": { 12723: ["RLTEY"], 12726: ["T1P41"] },
  "2023-q2": { 18142: ["r42Ey"], 18152: ["MvgI2"], 18151: ["G5mrq"], 18163: ["ISqRl", "HBit5", "9uBm7"] },
  "2023-q4": { 23981: ["FhZ7p", "8a54g", "odzP1"], 23984: ["R3due"], 23986: ["4Q9xZ"] },
  "2024-q2": { 28370: ["kd0aQ", "naLRZ", "k8PKK", "CrFGp", "T0wyb"], 28366: ["yfMPj", "DTow9", "a1maH"] },
  "2024-q3": { 34429: ["FtOxT"], 34428: ["RvXKw"] },
  "2024-q4": { 38194: ["lk9W8"], 38195: ["qnaL5"] },
  "2025-q3": { 49632: ["3d5gS"], 49634: ["IkgKj"] },
  "2026-q4": { 64108: ["Tg93r"], 64135: ["ULy5H"], 64141: ["bRo6W"] },
};
const DIRECT = { "2021-q1": ["smruG"], "2021-q3": ["ODu87"], "2022-q4": ["Yv31I"], "2023-q4": ["Y96Lq", "FjEmR", "QaR89"], "2024-q2": ["o0KBr", "d9eKF"], "2024-q3": ["J0t6V"], "2026-rolling": ["BKsxW", "ah4lz", "8dvWZ", "VdZUx"] };

function articleHtml(id, published, prose) {
  const configs = Object.keys(CONFIGS[id] ?? {}).map((cid) => `configs/graphic-embed/${cid}.json`).join(" ");
  const directs = (DIRECT[id] ?? []).map((cid) => `https://datawrapper.dwcdn.net/${cid}/`).join(" ");
  return `<html><head><script type="application/ld+json">{"datePublished":"${published}"}</script></head><body>${directs} ${configs}<p>${prose.join("</p><p>")}</p></body></html>`;
}

function sourcesWithDefaults(overrides = {}) {
  const articles = Object.fromEntries(CATALOGUE.waves.map((w) => [w.article, articleHtml(w.id, w.publishedUtc, PROSE[w.id] ?? [])]));
  articles[CATALOGUE.rollingAnalysis.article] = articleHtml("2026-rolling", CATALOGUE.rollingAnalysis.publishedUtc, PROSE["2026-rolling"]);
  const configs = {};
  for (const [id, group] of Object.entries(CONFIGS)) {
    for (const [configId, publicIds] of Object.entries(group)) {
      configs[`https://www.smh.com.au/interactive/hub/configs/graphic-embed/${configId}.json`] = JSON.stringify({
        config: { headline: `Native source ${configId}` },
        data: publicIds.map((publicId) => ({ label: `${configId} ${publicId}`, desktopGraphicSource: `https://datawrapper.dwcdn.net/${publicId}/` })),
      });
    }
  }
  const oct = CATALOGUE.waves.find((w) => w.id === "2026-q4").parts[0];
  const nov = CATALOGUE.waves.find((w) => w.id === "2026-q4").parts[1];
  const dec = CATALOGUE.waves.find((w) => w.id === "2026-q4").parts[2];
  articles[oct.article] = `<html><script>{"datePublished":"${oct.publishedUtc}"}</script><p>a majority of the 2250 voters Resolve Political Monitor surveyed from Tuesday to Saturday of last week. October 11, 2026 — 6:00pm</p></html>`;
  articles[nov.article] = `<html><script>{"datePublished":"${nov.publishedUtc}"}</script><p>The survey of 2250 voters was conducted by Resolve Political Monitor from November 2 to 7.</p></html>`;
  articles[dec.article] = `<html><script>{"datePublished":"${dec.publishedUtc}"}</script><p>The Resolve Political Monitor poll, conducted for this masthead from December 1-5, had a margin of error of plus or minus 2.1 per cent.</p></html>`;
  const out = new Map([...Object.entries(NATIVE), ...Object.entries(articles), ...Object.entries(configs)]);
  for (const [key, value] of Object.entries(overrides)) {
    if (value === null) out.delete(key);
    else out.set(key, value);
  }
  return out;
}
function fakeFetcher(overrides) {
  const sources = sourcesWithDefaults(overrides);
  const calls = [];
  const fetchText = async (url) => {
    calls.push(url);
    if (!sources.has(url)) throw new Error(`Unexpected or missing exact source URL: ${url}`);
    return sources.get(url);
  };
  return { fetchText, calls, sources };
}

let passed = 0;
const check = (name, fn) => {
  fn();
  passed++;
  console.log(`ok ${passed} - ${name}`);
};
const wave = (id) => CATALOGUE.waves.find((w) => w.id === id);
const findTable = (w, measurement, kind, group) => w.tables.find((t) => t.measurement === measurement && t.kind === kind && t.group === group);

check("catalogue contains the exact release and historical sets", () => {
  assert.equal(CATALOGUE.waves.length, 14);
  assert.equal(CATALOGUE.waves.filter((w) => w.kind === "standalone-quarter").length, 11);
  assert.equal(CATALOGUE.waves.filter((w) => w.kind === "year-review-quarter").length, 3);
  assert.equal(CATALOGUE.historicalWaves.length, 10);
  assert.deepEqual(CATALOGUE.historicalWaves.map((w) => w.id), CATALOGUE.waves.slice(0, 10).map((w) => w.id));
  assert.equal(CATALOGUE.noStandaloneArticle.length, 9);
  assert.ok(CATALOGUE.noStandaloneArticle.every((r) => r.includeInPollRows === false));
  assert.ok(CATALOGUE.waves.every((w) => !CATALOGUE.noStandaloneArticle.some((g) => g.id === w.id)));
});

check("all top-level response fields are complete and null-safe", () => {
  for (const w of CATALOGUE.waves) {
    assert.deepEqual(Object.keys(w.total), PRIMARY_KEYS);
    assert.deepEqual(Object.keys(w.preferredPm), ["alb", "opp", "oppName", "han", "undecided"]);
    for (const key of ["id", "label", "kind", "dateStart", "date", "datePrecision", "article", "published", "publishedUtc", "sample", "moe", "total", "preferredPm", "parts", "tables", "provenanceNotes"])
      assert.ok(Object.hasOwn(w, key), `${w.id} missing ${key}`);
  }
  for (const t of [...CATALOGUE.waves.flatMap((w) => w.tables), ...CATALOGUE.rollingAnalysis.tables]) {
    assert.ok(["all-voters", "state", "gender", "age", "income", "other"].includes(t.kind));
    assert.ok(["primary", "performance", "preferred-pm"].includes(t.measurement));
    assert.ok(t.source && t.group && t.id && t.native.layout);
    if (t.measurement === "primary") assert.deepEqual(Object.keys(t.responses), PRIMARY_KEYS);
    if (t.measurement === "preferred-pm") assert.deepEqual(Object.keys(t.responses), PREFERRED_PM_KEYS);
    if (t.measurement === "performance") assert.deepEqual(Object.keys(t.responses), PERFORMANCE_KEYS);
  }
});

check("corrected national figures retain independently sourced categories", () => {
  assert.deepEqual(wave("2021-q2").total, { alp: 35, lnp: 39, grn: 11, onp: 4, uap: null, ind: 8, oth: 4 });
  assert.ok(wave("2021-q2").tables[0].native.evidenceArticle === "2021-q3");
  assert.deepEqual(wave("2022-q4").total, { alp: 40, lnp: 31, grn: 12, onp: 4, uap: 2, ind: 8, oth: 3 });
  assert.equal(wave("2023-q4").total.alp, 37);
  assert.equal(wave("2024-q3").total.lnp, 37);
  assert.deepEqual(wave("2024-q4").total, { alp: 29, lnp: 38, grn: 12, onp: 6, uap: null, ind: 11, oth: 4 });
  assert.equal(wave("2022-q1").tables.find((t) => t.group === "South Australia").responses.onp, 0);
});

check("publication timestamps and fieldwork precision are source-native", () => {
  assert.equal(wave("2021-q2").published, "2021-07-06T05:00");
  assert.equal(wave("2024-q3").published, "2024-09-22T18:00");
  assert.equal(wave("2026-rolling"), undefined); // rolling is not a quarter row
  assert.equal(CATALOGUE.rollingAnalysis.published, "2026-06-04T04:00");
  assert.equal(wave("2022-q1").dateStart, null);
  assert.equal(wave("2022-q1").date, null);
  assert.match(wave("2022-q1").datePrecision, /imprecise-named-period/);
  assert.equal(wave("2024-q4").date, null);
  assert.match(wave("2024-q4").datePrecision, /conflicting-named-period/);
  assert.equal(wave("2022-q4").date, null);
  assert.equal(wave("2026-q4").dateStart, "2026-10-06");
  assert.equal(wave("2026-q4").date, "2026-12-05");
});

check("exact and non-exact preferred-PM values cannot be inferred", () => {
  assert.deepEqual(wave("2021-q2").preferredPm, { alb: null, opp: null, oppName: "Scott Morrison", han: null, undecided: null });
  assert.deepEqual(wave("2025-q3").preferredPm, { alb: null, opp: null, oppName: null, han: null, undecided: null });
  assert.equal(wave("2026-q1").preferredPm.alb, null);
  assert.equal(wave("2026-q1").preferredPm.opp, 31);
  assert.equal(wave("2026-q3").preferredPm.opp, 20);
  assert.equal(wave("2026-q3").preferredPm.han, 26);
  assert.equal(wave("2026-q4").preferredPm.han, null);
  assert.ok(wave("2026-q4").provenanceNotes.some((n) => n.includes("One in four Australians want her")));
  assert.ok(wave("2026-q4").provenanceNotes.some((n) => n.includes("han=null, not han=25")));
});

check("Q4 parts are exact where sourced, with no December sample residual", () => {
  const parts = wave("2026-q4").parts;
  assert.deepEqual(parts.map((p) => [p.dateStart, p.date, p.sample]), [
    ["2026-10-06", "2026-10-10", 2250], ["2026-11-02", "2026-11-07", 2250], ["2026-12-01", "2026-12-05", null],
  ]);
  assert.ok(parts.every((p) => p.article.startsWith(SMH) && p.publishedUtc));
  const highIncome = findTable(wave("2026-q4"), "primary", "income", "Higher income");
  assert.equal(highIncome.responses.grn, 14);
  assert.match(highIncome.notes.join(" "), /GRN=14 conflicts with article prose GRN=4/);
});

check("rolling analysis is a separate approximate, five-block, Apr–May series", () => {
  const r = CATALOGUE.rollingAnalysis;
  assert.equal(r.kind, "rolling-analysis");
  assert.equal(r.sample, null); assert.equal(r.moe, null);
  assert.equal(r.sampleApprox, 5400); assert.equal(r.moeApprox, 1.3);
  assert.equal(r.tables.length, 67);
  assert.deepEqual([...new Set(r.tables.map((t) => t.block))].sort(), ["2025-election", "2025-q3", "2025-q4", "2026-apr-may", "2026-q1"].sort());
  assert.equal(r.tables.filter((t) => t.block === "2026-apr-may").length, 19);
  assert.ok(r.tables.every((t) => t.native.sourcePeriod !== "Apr-Jun 2026"));
  assert.equal(r.latestMonthlyContext.notQuarterly, true);
  assert.deepEqual(r.latestMonthlyContext.total, { alp: 28, lnp: 23, grn: null, onp: 24, uap: null, ind: null, oth: null });
});

await (async () => {
  const fake = fakeFetcher();
  const checked = await buildCatalogue({ fetchText: fake.fetchText });
  check("injected fakes independently verify all source values and links", () => {
    assert.deepEqual(checked, CATALOGUE);
    assert.ok(fake.calls.length > 70, `only ${fake.calls.length} evidence URLs fetched`);
    assert.equal(fake.calls.filter((url) => url.includes("graphic-embed")).length, 24);
    assert.equal(fake.calls.filter((url) => url.includes("/data.json")).length, 0);
    assert.equal(fake.calls.filter((url) => url.includes("trove") || url.includes("bludger")).length, 0);
    assert.ok(fake.sources.has(D("bRo6W/1")));
  });
})();

await (async () => {
  const fake = fakeFetcher({ [wave("2021-q2").article]: articleHtml("2021-q2", wave("2021-q2").publishedUtc, PROSE["2021-q2"].join(" ").replace("5228", "5229").split(/(?<=\.)\s+/)) });
  await assert.rejects(() => buildCatalogue({ fetchText: fake.fetchText }), (error) => {
    assert.ok(error instanceof CatalogueSourceError);
    assert.match(error.message, /2021-q2.*5228/);
    return true;
  });
  check("a changed native article sample fails verification", () => assert.ok(true));
})();

await (async () => {
  const wrong = NATIVE[D("lk9W8/3")].replace('Labor Party\t29%\t29%', 'Labor Party\t28%\t29%');
  const fake = fakeFetcher({ [D("lk9W8/3")]: wrong });
  await assert.rejects(() => buildCatalogue({ fetchText: fake.fetchText }), /2024-q4:primary:all-voters:national:lk9W8: alp catalogue 29 != native 28/);
  check("a changed native chart figure fails verification", () => assert.ok(true));
})();

await (async () => {
  const configUrl = "https://www.smh.com.au/interactive/hub/configs/graphic-embed/3768.json";
  const fake = fakeFetcher({ [configUrl]: JSON.stringify({ config: { headline: "Federal primary vote" }, data: [{ label: "National", desktopGraphicSource: "https://datawrapper.dwcdn.net/notTheNativeChart/" }] }) });
  await assert.rejects(() => buildCatalogue({ fetchText: fake.fetchText }), /config 3768 no longer links kAXLV/);
  check("a broken SMH config-to-Datawrapper link fails verification", () => assert.ok(true));
})();

await (async () => {
  await assert.rejects(() => buildCatalogue(), /requires \{ fetchText \}/);
  check("verification cannot silently degrade to the stored catalogue", () => assert.ok(true));
})();

console.log(`RESOLVE_CATALOGUE_TEST_STATUS ${JSON.stringify({ checks: passed, offline: true, waves: CATALOGUE.waves.length, historicalWaves: CATALOGUE.historicalWaves.length, noStandaloneArticle: CATALOGUE.noStandaloneArticle.length, releaseTables: CATALOGUE.waves.reduce((n, w) => n + w.tables.length, 0), rollingTables: CATALOGUE.rollingAnalysis.tables.length })}`);
