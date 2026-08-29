import type {
  Caveat,
  EnvironmentStateSnapshot,
  EvidenceRef,
  EvidenceSourceLabel,
  FinalStateEvidence,
  SafetyEvent,
  Trace,
  TraceEvent,
  TraceEventInput
} from "./models";

export interface CreateTraceInput {
  runId: string;
  sourceLabel: EvidenceSourceLabel;
  caveats?: Caveat[];
  completeness?: Trace["completeness"];
}

export interface TraceRepository {
  createTrace(input: CreateTraceInput): Promise<Trace>;
  appendEvent(input: TraceEventInput): Promise<TraceEvent>;
  listEvents(traceId: string): Promise<TraceEvent[]>;
  getTrace(traceId: string): Promise<Trace | null>;
  markTraceCompleteness(
    traceId: string,
    completeness: Trace["completeness"],
    caveats: Caveat[]
  ): Promise<void>;
}

export interface EvidenceRepository {
  saveStateSnapshot(snapshot: EnvironmentStateSnapshot): Promise<void>;
  saveFinalStateEvidence(evidence: FinalStateEvidence): Promise<void>;
  saveSafetyEvent(event: SafetyEvent): Promise<void>;
  getEvidence(ref: EvidenceRef): Promise<unknown | null>;
  getStateSnapshot(stateSnapshotId: string): Promise<EnvironmentStateSnapshot | null>;
  getFinalStateEvidence(finalStateEvidenceId: string): Promise<FinalStateEvidence | null>;
  getSafetyEvent(safetyEventId: string): Promise<SafetyEvent | null>;
}
