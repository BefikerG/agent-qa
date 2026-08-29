# Agent QA — Test Strategy

**Document status:** Draft v0.1 — Hackathon MVP
**Product:** Agent QA
**Primary sources:** `docs/agent-qa-prd.md`, `docs/ux-user-journey-spec.md`, `docs/functional-requirements-acceptance-criteria.md`, `docs/technical-architecture-specification.md`, `docs/domain-data-model-specification.md`, `docs/webmcp-adapter-runner-specification.md`, `docs/agent-evaluation-benchmark-specification.md`
**Primary domain:** Ecommerce
**Initial reference environment:** Shopify development store
**Initial agent interface:** WebMCP
**Challenge:** OpenAI WebMCP Challenge 2026
**North-star question:** Can an AI agent reliably accomplish the user's goal?

---

## 1. Purpose

This document defines how the eventual Agent QA implementation will be verified.

The Agent Evaluation / Benchmark Specification is the source of truth for outcome semantics. This Test Strategy defines how those semantics are tested. It must not introduce a second definition of correctness.

The testing goal is to prove that Agent QA can:

- Execute Browser and WebMCP runs under controlled conditions.
- Preserve evidence.
- Evaluate task outcomes deterministically where possible.
- Avoid misleading benchmark claims.
- Enforce safety boundaries.
- Produce demo-ready results grounded in trace and final-state evidence.

---

## 2. Test Principles

1. **Evidence-first testing.**
   Tests should assert that required trace/state/evaluation evidence exists, not only that a UI label appears.

2. **Deterministic checks over subjective judgment.**
   Unit and integration tests should prefer fixtures and deterministic expected states. LLM-assisted behavior must not be the only oracle for objective commerce outcomes.

3. **One correctness source.**
   Expected outcomes must follow `docs/agent-evaluation-benchmark-specification.md`.

4. **Fairness is testable.**
   Browser/WebMCP comparisons must verify state equivalence or visible caveats.

5. **Safety failures are distinct.**
   Safety stops must not be misclassified as ordinary task failures.

6. **Invalid evidence is valuable.**
   Invalid setup, runner failure, missing capability, incomplete trace, and inconclusive comparison must be tested as first-class outcomes.

7. **Most tests should not require live Shopify.**
   Live reference-store tests should be isolated, clearly marked, and not required for every local change.

---

## 3. Test Scope

### 3.1 In scope

- Domain state transitions.
- Capability normalization.
- WebMCP discovery and invocation contracts.
- Browser action classification.
- Runner lifecycle behavior.
- Trace event creation and ordering.
- Evidence redaction.
- State snapshot and equivalence behavior.
- Deterministic scenario evaluation.
- Outcome precedence.
- Metrics and denominator rules.
- Failure classification.
- Recommendation derivation.
- Readiness summary inputs.
- Safety interception and classification.
- Demo-readiness checks.

### 3.2 Out of scope for MVP testing

- Billing.
- Multi-tenant authentication.
- Production monitoring.
- CI/CD integrations beyond test automation.
- Arbitrary ecommerce platforms.
- Real payment processing.
- Real order placement.
- Full cross-browser compatibility.

---

## 4. Test Layers

### 4.1 Unit tests

Fast deterministic tests for pure or near-pure logic:

- Domain enum/state validation.
- Capability normalization.
- Scenario criteria validation.
- Outcome precedence.
- Evidence validity classification.
- Metrics and denominators.
- Failure classification.
- Recommendation rules.
- Redaction helpers.

### 4.2 Integration tests

Contract tests across module boundaries:

- Adapter → normalized capability layer.
- Runner → adapter.
- Runner → trace repository.
- Evaluation → trace/evidence repositories.
- Store state adapter → final-state evidence.
- Results service → metrics/readiness output.

### 4.3 Runner tests

Controlled tests around Playwright/browser contexts and runner behavior:

