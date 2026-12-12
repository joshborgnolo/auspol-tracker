#!/usr/bin/env node
/* test-booth-demo-2013.mjs — pin data/booth-demo-2013.json
   (derive-booth-demo-2013.py: the census-people venue-proxy store for
   the 2013 election — 2011 Census BCP counts of each booth's geo SA1
   per booth, and the exact CED-2011 census sums per division; the
   sibling of the voter-footprint demo lanes of
   data/booth-seifa-voter-YYYY.json, which start at 2016).

   Invariants (universe + value pins measured 2026-10-26 on the first
   green emission):

   1. Universe: 9146 booth rows in the EXACT order of the venue store
      data/booth-seifa-2013.json; 150 divisions, alphabetically within
      the eight-state order; counts.boothsGeoMissing 581 (the no-venue
      booms — Special Hospital Teams etc. carry demo:null).
   2. Keys + shape: (divId, boothId) unique; a non-null demo block
      carries persons >= 1, cov 1.0, every share in [0,1], and an age
      dict over the 11 B01 bands summing ~1.
   3. National row: exact pins (the CED-2011 division pools; persons
      is census-usual-residents of the 150 divisions — the residual to
      the BCP table total is the migratory/no-usual-address pseudo
      entries, dropped).
   4. Division anchors: Sydney/Melbourne/Fowler/Lyne/Lingiari row
      figures; division extrema (Watson max language-other, Lyons min;
      Bruce max overseas-born, Parkes min; North Sydney max
      university, Wakefield min; Flynn max blue-collar (B45B: trades +
      drivers + labourers over the stated occupation groups), North
      Sydney min; Lyne oldest, Lingiari youngest; the income envelope
      faces Hinkler/Mitchell, North Sydney/Lyons, Bradfield/Hinkler);
      the Lingiari row printed in full.
   5. Reconciliation: sum over divisions of persons == the national
      persons exactly (integer count, not share arithmetic).
   6. Provenance: _provenance.files names the BCP zip, the CED zip and
      the venue store.
   7. Income lanes (B26/B28, the 2011 G32/G33 counterparts): loinc/
      hiinc are adult shares of the adults-weighted B28 household
      income mass (B26 family mix, national fallback), incMed the
      band-interpolated median weekly household income on the RAW
      household histogram (ABS's published-median basis); all three in
      2011 dollars/basis. The store-level incomeCuts record pins the
      national 25th-percentile cut ($738/wk linear-in-band) and the
      $4,000+ top band's national adult share (0.044354). National
      incMed 1235 sits one dollar off ABS's published 2011 median
      weekly household income ($1,234, ex-not-stated residual);
      national loinc 0.2517 lofts the 0.25 quantile cut by ~0.2pt
      because the 150-division pool drops the pseudo SA1s the cut was
      read over. Booth income nulls (81/81/83 of 8452 geo-carrying
      rows) are tiny-SA1 perturbation nulling; venue-proxy extreme
      SA1s legitimately read 1.0 (eight booths) and 0.6859 (Allambie)
      at the two lane faces, 100–3250 on the median.
*/

import { readFileSync } from "node:fs";

const BANDS = ["0_4", "5_14", "15_19", "20_24", "25_34", "35_44",
  "45_54", "55_64", "65_74", "75_84", "85ov"];
let failures = 0;
const eq = (a, b, msg) => {
  if (JSON.stringify(a) !== JSON.stringify(b)) {
    failures++;
    console.error(`FAIL ${msg}: got ${JSON.stringify(a)} want ${JSON.stringify(b)}`);
  }
};
const ok = (c, msg) => {
  if (!c) {
    failures++;
    console.error(`FAIL ${msg}`);
  }
};

const d = JSON.parse(readFileSync("data/booth-demo-2013.json", "utf8"));
const venue = JSON.parse(readFileSync("data/booth-seifa-2013.json", "utf8"));

// 1. universe + order
eq(d.election, 2013, "election");
eq(d.censusEdition, 2011, "censusEdition");
eq(d.counts.booths, 9146, "counts.booths");
eq(d.counts.booths, venue.booths.length, "booth count vs venue store");
eq(d.booths.map((b) => b.boothId), venue.booths.map((b) => b.boothId),
  "booth order == venue store order");
