import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { writeAtomic } from "../atomic-write.mjs";

const sha = (value) => createHash("sha256").update(value).digest("hex");

export function normaliseNewsBankReceipt(input, { root, receiptPath, write = false }) {
  const bytes = fs.readFileSync(path.join(root, input.pdf));
  const text = execFileSync("pdftotext", ["-layout", path.join(root, input.pdf), "-"], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
  if (input.kind === "newsbank-text-rendition") return { receipt: input, text };
  const receipt = {
    ...input,
    schema: 1,
    kind: "newsbank-original-pdf",
    published: input.published || input.date,
    captureSha256: sha(bytes),
    pdfSha256: sha(bytes),
    bodyTextFile: input.pdf.replace(/\.pdf$/, ".txt"),
    bodyTextSha256: sha(text),
  };
  delete receipt.html;
  delete receipt.htmlSha256;
  delete receipt.bodyHtml;
  if (write) {
    writeAtomic(path.join(root, receipt.bodyTextFile), text);
    writeAtomic(receiptPath, JSON.stringify(receipt, null, 2) + "\n");
  }
  return { receipt, text };
}
