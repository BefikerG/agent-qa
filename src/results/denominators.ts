import type {
  DenominatorClassification,
  EvaluationVerdict,
  ExecutionMode,
  Outcome
} from "@/domain/enums";
import type {
  DenominatorReport,
  DenominatorRunClassification,
  EvaluationResult
} from "@/domain/models";

/** Visible policy identity for §9.4 denominator rules. */
export const DENOMINATOR_POLICY = {
  id: "benchmark_denominator_mvp",
  version: "m9.0.1",
  description:
    "Success rate denominator = valid evaluated runs. Excludes invalid_setup, runner_failed, and evidence-missing incomplete. Reports blocked, timed_out, and safety_stopped separately."
} as const;

export interface DenominatorRunInput {
  evaluation: EvaluationResult;
  mode: ExecutionMode;
}

/**
 * Classify one evaluated run for ordinary pass/fail success-rate denominators.
 * Authoritative rules: docs/agent-evaluation-benchmark-specification.md §9.4.
 *
 * Does not invent pass/fail from incomplete evidence.
 */
export function classifyRunForDenominator(
  evaluation: EvaluationResult,
  mode: ExecutionMode
): DenominatorRunClassification {
  return {
    runId: evaluation.runId,
    mode,
    outcome: evaluation.outcome,
    evaluationVerdict: evaluation.verdict,
    classification: classify(evaluation.outcome, evaluation.verdict, evaluation)
  };
}

function isEvidenceIncomplete(
  verdict: EvaluationVerdict,
  evaluation: EvaluationResult
): boolean {
  if (verdict === "inconclusive") return true;
  if (evaluation.primaryFailureCategory === "insufficient_evidence") return true;
  return false;
}

function classify(
  outcome: Outcome,
  verdict: EvaluationVerdict,
  evaluation: EvaluationResult
): DenominatorClassification {
  // §9.4 — exclude from ordinary pass/fail denominator
  if (outcome === "invalid_setup") return "excluded_invalid_setup";
  if (outcome === "runner_failed") return "excluded_runner_failed";

  // §9.4 — report separately (visible; not in ordinary denominator)
  if (outcome === "blocked") return "reported_separately_blocked";
  if (outcome === "timed_out") return "reported_separately_timed_out";
  if (outcome === "safety_stopped") return "reported_separately_safety_stopped";

  // §9.4 — evidence-missing incomplete
  if (isEvidenceIncomplete(verdict, evaluation)) {
    return "excluded_evidence_incomplete";
  }

  // Ordinary pass/fail membership
  if (outcome === "passed" || outcome === "failed") return "valid_evaluated";

  return "excluded_evidence_incomplete";
}

/**
 * Build an explicit denominator report from evaluated runs.
 * Excluded and separately reported runs are always listed.
 * successRate is undefined when there are zero valid evaluated runs.
 */
export function buildDenominatorReport(runs: DenominatorRunInput[]): DenominatorReport {
  const classifications = runs.map(({ evaluation, mode }) =>
    classifyRunForDenominator(evaluation, mode)
  );

  const validEvaluatedRunIds: string[] = [];
  const passedValidRunIds: string[] = [];
  const failedValidRunIds: string[] = [];
  const invalidSetupRunIds: string[] = [];
  const runnerFailedRunIds: string[] = [];
  const evidenceIncompleteRunIds: string[] = [];
  const blockedRunIds: string[] = [];
  const timedOutRunIds: string[] = [];
  const safetyStoppedRunIds: string[] = [];

  for (const row of classifications) {
    switch (row.classification) {
      case "valid_evaluated":
        validEvaluatedRunIds.push(row.runId);
        if (row.outcome === "passed") passedValidRunIds.push(row.runId);
        else failedValidRunIds.push(row.runId);
        break;
      case "excluded_invalid_setup":
        invalidSetupRunIds.push(row.runId);
        break;
      case "excluded_runner_failed":
        runnerFailedRunIds.push(row.runId);
        break;
      case "excluded_evidence_incomplete":
        evidenceIncompleteRunIds.push(row.runId);
        break;
      case "reported_separately_blocked":
        blockedRunIds.push(row.runId);
        break;
      case "reported_separately_timed_out":
        timedOutRunIds.push(row.runId);
        break;
      case "reported_separately_safety_stopped":
        safetyStoppedRunIds.push(row.runId);
        break;
    }
  }

  const successRate =
    validEvaluatedRunIds.length > 0
      ? passedValidRunIds.length / validEvaluatedRunIds.length
      : undefined;

  return {
    policyVersion: DENOMINATOR_POLICY.version,
    denominatorDescription: DENOMINATOR_POLICY.description,
    validEvaluatedRunIds,
    passedValidRunIds,
    failedValidRunIds,
    excluded: {
      invalidSetupRunIds,
      runnerFailedRunIds,
      evidenceIncompleteRunIds
    },
    reportedSeparately: {
      blockedRunIds,
      timedOutRunIds,
      safetyStoppedRunIds
    },
    classifications,
    ...(successRate !== undefined ? { successRate } : {})
  };
}
