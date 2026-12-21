import assert from "node:assert/strict";
import {
  CHROME_BINARY, FAILURE, JXA_SCRIPT, chooseChromeProcess, classifyChromeFailure,
  fetchArticle, parseChromeProcesses, retryable,
} from "./chrome-article.mjs";

const rows = parseChromeProcesses(`
 683     /Applications/Google Chrome.app/Contents/MacOS/Google Chrome
 6834    /Applications/Google Chrome.app/Contents/MacOS/Google Chrome --type=renderer
 76077   /Applications/Google Chrome.app/Contents/MacOS/Google Chrome --user-data-dir=/tmp/research-profile --remote-debugging-port=9223 https://example.com/
 76088   /Applications/Google Chrome Helper.app/Contents/MacOS/Google Chrome Helper
 543     /usr/bin/python3 browser-task.py
`);
assert.equal(rows.length, 3);
assert.deepEqual(rows.map((row) => [row.pid, row.main, row.isolated]), [
  [683, true, false],
  [6834, false, false],
  [76077, true, true],
]);
assert.deepEqual(chooseChromeProcess(rows, {}), { pid: 683, isolated: false, ignored: [76077], explicit: false });
assert.deepEqual(chooseChromeProcess(rows, { CHROME_PID: "76077" }), { pid: 76077, isolated: true, ignored: [], explicit: true });
assert.throws(() => chooseChromeProcess(rows, { CHROME_PID: "not-a-pid" }), /numeric process ID/);
assert.throws(() => chooseChromeProcess(rows.filter((row) => row.pid !== 683), {}), /refusing to guess a profile/);
assert.throws(() => chooseChromeProcess([...rows, { ...rows[0], pid: 800 }], {}), /set CHROME_PID explicitly/);
assert.equal(chooseChromeProcess([], {}), null);
assert.equal(parseChromeProcesses(`123 ${CHROME_BINARY} --custom-mode`, CHROME_BINARY)[0].isolated, false);

assert.equal(classifyChromeFailure("Google Chrome got an error: Executing JavaScript through AppleScript is turned off. (12)"), FAILURE.PROFILE_JS_DISABLED);
assert.equal(classifyChromeFailure("Not authorized to send Apple events to Google Chrome. (-1743)"), FAILURE.HOST_PERMISSION);
assert.equal(classifyChromeFailure("execution error: AppleEvent timed out. (-1712)"), FAILURE.TIMEOUT);
assert.equal(classifyChromeFailure("Can't get window id 293829 (-1728)"), FAILURE.STALE_REFERENCE);
assert.equal(classifyChromeFailure("Google Chrome is not running (-600)"), FAILURE.CONNECTION);
assert.equal(classifyChromeFailure("Error: TypeError: tab.execute is not a function"), FAILURE.PAGE_JAVASCRIPT);
assert.equal(classifyChromeFailure("an unrelated parser failure"), FAILURE.UNKNOWN);
assert.equal(retryable(FAILURE.PROFILE_JS_DISABLED), false);
assert.equal(retryable(FAILURE.HOST_PERMISSION), false);
assert.equal(retryable(FAILURE.TIMEOUT), true);
assert.equal(retryable(FAILURE.STALE_REFERENCE), true);
assert.equal(retryable(FAILURE.CONNECTION), true);
assert.equal(retryable(FAILURE.PAGE_JAVASCRIPT), false);

// The script must never reintroduce the ambiguous application-name binding.
assert.match(JXA_SCRIPT, /Application\(pid\)/);
assert.doesNotMatch(JXA_SCRIPT, /Application\(["']Google Chrome["']\)/);
assert.match(JXA_SCRIPT, /finally/);
assert.match(JXA_SCRIPT, /tabRef\.close\(\)/);

const log = [];
let attempts = 0;
const recovered = fetchArticle("https://example.com/", {
  select: () => ({ pid: 683, isolated: false, ignored: [76077] }),
  execute: () => {
    attempts += 1;
    if (attempts === 1) throw Object.assign(new Error("AppleEvent timed out (-1712)"), { chromeFailure: FAILURE.TIMEOUT });
    return "<html>recovered</html>";
  },
  log: (line) => log.push(line),
});
assert.equal(recovered, "<html>recovered</html>");
assert.equal(attempts, 2);
assert.equal(log.some((line) => /ignoring independent .*76077/.test(line)), true);
assert.equal(log.some((line) => /fresh JXA host and retrying once/.test(line)), true);

const selections = [
  { pid: 683, isolated: false, ignored: [], explicit: false },
  { pid: 900, isolated: false, ignored: [76077], explicit: false },
];
const attemptedPids = [];
fetchArticle("https://example.com/", {
  select: () => selections[attemptedPids.length === 0 ? 0 : 1],
  execute: (pid) => {
    attemptedPids.push(pid);
    if (attemptedPids.length === 1) throw Object.assign(new Error("connection lost (-600)"), { chromeFailure: FAILURE.CONNECTION });
    return "<html>fresh process</html>";
  },
  log: () => {},
});
assert.deepEqual(attemptedPids, [683, 900], "an automatically selected browser is rediscovered after a restart");

const pinnedPids = [];
assert.throws(() => fetchArticle("https://example.com/", {
  select: () => ({ pid: 76077, isolated: true, ignored: [], explicit: true }),
  execute: (pid) => {
    pinnedPids.push(pid);
    throw Object.assign(new Error("connection lost (-600)"), { chromeFailure: FAILURE.CONNECTION });
  },
  log: () => {},
}), { chromeFailure: FAILURE.CONNECTION });
assert.deepEqual(pinnedPids, [76077, 76077], "an explicit PID is never silently switched to another profile");

let disabledAttempts = 0;
assert.throws(() => fetchArticle("https://example.com/", {
  select: () => ({ pid: 76077, isolated: true, ignored: [] }),
  execute: () => {
    disabledAttempts += 1;
    throw Object.assign(new Error("Executing JavaScript through AppleScript is turned off"), { chromeFailure: FAILURE.PROFILE_JS_DISABLED });
  },
}), (error) => error.chromeFailure === FAILURE.PROFILE_JS_DISABLED && /that profile/.test(error.message) && /no retry was made/i.test(error.message));
assert.equal(disabledAttempts, 1, "a profile opt-in failure must never cause a blind duplicate tab");

console.log("chrome-article: regression checks pass (process routing, failure classes, bounded retry and cleanup)");
