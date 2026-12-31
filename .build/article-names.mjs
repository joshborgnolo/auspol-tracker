/* article-names.mjs – the paper, day and page of each newspaper article a past poll links to on an archive's site
   (Trove, the National Library, Google News, Newspapers.com, NewsBank, ProQuest) or as our own copy, by linkKey:
   "The Age, 8 October 1977, page 1". Read from the records that filed the links, never from an address's look. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseCsv } from "./build-trove-leadership.mjs";
import { PUBLIC_DIR, SITE, articleAddresses, articleFiles, publicArticles } from "./poll-articles.mjs";
import { linkKey } from "./shared/ledger-links.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));
const day = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/* a paper as its records spell it ("Age, The (Melbourne, Australia)", "TheAge", "The Sun, Sydney") and as the site does */
const PAPERS = {
  "age": "The Age", "border-mail": "The Border Mail", "border mail": "The Border Mail", "ageweb": "The Age", "sydney morning herald": "SMH", "smh": "SMH", "smhweb": "SMH", "sun-herald": "The Sun-Herald", "sundaytelegraph": "The Sunday Telegraph",
  "australian": "The Australian", "australianweb": "The Australian", "weekend australian": "The Weekend Australian", "weekendaustralian": "The Weekend Australian",
  "australian financial review": "AFR", "afr": "AFR", "afrweb": "AFR", "australian associated press": "AAP", "aap": "AAP", "aap finance news wire": "AAP",
  "canberra times": "The Canberra Times", "canberratimes": "The Canberra Times", "bulletin": "The Bulletin", "guardian": "The Guardian",
  "conversation": "The Conversation", "courier-mail": "The Courier-Mail", "couriermail": "The Courier-Mail", "advertiser": "The Advertiser",
  "mercury": "The Mercury", "herald": "The Herald", "sun": "The Sun", "sun news-pictorial": "The Sun News-Pictorial", "sunnewspictorial": "The Sun News-Pictorial",
  "west australian": "The West Australian", "westaustralian": "The West Australian", "daily news": "The Daily News", "dailynews": "The Daily News",
  "agepoll": "The Age", "sunday territorian": "Sunday Territorian", "sundayterritorian": "Sunday Territorian", "deutsche press-agentur": "DPA", "dpa": "DPA", "goulburn evening post": "Goulburn Evening Post", "goulburneveningpost": "Goulburn Evening Post", "papua new guinea post-courier": "Papua New Guinea Post-Courier",
  "tribune": "Tribune", "asiapulse": "Asia Pulse", "illawarramercury": "Illawarra Mercury", "hanho times": "Hanho Times", "tharunka": "Tharunka", "snowy river mail": "Snowy River Mail",
  "queanbeyan age": "The Queanbeyan Age",
  "dubbo liberal and macquarie advocate": "The Dubbo Liberal", "roy morgan research centre": "Roy Morgan’s release",
};
export function paperName(raw) {
  const plain = String(raw || "").replace(/\s*\(.*$/, "").replace(/, (sydney|melbourne|perth|adelaide|hobart|brisbane)$/i, "").trim()
    .replace(/^(.*), The$/, "$1").replace(/^The ?(?=[A-Z])/, "");
  return PAPERS[plain.toLowerCase()] || null;
}
const name = ({ paper, date, page }) => `${paper}, ${day(date)}${page ? `, page ${page}` : ""}`;
const pageOf = (p) => (/^\d+$/.test(String(p ?? "")) ? String(p) : null);

let index;
export function articleNames() {
  if (index) return index;
  index = new Map();
  const put = (key, paper, date, page) => {
    const known = paperName(paper);
    if (!known || !/^\d{4}-\d\d-\d\d$/.test(date || "")) return;
    const had = index.get(key), row = { paper: known, date, page: pageOf(page) };
    if (!had) index.set(key, row);
    else if (!had.page && row.page && had.date === row.date && had.paper === row.paper) had.page = row.page;
  };
  // our own files first: Newspoll_Australian_2010-10-26_page-1.pdf, and the address each stands for
  const addresses = articleAddresses(), copies = [];
  for (const file of articleFiles().keys()) {
    const m = /^[^_]+_([A-Za-z-]+)_(\d{4}-\d\d-\d\d)(?:_(?:.*-)?page-(\d+))?/.exec(file);
    const early = !m && (/^(CanberraTimes)_(\d{4}-\d\d-\d\d)_page-(\d+)/.exec(file) || null), trove = /^trove-(\d+)-native\.pdf$/.exec(file);
    if (early) put("ours:" + file, early[1], early[2], early[3]);
    const dated = /^trove-The-Canberra-Times-(\d{4}-\d\d-\d\d)-\d+(?:-hi)?\.pdf$/.exec(file);
    if (dated) put("ours:" + file, "The Canberra Times", dated[1]);
    if (trove) copies.push([file, "trove:" + trove[1]]);
    if (!m) continue;
    put("ours:" + file, m[1], m[2], m[3]);
    if (addresses[file]) put(linkKey(addresses[file]), m[1], m[2], m[3]);
  }
  for (const [id, date, masthead, , page] of parseCsv(fs.readFileSync(path.join(ROOT, "data", "trove-poll-articles.csv"), "utf8")).slice(1))
    put("trove:" + id, masthead, date, page);
  for (const [id, issue] of Object.entries(read("data/bulletin-gallup-issue-catalogue.json"))) put("nla:" + id, "The Bulletin", issue.published);
  const sun = read("data/sun-herald-gallup.json").reports;
  for (const [date, r] of Object.entries(sun)) for (const x of [r, ...(r.also || [])]) put(linkKey(x.url), "The Sun-Herald", /\d{4}-\d\d-\d\d/.exec(date)[0], x.page);
  // the source ledgers: any record there that gives an article's address, paper and day
  const walk = (o) => {
    if (!o || typeof o !== "object") return;
    if (Array.isArray(o)) { o.forEach(walk); return; }
    const paper = o.publisher || o.paper || o.masthead, date = (o.published || o.date || "").slice(0, 10);
    if (typeof paper === "string") for (const v of [o.externalUrl, o.articleUrl, o.sourceUrl, o.newsBankUrl, o.proquestUrl, o.documentUrl, o.url])
      if (typeof v === "string" && /trove\.nla|nla\.gov\.au\/nla|news\.google|newspapers\.com|newsbank|proquest/.test(v)) put(linkKey(v), paper, date, o.page);
    Object.values(o).forEach(walk);
  };
  const research = ".build/historical-poll-src/research";
  for (const file of [".build/later-gallup-voting-sources.json", ".build/gallup-1956-1968-sources.json", ".build/historical-poll-src/captured-sources.json",
    ...fs.readdirSync(path.join(ROOT, research)).filter((f) => f.endsWith(".json")).map((f) => `${research}/${f}`),
    "data/final-poll-links.json", "data/newspoll-newsbank-receipts.json", "data/newspapers-group-tables.json", "data/poll-source-links.json"]) walk(read(file));
  for (const [file, of] of copies) if (index.has(of)) index.set("ours:" + file, index.get(of));
  // read by eye: polls.json's note on the poll of 30 November 1975, and the AGB McNair rows of 1992–93
  put("newspapers.com/image/123964839", "SMH", "1975-12-06", 5);
  put("trove:126928866", "The Canberra Times", "1992-06-15"); // that poll's own publication day; the page isn't on record
  put("trove:282085883", "Queanbeyan Age", "1973-08-22", 3);
  put(linkKey("https://nla.gov.au/nla.obj-1604878659"), "The Bulletin", "1983-03-15");
  for (const [id, date] of [["1607493706", "1984-02-14"], ["1607651494", "1984-03-13"], ["1609561921", "1984-06-19"], ["1639399418", "1984-07-03"], ["1706886480", "1984-08-28"], ["1707151690", "1984-09-25"], ["1707274696", "1984-10-09"], ["1707605098", "1984-10-16"], ["1707857899", "1984-10-30"], ["1712981228", "1984-11-13"]]) put("nla:nla.obj-" + id, "The Bulletin", date);
  // The Sun-Herald's Gallup Poll reports of 1974–75
  for (const [at, date, page] of [["https://news.google.com/newspapers?id=HPljAAAAIBAJ&sjid=BeUDAAAAIBAJ&pg=544,3924040", "1974-04-14", 2], ["https://news.google.com/newspapers?id=sbEpAAAAIBAJ&sjid=KeUDAAAAIBAJ&pg=640,9627520", "1974-07-28", 25],
    ["https://news.google.com/newspapers?id=mfxjAAAAIBAJ&sjid=ZOYDAAAAIBAJ&pg=480,6364696", "1975-02-23", 2], ["https://news.google.com/newspapers?id=O_xjAAAAIBAJ&sjid=m-YDAAAAIBAJ&pg=736,4200570", "1975-03-16", 2],
    ["https://news.google.com/newspapers?id=wQRkAAAAIBAJ&sjid=XuYDAAAAIBAJ&pg=512,4906160", "1975-09-21", 2]])
    put(linkKey(at), "The Sun-Herald", date, page);
  for (const [ref, paper, date] of [["11BCB6B68689DFB8", "SMH", "1992-03-24"], ["11BC46C283EB3450", "The Age", "1993-03-09"], ["11BC46B9637AB7C8", "The Age", "1993-03-13"]])
    put("newsbank:news/" + ref, paper, date);
  put("trove:282060403", "Hanho Times", "1991-08-23"); put("trove:236920782", "Tribune", "1975-11-24", 1); put("trove:230420378", "Tharunka", "1979-05-21", 3); put("trove:283156854", "Snowy River Mail", "1946-08-21", 1);
  // any other file of ours takes the name of the article it is a copy of
  for (const [file, at] of Object.entries(addresses)) if (at && !index.has("ours:" + file) && index.has(linkKey(at))) index.set("ours:" + file, index.get(linkKey(at)));
  return index;
}
/* the names a set of addresses needs, by linkKey: what the polls page is sent beside a term's polls */
export function namesFor(hrefs) {
  const all = articleNames(), out = {};
  for (const h of hrefs) { const key = linkKey(h), a = all.get(key); if (a) out[key] = name(a); }
  return out;
}
/* data/saved-articles.csv, on the downloads page: every article we publish, with our copy and the address it stands for */
export function savedArticlesCsv() {
  const all = articleNames(), cell = (v) => (/[",\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v);
  const rows = [...publicArticles()].filter((file) => /\.pdf$/i.test(file)).map((file) => {
    const a = all.get("ours:" + file) || {};
    return [a.date || /\d{4}-\d\d-\d\d/.exec(file)?.[0] || "", a.paper || "", a.page || "", `${SITE}${PUBLIC_DIR}/${file}`, articleAddresses()[file] || ""];
  }).sort((a, b) => ((a[0] || "9") + a[3] < (b[0] || "9") + b[3] ? -1 : 1));
  return [["date", "publication", "page", "saved_copy", "original"], ...rows].map((r) => r.map((v) => cell(String(v))).join(",")).join("\n") + "\n";
}
