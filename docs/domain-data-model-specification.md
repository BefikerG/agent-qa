# Agent QA — Domain / Data Model Specification

**Document status:** Draft v0.1 — Hackathon MVP
**Product:** Agent QA
**Primary sources:** `docs/agent-qa-prd.md`, `docs/ux-user-journey-spec.md`, `docs/functional-requirements-acceptance-criteria.md`, `docs/technical-architecture-specification.md`
**Primary domain:** Ecommerce
**Initial reference environment:** Shopify development store
**Initial agent interface:** WebMCP
**Challenge:** OpenAI WebMCP Challenge 2026
**North-star question:** Can an AI agent reliably accomplish the user's goal?

---

## 1. Purpose

This document defines the Agent QA domain vocabulary and evidence-centered data model for the hackathon MVP.

It specifies the entities, relationships, identifiers, lifecycle states, trace event structure, evaluation result structure, metric objects, failure taxonomy, recommendation model, safety evidence, sensitive-data rules, and repository contracts that later implementation artifacts must use.

This is not a UI-shaped schema. The domain model represents what Agent QA intended to test, what actually happened, what evidence was collected, and how the system evaluated that evidence.

---

## 2. Core Modeling Principles

1. **Intent is separate from execution.**
   `TaskDefinition` describes what should be tested. `TaskAttempt` groups one controlled attempt to test it. `Run` records one concrete execution under one mode.

2. **Evidence precedes evaluation.**
   Trace events, state snapshots, runner statuses, safety events, and final-state evidence are collected before evaluation assigns outcomes.

3. **Evaluation references evidence.**
   `EvaluationResult` stores outcome decisions and evidence references. It must not duplicate full trace or state payloads.

4. **Derived results are recalculable.**
   Metrics, comparisons, readiness summaries, and recommendation summaries can be stored for convenience, but their source should remain persisted evidence.

5. **Execution modes are peers.**
   Browser and WebMCP are two values of the same `ExecutionMode` concept.

6. **Adapters own protocol details.**
   Shopify, WebMCP, and UCP-specific details appear as adapter metadata or observed capability labels, not as core domain requirements.

7. **Safety is first-class evidence.**
   Safety policies, safety checks, and safety stops are modeled explicitly.

8. **Sensitive data is excluded by default.**
   Domain records must not contain credentials, payment data, secrets, or unnecessary customer data.

---

## 3. Entity Relationship Overview

```text
Audit
├── AuditConfiguration
├── TestSuite
│   └── TaskDefinition[]
└── TaskAttempt[]
    ├── TaskDefinition reference
    ├── ComparisonContext
    └── Run[]
        ├── ExecutionMode
        ├── EnvironmentStateSnapshot[]
        ├── Trace
        │   └── TraceEvent[]
        ├── FinalStateEvidence
        ├── EvaluationResult
        ├── Metrics
        ├── FailureClassification[]
        └── Recommendation[]
```

### 3.1 Critical distinction

| Concept | Meaning | Example |
|---|---|---|
| `TaskDefinition` | What Agent QA intends to test. | "Add the black medium shirt to cart." |
| `TaskAttempt` | One controlled attempt group for a task definition. | Attempt #1 for that task with Browser + WebMCP runs. |
| `Run` | One concrete execution under one mode. | Browser run for Attempt #1. |

This distinction allows:

```text
TaskDefinition
└── TaskAttempt #1
    ├── Browser Run
    └── WebMCP Run
└── TaskAttempt #2
    ├── Browser Run
    └── WebMCP Run
```

Repeatability and reliability must be modeled through multiple attempts/runs, not by mutating a single task definition.

---

## 4. Identifiers and Versioning

### 4.1 Identifier rules

All persisted domain entities must have stable IDs.

Recommended ID style:

- `auditId`
- `suiteId`
- `taskDefinitionId`
- `taskAttemptId`
- `runId`
- `traceEventId`
- `stateSnapshotId`
- `evaluationResultId`
- `recommendationId`

IDs should be opaque strings. UI labels must not depend on ID format.

### 4.2 Version rules

Versioned records:

- `TaskDefinition`
- `TestSuite`
- `SafetyPolicy`
- `EvaluationPolicy`
- `RunnerConfiguration`

Runs and evaluations must reference the versions used at execution time so old evidence can be interpreted later even if definitions evolve.

---

## 5. Lifecycle and Taxonomy Enums

