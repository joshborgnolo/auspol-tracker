import { articleFiles } from "./poll-articles.mjs";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { troveHtmlText } from "./imports/verify-early-gallup-evidence.mjs";

const root = process.cwd();
// the audit names each report by its address before 25 December 2026; the saved articles have since moved to .build/poll-articles
const inputPath = (file) => path.join(root, file.startsWith("data/") ? articleFiles().get(path.basename(file)) || file : path.join(".build/historical-poll-src/native-input", file));
const source = JSON.parse(fs.readFileSync(inputPath(".matilda/research-1970-2004/native-cell-review.json"), "utf8"));
const normal = s => String(s).replace(/\s+/g, " ").trim();
const cache = new Map();
function evidenceText(file) {
  if (cache.has(file)) return cache.get(file);
  let s = fs.readFileSync(inputPath(file), "utf8");
  if (file.endsWith(".html")) s = troveHtmlText(s);
  s = normal(s);
  cache.set(file, s);
  return s;
}
function Q(file, start, end, purpose) {
  const text = evidenceText(file);
  const i = text.indexOf(start);
  if (i < 0) throw new Error(`quote start not found in ${file}: ${start}`);
  let j = i + start.length;
  if (end != null) {
    const k = text.indexOf(end, j);
    if (k < 0) throw new Error(`quote end not found in ${file}: start=${start}; end=${end}`);
    j = k + end.length;
  }
  return { file, text: text.slice(i, j), purpose };
}
const N = (name, start, end, purpose) => Q(".matilda/native-cells-research/nla/" + name, start, end, purpose);
const T = (name, start, end, purpose) => Q(".matilda/native-cells-research/trove/" + name, start, end, purpose);
const W = (name, start, end, purpose) => Q(".matilda/native-cells-research/web/" + name, start, end, purpose);
const R = (date, start, end, purpose) => Q(`data/historical-polls/reports/${byDate.get(date).sourceId}.html`, start, end, purpose);
const supplement = JSON.parse(fs.readFileSync(path.join(root, ".build/historical-poll-src/secondary-wave-review.json"), "utf8"));
const byDate = new Map([...source.updates, ...supplement.updates].map(u => [u.date, u]));
const audits = new Map();
function component(cohort, share, quote) { return { cohort, share, quote }; }
function add(date, verifiedQuotes, otherComponents, dateEvidence, unsupported = {}, adjusted = {}) {
  const u = byDate.get(date);
  const key = `${u.sourceId}|${date}`;
  const verdict = adjusted.verdict || u.verdict;
  if (verdict === "hold") dateEvidence={...dateEvidence, status:dateEvidence.status || "hold"};
  audits.set(key, {
    firm: u.firm,
    verdict,
    dateEvidence,
    values: {...u.values, ...(adjusted.values || {})},
    raw: {...u.raw, ...(adjusted.raw || {})},
    unsupportedFields: unsupported,
    verifiedQuotes,
    otherComponents,
    ...(adjusted.tableCells ? {tableCells:adjusted.tableCells} : {}),
  });
}
const month = (detail) => ({status:"month-approximate", detail, exactDayUnsupported:true});
const printedWindow = (detail) => ({status:"printed-window", detail});
const pubOnly = (detail) => ({status:"publication-only", detail});
const midpoint = (detail) => ({status:"legacy-midpoint-unsupported", detail});

add("1973-06-03", [
  R("1973-06-03", "The poll was held on the June 2-3 weekend.", null, "fieldwork"),
  R("1973-06-03", "Two thousand people in 80 metropolitan ana nonmetropolitan electoratesthroughout throughout Australia were interviewed.", null, "literal sample"),
  R("1973-06-03", "another Federal election were held tomorrow, for which political party would you probably vote?", null, "House voting intention"),
  R("1973-06-03", "The results were: ALP 45.1%; Lib/CP, 43.2; DLP, 3.4; AP, 2.4; others. 0.9; don't know, 5.0.", null, "raw cohorts"),
  R("1973-06-03", "ALP \" 47.4%; Lib/CP 45.5%; DLP 3.6%; AP 2.6%; others 1.0%.", null, "narrative allocation"),
  R("1973-06-03", "ALP .. . 49.6 47.4 46.4 45.9", null, "complete labelled total-table ALP row"),
  R("1973-06-03", "tib/CP . 41.5 45.4 44.1 47.2", null, "complete labelled total-table coalition row"),
], {values:[
  component("AP",2.6,R("1973-06-03","ALP \" 47.4%; Lib/CP 45.5%; DLP 3.6%; AP 2.6%; others 1.0%.",null,"allocated AP share, not raw AP 2.4")),
  component("Others",1.0,R("1973-06-03","ALP \" 47.4%; Lib/CP 45.5%; DLP 3.6%; AP 2.6%; others 1.0%.",null,"allocated Others 1.0, not raw Others 0.9")),
],raw:[
  component("AP",2.4,R("1973-06-03","DLP, 3.4; AP, 2.4; others.",null,"raw AP cohort")),
  component("others",0.9,R("1973-06-03","AP, 2.4; others. 0.9; don't know, 5.0.",null,"raw others cohort")),
]}, printedWindow("Printed 2-3 June 1973 weekend; not the publication date."), {"values.lnp":"The same issue's allocated narrative reads 45.5, while the labelled total-table row reads 45.4. Do not select 45.4 merely because the sum is 100."}, {values:{lnp:null},verdict:"partial"});

add("1973-06-15", [
  N("1973-06-15-morgan-134362108.psm3.txt", "Of 2044 people aged 16 and over who were interviewed, 1819 said they were electors.", null, "electors sample"),
  N("1973-06-15-morgan-134362108.psm3.txt", "They were asked which party would receive their first preferences “if a federal election were being held today.” All except 4 percent of those electors marked their first preferences on ballot papers", null, "measure and unmarked share"),
  N("1973-06-15-morgan-134362108.psm3.txt", "The poll showed that Labor's popularity had declined 4 percent in seven months while DLP’s share of the vote had slumped from 5 to 3 percent.", null, "DLP cohort"),
  N("1973-06-15-morgan-134362108.psm3.txt", "In the same period the Australia Party further strengthened its position and overtook the DLP as the strongest minority party with a 4 percent vote share.", null, "AP cohort"),
  N("1973-06-15-morgan-134362108.psm3.txt", "NOW 46 45 3 4 2", null, "complete current table row"),
  N("1973-06-15-morgan-134362108.psm3.txt", "Minor parties and independents are supported by 2 percent.", null, "separate minor/independent cohort"),
], {values:[
  component("Australia Party",4,N("1973-06-15-morgan-134362108.psm3.txt","overtook the DLP as the strongest minority party with a 4 percent vote share.",null,"AP share")),
  component("Minor parties and independents",2,N("1973-06-15-morgan-134362108.psm3.txt","Minor parties and independents are supported by 2 percent.",null,"other cohort")),
], raw:[
  component("Australia Party",4,N("1973-06-15-morgan-134362108.psm3.txt","overtook the DLP as the strongest minority party with a 4 percent vote share.",null,"AP share")),
  component("Minor parties and independents",2,N("1973-06-15-morgan-134362108.psm3.txt","Minor parties and independents are supported by 2 percent.",null,"other cohort")),
]}, month("June 1973 only; the 15th is a month-placement, not an exact printed day."));

