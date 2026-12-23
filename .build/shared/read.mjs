// .build/shared/ holds what more than one design draws from: wording, events, styles and the scripts that
// work out figures in the page. A build imports a module here, or splices one export's text into a script
// as a plain declaration where the script says, for example, /*{{SPLICE:past-events:CYC_EVENTS}}*/
import fs from "node:fs";
import path from "node:path";

export const SHARED = import.meta.dirname;
export const sharedFile = (name) => path.join(SHARED, name);
export const readShared = (name) => fs.readFileSync(sharedFile(name), "utf8");

/* one export's declaration, "export" dropped: a const object or a function, closed at the left margin */
export function declaration(module, name) {
  const src = readShared(module + ".mjs"), m = new RegExp(`^export ((?:const|function) ${name}\\b[\\s\\S]*?\\n\\};?)$`, "m").exec(src);
  if (!m) throw new Error(`.build/shared/${module}.mjs has no ${name}`);
  return m[1];
}
export const spliceShared = (code) => code.replace(/\/\*\{\{SPLICE:([\w-]+):(\w+)\}\}\*\//g, (_, module, name) => declaration(module, name));

// the data step's source, its topics joined in the order they run with "export" dropped: for a check that reads the code itself
export function dataStepText() {
  const order = fs.readFileSync(path.join(SHARED, "..", "newtracker", "gen-data.mjs"), "utf8").matchAll(/^import "(\.\.\/data-step\/[\w-]+\.mjs)";/gm);
  const files = [...order].map((m) => path.join(SHARED, "..", "newtracker", m[1]));
  if (!files.length) throw new Error("gen-data.mjs lists no topic files");
  return files.map((f) => fs.readFileSync(f, "utf8").replace(/^export (?=const|let|function|async|class)/gm, "")).join("\n");
}

// the figures the build wrote for the pages, as a browser loads them: AUSPOL, whole
export function dataBundle() {
  const dir = path.join(SHARED, "..", "newtracker", "assets"), win = {};
  new Function("window", fs.readFileSync(path.join(dir, fs.readdirSync(dir).find((f) => /^9f09dca2-.*\.js$/.test(f))), "utf8"))(win);
  return win.AUSPOL;
}
