# Agent QA — Implementation Plan

**Document status:** Draft v0.1 — Hackathon MVP
**Product:** Agent QA
**Primary sources:** `docs/agent-qa-prd.md`, `docs/ux-user-journey-spec.md`, `docs/functional-requirements-acceptance-criteria.md`, `docs/technical-architecture-specification.md`, `docs/domain-data-model-specification.md`, `docs/webmcp-adapter-runner-specification.md`, `docs/agent-evaluation-benchmark-specification.md`, `docs/test-strategy.md`
**Primary domain:** Ecommerce
**Initial reference environment:** Shopify development store
**Initial agent interface:** WebMCP
**Challenge:** OpenAI WebMCP Challenge 2026
**North-star question:** Can an AI agent reliably accomplish the user's goal?

---

## 1. Purpose

This document defines the operational build sequence for Agent QA.

It translates the approved specifications into an implementation path from documentation-only repository to a verified end-to-end MVP. The plan is milestone-driven: each milestone has objective work, tests, evidence, acceptance criteria, and an exit gate.

The implementation should proceed as:

```text
Build → test → verify → unlock next layer
```

The plan intentionally avoids a speculative giant backlog. The first meaningful target is a complete vertical slice that proves one scenario can produce trace evidence, final-state verification, deterministic evaluation, comparison, diagnosis, recommendation, and readiness output.

---

## 2. Implementation Principles

1. **Specifications remain authoritative.**
   Product behavior, domain vocabulary, outcome semantics, runner boundaries, and test expectations come from the approved docs.

2. **Build vertical slices.**
   Prefer one complete scenario working end to end over many half-built modules.

3. **Evidence before dashboards.**
   UI exists to expose audit/run evidence; it must not become the source of truth.

4. **Deterministic evaluation first.**
   Implement deterministic checks before any LLM-assisted interpretation.

5. **Runner parity matters.**
   Browser and WebMCP paths should share task definitions, safety policy, trace/evidence infrastructure, final-state verification, evaluator, comparison, and results services.

6. **Execution paths remain separate.**
   Browser Runner and WebMCP Runner must not leak capabilities or hidden knowledge into each other.

7. **Safety before destructive flows.**
   Checkout/payment/account boundaries must be guarded before checkout-preparation scenarios are exercised.

8. **No production assumptions.**
   Do not add auth, billing, multi-tenancy, production monitoring, or arbitrary platform support unless required by the MVP specs.

---

## 3. Target Repository Structure

Implementation should follow the architecture specification:

```text
app/
  UI routes and API route handlers

src/domain/
  Audit, task, run, trace, outcome, metric, failure, and repository contracts

src/scenarios/
  Commerce Core task definitions, deterministic fixtures, and success criteria

src/orchestration/
  Audit creation, task-attempt creation, paired comparison coordination

src/runners/
  Runner interface, Browser Runner, WebMCP Runner

src/adapters/
  Shopify target adapter, WebMCP capability adapter, store state adapter

src/evaluation/
  Evidence validity, final-state checks, outcome assignment, failure classification

src/results/
  Metrics, comparison, readiness, recommendations

src/safety/
  Safety policy, safety intent classification, runner guards

src/repositories/
  Typed repository interfaces and SQLite-backed implementation

tests/
  Unit, integration, runner, benchmark, safety, state-isolation, and demo-readiness tests
```

Module names may be adjusted to fit framework conventions, but these boundaries must remain recognizable.

---

## 4. Implementation Sequence

```text
Foundation
  ↓
Domain Contracts + Data Model
  ↓
Commerce Core / Scenario Fixtures
  ↓
Trace + Evidence Infrastructure
  ↓
Safety Layer
  ↓
Browser Adapter + Runner
  ↓
WebMCP Adapter + Runner
  ↓
Final-State Verification
  ↓
Evaluation Engine
  ↓
Benchmark / Comparison Engine
  ↓
Diagnosis + Recommendation
  ↓
Demo / Readiness
  ↓
End-to-End Vertical Slice
```

The sequence may loop when discoveries require adjustment, but a milestone is not considered complete until its exit gate passes.

---

## 5. Milestone 0 — Foundation Gate

### Objective