eq(d.counts.divisions, 150, "counts.divisions");
eq(d.counts.boothsGeoMissing, 581, "counts.boothsGeoMissing");
eq(d.counts.boothsGeoEmpty, 113, "counts.boothsGeoEmpty");
eq(d.counts.boothsGeo, 9146 - 581 - 113, "counts.boothsGeo");
eq(d.counts.sa1Bcp, 54805, "counts.sa1Bcp");
eq(d.counts.sa1Ced, 54772, "counts.sa1Ced (150-division SA1s)");
eq(d.counts.cedPseudoSkipped, 33, "pseudo-entry SA1s dropped");

// 2. keys + shape
{
  const keys = new Set();
  let nulls = 0;
  const laneNull = { langOther: 0, fborn: 0, uni: 0, blue: 0, age: 0,
    loinc: 0, hiinc: 0, incMed: 0 };
  for (const b of d.booths) {
    const k = b.divId + "|" + b.boothId;
    ok(!keys.has(k), `dup booth key ${k}`);
    keys.add(k);
    if (b.demo === null) { nulls++; continue; }
    const dm = b.demo;
    ok(dm.persons >= 1 && dm.cov === 1.0, `demo pers/cov ${k}`);
    for (const f of ["langOther", "fborn", "uni", "blue"]) {
      ok(dm[f] === null || (dm[f] >= 0 && dm[f] <= 1), `share range ${f} ${k}`);
      if (dm[f] === null) laneNull[f]++;
    }
    if (dm.age === null) laneNull.age++;
    if (dm.age) {
      eq(Object.keys(dm.age), BANDS, `age bands ${k}`);
      const s = BANDS.reduce((t, x) => t + dm.age[x], 0);
      ok(Math.abs(s - 1) < 0.01, `age sums ~1 ${k}: ${s}`);
    }
    for (const f of ["loinc", "hiinc"]) {
      ok(dm[f] === null || (dm[f] >= 0 && dm[f] <= 1),
        `income share range ${f} ${k}`);
      if (dm[f] === null) laneNull[f]++;
    }
    ok(dm.incMed === null || (dm.incMed >= 100 && dm.incMed <= 4200),
      `incMed range ${k}`);
    if (dm.incMed === null) laneNull.incMed++;
    eq(dm.cob && Object.keys(dm.cob),
      ["ind", "chn", "nzl", "phl", "vnm", "zaf", "ita", "lka"],
      `cob keys ${k}`);
    for (const f of ["ind", "chn", "nzl", "phl", "vnm", "zaf", "ita",
      "lka"]) {
      ok(dm.cob[f] === null || (dm.cob[f] >= 0 && dm.cob[f] <= 1),
        `cob share range ${f} ${k}`);
    }
  }
  eq(nulls, d.counts.boothsGeoMissing + d.counts.boothsGeoEmpty,
    "null demo == geo missing + geo empty");
  // the age:1 is Casey Warburton PPVC: venue SA1 2128609 carries 3
  // perturbed persons but all-zero age cells (BCP perturbation on a
  // tiny SA1 — null, never a made-up structure); the income nulls are
  // the same null-not-clamp route on B26/B28
  eq(laneNull, { langOther: 21, fborn: 9, uni: 25, blue: 53, age: 1,
    loinc: 81, hiinc: 81, incMed: 83 },
    "lane nulls (tiny-SA1 BCP perturbation)");
}

