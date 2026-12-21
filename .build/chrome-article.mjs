#!/usr/bin/env node
// Fetch one rendered page through the intended Chrome profile and print its DOM.
// PID-based JXA is essential here: "tell application Google Chrome" is ambiguous
// when an independent Chrome --user-data-dir process is also running.
import { execFileSync } from "node:child_process";

export const CHROME_BINARY = process.env.CHROME_BINARY || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
export const CHROME_APP = process.env.CHROME_APP || "/Applications/Google Chrome.app";
export const FAILURE = Object.freeze({
  PROFILE_JS_DISABLED: "profile_js_disabled",
  HOST_PERMISSION: "host_permission",
  TIMEOUT: "timeout",
  STALE_REFERENCE: "stale_reference",
  CONNECTION: "connection",
  PAGE_JAVASCRIPT: "page_javascript",
  UNKNOWN: "unknown",
});

export function parseChromeProcesses(text, binary = CHROME_BINARY) {
  const rows = [];
  for (const line of text.split("\n")) {
    const m = line.trim().match(/^(\d+)\s+(.+)$/);
    if (!m) continue;
    const command = m[2];
    if (!(command === binary || command.startsWith(binary + " "))) continue;
    const main = !/(?:^|\s)--type(?:=|\s)/.test(command);
    const isolated = /(?:^|\s)--user-data-dir(?:=|\s)/.test(command);
    rows.push({ pid: Number(m[1]), command, main, isolated });
  }
  return rows;
}

export function chooseChromeProcess(rows, env = process.env) {
  const mains = rows.filter((row) => row.main);
  if (env.CHROME_PID) {
    if (!/^\d+$/.test(env.CHROME_PID)) throw new Error("CHROME_PID must be a numeric process ID");
    const pid = Number(env.CHROME_PID);
    const match = mains.find((row) => row.pid === pid);
    if (!match) throw new Error(`CHROME_PID=${pid} is not a running Chrome main process`);
    return { pid, isolated: match.isolated, ignored: [], explicit: true };
  }
  const defaults = mains.filter((row) => !row.isolated);
  const isolated = mains.filter((row) => row.isolated).map((row) => row.pid);
  if (defaults.length === 1) return { pid: defaults[0].pid, isolated: false, ignored: isolated, explicit: false };
  if (defaults.length > 1) throw new Error(`multiple default-profile Chrome processes are running: ${defaults.map((row) => row.pid).join(", ")}; set CHROME_PID explicitly`);
  if (isolated.length) throw new Error(`only isolated --user-data-dir Chrome processes are running (${isolated.join(", ")}); refusing to guess a profile`);
  return null;
}

