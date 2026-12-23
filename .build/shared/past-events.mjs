/* Events pinned to each past term, keyed by the year of the election that opened it. The live pages mark
   them on their long charts (.build/dawn/build.mjs); the old design's Past cycles tab draws a term's own
   while that term stands alone. An optional metrics whitelist pins an event to those measures alone. */

export const CYC_EVENTS = {
  1943: [
    {
      date: "1945-07-13", short: "Chifley sworn in",
      label: "Chifley becomes prime minister",
      desc: "Ben Chifley takes office after John Curtin’s death and Frank Forde’s eight days as caretaker prime minister.",
      major: true,
    },
  ],
  1946: [
    {
      date: "1947-08-16", short: "Bank nationalisation",
      label: "Chifley announces bank nationalisation",
      desc: "Ben Chifley announces plans to bring the private banks into public ownership.",
      major: true,
    },
  ],
  1949: [
    {
      date: "1951-03-09", short: "Communist Party ban struck down",
      label: "High Court overturns the Communist Party ban",
      desc: "The High Court strikes down the Menzies government’s law dissolving the Communist Party.",
      major: true,
    },
  ],
  1951: [
    {
      date: "1951-09-22", short: "Communism referendum defeated",
      label: "Voters reject new powers over communism",
      desc: "A narrow majority votes against giving the Commonwealth express power to legislate against communism.",
      major: true,
    },
    {
      date: "1954-04-13", short: "Petrov affair",
      label: "Menzies announces Petrov’s defection",
      desc: "Robert Menzies tells Parliament that Soviet diplomat Vladimir Petrov has defected and announces a royal commission into espionage.",
      major: true,
    },
  ],
  1954: [
    {
      date: "1955-04-07", short: "Labor split",
      label: "Victorian expulsions divide Labor",
      desc: "Labor expels Victorian members associated with the anti-communist Movement. The breakaway party later becomes the Democratic Labor Party.",
      major: true,
    },
  ],
  1955: [
    {
      date: "1957-07-06", short: "Japan trade agreement",
      label: "Australia signs a trade agreement with Japan",
      desc: "Trade minister John McEwen signs an agreement with Japan that opens the way for closer postwar trade.",
      major: true,
    },
  ],
  1958: [
    {
      date: "1960-03-07", short: "Evatt → Calwell",
      label: "Calwell becomes opposition leader",
      desc: "Arthur Calwell succeeds H. V. Evatt as federal Labor leader.",
      major: true,
    },
  ],
  1961: [
    {
      date: "1962-08-03", short: "Advisers reach Vietnam",
      label: "Australian Army advisers arrive in South Vietnam",
      desc: "Thirty Australian Army advisers arrive in Saigon to join their commander and train South Vietnamese forces.",
      major: true,
    },
  ],
  1963: [
    {
      date: "1965-04-29", short: "Vietnam troop commitment",
      label: "Menzies commits a battalion to Vietnam",
      desc: "Robert Menzies tells Parliament that Australia will send an infantry battalion to South Vietnam.",
      major: true,
    },
  ],
  1966: [
    {
      date: "1967-05-27", short: "1967 referendum",
      label: "Voters approve the Aboriginal affairs amendment",
      desc: "Voters remove the constitutional exclusion of Aboriginal people from population counts and give the Commonwealth power to make special laws for them.",
      major: true,
    },
    {
      date: "1967-12-17", short: "Holt disappears",
      label: "Harold Holt disappears at Cheviot Beach",
      desc: "Prime minister Harold Holt disappears while swimming near Portsea, Victoria.",
      major: true,
    },
  ],
  1969: [
    {
      date: "1970-05-08", short: "Vietnam Moratorium",
      label: "First national Vietnam Moratorium",
      desc: "Australians march against the Vietnam War in coordinated demonstrations across the country.",
      major: true,
    },
  ],
  /* Pre-1987 terms: the leadership handovers the Morgan Gallup lines splice
     on (CYC_META in gen-data), dated to the day the party room decided or
     the office changed hands. Two handovers fall in the fortnight after an
     election and are listed the way 2001's Beazley → Crean and 2016's
     Shorten → Albanese are: at the start of the term they open, and at the
     tail of the term whose line they end.
     Beside the leadership changes, each term carries the events most liable
     to have moved its lines – crises, shocks, budgets, scandals and splits,
     not ceremonies – checked against the record for their dates. Events a
     few days apart share one marker (2010's ETS and mining tax). */
  1972: [
    {
      date: "1972-12-20", short: "McMahon → Snedden",
      label: "Snedden replaces McMahon as opposition leader",
      desc: "Billy Snedden defeats Nigel Bowen 30–29 for the Liberal leadership after William McMahon stands down following the 1972 election defeat, becoming opposition leader.",
      major: true,
      metrics: ["primary", "oppr", "oppnet"],
    },
    {
      date: "1974-04-11", short: "Double dissolution",
      label: "Whitlam calls a double dissolution election",
      desc: "With the Senate threatening to block supply, both houses are dissolved on Gough Whitlam’s advice, sending the government to an early election on 18 May.",
      major: true,
    },
  ],
  1974: [
    {
      date: "1975-03-21", short: "Snedden → Fraser",
      label: "Fraser replaces Snedden as opposition leader",
      desc: "Malcolm Fraser defeats Billy Snedden 37–27 in a Liberal leadership spill, becoming opposition leader.",
      major: true,
      metrics: ["primary", "oppr", "oppnet"],
    },
    {
      date: "1975-10-16", short: "Supply blocked",
      label: "The Senate blocks supply",
      desc: "Two days after the Loans Affair forces Rex Connor’s resignation, the Coalition-controlled Senate defers the budget bills, starting the crisis that ends in the Dismissal.",
      major: true,
    },
    {
      date: "1975-11-11", short: "The Dismissal",
      label: "Kerr dismisses Whitlam; Fraser caretaker prime minister",
      desc: "Governor-General Sir John Kerr dismisses the Whitlam government after the Senate blocks supply and commissions Malcolm Fraser as caretaker prime minister pending the 13 December election; Whitlam leads the opposition through the campaign.",
      major: true,
    },
  ],
  1975: [
    {
      date: "1976-11-28", short: "Dollar devalued",
      label: "The dollar is devalued 17.5%",
      desc: "The Fraser government devalues the Australian dollar by 17.5 per cent as foreign reserves drain away.",
      major: true,
    },
    {
      date: "1977-05-15", short: "Democrats launched",
      label: "Don Chipp launches the Australian Democrats",
      desc: "Former Liberal minister Don Chipp launches the Australian Democrats at Melbourne Town Hall, a new home for voters leaving both major parties.",
      major: true,
    },
    {
      date: "1977-12-22", short: "Whitlam → Hayden",
      label: "Hayden replaces Whitlam as opposition leader",
      desc: "Bill Hayden defeats Lionel Bowen 36–28 for the Labor leadership after Gough Whitlam resigns following the 1977 election defeat, becoming opposition leader.",
      major: true,
      metrics: ["primary", "oppr", "oppnet"],
    },
  ],
  1977: [
    {
      date: "1977-12-22", short: "Whitlam → Hayden",
      label: "Hayden replaces Whitlam as opposition leader",
      desc: "Bill Hayden defeats Lionel Bowen 36–28 for the Labor leadership after Gough Whitlam resigns following the 1977 election defeat, becoming opposition leader.",
      major: true,
      metrics: ["primary", "oppr", "oppnet"],
    },
    {
      date: "1978-08-15", short: "Tax surcharge budget",
      label: "Howard’s first budget adds a tax surcharge",
      desc: "Treasurer John Howard’s first budget imposes a temporary income tax surcharge, months after the Coalition won the 1977 election promising tax cuts.",
      major: true,
    },
  ],
  1980: [
    {
      date: "1981-04-30", short: "Razor Gang cuts",
      label: "The Razor Gang’s spending cuts",
      desc: "The Fraser government’s Review of Commonwealth Functions – the Razor Gang – announces cuts to public services and programs.",
      major: true,
    },
    {
      date: "1982-04-08", short: "Peacock challenges Fraser",
      label: "Peacock mounts a leadership challenge",
      desc: "Andrew Peacock, having resigned from cabinet a year earlier, challenges Malcolm Fraser for the Liberal leadership and loses the ballot 54 votes to 27.",
      major: true,
    },
    {
      date: "1982-07-16", short: "Hawke challenges Hayden",
      label: "Hawke challenges Hayden for the Labor leadership",
      desc: "Bob Hawke challenges Bill Hayden for the Labor leadership and loses the ballot 42 votes to 37.",
      major: true,
      metrics: ["primary", "oppr", "oppnet"],
    },
    {
      date: "1983-02-03", short: "Hayden → Hawke",
      label: "Hawke replaces Hayden as opposition leader",
      desc: "Bill Hayden resigns the Labor leadership and Bob Hawke is elected unopposed as his replacement on the morning Malcolm Fraser calls the March 1983 election.",
      major: true,
      metrics: ["primary", "oppr", "oppnet"],
    },
  ],
  1983: [
    {
      date: "1983-03-11", short: "Fraser → Peacock",
      label: "Peacock replaces Fraser as opposition leader",
      desc: "Andrew Peacock defeats John Howard 36–20 for the Liberal leadership after Malcolm Fraser resigns following the 1983 election defeat, becoming opposition leader.",
      major: true,
      metrics: ["primary", "oppr", "oppnet"],
    },
    {
      date: "1983-12-12", short: "Dollar floated",
      label: "The Australian dollar floats",
      desc: "The Hawke government lets the foreign exchange market set the value of the Australian dollar.",
      major: true,
    },
    {
      date: "1984-02-01", short: "Medicare begins",
      label: "Medicare comes into effect",
      desc: "The Hawke government introduces Medicare, Australia’s universal health insurance scheme.",
      major: true,
    },
  ],
  1984: [
    {
      date: "1985-09-05", short: "Peacock → Howard",
      label: "Howard replaces Peacock as opposition leader",
      desc: "Andrew Peacock resigns the Liberal leadership after the party room refuses to remove John Howard as his deputy; Howard is elected leader 57 votes to 6, becoming opposition leader.",
      major: true,
      metrics: ["primary", "oppr", "oppnet"],
    },
    {
      date: "1986-05-14", short: "Banana republic",
      label: "Keating’s “banana republic” warning",
      desc: "Treasurer Paul Keating warns that Australia risks becoming a banana republic without economic reform, and the dollar falls sharply.",
      major: true,
    },
    {
      date: "1987-02-28", short: "Joh for Canberra",
      label: "Queensland Nationals quit the Coalition",
      desc: "Backing Premier Joh Bjelke-Petersen’s bid for Canberra, the Queensland National Party decides to pull its 12 federal MPs out of the Coalition, splitting the conservative vote before the July election.",
      major: true,
    },
  ],
  1987: [
    {
      date: "1987-10-20", short: "Share market crash",
      label: "The Black Monday share market crash",
      desc: "The global crash reaches Australia and the All Ordinaries falls 25% in a day, its biggest one-day drop.",
      major: true,
    },
    {
      date: "1989-05-09", short: "Howard → Peacock",
      label: "Peacock replaces Howard as opposition leader",
      desc: "Andrew Peacock defeats John Howard in a Liberal leadership spill, becoming opposition leader.",
      major: true,
      metrics: ["primary", "oppr", "oppnet"],
    },
    {
      date: "1989-08-18", short: "Pilots’ dispute",
      label: "The pilots’ dispute grounds domestic flights",
      desc: "Domestic airline pilots begin a campaign for a 29.5% pay rise and resign en masse; the Hawke government brings in the RAAF to keep planes flying.",
      major: true,
    },
  ],
  1990: [
    {
      date: "1990-11-29", short: "Recession we had to have",
      label: "Keating: “the recession Australia had to have”",
      desc: "Treasurer Paul Keating announces that Australia is in recession, calling it “a recession that Australia had to have”.",
      major: true,
    },
    {
      date: "1991-06-03", short: "Keating’s first challenge",
      label: "Keating challenges Hawke and loses",
      desc: "Paul Keating challenges Bob Hawke for the Labor leadership, loses the ballot 66 votes to 44, and goes to the backbench.",
      major: true,
    },
    {
      date: "1991-11-21", short: "Fightback!",
      label: "Hewson releases Fightback!",
      desc: "Opposition leader John Hewson releases Fightback!, the Coalition’s platform built around a 15% goods and services tax.",
      major: true,
    },
    {
      date: "1991-12-20", short: "Hawke → Keating",
      label: "Keating replaces Hawke as prime minister",
      desc: "Paul Keating defeats Bob Hawke in a Labor leadership spill at his second attempt and is sworn in as prime minister.",
      major: true,
    },
    {
      date: "1992-02-26", short: "One Nation statement",
      label: "Keating’s One Nation statement",
      desc: "Prime Minister Paul Keating answers Fightback! with One Nation, an economic statement of infrastructure spending and promised income tax cuts.",
      major: true,
    },
  ],
  1993: [
    {
      date: "1993-08-17", short: "L-A-W tax cuts deferred",
      label: "The budget defers the promised tax cuts",
      desc: "Months after Labor won the 1993 election promising tax cuts that were “L-A-W law”, the Dawkins budget raises indirect taxes and defers the second round of cuts.",
      major: true,
    },
    {
      date: "1994-05-23", short: "Hewson → Downer",
      label: "Downer replaces Hewson as opposition leader",
      desc: "Alexander Downer defeats John Hewson in a Liberal leadership spill, becoming opposition leader.",
      major: true,
      metrics: ["primary", "oppr", "oppnet"],
    },
    {
      date: "1995-01-30", short: "Downer → Howard",
      label: "Howard replaces Downer as opposition leader",
      desc: "John Howard replaces Alexander Downer as Liberal leader and opposition leader after Downer resigns.",
      major: true,
      metrics: ["primary", "oppr", "oppnet"],
    },
  ],
  1996: [
    {
      date: "1996-04-28", short: "Port Arthur massacre",
      label: "The Port Arthur massacre",
      desc: "A gunman kills 35 people at Port Arthur in Tasmania; within weeks the Howard government and the states agree on national gun laws.",
      major: true,
    },
    {
      date: "1996-09-10", short: "Hanson’s maiden speech",
      label: "Pauline Hanson’s maiden speech",
      desc: "Independent MP Pauline Hanson’s first speech in parliament, on immigration and Indigenous policy, draws national attention; she founds One Nation the following April.",
      major: true,
    },
    {
      date: "1998-06-13", short: "One Nation’s Qld breakthrough",
      label: "One Nation wins 11 seats in Queensland",
      desc: "One Nation takes 22.7% of the vote and 11 seats at the Queensland state election.",
      major: true,
    },
    {
      date: "1998-08-13", short: "GST unveiled",
      label: "Howard unveils the GST",
      desc: "The Howard government releases A New Tax System, its tax package built on a 10% goods and services tax, and takes it to an election weeks later.",
      major: true,
    },
  ],
  1998: [
    {
      date: "2000-07-01", short: "GST begins",
      label: "The GST starts",
      desc: "The 10% goods and services tax comes into force.",
      major: true,
    },
    {
      date: "2001-08-26", short: "Tampa",
      label: "The Tampa affair",
      desc: "The Norwegian freighter Tampa rescues 433 asylum seekers; the Howard government refuses to let them land, and SAS troops board the ship three days later.",
      major: true,
    },
    {
      date: "2001-09-11", short: "September 11",
      label: "The September 11 attacks",
      desc: "Terrorist attacks on New York and Washington; John Howard, in Washington at the time, invokes the ANZUS treaty.",
      major: true,
    },
  ],
  2001: [
    {
      date: "2001-11-22", short: "Beazley → Crean",
      label: "Crean replaces Beazley as opposition leader",
      desc: "Kim Beazley resigns after Labor’s 2001 election defeat and Simon Crean is elected unopposed as Labor leader.",
      major: true,
      metrics: ["primary", "oppr", "oppnet"],
    },
    {
      date: "2002-10-12", short: "Bali bombings",
      label: "The Bali bombings",
      desc: "Terrorist bombings in Kuta, Bali, kill 202 people, 88 of them Australians.",
      major: true,
    },
    {
      date: "2003-03-20", short: "Iraq war",
      label: "Australia joins the invasion of Iraq",
      desc: "Australian forces join the US-led invasion of Iraq.",
      major: true,
    },
    {
      date: "2003-12-02", short: "Crean → Latham",
      label: "Latham replaces Crean as opposition leader",
      desc: "Mark Latham defeats Kim Beazley 47–45 in a Labor leadership ballot after Simon Crean resigns, becoming opposition leader.",
      major: true,
      metrics: ["primary", "oppr", "oppnet"],
    },
  ],
  2004: [
    {
      date: "2005-01-28", short: "Latham → Beazley",
      label: "Beazley replaces Latham as opposition leader",
      desc: "Mark Latham resigns the Labor leadership and leaves parliament; Kim Beazley is elected unopposed as his replacement.",
      major: true,
      metrics: ["primary", "oppr", "oppnet"],
    },
    {
      date: "2006-03-27", short: "WorkChoices",
      label: "WorkChoices comes into force",
      desc: "The Howard government’s WorkChoices industrial relations laws take effect; the unions’ campaign against them runs through to the 2007 election.",
      major: true,
    },
    {
      date: "2006-12-04", short: "Beazley → Rudd",
      label: "Rudd replaces Beazley as opposition leader",
      desc: "Kevin Rudd defeats Kim Beazley 49–39 in a Labor leadership spill, becoming opposition leader.",
      major: true,
      metrics: ["primary", "oppr", "oppnet"],
    },
    {
      date: "2007-11-07", short: "Campaign rate rise",
      label: "The Reserve Bank raises rates mid-campaign",
      desc: "The Reserve Bank raises the cash rate to 6.75% seventeen days before the election – the first rate rise during a federal election campaign.",
      major: true,
    },
  ],
  2007: [
    {
      date: "2008-02-13", short: "The Apology",
      label: "The Apology to the Stolen Generations",
      desc: "Prime Minister Kevin Rudd apologises in parliament to the Stolen Generations.",
      major: true,
    },
    {
      date: "2008-09-15", short: "Global financial crisis",
      label: "Lehman Brothers collapses",
      desc: "The collapse of Lehman Brothers turns the credit crunch into a global financial crisis; the Rudd government answers with bank guarantees and stimulus payments.",
      major: true,
    },
    {
      date: "2008-09-16", short: "Nelson → Turnbull",
      label: "Turnbull replaces Nelson as opposition leader",
      desc: "Malcolm Turnbull defeats Brendan Nelson 45–41 in a Liberal leadership spill, becoming opposition leader.",
      major: true,
      metrics: ["primary", "oppr", "oppnet"],
    },
    {
      date: "2009-12-01", short: "Turnbull → Abbott",
      label: "Abbott replaces Turnbull as opposition leader",
      desc: "Tony Abbott defeats Malcolm Turnbull 42–41 in a Liberal leadership spill over emissions trading, becoming opposition leader.",
      major: true,
      metrics: ["primary", "oppr", "oppnet"],
    },
    {
      date: "2010-04-27", short: "ETS shelved, mining tax",
      label: "Rudd shelves the ETS and targets miners",
      desc: "Kevin Rudd shelves the emissions trading scheme until at least 2013, and on 2 May announces a resource super profits tax on mining.",
      major: true,
    },
    {
      date: "2010-06-24", short: "Rudd → Gillard",
      label: "Gillard replaces Rudd as prime minister",
      desc: "Kevin Rudd stands down rather than contest a Labor leadership spill and Julia Gillard is sworn in as prime minister.",
      major: true,
    },
  ],
  2010: [
    {
      date: "2010-12-15", short: "Refugee tragedy",
      label: "Boat sinks off Christmas Island",
      desc: "A boat carrying refugees sinks off Christmas Island, killing 48 people aboard and provoking criticism of the Gillard government’s refugee policy.",
      major: true,
    },
    {
      date: "2011-02-24", short: "Carbon pricing scheme",
      label: "Gillard announces a carbon pricing scheme",
      desc: "Prime Minister Julia Gillard announces a fixed price on carbon pollution from 1 July 2012 to combat climate change; the Clean Energy Act 2011 is enacted on 18 November.",
      major: true,
    },
    {
      date: "2012-02-27", short: "Rudd challenge fails",
      label: "Gillard defeats Rudd’s challenge",
      desc: "Julia Gillard defeats Kevin Rudd’s challenge for the Labor leadership 71 votes to 31.",
      major: true,
    },
    {
      date: "2013-06-27", short: "Gillard → Rudd",
      label: "Rudd replaces Gillard as prime minister",
      desc: "Kevin Rudd defeats Julia Gillard in a Labor leadership spill and is sworn in as prime minister.",
      major: true,
    },
  ],
  2013: [
    {
      date: "2013-11-18", short: "Indonesia spy row",
      label: "Indonesia recalls ambassador over spying revelations",
      desc: "Indonesia recalls its ambassador after leaked documents reveal Australia spied on president Susilo Bambang Yudhoyono.",
      major: true,
    },
    {
      date: "2014-05-13", short: "Hockey’s first budget",
      label: "Joe Hockey delivers the 2014 federal budget",
      desc: "Treasurer Joe Hockey delivers the Abbott government’s first federal budget with deep cuts to health, education, and welfare.",
      major: true,
    },
    {
      date: "2015-01-26", short: "Prince Philip knighted",
      label: "Abbott announces knighthood for Prince Philip",
      desc: "Prime Minister Tony Abbott awards Prince Philip a knighthood in the Order of Australia, drawing widespread ridicule.",
      major: true,
    },
    {
      date: "2015-09-15", short: "Abbott → Turnbull",
      label: "Turnbull replaces Abbott as prime minister",
      desc: "Malcolm Turnbull defeats Tony Abbott in a Liberal leadership spill and is sworn in as prime minister.",
      major: true,
    },
  ],
  2016: [
    {
      date: "2017-10-17", short: "Clean Energy Target dumped",
      label: "Coalition dumps the Clean Energy Target",
      desc: "The Coalition dumps the Clean Energy Target in favour of Malcolm Turnbull’s new plan, a National Energy Guarantee.",
      major: true,
    },
    {
      date: "2017-11-15", short: "Marriage survey Yes vote",
      label: "Marriage postal survey returns a Yes vote",
      desc: "The Australian Marriage Law Postal Survey delivers a national Yes vote for same-sex marriage.",
      major: true,
    },
    {
      date: "2018-07-28", short: "Super Saturday by-elections",
      label: "Super Saturday by-elections return every incumbent",
      desc: "Five federal by-elections return every incumbent – Labor holds Braddon, Fremantle, Longman, and Perth, and Centre Alliance holds Mayo, with the Coalition winning none.",
      major: true,
    },
    {
      date: "2018-08-21", short: "Dutton challenges Turnbull",
      label: "Dutton mounts a leadership challenge",
      desc: "Home Affairs minister Peter Dutton challenges Malcolm Turnbull for the Liberal leadership, losing the spill 48 votes to 35.",
      major: true,
    },
    {
      date: "2018-08-24", short: "Turnbull → Morrison",
      label: "Morrison replaces Turnbull as prime minister",
      desc: "Malcolm Turnbull resigns and Scott Morrison defeats Peter Dutton in the Liberal leadership spill, becoming prime minister.",
      major: true,
    },
    {
      date: "2019-05-27", short: "Shorten → Albanese",
      label: "Albanese replaces Shorten as opposition leader",
      desc: "Anthony Albanese is elected unopposed as Labor leader, after Bill Shorten resigns in the wake of the 2019 federal election defeat.",
      major: true,
      metrics: ["primary", "oppr", "oppnet"],
    },
  ],
  2019: [
    {
      date: "2019-11-09", short: "Bushfire emergency",
      label: "Queensland declares a state of emergency",
      desc: "Queensland declares a state of emergency amid catastrophic bushfire conditions – two days before NSW follows.",
      major: true,
    },
    {
      date: "2020-03-11", short: "COVID-19 pandemic",
      label: "WHO declares COVID-19 a pandemic",
      desc: "The World Health Organization declares the COVID-19 outbreak a pandemic.",
      major: true,
    },
    {
      date: "2021-02-15", short: "Higgins allegations",
      label: "Brittany Higgins goes public",
      desc: "Former Liberal staffer Brittany Higgins goes public with allegations that she was raped inside Parliament House.",
      major: true,
    },
  ],
  2022: [
    {
      date: "2023-10-14", short: "Voice referendum defeated",
      label: "Voice to Parliament referendum defeated",
      desc: "Australians vote No to enshrining an Aboriginal and Torres Strait Islander Voice to Parliament in the Constitution – the proposal fails nationally and in every state.",
      major: true,
    },
    {
      date: "2023-11-07", short: "RBA cash rate hits 4.35%",
      label: "RBA hikes the cash rate to a 12-year high",
      desc: "The RBA board hikes the cash rate 25 basis points to 4.35% – the central bank’s 13th rate rise since May 2022, widely anticipated by economists.",
      major: true,
    },
    {
      date: "2025-03-28", short: "Election called",
      label: "Albanese announces the federal election",
      desc: "Albanese announces the federal election, kicking off a campaign that produced a dramatic rise in Labor support.",
      major: true,
    },
  ],
};
