/* The MYEFO 2026–27 fiscal extension, without the rest of Dawn's macro suite.
   Synthetic Word XML exercises Appendix E itself: paired printed AUD $m/% of GDP,
   signed balances, continuations, headers, identities, estimate boundaries and corrupt rows.
   The generated store and built Economy page then check the fiscal views and units.
   Run after `node .build/dawn/build.mjs`; no network or new dependencies. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { appendixERows, cashIdentityBad, fiscalGuard, guard, mergeFederal, SPEND_BREAK } from "./gov-spending.mjs";
import { spendData, debtData, cashBalanceHead, treasuryDebtHead } from "./dawn/economy-data.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b, m) => { assert.equal(a, b, m); n++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); n++; };
const throws = (fn, re, m) => { assert.throws(fn, re, m); n++; };
const fy = (start) => start + "–" + String(start + 1).slice(2);
const sourceYear = (start) => start + "-" + String((start + 1) % 100).padStart(2, "0");

const cell = (v) => `<w:tc><w:t>${v ?? ""}</w:t></w:tc>`;
const row = (cells) => "<w:tr>" + cells.map(cell).join("") + "</w:tr>";
const para = (s) => `<w:p><w:r><w:t>${s}</w:t></w:r></w:p>`;
const table = (headers, rows) => "<w:tbl>" + headers.map(row).join("") + rows.map(row).join("") + "</w:tbl>";
const H1 = [
  ["", "", "", "", "", "", "", "", "Net Future", "", "Underlying"],
  ["", "Receipts(b)", "", "Payments(c)", "", "Fund earnings", "", "cash balance"],
  ["", "$m", "of GDP", "", "$m", "growth(f)", "of GDP", "", "$m", "", "$m", "of GDP"],
];
const H4 = [
  ["", "Net debt(b)", "", "Net interest payments(c)"],
  ["", "$m", "Per cent of GDP", "", "$m", "Per cent of GDP"],
];
const H5 = [
  ["", "Face value of AGS on issue(b)"],
  ["", "Total AGS on issue(c)", "Subject to Treasurer's Direction(d)", "Interest paid(f)"],
  ["", "$m", "of GDP", "", "$m", "of GDP", "", "$m", "of GDP"],
];
const CAPTION = {
  1: "Table E.1: Australian Government general government sector receipts, payments, net Future Fund earnings and underlying cash balance(a)",
  4: "Table E.4: Australian Government general government sector net debt and net interest payments(a)",
  5: "Table E.5: Australian Government general government sector face value of Australian Government Securities (AGS) on issue and interest paid(a)",
};
const e1Row = ({ start, e, receipts, receiptsPct, payments, paymentsPct, futureFund = "-", cash, cashPct }) => [
  sourceYear(start) + (e ? " (e)" : ""), receipts, receiptsPct, "", payments, 1, paymentsPct, "", futureFund, "", cash, cashPct,
];
const e4Row = ({ start, e, netDebt, netDebtPct }) => [sourceYear(start) + (e ? " (e)" : ""), netDebt, netDebtPct, "", 10, 0.1];
const e5Row = ({ start, e, ags, agsPct }) => [sourceYear(start) + (e ? " (e)" : ""), ags, agsPct, "", "-", "-", "", 20, 0.2];
const fixtures = {
  1: [
    { start: 1970, receipts: 1000, receiptsPct: 10, payments: 900, paymentsPct: 9, cash: 100, cashPct: 1 },
    { start: 1971, receipts: 1200, receiptsPct: 12, payments: 1300, paymentsPct: 13, cash: -100, cashPct: -1 },
    { start: 1972, e: true, receipts: 1500, receiptsPct: 15, payments: 1200, paymentsPct: 12, cash: 300, cashPct: 3 },
  ],
  4: [
    { start: 1970, netDebt: 344, netDebtPct: 0.8 },
    { start: 1971, netDebt: -496, netDebtPct: -1.1 },
    { start: 1972, e: true, netDebt: 766721, netDebtPct: 21.9 },
  ],
  5: [
    { start: 1970, ags: 10887, agsPct: 26.9 },
    { start: 1971, ags: 11490, agsPct: 25.7 },
    { start: 1972, e: true, ags: 1268000, agsPct: 36.2 },
  ],
};
const rowFor = (kind, r) => kind === 1 ? e1Row(r) : kind === 4 ? e4Row(r) : e5Row(r);
const headerFor = (kind) => kind === 1 ? H1 : kind === 4 ? H4 : H5;
/* two table parts, with the middle row repeated exactly as Treasury's continuations repeat it */
function xmlDocument(changes = {}) {
  const bodies = [1, 4, 5].map((kind) => {
    const rows = (changes[kind] || fixtures[kind]).map((r) => rowFor(kind, r));
    const first = rows.slice(0, Math.min(2, rows.length)), second = rows.slice(Math.min(1, rows.length - 1));
    return para(CAPTION[kind]) + table(headerFor(kind), first)
      + para(CAPTION[kind] + " (continued)") + table(headerFor(kind), second);
  }).join("");
  return "<w:document><w:body>" + bodies + "</w:body></w:document>";
}

