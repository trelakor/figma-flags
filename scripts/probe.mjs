// Tries flags in Figma's editor, to see what they do where the code alone
// doesn't say. Opens a file anyone can view, signed out, as Figma sends it
// and then once for each flag with that flag switched, and records what
// changed: the code that ran, the text on screen, the requests, the
// console and the screen itself
//
//   node scripts/probe.mjs --sample 30      flags found in Figma's code but
//                                           not described with high confidence
//   node scripts/probe.mjs --names a,b      these flags
//   node scripts/probe.mjs --out dir        where results go (.cache/probe)
//   node scripts/probe.mjs --sign-in        opens a window to sign in to a
//                                           throwaway account and pick a file
//                                           it can edit, kept in .cache
//   node scripts/probe.mjs --signed-in      tries flags in that account
//
// Signed in, it opens the account's file, which it can edit, and goes
// through the editor (selecting, the context menu, Actions, Dev Mode, the
// main menu) so more of what flags change shows. It changes nothing in the
// file itself, but a flag Figma hasn't released can, so the file should be
// one to lose
//
// Writes `<name>.md`, the evidence describe.mjs adds with `--probe dir`,
// `<name>.json`, and screenshots of what changed on screen. Needs a
// Chromium browser: CHROME_PATH, or Playwright's own

import fs from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";
import { ROOT, load } from "./lib/catalog.mjs";
import { withStrings } from "./lib/context.mjs";
import { ORIGIN, downloadEditor, getText } from "./lib/figma.mjs";

const PUBLIC_FILE = process.env.FIGMA_PUBLIC_FILE || "/design/IDVXk0yZaJ1CQvIZn14AkA/figma-design-system-sample";
const CACHE = path.join(ROOT, ".cache");
// The signed-in session and the file it opens. Its cookies sign in to the
// account, so it stays in .cache, readable only by its owner
const SESSION = path.join(CACHE, "figma-session.json");
const MOD = process.platform === "darwin" ? "Meta" : "Control";
const VIEWPORT = { width: 1440, height: 900 };
// Time for the file to finish opening after the page loads
const SETTLE = 12000;
const BASELINES = 3;
const PARALLEL = 3;
// Signed in, every load opens the same file in the same account, and loads
// at once would show each other's cursors
const PARALLEL_SIGNED_IN = 1;
// Changes smaller than this are noise: a closing brace, a counter
const MIN_REGION = 16;
const MAX_NEW = 6;
const MAX_LOST = 3;
const SNIPPET = 450;

const arg = (name) => {
  const index = process.argv.indexOf(name);
  return index > 0 ? process.argv[index + 1] : undefined;
};
const log = (message) => console.log(message);

/** A stable order for `names` that doesn't follow their names */
function shuffled(names, seed) {
  const hash = (text) => {
    let value = 2166136261;
    for (const char of `${seed}:${text}`) value = Math.imul(value ^ char.charCodeAt(0), 16777619) >>> 0;
    return value;
  };
  return [...names].sort((a, b) => hash(a) - hash(b));
}

function pick(catalog) {
  const names = arg("--names");
  if (names) return names.split(",").map((name) => name.trim()).filter((name) => catalog.flags[name]);
  const size = Number(arg("--sample") ?? 30);
  const seed = arg("--seed") ?? "figma-flags";
  const unclear = (confidence) =>
    Object.keys(catalog.flags).filter((name) => {
      const flag = catalog.flags[name];
      return !flag.removed && flag.basis === "code" && flag.confidence === confidence;
    });
  // Half of each, as "likely" and "guessed" flags differ in how much the code says
  const low = shuffled(unclear("low"), seed).slice(0, Math.ceil(size / 2));
  const medium = shuffled(unclear("medium"), seed).slice(0, size - low.length);
  return [...low, ...medium];
}

