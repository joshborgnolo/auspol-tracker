/* The events marked on /dawn/economy/'s charts, hand-written. Each says what happened and, where it
   shows on the chart, what the line did. Figures quoted here are the chart's own series: if the ABS
   revises one, check its sentence.

   d: when the event happened. A year-to series shows it up to a year later, and a calendar year's
   point sits at its 31 December (the year 1919 is drawn at the 1920 gridline).
   s: the marker's name; l: the readout's title; t: the readout's sentence.
   on: { chart: rank } – rank 1 is named first where there isn't room for every name, and is the
   last to lose its marker on a phone. A chart that needs other words gives them in `for`.

   Charts: consumers, businesses, inflation, jobs, hhdi, earn, gdppc, prod, gini, population, and
   the homes chart's four: housing (its People per home view), homes (Homes per person and
   Counts), as an event that lifts one measure can lower the other, mix (What's built) and compare
   (Other countries); and house prices' three: hpIncomes, hpReal and hpCountries; and the tax chart’s five, taxShare, taxKinds, taxAbroad, taxWedge and taxWedgeAbroad (a tax year sits at 1 July of its OECD year); and the debt chart's four, debtLong, debtRecent, debtAbroad and debtNetAbroad (a year sits at its 1 July); and the spending chart's four, spendLong, spendRecent, spendAbroad (likewise) and spendFederal (a financial year at its 1 July). This term's rate rises, budget and fuel crisis are the main site's own events
   (economy-data.mjs adds them from there: SITE_EVENTS). */