/* XML parsing, continuation de-duplication, the first (e) row and the paired source presentations. */
const parsed = appendixERows(xmlDocument());
eq(parsed.from, 1971, "parser: financial-year end labels begin with 1970–71 = 1971");
eq(parsed.est, 1973, "parser: 1972–73 (e) is the first estimate, end-labelled 1973");
deep(parsed.v, [9, 13, 12], "parser: existing payments percentages are unchanged");
deep(parsed.fiscal.payments, { m: [900, 1300, 1200], pct: [9, 13, 12] }, "parser: printed payments dollars and % of GDP stay paired");
deep(parsed.fiscal.cashBalance, { m: [100, -100, 300], pct: [1, -1, 3] }, "parser: underlying cash preserves a signed deficit");
deep(parsed.fiscal.netDebt, { m: [344, -496, 766721], pct: [0.8, -1.1, 21.9] }, "parser: net debt preserves printed dollars, share and negative net assets");
deep(parsed.fiscal.agsFaceValue, { m: [10887, 11490, 1268000], pct: [26.9, 25.7, 36.2] }, "parser: face-value AGS is the E.5 total, not the Treasurer's Direction column");
const filed = { ...parsed.fiscal, by: "myefo" };
deep(fiscalGuard(filed, null, 1973), [], "guard: a complete synthetic MYEFO passes");
throws(() => appendixERows(xmlDocument().replaceAll("Table E.5", "Table E.6")), /no Table E\.5/, "parser: a missing or renamed table is refused");
throws(() => appendixERows(xmlDocument().replace("Net Future", "Net Past")), /header no longer names netfuture/, "parser: header drift is refused");
throws(() => appendixERows(xmlDocument().replace("$m", "$bn")), /no longer AUD \$m/, "parser: unit drift is refused");
throws(() => appendixERows(xmlDocument().replace("</w:t></w:tc><w:tc><w:t>1000</w:t>", "</w:t></w:tc><w:tc><w:t>extra</w:t></w:tc><w:tc><w:t>1000</w:t>")), /columns/, "parser: an inserted column is refused");
throws(() => appendixERows(xmlDocument().replaceAll("1971-72", "1974-75")), /gap after 1971/, "parser: a dropped financial year breaks contiguity");
throws(() => appendixERows(xmlDocument().replaceAll("1971-72", "1971-73")), /not a financial year|unexpected row|financial-year rows/, "parser: a malformed financial year is refused");
throws(() => appendixERows(xmlDocument().replace(">1300</w:t>", ">1,30x</w:t>")), /not a printed number/, "parser: corrupt value text is not coerced");
throws(() => appendixERows(xmlDocument({ 1: fixtures[1].map((r, i) => i === 0 ? { ...r, cash: 200 } : r) })), /cash 200 does not reconcile/, "guard: E.1 receipts/payments/Future Fund identity trips");