add("1973-07-15", [
  T("1973-07-15-anop-2.psm3.txt", "51 per cent support for the Labor Government and its leader, and 43 per cent for the opposition and its leader.", null, "major parties"),
  N("1973-07-15-anop-comparison-134378720.psm3.txt", "ALP Ist preferences on December 2 49.6 percent ANOP, late July, 1973 51 percent", null, "first-preference scope"),
  N("1973-07-15-anop-comparison-134378720.psm3.txt", "According to ANOP, at the end of July the Federal Labor Government would have won an election with 51 percent of the first preference votes", null, "first-preference scope repeated"),
], {values:[],raw:[]}, month("Late July is printed in the independent ANOP comparison; no exact day, sample or minor cohort is supported."));

add("1973-09-09", [
  R("1973-09-09", "The Pol! was conducted over the September 8-9 weekend", null, "fieldwork"),
  R("1973-09-09", "Two thousand people were asked", null, "literal sample"),
  R("1973-09-09", "If another . Federal election were held tomorrow, for which political party would you probably vote?", null, "House voting intention"),
  R("1973-09-09", "The results were: ALP Lib/CP DLP AP Others Don't know 43.5% 44.4% 3.4% 2.9% 1.6% 4.2%", null, "raw cohorts with labels"),
  R("1973-09-09", "ALP 45.4% Lib/CP 46.4% DLP 3.6% AP 3.0% Others 1.6%", null, "allocated cohorts with labels"),
], {values:[
  component("AP",3.0,R("1973-09-09","ALP 45.4% Lib/CP 46.4% DLP 3.6% AP 3.0% Others 1.6%",null,"complete allocated row with cohort labels")),
  component("Others",1.6,R("1973-09-09","ALP 45.4% Lib/CP 46.4% DLP 3.6% AP 3.0% Others 1.6%",null,"complete allocated row with cohort labels")),
],raw:[
  component("AP",2.9,R("1973-09-09","DLP AP Others Don't know 43.5% 44.4% 3.4% 2.9% 1.6% 4.2%",null,"raw labelled table sequence")),
  component("Others",1.6,R("1973-09-09","DLP AP Others Don't know 43.5% 44.4% 3.4% 2.9% 1.6% 4.2%",null,"raw labelled table sequence")),
]}, printedWindow("Printed 8-9 September 1973 weekend; sample is the words Two thousand, not an inferred n."));

add("1973-09-15", [
  N("1973-09-15-morgan-133564298.psm3.txt", "The latest two polls show that if an election were held now a Liberal-Coun- try Party", null, "election measure"),
  N("1973-09-15-morgan-133564298.psm3.txt", "In an Australia-wide check of the position of the parties, the Gallup poll showed that 44 percent of those", null, "ALP current wave"),
  N("1973-09-15-morgan-133564298.psm3.txt", "47 percent favored the Liberal and Country Parties.", null, "Coalition current wave"),
  N("1973-09-15-morgan-133564298.psm3.txt", "In the poll DLP and Australia Party were both supported by 4 percent and thus there are now 51 percent for L-CP or DLP", null, "minor cohorts; Australia Party does not equal all Other"),
  N("1973-09-15-morgan-133564298.psm3.txt", "People interviewed in this poll on voting intention were also asked whether they approved or disapproved of Whitlam’s handling of his job", null, "voting intention, not approval measure"),
], {values:[],raw:[],unassignedPrintedComponents:[component("Australia Party",4,N("1973-09-15-morgan-133564298.psm3.txt","In the poll DLP and Australia Party were both supported by 4 percent",null,"AP 4 is present but a complete Other basis is not printed"))]}, month("Only the month is supported; exact day, sample and complete Other/undecided cohort are absent."), {"oth":"Australia Party 4 is not a complete Other cohort; no one-point residual."});

add("1973-10-15", [
    T("1973-10-15-mcnair-anderson-1.psm11.tsv", "1,995", null, "sample cell"),
    R("1973-10-15", "In a secrct ballot 1,995 people of voting age were asked which party would receive their first preference vote if an election were being held today. All but 4voted.", null, "sample, measure and unvoted share"),
    T("1973-10-15-mcnair-anderson-2.psm6.txt", "First preferences (percentages), Gallup Polls ALP LP DLP AP Others", null, "table cohort labels"),
    Q("data/historical-polls/reports/trove-The-Canberra-Times-1973-10-22-110753120.html", "ALP 427o L-CP 49% DLP 3% AP .... 5% Others lTo", null, "complete current result line; ambiguous percentages are not repaired here"),
], {values:[
  component("AP",5,{file:".matilda/native-cells-research/trove/1973-10-15-mcnair-anderson-2.psm11.tsv",text:"5%",purpose:"AP numeric cell; see labelled tableCells"}),
  component("Others",1,{file:".matilda/native-cells-research/trove/1973-10-15-mcnair-anderson-2.psm11.tsv",text:"1%",purpose:"Others numeric cell; see labelled tableCells"}),
],raw:[
  component("AP",5,{file:".matilda/native-cells-research/trove/1973-10-15-mcnair-anderson-2.psm11.tsv",text:"5%",purpose:"AP numeric cell; see labelled tableCells"}),
  component("Others",1,{file:".matilda/native-cells-research/trove/1973-10-15-mcnair-anderson-2.psm11.tsv",text:"1%",purpose:"Others numeric cell; see labelled tableCells"}),
]}, month("Only 'earlier this month' is printed; the 15th is month-placement, not an exact fieldwork day."), {}, {tableCells:[
  {cohort:"ALP",share:42,token:'42"',file:".matilda/native-cells-research/trove/1973-10-15-mcnair-anderson-2.psm11.tsv",left:631,top:231,width:74,height:29},
  {cohort:"L-CP",share:49,token:"49%",file:".matilda/native-cells-research/trove/1973-10-15-mcnair-anderson-2.psm11.tsv",left:626,top:268,width:77,height:30},
  {cohort:"DLP",share:3,token:"3",file:".matilda/native-cells-research/trove/1973-10-15-mcnair-anderson-2.psm11.tsv",left:653,top:306,width:52,height:29},
  {cohort:"AP",share:5,token:"5%",file:".matilda/native-cells-research/trove/1973-10-15-mcnair-anderson-2.psm11.tsv",left:648,top:344,width:54,height:29},
  {cohort:"Others",share:1,token:"1%",file:".matilda/native-cells-research/trove/1973-10-15-mcnair-anderson-2.psm11.tsv",left:656,top:382,width:49,height:29},
]});

