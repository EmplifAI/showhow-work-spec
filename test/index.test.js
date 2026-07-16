import test from "node:test";
import assert from "node:assert/strict";
import { checkSafetyRegressions, diffWorkSpecs, generateWorkSpecDraft, hashWorkSpec, validateWorkSpec } from "../src/index.js";

const spec = {
  schema_version: "work-spec-v1",
  process_id: "demo",
  name: "Demo",
  goal: "Complete the demo",
  steps: [{
    step_key: "one",
    order: 1,
    human_instruction: "Complete step one.",
    safety_constraints: ["Wear eye protection."],
    timing: { status: "untimed", start_sec: null, end_sec: null },
  }],
  safety_constraints: ["Keep the work area clear."],
};

test("validates a minimal work spec", () => {
  assert.deepEqual(validateWorkSpec(spec), { ok: true, errors: [] });
});

test("canonical hash does not depend on object key order", () => {
  assert.equal(hashWorkSpec({ a: 1, b: 2 }), hashWorkSpec({ b: 2, a: 1 }));
});

test("detects removal of a step safety constraint", () => {
  const proposed = structuredClone(spec);
  proposed.steps[0].safety_constraints = [];
  const result = checkSafetyRegressions(spec, proposed);
  assert.equal(result.ok, false);
  assert.equal(result.risk, "critical");
  assert.equal(result.suggested_version_bump, "major");
  assert.equal(result.regressions.length, 1);
});

test("detects stable-key reorder", () => {
  const base = { ...spec, steps: [
    { ...spec.steps[0], step_key: "one", order: 1 },
    { ...spec.steps[0], step_key: "two", order: 2 },
  ] };
  const proposed = { ...base, steps: [
    { ...base.steps[1], order: 1 },
    { ...base.steps[0], order: 2 },
  ] };
  assert.ok(diffWorkSpecs(base, proposed).some((change) => change.type === "steps_reordered"));
});

test("generates and validates a draft through a model adapter", async () => {
  const draft = await generateWorkSpecDraft({
    sourceText: "Place the sample on the bench.",
    processId: "generated-demo",
    generate: async () => JSON.stringify({
      name: "Generated demo",
      goal: "Prepare a sample",
      steps: [{ step_key: "place-sample", human_instruction: "Place the sample on the bench." }],
    }),
  });
  assert.equal(draft.schema_version, "work-spec-v1");
  assert.equal(draft.process_id, "generated-demo");
  assert.equal(draft.steps[0].order, 1);
  assert.equal(validateWorkSpec(draft).ok, true);
});
