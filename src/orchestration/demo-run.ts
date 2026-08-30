import { compareExecutions } from "@/comparison";
import { evaluatePairedExecutions } from "@/evaluation";
import type {
  BenchmarkComparisonResult,
  ComparisonExecutionArtifact,
  ComparisonResult,
  DiagnosisResult,
  EnvironmentStateSnapshot,
  EvaluationResult,
  EvaluationScenarioContext,
  EvidenceSourceLabel,
  ReadinessSummary,
  RunnerResult
} from "@/domain/models";
import { addToCartTaskDefinition } from "@/fixtures/domain-fixtures";
import {
  AgentQaSqliteDatabase,
  SqliteEvidenceRepository,
  SqliteTraceRepository
} from "@/repositories";
import { BrowserRunner } from "@/runners/browser";
import { WebMcpRunner } from "@/runners/webmcp";
import {
  benchmarkTaskAttempt,
  deriveReadinessSummary,
  diagnosePairedExecutions
} from "@/results";
import { getMvpSafetyPolicy } from "@/safety/policy";
import { loadConfig } from "@/config/env";

export type DemoExecutionSource = "fixture" | "runners";

export type DemoScenarioId = "add_to_cart_pass" | "add_to_cart_both_fail" | "add_to_cart_divergent";

export interface DemoScenarioOption {
  scenarioId: DemoScenarioId;
  taskDefinitionId: string;
  name: string;
  goal: string;
  expectedOutcome: string;
  expectedChecks: string[];
  supportedModes: Array<"browser" | "webmcp">;
  runnable: boolean;
  notes: string;
}

export interface DemoConnectStatus {
  product: "agent-qa";
  phase: "demo";
  environmentKind: "reference_benchmark_fixture";
  displayName: string;
  storefrontUrl: string;
  reachable: boolean;
  browserAvailable: boolean;
  webmcpAvailable: boolean;
  readyToRun: boolean;
  sourceLabel: EvidenceSourceLabel;
  caveats: string[];
}

export interface DemoRunRequest {
  scenarioId?: DemoScenarioId;
  modes?: Array<"browser" | "webmcp">;
  executionSource?: DemoExecutionSource;
}

export interface DemoLaneResult {
  mode: "browser" | "webmcp";
  runnerStatus: string;
  evaluationVerdict: string;
  outcome: string;
  finalStateCorrectness: string;
  explanation: string;
  browserActionCount?: number;
  webmcpCapabilityCallCount?: number;
  evidenceRefs: Array<{ evidenceKind: string; id: string; summary?: string }>;
}

export interface DemoRunResult {
  auditId: string;
  taskAttemptId: string;
  scenarioId: DemoScenarioId;
  taskName: string;
  taskGoal: string;
  executionSource: DemoExecutionSource;
  sourceLabel: EvidenceSourceLabel;
  environment: {
    kind: "reference_benchmark_fixture";
    displayName: string;
    note: string;
  };
  status: "completed" | "failed";
  lanes: {
    browser?: DemoLaneResult;
    webmcp?: DemoLaneResult;
  };
  equivalence: {
    status: string;
    verdict: string;
    summary: string;
  };
  benchmark: {
    outcome: string;
    outcomeLabel: string;
    summary: string;
  };
  diagnoses: Array<{
    mode?: string;
    observed: string;
    impact: string;
    likelyCause: string;
    recommendation: string;
    confidence: string;
    ruleId: string;
  }>;
  readiness: {
    label: string;
    labelDisplay: string;
    provisionalScore?: number;
    statusLines: string[];
    validTaskCount: number;
    passedTaskCount: number;
    failedTaskCount: number;
    caveats: Array<{ code: string; message: string }>;
  };
  comparisonResultId: string;
  benchmarkResultId: string;
  evaluatedAt: string;
}

const EXPECTED_CART = {
  productId: "prod_demo_black_tshirt",
  variantId: "var_demo_black_medium",
  quantity: 1
};

