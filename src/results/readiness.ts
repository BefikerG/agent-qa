import type { FailureCategory, Outcome, ReadinessLabel } from "@/domain/enums";
import type {
  BenchmarkComparisonResult,
  Caveat,
  DiagnosisResult,
  EvaluationResult,
  EvidenceRef,
  ReadinessSummary
} from "@/domain/models";

export interface ReadinessInput {
  auditId: string;
  evaluations: EvaluationResult[];
  benchmark?: BenchmarkComparisonResult;
  diagnoses?: DiagnosisResult[];
  readinessSummaryId?: string;
  calculatedAt?: string;
}

/**
 * Derive Agent Readiness Summary from existing M8/M9/M10 evidence.
 * Labels: docs/agent-evaluation-benchmark-specification.md §12.1
 * Does not invent pass/fail; does not hide task-level failures.
 */
export function deriveReadinessSummary(input: ReadinessInput): ReadinessSummary {
  const calculatedAt = input.calculatedAt ?? new Date().toISOString();
  const outcomeCounts: Partial<Record<Outcome, number>> = {};
  const majorFailureCategories: FailureCategory[] = [];
  const evidenceRefs: EvidenceRef[] = [];
  const caveats: Caveat[] = [];

  for (const evaluation of input.evaluations) {
    outcomeCounts[evaluation.outcome] = (outcomeCounts[evaluation.outcome] ?? 0) + 1;
    evidenceRefs.push(...evaluation.evidenceRefs);
    caveats.push(...evaluation.caveats);
    if (
      evaluation.primaryFailureCategory &&
      !majorFailureCategories.includes(evaluation.primaryFailureCategory)
    ) {
      majorFailureCategories.push(evaluation.primaryFailureCategory);
    }
  }

  const denominator = input.benchmark?.denominator;
  const validTaskCount = denominator?.validEvaluatedRunIds.length ?? countValid(input.evaluations);
  const passedTaskCount =
    denominator?.passedValidRunIds.length ??
    input.evaluations.filter((e) => e.outcome === "passed" && e.verdict === "pass").length;
  const failedTaskCount =
    denominator?.failedValidRunIds.length ??
    input.evaluations.filter((e) => e.outcome === "failed").length;

  const recommendationIds = (input.diagnoses ?? [])
    .flatMap((d) => d.recommendations.map((r) => r.recommendationId));

  const comparisonResultIds = input.benchmark ? [input.benchmark.comparisonResultId] : [];

  const statusLines = [
    "Evaluation complete",
    input.benchmark ? "Benchmark evidence available" : "Benchmark evidence unavailable",
    (input.diagnoses?.length ?? 0) > 0 ? "Diagnosis available" : "No diagnosis produced"
  ];

  const label = classifyLabel({
    evaluations: input.evaluations,
    benchmark: input.benchmark,
    validTaskCount,
    passedTaskCount,
    failedTaskCount
  });

  if (label === "insufficient_evidence") {
    caveats.push({
      code: "insufficient_evidence_readiness",
      message: "Too few valid evaluated runs or inconclusive benchmark — readiness is caveated.",
      severity: "warning"
    });
  }

  if (input.benchmark?.outcome === "inconclusive") {
    caveats.push({
      code: "inconclusive_benchmark",
      message: "M9 benchmark outcome is inconclusive; no unqualified A/B readiness claim.",
      severity: "warning"
    });
  }

  // Provisional score is secondary and optional — only when we have valid evaluated runs.
  const provisionalScore =
    validTaskCount > 0 ? Math.round((passedTaskCount / validTaskCount) * 100) : undefined;

  return {
    readinessSummaryId: input.readinessSummaryId ?? `readiness_${input.auditId}`,
    auditId: input.auditId,
    calculatedAt,
    label,
    ...(provisionalScore !== undefined ? { provisionalScore } : {}),
    validTaskCount,
    passedTaskCount,
    failedTaskCount,
    outcomeCounts,
    majorFailureCategories,
    comparisonResultIds,
    recommendationIds,
    evidenceRefs: dedupe(evidenceRefs),
    caveats,
    statusLines
  };
}

function countValid(evaluations: EvaluationResult[]): number {
  return evaluations.filter(
    (e) =>
      e.outcome === "passed" ||
      e.outcome === "failed"
  ).length;
}

function classifyLabel(args: {
  evaluations: EvaluationResult[];
  benchmark?: BenchmarkComparisonResult;
  validTaskCount: number;
  passedTaskCount: number;
  failedTaskCount: number;
}): ReadinessLabel {
  const { evaluations, benchmark, validTaskCount, passedTaskCount, failedTaskCount } = args;

  if (evaluations.length === 0 || validTaskCount === 0) {
    return "insufficient_evidence";
  }

  if (benchmark?.outcome === "inconclusive") {
    return "insufficient_evidence";
  }

  const hasSetupOrRunner = evaluations.some(
    (e) => e.outcome === "invalid_setup" || e.outcome === "runner_failed"
  );
  if (hasSetupOrRunner && passedTaskCount === 0) {
    return "insufficient_evidence";
  }

  if (failedTaskCount === 0 && passedTaskCount === validTaskCount) {
    if (
      benchmark?.outcome === "equivalent_success" ||
      benchmark?.outcome === "browser_better" ||
      benchmark?.outcome === "webmcp_better"
    ) {
      return "ready_under_tested_conditions";
    }
    if (!benchmark) return "partially_ready";
    return "partially_ready";
  }

  if (passedTaskCount > 0 && failedTaskCount > 0) {
    return "partially_ready";
  }

  if (failedTaskCount > 0 && passedTaskCount === 0) {
    return "not_ready";
  }

  return "partially_ready";
}

function dedupe(refs: EvidenceRef[]): EvidenceRef[] {
  const seen = new Set<string>();
  return refs.filter((r) => {
    const key = `${r.evidenceKind}:${r.id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export const READINESS_LABEL_DISPLAY: Record<ReadinessLabel, string> = {
  ready_under_tested_conditions: "Ready under tested conditions",
  partially_ready: "Partially ready",
  not_ready: "Not ready",
  insufficient_evidence: "Insufficient evidence"
};
