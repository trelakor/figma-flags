// Writes the pages people read from flags.json and changes.json: a page
// per area under flags/, CHANGELOG.md, and the counts in README.md

import fs from "node:fs/promises";
import path from "node:path";
import { AREAS, ROOT, load } from "./lib/catalog.mjs";

const DIR = path.join(ROOT, "flags");
const cell = (text) => String(text ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ");

/** Why a description isn't certain, from what it was written from. Ligma's settings say the same */
function uncertainty(flag) {
  if (flag.basis === "name") return "Guessed from its name: it's read outside Figma's web app, by its servers or other apps";
  if (flag.confidence === "low" && flag.basis === "engine") return "Guessed from its name: only Figma's canvas engine reads it, which shows nothing more";
  if (flag.confidence === "low") return "Guessed from its name: Figma's code reads it without showing what it does";
  if (flag.confidence === "medium") return "Likely: Figma's code points to this without fully showing it";
  return null;
}

function describe(flag) {
  if (!flag.title) return { title: "*Not described yet*", description: "" };
  const why = uncertainty(flag);
  return { title: cell(flag.title), description: cell(flag.description) + (why ? ` *(${why.replace(/^./, (char) => char.toLowerCase())})*` : "") };
}

function table(names, catalog, { removed = false } = {}) {
  const head = removed
    ? "| Flag | Title | What it did | Removed |\n| --- | --- | --- | --- |"
    : "| Flag | Title | What it does |\n| --- | --- | --- |";
  const rows = names.map((name) => {
    const flag = catalog.flags[name];
    const { title, description } = describe(flag);
    const row = `| <a id="${name}"></a>\`${name}\` | ${title} | ${description} |`;
    return removed ? `${row} ${flag.removed} |` : row;
  });
  return `${head}\n${rows.join("\n")}`;
}

const areaOf = (flag) => flag.area ?? "other";

async function renderAreas(catalog) {
  await fs.mkdir(DIR, { recursive: true });
  const active = Object.keys(catalog.flags).filter((name) => !catalog.flags[name].removed).sort();
  const removed = Object.keys(catalog.flags).filter((name) => catalog.flags[name].removed).sort();
  const index = [];
  for (const area of AREAS) {
    const names = active.filter((name) => areaOf(catalog.flags[name]) === area.id);
    const file = `${area.id}.md`;
    index.push({ area, count: names.length, file });
    await fs.writeFile(
      path.join(DIR, file),
      `# ${area.name}\n\n${names.length} flags.\n\n${table(names, catalog)}\n`,
    );
  }
  await fs.writeFile(
    path.join(DIR, "removed.md"),
    `# Removed flags\n\nFlags Figma stopped sending, kept as they were last described.\n\n${removed.length ? table(removed, catalog, { removed: true }) : "None yet."}\n`,
  );
  return { index, active: active.length, removed: removed.length };
}

const CHANGE_NAMES = {
  added: "Added",
  removed: "Removed",
  returned: "Back",
};

async function renderChangelog(catalog) {
  let changes = [];
  try {
    changes = JSON.parse(await fs.readFile(path.join(ROOT, "changes.json"), "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  const dates = [...new Set(changes.map((change) => change.date))].sort().reverse();
  const sections = dates.map((date) => {
    const day = changes.filter((change) => change.date === date);
    const parts = [`## ${date}`];
    const start = day.find((change) => change.change === "start");
    if (start) parts.push(`Tracking began with ${start.count} flags.`);
    for (const [kind, heading] of Object.entries(CHANGE_NAMES)) {
      const names = [...new Set(day.filter((change) => change.change === kind).map((change) => change.name))].sort();
      if (!names.length) continue;
      const lines = names.map((name) => {
        const flag = catalog.flags[name];
        const page = flag?.removed ? "removed" : areaOf(flag ?? {});
        const title = flag?.title ? `: ${flag.title}` : "";
        return `- [\`${name}\`](flags/${page}.md#${name})${title}`;
      });
      parts.push(`### ${heading} (${names.length})\n\n${lines.join("\n")}`);
    }
    return parts.join("\n\n");
  });
  await fs.writeFile(path.join(ROOT, "CHANGELOG.md"), `# Changes\n\nWhat changed in the flags Figma sends, newest first, as seen every few hours.\n\n${sections.join("\n\n")}\n`);
}

async function renderReadme(catalog, { index, active, removed }) {
  const file = path.join(ROOT, "README.md");
  const readme = await fs.readFile(file, "utf8");
  const described = Object.values(catalog.flags).filter((flag) => !flag.removed && flag.title).length;
  const rows = index.map(({ area, count, file: page }) => `| [${area.name}](flags/${page}) | ${count} |`);
  const block = [
    "<!-- counts -->",
    `${active} flags Figma sends now, ${described} of them described, and ${removed} it has stopped sending ([removed](flags/removed.md)). Last change ${catalog.updated ?? "not yet"}.`,
    "",
    "| Area | Flags |",
    "| --- | --- |",
    ...rows,
    "<!-- /counts -->",
  ].join("\n");
  await fs.writeFile(file, readme.replace(/<!-- counts -->[\s\S]*?<!-- \/counts -->/, block));
}

const catalog = await load();
const areas = await renderAreas(catalog);
await renderChangelog(catalog);
await renderReadme(catalog, areas);
console.log(`Rendered ${areas.active} flags`);