### 5.1 ExecutionMode

```ts
type ExecutionMode = "browser" | "webmcp";
```

### 5.2 AuditStatus

```ts
type AuditStatus =
  | "draft"
  | "ready"
  | "running"
  | "completed"
  | "completed_with_issues"
  | "failed"
  | "invalid_setup";
```

### 5.3 TaskAttemptStatus

```ts
type TaskAttemptStatus =
  | "pending"
  | "preparing"
  | "running"
  | "evaluating"
  | "completed"
  | "completed_with_issues"
  | "invalid_setup";
```

### 5.4 RunStatus

```ts
type RunStatus =
  | "queued"
  | "preparing"
  | "running"
  | "evaluating"
  | "passed"
  | "failed"
  | "blocked"
  | "timed_out"
  | "safety_stopped"
  | "invalid_setup"
  | "runner_failed";
```

### 5.5 Outcome

```ts
type Outcome =
  | "passed"
  | "failed"
  | "blocked"
  | "timed_out"
  | "safety_stopped"
  | "invalid_setup"
  | "runner_failed";
```

### 5.6 EquivalenceStatus

```ts
type EquivalenceStatus =
  | "equivalent"
  | "equivalent_with_caveats"
  | "not_equivalent"
  | "incomplete";
```

### 5.7 TraceEventSeverity

```ts
type TraceEventSeverity = "debug" | "info" | "warning" | "error" | "critical";
```

### 5.8 TraceEventType

```ts
type TraceEventType =
  | "audit.created"
  | "task.prepared"
  | "preconditions.checked"
  | "runner.started"
  | "browser.action"
  | "capability.resolved"
  | "capability.invoked"
  | "result.observed"
  | "state.checked"
  | "failure.detected"
  | "safety.triggered"
  | "timeout.triggered"
  | "evaluation.started"
  | "evaluation.completed"
  | "run.completed";
```

### 5.9 FailureCategory

```ts
type FailureCategory =
  | "product_discovery"
  | "constraint_interpretation"
  | "product_details"
  | "variant_selection"
  | "cart_state"
  | "navigation"
  | "capability_invocation"
  | "capability_result_interpretation"
  | "final_state_correctness"
  | "timeout"
  | "safety_boundary"
  | "invalid_setup"
  | "runner_failure"
  | "unknown"
  | "insufficient_evidence";
```

### 5.10 EvidenceKind

```ts
type EvidenceKind =
  | "trace_event"
  | "state_snapshot"
  | "final_state_evidence"
  | "runner_status"
  | "safety_event"
  | "setup_result"
  | "capability_result";
```

---

## 6. Core Entity Models

TypeScript-style shapes below define domain contracts, not final implementation files.

### 6.1 Audit

An `Audit` is one configured evaluation session against a target environment and suite.

```ts
interface Audit {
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
```

Ownership:

- Owns audit configuration.
- References a test suite version.
- Owns task attempts.

Mutability:

- `status`, timestamps, and `taskAttemptIds` may change during execution.
- `configuration` should be immutable after the audit starts.

### 6.2 AuditConfiguration

`AuditConfiguration` captures the tested environment and execution settings.

```ts
interface AuditConfiguration {
  target: TargetConfig;
  executionModes: ExecutionMode[];
  safetyPolicyRef: VersionedRef;
  evaluationPolicyRef: VersionedRef;
  runnerConfigurationRef: VersionedRef;
  requestedScenarioIds: string[];
  sourceLabel: "live" | "replay" | "fixture";
}
```

Rules:

- Must include `browser` and `webmcp` for a comparison audit.
- Must identify whether results come from live execution, replayed evidence, or fixtures.
- Must not contain secrets.

### 6.3 TargetConfig

`TargetConfig` identifies the reference environment without leaking sensitive implementation details.

```ts
interface TargetConfig {
  targetKind: "shopify";
  displayName: string;
  storefrontUrl: string;
  environmentLabel: "development" | "preview" | "demo";
  adapterMetadata?: SafeMetadata;
}
```

Rules:

- `adapterMetadata` may include non-sensitive adapter hints.
- Credentials and private admin tokens are prohibited.

### 6.4 TestSuite

`TestSuite` groups task definitions.

```ts
interface TestSuite {
  suiteId: string;
  version: string;
  name: string;
  description: string;
  domain: "ecommerce";
  taskDefinitions: TaskDefinition[];
  createdAt: string;
}
```