const BENCHMARK_OUTCOME_LABELS: Record<string, string> = {
  browser_better: "Browser better",
  webmcp_better: "WebMCP better",
  equivalent_success: "Equivalent success",
  equivalent_failure: "Equivalent failure",
  mixed_or_tradeoff: "Mixed / tradeoff",
  inconclusive: "Inconclusive"
};

const READINESS_DISPLAY: Record<string, string> = {
  ready_under_tested_conditions: "Ready under tested conditions",
  partially_ready: "Partially ready",
  not_ready: "Not ready",
  insufficient_evidence: "Insufficient evidence"
};

export function listDemoScenarios(): DemoScenarioOption[] {
  return [
    {
      scenarioId: "add_to_cart_pass",
      taskDefinitionId: addToCartTaskDefinition.taskDefinitionId,
      name: addToCartTaskDefinition.name,
      goal: addToCartTaskDefinition.goal,
      expectedOutcome: "Both modes produce correct cart state",
      expectedChecks: ["Correct product", "Correct variant (Black / Medium)", "Correct quantity (1)"],
      supportedModes: ["browser", "webmcp"],
      runnable: true,
      notes: "Vertical-slice Commerce Core scenario used by M5–M10 gates."
    },
    {
      scenarioId: "add_to_cart_both_fail",
      taskDefinitionId: addToCartTaskDefinition.taskDefinitionId,
      name: "Add to cart — equivalent failure fixture",
      goal: addToCartTaskDefinition.goal,
      expectedOutcome: "Both modes fail with the same wrong cart state",
      expectedChecks: ["Demonstrates equivalent_failure + diagnosis"],
      supportedModes: ["browser", "webmcp"],
      runnable: true,
      notes: "Deterministic fixture path for diagnosis demo. Labeled fixture evidence."
    },
    {
      scenarioId: "add_to_cart_divergent",
      taskDefinitionId: addToCartTaskDefinition.taskDefinitionId,
      name: "Add to cart — divergent modes fixture",
      goal: addToCartTaskDefinition.goal,
      expectedOutcome: "Modes diverge → inconclusive benchmark (not a winner claim)",
      expectedChecks: ["Preserves not_equivalent → inconclusive"],
      supportedModes: ["browser", "webmcp"],
      runnable: true,
      notes: "Shows honest inconclusive handling when equivalence fails."
    }
  ];
}

export function getDemoConnectStatus(): DemoConnectStatus {
  const config = loadConfig();
  return {
    product: "agent-qa",
    phase: "demo",
    environmentKind: "reference_benchmark_fixture",
    displayName: "Agent QA Fixture Store",
    storefrontUrl: config.referenceStoreUrl,
    reachable: true,
    browserAvailable: true,
    webmcpAvailable: true,
    readyToRun: true,
    sourceLabel: "fixture",
    caveats: [
      "This is a controlled reference benchmark environment (local deterministic fixture storefront).",
      "It is not live Shopify production, arbitrary storefront onboarding, or a marketplace of agent providers.",
      "Configured AGENT_QA_REFERENCE_STORE_URL is recorded for audit context; execution uses the fixture runners."
    ]
  };
}

export async function runDemoAudit(request: DemoRunRequest = {}): Promise<DemoRunResult> {
  const scenarioId = request.scenarioId ?? "add_to_cart_pass";
  const modes = request.modes ?? ["browser", "webmcp"];
  const executionSource = request.executionSource ?? "fixture";

  if (!modes.includes("browser") || !modes.includes("webmcp")) {
    throw new Error("M11 demo vertical slice requires both Browser and WebMCP modes.");
  }

  const evaluatedAt = new Date().toISOString();
  const auditId = `audit_demo_${Date.now()}`;
  const taskAttemptId = `attempt_demo_${Date.now()}`;

  const { browserArtifact, webmcpArtifact, sourceLabel } =
    executionSource === "runners"
      ? await buildRunnerArtifacts(auditId, taskAttemptId, scenarioId)
      : buildFixtureArtifacts(auditId, taskAttemptId, scenarioId);

  return assembleDemoResult({
    auditId,
    taskAttemptId,
    scenarioId,
    executionSource,
    sourceLabel,
    browserArtifact,
    webmcpArtifact,
    evaluatedAt
  });
}

