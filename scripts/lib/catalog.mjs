// flags.json: every flag Figma has sent since tracking began, and every
// experiment its code has read, with what they do. See docs/DATA.md
// for its fields

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const CATALOG = path.join(ROOT, "flags.json");
const CHANGES = path.join(ROOT, "changes.json");

// Areas of Figma, as Ligma groups flags
export const AREAS = [
  { id: "canvas", name: "Canvas & editing" },
  { id: "ds", name: "Design systems" },
  { id: "proto", name: "Prototyping & motion" },
  { id: "dev", name: "Dev Mode" },
  { id: "ai", name: "AI" },
  { id: "make", name: "Figma Make" },
  { id: "figjam", name: "FigJam" },
  { id: "slides", name: "Slides" },
  { id: "sites", name: "Sites" },
  { id: "buzz", name: "Buzz" },
  { id: "files", name: "Files & sharing" },
  { id: "community", name: "Community & plugins" },
  { id: "ui", name: "Interface & onboarding" },
  { id: "billing", name: "Plans & admin" },
  { id: "apps", name: "Desktop & mobile" },
  { id: "internal", name: "Performance & internals" },
  { id: "other", name: "Other" },
];
export const AREA_IDS = AREAS.map((area) => area.id);

export const today = () => new Date().toISOString().slice(0, 10);

export async function load() {
  try {
    return { experiments: {}, ...JSON.parse(await fs.readFile(CATALOG, "utf8")) };
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return { updated: null, release: null, areas: AREAS, flags: {}, experiments: {} };
  }
}

// Keys in a fixed order and flags by name, so a change is a small diff
const FIELDS = ["title", "description", "area", "confidence", "basis", "parts", "source", "added", "removed"];
const PART_FIELDS = ["type", "default", "title", "description", "options"];

const pickFields = (entry, fields) => Object.fromEntries(fields.filter((field) => entry[field] !== undefined).map((field) => [field, entry[field]]));
const sorted = (entries, each) => Object.fromEntries(Object.keys(entries).sort().map((name) => [name, each(entries[name])]));
const counts = (entries, isDescribed) => {
  const active = Object.values(entries).filter((entry) => !entry.removed);
  return { active: active.length, removed: Object.keys(entries).length - active.length, described: active.filter(isDescribed).length };
};

export async function save(catalog) {
  const flags = sorted(catalog.flags, (flag) => pickFields(flag, FIELDS));
  const experiments = sorted(catalog.experiments, (experiment) => ({
    ...pickFields(experiment, FIELDS),
    parts: sorted(experiment.parts, (part) => pickFields(part, PART_FIELDS)),
  }));
  const out = {
    updated: catalog.updated,
    release: catalog.release,
    counts: { ...counts(flags, (flag) => flag.title), experiments: counts(experiments, isDescribed) },
    areas: AREAS,
    flags,
    experiments,
  };
  await fs.writeFile(CATALOG, `${JSON.stringify(out, null, 2)}\n`);
}

/** What changed over time, newest first */
export async function readChanges() {
  try {
    return JSON.parse(await fs.readFile(CHANGES, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return [];
  }
}

export const writeChanges = (changes) => fs.writeFile(CHANGES, `${JSON.stringify(changes, null, 2)}\n`);

/** Whether a part picks between versions, with text or a number, rather than being on or off */
export const picksVersion = (part, { type }) => type === "string" || type === "number" || (type === null && part !== "enabled");

/**
 * An experiment's parts that need a title and a description of their own:
 * all but an `enabled` that's on or off, which is the experiment
 */
export const ownParts = (experiment) => Object.keys(experiment.parts).filter((part) => part !== "enabled" || picksVersion(part, experiment.parts[part]));

const isDescribed = (experiment) =>
  !!experiment.title && ownParts(experiment).every((part) => experiment.parts[part].title && (experiment.parts[part].options || !picksVersion(part, experiment.parts[part])));

/** Experiments Figma's code reads now, by name */
export const activeExperiments = (catalog) => Object.keys(catalog.experiments).filter((name) => !catalog.experiments[name].removed);

/** Active experiments with nothing written for them, or for a part of them, yet */
export const undescribedExperiments = (catalog) => activeExperiments(catalog).filter((name) => !isDescribed(catalog.experiments[name]));

/** Flags Figma sends now, by name */
export const activeNames = (catalog) => Object.keys(catalog.flags).filter((name) => !catalog.flags[name].removed);

/** Active flags with nothing written for them yet */
export const undescribed = (catalog) => activeNames(catalog).filter((name) => !catalog.flags[name].title);