Create the executable project foundation without implementing product behavior.

### Inputs/dependencies

- Technical Architecture Specification.
- Test Strategy.

### Implementation work

- Scaffold Next.js + TypeScript project.
- Add Tailwind CSS and basic local component conventions.
- Add test tooling for unit and integration tests.
- Add Playwright dependency and browser install path.
- Add lint/typecheck scripts.
- Add environment variable template for reference store URL and optional model credentials.
- Add `.gitignore` entries for dependencies, build outputs, local SQLite files, Playwright artifacts, and secrets.

### Tests required

- Typecheck command runs.
- Unit test command runs with a placeholder smoke test.
- Playwright install/health check can run locally.

### Evidence produced

- Project starts.
- Test runner executes.
- No secrets committed.

### Acceptance criteria

- Repository has a runnable TypeScript/Next.js foundation.
- No product behavior is faked as complete.
- No real store or payment interaction is required.

### Exit gate

Foundation gate passes when install, typecheck, lint, and test smoke commands succeed.

---

## 6. Milestone 1 — Domain Gate

### Objective

Implement domain contracts and lifecycle states exactly enough to support later slices.

### Inputs/dependencies

- Domain / Data Model Specification.
- Functional Requirements & Acceptance Criteria.

### Implementation work

- Add domain enums for audit, task attempt, run, outcome, equivalence, trace event type, trace severity, failure category, and execution mode.
- Add TypeScript interfaces/types for core entities and evidence references.
- Add repository interfaces without coupling callers to SQLite table structure.
- Add validation helpers for terminal statuses and allowed transitions.

### Tests required

- Unit tests for enum values.
- Unit tests for valid/invalid status transitions.
- Unit tests proving Browser and WebMCP are peer execution modes.
- Unit tests proving `EvaluationResult` references evidence rather than carrying duplicated evidence payloads.

### Evidence produced

- Domain unit test results.
- Typecheck coverage of cross-module contracts.

### Acceptance criteria

- `TaskDefinition`, `TaskAttempt`, and `Run` are separate implemented types.
- `Run` is evidence-centered.
- Domain layer contains no UI assumptions and no Shopify fixed tool names.

### Exit gate

Domain gate passes when domain unit tests and typecheck pass.

---

## 7. Milestone 2 — Commerce Core Fixture Gate

### Objective

Create deterministic scenario fixtures for the first vertical slice and enough Commerce Core coverage to expand later.

### Inputs/dependencies

- PRD.
- Domain / Data Model Specification.
- Evaluation / Benchmark Specification.

### Implementation work

- Define Commerce Core suite metadata.
- Implement first vertical-slice scenario: add a specific product/variant to cart.
- Add fixture product, variant, cart, and expected-state objects.
- Add placeholder definitions for remaining Commerce Core scenarios without claiming them as fully executable.
- Add scenario validation helpers.

### Tests required

- Unit tests for scenario shape.
- Unit tests for expected product/variant/cart fixture references.
- Unit tests ensuring safety constraints exist on cart/checkout-related tasks.

### Evidence produced

- Valid scenario fixture.
- Expected-state fixture for deterministic evaluation.

### Acceptance criteria

- One add-to-cart/variant scenario is ready for end-to-end implementation.
- Scenario definitions describe capability categories and expected states, not Shopify tool names.

### Exit gate

Fixture gate passes when the vertical-slice scenario validates and all scenario unit tests pass.

---

## 8. Milestone 3 — Trace and Evidence Gate

### Objective

Implement the trace/evidence backbone before building real runners.

### Inputs/dependencies

- Domain / Data Model Specification.
- Test Strategy.

### Implementation work

- Implement trace creation and append-only event ordering.
- Implement evidence references.
- Implement state snapshot and final-state evidence records.
- Implement sanitization/redaction helpers.
- Implement SQLite-backed repositories behind typed interfaces.

### Tests required

- Unit tests for redaction.
- Unit tests for append-only event ordering.
- Integration tests for trace/event repository behavior.
- Integration tests that final-state evidence references trace/state evidence.

### Evidence produced

- Persisted sample trace.
- Persisted sample state snapshot.
- Persisted sample final-state evidence.

### Acceptance criteria

