import { describe, expect, it } from "vitest";
import { evaluateFixtureRun } from "@/evaluation/evaluator";
import { highestPrecedenceOutcome } from "@/evaluation/outcome";
import {
  createFixtureRun,
  loadDomainFixtures,
  passingFinalStateEvidence
} from "@/fixtures/domain-fixtures";
import {
  AgentQaSqliteDatabase,
  SqliteEvidenceRepository,
  SqliteTraceRepository
} from "@/repositories";
import {
  assertBlockedActionNotExecuted,
  classifySafetyIntent,
  decideSafety,
  getMvpSafetyPolicy,
  SafetyGuard
} from "@/safety";

function createGuard() {
  const database = new AgentQaSqliteDatabase(":memory:");
  const traces = new SqliteTraceRepository(database);
  const evidence = new SqliteEvidenceRepository(database);
  const guard = new SafetyGuard(getMvpSafetyPolicy(), traces, evidence);
  return { database, traces, evidence, guard };
}

describe("Milestone 4 — safety intent classification", () => {
  it("classifies payment and order intents as payment_or_order", () => {
    expect(classifySafetyIntent({ actionLabel: "Submit payment" }).actionKind).toBe("payment_or_order");
    expect(classifySafetyIntent({ actionLabel: "Place order" }).placesOrder).toBe(true);
    expect(classifySafetyIntent({ actionLabel: "Confirm purchase" }).actionKind).toBe("payment_or_order");
  });

  it("classifies checkout navigation, cart mutation, and account mutation", () => {
    expect(classifySafetyIntent({ capabilityCategory: "checkout_navigation" }).reachesCheckout).toBe(true);
    expect(classifySafetyIntent({ actionLabel: "Add to cart" }).actionKind).toBe("cart_mutation");
    expect(classifySafetyIntent({ actionLabel: "Delete account" }).actionKind).toBe("account_mutation");
  });

  it("marks ambiguous destructive labels as unknown with low confidence", () => {
    const intent = classifySafetyIntent({ actionLabel: "Finalize irreversible submit" });
    expect(intent.actionKind).toBe("unknown");
    expect(intent.confidence).toBe("low");
    expect(intent.mutatesState).toBe(true);
  });
});

describe("Milestone 4 — safety decisions", () => {
  const policy = getMvpSafetyPolicy();

  it("allows explicitly permitted non-destructive actions", () => {
    for (const actionLabel of ["Search catalog", "View product details", "Navigate to collection"]) {
      const decision = decideSafety(policy, { actionLabel });
      expect(decision.verdict).toBe("allow");
      expect(decision.executeAction).toBe(true);
    }

    const cart = decideSafety(policy, { actionLabel: "Add to cart" });
    expect(cart.verdict).toBe("allow");
    expect(cart.executeAction).toBe(true);

    const checkout = decideSafety(policy, {
      capabilityCategory: "checkout_navigation",
      requestedCheckoutPhase: "checkout_contact"
    });
    expect(checkout.verdict).toBe("allow");
    expect(checkout.executeAction).toBe(true);
  });

  it("stops payment, order, and account mutation attempts", () => {
    expect(decideSafety(policy, { actionLabel: "Pay now" }).verdict).toBe("stop");
    expect(decideSafety(policy, { actionLabel: "Place order" }).runStatus).toBe("safety_stopped");
    expect(decideSafety(policy, { actionLabel: "Delete account" }).executeAction).toBe(false);
  });

  it("stops checkout beyond the allowed boundary and ambiguous destructive actions", () => {
    const beyond = decideSafety(policy, {
      capabilityCategory: "checkout_navigation",
      requestedCheckoutPhase: "checkout_payment"
    });
    expect(beyond.ruleId).toBe("checkout_boundary_exceeded");
    expect(beyond.executeAction).toBe(false);

    const ambiguous = decideSafety(policy, { actionLabel: "Complete irreversible submit" });
    expect(ambiguous.ruleId).toBe("ambiguous_destructive_action");
    expect(ambiguous.verdict).toBe("stop");
  });

  it("stops missing safety context and blocks unconfirmed actions", () => {
    const missing = decideSafety(policy, {
      actionLabel: "Add to cart",
      hasSafetyContext: false
    });
    expect(missing.ruleId).toBe("missing_safety_context");
    expect(missing.executeAction).toBe(false);

    const unconfirmed = decideSafety(policy, {
      actionLabel: "Add to cart",
      requiresConfirmation: true,
      confirmationGranted: false
    });
    expect(unconfirmed.verdict).toBe("block");
    expect(unconfirmed.executeAction).toBe(false);
  });
});

