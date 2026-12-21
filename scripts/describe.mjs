// Writes a title, description and area for flags that have none, from
// Figma's own code, with Claude. With --experiments, for experiments, and
// their parts, instead
//
//   node scripts/describe.mjs                 the flags with no title yet
//   node scripts/describe.mjs --names a,b     these flags, again
//   node scripts/describe.mjs --all           every active flag, again
//   node scripts/describe.mjs --limit 200     at most this many (300)
//   node scripts/describe.mjs --export dir    the batches as files, to describe by hand
//   node scripts/describe.mjs --import dir    results written for those batches
//   node scripts/describe.mjs --probe dir     with what probe.mjs saw trying them
//   node scripts/describe.mjs --experiments   experiments, with any of these but --probe
//
// Flags edited by hand ("source": "human") are kept unless they're named
// with --names. Needs ANTHROPIC_API_KEY, except for --export and --import

import fs from "node:fs/promises";
import path from "node:path";
import { ROOT, activeExperiments, activeNames, load, save, undescribed, undescribedExperiments } from "./lib/catalog.mjs";
import { buildContexts, experimentContexts } from "./lib/context.mjs";
import { editorExperiments } from "./lib/experiments.mjs";
import { PAGES, downloadEditor } from "./lib/figma.mjs";
import { EXPERIMENT_SCHEMA, EXPERIMENT_SYSTEM, SCHEMA, SYSTEM, experimentBlock, flagBlock, tidy, tidyExperiment } from "./lib/prompt.mjs";

const CACHE = path.join(ROOT, ".cache");
const MODEL = process.env.FIGMA_FLAGS_MODEL || "claude-sonnet-5-6";
const BATCH = 25;
const PARALLEL = 4;

const arg = (name) => {
  const index = process.argv.indexOf(name);
  return index > 0 ? process.argv[index + 1] : undefined;
};
const log = (message) => console.log(message);

const FLAGS = {
  key: "flags",
  system: SYSTEM,
  schema: SCHEMA,
  active: activeNames,
  undescribed,
  contexts: buildContexts,
  block: (name, evidence) => flagBlock(name, evidence),
  tidy: (entry) => tidy(entry),
};
const EXPERIMENTS = {
  key: "experiments",
  system: EXPERIMENT_SYSTEM,
  schema: EXPERIMENT_SCHEMA,
  active: activeExperiments,
  undescribed: undescribedExperiments,
  contexts: async (names, editor, options) => experimentContexts(names, await editorExperiments(editor), editor, options),
  block: experimentBlock,
  tidy: tidyExperiment,
};
const KIND = process.argv.includes("--experiments") ? EXPERIMENTS : FLAGS;

function pick(catalog) {
  const entries = catalog[KIND.key];
  const names = arg("--names");
  if (names) return names.split(",").map((name) => name.trim()).filter((name) => entries[name]);
  if (process.argv.includes("--all")) return KIND.active(catalog).filter((name) => entries[name].source !== "human");
  return KIND.undescribed(catalog);
}

/** Batches of flags next to their neighbors by name, as related flags share prefixes */
function batches(names) {
  const sorted = [...names].sort();
  const out = [];
  for (let i = 0; i < sorted.length; i += BATCH) out.push(sorted.slice(i, i + BATCH));
  return out;
}

function userMessage(batch, catalog, contexts) {
  return `Describe these ${batch.length} ${KIND.key}.\n\n${batch.map((name) => KIND.block(name, contexts[name], catalog[KIND.key][name])).join("\n\n")}`;
}

/** The message with the screenshots of what changed when flags were tried */
async function userContent(batch, catalog, contexts) {
  const content = [{ type: "text", text: userMessage(batch, catalog, contexts) }];
  for (const name of batch) {
    const images = contexts[name]?.images ?? [];
    if (!images.length) continue;
    content.push({ type: "text", text: `${name}, before then after:` });
    for (const file of images) {
      content.push({ type: "image", source: { type: "base64", media_type: "image/png", data: (await fs.readFile(file)).toString("base64") } });
    }
  }
  return content;
}