function addToCartScenario(): EvaluationScenarioContext {
  return {
    scenarioId: addToCartTaskDefinition.taskDefinitionId,
    taskDefinition: addToCartTaskDefinition,
    expectedFinalState: addToCartTaskDefinition.expectedState,
    evaluationExpectation: {
      expectedOutcome: "passed",
      finalStateCorrectness: "correct"
    },
    requiredEvidence: [
      { evidenceKind: "state_snapshot", description: "Post cart state", required: true }
    ],
    safetyBoundary: getMvpSafetyPolicy()
  };
}

function emptyCart(id: string, auditId: string, taskAttemptId: string): EnvironmentStateSnapshot {
  return {
    stateSnapshotId: id,
    auditId,
    taskAttemptId,
    runId: id,
    capturedAt: new Date().toISOString(),
    phase: "pre_run",
    targetRef: {
      targetKind: "shopify",
      displayName: "Agent QA Fixture Store",
      storefrontUrl: "http://127.0.0.1/"
    },
    cartState: { items: [] },
    certainty: "known",
    caveats: [],
    sourceLabel: "fixture"
  };
}

function cartSnapshot(
  id: string,
  auditId: string,
  taskAttemptId: string,
  items: Array<{ productId: string; variantId?: string; quantity: number }>
): EnvironmentStateSnapshot {
  return {
    ...emptyCart(id, auditId, taskAttemptId),
    phase: "post_run",
    cartState: { items },
    sourceLabel: "fixture"
  };
}

function runnerResult(
  mode: "browser" | "webmcp",
  runId: string,
  status: RunnerResult["runnerStatus"] = "completed"
): RunnerResult {
  return {
    runId,
    mode,
    runnerStatus: status,
    traceId: `trace_${runId}`,
    preStateSnapshotId: `pre_${runId}`,
    postStateSnapshotId: status === "completed" ? `post_${runId}` : undefined,
    evidenceRefs: [
      { evidenceKind: "trace_event", id: `trace_${runId}`, summary: `${mode} fixture trace` }
    ],
    caveats: [
      {
        code: "fixture_evidence",
        message: "Evidence source is fixture-labeled, not live production.",
        severity: "info"
      }
    ],
    browserActionCount: mode === "browser" ? 4 : undefined,
    webmcpCapabilityCallCount: mode === "webmcp" ? 2 : undefined
  };
}

function buildFixtureArtifacts(
  auditId: string,
  taskAttemptId: string,
  scenarioId: DemoScenarioId
): {
  browserArtifact: ComparisonExecutionArtifact;
  webmcpArtifact: ComparisonExecutionArtifact;
  sourceLabel: EvidenceSourceLabel;
} {
  const browserItems =
    scenarioId === "add_to_cart_pass"
      ? [EXPECTED_CART]
      : scenarioId === "add_to_cart_divergent"
        ? [EXPECTED_CART]
        : [{ productId: "prod_other", variantId: "var_other", quantity: 1 }];

  const webmcpItems =
    scenarioId === "add_to_cart_pass"
      ? [EXPECTED_CART]
      : scenarioId === "add_to_cart_divergent"
        ? [{ ...EXPECTED_CART, quantity: 9 }]
        : [{ productId: "prod_other", variantId: "var_other", quantity: 1 }];

  const browserRunId = `run_browser_${scenarioId}`;
  const webmcpRunId = `run_webmcp_${scenarioId}`;

  return {
    sourceLabel: "fixture",
    browserArtifact: {
      runnerResult: runnerResult("browser", browserRunId),
      scenarioId: addToCartTaskDefinition.taskDefinitionId,
      taskDefinitionVersion: addToCartTaskDefinition.version,
      preState: emptyCart(`pre_${browserRunId}`, auditId, taskAttemptId),
      postState: cartSnapshot(`post_${browserRunId}`, auditId, taskAttemptId, browserItems)
    },
    webmcpArtifact: {
      runnerResult: runnerResult("webmcp", webmcpRunId),
      scenarioId: addToCartTaskDefinition.taskDefinitionId,
      taskDefinitionVersion: addToCartTaskDefinition.version,
      preState: emptyCart(`pre_${webmcpRunId}`, auditId, taskAttemptId),
      postState: cartSnapshot(`post_${webmcpRunId}`, auditId, taskAttemptId, webmcpItems)
    }
  };
}

