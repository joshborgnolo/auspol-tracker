/* The polls page answers a tap at once and draws the table just after, so a test that reads the table straight after a
   click or a choice would read the old one. A page passed through here waits, after each step, until the table has
   caught up (#list drops aria-busy). It does not wait for a past term still on its way: the list says so itself. */
export function settled(page) {
  const waitForFunction = page.waitForFunction.bind(page);
  const caughtUp = () => waitForFunction(() => !document.querySelector("#list")?.hasAttribute("aria-busy"));
  for (const step of ["click", "select", "$eval", "$$eval", "evaluate"]) {
    const run = page[step].bind(page);
    page[step] = async (...args) => { const got = await run(...args); await caughtUp(); return got; };
  }
  return page;
}
/* the polls page's fieldwork or publication date switch, turned to the date asked for if it isn't there already */
export async function sortBy(page, date) {
  await page.$eval("#sort-by", (b, date) => { if (!b.textContent.includes(date)) b.click(); }, date);
}
