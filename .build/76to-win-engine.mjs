const PARTS = [
  ["Parties", "https://76towin.com.au/js/parties.js?v=2"],
  ["ThreeWay", "https://76towin.com.au/js/threeway.js?v=10"],
  ["PollAvg", "https://76towin.com.au/js/pollavg.js?v=1"],
  ["Swing", "https://76towin.com.au/js/swing.js?v=18"],
];

export const WIN76_BASE = "https://76towin.com.au/data/swing.json?v=6";
export const WIN76_POLLS = "https://76towin.com.au/api/polls";
export const WIN76_DEPENDENCIES = PARTS;

export async function read76ToWin(page, { scripts, base, polls }) {
  if (!Array.isArray(scripts) || scripts.length !== PARTS.length) throw new Error("76toWin: incomplete model engine sources");
  scripts.forEach(([name, content]) => {
    if (typeof content !== "string" || content.includes("<!DOCTYPE") || !content.includes(name)) {
      throw new Error(`76toWin: unexpected ${name} engine response`);
    }
  });
  if (Object.keys(base?.seats || {}).length !== 150 || !base.fp || !base.flows) throw new Error("76toWin: invalid next-election model inputs");
  if (!Array.isArray(polls?.polls) || !polls.polls.length) throw new Error("76toWin: missing polling-average data");

  await page.setContent('<div id="external-model-76"></div>');
  for (const [, content] of scripts) await page.addScriptTag({ content });
  const tally = await page.evaluate(({ base, polls }) => {
    if (!window.Swing?.create) throw new Error("76toWin: the published calculator did not initialise");
    const model = window.Swing.create({ container: document.querySelector("#external-model-76"), onChange() {}, nameOf: (id) => id });
    model.load(2025, base, "polls", "next");
    model.setPolls(polls);
    const winners = model.result();
    if (!(winners instanceof Map) || winners.size !== 150) throw new Error("76toWin: incomplete 150-seat result");
    const counts = {};
    for (const party of winners.values()) counts[party] = (counts[party] || 0) + 1;
    return counts;
  }, { base, polls });
  const total = Object.values(tally).reduce((sum, n) => sum + n, 0);
  if (total !== 150 || Object.values(tally).some((n) => !Number.isFinite(n) || n < 0)) throw new Error("76toWin: invalid party seat totals");
  return tally;
}

export function isWin76PublicPayload(value) {
  return Boolean(value?.fp && value.flows && Object.keys(value.seats || {}).length === 150 && value.fp.COA !== undefined);
}