add("1973-11-25", [
  R("1973-11-25", "The poll was conducted on the weekend of November 24-25 and canvassed the opinions of 2,000 people in 80 metropolitan and non-metropolitan electorates throughout Australia.", null, "fieldwork and sample"),
  R("1973-11-25", "Respondents were asked: \"If another Federal election were held tomorrow, for which political party would you probaoly vote?\"", null, "House voting intention"),
  R("1973-11-25", "The results were: ALP 42%; Lib/CP 45%; DLP 3.7%; AP 3.6%; Others 1%; don't know 4.7%.", null, "raw cohorts"),
  R("1973-11-25", "Once Ithe \"don't knows\" are distributed among the parties, according to the ratio of their existing support, the results are: ALP 44.1%: Lib/CP 47.2%; DLP 3.9%; AP 3.8%; Others 1%.", null, "allocated cohorts"),
], {values:[
  component("AP",3.8,R("1973-11-25","DLP 3.9%; AP 3.8%; Others 1%.",null,"allocated cohorts")),
  component("Others",1,R("1973-11-25","DLP 3.9%; AP 3.8%; Others 1%.",null,"allocated cohorts")),
],raw:[
  component("AP",3.6,R("1973-11-25","DLP 3.7%; AP 3.6%; Others 1%; don't know 4.7%.",null,"raw cohorts")),
  component("Others",1,R("1973-11-25","DLP 3.7%; AP 3.6%; Others 1%; don't know 4.7%.",null,"raw cohorts")),
]}, printedWindow("Printed 24-25 November 1973 weekend. Raw and allocated Other are separate sums, never equalised."));

add("1974-01-15", [
  N("1974-01-15-morgan-138001570.psm3.txt", "A Morgan Gallup Poll which interviewed 2129 people in January indicates that an election today would be extremely close.", null, "January sample and electoral measure"),
  N("1974-01-15-morgan-138001570.psm3.txt", "MORGAN GALLUP POLLS L-CP DLP ALP AP OTHERS", null, "table header"),
  N("1974-01-15-morgan-138001570.psm3.txt", "January 46 3 46 3 2", null, "complete labelled January row"),
], {values:[
  component("AP",3,N("1974-01-15-morgan-138001570.psm3.txt","L-CP DLP ALP AP OTHERS June 45 3 46 4 2 August 49 3 43 4 1 October 48 3 43 4 2 November 48 2 45 4 1 December 50 3 43 3 1 January 46 3 46 3 2",null,"header plus complete January row")),
  component("Others",2,N("1974-01-15-morgan-138001570.psm3.txt","L-CP DLP ALP AP OTHERS June 45 3 46 4 2 August 49 3 43 4 1 October 48 3 43 4 2 November 48 2 45 4 1 December 50 3 43 3 1 January 46 3 46 3 2",null,"header plus complete January row")),
],raw:[
  component("AP",3,N("1974-01-15-morgan-138001570.psm3.txt","L-CP DLP ALP AP OTHERS June 45 3 46 4 2 August 49 3 43 4 1 October 48 3 43 4 2 November 48 2 45 4 1 December 50 3 43 3 1 January 46 3 46 3 2",null,"header plus complete January row")),
  component("Others",2,N("1974-01-15-morgan-138001570.psm3.txt","L-CP DLP ALP AP OTHERS June 45 3 46 4 2 August 49 3 43 4 1 October 48 3 43 4 2 November 48 2 45 4 1 December 50 3 43 3 1 January 46 3 46 3 2",null,"header plus complete January row")),
]}, month("January 1974 only; 15 January is month-placement, not a printed exact day."));

add("1974-02-24", [
  R("1974-02-24", "Support for the Whitlam Government has declined a further! 0.6% in the past three months to 43.5%-", null, "allocated ALP"),
  R("1974-02-24", "to 49%.", null, "allocated coalition"),
  R("1974-02-24", "Support for the Australia Party has risen from 2.4% in December, 1972, to 4% today, while the DLP vole has declined from 5.3% to 3% in the same period.", null, "AP and DLP"),
  R("1974-02-24", "As usual, 2,000 people in 80 metropolitan and non-metropolitan electorates in the six States and the ACT were interviewed", null, "sample"),
  R("1974-02-24", "ALP 49.6 Lib CP 41.5 DLP 5.3 AP 2.4 Others 1.2", null, "label sequence before printed rows"),
  R("1974-02-24", "44.1 43.5 47.2 49.0 3.9 3.0 3.8 4.0 1.0 0.5", null, "printed November/February allocated cells"),
  T("1974-02-24-und-crop-4x.psm3.txt", "A feature of this poll,", "knows’ 7.3%", "independent crop reading of undecided"),
], {values:[
  component("AP",4,R("1974-02-24","Support for the Australia Party has risen from 2.4% in December, 1972, to 4% today",null,"printed AP 4, not residual")),
  component("Others",0.5,R("1974-02-24","ALP 49.6 Lib CP 41.5 DLP 5.3 AP 2.4 Others 1.2","1.0 0.5","label sequence plus printed allocated Other 0.5")),
],raw:[]}, printedWindow("Printed 23-24 February 1974 weekend; major cohorts are allocated, not reconstructed raw shares."), {"raw.und":"Disputed undecided cell. Retained NLA HTML says 7.5%; independently rasterised OCR says 7.3%. Keep null; no preference rule."});

add("1974-04-15", [
  N("1974-04-15-morgan-133700389.psm3.txt", "In this first authoritative poll on voting intentions since the declaration of the double dissolution, people were asked in mid-April how they would vote in a House of Representatives election.", null, "explicit House scope"),
  N("1974-04-15-morgan-133700389.psm3.txt", "1550 people interviewed 46 percent said", null, "sample"),
  N("1974-04-15-morgan-133700389.psm3.txt", "they would vote ALP, 45 percent L-CP, 4 percent DLP, 4 percent AP and | percent", null, "AP clear; next Other glyph unresolved in psm3"),
  N("1974-04-15-morgan-133700389.psm6.txt", "percent DLP, 4 percent AP and 1 percent |", null, "different OCR layout reads the next Other glyph as 1; the following | is a layout separator, not a numeric cohort"),
], {values:[],raw:[]}, month("Mid-April is the only fieldwork wording; 15 April is a month-placement."), {"oth":"AP 4 is printed, but the Other vertical glyph is not a reliable numeric 1 across saved readings. values.oth and raw.oth stay null."}, {values:{oth:null},raw:{oth:null},verdict:"partial"});

