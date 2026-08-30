import type { BenchmarkComparisonOutcome, Outcome } from "@/domain/enums";
import type {
  BenchmarkComparisonResult,
  Caveat,
  ComparisonResult,
  EvaluationResult,
  EvidenceRef,
  ModeSpecificCountDelta,
  RunMetrics
} from "@/domain/models";
import { buildDenominatorReport } from "./denominators";

export interface BenchmarkTaskAttemptInput {
  comparison: ComparisonResult;
  browserEvaluation: EvaluationResult;
  webmcpEvaluation: EvaluationResult;
  browserMetrics?: RunMetrics;
  webmcpMetrics?: RunMetrics;
  benchmarkResultId?: string;
  comparedAt?: string;
}

/**
 * Milestone 9 benchmark comparison.
 *
 * Authoritative outcome labels and inconclusive rules:
 * docs/agent-evaluation-benchmark-specification.md §10 / §10.1 / §10.2
 *
 * M7 remains authority for equivalence — copied, never recomputed.
 * M8 remains authority for correctness — EvaluationResult consumed as-is.
 */
export function benchmarkTaskAttempt(
  input: BenchmarkTaskAttemptInput
): BenchmarkComparisonResult {
  const {
    comparison,
    browserEvaluation,
    webmcpEvaluation,
    browserMetrics,
    webmcpMetrics
  } = input;

  const comparedAt = input.comparedAt ?? comparison.comparedAt;
  const benchmarkResultId =
    input.benchmarkResultId ?? `benchmark_${comparison.comparisonResultId}`;

  // M7 equivalence is authoritative — copy only.
  const equivalenceStatus = comparison.equivalenceStatus;
  const comparisonVerdict = comparison.verdict;

  const outcomeByMode = {
    browser: browserEvaluation.outcome,
    webmcp: webmcpEvaluation.outcome
  } as const;

  const evaluationVerdictByMode = {
    browser: browserEvaluation.verdict,
    webmcp: webmcpEvaluation.verdict
  } as const;

  const { outcome, reason, advantageCaveats } = assignBenchmarkOutcome({
    equivalenceStatus,
    comparisonVerdict,
    browserEvaluation,
    webmcpEvaluation,
    browserMetrics,
    webmcpMetrics
  });

  const denominator = buildDenominatorReport([
    { evaluation: browserEvaluation, mode: "browser" },
    { evaluation: webmcpEvaluation, mode: "webmcp" }
  ]);

  const countDelta = buildCountDelta(browserMetrics, webmcpMetrics);
  const timeDeltaMs = resolveTimeDelta(comparison, browserMetrics, webmcpMetrics);

  const evidenceRefs = dedupeEvidenceRefs([
    ...comparison.evidenceRefs,
    ...browserEvaluation.evidenceRefs,
    ...webmcpEvaluation.evidenceRefs
  ]);

  const caveats: Caveat[] = [
    ...comparison.caveats,
    ...browserEvaluation.caveats,
    ...webmcpEvaluation.caveats,
    ...advantageCaveats,
    {
      code: "benchmark_m9",
      message: reason,
      severity: outcome === "inconclusive" ? "warning" : "info"
    },
    {
      code: "denominator_visible",
      message: denominator.denominatorDescription,
      severity: "info"
    }
  ];

  const runMetricRefs =
    browserMetrics || webmcpMetrics
      ? {
          browser: browserMetrics?.metricSetId,
          webmcp: webmcpMetrics?.metricSetId
        }
      : comparison.runMetricRefs;

  return {
    benchmarkResultId,
    taskAttemptId: comparison.taskAttemptId,
    scenarioId: comparison.scenarioId,
    comparisonResultId: comparison.comparisonResultId,
    equivalenceStatus,
    comparisonVerdict,
    outcome,
    outcomeByMode: { ...outcomeByMode },
    evaluationVerdictByMode: { ...evaluationVerdictByMode },
    ...(runMetricRefs ? { runMetricRefs } : {}),
    ...(timeDeltaMs !== undefined ? { timeDeltaMs } : {}),
    ...(countDelta ? { countDelta } : {}),
    denominator,
    summary: summarize(outcome, equivalenceStatus, outcomeByMode, reason),
    evidenceRefs,
    caveats,
    comparedAt
  };
}

