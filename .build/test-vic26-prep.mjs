import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import crypto from "node:crypto";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const PREP = path.join(HERE, "map");
const FIXTURE = path.join(HERE, "map", "src", "vic26-test");
const python = (code) => JSON.parse(execFileSync("python3", ["-c", code], { cwd: ROOT, encoding: "utf8", maxBuffer: 8 << 20 }).trim().split("\n").at(-1));

const report = python(`import json,sys;sys.path.insert(0,${JSON.stringify(PREP)});import vic26_prep;print(json.dumps(vic26_prep.audit_package(${JSON.stringify(path.join(FIXTURE, "manifest.json"))})))`);
assert.equal(report.ready, true, JSON.stringify(report.errors));
assert.deepEqual(report.houses.map((h) => [h.house, h.contests.length]), [["L", 2], ["U", 1]]);
assert.equal(report.houses[0].contests[0].tcpVotes, 255);
assert.equal(report.houses[1].contests[0].formal, 1076);
for (const kind of ["EVCEarly", "MobileVotingEarly", "Postal", "Absent"]) assert.ok(report.houses[0].contests[0].votesByType.includes(kind), `${kind} survives the feed reader`);
assert.deepEqual(report.pollingPlaces, { registered: 3, matched: 3, coordinates: 2 });
assert.equal(report.houses[0].contests[0].maverick, false);

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "vic26-prep-"));
try {
  const dir = path.join(scratch, "case");
  fs.cpSync(FIXTURE, dir, { recursive: true });
  const run = () => python(`import json,sys;sys.path.insert(0,${JSON.stringify(PREP)});import vic26_prep;print(json.dumps(vic26_prep.audit_package(${JSON.stringify(path.join(dir, "manifest.json"))})))`);
  const file = path.join(dir, "lower.xml"), original = fs.readFileSync(file, "utf8");

  fs.writeFileSync(file, original.replace('<TwoCandidatePreferred PollingPlacesReturned="1" PollingPlacesExpected="1">', '<TwoCandidatePreferred PollingPlacesReturned="1" PollingPlacesExpected="1" Maverick="true">').replace(/<Candidate><eml:CandidateIdentifier Id="A"\/><Votes>175<\/Votes><\/Candidate><Candidate><eml:CandidateIdentifier Id="B"\/><Votes>80<\/Votes><\/Candidate>/, ""));
  const masked = run();
  assert.equal(masked.houses[0].contests[0].maverick, true);
  assert.equal(masked.houses[0].contests[0].tcpVotes, 0, "Maverick masking leaves unavailable 2CP, not a fabricated pair");
  assert.equal(masked.ready, true, "a completed finality review, not invented 2CP data, governs eligibility");

  fs.writeFileSync(file, original.replace('<Declared>true</Declared>', '<Declared>false</Declared>'));
  const undeclared = run();
  assert.equal(undeclared.ready, false);
  assert.ok(undeclared.errors.includes("Bass District: not declared"));

  fs.writeFileSync(file, original.replace('<eml:CandidateIdentifier Id="A"><eml:CandidateName>CANDIDATE, One</eml:CandidateName></eml:CandidateIdentifier><Elected>true</Elected><BallotPosition>1</BallotPosition><Votes>193</Votes>', '<eml:CandidateIdentifier Id="A"><eml:CandidateName>CANDIDATE, One</eml:CandidateName></eml:CandidateIdentifier><Elected>true</Elected><BallotPosition>1</BallotPosition><Votes>194</Votes>'));
  const arithmetic = run();
  assert.equal(arithmetic.ready, false);
  assert.ok(arithmetic.errors.some((e) => e.includes("Bass District: first preferences sum to 256, not formal 255")));

  const pending = original.replace('<FirstPreferences><Candidate><eml:CandidateIdentifier Id="A"', '<FirstPreferences Updated=""><Candidate><eml:CandidateIdentifier Id="A"');
  fs.writeFileSync(file, pending);
  assert.equal(run().houses[0].contests[0].pendingPlaces, 1, "an empty Updated timestamp is incomplete, not a zero result");

  fs.writeFileSync(file, original);
  const specFile = path.join(dir, "manifest.json"), spec = JSON.parse(fs.readFileSync(specFile));
  spec.release.finalReviewCompleted = false;
  fs.writeFileSync(specFile, JSON.stringify(spec));
  assert.equal(run().ready, false, "Declared alone is not a finality signal");
} finally {
  fs.rmSync(scratch, { recursive: true, force: true });
}

