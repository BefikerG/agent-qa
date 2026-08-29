import type { EvaluationResult, FinalStateEvidence, Recommendation } from "@/domain/models";

export function deriveRecommendations(input: {
  auditId: string;
  evaluation: EvaluationResult;
  finalStateEvidence?: FinalStateEvidence;
}): Recommendation[] {
  const { auditId, evaluation, finalStateEvidence } = input;

  if (evaluation.primaryFailureCategory === "variant_selection") {
    return [
      {
        recommendationId: `rec_${evaluation.runId}_variant_selection`,
        auditId,
        taskAttemptId: evaluation.taskAttemptId,
        runId: evaluation.runId,
        evaluationResultId: evaluation.evaluationResultId,
        category: "structured_capability",
        observed: `Observed variant mismatch: expected ${finalStateEvidence?.variantMatch?.expectedSummary ?? "expected variant"} but saw ${finalStateEvidence?.variantMatch?.observedSummary ?? "a different variant"}.`,
        impact: "The requested variant was not added to cart.",
        likelyCause: "The variant constraint was not preserved through selection or cart update.",
        recommendation: "Expose or use clearer structured variant option state before cart mutation.",
        confidence: "high",
        evidenceRefs: evaluation.evidenceRefs,
        caveats: evaluation.caveats
      }
    ];
  }

  if (evaluation.primaryFailureCategory === "insufficient_evidence") {
    return [
      {
        recommendationId: `rec_${evaluation.runId}_insufficient_evidence`,
        auditId,
        taskAttemptId: evaluation.taskAttemptId,
        runId: evaluation.runId,
        evaluationResultId: evaluation.evaluationResultId,
        category: "state_verification",
        observed: "Final-state evidence was missing or unknown.",
        impact: "The evaluator could not prove whether the task succeeded.",
        likelyCause: "State verification did not produce enough evidence.",
        recommendation: "Capture deterministic final-state evidence before assigning task outcome.",
        confidence: "medium",
        evidenceRefs: evaluation.evidenceRefs,
        caveats: evaluation.caveats
      }
    ];
  }

  return [];
}