add("1974-04-25", [
  N("1974-04-25-morgan-133704217.psm3.txt", "parties, 47 percent of those interviewed said they would vote Labor. Forty-six percent would vote Liberal-Country Party, three percent DLP and Australia Party and one percent would vote for other groups.", null, "House narrative"),
  N("1974-04-25-morgan-133704217.psm3.txt", "HOUSE OF REPRESENTATIVES L-CP DLP ALP AP Ind % % % % %", null, "House label sequence"),
  N("1974-04-25-morgan-133704217.psm3.txt", "Late 46 3 47 3 1", null, "complete labelled late-April House row"),
  N("1974-04-25-morgan-133704217.psm3.txt", "The same people were also asked how they would vote at a Senate election.", null, "separate Senate table; key conflict"),
], {values:[
  component("Australia Party",3,N("1974-04-25-morgan-133704217.psm3.txt","three percent DLP and Australia Party and one percent would vote for other groups.",null,"AP and other groups")),
  component("other groups",1,N("1974-04-25-morgan-133704217.psm3.txt","three percent DLP and Australia Party and one percent would vote for other groups.",null,"AP and other groups")),
],raw:[
  component("Australia Party",3,N("1974-04-25-morgan-133704217.psm3.txt","three percent DLP and Australia Party and one percent would vote for other groups.",null,"AP and other groups")),
  component("other groups",1,N("1974-04-25-morgan-133704217.psm3.txt","three percent DLP and Australia Party and one percent would vote for other groups.",null,"AP and other groups")),
]}, {status:"house-senate-key-conflict",detail:"House 47/46 is readable, but the existing date key contains the Senate-derived 44/45/DLP 5 row; do not merge or overwrite."});

add("1975-09-27", [
  N("1975-09-27-morgan-155854309.psm3.txt", "Of 2219 men and women inter-", "would vote.", "complete current-wave method paragraph, including literal Thirty five and Five"),
  N("1975-09-27-morgan-155854309.psm3.txt", "Sept 20, 27 57 2 35 3 3", null, "complete labelled fieldwork row"),
  N("1975-09-27-morgan-155854309.psm3.txt", "L-NCP. DLP ALP AP IND", null, "party header"),
  N("1975-09-27-morgan-155854309.psm6.txt", "Sept 20, 27 57 235) 86 3 3", null, "independent psm6 read; does not replace clean psm3 row"),
], {values:[
  component("Australia Party",3,N("1975-09-27-morgan-155854309.psm3.txt","3 percent for the Australia Party",null,"AP cohort")),
  component("other groupings",3,N("1975-09-27-morgan-155854309.psm3.txt","3 percent for other groupings. Five percent had not decided which way they would vote.",null,"Other and undecided separately")),
],raw:[
  component("Australia Party",3,N("1975-09-27-morgan-155854309.psm3.txt","3 percent for the Australia Party",null,"AP cohort")),
  component("other groupings",3,N("1975-09-27-morgan-155854309.psm3.txt","3 percent for other groupings. Five percent had not decided which way they would vote.",null,"Other and undecided separately")),
]}, printedWindow("Printed Sept 20,27 1975; current-wave 2,219 sample and separate 5 percent not-decided."));

add("1977-10-22", [
  N("1977-10-22-morgan-155045492.psm3.txt", "In this latest Australia-wide Morgan Gallup Poll 1811 electors were asked which party would receive their first preference “if a Federal election were held today.” All except four percent", null, "sample, House measure and literal undecided wording"),
  N("1977-10-22-morgan-155045492.psm3.txt", "L-NCP DLP ALP AP Aust Dem. Others", null, "complete party header"),
  N("1977-10-22-morgan-155045492.psm3.txt", "October 15, 22 44 2 44 1 6 3", null, "complete labelled fieldwork row"),
], {values:[
  component("AP",1,N("1977-10-22-morgan-155045492.psm3.txt","L-NCP DLP ALP AP Aust Dem. Others","October 15, 22 44 2 44 1 6 3","header through current row")),
  component("Others",3,N("1977-10-22-morgan-155045492.psm3.txt","L-NCP DLP ALP AP Aust Dem. Others","October 15, 22 44 2 44 1 6 3","header through current row")),
],raw:[
  component("AP",1,N("1977-10-22-morgan-155045492.psm3.txt","L-NCP DLP ALP AP Aust Dem. Others","October 15, 22 44 2 44 1 6 3","header through current row")),
  component("Others",3,N("1977-10-22-morgan-155045492.psm3.txt","L-NCP DLP ALP AP Aust Dem. Others","October 15, 22 44 2 44 1 6 3","header through current row")),
]}, printedWindow("Printed 15-22 October 1977. Democrats 6 stay separate from AP 1 + Others 3 = Other 4."));

add("1978-09-30", [
  N("1978-09-30-morgan-158996816.psm3.txt", "In this poll, 1931 electors throughout Australia were asked which party would", null, "sample"),
  N("1978-09-30-morgan-158996816.psm3.txt", "receive their first preference “if another Federal election were held today.” All except 5 percent answered as in the last line of the following table:", null, "measure and uncommitted share in continuation"),
  N("1978-09-30-morgan-158996816.psm3.txt", "Aust L-NCP DLP ALP Dem _ Others", null, "party header"),
  N("1978-09-30-morgan-158996816.psm3.txt", "September 23, 30 42 1 47 8 2", null, "complete labelled fieldwork row"),
], {values:[component("Others",2,N("1978-09-30-morgan-158996816.psm3.txt","Aust L-NCP DLP ALP Dem _ Others","September 23, 30 42 1 47 8 2","header through current row"))],raw:[component("Others",2,N("1978-09-30-morgan-158996816.psm3.txt","Aust L-NCP DLP ALP Dem _ Others","September 23, 30 42 1 47 8 2","header through current row"))]}, printedWindow("Printed 23-30 September 1978; 1,931 electors and 5 percent non-answer for this same current wave."));

add("1979-08-18", [
  N("1979-08-18-morgan-159927720.psm3.txt", "Aust L-NCP ALP Dem Others", null, "party header"),
  N("1979-08-18-morgan-159927720.psm3.txt", "House of Representatives Election", null, "House scope"),
  N("1979-08-18-morgan-159927720.psm3.txt", "Morgan Gallup Poll 1978","Aug 11, 18 40 50 6 4","house trend block through the separately printed August row"),
], {values:[component("Others",4,N("1979-08-18-morgan-159927720.psm3.txt","Aust L-NCP ALP Dem Others","Aug 11, 18 40 50 6 4","header and complete August row"))],raw:[component("Others",4,N("1979-08-18-morgan-159927720.psm3.txt","Aust L-NCP ALP Dem Others","Aug 11, 18 40 50 6 4","header and complete August row"))]}, printedWindow("Printed Aug 11,18 1979; not a duplicate merely because another row has the same party shares."), {sample:null,und:null});

