import type {
  BenchmarkComparisonResult,
  ComparisonResult,
  DiagnosisResult,
  EvaluationResult,
  FinalStateEvidence,
  Recommendation
} from "@/domain/models";
import {
  assertRuleAuditability,
  matchDiagnosisRule,
  type DiagnosisEvidenceSignals,
  type DiagnosisRuleMatch
} from "./recommendation-rules";

export interface DiagnoseAndRecommendInput {
  auditId: string;
  evaluation: EvaluationResult;
  finalStateEvidence?: FinalStateEvidence;
  signals?: DiagnosisEvidenceSignals;
  /** Optional M7 context — never reinterpreted. */
  comparison?: ComparisonResult;
  /** Optional M9 context — outcomes never redefined. */
  benchmark?: BenchmarkComparisonResult;
  diagnosisResultId?: string;
  diagnosedAt?: string;
}

export interface PairedDiagnosisInput {
  auditId: string;
  browserEvaluation: EvaluationResult;
  webmcpEvaluation: EvaluationResult;
  browserFinalStateEvidence?: FinalStateEvidence;
  webmcpFinalStateEvidence?: FinalStateEvidence;
  browserSignals?: DiagnosisEvidenceSignals;
  webmcpSignals?: DiagnosisEvidenceSignals;
  comparison?: ComparisonResult;
  benchmark?: BenchmarkComparisonResult;
  diagnosedAt?: string;
}

export interface PairedDiagnosisResult {
  browser?: DiagnosisResult;
  webmcp?: DiagnosisResult;
  /** True when modes produced different rule/category diagnoses. */
  modeSpecific: boolean;
}

/**
 * Milestone 10 — deterministic diagnosis & recommendation.
 * Consumes M8 EvaluationResult (+ optional M7/M9 context). Rule-based only.
 */
export function diagnoseAndRecommend(input: DiagnoseAndRecommendInput): DiagnosisResult | undefined {
  const {
    auditId,
    evaluation,
    finalStateEvidence,
    signals,
    comparison,
    benchmark
  } = input;

  // Pass with no failure category → no failure diagnosis (do not invent).
  if (evaluation.verdict === "pass" && evaluation.primaryFailureCategory === undefined) {
    return undefined;
  }

  const match = matchDiagnosisRule({
    auditId,
    evaluation,
    finalStateEvidence,
    signals
  });

  if (!match) return undefined;
  assertRuleAuditability(match);

  const diagnosedAt = input.diagnosedAt ?? evaluation.evaluatedAt;
  const diagnosisResultId =
    input.diagnosisResultId ?? `diag_${evaluation.runId}_${match.ruleId}`;

  const caveats = [
    ...match.caveats,
    ...(comparison
      ? [
          {
            code: "m7_equivalence_context",
            message: `M7 equivalenceStatus=${comparison.equivalenceStatus} (context only; not recomputed).`,
            severity: "info" as const
          }
        ]
      : []),
    ...(benchmark
      ? [
          {
            code: "m9_benchmark_context",
            message: `M9 benchmark outcome=${benchmark.outcome} (context only; not redefined).`,
            severity: "info" as const
          }
        ]
      : [])
  ];

  const recommendation = toRecommendation(auditId, evaluation, match, caveats);

  return {
    diagnosisResultId,
    auditId,
    taskAttemptId: evaluation.taskAttemptId,
    runId: evaluation.runId,
    evaluationResultId: evaluation.evaluationResultId,
    executionMode: evaluation.executionMode,
    primaryFailureCategory: evaluation.primaryFailureCategory,
    evaluationVerdict: evaluation.verdict,
    ...(benchmark ? { benchmarkOutcome: benchmark.outcome } : {}),
    originInChain: match.originInChain,
    ruleId: match.ruleId,
    observed: match.observed,
    impact: match.impact,
    likelyCause: match.likelyCause,
    recommendation: match.recommendation,
    recommendationCategory: match.recommendationCategory,
    confidence: match.confidence,
    recommendations: [recommendation],
    evidenceRefs: match.evidenceRefs,
    caveats,
    diagnosedAt
  };
}

/**
 * Mode-specific paired diagnosis (FR-012).
 * Browser and WebMCP failures are never collapsed into one generic diagnosis.
 */
export function diagnosePairedExecutions(input: PairedDiagnosisInput): PairedDiagnosisResult {
  const browser = diagnoseAndRecommend({
    auditId: input.auditId,
    evaluation: input.browserEvaluation,
    finalStateEvidence: input.browserFinalStateEvidence,
    signals: input.browserSignals,
    comparison: input.comparison,
    benchmark: input.benchmark,
    diagnosedAt: input.diagnosedAt,
    diagnosisResultId: `diag_browser_${input.browserEvaluation.runId}`
  });

  const webmcp = diagnoseAndRecommend({
    auditId: input.auditId,
    evaluation: input.webmcpEvaluation,
    finalStateEvidence: input.webmcpFinalStateEvidence,
    signals: input.webmcpSignals,
    comparison: input.comparison,
    benchmark: input.benchmark,
    diagnosedAt: input.diagnosedAt,
    diagnosisResultId: `diag_webmcp_${input.webmcpEvaluation.runId}`
  });

  const modeSpecific =
    Boolean(browser && webmcp) &&
    (browser!.ruleId !== webmcp!.ruleId ||
      browser!.primaryFailureCategory !== webmcp!.primaryFailureCategory);

  return {
    ...(browser ? { browser } : {}),
    ...(webmcp ? { webmcp } : {}),
    modeSpecific
  };
}

function toRecommendation(
  auditId: string,
  evaluation: EvaluationResult,
  match: DiagnosisRuleMatch,
  caveats: DiagnosisResult["caveats"]
): Recommendation {
  return {
    recommendationId: `rec_${evaluation.runId}_${match.ruleId}`,
    auditId,
    taskAttemptId: evaluation.taskAttemptId,
    runId: evaluation.runId,
    evaluationResultId: evaluation.evaluationResultId,
    category: match.recommendationCategory,
    observed: match.observed,
    impact: match.impact,
    likelyCause: match.likelyCause,
    recommendation: match.recommendation,
    confidence: match.confidence,
    evidenceRefs: match.evidenceRefs,
    caveats
  };
}
