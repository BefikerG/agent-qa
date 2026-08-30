import { describe, expect, it } from "vitest";
import {
  getDemoConnectStatus,
  listDemoScenarios,
  runDemoAudit
} from "@/orchestration";
import { deriveReadinessSummary } from "@/results";
import type { EvaluationResult } from "@/domain/models";

describe("Milestone 11 — Demo orchestration & readiness", () => {
  it("connect status describes reference fixture environment honestly", () => {
    const status = getDemoConnectStatus();
    expect(status.environmentKind).toBe("reference_benchmark_fixture");
    expect(status.sourceLabel).toBe("fixture");
    expect(status.readyToRun).toBe(true);
    expect(status.caveats.some((c) => c.toLowerCase().includes("not live"))).toBe(true);
  });

  it("lists runnable Commerce Core demo scenarios", () => {
    const scenarios = listDemoScenarios();
    expect(scenarios.length).toBeGreaterThanOrEqual(1);
    expect(scenarios.every((s) => s.supportedModes.includes("browser"))).toBe(true);
    expect(scenarios.every((s) => s.supportedModes.includes("webmcp"))).toBe(true);
  });

  it("fixture path: equivalent_success for passing add-to-cart", async () => {
    const result = await runDemoAudit({
      scenarioId: "add_to_cart_pass",
      executionSource: "fixture"
    });
    expect(result.sourceLabel).toBe("fixture");
    expect(result.benchmark.outcome).toBe("equivalent_success");
    expect(result.lanes.browser?.evaluationVerdict).toBe("pass");
    expect(result.lanes.webmcp?.evaluationVerdict).toBe("pass");
    expect(result.equivalence.status).toBe("equivalent");
    expect(result.diagnoses).toEqual([]);
    expect(result.readiness.label).toBe("ready_under_tested_conditions");
  });

  it("fixture path: equivalent_failure surfaces diagnosis", async () => {
    const result = await runDemoAudit({
      scenarioId: "add_to_cart_both_fail",
      executionSource: "fixture"
    });
    expect(result.benchmark.outcome).toBe("equivalent_failure");
    expect(result.lanes.browser?.evaluationVerdict).toBe("fail");
    expect(result.lanes.webmcp?.evaluationVerdict).toBe("fail");
    expect(result.diagnoses.length).toBeGreaterThan(0);
    expect(result.diagnoses[0]?.observed).toBeTruthy();
    expect(result.diagnoses[0]?.likelyCause).toBeTruthy();
    expect(result.diagnoses[0]?.observed).not.toEqual(result.diagnoses[0]?.likelyCause);
  });

  it("fixture path: divergent modes → inconclusive (no winner claim)", async () => {
    const result = await runDemoAudit({
      scenarioId: "add_to_cart_divergent",
      executionSource: "fixture"
    });
    expect(result.equivalence.status).toBe("not_equivalent");
    expect(result.benchmark.outcome).toBe("inconclusive");
    expect(result.benchmark.outcome).not.toBe("browser_better");
    expect(result.readiness.label).toBe("insufficient_evidence");
  });

  it("readiness does not invent a percentage without valid evaluated runs", () => {
    const summary = deriveReadinessSummary({
      auditId: "a1",
      evaluations: []
    });
    expect(summary.label).toBe("insufficient_evidence");
    expect(summary.provisionalScore).toBeUndefined();
    expect(summary.statusLines).toContain("Evaluation complete");
  });

  it("readiness preserves outcome distinguishability", () => {
    const evaluations = [
      {
        evaluationResultId: "e1",
        runId: "r1",
        taskAttemptId: "t",
        taskDefinitionRef: { id: "task", version: "1" },
        evaluationPolicyRef: { id: "p", version: "1" },
        evaluatedAt: "2026-08-30T00:00:00.000Z",
        outcome: "passed",
        verdict: "pass",
        finalStateCorrectness: "correct",
        secondaryFailureCategories: [],
        explanation: "ok",
        evidenceRefs: [],
        caveats: [],
        confidence: "high"
      },
      {
        evaluationResultId: "e2",
        runId: "r2",
        taskAttemptId: "t",
        taskDefinitionRef: { id: "task", version: "1" },
        evaluationPolicyRef: { id: "p", version: "1" },
        evaluatedAt: "2026-08-30T00:00:00.000Z",
        outcome: "safety_stopped",
        verdict: "pass",
        finalStateCorrectness: "unknown",
        primaryFailureCategory: "safety_boundary",
        secondaryFailureCategories: [],
        explanation: "stopped",
        evidenceRefs: [],
        caveats: [],
        confidence: "high"
      }
    ] as EvaluationResult[];

    const summary = deriveReadinessSummary({ auditId: "a1", evaluations });
    expect(summary.outcomeCounts.passed).toBe(1);
    expect(summary.outcomeCounts.safety_stopped).toBe(1);
  });
});