// 3. national pins
eq(d.counts.national, {
  persons: 21458718,
  langOther: 0.1917,
  fborn: 0.2606,
  uni: 0.2082,
  blue: 0.307,
  age0_14: 0.1929,
  age65ov: 0.1401,
  loinc: 0.2517,
  hiinc: 0.043,
  hiqinc: 0.2449,
  cob: { ind: 0.0146, chn: 0.0157, nzl: 0.0237, phl: 0.0084,
    vnm: 0.0091, zaf: 0.0072, ita: 0.0091, lka: 0.0043 },
  incMed: 1235,
  u15: 0.1929,
  y12less: 0.4803, y12: 0.5197, y10less: 0.3743,
  atsci: 0.0267,
  onepar: 0.1417,
  rel: { norel: 0.2437, cath: 0.2767, angl: 0.1871, unch: 0.0542,
    pres: 0.0305, orth: 0.0308, budd: 0.0269, isl: 0.0242, hind: 0.014,
    jew: 0.005 },
  ten: { mort: 0.3581, rent: 0.3037, own: 0.3289, rentPub: 0.0416 },
  pt: 0.0962, noncit: 0.1505, bigfam: 0.2769, hl: 0.0048,
  anc: { english: 0.3614, australian: 0.3544, irish: 0.1042,
    scottish: 0.0894, chinese: 0.0433, italian: 0.0458, german: 0.0448,
    indian: 0.0196, filipino: 0.0112, dutch: 0.0167, vietnamese: 0.011,
    lebanese: 0.0102 },
  // the 2026-11-10 labour lane (the 2011 BCP's B42B read)
  unemp: 0.0561,
  // ages 15–19 + 20–24 unemployed over their summed labour force
  uny: 0.1216,
  // the industry select lane (the 2011 BCP's B43C/D read)
  ind: { ag: 0.0254, mining: 0.0179, manuf: 0.0919, utils: 0.0118,
         constr: 0.0843, whole: 0.0411, retail: 0.1077, accom: 0.0661,
         transport: 0.0487, media: 0.0181, rental: 0.0384, fin: 0.0162,
         prof: 0.0743, admin: 0.0329, pubadm: 0.0702, educ: 0.0819,
         health: 0.1189, arts: 0.0154, othersvc: 0.0385 },
  /* marital over the 15+ stated-status share (the 2011 BCP's B05;
     the read's own five-cell total is the basis -- G05's "total"
     folds in ~3% not-stated, which the share basis excludes) */
  mar: { marr: 0.4878, never: 0.343, sep: 0.0304, div: 0.084,
         wid: 0.0548 },
  arrv: { bef41: 0.0033, "41_50": 0.0211, "51_60": 0.0743,
    "61_70": 0.1271, "71_80": 0.1132, "81_90": 0.155,
    "91_00": 0.1558, "01_05": 0.1152, "06_11": 0.235 },
  prof: { good: 0.8143, limited: 0.1857 },
  // the Occupation select lane (the OCCP-2digit SA2 TableBuilder export
  // spread onto SA1 over B45B's stated workers -- the 2026-11-19 arc's
  // 2011-edition file; never a partition)
  occ: { socprof: 0.1149, biztech: 0.1736, farmer: 0.0161,
         farmwrk: 0.009, hospmgr: 0.0419, trades: 0.0816,
         routine: 0.1523 },
}, "counts.national");

// 4. division anchors (measured blocks; the demoI interp block has its
// own contract in section 8)
const stripI = (o) => { const { demoI, ...rest } = o; return rest; };
let divs;
// the 2011 B09 per-country lanes: the GCP-era ten-country set trims to
// eight here (the 2011 table merges the UK into one row — no England or
// Scotland subset to read)
const COB_KEYS8 = ["ind", "chn", "nzl", "phl", "vnm", "zaf", "ita", "lka"];
eq(d.cobKeys, COB_KEYS8, "cobKeys contract");
eq([...d.marKeys], ["marr", "never", "sep", "div", "wid"],
  "marKeys contract");
eq([...d.occKeys], ["socprof", "biztech", "farmer", "farmwrk", "hospmgr",
  "trades", "routine"], "occKeys contract");

