import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { BROWSER_UA } from "./extract-common.mjs";

const ORIGIN = "https://trove.nla.gov.au";
export const isZoneOcr = (text) => typeof text === "string" && /<div\s+class=['"]zone['"]/.test(text);
const challengeOf = (html) => html.match(/<script id="anubis_challenge" type="application\/json">([\s\S]*?)<\/script>/);

export class TroveOcrClient {
  constructor({ fetchImpl = fetch, ua = BROWSER_UA, cacheDir = null } = {}) {
    this.fetchImpl = fetchImpl;
    this.ua = ua;
    this.cacheDir = cacheDir;
    this.cookies = new Map();
  }

  saveCookies(response) {
    for (const header of response.headers.getSetCookie?.() || []) {
      const match = header.match(/^\s*([^=]+)=([^,;]+)/);
      if (match) this.cookies.set(match[1], match[2]);
    }
  }

  async request(url) {
    for (let hop = 0; hop < 8; hop++) {
      const current = new URL(url);
      if (current.origin !== ORIGIN) throw new Error(`untrusted Trove redirect: ${current.href}`);
      const cookie = [...this.cookies].map(([key, value]) => `${key}=${value}`).join("; ");
      const response = await this.fetchImpl(current, {
        headers: { "user-agent": this.ua, ...(cookie ? { cookie } : {}) },
        redirect: "manual",
        signal: AbortSignal.timeout(60_000),
      });
      this.saveCookies(response);
      const location = response.headers.get("location");
      if (response.status >= 300 && response.status < 400 && location) {
        url = new URL(location, current).href;
        continue;
      }
      return response;
    }
    throw new Error(`too many Trove redirects from ${url}`);
  }

  async passChallenge(challenge) {
    if (challenge.method !== "fast" || typeof challenge.randomData !== "string" || !challenge.id)
      throw new Error(`unsupported Trove challenge method: ${challenge.method || "unknown"}`);
    const difficulty = Number.isInteger(challenge.difficulty) ? challenge.difficulty : 1;
    if (difficulty < 1 || difficulty > 8) throw new Error(`unsupported Trove challenge difficulty: ${difficulty}`);
    let nonce = 0, response;
    do {
      response = createHash("sha256").update(challenge.randomData + nonce++).digest("hex");
    } while (!response.startsWith("0".repeat(difficulty)));
    const url = new URL(`${ORIGIN}/.within.website/x/cmd/anubis/api/pass-challenge`);
    for (const [key, value] of Object.entries({
      id: challenge.id, response, nonce: String(nonce - 1), redir: `${ORIGIN}/`, elapsedTime: "20",
    })) url.searchParams.set(key, value);
    return this.request(url);
  }

  async resource(url) {
    let response = await this.request(url);
    const preview = await response.clone().text();
    const match = challengeOf(preview);
    if (match) {
      const { challenge } = JSON.parse(match[1]);
      await this.passChallenge(challenge);
      response = await this.request(url);
    }
    return response;
  }

  async text(articleId) {
    if (!/^\d+$/.test(articleId)) throw new Error(`invalid Trove article id: ${articleId}`);
    const cacheFile = this.cacheDir ? path.join(this.cacheDir, `${articleId}.txt`) : null;
    if (cacheFile && fs.existsSync(cacheFile)) {
      const cached = fs.readFileSync(cacheFile, "utf8");
      if (isZoneOcr(cached)) return cached;
    }
    const url = `${ORIGIN}/newspaper/rendition/nla.news-article${articleId}.txt`;
    const response = await this.resource(url);
    const html = await response.text();
    if (!response.ok) throw new Error(`Trove OCR ${articleId}: HTTP ${response.status}`);
    if (challengeOf(html)) throw new Error(`Trove OCR ${articleId}: session challenge did not clear`);
    if (!isZoneOcr(html)) throw new Error(`Trove OCR ${articleId}: expected corrected OCR zones`);
    if (cacheFile) {
      fs.mkdirSync(this.cacheDir, { recursive: true });
      fs.writeFileSync(cacheFile, html);
    }
    return html;
  }
}
