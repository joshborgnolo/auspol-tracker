import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { demographicCharts, subpopulationMenu } from "./dawn/demographics.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = fs.readFileSync(path.join(ROOT, ".build/dawn/template.html"), "utf8");
const PK = ["alp", "lnp", "grn", "onp", "oth"];
const national = Object.fromEntries(PK.map((key) => [key, [0, 1, 2].map((i) => ({ m: 10 + i, lo: 8 + i, hi: 12 + i }))]));
const anchors = Object.fromEntries(PK.map((key) => [key, 10]));

const replayContext = vm.createContext({
  PK,
  NATIONAL_EST: national,
  NATIONAL_ANCH: anchors,
  GIDX: { "Gen Z": { label: "Gen Z" } },
  GROUPS: { counted: {}, order: PK },
  GX: [0, 1, 2],
  NOWX: 2,
  LAST: 2,
  heroGroup: "Gen Z",
  readingAt(label, x) {
    assert.equal(label, "Gen Z");
    return {
      val: Object.fromEntries(PK.map((key) => [key, (key === "grn" ? 20 : 5) + x])),
      ci: Object.fromEntries(PK.map((key) => [key, 0.75])),
    };
  },
});
for (const name of ["syncHeroEstimates", "applyGroupEstimates"]) {
  const body = source.match(new RegExp("function " + name + "\\([^)]*\\)\\{[\\s\\S]*?\\n\\}"));
  assert.ok(body, name + " is available for verification");
  vm.runInContext(body[0], replayContext);
}
vm.runInContext("globalThis.replayState = () => ({ EST, ANCH, TEN });", replayContext);
replayContext.applyGroupEstimates();
const replay = replayContext.replayState();
assert.deepEqual(replay.EST.grn.map((point) => point.m), [20, 21, 22], "replay estimates cover every week, not merely the final selected-subgroup point");
assert.deepEqual(replay.TEN.grn, [200, 210, 220], "replay's rounded sky-line series follows the selected subgroup throughout");
assert.equal(replay.ANCH.grn, 20, "the replay starts on the selected subgroup's own baseline");
replayContext.heroGroup = "";
replayContext.applyGroupEstimates();
const restored = structuredClone(replayContext.replayState());
assert.deepEqual(restored.EST, national, "returning to all voters restores every national estimate");
assert.deepEqual(restored.ANCH, anchors, "returning to all voters restores the national election baseline");

const mutatedHeroEstimates = Object.fromEntries(PK.map((key) => [key, national[key].map((point) => ({ ...point }))]));
mutatedHeroEstimates.grn[2].m = 99;
const chartContext = vm.createContext({
  PK,
  EST: mutatedHeroEstimates,
  NATIONAL_EST: national,
  NATIONAL_ANCH: anchors,
  GRP: "",
  GROUPS: {},
  CMP: null,
  WIN: { kind: "term" },
  CUR: { a: 0 },
  LONG: 1,
  LAST: 2,
  GX: [0, 1, 2],
  ELX: 0,
  NOWX: 2,
  winRange: () => [0, 2],
  PVSEL: new Set(),
  SUBW: null,
  COLOR: (key) => key,
  NAME: { alp: "Labor", lnp: "Coalition", grn: "Greens", onp: "One Nation", oth: "Others" },
  ABBR: { alp: "ALP", lnp: "L/NP", grn: "GRN", onp: "ON", oth: "OTH" },
  primW: () => 1,
  POLLS: [],
  EVENTS: [],
  G: [0, 1, 2],
  fdate: (d) => String(d),
  winEvents: () => [],
});
const sceneBody = source.match(/function primScene\(narrow,W=600\)\{[\s\S]*?\n\}/);
assert.ok(sceneBody, "the primary chart's scene builder is available");
vm.runInContext(sceneBody[0], chartContext);
const scene = chartContext.primScene(false, 600);
for (const end of scene.ends) assert.equal(end.v, national[end.color][2].m,
  `${end.color}: the all-voters chart keeps its own national endpoint while the hero has a subgroup selected`);

console.log("PASS: chart reset and subgroup replay preserve independent national and subgroup series at every week");

const population = JSON.parse(fs.readFileSync(path.join(ROOT, "data/group-pop-shares.json"), "utf8"));
const shares = { latest: population.latest, series: population.series, fixed: population.fixed, estimated: population.estimated, notes: population.notes };
const context = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, ".build/newtracker/assets/9f09dca2-bd46-49a8-8ae1-51847608cf92.js"), "utf8"), context);
const model = context.window.AUSPOL;
const menu = subpopulationMenu(model.demographics, shares, model.demoIncome);
const ordered = demographicCharts(model.demographics, shares, model.demoIncome);
assert.deepEqual(menu.slice(0, ordered.length).map((entry) => entry.set), ordered.map((entry) => entry.set),
  "the subgroup menu follows the demographics page's current significance order, rather than a hard-coded order");
const allOptions = JSON.parse(fs.readFileSync(path.join(ROOT, ".build/newtracker/assets/dawn-data.json"), "utf8")).groupMenu.flatMap((entry) => entry.groups);
assert.deepEqual(menu.flatMap((entry) => entry.groups).sort(), [...allOptions].sort(),
  "reordering preserves every subgroup option, including those the demographics page has no score for");

const changed = structuredClone(model.demographics);
const genderSet = changed.tabs.flatMap((tab) => tab.sets).find((set) => set.id === "gender");
for (const group of genderSet.groups) {
  group.ci = Object.fromEntries(PK.map((party) => [party, 0.5]));
  group.v = group.label === "Women" ? { alp: 90, lnp: 1, grn: 5, onp: 1, oth: 3 } : { alp: 1, lnp: 90, grn: 1, onp: 3, oth: 5 };
}
const reordered = subpopulationMenu(changed, shares, model.demoIncome);
const setIndex = (set) => reordered.findIndex((entry) => entry.set === set);
assert.ok(setIndex("gender") < setIndex("generation"),
  "when the gender gap becomes the largest determinant in a changed model, the menu follows that new rank");
console.log("PASS: both submenu data sources follow live demographic significance while retaining all options");