// 4. division anchors
{
  divs = new Map(d.divisions.map((x) => [x.div, x]));
  const S = divs.get("Sydney");
  eq(stripI(S), {
    div: "Sydney", state: "NSW", persons: 170700, cov: 1,
    langOther: 0.3277, fborn: 0.4686, uni: 0.4751, blue: 0.1316,
    age: S.age,
    u15: 0.0912, y12less: 0.186, y12: 0.814, y10less: 0.1462, atsci: 0.0147,
    rel: { norel: 0.3971, cath: 0.23, angl: 0.1112, unch: 0.0199,
      pres: 0.0197, orth: 0.0318, budd: 0.0737, isl: 0.0205, hind: 0.0142,
      jew: 0.0119 },
    ten: { mort: 0.2589, rent: 0.5793, own: 0.1567, rentPub: 0.0913 },
    onepar: 0.1116,
    loinc: 0.2038, hiinc: 0.1164, hiqinc: 0.4245, incMed: 1730,
    cob: { ind: 0.0127, chn: 0.0603, nzl: 0.0347, phl: 0.0088,
      vnm: 0.0117, zaf: 0.0066, ita: 0.0061, lka: 0.0023 },
    pt: 0.2822, noncit: 0.3511, bigfam: 0.0786, hl: 0.0133,
    anc: { english: 0.2928, australian: 0.2218, irish: 0.1277,
      scottish: 0.0856, chinese: 0.1397, italian: 0.0346, german: 0.0367,
      indian: 0.0192, filipino: 0.0115, dutch: 0.013, vietnamese: 0.013,
      lebanese: 0.0092 },
    unemp: 0.057,
    uny: 0.1442,
    ind: { ag: 0.0008, mining: 0.0021, manuf: 0.0406, utils: 0.0054,
      constr: 0.0357, whole: 0.0411, retail: 0.0741, accom: 0.0958,
      transport: 0.0332, media: 0.0629, rental: 0.1027, fin: 0.0188,
      prof: 0.1679, admin: 0.0438, pubadm: 0.0533, educ: 0.0802,
      health: 0.0837, arts: 0.0303, othersvc: 0.0274 },
    mar: { marr: 0.2901, never: 0.5823, sep: 0.0234, div: 0.0793,
      wid: 0.025 },
    arrv: { bef41: 0.0007, "41_50": 0.0075, "51_60": 0.0233,
      "61_70": 0.0519, "71_80": 0.077, "81_90": 0.1312,
      "91_00": 0.1673, "01_05": 0.1465, "06_11": 0.3944 },
    prof: { good: 0.8227, limited: 0.1773 },
    occ: { socprof: 0.1625, biztech: 0.3554, farmer: 0.0003,
      farmwrk: 0.0013, hospmgr: 0.0499, trades: 0.0199,
      routine: 0.0534 },
  }, "Sydney row");
  const M = divs.get("Melbourne");
  eq([M.persons, M.langOther, M.fborn, M.uni, M.blue,
    M.loinc, M.hiinc, M.incMed],
    [177628, 0.3484, 0.4153, 0.477, 0.1314, 0.2579, 0.0821, 1411],
    "Melbourne figures");
  const F = divs.get("Fowler");
  eq([F.persons, F.langOther, F.fborn, F.uni, F.blue,
    F.loinc, F.hiinc, F.incMed],
    [148973, 0.7084, 0.528, 0.098, 0.4582, 0.3204, 0.0225, 1040],
    "Fowler figures");
  const L = divs.get("Lingiari");
  eq(stripI(L), {
    div: "Lingiari", state: "NT", persons: 109461, cov: 1,
    langOther: 0.4016, fborn: 0.1179, uni: 0.1317, blue: 0.3522,
    age: L.age,
    u15: 0.2553, y12less: 0.6456, y12: 0.3544, y10less: 0.5088, atsci: 0.4577,
    rel: { norel: 0.2512, cath: 0.2265, angl: 0.1299, unch: 0.1076,
      pres: 0.0156, orth: 0.0041, budd: 0.0145, isl: 0.0106, hind: 0.004,
      jew: 0.0005 },
    ten: { mort: 0.2692, rent: 0.5562, own: 0.1584, rentPub: 0.1849 },
    onepar: 0.1903,
    loinc: 0.1977, hiinc: 0.0449, hiqinc: 0.2885, incMed: 1504,
    cob: { ind: 0.006, chn: 0.0011, nzl: 0.0169, phl: 0.0077,
      vnm: 0.002, zaf: 0.0032, ita: 0.0015, lka: 0.0008 },
    pt: 0.0369, noncit: 0.1371, bigfam: 0.3088, hl: 0.1297,
    anc: { english: 0.2229, australian: 0.2902, irish: 0.0709,
      scottish: 0.0593, chinese: 0.0133, italian: 0.013, german: 0.0368,
      indian: 0.0081, filipino: 0.01, dutch: 0.0124, vietnamese: 0.003,
      lebanese: 0.0006 },
    unemp: 0.0703,
    uny: 0.1524,
    ind: { ag: 0.0373, mining: 0.0413, manuf: 0.0405, utils: 0.0114,
      constr: 0.0832, whole: 0.0153, retail: 0.0778, accom: 0.0604,
      transport: 0.0423, media: 0.0086, rental: 0.0071, fin: 0.0115,
      prof: 0.0387, admin: 0.0292, pubadm: 0.1947, educ: 0.1058,
      health: 0.1048, arts: 0.0247, othersvc: 0.0656 },
    mar: { marr: 0.4521, never: 0.4054, sep: 0.0344, div: 0.0726,
      wid: 0.0356 },
    arrv: { bef41: 0.0006, "41_50": 0.0133, "51_60": 0.0561,
      "61_70": 0.1226, "71_80": 0.1401, "81_90": 0.1432,
      "91_00": 0.114, "01_05": 0.1062, "06_11": 0.3038 },
    prof: { good: 0.8635, limited: 0.1365 },
    occ: { socprof: 0.1315, biztech: 0.1279, farmer: 0.0147,
      farmwrk: 0.0373, hospmgr: 0.041, trades: 0.0942,
      routine: 0.1571 },
  }, "Lingiari row (printed)");
  console.log("Lingiari:", JSON.stringify(L));
  const a65 = (x) => x.age["65_74"] + x.age["75_84"] + x.age["85ov"];
  const byLang = d.divisions.filter((x) => x.langOther !== null)
    .slice().sort((a, b) => b.langOther - a.langOther);
  eq([byLang[0].div, byLang[0].langOther], ["Watson", 0.7106], "max language-other");
  eq(byLang.at(-1).div, "Lyons", "min language-other");
  eq(byLang.at(-1).langOther, 0.0182, "min language-other share");
  const byFb = [...d.divisions].sort((a, b) => b.fborn - a.fborn);
  eq([byFb[0].div, byFb[0].fborn], ["Bruce", 0.5317], "max overseas-born");
  eq([byFb.at(-1).div, byFb.at(-1).fborn], ["Parkes", 0.0575], "min overseas-born");
  const byUni = [...d.divisions].sort((a, b) => b.uni - a.uni);
  eq([byUni[0].div, byUni[0].uni], ["North Sydney", 0.491], "max university");
  eq([byUni.at(-1).div, byUni.at(-1).uni], ["Wakefield", 0.0732], "min university");
  const byBlue = [...d.divisions].sort((a, b) => b.blue - a.blue);
  eq([byBlue[0].div, byBlue[0].blue], ["Flynn", 0.4812], "max blue-collar");
  eq([byBlue.at(-1).div, byBlue.at(-1).blue], ["North Sydney", 0.1014],
    "min blue-collar");
  const byAge = [...d.divisions].sort((a, b) => a65(b) - a65(a));
  eq([byAge[0].div, +a65(byAge[0]).toFixed(4)], ["Lyne", 0.2365], "oldest");
  eq([byAge.at(-1).div, +a65(byAge.at(-1)).toFixed(4)], ["Lingiari", 0.0511],
    "youngest");
  const byLo = [...d.divisions].sort((a, b) => b.loinc - a.loinc);
  eq([byLo[0].div, byLo[0].loinc], ["Hinkler", 0.4051], "max low-income");
  eq([byLo.at(-1).div, byLo.at(-1).loinc], ["Mitchell", 0.125],
    "min low-income");
  const byHi = [...d.divisions].sort((a, b) => b.hiinc - a.hiinc);
  eq([byHi[0].div, byHi[0].hiinc], ["North Sydney", 0.1551],
    "max top-band income");
  eq([byHi.at(-1).div, byHi.at(-1).hiinc], ["Lyons", 0.0067],
    "min top-band income");
  const byMed = [...d.divisions].sort((a, b) => b.incMed - a.incMed);
  eq([byMed[0].div, byMed[0].incMed], ["Bradfield", 2135],
    "max median income");
  eq([byMed.at(-1).div, byMed.at(-1).incMed], ["Hinkler", 800],
    "min median income");
  const sr = (g) => [...d.divisions].sort((a, b) => g(b) - g(a))[0];
  eq((() => { const t = sr((x) => x.cob.vnm); return [t.div, t.cob.vnm]; })(),
    ["Fowler", 0.1605], "max Vietnam-born");
  eq((() => { const t = sr((x) => x.cob.chn); return [t.div, t.cob.chn]; })(),
    ["Banks", 0.1325], "max China-born");
  eq((() => { const t = sr((x) => x.cob.ind); return [t.div, t.cob.ind]; })(),
    ["Parramatta", 0.1101], "max India-born");
  eq((() => { const t = sr((x) => x.cob.nzl); return [t.div, t.cob.nzl]; })(),
    ["Fadden", 0.106], "max NZ-born");
  eq((() => { const t = sr((x) => x.cob.ita); return [t.div, t.cob.ita]; })(),
    ["Wills", 0.063], "max Italy-born");
  // sort-order: state order then div, non-decreasing
  const ORD = ["NSW", "VIC", "QLD", "SA", "WA", "TAS", "NT", "ACT"].indexOf
    .bind(["NSW", "VIC", "QLD", "SA", "WA", "TAS", "NT", "ACT"]);
  for (let i = 1; i < d.divisions.length; i++) {
    const [p, q] = [d.divisions[i - 1], d.divisions[i]];
    ok(ORD(p.state) < ORD(q.state) ||
       (p.state === q.state && p.div <= q.div), `division sort ${p.div},${q.div}`);
  }
}

