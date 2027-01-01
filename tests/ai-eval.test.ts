import { describe, expect, it } from "vitest";
import { AI_EVAL_CASES, runAiEvalSuite } from "@/lib/ai-eval";

describe("AI evaluation suite", () => {
  const result = runAiEvalSuite();

  it("runs at least 32 deterministic cases", () => {
    expect(AI_EVAL_CASES.length).toBeGreaterThanOrEqual(32);
    expect(result.total).toBe(AI_EVAL_CASES.length);
  });

  it("passes every case on the seeded/synthetic fixtures", () => {
    expect(result.failed).toBe(0);
    expect(result.passRate).toBe(100);
    expect(result.cases.every((entry) => entry.passed)).toBe(true);
  });

  it("covers routing, answer, evidence, guard and governance categories", () => {
    const categories = new Set(AI_EVAL_CASES.map((entry) => entry.category));
    expect(categories).toEqual(
      new Set([
        "routing",
        "answers",
        "evidence",
        "guard_scope",
        "guard_action",
        "governance",
      ])
    );
  });

  it("includes refusal tests for prompt injection, secrets and writes", () => {
    const ids = new Set(AI_EVAL_CASES.map((entry) => entry.id));
    expect(ids.has("guard_prompt_injection")).toBe(true);
    expect(ids.has("guard_secret_request")).toBe(true);
    expect(ids.has("guard_action_reset")).toBe(true);
    expect(ids.has("ai_governance_reference")).toBe(true);
    expect(ids.has("field_check_latest_fail")).toBe(true);
    expect(ids.has("offline_field_capture")).toBe(true);
    expect(ids.has("port_draft_survey_risk")).toBe(true);
    expect(ids.has("predictive_maintenance_priority")).toBe(true);
    expect(ids.has("production_target_gap")).toBe(true);
    expect(ids.has("hauling_bottleneck_recovery")).toBe(true);
  });

  it("reports per-case checks for each evaluation", () => {
    for (const entry of result.cases) {
      expect(entry.checks.intent).toBe(true);
      expect(entry.checks.refusal).toBe(true);
      expect(entry.checks.includes).toBe(true);
      expect(entry.checks.excludes).toBe(true);
      expect(entry.checks.actions).toBe(true);
      expect(entry.missingTerms).toEqual([]);
      expect(entry.forbiddenTermsFound).toEqual([]);
    }
  });
});