async function buildRunnerArtifacts(
  auditId: string,
  taskAttemptId: string,
  scenarioId: DemoScenarioId
): Promise<{
  browserArtifact: ComparisonExecutionArtifact;
  webmcpArtifact: ComparisonExecutionArtifact;
  sourceLabel: EvidenceSourceLabel;
}> {
  if (scenarioId !== "add_to_cart_pass") {
    // Live runners execute the happy-path vertical slice only; other demos use fixtures.
    return buildFixtureArtifacts(auditId, taskAttemptId, scenarioId);
  }

  const database = new AgentQaSqliteDatabase(":memory:");
  const traces = new SqliteTraceRepository(database);
  const evidence = new SqliteEvidenceRepository(database);
  const browserRunner = new BrowserRunner({ traces, evidence, headless: true });
  const webmcpRunner = new WebMcpRunner({ traces, evidence, headless: true });

  try {
    const browserResult = await browserRunner.runAddToCartVerticalSlice({
      auditId,
      taskAttemptId,
      runId: `run_browser_live_${Date.now()}`,
      sourceLabel: "fixture"
    });
    const webmcpResult = await webmcpRunner.runAddToCartVerticalSlice({
      auditId,
      taskAttemptId,
      runId: `run_webmcp_live_${Date.now()}`,
      sourceLabel: "fixture"
    });

    const browserPre = browserResult.preStateSnapshotId
      ? await evidence.getStateSnapshot(browserResult.preStateSnapshotId)
      : undefined;
    const browserPost = browserResult.postStateSnapshotId
      ? await evidence.getStateSnapshot(browserResult.postStateSnapshotId)
      : undefined;
    const webmcpPre = webmcpResult.preStateSnapshotId
      ? await evidence.getStateSnapshot(webmcpResult.preStateSnapshotId)
      : undefined;
    const webmcpPost = webmcpResult.postStateSnapshotId
      ? await evidence.getStateSnapshot(webmcpResult.postStateSnapshotId)
      : undefined;

    return {
      sourceLabel: "fixture",
      browserArtifact: {
        runnerResult: browserResult,
        scenarioId: addToCartTaskDefinition.taskDefinitionId,
        taskDefinitionVersion: addToCartTaskDefinition.version,
        preState: browserPre ?? undefined,
        postState: browserPost ?? undefined
      },
      webmcpArtifact: {
        runnerResult: webmcpResult,
        scenarioId: addToCartTaskDefinition.taskDefinitionId,
        taskDefinitionVersion: addToCartTaskDefinition.version,
        preState: webmcpPre ?? undefined,
        postState: webmcpPost ?? undefined
      }
    };
  } finally {
    await browserRunner.cleanup();
    await webmcpRunner.cleanup();
    database.close();
  }
}

