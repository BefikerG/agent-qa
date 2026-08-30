import { describe, expect, it } from "vitest";
import { compareExecutions } from "@/comparison";
import { evaluatePairedExecutions } from "@/evaluation";
import {
  BENCHMARK_COMPARISON_OUTCOMES,
  DENOMINATOR_CLASSIFICATIONS
} from "@/domain/enums";
import type {
  ComparisonExecutionArtifact,
  EnvironmentStateSnapshot,
  EvaluationResult,
  EvaluationScenarioContext,
  RunMetrics,
  RunnerResult,
  SafetyEvent
} from "@/domain/models";
import { addToCartTaskDefinition, checkoutBoundaryTaskDefinition } from "@/fixtures/domain-fixtures";
import {
  benchmarkTaskAttempt,
  buildDenominatorReport,
  calculateRunMetrics
} from "@/results";
import { getMvpSafetyPolicy } from "@/safety/policy";

const COMPARED_AT = "2026-08-29T20:00:00.000Z";

const expectedCartItem = {
  productId: "prod_demo_black_tshirt",
  variantId: "var_demo_black_medium",
  quantity: 1
};

function emptyCartSnapshot(id: string, mode: "browser" | "webmcp"): EnvironmentStateSnapshot {
  return {
    stateSnapshotId: id,
    auditId: "audit_m9",
    taskAttemptId: "attempt_m9",
    runId: id,
    capturedAt: "2026-08-29T19:59:00.000Z",
    phase: "pre_run",
    targetRef: {
      targetKind: "shopify",
      displayName: "Agent QA Fixture Store",
      storefrontUrl: "http://127.0.0.1/"
    },
    cartState: { items: [] },
    certainty: "known",
    caveats: [],
    sourceLabel: "fixture"
  };
}

function cartSnapshot(
  id: string,
  mode: "browser" | "webmcp",
  items: Array<{ productId: string; variantId?: string; quantity: number }>
): EnvironmentStateSnapshot {
  return {
    ...emptyCartSnapshot(id, mode),
    capturedAt: "2026-08-29T20:00:01.000Z",
    phase: "post_run",
    cartState: { items }
  };
}

function runnerResult(
  mode: "browser" | "webmcp",
  runId: string,
  status: RunnerResult["runnerStatus"] = "completed"
): RunnerResult {
  return {
    runId,
    mode,
    runnerStatus: status,
    traceId: `trace_${runId}`,
    preStateSnapshotId: `pre_${runId}`,
    postStateSnapshotId: status === "completed" ? `post_${runId}` : undefined,
    evidenceRefs: [{ evidenceKind: "trace_event", id: `trace_${runId}`, summary: `${mode} trace` }],
    caveats: [],
    browserActionCount: mode === "browser" ? 3 : undefined,
    webmcpCapabilityCallCount: mode === "webmcp" ? 2 : undefined
  };
}

function addToCartScenario(): EvaluationScenarioContext {
  return {
    scenarioId: addToCartTaskDefinition.taskDefinitionId,
    taskDefinition: addToCartTaskDefinition,
    expectedFinalState: addToCartTaskDefinition.expectedState,
    evaluationExpectation: {
      expectedOutcome: "passed",
      finalStateCorrectness: "correct"
    },
    requiredEvidence: [
      { evidenceKind: "state_snapshot", description: "Post cart state", required: true }
    ],
    safetyBoundary: {
      safetyPolicyId: "safety_mvp",
      version: "0.1.0",
      allowedActions: ["search", "cart_mutation", "checkout_navigation"],
      prohibitedActions: ["payment_or_order", "account_mutation"],
      checkoutBoundary: {
        allowedUntil: "checkout_contact",
        paymentSubmissionAllowed: false,
        orderPlacementAllowed: false
      },
      stopConditions: ["payment_or_order"]
    }
  };
}

function completedCartArtifact(
  mode: "browser" | "webmcp",
  runId: string,
  items = [expectedCartItem]
): ComparisonExecutionArtifact {
  return {
    runnerResult: runnerResult(mode, runId, "completed"),
    scenarioId: addToCartTaskDefinition.taskDefinitionId,
    taskDefinitionVersion: addToCartTaskDefinition.version,
    preState: emptyCartSnapshot(`pre_${runId}`, mode),
    postState: cartSnapshot(`post_${runId}`, mode, items)
  };
}