add("1979-12-01", [
  N("1979-12-01-morgan-127662827.psm3.txt", "Aust. DLP/ L-NCP ALP Dem. Others", null, "party header"),
  N("1979-12-01-morgan-127662827.psm3.txt", "House of Representatives Elections", null, "House scope"),
  N("1979-12-01-morgan-127662827.psm3.txt", "Nov 24, Dec 1 43 48 5 4", null, "complete labelled fieldwork row"),
], {values:[component("Others",4,N("1979-12-01-morgan-127662827.psm3.txt","Aust. DLP/ L-NCP ALP Dem. Others","Nov 24, Dec 1 43 48 5 4","header and complete current row"))],raw:[component("Others",4,N("1979-12-01-morgan-127662827.psm3.txt","Aust. DLP/ L-NCP ALP Dem. Others","Nov 24, Dec 1 43 48 5 4","header and complete current row"))]}, printedWindow("Printed Nov 24-Dec 1 1979; sample and undecided from Dec 8,15 are not borrowed."), {sample:null,und:null});

add("1980-07-20", [
  N("1980-07-20-morgan-narrative-143997842.psm3.txt", "On the weekends of July 12, 13 and July 19, 20 a total of 2548 electors throughout Australia were asked which party would receive their first preference “if a Federal election were being held today?” Eight percent of electors", null, "fieldwork, sample and undecided wording at page end"),
  N("1980-07-20-morgan-143997913.psm3.txt", "surveyed were undecided on how they would vote.", null, "undecided wording continuing in same article"),
  N("1980-07-20-morgan-143997913.psm3.txt", "Aust DLP/ L-NCP ALP Dem. Others % % % % House of Representatives Election", null, "party and House header"),
  N("1980-07-20-morgan-143997913.psm3.txt", "July 12, 19 46 46 5 3", null, "complete labelled fieldwork row"),
], {values:[component("Others",3,N("1980-07-20-morgan-143997913.psm3.txt","Aust DLP/ L-NCP ALP Dem. Others","July 12, 19 46 46 5 3","header and complete current row"))],raw:[component("Others",3,N("1980-07-20-morgan-143997913.psm3.txt","Aust DLP/ L-NCP ALP Dem. Others","July 12, 19 46 46 5 3","header and complete current row"))]}, printedWindow("Printed 12-20 July 1980. The narrative's 2,548 and 8 percent belong to the linked article, not a state or later wave."));

add("1984-10-28", [
  T("1984-10-28-saulwick-1.psm3.txt", "The poll, conducted during the past two week- ends, found Labor still led the Coalition parties by a margin of 20 per cent,", null, "combined fieldwork poll"),
  T("1984-10-28-saulwick-1.psm3.txt", "It found that, had an election been held then, Labor would have won 57 per cent of the vote, the Coalition 37 per cent, the Democrats 5 per cent and other candidates | per cent.", null, "allocated majors; unresolved Other glyph"),
  T("1984-10-28-saulwick-1.psm3.txt", "The poll surveyed 2,000 people throughout Australia and asked how they would vote if an election was held the next day,", null, "sample and question"),
  Q("data/historical-polls/reports/trove-The-Canberra-Times-1984-11-03-122526447.html", "Fifty-five per cent said they would vote Labor, 35 per cent for the Opposition, 4 per cent for the Democrats, I per cent for other candidates and 5 per cent were undecided.", null, "raw ALP literal Fifty-five; ambiguous Other glyph"),
], {values:[],raw:[]}, printedWindow("Combined national poll over 20-21 and 27-28 October 1984; not two separate n=2,000 waves."), {"oth":"Other remains null because the allocated glyph is | and the retained raw text has I, not a proven digit 1."});

add("1987-05-24", [
  T("1987-05-24-morgan-1.psm3.txt", "Labor's approval rating stood at 48 per cen! — 3 per cent ahead of the combined figure tor the Opposition parties", null, "ALP and printed three-point lead"),
  T("1987-05-24-morgan-1.psm3.txt", "poll was taken on the weekend of Mas 23nd 24", null, "literal OCR fieldwork wording"),
  T("1987-05-24-morgan-1.psm3.txt", "The poll, published in The Bullen magazine, said that if an election had been held on May 23 the Hawke Government would have won with about the same majonty as il has now", null, "election scope"),
], {values:[],raw:[]}, printedWindow("Printed weekend 23-24 May 1987. Coalition 45 is 48 minus the printed three-point lead, not a purported printed 45."), {"raw.lnp":"No literal 45 is printed; values.lnp=45 is a derived share from ALP 48 and its three-point lead.","sample":null});

add("1989-01-28", [
  R("1989-01-28", "The poll, held on the weekends of January 21 and 28, surveyed 2147 vot ers.", null, "sample as split OCR words"),
  R("1989-01-28", "Support for the ALP was 46 per cent, a nse of 1 per cent on the previous poll, held on January 7 and 14.", null, "ALP"),
  R("1989-01-28", "Support for the Liberals was 36 per cent, down 1 per cent; for the Nationals 8 &bull; per cent, steady; for the Democrats 7 per cent, steady; and for others 3 per cent, steady.", null, "named Liberal and National components, Democrats and Others"),
], {values:[component("others",3,R("1989-01-28","for the Democrats 7 per cent, steady; and for others 3 per cent, steady.",null,"Democrats separate from Others"))],raw:[]}, printedWindow("Printed 21-28 January 1989. Coalition is named Liberal 36 + National 8 = 44, not a residual. n=2147 is split across retained OCR lines."));

add("1989-10-09", [
  R("1989-10-09", "Federally, the two parties remain neck and neck, with the Saulwick poll showing a slight lead for the Coalition", null, "federal scope"),
  R("1989-10-09", "The poll found that 38 per cent of Australians would vote for the ALP and 41 per cent for the Opposition, with the Democrats at 10 per cent and minor parties and Independents at 11 per cent.", null, "printed national cohorts"),
  R("1989-10-09", "Pell: Saulwick. Number polled: 1000. Date: October 2, 4, 9. Coverage: national. Method: phone.", null, "literal sample and stated interview dates"),
], {values:[component("minor parties and Independents",11,R("1989-10-09","Democrats at 10 per cent and minor parties and Independents at 11 per cent.",null,"printed Other cohort; Democrats stay separate"))],raw:[]}, {status:"printed-measure-days",detail:"Stated federal phone interviews on 2,4,9 October 1989; not an inferred continuous window."});

