// Writes a title, description and area for flags that have none, from
// Figma's own code, with Claude
//
//   node scripts/describe.mjs                 the flags with no title yet
//   node scripts/describe.mjs --names a,b     these flags, again
//   node scripts/describe.mjs --all           every active flag, again
//   node scripts/describe.mjs --limit 200     at most this many (300)
//   node scripts/describe.mjs --export dir    the batches as files, to describe by hand
//   node scripts/describe.mjs --import dir    results written for those batches
//
// Flags edited by hand ("source": "human") are kept unless they're named
// with --names. Needs ANTHROPIC_API_KEY, except for --export and --import

import fs from "node:fs/promises";
import path from "node:path";
import { ROOT, activeNames, load, save, undescribed } from "./lib/catalog.mjs";
import { buildContexts } from "./lib/context.mjs";
import { downloadEditor } from "./lib/figma.mjs";
import { SCHEMA, SYSTEM, flagBlock, tidy } from "./lib/prompt.mjs";

// A file anyone can view, to load Figma's editor from, and the sign-in
// page for its own scripts. FIGMA_PUBLIC_FILE replaces the file
const PAGES = [process.env.FIGMA_PUBLIC_FILE || "/design/IDVXk0yZaJ1CQvIZn14AkA/figma-design-system-sample", "/login"];
const CACHE = path.join(ROOT, ".cache");
const MODEL = process.env.FIGMA_FLAGS_MODEL || "claude-opus-5-5";
const BATCH = 25;
const PARALLEL = 4;

const arg = (name) => {
  const index = process.argv.indexOf(name);
  return index > 0 ? process.argv[index + 1] : undefined;
};
const log = (message) => console.log(message);

function pick(catalog) {
  const names = arg("--names");
  if (names) return names.split(",").map((name) => name.trim()).filter((name) => catalog.flags[name]);
  if (process.argv.includes("--all")) return activeNames(catalog).filter((name) => catalog.flags[name].source !== "human");
  return undescribed(catalog);
}

/** Batches of flags next to their neighbors by name, as related flags share prefixes */
function batches(names) {
  const sorted = [...names].sort();
  const out = [];
  for (let i = 0; i < sorted.length; i += BATCH) out.push(sorted.slice(i, i + BATCH));
  return out;
}

function userMessage(batch, catalog, contexts) {
  return `Describe these ${batch.length} flags.\n\n${batch.map((name) => flagBlock(name, catalog.flags[name], contexts[name])).join("\n\n")}`;
}

/** Puts what was written for `batch` into the catalog. Returns how many were kept */
function apply(catalog, batch, entries, contexts) {
  let kept = 0;
  for (const entry of entries ?? []) {
    if (!batch.includes(entry?.name)) continue;
    const result = tidy(entry);
    if (result.error) {
      log(`Skipped ${entry.name}: ${result.error}`);
      continue;
    }
    Object.assign(catalog.flags[entry.name], result, {
      basis: contexts[entry.name]?.inCode ? "code" : "name",
      source: "ai",
    });
    kept++;
  }
  return kept;
}

async function evidence(names) {
  const editor = await downloadEditor(PAGES, path.join(CACHE, "editor"), { log });
  return buildContexts(names, editor, { log });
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
          output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
          system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
          messages: [{ role: "user", content: userMessage(batch, catalog, contexts) }],
        });
        if (response.stop_reason === "refusal") throw new Error(`declined (${response.stop_details?.category ?? "no category"})`);
        if (response.stop_reason === "max_tokens") throw new Error("ran out of tokens");
        const text = response.content.filter((block) => block.type === "text").map((block) => block.text).join("");
        const kept = apply(catalog, batch, JSON.parse(text).flags, contexts);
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
  await fs.writeFile(path.join(dir, "INSTRUCTIONS.md"), `${SYSTEM}\n\nAnswer with JSON matching this schema, in a file named like the batch with .json:\n\n${JSON.stringify(SCHEMA, null, 2)}\n`);
  const list = batches(names);
  for (const [index, batch] of list.entries()) {
    await fs.writeFile(path.join(dir, `${String(index + 1).padStart(3, "0")}.md`), `${userMessage(batch, catalog, contexts)}\n`);
  }
  await fs.writeFile(path.join(dir, "contexts.json"), JSON.stringify(Object.fromEntries(names.map((name) => [name, { inCode: contexts[name].inCode }]))));
  log(`${list.length} batches in ${dir}`);
}

async function importResults(catalog, dir) {
  const inCode = JSON.parse(await fs.readFile(path.join(dir, "contexts.json"), "utf8"));
  let done = 0;
  for (const file of (await fs.readdir(dir)).filter((file) => /^\d+\.json$/.test(file)).sort()) {
    const batchText = await fs.readFile(path.join(dir, file.replace(/\.json$/, ".md")), "utf8");
    const batch = [...batchText.matchAll(/^## (\S+)$/gm)].map((match) => match[1]);
    const { flags } = JSON.parse(await fs.readFile(path.join(dir, file), "utf8"));
    const kept = apply(catalog, batch, flags, inCode);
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