/* null/na remains null, in its original list position; the guard then refuses the incomplete row. */
throws(() => appendixERows(xmlDocument({ 1: fixtures[1].map((r, i) => i === 0 ? { ...r, cash: "-" } : r) })), /missing cash-balance identity component/, "parser: a missing identity component cannot become zero");
const nullDebt = appendixERows(xmlDocument({ 4: fixtures[4].map((r, i) => i === 0 ? { ...r, netDebt: "-" } : r) }));
eq(nullDebt.fiscal.netDebt.m[0], null, "parser: na/dash is null, never zero");
eq(nullDebt.fiscal.netDebt.m.length, 3, "parser: null preserves year/list position");
ok(fiscalGuard({ ...nullDebt.fiscal, by: "myefo" }, null, 1973).some((m) => m.includes("1971: missing printed figure")), "guard: a null historical figure is not silently filed");
const nullForward = appendixERows(xmlDocument({ 4: fixtures[4].map((r, i) => i === 2 ? { ...r, netDebt: "-" } : r) }));
ok(fiscalGuard({ ...nullForward.fiscal, by: "myefo" }, null, 1973).some((m) => m.includes("1973: missing printed figure")), "guard: a corrupt/missing forward row is refused");
const shortForward = appendixERows(xmlDocument({ 1: fixtures[1].slice(0, 2), 4: fixtures[4].slice(0, 2), 5: fixtures[5].slice(0, 2) }));
eq(shortForward.est, null, "parser: a document without forward rows has no estimate start");
ok(fiscalGuard({ ...shortForward.fiscal, by: "myefo" }, null, 1973).some((m) => m.includes("estimates from null")), "guard: an outlook without its forward rows cannot claim estimates");
ok(fiscalGuard({ ...filed, cashBalance: { ...filed.cashBalance, pct: filed.cashBalance.pct.slice(0, 2) } }, null, 1973).some((m) => m.includes("rows")), "guard: dollars and % lists must have the same shape");
ok(fiscalGuard({ ...filed, netDebt: { m: [...filed.netDebt.m, 1], pct: [...filed.netDebt.pct, 1] } }, null, 1973).some((m) => m.includes("across the tables")), "guard: all four tables must end on the same year");
ok(fiscalGuard({ ...filed, netDebt: { m: filed.netDebt.m.slice(0, 2), pct: filed.netDebt.pct.slice(0, 2) } }, filed, 1973).some((m) => m.includes("ends earlier than before")), "guard: a missing forward row cannot be hidden by the old file");
ok(fiscalGuard({ ...filed, est: 1974 }, null, 1973).some((m) => m.includes("after the last row")), "guard: an estimate start must fall inside the table");
deep(fiscalGuard({ ...filed, cashBalance: { m: [-1, -100, 300], pct: [-0.1, -1, 3] } }, null, 1973), [], "guard: negative cash balances are valid, not range-clamped");
ok(fiscalGuard({ ...filed, payments: { m: [-900, 1300, 1200], pct: [9, 13, 12] } }, null, 1973).some((m) => m.includes("out of range")), "guard: negative payments are still invalid");

/* Treasury's own era rule: subtract Future Fund earnings only in 2005–06 to 2019–20.
   Printed rounding permits $2m, never an unreconciled figure. */
const identity = (y, cash, ff = 20) => ({ y, receipts: { m: 1000 }, payments: { m: 900 }, futureFund: { m: ff }, cashBalance: { m: cash } });
eq(cashIdentityBad(identity(2006, 80)), null, "identity: earnings are subtracted in 2005–06");
ok(/does not reconcile/.test(cashIdentityBad(identity(2006, 100))), "identity: adding earnings in that era would be wrong");
eq(cashIdentityBad(identity(2021, 100)), null, "identity: earnings are not subtracted after 2019–20");
eq(cashIdentityBad(identity(2006, 82)), null, "identity: $2m printed rounding is allowed");
ok(cashIdentityBad(identity(2006, 83)), "identity: a $3m discrepancy is not");
ok(/missing net Future Fund earnings/.test(cashIdentityBad(identity(2006, 80, null))), "identity: missing Future Fund earnings are not treated as zero");

