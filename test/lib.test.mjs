import assert from "node:assert/strict";
import test from "node:test";
import { record } from "../scripts/experiments.mjs";
import { ownParts, undescribedExperiments } from "../scripts/lib/catalog.mjs";
import { findExperiments } from "../scripts/lib/experiments.mjs";
import { initialOptions, pageFlags, runtimeChunks } from "../scripts/lib/figma.mjs";
import { tidy, tidyExperiment } from "../scripts/lib/prompt.mjs";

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

const READER = '1(e,t,n){function S(e){return T(e,"getExperiment",!1)}function k(e){return T(e,"useExperiment",!1)}n.d(t,{F5:()=>S,sb:()=>d.s},{I7:k})}';
const file = (name, ...modules) => ({ file: name, text: `x({${modules.join(",")}})` });
const partsOf = (found) => Object.fromEntries(Object.entries(found).map(([name, { parts }]) => [name, parts]));

test("finds experiments, however Figma's code reads them", () => {
  const found = findExperiments([
    file("a.js", READER, '2(e,t,n){let q="aqua_enabled";n.d(t,{L4:()=>r,VK:()=>q},{q5:"exp_literal"});let r="exp_kept"}'),
    file(
      "b.js",
      // Two hooks one after the other, with the same minified names
      '3(e,t,n){var x=n(1);function a(){let{getConfig:e}=(0,x.I7)("exp_one");return u(()=>e().get("one_part",!1),[e])}function b(){let{getConfig:e}=(0,x.I7)("exp_two",!0);return u(()=>e().get("variant","control"),[e])}n.d(t,{A:()=>a})}',
      '4(e,t,n){var x=n(1),y=n(2),z=n(3);let o=(0,x.F5)(y.L4,!0).get(y.VK,!1),p=v.getExperimentBoolean(y.q5,"enabled",!1),w=(0,z.A)()}',
      // Not an experiment: another export, a minified name's other string, another module's I7
      '5(e,t,n){var x=n(1),y=n(9);let t="SLIDE";(0,x.sb)("exp_no"),(0,x.F5)(t),(0,y.I7)("exp_other")}',
      '6(e,t,n){a={type:"experiment",experimentName:"exp_view",defaults:{enabled:!1,limit:3}}}',
    ),
  ]);
  assert.deepEqual(partsOf(found), {
    exp_one: { one_part: "boolean" },
    exp_two: { variant: "string" },
    exp_kept: { aqua_enabled: "boolean" },
    exp_literal: { enabled: "boolean" },
    exp_view: { enabled: "boolean", limit: "number" },
  });
  assert.deepEqual(found.exp_two.defaults, { variant: "control" });
  assert.deepEqual(found.exp_view.defaults, { enabled: false, limit: 3 });
  // Used where the function that reads it is
  assert.equal(found.exp_one.uses.length, 1);
  assert.throws(() => findExperiments([file("a.js", "2(e,t,n){}")]));
});

test("finds the parts of the experiment that's read, and no other", () => {
  const found = findExperiments([
    file("a.js", READER),
    file(
      "b.js",
      // Another function reads a part of something else by the same name
      '3(e,t,n){var x=n(1);function a(){let{getConfig:n}=(0,x.I7)("exp_one");return()=>{if(q){return n().get("enabled",!0)}}}function b(e,n){return n().get("variant","control")}}',
      // Kept for the module, and read without get
      '4(e,t,n){let r;var x=n(1);function a(){let{getConfig:e}=(0,x.I7)("exp_kept");u(()=>(r=e,()=>{}),[e])}function b(){r().get("nudge",!1)}}',
      '5(e,t,n){var x=n(1);function a(){let{getConfig:t}=(0,x.I7)("exp_value");return()=>{let r=t(),s=r.value.variant}}}',
      '6(e,t,n){var x=n(1);function a(){(0,x.I7)("exp_aa").getConfig()}function b(e){return e.value.nope}}',
    ),
  ]);
  assert.deepEqual(partsOf(found), { exp_one: { enabled: "boolean" }, exp_kept: { nudge: "boolean" }, exp_value: { variant: null }, exp_aa: {} });
  assert.deepEqual(found.exp_one.defaults, { enabled: true });
});

