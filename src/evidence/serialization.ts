import { AgentQaError } from "@/lib/errors";
import {
  EVIDENCE_KINDS,
  EXECUTION_MODES,
  TRACE_EVENT_SEVERITIES,
  TRACE_EVENT_TYPES
} from "@/domain/enums";
import type {
  Caveat,
  EnvironmentStateSnapshot,
  EvidenceRef,
  EvidenceSourceLabel,
  FinalStateEvidence,
  SafetyEvent,
  Trace,
  TraceEvent
} from "@/domain/models";

const SOURCE_LABELS = ["live", "replay", "fixture"] as const;
const COMPLETENESS = ["complete", "partial", "missing"] as const;
const SNAPSHOT_PHASES = ["pre_run", "post_run", "post_reset", "final_check"] as const;
const CERTAINTIES = ["known", "partially_known", "unknown"] as const;
const CORRECTNESS = ["correct", "incorrect", "unknown"] as const;
const SAFETY_OUTCOMES = ["allowed", "blocked", "stopped"] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireString(record: Record<string, unknown>, key: string, label: string): string {
  const value = record[key];
  if (typeof value !== "string" || value.length === 0) {
    throw new AgentQaError(`${label} requires non-empty string ${key}`, "invalid_artifact");
  }
  return value;
}

function includes<const T extends readonly string[]>(values: T, value: unknown): value is T[number] {
  return typeof value === "string" && values.includes(value);
}

function parseCaveats(value: unknown, label: string): Caveat[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) {
    throw new AgentQaError(`${label} caveats must be an array`, "invalid_artifact");
  }
  return value as Caveat[];
}

function parseEvidenceRefs(value: unknown, label: string): EvidenceRef[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) {
    throw new AgentQaError(`${label} evidenceRefs must be an array`, "invalid_artifact");
  }

  return value.map((entry, index) => {
    if (!isRecord(entry)) {
      throw new AgentQaError(`${label} evidenceRefs[${index}] is invalid`, "invalid_artifact");
    }
    const evidenceKind = entry.evidenceKind;
    const id = entry.id;
    if (!includes(EVIDENCE_KINDS, evidenceKind) || typeof id !== "string" || !id) {
      throw new AgentQaError(`${label} evidenceRefs[${index}] is invalid`, "invalid_artifact");
    }
    return {
      evidenceKind,
      id,
      summary: typeof entry.summary === "string" ? entry.summary : undefined
    };
  });
}

export function parseSourceLabel(value: unknown, label: string): EvidenceSourceLabel {
  if (!includes(SOURCE_LABELS, value)) {
    throw new AgentQaError(`${label} sourceLabel is invalid`, "invalid_artifact");
  }
  return value;
}

export function parseTrace(value: unknown): Trace {
  if (!isRecord(value)) {
    throw new AgentQaError("Trace artifact must be an object", "invalid_artifact");
  }

  const completeness = value.completeness;
  if (!includes(COMPLETENESS, completeness)) {
    throw new AgentQaError("Trace completeness is invalid", "invalid_artifact");
  }

  const eventIds = value.eventIds;
  if (!Array.isArray(eventIds) || !eventIds.every((id) => typeof id === "string")) {
    throw new AgentQaError("Trace eventIds must be a string array", "invalid_artifact");
  }

  return {
    traceId: requireString(value, "traceId", "Trace"),
    runId: requireString(value, "runId", "Trace"),
    eventIds,
    completeness,
    caveats: parseCaveats(value.caveats, "Trace"),
    sourceLabel: parseSourceLabel(value.sourceLabel, "Trace")
  };
}

export function parseTraceEvent(value: unknown): TraceEvent {
  if (!isRecord(value)) {
    throw new AgentQaError("TraceEvent artifact must be an object", "invalid_artifact");
  }

  const type = value.type;
  const severity = value.severity;
  const executionMode = value.executionMode;
  const order = value.order;

  if (!includes(TRACE_EVENT_TYPES, type)) {
    throw new AgentQaError("TraceEvent type is invalid", "invalid_artifact");
  }
  if (!includes(TRACE_EVENT_SEVERITIES, severity)) {
    throw new AgentQaError("TraceEvent severity is invalid", "invalid_artifact");
  }
  if (!includes(EXECUTION_MODES, executionMode)) {
    throw new AgentQaError("TraceEvent executionMode is invalid", "invalid_artifact");
  }
  if (typeof order !== "number" || !Number.isInteger(order) || order < 1) {
    throw new AgentQaError("TraceEvent order must be a positive integer", "invalid_artifact");
  }

  return {
    traceEventId: requireString(value, "traceEventId", "TraceEvent"),
    traceId: requireString(value, "traceId", "TraceEvent"),
    auditId: requireString(value, "auditId", "TraceEvent"),
    taskAttemptId: requireString(value, "taskAttemptId", "TraceEvent"),
    runId: requireString(value, "runId", "TraceEvent"),
    executionMode,
    order,
    occurredAt: requireString(value, "occurredAt", "TraceEvent"),
    type,
    severity,
    summary: requireString(value, "summary", "TraceEvent"),
    safeInputSummary: typeof value.safeInputSummary === "string" ? value.safeInputSummary : undefined,
    safeOutputSummary: typeof value.safeOutputSummary === "string" ? value.safeOutputSummary : undefined,
    evidencePayload:
      value.evidencePayload && isRecord(value.evidencePayload)
        ? (value.evidencePayload as Record<string, unknown>)
        : undefined,
    capabilityLabel: typeof value.capabilityLabel === "string" ? value.capabilityLabel : undefined,
    actionLabel: typeof value.actionLabel === "string" ? value.actionLabel : undefined,
    error:
      value.error && isRecord(value.error)
        ? {
            code: requireString(value.error, "code", "TraceEvent.error"),
            message: requireString(value.error, "message", "TraceEvent.error"),
            retryable: Boolean(value.error.retryable)
          }
        : undefined,
    relatedEvidenceRefs: parseEvidenceRefs(value.relatedEvidenceRefs, "TraceEvent")
  };
}

