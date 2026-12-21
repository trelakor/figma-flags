// How a flag or an experiment is described: the instructions and the
// evidence for each that both the API (describe.mjs) and anyone describing
// them by hand use

import { AREAS, ownParts, picksVersion } from "./catalog.mjs";

const AREA_GUIDE = `${AREAS.map((area) => `  - ${area.id}: ${area.name}`).join("\n")}
  "canvas" is editing in the canvas itself (layers, vectors, text, images, rendering, auto layout); "ui" is the interface around it and onboarding; "internal" is what users don't see (performance, logging, infrastructure, migrations). Products come first: an AI feature in FigJam is "figjam", AI in Figma Make is "make"`;

const ABBREVIATIONS = `Abbreviations in names that are known: ui3 and ui3p are the UI3 interface, fd is Figma Design, ds design systems, sts and sites Figma Sites, make Figma Make, buzz Figma Buzz, cmty community, nux new user experience, exp an experiment, mw Maker Week (an internal hackathon), livegraph Figma's LiveGraph data sync, mp multiplayer, h2d HTML to design, cim comments in Make, fpl Figma's own component library (its design tokens), pp a pricing plan. Many other prefixes are Figma teams' own (ce, dse, dt, uxp, fspc, tl, il, vem…); don't expand them, describe what the code shows instead.`;

export const SYSTEM = `You write the titles and descriptions for Figma's feature flags, the way Chrome's chrome://flags page describes its flags.

Figma turns its features on and off for each account with feature flags (Statsig gates). It names them for its engineers, like "ui3p_collab_tool_shortcuts_in_fd", and publishes no descriptions. A catalog you're writing for lets people who switch these flags in a desktop app for Figma see what each one does.

For each flag you get its name and evidence from Figma's own client code: minified JavaScript around the places it's read, with the English text of interface strings it shows written next to their keys as /* "text" */ comments. Some flags are only read by the editor's C++ engine, which gives nothing but the name, and some aren't in the client at all, as they're read on Figma's servers or in other apps. Read the code: what's inside the condition the flag guards, which component or feature it's in, which interface strings show with it, which other flags sit next to it.

Some flags were also tried: Figma's editor opened a file signed out, once as Figma sends it and once with the flag switched, and what changed is listed: whether the flag was read, text that appeared or went away, requests, console messages, the code that ran only with it switched (between ⟦ ⟧), and screenshots of the part of the screen that changed, before then after. What changes for many flags at once is already left out, but some noise can remain, so trust a change that fits the flag's code and name. A flag that was read but changed nothing needs more than viewing a file signed out, which says little about what it does.

Write for each flag:

- title: what the flag turns on, in sentence case, 2 to 7 words, like Chrome's "Canvas pixel noising" or "Container tabs". Name the feature, not the flag: "Collab tool shortcuts in Figma Design", not "UI3P collab tool shortcuts in FD". Expand abbreviations only when you're sure of them. Keep product names as Figma writes them: Figma Design, FigJam, Dev Mode, Figma Make, Figma Slides, Figma Sites, Figma Buzz, Figma Draw, UI3. No period, no quotes, no "Enable"/"Enables" at the start
- description: what turning the flag on does, in plain, factual words, for someone who uses Figma but doesn't work there. One sentence, two at most, under 220 characters. Start with a verb in the present tense ("Shows…", "Adds…", "Lets…", "Uses…", "Logs…", "Turns off…"). Say who sees it and where when the code shows that. For internal flags (logging, performance, migrations, kill switches, experiments' holdouts), say plainly what changes underneath, like "Logs how long the layers panel takes to draw" or "Stops Figma from…, as a kill switch". Don't speculate past the evidence, don't repeat the title, don't mention the flag's name, the code, Statsig or "this flag", and don't say it's going by the name or hedge with "likely" or "probably" (confidence says so). Put no period at the end of a one-sentence description; two sentences each end with one
- area: the one part of Figma it belongs to, by id:
${AREA_GUIDE}
- confidence: "high" when the code shows what it does, or trying it showed it, "medium" when the code, strings or trying it point to it but not fully, "low" when you only have the name

${ABBREVIATIONS}

When the evidence is only the name, still write the most likely reading of it, keep the description general, and set confidence to "low". Return one entry for every flag you were given, with its exact name.`;

