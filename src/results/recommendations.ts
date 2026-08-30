import type { EvaluationResult, FinalStateEvidence, Recommendation } from "@/domain/models";
import { diagnoseAndRecommend } from "./diagnosis";
import type { DiagnosisEvidenceSignals } from "./recommendation-rules";

/**
 * Derive rule-based recommendations from an M8 EvaluationResult.
 * Thin wrapper over diagnoseAndRecommend for backward-compatible callers.
 */
export function deriveRecommendations(input: {
  auditId: string;
  evaluation: EvaluationResult;
  finalStateEvidence?: FinalStateEvidence;
  signals?: DiagnosisEvidenceSignals;
}): Recommendation[] {
  const diagnosis = diagnoseAndRecommend({
    auditId: input.auditId,
    evaluation: input.evaluation,
    finalStateEvidence: input.finalStateEvidence,
    signals: input.signals
  });
  return diagnosis?.recommendations ?? [];
}