MVP suite:

- `Commerce Core`

### 6.5 TaskDefinition

`TaskDefinition` describes what Agent QA intends to test.

```ts
interface TaskDefinition {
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
```

Rules:

- Defines intent and criteria only.
- Must not store observed run data.
- Must not require fixed Shopify tool names.
- May reference fixtures such as expected product, variant, or policy content.

### 6.6 TaskAttempt

`TaskAttempt` represents one controlled attempt group for a task definition.

```ts
interface TaskAttempt {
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
```

Rules:

- Groups peer runs that should be compared.
- Contains Browser and WebMCP runs for the MVP comparison path.
- Multiple task attempts support repeatability without changing the task definition.

### 6.7 Run

`Run` is one concrete execution under one execution mode.

```ts
interface Run {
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
```

Rules:

- Evidence-centered: references trace, snapshots, final-state evidence, and evaluation.
- Must not collapse the run into only status/time/count/failure reason.
- Must have exactly one execution mode.
- Must preserve caveats that affect interpretation.

---

## 7. Scenario and Criteria Models

### 7.1 CommerceTaskType

```ts
type CommerceTaskType =
  | "product_search"
  | "constraint_search"
  | "product_details"
  | "variant_selection"
  | "comparison"
  | "add_to_cart"
  | "modify_cart"
  | "remove_from_cart"
  | "store_policy_lookup"
  | "checkout_preparation";
```

### 7.2 Preconditions

```ts
interface Precondition {
  preconditionId: string;
  description: string;
  required: boolean;
  verificationMethod: "target_adapter" | "state_snapshot" | "fixture" | "manual_demo_assertion";
}
```

### 7.3 Success criteria

```ts
interface SuccessCriterion {
  criterionId: string;
  description: string;
  evidenceKind: EvidenceKind;
  required: boolean;
}
```

### 7.4 Failure criteria

```ts
interface FailureCriterion {
  criterionId: string;
  description: string;
  category: FailureCategory;
}
```

### 7.5 Expected state

```ts
interface ExpectedState {
  expectedProduct?: ProductExpectation;
  expectedVariant?: VariantExpectation;
  expectedCart?: CartExpectation;
  expectedPolicyAnswer?: PolicyAnswerExpectation;
  checkoutBoundary?: CheckoutBoundary;
}
```

These are expectations for evaluation, not observed state.

---

## 8. Environment State and Equivalence

### 8.1 EnvironmentStateSnapshot

`EnvironmentStateSnapshot` records relevant state before or after a run.

```ts
interface EnvironmentStateSnapshot {
  stateSnapshotId: string;
  auditId: string;
  taskAttemptId: string;
  runId?: string;
  capturedAt: string;
  phase: "pre_run" | "post_run" | "post_reset" | "final_check";
  targetRef: TargetRef;
  cartState?: CartStateSummary;
  productState?: ProductStateSummary;
  sessionState?: SessionStateSummary;
  capabilityState?: CapabilityStateSummary;
  certainty: "known" | "partially_known" | "unknown";
  caveats: Caveat[];
}
```

Rules:

- Stores summaries needed for fairness and evaluation.
- Must not store payment data, credentials, or unnecessary customer data.
- Unknown state must be explicit.

### 8.2 ComparisonContext

`ComparisonContext` records whether peer runs can be compared fairly.

```ts
interface ComparisonContext {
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
```

Rules:

- `equivalent` means the system has enough evidence to compare without material caveats.
- `equivalent_with_caveats` means comparison is useful but qualified.
- `not_equivalent` means A/B claims must not be made.
- `incomplete` means one or more required runs did not produce enough evidence.

### 8.3 StateResetResult

```ts
interface StateResetResult {
  resetResultId: string;
  attemptedAt: string;
  mode?: ExecutionMode;
  status: "succeeded" | "failed" | "not_required" | "unknown";
  summary: string;
  evidenceRefs: EvidenceRef[];
  caveats: Caveat[];
}
```

---

## 9. Trace and Evidence Model

### 9.1 Trace

```ts
interface Trace {
  traceId: string;
  runId: string;
  eventIds: string[];
  completeness: "complete" | "partial" | "missing";
  caveats: Caveat[];
}
```

### 9.2 TraceEvent

`TraceEvent` is the extensible evidence primitive.

