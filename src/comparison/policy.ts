import type { ComparisonDimension, ComparisonMismatchCategory } from "@/domain/enums";

/**
 * Explicit Milestone 7 comparison policy.
 * Dimensions are evaluated in this order; overall verdict aggregates them.
 */
export const COMPARISON_POLICY = {
  version: "m7.0.1",
  dimensions: [
    "scenario_identity",
    "execution_outcome",
    "safety_outcome",
    "material_side_effects",
    "relevant_state"
  ] as const satisfies readonly ComparisonDimension[],
  /**
   * Fields ignored when comparing EnvironmentStateSnapshot semantics.
   * Differences here must not alone produce non-equivalence.
   */
  irrelevantSnapshotFields: [
    "stateSnapshotId",
    "auditId",
    "taskAttemptId",
    "runId",
    "capturedAt",
    "targetRef",
    "sourceLabel",
    "caveats",
    "sessionState",
    "capabilityState"
  ] as const,
  /**
   * When a completed run lacks known post-state cart evidence, comparison is not comparable.
   * Absence of evidence is not treated as "unchanged".
   */
  requireKnownPostCartForCompleted: true,
  /**
   * Safety-stopped / blocked runs may omit post-state when no mutation was attempted.
   */
  allowMissingPostStateForSafetyStopped: true,
  /** Primary mismatch precedence when multiple dimensions fail. */
  mismatchPrecedence: [
    "scenario_mismatch",
    "incomplete_execution",
    "evidence_mismatch",
    "safety_mismatch",
    "side_effect_mismatch",
    "state_mismatch",
    "execution_mismatch"
  ] as const satisfies readonly ComparisonMismatchCategory[]
} as const;

export type ComparisonPolicy = typeof COMPARISON_POLICY;
