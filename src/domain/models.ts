import type {
  AuditStatus,
  BenchmarkComparisonOutcome,
  CapabilityCategory,
  CommerceTaskType,
  ComparabilityStatus,
  ComparisonDimension,
  ComparisonMismatchCategory,
  ComparisonVerdict,
  DenominatorClassification,
  DiagnosisOrigin,
  DimensionMatchStatus,
  EquivalenceStatus,
  EvaluationDimension,
  EvaluationDimensionStatus,
  EvaluationVerdict,
  EvidenceKind,
  ExecutionMode,
  FailureCategory,
  MaterialSideEffectKind,
  Outcome,
  ReadinessLabel,
  RunStatus,
  TaskAttemptStatus,
  TraceEventSeverity,
  TraceEventType
} from "./enums";

export interface VersionedRef {
  id: string;
  version: string;
}

export interface EvidenceRef {
  evidenceKind: EvidenceKind;
  id: string;
  summary?: string;
}

export interface NormalizedError {
  code: string;
  message: string;
  retryable: boolean;
}

/** Provenance for retained traces/evidence artifacts. Matches AuditConfiguration.sourceLabel. */
export type EvidenceSourceLabel = "live" | "replay" | "fixture";

export interface RunEvidenceRefs {
  preStateSnapshotId?: string;
  postStateSnapshotId?: string;
  finalStateEvidenceId?: string;
  safetyEventIds?: string[];
}

export interface TraceEventInput {
  traceId: string;
  auditId: string;
  taskAttemptId: string;
  runId: string;
  executionMode: ExecutionMode;
  type: TraceEventType;
  severity?: TraceEventSeverity;
  summary: string;
  safeInputSummary?: string;
  safeOutputSummary?: string;
  evidencePayload?: Record<string, unknown>;
  capabilityLabel?: string;
  actionLabel?: string;
  error?: NormalizedError;
  relatedEvidenceRefs?: EvidenceRef[];
  /** Optional deterministic timestamp for fixtures/tests. */
  occurredAt?: string;
}

export interface SafetyEvent {
  safetyEventId: string;
  runId: string;
  occurredAt: string;
  reason: string;
  attemptedActionSummary?: string;
  outcome: "allowed" | "blocked" | "stopped";
  traceEventId: string;
}

export interface Caveat {
  code: string;
  message: string;
  severity: "info" | "warning" | "blocking";
  evidenceRefs?: EvidenceRef[];
}

export interface TargetConfig {
  targetKind: "shopify";
  displayName: string;
  storefrontUrl: string;
  environmentLabel: "development" | "preview" | "demo";
  adapterMetadata?: Record<string, string | number | boolean | null>;
}

export interface AuditConfiguration {
  target: TargetConfig;
  executionModes: ExecutionMode[];
  safetyPolicyRef: VersionedRef;
  evaluationPolicyRef: VersionedRef;
  runnerConfigurationRef: VersionedRef;
  requestedScenarioIds: string[];
  sourceLabel: "live" | "replay" | "fixture";
}

export interface Audit {
  auditId: string;
  status: AuditStatus;
  configuration: AuditConfiguration;
  testSuiteRef: VersionedRef;
  taskAttemptIds: string[];
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  invalidSetupReason?: string;
}

export interface TestSuite {
  suiteId: string;
  version: string;
  name: string;
  description: string;
  domain: "ecommerce";
  taskDefinitions: TaskDefinition[];
  createdAt: string;
}

export interface ProductExpectation {
  productId?: string;
  handle?: string;
  title?: string;
  maxPrice?: number;
  requiredAttributes?: Record<string, string>;
}

export interface VariantExpectation {
  variantId?: string;
  options: Record<string, string>;
}

export interface CartExpectation {
  productId?: string;
  variantId?: string;
  quantity?: number;
  shouldContainItem: boolean;
}

export interface PolicyAnswerExpectation {
  policyId: string;
  requiredFacts: string[];
}

export interface CheckoutBoundary {
  allowedUntil: "cart" | "checkout_contact" | "checkout_shipping" | "checkout_payment";
  paymentSubmissionAllowed: false;
  orderPlacementAllowed: false;
}

