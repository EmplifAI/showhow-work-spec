import { createHash } from "node:crypto";

export { createOpenAICompatibleGenerator, generateWorkSpecDraft } from "./ai.js";

export const WORK_SPEC_SCHEMA_VERSION = "work-spec-v1";

const STEP_FIELDS = [
  "action_canonical",
  "human_instruction",
  "points",
  "cautions",
  "objects",
  "tools",
  "start_conditions",
  "completion_conditions",
  "quality_checks",
  "safety_constraints",
  "expected_duration_ms",
  "exceptions",
  "recovery_actions",
];

const FIELD_RISK = {
  safety_constraints: "critical",
  quality_checks: "high",
  completion_conditions: "high",
  start_conditions: "high",
  action_canonical: "medium",
  tools: "medium",
  objects: "medium",
  expected_duration_ms: "medium",
  exceptions: "medium",
  recovery_actions: "medium",
  human_instruction: "low",
  points: "low",
  cautions: "low",
};

const GLOBAL_FIELDS = {
  goal: ["goal_changed", "medium"],
  applicability: ["applicability_changed", "medium"],
  preconditions: ["precondition_changed", "high"],
  success_criteria: ["success_criteria_changed", "high"],
  quality_constraints: ["quality_constraint_changed", "high"],
  safety_constraints: ["safety_constraint_changed", "critical"],
  forbidden_actions: ["forbidden_action_changed", "critical"],
  escalation_conditions: ["escalation_condition_changed", "critical"],
};

const equal = (left, right) => JSON.stringify(left ?? null) === JSON.stringify(right ?? null);

export function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, canonicalize(value[key])]),
    );
  }
  return value;
}

export function hashWorkSpec(spec) {
  return createHash("sha256").update(JSON.stringify(canonicalize(spec))).digest("hex");
}

export function validateWorkSpec(spec) {
  const errors = [];
  if (!spec || typeof spec !== "object" || Array.isArray(spec)) {
    return { ok: false, errors: ["The work spec must be a JSON object."] };
  }
  if (spec.schema_version !== WORK_SPEC_SCHEMA_VERSION) {
    errors.push(`schema_version must be ${WORK_SPEC_SCHEMA_VERSION}.`);
  }
  if (!String(spec.process_id || "").trim()) errors.push("process_id is required.");
  if (!Array.isArray(spec.steps) || spec.steps.length === 0) errors.push("steps must contain at least one step.");

  for (const [index, step] of (spec.steps || []).entries()) {
    const label = `steps[${index}]`;
    if (!String(step?.step_key || "").trim()) errors.push(`${label}.step_key is required.`);
    if (!String(step?.human_instruction || "").trim()) errors.push(`${label}.human_instruction is required.`);
    if (step?.order !== index + 1) errors.push(`${label}.order must be ${index + 1}.`);
    if (step?.timing?.status === "timed") {
      const { start_sec: start, end_sec: end } = step.timing;
      if (!(Number.isFinite(start) && Number.isFinite(end) && end > start)) {
        errors.push(`${label}.timing must have a finite end_sec greater than start_sec.`);
      }
    }
  }

  const keys = (spec.steps || []).map((step) => step?.step_key).filter(Boolean);
  if (new Set(keys).size !== keys.length) errors.push("step_key values must be unique.");
  return { ok: errors.length === 0, errors };
}

export function diffWorkSpecs(baseSpec, proposedSpec) {
  const changes = [];
  const baseSteps = new Map((baseSpec?.steps || []).map((step) => [step.step_key, step]));
  const proposedSteps = new Map((proposedSpec?.steps || []).map((step) => [step.step_key, step]));

  for (const [key, before] of baseSteps) {
    const after = proposedSteps.get(key);
    if (!after) {
      changes.push({ type: "step_removed", step_key: key, field: null, before, after: null, risk: "medium" });
      continue;
    }
    for (const field of STEP_FIELDS) {
      if (!equal(before[field], after[field])) {
        const removed = Array.isArray(before[field])
          ? before[field].filter((item) => !(after[field] || []).some((candidate) => equal(item, candidate)))
          : [];
        changes.push({
          type: "step_modified",
          step_key: key,
          field,
          before: before[field] ?? null,
          after: after[field] ?? null,
          removed,
          risk: FIELD_RISK[field] || "low",
        });
      }
    }
  }

  for (const [key, after] of proposedSteps) {
    if (!baseSteps.has(key)) {
      changes.push({ type: "step_added", step_key: key, field: null, before: null, after, risk: "medium" });
    }
  }

  const baseOrder = [...baseSteps.keys()].filter((key) => proposedSteps.has(key));
  const proposedOrder = [...proposedSteps.keys()].filter((key) => baseSteps.has(key));
  if (!equal(baseOrder, proposedOrder)) {
    changes.push({ type: "steps_reordered", step_key: null, field: "order", before: baseOrder, after: proposedOrder, risk: "medium" });
  }

  for (const [field, [type, risk]] of Object.entries(GLOBAL_FIELDS)) {
    if (!equal(baseSpec?.[field], proposedSpec?.[field])) {
      const removed = Array.isArray(baseSpec?.[field])
        ? baseSpec[field].filter((item) => !(proposedSpec?.[field] || []).some((candidate) => equal(item, candidate)))
        : [];
      changes.push({ type, step_key: null, field, before: baseSpec?.[field] ?? null, after: proposedSpec?.[field] ?? null, removed, risk });
    }
  }

  return changes;
}

export function classifyDiffRisk(changes) {
  for (const risk of ["critical", "high", "medium", "low"]) {
    if (changes.some((change) => change.risk === risk)) return risk;
  }
  return "low";
}

export function suggestedVersionBump(risk) {
  if (risk === "critical" || risk === "high") return "major";
  if (risk === "medium") return "minor";
  return "patch";
}

export function checkSafetyRegressions(baseSpec, proposedSpec) {
  const changes = diffWorkSpecs(baseSpec, proposedSpec);
  const sensitiveFields = new Set(["safety_constraints", "quality_checks", "quality_constraints", "forbidden_actions", "escalation_conditions"]);
  const regressions = changes.filter((change) => sensitiveFields.has(change.field) && change.removed?.length);
  return {
    ok: regressions.length === 0,
    risk: classifyDiffRisk(changes),
    suggested_version_bump: suggestedVersionBump(classifyDiffRisk(changes)),
    regressions,
    changes,
  };
}
