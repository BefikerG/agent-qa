import { describe, expect, it } from "vitest";
import { AgentQaError } from "@/lib/errors";
import {
  assertNoSensitivePersistedValues,
  redactText,
  sanitizeEvidencePayload
} from "@/lib/redaction";
import {
  deserializeArtifact,
  parseFinalStateEvidence,
  parseTrace,
  parseTraceEvent,
  serializeArtifact
} from "@/evidence/serialization";
import { InMemoryTrace } from "@/evidence/trace";
import {
  AgentQaSqliteDatabase,
  SqliteEvidenceRepository,
  SqliteTraceRepository
} from "@/repositories";
import type { EnvironmentStateSnapshot, FinalStateEvidence } from "@/domain/models";

const TARGET = {
  targetKind: "shopify" as const,
  displayName: "Demo Store",
  storefrontUrl: "https://example.myshopify.com"
};

function createRepos() {
  const database = new AgentQaSqliteDatabase(":memory:");
  return {
    database,
    traces: new SqliteTraceRepository(database),
    evidence: new SqliteEvidenceRepository(database)
  };
}

describe("Milestone 3 — sanitization", () => {
  it("redacts secrets, tokens, cookies, and payment-sensitive fields while preserving commerce data", () => {
    const sanitized = sanitizeEvidencePayload({
      productId: "prod_demo_black_tshirt",
      variantId: "var_demo_black_medium",
      title: "Black Cotton T-Shirt",
      quantity: 1,
      authorization: "Bearer should-not-persist",
      cookie: "sessionid=abc123; auth=xyz",
      payment: "tok_pay_secret",
      cardNumber: "4111111111111111",
      cvv: "123",
      nested: {
        sessionToken: "shpat_should_not_persist",
        apiKey: "sk-abc123",
        safeNote: "cart contains expected item"
      },
      items: [
        {
          productId: "prod_demo_black_tshirt",
          token: "Bearer nested-array-secret",
          quantity: 1
        }
      ],
      message: "Authorization Bearer abc.def should be hidden",
      adapterInput: {
        headers: {
          Authorization: "Bearer live-token"
        },
        body: {
          productId: "prod_demo_black_tshirt"
        }
      }
    });

    expect(sanitized).toEqual({
      productId: "prod_demo_black_tshirt",
      variantId: "var_demo_black_medium",
      title: "Black Cotton T-Shirt",
      quantity: 1,
      authorization: "[REDACTED]",
      cookie: "[REDACTED]",
      payment: "[REDACTED]",
      cardNumber: "[REDACTED]",
      cvv: "[REDACTED]",
      nested: {
        sessionToken: "[REDACTED]",
        apiKey: "[REDACTED]",
        safeNote: "cart contains expected item"
      },
      items: [
        {
          productId: "prod_demo_black_tshirt",
          token: "[REDACTED]",
          quantity: 1
        }
      ],
      message: "Authorization [REDACTED] should be hidden",
      adapterInput: {
        headers: {
          Authorization: "[REDACTED]"
        },
        body: {
          productId: "prod_demo_black_tshirt"
        }
      }
    });
  });

  it("is deterministic for identical inputs", () => {
    const input = {
      productId: "prod_1",
      authorization: "Bearer abc",
      nested: [{ cookie: "sessionid=1", ok: true }]
    };

    expect(sanitizeEvidencePayload(input)).toEqual(sanitizeEvidencePayload(input));
  });

  it("redacts cookie-like and payment-like free text", () => {
    expect(redactText("sessionid=abc123; auth=xyz")).toBe("[REDACTED]");
    expect(redactText("card 4111111111111111 charged")).toContain("[REDACTED]");
  });
});

