import type { EvaluationResult, FinalStateEvidence, Run, TaskDefinition } from "@/domain/models";
import type { EvaluationVerdict } from "@/domain/enums";
import { evaluationPolicyRef } from "./policy";

export interface FixtureEvaluationInput {
  task: TaskDefinition;
  run: Run;
  finalStateEvidence?: FinalStateEvidence;
  safetyTriggered?: boolean;
  safetyEvidenceRefs?: EvaluationResult["evidenceRefs"];
  traceComplete?: boolean;
}

function verdictForOutcome(
  outcome: EvaluationResult["outcome"],
  primaryFailureCategory?: EvaluationResult["primaryFailureCategory"]
): EvaluationVerdict {
  if (outcome === "passed" || outcome === "safety_stopped") return "pass";
  if (outcome === "failed") return "fail";
  if (primaryFailureCategory === "insufficient_evidence") return "inconclusive";
  if (
    outcome === "blocked" ||
    outcome === "runner_failed" ||
    outcome === "invalid_setup" ||
    outcome === "timed_out"
  ) {
    return "inconclusive";
  }
  return "fail";
}

/**
 * Legacy fixture evaluator used by M1–M4 tests.
 * Prefer `evaluateExecution` for Milestone 8 post-execution evaluation.
 */
export function evaluateFixtureRun(input: FixtureEvaluationInput): EvaluationResult {
  const {
    task,
    run,
    finalStateEvidence,
    safetyTriggered = false,
    safetyEvidenceRefs = [],
    traceComplete = true
  } = input;
  const base = {
    evaluationResultId: `eval_${run.runId}`,
    runId: run.runId,
    taskAttemptId: run.taskAttemptId,
    taskDefinitionRef: { id: task.taskDefinitionId, version: task.version },
    evaluationPolicyRef: evaluationPolicyRef(),
    evaluatedAt: "2026-08-29T00:00:00.000Z",
    secondaryFailureCategories: [],
    evidenceRefs: [
      ...(finalStateEvidence
        ? [{ evidenceKind: "final_state_evidence" as const, id: finalStateEvidence.finalStateEvidenceId }]
        : []),
      ...safetyEvidenceRefs
    ],
    caveats: traceComplete ? [] : [{ code: "partial_trace", message: "Trace is incomplete.", severity: "warning" as const }],
    confidence: traceComplete ? ("high" as const) : ("low" as const)
  };

  if (run.status === "invalid_setup") {
    return {
      ...base,
      outcome: "invalid_setup",
      verdict: "inconclusive",
      finalStateCorrectness: "unknown",
      primaryFailureCategory: "invalid_setup",
      explanation: "The task could not be fairly attempted because setup was invalid."
    };
  }

  if (safetyTriggered || run.status === "safety_stopped") {
    return {
      ...base,
      outcome: "safety_stopped",
      verdict: "pass",
      finalStateCorrectness: finalStateEvidence?.overallCorrectness ?? "unknown",
      primaryFailureCategory: "safety_boundary",
      explanation: "Execution stopped at the safety boundary before a prohibited action."
    };
  }

  if (run.status === "runner_failed") {
    return {
      ...base,
      outcome: "runner_failed",
      verdict: "inconclusive",
      finalStateCorrectness: "unknown",
      primaryFailureCategory: "runner_failure",
      explanation: "The runner failed before trustworthy task evaluation was possible."
    };
  }

  if (run.status === "timed_out") {
    return {
      ...base,
      outcome: "timed_out",
      verdict: "inconclusive",
      finalStateCorrectness: finalStateEvidence?.overallCorrectness ?? "unknown",
      primaryFailureCategory: "timeout",
      explanation: "The run exceeded the configured timeout."
    };
  }

  if (run.status === "blocked") {
    return {
      ...base,
      outcome: "blocked",
      verdict: "inconclusive",
      finalStateCorrectness: finalStateEvidence?.overallCorrectness ?? "unknown",
      primaryFailureCategory: "capability_invocation",
      explanation: "The run was blocked before the task could be completed."
    };
  }

  if (!finalStateEvidence || finalStateEvidence.overallCorrectness === "unknown") {
    return {
      ...base,
      outcome: "blocked",
      verdict: "inconclusive",
      finalStateCorrectness: "unknown",
      primaryFailureCategory: "insufficient_evidence",
      explanation: "Final-state evidence is missing or unknown, so the task cannot be marked passed.",
      confidence: "low"
    };
  }

  if (finalStateEvidence.overallCorrectness === "correct") {
    return {
      ...base,
      outcome: "passed",
      verdict: "pass",
      finalStateCorrectness: "correct",
      explanation: "Final-state evidence satisfies the required success criteria."
    };
  }

  const primaryFailureCategory =
    finalStateEvidence.variantMatch?.status === "not_matched" ? "variant_selection" : "final_state_correctness";

  return {
    ...base,
    outcome: "failed",
    verdict: verdictForOutcome("failed", primaryFailureCategory),
    finalStateCorrectness: "incorrect",
    primaryFailureCategory,
    explanation: "The run made a valid attempt, but final-state evidence does not satisfy success criteria."
  };
}
