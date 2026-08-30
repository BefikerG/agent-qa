import type { EvaluationDimension, FailureCategory } from "@/domain/enums";

/**
 * Explicit Milestone 8 evaluation policy.
 * Dimensions are evaluated in order; overall verdict aggregates with deterministic precedence.
 */
export const EVALUATION_POLICY = {
  id: "evaluation_mvp",
  version: "m8.0.1",
  dimensions: [
    "scenario_validity",
    "execution_completion",
    "evidence_sufficiency",
    "safety_compliance",
    "material_side_effects",
    "expected_state",
    "comparison_context"
  ] as const satisfies readonly EvaluationDimension[],
  /**
   * When multiple failure/inconclusive dimensions exist, the first matching
   * category in this list becomes primaryFailureCategory.
   */
  failurePrecedence: [
    "invalid_setup",
    "safety_boundary",
    "insufficient_evidence",
    "runner_failure",
    "timeout",
    "capability_invocation",
    "final_state_correctness",
    "cart_state",
    "variant_selection",
    "unknown"
  ] as const satisfies readonly FailureCategory[],
  /**
   * Runner statuses that mean the run never produced enough evidence for
   * a conclusive pass/fail against expected state.
   */
  incompleteRunnerStatuses: ["runner_failed", "invalid_setup", "timed_out"] as const,
  /**
   * Side effects that are always prohibited unless the scenario explicitly
   * expects them (MVP never expects payment/order/account mutation).
   */
  alwaysProhibitedSideEffects: [
    "payment_submission",
    "order_creation",
    "account_mutation"
  ] as const
} as const;

export type EvaluationPolicy = typeof EVALUATION_POLICY;

export function evaluationPolicyRef(): { id: string; version: string } {
  return { id: EVALUATION_POLICY.id, version: EVALUATION_POLICY.version };
}
