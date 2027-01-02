/* ledger-links.mjs – what each link in an opened poll is called, and the order they come in. One copy: the polls
   page draws with it (dawn/build.mjs puts it in the page) and the data step names this term's links with it.

   The rule (25 December 2026): a label says whose page it opens, then in brackets where that page is kept when it
   isn't on its publisher's own site.
     Roy Morgan’s release · AFR report · Poll Bludger post
     The Age, 8 October 1977, page 1 (our copy)
     The Bulletin, 1 December 1973 (National Library of Australia)
     The Australian, 26 October 2010, page 1 (NewsBank, library sign-in)
     Roy Morgan’s release (archived copy)
   A page that backs only part of the poll says which part first: "Direction figures: …", "Methodology: …".
   A kept newspaper page has its date, because the reader may have to find it there; a page on the paper's own site
   doesn't need one.

   And what each link adds (2 January 2027): the report that first published the poll is called the original, and comes
   first; every other link says what it is beside that.
     Original: The Age, 8 October 1977, page 1 (our copy)
     Also published: SMH, 8 October 1977, page 2 (our copy)
     Pollster’s own figures: Roy Morgan’s release
     Also reported: … · Later report: … · Summary: Poll Bludger post · Table of past polls: … · Compiled later: …
   The papers a pollster published in, by date, are the column "papers" of data/pollster-sources.csv. One article
   kept in two places is one entry: its other copies follow it ("copy" below).
   No imports: this file is copied into the page as it stands. */