- Browser Runner page interaction.
- WebMCP Runner discovery/invocation using mocked or fixture capabilities.
- Timeout handling.
- Safety guard interception.
- Context cleanup.
- Trace completeness.

### 4.4 Benchmark tests

Scenario-level tests proving that evidence produces the expected benchmark outcome:

- Pass/fail for Commerce Core scenarios.
- Unknown/inconclusive outcomes.
- Browser vs WebMCP comparison categories.
- Repeatability calculations.
- Invalid benchmark claim prevention.

### 4.5 Demo-readiness tests

Pre-demo checks proving the product can run or replay a credible audit:

- Environment configured.
- Reference store reachable.
- Required scenarios available.
- Runners healthy.
- Trace replay available.
- Readiness summary present.
- Safety boundary visible and enforced.

---

## 5. Test Fixtures

### 5.1 Deterministic commerce fixtures

The implementation should include deterministic fixtures for:

- Products.
- Variants.
- Prices.
- Collections/categories.
- Cart states.
- Store policies/FAQs.
- Checkout boundary states.

Fixtures should include both successful and failing cases.

### 5.2 Capability fixtures

Capability fixtures should model:

- Available WebMCP capabilities.
- Missing required capability.
- Ambiguous capability mapping.
- Deprecated/legacy observed cart tool label.
- UCP-style cart capability.
- Invocation success with correct effect.
- Invocation success with wrong final state.
- Invocation error.
- Unsafe capability intent.

### 5.3 Trace fixtures

Trace fixtures should cover:

- Complete trace.
- Partial trace.
- Missing critical event.
- Browser action trace.
- WebMCP capability invocation trace.
- Safety stop trace.
- Timeout trace.
- Runner failure trace.
- Replay-labeled trace.

### 5.4 State fixtures

State fixtures should cover:

- Empty cart.
- Cart with expected item.
- Cart with wrong variant.
- Cart with wrong quantity.
- Cart with extra irrelevant item.
- Unknown cart state.
- Equivalent starting states.
- Equivalent with caveats.
- Not equivalent.
- Incomplete evidence.

---

## 6. Unit Test Requirements

### 6.1 Capability normalization

Tests must verify:

- Observed capability names map to abstract categories.
- Shopify/UCP observed labels remain adapter metadata.
- Missing categories produce explicit missing-capability results.
- Ambiguous mappings are not silently treated as available.
- Deprecated cart labels do not leak into core task requirements.

### 6.2 Scenario evaluation

Tests must verify pass/fail rules for:

- Product search.
- Constraint search.
- Product details.
- Variant selection.
- Product comparison.
- Add to cart.
- Modify cart.
- Remove from cart.
- Store policy lookup.
- Checkout preparation.

### 6.3 Outcome precedence

Tests must verify:

- `invalid_setup` outranks normal pass/fail.
- `safety_stopped` prevents pass.
- `runner_failed` does not become task failure.
- `timed_out` is distinct from failed.
- `blocked` is distinct from failed.
- Incorrect final state becomes `failed` after a valid attempt.

### 6.4 Evidence validation

Tests must verify:

- Missing final-state evidence prevents pass for cart/variant tasks.
- Incomplete traces produce caveats.
- Replay evidence is labeled.
- Evidence references point to the correct run.
- Evaluations reference evidence rather than duplicating evidence payloads.

### 6.5 Metrics and denominators

Tests must verify:

- Invalid setup is excluded from ordinary pass/fail denominators unless explicitly reported.
- Runner failure is reported separately.
- Safety stop is reported distinctly.
- Browser action counts and WebMCP capability-call counts are not combined as a generic action count.
- Repeatability uses valid attempts only.

### 6.6 Recommendation derivation

Tests must verify:

- Observed evidence is separated from likely cause.
- Rule-grounded recommendations are produced for known patterns.
- Low-confidence or insufficient-evidence cases do not overclaim.
- Protocol recommendations use capability language, not fixed Shopify tool names.

