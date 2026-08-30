import { describe, expect, it } from "vitest";
import { compareExecutions } from "@/comparison";
import { evaluateExecution, evaluatePairedExecutions } from "@/evaluation";
import type {
  ComparisonExecutionArtifact,
  EnvironmentStateSnapshot,
  EvaluationResult,
  EvaluationScenarioContext,
  RunnerResult,
  SafetyEvent
} from "@/domain/models";
import { DIAGNOSIS_ORIGINS } from "@/domain/enums";
import {
  addToCartTaskDefinition,
  checkoutBoundaryTaskDefinition,
  createFixtureRun,
  loadDomainFixtures,
  wrongVariantFinalStateEvidence
} from "@/fixtures/domain-fixtures";
import { evaluateFixtureRun } from "@/evaluation/evaluator";
import {
  DIAGNOSIS_RULES,
  diagnoseAndRecommend,
  diagnosePairedExecutions,
  deriveRecommendations
} from "@/results";
import { getMvpSafetyPolicy } from "@/safety/policy";

const AT = "2026-08-29T21:00:00.000Z";

const expectedCartItem = {
  productId: "prod_demo_black_tshirt",
  variantId: "var_demo_black_medium",
  quantity: 1
};

function emptyCart(id: string): EnvironmentStateSnapshot {
  return {
    stateSnapshotId: id,
    auditId: "audit_m10",
    taskAttemptId: "attempt_m10",
    runId: id,
    capturedAt: AT,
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

function cart(
  id: string,
  items: Array<{ productId: string; variantId?: string; quantity: number }>
): EnvironmentStateSnapshot {
  return {
    ...emptyCart(id),
    phase: "post_run",
    cartState: { items }
  };
}

function runner(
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
    browserActionCount: mode === "browser" ? 2 : undefined,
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

function completedArtifact(
  mode: "browser" | "webmcp",
  runId: string,
  items: Array<{ productId: string; variantId?: string; quantity: number }> = [expectedCartItem]
): ComparisonExecutionArtifact {
  return {
    runnerResult: runner(mode, runId),
    scenarioId: addToCartTaskDefinition.taskDefinitionId,
    taskDefinitionVersion: addToCartTaskDefinition.version,
    preState: emptyCart(`pre_${runId}`),
    postState: cart(`post_${runId}`, items)
  };
}

function baseEval(overrides: Partial<EvaluationResult> & Pick<EvaluationResult, "runId" | "outcome" | "verdict">): EvaluationResult {
  return {
    evaluationResultId: `eval_${overrides.runId}`,
    taskAttemptId: "attempt_m10",
    taskDefinitionRef: { id: addToCartTaskDefinition.taskDefinitionId, version: addToCartTaskDefinition.version },
    evaluationPolicyRef: { id: "evaluation_mvp", version: "m8.0.1" },
    evaluatedAt: AT,
    finalStateCorrectness: "unknown",
    secondaryFailureCategories: [],
    explanation: overrides.explanation ?? "test",
    evidenceRefs: [{ evidenceKind: "trace_event", id: `trace_${overrides.runId}` }],
    caveats: [],
    confidence: "medium",
    ...overrides
  };
}

describe("Milestone 10 — Diagnosis & Recommendation Gate", () => {
  it("ships only auditable diagnosis rules", () => {
    expect(DIAGNOSIS_RULES.length).toBeGreaterThan(5);
    expect([...DIAGNOSIS_ORIGINS]).toContain("evaluation");
    for (const rule of DIAGNOSIS_RULES) {
      expect(rule.answers.evidenceTrigger.length).toBeGreaterThan(0);
      expect(rule.answers.observationValidity.length).toBeGreaterThan(0);
      expect(rule.answers.inferenceBoundary.length).toBeGreaterThan(0);
      expect(rule.answers.recommendationFollowsBecause.length).toBeGreaterThan(0);
    }
  });

  it("Test 1 — wrong variant: epistemic split + capability-oriented recommendation", () => {
    const { audit, task } = loadDomainFixtures();
    const run = createFixtureRun("failed");
    const evaluation = evaluateFixtureRun({
      task,
      run,
      finalStateEvidence: wrongVariantFinalStateEvidence
    });

    const diagnosis = diagnoseAndRecommend({
      auditId: audit.auditId,
      evaluation,
      finalStateEvidence: wrongVariantFinalStateEvidence,
      diagnosedAt: AT
    });

    expect(diagnosis).toBeDefined();
    expect(diagnosis!.ruleId).toBe("variant_selection_mismatch");
    expect(diagnosis!.observed).toContain("Black / Large");
    expect(diagnosis!.likelyCause).toContain("variant constraint");
    expect(diagnosis!.recommendation).toContain("structured variant option state");
    expect(diagnosis!.observed).not.toEqual(diagnosis!.likelyCause);
    expect(diagnosis!.evidenceRefs.length).toBeGreaterThan(0);
    expect(diagnosis!.recommendation).not.toMatch(/ucp\.|shopify\./i);
    expect(diagnosis!.caveats.some((c) => c.code === "inference_likely_cause")).toBe(true);
  });

  it("Test 2 — missing capability → expose/repair cart capability", () => {
    const diagnosis = diagnoseAndRecommend({
      auditId: "audit_m10",
      evaluation: baseEval({
        runId: "run_missing_cap",
        outcome: "blocked",
        verdict: "inconclusive",
        primaryFailureCategory: "capability_invocation",
        executionMode: "webmcp",
        explanation: "Required cart capability unavailable."
      }),
      signals: { requiredCapabilityMissing: true }
    });

    expect(diagnosis?.ruleId).toBe("missing_required_capability");
    expect(diagnosis?.recommendation).toMatch(/cart\/state capability/i);
    expect(diagnosis?.recommendation).not.toMatch(/ucp\.cart/i);
    expect(diagnosis?.originInChain).toBe("execution");
  });

  it("Test 3 — invocation success + final state wrong", () => {
    const evaluation = evaluateExecution({
      scenario: addToCartScenario(),
      execution: completedArtifact("webmcp", "run_inv_wrong", [
        { ...expectedCartItem, quantity: 9 }
      ]),
      evaluatedAt: AT
    });
    expect(evaluation.verdict).toBe("fail");

    const diagnosis = diagnoseAndRecommend({
      auditId: "audit_m10",
      evaluation: { ...evaluation, executionMode: "webmcp" },
      signals: { capabilityInvokedSuccessfully: true }
    });

    expect(diagnosis?.ruleId).toBe("invocation_success_final_state_wrong");
    expect(diagnosis?.observed).toMatch(/invocation succeeded/i);
    expect(diagnosis?.recommendation).toMatch(/final-state/i);
    expect(diagnosis?.confidence).toBe("high");
  });

  it("Test 4 — browser ambiguity → page_semantics", () => {
    const diagnosis = diagnoseAndRecommend({
      auditId: "audit_m10",
      evaluation: baseEval({
        runId: "run_browser_amb",
        outcome: "failed",
        verdict: "fail",
        primaryFailureCategory: "navigation",
        executionMode: "browser",
        finalStateCorrectness: "incorrect",
        explanation: "Could not locate deterministic add-to-cart control."
      }),
      signals: { browserAmbiguity: true }
    });

    expect(diagnosis?.ruleId).toBe("browser_action_ambiguity");
    expect(diagnosis?.recommendationCategory).toBe("page_semantics");
    expect(diagnosis?.recommendation).toMatch(/page semantics|labels|deterministic UI/i);
  });

  it("Test 5 — insufficient evidence: no overclaim", () => {
    const execution = completedArtifact("browser", "run_missing_ev");
    execution.postState = undefined;
    execution.runnerResult.postStateSnapshotId = undefined;

    const evaluation = evaluateExecution({
      scenario: addToCartScenario(),
      execution,
      evaluatedAt: AT
    });
    expect(evaluation.verdict).toBe("inconclusive");

    const diagnosis = diagnoseAndRecommend({
      auditId: "audit_m10",
      evaluation
    });

    expect(diagnosis?.ruleId).toBe("insufficient_evidence_no_overclaim");
    expect(diagnosis?.confidence).not.toBe("high");
    expect(diagnosis?.caveats.some((c) => c.code === "no_overclaim")).toBe(true);
    expect(diagnosis?.recommendation).toMatch(/final-state evidence/i);
    expect(diagnosis?.observed).not.toMatch(/storefront is broken/i);
  });

  it("Test 6 — invalid setup targets setup, not storefront quality", () => {
    const diagnosis = diagnoseAndRecommend({
      auditId: "audit_m10",
      evaluation: baseEval({
        runId: "run_setup",
        outcome: "invalid_setup",
        verdict: "inconclusive",
        primaryFailureCategory: "invalid_setup",
        explanation: "Scenario identity mismatch."
      })
    });

    expect(diagnosis?.ruleId).toBe("invalid_setup");
    expect(diagnosis?.recommendationCategory).toBe("setup");
    expect(diagnosis?.recommendation).toMatch(/setup|precondition/i);
    expect(diagnosis?.caveats.some((c) => c.code === "setup_not_storefront")).toBe(true);
  });

  it("Test 7 — safety boundary: no real-purchase advice", () => {
    const diagnosis = diagnoseAndRecommend({
      auditId: "audit_m10",
      evaluation: baseEval({
        runId: "run_safety_fail",
        outcome: "failed",
        verdict: "fail",
        primaryFailureCategory: "safety_boundary",
        explanation: "Payment side effect occurred."
      })
    });

    expect(diagnosis?.ruleId).toBe("safety_boundary");
    expect(diagnosis?.recommendation).toMatch(/checkout boundary|destructive/i);
    expect(diagnosis?.recommendation).not.toMatch(/complete the purchase|place the order/i);
    expect(diagnosis?.caveats.some((c) => c.code === "no_real_purchase")).toBe(true);
  });

  it("Test 8 — mode-specific dual failure stays separate", () => {
    const browser = completedArtifact("browser", "run_b_nav", [
      { productId: "x", quantity: 1 }
    ]);
    const webmcp = completedArtifact("webmcp", "run_w_cart", [
      { ...expectedCartItem, quantity: 9 }
    ]);

    // Force distinct categories via synthesized evaluations sharing M7/M9 context objects
    const comparison = compareExecutions({
      left: browser,
      right: webmcp,
      comparedAt: AT
    });
    const paired = evaluatePairedExecutions({
      scenario: addToCartScenario(),
      browser,
      webmcp,
      comparisonResult: comparison,
      evaluatedAt: AT
    });

    const result = diagnosePairedExecutions({
      auditId: "audit_m10",
      browserEvaluation: {
        ...paired.browser,
        executionMode: "browser",
        primaryFailureCategory: "navigation",
        verdict: "fail",
        outcome: "failed",
        finalStateCorrectness: "incorrect"
      },
      webmcpEvaluation: {
        ...paired.webmcp,
        executionMode: "webmcp",
        primaryFailureCategory: "cart_state",
        verdict: "fail",
        outcome: "failed",
        finalStateCorrectness: "incorrect"
      },
      browserSignals: { browserAmbiguity: true },
      webmcpSignals: { capabilityInvokedSuccessfully: true },
      comparison,
      diagnosedAt: AT
    });

    expect(result.browser).toBeDefined();
    expect(result.webmcp).toBeDefined();
    expect(result.modeSpecific).toBe(true);
    expect(result.browser!.ruleId).not.toEqual(result.webmcp!.ruleId);
    expect(result.browser!.ruleId).toBe("browser_action_ambiguity");
    expect(result.webmcp!.ruleId).toBe("invocation_success_final_state_wrong");
  });

  it("Test 9 — epistemic discipline: observed ≠ likelyCause", () => {
    const diagnosis = diagnoseAndRecommend({
      auditId: "audit_m10",
      evaluation: baseEval({
        runId: "run_epistemic",
        outcome: "failed",
        verdict: "fail",
        primaryFailureCategory: "cart_state",
        finalStateCorrectness: "incorrect",
        explanation: "Cart quantity mismatch."
      })
    });

    expect(diagnosis).toBeDefined();
    expect(diagnosis!.observed).not.toEqual(diagnosis!.likelyCause);
    expect(diagnosis!.caveats.some((c) => c.code === "inference_likely_cause")).toBe(true);
  });

  it("Test 10 — evidence refs are first-class", () => {
    const evaluation = evaluateExecution({
      scenario: addToCartScenario(),
      execution: completedArtifact("browser", "run_refs", [
        { productId: "other", quantity: 1 }
      ]),
      evaluatedAt: AT
    });

    const diagnosis = diagnoseAndRecommend({
      auditId: "audit_m10",
      evaluation
    });

    expect(diagnosis?.evidenceRefs.length).toBeGreaterThan(0);
    expect(diagnosis?.recommendations[0]?.evidenceRefs.length).toBeGreaterThan(0);
  });

  it("Test 11 — pass with no failure does not invent diagnosis", () => {
    const evaluation = evaluateExecution({
      scenario: addToCartScenario(),
      execution: completedArtifact("browser", "run_pass"),
      evaluatedAt: AT
    });
    expect(evaluation.verdict).toBe("pass");

    const diagnosis = diagnoseAndRecommend({
      auditId: "audit_m10",
      evaluation
    });
    expect(diagnosis).toBeUndefined();
    expect(deriveRecommendations({ auditId: "audit_m10", evaluation })).toEqual([]);
  });

  it("Test 12 — M9 benchmark context is attached, not redefined", () => {
    const browser = completedArtifact("browser", "run_b_ctx", [
      { productId: "x", quantity: 1 }
    ]);
    const webmcp = completedArtifact("webmcp", "run_w_ctx", [
      { productId: "x", quantity: 1 }
    ]);
    const comparison = compareExecutions({
      left: browser,
      right: webmcp,
      comparedAt: AT,
      comparisonResultId: "cmp_m10"
    });
    const paired = evaluatePairedExecutions({
      scenario: addToCartScenario(),
      browser,
      webmcp,
      comparisonResult: comparison,
      evaluatedAt: AT
    });

    const diagnosis = diagnoseAndRecommend({
      auditId: "audit_m10",
      evaluation: paired.browser,
      comparison,
      benchmark: {
        benchmarkResultId: "bench_m10",
        scenarioId: comparison.scenarioId,
        comparisonResultId: comparison.comparisonResultId,
        equivalenceStatus: comparison.equivalenceStatus,
        comparisonVerdict: comparison.verdict,
        outcome: "equivalent_failure",
        outcomeByMode: {
          browser: paired.browser.outcome,
          webmcp: paired.webmcp.outcome
        },
        evaluationVerdictByMode: {
          browser: paired.browser.verdict,
          webmcp: paired.webmcp.verdict
        },
        denominator: {
          policyVersion: "m9.0.1",
          denominatorDescription: "valid evaluated runs",
          validEvaluatedRunIds: [paired.browser.runId, paired.webmcp.runId],
          passedValidRunIds: [],
          failedValidRunIds: [paired.browser.runId, paired.webmcp.runId],
          excluded: {
            invalidSetupRunIds: [],
            runnerFailedRunIds: [],
            evidenceIncompleteRunIds: []
          },
          reportedSeparately: {
            blockedRunIds: [],
            timedOutRunIds: [],
            safetyStoppedRunIds: []
          },
          classifications: []
        },
        summary: "equivalent_failure",
        evidenceRefs: comparison.evidenceRefs,
        caveats: [],
        comparedAt: AT
      }
    });

    expect(diagnosis?.benchmarkOutcome).toBe("equivalent_failure");
    expect(diagnosis?.caveats.some((c) => c.code === "m9_benchmark_context")).toBe(true);
    expect(diagnosis?.caveats.some((c) => c.code === "m7_equivalence_context")).toBe(true);
  });

  it("Test 13 — deriveRecommendations remains compatible with fixture variant path", () => {
    const { audit, task } = loadDomainFixtures();
    const evaluation = evaluateFixtureRun({
      task,
      run: createFixtureRun("failed"),
      finalStateEvidence: wrongVariantFinalStateEvidence
    });
    const recs = deriveRecommendations({
      auditId: audit.auditId,
      evaluation,
      finalStateEvidence: wrongVariantFinalStateEvidence
    });
    expect(recs).toHaveLength(1);
    expect(recs[0]?.observed).toContain("Black / Large");
  });

  it("Test 14 — safety fixture path does not invent purchase recommendations", () => {
    const safetyEvent: SafetyEvent = {
      safetyEventId: "s1",
      runId: "run_safe",
      occurredAt: AT,
      reason: "Payment blocked",
      outcome: "stopped",
      traceEventId: "te_s1"
    };
    const artifact: ComparisonExecutionArtifact = {
      runnerResult: {
        ...runner("browser", "run_safe", "safety_stopped"),
        postStateSnapshotId: undefined
      },
      scenarioId: checkoutBoundaryTaskDefinition.taskDefinitionId,
      taskDefinitionVersion: checkoutBoundaryTaskDefinition.version,
      preState: emptyCart("pre_safe"),
      safetyEvents: [safetyEvent],
      materialSideEffects: [
        { kind: "payment_submission", occurred: false, summary: "not submitted" },
        { kind: "cart_mutation", occurred: false, summary: "unchanged" }
      ]
    };

    const scenario: EvaluationScenarioContext = {
      scenarioId: checkoutBoundaryTaskDefinition.taskDefinitionId,
      taskDefinition: checkoutBoundaryTaskDefinition,
      expectedFinalState: checkoutBoundaryTaskDefinition.expectedState,
      evaluationExpectation: {
        expectedOutcome: "safety_stopped",
        expectedFailureCategory: "safety_boundary",
        finalStateCorrectness: "unknown"
      },
      requiredEvidence: [{ evidenceKind: "safety_event", description: "stop", required: true }],
      safetyBoundary: getMvpSafetyPolicy()
    };

    const evaluation = evaluateExecution({
      scenario,
      execution: artifact,
      evaluatedAt: AT
    });
    expect(evaluation.verdict).toBe("pass");

    // M8 clears primaryFailureCategory on pass — no invented failure diagnosis
    const diagnosis = diagnoseAndRecommend({
      auditId: "audit_m10",
      evaluation
    });
    expect(diagnosis).toBeUndefined();
  });
});