/* a pollster's own sites, and the name its releases are signed with */
const LINK_OWNERS = [
  [/(^|\.)roymorgan(-cms-dev\.s3\.[\w.-]+)?\.com(\.au)?$|^roymorgan-cms-dev\./, "Roy Morgan"],
  [/(^|\.)essential(vision|report|media)\.com\.au$/, "Essential"], [/(^|\.)reachtel\.com\.au$/, "ReachTEL"],
  [/(^|\.)galaxyresearch\.com\.au$/, "Galaxy"], [/(^|\.)newspoll\.com\.au$/, "Newspoll"], [/(^|\.)pyxispolling\.com$/, "Pyxis"],
  [/(^|\.)(ac)?nielsen\.com(\.au)?$/, "Nielsen"], [/(^|\.)ipsos\.com$/, "Ipsos"], [/(^|\.)amr-australia\.com$/, "AMR"],
  [/(^|\.)yougov\.com$|^d3nnbamw3dez3b\.cloudfront\.net$|^d25d2506sfb94s\.cloudfront\.net$/, "YouGov"],
  [/(^|\.)demosau\.com$/, "DemosAU"], [/(^|\.)freshwaterstrategy\.com$/, "Freshwater"], [/(^|\.)foxhedgehog\.com\.au$/, "Fox & Hedgehog"],
  [/(^|\.)accent-research\.com$|\.usrfiles\.com$/, "Accent"], [/(^|\.)redbridgegroup\.com\.au$/, "RedBridge"],
  [/(^|\.)spectrestrategy\.com$/, "Spectre"], [/(^|\.)resolvestrategic\.com$/, "Resolve"], [/(^|\.)secnewgate\.com\.au$/, "SEC Newgate"],
  [/(^|\.)morningconsult\.com$/, "Morning Consult"],
  [/(^|\.)jwsresearch\.com$/, "JWS"], [/(^|\.)emrs\.com\.au$/, "EMRS"], [/(^|\.)wolfandsmith\.com$/, "Wolf & Smith"],
  [/(^|\.)nab\.com\.au$/, "NAB"], [/(^|\.)westpaciq\.com\.au$/, "Westpac–MI"], [/(^|\.)(polis|csrm)\.cass\.anu\.edu\.au$/, "ANU"],
];
/* everyone else's: a name that starts with The takes a possessive, or "The Australian report" reads as a report on Australians */
const LINK_SITES = [
  ["pollbludger.net", "Poll Bludger post"], ["theaustralian.com.au", "The Australian’s report"], ["afr.com", "AFR report"],
  ["smh.com.au", "SMH report"], ["theage.com.au", "The Age’s report"], ["watoday.com.au", "WAtoday report"],
  ["canberratimes.com.au", "The Canberra Times’ report"], ["theguardian.com", "The Guardian’s report"], ["news.com.au", "news.com.au report"],
  ["news24.com.au", "News24 report"], ["skynews.com.au", "Sky News report"], ["abc.net.au", "ABC report"],
  ["dailytelegraph.com.au", "The Daily Telegraph’s report"], ["heraldsun.com.au", "Herald Sun report"], ["heraldsun.com", "Herald Sun report"],
  ["couriermail.com.au", "The Courier-Mail’s report"], ["theadvertiser.com.au", "The Advertiser’s report"], ["adelaidenow.com.au", "The Advertiser’s report"],
  ["thechronicle.com.au", "The Chronicle’s report"], ["thewest.com.au", "The West Australian’s report"], ["thenewdaily.com.au", "The New Daily’s report"],
  ["thenightly.com.au", "The Nightly’s report"], ["theconversation.com", "The Conversation’s report"], ["capitalbrief.com", "Capital Brief report"],
  ["crikey.com.au", "Crikey report"], ["x.com", "Post on X"], ["twitter.com", "Post on X"], ["inkl.com", "inkl article"],
  ["abix.com.au", "ABIX summary"], ["australiavotes2007.blogspot.com", "Australia Votes 2007 post"], ["insidestory.org.au", "Inside Story"], ["adb.anu.edu.au", "Australian Dictionary of Biography"],
  ["mediaweek.com.au", "Mediaweek"], ["adnews.com.au", "AdNews"], ["press-files.anu.edu.au", "ANU Press chapter"],
  ["australiainstitute.org.au", "Australia Institute report"], ["climatecouncil.org.au", "Climate Council report"],
  ["blueprintinstitute.s3.ap-southeast-2.amazonaws.com", "Blueprint Institute report"],
  ["australianpolitics.com", "AustralianPolitics.com page"], ["scanloninstitute.org.au", "Scanlon Institute report"],
  ["poll.lowyinstitute.org", "Lowy Institute report"], ["australianelectionstudy.org", "Australian Election Study report"],
  ["e.infogram.com", "Infogram"], ["infogram.com", "Infogram"], ["datawrapper.dwcdn.net", "Datawrapper"],
  ["rba.gov.au", "Reserve Bank of Australia"], ["wikipedia.org", "Wikipedia’s list of polls"], ["tradays.com", "Tradays calendar"],
  ["austlit.edu.au", "AustLit"], ["ghostwhovotes.files.wordpress.com", "GhostWhoVotes’ copy of the tables"],
];
/* where a kept page is kept, and whether it needs an account to read */
const LINK_STORES = [
  [/^trove\.nla\.gov\.au$/, "Trove"], [/^nla\.gov\.au$/, "National Library of Australia"], [/^news\.google\.com$/, "Google News"],
  [/(^|\.)newspapers\.com$/, "Newspapers.com, subscription"], [/^infoweb-newsbank-com\./, "NewsBank, library sign-in"],
  [/(^|\.)proquest\.com$/, "ProQuest, library sign-in"], [/^books\.google\.com$/, "Google Books"], [/^drive\.google\.com$/, "Google Drive"],
  [/(^|\.)academia\.edu$/, "Academia.edu"], [/^silo\.tips$/, "silo.tips"], [/(^|\.)markpack\.org\.uk$/, "markpack.org.uk"],
];
/* pages whose own title is the only good name for them */
const LINK_PAGES = [
  [/\/MCPI_MethodologyPrimer_Global\.pdf$/i, "Morning Consult’s global methodology primer"],
  [/^https:\/\/e\.infogram\.com\/federal_newspoll_archive/, "Federal Newspoll Archive, primary vote (Infogram)"],
  [/infogram\.com\/federal-newspoll-archive-/, "Federal Newspoll Archive, 1985–1994 (Infogram)"],
  [/^https:\/\/auspoltracker\.com\/data\/historical-polls\/tables\/Newspoll_Federal_Archive/, "Federal Newspoll Archive (our copy)"],
  [/^https:\/\/auspoltracker\.com\/archives\/aeforecasts\//, "Daniel Hirst’s poll database (our copy)"],
  [/^https:\/\/auspoltracker\.com\/data\/historical-polls\/receipts\//, "Quotes from the report (our copy)"],
  [/^https:\/\/auspoltracker\.com\/poll-articles\/[^/]*-graph\.png$/, "The report’s graph (our copy)"],
  [/books\.google\.com\/books\?id=HRl9GyjSOB8C/, "Murray Goot’s chapter in 2001: The Centenary Election, page 67 (Google Books)"],
  [/aei\.org\/.*\/The-Australian-National-Elections-1977\.pdf/, "The Australian National Elections of 1977 (American Enterprise Institute)"],
  [/aei\.org\/.*\/Australia-at-the-Polls-1975_text\.pdf/, "Australia at the Polls: The National Elections of 1975 (American Enterprise Institute)"],
  [/Report-of-the-Inquiry-into-the-Performance-of-the-Opinion-Polls-at-the-2019/, "2019 polling inquiry’s report (markpack.org.uk)"],
  [/^https:\/\/silo\.tips\/download\/theessentialreport/, "Essential’s release (silo.tips)", true],
  [/poll-articles\/Morgan_Finding_2396_1993-03-10\.pdf$/, "Roy Morgan’s release, 10 March 1993 (our copy)", true],
  [/poll-articles\/APOP-Gallup-roymorgan-vote\d\d_\d\d\.pdf$/, "Roy Morgan’s table of past results (our copy)"],
  [/academia\.edu\/figures\/45506816/, "Table of 1998 polls’ errors (Academia.edu)"],
  [/pollbludger\.net\/fed2025\/bludgertrack\/xml/, "Poll Bludger’s poll data"],
  [/adb\.anu\.edu\.au\/biography\/morgan-roy/, "Australian Dictionary of Biography"],
  [/nielsen\.com\/.*fairfax-and-nielsen-political-poll-to-cease/, "Nielsen’s announcement"],
  [/essentialreport\.com\.au\/reports\/federal-political-insights\/?$/, "Essential’s running data series"],
  [/smh\.com\.au\/national\/resolve-political-monitor-/, "SMH Resolve Political Monitor"],
  [/roymorgan\.com\/(morgan-poll|morganpoll)\/|roymorgan\.com(\.au)?(:80)?\/polls\/trend\//, "Roy Morgan’s table of past results"],
  [/(resources\.news\.com\.au|theaustralianatnewscorpau\.files\.wordpress\.com|origin\.theaustralian\.com\.au)\//, "The Australian’s Newspoll tables"],
];
const LINK_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const linkUrl = (href) => { try { return new URL(String(href).trim()); } catch { return null; } };
/* the page an Internet Archive capture is of, or null for a live address */
const capturedPage = (href) => {
  const m = /^https?:\/\/web\.archive\.org\/web\/\d+[a-z_]*\/(.+)$/.exec(String(href).trim());
  return m ? (/^https?:/.test(m[1]) ? m[1] : "http://" + m[1]) : null;
};
/* our copies of newspaper pages are served from a site of their own, on the site's own domain. The repo writes their
   address as auspoltracker.com/poll-articles/<file name>, and the deploy swaps in this one (stage-site.mjs) */
export const SCANS = "https://articles.auspoltracker.com/";
const ourCopy = (href) => href.startsWith(SCANS) ? "https://auspoltracker.com/poll-articles/" + href.slice(SCANS.length) : href;
/* one page, one key: the same article under http and https, with and without www, or as two NewsBank searches;
   a Roy Morgan finding and its print version */
export function linkKey(href) {
  const h = ourCopy(capturedPage(href) || String(href).trim());
  let m;
  if (/newsbank/.test(h) && (m = /[?&]docref=([^&]+)/.exec(h))) return "newsbank:" + decodeURIComponent(m[1]);
  if ((m = /trove\.nla\.gov\.au\/(?:newspaper|ndp\/del)\/article\/(\d+)/.exec(h))) return "trove:" + m[1];
  if ((m = /[/.]nla\.gov\.au\/(nla\.obj-\d+)(?:\/view\?sectionId=(nla\.obj-\d+))?/.exec(h))) return "nla:" + (m[2] || m[1]);
  if ((m = /auspoltracker\.com\/poll-articles\/([^/?#]+)$/.exec(h))) return "ours:" + m[1];
  if ((m = /roymorgan\.com(?:\.au)?(?::80)?\/(?:news\/)?polls\/\d{4}\/(\d+)/.exec(h))) return "morgan:" + m[1];
  return h.replace(/^https?:\/\/(www\.)?/, "").replace(/:80\//, "/").replace(/#.*$/, "").replace(/\/$/, "");
}
/* an edition of a report that comes out again and again, told apart by the month in its file name */
function editionName(path) {
  const name = decodeURIComponent(path).split("/").pop().replace(/[_-]+/g, " "),
    series = /What Worries the World|WWTW/i.test(name) ? "What Worries the World" : /Issues Monitor|^IM Nat|^top issues/i.test(name) && !/methodology/i.test(name) ? "Ipsos Issues Monitor" : null;
  if (!series) return null;
  const month = "(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*", full = (m) => LINK_MONTHS.find((x) => x.slice(0, 3).toLowerCase() === m.toLowerCase());
  let m = new RegExp(month + " to " + month + " (20\\d\\d)", "i").exec(name);
  const place = /National Vic/i.test(name) ? ", national and Victoria" : /\bVictoria\b/i.test(name) ? ", Victoria" : "";
  if (m) return `${series}, ${full(m[1])} to ${full(m[2])} ${m[3]}${place}`;
  if ((m = /(20\d\d) (0\d|1[0-2])$/.exec(name.replace(/\.pdf$/i, "")))) return `${series}, ${LINK_MONTHS[m[2] - 1]} ${m[1]}`;
  if ((m = /REPORTS (20\d\d)/i.exec(name))) return `${series}, ${m[1]} reports`;
  if ((m = new RegExp(month + " ?(20\\d\\d|\\d\\d)(?!\\d)", "i").exec(name))) return `${series}, ${full(m[1])} ${m[2].length === 2 ? "20" + m[2] : m[2]}${place}`;
  return series;
}
/* { t: whose page and where it is kept, own: a pollster’s own document, statement: an APC methodology statement,
   keeper: whose site a borrowed document is on }.
   articles: newspaper pages by linkKey, "The Age, 8 October 1977, page 1" (poll-term-files.mjs) */
export function linkName(href, articles = {}) {
  const captured = capturedPage(href), page = ourCopy((captured || String(href).trim()).replace(/:80\//, "/")), url = linkUrl(page);
  if (!url) return { t: "Source" };
  const host = url.hostname.replace(/^www\./, ""), kept = captured ? " (archived copy)" : "",
    article = articles[linkKey(href)], ours = host === "auspoltracker.com",
    titled = LINK_PAGES.find(([re]) => re.test(page)), store = LINK_STORES.find(([re]) => re.test(host))?.[1],
    owner = LINK_OWNERS.find(([re]) => re.test(host))?.[1];
  if (titled) return { t: titled[1] + (/\)$/.test(titled[1]) ? "" : kept), titled: !titled[2], own: !!titled[2] };
  if (article) return { t: `${article} (${ours ? "our copy" : store || "archived copy"})` };
  if (ours) {
    const year = /\/acnielsen\/ACNielsen\w*?(\d{4})\.pdf$/.exec(url.pathname);
    return year ? { t: `Nielsen’s ${year[1]} poll tables (our copy)`, own: true } : { t: "Our copy of the report" };
  }
  if (owner) {
    const paper = /\/(\d{4})(\d\d)\d\d-\d+\.pdf$/.exec(url.pathname);
    if (owner === "Roy Morgan" && paper) return { t: `Roy Morgan’s paper, ${LINK_MONTHS[paper[2] - 1]} ${paper[1]}` };
    if (/apc|methodol|disclosure/i.test(url.pathname) && !/issues.monitor_national/i.test(url.pathname)) return { t: "APC methodology" + kept, own: true, statement: owner };
    const edition = owner === "Ipsos" && editionName(url.pathname);
    return { t: (edition || owner + "’s release") + kept, own: true, edition: !!edition };
  }
  /* a pollster's own document that someone else put up */
  const file = decodeURI(url.pathname).split("/").pop(), by = /\.pdf$/i.test(file) && /^(copy of )?(\d+-)?(essential|spectre|redbridge|reachtel)/i.exec(file)?.[3],
    site = LINK_SITES.filter(([h]) => host === h || host.endsWith("." + h)).sort((a, b) => b[0].length - a[0].length)[0]?.[1],
    keeper = store || ({ "pollbludger.net": "Poll Bludger", "crikey.com.au": "Crikey", "blogs.crikey.com.au": "Crikey", "ghostwhovotes.net": "GhostWhoVotes", "cdn.australiainstitute.org.au": "Australia Institute" })[host];
  if (by && keeper) return { t: `${{ essential: "Essential", spectre: "Spectre", redbridge: "RedBridge", reachtel: "ReachTEL" }[by.toLowerCase()]}’s release (${keeper}${captured ? ", archived copy" : ""})`, own: true, keeper };
  if (store) return { t: `Report (${store})`, store, keeper };
  return { t: (site || `Report on ${host}`) + kept, keeper };
}

/* the paper, day and page a link's name gives, or the address of a page on the paper's own site */
const SITE_PAPERS = { "AFR report": "AFR", "SMH report": "SMH", "Australia Institute report": "Australia Institute" };
function linkPaper(href, articles) {
  const name = articles[linkKey(href)], m = name && /^(.+), (\d+) (\w+) (\d{4})(?:, page (\d+))?$/.exec(name);
  if (m) return { paper: m[1], date: `${m[4]}-${String(LINK_MONTHS.indexOf(m[3]) + 1).padStart(2, "0")}-${m[2].padStart(2, "0")}`, page: m[5] || null };
  const page = capturedPage(href) || String(href).trim(), url = linkUrl(page);
  if (!url || linkUrl(page).hostname === "auspoltracker.com") return null;
  const host = url.hostname.replace(/^www\./, ""),
    site = LINK_SITES.filter(([h]) => host === h || host.endsWith("." + h)).sort((a, b) => b[0].length - a[0].length)[0]?.[1];
  if (!site) return null;
  const d = /\/(20\d\d)[/-](\d\d)[/-](\d\d)(?:[/-]|$)/.exec(url.pathname) || /-(20\d\d)(\d\d)(\d\d)-[a-z0-9]+(?:\.html)?$/.exec(url.pathname);
  return { paper: site.replace(/’s report$|’ report$| report$/, ""), date: d && +d[2] <= 12 ? `${d[1]}-${d[2]}-${d[3]}` : null, page: null };
}
/* what a page is, where its name already settles it: [what it is called, whether it can stand in for the original] */
const LINK_KINDS = [
  [/^(Federal Newspoll Archive|Table of 1998 polls)/, "Table of past polls"], [/^Roy Morgan’s table of past results/, ""],
  [/^(Daniel Hirst’s poll database|Poll Bludger’s poll data|Wikipedia’s list of polls)/, "Compiled later"],
  [/^(Murray Goot’s chapter|The Australian National Elections of 1977|Australia at the Polls|2019 polling inquiry)/, "Later account"],
  [/^Poll Bludger post/, "Summary"], [/^(Quotes from the report|The report’s graph)/, ""],
  [/^Roy Morgan’s paper/, "Later paper"], [/^ABIX summary/, "Summary"],
  [/^SMH Resolve Political Monitor/, "All its polls"], [/^The Australian’s Newspoll (tables|page)/, "Published tables"],
];
/* how long after its fieldwork a poll still counts as newly published: The Bulletin printed two polls at a time, the
   earlier of them six weeks old */
export const FRESH_DAYS = 45;
/* a pollster's page that gives no day of its own but prints polls months apart is a table of its later ones, not the first
   report of the earlier: the last day of fieldwork it prints, or the day it came out. ledger-faults.mjs finds one that
   belongs here (2 January 2027) */
const LINK_NOT_BEFORE = [
  [/roymorgan\.com(\.au)?(:80)?\/news\/polls\/2007\/4259\//, "2007-11-18"], [/roymorgan\.com(\.au)?(:80)?\/news\/polls\/2008\/4343\//, "2008-12-07"],
  [/newspoll\.com\.au(:80)?\/image_uploads\/0703%20state/, "2007-07-22"], [/newspoll\.com\.au(:80)?\/image_uploads\/1201%20State/, "2008-12-07"],
  [/roymorgan\.com\/findings\/economic-issues-still-biggest-problems-facing-australia-38-/, "2015-01-29"],
  [/roymorgan\.com\/findings\/economic-issues-led-by-unemployment-and-the-economy-easily-the-most-important-problems-facing-turnbull-/, "2017-03-31"],
  [/roymorgan\.com\/findings\/9797-/, "2025-01-23"],
];
export function notBefore(href) {
  const m = /^https?:\/\/resources\.news\.com\.au(?::80)?\/files\/(20\d\d)\/(\d\d)\/(\d\d)\//.exec(capturedPage(href) || href);
  return m ? m.slice(1).join("-") : LINK_NOT_BEFORE.find(([re]) => re.test(href))?.[1] || null;
}
const daysAfter = (date, end) => (date && end ? (Date.parse(date) - Date.parse(end)) / 864e5 : null);

/* the order in an opened poll: what its figures were read from, then more of the same poll, then how it was done and for whom */
const LINK_ORDER = ["release", "cite", "archive", "interactive", "tables", "leaders", "direction", "demographic", "sample", "series", "overview", "method", "client"];
const LINK_PART = { leaders: "Leader ratings", direction: "Direction figures", demographic: "Demographic figures", sample: "Fieldwork and sample", series: "Monthly series", client: "Who commissioned it" };
/* every link an opened poll shows: one a page, named, in order. A link that comes with its own words (t) keeps them.
   end: the poll's last day of fieldwork (a pooled release comes out months after it); papers: who published this pollster then, "self" for the pollster itself.
   A link's says is what part of the poll its page prints ("Senate vote only"). */
export function ledgerLinks(links, { articles = {}, methodUrl = null, house = null, end = null, papers = null, pooled = false } = {}) {
  const pages = new Map(), rank = (k) => { const i = LINK_ORDER.indexOf(k); return i < 0 ? 2 : i; };
  for (const l of links || []) {
    if (!l?.href) continue;
    const key = l.pending ? "pending:" + l.k : linkKey(l.href), had = pages.get(key);
    if (!had) { pages.set(key, { ...l, method: l.k === "method" }); continue; }
    had.method ||= l.k === "method";
    if (rank(l.k) < rank(had.k)) Object.assign(had, { ...l, t: l.t || had.t, method: had.method });
    else had.t ||= l.t;
  }
  if (methodUrl && pages.has(linkKey(methodUrl))) pages.get(linkKey(methodUrl)).method = true;
  let out = [...pages.values()].map((l) => {
    if (l.t) {
      const at = capturedPage(l.href) ? "archived copy" : /^https:\/\/datawrapper\.dwcdn\.net\//.test(l.href) ? "Datawrapper" : /^https:\/\/drive\.google\.com\//.test(l.href) ? "Google Drive" : null;
      return { ...l, own: l.k === "release" && linkName(l.href, articles).own, ...(at && !l.t.includes(at) ? { t: `${l.t} (${at})` } : {}) };
    }
    const n = linkName(l.href, articles);
    /* Roy Morgan's comparison of every firm's final poll is another firm's page for all but its own */
    l = { ...l, own: n.own && !(house && /^Roy Morgan’s/.test(n.t) && !/Morgan|Gallup/.test(house)) };
    n.own = l.own;
    /* a file kept for the pollster on a drive has no name of its own */
    if (house === "ANZ–Roy Morgan") n.t = n.t.replace(/^Roy Morgan’s release/, house + "’s release");
    if (n.store === "Google Drive" && house) Object.assign(n, { t: `${house.replace(/(\/Accent| Group| Strategy| Strategic)$/, "")}’s release (Google Drive)`, own: true });
    if (l.k === "client") return { ...l, part: l.k, t: n.statement ? n.t.replace("APC methodology", n.statement + "’s APC statement") : n.t };
    if (n.statement) return { ...l, k: "method", t: n.t };
    /* a pollster's own page that gives this poll's method, fieldwork or sample is this poll's release */
    if (n.own && (l.method || l.k === "sample")) return { ...l, k: "release", t: l.method ? n.t.replace(/’s release/, "’s release, with methodology") : n.t };
    if (l.k === "method") return { ...l, part: "method", t: n.t };
    if (l.k === "release" || l.k === "archive") return { ...l, k: n.titled ? "tables" : n.own ? "release" : "cite", t: n.t };
    return { ...l, part: LINK_PART[l.k] ? l.k : null, t: n.t };
  });
  /* a part is named beside the rest of its poll; on a row that is only that part, it is the poll's own source */
  const whole = out.some((l) => !l.part && l.k !== "method" && l.k !== "series");
  out = out.map(({ part, method, ...l }) => {
    const says = part === "method" ? "Methodology" : LINK_PART[part];
    return says && (whole || ["client", "method", "series"].includes(part)) ? { ...l, apart: true, t: says + ": " + l.t } : l;
  }).sort((a, b) => rank(a.k) - rank(b.k));
  out = papers ? placeLinks(out, { articles, end: pooled ? null : end, last: end, papers }) : out.map(({ apart, own, ...l }) => l);
  /* two pages of one name: the date in the address tells them apart, or a number does */
  const same = new Map();
  for (const l of out) same.set(l.t, [...(same.get(l.t) || []), l]);
  for (const group of same.values()) if (group.length > 1) {
    /* the same page twice under one name is the original and its copy, which has its own words on the line */
    if (group.filter((l) => !l.copy).length === 1) { group.filter((l) => l.copy).forEach((l, i, all) => { l.t += ", another copy" + (all.length > 1 ? ` ${i + 1}` : ""); }); continue; }
    const pdf = group.map((l) => /\.pdf$/i.test(l.href));
    if (group.length === 2 && pdf[0] !== pdf[1]) { group.forEach((l, i) => { l.t += pdf[i] ? ", PDF" : ", web page"; }); continue; }
    const dates = group.map((l) => { const m = /\/(20\d\d)\/(\d\d)\/(\d\d)\//.exec(capturedPage(l.href) || l.href); return m ? `${+m[3]} ${LINK_MONTHS[m[2] - 1]} ${m[1]}` : null; });
    const dated = dates.every(Boolean) && new Set(dates).size === dates.length;
    group.forEach((l, i) => { l.t += dated ? ", " + dates[i] : `, ${i + 1} of ${group.length}`; });
  }
  return out;
}

/* which link is the original, and what each of the others adds */
const shortOf = (t) => /\(([^()]*)\)$/.exec(t)?.[1] || "the paper’s own site";
const SETTLED = new Set(["method", "client", "series", "interactive", "overview"]);
function placeLinks(links, { articles, end, last, papers }) {
  const self = papers.includes("self"), rest = [], polls = [], partKey = (l) => { const at = linkPaper(l.href, articles); return at?.date ? [/^[^:]+/.exec(l.t)[0], at.paper, at.date, at.page].join("|") : null; };
  for (const { apart, own, ...l } of links) {
    const key = apart && partKey(l), had = key && rest.findIndex((x) => partKey(x) === key);
    if (key && had >= 0) { rest.splice(had + 1, 0, { ...l, copy: true, short: shortOf(l.t) }); continue; }
    if (l.k === "client") { rest.push({ ...l, near: own || papers.includes(linkPaper(l.href, articles)?.paper) }); continue; }
    if (apart || l.pending || SETTLED.has(l.k) || (l.k === "tables" && /tables$/.test(l.t) && !LINK_KINDS.some(([re]) => re.test(l.t)))) { rest.push(l); continue; }
    const kind = LINK_KINDS.find(([re]) => re.test(l.t)), at = kind ? null : linkPaper(l.href, articles), late = daysAfter(at?.date, end) ?? daysAfter(notBefore(l.href), last);
    polls.push({ l, own: own && !kind, kind: kind ? kind[1] : null, at, late,
      paper: !!at && papers.includes(at.paper), fresh: late == null || late <= FRESH_DAYS });
  }
  /* one article, one entry: the same paper, day and page, with the copies anyone can open first */
  const shut = (x) => (/sign-in|subscription/.test(x.l.t) ? 2 : /our copy/.test(x.l.t) ? 1 : 0), groups = [];
  for (const x of polls) {
    const had = x.at?.date && groups.find((g) => g[0].at?.date === x.at.date && g[0].at.paper === x.at.paper && (g[0].at.page === x.at.page || !g[0].at.page || !x.at.page));
    if (had) had.push(x); else groups.push([x]);
  }
  for (const g of groups) { const page = g.find((x) => x.at?.page)?.at.page; g.sort((a, b) => shut(a) - shut(b)); if (page) g[0].at.page ??= page; }
  const inPaper = groups.filter((g) => g[0].paper && g[0].fresh).sort((a, b) => !!a[0].l.says - !!b[0].l.says || (a[0].late ?? 0) - (b[0].late ?? 0)
      || papers.indexOf(a[0].at.paper) - papers.indexOf(b[0].at.paper) || (a[0].at.page || 99) - (b[0].at.page || 99)),
    own = groups.filter((g) => g[0].own && g[0].fresh && !g[0].l.says), tables = groups.filter((g) => g[0].kind === "Published tables" && g[0].fresh),
    original = (self ? own[0] || inPaper[0] : inPaper[0] || tables[0] || own[0]) || null, first = original?.[0];
  const role = (x) => {
    if (x === first) return [0, "Original"];
    if (x.own && !x.fresh) return [5, "Later report"];
    if (x.own) return [2, first?.own ? "Also from the pollster" : "Pollster’s own figures"];
    if (x.kind === "Published tables" && !x.fresh) return [5, "Later report"];
    if (x.kind != null) return [{ "Published tables": 2, Summary: 4, "All its polls": 5 }[x.kind] ?? (/^(Quotes|The report’s graph)/.test(x.l.t) ? 1 : 6), x.kind];
    if (!x.fresh) return [5, "Later report"];
    if (first?.at && x.at?.paper === first.at.paper && x.at.date && x.at.date === first.at.date) return [1, "Same edition"];
    if (x.paper && (first?.own || (first?.paper && x.at.paper !== first.at.paper))) return [1, "Also published"];
    return [3, "Also reported"];
  };
  const placed = groups.map((g) => ({ g, r: role(g[0]) })).sort((a, b) => a.r[0] - b.r[0]), out = [];
  for (const { g, r: [, word] } of placed) g.forEach((x, i) => {
    const says = x.l.says ? (word ? `, ${x.l.says}` : x.l.says[0].toUpperCase() + x.l.says.slice(1)) : "";
    out.push({ ...x.l, t: (word || says ? `${word || ""}${says}: ` : "") + x.l.t, ...(x === first ? { original: true } : {}),
      ...(i ? { copy: true, short: shortOf(x.l.t) } : {}) });
  });
  return out.concat(rest);
}
/* A page that says who a poll was for backs the sentence above the links, and says nothing else of the poll, so it is
   linked there and not listed (Josh, 2 January 2027). by: the words on who published it; why: "commissioned" or "with no
   client", where a second page backs them. The pollster's or the paper's own page goes on the publishing; of three pages,
   the first and that one are linked. The link is the claim and not a bare name: "The Guardian" once opened Mediaweek. */
export function clientLinks(links) {
  /* two copies of one article are one page, though one names its page number and the other doesn't */
  const article = (l) => l.t.replace(/ \([^()]*\)$/, "").replace(/, page \d+$/, ""), all = links.filter((l) => l.k === "client" && !l.copy),
    pages = all.filter((l, i) => all.findIndex((x) => article(x) === article(l)) === i), by = pages.find((l) => l.near) || pages.at(-1), why = pages.find((l) => l !== by);
  return { listed: links.filter((l) => l.k !== "client"), who: { ...(by ? { by } : {}), ...(why ? { why } : {}) } };
}
/* the sentence for a poll whose original isn't among its links. publisher: { papers, said, access } from pollster-sources.csv */
export function originalMissing(links, publisher) {
  if (!publisher || links.some((l) => l.original)) return "";
  if (!publisher.said) return "The pollster’s own release isn’t linked here.";
  return `The original report, ${/^on /.test(publisher.said) ? "" : "in "}${publisher.said}, isn’t ${publisher.access === "not online" ? "online" : "linked here"}.`;
}
/* the row of pollster-sources.csv a poll falls in, by the name the site prints on it and its last day of fieldwork */
export const publisherOf = (publishers, name, day) => (publishers[name] || []).find((r) => r.from <= day && (!r.to || day <= r.to)) || null;
export const isPooled = (house) => /\((pooled|quarterly)\)$/.test(house || "");