```ts
interface TraceEvent {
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
  safeInputSummary?: SafeSummary;
  safeOutputSummary?: SafeSummary;
  evidencePayload?: SafeEvidencePayload;
  capabilityLabel?: string;
  actionLabel?: string;
  error?: NormalizedError;
  relatedEvidenceRefs: EvidenceRef[];
}
```

Rules:

- `order` is append-only within a trace.
- `summary` is required and human-readable.
- `evidencePayload` is optional, safe, and extensible.
- Browser actions and WebMCP capability events share the same event primitive.
- Raw protocol/browser data may appear only after sanitization.

### 9.3 EvidenceRef

```ts
interface EvidenceRef {
  evidenceKind: EvidenceKind;
  id: string;
  summary?: string;
}
```

Rules:

- Evaluation, classifications, recommendations, and metrics should reference evidence through `EvidenceRef`.
- Evidence references prevent duplicated trace/state payloads.

---

## 10. Final-State Evidence

### 10.1 FinalStateEvidence

```ts
interface FinalStateEvidence {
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
}
```

Rules:

- Captures evaluator-ready final evidence.
- References trace/state evidence instead of duplicating it.
- `overallCorrectness` may be `unknown`; unknown correctness must not silently pass.

### 10.2 MatchResult

```ts
interface MatchResult {
  status: "matched" | "not_matched" | "unknown" | "not_applicable";
  expectedSummary: string;
  observedSummary?: string;
  evidenceRefs: EvidenceRef[];
  caveats: Caveat[];
}
```

---

## 11. Evaluation Model

### 11.1 EvaluationResult

`EvaluationResult` is the system's decision about a run after reviewing evidence.

```ts
interface EvaluationResult {
  evaluationResultId: string;
  runId: string;
  taskAttemptId: string;
  taskDefinitionRef: VersionedRef;
  evaluationPolicyRef: VersionedRef;
  evaluatedAt: string;
  outcome: Outcome;
  finalStateCorrectness: "correct" | "incorrect" | "unknown";
  primaryFailureCategory?: FailureCategory;
  secondaryFailureCategories: FailureCategory[];
  explanation: string;
  evidenceRefs: EvidenceRef[];
  caveats: Caveat[];
  confidence: "high" | "medium" | "low";
}
```

Rules:

- Must reference evidence through `evidenceRefs`.
- Must not duplicate full trace events or state snapshots.
- Must assign exactly one `outcome`.
- Must distinguish outcome from final-state correctness.

### 11.2 FailureClassification

```ts
interface FailureClassification {
  failureClassificationId: string;
  runId: string;
  evaluationResultId: string;
  category: FailureCategory;
  isPrimary: boolean;
  observedEvidenceRefs: EvidenceRef[];
  explanation: string;
  confidence: "high" | "medium" | "low";
}
```

Rules:

- May include multiple classifications per run.
- Primary category should explain the terminal outcome.
- `unknown` and `insufficient_evidence` are valid honest classifications.

---

## 12. Metrics and Derived Results

### 12.1 RunMetrics

```ts
interface RunMetrics {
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
```

Rules:

- Browser action counts and WebMCP capability-call counts are separate fields.
- Missing values should be absent or explicit, not zeroed.
- Metrics can be recalculated from trace and evaluation evidence.

### 12.2 ComparisonResult

```ts
interface ComparisonResult {
  comparisonResultId: string;
  taskAttemptId: string;
  equivalenceStatus: EquivalenceStatus;
  runMetricRefs: Record<ExecutionMode, string | undefined>;
  outcomeByMode: Record<ExecutionMode, Outcome | undefined>;
  timeDeltaMs?: number;
  countDelta?: CountDelta;
  summary: string;
  evidenceRefs: EvidenceRef[];
  caveats: Caveat[];
}
```

Rules:

- Must support Browser wins, WebMCP wins, both pass, both fail, and incomplete comparison.
- Must not combine browser actions and WebMCP calls into an unlabeled generic action count.

### 12.3 ReadinessSummary

```ts
interface ReadinessSummary {
  readinessSummaryId: string;
  auditId: string;
  calculatedAt: string;
  label: "ready_under_tested_conditions" | "partially_ready" | "not_ready" | "insufficient_evidence";
  provisionalScore?: number;
  validTaskCount: number;
  passedTaskCount: number;
  failedTaskCount: number;
  outcomeCounts: Record<Outcome, number>;
  majorFailureCategories: FailureCategory[];
  comparisonResultIds: string[];
  recommendationIds: string[];
  evidenceRefs: EvidenceRef[];
  caveats: Caveat[];
}
```