export function classifyChromeFailure(message) {
  const text = String(message || "");
  if (/Executing JavaScript through AppleScript is turned off/i.test(text)) return FAILURE.PROFILE_JS_DISABLED;
  if (/-1743\b|not authori[sz]ed|not permitted to send Apple events|Automation permission/i.test(text)) return FAILURE.HOST_PERMISSION;
  if (/-1712\b|AppleEvent timed out/i.test(text)) return FAILURE.TIMEOUT;
  if (/-1728\b|Can(?:not|'t) get (?:object|window|tab)/i.test(text)) return FAILURE.STALE_REFERENCE;
  if (/-600\b|-609\b|-611\b|Application not running|Connection (?:is )?invalid|terminated|SIGTERM|ETIMEDOUT/i.test(text)) return FAILURE.CONNECTION;
  if (/ReferenceError|SyntaxError|TypeError|JavaScript (?:execution )?error/i.test(text)) return FAILURE.PAGE_JAVASCRIPT;
  return FAILURE.UNKNOWN;
}

export function retryable(kind) {
  return [FAILURE.TIMEOUT, FAILURE.STALE_REFERENCE, FAILURE.CONNECTION].includes(kind);
}

export function describeFailure(kind, message, pid) {
  const detail = String(message || "").replace(/\s+/g, " ").slice(0, 300);
  if (kind === FAILURE.PROFILE_JS_DISABLED) {
    return `chrome-article: Chrome PID ${pid} returned error 12: JavaScript from Apple Events is disabled in that profile. Chrome did not offer a transport/retry path, so no retry was made. Check this exact profile only if you intend to automate it. ${detail}`;
  }
  if (kind === FAILURE.HOST_PERMISSION) {
    return `chrome-article: macOS denied this Node -> osascript/JXA host permission to control Chrome PID ${pid}. Grant Automation access to the actual calling app/host, not to a different terminal. ${detail}`;
  }
  if (kind === FAILURE.TIMEOUT) return `chrome-article: Chrome PID ${pid} timed out answering an Apple Event (-1712). ${detail}`;
  if (kind === FAILURE.STALE_REFERENCE) return `chrome-article: Chrome PID ${pid} invalidated a window or tab reference (-1728). ${detail}`;
  if (kind === FAILURE.CONNECTION) return `chrome-article: the connection to Chrome PID ${pid} was lost. ${detail}`;
  if (kind === FAILURE.PAGE_JAVASCRIPT) return `chrome-article: the page's JavaScript failed independently of macOS Automation permission. ${detail}`;
  return `chrome-article: Chrome PID ${pid} failed without a recognised permission or connection signature. ${detail}`;
}

// A fresh osascript process is created for every attempt, including retries.
// Nothing in JXA survives to the next attempt; cleanup sees only owned objects.
export const JXA_SCRIPT = `
function connect(pid) {
  const chrome = Application(pid);
  chrome.launch();
  return chrome;
}
function run(argv) {
  const pid = Number(argv[0]), url = argv[1];
  const chrome = connect(pid);
  let madeWindow = false, w = null, tabRef = null;
  try {
    if (chrome.windows().length === 0) {
      w = new chrome.Window();
      chrome.windows.push(w);
      madeWindow = true;
      tabRef = w.activeTab;
    } else {
      w = chrome.windows[0];
      tabRef = new chrome.Tab();
      w.tabs.push(tabRef);
    }
    tabRef.url = url;
    let waited = 0;
    while (waited < 25) {
      delay(1);
      waited += 1;
      if (tabRef.execute({ javascript: "document.readyState" }) === "complete") break;
    }
    delay(2.5);
    return tabRef.execute({ javascript: "document.documentElement.outerHTML" });
  } finally {
    try {
      if (madeWindow && w) w.close();
      else if (tabRef) tabRef.close();
    } catch (_) {}
  }
}
`;

function psRows() {
  return parseChromeProcesses(execFileSync("ps", ["-axo", "pid=,command="], { encoding: "utf8" }));
}

function launchAndSelect() {
  const initial = chooseChromeProcess(psRows());
  if (initial) return initial;
  execFileSync("open", ["-a", CHROME_APP], { stdio: "ignore" });
  for (let n = 0; n < 10; n++) {
    const selected = chooseChromeProcess(psRows());
    if (selected) return selected;
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000);
  }
  throw new Error("Chrome did not start a normal default-profile process");
}

function invoke(pid, url) {
  try {
    return execFileSync("osascript", ["-l", "JavaScript", "-e", JXA_SCRIPT, String(pid), url], {
      encoding: "utf8", timeout: 150_000, maxBuffer: 64 * 1024 * 1024,
    });
  } catch (error) {
    const message = [error.stderr, error.message].filter(Boolean).join(" ");
    const kind = error.code === "ETIMEDOUT" ? FAILURE.TIMEOUT : classifyChromeFailure(message);
    throw Object.assign(new Error(message), { chromeFailure: kind });
  }
}

export function fetchArticle(url, { execute = invoke, select = launchAndSelect, log = console.error } = {}) {
  let selected = select();
  for (let attempt = 1; attempt <= 2; attempt++) {
    const { pid, ignored, isolated } = selected;
    if (ignored?.length) log(`chrome-article: selected default Chrome PID ${pid}; ignoring independent --user-data-dir PID(s) ${ignored.join(", ")}`);
    if (isolated) log(`chrome-article: CHROME_PID explicitly selected isolated Chrome PID ${pid}`);
    try {
      return execute(pid, url);
    } catch (error) {
      const kind = error.chromeFailure || classifyChromeFailure(error.message);
      if (attempt === 2 || !retryable(kind)) {
        throw Object.assign(new Error(describeFailure(kind, error.message, pid)), { chromeFailure: kind, cause: error });
      }
      // An explicit PID is an intentional profile pin. Otherwise reselect so a
      // browser restart cannot leave the retry aimed at its former process ID.
      if (!selected.explicit) selected = select();
      log(`chrome-article: ${kind} on attempt ${attempt}; starting a fresh JXA host and retrying once`);
    }
  }
  throw new Error("chrome-article: retry controller ended without a result");
}

function main() {
  const url = process.argv[2];
  if (!url || !/^https:\/\/[\w.-]+\//.test(url)) {
    console.error("usage: node .build/chrome-article.mjs <https-url>");
    process.exitCode = 2;
    return;
  }
  try {
    const html = fetchArticle(url);
    if (html.length < 20_000) throw new Error(`chrome-article: suspiciously short page (${html.length} chars) - likely a wall or error page`);
    process.stdout.write(html);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) main();