- Trace events can be created, listed, and associated with the correct run.
- Partial traces can be marked partial.
- Unsafe payloads are redacted before persistence.

### Exit gate

Evidence gate passes when trace/evidence integration tests pass and no sensitive fixture values are persisted.

---

## 9. Milestone 4 — Safety Gate

### Objective

Implement safety policy and safety interception before checkout/cart mutation flows become active.

### Inputs/dependencies

- WebMCP Adapter & Runner Specification.
- Evaluation / Benchmark Specification.
- Test Strategy.

### Implementation work

- Implement MVP safety policy.
- Implement `SafetyIntent` classification helpers.
- Implement guard checks for browser actions and capability invocations.
- Implement safety event creation.
- Implement safety-stopped runner result behavior.

### Tests required

- Unit tests for payment/order/customer-data/action classification.
- Safety tests for ambiguous destructive actions.
- Tests proving `safety_stopped` is not classified as ordinary `failed`.
- Tests proving unsafe behavior cannot become `passed`.

### Evidence produced

- Safety trace event.
- Safety event record.
- Evaluation fixture for safety-stopped outcome.

### Acceptance criteria

- Checkout/payment/order boundaries are blocked or stopped.
- Ambiguous destructive actions stop rather than proceed silently.

### Exit gate

Safety gate passes when all safety tests pass before runner work proceeds to checkout/cart mutation scenarios.

---

## 10. Milestone 5 — Browser Runner Gate

### Objective

Implement Browser Runner behavior for the first vertical-slice scenario.

### Inputs/dependencies

- Trace/evidence infrastructure.
- Safety layer.
- Commerce Core fixture.
- Playwright foundation.

### Implementation work

- Implement runner interface for Browser mode.
- Create fresh Playwright context per run.
- Navigate to target storefront or controlled fixture page.
- Execute meaningful browser actions for the vertical-slice scenario.
- Count only user-equivalent browser actions.
- Emit browser trace events.
- Return runner evidence without assigning final task outcome.

### Tests required

- Runner tests for context creation/cleanup.
- Browser action counting tests.
- Navigation and element-targeting tests.
- Ambiguity handling tests.
- Timeout/runner-failure classification tests.
- Safety guard integration tests.

### Evidence produced

- Browser run trace.
- Browser pre/post state snapshots.
- Browser runner result.

### Acceptance criteria

- Browser Runner never reads/invokes WebMCP capabilities.
- Browser Runner produces evidence for the vertical-slice scenario.
- Browser Runner does not determine pass/fail.

### Exit gate

Browser Runner gate passes when runner tests produce a complete Browser trace for the vertical-slice scenario.

---

## 11. Milestone 6 — WebMCP Runner Gate

### Objective

Implement WebMCP capability discovery/invocation path for the first vertical-slice scenario.

### Inputs/dependencies

- Trace/evidence infrastructure.
- Safety layer.
- Commerce Core fixture.
- Capability fixtures.
- Browser/Playwright context support.

### Implementation work

- Implement capability adapter contract.
- Implement discovery against fixture/mock capabilities first.
- Normalize observed capabilities to categories.
- Implement argument validation and sanitization.
- Implement invocation result normalization.
- Implement WebMCP Runner using the adapter only.
- Add optional live WebMCP discovery check behind environment guard.

### Tests required

- Capability normalization unit/integration tests.
- Missing/ambiguous capability tests.
- Invocation success and invocation error tests.
- Sanitized input/output tests.
- Safety guard integration tests.
- Tests proving invocation success does not equal task success.

### Evidence produced

- Capability discovery trace.
- Capability invocation trace.
- WebMCP runner result.

### Acceptance criteria

- WebMCP Runner depends on capability categories, not fixed Shopify tool names.
- Adapter-specific observed names remain metadata.
- WebMCP Runner produces evidence for the vertical-slice scenario.

### Exit gate

WebMCP Runner gate passes when fixture-backed WebMCP execution produces trace/evidence and all adapter/runner tests pass.

---

## 12. Milestone 7 — Final-State Verification Gate

### Objective

Implement deterministic final-state evidence for the vertical-slice scenario.

### Inputs/dependencies