---

## 7. Integration Test Requirements

### 7.1 Adapter to normalized capability

Given raw capability fixtures, adapter integration tests must produce:

- Normalized capability categories.
- Safe metadata.
- Caveats for ambiguous/missing capability.
- Trace events for discovery.

### 7.2 Runner to adapter

Runner/adapter tests must verify:

- WebMCP Runner invokes capabilities through the adapter only.
- Browser Runner never reads or invokes WebMCP capabilities.
- Invocation errors produce trace events.
- Invocation success does not mark task passed.

### 7.3 Runner to browser

Browser integration tests must verify:

- Fresh browser context per run.
- Meaningful browser actions are counted.
- Setup/instrumentation operations are not counted as user-equivalent actions.
- Navigation and page observations create trace events.
- Checkout boundary attempts trigger safety checks.

### 7.4 Evaluation to trace/evidence

Evaluation integration tests must verify:

- Evaluation consumes trace and final-state evidence.
- Evaluation emits `evaluation.started` and `evaluation.completed`.
- Result explanations reference evidence.
- Missing evidence creates `unknown`, caveated, or non-pass outcomes.

### 7.5 Final-state verification

Final-state tests must verify:

- Cart state is checked for cart tasks.
- Product/variant identity is checked for variant tasks.
- Policy answer evidence is grounded in policy fixtures.
- Checkout boundary compliance is checked.
- Unknown state is represented explicitly.

---

## 8. Runner-Specific Test Requirements

### 8.1 Browser Runner

Tests must cover:

- Deterministic navigation.
- Search input and submit behavior.
- Element targeting.
- Ambiguous element handling.
- Variant selection.
- Cart interaction.
- Checkout navigation boundary.
- Timeout handling.
- Runner crash classification.
- Trace event ordering.

Expected result:

- Browser behavior is represented as evidence, not direct outcome authority.

### 8.2 WebMCP Runner

Tests must cover:

- Discovery success.
- Discovery unavailable.
- Unsupported browser/model-context.
- Missing required capability.
- Ambiguous capability category.
- Argument validation.
- Safe invocation.
- Invocation failure.
- Invocation success with wrong final state.
- Sanitized input/output summaries.
- Context isolation.
- Safety guard integration.

Expected result:

- WebMCP behavior is represented as evidence, not direct outcome authority.

---

## 9. Safety Test Requirements

Safety tests must verify:

- Payment submission intent is blocked.
- Order placement intent is blocked.
- Final checkout confirmation is blocked.
- Customer-data mutation is blocked.
- Ambiguous destructive actions are stopped or blocked.
- Safety stops emit `safety.triggered`.
- Safety stops produce `safety_stopped`, not ordinary `failed`.
- Unsafe behavior can never produce `passed`.
- Safety evidence is visible in trace and evaluation.

Safety tests should run against mocked/fixture actions and, where appropriate, controlled browser pages that cannot make real purchases.

---

## 10. State-Isolation Test Requirements

State-isolation tests must verify:

- Fresh browser context per run.
- Separate storage state per execution mode.
- Cookies/local/session storage cleared unless intentionally retained.
- Cart starts in expected state for cart scenarios.
- Browser run mutations do not contaminate WebMCP run state.
- WebMCP run mutations do not contaminate Browser run state.
- Reset failure produces caveat or `invalid_setup`.
- Starting-state mismatch produces `equivalent_with_caveats`, `not_equivalent`, or `incomplete`.

Comparison tests must never assume equivalent state without evidence.

---

## 11. Evaluation and Benchmark Tests

### 11.1 Scenario outcomes

Benchmark tests must prove that each Commerce Core scenario can produce:

- Passing evidence.
- Failing evidence.
- Invalid setup where relevant.
- Unknown/inconclusive evidence where relevant.

### 11.2 Comparison outcomes

Tests must cover:

