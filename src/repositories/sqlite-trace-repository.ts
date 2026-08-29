import { randomUUID } from "node:crypto";
import type { CreateTraceInput, TraceRepository } from "@/domain/repositories";
import type { Caveat, Trace, TraceEvent, TraceEventInput } from "@/domain/models";
import {
  deserializeArtifact,
  parseTrace,
  parseTraceEvent,
  serializeArtifact
} from "@/evidence/serialization";
import { AgentQaError } from "@/lib/errors";
import { sanitizeEvidencePayload, sanitizeOptionalText } from "@/lib/redaction";
import type { AgentQaSqliteDatabase } from "./sqlite-db";

export class SqliteTraceRepository implements TraceRepository {
  constructor(private readonly database: AgentQaSqliteDatabase) {}

  async createTrace(input: CreateTraceInput): Promise<Trace> {
    if (!input.runId) {
      throw new AgentQaError("createTrace requires runId", "invalid_artifact");
    }

    const trace: Trace = {
      traceId: `trace_${randomUUID()}`,
      runId: input.runId,
      eventIds: [],
      completeness: input.completeness ?? "missing",
      caveats: input.caveats ?? [],
      sourceLabel: input.sourceLabel
    };

    this.database.db
      .prepare(
        `INSERT INTO traces (trace_id, run_id, completeness, caveats_json, source_label, event_ids_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        trace.traceId,
        trace.runId,
        trace.completeness,
        serializeArtifact(trace.caveats),
        trace.sourceLabel,
        serializeArtifact(trace.eventIds),
        new Date().toISOString()
      );

    return trace;
  }

  async appendEvent(input: TraceEventInput): Promise<TraceEvent> {
    const trace = await this.getTrace(input.traceId);
    if (!trace) {
      throw new AgentQaError(`Trace not found: ${input.traceId}`, "trace_not_found");
    }

    if (input.runId !== trace.runId) {
      throw new AgentQaError(
        `Trace event runId ${input.runId} does not match trace runId ${trace.runId}`,
        "invalid_artifact"
      );
    }

    if (!input.summary) {
      throw new AgentQaError("Trace event summary is required", "invalid_artifact");
    }

    const nextOrder = trace.eventIds.length + 1;
    const event: TraceEvent = {
      traceEventId: `${trace.traceId}-event-${nextOrder}`,
      traceId: trace.traceId,
      auditId: input.auditId,
      taskAttemptId: input.taskAttemptId,
      runId: input.runId,
      executionMode: input.executionMode,
      order: nextOrder,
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
      error: input.error
        ? {
            code: input.error.code,
            message: sanitizeOptionalText(input.error.message) ?? input.error.message,
            retryable: input.error.retryable
          }
        : undefined,
      relatedEvidenceRefs: input.relatedEvidenceRefs ?? []
    };

    this.database.db.exec("BEGIN");
    try {
      this.database.db
        .prepare(
          `INSERT INTO trace_events (trace_event_id, trace_id, run_id, event_order, payload_json)
           VALUES (?, ?, ?, ?, ?)`
        )
        .run(event.traceEventId, event.traceId, event.runId, event.order, serializeArtifact(event));

      const eventIds = [...trace.eventIds, event.traceEventId];
      const completeness = trace.completeness === "missing" ? "partial" : trace.completeness;

      this.database.db
        .prepare(
          `UPDATE traces
           SET event_ids_json = ?, completeness = ?
           WHERE trace_id = ?`
        )
        .run(serializeArtifact(eventIds), completeness, trace.traceId);

      this.database.db.exec("COMMIT");
    } catch (error) {
      this.database.db.exec("ROLLBACK");
      throw error;
    }

    return event;
  }

  async listEvents(traceId: string): Promise<TraceEvent[]> {
    const rows = this.database.db
      .prepare(
        `SELECT payload_json
         FROM trace_events
         WHERE trace_id = ?
         ORDER BY event_order ASC`
      )
      .all(traceId) as Array<{ payload_json: string }>;

    return rows.map((row) => deserializeArtifact(row.payload_json, parseTraceEvent));
  }

  async getTrace(traceId: string): Promise<Trace | null> {
    const row = this.database.db
      .prepare(
        `SELECT trace_id, run_id, completeness, caveats_json, source_label, event_ids_json
         FROM traces
         WHERE trace_id = ?`
      )
      .get(traceId) as
      | {
          trace_id: string;
          run_id: string;
          completeness: string;
          caveats_json: string;
          source_label: string;
          event_ids_json: string;
        }
      | undefined;

    if (!row) {
      return null;
    }

    return parseTrace({
      traceId: row.trace_id,
      runId: row.run_id,
      completeness: row.completeness,
      caveats: JSON.parse(row.caveats_json),
      sourceLabel: row.source_label,
      eventIds: JSON.parse(row.event_ids_json)
    });
  }

  async markTraceCompleteness(
    traceId: string,
    completeness: Trace["completeness"],
    caveats: Caveat[]
  ): Promise<void> {
    const trace = await this.getTrace(traceId);
    if (!trace) {
      throw new AgentQaError(`Trace not found: ${traceId}`, "trace_not_found");
    }

    this.database.db
      .prepare(
        `UPDATE traces
         SET completeness = ?, caveats_json = ?
         WHERE trace_id = ?`
      )
      .run(completeness, serializeArtifact(caveats), traceId);
  }
}
