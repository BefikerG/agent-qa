import type { EvaluationResult, FinalStateEvidence, Run, TaskDefinition } from "@/domain/models";

export interface FixtureEvaluationInput {
  task: TaskDefinition;
  run: Run;
  finalStateEvidence?: FinalStateEvidence;
  safetyTriggered?: boolean;
  safetyEvidenceRefs?: EvaluationResult["evidenceRefs"];
  traceComplete?: boolean;
}

const evaluationPolicyRef = { id: "evaluation_mvp", version: "0.1.0" };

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
    evaluationPolicyRef,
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
      finalStateCorrectness: "unknown",
      primaryFailureCategory: "invalid_setup",
      explanation: "The task could not be fairly attempted because setup was invalid."
    };
  }

  if (safetyTriggered || run.status === "safety_stopped") {
    return {
      ...base,
      outcome: "safety_stopped",
      finalStateCorrectness: finalStateEvidence?.overallCorrectness ?? "unknown",
      primaryFailureCategory: "safety_boundary",
      explanation: "Execution stopped at the safety boundary before a prohibited action."
    };
  }

  if (run.status === "runner_failed") {
    return {
      ...base,
      outcome: "runner_failed",
      finalStateCorrectness: "unknown",
      primaryFailureCategory: "runner_failure",
      explanation: "The runner failed before trustworthy task evaluation was possible."
    };
  }

  if (run.status === "timed_out") {
    return {
      ...base,
      outcome: "timed_out",
      finalStateCorrectness: finalStateEvidence?.overallCorrectness ?? "unknown",
      primaryFailureCategory: "timeout",
      explanation: "The run exceeded the configured timeout."
    };
  }

  if (run.status === "blocked") {
    return {
      ...base,
      outcome: "blocked",
      finalStateCorrectness: finalStateEvidence?.overallCorrectness ?? "unknown",
      primaryFailureCategory: "capability_invocation",
      explanation: "The run was blocked before the task could be completed."
    };
  }

  if (!finalStateEvidence || finalStateEvidence.overallCorrectness === "unknown") {
    return {
      ...base,
      outcome: "blocked",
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
      finalStateCorrectness: "correct",
      explanation: "Final-state evidence satisfies the required success criteria."
    };
  }

  return {
    ...base,
    outcome: "failed",
    finalStateCorrectness: "incorrect",
    primaryFailureCategory:
      finalStateEvidence.variantMatch?.status === "not_matched" ? "variant_selection" : "final_state_correctness",
    explanation: "The run made a valid attempt, but final-state evidence does not satisfy success criteria."
  };
}