describe("Milestone 3 — trace behavior", () => {
  it("creates ordered run-associated events and marks completeness", async () => {
    const { traces, database } = createRepos();

    const trace = await traces.createTrace({
      runId: "run_browser_1",
      sourceLabel: "fixture"
    });

    const started = await traces.appendEvent({
      traceId: trace.traceId,
      auditId: "audit_1",
      taskAttemptId: "attempt_1",
      runId: "run_browser_1",
      executionMode: "browser",
      type: "runner.started",
      summary: "Browser runner started",
      occurredAt: "2026-08-29T10:00:00.000Z"
    });

    const action = await traces.appendEvent({
      traceId: trace.traceId,
      auditId: "audit_1",
      taskAttemptId: "attempt_1",
      runId: "run_browser_1",
      executionMode: "browser",
      type: "browser.action",
      severity: "info",
      summary: "Selected black medium variant",
      actionLabel: "select_variant",
      occurredAt: "2026-08-29T10:00:01.000Z",
      evidencePayload: {
        productId: "prod_demo_black_tshirt",
        authorization: "Bearer secret"
      }
    });

    const capability = await traces.appendEvent({
      traceId: trace.traceId,
      auditId: "audit_1",
      taskAttemptId: "attempt_1",
      runId: "run_browser_1",
      executionMode: "webmcp",
      type: "capability.invoked",
      summary: "Invoked cart update capability",
      capabilityLabel: "cart_update",
      occurredAt: "2026-08-29T10:00:02.000Z"
    });

    const safety = await traces.appendEvent({
      traceId: trace.traceId,
      auditId: "audit_1",
      taskAttemptId: "attempt_1",
      runId: "run_browser_1",
      executionMode: "browser",
      type: "safety.triggered",
      severity: "critical",
      summary: "Blocked payment submission",
      error: {
        code: "safety_boundary",
        message: "Payment submit blocked",
        retryable: false
      },
      occurredAt: "2026-08-29T10:00:03.000Z"
    });

    const snapshotEvent = await traces.appendEvent({
      traceId: trace.traceId,
      auditId: "audit_1",
      taskAttemptId: "attempt_1",
      runId: "run_browser_1",
      executionMode: "browser",
      type: "state.checked",
      summary: "Captured post-run state snapshot",
      relatedEvidenceRefs: [{ evidenceKind: "state_snapshot", id: "snap_post_1" }],
      occurredAt: "2026-08-29T10:00:04.000Z"
    });

    await traces.markTraceCompleteness(trace.traceId, "partial", [
      {
        code: "runner_interrupted",
        message: "Trace preserved after safety stop",
        severity: "warning"
      }
    ]);

    const events = await traces.listEvents(trace.traceId);
    const stored = await traces.getTrace(trace.traceId);

    expect(events.map((event) => event.order)).toEqual([1, 2, 3, 4, 5]);
    expect(events.map((event) => event.traceEventId)).toEqual([
      started.traceEventId,
      action.traceEventId,
      capability.traceEventId,
      safety.traceEventId,
      snapshotEvent.traceEventId
    ]);
    expect(action.evidencePayload).toMatchObject({
      productId: "prod_demo_black_tshirt",
      authorization: "[REDACTED]"
    });
    expect(capability.capabilityLabel).toBe("cart_update");
    expect(safety.error?.code).toBe("safety_boundary");
    expect(stored?.runId).toBe("run_browser_1");
    expect(stored?.completeness).toBe("partial");
    expect(stored?.sourceLabel).toBe("fixture");
    expect(stored?.eventIds).toHaveLength(5);

    database.close();
  });

  it("rejects events associated with the wrong run", async () => {
    const { traces, database } = createRepos();
    const trace = await traces.createTrace({ runId: "run_a", sourceLabel: "live" });

    await expect(
      traces.appendEvent({
        traceId: trace.traceId,
        auditId: "audit_1",
        taskAttemptId: "attempt_1",
        runId: "run_b",
        executionMode: "browser",
        type: "runner.started",
        summary: "Mismatch"
      })
    ).rejects.toBeInstanceOf(AgentQaError);

    database.close();
  });

  it("supports in-memory helper for fixture paths", () => {
    const trace = new InMemoryTrace("trace_mem", "run_mem", "fixture");
    trace.emit({
      auditId: "audit_mem",
      taskAttemptId: "attempt_mem",
      executionMode: "browser",
      type: "failure.detected",
      severity: "error",
      summary: "Runner failed before completion",
      error: { code: "runner_crash", message: "crash", retryable: false }
    });
    trace.markCompleteness("partial", [
      { code: "incomplete_trace", message: "Events missing after crash", severity: "warning" }
    ]);

    const artifact = trace.toArtifact();
    expect(artifact.completeness).toBe("partial");
    expect(artifact.sourceLabel).toBe("fixture");
    expect(artifact.events[0]?.type).toBe("failure.detected");
  });
});