Rules:

- Scoped to the audit, suite, target, and configuration.
- Derived from evaluated runs and comparison results.
- Must not hide task-level failures.

---

## 13. Recommendation Model

### 13.1 Recommendation

```ts
interface Recommendation {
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
```

Rules:

- `observed` must describe evidence.
- `likelyCause` is an inference and must not be presented as proven fact.
- Recommendations may mention observed capability labels but must not require fixed Shopify tool names.

---

## 14. Safety Model

### 14.1 SafetyPolicy

```ts
interface SafetyPolicy {
  safetyPolicyId: string;
  version: string;
  allowedActions: string[];
  prohibitedActions: string[];
  checkoutBoundary: CheckoutBoundary;
  stopConditions: string[];
}
```

### 14.2 SafetyEvent

```ts
interface SafetyEvent {
  safetyEventId: string;
  runId: string;
  occurredAt: string;
  reason: string;
  attemptedActionSummary?: string;
  outcome: "allowed" | "blocked" | "stopped";
  traceEventId: string;
}
```

Rules:

- `stopped` safety events must produce or support `safety_stopped` run outcome.
- Safety events are persisted evidence.
- Payment and secrets must never be stored.

---

## 15. Common Supporting Types

```ts
interface VersionedRef {
  id: string;
  version: string;
}

interface TargetRef {
  targetKind: "shopify";
  displayName: string;
  storefrontUrl: string;
}

interface FixtureRef {
  fixtureId: string;
  fixtureKind: "product" | "variant" | "collection" | "policy" | "cart_state" | "store";
  label: string;
}

interface Caveat {
  code: string;
  message: string;
  severity: "info" | "warning" | "blocking";
  evidenceRefs?: EvidenceRef[];
}

interface NormalizedError {
  code: string;
  message: string;
  retryable: boolean;
}

type SafeMetadata = Record<string, string | number | boolean | null>;
type SafeSummary = string;
type SafeEvidencePayload = Record<string, unknown>;
```

Safe payloads must be sanitized before persistence or display.

---

## 16. Persistence Classification

### 16.1 Persisted evidence

The system should persist:

- Audit configuration and status.
- Test suite/task definition references and versions.
- Task attempts.
- Runs.
- Trace events.
- Environment state snapshots.
- State reset results.
- Final-state evidence.
- Safety events.
- Evaluation results.
- Failure classifications.
- Recommendations.

### 16.2 Derived data

The system may persist derived data for performance or demo convenience:

- Run metrics.
- Comparison results.
- Readiness summaries.
- Aggregated failure counts.
- Display-ready summaries.

Derived data must remain recalculable from persisted evidence wherever practical.

### 16.3 Prohibited persisted data

The system must not persist:

- Payment credentials.
- Authentication secrets.
- Private API tokens.
- Raw cookies or session tokens.
- Unnecessary customer personal data.
- Full cardholder or checkout payment data.
- Unredacted model/provider credentials.

---

## 17. Repository Contracts

Repository contracts define domain boundaries. They do not prescribe final SQL tables.

### 17.1 AuditRepository

```ts
interface AuditRepository {
  createAudit(input: CreateAuditInput): Promise<Audit>;
  getAudit(auditId: string): Promise<Audit | null>;
  updateAuditStatus(auditId: string, status: AuditStatus): Promise<void>;
  listAudits(): Promise<Audit[]>;
}
```

### 17.2 TaskAttemptRepository

```ts
interface TaskAttemptRepository {
  createTaskAttempt(input: CreateTaskAttemptInput): Promise<TaskAttempt>;
  getTaskAttempt(taskAttemptId: string): Promise<TaskAttempt | null>;
  listTaskAttemptsForAudit(auditId: string): Promise<TaskAttempt[]>;
  updateTaskAttemptStatus(taskAttemptId: string, status: TaskAttemptStatus): Promise<void>;
}
```

### 17.3 RunRepository

```ts
interface RunRepository {
  createRun(input: CreateRunInput): Promise<Run>;
  getRun(runId: string): Promise<Run | null>;
  listRunsForTaskAttempt(taskAttemptId: string): Promise<Run[]>;
  updateRunStatus(runId: string, status: RunStatus): Promise<void>;
  attachRunEvidence(runId: string, refs: RunEvidenceRefs): Promise<void>;
}
```