export const EXPERIMENT_SYSTEM = `You write the titles and descriptions for Figma's experiments, its A/B tests, for a catalog that lets people who switch them in a desktop app for Figma see what each one tries.

Figma runs its experiments with Statsig. Some accounts are in the test group and get what's tried, the rest are the control group and see Figma as it is. It names them for its engineers, like "gm-expansion-2026q4-xp-at-figma-comments", and publishes nothing about them. An experiment sets one or more parts, and Figma's code reads those: "enabled" is on for the test group, other on/off parts each switch one thing, and a part with text or a number, like "variant", picks between versions.

For each experiment you get its name, its parts with their types, and evidence from Figma's own client code: minified JavaScript around where it's read and where the function that reads it is used, with the English text of interface strings it shows written next to their keys as /* "text" */ comments. Read the code: what happens when the part is on, which component or feature it's in, which interface strings show with it, what the other branch does.

Write for each experiment:

- title: what's being tried, in sentence case, 2 to 7 words, as the thing itself: "Agent prompt from comments", "Reordered prototype actions". Every entry is an experiment, so leave out "experiment", "test", "variant" and "A/B". Leave out the quarter, the team and the program in its name ("GM-TierUpgrades-2026Q3-XP"). The exceptions are tests that change nothing on purpose: an A/A test is titled for what it checks, like "A/A check in the editor", and a holdout for what it holds back, like "Holdout from text suggestions". Keep product names as Figma writes them: Figma Design, FigJam, Dev Mode, Figma Make, Figma Slides, Figma Sites, Figma Buzz, Figma Draw, UI3. No period, no quotes
- description: what people in the test group get that others don't, in plain, factual words, for someone who uses Figma but doesn't work there. One sentence, two at most, under 220 characters. Start with a verb in the present tense ("Shows…", "Adds…", "Lets…", "Opens…", "Hides…"). Say who sees it and where when the code shows that. When it picks between versions, say what they are. For an A/A test, say that both groups get the same thing, to check that experiments measure right, and for a holdout, what the group goes without. Don't say what it hopes to find out, don't speculate past the evidence, don't repeat the title, don't mention the experiment's name, groups, the code or Statsig, and don't hedge with "likely" or "probably" (confidence says so). Put no period at the end of a one-sentence description; two sentences each end with one
- parts: one entry for each part listed under "Describe these parts", with its exact name, and an empty list when there are none. Its title and description follow the same rules, for what that one part switches: a title that makes sense without the experiment's, and what happens with the part on. "options" is for a part marked "versions": one entry for each value the code compares it with or falls back to, with the exact "value", numbers as text, and a "title" of 1 to 5 words, in sentence case, for what that version shows or does, like "Banner" or "No change" for the control value. List only values in the evidence, and none when the part takes any number or text, like a delay in milliseconds. For parts that are on or off, "options" is empty
- area: the one part of Figma it belongs to, by id:
${AREA_GUIDE}
  Selling plans, seats and AI credits is "billing", wherever it shows
- confidence: "high" when the code shows what it does, "medium" when the code or its strings point to it but not fully, "low" when it's read without showing anything and you go by the name

${ABBREVIATIONS} In experiments' names, gm and xp mark growth experiments, and npt, gap, expansion, adoption and tierupgrades the programs they're part of.

Return one entry for every experiment you were given, with its exact name.`;

/** A flag's evidence, as the model reads it */
export function flagBlock(name, evidence) {
  const lines = [`## ${name}`];
  if (evidence?.context) lines.push(evidence.context);
  else lines.push("Not in Figma's client code. Only the name to go on");
  if (evidence?.tried) lines.push(evidence.tried);
  return lines.join("\n");
}

/** An experiment's evidence, with the parts of it to describe */
export function experimentBlock(name, evidence, experiment) {
  const parts = ownParts(experiment).map((part) => (picksVersion(part, experiment.parts[part]) ? `${part} (versions)` : part));
  return [`## ${name}`, `Describe these parts: ${parts.length ? parts.join(", ") : "none"}`, evidence.context].join("\n");
}

