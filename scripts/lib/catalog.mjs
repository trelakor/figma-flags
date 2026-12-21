// flags.json: every flag Figma has sent since tracking began, with what it
// does. See the README for its fields

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const CATALOG = path.join(ROOT, "flags.json");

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
    return JSON.parse(await fs.readFile(CATALOG, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return { updated: null, release: null, areas: AREAS, flags: {} };
  }
}

// Keys in a fixed order and flags by name, so a change is a small diff
const FIELDS = ["title", "description", "area", "confidence", "basis", "source", "default", "added", "removed"];

export async function save(catalog) {
  const flags = {};
  for (const name of Object.keys(catalog.flags).sort()) {
    const flag = catalog.flags[name];
    flags[name] = Object.fromEntries(FIELDS.filter((field) => flag[field] !== undefined).map((field) => [field, flag[field]]));
  }
  const active = Object.values(flags).filter((flag) => !flag.removed);
  const out = {
    updated: catalog.updated,
    release: catalog.release,
    counts: {
      active: active.length,
      removed: Object.keys(flags).length - active.length,
      described: active.filter((flag) => flag.title).length,
    },
    areas: AREAS,
    flags,
  };
  await fs.writeFile(CATALOG, `${JSON.stringify(out, null, 2)}\n`);
}

/** Flags Figma sends now, by name */
export const activeNames = (catalog) => Object.keys(catalog.flags).filter((name) => !catalog.flags[name].removed);

/** Active flags with nothing written for them yet */
export const undescribed = (catalog) => activeNames(catalog).filter((name) => !catalog.flags[name].title);
