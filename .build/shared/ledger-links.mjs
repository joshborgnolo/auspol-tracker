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
   doesn't need one. No imports: this file is copied into the page as it stands. */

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
  [/academia\.edu\/figures\/45506816/, "Table of 1998 polls’ errors (Academia.edu)"],
  [/pollbludger\.net\/fed2025\/bludgertrack\/xml/, "Poll Bludger’s poll data"],
  [/adb\.anu\.edu\.au\/biography\/morgan-roy/, "Australian Dictionary of Biography"],
  [/nielsen\.com\/.*fairfax-and-nielsen-political-poll-to-cease/, "Nielsen’s announcement"],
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
/* our copies of newspaper pages are served from a site of their own. The repo writes their address as
   auspoltracker.com/poll-articles/<file name>, and the deploy swaps in this one (stage-site.mjs) */
export const SCANS = "https://joshborgnolo.github.io/auspol-tracker-articles/";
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

/* the order in an opened poll: what its figures were read from, then more of the same poll, then how it was done and for whom */
const LINK_ORDER = ["release", "cite", "archive", "interactive", "tables", "leaders", "direction", "demographic", "sample", "series", "overview", "method", "client"];
const LINK_PART = { leaders: "Leader ratings", direction: "Direction figures", demographic: "Demographic figures", sample: "Fieldwork and sample", series: "Monthly series", client: "Who commissioned it" };
/* every link an opened poll shows: one a page, named, in order. A link that comes with its own words (t) keeps them. */
export function ledgerLinks(links, { articles = {}, methodUrl = null, house = null } = {}) {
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
      return at && !l.t.includes(at) ? { ...l, t: `${l.t} (${at})` } : l;
    }
    const n = linkName(l.href, articles);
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
    return says && (whole || ["client", "method", "series"].includes(part)) ? { ...l, t: says + ": " + l.t } : l;
  }).sort((a, b) => rank(a.k) - rank(b.k));
  /* two pages of one name: the date in the address tells them apart, or a number does */
  const same = new Map();
  for (const l of out) same.set(l.t, [...(same.get(l.t) || []), l]);
  for (const group of same.values()) if (group.length > 1) {
    const pdf = group.map((l) => /\.pdf$/i.test(l.href));
    if (group.length === 2 && pdf[0] !== pdf[1]) { group.forEach((l, i) => { l.t += pdf[i] ? ", PDF" : ", web page"; }); continue; }
    const dates = group.map((l) => { const m = /\/(20\d\d)\/(\d\d)\/(\d\d)\//.exec(capturedPage(l.href) || l.href); return m ? `${+m[3]} ${LINK_MONTHS[m[2] - 1]} ${m[1]}` : null; });
    const dated = dates.every(Boolean) && new Set(dates).size === dates.length;
    group.forEach((l, i) => { l.t += dated ? ", " + dates[i] : `, ${i + 1} of ${group.length}`; });
  }
  return out;
}
