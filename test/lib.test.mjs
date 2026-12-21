import assert from "node:assert/strict";
import test from "node:test";
import { initialOptions, pageFlags, runtimeChunks } from "../scripts/lib/figma.mjs";
import { tidy } from "../scripts/lib/prompt.mjs";

test("reads every flag a page names, on or off", () => {
  const html = `<script nonce="x" type="application/json" data-initial>${JSON.stringify({
    INITIAL_OPTIONS: { feature_flags: { a_on: true }, labmate_data: { statsig: { a_on: true, b_off: false, "<bad>": true } } },
  })}</script>`;
  assert.deepEqual(pageFlags(initialOptions(html)), { a_on: true, b_off: false });
});

test("finds a runtime's chunk files", () => {
  const runtime = 's.u=e=>12===e?"vendor-aaaaaaaaaaaaaaaa.min.js":""+(9===e?"quill":e)+"-"+({9:"bbbbbbbbbbbbbbbb",40:"cccccccccccccccc"})[e]+".min.js",s.g=1';
  assert.deepEqual(runtimeChunks(runtime).sort(), ["40-cccccccccccccccc.min.js", "quill-bbbbbbbbbbbbbbbb.min.js", "vendor-aaaaaaaaaaaaaaaa.min.js"]);
});

test("tidies a description to the house style", () => {
  const base = { area: "canvas", confidence: "high" };
  assert.deepEqual(tidy({ ...base, title: "Enables pen tool.", description: "Adds a pen." }), {
    ...base,
    title: "Pen tool",
    description: "Adds a pen",
  });
  assert.equal(tidy({ ...base, title: "Pen", description: "Adds a pen. Shows it first" }).description, "Adds a pen. Shows it first.");
  assert.equal(tidy({ ...base, title: "Pen", description: "Adds a pen, going by the name" }).description, "Adds a pen");
  assert.equal(tidy({ ...base, title: "Pen", description: "Likely adds a pen" }).description, "Adds a pen");
  assert.ok(tidy({ ...base, title: "Pen", description: "x", area: "nope" }).error);
});