test("records experiments added, changed, removed and back", () => {
  const found = (...names) => Object.fromEntries(names.map((name) => [name, { parts: { enabled: "boolean" } }]));
  const all = Array.from({ length: 12 }, (_, i) => `exp_${i}`);
  const catalog = { experiments: {} };
  const go = (experiments, date, complete = true) => record(catalog, experiments, { date, complete });
  assert.deepEqual(go(found(...all), "1").events, [{ date: "1", change: "start", kind: "experiment", count: 12 }]);
  assert.deepEqual(go(found(...all), "2"), { events: [], edited: false });
  // Some code missing says nothing of what isn't in it
  assert.deepEqual(go(found(...all.slice(1)), "3", false).events, []);
  assert.deepEqual(go(found(...all.slice(1)), "4").events.map(({ name, change }) => [name, change]), [["exp_0", "removed"]]);
  assert.equal(catalog.experiments.exp_0.removed, "4");
  assert.deepEqual(go(found(...all, "exp_new"), "5").events.map(({ name, change }) => [name, change]), [["exp_0", "returned"], ["exp_new", "added"]]);
  assert.throws(() => go(found("exp_0"), "6"));
  for (const experiment of Object.values(catalog.experiments)) experiment.title = "Done";
  assert.deepEqual(undescribedExperiments(catalog), []);
  // A new part to describe
  const next = found(...all, "exp_new");
  next.exp_1 = { parts: { enabled: "boolean", banner: "boolean", variant: "string" } };
  assert.deepEqual(go(next, "7"), { events: [], edited: true });
  assert.deepEqual(ownParts(catalog.experiments.exp_1), ["banner", "variant"]);
  assert.deepEqual(undescribedExperiments(catalog), ["exp_1"]);
  for (const part of ["banner", "variant"]) catalog.experiments.exp_1.parts[part].title = "Done";
  // Its versions too
  assert.deepEqual(undescribedExperiments(catalog), ["exp_1"]);
  catalog.experiments.exp_1.parts.variant.options = [];
  assert.deepEqual(undescribedExperiments(catalog), []);
  next.exp_1.defaults = { variant: "control" };
  assert.ok(go(next, "8").edited);
  assert.equal(catalog.experiments.exp_1.parts.variant.default, "control");
});

test("tidies an experiment with its parts", () => {
  const experiment = { parts: { enabled: { type: "boolean" }, banner: { type: "boolean" }, variant: { type: "string", default: "control" }, delay: { type: "number", default: -1 }, kind: { type: null } } };
  const entry = { title: "New banner", description: "Shows a banner.", area: "ui", confidence: "high" };
  const text = { title: "Banner", description: "Adds it." };
  const parts = [
    { name: "banner", ...text, options: [{ value: "x", title: "X" }] },
    // One the code doesn't have is left out, and the default is put in
    { name: "variant", ...text, options: [{ value: "big", title: "Big banner." }, { value: "made_up", title: "Made up" }] },
    { name: "delay", ...text, options: [] },
    { name: "kind", ...text, options: [{ value: "a", title: "A" }] },
    { name: "nope", ...text, options: [] },
  ];
  const described = { title: "Banner", description: "Adds it" };
  assert.deepEqual(tidyExperiment({ ...entry, parts }, experiment, 'case"big":case"a":').parts, {
    enabled: { type: "boolean" },
    banner: { type: "boolean", ...described },
    variant: { type: "string", default: "control", ...described, options: [{ value: "control", title: "No change" }, { value: "big", title: "Big banner" }] },
    delay: { type: "number", default: -1, ...described, options: [] },
    kind: { type: "string", ...described, options: [{ value: "a", title: "A" }] },
  });
  assert.ok(tidyExperiment({ ...entry, parts: [] }, experiment).error);
});
