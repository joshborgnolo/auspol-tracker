import { articleLink } from "../poll-articles.mjs";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { writeAtomic } from "../atomic-write.mjs";
import { normaliseEvidence } from "./verify-early-gallup-evidence.mjs";

const PDF_ID = "finding-2396-19930301-1";
const DEST = ".build/poll-articles/Morgan Gallup articles";
const REPRO = { engine: "tesseract", input: "original scanned PDF rendered at 200 dpi", command: "tesseract stdin stdout -l eng --psm 6", layout: "ordered text lines; table headers bound row interpretation" };
const sourceId = (date) => `pdf-Roy-Morgan-Research-Centre-${date}-finding-2396-19930301-1`;
const sep = " … ";
const sha = (data) => createHash("sha256").update(data).digest("hex");
const quoted = (text, fragment) => {
  if (!normaliseEvidence(text).includes(normaliseEvidence(fragment))) throw new Error(`OCR excerpt not literally recoverable: ${fragment}`);
  return fragment;
};

function imageFolder(pdfPath) {
  const dir = path.join(".matilda/ocr-morgan", PDF_ID);
  fs.mkdirSync(dir, { recursive: true });
  if (![6, 7].every((page) => fs.existsSync(path.join(dir, `page-${String(page).padStart(2, "0")}.png`)))) {
    execFileSync("pdftoppm", ["-f", "6", "-l", "7", "-r", "200", "-png", pdfPath, path.join(dir, "page")]);
  }
  return dir;
}

function ocrLines(pdfPath, page, scratch) {
  const png = path.join(scratch, `page-${String(page).padStart(2, "0")}.png`);
  const stdout = execFileSync("tesseract", ["stdin", "stdout", "-l", "eng", "--psm", "6"], {
    input: fs.readFileSync(png), encoding: "utf8", maxBuffer: 16 * 1024 * 1024,
  });
  if (!stdout.trim()) throw new Error(`page ${page}: OCR returned no text`);
  return stdout.replace(/\r/g, "").split("\n");
}

