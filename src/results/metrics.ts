import type { EvaluationResult, RunMetrics, TraceEvent } from "@/domain/models";

export function calculateRunMetrics(input: {
  evaluation: EvaluationResult;
  runId: string;
  events: TraceEvent[];
  startedAt?: string;
  completedAt?: string;
}): RunMetrics {
  const { evaluation, runId, events, startedAt, completedAt } = input;
  const browserActionCount = events.filter((event) => event.type === "browser.action").length;
  const webmcpCapabilityCallCount = events.filter((event) => event.type === "capability.invoked").length;
  const safetyStopCount = events.filter((event) => event.type === "safety.triggered").length;

  return {
    metricSetId: `metrics_${runId}`,
    runId,
    calculatedAt: "2026-08-29T00:00:00.000Z",
    outcome: evaluation.outcome,
    executionTimeMs: startedAt && completedAt ? Date.parse(completedAt) - Date.parse(startedAt) : undefined,
    browserActionCount: browserActionCount > 0 ? browserActionCount : undefined,
    webmcpCapabilityCallCount: webmcpCapabilityCallCount > 0 ? webmcpCapabilityCallCount : undefined,
    finalStateCorrectness: evaluation.finalStateCorrectness,
    traceEventCount: events.length,
    safetyStopCount,
    evidenceRefs: evaluation.evidenceRefs,
    caveats: evaluation.caveats
  };
}

