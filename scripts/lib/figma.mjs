// Reads what figma.com serves anyone, signed out: the flags in a page's
// `INITIAL_OPTIONS`, and the editor's JavaScript, where each flag is used

import fs from "node:fs/promises";
import path from "node:path";

// A file anyone can view, to load Figma's editor from, and the sign-in
// page for its own scripts. FIGMA_PUBLIC_FILE replaces the file
export const PAGES = [process.env.FIGMA_PUBLIC_FILE || "/design/IDVXk0yZaJ1CQvIZn14AkA/figma-design-system-sample", "/login"];
export const ORIGIN = "https://www.figma.com";
const ASSETS = `${ORIGIN}/webpack-artifacts/assets/`;
const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";

// Figma's names: letters, digits and _ - . only, as Ligma checks them
export const isFlagName = (name) => /^[A-Za-z0-9_.-]{1,128}$/.test(name);

async function get(url, { retries = 3 } = {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { headers: { "user-agent": USER_AGENT, accept: "*/*" }, redirect: "follow" });
      if (response.ok) return response;
      // Figma answers some pages, like a file it can't open, with an error
      // status and the page anyway
      if (response.status === 403 || response.status === 404) return response;
      throw new Error(`${response.status} ${response.statusText}`);
    } catch (error) {
      if (attempt >= retries) throw new Error(`GET ${url}: ${error.message}`);
      await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
    }
  }
}

export async function getText(url) {
  return (await get(url)).text();
}

/** `INITIAL_OPTIONS` from a page's `<script data-initial>` */
export function initialOptions(html) {
  const match = html.match(/<script[^>]*\bdata-initial\b[^>]*>([\s\S]*?)<\/script>/);
  if (!match) throw new Error("No INITIAL_OPTIONS in the page");
  return JSON.parse(match[1]).INITIAL_OPTIONS;
}

/**
 * Every flag a page names, with its value there. `labmate_data.statsig`
 * has them all, `feature_flags` only the ones that are on
 */
export function pageFlags(options) {
  const statsig = options.labmate_data?.statsig ?? {};
  const on = options.feature_flags ?? {};
  const flags = {};
  for (const name of new Set([...Object.keys(statsig), ...Object.keys(on)])) {
    if (isFlagName(name)) flags[name] = statsig[name] === true || on[name] === true;
  }
  return flags;
}

export async function readPage(pathname) {
  const html = await getText(ORIGIN + pathname);
  const options = initialOptions(html);
  return { html, options, flags: pageFlags(options), release: options.release_manifest_git_commit ?? null };
}

const decode = (text) => text.replace(/&#47;/g, "/").replace(/&amp;/g, "&");

/** The bundles a page loads, by file name */
export function pageBundles(html) {
  const names = new Set();
  for (const [, file] of decode(html).matchAll(/webpack-artifacts\/assets\/([A-Za-z0-9_~.-]+\.js)\b/g)) names.add(file);
  return [...names];
}

/**
 * The file names of a webpack runtime's lazy chunks. Its `s.u` maps a
 * chunk's id to its file, so it's taken out and run for every id it names
 */
export function runtimeChunks(runtime) {
  const start = runtime.indexOf(".u=e=>");
  if (start < 0) throw new Error("No chunk map in the runtime");
  let depth = 0;
  let end = start + ".u=e=>".length;
  let quote = null;
  for (; end < runtime.length; end++) {
    const char = runtime[end];
    if (quote) {
      if (char === "\\") end++;
      else if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'" || char === "`") quote = char;
    else if ("([{".includes(char)) depth++;
    else if (")]}".includes(char)) {
      if (depth === 0) break;
      depth--;
    } else if (char === "," && depth === 0) break;
  }
  const body = runtime.slice(start + ".u=e=>".length, end);
  const chunkFile = new Function("e", `return (${body});`);
  const ids = new Set();
  for (const [, id] of body.matchAll(/(?<![\w.])(\d+)(?=\s*(?:===e|:"))/g)) ids.add(Number(id));
  const files = new Set();
  for (const id of ids) {
    const file = chunkFile(id);
    if (typeof file === "string" && /^[A-Za-z0-9_~.-]+\.js$/.test(file) && !file.includes("undefined")) files.add(file);
  }
  return [...files];
}

/** The editor's engine, compiled to WebAssembly, from its page */
export function pageWasm(html) {
  return [...new Set(decode(html).match(/https:\/\/static\.figma\.com\/fullscreen\/[0-9a-f]+\/[\w-]+\/[\w-]+\.wasm/g) ?? [])];
}

/** The English strings Figma's interface uses, by key */
export function pageStrings(html) {
  return decode(html).match(/webpack-artifacts\/assets\/(figma_app-[0-9a-f]+\.min\.en\.json)/)?.[1] ?? null;
}

/** Downloads `urls` into `dir`, keeping files already there, as `name(url)` */
async function downloadAll(urls, dir, name, log) {
  await fs.mkdir(dir, { recursive: true });
  const paths = [];
  let fetched = 0;
  let missing = 0;
  const queue = [...urls];
  const worker = async () => {
    for (let url; (url = queue.shift()); ) {
      const target = path.join(dir, name(url));
      try {
        await fs.access(target);
      } catch {
        const response = await get(url).catch((error) => {
          log(`Skipped ${url}: ${error.message}`);
          return null;
        });
        if (!response?.ok) {
          missing++;
          continue;
        }
        await fs.writeFile(target, Buffer.from(await response.arrayBuffer()));
        fetched++;
      }
      paths.push(target);
    }
  };
  await Promise.all(Array.from({ length: 12 }, worker));
  log(`${fetched} new, ${paths.length - fetched} kept`);
  return { paths: paths.sort(), missing };
}

/**
 * Downloads Figma's editor into `dir`: every script, its WebAssembly and
 * its English strings. Files already there are kept, as their names change
 * with their contents. `pathname` is a file anyone can view, which loads
 * the editor; a sign-in page also adds its own scripts. `missing` is how
 * many scripts couldn't be fetched
 */
export async function downloadEditor(pathnames, dir, { log = () => {} } = {}) {
  const scripts = new Set();
  const wasm = new Set();
  let strings = null;
  for (const pathname of pathnames) {
    const html = await getText(ORIGIN + pathname);
    const entry = pageBundles(html);
    for (const file of entry) scripts.add(file);
    for (const url of pageWasm(html)) wasm.add(url);
    strings ??= pageStrings(html);
    for (const runtime of entry.filter((file) => file.startsWith("runtime~"))) {
      const text = await (await get(ASSETS + runtime)).text();
      for (const file of runtimeChunks(text)) scripts.add(file);
    }
  }
  if (![...scripts].some((file) => file.startsWith("figma_app-"))) throw new Error("No page loaded Figma's editor");
  log(`Editor: ${scripts.size} scripts, ${wasm.size} WebAssembly files`);
  const { paths: js, missing } = await downloadAll([...scripts].map((file) => ASSETS + file), path.join(dir, "js"), (url) => url.slice(ASSETS.length), log);
  const { paths: wasmPaths } = await downloadAll([...wasm], path.join(dir, "wasm"), (url) => url.split("/").slice(-3).join("-"), log);
  let stringsPath = null;
  if (strings) [stringsPath] = (await downloadAll([ASSETS + strings], dir, () => strings, log)).paths;
  return { js, wasm: wasmPaths, strings: stringsPath, missing };
}