export const ECON_EVENTS = [
  /* ---------- before the 1950s: population alone reaches back here ---------- */
  { d: "1883-01-01", s: "1880s boom", l: "The 1880s boom", t: "A land and building boom drew migrants: net migration reached about 70,000 in 1883.", on: { population: 2 } },
  { d: "1893-04-01", s: "1890s depression", l: "Depression and bank crash", t: "After banks failed in 1893, more people left than arrived, and growth slowed.", on: { population: 1 } },
  { d: "1914-07-28", s: "WWI", l: "The First World War", t: "Borrowing for the war took debt from 38.1% of GDP in 1914 to 61.6% in 1918.", on: { debtLong: 2, spendLong: 2 },
    for: { spendLong: { t: "War lifted spending, in the IMF’s narrower early count, from 2.8% of GDP in 1914 to 9.4% in 1919." } } },
  { d: "1915-01-01", s: "WWI: troops sail", l: "Troops leave for the First World War", t: "Troops sailing overseas left the count, so the population shrank in 1916.", on: { population: 1 } },
  { d: "1919-01-01", s: "Flu; troops return", l: "Influenza pandemic and the troops’ return", t: "Returning troops lifted net migration to about 166,000 in 1919, while the influenza pandemic helped cut natural increase to 1.1%, the dip drawn by 1920.", on: { population: 1 } },
  { d: "1930-01-01", s: "Great Depression", l: "The Great Depression", t: "More people left than arrived from 1930, and births fell: natural increase dropped below 0.8% a year.", on: { population: 1, debtLong: 1 },
    for: { debtLong: { t: "Output fell while borrowing grew: debt rose from 63.8% of GDP in 1929 to a record 98.2% in 1932." } } },
  { d: "1939-09-03", s: "WWII", l: "The Second World War", t: "Migration all but stopped during the war, while births began to rise.", on: { population: 2, debtLong: 1, spendLong: 1 },
    for: { debtLong: { t: "War borrowing took debt from 71.2% of GDP in 1939 to 92.5% in 1946." },
      spendLong: { t: "War spending rose, in the IMF’s narrower early count, from 5.4% of GDP in 1939 to 24.8% in 1944." } } },
  { d: "1945-08-01", s: "Postwar migration", l: "The postwar migration program", t: "The government began mass migration: net migration was about 150,000 a year by 1949 and 1950.", on: { population: 1 } },
  { d: "1950-07-01", s: "Korean War boom", l: "Korean War wool boom", t: "Wool prices soared and inflation reached 25% in 1951.", on: { inflation: 1 } },

  /* ---------- 1955 to the 1990s ---------- */
  { d: "1960-11-15", s: "Credit squeeze", l: "The 1960–61 credit squeeze", t: "The Menzies government tightened credit and raised sales tax.", on: { homes: 1, housing: 1, inflation: 2 },
    for: { homes: { t: "The Menzies government tightened credit and raised sales tax: approvals fell from 10.5 per 1,000 residents in 1960 to 7.6 in 1961." }, housing: { t: "The Menzies government tightened credit and raised sales tax: approvals fell from about 109,000 in 1960 to 81,000 in 1961." },
      inflation: { t: "The Menzies government tightened credit and raised sales tax. Prices stopped rising by 1962." } } },
  { d: "1961-02-01", s: "The Pill", l: "The contraceptive pill goes on sale", t: "Births fell through the 1960s, and with them natural increase.", on: { population: 2 } },
  { d: "1972-12-05", s: "Whitlam years", l: "Spending grows under Whitlam", t: "New programs, among them free university and Medibank, and the 1974–75 slump took spending from 26.6% of GDP in 1973 to 33.0% in 1975.", on: { spendLong: 2, spendFederal: 2 },
    for: { spendFederal: { t: "New programs, among them free university and Medibank, and the 1974–75 slump took federal payments from 18.8% of GDP in 1972–73 to 24.2% in 1975–76." } } },
  { d: "1973-10-01", s: "Oil shock", l: "First oil shock", t: "Oil prices jumped as wages were also surging; inflation passed 15%.", on: { inflation: 1 } },
  { d: "1974-07-01", s: "1974 squeeze", l: "The 1974 credit squeeze", t: "Approvals fell from about 201,000 in 1973 to 137,000 in 1974.", on: { mix: 2, compare: 2, homes: 1, housing: 2, consumers: 2 },
    for: { mix: { t: "The public sector’s share of completions rose from 8% in 1973 to 15% in 1975." }, compare: { t: "From 1973 to 1974, approvals per 1,000 residents fell from 14.8 to 9.9 in Australia, from 13.4 to 11.5 in New Zealand and from 8.5 to 5.0 in the US." },
      homes: { t: "Approvals fell from a record 14.8 per 1,000 residents in 1973 to 9.9 in 1974, and completions followed down in 1975." }, consumers: { s: "1974 slump", l: "The 1974 slump", t: "Credit was tight, inflation high and unemployment rising." } } },
  { d: "1975-01-01", s: "Migration cut", l: "Migrant intake cut", t: "Migrant targets were cut from 1971 to a low in 1975, as the economy turned down.", on: { population: 1, housing: 1 },
    for: { housing: { t: "Migrant targets were cut to a low in 1975, so fewer people were added for each new home: about one, in 1975 and 1976." } } },
  { d: "1979-01-01", s: "2nd oil shock", l: "Second oil shock", t: "Oil prices roughly doubled over 1979, keeping inflation high.", on: { inflation: 2 } },
  { d: "1982-07-01", s: "1982–83 recession", l: "The 1982–83 recession", t: "Recession, with drought.", on: { homes: 1, jobs: 1, consumers: 1, hhdi: 1, gdppc: 1, housing: 2 },
    for: { homes: { t: "Completions fell to about 110,000 in 1983, or 7.1 per 1,000 residents." }, jobs: { t: "Unemployment passed 10% in 1983." },
      housing: { t: "Net migration more than halved between 1982 and 1984." } } },
  { d: "1984-02-01", s: "Medicare", l: "Medicare begins", t: "Much health spending left the consumer price index, which lowered measured inflation for a year.", on: { inflation: 2, bulkBilling: 2 },
    for: { bulkBilling: { t: "Medicare began; AIHW’s GP bulk-billing series starts in this month." } } },
  { d: "1987-07-01", s: "Late-80s boom", l: "The late-1980s price boom", t: "Real house prices rose about a third from March 1987 to June 1989.", on: { hpReal: 2 } },
  { d: "1987-10-20", s: "1987 crash", l: "October 1987 sharemarket crash", t: "Share prices collapsed worldwide.", on: { consumers: 2 } },
  { d: "1988-03-01", s: "Migration peak", l: "The late-1980s migration peak", t: "Net migration passed 170,000 in 1988 as completions dipped, lifting people added per new home above two.", on: { housing: 2 } },
  { d: "1990-07-01", s: "1990s recession", l: "The 1990–91 recession", t: "High interest rates ended in recession.", on: { homes: 2, population: 2, housing: 1, inflation: 1, jobs: 1, consumers: 1, hhdi: 1, gdppc: 1, prod: 2 },
    for: { homes: { t: "High interest rates and recession: completions fell to 7.5 per 1,000 residents in 1991." }, population: { t: "Net migration fell to about 30,000 in the year to mid-1993." },
      housing: { t: "Net migration fell to about 30,000 by mid-1993 while building recovered, taking people added per new home to about one." },
      inflation: { t: "The recession broke high inflation: it fell below 2% by 1992." },
      jobs: { t: "Unemployment passed 11% in 1992." } } },

  /* ---------- 1997 to 2019 ---------- */
  { d: "1991-03-01", s: "1990s recession", l: "The early-1990s recession", t: "Tax fell and payments rose: gross debt went from 16.4% of GDP in 1990 to 31.7% in 1994.", on: { spendRecent: 2, spendFederal: 2, debtRecent: 2, debtLong: 2 },
    for: { debtLong: { t: "Tax fell and payments rose: debt went from 16.4% of GDP in 1990 to 31.1% in 1995." },
      spendRecent: { t: "Payments rose as output fell: spending went from 30.4% of GDP in 1990 to 34.1% in 1993." },
      spendFederal: { t: "Payments rose as output fell: federal payments went from 22.8% of GDP in 1989–90 to 26.0% in 1993–94." } } },
  { d: "1999-09-21", s: "CGT discount", l: "The capital gains tax discount begins", t: "Only half of a capital gain on an asset held a year was now taxed, in place of an allowance for inflation. Real prices rose 55% from September 1999 to the end of 2003; the timing alone doesn’t show how much the discount did.", on: { hpIncomes: 1, hpReal: 1 } },
  { d: "2000-07-01", s: "GST", l: "The GST begins", t: "A new 10% goods and services tax.", on: { homes: 1, inflation: 1, housing: 2, consumers: 2, businesses: 2, hhdi: 2, taxShare: 1, taxKinds: 1, taxWedge: 1 },
    for: { taxShare: { t: "The GST came with income tax cuts: tax was 30.4% of GDP in 2000–01, its highest, and 28.8% in 2001–02." },
      taxKinds: { t: "Goods and services taxes rose from 7.8% of GDP in 1999–2000 to 8.8% in 2001–02, while income taxes fell from 17.8% to 16.2%." },
      taxWedge: { t: "Income tax cuts came with the GST: a single average worker’s tax wedge fell from 31.0% of labour cost in 2000 to 27.6% in 2001." },
      homes: { t: "Building was brought forward to beat the tax, then slumped: completions fell to about 123,000 in 2001, or 6.3 per 1,000 residents." }, inflation: { t: "The new 10% tax added a one-off jump: annual inflation was about 6% for a year." },
      housing: { t: "Building was brought forward to beat the tax, then slumped: completions fell to about 123,000 in 2001 and the ratio jumped." },
      hhdi: { t: "The tax raised prices, while income tax cuts and higher payments came with it." } } },
  { d: "2000-07-01", s: "First home grant", l: "The First Home Owner Grant begins", t: "A grant for first buyers began with the GST. Real prices rose by nearly half from mid-2000 to the end of 2003.", on: { hpReal: 2 } },
  { d: "2006-09-30", s: "New count", l: "The ABS changes how it counts migrants", t: "Arrivals now count after 12 months in any 16, which raises net migration and so people added per new home.", on: { housing: 2 } },
  { d: "2007-01-01", s: "Resources boom", l: "The resources boom draws migrants", t: "Net migration climbed to about 316,000 in 2008, then a record.", on: { homes: 1, population: 1, housing: 1 },
    for: { homes: { t: "Migration surged while completions stayed near 145,000 to 155,000 a year. The faster-growing population is much of why homes per person run low through the Rudd–Gillard–Rudd years, 6.8 per 1,000 on average." }, housing: { t: "Net migration climbed to a then-record 316,000 in 2008 while completions stayed near 145,000. It began under Howard and is much of why the Rudd–Gillard–Rudd years run high." } } },
  { d: "2008-09-15", s: "GFC", l: "Global financial crisis", t: "Lehman Brothers failed and credit froze worldwide.", on: { hpIncomes: 2, hpReal: 1, hpCountries: 1, compare: 1, homes: 2, housing: 1, consumers: 1, businesses: 1, inflation: 2, jobs: 1, gdppc: 1, gini: 1, taxShare: 1, taxKinds: 1, taxAbroad: 1, taxWedgeAbroad: 2, debtLong: 1, debtRecent: 1, debtAbroad: 1, debtNetAbroad: 1, spendLong: 1, spendRecent: 1, spendAbroad: 1, spendFederal: 1 },
    for: { spendFederal: { t: "Stimulus took federal payments from 23.0% of GDP in 2007–08 to 25.7% in 2009–10." },
      spendLong: { t: "Stimulus took spending from 33.6% of GDP in 2007 to 37.2% in 2010." },
      spendRecent: { t: "Stimulus took spending from 34.2% of GDP in 2007 to 37.6% in 2009, against 38.3% to 43.9% across advanced economies." },
      spendAbroad: { t: "From 2007 to 2009 spending rose from 34.2% to 37.6% of GDP in Australia, 37.0% to 40.3% in New Zealand, 34.6% to 41.4% in the US and 38.5% to 44.3% in the UK." },
      debtLong: { t: "Stimulus spending and falling tax took debt from 9.7% of GDP in 2007, its lowest since 1863, to 24.0% in 2011." },
      debtRecent: { t: "Gross debt went from 9.6% of GDP in 2007 to 27.4% in 2012. Net debt went from −7.2%, with more financial assets than debt, to 13.7%." },
      debtAbroad: { t: "From 2007 to 2012 gross debt rose from 9.6% to 27.4% of GDP in Australia, 16.3% to 35.7% in New Zealand, 65.0% to 103.7% in the US and 43.1% to 84.0% in the UK." },
      debtNetAbroad: { t: "From 2007 to 2012 net debt rose from −7.2% to 13.7% of GDP in Australia, −0.7% to 8.5% in New Zealand, 44.1% to 77.8% in the US and 38.0% to 75.6% in the UK." }, taxShare: { t: "Company and personal income tax fell away: tax dropped from 29.4% of GDP in 2007–08 to 25.1% in 2010–11, against 32.9% to 31.5% across the OECD from 2007 to 2010." },
      taxKinds: { t: "Income taxes fell from 17.5% of GDP in 2007–08 to 14.3% in 2010–11; goods and services taxes fell from 7.9% to 7.2%." },
      taxWedgeAbroad: { t: "A single average worker’s tax wedge barely moved in Australia (27.7% of labour cost in 2007, 26.8% in 2010), the US (30.9% to 30.8%) and the UK (34.1% to 32.6%), and fell from 21.1% to 17.0% in New Zealand." },
      taxAbroad: { t: "From 2007 to 2010 tax fell from 29.4% to 25.1% of GDP in Australia, 33.9% to 30.2% in New Zealand, 26.7% to 23.4% in the US and 33.0% to 32.0% in the UK." }, hpReal: { t: "Real prices fell 7% from March 2008 to March 2009, and were past their old level by mid-2010." }, hpCountries: { t: "From late 2007 to early 2009 real prices fell 21% in the UK, 20% in the US, 13% in New Zealand and 8% in Canada and Australia." },
      compare: { t: "US approvals per 1,000 residents fell from 6.1 in 2006 to 1.9 in 2009, and New Zealand’s from 6.2 to 3.4. Australia’s were back to 8.2 by 2010." },
      homes: { t: "Credit tightened, and completions stayed flat as the population grew quickly: 6.7 per 1,000 residents in 2009." }, housing: { t: "Credit tightened and completions stayed flat just as migration peaked: 3.2 people were added per home completed in 2008." },
      inflation: { t: "Inflation fell from about 5% to near 1% in 2009." },
      jobs: { t: "Unemployment rose from about 4% to near 6%, far short of past recessions." } } },
  { d: "2008-12-08", s: "Stimulus payments", l: "GFC stimulus payments", t: "One-off government payments, from December 2008 and again in 2009, lifted household income.", on: { hhdi: 1 } },
  { d: "2009-02-03", s: "Social housing", l: "Stimulus money for social housing", t: "The GFC stimulus paid for new social housing. The public sector’s share of completions rose from 2% in the year to June 2009 to 8.5% two years later.", on: { mix: 1 } },
  { d: "2012-01-01", s: "Boom, 2nd wave", l: "Migration rises again", t: "Net migration was back near 240,000 in 2012, with completions still about 145,000.", on: { housing: 2 } },
  { d: "2013-01-01", s: "Mining slows", l: "The mining investment boom ebbs", t: "Unemployment drifted up to about 6% by 2014.", on: { jobs: 2 } },
  { d: "2014-05-13", s: "2014 Budget", l: "The 2014 federal Budget", t: "Confidence fell around the Abbott government’s first budget and its cuts.", on: { consumers: 2 } },
  { d: "2014-07-01", s: "Apartment boom", l: "The apartment-led building boom", t: "Completions climbed from about 150,000 to a record 221,000 in the year to March 2017, so the ratio fell although migration stayed high. With COVID, it is why the Abbott–Turnbull–Morrison years sit low.", on: { mix: 1, homes: 1, housing: 1 }, for: { mix: { t: "Apartments reached about 36% of approvals in the year to September 2015, the highest on the chart." },
      homes: { t: "Completions climbed to a record 221,000 in the year to March 2017, 8.7 per 1,000 residents by late 2016. Even so, the Abbott–Turnbull–Morrison years average 7.8, below the long-run figure." } } },

  /* ---------- 2020 on ---------- */
  { d: "2017-12-01", s: "2017–19 fall", l: "Prices turn down", t: "Real prices fell 11% from December 2017 to June 2019.", on: { hpReal: 2 } },
  { d: "2020-03-20", s: "COVID-19", l: "COVID-19: borders close", t: "Australia closed its borders and locked down.", on: { hpIncomes: 1, hpReal: 1, hpCountries: 1, compare: 1, homes: 1, population: 1, housing: 1, consumers: 1, businesses: 1, jobs: 1, gdppc: 1, prod: 1, earn: 1, debtLong: 1, debtRecent: 1, debtAbroad: 1, debtNetAbroad: 1, spendLong: 1, spendRecent: 1, spendAbroad: 1, spendFederal: 1 },
    for: { spendFederal: { t: "JobKeeper and other lockdown support took federal payments from 24.4% of GDP in 2018–19 to 31.2% in 2020–21, the most on the Budget’s record." },
      spendLong: { t: "JobKeeper and other lockdown support took spending from 38.9% of GDP in 2019 to 44.4% in 2020, the peak since 1960." },
      spendRecent: { t: "JobKeeper and other lockdown support took spending from 38.7% of GDP in 2019 to 44.3% in 2020." },
      spendAbroad: { t: "From 2019 to 2020 spending rose from 38.7% to 44.3% of GDP in Australia, 38.8% to 41.9% in New Zealand, 35.8% to 44.7% in the US and 38.1% to 49.1% in the UK." },
      debtLong: { t: "Lockdown support and lost tax took debt from 46.7% of GDP in 2019 to 57.1% in 2020." },
      debtRecent: { t: "Gross debt jumped from 46.5% of GDP in 2019 to 56.9% in 2020, and net debt from 27.8% to 36.0%." },
      debtAbroad: { t: "From 2019 to 2020 gross debt rose from 46.5% to 56.9% of GDP in Australia, 31.8% to 43.2% in New Zealand, 108.8% to 132.6% in the US and 84.5% to 104.4% in the UK." },
      debtNetAbroad: { t: "From 2019 to 2020 net debt rose from 27.8% to 36.0% of GDP in Australia, 6.9% to 10.3% in New Zealand, 81.6% to 96.0% in the US and 74.8% to 91.9% in the UK." },
      hpReal: { t: "Real prices rose 23% from September 2020 to March 2022." }, hpCountries: { t: "From late 2019 to late 2021 real prices rose 36% in New Zealand, 23% in Australia, 18% in the US, 17% in Canada and 8% in the UK." },
      compare: { t: "Building was approved faster in the next year or so: in 2021, 8.9 homes per 1,000 residents in Australia, 9.6 in New Zealand and 5.2 in the US." },
      homes: { t: "Building carried on through lockdowns, with completions near 180,000 in 2020, while borders closed." }, population: { t: "Borders closed: net migration was negative, about −85,000 in the year to June 2021." },
      housing: { t: "Borders closed while building carried on: people added per home completed fell to about 0.1 in the year to March 2021." },
      jobs: { t: "Lockdowns lifted unemployment above 7%; JobKeeper kept many people counted as employed." },
      gdppc: { t: "Lockdowns brought the sharpest fall on the chart, about 7% over a year." },
      prod: { t: "Lockdowns cut hours most in less productive work, which lifted the average for a time." },
      earn: { t: "Lower-paid jobs went first, which lifted average earnings without anyone’s pay rising." } } },
  { d: "2020-04-01", s: "COVID payments", l: "JobKeeper and the higher JobSeeker", t: "Government payments lifted household income during lockdowns.", on: { hhdi: 1, gini: 2 },
    for: { gini: { t: "Temporary payments raised the incomes of many households on the least." } } },
  { d: "2020-04-06", s: "Free childcare", l: "Free childcare and cheap petrol", t: "With childcare free for a time and petrol cheap, annual inflation was −0.3% in June 2020.", on: { inflation: 1 } },
  { d: "2020-06-04", s: "HomeBuilder", l: "HomeBuilder grants begin", t: "Grants for building and renovating: approvals rose to about 228,000 in 2021.", on: { homes: 2, housing: 2 }, for: { homes: { t: "Grants for building and renovating: approvals rose to 8.9 per 1,000 residents in 2021, but completions did not rise with them." } } },
  { d: "2022-02-21", s: "Borders reopen", l: "Borders fully reopen", t: "Migration rebounded.", on: { homes: 2, population: 1, housing: 1, jobs: 2 },
    for: { homes: { t: "Migration rebounded to a record while completions stayed near 175,000." }, population: { t: "Net migration rebounded to a record 556,000 in the year to September 2023." },
      housing: { t: "Migration rebounded to a record 556,000 while completions stayed near 175,000, taking the ratio to its highest on the chart, 3.8 in the year to September 2023." },
      jobs: { t: "As the economy reopened, unemployment fell to about 3.4%, the lowest on the chart." } } },
  { d: "2022-02-24", s: "Ukraine war", l: "Russia invades Ukraine", t: "Energy prices jumped on top of pandemic supply snags; inflation neared 8% by December.", on: { inflation: 1 } },
  { d: "2022-05-03", s: "Rate rises", l: "The Reserve Bank starts raising rates", t: "The first rise from the pandemic’s 0.1% cash rate; more followed into 2023.", on: { hpIncomes: 1, hpReal: 1, hpCountries: 2, consumers: 1, businesses: 2, hhdi: 1, earn: 1 },
    for: { hpReal: { t: "Real prices fell 12% from March 2022 to March 2023, then climbed back to a record by March 2026." }, hpCountries: { t: "From late 2021 to early 2023 real prices fell 20% in New Zealand, 12% in Australia, 11% in Canada and 5% in the UK, and barely moved in the US." },
      hhdi: { t: "Higher mortgage interest, with high inflation, cut real income per person." },
      earn: { s: "Inflation surge", l: "Prices outrun pay", t: "Inflation ran well ahead of wage rises, so real earnings fell." } } },
  { d: "2023-03-31", s: "Builder failures", l: "Builders fail as costs jump", t: "Porter Davis and other builders collapsed after costs surged; completions stayed near 175,000.", on: { homes: 1, housing: 2 }, for: { homes: { t: "Porter Davis and other builders collapsed after costs surged. Completions stayed near 175,000 as the population grew, and by 2025 were at a record low per person, 6.2 per 1,000." } } },
  { d: "2023-11-01", s: "Incentives rise", l: "Bulk-billing incentives increase", t: "GP bulk-billing incentives increased for children under 16 and Commonwealth concession card holders.", on: { bulkBilling: 1 } },
  { d: "2024-07-01", s: "Power rebates", l: "Electricity rebates", t: "Government energy bill rebates held down measured inflation for a time.", on: { inflation: 2 } },
  { d: "2025-11-01", s: "Incentives expand", l: "Bulk-billing incentives expand", t: "GP bulk-billing incentives became available for all Medicare-eligible patients, and the Bulk Billing Practice Incentive Program began.", on: { bulkBilling: 1 } },
  { d: "2026-05-12", s: "CGT changes", l: "The 2026 Budget changes the discount", t: "The Budget set out replacing the 50% capital gains discount with an allowance for inflation and a 30% minimum tax, from July 2027. Investors in new homes may choose either.", on: { hpIncomes: 2, hpReal: 2 } },
];