add("1989-12-03", [
  R("1989-12-03", "The Morgan Gallup Poll shows support for the ALP nationally at 42 per ccnt and for the Coalition at 44.5 per cent, with the Australian Democrats' support at 9.5 per cent and others at 4 per cent.", null, "national party shares"),
  R("1989-12-03", "Poll: Morgan Gallup. Date: Nov 25-26, Dec 2-3. Method: telephone. Sample: 4092. Coverage: National. ALP 42%, L-NP 44.5%, AD 9.5%, others 4%.", null, "exact sample, mode and cohorts"),
], {values:[component("others",4,R("1989-12-03","AD 9.5%, others 4%.",null,"printed other cohort"))],raw:[]}, printedWindow("Printed 25-26 November and 2-3 December 1989, telephone, n=4,092."));

add("1990-01-28", [
  R("1990-01-28", "Support for the ALP rose one point to 45 per cent in late January and support for the Coalition fell a point to 42 per cent. Support for the Australian Democrats rose from 9 to 10 per cent, with that for others dropping from 4 to 3 per cent.", null, "party shares"),
  R("1990-01-28", "The poll was conducted over two weekends — January 20-21 and January 27-28.", null, "rolling fieldwork weekends"),
  T("companion-1990-01-28-sample-131177902.psm3.txt", "Published in The Bulletin maga- zine, the poll was based on face-to-face interviews with 2068 electors over the January 20-21 and 27-28 weekends.", null, "same-wave n=2,068"),
], {values:[component("others",3,R("1990-01-28","with that for others dropping from 4 to 3 per cent.",null,"printed Others 3, not residual"))],raw:[]}, printedWindow("Printed 20-28 January 1990. The companion repeats the same two weekends and 45/42/10 shares."));

add("1990-02-11", [
  R("1990-02-11", "A Morgan Gallup poll, to be pub lished in today's Bulletin magazine, gave the Government 44 per cent and the Coalition 41 per cent, a one point drop for each.", null, "majors; retained OCR splits publish across the zone boundary"),
  R("1990-02-11", "The Australian Democrats were unchanged on 10 per cent, while \"others\" were up two to 5 percent.", null, "minor cohorts"),
  R("1990-02-11", "The poll was taken over the weekends of February 3-4 and 10-11", null, "fieldwork"),
  T("companion-1990-02-11-sample-131181515.psm3.txt", "The poll of 2293 electors conducted on the weekends of Febru- ary 3-4 and 10-11 showed support for both the vern- ment and the Oppo- sition down | per cent.", null, "same-wave n=2,293"),
], {values:[component("others",5,R("1990-02-11","The Australian Democrats were unchanged on 10 per cent, while \"others\" were up two to 5 percent.",null,"printed Others 5"))],raw:[]}, printedWindow("Printed 3-11 February 1990; the separate secondary 18-February vector is not blended."));

add("1991-06-12", [
  T("1991-06-12-morgan-1.psm6.txt", "The poll of 2484 people publi", null, "sample, abridged only as literal receipt OCR"),
  R("1991-06-12", "But support for the ALP was unaffected by the infighting, standing firm on 38 per cent, and support for the Liberal/National coalition was also steady on 45 per cent. Seven per cent of electors supported the Australian Democrats and 10 per cent opted for minor parties.", null, "complete current-wave party sentence"),
  R("1991-06-12", "Mr Hawke's approval rating fell 5 percentage points (to 39 per cent from 44 per cent at the beginning of June) in mid-June after the much publicised leadership brawl", null, "only mid-June, not 12 June; leadership figures are not party votes"),
], {values:[
  component("Australian Democrats",7,R("1991-06-12","Seven per cent of electors supported the Australian Democrats",null,"Democrats separate in raw")),
  component("minor parties",10,R("1991-06-12","and 10 per cent opted for minor parties.",null,"minor-party component")),
],raw:[
  component("minor parties",10,R("1991-06-12","and 10 per cent opted for minor parties.",null,"raw Other is minor parties only; Democrats 7 remain a separate raw field")),
]}, midpoint("The text says mid-June only. 12 June is a legacy secondary midpoint with no primary exact-day proof; identical shares exist at 1991-06-02."), {dateKey:"unsupported; do not rename to a new exact fieldwork day."});

add("1991-08-23", [
  R("1991-08-23", "How you would vote Blue White \"Total Women Men Collar Collar NSW Vic", null, "national table column header; first Total is national"),
  R("1991-08-23", "Labor 34 34 35 42 ~29 32 35", null, "complete labelled Labor row"),
  R("1991-08-23", "Coalition 45 43 48 33 51 47 45", null, "complete labelled Coalition row"),
  R("1991-08-23", "National 556377 2 Democrat ft 1489 12 10 12", null, "unmodified retained National/Democrat OCR; do not smooth it"),
  R("1991-08-23", "Other 9 10 10 16 9 12 8", null, "complete labelled Other row"),
], {values:[
  component("Democrat",12,R("1991-08-23","National 556377 2 Democrat ft 1489 12 10 12",null,"retained Democrat table text")),
  component("Other",9,R("1991-08-23","Other 9 10 10 16 9 12 8",null,"complete labelled Other row")),
],raw:[
  component("Other",9,R("1991-08-23","Other 9 10 10 16 9 12 8",null,"raw Other 9 only; Democrat 12 remains a separate raw field")),
]}, pubOnly("The national table is legible enough to audit, but it prints no fieldwork window or sample; 23 August is publication only."), {dateKey:"unsupported publication date, not fieldwork"});

add("1992-04-07", [
  T("1992-04-07-saulwick-1.psm3.txt", "The Saulwick opinion poll, published by the ler and Sydney Morning Heraid yester- day, showed Labor had halved the Cauh- Hon’s lead in the past month.", null, "publication wording"),
  T("1992-04-07-saulwick-1.psm3.txt", "Support for the Coalition parties now stood at 45 per cent, ahead of the ALP by nine pornts", null, "printed Coalition 45 and nine-point lead"),
], {values:[],raw:[]}, pubOnly("‘Yesterday’ supports 7 April publication, not fieldwork. ALP 36 is only the printed-component subtraction 45−9."), {"values.alp":"Derived from Coalition 45 and the printed nine-point lead; not printed as 36. Date remains unsupported."});

add("1992-11-07", [
  T("1992-11-07-saulwick-1.psm3.txt", "The poll also showed that support for the Labor Party has climbed to 40 per cent, three percentage points behind the Liberal-National Coalition and the clos- est the parties have been all year.", null, "printed ALP and deficit"),
  T("1992-11-07-saulwick-1.psm3.txt", "The poll, published in The Age and The Sydney Morning Herald", null, "publication attribution"),
], {values:[],raw:[]}, pubOnly("Publication is established; no fieldwork date. Coalition 43 is only 40+3, not a claimed printed 43."), {"values.lnp":"Derived from ALP 40 plus its printed three-point deficit; raw.lnp stays null."});

