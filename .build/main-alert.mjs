/* main-alert.mjs – one GitHub issue that says what is broken on main, in place of
   an email a run (main-alert.yml).

   A test broken on main used to fail, and email, every later push: 104 of 200 runs
   to 1 Jan 2027. This reads the newest finished run of each workflow it is given,
   so it always says how things stand now: it opens the issue when something is red,
   rewrites it without a comment (so without an email) while that lasts, and closes
   it when all are green. Updaters are agent-repair's, which files its own issue
   when it can't fix one.

     node .build/main-alert.mjs tests site-check …     needs GH_TOKEN, GITHUB_REPOSITORY */
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

export const TITLE = "Main is broken";
const RED = new Set(["failure", "timed_out", "startup_failure"]);

/* runs newest first; a cancelled or skipped run says nothing either way */
export function standing(runs) {
  const told = runs.filter((r) => r.conclusion === "success" || RED.has(r.conclusion));
  if (!told.length || told[0].conclusion === "success") return null;
  const green = told.findIndex((r) => r.conclusion === "success");
  const red = green < 0 ? told : told.slice(0, green);
  return { latest: red[0], first: red.at(-1), count: red.length, more: green < 0 };
}

export function body(broken) {
  return ["These checks are failing on `main`. This issue rewrites itself as runs finish, and closes when all of them pass.", "",
    ...broken.map(({ name, latest, first, count, more }) =>
      `- **${name}**: failing since ${first.created_at.slice(0, 16).replace("T", " ")} UTC (${more ? "at least " : ""}${count} run${count === 1 ? "" : "s"}). [Latest run](${latest.html_url}), [${more ? "earliest seen" : "first failure"}](${first.html_url}) at ${first.head_sha.slice(0, 9)}.`),
  ].join("\n") + "\n";
}

export function decide(broken, issue) {
  if (broken.length) return !issue ? "open" : issue.body.trim().replaceAll("\r\n", "\n") === body(broken).trim() ? "leave" : "edit";
  return issue ? "close" : "leave";
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const repo = process.env.GITHUB_REPOSITORY, names = process.argv.slice(2);
  if (!repo || !names.length) throw new Error("usage: GITHUB_REPOSITORY=owner/repo node .build/main-alert.mjs <workflow> …");
  const gh = (args, input) => execFileSync("gh", args, { encoding: "utf8", input, maxBuffer: 1 << 26 });
  const broken = names.flatMap((name) => {
    const { workflow_runs } = JSON.parse(gh(["api", `repos/${repo}/actions/workflows/${name}.yml/runs?branch=main&status=completed&per_page=50`]));
    const s = standing(workflow_runs);
    return s ? [{ name, ...s }] : [];
  });
  // by label and exact title, from the list itself: search lags by minutes
  const issue = JSON.parse(gh(["issue", "list", "--repo", repo, "--state", "open", "--label", "ci-alert", "--limit", "100", "--json", "number,title,body"])).find((i) => i.title === TITLE);
  const act = decide(broken, issue);
  if (act === "open") gh(["issue", "create", "--repo", repo, "--title", TITLE, "--label", "ci-alert", "--body-file", "-"], body(broken));
  if (act === "edit") gh(["issue", "edit", String(issue.number), "--repo", repo, "--body-file", "-"], body(broken));
  if (act === "close") gh(["issue", "close", String(issue.number), "--repo", repo, "--comment", "Every check on `main` passes again."]);
  console.log(`main-alert: ${broken.length ? broken.map((b) => b.name).join(", ") + " red" : "all green"}; ${act}`);
}