function assembleDemoResult(args: {
  auditId: string;
  taskAttemptId: string;
  scenarioId: DemoScenarioId;
  executionSource: DemoExecutionSource;
  sourceLabel: EvidenceSourceLabel;
  browserArtifact: ComparisonExecutionArtifact;
  webmcpArtifact: ComparisonExecutionArtifact;
  evaluatedAt: string;
}): DemoRunResult {
  const {
    auditId,
    taskAttemptId,
    scenarioId,
    executionSource,
    sourceLabel,
    browserArtifact,
    webmcpArtifact,
    evaluatedAt
  } = args;

  const comparison: ComparisonResult = compareExecutions({
    left: browserArtifact,
    right: webmcpArtifact,
    taskAttemptId,
    comparedAt: evaluatedAt,
    comparisonResultId: `cmp_${auditId}`
  });

  const paired = evaluatePairedExecutions({
    scenario: addToCartScenario(),
    browser: browserArtifact,
    webmcp: webmcpArtifact,
    comparisonResult: comparison,
    evaluatedAt
  });

  const browserEval: EvaluationResult = {
    ...paired.browser,
    executionMode: "browser"
  };
  const webmcpEval: EvaluationResult = {
    ...paired.webmcp,
    executionMode: "webmcp"
  };

  const benchmark: BenchmarkComparisonResult = benchmarkTaskAttempt({
    comparison,
    browserEvaluation: browserEval,
    webmcpEvaluation: webmcpEval,
    comparedAt: evaluatedAt,
    benchmarkResultId: `bench_${auditId}`
  });

  const pairedDiagnosis = diagnosePairedExecutions({
    auditId,
    browserEvaluation: browserEval,
    webmcpEvaluation: webmcpEval,
    comparison,
    benchmark,
    diagnosedAt: evaluatedAt
  });

  const diagnoses: DiagnosisResult[] = [
    ...(pairedDiagnosis.browser ? [pairedDiagnosis.browser] : []),
    ...(pairedDiagnosis.webmcp ? [pairedDiagnosis.webmcp] : [])
  ];

  const readiness: ReadinessSummary = deriveReadinessSummary({
    auditId,
    evaluations: [browserEval, webmcpEval],
    benchmark,
    diagnoses,
    calculatedAt: evaluatedAt
  });

  const scenarioMeta = listDemoScenarios().find((s) => s.scenarioId === scenarioId)!;

  return {
    auditId,
    taskAttemptId,
    scenarioId,
    taskName: scenarioMeta.name,
    taskGoal: scenarioMeta.goal,
    executionSource,
    sourceLabel,
    environment: {
      kind: "reference_benchmark_fixture",
      displayName: "Agent QA Fixture Store",
      note: "Controlled reference benchmark environment — fixture-labeled evidence, not live production."
    },
    status: "completed",
    lanes: {
      browser: toLane(browserArtifact, browserEval),
      webmcp: toLane(webmcpArtifact, webmcpEval)
    },
    equivalence: {
      status: comparison.equivalenceStatus,
      verdict: comparison.verdict,
      summary: comparison.summary
    },
    benchmark: {
      outcome: benchmark.outcome,
      outcomeLabel: BENCHMARK_OUTCOME_LABELS[benchmark.outcome] ?? benchmark.outcome,
      summary: benchmark.summary
    },
    diagnoses: diagnoses.map((d) => ({
      mode: d.executionMode,
      observed: d.observed,
      impact: d.impact,
      likelyCause: d.likelyCause,
      recommendation: d.recommendation,
      confidence: d.confidence,
      ruleId: d.ruleId
    })),
    readiness: {
      label: readiness.label,
      labelDisplay: READINESS_DISPLAY[readiness.label] ?? readiness.label,
      ...(readiness.provisionalScore !== undefined
        ? { provisionalScore: readiness.provisionalScore }
        : {}),
      statusLines: readiness.statusLines,
      validTaskCount: readiness.validTaskCount,
      passedTaskCount: readiness.passedTaskCount,
      failedTaskCount: readiness.failedTaskCount,
      caveats: readiness.caveats.map((c) => ({ code: c.code, message: c.message }))
    },
    comparisonResultId: comparison.comparisonResultId,
    benchmarkResultId: benchmark.benchmarkResultId,
    evaluatedAt
  };
}

function toLane(
  artifact: ComparisonExecutionArtifact,
  evaluation: EvaluationResult
): DemoLaneResult {
  return {
    mode: artifact.runnerResult.mode,
    runnerStatus: artifact.runnerResult.runnerStatus,
    evaluationVerdict: evaluation.verdict,
    outcome: evaluation.outcome,
    finalStateCorrectness: evaluation.finalStateCorrectness,
    explanation: evaluation.explanation,
    browserActionCount: artifact.runnerResult.browserActionCount,
    webmcpCapabilityCallCount: artifact.runnerResult.webmcpCapabilityCallCount,
    evidenceRefs: evaluation.evidenceRefs
  };
}