add("1993-01-18", [
  T("1993-01-18-quadrant-1.psm3.txt", "The results contrast with a volatile poll published by Quadrant Research yesterday, showing Opposition sup- port had slipped from 49 per cent a month ago, to 43. At the same time Government support rose from 44 per cent-to 48.", null, "current Quadrant majors, not previous month"),
], {values:[],raw:[]}, pubOnly("‘Yesterday’ establishes publication/release only, not fieldwork or a sample."));

add("1993-05-12", [
  R("1993-05-12", "An AGB McNair poll to be published in the Bulletin today shows support for the Federal Opposition rose two points in mid-May.", null, "mid-May publication and scope"),
  R("1993-05-12", "The Coalition got the support of 41 per cent of respondents with the Leader of the Opposition", null, "Coalition share"),
  R("1993-05-12", "However Labor, with 48 per cent of the vote (up one point), still holds a comfortable sevenpercentage-point lead over the combined Liberal-National parties.", null, "ALP 48 and cross-check lead"),
], {values:[],raw:[]}, midpoint("Only mid-May is printed. 12 May is a legacy secondary midpoint; 26 May publication cannot replace it because a different late-May wave exists."), {dateKey:"unsupported exact day",sample:null});

add("2004-08-08", [
  W("2004-08-08-galaxy-pollbludger.html", "a full national survey of about 1000 respondents taken just last weekend.", null, "weekend and approximate sample"),
  W("2004-08-08-galaxy-pollbludger.html", "The result: a thumping 47 per cent for the Coalition with Labor flat-lining on 36 per cent", null, "national primaries"),
  W("2004-08-08-galaxy-pollbludger.html", "On two-party preferred the Coalition led 54-46.", null, "published Coalition-first 2PP"),
], {values:[],raw:[]}, {status:"weekend-end-only",detail:"‘Just last weekend’ before 11 August supports weekend-end 8 August; no fieldwork start is printed."}, {sample:"‘About 1000’ is explicitly approximate; keep null.","dateStart":null});

add("2004-08-22", [
  W("2004-08-22-galaxy-pollbludger.html", "This time the Coalition are on 43 per cent against Labor’s 39 with a two-party preferred dead heat.", null, "new-wave primaries and 50-50"),
  W("2004-08-22-galaxy-crikey.html", "Last weekend – August 20-22, 996 people were polled by Galaxy.", null, "same-week Galaxy sample and fieldwork"),
  W("2004-08-22-galaxy-crikey.html", "poll has been weighted to reflect the Australian population", null, "population weighting"),
], {values:[],raw:[]}, printedWindow("20-22 August 2004 with exact n=996 in the contemporaneous Galaxy report. No Other residual 18."));

add("2004-09-07", [
  W("2004-09-07-galaxy-pollbludger.html", "putting the Coalition one point higher on 46 per cent and Labor one point lower on 39.", null, "national majors"),
  W("2004-09-07-galaxy-pollbludger.html", "Galaxy has the Coalition ahead 52-48.", null, "published Coalition-first 2PP"),
  W("2004-09-07-galaxy-pollbludger.html", "today’s is no exception", null, "publication context"),
], {values:[],raw:[]}, pubOnly("‘Today’s’ supplies only 7 September publication; no fieldwork or sample. Other 15 was a residual and stays null."));

add("1990-02-17", [
  R("1990-02-17", "A more contemporary poll, by AGB:McNair and published in yesterday's Melbourne Herald", "11 per cent undecided.", "the separate AGB:McNair wave and its shares"),
  R("1990-02-17", "The poll, conducted by phone last Saturday", "\"don't knows\"", "the AGB:McNair wave's phone fieldwork day"),
], {values:[],raw:[]}, byDate.get("1990-02-17").dateEvidence);

// Validate every typed receipt quotation before the audit can be written.
const allowedPrefix = [".matilda/native-cells-research/", "data/historical-polls/reports/"];
let mismatches = [];
const allQuotes = [];
for(const [key,audit] of audits){
  if(!byDate.get(key.slice(key.lastIndexOf("|")+1))) throw new Error(`unknown candidate ${key}`);
  for(const q of audit.verifiedQuotes){
    if(!allowedPrefix.some(p=>q.file.startsWith(p))) mismatches.push({key,reason:"outside receipt namespace",file:q.file});
    if(!evidenceText(q.file).includes(normal(q.text))) mismatches.push({key,reason:"quote mismatch",file:q.file,quote:q.text});
    allQuotes.push({key,...q});
  }
  for(const basis of ["values","raw"]){
    for(const c of audit.otherComponents[basis] || []){
      if(!evidenceText(c.quote.file).includes(normal(c.quote.text))) mismatches.push({key,reason:"Other component quote mismatch",cohort:c.cohort});
      const literals=[String(c.share),`${c.share} ${"%"}`].filter(Boolean);
      if(Number.isInteger(c.share)) literals.push(`${c.share}.0`);
      const smallWords=["zero","one","two","three","four","five","six","seven","eight","nine"];
      if(Number.isInteger(c.share)&&c.share>=0&&c.share<=9) literals.push(smallWords[c.share]);
      const found=literals.some(token=>new RegExp(`(?<![A-Za-z0-9])(?<!\\d\\.)${token.replace(".","\\.")}(?![A-Za-z0-9.])`,"i").test(normal(c.quote.text)));
      if(!found) mismatches.push({key,reason:"component token missing",cohort:c.cohort,share:c.share});
    }
    const cs=audit.otherComponents[basis] || [];
    if(audit[basis].oth==null ? cs.length : audit[basis].oth!==cs.reduce((a,c)=>a+c.share,0)) mismatches.push({key,reason:"Other sum/components mismatch",basis});
  }
  for(const c of audit.otherComponents.unassignedPrintedComponents || []){
    if(!evidenceText(c.quote.file).includes(normal(c.quote.text))) mismatches.push({key,reason:"unassigned cohort quote mismatch"});
  }
}
for(const q of allQuotes){} // validate happens before writing, never afterwards
if(mismatches.length) throw new Error(JSON.stringify(mismatches,null,2));

// Receipt-specific physical cell checks for the disputed aligned October 1973 table.
let alignedCellChecks = 0;
for(const audit of audits.values()) for(const cell of audit.tableCells || []){
  const lines=fs.readFileSync(inputPath(cell.file),"utf8").trim().split("\n").map(s=>s.split("\t"));
  const hits=lines.filter(c=>c.length>=12 && Number(c[6])===cell.left && Number(c[7])===cell.top && Number(c[8])===cell.width && Number(c[9])===cell.height && c[11]===cell.token);
  if(hits.length!==1) throw new Error(`aligned cell mismatch ${cell.cohort} ${cell.token}`);
  if(cell.share!==Number(cell.token.replace(/[^0-9.]/g,""))) throw new Error(`aligned cell value mismatch ${cell.cohort}`);
  alignedCellChecks++;
}

