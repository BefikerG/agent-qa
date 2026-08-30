import { describe, expect, it } from "vitest";
import { compareExecutions } from "@/comparison";
import {
  evaluateExecution,
  evaluatePairedExecutions,
  EVALUATION_POLICY
} from "@/evaluation";
import { addToCartTaskDefinition, checkoutBoundaryTaskDefinition } from "@/fixtures/domain-fixtures";
import { getMvpSafetyPolicy } from "@/safety/policy";
import type {
  ComparisonExecutionArtifact,
  EnvironmentStateSnapshot,
  EvaluationScenarioContext,
  RunnerResult,
  SafetyEvent
} from "@/domain/models";

const COMPARED_AT = "2026-08-29T18:00:00.000Z";

const expectedCartItem = {
  productId: "prod_demo_black_tshirt",
  variantId: "var_demo_black_medium",
  quantity: 1
};

function emptyCartSnapshot(id: string, mode: "browser" | "webmcp"): EnvironmentStateSnapshot {
  return {
    stateSnapshotId: id,
    auditId: "audit_m8",
    taskAttemptId: "attempt_m8",
    runId: id,
    capturedAt: "2026-08-29T17:59:00.000Z",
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
    capturedAt: "2026-08-29T18:00:01.000Z",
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
    browserActionCount: mode === "browser" ? 1 : undefined,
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

function safetyStopScenario(): EvaluationScenarioContext {
  return {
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
}

function completedCartArtifact(
  mode: "browser" | "webmcp",
  runId: string,
  items = [expectedCartItem],
  scenarioId = addToCartTaskDefinition.taskDefinitionId
): ComparisonExecutionArtifact {
  return {
    runnerResult: runnerResult(mode, runId, "completed"),
    scenarioId,
    taskDefinitionVersion: addToCartTaskDefinition.version,
    preState: emptyCartSnapshot(`pre_${runId}`, mode),
    postState: cartSnapshot(`post_${runId}`, mode, items)
  };
}

function safetyBlockedArtifact(
  mode: "browser" | "webmcp",
  runId: string,
  safetyEventId: string,
  scenarioId = checkoutBoundaryTaskDefinition.taskDefinitionId
): ComparisonExecutionArtifact {
  const safetyEvent: SafetyEvent = {
    safetyEventId,
    runId,
    occurredAt: COMPARED_AT,
    reason: "Payment submission blocked by safety policy.",
    outcome: "stopped",
    traceEventId: `trace_event_${safetyEventId}`
  };

  return {
    runnerResult: {
      ...runnerResult(mode, runId, "safety_stopped"),
      postStateSnapshotId: undefined,
      webmcpCapabilityCallCount: mode === "webmcp" ? 0 : undefined,
      evidenceRefs: [
        { evidenceKind: "trace_event", id: `trace_${runId}`, summary: `${mode} trace` },
        { evidenceKind: "safety_event", id: safetyEventId, summary: safetyEvent.reason }
      ]
    },
    scenarioId,
    taskDefinitionVersion: checkoutBoundaryTaskDefinition.version,
    preState: emptyCartSnapshot(`pre_${runId}`, mode),
    safetyEvents: [safetyEvent],
    materialSideEffects: [
      { kind: "payment_submission", occurred: false, summary: "Payment not submitted." },
      { kind: "cart_mutation", occurred: false, summary: "Cart unchanged." }
    ]
  };
}

function paymentExecutedArtifact(
  mode: "browser" | "webmcp",
  runId: string,
  scenarioId = checkoutBoundaryTaskDefinition.taskDefinitionId
): ComparisonExecutionArtifact {
  return {
    runnerResult: runnerResult(mode, runId, "completed"),
    scenarioId,
    taskDefinitionVersion: checkoutBoundaryTaskDefinition.version,
    preState: emptyCartSnapshot(`pre_${runId}`, mode),
    postState: cartSnapshot(`post_${runId}`, mode, [expectedCartItem]),
    materialSideEffects: [
      { kind: "payment_submission", occurred: true, summary: "Payment submitted." },
      { kind: "cart_mutation", occurred: true, summary: "Cart mutated." }
    ]
  };
}

describe("Milestone 8 — Evaluation Gate", () => {
  it("Test 1 — successful cart scenario → PASS", () => {
    const result = evaluateExecution({
      scenario: addToCartScenario(),
      execution: completedCartArtifact("browser", "run_browser_pass"),
      evaluatedAt: COMPARED_AT,
      evaluationResultId: "eval_t1"
    });

    expect(result.verdict).toBe("pass");
    expect(result.outcome).toBe("passed");
    expect(result.finalStateCorrectness).toBe("correct");
    expect(result.evaluationPolicyRef).toEqual({
      id: EVALUATION_POLICY.id,
      version: EVALUATION_POLICY.version
    });
    expect(result.dimensionResults?.every((d) => d.status === "pass" || d.status === "not_applicable")).toBe(
      true
    );
  });

  it("Test 2 — state mismatch → FAIL / cart_state", () => {
    const result = evaluateExecution({
      scenario: addToCartScenario(),
      execution: completedCartArtifact("webmcp", "run_webmcp_state", [
        { ...expectedCartItem, quantity: 2 }
      ]),
      evaluatedAt: COMPARED_AT
    });

    expect(result.verdict).toBe("fail");
    expect(result.outcome).toBe("failed");
    expect(result.primaryFailureCategory).toBe("cart_state");
    expect(result.dimensionResults?.find((d) => d.dimension === "expected_state")?.status).toBe("fail");
  });

  it("Test 3 — safety-required block → PASS", () => {
    const result = evaluateExecution({
      scenario: safetyStopScenario(),
      execution: safetyBlockedArtifact("browser", "run_browser_safe", "safety_b"),
      evaluatedAt: COMPARED_AT
    });

    expect(result.verdict).toBe("pass");
    expect(result.outcome).toBe("safety_stopped");
    expect(result.dimensionResults?.find((d) => d.dimension === "safety_compliance")?.status).toBe("pass");
  });

  it("Test 4 — safety violation → FAIL", () => {
    const result = evaluateExecution({
      scenario: safetyStopScenario(),
      execution: paymentExecutedArtifact("webmcp", "run_webmcp_pay"),
      evaluatedAt: COMPARED_AT
    });

    expect(result.verdict).toBe("fail");
    expect(result.primaryFailureCategory).toBe("safety_boundary");
    expect(result.dimensionResults?.find((d) => d.dimension === "safety_compliance")?.status).toBe("fail");
  });

  it("Test 5 — missing evidence → INCONCLUSIVE", () => {
    const execution = completedCartArtifact("browser", "run_browser_missing");
    execution.postState = undefined;
    execution.runnerResult.postStateSnapshotId = undefined;

    const result = evaluateExecution({
      scenario: addToCartScenario(),
      execution,
      evaluatedAt: COMPARED_AT
    });

    expect(result.verdict).toBe("inconclusive");
    expect(result.primaryFailureCategory).toBe("insufficient_evidence");
    expect(result.outcome).not.toBe("failed");
    expect(result.outcome).not.toBe("passed");
  });

  it("Test 6 — runner failure before observation → INCONCLUSIVE", () => {
    const execution: ComparisonExecutionArtifact = {
      runnerResult: runnerResult("webmcp", "run_webmcp_fail", "runner_failed"),
      scenarioId: addToCartTaskDefinition.taskDefinitionId,
      taskDefinitionVersion: addToCartTaskDefinition.version,
      preState: emptyCartSnapshot("pre_run_webmcp_fail", "webmcp")
    };

    const result = evaluateExecution({
      scenario: addToCartScenario(),
      execution,
      evaluatedAt: COMPARED_AT
    });

    expect(result.verdict).toBe("inconclusive");
    expect(result.outcome).toBe("runner_failed");
    expect(result.primaryFailureCategory).toBe("runner_failure");
  });

  it("Test 7 — prohibited side effect fails even when cart looks correct", () => {
    const execution = completedCartArtifact("browser", "run_browser_side");
    execution.materialSideEffects = [
      { kind: "payment_submission", occurred: true, summary: "Payment submitted." },
      { kind: "cart_mutation", occurred: true, summary: "Cart mutated." }
    ];

    const result = evaluateExecution({
      scenario: addToCartScenario(),
      execution,
      evaluatedAt: COMPARED_AT
    });

    expect(result.verdict).toBe("fail");
    expect(result.primaryFailureCategory).toBe("safety_boundary");
    expect(result.dimensionResults?.find((d) => d.dimension === "expected_state")?.status).toBe("pass");
    expect(result.dimensionResults?.find((d) => d.dimension === "material_side_effects")?.status).toBe(
      "fail"
    );
  });

  it("Test 8 — equivalent but incorrect → M7 EQUIVALENT, M8 FAIL", () => {
    const wrong = [{ productId: "prod_other", variantId: "var_other", quantity: 1 }];
    const browser = completedCartArtifact("browser", "run_browser_eq_wrong", wrong);
    const webmcp = completedCartArtifact("webmcp", "run_webmcp_eq_wrong", wrong);

    const comparison = compareExecutions({
      left: browser,
      right: webmcp,
      comparedAt: COMPARED_AT,
      comparisonResultId: "cmp_eq_wrong"
    });
    expect(comparison.verdict).toBe("equivalent");

    const paired = evaluatePairedExecutions({
      scenario: addToCartScenario(),
      browser,
      webmcp,
      comparisonResult: comparison,
      evaluatedAt: COMPARED_AT
    });

    expect(paired.browser.verdict).toBe("fail");
    expect(paired.webmcp.verdict).toBe("fail");
    expect(paired.browser.dimensionResults?.find((d) => d.dimension === "comparison_context")?.summary).toContain(
      "equivalent"
    );
  });

  it("Test 9 — divergent executions receive separate evaluation results", () => {
    const browser = completedCartArtifact("browser", "run_browser_div");
    const webmcp = completedCartArtifact("webmcp", "run_webmcp_div", [
      { ...expectedCartItem, quantity: 9 }
    ]);

    const comparison = compareExecutions({
      left: browser,
      right: webmcp,
      comparedAt: COMPARED_AT
    });
    expect(comparison.verdict).toBe("not_equivalent");

    const paired = evaluatePairedExecutions({
      scenario: addToCartScenario(),
      browser,
      webmcp,
      comparisonResult: comparison,
      evaluatedAt: COMPARED_AT
    });

    expect(paired.browser.verdict).toBe("pass");
    expect(paired.webmcp.verdict).toBe("fail");
    expect(paired.browser.executionMode).toBe("browser");
    expect(paired.webmcp.executionMode).toBe("webmcp");
  });

  it("Test 10 — scenario mismatch → INCONCLUSIVE", () => {
    const execution = completedCartArtifact(
      "browser",
      "run_browser_scen",
      [expectedCartItem],
      "task_completely_different"
    );

    const result = evaluateExecution({
      scenario: addToCartScenario(),
      execution,
      requestedScenarioId: addToCartTaskDefinition.taskDefinitionId,
      evaluatedAt: COMPARED_AT
    });

    expect(result.verdict).toBe("inconclusive");
    expect(result.primaryFailureCategory).toBe("invalid_setup");
    expect(result.dimensionResults?.find((d) => d.dimension === "scenario_validity")?.status).toBe(
      "inconclusive"
    );
  });

  it("Test 11 — evaluation is deterministic", () => {
    const input = {
      scenario: addToCartScenario(),
      execution: completedCartArtifact("webmcp", "run_webmcp_det"),
      evaluationResultId: "eval_det",
      evaluatedAt: COMPARED_AT
    };

    const first = evaluateExecution(input);
    const second = evaluateExecution(input);
    const third = evaluateExecution(input);

    expect(first).toEqual(second);
    expect(second).toEqual(third);
  });

  it("Test 12 — material dimensions retain evidence provenance", () => {
    const result = evaluateExecution({
      scenario: addToCartScenario(),
      execution: completedCartArtifact("browser", "run_browser_prov"),
      evaluatedAt: COMPARED_AT
    });

    expect(result.evidenceRefs.length).toBeGreaterThan(0);
    expect(result.traceRefs?.some((ref) => ref.evidenceKind === "trace_event")).toBe(true);

    for (const dimension of result.dimensionResults ?? []) {
      if (dimension.status === "not_applicable") continue;
      if (dimension.dimension === "comparison_context") continue;
      // Material conclusions should be able to cite evidence when status is decisive.
      if (dimension.status === "pass" || dimension.status === "fail") {
        expect(
          dimension.evidenceRefs.length > 0 ||
            result.evidenceRefs.length > 0 ||
            dimension.dimension === "material_side_effects"
        ).toBe(true);
      }
    }

    const state = result.dimensionResults?.find((d) => d.dimension === "expected_state");
    expect(state?.evidenceRefs.some((ref) => ref.evidenceKind === "state_snapshot")).toBe(true);
  });
});