// Runs in the page before Figma's code, and switches `flip` the way Ligma
// does. Whether Figma reads it comes from the code that ran, as Figma
// copies its flags in bulk and reads the copy
function pageScript({ flip }) {
  window.__probe = { was: null };
  const isObject = (value) => value !== null && typeof value === "object";
  const patch = (options) => {
    if (!isObject(options) || !flip) return;
    const flags = isObject(options.feature_flags) ? options.feature_flags : null;
    const statsig = isObject(options.labmate_data?.statsig) ? options.labmate_data.statsig : null;
    // Signed in, Statsig's client starts from these, keyed by a hash of
    // each name (its `_DJB2`), and Figma asks it for most gates
    const boot = options.statsig_bootstrap_values;
    const gateSets = (Array.isArray(boot) ? boot : [boot]).filter((values) => isObject(values?.feature_gates));
    const gateKey = (hash) => {
      if (hash === "none") return flip;
      if (hash !== "djb2") return null;
      let key = 0;
      for (let i = 0; i < flip.length; i++) {
        key = (key << 5) - key + flip.charCodeAt(i);
        key &= key;
      }
      return String(key >>> 0);
    };
    const labmate = flags?.labmate_data_statsig_client_reads === true && statsig;
    let was = (labmate ? statsig[flip] : flags?.[flip]) === true;
    for (const values of gateSets) {
      const gate = values.feature_gates[gateKey(values.hash_used)];
      if (isObject(gate)) was = gate.value === true;
    }
    window.__probe.was = was;
    if (flags) flags[flip] = !was;
    if (statsig) statsig[flip] = !was;
    for (const values of gateSets) {
      const key = gateKey(values.hash_used);
      if (key == null) continue;
      const gate = values.feature_gates[key];
      if (isObject(gate)) gate.value = !was;
      else values.feature_gates[key] = { name: key, value: !was, rule_id: "default", id_type: "userID", secondary_exposures: [] };
    }
  };
  let options = window.INITIAL_OPTIONS;
  patch(options);
  Object.defineProperty(window, "INITIAL_OPTIONS", {
    configurable: true,
    enumerable: true,
    get: () => options,
    set: (next) => {
      options = next;
      try {
        patch(next);
      } catch {}
    },
  });
}

// Every bit of text a person could see or hear: text, labels, tooltips
function visibleText() {
  const out = new Set();
  const add = (text) => {
    const clean = text?.replace(/\s+/g, " ").trim();
    // Counts and badges change by themselves
    if (clean && clean.length < 200 && !/^[\d\s.,:%+-]*$/.test(clean)) out.add(clean);
  };
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node; (node = walker.nextNode()); ) {
    if (node.parentElement?.getClientRects().length) add(node.textContent);
  }
  for (const element of document.querySelectorAll("[aria-label],[title],[placeholder]")) {
    if (!element.getClientRects().length) continue;
    for (const name of ["aria-label", "title", "placeholder"]) add(element.getAttribute(name));
  }
  return [...out];
}