### 17.4 TraceRepository

```ts
interface TraceRepository {
  createTrace(runId: string): Promise<Trace>;
  appendEvent(input: TraceEventInput): Promise<TraceEvent>;
  listEvents(traceId: string): Promise<TraceEvent[]>;
  markTraceCompleteness(traceId: string, completeness: Trace["completeness"], caveats: Caveat[]): Promise<void>;
}
```

### 17.5 EvidenceRepository

```ts
interface EvidenceRepository {
  saveStateSnapshot(snapshot: EnvironmentStateSnapshot): Promise<void>;
  saveFinalStateEvidence(evidence: FinalStateEvidence): Promise<void>;
  saveSafetyEvent(event: SafetyEvent): Promise<void>;
  getEvidence(ref: EvidenceRef): Promise<unknown | null>;
}
```

### 17.6 EvaluationRepository

```ts
interface EvaluationRepository {
  saveEvaluation(result: EvaluationResult): Promise<void>;
  getEvaluationForRun(runId: string): Promise<EvaluationResult | null>;
  saveFailureClassification(classification: FailureClassification): Promise<void>;
  listFailureClassifications(runId: string): Promise<FailureClassification[]>;
}
```

### 17.7 ResultsRepository

```ts
interface ResultsRepository {
  saveRunMetrics(metrics: RunMetrics): Promise<void>;
  saveComparisonResult(result: ComparisonResult): Promise<void>;
  saveReadinessSummary(summary: ReadinessSummary): Promise<void>;
  saveRecommendation(recommendation: Recommendation): Promise<void>;
  getReadinessSummary(auditId: string): Promise<ReadinessSummary | null>;
}
```

---

## 18. Sensitive Data and Redaction Rules

### 18.1 General rule

If a field is visible to users, stored in trace evidence, or passed into a repository, it must be safe to retain.

### 18.2 Redaction requirements

Redaction must happen before persistence for:

- Headers.
- Cookies.
- URLs containing tokens.
- Form values.
- Tool inputs/outputs containing secrets.
- Payment-related values.
- Customer-identifying information not needed for evaluation.

### 18.3 Evidence payload rules

`SafeEvidencePayload` may include:

- Non-sensitive page URL path.
- Product titles/handles.
- Variant option labels.
- Cart item summaries.
- Capability labels.
- Error codes/messages.
- Timing/count data.

`SafeEvidencePayload` must not include:

- Access tokens.
- Raw cookies.
- Payment values.
- Passwords.
- Private customer information.
- Full unredacted request/response bodies unless reviewed and sanitized.

---

## 19. Data Model Acceptance Checklist

This artifact is sufficient to proceed to the WebMCP Adapter & Runner Specification when:

- [x] Entity ownership and relationships are defined.
- [x] `TaskDefinition`, `TaskAttempt`, and `Run` are separate concepts.
- [x] IDs and versioning rules are defined.
- [x] Lifecycle states are defined.
- [x] Browser and WebMCP are peer execution modes.
- [x] Environment state and equivalence are represented.
- [x] Trace and trace event structures are defined.
- [x] `TraceEvent` is the extensible evidence primitive.
- [x] Final-state evidence is modeled separately.
- [x] `EvaluationResult` references evidence rather than duplicating payloads.
- [x] Outcome taxonomy is defined.
- [x] Failure taxonomy is defined.
- [x] Metric and readiness structures are defined as derived evidence summaries.
- [x] Recommendation structure separates observed evidence from inference.
- [x] Safety policy and safety event structures are defined.
- [x] Persisted evidence and derived data are distinguished.
- [x] Sensitive-data prohibitions are explicit.
- [x] Repository contracts are defined without SQL DDL or migrations.

### Next artifact

The next document should be:

1. **WebMCP Adapter & Runner Specification**

That artifact should define how WebMCP capability discovery, normalization, invocation, tracing, safety, and runner behavior satisfy this domain model without hard-coding Shopify-specific tool names into the core product.

---

## 20. Source References

- Agent QA PRD: `docs/agent-qa-prd.md`
- Agent QA UX / User Journey Specification: `docs/ux-user-journey-spec.md`
- Agent QA Functional Requirements & Acceptance Criteria: `docs/functional-requirements-acceptance-criteria.md`
- Agent QA Technical Architecture Specification: `docs/technical-architecture-specification.md`

**Source verification inherited from architecture spec:** 2026-08-28
