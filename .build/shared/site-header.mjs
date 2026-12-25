/* site-header.mjs: the words, tabs and links in the header and footer of the pages outside the main build (the
   maps, the models, the archives, Provenance). .build/site-shell.mjs draws the header from it and carries it
   to those pages. The figures in the header come from assets/auspol-now.json, which every build writes. */

/* the bar's tabs, then the More menu's pages (menu: true). short: the label on the pinned phone bar;
   pinHide: left off that bar, and listed last in the menu; tip: the line under a menu page's name until its
   finding loads. Info and Preference flows explained have no newer page, so they open the frozen ones */
export const TABS = [
  { id: "now", label: "Now", href: "/" },
  { id: "cycles", label: "Past cycles", href: "/past-cycles/", short: "Cycles" },
  { id: "allpolls", label: "All polls", href: "/polls/" },
  { id: "disagreement", label: "Poll disagreement", href: "/poll-disagreement/", menu: true, tip: "How much the polls disagree with one another" },
  { id: "leans", label: "Pollster leans", href: "/poll-disagreement/", menu: true, tip: "How each pollster leans against the others" },
  { id: "flows", label: "Respondent-allocated preference flows", href: "/preference-flows/", menu: true, tip: "Where minor-party preferences are flowing now, against the last election" },
  { id: "flows-explained", label: "Preference flows explained", href: "/old/flows-explained/", menu: true, tip: "How preferences decide the two-party figure" },
  { id: "map", label: "Electoral map", href: "/electoral-map/", menu: true, tip: "Every federal seat and polling place since 2004, plus state elections and the Senate, on the map and in the chamber" },
  { id: "model", label: "Election model (beta)", href: "/model/", menu: true, tip: "Who would win the House: 20,000 simulated elections from the polls, seat by seat" },
  { id: "public-opinion", label: "Public opinion", href: "/public-opinion/", menu: true, tip: "What Australians tell the pollsters beyond their vote, by topic" },
  { id: "changelog", label: "Changelog", href: "/changelog/", menu: true, tip: "What has moved the aggregate, each finding and the confidence gauges, entry by entry" },
  { id: "info", label: "Info", href: "/old/info/", pinHide: true },
];

export const HEADER = {
  skip: "Skip to content",
  wm: {
    name: "auspol",
    track: "tracker",
    sr: "– Australian federal polling"
  },
  meta: {
    k1: "Latest poll",
    k2: "This term",
    k3: "Next election",
    published: "published",
    polls: "polls",
    pollsters: "pollsters",
    monthsAtMost: "months at most"
  },
  compact: {
    b: "Latest poll",
    sep: ", "
  },
  theme: {
    light: {
      label: "Light mode",
      svg: "<svg viewBox=\"0 0 24 24\" width=\"16\" height=\"16\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"4.2\"></circle><path d=\"M12 2.2v2.4M12 19.4v2.4M2.2 12h2.4M19.4 12h2.4M4.9 4.9l1.7 1.7M17.4 17.4l1.7 1.7M19.1 4.9l-1.7 1.7M6.6 17.4l-1.7 1.7\"></path></svg>"
    },
    dark: {
      label: "Dark mode",
      svg: "<svg viewBox=\"0 0 24 24\" width=\"16\" height=\"16\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M20.5 14.2A8.2 8.2 0 0 1 9.8 3.5a8.2 8.2 0 1 0 10.7 10.7Z\"></path></svg>"
    }
  },
  score: {
    eyebrow: "2PP"
  },
  dial: {
    title: "The front page",
    action: "Opens the front page"
  },
  footer: {
    lede: "auspol tracker is an unofficial aggregator of published federal opinion polling.",
    disc: "The aggregate figures are estimates only.",
    infoLead: "How the figures are built is in ",
    infoWord: "Info",
    spot: "Spot an error, a missing poll, or have any other feedback? Please",
    linkWord: "let me know",
    archLead: "Federal polling archives I’ve located are stored ",
    archWord: "here",
    archHref: "/provenance/",
    archTail: " for safekeeping and convenience."
  }
};
