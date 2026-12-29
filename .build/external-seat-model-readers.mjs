import { clean, groups, linesAfter, stat } from "./external-seat-model-lib.mjs";
import { readPoliwaveProjection } from "./poliwave-api.mjs";

const row = (label, seats, range) => ({ label, seats, ...(range ? { range } : {}) });
const range = (s) => s.match(/[\d.]+/g).map(Number);
const result = (statistics, extra = {}) => ({ statistics: Array.isArray(statistics) ? statistics : [statistics], ...extra });
const one = (type, rows, options) => result(stat(type, rows, options));

function textRows(text, start, end, re) {
  return [...groups(text, start, end).matchAll(re)].map((m) => row(m[1], m[2]));
}

export const SOURCES = [
  {
    id: "swing-is-on", name: "The Swing Is On", model: "current",
    url: "https://theswingison.com/fed28", mode: "browser",
    read(text) {
      const rows = linesAfter(text, "AVERAGE\nSEAT LEADER");
      const parsed = [];
      for (let i = 0; i < rows.length; i += 4) {
        if (!/^[A-Za-z ]+$/.test(rows[i] || "")) break;
        parsed.push({ label: rows[i], average: rows[i + 1], range: rows[i + 2], leader: rows[i + 3] });
      }
      if (parsed.length !== 5) throw new Error(`expected five party rows, got ${parsed.length}`);
      return result([
        stat("average", parsed.map((r) => row(r.label, r.average, range(r.range)))),
        stat("seatLeader", parsed.map((r) => row(r.label, r.leader))),
      ], {
        periodLabel: text.match(/Polling average on ([^\n]+)/)?.[1] || null,
        inputThrough: text.match(/Polling average on ([^\n]+)/)?.[1] || null,
      });
    },
  },
  ...["regular", "nowcast"].map((mode) => ({
    id: `aef-${mode}`, name: "Australian Election Forecasts", model: mode,
    url: `https://www.aeforecasts.com/forecast/2028fed/${mode}/`, mode: "browser",
    read(text) {
      const section = groups(text, "Seat Totals", "Formation of Government");
      const lines = section.split("\n").map(clean).filter(Boolean);
      const parsed = [];
      for (let i = 1; i < lines.length; i++) {
        if (/^[\d.]+$/.test(lines[i]) && /^[\d.]+$/.test(lines[i + 2] || "") && /^[\d.]+$/.test(lines[i + 4] || "") && lines[i + 1] === "-" && lines[i + 3] === "-" && /^[A-Za-z?–-]+$/.test(lines[i - 1])) {
          parsed.push(row(lines[i - 1], lines[i + 2], [lines[i], lines[i + 4]]));
        }
      }
      if (parsed.length < 5) throw new Error("AEF: incomplete seat-total table");
      return one("interval", parsed, { aliases: { "???": "OTH" }, partial: true });
    },
    publication: /Last updated at\s+([^\n]+)/,
  })),
  {
    id: "earth-elects", name: "Earth Elects", model: "current",
    url: "https://earthelects.com/australia/", mode: "browser",
    read(text) {
      const section = groups(text, "House of Representatives", "NATIONAL TPPS");
      const rows = [...section.matchAll(/([\d.]+)\s+([+-]?\d+)\s+(Greens|Independent|Labor|CSA|CA|Coalition|KAP|ONP|Other)\s+%/g)]
        .map((m) => row(m[3] === "CSA" ? "Community Strong Australia" : m[3], m[1]))
        .filter((r) => r.label !== "Other" || r.seats !== 0 || section.includes("Other\n%"));
      if (rows.length < 7 || rows.length > 9) throw new Error("Earth Elects: incomplete national party cards");
      const projection = stat("projection", rows);
      const components = [...section.matchAll(/([\d.]+)\s+[+−–-]?\d+\s+(Liberal|LNP|CLP|Nationals)\s+%/g)]
        .map((m) => ({ label: m[2], seats: Number(m[1]) }));
      if (components.length === 4) projection.parties.find((p) => p.canonical === "LNP").components = components;
      return result(projection, {
        periodLabel: text.match(/Average last changed ([^:]+):/)?.[1] || null,
        publishedAt: text.match(/Average last changed (\d{1,2} [A-Za-z]+)/)?.[1] || null,
      });
    },
  },
  {
    id: "poliwave", name: "Poliwave", model: "current",
    url: "https://www.poliwave.com/au/gen/projection", mode: "licensed-api",
    apiUrl: "https://www.poliwave.com/api/v1/projections/au/gen",
    apiTokenEnv: "POLIWAVE_API_KEY",
    read(payload) {
      return readPoliwaveProjection(payload);
    },
  },
  {
    id: "auspoll-au", name: "AusPoll.au", model: "held-today",
    url: "https://auspoll.au/", mode: "browser", readyText: "This model (held today)",
    read(text) {
      const match = text.match(/This model \(held today\)\s+—\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/);
      if (!match) throw new Error("AusPoll.au: own held-today MRP comparison row not found");
      return one("projection", [
        row("Labor", match[1]), row("Coalition", match[2]), row("One Nation", match[3]), row("Greens", match[4]), row("IND+CA+KAP", match[5]),
      ], { aliases: { "IND+CA+KAP": "XBK" } });
    },
    publication: /Forecast last updated:\s*([^\n]+)/,
  },
  {
    id: "global-election-simulator", name: "Global Election Simulator", model: "current",
    url: "https://globalelectionsimulator.com/australia/", mode: "browser",
    read(text) {
      const m = text.match(/What this sim actually reaches[\s\S]*?Labor\s+([\d.]+),\s*One Nation\s+([\d.]+),\s*the Coalition\s+([\d.]+),\s*the Greens\s+([\d.]+)\s+and\s+([\d.]+|eight|nine|ten|eleven|twelve)\s+others/i)
        || text.match(/Global Election Simulator[’']s official projection gives Labor\s+([\d.]+)\s+seats,\s*One Nation\s+([\d.]+),\s*the Coalition\s+([\d.]+),\s*the Greens\s+([\d.]+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+and other candidates\s+([\d.]+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)/i);
      if (!m) throw new Error("Global Election Simulator: published current-poll seat sentence not found");
      const seatCount = (value) => ({ one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 }[value] ?? value);
      return one("projection", [row("Labor", m[1]), row("One Nation", m[2]), row("Coalition", m[3]), row("Greens", seatCount(m[4])), row("Others", seatCount(m[5]))]);
    },
  },
  {
    id: "polling-forecast", name: "Polling Forecast", model: "nowcast",
    url: "https://www.pollingforecast.com/au", mode: "browser",
    read(text) {
      const m = text.match(/In seats[^:]*:\s*our projection gives it\s+([\d.]+),\s*Labor\s+([\d.]+),\s*the Coalition\s+([\d.]+),\s*independents\s+([\d.]+),\s*the Greens\s+([\d.]+)\s+and\s+Centre Alliance\s+([\d.]+)/i)
        || text.match(/One Nation would win\s+([\d.]+)\s+seats on our projection,\s*Labor\s+([\d.]+),\s*the Coalition\s+([\d.]+),\s*independents\s+([\d.]+),\s*the Greens\s+([\d.]+)\s+and\s+Centre Alliance\s+([\d.]+)/i);
      if (!m) throw new Error("Polling Forecast: national projection sentence not found");
      return result(stat("projection", [
        row("One Nation", m[1]), row("Labor", m[2]), row("Coalition", m[3]), row("Independents", m[4]), row("Greens", m[5]), row("Centre Alliance", m[6]),
      ]), { inputThrough: text.match(/Forecast updated[^\n]*latest poll (\d{1,2} [A-Za-z]+)/i)?.[1] || null });
    },
  },
  {
    id: "election-forecast-net", name: "Election Forecasts Australia", model: "current",
    url: "https://www.electionforecast.net/au/", mode: "browser",
    read(text) {
      const section = groups(text, "PARTY", "Two-Party Preferred");
      const labels = ["Labor", "Coalition", "One Nation", "Green", "Other"];
      const rows = labels.map((label) => {
        const match = section.match(new RegExp(`${label}\\s+([\\d.]+)\\s+[+-]?\\d+`));
        if (!match) throw new Error(`Election Forecast: missing ${label}`);
        return row(label, match[1]);
      });
      return one("projection", rows);
    },
  },
  {
    id: "on-the-margins", name: "On The Margins", model: "weekly",
    url: "https://onthemargins.au/federal.html", mode: "on-the-margins",
    read(text, context) {
      const averageSection = groups(text, "Average Change vs 2025 result", "Seats won in our single central count");
      const average = [...averageSection.matchAll(/(Labor|One Nation|Coalition|Independents|Greens|Others)\s+([\d.]+)\s+[+\u2212-][\d.]+/g)];
      if (average.length !== 6) throw new Error(`On the Margins: expected six average rows, got ${average.length}`);
      const centralSection = groups(text, "Seats Change vs 2025 result", "Lost to Gained from Projected");
      const central = [...centralSection.matchAll(/(Labor|One Nation|Coalition|Independents|Greens|Others)\s+(\d+)\s+[+\u2212-]?\d+/g)];
      if (central.length !== 6) throw new Error(`On the Margins: expected six central-count rows, got ${central.length}`);
      const stateRows = [...(context.stateTable || "").matchAll(/<tr data-summary-state="([A-Z]+)">([\s\S]*?)<\/tr>/g)];
      const expectedStates = ["NSW", "VIC", "QLD", "WA", "SA", "TAS", "ACT", "NT"];
      if (stateRows.map((match) => match[1]).join(",") !== expectedStates.join(",")) {
        throw new Error("On the Margins: expected eight state/territory favourite rows");
      }
      const labels = ["Labor", "One Nation", "Coalition", "Independents", "Greens", "Others"];
      const favoured = new Map(labels.map((label) => [label, 0]));
      for (const [, state, body] of stateRows) {
        const declared = Number(body.match(/<small>\((\d+)\)<\/small>/)?.[1]);
        const ariaLabel = body.match(/aria-label="([^"]+)"/)?.[1];
        if (!Number.isInteger(declared) || !ariaLabel) throw new Error(`On the Margins: incomplete ${state} favourite row`);
        let stateTotal = 0;
        const seen = new Set();
        for (const entry of ariaLabel.split(", ")) {
          const match = entry.match(/^(Labor|One Nation|Coalition|Independents|Greens|Others) (\d+)$/);
          if (!match || seen.has(match[1])) throw new Error(`On the Margins: unrecognised ${state} party structure`);
          seen.add(match[1]);
          stateTotal += Number(match[2]);
          favoured.set(match[1], favoured.get(match[1]) + Number(match[2]));
        }
        if (stateTotal !== declared) throw new Error(`On the Margins: ${state} favourites total ${stateTotal}, expected ${declared}`);
      }
      return result([
        stat("average", average.map((m) => row(m[1], m[2]))),
        stat("centralCount", central.map((m) => row(m[1], m[2]))),
        stat("favoured", labels.map((label) => row(label, favoured.get(label)))),
      ], { periodLabel: "Weekly" });
    },
    publication: /Federal 2027\/28\s+Weekly forecast · updated (\d{1,2} [A-Za-z]+)/,
  },
  {
    id: "australian-polls", name: "Australian Polls", model: "held-today",
    url: "https://australianpolls.com/federal/today/", mode: "plain",
    read(text) {
      const section = groups(text, "House of Representatives · 150 seats", "Seats changing hands");
      const rows = [];
      for (const label of ["Labor", "Liberal / LNP", "One Nation", "Nationals", "Independents & others", "Greens"]) {
        const m = section.match(new RegExp(`${label.replace("/", "\\/")}\\s+([\\d.]+)\\s+likely\\s+([\\d.]+)[–-]([\\d.]+)`));
        if (!m) throw new Error(`Australian Polls: missing ${label} row`);
        rows.push(row(label, m[1], [m[2], m[3]]));
      }
      if (process.env.MODEL_DEBUG === "australian-polls") console.log(JSON.stringify(rows));
      const combined = rows.filter((r) => /LNP|Nationals/.test(r.label));
      const coalition = row("Liberal–National Coalition", combined.reduce((s, r) => s + Number(r.seats), 0), [0, 1].map((i) => combined.reduce((s, r) => s + Number(r.range[i]), 0)));
      coalition.components = combined;
      return result(stat("estimate", [...rows.filter((r) => !/LNP|Nationals/.test(r.label)), coalition]), {
        inputThrough: text.match(/federal average uses the 10 most recent national polls \(currently [^)]+ to ([^)]+)\)/)?.[1] || null,
      });
    },
  },
  {
    id: "polls-down-under", name: "Polls Down Under", model: "2028-work-in-progress",
    url: "https://pollsdownunder.com/map/", mode: "browser",
    read(text) {
      const lines = text.split("\n").map(clean).filter(Boolean);
      const rows = [];
      for (const [label, canonical] of [["ALP", "ALP"], ["ONP", "ONP"], ["LNP", "LNP"], ["GRN", "GRN"], ["CSA", "CSA"], ["IND", "IND"]]) {
        const index = lines.indexOf(label);
        if (index < 0) throw new Error(`Polls Down Under: no ${label} card`);
        const median = Number(lines[index + 1]);
        const nearby = lines.slice(index + 1, index + 8).join("\n");
        const loHi = nearby.match(/range\s+(\d+)\D+(\d+)/);
        const favoured = nearby.match(/(\d+)\s+seats favou?red/);
        rows.push({ label, canonical, median, favoured: favoured?.[1], range: loHi ? [Number(loHi[1]), Number(loHi[2])] : null });
      }
      for (const [label, canonical] of [["Centre Alliance", "CA"], ["Katter's Australian Party", "KAP"]]) {
        const index = lines.indexOf(label);
        if (index < 0 || !/^[\d.]+$/.test(lines[index + 1] || "")) throw new Error(`Polls Down Under: missing ${label} total`);
        rows.push({ label, canonical, median: Number(lines[index + 1]) });
      }
      if (process.env.MODEL_DEBUG === "polls-down-under") console.log(JSON.stringify(rows));
      return result([
        stat("median", rows.map((r) => row(r.label, r.median, r.range)), { aliases: Object.fromEntries(rows.map((r) => [r.label, r.canonical])), partial: true }),
        stat("favoured", rows.filter((r) => r.favoured !== undefined).map((r) => row(r.label, r.favoured)), { aliases: Object.fromEntries(rows.map((r) => [r.label, r.canonical])), total: null, partial: true }),
      ]);
    },
  },
  {
    id: "two-seventy-one", name: "TwoSeventyOne", model: "election-day-forecast",
    url: "https://www.twoseventyone.com/auspol.html", mode: "browser",
    read(text) {
      const match = text.match(/PROJECTED SEATS\s+76 for majority\s+([\d.]+)\s+Labor\s+([\d.]+)\s+Coalition\s+Labor\s+([\d.]+)\s+Crossbench\s+([\d.]+)\s+Coalition\s+([\d.]+)/);
      if (!match || match[1] !== match[3] || match[2] !== match[5]) throw new Error("TwoSeventyOne: inconsistent national seat cards");
      return one("projection", [row("Labor", match[1]), row("Crossbench", match[4]), row("Coalition", match[2])]);
    },
    inputThrough: /Polls to ([^|\n]+)/,
  },
  {
    id: "stephen-oates", name: "Stephen Oates", model: "next-federal-election",
    url: "https://srepho.github.io/predictions/australia-next.html", mode: "plain-json",
    read(json) {
      const doc = json.payload || json;
      const table = doc.tables.find((t) => t.title === "Seats by party");
      if (!table) throw new Error("Stephen Oates: seat table missing");
      const get = (label, field) => {
        const row_ = table.rows.find((r) => r.party === label);
        if (!row_) throw new Error(`Stephen Oates: ${label} missing`);
        return { value: row_[field], row: row_ };
      };
      const names = ["Coalition", "Labor", "Independents", "Others (KAP, Centre Alliance)", "Greens"];
      const aliases = { "Others (KAP, Centre Alliance)": "OTH" };
      return result([
        stat("median", names.map((label) => row(label, get(label, "median").value, range(get(label, "range").value))), { aliases }),
        stat("mean", names.map((label) => row(label, get(label, "mean").value)), { aliases }),
      ], { inputThrough: doc.as_of || null });
    },
  },
  {
    id: "the-margin", name: "The Margin (Zane Balian)", model: "held-now",
    url: "https://margin.zanebalian.com/p/au", mode: "browser",
    read(text) {
      const section = groups(text, "76 for a majority", "SWING-O-METER");
      const labels = ["Greens", "Labor", "Independent", "Other", "Coalition"];
      const rows = labels.map((label) => {
        const match = section.match(new RegExp(`${label}\\s+([\\d.]+)\\s*(?:\\([-+]?\\d+\\))?`));
        if (!match) throw new Error(`The Margin: missing ${label}`);
        return row(label, match[1]);
      });
      return one("projection", rows);
    },
    publication: /Updated ([^\n]+)/,
    inputThrough: /newest (\d{4}-\d{2}-\d{2})/,
  },
  {
    id: "76-to-win", name: "76 to Win", model: "poll-average",
    url: "https://76towin.com.au/", mode: "publisher-engine", readyText: "Weighted average of polls to",
    read(payload) {
      const tally = payload.tally;
      const rows = [
        row("Labor", tally.ALP),
        row("Coalition", tally.LIB + tally.NAT),
        row("One Nation", tally.ON),
        row("Greens", tally.GRN),
        row("Independents", tally.IND),
        row("Other", tally.OTH),
      ];
      if (tally.KAP > 0) rows.push(row("Katter’s Australian Party", tally.KAP));
      if (tally.CA > 0) rows.push(row("Centre Alliance", tally.CA));
      const knownGroups = new Set(["ALP", "LIB", "NAT", "ON", "GRN", "IND", "OTH", "KAP", "CA"]);
      for (const code of Object.keys(tally)) {
        if (!knownGroups.has(code)) throw new Error(`76toWin: unmapped party group "${code}"`);
      }
      const projection = stat("projection", rows);
      projection.parties.find((p) => p.canonical === "LNP").components = [
        { label: "Liberal", seats: tally.LIB },
        { label: "Nationals", seats: tally.NAT },
      ];
      return result(projection, {
        inputThrough: payload.inputThrough,
        publishedAt: payload.publishedAt,
        proof: {
          method: "publisher-engine",
          scenario: "next / polls",
          base: "Next election boundaries",
          ...payload.sourceVersions,
        },
      });
    },
  },
  {
    id: "election-enjoyer", name: "Election Enjoyer", model: "current-polling",
    url: "https://electionenjoyer.com/australia/", mode: "browser",
    read(text) {
      const labels = ["Anthony Albanese", "Pauline Hanson", "Angus Taylor", "Larissa Waters"];
      const rows = labels.map((label) => {
        const match = text.match(new RegExp(`${label}\\s+([\\d.]+)\\s+SEATS`));
        if (!match) throw new Error(`Election Enjoyer: missing ${label} total`);
        return row(label === "Anthony Albanese" ? "Labor" : label === "Pauline Hanson" ? "One Nation" : label === "Larissa Waters" ? "Greens" : "Coalition", match[1]);
      });
      const kap = text.match(/Robbie Katter\s+KAP\s+([\d.]+)\s+SEATS/);
      if (kap) rows.push(row("Katter’s Australian Party", kap[1]));
      return one("projection", rows, { total: null, partial: true });
    },
    publication: /SCENARIO\s+Current polling\s+([^\n]+)/,
  },
  {
    id: "canberra-projector", name: "The Canberra Projector", model: "weighted-poll-average",
    url: "https://projector-series.neocities.org/australia-election-projector", mode: "browser",
    read(text) {
      const section = groups(text, "Seats by party", "Preference counts");
      const rows = [...section.matchAll(/(Labor|Coalition|One Nation|Independent \/ crossbench|Greens|Other)\s+([\d.]+)\s+[±+\-–]?\d+/g)]
        .map((m) => row(m[1], m[2]));
      if (rows.length !== 6) throw new Error(`Canberra Projector: expected six rows, got ${rows.length}`);
      return result(stat("projection", rows), { inputThrough: text.match(/WEIGHTED AGGREGATE · \d+ POLLS · LATEST (\d{4}-\d{2}-\d{2})/)?.[1] || null });
    },
  },
  {
    id: "civic-ballot", name: "CivicBallot", model: "current-poll-average",
    url: "https://civicballot.org/swing", mode: "browser", transport: "fetched-dom", preset: "civic",
    read(text) {
      const rows = ["Labor (ALP)", "Coalition", "Crossbench"].map((label) => {
        const match = text.match(new RegExp(`${label.replace(/[()]/g, "\\$&")}\\s+([\\d.]+)\\s+(?:seats|No change|[+−-]\\d+|held constant)`, "i"));
        if (!match) throw new Error(`CivicBallot: missing ${label}`);
        return row(label, match[1]);
      });
      if (!/Apply Polling Avg\s+\([^)]+\)/.test(text)) throw new Error("CivicBallot: polling-average preset missing");
      if (/0.0% \(Current Baseline\)/.test(text)) throw new Error("CivicBallot: capture is still the zero-swing baseline");
      return one("scenario", rows, { aliases: { "Labor (ALP)": "ALP", Crossbench: "XBK" } });
    },
  },
  {
    id: "parl-search", name: "ParlSearch", model: "current-poll-average",
    url: "https://parlsearch.net/explore/election-whatif?from=average", mode: "browser",
    read(text) {
      const section = groups(text, "Result", "Actual 2025 result:");
      const rows = ["Labor", "Greens", "Independents", "Others", "One Nation", "Coalition"].map((label) => {
        const match = section.match(new RegExp(`([\\d.]+)\\s+${label}(?:\\s|$)`));
        if (!match) throw new Error(`ParlSearch: missing ${label}`);
        return row(label, match[1]);
      });
      const input = text.match(/Polling average \(ours\), as at (\d{4}-\d{2}-\d{2})/);
      if (!input) throw new Error("ParlSearch: not on its published polling-average preset");
      return result(stat("scenario", rows), { inputThrough: input[1] });
    },
  },
  {
    id: "six-news", name: "6 News / AusPoll", model: "latest-federal-seat-estimate", maxAgeDays: 120,
    url: "https://x.com/AusPoll6", mode: "six-news",
    read(input, context) {
      const rows = context.ocrRows;
      if (!Array.isArray(rows)) throw new Error("6 News: no OCR evidence");
      const labels = ["LABOR", "LIBERAL/NATIONAL", "GREENS", "CENTRE ALLIANCE", "KATTER'S AUSTRALIAN", "ONE NATION", "INDEPENDENTS/OTHERS"];
      const parsed = labels.map((label) => {
        const labelRow = rows.find((r) => String(r.text).toUpperCase() === label);
        if (!labelRow) throw new Error(`6 News OCR: missing party label ${label}`);
        const near = (x, tolerance) => rows.filter((r) => Math.abs(r.y - labelRow.y) <= tolerance && Math.abs(r.x - x) < 0.07)
          .sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0];
        const central = near(0.56, 0.018);
        const interval = near(0.83, 0.02);
        if (!central || !/^[\d.]+$/.test(central.text)) throw new Error(`6 News OCR: missing central figure for ${label}`);
        if (!interval || !/^\d+\s*[-–]\s*\d+$/.test(interval.text)) throw new Error(`6 News OCR: missing range for ${label}`);
        return row(label, central.text, interval.text.split(/[-–]/).map(Number));
      });
      const statistics = stat("central", parsed, { aliases: { "INDEPENDENTS/OTHERS": "XOTH", "KATTER'S AUSTRALIAN": "KAP" } });
      return result(statistics, {
        url: context.originalUrl,
        publishedAt: context.publishedAt,
        periodLabel: context.periodLabel,
        proof: { post: context.originalUrl, image: context.image, imageSha256: context.imageSha256, ocr: context.ocrProof },
      });
    },
  },
  {
    id: "demosau-mrp", name: "DemosAU", model: "latest-mrp", maxAgeDays: 120,
    url: "https://demosau.com/", mode: "demosau",
    read(input, context) {
      const poll = context.poll;
      if (!poll?.seats?.p) throw new Error("DemosAU: no committed MRP seat projection");
      const rows = Object.entries(poll.seats.p).map(([label, value]) => {
        const out = row(label, value.est);
        if (value.lo != null && value.hi != null) out.range = [value.lo, value.hi];
        return out;
      });
      return result(stat("centralProjection", rows, { aliases: { labor: "ALP", onp: "ONP", lnp: "LNP" } }), {
        url: poll.methodUrl || poll.releaseUrl || "https://demosau.com/",
        publishedAt: poll.published || null,
        inputThrough: poll.date,
        periodLabel: `${poll.start || ""}${poll.start ? "–" : ""}${poll.date}`,
        proof: { committedMRP: true, methodUrl: poll.methodUrl },
      });
    },
  },
  {
    id: "redbridge-accent-mrp", name: "RedBridge/Accent Research", model: "latest-mrp", maxAgeDays: 120,
    url: "https://www.accent-research.com/projects/afr-redbridge-group-and-accent-research-federal-vote-intention-mrp", mode: "plain",
    read(text) {
      const match = text.match(/Coalition as the favourite in\s+([\d.]+)\s+seats,\s*Labor\s+in\s+([\d.]+)\s+and\s+One Nation\s+in\s+([\d.]+)/i);
      if (!match) throw new Error("RedBridge/Accent MRP: national favourite-party sentence missing");
      const rangeFor = (label) => {
        const m = text.match(new RegExp(`${label}\\s+between\\s+([\\d.]+)\\s+and\\s+([\\d.]+)`, "i"));
        return m && Number(m[1]) <= Number(m[2]) ? [Number(m[1]), Number(m[2])] : null;
      };
      const rows = [row("Coalition", match[1], rangeFor("Coalition")), row("Labor", match[2], rangeFor("Labor")), row("One Nation", match[3], rangeFor("One Nation"))];
      return result(stat("favoured", rows, { total: null, partial: true }), {
        inputThrough: text.match(/conducted between\s+[^.;]+?\band\s+(\d{1,2} [A-Za-z]+ \d{4})/i)?.[1] || null,
        publishedAt: text.match(/(\d{1,2} (?:January|February|March|April|May|June|July|August|September|October|November|December) \d{4})/)?.[1] || null,
      });
    },
  },
];

export const SOURCE_BY_ID = new Map(SOURCES.map((source) => [source.id, source]));
export const sourceSupportedOn = (source, platform) => source.mode !== "six-news" || platform === "darwin";
export const isNavigationTimeout = (error) => /^Navigation timeout/.test(error?.message || "");

export function readSource(source, input, context = {}) {
  const text = ["plain", "browser", "on-the-margins"].includes(source.mode) ? input : null;
  if (text !== null && !["string", "undefined"].includes(typeof text)) throw new Error(`${source.name}: text reader expects a string`);
  if (text?.includes("You need to enable JavaScript")) throw new Error(`${source.name}: JavaScript shell not rendered`);
  const meta = context && typeof context === "object" ? context : {};
  if (source.publication && typeof text === "string") meta.publishedAt = text.match(source.publication)?.[1] || null;
  if (source.inputThrough && typeof text === "string") meta.inputThrough = text.match(source.inputThrough)?.[1] || null;
  const result = source.read(input, meta);
  for (const key of ["publishedAt", "inputThrough"]) {
    if (result[key] == null && meta[key]) result[key] = meta[key];
  }
  return result;
}