/* FBO actuals overlay every paired measure as well as the pre-existing payments line. */
const sliceFiscal = (rows, fboNet) => Object.fromEntries(Object.entries(parsed.fiscal).filter(([, s]) => s?.m).map(([k, s]) => [k, { m: s.m.slice(0, rows), pct: s.pct.slice(0, rows) }]).map(([k, s]) => {
  if (k === "payments") s.pct = [8.5, 12.5];
  if (k === "netDebt" && fboNet != null) s.m[1] = fboNet;
  return [k, s];
}));
const outlook = { kind: "budget", from: parsed.from, v: parsed.v, est: 1972, fiscal: parsed.fiscal, url: "budget" };
const outcome = { kind: "fbo", from: parsed.from, v: [8.5, 12.5], est: null, fiscal: sliceFiscal(2, -500), url: "fbo" };
const merged = mergeFederal([outlook, outcome]);
eq(merged.est, 1973, "merge: estimates resume after the FBO's actuals");
eq(merged.fiscal.est, 1973, "merge: the fiscal metadata follows the same split");
deep(merged.fiscal.payments.pct, [8.5, 12.5, 12], "merge: paired payments percentages move with the FBO overlay");
eq(merged.fiscal.netDebt.m[1], -500, "merge: net-debt actuals move with it too");
deep(merged.fiscal.agsFaceValue.m, parsed.fiscal.agsFaceValue.m, "merge: forecast rows are not invented or interpolated");

/* The generated MYEFO store and Dawn's transformed lanes. */
const store = JSON.parse(fs.readFileSync(path.join(ROOT, "data/gov-spending.json"), "utf8"), "utf8");
const IMF = JSON.parse(fs.readFileSync(path.join(ROOT, "data/public-debt.json"), "utf8"), "utf8");
const F = store.fiscal;
eq(F.from, 1971, "store: full Treasury history starts in 1970–71");
eq(F.est, store.federal.est, "store: new measures share the payments history/forecast split");
eq(F.by, store.federal.by, "store: new measures share the outlook metadata");
for (const [key, series] of Object.entries(F).filter(([, v]) => v?.m)) {
  eq(series.m.length, store.federal.v.length, `store: ${key} has every contiguous year in dollars`);
  eq(series.pct.length, series.m.length, `store: ${key} has a printed % of GDP for each dollar row`);
}
deep(guard(store, null, store.projectFrom), [], "guard: generated MYEFO store passes without weakening the old IMF/spending checks");
const S = spendData(store, SPEND_BREAK), D = debtData(IMF, F);
for (const [view, key] of [["cash", "cashBalance"]]) {
  for (const unit of ["pct", "aud"]) {
    const name = unit === "aud" ? "cashAud" : view, L = S[name][0], source = F[key][unit === "aud" ? "m" : "pct"];
    eq(L.dates[0], "1970-07-01", "view: fiscal years are stamped at their opening 1 July");
    eq(L.dates.at(-1), F.from + source.length - 2 + "-07-01", "view: the last 2029–30 source row is stamped 2029, not 2030");
    eq(L.estName, "MYEFO estimate", "view: Treasury forecasts are labelled MYEFO estimates");
    ok(L.fy && L.annual, "view: annual reads use financial-year labels");
    for (let i = 0; i < source.length; i++) eq(L.line[i][1], Math.round(source[i] / (unit === "aud" ? 1000 : 1) * 100) / 100, `view: ${name} point ${i} is the source figure, with only unit conversion and Dawn's standard two-decimal storage`);
  }
}
for (const [view, unit] of [["federal", "pct"], ["federalAud", "aud"]]) {
  for (const [lane, key] of [["net", "netDebt"], ["ags", "agsFaceValue"]]) {
    const L = D[view].find((q) => q.id === lane), source = F[key][unit === "aud" ? "m" : "pct"];
    for (let i = 0; i < source.length; i++) eq(L.line[i][1], Math.round(source[i] / (unit === "aud" ? 1000 : 1) * 100) / 100, `view: ${view}/${lane} point ${i} preserves its own source series with only unit conversion and Dawn's standard two-decimal storage`);
    eq(L.estName, "MYEFO estimate", `view: ${view}/${lane} labels its forecast`);
  }
}
eq(S.head.cash, cashBalanceHead(F, "pct"), "view: percentage cash headline is data-derived");
eq(S.head.cashAud, cashBalanceHead(F, "aud"), "view: dollar cash headline is data-derived");
ok(S.head.cash.includes("deficit") && !S.head.cash.includes("negative surplus"), "view: a negative balance is called a deficit");
ok(S.head.cash.includes(fy(F.est - 2)) && !S.head.cash.includes(fy(F.est - 1)), "view: the cash headline uses the last actual financial year, not a forecast");
eq(D.head.federal, treasuryDebtHead(F, "pct"), "view: Treasury debt percentage headline is data-derived");
eq(D.head.federalAud, treasuryDebtHead(F, "aud"), "view: Treasury debt dollar headline is data-derived");
ok(D.head.federal.includes(fy(F.est - 2)) && !D.head.federal.includes(fy(F.est - 1)), "view: the debt headline excludes forecast years");
deep(D.recent.map((L) => L.id), ["gross", "net"], "view: existing IMF gross-and-net view remains separate and in place");
eq(D.recent[0].line.at(-1)[1], IMF.gross.AUS.v.at(-1), "view: IMF gross debt still ends on the IMF projection");
ok(D.note.federal.includes("not identical") && D.note.federal.includes("Face-value AGS") && D.note.federal.includes("Australian Government alone"), "method: Treasury and IMF scopes and AGS/gross definitions are explicit");
ok(S.note.cash.includes("negative balance is a deficit") && S.note.cash.includes("printed shares of GDP"), "method: cash sign and printed-percentage provenance are explicit");

