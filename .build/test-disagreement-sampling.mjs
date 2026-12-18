import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { engine } from "./dawn/disagree-data.mjs";

const ROOT = path.resolve( path.dirname(fileURLToPath(import.meta.url)), ".." );
const ASSETS = path.join(ROOT, ".build/newtracker/assets");
const current = engine(ASSETS, ASSETS);
const fixture = current.D.individualPolls.find((poll) => poll.pollster === "DemosAU (MRP)" && poll.released.startsWith("2026-12"));
assert.ok(fixture, "the current MRP fixture is present");
assert.ok(fixture.sample > 0);
// Keep the incomplete-primary case stable when the live MRP later becomes complete.
fixture.alpImp = fixture.alpOnImp = null;
fixture.p = { ...fixture.p, grn: null, oth: null };
assert.ok(fixture.alpImp == null, "the incomplete MRP has no implied two-party share");
assert.equal(fixture.p.grn, null);
assert.equal(fixture.p.oth, null);

current.D.flowTables = { ...current.D.flowTables, lnp: { onp: 1, lnp: -1, alp: 0, grn: 0, oth: 0, cnr: 0 } };
current.AP.discordFacet("rd").find((m) => m.id === "rd_lnp_imp").val = (poll) =>
  poll.p && poll.p.onp != null && poll.p.lnp != null ? poll.p.onp - poll.p.lnp : null;
current.AP.resetDiscord();
const rows = current.AP.discord("rd_lnp_imp");
const currentMonth = rows.at(-1);
assert.ok(currentMonth, "a current disagreement estimate is emitted");
assert.ok(Number.isFinite(currentMonth.floor), `partial-primary MRP cannot poison the whole month's sampling floor: ${JSON.stringify(currentMonth)}`);
for (const row of rows) {
  if (row.sigma != null) assert.ok(Number.isFinite(row.floor), `the sampling floor is finite for ${row.ym}: ${row.floor}`);
}
console.log("PASS: incomplete primary MRPs are omitted from sampling-floor sums instead of turning the estimate into NaN");
