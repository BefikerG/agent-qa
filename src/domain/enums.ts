export const EXECUTION_MODES = ["browser", "webmcp"] as const;
export type ExecutionMode = (typeof EXECUTION_MODES)[number];

export const AUDIT_STATUSES = [
  "draft",
  "ready",
  "running",
  "completed",
  "completed_with_issues",
  "failed",
  "invalid_setup"
] as const;
export type AuditStatus = (typeof AUDIT_STATUSES)[number];

export const TASK_ATTEMPT_STATUSES = [
  "pending",
  "preparing",
  "running",
  "evaluating",
  "completed",
  "completed_with_issues",
  "invalid_setup"
] as const;
export type TaskAttemptStatus = (typeof TASK_ATTEMPT_STATUSES)[number];

export const RUN_STATUSES = [
  "queued",
  "preparing",
  "running",
  "evaluating",
  "passed",
  "failed",
  "blocked",
  "timed_out",
  "safety_stopped",
  "invalid_setup",
  "runner_failed"
] as const;
export type RunStatus = (typeof RUN_STATUSES)[number];

export const OUTCOMES = [
  "passed",
  "failed",
  "blocked",
  "timed_out",
  "safety_stopped",
  "invalid_setup",
  "runner_failed"
] as const;
export type Outcome = (typeof OUTCOMES)[number];

export const EQUIVALENCE_STATUSES = ["equivalent", "equivalent_with_caveats", "not_equivalent", "incomplete"] as const;
export type EquivalenceStatus = (typeof EQUIVALENCE_STATUSES)[number];

export const TRACE_EVENT_SEVERITIES = ["debug", "info", "warning", "error", "critical"] as const;
export type TraceEventSeverity = (typeof TRACE_EVENT_SEVERITIES)[number];

export const TRACE_EVENT_TYPES = [
  "audit.created",
  "task.prepared",
  "preconditions.checked",
  "runner.started",
  "browser.action",
  "capability.resolved",
  "capability.invoked",
  "result.observed",
  "state.checked",
  "failure.detected",
  "safety.triggered",
  "timeout.triggered",
  "evaluation.started",
  "evaluation.completed",
  "run.completed"
] as const;
export type TraceEventType = (typeof TRACE_EVENT_TYPES)[number];

export const FAILURE_CATEGORIES = [
  "product_discovery",
  "constraint_interpretation",
  "product_details",
  "variant_selection",
  "cart_state",
  "navigation",
  "capability_invocation",
  "capability_result_interpretation",
  "final_state_correctness",
  "timeout",
  "safety_boundary",
  "invalid_setup",
  "runner_failure",
  "unknown",
  "insufficient_evidence"
] as const;
export type FailureCategory = (typeof FAILURE_CATEGORIES)[number];

export const EVIDENCE_KINDS = [
  "trace_event",
  "state_snapshot",
  "final_state_evidence",
  "runner_status",
  "safety_event",
  "setup_result",
  "capability_result"
] as const;
export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];

export const COMMERCE_TASK_TYPES = [
  "product_search",
  "constraint_search",
  "product_details",
  "variant_selection",
  "comparison",
  "add_to_cart",
  "modify_cart",
  "remove_from_cart",
  "store_policy_lookup",
  "checkout_preparation"
] as const;
export type CommerceTaskType = (typeof COMMERCE_TASK_TYPES)[number];

export const CAPABILITY_CATEGORIES = [
  "catalog_search",
  "product_lookup",
  "variant_inspection",
  "cart_read",
  "cart_create",
  "cart_update",
  "cart_remove_or_clear",
  "checkout_navigation",
  "policy_lookup",
  "store_information"
] as const;
export type CapabilityCategory = (typeof CAPABILITY_CATEGORIES)[number];