const requestKey = (request) => {
  const url = new URL(request.url());
  const pathname = url.pathname.replace(/\/[^/]*\d[^/]*/g, (part) => (/^\/[a-z_-]+$/i.test(part) ? part : "/:id"));
  return `${request.method()} ${url.host}${pathname}`;
};
// Queries carry ids that differ every load
const consoleKey = (text) => text.replace(/\?[^\s"'`]*/g, "?…").replace(/\d+(\.\d+)?/g, "#").slice(0, 300);

/**
 * For each script, a byte per character of its code: 1 where the code ran.
 * Ranges nest, so the innermost, painted last, says
 */
function ranCode(coverage) {
  const maps = new Map();
  for (const script of coverage) {
    if (!script.url.startsWith(`${ORIGIN}/`)) continue;
    const ranges = script.functions.flatMap((fn) => fn.ranges);
    let length = 0;
    for (const range of ranges) length = Math.max(length, range.endOffset);
    ranges.sort((a, b) => b.endOffset - b.startOffset - (a.endOffset - a.startOffset));
    const map = new Uint8Array(length);
    for (const range of ranges) map.fill(range.count > 0 ? 1 : 0, range.startOffset, range.endOffset);
    const seen = maps.get(script.url);
    if (seen) for (let i = 0; i < Math.min(seen.length, map.length); i++) map[i] |= seen[i];
    maps.set(script.url, map);
  }
  return maps;
}

// Where the editor is gone through, signed in, each step from where the
// last left off. Each ends with a screenshot and the text on screen. Dev
// Mode is last, as a free account gets a wall it can't leave by keyboard
const LAYER = { x: VIEWPORT.width / 2, y: VIEWPORT.height / 2 - 50 };
const TOUR = [
  { step: "selected a layer", act: (page) => page.mouse.click(LAYER.x, LAYER.y) },
  { step: "opened its context menu", act: (page) => page.mouse.click(LAYER.x, LAYER.y, { button: "right" }) },
  { step: "opened Actions", act: async (page) => (await page.keyboard.press("Escape"), page.keyboard.press(`${MOD}+K`)) },
  { step: "opened the Agents panel", act: async (page) => (await page.keyboard.press("Escape"), page.mouse.click(28, 150)) },
  { step: "opened the Assets panel", act: (page) => page.mouse.click(28, 205) },
  { step: "opened the Prototype tab", act: (page) => page.mouse.click(1299, 60) },
  { step: "opened the main menu", act: (page) => page.mouse.click(28, 32) },
  { step: "switched to Dev Mode", act: async (page) => (await page.keyboard.press("Escape"), page.keyboard.press("Shift+D")) },
];
// Loads before the baselines, signed in, as Figma changes what it shows an
// account the first few times (tips, panels) and keeps that on its servers
const WARM_UP = 2;

/** One load of the file, with `flip` switched if given */
async function open(browser, userAgent, flip = null, session = null) {
  const context = await browser.newContext({ viewport: VIEWPORT, userAgent, locale: "en-US", storageState: session?.state });
  try {
    await context.addInitScript(pageScript, { flip });
    const page = await context.newPage();
    const requests = new Set();
    const messages = new Set();
    const errors = new Set();
    page.on("request", (request) => requests.add(requestKey(request)));
    page.on("console", (message) => {
      if (["error", "warning", "log", "info"].includes(message.type())) messages.add(`${message.type()}: ${consoleKey(message.text())}`);
    });
    page.on("pageerror", (error) => errors.add(consoleKey(error.message)));
    const cdp = await context.newCDPSession(page);
    await cdp.send("Profiler.enable");
    await cdp.send("Profiler.startPreciseCoverage", { callCount: true, detailed: true });
    await page.goto(ORIGIN + (session?.file ?? PUBLIC_FILE), { waitUntil: "load", timeout: 90000 });
    await page.waitForTimeout(SETTLE);
    const shots = [{ step: "opened the file", png: await page.screenshot() }];
    const text = new Set(await page.evaluate(visibleText));
    for (const { step, act } of session ? TOUR : []) {
      await act(page);
      await page.waitForTimeout(1500);
      shots.push({ step, png: await page.screenshot() });
      for (const item of await page.evaluate(visibleText)) text.add(item);
    }
    const probe = await page.evaluate(() => window.__probe);
    const { result } = await cdp.send("Profiler.takePreciseCoverage");
    return { flip, shots, text, requests, messages, errors, was: probe?.was, code: ranCode(result) };
  } finally {
    await context.close();
  }
}

/** Spans of code that ran in `run` and in none of `others`, close ones joined */
function codeOnlyIn(run, others) {
  const spans = [];
  for (const [url, map] of run.code) {
    // Code from a script another load never had ran only here
    const theirs = others.map((other) => other.code.get(url) ?? new Uint8Array(0));
    let start = -1;
    let last = -1;
    for (let i = 0; i < map.length; i++) {
      if (map[i] !== 1) continue;
      let elsewhere = false;
      for (const other of theirs) if (other[i] === 1) elsewhere = true;
      if (elsewhere) continue;
      if (start >= 0 && i - last > 40) {
        if (last + 1 - start >= MIN_REGION) spans.push({ url, start, end: last + 1 });
        start = -1;
      }
      if (start < 0) start = i;
      last = i;
    }
    if (start >= 0 && last + 1 - start >= MIN_REGION) spans.push({ url, start, end: last + 1 });
  }
  return spans;
}

/** The code that ran in every one of `runs` */
function ranInAll(runs) {
  const code = new Map();
  for (const [url, map] of runs[0].code) {
    const all = Uint8Array.from(map);
    for (const other of runs.slice(1)) {
      const theirs = other.code.get(url) ?? new Uint8Array(0);
      for (let i = 0; i < all.length; i++) all[i] &= theirs[i] ?? 0;
    }
    code.set(url, all);
  }
  return { code };
}

const scripts = new Map();
async function source(url) {
  if (!scripts.has(url)) {
    const file = path.join(CACHE, "editor", "js", url.split("/").pop());
    scripts.set(
      url,
      fs.readFile(file, "utf8").catch(() => getText(url)),
    );
  }
  return scripts.get(url);
}

const nameAt = (text, index, name) => !/[A-Za-z0-9_]/.test(text[index - 1] ?? "") && !/[A-Za-z0-9_]/.test(text[index + name.length] ?? "");
// Lists of every flag, which run as Figma starts, name flags without
// reading them: `flagName:"x"`, `X="x"`, `name:"x",getDisplayName`
const isDefinition = (text, index) => /(?:flagName:|[A-Z0-9_]=|name:)"$/.test(text.slice(Math.max(0, index - 12), index));

/** How many places that name `name` ran in `run`: where Figma reads it */
async function ranMentions(run, name) {
  let count = 0;
  for (const [url, map] of run.code) {
    const text = await source(url);
    for (let index = text.indexOf(name); index >= 0; index = text.indexOf(name, index + 1)) {
      if (map[index] === 1 && nameAt(text, index, name) && !isDefinition(text, index)) count++;
    }
  }
  return count;
}

/** Which of `names` the code that ran in `run` names */
async function ranAny(run, names) {
  const pattern = new RegExp(`(?<![A-Za-z0-9_])(${[...names].sort((a, b) => b.length - a.length).join("|")})(?![A-Za-z0-9_])`, "g");
  const found = new Set();
  for (const [url, map] of run.code) {
    const text = await source(url);
    for (const match of text.matchAll(pattern)) if (map[match.index] === 1 && !isDefinition(text, match.index)) found.add(match[1]);
  }
  return found;
}

/** The spans most likely to be the flag's own code, as text */
async function snippets(spans, name, strings, max) {
  const scored = [];
  for (const span of spans) {
    const text = await source(span.url);
    // Code near the flag's own name is what it guards, more often than not
    const nearby = text.slice(Math.max(0, span.start - 3000), span.end + 3000).includes(name);
    scored.push({ ...span, text, nearby });
  }
  scored.sort((a, b) => b.nearby - a.nearby || b.end - b.start - (a.end - a.start));
  return scored.slice(0, max).map(({ text, start, end }) => {
    const before = text.slice(Math.max(0, start - 120), start);
    const body = text.slice(start, Math.min(end, start + SNIPPET)) + (end - start > SNIPPET ? "…" : "");
    return withStrings(`…${before}⟦${body}⟧`, strings);
  });
}

const minus = (set, ...others) => [...set].filter((item) => others.every((other) => !other.has(item)));
const inAll = (sets) => [...sets[0]].filter((item) => sets.every((set) => set.has(item)));

/** Changed pixels between screenshots, leaving out those that change anyway */
async function screenDiff(page, after, befores) {
  const encode = (buffer) => `data:image/png;base64,${buffer.toString("base64")}`;
  return page.evaluate(
    async ({ after, befores }) => {
      const pixels = async (url) => {
        const image = new Image();
        image.src = url;
        await image.decode();
        const canvas = new OffscreenCanvas(image.width, image.height);
        const context = canvas.getContext("2d");
        context.drawImage(image, 0, 0);
        return { image, data: context.getImageData(0, 0, image.width, image.height).data, width: image.width, height: image.height };
      };
      const [shot, ...bases] = await Promise.all([after, ...befores].map(pixels));
      const differs = (a, b, i) => Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 48;
      let changed = 0;
      let box = null;
      for (let y = 0; y < shot.height; y++) {
        for (let x = 0; x < shot.width; x++) {
          const i = (y * shot.width + x) * 4;
          // A pixel that differs between the loads as Figma sends them is noise
          if (bases.length > 1 && differs(bases[0].data, bases[1].data, i)) continue;
          if (!differs(shot.data, bases[0].data, i)) continue;
          changed++;
          box = box ? { x0: Math.min(box.x0, x), y0: Math.min(box.y0, y), x1: Math.max(box.x1, x), y1: Math.max(box.y1, y) } : { x0: x, y0: y, x1: x, y1: y };
        }
      }
      const share = changed / (shot.width * shot.height);
      if (!box || share < 0.0005) return { share, box: null, crops: null };
      // The changed area with a margin, from both screenshots
      const pad = 40;
      const x = Math.max(0, box.x0 - pad);
      const y = Math.max(0, box.y0 - pad);
      const w = Math.min(shot.width, box.x1 + pad) - x;
      const h = Math.min(shot.height, box.y1 + pad) - y;
      const crop = async (image) => {
        const canvas = new OffscreenCanvas(w, h);
        canvas.getContext("2d").drawImage(image, x, y, w, h, 0, 0, w, h);
        const blob = await canvas.convertToBlob({ type: "image/png" });
        const bytes = new Uint8Array(await blob.arrayBuffer());
        let binary = "";
        for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        return btoa(binary);
      };
      return { share, box: { x, y, w, h }, crops: { before: await crop(bases[0].image), after: await crop(shot.image) } };
    },
    { after: encode(after), befores: befores.map(encode) },
  );
}

/** What changed with `run`'s flag switched, before leaving out what changes for any flag */
async function measure(run, baselines, common, page, out) {
  const name = run.flip;
  const result = {
    name,
    switchedTo: run.was == null ? null : !run.was,
    reads: await ranMentions(run, name),
    appeared: minus(run.text, ...baselines.map((base) => base.text)),
    gone: minus(new Set(inAll(baselines.map((base) => base.text))), run.text),
    added: minus(run.requests, ...baselines.map((base) => base.requests)),
    dropped: minus(new Set(inAll(baselines.map((base) => base.requests))), run.requests),
    console: minus(run.messages, ...baselines.map((base) => base.messages)),
    errors: minus(run.errors, ...baselines.map((base) => base.errors)),
    images: [],
  };
  result.ran = codeOnlyIn(run, baselines);
  result.stopped = codeOnlyIn(common, [run]);
  // The step where the screen changed most
  let diff = { share: 0, box: null, crops: null };
  for (const [index, shot] of run.shots.entries()) {
    const befores = baselines.map((base) => base.shots[index]?.png).filter(Boolean);
    if (!befores.length) continue;
    const next = await screenDiff(page, shot.png, befores);
    if (next.share > diff.share) diff = { ...next, step: shot.step };
  }
  result.screen = { share: diff.share, box: diff.box, step: diff.step };
  if (diff.crops) {
    for (const which of ["before", "after"]) {
      const file = path.join(out, `${name}.${which}.png`);
      await fs.writeFile(file, Buffer.from(diff.crops[which], "base64"));
      result.images.push(file);
    }
  }
  return result;
}

const LISTS = ["appeared", "gone", "added", "dropped", "console", "errors"];
const overlaps = (a, b) => a.url === b.url && a.start < b.end && b.start < a.end;

/**
 * Leaves out what changed for many of the flags tried, as that comes from
 * loading the page or from switching any flag (Statsig logs a mismatch for
 * each), not from what one flag does
 */
function withoutShared(results) {
  const done = results.filter((result) => !result.failed);
  const limit = Math.max(3, Math.ceil(done.length * 0.2));
  for (const key of LISTS) {
    const counts = new Map();
    for (const result of done) for (const item of result[key]) counts.set(item, (counts.get(item) ?? 0) + 1);
    for (const result of done) result[key] = result[key].filter((item) => counts.get(item) < limit);
  }
  for (const key of ["ran", "stopped"]) {
    const shared = (span) => done.filter((other) => other[key].some((theirs) => overlaps(span, theirs))).length >= limit;
    const keep = done.map((result) => result[key].filter((span) => !shared(span)));
    done.forEach((result, index) => (result[key] = keep[index]));
  }
}

const quote = (items, max = 12) =>
  items.slice(0, max).map((item) => `"${item}"`).join(", ") + (items.length > max ? `, and ${items.length - max} more` : "");

/** The evidence for one flag, as a person and Claude read it */
async function write(result, strings, out) {
  const { name } = result;
  const state = result.switchedTo == null ? "switched" : result.switchedTo ? "turned on (it's off there)" : "turned off (it's on there)";
  const how = signedIn
    ? `signed in, opening a file it can edit and going through the editor (${["opened the file", ...TOUR.map((step) => step.step)].join(", ")})`
    : "signed out, opening a file to view it";
  const lines = [`Tried in Figma's editor, ${how}, with the flag ${state}:`];
  lines.push(result.reads ? `- Code that reads it ran while the file opened, in ${result.reads} ${result.reads === 1 ? "place" : "places"}` : "- No code that reads it ran while the file opened, so what it does happens somewhere else");
  if (result.errors.length) lines.push(`- Errors only with it switched: ${quote(result.errors, 4)}`);
  if (result.appeared.length) lines.push(`- Text that appeared: ${quote(result.appeared)}`);
  if (result.gone.length) lines.push(`- Text that went away: ${quote(result.gone)}`);
  if (result.added.length) lines.push(`- Requests made only with it switched: ${result.added.slice(0, 10).join(", ")}`);
  if (result.dropped.length) lines.push(`- Requests no longer made: ${result.dropped.slice(0, 10).join(", ")}`);
  if (result.console.length) lines.push(`- Console messages only with it switched: ${quote(result.console, 6)}`);
  const { box, share } = result.screen;
  if (box) lines.push(`- The screen changed most once it ${result.screen.step}: ${(share * 100).toFixed(2)}% of it, in the ${box.w}×${box.h} area at ${box.x},${box.y} of a ${VIEWPORT.width}×${VIEWPORT.height} window (before and after attached)`);
  if (result.ran.length) {
    lines.push(`- Code that ran only with it switched (${result.ran.length} places; the part between ⟦ ⟧ ran, after the code before it):`);
    for (const snippet of await snippets(result.ran, name, strings, MAX_NEW)) lines.push(`  ${snippet}`);
  }
  if (result.stopped.length) {
    lines.push(`- Code that stopped running (${result.stopped.length} places):`);
    for (const snippet of await snippets(result.stopped, name, strings, MAX_LOST)) lines.push(`  ${snippet}`);
  }
  result.changed = LISTS.some((key) => result[key].length) || result.ran.length > 0 || result.stopped.length > 0 || !!box;
  if (result.reads && !result.changed) lines.push(`- Nothing else changed: not the screen, its text, the requests or the code that ran. What it does needs more than ${signedIn ? "this" : "opening a file signed out"}`);
  result.evidence = lines.join("\n");
  await fs.writeFile(path.join(out, `${name}.md`), `${result.evidence}\n`);
  const { ran, stopped, evidence, ...rest } = result;
  await fs.writeFile(path.join(out, `${name}.json`), `${JSON.stringify({ ...rest, ran: ran.length, stopped: stopped.length }, null, 2)}\n`);
}

function userAgentFor(version) {
  const major = version.split(".")[0];
  const platform =
    process.platform === "darwin" ? "Macintosh; Intel Mac OS X 10_15_7" : process.platform === "win32" ? "Windows NT 10.0; Win64; x64" : "X11; Linux x86_64";
  return `Mozilla/5.0 (${platform}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${major}.0.0.0 Safari/537.36`;
}

/** A window to sign in to a throwaway account in and open a file it can edit, which is kept */
async function signIn() {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, headless: false });
  const context = await browser.newContext({ viewport: null, userAgent: userAgentFor(browser.version()), locale: "en-US" });
  const page = await context.newPage();
  await page.goto(`${ORIGIN}/login`);
  log("Sign in to a throwaway Figma account in the window, with its email and password, then open a file it can edit");
  log(`One way: open ${ORIGIN}${PUBLIC_FILE} and duplicate it to the account's drafts`);
  const publicKey = PUBLIC_FILE.split("/")[2];
  try {
    for (;;) {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      for (const tab of context.pages()) {
        const match = new URL(tab.url()).pathname.match(/^\/design\/([A-Za-z0-9]+)(\/[^/?#]*)?/);
        if (!match || match[1] === publicKey) continue;
        const ready = await tab
          .evaluate(() => {
            const options = window.INITIAL_OPTIONS;
            return !!options?.user_data?.id;
          })
          .catch(() => false);
        if (!ready) continue;
        await fs.mkdir(CACHE, { recursive: true });
        const state = await context.storageState();
        await fs.writeFile(SESSION, JSON.stringify({ file: match[0], state }), { mode: 0o600 });
        log(`Kept the session and ${match[0]} in ${path.relative(ROOT, SESSION)}`);
        return;
      }
      if (!browser.isConnected()) throw new Error("The window closed before a file was opened");
    }
  } finally {
    await browser.close().catch(() => {});
  }
}

if (process.argv.includes("--sign-in")) {
  await signIn();
  process.exit(0);
}

const signedIn = process.argv.includes("--signed-in");
const session = signedIn ? JSON.parse(await fs.readFile(SESSION, "utf8").catch(() => { throw new Error("No session yet: run with --sign-in first"); })) : null;
const catalog = await load();
const names = pick(catalog);
const out = path.resolve(arg("--out") ?? path.join(CACHE, "probe"));
await fs.mkdir(out, { recursive: true });

const editor = await downloadEditor([PUBLIC_FILE, "/login"], path.join(CACHE, "editor"), { log });
const strings = editor.strings ? JSON.parse(await fs.readFile(editor.strings, "utf8")) : null;

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, headless: true });
const userAgent = userAgentFor(browser.version());
const page = await browser.newPage();
const started = Date.now();
try {
  log(`Opening the file ${BASELINES} times as Figma sends it${signedIn ? ", signed in" : ""}`);
  const parallel = signedIn ? PARALLEL_SIGNED_IN : PARALLEL;
  for (let i = 0; signedIn && i < WARM_UP; i++) await open(browser, userAgent, null, session);
  const baselines = [];
  for (let i = 0; i < BASELINES; i += parallel) {
    baselines.push(...(await Promise.all(Array.from({ length: Math.min(parallel, BASELINES - i) }, () => open(browser, userAgent, null, session)))));
  }
  // How much changes between two loads with nothing switched: the noise
  const noise = {
    code: codeOnlyIn(baselines[1], [baselines[0]]).length,
    text: minus(baselines[1].text, baselines[0].text).length,
    requests: minus(baselines[1].requests, baselines[0].requests).length,
  };
  log(`Noise between two plain loads: ${noise.code} code, ${noise.text} text, ${noise.requests} requests`);
  for (const [index, shot] of baselines[0].shots.entries()) await fs.writeFile(path.join(out, `baseline.${index}.png`), shot.png);
  const common = ranInAll(baselines);

  const results = [];
  const queue = [...names];
  const worker = async () => {
    for (let name; (name = queue.shift()); ) {
      try {
        const run = await open(browser, userAgent, name, session);
        const result = await measure(run, baselines, common, page, out);
        results.push(result);
        log(`${name}: ${result.reads ? `read in ${result.reads} places` : "not read"}, ${result.ran.length} ran, ${result.stopped.length} stopped`);
      } catch (error) {
        log(`${name} failed: ${error.message}`);
        results.push({ name, failed: error.message });
      }
    }
  };
  await Promise.all(Array.from({ length: parallel }, worker));
  withoutShared(results);
  // Code a flag that's never read changed is noise, kept until now to tell
  // what changes anyway. The engine's C++ reads some flags, which only the
  // screen would show
  for (const result of results) if (!result.failed && !result.reads) result.ran = result.stopped = [];
  for (const result of results) if (!result.failed) await write(result, strings, out);

  // Of every flag in the code that isn't clear, how many open a file at all
  const unclear = Object.keys(catalog.flags).filter((name) => {
    const flag = catalog.flags[name];
    return !flag.removed && flag.basis === "code" && flag.confidence !== "high";
  });
  const summary = {
    flags: names.length,
    read: results.filter((result) => result.reads).length,
    changed: results.filter((result) => result.changed).length,
    failed: results.filter((result) => result.failed).length,
    noise,
    unclearReadOnOpen: (await ranAny(baselines[0], unclear.filter((name) => /^[A-Za-z0-9_]+$/.test(name)))).size,
    unclear: unclear.length,
    minutes: Math.round((Date.now() - started) / 6000) / 10,
  };
  const rows = results.map((result) =>
    result.failed
      ? { name: result.name, failed: result.failed }
      : { name: result.name, reads: result.reads, changed: result.changed, ran: result.ran.length, stopped: result.stopped.length, text: result.appeared.length + result.gone.length, requests: result.added.length + result.dropped.length, screen: result.screen.share },
  );
  await fs.writeFile(path.join(out, "summary.json"), `${JSON.stringify({ summary, results: rows }, null, 2)}\n`);
  log(JSON.stringify(summary));
} finally {
  await browser.close();
}
