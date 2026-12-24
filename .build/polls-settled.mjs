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
