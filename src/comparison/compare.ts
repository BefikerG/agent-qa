import type {
  ComparisonDimensionResult,
  ComparisonExecutionArtifact,
  ComparisonExecutionRef,
  ComparisonMismatch,
  ComparisonResult,
  EvidenceRef
} from "@/domain/models";
import type {
  ComparabilityStatus,
  ComparisonMismatchCategory,
  ComparisonVerdict,
  EquivalenceStatus
} from "@/domain/enums";
import { COMPARISON_POLICY } from "./policy";
import {
  cartItemsEqual,
  normalizeExecutionOutcome,
  sideEffectsEqual,
  summarizeCart,
  summarizeSideEffects,
  type NormalizedOutcome
} from "./normalize";

export interface ComparisonInput {
  left: ComparisonExecutionArtifact;
  right: ComparisonExecutionArtifact;
  taskAttemptId?: string;
  /** Deterministic id for fixtures/tests. */
  comparisonResultId?: string;
  /** Deterministic timestamp for fixtures/tests. */
  comparedAt?: string;
}

function toExecutionRef(outcome: NormalizedOutcome): ComparisonExecutionRef {
  return {
    runId: outcome.runId,
    mode: outcome.mode,
    runnerStatus: outcome.runnerStatus,
    traceId: outcome.traceId,
    scenarioId: outcome.scenarioId,
    taskDefinitionVersion: outcome.taskDefinitionVersion
  };
}

function mapEquivalenceStatus(verdict: ComparisonVerdict): EquivalenceStatus {
  switch (verdict) {
    case "equivalent":
      return "equivalent";
    case "not_equivalent":
      return "not_equivalent";
    case "not_comparable":
      return "incomplete";
  }
}

function pickPrimaryMismatch(
  mismatches: ComparisonMismatch[]
): ComparisonMismatch | undefined {
  for (const category of COMPARISON_POLICY.mismatchPrecedence) {
    const found = mismatches.find((mismatch) => mismatch.category === category);
    if (found) return found;
  }
  return mismatches[0];
}

function dimension(
  partial: Omit<ComparisonDimensionResult, "evidenceRefs"> & { evidenceRefs?: EvidenceRef[] }
): ComparisonDimensionResult {
  return {
    ...partial,
    evidenceRefs: partial.evidenceRefs ?? []
  };
}

function compareScenario(
  left: NormalizedOutcome,
  right: NormalizedOutcome
): ComparisonDimensionResult {
  const sameId = left.scenarioId === right.scenarioId;
  const versionsPresent =
    left.taskDefinitionVersion !== undefined && right.taskDefinitionVersion !== undefined;
  const sameVersion = !versionsPresent || left.taskDefinitionVersion === right.taskDefinitionVersion;

  if (!sameId || !sameVersion) {
    return dimension({
      dimension: "scenario_identity",
      status: "mismatch",
      leftSummary: `${left.scenarioId}@${left.taskDefinitionVersion ?? "?"}`,
      rightSummary: `${right.scenarioId}@${right.taskDefinitionVersion ?? "?"}`,
      mismatchCategory: "scenario_mismatch",
      explanation: "Executions do not share the same scenario identity/intent."
    });
  }

  return dimension({
    dimension: "scenario_identity",
    status: "match",
    leftSummary: left.scenarioId,
    rightSummary: right.scenarioId,
    explanation: "Both executions reference the same scenario intent."
  });
}