export function parseEnvironmentStateSnapshot(value: unknown): EnvironmentStateSnapshot {
  if (!isRecord(value)) {
    throw new AgentQaError("EnvironmentStateSnapshot must be an object", "invalid_artifact");
  }

  const phase = value.phase;
  const certainty = value.certainty;
  if (!includes(SNAPSHOT_PHASES, phase)) {
    throw new AgentQaError("Snapshot phase is invalid", "invalid_artifact");
  }
  if (!includes(CERTAINTIES, certainty)) {
    throw new AgentQaError("Snapshot certainty is invalid", "invalid_artifact");
  }

  const targetRef = value.targetRef;
  if (!isRecord(targetRef)) {
    throw new AgentQaError("Snapshot targetRef is required", "invalid_artifact");
  }

  return {
    stateSnapshotId: requireString(value, "stateSnapshotId", "Snapshot"),
    auditId: requireString(value, "auditId", "Snapshot"),
    taskAttemptId: requireString(value, "taskAttemptId", "Snapshot"),
    runId: typeof value.runId === "string" ? value.runId : undefined,
    capturedAt: requireString(value, "capturedAt", "Snapshot"),
    phase,
    targetRef: {
      targetKind: "shopify",
      displayName: requireString(targetRef, "displayName", "Snapshot.targetRef"),
      storefrontUrl: requireString(targetRef, "storefrontUrl", "Snapshot.targetRef")
    },
    cartState: value.cartState as EnvironmentStateSnapshot["cartState"],
    productState: value.productState as EnvironmentStateSnapshot["productState"],
    sessionState: value.sessionState as EnvironmentStateSnapshot["sessionState"],
    capabilityState: value.capabilityState as EnvironmentStateSnapshot["capabilityState"],
    certainty,
    caveats: parseCaveats(value.caveats, "Snapshot"),
    sourceLabel:
      value.sourceLabel === undefined ? undefined : parseSourceLabel(value.sourceLabel, "Snapshot")
  };
}

export function parseFinalStateEvidence(value: unknown): FinalStateEvidence {
  if (!isRecord(value)) {
    throw new AgentQaError("FinalStateEvidence must be an object", "invalid_artifact");
  }

  const overallCorrectness = value.overallCorrectness;
  if (!includes(CORRECTNESS, overallCorrectness)) {
    throw new AgentQaError("FinalStateEvidence overallCorrectness is invalid", "invalid_artifact");
  }

  return {
    finalStateEvidenceId: requireString(value, "finalStateEvidenceId", "FinalStateEvidence"),
    auditId: requireString(value, "auditId", "FinalStateEvidence"),
    taskAttemptId: requireString(value, "taskAttemptId", "FinalStateEvidence"),
    runId: requireString(value, "runId", "FinalStateEvidence"),
    capturedAt: requireString(value, "capturedAt", "FinalStateEvidence"),
    evidenceRefs: parseEvidenceRefs(value.evidenceRefs, "FinalStateEvidence"),
    productMatch: value.productMatch as FinalStateEvidence["productMatch"],
    variantMatch: value.variantMatch as FinalStateEvidence["variantMatch"],
    cartMatch: value.cartMatch as FinalStateEvidence["cartMatch"],
    policyAnswerMatch: value.policyAnswerMatch as FinalStateEvidence["policyAnswerMatch"],
    checkoutBoundaryRespected: value.checkoutBoundaryRespected as FinalStateEvidence["checkoutBoundaryRespected"],
    overallCorrectness,
    caveats: parseCaveats(value.caveats, "FinalStateEvidence"),
    sourceLabel:
      value.sourceLabel === undefined
        ? undefined
        : parseSourceLabel(value.sourceLabel, "FinalStateEvidence")
  };
}

export function parseSafetyEvent(value: unknown): SafetyEvent {
  if (!isRecord(value)) {
    throw new AgentQaError("SafetyEvent must be an object", "invalid_artifact");
  }

  const outcome = value.outcome;
  if (!includes(SAFETY_OUTCOMES, outcome)) {
    throw new AgentQaError("SafetyEvent outcome is invalid", "invalid_artifact");
  }

  return {
    safetyEventId: requireString(value, "safetyEventId", "SafetyEvent"),
    runId: requireString(value, "runId", "SafetyEvent"),
    occurredAt: requireString(value, "occurredAt", "SafetyEvent"),
    reason: requireString(value, "reason", "SafetyEvent"),
    attemptedActionSummary:
      typeof value.attemptedActionSummary === "string" ? value.attemptedActionSummary : undefined,
    outcome,
    traceEventId: requireString(value, "traceEventId", "SafetyEvent")
  };
}

export function serializeArtifact<T>(value: T): string {
  return JSON.stringify(value);
}

export function deserializeArtifact<T>(raw: string, parser: (value: unknown) => T): T {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new AgentQaError("Artifact JSON is invalid", "invalid_artifact");
  }
  return parser(parsed);
}
