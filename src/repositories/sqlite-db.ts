import { DatabaseSync } from "node:sqlite";

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS traces (
  trace_id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL,
  completeness TEXT NOT NULL,
  caveats_json TEXT NOT NULL,
  source_label TEXT NOT NULL,
  event_ids_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS trace_events (
  trace_event_id TEXT PRIMARY KEY,
  trace_id TEXT NOT NULL,
  run_id TEXT NOT NULL,
  event_order INTEGER NOT NULL,
  payload_json TEXT NOT NULL,
  UNIQUE(trace_id, event_order),
  FOREIGN KEY (trace_id) REFERENCES traces(trace_id)
);

CREATE TABLE IF NOT EXISTS state_snapshots (
  state_snapshot_id TEXT PRIMARY KEY,
  run_id TEXT,
  payload_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS final_state_evidence (
  final_state_evidence_id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL,
  payload_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS safety_events (
  safety_event_id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL,
  payload_json TEXT NOT NULL
);
`;

export class AgentQaSqliteDatabase {
  readonly db: DatabaseSync;

  constructor(filename = ":memory:") {
    this.db = new DatabaseSync(filename);
    this.db.exec("PRAGMA foreign_keys = ON;");
    this.db.exec(SCHEMA_SQL);
  }

  close(): void {
    this.db.close();
  }
}