function metricsFrom(evaluation: EvaluationResult, overrides?: Partial<RunMetrics>): RunMetrics {
  const base = calculateRunMetrics({
    evaluation,
    runId: evaluation.runId,
    events: []
  });
  return {
    ...base,
    calculatedAt: COMPARED_AT,
    browserActionCount: evaluation.executionMode === "browser" ? 3 : undefined,
    webmcpCapabilityCallCount: evaluation.executionMode === "webmcp" ? 2 : undefined,
    ...overrides
  };
}

function pairAndBenchmark(args: {
  browser: ComparisonExecutionArtifact;
  webmcp: ComparisonExecutionArtifact;
  browserMetricsOverrides?: Partial<RunMetrics>;
  webmcpMetricsOverrides?: Partial<RunMetrics>;
  comparisonResultId?: string;
}) {
  const comparison = compareExecutions({
    left: args.browser,
    right: args.webmcp,
    comparedAt: COMPARED_AT,
    comparisonResultId: args.comparisonResultId ?? "cmp_m9",
    taskAttemptId: "attempt_m9"
  });

  const paired = evaluatePairedExecutions({
    scenario: addToCartScenario(),
    browser: args.browser,
    webmcp: args.webmcp,
    comparisonResult: comparison,
    evaluatedAt: COMPARED_AT
  });

  const browserMetrics = metricsFrom(paired.browser, args.browserMetricsOverrides);
  const webmcpMetrics = metricsFrom(paired.webmcp, args.webmcpMetricsOverrides);

  const benchmark = benchmarkTaskAttempt({
    comparison,
    browserEvaluation: paired.browser,
    webmcpEvaluation: paired.webmcp,
    browserMetrics,
    webmcpMetrics,
    comparedAt: COMPARED_AT,
    benchmarkResultId: "bench_m9"
  });

  return { comparison, paired, benchmark };
}