/* the main site's own events, by date, and the charts that mark them */
export const SITE_EVENTS = {
  "2026-03-02": { consumers: 1, businesses: 1, inflation: 1 },
  "2026-05-12": { consumers: 2, businesses: 2 },
  "2026-09-29": { consumers: 1, businesses: 1, hhdi: 2, housing: 2, homes: 2, jobs: 2 },
  "2026-11-03": { consumers: 1, businesses: 1, jobs: 2 },
};

/* one list per chart: [{ d, s, l, t, rank }], oldest first */
export const ECON_CHARTS = ["consumers", "businesses", "inflation", "jobs", "hhdi", "earn", "gdppc", "prod", "gini", "population", "housing", "homes", "mix", "compare", "hpIncomes", "hpReal", "hpCountries", "taxShare", "taxKinds", "taxAbroad", "taxWedge", "taxWedgeAbroad", "spendLong", "spendRecent", "spendAbroad", "spendFederal", "debtLong", "debtRecent", "debtAbroad", "debtNetAbroad", "bulkBilling"];
export function econEvents(site) {
  const own = Object.entries(SITE_EVENTS).map(([d, on]) => {
    const e = site.find((q) => q.d === d);
    if (!e) throw new Error("economy events: the site has no event on " + d);
    return { d, s: e.s, l: e.l, t: e.t, on };
  });
  const all = ECON_EVENTS.concat(own).sort((a, b) => a.d.localeCompare(b.d));
  return Object.fromEntries(ECON_CHARTS.map((c) => [c, all.filter((e) => e.on[c])
    .map((e) => { const o = (e.for && e.for[c]) || {}; return { d: e.d, s: o.s || e.s, l: o.l || e.l, t: o.t || e.t, rank: e.on[c] }; })]));
}
