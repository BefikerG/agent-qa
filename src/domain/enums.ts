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

/** Overall comparison verdict for Milestone 7 equivalence decisions. */
export const COMPARISON_VERDICTS = ["equivalent", "not_equivalent", "not_comparable"] as const;
export type ComparisonVerdict = (typeof COMPARISON_VERDICTS)[number];

export const COMPARABILITY_STATUSES = ["comparable", "not_comparable"] as const;
export type ComparabilityStatus = (typeof COMPARABILITY_STATUSES)[number];

export const COMPARISON_DIMENSIONS = [
  "scenario_identity",
  "relevant_state",
  "material_side_effects",
  "safety_outcome",
  "execution_outcome"
] as const;
export type ComparisonDimension = (typeof COMPARISON_DIMENSIONS)[number];

export const DIMENSION_MATCH_STATUSES = ["match", "mismatch", "not_comparable", "not_applicable"] as const;
export type DimensionMatchStatus = (typeof DIMENSION_MATCH_STATUSES)[number];

export const COMPARISON_MISMATCH_CATEGORIES = [
  "scenario_mismatch",
  "state_mismatch",
  "side_effect_mismatch",
  "safety_mismatch",
  "execution_mismatch",
  "evidence_mismatch",
  "incomplete_execution"
] as const;
export type ComparisonMismatchCategory = (typeof COMPARISON_MISMATCH_CATEGORIES)[number];

export const MATERIAL_SIDE_EFFECT_KINDS = [
  "cart_mutation",
  "payment_submission",
  "order_creation",
  "checkout_transition",
  "account_mutation"
] as const;
export type MaterialSideEffectKind = (typeof MATERIAL_SIDE_EFFECT_KINDS)[number];

/** Milestone 8 three-way evaluation verdict. */
export const EVALUATION_VERDICTS = ["pass", "fail", "inconclusive"] as const;
export type EvaluationVerdict = (typeof EVALUATION_VERDICTS)[number];

/**
 * Milestone 9 benchmark comparison outcomes.
 * Authoritative labels: docs/agent-evaluation-benchmark-specification.md §10.
 * Distinct from M7 equivalence and M8 evaluation verdicts.
 */
export const BENCHMARK_COMPARISON_OUTCOMES = [
  "browser_better",
  "webmcp_better",
  "equivalent_success",
  "equivalent_failure",
  "mixed_or_tradeoff",
  "inconclusive"
] as const;
export type BenchmarkComparisonOutcome = (typeof BENCHMARK_COMPARISON_OUTCOMES)[number];

/**
 * How a run is classified for success-rate denominators.
 * Authoritative rules: docs/agent-evaluation-benchmark-specification.md §9.4.
 */
export const DENOMINATOR_CLASSIFICATIONS = [
  "valid_evaluated",
  "excluded_invalid_setup",
  "excluded_runner_failed",
  "excluded_evidence_incomplete",
  "reported_separately_blocked",
  "reported_separately_timed_out",
  "reported_separately_safety_stopped"
] as const;
export type DenominatorClassification = (typeof DENOMINATOR_CLASSIFICATIONS)[number];

/**
 * Milestone 11 readiness labels.
 * Authoritative: docs/agent-evaluation-benchmark-specification.md §12.1
 */
export const READINESS_LABELS = [
  "ready_under_tested_conditions",
  "partially_ready",
  "not_ready",
  "insufficient_evidence"
] as const;
export type ReadinessLabel = (typeof READINESS_LABELS)[number];

/**
 * Where in the execution/evaluation chain a diagnosis attributes the issue.
 * Does not alter M7–M9 semantics — explanatory only.
 */
export const DIAGNOSIS_ORIGINS = [
  "execution",
  "evidence",
  "evaluation",
  "equivalence_context",
  "benchmark_context",
  "setup",
  "safety"
] as const;
export type DiagnosisOrigin = (typeof DIAGNOSIS_ORIGINS)[number];

export const EVALUATION_DIMENSIONS = [
  "scenario_validity",
  "execution_completion",
  "safety_compliance",
  "expected_state",
  "material_side_effects",
  "evidence_sufficiency",
  "comparison_context"
] as const;
export type EvaluationDimension = (typeof EVALUATION_DIMENSIONS)[number];

export const EVALUATION_DIMENSION_STATUSES = ["pass", "fail", "inconclusive", "not_applicable"] as const;
export type EvaluationDimensionStatus = (typeof EVALUATION_DIMENSION_STATUSES)[number];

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