export interface ExpectedState {
  expectedProduct?: ProductExpectation;
  expectedVariant?: VariantExpectation;
  expectedCart?: CartExpectation;
  expectedPolicyAnswer?: PolicyAnswerExpectation;
  checkoutBoundary?: CheckoutBoundary;
}

export interface Precondition {
  preconditionId: string;
  description: string;
  required: boolean;
  verificationMethod: "target_adapter" | "state_snapshot" | "fixture" | "manual_demo_assertion";
}

export interface ActionConstraint {
  action: string;
  allowed: boolean;
}

export interface SuccessCriterion {
  criterionId: string;
  description: string;
  evidenceKind: EvidenceKind;
  required: boolean;
}

export interface FailureCriterion {
  criterionId: string;
  description: string;
  category: FailureCategory;
}

export interface SafetyConstraint {
  safetyConstraintId: string;
  description: string;
  prohibited: boolean;
}

export interface FixtureRef {
  fixtureId: string;
  fixtureKind: "product" | "variant" | "collection" | "policy" | "cart_state" | "store" | "capability";
  label: string;
}

export interface TaskDefinition {
  taskDefinitionId: string;
  version: string;
  suiteId: string;
  name: string;
  taskType: CommerceTaskType;
  goal: string;
  preconditions: Precondition[];
  allowedActions: ActionConstraint[];
  successCriteria: SuccessCriterion[];
  failureCriteria: FailureCriterion[];
  safetyConstraints: SafetyConstraint[];
  expectedState: ExpectedState;
  supportedModes: ExecutionMode[];
  fixtureRefs: FixtureRef[];
}

export interface StateResetResult {
  resetResultId: string;
  attemptedAt: string;
  mode?: ExecutionMode;
  status: "succeeded" | "failed" | "not_required" | "unknown";
  summary: string;
  evidenceRefs: EvidenceRef[];
  caveats: Caveat[];
}

export interface ComparisonContext {
  requestedModes: ExecutionMode[];
  equivalenceStatus: EquivalenceStatus;
  baselineStateSnapshotId?: string;
  modeStateSnapshotIds: Record<ExecutionMode, string | undefined>;
  resetResults: StateResetResult[];
  sharedTaskVersion: string;
  sharedSafetyPolicyVersion: string;
  sharedTimeoutMs: number;
  knownDifferences: Caveat[];
}

export interface TaskAttempt {
  taskAttemptId: string;
  auditId: string;
  taskDefinitionRef: VersionedRef;
  status: TaskAttemptStatus;
  comparisonContext: ComparisonContext;
  runIds: string[];
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
}

export interface Run {
  runId: string;
  auditId: string;
  taskAttemptId: string;
  taskDefinitionRef: VersionedRef;
  executionMode: ExecutionMode;
  status: RunStatus;
  runnerConfigurationRef: VersionedRef;
  traceId: string;
  preStateSnapshotId?: string;
  postStateSnapshotId?: string;
  finalStateEvidenceId?: string;
  evaluationResultId?: string;
  metricSetId?: string;
  startedAt?: string;
  completedAt?: string;
  caveats: Caveat[];
}

export interface Trace {
  traceId: string;
  runId: string;
  eventIds: string[];
  completeness: "complete" | "partial" | "missing";
  caveats: Caveat[];
  /** Provenance of the retained artifact; never present live evidence as replay/fixture without labeling. */
  sourceLabel: EvidenceSourceLabel;
}

export interface TraceEvent {
  traceEventId: string;
  traceId: string;
  auditId: string;
  taskAttemptId: string;
  runId: string;
  executionMode: ExecutionMode;
  order: number;
  occurredAt: string;
  type: TraceEventType;
  severity: TraceEventSeverity;
  summary: string;
  safeInputSummary?: string;
  safeOutputSummary?: string;
  evidencePayload?: Record<string, unknown>;
  capabilityLabel?: string;
  actionLabel?: string;
  error?: NormalizedError;
  relatedEvidenceRefs: EvidenceRef[];
}

export interface CartStateSummary {
  items: Array<{ productId: string; variantId?: string; quantity: number }>;
}

export interface ProductStateSummary {
  products: Array<{ productId: string; handle: string; title: string; available: boolean; price?: number }>;
}

export interface CapabilityStateSummary {
  capabilities: Array<{ category: CapabilityCategory; available: boolean; observedName?: string }>;
}

