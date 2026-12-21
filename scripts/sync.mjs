// Reads the flags Figma sends now and records what changed in flags.json
// and changes.json: flags added, removed or back, and flags turned on or
// off for everyone signed out
//
//   node scripts/sync.mjs [--from file.json]
//
// `--from` reads `{ name: on }` from a file instead of figma.com, for tests

import fs from "node:fs/promises";
import path from "node:path";
import { ROOT, load, save, today, undescribed } from "./lib/catalog.mjs";
import { readPage } from "./lib/figma.mjs";

// Signed out, the sign-in page has every flag, with the values Figma
// gives everyone there
const PAGE = "/login";
const CHANGES = path.join(ROOT, "changes.json");

async function readChanges() {
  try {
    return JSON.parse(await fs.readFile(CHANGES, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return [];
  }
}

export async function sync({ from } = {}) {
  let flags;
  let release = null;
  if (from) {
    flags = JSON.parse(await fs.readFile(from, "utf8"));
  } else {
    ({ flags, release } = await readPage(PAGE));
  }
  // A page that lost its flags isn't every flag being removed
  if (Object.keys(flags).length < 100) throw new Error(`Only ${Object.keys(flags).length} flags on ${PAGE}`);

  const catalog = await load();
  const changes = await readChanges();
  const date = today();
  const first = Object.keys(catalog.flags).length === 0;
  const events = [];

  for (const [name, on] of Object.entries(flags)) {
    const flag = catalog.flags[name];
    if (!flag) {
      catalog.flags[name] = { title: null, description: null, area: null, default: on, added: date };
      if (!first) events.push({ date, name, change: "added" });
      continue;
    }
    if (flag.removed) {
      delete flag.removed;
      events.push({ date, name, change: "returned" });
    }
    if (flag.default !== on) {
      flag.default = on;
      events.push({ date, name, change: on ? "on" : "off" });
    }
  }
  for (const [name, flag] of Object.entries(catalog.flags)) {
    if (name in flags || flag.removed) continue;
    flag.removed = date;
    events.push({ date, name, change: "removed" });
  }
  if (first) events.push({ date, change: "start", count: Object.keys(flags).length });

  // Figma ships many times a day, so its release is only noted with a change
  if (events.length) {
    catalog.updated = date;
    catalog.release = release ?? catalog.release;
    await save(catalog);
    await fs.writeFile(CHANGES, `${JSON.stringify([...events, ...changes], null, 2)}\n`);
  }
  return { events, undescribed: undescribed(catalog) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const fromIndex = process.argv.indexOf("--from");
  const { events, undescribed: waiting } = await sync({ from: fromIndex > 0 ? process.argv[fromIndex + 1] : undefined });
  const counts = {};
  for (const event of events) counts[event.change] = (counts[event.change] ?? 0) + 1;
  const words = { start: "start tracking", added: "added", removed: "removed", returned: "back", on: "turned on", off: "turned off" };
  const summary = Object.entries(counts)
    .map(([change, count]) => (change === "start" ? words.start : `${count} ${words[change]}`))
    .join(", ");
  console.log(summary || "No changes");
  console.log(`${waiting.length} flags to describe`);
  if (process.env.GITHUB_OUTPUT) {
    await fs.appendFile(process.env.GITHUB_OUTPUT, `summary=${summary}\nundescribed=${waiting.length}\n`);
  }
}
