export const dawnOptionLabel=s=>/^(?:NSW|Vic|Qld|SA|WA|ACT\/NT\/Tas|TAFE|English|Gen\b|Millennials|Boomers|Silent)\b/.test(s)?s:s.charAt(0).toLowerCase()+s.slice(1);

/* the menus' words (the owner's list, Dec 2026): each group as it reads after "Among", then the short form a closed
   menu shows when its line can't hold that on a phone; the options' values stay the data's own labels */
export const GRP_WORDS = {"Labor voters":["Labor voters"],"Coalition voters":["Coalition voters"],"One Nation voters":["One Nation voters"],"Greens voters":["Greens voters"],"Gen Z":["Gen Zers"],"Gen X":["Gen Xers"],"18–34":["18–34s"],"35–54":["35–54s"],"55+":["over-55s"],
  "Own outright":["outright homeowners","outright owners"],"Mortgage":["mortgage holders"],"Renting":["renters"],
  "Inner metro":["inner-metro voters","inner metro"],"Outer metro":["outer-metro voters","outer metro"],"Provincial":["provincial voters","provincial"],"Rural":["rural voters"],
  "Full time":["full-time workers","full-timers"],"Part time":["part-time workers","part-timers"],"Retired":["retirees"],
  "Year 12 or less":["voters educated to Year 12 or below","Year 12 or below"],"TAFE or trade":["TAFE- or trade-qualified voters","TAFE or trade"],"University":["university graduates","uni graduates"],
  "NSW":["NSW voters","NSW"],"Vic":["Victorians","Victoria"],"Qld":["Queenslanders","Queensland"],"SA":["South Australians","SA"],"WA":["Western Australians","WA"],
  "ACT/NT/Tas":["ACT/NT/Tas voters","ACT/NT/Tas"],"Non-NSW/Vic/Qld":["non-NSW/Vic/Qld voters","non-NSW/Vic/Qld"],
  "English only":["voters who speak only English at home","English-only speakers|English only"],"Other language":["voters who speak another language at home","other-language speakers|other language"],
  "Lower earners (bottom 50%)":["lower-income earners (bottom 50%)","lower earners"],"Higher earners (top 15%)":["higher-income earners (top 15%)","higher earners"]};
export const GRP_HEADS = {"Age group":"Age","Housing tenure":"Housing","Home":"Housing","Seat type":"Rurality","Work status":"Employment","State/territory":"State/territory","State or territory":"State/territory","Language at home":"Language"};
export const grpName = g => (GRP_WORDS[g] || [dawnOptionLabel(g)])[0];