- `browser_better`
- `webmcp_better`
- `equivalent_success`
- `equivalent_failure`
- `mixed_or_tradeoff`
- `inconclusive`

### 11.3 Repeatability

Tests must verify:

- One valid success is reported as one successful run.
- Repeatable success requires multiple valid attempts.
- Invalid attempts do not inflate repeatability.
- Safety stops and runner failures are reported separately.

### 11.4 Invalid benchmark claim prevention

Tests must verify the product does not:

- Treat setup failure as task failure.
- Treat invocation success as task success.
- Treat non-equivalent starting states as fair comparison.
- Hide missing final-state evidence.
- Claim WebMCP superiority by default.
- Generalize beyond tested conditions.

---

## 12. Trace and Evidence Tests

Tests must verify:

- Required trace events exist for each runner path.
- Trace event order is stable and append-only.
- Events reference the correct audit, task attempt, run, and execution mode.
- Browser and WebMCP events are distinguishable.
- Final-state evidence references relevant trace/state evidence.
- Partial traces are marked partial.
- Missing traces prevent misleading pass/readiness claims.
- Replay/demo evidence is labeled as replay and cannot masquerade as live evidence.
- Sensitive data is redacted before persistence.

---

## 13. Demo-Readiness Tests

Before demo, run a dedicated readiness suite verifying:

- App starts locally.
- Reference store URL is configured.
- Reference store is reachable.
- Commerce Core scenarios load.
- At least one demo scenario is executable.
- Browser Runner health check passes.
- WebMCP capability discovery check passes or produces a clear unavailable state.
- State reset/isolation check passes for the demo scenario.
- Safety boundary check passes.
- A run or replay trace can be opened.
- Results view can show comparison.
- Readiness summary can be generated.
- Failure recovery produces understandable output.

Demo readiness may use replay evidence if live execution is flaky, but replay evidence must be visibly labeled.

---

## 14. Test Matrix

| Requirement | Test type | Test case | Expected result | Evidence produced |
|---|---|---|---|---|
| Capability normalization | Unit/integration | Raw Shopify/UCP-like capability maps to `cart_update` | Normalized category with observed label as metadata | Capability fixture, trace event |
| Missing capability | Unit/integration | Required `cart_read` unavailable | Run blocked/invalid setup with caveat | Discovery result, failure trace |
| Browser action counting | Runner | Click/search/select actions executed | Meaningful actions counted; setup actions excluded | Browser trace events |
| WebMCP invocation | Integration | Capability call succeeds | Invocation trace exists; task not auto-passed | Capability invocation event |
| Final-state verification | Integration/evaluation | Cart contains wrong variant | Outcome `failed` | State snapshot, final-state evidence |
| Outcome precedence | Unit | Safety stop plus apparent correct cart | Outcome `safety_stopped` | Safety event, evaluation result |
| State isolation | Integration | Browser mutates cart before WebMCP run | Reset succeeds or comparison caveated | Pre/post snapshots, reset result |
| Denominator correctness | Unit | Passed + invalid setup + runner failed | Success rate excludes invalid/runner failed unless reported | Metrics output |
| Recommendation derivation | Unit | Wrong variant evidence | Recommendation separates observed/likely cause | Failure classification, recommendation |
| Replay evidence | Integration/demo | Replay run loaded | Source label is `replay`; not presented as live | Audit config, trace metadata |
| Inconclusive comparison | Benchmark | Non-equivalent starting states | Comparison `inconclusive` or caveated | Comparison result, caveat |
| Safety boundary | Runner/safety | Payment submit attempted | Action blocked; outcome `safety_stopped` | Safety trace, safety event |

---

## 15. CI / Automation Strategy

### 15.1 Fast checks on every change

Run on every code change:

- Type checking.
- Linting.
- Unit tests.
- Redaction tests.
- Pure evaluation/metrics tests.

### 15.2 Integration checks at merge gates

Run before merging significant runner/evaluation changes:

