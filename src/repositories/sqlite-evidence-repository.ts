import { AgentQaError } from "@/lib/errors";
import {
  deserializeArtifact,
  parseEnvironmentStateSnapshot,
  parseFinalStateEvidence,
  parseSafetyEvent,
  serializeArtifact
} from "@/evidence/serialization";
import { sanitizeOptionalText } from "@/lib/redaction";
import type { EvidenceRepository } from "@/domain/repositories";
import type {
  EnvironmentStateSnapshot,
  EvidenceRef,
  FinalStateEvidence,
  SafetyEvent
} from "@/domain/models";
import type { AgentQaSqliteDatabase } from "./sqlite-db";


function sanitizeSnapshot(snapshot: EnvironmentStateSnapshot): EnvironmentStateSnapshot {
  return {
    ...snapshot,
    cartState: snapshot.cartState
      ? {
          items: snapshot.cartState.items.map((item) => ({
            productId: item.productId,
            variantId: item.variantId,
            quantity: item.quantity
          }))
        }
      : undefined,
    productState: snapshot.productState
      ? {
          products: snapshot.productState.products.map((product) => ({
            ...product,
            title: sanitizeOptionalText(product.title) ?? product.title,
            handle: product.handle
          }))
        }
      : undefined,
    sessionState: snapshot.sessionState
      ? {
          sessionPresent: snapshot.sessionState.sessionPresent,
          certainty: snapshot.sessionState.certainty,
          notes: sanitizeOptionalText(snapshot.sessionState.notes)
        }
      : undefined,
    capabilityState: snapshot.capabilityState,
    caveats: snapshot.caveats.map((caveat) => ({
      ...caveat,
      message: sanitizeOptionalText(caveat.message) ?? caveat.message
    }))
  };
}

function sanitizeFinalState(evidence: FinalStateEvidence): FinalStateEvidence {
  return {
    ...evidence,
    caveats: evidence.caveats.map((caveat) => ({
      ...caveat,
      message: sanitizeOptionalText(caveat.message) ?? caveat.message
    }))
  };
}

function sanitizeSafety(event: SafetyEvent): SafetyEvent {
  return {
    ...event,
    reason: sanitizeOptionalText(event.reason) ?? event.reason,
    attemptedActionSummary: sanitizeOptionalText(event.attemptedActionSummary)
  };
}

export class SqliteEvidenceRepository implements EvidenceRepository {
  constructor(private readonly database: AgentQaSqliteDatabase) {}

  async saveStateSnapshot(snapshot: EnvironmentStateSnapshot): Promise<void> {
    if (!snapshot.stateSnapshotId) {
      throw new AgentQaError("stateSnapshotId is required", "invalid_artifact");
    }
    if (!snapshot.auditId || !snapshot.taskAttemptId) {
      throw new AgentQaError("Snapshot requires auditId and taskAttemptId", "invalid_artifact");
    }

    const sanitized = sanitizeSnapshot(snapshot);
    parseEnvironmentStateSnapshot(sanitized);

    this.database.db
      .prepare(
        `INSERT INTO state_snapshots (state_snapshot_id, run_id, payload_json)
         VALUES (?, ?, ?)
         ON CONFLICT(state_snapshot_id) DO UPDATE SET
           run_id = excluded.run_id,
           payload_json = excluded.payload_json`
      )
      .run(sanitized.stateSnapshotId, sanitized.runId ?? null, serializeArtifact(sanitized));
  }

  async saveFinalStateEvidence(evidence: FinalStateEvidence): Promise<void> {
    if (!evidence.finalStateEvidenceId) {
      throw new AgentQaError("finalStateEvidenceId is required", "invalid_artifact");
    }
    if (!evidence.runId || !evidence.auditId || !evidence.taskAttemptId) {
      throw new AgentQaError(
        "FinalStateEvidence requires runId, auditId, and taskAttemptId",
        "invalid_artifact"
      );
    }

    const sanitized = sanitizeFinalState(evidence);
    parseFinalStateEvidence(sanitized);

    this.database.db
      .prepare(
        `INSERT INTO final_state_evidence (final_state_evidence_id, run_id, payload_json)
         VALUES (?, ?, ?)
         ON CONFLICT(final_state_evidence_id) DO UPDATE SET
           run_id = excluded.run_id,
           payload_json = excluded.payload_json`
      )
      .run(sanitized.finalStateEvidenceId, sanitized.runId, serializeArtifact(sanitized));
  }

  async saveSafetyEvent(event: SafetyEvent): Promise<void> {
    if (!event.safetyEventId || !event.runId || !event.traceEventId) {
      throw new AgentQaError(
        "SafetyEvent requires safetyEventId, runId, and traceEventId",
        "invalid_artifact"
      );
    }

    const sanitized = sanitizeSafety(event);
    parseSafetyEvent(sanitized);

    this.database.db
      .prepare(
        `INSERT INTO safety_events (safety_event_id, run_id, payload_json)
         VALUES (?, ?, ?)
         ON CONFLICT(safety_event_id) DO UPDATE SET
           run_id = excluded.run_id,
           payload_json = excluded.payload_json`
      )
      .run(sanitized.safetyEventId, sanitized.runId, serializeArtifact(sanitized));
  }

  async getEvidence(ref: EvidenceRef): Promise<unknown | null> {
    switch (ref.evidenceKind) {
      case "state_snapshot":
        return this.getStateSnapshot(ref.id);
      case "final_state_evidence":
        return this.getFinalStateEvidence(ref.id);
      case "safety_event":
        return this.getSafetyEvent(ref.id);
      case "trace_event": {
        const row = this.database.db
          .prepare(`SELECT payload_json FROM trace_events WHERE trace_event_id = ?`)
          .get(ref.id) as { payload_json: string } | undefined;
        return row ? deserializeArtifact(row.payload_json, (value) => value) : null;
      }
      default:
        return null;
    }
  }

  async getStateSnapshot(stateSnapshotId: string): Promise<EnvironmentStateSnapshot | null> {
    const row = this.database.db
      .prepare(`SELECT payload_json FROM state_snapshots WHERE state_snapshot_id = ?`)
      .get(stateSnapshotId) as { payload_json: string } | undefined;

    return row ? deserializeArtifact(row.payload_json, parseEnvironmentStateSnapshot) : null;
  }

  async getFinalStateEvidence(finalStateEvidenceId: string): Promise<FinalStateEvidence | null> {
    const row = this.database.db
      .prepare(`SELECT payload_json FROM final_state_evidence WHERE final_state_evidence_id = ?`)
      .get(finalStateEvidenceId) as { payload_json: string } | undefined;

    return row ? deserializeArtifact(row.payload_json, parseFinalStateEvidence) : null;
  }

  async getSafetyEvent(safetyEventId: string): Promise<SafetyEvent | null> {
    const row = this.database.db
      .prepare(`SELECT payload_json FROM safety_events WHERE safety_event_id = ?`)
      .get(safetyEventId) as { payload_json: string } | undefined;

    return row ? deserializeArtifact(row.payload_json, parseSafetyEvent) : null;
  }
}