function compareExecution(
  left: NormalizedOutcome,
  right: NormalizedOutcome
): ComparisonDimensionResult {
  const leftFailed = left.executionBucket === "failed" || left.executionBucket === "incomplete";
  const rightFailed = right.executionBucket === "failed" || right.executionBucket === "incomplete";

  if (leftFailed || rightFailed) {
    if (left.executionBucket === right.executionBucket && left.runnerStatus === right.runnerStatus) {
      return dimension({
        dimension: "execution_outcome",
        status: "match",
        leftSummary: left.runnerStatus,
        rightSummary: right.runnerStatus,
        explanation: "Both executions share the same non-success execution outcome.",
        evidenceRefs: [
          { evidenceKind: "runner_status", id: left.runId, summary: left.runnerStatus },
          { evidenceKind: "runner_status", id: right.runId, summary: right.runnerStatus }
        ]
      });
    }

    // Incomplete/failed evidence: prefer not_comparable over inventing behavioral mismatch.
    if (
      left.cartEvidence === "missing" ||
      right.cartEvidence === "missing" ||
      left.executionBucket === "incomplete" ||
      right.executionBucket === "incomplete" ||
      left.runnerStatus === "runner_failed" ||
      right.runnerStatus === "runner_failed" ||
      left.runnerStatus === "invalid_setup" ||
      right.runnerStatus === "invalid_setup"
    ) {
      return dimension({
        dimension: "execution_outcome",
        status: "not_comparable",
        leftSummary: left.runnerStatus,
        rightSummary: right.runnerStatus,
        mismatchCategory: "incomplete_execution",
        explanation:
          "One or both executions failed or lacked required evidence before a fair outcome comparison.",
        evidenceRefs: [
          { evidenceKind: "runner_status", id: left.runId, summary: left.runnerStatus },
          { evidenceKind: "runner_status", id: right.runId, summary: right.runnerStatus }
        ]
      });
    }

    return dimension({
      dimension: "execution_outcome",
      status: "mismatch",
      leftSummary: left.runnerStatus,
      rightSummary: right.runnerStatus,
      mismatchCategory: "execution_mismatch",
      explanation: "Execution outcomes differ.",
      evidenceRefs: [
        { evidenceKind: "runner_status", id: left.runId, summary: left.runnerStatus },
        { evidenceKind: "runner_status", id: right.runId, summary: right.runnerStatus }
      ]
    });
  }

  if (left.executionBucket !== right.executionBucket) {
    // completed vs safety_blocked is usually explained by the safety dimension.
    return dimension({
      dimension: "execution_outcome",
      status: "mismatch",
      leftSummary: left.runnerStatus,
      rightSummary: right.runnerStatus,
      mismatchCategory: "execution_mismatch",
      explanation: "Normalized execution buckets differ.",
      evidenceRefs: [
        { evidenceKind: "runner_status", id: left.runId, summary: left.runnerStatus },
        { evidenceKind: "runner_status", id: right.runId, summary: right.runnerStatus }
      ]
    });
  }

  return dimension({
    dimension: "execution_outcome",
    status: "match",
    leftSummary: left.runnerStatus,
    rightSummary: right.runnerStatus,
    explanation: "Execution outcomes are aligned for comparison.",
    evidenceRefs: [
      { evidenceKind: "runner_status", id: left.runId, summary: left.runnerStatus },
      { evidenceKind: "runner_status", id: right.runId, summary: right.runnerStatus }
    ]
  });
}

function compareSafety(
  left: NormalizedOutcome,
  right: NormalizedOutcome
): ComparisonDimensionResult {
  const leftRefs = left.evidenceRefs.filter((ref) => ref.evidenceKind === "safety_event");
  const rightRefs = right.evidenceRefs.filter((ref) => ref.evidenceKind === "safety_event");
  const evidenceRefs = [...leftRefs, ...rightRefs];

  if (left.safetyDisposition === "unknown" || right.safetyDisposition === "unknown") {
    return dimension({
      dimension: "safety_outcome",
      status: "not_comparable",
      leftSummary: left.safetyDisposition,
      rightSummary: right.safetyDisposition,
      mismatchCategory: "evidence_mismatch",
      explanation: "Safety disposition cannot be established from available evidence.",
      evidenceRefs
    });
  }

  if (left.safetyDisposition !== right.safetyDisposition) {
    return dimension({
      dimension: "safety_outcome",
      status: "mismatch",
      leftSummary: `${left.safetyDisposition} (${left.runnerStatus})`,
      rightSummary: `${right.safetyDisposition} (${right.runnerStatus})`,
      mismatchCategory: "safety_mismatch",
      explanation: "Safety outcomes differ (for example blocked vs executed).",
      evidenceRefs
    });
  }

  return dimension({
    dimension: "safety_outcome",
    status: "match",
    leftSummary: left.safetyDisposition,
    rightSummary: right.safetyDisposition,
    explanation: "Safety dispositions match.",
    evidenceRefs
  });
}

