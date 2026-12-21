/* A finger's drag on a touch page, one step at a time, for the tests of the one-panel pages (404, contact).
   Returns where the page was under the finger (held) and where it came to rest after the finger lifted (rest).
   Each stage waits for the page rather than for a set time: one quick synthetic flick, read soon after, came back
   as 0px on GitHub's runner. */
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export async function dragPage(page, distance) {
  const { width, height } = page.viewport(), x = Math.round(width / 2), from = Math.round(height * (distance > 0 ? 0.85 : 0.25));
  const touch = await page.createCDPSession(), y = () => page.evaluate(() => scrollY);
  const still = async (quiet) => { let at = await y(), since = Date.now(); while (Date.now() - since < quiet) { await wait(50); const now = await y(); if (now !== at) { at = now; since = Date.now(); } } return at; };
  const send = (type, at) => touch.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y: at }] });
  const start = await y(), STEPS = 10;
  await send("touchStart", from);
  for (let i = 1; i <= STEPS; i++) { await send("touchMove", Math.round(from - distance * i / STEPS)); await wait(20); }
  await page.waitForFunction((was) => scrollY !== was, { timeout: 5000 }, start).catch(() => {});
  const held = await still(200);
  await send("touchEnd");
  const rest = await still(700);
  await touch.detach();
  return { start, held, rest, end: await page.evaluate(() => document.documentElement.scrollHeight - innerHeight) };
}
