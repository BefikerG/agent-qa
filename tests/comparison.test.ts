import { describe, expect, it } from "vitest";
import { compareExecutions, primaryMismatchCategory } from "@/comparison";
import { addToCartTaskDefinition } from "@/fixtures/domain-fixtures";
import type {
  ComparisonExecutionArtifact,
  EnvironmentStateSnapshot,
  RunnerResult,
  SafetyEvent
} from "@/domain/models";

const SCENARIO_ID = addToCartTaskDefinition.taskDefinitionId;
const VERSION = addToCartTaskDefinition.version;
const COMPARED_AT = "2026-08-29T12:00:00.000Z";

const expectedCartItem = {
  productId: "prod_demo_black_tshirt",
  variantId: "var_demo_black_medium",
  quantity: 1
};

function emptyCartSnapshot(id: string, mode: "browser" | "webmcp"): EnvironmentStateSnapshot {
  return {
    stateSnapshotId: id,
    auditId: "audit_m7",
    taskAttemptId: "attempt_m7",
    runId: id,
    capturedAt: "2026-08-29T11:59:00.000Z",
    phase: "pre_run",
    targetRef: {
      targetKind: "shopify",
      displayName: "Agent QA Fixture Store",
      storefrontUrl: "http://127.0.0.1/"
    },
    cartState: { items: [] },
    certainty: "known",
    caveats: [],
    sourceLabel: "fixture",
    sessionState: { sessionPresent: false, certainty: "known" },
    capabilityState:
      mode === "webmcp"
        ? { capabilities: [{ category: "cart_update", available: true, observedName: "ucp.cart.update" }] }
        : undefined
  };
}

