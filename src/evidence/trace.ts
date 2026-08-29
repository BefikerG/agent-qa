import type { Trace, TraceEvent, TraceEventInput } from "@/domain/models";
import { sanitizeEvidencePayload, sanitizeOptionalText } from "@/lib/redaction";

/**
 * Lightweight in-process trace helper for fixture/unit paths.
 * Durable persistence uses SqliteTraceRepository.
 */
export class InMemoryTrace {
  private events: TraceEvent[] = [];
  private completeness: Trace["completeness"] = "missing";
  private caveats: Trace["caveats"] = [];

  constructor(
    public readonly traceId: string,
    public readonly runId: string,
    public readonly sourceLabel: Trace["sourceLabel"] = "fixture"
  ) {}

  emit(input: Omit<TraceEventInput, "traceId" | "runId"> & { runId?: string }): TraceEvent {
    const runId = input.runId ?? this.runId;
    if (runId !== this.runId) {
      throw new Error(`Trace event runId ${runId} does not match trace runId ${this.runId}`);
    }

    const event: TraceEvent = {
      traceEventId: `${this.traceId}-event-${this.events.length + 1}`,
      traceId: this.traceId,
      auditId: input.auditId,
      taskAttemptId: input.taskAttemptId,
      runId,
      executionMode: input.executionMode,
      order: this.events.length + 1,
      occurredAt: input.occurredAt ?? new Date().toISOString(),
      type: input.type,
      severity: input.severity ?? "info",
      summary: input.summary,
      safeInputSummary: sanitizeOptionalText(input.safeInputSummary),
      safeOutputSummary: sanitizeOptionalText(input.safeOutputSummary),
      evidencePayload: input.evidencePayload
        ? sanitizeEvidencePayload(input.evidencePayload)
        : undefined,
      capabilityLabel: input.capabilityLabel,
      actionLabel: input.actionLabel,
      error: input.error,
      relatedEvidenceRefs: input.relatedEvidenceRefs ?? []
    };

    this.events.push(event);
    if (this.completeness === "missing") {
      this.completeness = "partial";
    }
    return event;
  }

  markCompleteness(completeness: Trace["completeness"], caveats: Trace["caveats"] = []): void {
    this.completeness = completeness;
    this.caveats = caveats;
  }

  listEvents(): TraceEvent[] {
    return [...this.events];
  }

  toArtifact(): Trace & { events: TraceEvent[] } {
    return {
      traceId: this.traceId,
      runId: this.runId,
      eventIds: this.events.map((event) => event.traceEventId),
      completeness: this.completeness === "missing" && this.events.length > 0 ? "partial" : this.completeness,
      caveats: this.caveats,
      sourceLabel: this.sourceLabel,
      events: this.listEvents()
    };
  }
}
