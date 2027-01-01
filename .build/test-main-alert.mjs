/* main-alert.mjs: when the "Main is broken" issue opens, changes and closes. */
import assert from "node:assert/strict";
import { body, decide, standing } from "./main-alert.mjs";

const run = (conclusion, n) => ({ conclusion, created_at: `2027-01-01T0${n}:00:00Z`, html_url: `https://x/${n}`, head_sha: `${n}`.repeat(40) });
assert.equal(standing([]), null, "no runs is not broken");
assert.equal(standing([run("success", 3), run("failure", 2)]), null, "green again");
assert.equal(standing([run("cancelled", 3), run("success", 2)]), null, "a cancelled run says nothing");
const s = standing([run("cancelled", 6), run("failure", 5), run("skipped", 4), run("timed_out", 3), run("success", 2), run("failure", 1)]);
assert.deepEqual([s.latest.html_url, s.first.html_url, s.count, s.more], ["https://x/5", "https://x/3", 2, false], "counts back to the last green run");
assert.equal(standing([run("failure", 2)]).more, true, "no green run in sight");

const broken = [{ name: "tests", ...s }], text = body(broken);
assert.match(text, /\*\*tests\*\*: failing since 2027-01-01 03:00 UTC \(2 runs\)/);
assert.equal(decide(broken, undefined), "open");
assert.equal(decide(broken, { body: "old" }), "edit");
assert.equal(decide(broken, { body: text.replaceAll("\n", "\r\n") }), "leave", "GitHub's line endings are not a change");
assert.equal(decide([], { body: text }), "close");
assert.equal(decide([], undefined), "leave");
console.log("PASS: main-alert – one issue opens, rewrites itself and closes");