function assignBenchmarkOutcome(args: {
  equivalenceStatus: ComparisonResult["equivalenceStatus"];
  comparisonVerdict: ComparisonResult["verdict"];
  browserEvaluation: EvaluationResult;
  webmcpEvaluation: EvaluationResult;
  browserMetrics?: RunMetrics;
  webmcpMetrics?: RunMetrics;
}): {
  outcome: BenchmarkComparisonOutcome;
  reason: string;
  advantageCaveats: Caveat[];
} {
  const {
    equivalenceStatus,
    comparisonVerdict,
    browserEvaluation,
    webmcpEvaluation,
    browserMetrics,
    webmcpMetrics
  } = args;

  // §10.2 — inconclusive when equivalence is not_equivalent
  if (equivalenceStatus === "not_equivalent") {
    return {
      outcome: "inconclusive",
      reason:
        "Benchmark inconclusive: M7 equivalenceStatus is not_equivalent; no unqualified winner claim.",
      advantageCaveats: []
    };
  }

  // §10.2 — incomplete evidence / state invalidating comparison (M7 incomplete / not_comparable)
  if (
    equivalenceStatus === "incomplete" ||
    comparisonVerdict === "not_comparable"
  ) {
    return {
      outcome: "inconclusive",
      reason:
        "Benchmark inconclusive: comparison evidence is incomplete or not comparable (M7).",
      advantageCaveats: []
    };
  }

  // §10.2 — invalid_setup or runner_failed on either side
  if (
    isSetupOrRunnerFailure(browserEvaluation) ||
    isSetupOrRunnerFailure(webmcpEvaluation)
  ) {
    return {
      outcome: "inconclusive",
      reason:
        "Benchmark inconclusive: one or both runs are invalid_setup or runner_failed.",
      advantageCaveats: []
    };
  }

  // §10.2 — evidence incomplete (M8 inconclusive / insufficient evidence)
  if (
    isEvidenceIncomplete(browserEvaluation) ||
    isEvidenceIncomplete(webmcpEvaluation)
  ) {
    return {
      outcome: "inconclusive",
      reason:
        "Benchmark inconclusive: one or both evaluations have incomplete evidence.",
      advantageCaveats: []
    };
  }

  // Comparable pair: equivalent | equivalent_with_caveats
  const browserPass = browserEvaluation.verdict === "pass";
  const webmcpPass = webmcpEvaluation.verdict === "pass";

  if (browserPass && webmcpPass) {
    const advantage = detectMeaningfulAdvantage(
      browserEvaluation,
      webmcpEvaluation,
      browserMetrics,
      webmcpMetrics
    );
    if (advantage.winner === "browser") {
      return {
        outcome: "browser_better",
        reason: advantage.reason,
        advantageCaveats: advantage.caveats
      };
    }
    if (advantage.winner === "webmcp") {
      return {
        outcome: "webmcp_better",
        reason: advantage.reason,
        advantageCaveats: advantage.caveats
      };
    }
    return {
      outcome: "equivalent_success",
      reason:
        "Both modes passed under comparable equivalence; no automatic WebMCP advantage applied.",
      advantageCaveats: []
    };
  }

  if (!browserPass && !webmcpPass) {
    if (
      browserEvaluation.verdict === "fail" &&
      webmcpEvaluation.verdict === "fail"
    ) {
      if (browserEvaluation.outcome === webmcpEvaluation.outcome) {
        return {
          outcome: "equivalent_failure",
          reason: `Both modes failed equivalently with outcome=${browserEvaluation.outcome}.`,
          advantageCaveats: []
        };
      }
      return {
        outcome: "mixed_or_tradeoff",
        reason:
          "Both modes failed evaluation with different outcomes; treated as mixed_or_tradeoff.",
        advantageCaveats: []
      };
    }
    return {
      outcome: "mixed_or_tradeoff",
      reason: "Comparable pair with non-pass outcomes on both sides; mixed_or_tradeoff.",
      advantageCaveats: []
    };
  }

  // §10.1 — passed while the other failed / blocked / timed out
  if (browserPass && isDefeatedNonPass(webmcpEvaluation)) {
    return {
      outcome: "browser_better",
      reason: `Browser passed while WebMCP outcome=${webmcpEvaluation.outcome}.`,
      advantageCaveats: []
    };
  }
  if (webmcpPass && isDefeatedNonPass(browserEvaluation)) {
    return {
      outcome: "webmcp_better",
      reason: `WebMCP passed while Browser outcome=${browserEvaluation.outcome}.`,
      advantageCaveats: []
    };
  }

  return {
    outcome: "mixed_or_tradeoff",
    reason: "Comparable pair without a clear single-mode advantage.",
    advantageCaveats: []
  };
}

function isSetupOrRunnerFailure(evaluation: EvaluationResult): boolean {
  return (
    evaluation.outcome === "invalid_setup" ||
    evaluation.outcome === "runner_failed"
  );
}

function isEvidenceIncomplete(evaluation: EvaluationResult): boolean {
  return (
    evaluation.verdict === "inconclusive" ||
    evaluation.primaryFailureCategory === "insufficient_evidence"
  );
}

/** §10.1 defeated side: failed, blocked, or timed_out (or fail verdict). */
function isDefeatedNonPass(evaluation: EvaluationResult): boolean {
  if (evaluation.verdict === "fail") return true;
  return (
    evaluation.outcome === "failed" ||
    evaluation.outcome === "blocked" ||
    evaluation.outcome === "timed_out"
  );
}

