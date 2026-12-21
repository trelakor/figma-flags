// What Figma's own code says about each flag: the code around the places
// it's read, with the English text of any interface string it shows, and
// whether the editor's engine reads it

import fs from "node:fs/promises";

const SNIPPET = 450;
const MAX_SNIPPETS = 6;
const MAX_CONTEXT = 6000;

const escape = (name) => name.replace(/[.-]/g, "\\$&");

/** One pattern finding any of `names`, longest first so none hides another */
function namePattern(names) {
  const alternatives = [...names].sort((a, b) => b.length - a.length).map(escape).join("|");
  return new RegExp(`(?<![A-Za-z0-9_])(${alternatives})(?![A-Za-z0-9_])`, "g");
}

/** Interface strings in a snippet, as `(0,x.t)("key")`, with their text */
export function withStrings(snippet, strings) {
  if (!strings) return snippet;
  return snippet.replace(/"([a-z0-9_]+(?:\.[a-z0-9_]+)+)"/g, (whole, key) => {
    const text = strings[key]?.string;
    return typeof text === "string" ? `${whole}/* "${text.slice(0, 160)}" */` : whole;
  });
}

/**
 * Where a flag was found: "code" in Figma's JavaScript, "engine" only in
 * the editor's C++ engine (its WebAssembly), which says nothing more about
 * it, or "name" nowhere in the web app
 */
export const basisOf = (inJs, inEngine) => (inJs ? "code" : inEngine ? "engine" : "name");

/**
 * `{ [name]: { context, inCode, basis, displayName } }` for each of `names`, from
 * what `downloadEditor` fetched
 */
export async function buildContexts(names, editor, { log = () => {} } = {}) {
  const pattern = namePattern(names);
  const hits = new Map(names.map((name) => [name, { js: [], wasm: false }]));
  const displayNames = {};
  let strings = null;
  if (editor.strings) {
    try {
      strings = JSON.parse(await fs.readFile(editor.strings, "utf8"));
    } catch (error) {
      log(`Couldn't read Figma's strings: ${error.message}`);
    }
  }

  for (const file of editor.js) {
    const text = await fs.readFile(file, "utf8");
    for (const match of text.matchAll(pattern)) {
      const found = hits.get(match[1]);
      const last = found.js.at(-1);
      // Reads close together show in one snippet
      if (found.js.length >= 40 || (last?.file === file && match.index - last.index < SNIPPET * 2)) continue;
      found.js.push({ file, index: match.index, text });
    }
    // Figma's internal menu of flags to override names some of them
    for (const [, name, display] of text.matchAll(/name:"([A-Za-z0-9_.-]+)",getDisplayName:\(\)=>"([^"]+)"/g)) {
      displayNames[name] = display;
    }
  }
  for (const file of editor.wasm) {
    const binary = (await fs.readFile(file)).toString("latin1");
    // Its strings are pooled, sorted, so what's next to a name says nothing
    for (const match of binary.matchAll(pattern)) hits.get(match[1]).wasm = true;
  }

  const contexts = {};
  for (const name of names) {
    const { js, wasm } = hits.get(name);
    const parts = [];
    if (displayNames[name]) parts.push(`Figma's internal name for it: "${displayNames[name]}"`);
    // Spread across files first, as one file often reads a flag many times
    const byFile = new Map();
    for (const hit of js) {
      if (!byFile.has(hit.file)) byFile.set(hit.file, []);
      byFile.get(hit.file).push(hit);
    }
    const picked = [];
    for (let round = 0; picked.length < MAX_SNIPPETS && round < 40; round++) {
      let any = false;
      for (const list of byFile.values()) {
        if (list[round] && picked.length < MAX_SNIPPETS) {
          picked.push(list[round]);
          any = true;
        }
      }
      if (!any) break;
    }
    for (const { index, text } of picked) {
      const snippet = text.slice(Math.max(0, index - SNIPPET), index + name.length + SNIPPET).replace(/\s+/g, " ");
      parts.push(`JavaScript:\n${withStrings(snippet, strings)}`);
    }
    if (wasm) parts.push("Read by the editor's C++ engine (its WebAssembly), which has no other context for it");
    let context = parts.join("\n\n");
    if (context.length > MAX_CONTEXT) context = `${context.slice(0, MAX_CONTEXT)}…`;
    contexts[name] = { context, inCode: js.length > 0 || wasm, basis: basisOf(js.length > 0, wasm), displayName: displayNames[name] ?? null };
  }
  return contexts;
}