// Baseline mismatches in the previous JSON, restricted to each candidate's own receipts.
let legacyQuoteCount=0, legacyQuoteMismatchCount=0;
for(const u of source.updates){
  const slug=u.firm.toLowerCase().replaceAll(" ","-");
  const candidates=[`data/historical-polls/reports/${u.sourceId}.html`];
  for(const kind of ["nla","trove","web"]){
    const dir=root+"/.build/historical-poll-src/native-input/.matilda/native-cells-research/"+kind;
    for(const name of fs.readdirSync(dir)) if(name.startsWith(`${u.date}-${slug}-`)||name.startsWith(`companion-${u.date}-sample-`)) candidates.push(`.matilda/native-cells-research/${kind}/${name}`);
  }
  if(u.date==="1973-07-15") for(const name of fs.readdirSync(root+"/.build/historical-poll-src/native-input/.matilda/native-cells-research/nla")) if(name.startsWith("1973-07-15-anop-comparison-")) candidates.push(".matilda/native-cells-research/nla/"+name);
  if(u.date==="1973-10-15") for(const name of fs.readdirSync(root+"/.build/historical-poll-src/native-input/.matilda/native-cells-research/trove")) if(name.startsWith("1973-10-15-current-results-")) candidates.push(".matilda/native-cells-research/trove/"+name);
  for(const q of u.quoteFragments){legacyQuoteCount++;if(!candidates.some(f=>fs.existsSync(inputPath(f))&&evidenceText(f).includes(normal(q)))) legacyQuoteMismatchCount++;}
}
let hashes=0;const hashMismatches=[];
for(const r of source.proofReceipts){const sha=crypto.createHash("sha256").update(fs.readFileSync(inputPath(r.file))).digest("hex");if(sha===r.sha256)hashes++;else hashMismatches.push(r.sourceId);}
const evidenceFiles=[...new Set(allQuotes.flatMap(q=>[q.file,...Object.values(audits.get(q.key).otherComponents).flat().filter(c=>c.quote).map(c=>c.quote.file),...(audits.get(q.key).tableCells||[]).map(c=>c.file)]))].sort().map(file=>({file,sha256:crypto.createHash("sha256").update(fs.readFileSync(inputPath(file))).digest("hex")}));
for(const [key,a] of audits){
  a.numericProvenance={otherBases:{}};
  for(const basis of ["values","raw"]){
    const sum=a[basis].oth;
    if(sum!=null){
      const components=a.otherComponents[basis].map(c=>({cohort:c.cohort,share:c.share}));
      if(components.reduce((n,c)=>n+c.share,0)!==sum) throw new Error(`numeric Other provenance ${key} ${basis}`);
      a.numericProvenance.otherBases[basis]={kind:"sum-of-printed-cohort-shares",share:sum,components};
    }
  }
}
const majorDerivations={
  "1987-05-24":{field:"values.lnp",kind:"lead-subtraction",terms:[48,-3],quoteIndex:0},
  "1989-01-28":{field:"values.lnp",kind:"named-party-component-sum",terms:[36,8],quoteIndex:2},
  "1992-04-07":{field:"values.alp",kind:"lead-subtraction",terms:[45,-9],quoteIndex:1},
  "1992-11-07":{field:"values.lnp",kind:"lead-addition",terms:[40,3],quoteIndex:0},
};
for(const [date,d] of Object.entries(majorDerivations)){
  const a=[...audits.values()].find(x=>byDate.get(date)&&x===audits.get(`${byDate.get(date).sourceId}|${date}`));
  const quote=a.verifiedQuotes[d.quoteIndex];
  const share=d.terms.reduce((n,t)=>n+t,0);
  if(a[d.field.split(".")[0]][d.field.split(".")[1]]!==share) throw new Error(`major derivation mismatch ${date}`);
  a.numericProvenance.major={field:d.field,kind:d.kind,terms:d.terms,quote:{file:quote.file,text:quote.text}};
}
const verdictCounts={};
for(const a of audits.values()) verdictCounts[a.verdict]=(verdictCounts[a.verdict]||0)+1;
const holdKeys=[...audits].filter(([k,a])=>a.verdict==="hold").map(([k])=>k);
const inputHoldKeys=source.holds.map(h=>`${h.sourceId}|${h.date}`).sort();
if(JSON.stringify([...holdKeys].sort())!==JSON.stringify(inputHoldKeys)) throw new Error("existing hold list not preserved");
const machineCheck={
  updateCount:audits.size,
  verdictCounts,
  proofReceiptCount:source.proofReceipts.length,
  proofReceiptHashMatches:hashes,
  proofReceiptHashMismatchCount:hashMismatches.length,
  suppliedVerifierReadOnly:{admitted:7,blocked:26,missedQuoteCount:4},
  legacyQuoteCount,
  legacyQuoteMismatchCount,
  verifiedUniqueReceiptQuotedTexts:new Set(allQuotes.map(q=>q.file+"\0"+q.text)).size,
  verifiedQuoteInstanceCount:allQuotes.length,
  otherComponentCounts:{values:audits.values().reduce((n,a)=>n+(a.otherComponents.values||[]).length,0),raw:audits.values().reduce((n,a)=>n+(a.otherComponents.raw||[]).length,0),unassignedPrintedComponents:audits.values().reduce((n,a)=>n+(a.otherComponents.unassignedPrintedComponents||[]).length,0)},
  alignedCellCheckCount:alignedCellChecks,
  auditQuoteMismatchCount:mismatches.length,
  evidenceFileCount:evidenceFiles.length,
  holdCount:holdKeys.length,
  holdKeys,
  residualOtherCount:[...audits.values()].filter(a=>a.values.oth!=null&&!(a.otherComponents.values||[]).length).length,
};
machineCheck.otherComponentCounts.total=Object.values(machineCheck.otherComponentCounts).reduce((a,b)=>a+b,0);
const document={normalisation:"whitespace only (collapse runs; trim); no punctuation, spelling, glyph or paragraph smoothing",interpretation:"Exact receipt-text matches are not automatic wave approvals; date, cohort-basis and derivative distinctions remain explicit.",machineCheck,evidenceFiles,updates:Object.fromEntries(audits)};
if(audits.size!==34 || hashes!==38 || hashMismatches.length || mismatches.length || machineCheck.residualOtherCount) throw new Error("final audit gate failed");
fs.writeFileSync(".build/historical-poll-src/native-cell-quote-audit.json",JSON.stringify(document,null,2)+"\n");
console.log(JSON.stringify(machineCheck,null,2));
