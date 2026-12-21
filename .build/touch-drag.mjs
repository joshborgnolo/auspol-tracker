/* A finger's pull on a one-panel touch page (404, contact), for their tests. bounce.js lifts #paint with the finger
   and springs it back; this drags a step at a time, notes how far the page was under the finger (held; `lift` is the
   part of that which was the pull and not the browser's scroll), then follows
   every frame after the finger lifts: the furthest it went (peak), frames that turned back down the page after that
   (wrongWay), and where everything came to rest. It waits for the page rather than for a set time. */
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export async function pullPage(page, distance, { steps = 10, gap = 20 } = {}) {
  const { width, height } = page.viewport(), x = Math.round(width / 2), from = Math.round(height * (distance > 0 ? 0.85 : 0.25));
  const touch = await page.createCDPSession();
  const send = (type, y) => touch.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
  await page.evaluate(() => {
    const paint = document.getElementById("paint"), log = (window.pullLog = { frames: [], on: true });
    const tick = () => { log.frames.push(-paint.getBoundingClientRect().top); if (log.on) requestAnimationFrame(tick); }; tick();
  });
  await send("touchStart", from);
  for (let i = 1; i <= steps; i++) { await send("touchMove", Math.round(from - distance * i / steps)); await wait(gap); }
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const held = await page.evaluate(() => { const f = pullLog.frames, at = f[f.length - 1]; pullLog.frames = [at]; return at; });
  const lift = await page.evaluate(() => -document.getElementById("paint").getBoundingClientRect().top - scrollY);
  await send("touchEnd");
  await page.waitForFunction(() => pullLog.frames.length > 5 && pullLog.frames.slice(-4).every((y) => Math.abs(y) < 0.05), { timeout: 6000 }).catch(() => {});
  await touch.detach();
  return page.evaluate(([held, lift]) => {
    pullLog.on = false;
    const f = pullLog.frames, peak = Math.max(...f), back = f.slice(f.indexOf(peak));
    return { held, lift, peak, rest: f[f.length - 1], wrongWay: back.filter((y, i) => i && y > back[i - 1] + 0.1).length, scrollY, range: document.documentElement.scrollHeight - innerHeight,
      furthest: parseFloat(getComputedStyle(document.getElementById("top")).getPropertyValue("--deep")), pulled: document.documentElement.classList.contains("pulled") };
  }, [held, lift]);
}
