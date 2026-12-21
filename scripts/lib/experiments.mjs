// Finds Figma's experiments (Statsig's A/B tests) in its editor's code.
// Figma only sends them signed in, with their names hashed, so the names
// come from the places its code reads them

import fs from "node:fs/promises";
import { isFlagName } from "./figma.mjs";

const NAME = String.raw`[A-Za-z_$][\w$]*`;
// `12345(e,t,n){` starts a webpack module, `12345:(e,t,n)=>{` in some files
const MODULE = /(?<=[,{])(\d+)(?:\((?:[\w$]+(?:,[\w$]+)*)?\)\{|:(?:\((?:[\w$]+(?:,[\w$]+)*)?\)|[\w$]+)=>\{)/g;
// The module Figma reads experiments through names what it calls on Statsig
const isReader = (body) => body.includes(',"getExperiment",') || body.includes(',"useExperiment",');
// How far after an experiment's read its parts are looked for: by the
// name it's kept in, and by any name if that finds none
const REACH = 4000;
const REACH_ANY = 700;
// An experiment's name, not another string a minified name also stands for
const isExperimentName = (name) => isFlagName(name) && /[a-z]/.test(name) && /[_-]/.test(name);

/** A file's webpack modules, as `{ id, body, start }` */
export function modulesOf(text) {
  const starts = [...text.matchAll(MODULE)];
  return starts.map((match, i) => ({ id: match[1], start: match.index, body: text.slice(match.index, starts[i + 1]?.index ?? text.length) }));
}

/**
 * What a module exports, as `{ [export]: local }`, for the ones it defines
 * itself, or the string itself, in its quotes
 */
export function exportsOf(body) {
  const out = {};
  for (const [, list] of body.matchAll(new RegExp(String.raw`\b${NAME}\.d\(${NAME},(\{.*?\}(?:,\{.*?\})?)\)`, "g"))) {
    for (const [, name, local] of list.matchAll(new RegExp(String.raw`(${NAME}):(?:\(\)=>)?(${NAME}|"[^"]*")(?=[,}])`, "g"))) out[name] = local;
  }
  return out;
}

const escape = (local) => local.replace(/\$/g, "\\$&");
/** The string kept in `local`, from the last place before `before` it's set */
const constant = (body, local, before = body.length) =>
  [...body.slice(0, before).matchAll(new RegExp(String.raw`(?<![\w$.])${escape(local)}="([^"]+)"`, "g"))].at(-1)?.[1] ?? null;

const typeOf = (fallback) => {
  if (/^(?:!0|!1|true|false)$/.test(fallback)) return "boolean";
  if (/^["'\`]/.test(fallback)) return "string";
  if (/^-?[\d.]/.test(fallback)) return "number";
  return null;
};

/** What the code takes for a part an account isn't sent, if it's written there */
const valueOf = (fallback) => {
  const type = typeOf(fallback);
  if (type === "boolean") return fallback === "!0" || fallback === "true";
  if (type === "number") return Number.isFinite(Number(fallback)) ? Number(fallback) : undefined;
  return type === "string" ? (/^(["'`])([\w .-]*)\1$/.exec(fallback)?.[2] ?? undefined) : undefined;
};

/** The rest of the block that `code` starts in */
function restOfBlock(code) {
  let depth = 0;
  for (let i = 0; i < code.length; i++) {
    if (code[i] === "{") depth++;
    else if (code[i] === "}" && --depth < 0) return code.slice(0, i);
  }
  return code;
}

/**
 * Every experiment read in `files`, `[{ file, text }]`, as
 * `{ [name]: { parts: { [part]: type }, defaults: { [part]: value }, reads,
 * uses } }`. A part is a value the experiment sets, like `enabled`, with its
 * type, and what it is for an account that isn't sent one, where the code
 * shows them. `reads` are where it's read, as `{ file, index }`, and
 * `uses` where the functions that read it are used, as most only do that
 */
export function findExperiments(files) {
  const modules = files.flatMap(({ file, text }) => modulesOf(text).map((module) => ({ ...module, file })));
  const byId = new Map(modules.map((module) => [module.id, module]));
  const byFile = new Map(modules.map((module) => [`${module.file} ${module.id}`, module]));
  const readers = new Map(modules.filter(({ body }) => isReader(body)).map(({ id, body }) => [id, new Set(Object.keys(exportsOf(body)))]));
  if (!readers.size) throw new Error("No module reads experiments");
  const found = {};
  const wrappers = [];
  const add = (name) => (name && isExperimentName(name) ? (found[name] ??= { parts: {}, defaults: {}, reads: [], uses: [] }) : null);
  const addPart = (experiment, part, type, fallback = "") => {
    experiment.parts[part] ??= type;
    const value = valueOf(fallback);
    if (value !== undefined) experiment.defaults[part] ??= value;
  };
  const ARGUMENT = String.raw`("[^"]+"|${NAME}(?:\.${NAME})?)`;
  const LITERAL = String.raw`(!0|!1|true|false|"[^"]*"|-?[\d.]+(?:e\d+)?)`;
  const get = String.raw`(?:\(\))?\.get\(${ARGUMENT}(?:,([^,()]+))?\)`;
  for (const module of modules) {
    const { body, file, start } = module;
    const imports = Object.fromEntries([...body.matchAll(new RegExp(String.raw`(?<![\w$.])(${NAME})=${NAME}\((\d+)\)`, "g"))].map(([, local, id]) => [local, id]));
    // A string written there, or kept in a constant, here or in another module
    const resolve = (argument, before) => {
      if (argument.startsWith('"')) return argument.slice(1, -1);
      const [local, key] = argument.split(".");
      if (!key) return constant(body, local, before);
      // Builds of Figma's other pages use the same ids, so this file's first
      const from = byFile.get(`${file} ${imports[local]}`) ?? byId.get(imports[local]);
      const target = from && exportsOf(from.body)[key];
      if (!target) return null;
      return target.startsWith('"') ? target.slice(1, -1) : constant(from.body, target);
    };
    const partsAfter = (experiment, after, bound) => {
      let code = restOfBlock(body.slice(after, after + REACH));
      // Up to where the name is another experiment's
      const again = bound ? code.search(new RegExp(String.raw`getConfig:${escape(bound)}[,}]`)) : -1;
      if (again >= 0) code = code.slice(0, again);
      const patterns = [new RegExp(String.raw`^${get}`, "g")];
      if (bound) patterns.push(new RegExp(String.raw`(?<![\w$.])${escape(bound)}${get}`, "g"));
      let matches = patterns.flatMap((pattern) => [...code.matchAll(pattern)]);
      if (!matches.length) matches = [...code.slice(0, REACH_ANY).matchAll(new RegExp(String.raw`\.get\(${ARGUMENT},${LITERAL}\)`, "g"))];
      // Kept for the rest of the module: `kept=getConfig`, then `kept().get(…)`
      const kept = !matches.length && bound && code.match(new RegExp(String.raw`(?<![\w$.])(${NAME})=${escape(bound)}(?=[,;)])`))?.[1];
      if (kept) matches = [...body.matchAll(new RegExp(String.raw`(?<![\w$.])${escape(kept)}\(\)\.get\(${ARGUMENT},${LITERAL}\)`, "g"))];
      for (const [, argument, fallback] of matches) {
        const part = resolve(argument, after);
        if (part && isFlagName(part)) addPart(experiment, part, typeOf(fallback ?? ""), fallback);
      }
      if (matches.length) return;
      for (const [, part] of code.slice(0, REACH_ANY).matchAll(/\.value\.([A-Za-z_]\w+)/g)) addPart(experiment, part, null);
    };
    const read = (experiment, at) => {
      experiment.reads.push({ file, index: start + at });
      const wrapper = [...body.slice(0, at).matchAll(new RegExp(String.raw`function (${NAME})\(`, "g"))].at(-1);
      if (wrapper) wrappers.push({ experiment, module, local: wrapper[1], at: wrapper.index });
    };
    for (const [local, id] of Object.entries(imports)) {
      const names = readers.get(id);
      if (!names) continue;
      const pattern = new RegExp(String.raw`(?:(?:\{getConfig:(${NAME})[^{}]*\}|(${NAME}))=(?:await)?)?\(0,${escape(local)}\.(${NAME})\)\(${ARGUMENT}[^()]*\)`, "g");
      for (const match of body.matchAll(pattern)) {
        const [whole, config, value, reader, argument] = match;
        const experiment = names.has(reader) && add(resolve(argument, match.index));
        if (!experiment) continue;
        read(experiment, match.index);
        partsAfter(experiment, match.index + whole.length, config ?? value);
      }
    }
    // Read through its wrapper of Statsig's client
    for (const match of body.matchAll(new RegExp(String.raw`\.getExperiment(Boolean|Number|String)\(${ARGUMENT},"([\w.-]+)"(?:,([^,()]+))?`, "g"))) {
      const experiment = add(resolve(match[2], match.index));
      if (!experiment) continue;
      read(experiment, match.index);
      addPart(experiment, match[3], match[1].toLowerCase(), match[4]);
    }
    // Asked for by the data a view loads
    for (const match of body.matchAll(/experimentName:"([^"]+)",defaults:\{([^{}]*)\}/g)) {
      const experiment = add(match[1]);
      if (!experiment) continue;
      experiment.reads.push({ file, index: start + match.index });
      for (const [, part, fallback] of match[2].matchAll(/([\w$]+):([^,]+)/g)) addPart(experiment, part, typeOf(fallback), fallback);
    }
  }
  // Modules by those they import, with the names they give them
  const importers = new Map();
  for (const module of modules) {
    for (const [, local, id] of module.body.matchAll(new RegExp(String.raw`(?<![\w$.])(${NAME})=${NAME}\((\d+)\)`, "g"))) {
      if (!importers.has(id)) importers.set(id, []);
      importers.get(id).push({ module, local });
    }
  }
  for (const { experiment, module, local, at } of wrappers) {
    const uses = [];
    for (const match of module.body.matchAll(new RegExp(String.raw`(?<![\w$.])(?<!function )${escape(local)}\(`, "g"))) {
      if (Math.abs(match.index - at) > 200) uses.push({ file: module.file, index: module.start + match.index });
    }
    const keys = Object.entries(exportsOf(module.body)).filter(([, target]) => target === local).map(([key]) => key);
    for (const { module: other, local: from } of keys.length ? (importers.get(module.id) ?? []) : []) {
      const pattern = new RegExp(String.raw`(?<![\w$.])${escape(from)}\.(?:${keys.map(escape).join("|")})(?![\w$])`, "g");
      for (const match of other.body.matchAll(pattern)) uses.push({ file: other.file, index: other.start + match.index });
    }
    experiment.uses.push(...uses);
  }
  return found;
}

/** The experiments in what `downloadEditor` fetched */
export async function editorExperiments(editor) {
  // Whole files at once, as a read's experiment can be named in another
  return findExperiments(await Promise.all(editor.js.map(async (file) => ({ file, text: await fs.readFile(file, "utf8") }))));
}
