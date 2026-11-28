// Does Australian Unity's phone series (2001–2024) move with ANUpoll and the ABS GSS? (2026-11-29)
// proto.mjs's filter, HILDA left out, the phone series given its own sensitivity b to the line's
// movement (b = 1 one-for-one, 0 not at all). Run: node .build/analysis/life-bayes/au-phone.mjs
import fs from "node:fs";
const read = (f) => fs.readFileSync(new URL(f, import.meta.url), "utf8");
const src = read("./proto.mjs");
const run = src.slice(0, src.indexOf("const base ="))
  .replace("hs.forEach((h, i) => (P[i + 1][i + 1] = 1.0 ** 2));", 'hs.forEach((h, i) => (P[i + 1][i + 1] = (h === "anupoll-lia" ? 0.25 : 1) ** 2));')
  .replace("default: 1.9 }", "default: 1.9, phone: 1.75 }");
fs.writeFileSync(new URL("./.au-phone-lib.mjs", import.meta.url), run + "\nexport { run, grid, DAY };\n");
const { obs: all, run: filter, grid, DAY } = await import("./.au-phone-lib.mjs");
fs.unlinkSync(new URL("./.au-phone-lib.mjs", import.meta.url));

/* samples: the World Database of Happiness prints them for 2016–2023; about 2,000 a survey before
   (the early reports print 1,989 and the like); 2024's phone arm is taken as 1,000 */
const N = { 2016: 974, 2017: 1964, 2018: 1963, 2019: 1967, 2020: 1963, 2021: 1968, 2022: 1971, 2023: 1958, 2024: 1000 };
const phone = JSON.parse(read("../../../data/life-satisfaction-history.json")).series.filter((s) => s.key === "phone")
  .flatMap((s) => s.readings.map(([date, v]) => {
    const y = s.scale === "0–100" ? v / 10 : v, n = N[date.slice(0, 4)] || 1950;
    return { t: DAY((date.length > 4 ? date : date + "-06") + "-15"), y, h: "phone", n, v: (1.6 * 1.75 ** 2) / n + 0.005 ** 2 / 3, date };
  }));
const ref = all.filter((o) => o.h !== "hilda" && o.h !== "scanlon");
const O = [...ref, ...phone].sort((a, b) => a.t - b.t), from2019 = O.filter((o) => o.t >= DAY("2019-01-01"));
const g = { w: [0.003, 0.005, 0.008, 0.012, 0.018, 0.027], dl: [0, 0.0005, 0.001, 0.002, 0.004], tau: [0, 0.03, 0.06, 0.1, 0.15, 0.2], jp: [0, 0.15, 0.3, 0.5] };
const B = [-0.5, -0.25, -0.1, 0, 0.1, 0.25, 0.5, 0.75, 1, 1.25];
const fit = (data, bs, upto) => {
  const houses = [...new Set(data.map((o) => o.h))];
  const pts = bs.flatMap((bp) => [...grid(g)].map((th) => ({ ...th, bp, b: { phone: bp } })));
  const rs = pts.map((th) => filter(data, houses, th, upto));
  const m = Math.max(...rs.map((r) => r.ll)), w = rs.map((r) => Math.exp(r.ll - m)), z = w.reduce((a, c) => a + c);
  return { houses, pts, rs, w: w.map((q) => q / z), ev: m + Math.log(z / pts.length) };
};
console.log(`${phone.length} phone readings, ${ref.length} ANUpoll and ABS`);
for (const [name, data] of [["all years", O], ["2019 on", from2019]]) {
  const free = fit(data, B), marg = {};
  free.pts.forEach((p, i) => (marg[p.bp] = (marg[p.bp] || 0) + free.w[i]));
  console.log(`\n== ${name}: sensitivity, posterior weight`);
  console.log("   " + B.map((b) => b + ":" + (marg[b] || 0).toFixed(2)).join("  "));
  console.log(`   at 0 or below ${B.filter((b) => b <= 0).reduce((a, b) => a + (marg[b] || 0), 0).toFixed(2)}; at 0.75 or above ${B.filter((b) => b >= 0.75).reduce((a, b) => a + (marg[b] || 0), 0).toFixed(2)}`);
  console.log(`   log evidence: free ${free.ev.toFixed(1)}, forced one-for-one ${fit(data, [1]).ev.toFixed(1)}, not moving ${fit(data, [0]).ev.toFixed(1)}`);
}
/* does it help predict the line's own surveys? each ANUpoll/ABS reading from what came before it */
const ahead = (data, bs) => {
  let n = 0, err = 0, lp = 0;
  for (let k = 0; k < data.length; k++) {
    const o = data[k];
    if (o.h === "phone" || data.slice(0, k).filter((q) => q.h !== "phone").length < 6 || !data.slice(0, k).some((q) => q.h === o.h)) continue;
    const f = fit(data, bs, k);
    let mu = 0, dens = 0;
    f.pts.forEach((th, i) => { if (f.w[i] < 1e-5) return; const r = filter(data, f.houses, th, k, o); mu += f.w[i] * r.mu; dens += f.w[i] * Math.exp((-0.5 * (o.y - r.mu) ** 2) / r.S) / Math.sqrt(2 * Math.PI * r.S); });
    n++; err += Math.abs(o.y - mu); lp += Math.log(dens);
  }
  return `n=${n} average miss ${(err / n).toFixed(3)}, log score ${lp.toFixed(2)}`;
};
console.log("\n== predicting ANUpoll and ABS readings one step ahead");
console.log("   without the phone series: " + ahead(ref, [0]));
console.log("   with it, sensitivity free: " + ahead(O, B));
console.log("   with it, one-for-one:      " + ahead(O, [1]));