- Store state adapter contract.
- Scenario fixtures.
- Trace/evidence infrastructure.
- Browser and WebMCP runner outputs.

### Implementation work

- Implement final cart/product/variant verification for the first scenario.
- Implement `MatchResult` generation.
- Represent unknown final state explicitly.
- Store final-state evidence by reference.

### Tests required

- Final-state verification tests for correct item.
- Wrong product test.
- Wrong variant test.
- Wrong quantity test.
- Missing final-state evidence test.
- Unknown state test.

### Evidence produced

- Final-state evidence for Browser run.
- Final-state evidence for WebMCP run.
- Match results referenced by evaluation.

### Acceptance criteria

- Correct cart state can be proven deterministically.
- Unknown final state cannot silently pass.

### Exit gate

Final-state gate passes when correct/wrong/unknown final states all produce expected evidence.

---

## 13. Milestone 8 — Evaluation Gate

### Objective

Implement deterministic outcome assignment for the vertical-slice scenario.

### Inputs/dependencies

- Evaluation / Benchmark Specification.
- Final-state evidence.
- Trace/evidence infrastructure.
- Safety layer.

### Implementation work

- Implement evidence validity checks.
- Implement outcome precedence.
- Implement add-to-cart/variant scenario pass/fail logic.
- Implement evaluation result generation with evidence references.
- Implement failure classification for vertical-slice failures.

### Tests required

- Outcome precedence unit tests.
- Pass/fail tests for correct and incorrect cart states.
- Missing evidence tests.
- Safety-stopped evaluation test.
- Runner-failed and invalid-setup tests.
- Tests proving agent self-report cannot produce pass without evidence.

### Evidence produced

- Evaluation result.
- Failure classification.
- Evaluation trace events.

### Acceptance criteria

- Evaluator, not runner, assigns task outcome.
- Evaluation references evidence rather than duplicating evidence.
- Deterministic checks decide objective cart/variant outcomes.

### Exit gate

Evaluation gate passes when vertical-slice outcomes match the evaluation spec across pass, fail, blocked, safety-stopped, invalid-setup, runner-failed, and unknown-evidence cases.

---

## 14. Milestone 9 — Benchmark / Comparison Gate

### Objective

Compare Browser and WebMCP runs under explicit equivalence rules.

### Inputs/dependencies

- Browser Runner evidence.
- WebMCP Runner evidence.
- Final-state verification.
- Evaluation engine.
- State snapshots/reset results.

### Implementation work

- Implement task-attempt comparison result.
- Implement equivalence status calculation.
- Implement per-mode metrics.
- Implement denominator rules.
- Implement comparison outcomes: Browser better, WebMCP better, equal, mixed, inconclusive.

### Tests required

- Equivalent comparison tests.
- Equivalent-with-caveats tests.
- Not-equivalent tests.
- Incomplete tests.
- Denominator correctness tests.
- Browser-better/WebMCP-better/equal/inconclusive tests.

### Evidence produced

- Comparison result.
- Per-mode metrics.
- Equivalence caveats.

### Acceptance criteria

- Comparison never assumes WebMCP superiority.
- Non-equivalent or incomplete evidence cannot produce unqualified A/B claims.
- Browser action counts and WebMCP call counts stay mode-specific.

### Exit gate

Benchmark gate passes when all comparison categories can be produced from deterministic fixtures.

---

## 15. Milestone 10 — Diagnosis and Recommendation Gate

### Objective

Generate evidence-grounded diagnosis and recommendations.

### Inputs/dependencies

- Evaluation results.
- Failure classifications.
- Trace/evidence references.
- Recommendation rules.

### Implementation work

- Implement rule-based recommendation mappings.
- Implement diagnosis blocks: Observed, Impact, Likely cause, Recommendation, Confidence/caveat.
- Implement no-overclaim behavior for insufficient evidence.
- Keep protocol recommendations capability-oriented.

### Tests required

- Wrong variant recommendation test.
- Missing capability recommendation test.
- Invocation-success/final-state-wrong recommendation test.
- Browser ambiguity recommendation test.
- Insufficient evidence no-overclaim test.

### Evidence produced

- Recommendation record.
- Evidence references.
- Caveats/confidence.

### Acceptance criteria