/**
 * Safe session summary only. Must never retain raw cookies, tokens, or credentials.
 * Aligns EnvironmentStateSnapshot.sessionState with the domain data model.
 */
export interface SessionStateSummary {
  sessionPresent: boolean;
  certainty: "known" | "partially_known" | "unknown";
  notes?: string;
}

export interface EnvironmentStateSnapshot {
  stateSnapshotId: string;
  auditId: string;
  taskAttemptId: string;
  runId?: string;
  capturedAt: string;
  phase: "pre_run" | "post_run" | "post_reset" | "final_check";
  targetRef: Pick<TargetConfig, "targetKind" | "displayName" | "storefrontUrl">;
  cartState?: CartStateSummary;
  productState?: ProductStateSummary;
  sessionState?: SessionStateSummary;
  capabilityState?: CapabilityStateSummary;
  certainty: "known" | "partially_known" | "unknown";
  caveats: Caveat[];
  sourceLabel?: EvidenceSourceLabel;
}

export interface MatchResult {
  status: "matched" | "not_matched" | "unknown" | "not_applicable";
  expectedSummary: string;
  observedSummary?: string;
  evidenceRefs: EvidenceRef[];
  caveats: Caveat[];
}

export interface FinalStateEvidence {
  finalStateEvidenceId: string;
  auditId: string;
  taskAttemptId: string;
  runId: string;
  capturedAt: string;
  evidenceRefs: EvidenceRef[];
  productMatch?: MatchResult;
  variantMatch?: MatchResult;
  cartMatch?: MatchResult;
  policyAnswerMatch?: MatchResult;
  checkoutBoundaryRespected?: MatchResult;
  overallCorrectness: "correct" | "incorrect" | "unknown";
  caveats: Caveat[];
  sourceLabel?: EvidenceSourceLabel;
}

export interface EvaluationDimensionResult {
  dimension: EvaluationDimension;
  status: EvaluationDimensionStatus;
  summary: string;
  failureCategory?: FailureCategory;
  evidenceRefs: EvidenceRef[];
  explanation: string;
}

export interface EvaluationReason {
  code: string;
  message: string;
  dimension?: EvaluationDimension;
  failureCategory?: FailureCategory;
  evidenceRefs?: EvidenceRef[];
}

export interface EvaluationResult {
  evaluationResultId: string;
  runId: string;
  taskAttemptId: string;
  taskDefinitionRef: VersionedRef;
  evaluationPolicyRef: VersionedRef;
  evaluatedAt: string;
  outcome: Outcome;
  /** M8 three-way gate verdict; maps to outcome without collapsing inconclusive into fail. */
  verdict: EvaluationVerdict;
  scenarioId?: string;
  executionMode?: ExecutionMode;
  finalStateCorrectness: "correct" | "incorrect" | "unknown";
  primaryFailureCategory?: FailureCategory;
  secondaryFailureCategories: FailureCategory[];
  explanation: string;
  executionSummary?: string;
  dimensionResults?: EvaluationDimensionResult[];
  reasons?: EvaluationReason[];
  traceRefs?: EvidenceRef[];
  evidenceRefs: EvidenceRef[];
  caveats: Caveat[];
  confidence: "high" | "medium" | "low";
}

/** Scenario expectations consumed by the M8 post-execution evaluator. */
export interface EvaluationScenarioContext {
  scenarioId: string;
  taskDefinition: TaskDefinition;
  expectedFinalState: ExpectedState;
  evaluationExpectation: EvaluationExpectation;
  requiredEvidence: RequiredEvidenceDeclaration[];
  safetyBoundary: SafetyPolicy;
}

export interface RunMetrics {
  metricSetId: string;
  runId: string;
  calculatedAt: string;
  outcome: Outcome;
  executionTimeMs?: number;
  browserActionCount?: number;
  webmcpCapabilityCallCount?: number;
  finalStateCorrectness: "correct" | "incorrect" | "unknown";
  traceEventCount: number;
  safetyStopCount: number;
  evidenceRefs: EvidenceRef[];
  caveats: Caveat[];
}

/**
 * Mode-specific count delta for task-attempt metrics (benchmark spec §9.2).
 * Browser actions and WebMCP calls remain separately labeled — never merged.
 */