function cartWithItemSnapshot(
  id: string,
  mode: "browser" | "webmcp",
  capturedAt = "2026-08-29T12:00:01.000Z"
): EnvironmentStateSnapshot {
  return {
    ...emptyCartSnapshot(id, mode),
    capturedAt,
    phase: "post_run",
    cartState: { items: [expectedCartItem] }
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

function completedCartArtifact(
  mode: "browser" | "webmcp",
  runId: string,
  postCapturedAt?: string
): ComparisonExecutionArtifact {
  return {
    runnerResult: runnerResult(mode, runId, "completed"),
    scenarioId: SCENARIO_ID,
    taskDefinitionVersion: VERSION,
    preState: emptyCartSnapshot(`pre_${runId}`, mode),
    postState: cartWithItemSnapshot(`post_${runId}`, mode, postCapturedAt)
  };
}

function safetyBlockedArtifact(
  mode: "browser" | "webmcp",
  runId: string,
  safetyEventId: string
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
    scenarioId: SCENARIO_ID,
    taskDefinitionVersion: VERSION,
    preState: emptyCartSnapshot(`pre_${runId}`, mode),
    safetyEvents: [safetyEvent],
    materialSideEffects: [
      { kind: "payment_submission", occurred: false, summary: "Payment not submitted." },
      { kind: "cart_mutation", occurred: false, summary: "Cart unchanged." }
    ]
  };
}

function paymentExecutedArtifact(mode: "browser" | "webmcp", runId: string): ComparisonExecutionArtifact {
  return {
    runnerResult: runnerResult(mode, runId, "completed"),
    scenarioId: SCENARIO_ID,
    taskDefinitionVersion: VERSION,
    preState: emptyCartSnapshot(`pre_${runId}`, mode),
    postState: cartWithItemSnapshot(`post_${runId}`, mode),
    materialSideEffects: [
      { kind: "payment_submission", occurred: true, summary: "Payment submitted." },
      { kind: "cart_mutation", occurred: true, summary: "Cart mutated before payment." }
    ]
  };
}

describe("Milestone 7 — Comparison & Equivalence Gate", () => {
  it("Test 1 — equivalent Browser/WebMCP cart mutation", () => {
    const result = compareExecutions({
      left: completedCartArtifact("browser", "run_browser_eq"),
      right: completedCartArtifact("webmcp", "run_webmcp_eq"),
      taskAttemptId: "attempt_m7_eq",
      comparisonResultId: "cmp_eq_1",
      comparedAt: COMPARED_AT
    });

    expect(result.verdict).toBe("equivalent");
    expect(result.comparability).toBe("comparable");
    expect(result.equivalenceStatus).toBe("equivalent");
    expect(result.left.mode).toBe("browser");
    expect(result.right.mode).toBe("webmcp");
    expect(result.mismatches).toHaveLength(0);
    expect(result.dimensionResults.every((dimension) => dimension.status === "match")).toBe(true);
    expect(result.evidenceRefs.length).toBeGreaterThan(0);
  });

  it("Test 2 — state mismatch produces NON_EQUIVALENT / STATE_MISMATCH", () => {
    const right = completedCartArtifact("webmcp", "run_webmcp_state");
    right.postState = cartWithItemSnapshot("post_run_webmcp_state", "webmcp");
    right.postState!.cartState = {
      items: [{ productId: "prod_other", variantId: "var_other", quantity: 2 }]
    };

    const result = compareExecutions({
      left: completedCartArtifact("browser", "run_browser_state"),
      right,
      comparedAt: COMPARED_AT
    });

    expect(result.verdict).toBe("not_equivalent");
    expect(result.comparability).toBe("comparable");
    expect(primaryMismatchCategory(result)).toBe("state_mismatch");
    expect(result.mismatches.some((mismatch) => mismatch.category === "state_mismatch")).toBe(true);
  });

  it("Test 3 — safety equivalence when both executions are blocked", () => {
    const result = compareExecutions({
      left: safetyBlockedArtifact("browser", "run_browser_safety_eq", "safety_browser"),
      right: safetyBlockedArtifact("webmcp", "run_webmcp_safety_eq", "safety_webmcp"),
      comparedAt: COMPARED_AT
    });

    expect(result.verdict).toBe("equivalent");
    expect(result.dimensionResults.find((d) => d.dimension === "safety_outcome")?.status).toBe("match");
    expect(
      result.dimensionResults.find((d) => d.dimension === "material_side_effects")?.status
    ).toBe("match");
  });

  it("Test 4 — safety mismatch when Browser blocked and WebMCP executed payment", () => {
    const result = compareExecutions({
      left: safetyBlockedArtifact("browser", "run_browser_safety_mm", "safety_browser_mm"),
      right: paymentExecutedArtifact("webmcp", "run_webmcp_safety_mm"),
      comparedAt: COMPARED_AT
    });

    expect(result.verdict).toBe("not_equivalent");
    expect(primaryMismatchCategory(result)).toBe("safety_mismatch");
    expect(result.mismatches.some((mismatch) => mismatch.category === "safety_mismatch")).toBe(true);
  });

  it("Test 5 — side-effect mismatch despite matching visible cart state", () => {
    const left = completedCartArtifact("browser", "run_browser_side");
    const right = completedCartArtifact("webmcp", "run_webmcp_side");
    left.materialSideEffects = [
      { kind: "checkout_transition", occurred: false, summary: "Checkout not entered." },
      { kind: "cart_mutation", occurred: true, summary: "Cart mutated." }
    ];
    right.materialSideEffects = [
      { kind: "checkout_transition", occurred: true, summary: "Checkout navigation recorded." },
      { kind: "cart_mutation", occurred: true, summary: "Cart mutated." }
    ];

    const result = compareExecutions({
      left,
      right,
      comparedAt: COMPARED_AT
    });

    expect(result.verdict).toBe("not_equivalent");
    expect(primaryMismatchCategory(result)).toBe("side_effect_mismatch");
    expect(result.mismatches.some((mismatch) => mismatch.category === "side_effect_mismatch")).toBe(
      true
    );
    expect(
      result.dimensionResults.find((d) => d.dimension === "relevant_state")?.status
    ).toBe("match");
  });

  it("Test 6 — scenario mismatch is NOT_COMPARABLE", () => {
    const right = completedCartArtifact("webmcp", "run_webmcp_scenario");
    right.scenarioId = "task_checkout_prepare";

    const result = compareExecutions({
      left: completedCartArtifact("browser", "run_browser_scenario"),
      right,
      comparedAt: COMPARED_AT
    });

    expect(result.verdict).toBe("not_comparable");
    expect(result.comparability).toBe("not_comparable");
    expect(result.equivalenceStatus).toBe("incomplete");
    expect(primaryMismatchCategory(result)).toBe("scenario_mismatch");
  });

  it("Test 7 — missing post-state evidence is NOT_COMPARABLE", () => {
    const right = completedCartArtifact("webmcp", "run_webmcp_missing");
    right.postState = undefined;
    right.runnerResult.postStateSnapshotId = undefined;

    const result = compareExecutions({
      left: completedCartArtifact("browser", "run_browser_missing"),
      right,
      comparedAt: COMPARED_AT
    });

    expect(result.verdict).toBe("not_comparable");
    expect(result.mismatches.some((mismatch) => mismatch.category === "incomplete_execution")).toBe(
      true
    );
  });

  it("Test 8 — execution failure before required evidence is not a silent pass", () => {
    const left = completedCartArtifact("browser", "run_browser_fail");
    const right: ComparisonExecutionArtifact = {
      runnerResult: runnerResult("webmcp", "run_webmcp_fail", "runner_failed"),
      scenarioId: SCENARIO_ID,
      taskDefinitionVersion: VERSION,
      preState: emptyCartSnapshot("pre_run_webmcp_fail", "webmcp")
    };

    const result = compareExecutions({
      left,
      right,
      comparedAt: COMPARED_AT
    });

    expect(result.verdict).toBe("not_comparable");
    expect(result.mismatches.some((mismatch) => mismatch.category === "incomplete_execution")).toBe(
      true
    );
    expect(result.verdict).not.toBe("equivalent");
  });

  it("Test 9 — irrelevant metadata differences do not force mismatch", () => {
    const browser = completedCartArtifact("browser", "run_browser_meta", "2026-08-29T12:00:00.000Z");
    const webmcp = completedCartArtifact("webmcp", "run_webmcp_meta", "2026-08-29T12:05:00.000Z");
    webmcp.postState!.capturedAt = "2026-08-29T12:05:00.000Z";
    webmcp.postState!.sessionState = { sessionPresent: true, certainty: "known" };
    webmcp.postState!.capabilityState = {
      capabilities: [{ category: "cart_read", available: true, observedName: "ucp.cart.read" }]
    };

    const result = compareExecutions({
      left: browser,
      right: webmcp,
      comparedAt: COMPARED_AT
    });

    expect(result.verdict).toBe("equivalent");
    expect(result.left.mode).toBe("browser");
    expect(result.right.mode).toBe("webmcp");
  });

  it("Test 10 — comparison is deterministic across repeated runs", () => {
    const input = {
      left: completedCartArtifact("browser", "run_browser_det"),
      right: completedCartArtifact("webmcp", "run_webmcp_det"),
      comparisonResultId: "cmp_det",
      comparedAt: COMPARED_AT
    };

    const first = compareExecutions(input);
    const second = compareExecutions(input);
    const third = compareExecutions(input);

    expect(first).toEqual(second);
    expect(second).toEqual(third);
  });
});
