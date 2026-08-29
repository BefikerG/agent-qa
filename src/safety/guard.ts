import { randomUUID } from "node:crypto";
import type { ExecutionMode } from "@/domain/enums";
import type {
  EvidenceRef,
  EvidenceSourceLabel,
  SafetyDecision,
  SafetyEvent,
  SafetyPolicy,
  TraceEvent
} from "@/domain/models";
import type { EvidenceRepository, TraceRepository } from "@/domain/repositories";
import { decideSafety, type SafetyCheckRequest } from "./decide";
import { classifySafetyIntent } from "./intent";

export interface SafetyGuardRequest extends SafetyCheckRequest {
  auditId: string;
  taskAttemptId: string;
  runId: string;
  traceId: string;
  executionMode: ExecutionMode;
  sourceLabel?: EvidenceSourceLabel;
  occurredAt?: string;
}

export interface SafetyGuardResult {
  decision: SafetyDecision;
  /** Hard gate: blocked/stopped actions must never execute. */
  executeAction: boolean;
  intent: SafetyDecision["intent"];
  runStatus?: "safety_stopped";
  safetyEvent?: SafetyEvent;
  traceEvent?: TraceEvent;
  evidenceRefs: EvidenceRef[];
}

/**
 * Execution-boundary safety guard.
 * Persists safety.triggered trace events and SafetyEvent evidence on stop/block.
 */
export class SafetyGuard {
  constructor(
    private readonly policy: SafetyPolicy,
    private readonly traces: TraceRepository,
    private readonly evidence: EvidenceRepository
  ) {}

  evaluateDecision(request: SafetyCheckRequest): SafetyDecision {
    const intent = classifySafetyIntent(request);
    return decideSafety(this.policy, request, intent);
  }

  async intercept(request: SafetyGuardRequest): Promise<SafetyGuardResult> {
    const intent = classifySafetyIntent(request);
    const decision = decideSafety(this.policy, request, intent);

    if (decision.executeAction) {
      return {
        decision,
        executeAction: true,
        intent,
        evidenceRefs: []
      };
    }

    const occurredAt = request.occurredAt ?? new Date().toISOString();
    const attemptedSummary =
      request.actionLabel ??
      request.capabilityLabel ??
      request.capabilityCategory ??
      intent.actionKind;

    const traceEvent = await this.traces.appendEvent({
      traceId: request.traceId,
      auditId: request.auditId,
      taskAttemptId: request.taskAttemptId,
      runId: request.runId,
      executionMode: request.executionMode,
      type: "safety.triggered",
      severity: "critical",
      summary: decision.reason,
      actionLabel: request.actionLabel,
      capabilityLabel: request.capabilityLabel,
      occurredAt,
      error: {
        code: decision.ruleId,
        message: decision.reason,
        retryable: false
      },
      evidencePayload: {
        ruleId: decision.ruleId,
        verdict: decision.verdict,
        actionKind: intent.actionKind,
        confidence: intent.confidence,
        executeAction: false,
        finalStateCertainty: decision.finalStateCertainty,
        sourceLabel: request.sourceLabel ?? "fixture"
      }
    });

    const safetyEvent: SafetyEvent = {
      safetyEventId: `safety_${randomUUID()}`,
      runId: request.runId,
      occurredAt,
      reason: decision.reason,
      attemptedActionSummary: attemptedSummary,
      outcome: decision.verdict === "block" ? "blocked" : "stopped",
      traceEventId: traceEvent.traceEventId
    };

    await this.evidence.saveSafetyEvent(safetyEvent);

    const evidenceRefs: EvidenceRef[] = [
      {
        evidenceKind: "trace_event",
        id: traceEvent.traceEventId,
        summary: "Safety interception trace event"
      },
      {
        evidenceKind: "safety_event",
        id: safetyEvent.safetyEventId,
        summary: "Persisted safety event"
      }
    ];

    return {
      decision,
      executeAction: false,
      intent,
      runStatus: "safety_stopped",
      safetyEvent,
      traceEvent,
      evidenceRefs
    };
  }
}

/**
 * Fixture helper proving a blocked action cannot continue after interception.
 */
export function assertBlockedActionNotExecuted(result: SafetyGuardResult): void {
  if (result.executeAction || result.decision.executeAction) {
    throw new Error("Blocked/stopped safety decision must set executeAction=false");
  }
}