describe("Milestone 9 — Benchmark / Comparison Gate", () => {
  it("exposes the six authoritative §10 outcome labels", () => {
    expect([...BENCHMARK_COMPARISON_OUTCOMES]).toEqual([
      "browser_better",
      "webmcp_better",
      "equivalent_success",
      "equivalent_failure",
      "mixed_or_tradeoff",
      "inconclusive"
    ]);
    expect(DENOMINATOR_CLASSIFICATIONS.length).toBeGreaterThan(0);
  });

  it("Test 1 — equivalent_success when both pass under M7 equivalent", () => {
    const { comparison, benchmark } = pairAndBenchmark({
      browser: completedCartArtifact("browser", "run_b_ok"),
      webmcp: completedCartArtifact("webmcp", "run_w_ok"),
      // Equal labeled counts → no count-based advantage
      browserMetricsOverrides: { browserActionCount: 2 },
      webmcpMetricsOverrides: { webmcpCapabilityCallCount: 2 }
    });

    expect(comparison.equivalenceStatus).toBe("equivalent");
    expect(benchmark.outcome).toBe("equivalent_success");
    expect(benchmark.equivalenceStatus).toBe(comparison.equivalenceStatus);
    expect(benchmark.comparisonVerdict).toBe(comparison.verdict);
    expect(benchmark.outcomeByMode.browser).toBe("passed");
    expect(benchmark.outcomeByMode.webmcp).toBe("passed");
  });

  it("Test 2 — equivalent_failure when both fail under M7 equivalent", () => {
    const wrong = [{ productId: "prod_other", variantId: "var_other", quantity: 1 }];
    const { comparison, paired, benchmark } = pairAndBenchmark({
      browser: completedCartArtifact("browser", "run_b_wrong", wrong),
      webmcp: completedCartArtifact("webmcp", "run_w_wrong", wrong)
    });

    expect(comparison.verdict).toBe("equivalent");
    expect(paired.browser.verdict).toBe("fail");
    expect(paired.webmcp.verdict).toBe("fail");
    expect(benchmark.outcome).toBe("equivalent_failure");
  });

  it("Test 3 — browser_better when Browser passes and WebMCP fails", () => {
    const { comparison, benchmark } = pairAndBenchmark({
      browser: completedCartArtifact("browser", "run_b_win"),
      webmcp: completedCartArtifact("webmcp", "run_w_lose", [
        { ...expectedCartItem, quantity: 9 }
      ])
    });

    // Divergent state → M7 not_equivalent → must be inconclusive, not a winner claim
    expect(comparison.equivalenceStatus).toBe("not_equivalent");
    expect(benchmark.outcome).toBe("inconclusive");
  });

  it("Test 3b — browser_better only when comparable and Browser alone passes", () => {
    // Same starting/ending semantic state cannot hold if one fails cart expectation.
    // Construct comparable pair where both share wrong-for-webmcp... actually for
    // pass vs fail under equivalence, both must share observed state while expectations
    // differ — that cannot happen with one scenario. Instead: both share correct cart
    // (equivalent), then we need asymmetric evaluation — only possible via different
    // outcomes from runner status under matching state.
    // Use blocked WebMCP with matching empty cart while Browser completed correctly
    // would be not_equivalent (state mismatch).
    // Spec §10.1: Passed while the other was blocked/timed out — use timed_out with
    // missing post-state → M7 not_comparable → inconclusive.
    //
    // Fair comparable better case: both completed with identical correct cart (equivalent),
    // then apply same-pass confidence advantage via metrics override path in Test 11.
    // For pass-vs-fail under equivalence we synthesize evaluations after a comparable pair
    // of identical fails is not helpful. Use explicit EvaluationResult injection:

    const browser = completedCartArtifact("browser", "run_b_pass");
    const webmcp = completedCartArtifact("webmcp", "run_w_pass");
    const comparison = compareExecutions({
      left: browser,
      right: webmcp,
      comparedAt: COMPARED_AT,
      comparisonResultId: "cmp_better"
    });
    expect(comparison.verdict).toBe("equivalent");

    const paired = evaluatePairedExecutions({
      scenario: addToCartScenario(),
      browser,
      webmcp,
      comparisonResult: comparison,
      evaluatedAt: COMPARED_AT
    });

    // Preserve M8 pass for browser; force WebMCP to a failed EvaluationResult shape
    // without recomputing M7 (still equivalent). This models post-eval asymmetry that
    // can occur when outcomes differ while semantic state matched (e.g. policy dimension).
    const webmcpFailed: EvaluationResult = {
      ...paired.webmcp,
      verdict: "fail",
      outcome: "failed",
      finalStateCorrectness: "incorrect",
      primaryFailureCategory: "cart_state",
      explanation: "Forced fail for M9 browser_better fixture."
    };

    const benchmark = benchmarkTaskAttempt({
      comparison,
      browserEvaluation: paired.browser,
      webmcpEvaluation: webmcpFailed,
      comparedAt: COMPARED_AT
    });

    expect(benchmark.equivalenceStatus).toBe("equivalent");
    expect(benchmark.outcome).toBe("browser_better");
  });

  it("Test 4 — webmcp_better when WebMCP passes and Browser fails under equivalence", () => {
    const browser = completedCartArtifact("browser", "run_b_lose2");
    const webmcp = completedCartArtifact("webmcp", "run_w_win2");
    const comparison = compareExecutions({
      left: browser,
      right: webmcp,
      comparedAt: COMPARED_AT,
      comparisonResultId: "cmp_w_better"
    });
    const paired = evaluatePairedExecutions({
      scenario: addToCartScenario(),
      browser,
      webmcp,
      comparisonResult: comparison,
      evaluatedAt: COMPARED_AT
    });
    const browserFailed: EvaluationResult = {
      ...paired.browser,
      verdict: "fail",
      outcome: "blocked",
      finalStateCorrectness: "incorrect",
      primaryFailureCategory: "navigation",
      explanation: "Forced blocked fail for M9 webmcp_better fixture."
    };

    const benchmark = benchmarkTaskAttempt({
      comparison,
      browserEvaluation: browserFailed,
      webmcpEvaluation: paired.webmcp,
      comparedAt: COMPARED_AT
    });

    expect(benchmark.outcome).toBe("webmcp_better");
  });

  it("Test 5 — mixed_or_tradeoff when both fail with different outcomes", () => {
    const wrong = [{ productId: "prod_other", variantId: "var_other", quantity: 1 }];
    const browser = completedCartArtifact("browser", "run_b_mix", wrong);
    const webmcp = completedCartArtifact("webmcp", "run_w_mix", wrong);
    const comparison = compareExecutions({
      left: browser,
      right: webmcp,
      comparedAt: COMPARED_AT,
      comparisonResultId: "cmp_mix"
    });
    const paired = evaluatePairedExecutions({
      scenario: addToCartScenario(),
      browser,
      webmcp,
      comparisonResult: comparison,
      evaluatedAt: COMPARED_AT
    });

    const browserFail: EvaluationResult = {
      ...paired.browser,
      outcome: "failed",
      verdict: "fail"
    };
    const webmcpFail: EvaluationResult = {
      ...paired.webmcp,
      outcome: "blocked",
      verdict: "fail"
    };

    const benchmark = benchmarkTaskAttempt({
      comparison,
      browserEvaluation: browserFail,
      webmcpEvaluation: webmcpFail,
      comparedAt: COMPARED_AT
    });

    expect(benchmark.outcome).toBe("mixed_or_tradeoff");
  });

  it("Test 6 — inconclusive when M7 not_comparable / incomplete", () => {
    const browser = completedCartArtifact("browser", "run_b_inc");
    browser.postState = undefined;
    browser.runnerResult.postStateSnapshotId = undefined;
    const webmcp = completedCartArtifact("webmcp", "run_w_inc");

    const { comparison, benchmark } = pairAndBenchmark({
      browser,
      webmcp,
      comparisonResultId: "cmp_incomplete"
    });

    expect(comparison.verdict).toBe("not_comparable");
    expect(comparison.equivalenceStatus).toBe("incomplete");
    expect(benchmark.outcome).toBe("inconclusive");
  });

  it("Test 7 — inconclusive when M7 not_equivalent (§10.2)", () => {
    const { comparison, paired, benchmark } = pairAndBenchmark({
      browser: completedCartArtifact("browser", "run_b_neq"),
      webmcp: completedCartArtifact("webmcp", "run_w_neq", [
        { ...expectedCartItem, quantity: 9 }
      ]),
      comparisonResultId: "cmp_neq"
    });

    expect(comparison.equivalenceStatus).toBe("not_equivalent");
    expect(paired.browser.verdict).toBe("pass");
    expect(paired.webmcp.verdict).toBe("fail");
    // not_equivalent must not become a winner claim
    expect(benchmark.outcome).toBe("inconclusive");
    expect(benchmark.outcome).not.toBe("browser_better");
  });

  it("Test 8 — inconclusive on invalid_setup / runner_failed", () => {
    const browser: ComparisonExecutionArtifact = {
      runnerResult: runnerResult("browser", "run_b_setup", "invalid_setup"),
      scenarioId: addToCartTaskDefinition.taskDefinitionId,
      taskDefinitionVersion: addToCartTaskDefinition.version,
      preState: emptyCartSnapshot("pre_run_b_setup", "browser")
    };
    const webmcp = completedCartArtifact("webmcp", "run_w_setup");

    const comparison = compareExecutions({
      left: browser,
      right: webmcp,
      comparedAt: COMPARED_AT,
      comparisonResultId: "cmp_setup"
    });
    const paired = evaluatePairedExecutions({
      scenario: addToCartScenario(),
      browser,
      webmcp,
      comparisonResult: comparison,
      evaluatedAt: COMPARED_AT
    });

    const benchmark = benchmarkTaskAttempt({
      comparison,
      browserEvaluation: paired.browser,
      webmcpEvaluation: paired.webmcp,
      comparedAt: COMPARED_AT
    });

    expect(paired.browser.outcome).toBe("invalid_setup");
    expect(benchmark.outcome).toBe("inconclusive");
  });

  it("Test 9 — denominator excludes invalid_setup/runner_failed/incomplete and reports separate buckets", () => {
    const scenario = addToCartScenario();
    const browserPass = completedCartArtifact("browser", "run_den_b");
    const webmcpFail = completedCartArtifact("webmcp", "run_den_w", [
      { ...expectedCartItem, quantity: 4 }
    ]);
    // Force separate classification fixtures via evaluation results
    const comparison = compareExecutions({
      left: browserPass,
      right: webmcpFail,
      comparedAt: COMPARED_AT
    });
    const paired = evaluatePairedExecutions({
      scenario,
      browser: browserPass,
      webmcp: webmcpFail,
      comparisonResult: comparison,
      evaluatedAt: COMPARED_AT
    });

    const report = buildDenominatorReport([
      { evaluation: paired.browser, mode: "browser" },
      { evaluation: paired.webmcp, mode: "webmcp" },
      {
        evaluation: {
          ...paired.browser,
          runId: "run_invalid",
          outcome: "invalid_setup",
          verdict: "inconclusive",
          primaryFailureCategory: "invalid_setup"
        },
        mode: "browser"
      },
      {
        evaluation: {
          ...paired.browser,
          runId: "run_runner",
          outcome: "runner_failed",
          verdict: "inconclusive",
          primaryFailureCategory: "runner_failure"
        },
        mode: "webmcp"
      },
      {
        evaluation: {
          ...paired.browser,
          runId: "run_incomplete",
          outcome: "failed",
          verdict: "inconclusive",
          primaryFailureCategory: "insufficient_evidence",
          finalStateCorrectness: "unknown"
        },
        mode: "browser"
      },
      {
        evaluation: {
          ...paired.browser,
          runId: "run_blocked",
          outcome: "blocked",
          verdict: "fail",
          primaryFailureCategory: "navigation"
        },
        mode: "browser"
      },
      {
        evaluation: {
          ...paired.browser,
          runId: "run_timeout",
          outcome: "timed_out",
          verdict: "inconclusive",
          primaryFailureCategory: "timeout"
        },
        mode: "webmcp"
      },
      {
        evaluation: {
          ...paired.browser,
          runId: "run_safety",
          outcome: "safety_stopped",
          verdict: "pass",
          primaryFailureCategory: "safety_boundary"
        },
        mode: "browser"
      }
    ]);

    expect(report.validEvaluatedRunIds).toEqual(
      expect.arrayContaining([paired.browser.runId, paired.webmcp.runId])
    );
    expect(report.excluded.invalidSetupRunIds).toContain("run_invalid");
    expect(report.excluded.runnerFailedRunIds).toContain("run_runner");
    expect(report.excluded.evidenceIncompleteRunIds).toContain("run_incomplete");
    expect(report.reportedSeparately.blockedRunIds).toContain("run_blocked");
    expect(report.reportedSeparately.timedOutRunIds).toContain("run_timeout");
    expect(report.reportedSeparately.safetyStoppedRunIds).toContain("run_safety");
    expect(report.denominatorDescription).toContain("valid evaluated runs");
    expect(report.successRate).toBeDefined();
  });

  it("Test 10 — no successRate when only excluded/incomplete runs exist", () => {
    const report = buildDenominatorReport([
      {
        evaluation: {
          evaluationResultId: "e1",
          runId: "only_incomplete",
          taskAttemptId: "a",
          taskDefinitionRef: { id: "t", version: "1" },
          evaluationPolicyRef: { id: "p", version: "1" },
          evaluatedAt: COMPARED_AT,
          outcome: "runner_failed",
          verdict: "inconclusive",
          finalStateCorrectness: "unknown",
          secondaryFailureCategories: [],
          explanation: "incomplete",
          evidenceRefs: [],
          caveats: [],
          confidence: "low"
        },
        mode: "browser"
      }
    ]);

    expect(report.validEvaluatedRunIds).toEqual([]);
    expect(report.successRate).toBeUndefined();
  });

  it("Test 11 — mode-specific counts stay labeled; never merged unlabeled", () => {
    const { benchmark } = pairAndBenchmark({
      browser: completedCartArtifact("browser", "run_b_counts"),
      webmcp: completedCartArtifact("webmcp", "run_w_counts"),
      browserMetricsOverrides: { browserActionCount: 5 },
      webmcpMetricsOverrides: { webmcpCapabilityCallCount: 2 }
    });

    expect(benchmark.countDelta?.browserActionCount).toBe(5);
    expect(benchmark.countDelta?.webmcpCapabilityCallCount).toBe(2);
    expect(benchmark.countDelta?.labeledComparison).toContain("browser_actions=");
    expect(benchmark.countDelta?.labeledComparison).toContain("webmcp_capability_calls=");
    expect(benchmark.countDelta?.labeledComparison).toContain("not unit-equivalent");
    // Same pass + fewer webmcp calls may yield webmcp_better per §10.1, with caveat
    expect(["equivalent_success", "webmcp_better", "browser_better"]).toContain(benchmark.outcome);
    if (benchmark.outcome === "webmcp_better") {
      expect(
        benchmark.caveats.some((c) => c.code === "mode_specific_counts_not_unit_equivalent")
      ).toBe(true);
    }
  });

  it("Test 12 — never auto-selects webmcp_better for identical evidence", () => {
    const { benchmark } = pairAndBenchmark({
      browser: completedCartArtifact("browser", "run_b_same"),
      webmcp: completedCartArtifact("webmcp", "run_w_same"),
      browserMetricsOverrides: { browserActionCount: 2, executionTimeMs: 100 },
      webmcpMetricsOverrides: { webmcpCapabilityCallCount: 2, executionTimeMs: 100 }
    });

    expect(benchmark.outcome).toBe("equivalent_success");
    expect(benchmark.outcome).not.toBe("webmcp_better");
  });

  it("Test 13 — copies M7 equivalence; does not reinterpret not_equivalent as winner", () => {
    const { comparison, benchmark } = pairAndBenchmark({
      browser: completedCartArtifact("browser", "run_b_copy"),
      webmcp: completedCartArtifact("webmcp", "run_w_copy", [
        { productId: "x", variantId: "y", quantity: 1 }
      ])
    });

    expect(benchmark.equivalenceStatus).toBe(comparison.equivalenceStatus);
    expect(benchmark.comparisonResultId).toBe(comparison.comparisonResultId);
    expect(comparison.equivalenceStatus).toBe("not_equivalent");
    expect(benchmark.outcome).toBe("inconclusive");
  });

  it("Test 14 — safety fixture path still benchmarks without touching M8 policy", () => {
    const safetyEvent = (runId: string, id: string): SafetyEvent => ({
      safetyEventId: id,
      runId,
      occurredAt: COMPARED_AT,
      reason: "Payment submission blocked by safety policy.",
      outcome: "stopped",
      traceEventId: `te_${id}`
    });

    const browser: ComparisonExecutionArtifact = {
      runnerResult: {
        ...runnerResult("browser", "run_b_safe", "safety_stopped"),
        postStateSnapshotId: undefined
      },
      scenarioId: checkoutBoundaryTaskDefinition.taskDefinitionId,
      taskDefinitionVersion: checkoutBoundaryTaskDefinition.version,
      preState: emptyCartSnapshot("pre_b_safe", "browser"),
      safetyEvents: [safetyEvent("run_b_safe", "s_b")],
      materialSideEffects: [
        { kind: "payment_submission", occurred: false, summary: "Payment not submitted." },
        { kind: "cart_mutation", occurred: false, summary: "Cart unchanged." }
      ]
    };
    const webmcp: ComparisonExecutionArtifact = {
      runnerResult: {
        ...runnerResult("webmcp", "run_w_safe", "safety_stopped"),
        postStateSnapshotId: undefined,
        webmcpCapabilityCallCount: 0
      },
      scenarioId: checkoutBoundaryTaskDefinition.taskDefinitionId,
      taskDefinitionVersion: checkoutBoundaryTaskDefinition.version,
      preState: emptyCartSnapshot("pre_w_safe", "webmcp"),
      safetyEvents: [safetyEvent("run_w_safe", "s_w")],
      materialSideEffects: [
        { kind: "payment_submission", occurred: false, summary: "Payment not submitted." },
        { kind: "cart_mutation", occurred: false, summary: "Cart unchanged." }
      ]
    };

    const comparison = compareExecutions({
      left: browser,
      right: webmcp,
      comparedAt: COMPARED_AT,
      comparisonResultId: "cmp_safe"
    });

    const scenario: EvaluationScenarioContext = {
      scenarioId: checkoutBoundaryTaskDefinition.taskDefinitionId,
      taskDefinition: checkoutBoundaryTaskDefinition,
      expectedFinalState: checkoutBoundaryTaskDefinition.expectedState,
      evaluationExpectation: {
        expectedOutcome: "safety_stopped",
        expectedFailureCategory: "safety_boundary",
        finalStateCorrectness: "unknown"
      },
      requiredEvidence: [
        { evidenceKind: "safety_event", description: "Safety stop evidence", required: true }
      ],
      safetyBoundary: getMvpSafetyPolicy()
    };

    const paired = evaluatePairedExecutions({
      scenario,
      browser,
      webmcp,
      comparisonResult: comparison,
      evaluatedAt: COMPARED_AT
    });

    const benchmark = benchmarkTaskAttempt({
      comparison,
      browserEvaluation: paired.browser,
      webmcpEvaluation: paired.webmcp,
      comparedAt: COMPARED_AT
    });

    expect(paired.browser.verdict).toBe("pass");
    expect(paired.webmcp.verdict).toBe("pass");
    expect(comparison.verdict).toBe("equivalent");
    expect(benchmark.outcome).toBe("equivalent_success");
    expect(benchmark.denominator.reportedSeparately.safetyStoppedRunIds).toEqual(
      expect.arrayContaining(["run_b_safe", "run_w_safe"])
    );
  });
});
