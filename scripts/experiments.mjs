// Reads the experiments in Figma's editor's code and records what changed
// in flags.json and changes.json: experiments added, removed or back, and
// new parts of them. sync.mjs does the same for flags
//
//   node scripts/experiments.mjs

import fs from "node:fs/promises";
import path from "node:path";
import { ROOT, load, readChanges, save, today, undescribedExperiments, writeChanges } from "./lib/catalog.mjs";
import { editorExperiments } from "./lib/experiments.mjs";
import { PAGES, downloadEditor } from "./lib/figma.mjs";

/** Puts what's `found` into the catalog. Returns the changes, and whether any part is new. `complete` is whether all of the code was there */
export function record(catalog, found, { date, complete }) {
  const known = catalog.experiments;
  const first = Object.keys(known).length === 0;
  const active = Object.keys(known).filter((name) => !known[name].removed).length;
  // Code that lost its experiments isn't every experiment being removed
  if (Object.keys(found).length < Math.max(10, active / 2)) throw new Error(`Only ${Object.keys(found).length} experiments in Figma's code`);
  const events = [];
  let edited = false;
  for (const [name, { parts, defaults = {} }] of Object.entries(found)) {
    let experiment = known[name];
    if (!experiment) {
      experiment = known[name] = { title: null, description: null, area: null, parts: {}, added: date };
      if (!first) events.push({ date, name, change: "added", kind: "experiment" });
    } else if (experiment.removed) {
      delete experiment.removed;
      events.push({ date, name, change: "returned", kind: "experiment" });
    }
    for (const [part, type] of Object.entries(parts)) {
      const now = (experiment.parts[part] ??= {});
      const next = type ?? now.type ?? null;
      const fallback = defaults[part] ?? now.default;
      if (now.type === next && now.default === fallback) continue;
      now.type = next;
      if (fallback !== undefined) now.default = fallback;
      edited = true;
    }
    // One the code no longer reads, unless some of it is missing
    for (const part of complete ? Object.keys(experiment.parts) : []) {
      if (part in parts) continue;
      delete experiment.parts[part];
      edited = true;
    }
  }
  for (const [name, experiment] of Object.entries(known)) {
    if (!complete || name in found || experiment.removed) continue;
    experiment.removed = date;
    events.push({ date, name, change: "removed", kind: "experiment" });
  }
  if (first) events.push({ date, change: "start", kind: "experiment", count: Object.keys(found).length });
  return { events, edited };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const editor = await downloadEditor(PAGES, path.join(ROOT, ".cache", "editor"), { log: console.log });
  const found = await editorExperiments(editor);
  const catalog = await load();
  const date = today();
  const { events, edited } = record(catalog, found, { date, complete: !editor.missing });
  if (events.length || edited) {
    catalog.updated = date;
    await save(catalog);
    if (events.length) await writeChanges([...events, ...(await readChanges())]);
  }
  const count = (change) => events.filter((event) => event.change === change).length;
  const words = { added: "added", removed: "removed", returned: "back" };
  const parts = Object.keys(words).filter(count).map((change) => `${count(change)} ${words[change]}`);
  const summary = count("start") ? "start tracking experiments" : parts.length ? `experiments ${parts.join(", ")}` : "";
  const waiting = undescribedExperiments(catalog).length;
  console.log(summary || "No changes");
  console.log(`${waiting} experiments to describe`);
  if (process.env.GITHUB_OUTPUT) await fs.appendFile(process.env.GITHUB_OUTPUT, `summary=${summary}\nundescribed=${waiting}\n`);
}
