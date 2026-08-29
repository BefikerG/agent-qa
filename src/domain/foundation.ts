export type ExecutionMode = "browser" | "webmcp";

export type TraceEventType =
  | "audit.created"
  | "task.prepared"
  | "preconditions.checked"
  | "runner.started"
  | "browser.action"
  | "capability.resolved"
  | "capability.invoked"
  | "result.observed"
  | "state.checked"
  | "failure.detected"
  | "safety.triggered"
  | "timeout.triggered"
  | "evaluation.started"
  | "evaluation.completed"
  | "run.completed";

export type TraceEventSeverity = "debug" | "info" | "warning" | "error" | "critical";

export interface EvidenceRef {
  evidenceKind:
    | "trace_event"
    | "state_snapshot"
    | "final_state_evidence"
    | "runner_status"
    | "safety_event"
    | "setup_result"
    | "capability_result";
  id: string;
  summary?: string;
}

export interface TraceEvent {
  traceEventId: string;
  traceId: string;
  auditId: string;
  taskAttemptId: string;
  runId: string;
  executionMode: ExecutionMode;
  order: number;
  occurredAt: string;
  type: TraceEventType;
  severity: TraceEventSeverity;
  summary: string;
  safeInputSummary?: string;
  safeOutputSummary?: string;
  evidencePayload?: Record<string, unknown>;
  relatedEvidenceRefs: EvidenceRef[];
}

export interface Trace {
  traceId: string;
  runId: string;
  eventIds: string[];
  completeness: "complete" | "partial" | "missing";
}

export interface DemoProductFixture {
  productId: string;
  handle: string;
  title: string;
  variant: {
    variantId: string;
    color: string;
    size: string;
  };
  expectedQuantity: number;
}