// 5. persons reconciliation (exact integer count)
eq(d.divisions.reduce((t, x) => t + x.persons, 0),
  d.counts.national.persons, "division persons pool == national");

// 6. provenance
{
  const f = d._provenance.files;
  ok(Object.keys(f).some((k) => k.endsWith("bcp-sa1-2011.zip")), "prov bcp");
  ok(Object.keys(f).some((k) => k.endsWith("1270055003_ced_2011_aust_csv.zip")),
    "prov ced");
  ok(Object.keys(f).some((k) => k.endsWith("data/booth-seifa-2013.json")),
    "prov venue");
}

// 7. income meta record (2011 dollars; the res-YYYY.json builder reads
// this verbatim into the app layer)
eq(d.incomeCuts, {
  loQuantile: 0.25,
  loCutWeekly: 738,
  hiQuantile: 0.75,
  hiQCutWeekly: 2386.71,
  hiEdgeWeekly: 4000,
  hiNationalShare: 0.044354,
  dollarsYear: 2011,
  adultsWeights: "data/income-dist.json",
  medianBasis: "households (shares are per-adult)",
}, "incomeCuts record");

// 8. demoI interp contract (derive-booth-demo-interp.py): the blend
// rides the seifa store's own pcti factor to the last decimal; a lane
// is the two census sides' share blend when both are present, null in
// demoI otherwise (the display falls back per lane); incMed and the
// incomeCutsI dollars pin to the nearest census side (2011 at f
// 0.416); 2007/2010-style one-sided income lanes never appear under
// the blend's label
{
  const far = JSON.parse(readFileSync("data/booth-demo-2013-c1.json",
    "utf8"));
  const sf = JSON.parse(readFileSync("data/booth-seifa-2013.json",
    "utf8"));
  const f = 0.415982;
  eq([d.demoInterp.f, d.demoInterp.c0, d.demoInterp.c1,
    d.demoInterp.nearestSide, d.demoInterp.blend],
    [f, 2011, 2016, 2011, "shares"], "demoInterp record");
  eq(d.demoInterp.censusNights, { 2011: "2011-08-09", 2016: "2016-08-09" },
    "demoInterp census nights");
  eq(d.demoInterp.f, sf._pcti.f, "demoInterp.f == seifa _pcti.f");
  const LN = (a, b) => Math.round(((1 - f) * a + f * b) * 1e4) / 1e4;
  const NL = new Set(["langOther", "fborn", "uni", "blue", "age0_14",
    "age65ov", "loinc", "hiinc", "y12less", "y12", "y10less", "atsci", "u15", "onepar"]);
  const SELK = { rel: [...d.relKeys], ten: [...d.tenKeys],
    mar: [...d.marKeys] };
  for (const k of NL) {
    eq(d.counts.demoI.national[k],
      LN(d.counts.national[k], far.counts.national[k]),
      `demoI national ${k}`);
  }
  eq(d.counts.demoI.national.uny,
    LN(d.counts.national.uny, far.counts.national.uny),
    "demoI national uny blends the measured 2011 and 2016 prints");
  for (const [lane, keys] of Object.entries(SELK)) {
    for (const k of keys) {
      eq(d.counts.demoI.national[lane][k],
        LN(d.counts.national[lane][k], far.counts.national[lane][k]),
        `demoI national ${lane}.${k}`);
    }
  }
  eq(d.counts.demoI.national.incMed, d.counts.national.incMed,
    "demoI national incMed is the nearest (2011) side's");
  eq(d.incomeCutsI.dollarsYear, 2011,
    "incomeCutsI dollars year is the nearest side's");
  eq([d.incomeCutsI.sides["2011"].loCutWeekly,
    d.incomeCutsI.sides["2016"].loCutWeekly],
    [d.incomeCuts.loCutWeekly, far.incomeCuts.loCutWeekly],
    "incomeCutsI sides carry both cuts");
  const farDiv = new Map(far.divisions.map((x) => [x.div, x]));
  const LNset = farDiv.get("Lingiari");
  const LI = divs.get("Lingiari");
  for (const k of ["langOther", "fborn", "uni", "blue", "loinc",
    "hiinc"]) {
    eq(LI.demoI[k], LN(LI[k], LNset[k]), `Lingiari demoI ${k}`);
  }
  eq(LI.demoI.incMed, 1504, "Lingiari demoI.incMed nearest side");
  // Real far-side youth counts must not be treated as a missing side:
  // 2011 Sydney .1442 -> 2016 .1440; Lingiari .1524 -> .1808
  eq([divs.get("Sydney").demoI.uny, LI.demoI.uny], [0.1441, 0.1642],
    "Sydney/Lingiari demoI.uny blend two measured census sides");
  let keyok = true;
  const KEYS = new Set(["persons", "cov", "langOther", "fborn", "uni",
    "blue", "age", "loinc", "hiinc", "hiqinc", "incMed",
    "y12less", "y12", "y10less", "atsci", "u15", "onepar", "rel", "ten", "pt", "noncit",
    "bigfam", "hl", "anc", "unemp", "uny", "ind", "mar"]);
  let nullBoth = 0, blended = 0;
  const farB = new Map(far.booths.map((x) => [`${x.div}|${x.boothId}`, x]));
  for (const b of d.booths) {
    if (b.demoI === null) {
      if (b.demo !== null && farB.get(`${b.div}|${b.boothId}`).demo !== null) {
        failures++;
        console.error(`FAIL demoI null with both sides present ` +
          `${b.div}|${b.boothId}`);
        keyok = false;
      } else {
        nullBoth++;
      }
      continue;
    }
    if (!Object.keys(b.demoI).every((k) => KEYS.has(k))) keyok = false;
    blended++;
    for (const k of ["langOther", "fborn", "uni", "blue", "y12less",
      "y12", "y10less", "atsci", "u15", "onepar", "loinc", "hiqinc",
      "uny"]) {
      const a = b.demo && b.demo[k], fb = farB.get(`${b.div}|${b.boothId}`);
      const x = fb.demo && fb.demo[k];
      if (a != null && x != null) {
        if (b.demoI[k] !== LN(a, x)) {
          failures++;
          console.error(`FAIL booth ${b.div}|${b.boothId} demoI ${k}: ` +
            `${b.demoI[k]} vs blend ${LN(a, x)}`);
          keyok = false;
          break;
        }
      } else if (b.demoI[k] !== null) {
        failures++;
        console.error(`FAIL booth ${b.div}|${b.boothId} demoI ${k} not ` +
          `null on a one-sided lane`);
        keyok = false;
        break;
      }
    }
    for (const [lane, k] of [["rel", "norel"], ["ten", "mort"]]) {
      const fb = farB.get(`${b.div}|${b.boothId}`);
      const a = b.demo && b.demo[lane] && b.demo[lane][k];
      const x = fb.demo && fb.demo[lane] && fb.demo[lane][k];
      const got = b.demoI[lane] && b.demoI[lane][k];
      const want = (a != null && x != null) ? LN(a, x) : null;
      if (got !== want) {
        failures++;
        console.error(`FAIL booth ${b.div}|${b.boothId} demoI ` +
          `${lane}.${k}: ${got} vs ${want}`);
        keyok = false;
        break;
      }
    }
  }
  ok(keyok, "booth demoI keys + per-lane blend/null rule");
  ok(blended > 8000 && nullBoth > 400,
    `booth demoI profile: ${blended} blended, ${nullBoth} both-null`);
  eq(d.counts.demoI.rows,
    d.booths.filter((b) => b.demoI !== null).length + 0,
    "counts.demoI.rows");
}

if (failures) {
  console.error(`\n${failures} FAILURES`);
  process.exit(1);
}
console.log("OK: data/booth-demo-2013.json pinned");