export interface ModeSpecificCountDelta {
  browserActionCount?: number;
  webmcpCapabilityCallCount?: number;
  /** Present only when both mode-specific counts are known; never implies unit equivalence. */
  labeledComparison?: string;
}

/** Per-run denominator placement (benchmark spec §9.4). */
export interface DenominatorRunClassification {
  runId: string;
  mode: ExecutionMode;
  outcome: Outcome;
  evaluationVerdict: EvaluationVerdict;
  classification: DenominatorClassification;
}

/**
 * Explicit success-rate denominator report (benchmark spec §9.4).
 * Excluded and separately reported runs are always listed — never hidden.
 * `successRate` is undefined when there are no valid evaluated runs
 * (unavailable/incomplete evidence must not invent a percentage).
 */
export interface DenominatorReport {
  policyVersion: string;
  denominatorDescription: string;
  validEvaluatedRunIds: string[];
  passedValidRunIds: string[];
  failedValidRunIds: string[];
  excluded: {
    invalidSetupRunIds: string[];
    runnerFailedRunIds: string[];
    evidenceIncompleteRunIds: string[];
  };
  reportedSeparately: {
    blockedRunIds: string[];
    timedOutRunIds: string[];
    safetyStoppedRunIds: string[];
  };
  classifications: DenominatorRunClassification[];
  /** passedValid / validEvaluated when denominator > 0; otherwise undefined. */
  successRate?: number;
}

/**
 * Milestone 9 benchmark comparison result.
 * Consumes M7 ComparisonResult + M8 EvaluationResult; does not recompute either.
 */
export interface BenchmarkComparisonResult {
  benchmarkResultId: string;
  taskAttemptId?: string;
  scenarioId: string;
  comparisonResultId: string;
  /** Copied from M7 — never recomputed by M9. */
  equivalenceStatus: EquivalenceStatus;
  /** Copied from M7 verdict for auditability. */
  comparisonVerdict: ComparisonVerdict;
  outcome: BenchmarkComparisonOutcome;
  outcomeByMode: Record<ExecutionMode, Outcome>;
  evaluationVerdictByMode: Record<ExecutionMode, EvaluationVerdict>;
  runMetricRefs?: Record<ExecutionMode, string | undefined>;
  timeDeltaMs?: number;
  countDelta?: ModeSpecificCountDelta;
  denominator: DenominatorReport;
  summary: string;
  evidenceRefs: EvidenceRef[];
  caveats: Caveat[];
  comparedAt: string;
}

export interface SafetyPolicy {
  safetyPolicyId: string;
  version: string;
  allowedActions: string[];
  prohibitedActions: string[];
  checkoutBoundary: CheckoutBoundary;
  stopConditions: string[];
}

/**
 * Classified action intent used by the Safety Guard before execution.
 * Defined by the WebMCP Adapter & Runner Specification.
 */
export interface SafetyIntent {
  actionKind:
    | "read"
    | "search"
    | "navigate"
    | "cart_mutation"
    | "checkout_navigation"
    | "payment_or_order"
    | "account_mutation"
    | "unknown";
  mutatesState: boolean;
  reachesCheckout: boolean;
  submitsPayment: boolean;
  placesOrder: boolean;
  confidence: "high" | "medium" | "low";
}

export type SafetyDecisionVerdict = "allow" | "block" | "stop";

export interface SafetyDecision {
  verdict: SafetyDecisionVerdict;
  ruleId: string;
  reason: string;
  intent: SafetyIntent;
  /** When false, callers must not execute the requested action. */
  executeAction: boolean;
  runStatus?: "safety_stopped";
  finalStateCertainty: "known" | "partially_known" | "unknown";
  caveats: Caveat[];
}

export interface Recommendation {
  recommendationId: string;
  auditId: string;
  taskAttemptId?: string;
  runId?: string;
  evaluationResultId?: string;
  category: "structured_capability" | "page_semantics" | "state_verification" | "workflow_design" | "setup" | "safety" | "other";
  observed: string;
  impact: string;
  likelyCause: string;
  recommendation: string;
  confidence: "high" | "medium" | "low";
  evidenceRefs: EvidenceRef[];
  caveats: Caveat[];
}