/**
 * §10.1 same-pass meaningful advantage.
 * Mode-specific counts stay labeled and are never treated as identical units.
 * No automatic WebMCP advantage.
 */
function detectMeaningfulAdvantage(
  browser: EvaluationResult,
  webmcp: EvaluationResult,
  browserMetrics?: RunMetrics,
  webmcpMetrics?: RunMetrics
): {
  winner?: "browser" | "webmcp";
  reason: string;
  caveats: Caveat[];
} {
  const caveats: Caveat[] = [];

  // Materially better final-state confidence / correctness certainty
  const browserStateScore = stateConfidenceScore(browser);
  const webmcpStateScore = stateConfidenceScore(webmcp);
  if (browserStateScore > webmcpStateScore) {
    return {
      winner: "browser",
      reason:
        "Same pass outcome with materially better Browser final-state confidence/correctness evidence.",
      caveats
    };
  }
  if (webmcpStateScore > browserStateScore) {
    return {
      winner: "webmcp",
      reason:
        "Same pass outcome with materially better WebMCP final-state confidence/correctness evidence.",
      caveats
    };
  }

  const browserActions = browserMetrics?.browserActionCount;
  const webmcpCalls = webmcpMetrics?.webmcpCapabilityCallCount;

  // §10.1 allows fewer mode-appropriate actions/calls — counts remain labeled, not unit-equivalent.
  if (
    browserActions !== undefined &&
    webmcpCalls !== undefined &&
    browserActions !== webmcpCalls
  ) {
    caveats.push({
      code: "mode_specific_counts_not_unit_equivalent",
      message:
        "Browser action counts and WebMCP capability-call counts are mode-specific labels, not interchangeable units.",
      severity: "info"
    });
    if (browserActions < webmcpCalls) {
      return {
        winner: "browser",
        reason: `Same pass outcome with fewer mode-appropriate Browser actions (${browserActions}) than WebMCP capability calls (${webmcpCalls}); counts remain labeled separately.`,
        caveats
      };
    }
    return {
      winner: "webmcp",
      reason: `Same pass outcome with fewer mode-appropriate WebMCP capability calls (${webmcpCalls}) than Browser actions (${browserActions}); counts remain labeled separately.`,
      caveats
    };
  }

  return { reason: "No meaningful same-pass advantage.", caveats };
}

function stateConfidenceScore(evaluation: EvaluationResult): number {
  let score = 0;
  if (evaluation.finalStateCorrectness === "correct") score += 2;
  else if (evaluation.finalStateCorrectness === "incorrect") score += 0;
  else score += 0; // unknown is not an advantage

  if (evaluation.confidence === "high") score += 2;
  else if (evaluation.confidence === "medium") score += 1;
  return score;
}

function buildCountDelta(
  browserMetrics?: RunMetrics,
  webmcpMetrics?: RunMetrics
): ModeSpecificCountDelta | undefined {
  const browserActionCount = browserMetrics?.browserActionCount;
  const webmcpCapabilityCallCount = webmcpMetrics?.webmcpCapabilityCallCount;
  if (browserActionCount === undefined && webmcpCapabilityCallCount === undefined) {
    return undefined;
  }

  const delta: ModeSpecificCountDelta = {};
  if (browserActionCount !== undefined) delta.browserActionCount = browserActionCount;
  if (webmcpCapabilityCallCount !== undefined) {
    delta.webmcpCapabilityCallCount = webmcpCapabilityCallCount;
  }
  if (browserActionCount !== undefined && webmcpCapabilityCallCount !== undefined) {
    delta.labeledComparison = `browser_actions=${browserActionCount}; webmcp_capability_calls=${webmcpCapabilityCallCount} (mode-specific; not unit-equivalent)`;
  }
  return delta;
}

function resolveTimeDelta(
  comparison: ComparisonResult,
  browserMetrics?: RunMetrics,
  webmcpMetrics?: RunMetrics
): number | undefined {
  if (comparison.timeDeltaMs !== undefined) return comparison.timeDeltaMs;
  const b = browserMetrics?.executionTimeMs;
  const w = webmcpMetrics?.executionTimeMs;
  if (b === undefined || w === undefined) return undefined;
  return b - w;
}

function dedupeEvidenceRefs(refs: EvidenceRef[]): EvidenceRef[] {
  const seen = new Set<string>();
  const out: EvidenceRef[] = [];
  for (const ref of refs) {
    const key = `${ref.evidenceKind}:${ref.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(ref);
  }
  return out;
}

function summarize(
  outcome: BenchmarkComparisonOutcome,
  equivalenceStatus: ComparisonResult["equivalenceStatus"],
  outcomeByMode: { browser: Outcome; webmcp: Outcome },
  reason: string
): string {
  return `benchmark=${outcome}; equivalence=${equivalenceStatus}; browser=${outcomeByMode.browser}; webmcp=${outcomeByMode.webmcp}; ${reason}`;
}
