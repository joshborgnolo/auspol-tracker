import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { TroveOcrClient, isZoneOcr } from "./trove-ocr-fetch.mjs";

const challenge = pageType => {
  if (pageType === "wall") return `<script id="anubis_challenge" type="application/json">${JSON.stringify({ challenge: { id: "test-challenge", method: "fast", randomData: "abc", difficulty: 1 } })}</script>`;
  return "<html><body>A wall page</body></html>";
};
const calls = [];
let solved = false;
const fetchImpl = async (url, options) => {
  calls.push({ url: String(url), options });
  if (String(url).includes("/pass-challenge")) {
    solved = true;
    return new Response("found", {
      status: 302,
      headers: { location: "https://trove.nla.gov.au/", "set-cookie": "techaro-auth=verified, Path=/, Domain=nla.gov.au" },
    });
  }
  if (solved && String(url).endsWith(".pdf")) return new Response("%PDF-example-native-scan", { status: 200 });
  if (solved && String(url).includes("47164125")) return new Response(ocr, { status: 200 });
  return new Response(challenge("wall"), {
    status: 200,
    headers: { "set-cookie": "techaro-verification=session-id, Path=/" },
  });
};
const ocr = "<html><body><div class='zone'><p>Corrected text produced by Trove</p></div></body></html>";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "trove-ocr-client-"));
const client = new TroveOcrClient({ fetchImpl, cacheDir: tmp });
const text = await client.text("47164125");
assert.equal(text, ocr);
assert.equal(calls.length, 4, "initial response, challenge verification, follow-up and one OCR request only");
assert.match(calls.at(-1).options.headers.cookie, /techaro-verification=session-id/);
assert.match(calls.at(-1).options.headers.cookie, /techaro-auth=verified/);
assert.ok(!calls.at(-1).options.headers.cookie.includes("Domain"), "attributes never leak into Cookie request");
assert.equal(isZoneOcr(ocr), true);
assert.equal(isZoneOcr(challenge("wall")), false);
assert.equal(fs.readFileSync(path.join(tmp, "47164125.txt"), "utf8"), ocr, "valid rendition is cached for deterministic readers");
assert.equal(await client.text("47164125"), ocr, "second read uses the cached document");
assert.equal(calls.length, 4, "cache hit adds no network request");
const pdfResponse = await client.resource("https://trove.nla.gov.au/newspaper/rendition/nla.news-article47164125.4.pdf");
assert.equal(await pdfResponse.text(), "%PDF-example-native-scan", "native PDF resource uses the authenticated session");
fs.rmSync(tmp, { recursive: true, force: true });

const alwaysWall = new TroveOcrClient({ fetchImpl: async () => new Response(challenge("wall")) });
await assert.rejects(alwaysWall.text("231739920"), /session challenge did not clear/);
await assert.rejects(client.text("non-numeric"), /invalid Trove article id/);
console.log("Trove OCR connector: public challenge, session cookies and zone validation pass");