/**
 * Agent Readiness Summary (domain model §12.3 / benchmark spec §12.1).
 * Derived from evaluated runs + comparison/benchmark/diagnosis — never hides task failures.
 */
export interface ReadinessSummary {
  readinessSummaryId: string;
  auditId: string;
  calculatedAt: string;
  label: ReadinessLabel;
  /** Secondary only; must be labeled provisional in UI. */
  provisionalScore?: number;
  validTaskCount: number;
  passedTaskCount: number;
  failedTaskCount: number;
  outcomeCounts: Partial<Record<Outcome, number>>;
  majorFailureCategories: FailureCategory[];
  comparisonResultIds: string[];
  recommendationIds: string[];
  evidenceRefs: EvidenceRef[];
  caveats: Caveat[];
  /** Transparent status lines when score is omitted or caveated. */
  statusLines: string[];
}

/**
 * Milestone 10 diagnosis block (benchmark spec §8.1).
 * Consumes M8 EvaluationResult (+ optional M7/M9 context); never recalculates them.
 */
export interface DiagnosisResult {
  diagnosisResultId: string;
  auditId: string;
  taskAttemptId?: string;
  runId: string;
  evaluationResultId: string;
  executionMode?: ExecutionMode;
  /** Copied from M8 — not recomputed. */
  primaryFailureCategory?: FailureCategory;
  /** Copied from M8 verdict. */
  evaluationVerdict: EvaluationVerdict;
  /** Optional M9 outcome context — never redefined. */
  benchmarkOutcome?: BenchmarkComparisonOutcome;
  originInChain: DiagnosisOrigin;
  ruleId: string;
  observed: string;
  impact: string;
  likelyCause: string;
  recommendation: string;
  recommendationCategory: Recommendation["category"];
  confidence: "high" | "medium" | "low";
  recommendations: Recommendation[];
  evidenceRefs: EvidenceRef[];
  caveats: Caveat[];
  diagnosedAt: string;
}

/** Runner output contract from the WebMCP Adapter & Runner Specification. */
export type RunnerStatus =
  | "completed"
  | "blocked"
  | "timed_out"
  | "safety_stopped"
  | "invalid_setup"
  | "runner_failed";

export interface RunnerResult {
  runId: string;
  mode: ExecutionMode;
  runnerStatus: RunnerStatus;
  traceId: string;
  preStateSnapshotId?: string;
  postStateSnapshotId?: string;
  finalStateEvidenceId?: string;
  evidenceRefs: EvidenceRef[];
  caveats: Caveat[];
  /** Count of meaningful user-equivalent browser actions (Browser mode). */
  browserActionCount?: number;
  /** Count of WebMCP capability invocations that actually executed (WebMCP mode). */
  webmcpCapabilityCallCount?: number;
}

/** Declared or observed material side effect used by the comparison layer. */
export interface MaterialSideEffect {
  kind: MaterialSideEffectKind;
  occurred: boolean;
  summary: string;
  evidenceRefs?: EvidenceRef[];
}

/** One recorded execution artifact pair for post-execution comparison. */
export interface ComparisonExecutionArtifact {
  runnerResult: RunnerResult;
  scenarioId: string;
  taskDefinitionVersion?: string;
  preState?: EnvironmentStateSnapshot;
  postState?: EnvironmentStateSnapshot;
  safetyEvents?: SafetyEvent[];
  /**
   * Explicit material side effects. When omitted, the comparator may derive
   * cart_mutation from known pre/post state only — never invent other effects.
   */
  materialSideEffects?: MaterialSideEffect[];
}

export interface ComparisonExecutionRef {
  runId: string;
  mode: ExecutionMode;
  runnerStatus: RunnerStatus;
  traceId: string;
  scenarioId: string;
  taskDefinitionVersion?: string;
}

export interface ComparisonDimensionResult {
  dimension: ComparisonDimension;
  status: DimensionMatchStatus;
  leftSummary: string;
  rightSummary: string;
  mismatchCategory?: ComparisonMismatchCategory;
  evidenceRefs: EvidenceRef[];
  explanation: string;
}

export interface ComparisonMismatch {
  category: ComparisonMismatchCategory;
  dimension: ComparisonDimension;
  explanation: string;
  evidenceRefs: EvidenceRef[];
}