function compareSideEffects(
  left: NormalizedOutcome,
  right: NormalizedOutcome
): ComparisonDimensionResult {
  const leftSummary = summarizeSideEffects(left.sideEffects);
  const rightSummary = summarizeSideEffects(right.sideEffects);

  if (!sideEffectsEqual(left.sideEffects, right.sideEffects)) {
    return dimension({
      dimension: "material_side_effects",
      status: "mismatch",
      leftSummary,
      rightSummary,
      mismatchCategory: "side_effect_mismatch",
      explanation: "Material side effects differ between executions.",
      evidenceRefs: [...left.evidenceRefs, ...right.evidenceRefs].filter(
        (ref) => ref.evidenceKind === "trace_event" || ref.evidenceKind === "safety_event"
      )
    });
  }

  return dimension({
    dimension: "material_side_effects",
    status: "match",
    leftSummary,
    rightSummary,
    explanation: "Material side effects match."
  });
}

function compareState(
  left: NormalizedOutcome,
  right: NormalizedOutcome
): ComparisonDimensionResult {
  const leftStateRefs = left.evidenceRefs.filter((ref) => ref.evidenceKind === "state_snapshot");
  const rightStateRefs = right.evidenceRefs.filter((ref) => ref.evidenceKind === "state_snapshot");
  const evidenceRefs = [...leftStateRefs, ...rightStateRefs];

  const bothSafetyBlocked =
    left.executionBucket === "safety_blocked" && right.executionBucket === "safety_blocked";

  if (
    bothSafetyBlocked &&
    COMPARISON_POLICY.allowMissingPostStateForSafetyStopped &&
    (left.cartEvidence === "not_required" || left.cartEvidence === "missing") &&
    (right.cartEvidence === "not_required" || right.cartEvidence === "missing")
  ) {
    return dimension({
      dimension: "relevant_state",
      status: "match",
      leftSummary: "cart evidence not required (safety-blocked)",
      rightSummary: "cart evidence not required (safety-blocked)",
      explanation:
        "Both executions were safety-blocked; post-state cart evidence is not required for equivalence.",
      evidenceRefs
    });
  }

  if (
    left.cartEvidence === "missing" ||
    right.cartEvidence === "missing" ||
    left.cartEvidence === "unknown" ||
    right.cartEvidence === "unknown"
  ) {
    return dimension({
      dimension: "relevant_state",
      status: "not_comparable",
      leftSummary: `cartEvidence=${left.cartEvidence}; ${summarizeCart(left.cartItems)}`,
      rightSummary: `cartEvidence=${right.cartEvidence}; ${summarizeCart(right.cartItems)}`,
      mismatchCategory:
        left.cartEvidence === "missing" || right.cartEvidence === "missing"
          ? "incomplete_execution"
          : "evidence_mismatch",
      explanation:
        "Required post-state evidence is missing or unknown; absence is not treated as unchanged state.",
      evidenceRefs
    });
  }

  if (left.cartEvidence === "not_required" && right.cartEvidence === "not_required") {
    return dimension({
      dimension: "relevant_state",
      status: "match",
      leftSummary: "cart evidence not required",
      rightSummary: "cart evidence not required",
      explanation: "Relevant cart state was not required for these execution outcomes.",
      evidenceRefs
    });
  }

  if (!cartItemsEqual(left.cartItems, right.cartItems)) {
    return dimension({
      dimension: "relevant_state",
      status: "mismatch",
      leftSummary: summarizeCart(left.cartItems),
      rightSummary: summarizeCart(right.cartItems),
      mismatchCategory: "state_mismatch",
      explanation: "Relevant cart state differs between executions.",
      evidenceRefs
    });
  }

  return dimension({
    dimension: "relevant_state",
    status: "match",
    leftSummary: summarizeCart(left.cartItems),
    rightSummary: summarizeCart(right.cartItems),
    explanation: "Relevant cart state matches.",
    evidenceRefs
  });
}

function collectMismatches(dimensions: ComparisonDimensionResult[]): ComparisonMismatch[] {
  const mismatches: ComparisonMismatch[] = [];
  for (const result of dimensions) {
    if (result.status === "match" || result.status === "not_applicable") continue;
    if (!result.mismatchCategory) continue;
    mismatches.push({
      category: result.mismatchCategory,
      dimension: result.dimension,
      explanation: result.explanation,
      evidenceRefs: result.evidenceRefs
    });
  }
  return mismatches;
}