const object = (properties) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
const list = (properties) => ({ type: "array", items: object(properties) });
const TEXT = { name: { type: "string" }, title: { type: "string" }, description: { type: "string" } };
const SORTING = {
  area: { type: "string", enum: AREAS.map((area) => area.id) },
  confidence: { type: "string", enum: ["high", "medium", "low"] },
};

export const SCHEMA = object({ flags: list({ ...TEXT, ...SORTING }) });
export const EXPERIMENT_SCHEMA = object({ experiments: list({ ...TEXT, parts: list({ ...TEXT, options: list({ value: { type: "string" }, title: { type: "string" } }) }), ...SORTING }) });

const SENTENCE_END = /[.!?](?=\s+[A-Z])/g;

/** Checks and tidies a title and description, as the model may slip on the style */
function tidyText(entry) {
  const title = String(entry.title ?? "")
    .trim()
    .replace(/^["'“]|["'”]$/g, "")
    .replace(/\.$/, "")
    .replace(/^Enables?\s+/i, "")
    .replace(/^./, (char) => char.toUpperCase());
  // Confidence says a description is guessed, so the text needn't
  let description = String(entry.description ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/,? (?:going|judging|based) (?:by|on|from) (?:its|the) (?:flag's )?name(?=[.]?$)/i, "")
    .replace(/^(?:likely|probably|presumably|possibly|perhaps|apparently),?\s+/i, "")
    .replace(/^./, (char) => char.toUpperCase());
  // One sentence goes without a period, two or more keep theirs
  const sentences = (description.match(SENTENCE_END) ?? []).length + 1;
  if (sentences === 1) description = description.replace(/\.$/, "");
  else if (!/[.!?]$/.test(description)) description += ".";
  if (!title || title.length > 80) return { error: `title "${title}"` };
  if (!description || description.length > 400) return { error: `description of ${description.length} characters` };
  return { title, description };
}

/**
 * Checks and tidies one described flag. Returns the fields to keep, or a
 * reason it can't be used
 */
export function tidy(entry) {
  const text = tidyText(entry);
  if (text.error) return text;
  if (!AREAS.some((area) => area.id === entry.area)) return { error: `area "${entry.area}"` };
  if (!["high", "medium", "low"].includes(entry.confidence)) return { error: `confidence "${entry.confidence}"` };
  return { ...text, area: entry.area, confidence: entry.confidence };
}

/**
 * The values a part can take, of its type, with their titles, or none when
 * it takes any. Those the evidence doesn't have are left out
 */
function tidyOptions(options, part, evidence) {
  const values = new Map();
  for (const { value, title } of options ?? []) {
    const typed = part.type === "number" ? Number(value) : String(value);
    if (part.type === "number" ? !Number.isFinite(typed) || !String(value).trim() : !["'", '"', "`"].some((quote) => evidence.includes(`${quote}${value}${quote}`))) continue;
    const text = String(title ?? "").trim().replace(/\.$/, "");
    if (text && text.length <= 60) values.set(typed, { value: typed, title: text });
  }
  // The default is always one to pick
  if (values.size && part.default !== undefined && !values.has(part.default)) return [{ value: part.default, title: "No change" }, ...values.values()];
  return [...values.values()];
}

/**
 * The same for an experiment, with its parts' text put into the parts it
 * has, and the versions the `evidence` has for those that pick one
 */
export function tidyExperiment(entry, experiment, evidence = "") {
  const result = tidy(entry);
  if (result.error) return result;
  const parts = structuredClone(experiment.parts);
  for (const part of ownParts(experiment)) {
    const written = entry.parts?.find((each) => each.name === part) ?? {};
    const text = tidyText(written);
    if (text.error) return { error: `part ${part}: ${text.error}` };
    Object.assign(parts[part], text);
    if (!picksVersion(part, parts[part])) continue;
    parts[part].options = tidyOptions(written.options, parts[part], evidence);
    if (parts[part].options.length) parts[part].type ??= "string";
  }
  return { ...result, parts };
}