/* Template choices: defaults, unit toggle vocabulary, no cross-routed event captions, latest actuals. */
const templatePath = path.join(ROOT, ".build/dawn/template-economy.html");
const template = fs.readFileSync(templatePath, "utf8");
ok(template.includes("let SPEND_V='federal'") && template.includes("let DEBT_V='long'"), "controls: existing federal-payments and IMF-long-debt defaults remain");
ok(template.includes("unit:spendUnit()") && template.includes("unit:debtUnit()") && template.includes("audb"), "controls: each new fiscal view selects % or AUD billions, not a shared mislabelled unit");
ok(template.includes("zero:cashOn()") && template.includes("zeroWords:{up:'▲ Surplus',dn:'▼ Deficit'}"), "controls: cash has a signed zero baseline and deficit/surplus zero labels");
ok(template.includes("||treasuryDebtOn()") && /zero:DEBT_V/.test(template), "controls: net debt keeps its zero baseline in both Treasury units");
const cashView = template.split("\n").find((l) => l.includes("cash:['Cash balance")), debtView = template.split("\n").find((l) => l.includes("federal:['Federal net + AGS"));
ok(cashView.includes(",null,") && !cashView.includes("spendFederal") && !cashView.includes("debtRecent"), "events: cash does not inherit spending/IMF captions");
ok(debtView.includes(",null,") && !debtView.includes("debtRecent") && !debtView.includes("spendFederal"), "events: Treasury debt does not inherit spending/IMF captions");
const actualSource = template.split("\n").find((l) => l.startsWith("const actualOf="));
const actualOf = vm.runInNewContext(actualSource + ";actualOf", {});
for (const [view, lanes] of [["cash", S.cash], ["cashAud", S.cashAud], ["federal", D.federal], ["federalAud", D.federalAud]]) {
  for (const L of lanes) {
    const A = actualOf(L);
    eq(A.dates.at(-1), F.est - 2 + "-07-01", `controls: ${view} latest-actual chips/tables stop before estimates`);
    eq(A.line.length, F.est - F.from, `controls: ${view} actual row count follows the history/forecast split`);
  }
}
const unitCode = template.slice(template.indexOf("const UNIT="), template.indexOf("\nconst niceStep"));
const UNIT = vm.runInNewContext(unitCode + ";UNIT", { f1: (v) => v.toFixed(1), pct: String });
eq(UNIT.audb.fmt(-22.254), "−$22.3b", "controls: dollar formatter keeps the sign and converts to billions");
eq(UNIT.audb.fmt(971.447), "$971.4b", "controls: printed-dollar rounding is presentation-only");

/* The Economy builder's output, required before this test is run. */
const built = fs.readFileSync(path.join(ROOT, "economy/index.html"), "utf8");
ok(built.includes("cashAud") && built.includes("federalAud") && built.includes("MYEFO estimate"), "built: generated Economy page carries both unit presentations and forecast labels");
ok(built.includes(S.head.cash) && built.includes(D.head.federal), "built: the new data-derived fiscal heads are embedded");
for (const [, code] of built.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
  let error = null; try { new Function(code); } catch (e) { error = e; }
  eq(error, null, "built: Economy scripts still parse");
}

console.log("MYEFO_FISCAL_OK " + n + " checks");