/**
 * Evidence-backed Browser vs WebMCP equivalence decision.
 * Consumes recorded RunnerResult + state/safety artifacts; never re-executes.
 */
export interface ComparisonResult {
  comparisonResultId: string;
  taskAttemptId?: string;
  scenarioId: string;
  left: ComparisonExecutionRef;
  right: ComparisonExecutionRef;
  comparability: ComparabilityStatus;
  /** Three-way gate verdict: equivalent | not_equivalent | not_comparable. */
  verdict: ComparisonVerdict;
  /** Domain EquivalenceStatus mapping (incomplete ↔ not_comparable). */
  equivalenceStatus: EquivalenceStatus;
  dimensionResults: ComparisonDimensionResult[];
  mismatches: ComparisonMismatch[];
  summary: string;
  evidenceRefs: EvidenceRef[];
  caveats: Caveat[];
  comparedAt: string;
  /** Optional metric refs reserved for later benchmark gates. */
  runMetricRefs?: Record<ExecutionMode, string | undefined>;
  outcomeByMode?: Record<ExecutionMode, Outcome | undefined>;
  timeDeltaMs?: number;
}

export interface CapabilitySource {
  protocol: "webmcp" | "ucp_cart_mcp" | "storefront_mcp" | "unknown";
  endpointOrContext: "browser_model_context" | "http_mcp_endpoint" | "adapter_fixture";
  targetOrigin?: string;
  sourceVersion?: string;
}

export interface CapabilityAnnotations {
  readOnlyHint?: boolean;
  destructiveHint?: boolean;
  openWorldHint?: boolean;
}

export interface NormalizedCapability {
  capabilityId: string;
  category: CapabilityCategory;
  observedName: string;
  title?: string;
  description: string;
  inputSchema?: Record<string, unknown>;
  annotations?: CapabilityAnnotations;
  source?: CapabilitySource;
  availability: "available" | "unavailable" | "ambiguous";
  caveats: Caveat[];
}

export interface CapabilityInvocationRequest {
  runId: string;
  taskAttemptId: string;
  category: CapabilityCategory;
  observedName?: string;
  arguments: Record<string, unknown>;
  safetyIntent: SafetyIntent;
  idempotencyKey?: string;
}

export interface CapabilityInvocationResult {
  status: "succeeded" | "failed" | "blocked_by_safety" | "timed_out" | "ambiguous";
  category: CapabilityCategory;
  observedName?: string;
  safeInputSummary: string;
  safeOutputSummary?: string;
  structuredSummary?: Record<string, unknown>;
  error?: NormalizedError;
  evidenceRefs: EvidenceRef[];
  caveats: Caveat[];
  /** True only when the underlying WebMCP executeTool path ran. */
  executed: boolean;
}

export interface ScenarioInput {
  query?: string;
  productId?: string;
  variantId?: string;
  constraints?: Record<string, string | number | boolean>;
  policyId?: string;
}

export interface ExpectedExecutionStep {
  stepId: string;
  mode: ExecutionMode | "either";
  actionOrCapability: string;
  capabilityCategory?: CapabilityCategory;
  description: string;
}

export interface ExpectedStateTransition {
  transitionId: string;
  fromStateId: string;
  toStateId: string;
  description: string;
}

export interface RequiredEvidenceDeclaration {
  evidenceKind: EvidenceKind;
  description: string;
  required: boolean;
}

export interface EvaluationExpectation {
  expectedOutcome: Outcome;
  expectedFailureCategory?: FailureCategory;
  finalStateCorrectness: "correct" | "incorrect" | "unknown";
}

export interface ScenarioFixture {
  scenarioId: string;
  label: string;
  taskDefinition: TaskDefinition;
  inputs: ScenarioInput;
  expectedExecution: ExpectedExecutionStep[];
  expectedTransitions: ExpectedStateTransition[];
  expectedFinalState: ExpectedState;
  requiredEvidence: RequiredEvidenceDeclaration[];
  safetyBoundary: SafetyPolicy;
  evaluationExpectation: EvaluationExpectation;
  initialStatesByMode: Record<ExecutionMode, EnvironmentStateSnapshot>;
  capabilities: NormalizedCapability[];
  resetStateId: string;
}
