// Keeps one issue listing the flags still to describe, so they can be
// written by hand when Claude isn't set up or couldn't, and closes it once
// there are none. Run in GitHub Actions, with `gh` signed in

import { execFileSync } from "node:child_process";
import { load, undescribed } from "./lib/catalog.mjs";

const TITLE = "Flags waiting for a description";
const gh = (...args) => execFileSync("gh", args, { encoding: "utf8" }).trim();

const catalog = await load();
const waiting = undescribed(catalog).sort();
const open = JSON.parse(gh("issue", "list", "--state", "open", "--search", `in:title "${TITLE}"`, "--json", "number,title"))
  .find((issue) => issue.title === TITLE);

if (!waiting.length) {
  if (open) gh("issue", "close", String(open.number), "--comment", "Every flag has a description now");
  console.log("Nothing waiting");
} else {
  const shown = waiting.slice(0, 400);
  const body = [
    `${waiting.length} flags Figma sends have no title or description yet.`,
    "",
    "Add `ANTHROPIC_API_KEY` to this repository's Actions secrets to describe them from Figma's code on the next run, or write them into `flags.json` by hand with `\"source\": \"human\"`, which keeps them from being rewritten.",
    "",
    ...shown.map((name) => `- \`${name}\`${catalog.flags[name].default ? " (on signed out)" : ""}`),
    ...(waiting.length > shown.length ? ["", `And ${waiting.length - shown.length} more.`] : []),
  ].join("\n");
  if (open) gh("issue", "edit", String(open.number), "--body", body);
  else gh("issue", "create", "--title", TITLE, "--body", body);
  console.log(`${waiting.length} waiting`);
}