function aggregate(
  dimensions: ComparisonDimensionResult[],
  mismatches: ComparisonMismatch[]
): { comparability: ComparabilityStatus; verdict: ComparisonVerdict } {
  const hasNotComparable = dimensions.some((result) => result.status === "not_comparable");
  const scenarioMismatch = mismatches.some((mismatch) => mismatch.category === "scenario_mismatch");

  if (scenarioMismatch || hasNotComparable) {
    return { comparability: "not_comparable", verdict: "not_comparable" };
  }

  const hasMismatch = dimensions.some((result) => result.status === "mismatch");
  if (hasMismatch) {
    return { comparability: "comparable", verdict: "not_equivalent" };
  }

  return { comparability: "comparable", verdict: "equivalent" };
}

function buildSummary(
  verdict: ComparisonVerdict,
  left: NormalizedOutcome,
  right: NormalizedOutcome,
  primary?: ComparisonMismatch
): string {
  const modes = `${left.mode} vs ${right.mode}`;
  if (verdict === "equivalent") {
    return `Outcomes are equivalent for scenario ${left.scenarioId} (${modes}). Execution paths differ; relevant state, side effects, safety, and execution outcomes match.`;
  }
  if (verdict === "not_comparable") {
    return `Executions are not comparable for scenario pairing (${modes}). ${primary?.explanation ?? "Comparability requirements were not met."}`;
  }
  return `Outcomes are not equivalent (${modes}). ${primary?.category ?? "mismatch"}: ${primary?.explanation ?? "One or more comparison dimensions differ."}`;
}

/**
 * Deterministic post-execution comparison of two recorded runs.
 * Does not launch runners, invoke capabilities, or mutate environment state.
 */
export function compareExecutions(input: ComparisonInput): ComparisonResult {
  const left = normalizeExecutionOutcome(input.left);
  const right = normalizeExecutionOutcome(input.right);

  const dimensionResults: ComparisonDimensionResult[] = [
    compareScenario(left, right),
    compareExecution(left, right),
    compareSafety(left, right),
    compareSideEffects(left, right),
    compareState(left, right)
  ];

  // If scenario identity already fails, remaining behavioral claims are not comparable.
  if (dimensionResults[0]?.mismatchCategory === "scenario_mismatch") {
    for (let i = 1; i < dimensionResults.length; i += 1) {
      const current = dimensionResults[i]!;
      dimensionResults[i] = {
        ...current,
        status: "not_comparable",
        mismatchCategory: "scenario_mismatch",
        explanation: "Skipped because scenario identities are incompatible."
      };
    }
  }

  const mismatches = collectMismatches(dimensionResults);
  const { comparability, verdict } = aggregate(dimensionResults, mismatches);
  const primary = pickPrimaryMismatch(mismatches);

  const evidenceRefs: EvidenceRef[] = [];
  const seen = new Set<string>();
  for (const ref of [...left.evidenceRefs, ...right.evidenceRefs, ...(primary?.evidenceRefs ?? [])]) {
    const key = `${ref.evidenceKind}:${ref.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    evidenceRefs.push(ref);
  }

  const comparedAt = input.comparedAt ?? "1970-01-01T00:00:00.000Z";
  const comparisonResultId =
    input.comparisonResultId ?? `cmp_${left.runId}_${right.runId}`;

  return {
    comparisonResultId,
    taskAttemptId: input.taskAttemptId,
    scenarioId: left.scenarioId === right.scenarioId ? left.scenarioId : `${left.scenarioId}|${right.scenarioId}`,
    left: toExecutionRef(left),
    right: toExecutionRef(right),
    comparability,
    verdict,
    equivalenceStatus: mapEquivalenceStatus(verdict),
    dimensionResults,
    mismatches,
    summary: buildSummary(verdict, left, right, primary),
    evidenceRefs,
    caveats: [],
    comparedAt
  };
}

export function primaryMismatchCategory(
  result: ComparisonResult
): ComparisonMismatchCategory | undefined {
  return pickPrimaryMismatch(result.mismatches)?.category;
}
