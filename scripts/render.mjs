// Writes the pages people read from flags.json and changes.json: a page
// per area and one of experiments under flags/, CHANGELOG.md, and the
// counts in README.md

import fs from "node:fs/promises";
import path from "node:path";
import { AREAS, ROOT, activeExperiments, load, ownParts, readChanges } from "./lib/catalog.mjs";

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

const experimentRow = (name, entry, last, more = "") => {
  const { title, description } = describe(entry);
  return `| <a id="${name}"></a>\`${name}\` | ${title} | ${description}${more} | ${last} |`;
};

/** A part's versions, after what's said of it */
const versions = ({ options }) => (options?.length ? `<br>Versions: ${options.map(({ value, title }) => `\`${cell(value)}\` (${cell(title)})`).join(", ")}` : "");

/** An experiment's row, then one for each part with its own switch, named as Ligma does */
function experimentRows(name, experiment, last) {
  const row = (key, entry, part) => experimentRow(key, entry, last, versions(part));
  const parts = ownParts(experiment).filter((part) => part !== "enabled");
  return [
    row(name, experiment, experiment.parts.enabled ?? {}),
    ...parts.map((part) => row(`${name}.${part}`, { ...experiment, ...experiment.parts[part], title: experiment.parts[part].title }, experiment.parts[part])),
  ];
}

async function renderExperiments(catalog) {
  const active = activeExperiments(catalog).sort();
  const removed = Object.keys(catalog.experiments).filter((name) => catalog.experiments[name].removed).sort();
  const areaName = (experiment) => AREAS.find((area) => area.id === areaOf(experiment)).name;
  const rows = (names, last) => names.flatMap((name) => experimentRows(name, catalog.experiments[name], last(catalog.experiments[name]))).join("\n");
  const sections = [
    "# Experiments",
    `${active.length} experiments. These are Figma's A/B tests, which give some accounts what's described and leave the rest as they are. A name with a dot is one part of the experiment above it.`,
    `| Experiment | Title | What it tries | Area |\n| --- | --- | --- | --- |\n${rows(active, areaName)}`,
  ];
  if (removed.length) {
    sections.push(
      "## Removed",
      "Experiments Figma's code stopped reading, kept as they were last described.",
      `| Experiment | Title | What it tried | Removed |\n| --- | --- | --- | --- |\n${rows(removed, (experiment) => experiment.removed)}`,
    );
  }
  await fs.writeFile(path.join(DIR, "experiments.md"), `${sections.join("\n\n")}\n`);
}

const CHANGE_NAMES = {
  added: "Added",
  removed: "Removed",
  returned: "Back",
};

async function renderChangelog(catalog) {
  const changes = await readChanges();
  const dates = [...new Set(changes.map((change) => change.date))].sort().reverse();
  const sections = dates.map((date) => {
    const day = changes.filter((change) => change.date === date);
    const parts = [`## ${date}`];
    for (const start of day.filter((change) => change.change === "start")) {
      parts.push(`Tracking began with ${start.count} ${start.kind === "experiment" ? "experiments" : "flags"}.`);
    }
    const named = (change, kind) => [...new Set(day.filter((each) => each.change === change && each.kind === kind).map((each) => each.name))].sort();
    for (const [change, heading] of Object.entries(CHANGE_NAMES)) {
      const names = named(change);
      if (!names.length) continue;
      const lines = names.map((name) => {
        const flag = catalog.flags[name];
        const page = flag?.removed ? "removed" : areaOf(flag ?? {});
        const title = flag?.title ? `: ${flag.title}` : "";
        return `- [\`${name}\`](flags/${page}.md#${name})${title}`;
      });
      parts.push(`### ${heading} (${names.length})\n\n${lines.join("\n")}`);
    }
    for (const [change, heading] of Object.entries(CHANGE_NAMES)) {
      const names = named(change, "experiment");
      if (!names.length) continue;
      const lines = names.map((name) => {
        const title = catalog.experiments[name]?.title;
        return `- [\`${name}\`](flags/experiments.md#${name})${title ? `: ${title}` : ""}`;
      });
      parts.push(`### Experiments ${heading.toLowerCase()} (${names.length})\n\n${lines.join("\n")}`);
    }
    return parts.join("\n\n");
  });
  await fs.writeFile(path.join(ROOT, "CHANGELOG.md"), `# Changes\n\nWhat changed in the flags Figma sends and the experiments its code reads, newest first, as seen every few hours.\n\n${sections.join("\n\n")}\n`);
}

async function renderReadme(catalog, { index, active, removed }) {
  const file = path.join(ROOT, "README.md");
  const readme = await fs.readFile(file, "utf8");
  const described = Object.values(catalog.flags).filter((flag) => !flag.removed && flag.title).length;
  const experiments = activeExperiments(catalog);
  const describedExperiments = experiments.filter((name) => catalog.experiments[name].title).length;
  const number = (count) => count.toLocaleString("en-US");
  // Two areas to a row, which fits a phone, read down each column, with the removed flags last
  const cells = [
    ...index.map(({ area, count, file: page }) => `[${area.name}](flags/${page}) | ${number(count)}`),
    `[Removed](flags/removed.md) | ${number(removed)}`,
  ];
  const height = Math.ceil(cells.length / 2);
  const rows = Array.from({ length: height }, (_, row) => `| ${[0, 1].map((column) => cells[column * height + row] ?? " | ").join(" | ")} |`);
  const block = [
    "<!-- counts -->",
    `**${number(active)} flags**, ${described === active ? "all" : number(described)} described, and **[${number(experiments.length)} experiments](flags/experiments.md)**, ${describedExperiments === experiments.length ? "all" : number(describedExperiments)} described. Last change ${catalog.updated ?? "not yet"}.`,
    "",
    "| Area | Flags | Area | Flags |",
    "| :-- | --: | :-- | --: |",
    ...rows,
    "<!-- /counts -->",
  ].join("\n");
  await fs.writeFile(file, readme.replace(/<!-- counts -->[\s\S]*?<!-- \/counts -->/, block));
}

const catalog = await load();
const areas = await renderAreas(catalog);
await renderExperiments(catalog);
await renderChangelog(catalog);
await renderReadme(catalog, areas);
console.log(`Rendered ${areas.active} flags and ${activeExperiments(catalog).length} experiments`);
