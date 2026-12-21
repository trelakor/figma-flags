// How a flag is described: the instructions and the per-flag evidence that
// both the API (describe.mjs) and anyone describing flags by hand use

import { AREAS } from "./catalog.mjs";

export const SYSTEM = `You write the titles and descriptions for Figma's feature flags, the way Chrome's chrome://flags page describes its flags.

Figma turns its features on and off for each account with feature flags (Statsig gates). It names them for its engineers, like "ui3p_collab_tool_shortcuts_in_fd", and publishes no descriptions. A catalog you're writing for lets people who switch these flags in a desktop app for Figma see what each one does.

For each flag you get its name and evidence from Figma's own client code: minified JavaScript around the places it's read, with the English text of interface strings it shows written next to their keys as /* "text" */ comments. Some flags are only read by the editor's C++ engine, which gives nothing but the name, and some aren't in the client at all, as they're read on Figma's servers or in other apps. Read the code: what's inside the condition the flag guards, which component or feature it's in, which interface strings show with it, which other flags sit next to it.

Some flags were also tried: Figma's editor opened a file signed out, once as Figma sends it and once with the flag switched, and what changed is listed: whether the flag was read, text that appeared or went away, requests, console messages, the code that ran only with it switched (between ⟦ ⟧), and screenshots of the part of the screen that changed, before then after. What changes for many flags at once is already left out, but some noise can remain, so trust a change that fits the flag's code and name. A flag that was read but changed nothing needs more than viewing a file signed out, which says little about what it does.

Write for each flag:

- title: what the flag turns on, in sentence case, 2 to 7 words, like Chrome's "Canvas pixel noising" or "Container tabs". Name the feature, not the flag: "Collab tool shortcuts in Figma Design", not "UI3P collab tool shortcuts in FD". Expand abbreviations only when you're sure of them. Keep product names as Figma writes them: Figma Design, FigJam, Dev Mode, Figma Make, Figma Slides, Figma Sites, Figma Buzz, Figma Draw, UI3. No period, no quotes, no "Enable"/"Enables" at the start
- description: what turning the flag on does, in plain, factual words, for someone who uses Figma but doesn't work there. One sentence, two at most, under 220 characters. Start with a verb in the present tense ("Shows…", "Adds…", "Lets…", "Uses…", "Logs…", "Turns off…"). Say who sees it and where when the code shows that. For internal flags (logging, performance, migrations, kill switches, experiments' holdouts), say plainly what changes underneath, like "Logs how long the layers panel takes to draw" or "Stops Figma from…, as a kill switch". Don't speculate past the evidence, don't repeat the title, don't mention the flag's name, the code, Statsig or "this flag", and don't say it's going by the name or hedge with "likely" or "probably" (confidence says so). Put no period at the end of a one-sentence description; two sentences each end with one
- area: the one part of Figma it belongs to, by id:
${AREAS.map((area) => `  - ${area.id}: ${area.name}`).join("\n")}
  "canvas" is editing in the canvas itself (layers, vectors, text, images, rendering, auto layout); "ui" is the interface around it and onboarding; "internal" is what users don't see (performance, logging, infrastructure, migrations). Products come first: an AI feature in FigJam is "figjam", AI in Figma Make is "make"
- confidence: "high" when the code shows what it does, or trying it showed it, "medium" when the code, strings or trying it point to it but not fully, "low" when you only have the name

Abbreviations in names that are known: ui3 and ui3p are the UI3 interface, fd is Figma Design, ds design systems, sts and sites Figma Sites, make Figma Make, buzz Figma Buzz, cmty community, nux new user experience, exp an experiment, mw Maker Week (an internal hackathon), livegraph Figma's LiveGraph data sync, mp multiplayer, h2d HTML to design, cim comments in Make, fpl Figma's own component library (its design tokens), pp a pricing plan. Many other prefixes are Figma teams' own (ce, dse, dt, uxp, fspc, tl, il, vem…); don't expand them, describe what the code shows instead.

When the evidence is only the name, still write the most likely reading of it, keep the description general, and set confidence to "low". Return one entry for every flag you were given, with its exact name.`;

/** A flag's evidence, as the model reads it */
export function flagBlock(name, evidence) {
  const lines = [`## ${name}`];
  if (evidence?.context) lines.push(evidence.context);
  else lines.push("Not in Figma's client code. Only the name to go on");
  if (evidence?.tried) lines.push(evidence.tried);
  return lines.join("\n");
}

export const SCHEMA = {
  type: "object",
  properties: {
    flags: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          title: { type: "string" },
          description: { type: "string" },
          area: { type: "string", enum: AREAS.map((area) => area.id) },
          confidence: { type: "string", enum: ["high", "medium", "low"] },
        },
        required: ["name", "title", "description", "area", "confidence"],
        additionalProperties: false,
      },
    },
  },
  required: ["flags"],
  additionalProperties: false,
};

const SENTENCE_END = /[.!?](?=\s+[A-Z])/g;

/**
 * Checks and tidies one described flag, as the model may slip on the style.
 * Returns the fields to keep, or a reason it can't be used
 */
export function tidy(entry) {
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
  if (!AREAS.some((area) => area.id === entry.area)) return { error: `area "${entry.area}"` };
  if (!["high", "medium", "low"].includes(entry.confidence)) return { error: `confidence "${entry.confidence}"` };
  return { title, description, area: entry.area, confidence: entry.confidence };
}