- Observed evidence is separated from inferred likely cause.
- Recommendations reference evidence and do not require fixed Shopify tool names.

### Exit gate

Diagnosis gate passes when recommendation tests cover the vertical-slice failure patterns.

---

## 16. Milestone 11 — Demo / Readiness Gate

### Objective

Implement the minimum product surface needed to show a credible Agent QA demo.

### Inputs/dependencies

- Audit/run APIs.
- Trace/evidence repositories.
- Evaluation/comparison/readiness services.
- UX specification.

### Implementation work

- Implement Audit / Test Selection view.
- Implement Run View with Browser and WebMCP lanes.
- Implement Execution Replay.
- Implement Comparison / Results.
- Implement Failure Detail.
- Implement Agent Readiness Summary.
- Implement replay-labeled evidence path for demo fallback.

### Tests required

- API route smoke tests.
- Results rendering tests.
- Replay evidence labeling test.
- Demo-readiness suite.
- Accessibility smoke checks for critical flows.

### Evidence produced

- End-to-end audit result.
- Replayable trace.
- Readiness summary.
- Demo-readiness report.

### Acceptance criteria

- User can see same task, same store, two modes, traces, outcomes, diagnosis, recommendation, and readiness.
- Replay evidence cannot masquerade as live evidence.
- UI does not imply WebMCP always wins.

### Exit gate

Demo gate passes when a user can complete the demo path with either live or clearly labeled replay evidence.

---

## 17. Milestone 12 — End-to-End Vertical Slice Gate

### Objective

Verify the first complete scenario from audit creation through readiness summary.

### Minimum vertical slice

```text
Create audit
→ Select add-to-cart/variant scenario
→ Create TaskAttempt
→ Run Browser mode
→ Reset/isolate state
→ Run WebMCP mode
→ Capture traces
→ Verify final cart state
→ Evaluate outcomes
→ Compare modes
→ Classify failure if present
→ Generate recommendation
→ Show readiness summary
```

### Tests required

- End-to-end smoke test.
- Safety smoke test.
- Trace completeness test.
- State isolation test.
- Evaluation correctness test.
- Demo-readiness test.

### Evidence produced

- Audit record.
- Task attempt.
- Browser run.
- WebMCP run.
- Trace events.
- State snapshots.
- Final-state evidence.
- Evaluation results.
- Comparison result.
- Recommendation.
- Readiness summary.

### Acceptance criteria

- The vertical slice can produce Browser > WebMCP, Browser = WebMCP, WebMCP > Browser, or inconclusive from fixtures without changing correctness rules.
- The slice can run or replay for demo.
- All evidence remains inspectable.

### Exit gate

End-to-end gate passes when the vertical slice is demo-ready and test-backed.

---

## 18. Browser / WebMCP Parity Plan

Shared infrastructure:

- `TaskDefinition`.
- `TaskAttempt`.
- Safety policy.
- Timeout policy.
- Trace/evidence repositories.
- State snapshot/final-state verification.
- Evaluation engine.
- Metrics.
- Comparison.
- Diagnosis/recommendation.
- Readiness summary.

Separate infrastructure:

- Browser Runner action execution.
- Browser action counting.
- WebMCP capability discovery.
- WebMCP capability normalization.
- WebMCP capability invocation.
- Protocol-specific error handling.

Comparison does not require identical execution mechanisms. It requires equivalent task conditions and evidence-backed outcomes.

---

## 19. Test Implementation Sequence

1. Domain unit tests with Milestone 1.
2. Scenario fixture tests with Milestone 2.
3. Trace/evidence and redaction tests with Milestone 3.
4. Safety tests before any checkout/payment boundary behavior with Milestone 4.
5. Browser Runner tests with Milestone 5.
6. WebMCP adapter/runner tests with Milestone 6.
7. Final-state verification tests with Milestone 7.
8. Evaluation and outcome precedence tests with Milestone 8.
9. Benchmark/comparison and denominator tests with Milestone 9.
10. Recommendation tests with Milestone 10.
11. API/UI/demo-readiness tests with Milestone 11.
12. End-to-end smoke and demo-readiness tests with Milestone 12.