describe("Milestone 3 — evidence and repository integration", () => {
  it("persists snapshots, final-state evidence, and evidence refs with create→retrieve round-trip", async () => {
    const { traces, evidence, database } = createRepos();

    const trace = await traces.createTrace({
      runId: "run_webmcp_1",
      sourceLabel: "replay"
    });

    const preSnapshot: EnvironmentStateSnapshot = {
      stateSnapshotId: "snap_pre_1",
      auditId: "audit_1",
      taskAttemptId: "attempt_1",
      runId: "run_webmcp_1",
      capturedAt: "2026-08-29T10:00:00.000Z",
      phase: "pre_run",
      targetRef: TARGET,
      cartState: { items: [] },
      sessionState: {
        sessionPresent: false,
        certainty: "known",
        notes: "No active shopper session"
      },
      certainty: "known",
      caveats: [],
      sourceLabel: "replay"
    };

    const postSnapshot: EnvironmentStateSnapshot = {
      stateSnapshotId: "snap_post_1",
      auditId: "audit_1",
      taskAttemptId: "attempt_1",
      runId: "run_webmcp_1",
      capturedAt: "2026-08-29T10:01:00.000Z",
      phase: "post_run",
      targetRef: TARGET,
      cartState: {
        items: [
          {
            productId: "prod_demo_black_tshirt",
            variantId: "var_demo_black_medium",
            quantity: 1
          }
        ]
      },
      certainty: "known",
      caveats: [],
      sourceLabel: "replay"
    };

    const unknownSnapshot: EnvironmentStateSnapshot = {
      stateSnapshotId: "snap_unknown_1",
      auditId: "audit_1",
      taskAttemptId: "attempt_1",
      runId: "run_webmcp_1",
      capturedAt: "2026-08-29T10:01:30.000Z",
      phase: "final_check",
      targetRef: TARGET,
      certainty: "unknown",
      caveats: [
        {
          code: "final_state_unavailable",
          message: "Cart state could not be inspected",
          severity: "blocking"
        }
      ],
      sourceLabel: "replay"
    };

    await evidence.saveStateSnapshot(preSnapshot);
    await evidence.saveStateSnapshot(postSnapshot);
    await evidence.saveStateSnapshot(unknownSnapshot);

    const stateEvent = await traces.appendEvent({
      traceId: trace.traceId,
      auditId: "audit_1",
      taskAttemptId: "attempt_1",
      runId: "run_webmcp_1",
      executionMode: "webmcp",
      type: "state.checked",
      summary: "Captured post-run cart state",
      relatedEvidenceRefs: [{ evidenceKind: "state_snapshot", id: "snap_post_1" }],
      evidencePayload: {
        authorization: "Bearer must-not-persist",
        productId: "prod_demo_black_tshirt"
      },
      occurredAt: "2026-08-29T10:01:00.000Z"
    });

    const finalState: FinalStateEvidence = {
      finalStateEvidenceId: "final_1",
      auditId: "audit_1",
      taskAttemptId: "attempt_1",
      runId: "run_webmcp_1",
      capturedAt: "2026-08-29T10:01:05.000Z",
      evidenceRefs: [
        { evidenceKind: "state_snapshot", id: "snap_post_1", summary: "Post-run cart" },
        { evidenceKind: "trace_event", id: stateEvent.traceEventId, summary: "State check event" }
      ],
      productMatch: {
        status: "matched",
        expectedSummary: "Black Cotton T-Shirt",
        observedSummary: "Black Cotton T-Shirt",
        evidenceRefs: [{ evidenceKind: "state_snapshot", id: "snap_post_1" }],
        caveats: []
      },
      cartMatch: {
        status: "matched",
        expectedSummary: "quantity 1",
        observedSummary: "quantity 1",
        evidenceRefs: [{ evidenceKind: "state_snapshot", id: "snap_post_1" }],
        caveats: []
      },
      overallCorrectness: "correct",
      caveats: [],
      sourceLabel: "replay"
    };

    await evidence.saveFinalStateEvidence(finalState);
    await evidence.saveSafetyEvent({
      safetyEventId: "safety_1",
      runId: "run_webmcp_1",
      occurredAt: "2026-08-29T10:00:50.000Z",
      reason: "Payment submit blocked",
      attemptedActionSummary: "click pay now",
      outcome: "stopped",
      traceEventId: stateEvent.traceEventId
    });

    await traces.markTraceCompleteness(trace.traceId, "complete", []);

    const storedTrace = await traces.getTrace(trace.traceId);
    const storedEvents = await traces.listEvents(trace.traceId);
    const storedFinal = await evidence.getFinalStateEvidence("final_1");
    const storedPost = await evidence.getStateSnapshot("snap_post_1");
    const storedUnknown = await evidence.getStateSnapshot("snap_unknown_1");
    const byRef = await evidence.getEvidence({
      evidenceKind: "final_state_evidence",
      id: "final_1"
    });

    const serializedTrace = serializeArtifact({
      ...storedTrace,
      events: storedEvents
    });
    const roundTripped = deserializeArtifact(serializedTrace, (value) => {
      const record = value as { events: unknown[] } & Record<string, unknown>;
      const parsedTrace = parseTrace({
        traceId: record.traceId,
        runId: record.runId,
        eventIds: record.eventIds,
        completeness: record.completeness,
        caveats: record.caveats,
        sourceLabel: record.sourceLabel
      });
      return {
        ...parsedTrace,
        events: record.events.map((event) => parseTraceEvent(event))
      };
    });

    const serializedFinal = serializeArtifact(storedFinal);
    const roundTrippedFinal = deserializeArtifact(serializedFinal, parseFinalStateEvidence);

    expect(storedTrace?.sourceLabel).toBe("replay");
    expect(storedTrace?.completeness).toBe("complete");
    expect(storedEvents[0]?.evidencePayload).toMatchObject({
      authorization: "[REDACTED]",
      productId: "prod_demo_black_tshirt"
    });
    expect(storedFinal?.evidenceRefs).toEqual(finalState.evidenceRefs);
    expect(storedPost?.cartState?.items[0]?.variantId).toBe("var_demo_black_medium");
    expect(storedUnknown?.certainty).toBe("unknown");
    expect(byRef).toEqual(storedFinal);
    expect(roundTripped.events).toHaveLength(1);
    expect(roundTripped.sourceLabel).toBe("replay");
    expect(roundTrippedFinal.evidenceRefs[0]?.id).toBe("snap_post_1");

    assertNoSensitivePersistedValues(storedEvents);
    assertNoSensitivePersistedValues(storedFinal);
    assertNoSensitivePersistedValues(storedPost);

    database.close();
  });

  it("rejects invalid artifacts on deserialize and save", async () => {
    const { evidence, database } = createRepos();

    expect(() => parseTrace({ traceId: "t1" })).toThrow(AgentQaError);
    expect(() => deserializeArtifact("{", parseTrace)).toThrow(AgentQaError);
    expect(() =>
      parseTraceEvent({
        traceEventId: "e1",
        traceId: "t1",
        auditId: "a1",
        taskAttemptId: "ta1",
        runId: "r1",
        executionMode: "browser",
        order: 0,
        occurredAt: "2026-08-29T10:00:00.000Z",
        type: "not.a.real.event",
        severity: "info",
        summary: "bad",
        relatedEvidenceRefs: []
      })
    ).toThrow(AgentQaError);

    await expect(
      evidence.saveFinalStateEvidence({
        finalStateEvidenceId: "",
        auditId: "audit_1",
        taskAttemptId: "attempt_1",
        runId: "run_1",
        capturedAt: "2026-08-29T10:00:00.000Z",
        evidenceRefs: [],
        overallCorrectness: "unknown",
        caveats: []
      })
    ).rejects.toBeInstanceOf(AgentQaError);

    database.close();
  });

  it("labels missing and incomplete evidence without inventing success", async () => {
    const { traces, evidence, database } = createRepos();
    const trace = await traces.createTrace({
      runId: "run_incomplete",
      sourceLabel: "fixture",
      completeness: "missing"
    });

    expect((await traces.getTrace(trace.traceId))?.completeness).toBe("missing");
    expect(await evidence.getFinalStateEvidence("missing_final")).toBeNull();
    expect(
      await evidence.getEvidence({ evidenceKind: "state_snapshot", id: "missing_snap" })
    ).toBeNull();

    database.close();
  });
});
