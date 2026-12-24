import { q } from "./voting.mjs";

export const bulletinAgeTables = [
  {
    id: "trove-bulletin-1992-ppm-age-133931123",
    pollster: "The Bulletin poll (house not stated in article)",
    paper: "The Canberra Times",
    published: "1992-02-15",
    page: 9,
    troveId: "133931123",
    pdf: "../.build/poll-articles/Trove articles/trove-demographics-133931123.pdf",
    html: "../.build/poll-articles/Trove articles/trove-demographics-133931123.html",
    fieldwork: "24–26 Jan and 31 Jan–2 Feb 1992",
    sample: 2045,
    method: "not stated in the cached article",
    question: "Preferred Prime Minister by age",
    measure: "preferred-prime-minister",
    base: "respondents in the printed 40–54 and 55+ age groups of the 2,045-person Bulletin poll",
    leaders: ["Hewson", "Keating"],
    leaderRoles: { Hewson: "Leader of the Opposition", Keating: "Prime Minister" },
    responseOptions: ["Hewson", "Keating"],
    cols: ["share"],
    byAge: { Hewson: { "40–54": [42], "55+": [46] }, Keating: { "40–54": [null], "55+": [null] } },
    read: "The article prints Hewson's age shares only. Keating's complements are unprinted and stay null, as are undecided shares. This preferred-PM record is separate from both the 55+ Coalition/Labor table and the ambiguous NSW/sex Keating figures logged in unresolved.json.",
    sourceQuotes: [
      q("133931123", "According to The Bulletin poll, conducted from January 24-26 and from January 31 to February 2 with 2045 electors", "sample"),
      q("133931123", "he was most popular among older voters: 42 per ccnt of those aged 40 to 54 years and 46 per cent of those older than 55 years.", "byAge.Hewson"),
    ],
  },
];
