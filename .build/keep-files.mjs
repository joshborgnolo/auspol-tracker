/* For a test that has to run a script which writes the repo: put the files back when the test ends,
   passed or failed. keepFiles(dir, match) remembers the files directly in `dir` whose name `match`
   accepts, restores any that change, and removes any of that kind that appear. */
import fs from "node:fs";
import path from "node:path";

export function keepFiles(dir, match = () => true) {
  const list = () => fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isFile() && match(e.name)).map((e) => path.join(dir, e.name));
  const before = new Map(list().map((f) => [f, fs.readFileSync(f)]));
  process.on("exit", () => {
    for (const f of list()) if (!before.has(f)) fs.rmSync(f);
    for (const [f, was] of before) if (!fs.existsSync(f) || !fs.readFileSync(f).equals(was)) fs.writeFileSync(f, was);
  });
}