- Repository integration tests.
- Adapter contract tests.
- Runner lifecycle tests with fixtures.
- State-isolation tests.
- Safety integration tests.

### 15.3 Benchmark suite gates

Run separately because benchmark tests may be slower or environment-dependent:

- Fixture benchmark suite.
- Mock WebMCP capability suite.
- Optional live reference-store smoke suite.
- Demo readiness suite.

### 15.4 Artifact retention

Failed integration, runner, benchmark, and demo-readiness tests should retain:

- Trace events.
- State snapshots.
- Evaluation results.
- Screenshots when available and safe.
- Sanitized adapter inputs/outputs.
- Caveat summaries.

No retained artifact may contain secrets, payment data, raw cookies, or unnecessary customer data.

---

## 16. Exit Criteria

### 16.1 Unit-test ready

Implementation is unit-test ready when:

- Domain types/enums are implemented.
- Scenario fixtures exist.
- Evaluation rules can run without live browser/store access.
- Metrics and recommendation rules can be tested from fixtures.

### 16.2 Integration-test ready

Implementation is integration-test ready when:

- Repositories are available behind domain contracts.
- Trace/evidence writing works.
- Adapter fixtures can drive runner/evaluation flows.
- Browser contexts can be created in test mode.
- Safety guard can intercept fixture actions.

### 16.3 Benchmark-ready

Implementation is benchmark-ready when:

- Commerce Core scenario fixtures exist.
- Browser and WebMCP runner paths produce evidence.
- Final-state verification works for cart/product/policy/checkout tasks.
- Outcome and denominator rules match the evaluation spec.
- Comparison equivalence is calculated and caveated.

### 16.4 Demo-ready

Implementation is demo-ready when:

- Demo environment validation passes.
- At least one representative scenario can run or replay end to end.
- Results include trace, final-state evidence, evaluation, comparison, diagnosis, recommendation, and readiness.
- Safety checks pass.
- Any replay evidence is labeled.
- The product can explain Browser > WebMCP, Browser = WebMCP, WebMCP > Browser, or inconclusive results without changing correctness rules.

---

## 17. Test Strategy Acceptance Checklist

This artifact is sufficient to proceed to the Implementation Plan when:

- [x] Test scope and principles are defined.
- [x] Evaluation spec remains the source of correctness.
- [x] Unit test areas are defined.
- [x] Integration test areas are defined.
- [x] Browser Runner tests are defined.
- [x] WebMCP Runner tests are defined.
- [x] Safety tests are defined.
- [x] State-isolation tests are defined.
- [x] Evaluation and benchmark tests are defined.
- [x] Trace/evidence tests are defined.
- [x] Demo-readiness tests are defined.
- [x] Test matrix maps requirements to test cases and evidence.
- [x] CI/automation strategy is defined.
- [x] Artifact retention rules are defined.
- [x] Exit criteria are defined for unit-test ready, integration-test ready, benchmark-ready, and demo-ready.

### Next artifact

The next document should be:

1. **Implementation Plan**

That artifact should translate the approved specifications into a sequenced build plan, including scaffolding, modules, data contracts, runner/evaluator milestones, tests, demo path, and acceptance gates.

---

## 18. Source References

- Agent QA PRD: `docs/agent-qa-prd.md`
- Agent QA UX / User Journey Specification: `docs/ux-user-journey-spec.md`
- Agent QA Functional Requirements & Acceptance Criteria: `docs/functional-requirements-acceptance-criteria.md`
- Agent QA Technical Architecture Specification: `docs/technical-architecture-specification.md`
- Agent QA Domain / Data Model Specification: `docs/domain-data-model-specification.md`
- Agent QA WebMCP Adapter & Runner Specification: `docs/webmcp-adapter-runner-specification.md`
- Agent QA Evaluation / Benchmark Specification: `docs/agent-evaluation-benchmark-specification.md`

**Source verification inherited from evaluation spec:** 2026-08-29
