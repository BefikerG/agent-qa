import type { ExecutionMode, TraceEvent, TraceEventSeverity, TraceEventType } from "@/domain/foundation";
import { sanitizeEvidencePayload } from "@/lib/redaction";

export interface TraceEventInput {
  auditId: string;
  taskAttemptId: string;
  runId: string;
  executionMode: ExecutionMode;
  type: TraceEventType;
  severity?: TraceEventSeverity;
  summary: string;
  safeInputSummary?: string;
  safeOutputSummary?: string;
  evidencePayload?: Record<string, unknown>;
}

export class InMemoryTrace {
  private events: TraceEvent[] = [];

  constructor(
    public readonly traceId: string,
    public readonly runId: string
  ) {}

  emit(input: TraceEventInput): TraceEvent {
    const event: TraceEvent = {
      traceEventId: `${this.traceId}-event-${this.events.length + 1}`,
      traceId: this.traceId,
      auditId: input.auditId,
      taskAttemptId: input.taskAttemptId,
      runId: input.runId,
      executionMode: input.executionMode,
      order: this.events.length + 1,
      occurredAt: new Date().toISOString(),
      type: input.type,
      severity: input.severity ?? "info",
      summary: input.summary,
      safeInputSummary: input.safeInputSummary,
      safeOutputSummary: input.safeOutputSummary,
      evidencePayload: input.evidencePayload ? sanitizeEvidencePayload(input.evidencePayload) : undefined,
      relatedEvidenceRefs: []
    };

    this.events.push(event);
    return event;
  }

  listEvents(): TraceEvent[] {
    return [...this.events];
  }

  toArtifact() {
    return {
      traceId: this.traceId,
      runId: this.runId,
      completeness: "complete" as const,
      events: this.listEvents()
    };
  }
}