export function morganOcrRecords(capture, { writeEvidence = true } = {}) {
  const localPdf = path.join(DEST, `${sourceId("1993-03-12")}.pdf`);
  const secondPdf = path.join(DEST, `${sourceId("1993-03-10")}.pdf`);
  if (!fs.existsSync(localPdf) || !fs.existsSync(secondPdf)) throw new Error("both downloaded copies of the Morgan PDF must be present before merge");
  const first = fs.readFileSync(localPdf), second = fs.readFileSync(secondPdf);
  if (sha(first) !== sha(second)) throw new Error("the two candidates claim one PDF but have different bytes");
  if (first.subarray(0, 5).toString() !== "%PDF-") throw new Error("Morgan PDF signature is absent");
  if (!writeEvidence) {
    const cachedPdf = path.join(DEST, "Morgan_Finding_2396_1993-03-10.pdf");
    const json = path.join(DEST, "Morgan_Finding_2396.json");
    const ocr = path.join(DEST, "Morgan_Finding_2396.ocr.json");
    const htmlPath = path.join(DEST, "Morgan_Finding_2396.html");
    const payload = JSON.parse(fs.readFileSync(json, "utf8"));
    if (payload.pdf !== cachedPdf || payload.originalPdfSha256 !== sha(first)) throw new Error("cached Morgan payload does not match the retained original PDF");
    if (sha(fs.readFileSync(cachedPdf)) !== sha(first)) throw new Error("cached Morgan PDF differs from both retained source copies");
    return { sources: [sourceId("1993-03-12"), sourceId("1993-03-10")], payload, htmlPath, ocr, pdf: cachedPdf };
  }
  const scratch = imageFolder(localPdf);
  const narrativeLines = ocrLines(localPdf, 6, scratch);
  const tableLines = ocrLines(localPdf, 7, scratch);
  const narrative = narrativeLines.join("\n"), table = tableLines.join("\n");
  const requireLine = (search, fragment) => {
    const found = tableLines.find((line) => line.startsWith(search));
    if (!found) throw new Error(`missing source line ${search}`);
    return quoted(table, found);
  };
  const take = (match, field, max = 100) => {
    if (!match) throw new Error(`Narrative is missing ${field}`);
    const n = Number(match[1]);
    if (!Number.isFinite(n) || n < 0 || n > max) throw new Error(`${field}: malformed OCR figure ${match[1]}`);
    return n;
  };
  const viStart = tableLines.findIndex((line) => line.includes("FEDERAL VOTING INTENTION - HOUSE OF REPS"));
  const tppStart = tableLines.findIndex((line) => line.startsWith("TWO-PARTY PREFERRED"));
  const leadersStart = tableLines.findIndex((line) => /^[^A-Za-z]*LEADER RATINGS/.test(line));
  if (viStart < 0 || tppStart <= viStart || leadersStart <= tppStart) throw new Error("Morgan House/table ordering is not what the parser requires");
  const header = tableLines.slice(viStart, tppStart).find((line) => /^ALP\s+L-NP\s+Dem\s+Greens\s+Others$/.test(line));
  if (!header) throw new Error("printed party-column labels are missing");
  const primaryRow = requireLine("February 20/21", "February 20/21");
  const primaryParts = primaryRow.trim().split(/\s+/);
  if (primaryParts.length !== 7 || primaryParts[1] !== "20/21") throw new Error(`primary row changed shape: ${primaryRow}`);
  const primary = Object.fromEntries(["alp", "lnp", "dem", "grn", "oth"].map((part, i) => [part, Number(primaryParts[i + 2])]));
  for (const [part, value] of Object.entries(primary)) if (!(Number.isFinite(value) && value >= 0 && value <= 100)) throw new Error(`${part}: invalid printed party-share cell`);
  const tppRow = tableLines.slice(tppStart, leadersStart).find((line) => line.startsWith("February 20/21"));
  if (!tppRow) throw new Error("20–21 February two-party result is missing");
  const tppParts = tppRow.trim().split(/\s+/);
  if (tppParts.length !== 4 || tppParts[1] !== "20/21") throw new Error(`2PP row shape is wrong: ${tppRow}`);
  const tppAlp = Number(tppParts[2]), tppLnp = Number(tppParts[3]);
  if (tppAlp !== 50 || tppLnp !== 50) throw new Error(`printed 20–21 February 2PP is ${tppAlp}/${tppLnp}, not a 50/50 tie`);
  const feb21 = {
    date: "1993-02-21", dateStart: "1993-02-20",
    alp: primary.alp, lnp: primary.lnp, dem: primary.dem, grn: primary.grn, oth: primary.oth,
    raw: { ...primary, oth: primary.oth, und: null }, sample: null, published2pp: tppAlp,
    quotes: [tableLines[viStart], header, primaryRow, tableLines[tppStart], tppRow],
  };
  const narrativeFragment = (pattern, label) => {
    const line = narrativeLines.find((candidate) => pattern.test(candidate));
    if (!line) throw new Error(`Narrative line not found for ${label}`);
    return quoted(narrative, line);
  };
  const marchFrags = [
    narrativeFragment(/ALP has edged back in front of the/, "voting-intention context"),
    narrativeFragment(/poll shows support for the ALP is now/, "Labor primary share"),
    narrativeFragment(/45\.5% \(up 3%/, "Labor share and coalition share"),
    narrativeFragment(/Support for Australian Democrats is 4%/, "Democrats and Greens"),
    narrativeFragment(/and 4\.5% \(down 1\.5%\) support Independent Candidates and Other Parties/, "Independent/Other"),
    narrativeFragment(/current two-party preferred vote of 51% ALP to 49% L-NP indicates/, "published 2PP"),
    narrativeFragment(/This latest Morgan Poll is from an Australia-wide telephone survey of 1,439 electors on the/, "sample"),
    narrativeFragment(/evenings of Monday\/Tuesday March 8\/9, 1993/, "fieldwork dates"),
    narrativeFragment(/receive their first preference at the election for the House of Representatives on March 13/, "House ballot question"),
    narrativeFragment(/Of all electors surveyed 6% were undecided or didn’t give an answer on voting intention/, "raw undecided"),
    narrativeFragment(/on the Seven Network on March 10, 1993/, "publication day"),
  ];
  const march9 = {
    date: "1993-03-09", dateStart: "1993-03-08",
    alp: 45.5, lnp: 45, dem: take(/support for Australian Democrats is\s+(\d+(?:\.\d+)?)%/i.exec(narrative), "Democrats"),
    grn: take(/support for the Greens is\s+(\d+(?:\.\d+)?)%/i.exec(narrative), "Greens"),
    oth: take(/and\s+(\d+(?:\.\d+)?)%\s+\(down 1\.5%\) support Independent Candidates and Other Parties/i.exec(narrative), "Other"),
    und: take(/Of all electors surveyed\s+(\d+)%\s+were undecided or didn’t give an answer on voting intention/i.exec(narrative), "undecided"),
    sample: take(/telephone survey of\s+1,(\d{3})\s+electors/i.exec(narrative), "sample", 1_000_000) + 1000,
    published2pp: take(/two-party preferred vote of\s+(\d+(?:\.\d+)?)%\s+ALP/i.exec(narrative), "published ALP 2PP"),
    quotes: [...marchFrags],
  };
  march9.raw = { alp: march9.alp, lnp: march9.lnp, dem: march9.dem, grn: march9.grn, oth: march9.oth, und: march9.und };
  for (const f of [feb21, march9]) {
    if (Math.abs([f.alp, f.lnp, f.dem, f.grn, f.oth].reduce((a, b) => a + b, 0) - 100) > 1e-9) throw new Error(`${f.date}: printed party shares do not sum to 100`);
  }
  const basePdf = path.join(DEST, "Morgan_Finding_2396_1993-03-10.pdf");
  fs.mkdirSync(DEST, { recursive: true });
  if (!fs.existsSync(basePdf)) writeAtomic(basePdf, first);
  const payload = { document: "Roy Morgan Finding 2396", originalPdfSha256: sha(first), pdf: basePdf,
    publication: "1993-03-10", scope: "two distinct federal House voting intention waves", repro: REPRO,
    evidence: { february20_21: feb21, march8_9: march9 },
    sourceText: { narrative: narrativeLines, primaryTable: tableLines.slice(viStart, leadersStart) } };
  const ocr = path.join(DEST, "Morgan_Finding_2396.ocr.json");
  writeAtomic(ocr, JSON.stringify(payload, null, 2) + "\n");
  const text = `PRIMARY SOURCE — Roy Morgan finding 2396\n\n${marchFrags.join("\n")}\n\n${feb21.quotes.join("\n")}`;
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Roy Morgan finding 2396 — evidence extracts</title></head><body><h1>Roy Morgan finding 2396</h1><p>Released 10 March 1993. Scanned original PDF with selective House voting-intention evidence read using Tesseract. The complete original PDF is retained beside this evidence; the OCR rendition is not a page facsimile.</p><p>${text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br>")}</p></body></html>`;
  const htmlPath = path.join(DEST, "Morgan_Finding_2396.html");
  writeAtomic(htmlPath, html);
  writeAtomic(path.join(DEST, "Morgan_Finding_2396.json"), JSON.stringify(payload, null, 2) + "\n");
  return { sources: [sourceId("1993-03-12"), sourceId("1993-03-10")], payload, htmlPath, ocr, pdf: basePdf };
}

export function enrichMorganCapture(capture, { writeEvidence = true } = {}) {
  const result = morganOcrRecords(capture, { writeEvidence });
  const source = {
    id: result.sources[0], kind: "pdf-ocr", title: "Roy Morgan finding 2396 — 1993 federal election polling",
    publisher: "Roy Morgan Research Centre", published: "1993-03-10",
    html: result.htmlPath, json: path.join(DEST, "Morgan_Finding_2396.json"), ocr: result.ocr, pdf: result.pdf,
    url: articleLink(result.pdf), htmlSha256: sha(fs.readFileSync(result.htmlPath)),
    jsonSha256: sha(fs.readFileSync(path.join(DEST, "Morgan_Finding_2396.json"))), pdfSha256: sha(fs.readFileSync(result.pdf)),
    externalUrl: "https://roymorgan-cms-dev.s3.ap-southeast-2.amazonaws.com/wp-content/uploads/2022/11/14043256/19930301-1.pdf",
    articleUrl: capture.sources[result.sources[0]]?.externalUrl || "https://roymorgan-cms-dev.s3.ap-southeast-2.amazonaws.com/wp-content/uploads/2022/11/14043256/19930301-1.pdf",
  };
  const quoteOverrides = new Map([
    [ `${result.sources[0]}|1993-02-21|Morgan`, result.payload.evidence.february20_21.quotes.join(sep) ],
    [ `${result.sources[1]}|1993-03-09|Morgan`, result.payload.evidence.march8_9.quotes.join(sep) ],
  ]);
  return { ...capture, sources: { ...capture.sources, [result.sources[0]]: source, [result.sources[1]]: { ...source, id: result.sources[1] } }, quoteOverrides };
}

export function candidateFromMorganEvidence(entry, capture) {
  const rec = JSON.parse(fs.readFileSync(".build/poll-articles/Morgan Gallup articles/Morgan_Finding_2396.json", "utf8"));
  return rec.evidence[entry.date === "1993-02-21" ? "february20_21" : "march8_9"];
}

export function registerMorganEvidence() {
  return morganOcrRecords({ sources: sourceRecordsStub() });
}
function sourceRecordsStub() {
  return {
    [sourceId("1993-03-12")]: { externalUrl: "https://roymorgan-cms-dev.s3.ap-southeast-2.amazonaws.com/wp-content/uploads/2022/11/14043256/19930301-1.pdf" },
    [sourceId("1993-03-10")]: { externalUrl: "https://roymorgan-cms-dev.s3.ap-southeast-2.amazonaws.com/wp-content/uploads/2022/11/14043256/19930301-1.pdf" },
  };
}