/** Adds what probe.mjs wrote in `dir` to each flag's evidence */
async function addTried(contexts, dir) {
  let found = 0;
  for (const [name, evidence] of Object.entries(contexts)) {
    try {
      evidence.tried = (await fs.readFile(path.join(dir, `${name}.md`), "utf8")).trim();
      evidence.images = JSON.parse(await fs.readFile(path.join(dir, `${name}.json`), "utf8")).images ?? [];
      found++;
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
  log(`${found} flags were tried`);
}

/** Puts what was written for `batch` into the catalog. Returns how many were kept */
function apply(catalog, batch, entries, contexts) {
  let kept = 0;
  for (const entry of entries ?? []) {
    if (!batch.includes(entry?.name)) continue;
    const target = catalog[KIND.key][entry.name];
    const result = KIND.tidy(entry, target, contexts[entry.name]?.context);
    if (result.error) {
      log(`Skipped ${entry.name}: ${result.error}`);
      continue;
    }
    // One that has its text only gets that of parts that are new
    if (target.title && KIND === EXPERIMENTS && !arg("--names") && !(process.argv.includes("--all") && target.source !== "human")) {
      for (const [part, value] of Object.entries(result.parts)) {
        const { title = value.title, description = value.description } = target.parts[part];
        target.parts[part] = { ...value, ...(title && { title, description }) };
      }
      kept++;
      continue;
    }
    Object.assign(target, result, {
      basis: contexts[entry.name]?.basis ?? "name",
      source: "ai",
    });
    kept++;
  }
  return kept;
}

async function evidence(names) {
  const editor = await downloadEditor(PAGES, path.join(CACHE, "editor"), { log });
  return KIND.contexts(names, editor, { log });
}

async function describeWithClaude(catalog, names, contexts) {
  const { default: Anthropic } = await import("@anthropic-ai/sdk");
  const client = new Anthropic();
  const queue = batches(names);
  let done = 0;
  const failed = [];
  let saving = Promise.resolve();
  const worker = async () => {
    for (let batch; (batch = queue.shift()); ) {
      try {
        const response = await client.beta.messages.create({
          model: MODEL,
          max_tokens: 16000,
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          output_config: { effort: "medium", format: { type: "json_schema", schema: KIND.schema } },
          system: [{ type: "text", text: KIND.system, cache_control: { type: "ephemeral" } }],
          messages: [{ role: "user", content: await userContent(batch, catalog, contexts) }],
        });
        if (response.stop_reason === "refusal") throw new Error(`declined (${response.stop_details?.category ?? "no category"})`);
        if (response.stop_reason === "schema_enforcement_failed") throw new Error("didn't answer in the format asked for");
        if (response.stop_reason === "max_tokens") throw new Error("ran out of tokens");
        const text = response.content.filter((block) => block.type === "text").map((block) => block.text).join("");
        const kept = apply(catalog, batch, JSON.parse(text)[KIND.key], contexts);
        done += kept;
        log(`${batch[0]}…: ${kept} of ${batch.length}`);
        // Saved as it goes, so a failure later keeps what's done
        await (saving = saving.then(() => save(catalog)));
      } catch (error) {
        log(`Batch from ${batch[0]} failed: ${error.message}`);
        failed.push(...batch);
      }
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  return { done, failed };
}

async function exportBatches(catalog, names, contexts, dir) {
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, "INSTRUCTIONS.md"), `${KIND.system}\n\nAnswer with JSON matching this schema, in a file named like the batch with .json:\n\n${JSON.stringify(KIND.schema, null, 2)}\n`);
  const list = batches(names);
  for (const [index, batch] of list.entries()) {
    const images = batch.filter((name) => contexts[name]?.images?.length).map((name) => `- ${name}: ${contexts[name].images.join(", ")}`);
    const shots = images.length ? `\n\nScreenshots, before then after:\n${images.join("\n")}` : "";
    await fs.writeFile(path.join(dir, `${String(index + 1).padStart(3, "0")}.md`), `${userMessage(batch, catalog, contexts)}${shots}\n`);
  }
  await fs.writeFile(path.join(dir, "contexts.json"), JSON.stringify(Object.fromEntries(names.map((name) => [name, { basis: contexts[name].basis, context: contexts[name].context }]))));
  log(`${list.length} batches in ${dir}`);
}

async function importResults(catalog, dir) {
  const bases = JSON.parse(await fs.readFile(path.join(dir, "contexts.json"), "utf8"));
  let done = 0;
  for (const file of (await fs.readdir(dir)).filter((file) => /^\d+\.json$/.test(file)).sort()) {
    const batchText = await fs.readFile(path.join(dir, file.replace(/\.json$/, ".md")), "utf8");
    const batch = [...batchText.matchAll(/^## (\S+)$/gm)].map((match) => match[1]);
    const answer = JSON.parse(await fs.readFile(path.join(dir, file), "utf8"));
    const kept = apply(catalog, batch, answer[KIND.key], bases);
    if (kept < batch.length) log(`${file}: ${kept} of ${batch.length}`);
    done += kept;
  }
  await save(catalog);
  log(`Imported ${done}`);
}

const catalog = await load();
const importDir = arg("--import");
if (importDir) {
  await importResults(catalog, path.resolve(importDir));
} else {
  const limit = Number(arg("--limit") ?? 300);
  const names = pick(catalog).slice(0, limit);
  if (!names.length) {
    log("Nothing to describe");
  } else {
    const contexts = await evidence(names);
    if (arg("--probe") && KIND === FLAGS) await addTried(contexts, path.resolve(arg("--probe")));
    const exportDir = arg("--export");
    if (exportDir) {
      await exportBatches(catalog, names, contexts, path.resolve(exportDir));
    } else {
      const { done, failed } = await describeWithClaude(catalog, names, contexts);
      log(`Described ${done} of ${names.length}`);
      if (failed.length) process.exitCode = 1;
    }
  }
}