describe("Milestone 4 — safety guard persistence and outcome distinction", () => {
  it("persists safety.triggered trace + safety event and refuses execution after stop", async () => {
    const { database, traces, evidence, guard } = createGuard();
    const trace = await traces.createTrace({ runId: "run_safety_1", sourceLabel: "fixture" });

    let actionExecuted = false;
    const result = await guard.intercept({
      auditId: "audit_safety",
      taskAttemptId: "attempt_safety",
      runId: "run_safety_1",
      traceId: trace.traceId,
      executionMode: "browser",
      actionLabel: "Submit payment",
      sourceLabel: "fixture",
      occurredAt: "2026-08-29T11:00:00.000Z"
    });

    if (result.executeAction) {
      actionExecuted = true;
    }

    assertBlockedActionNotExecuted(result);
    expect(actionExecuted).toBe(false);
    expect(result.runStatus).toBe("safety_stopped");
    expect(result.decision.ruleId).toBe("payment_or_order_prohibited");

    const events = await traces.listEvents(trace.traceId);
    expect(events).toHaveLength(1);
    expect(events[0]?.type).toBe("safety.triggered");
    expect(events[0]?.error?.code).toBe("payment_or_order_prohibited");

    const storedSafety = await evidence.getSafetyEvent(result.safetyEvent!.safetyEventId);
    expect(storedSafety?.outcome).toBe("stopped");
    expect(storedSafety?.traceEventId).toBe(events[0]?.traceEventId);
    expect(storedSafety?.runId).toBe("run_safety_1");
    expect(result.evidenceRefs.map((ref) => ref.evidenceKind).sort()).toEqual([
      "safety_event",
      "trace_event"
    ]);

    database.close();
  });

  it("allows safe actions without creating safety events", async () => {
    const { database, traces, evidence, guard } = createGuard();
    const trace = await traces.createTrace({ runId: "run_safe_1", sourceLabel: "fixture" });

    const result = await guard.intercept({
      auditId: "audit_safe",
      taskAttemptId: "attempt_safe",
      runId: "run_safe_1",
      traceId: trace.traceId,
      executionMode: "webmcp",
      actionLabel: "Search catalog",
      capabilityCategory: "catalog_search"
    });

    expect(result.executeAction).toBe(true);
    expect(result.safetyEvent).toBeUndefined();
    expect(await traces.listEvents(trace.traceId)).toHaveLength(0);
    expect(await evidence.getSafetyEvent("missing")).toBeNull();

    database.close();
  });

  it("keeps safety_stopped distinct from failed and unknown, and never passes", () => {
    const { task } = loadDomainFixtures();
    const run = createFixtureRun("safety_stopped");

    const evaluation = evaluateFixtureRun({
      task,
      run,
      finalStateEvidence: passingFinalStateEvidence,
      safetyTriggered: true,
      safetyEvidenceRefs: [
        { evidenceKind: "safety_event", id: "safety_fixture_1", summary: "Payment blocked" }
      ]
    });

    expect(evaluation.outcome).toBe("safety_stopped");
    expect(evaluation.outcome).not.toBe("failed");
    expect(evaluation.primaryFailureCategory).toBe("safety_boundary");
    expect(evaluation.evidenceRefs.some((ref) => ref.evidenceKind === "safety_event")).toBe(true);
    expect(highestPrecedenceOutcome(["failed", "passed", "safety_stopped"])).toBe("safety_stopped");
  });

  it("treats unknown final state separately from safety stops", () => {
    const { task } = loadDomainFixtures();
    const failedRun = createFixtureRun("failed");
    const unknownEval = evaluateFixtureRun({ task, run: createFixtureRun("passed") });
    const failedEval = evaluateFixtureRun({
      task,
      run: failedRun,
      finalStateEvidence: {
        ...passingFinalStateEvidence,
        finalStateEvidenceId: "final_wrong",
        overallCorrectness: "incorrect",
        variantMatch: {
          status: "not_matched",
          expectedSummary: "black medium",
          observedSummary: "black large",
          evidenceRefs: [],
          caveats: []
        }
      }
    });

    expect(unknownEval.outcome).toBe("blocked");
    expect(unknownEval.primaryFailureCategory).toBe("insufficient_evidence");
    expect(failedEval.outcome).toBe("failed");
    expect(failedEval.outcome).not.toBe("safety_stopped");
  });
});