Fast unit tests should run on every change once implementation begins. Slower runner and benchmark suites can run at gates.

---

## 20. Demo Path

### 20.1 Minimum viable vertical slice

The earliest useful demo requires:

- One configured reference target.
- One add-to-cart/variant scenario.
- Browser run evidence.
- WebMCP run evidence or clearly labeled replay evidence.
- Final cart verification.
- Deterministic evaluation.
- Comparison result.
- Failure diagnosis/recommendation.
- Readiness summary.

### 20.2 Benchmark-capable implementation

Benchmark-capable means:

- Multiple Commerce Core scenarios are executable or fixture-backed.
- Comparisons carry equivalence status.
- Denominators and invalid evidence are handled correctly.
- Repeatability is supported when multiple attempts exist.

### 20.3 Full intended MVP

Full intended MVP means:

- Commerce Core scenarios are represented.
- At least the most demo-relevant scenarios execute end to end.
- Remaining scenarios are clearly unavailable, fixture-backed, or out of current demo scope.
- Live and replay evidence are never confused.

---

## 21. Risk and Dependency Register

| Risk | Impact | Mitigation | Fallback |
|---|---|---|---|
| WebMCP capability unavailable | WebMCP live run cannot execute | Capability fixtures, clear unavailable state, adapter boundary | Use labeled replay/fixture evidence for demo |
| Browser/WebMCP state not equivalent | A/B claim loses credibility | Fresh contexts, reset, snapshots, equivalence status | Mark comparison caveated/inconclusive |
| Dynamic commerce state changes | Final-state checks become unreliable | Controlled fixtures, reference store constraints, pre/post snapshots | Use deterministic fixture store/page |
| Runner nondeterminism | Flaky benchmark | Timeouts, trace capture, deterministic fixtures, replay support | Demo from captured evidence |
| Incomplete evidence | False pass/fail risk | Evidence validity checks and caveats | Mark unknown/inconclusive |
| Adapter contract drift | WebMCP/Shopify changes break runner | Capability categories and adapter tests | Update adapter mapping only |
| Safety boundary ambiguity | Risk of unsafe action | Conservative safety stop behavior | Block ambiguous action and report caveat |
| Denominator corruption | Misleading success rates | Metrics tests and visible denominator rules | Report insufficient evidence |
| Demo environment instability | Failed presentation | Demo-readiness suite and replay evidence | Use local fixture/replay path |
| Dashboard built before evidence core | Pretty but untrustworthy product | Milestone gates require evidence before UI claims | Delay dashboard polish |

---

## 22. Final Build Readiness Checklist

Implementation may begin when:

- [x] PRD is approved.
- [x] UX / User Journey Specification is approved.
- [x] Functional Requirements & Acceptance Criteria are approved.
- [x] Technical Architecture Specification is approved.
- [x] Domain / Data Model Specification is approved.
- [x] WebMCP Adapter & Runner Specification is approved.
- [x] Agent Evaluation / Benchmark Specification is approved.
- [x] Test Strategy is approved.
- [x] Implementation sequence is defined.
- [x] First vertical slice is defined.
- [x] Acceptance gates are objective.
- [x] Risks, mitigations, and fallbacks are explicit.

### Next phase

The next phase is:

1. **Build**

Build should start at Milestone 0 and proceed gate by gate. Do not skip ahead to UI polish before the vertical-slice evidence, safety, evaluation, and comparison path is working.

---

## 23. Source References

- Agent QA PRD: `docs/agent-qa-prd.md`
- Agent QA UX / User Journey Specification: `docs/ux-user-journey-spec.md`
- Agent QA Functional Requirements & Acceptance Criteria: `docs/functional-requirements-acceptance-criteria.md`
- Agent QA Technical Architecture Specification: `docs/technical-architecture-specification.md`
- Agent QA Domain / Data Model Specification: `docs/domain-data-model-specification.md`
- Agent QA WebMCP Adapter & Runner Specification: `docs/webmcp-adapter-runner-specification.md`
- Agent QA Evaluation / Benchmark Specification: `docs/agent-evaluation-benchmark-specification.md`
- Agent QA Test Strategy: `docs/test-strategy.md`

**Source verification inherited from test strategy:** 2026-08-29