const vic22 = python(`
import json,sys
sys.path.insert(0,".build/map")
from build_vic22_data import parse_district,parse_annex,parse_certified,CERTIFIED_FINAL,BOOTH_TCP_DRIFT
bass=parse_district(".build/map/src/vic22/xls/bass.xls")
out={"bass":{"name":bass["name"],"formal":bass["formal"],"informal":bass["informal"],"enrolled":bass["enrolled"],"venues":len(bass["venues"]),"candidates":len(bass["cands"])}}
for slug in ("pakenham","shepparton"):
  x=parse_district(f".build/map/src/vic22/xls/{slug}.xls")
  a=parse_annex(f".build/map/src/vic22/2cp/{slug}.html",slug.capitalize(),x,BOOTH_TCP_DRIFT.get(slug))
  out[slug]={"annex":a["pair"],"certified":parse_certified(f".build/map/src/vic22/certified/{slug}.html",slug.capitalize(),{c["n"] for c in x["cands"]},CERTIFIED_FINAL[slug])}
frame=json.load(open("map/data/res-vic22.json"))
out["frame"]={"districts":len(frame["divs"]),"formal":frame["agg"]["VIC"]["formal"],"seats":frame["agg"]["VIC"]["seats"]}
print(json.dumps(out))
`);
assert.deepEqual(vic22.bass, { name: "Bass", formal: 41620, informal: 2918, enrolled: 49984, venues: 24, candidates: 10 });
assert.deepEqual(vic22.pakenham.annex, ["David Farrelly", "Emma Vulin"]);
assert.deepEqual(vic22.pakenham.certified, { pair: ["Emma Vulin", "David Farrelly"], votes: [19587, 19280] });
assert.deepEqual(vic22.shepparton.annex, ["Cheryl Hammer", "Suzanna Sheed"]);
assert.deepEqual(vic22.shepparton.certified, { pair: ["Kim O'Keeffe", "Suzanna Sheed"], votes: [23455, 17846] });
assert.deepEqual(vic22.frame, { districts: 88, formal: 3665035, seats: { ALP: 56, GRN: 4, LIB: 19, NAT: 9 } });

const production = python(`import json,sys;sys.path.insert(0,${JSON.stringify(PREP)});import vic26_prep;print(json.dumps(vic26_prep.audit_package(${JSON.stringify(path.join(HERE, "map", "src", "vic26", "manifest.json"))})))`);
assert.equal(production.ready, false);
for (const phrase of ["Assembly preference distributions", "Council preference distributions", "boundary/census review", "final counting review"]) assert.ok(production.errors.some((e) => e.includes(phrase)), `${phrase} stays an EML-input gate, rather than being hidden in the map release`);
// The shipped frame uses the public result/distribution mirror, not the
// credentialed feed's provisional snapshots. Those final files are audited
// independently by test-vic26-frame.mjs.
const app = fs.readFileSync(path.join(HERE, "map", "app", "app-1-base.js"), "utf8");
assert.ok(/"vic26"/.test(app), "the completed public-results Vic26 frame is registered");
for (const file of ["res-vic26.json", "core-vic26.json", "senate-vic26.json", "geo-vic26-lo.json", "geo-vic26-hi.json"])
  assert.ok(fs.existsSync(path.join(ROOT, "map", "data", file)), `${file} is generated`);
const frame = JSON.parse(fs.readFileSync(path.join(ROOT, "map", "data", "res-vic26.json"), "utf8"));
assert.equal(frame.divs.length, 88);
assert.equal(frame.prev, 2022);
assert.deepEqual(frame.agg.VIC.seats, { ALP: 3, GRN: 9, LIB: 63, NAT: 11, ONP: 2 });

const material = Buffer.from("VEC sample evidence\n");
let hits = 0;
const server = http.createServer((req, res) => { hits++; res.setHeader("Content-Type", "application/xml"); res.end(material); });
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const port = server.address().port, mirrorScratch = fs.mkdtempSync(path.join(os.tmpdir(), "vic26-mirror-"));
try {
  const spec = path.join(mirrorScratch, "manifest.json");
  fs.writeFileSync(spec, JSON.stringify({ mirrors: [{ id: "evidence", reference: true, url: `http://127.0.0.1:${port}/evidence.xml`, path: "mirror/evidence.xml" }] }));
  const run = promisify(execFile);
  const out = await run("python3", ["-c", `import json,sys;sys.path.insert(0,${JSON.stringify(PREP)});import vic26_prep;print(json.dumps(vic26_prep.mirror(${JSON.stringify(spec)},True)))`], { cwd: ROOT, encoding: "utf8" });
  const proof = JSON.parse(out.stdout)[0];
  assert.equal(hits, 1);
  assert.equal(proof.bytes, material.length);
  assert.equal(proof.sha256, crypto.createHash("sha256").update(material).digest("hex"));
  assert.ok(fs.existsSync(path.join(mirrorScratch, "mirror", "evidence.xml")));
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(mirrorScratch, "receipts", "evidence.json"))).sha256, proof.sha256);
} finally {
  await new Promise((resolve) => server.close(resolve));
  fs.rmSync(mirrorScratch, { recursive: true, force: true });
}

console.log("PASS: Vic26 source prep — EML houses, totals, coordinates, masked 2CP, finality gates, hash receipts, Vic22 fixtures and the completed public-results frame");
