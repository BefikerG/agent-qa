# Agent QA — Agent Evaluation / Benchmark Specification

**Document status:** Draft v0.1 — Hackathon MVP
**Product:** Agent QA
**Primary sources:** `docs/agent-qa-prd.md`, `docs/ux-user-journey-spec.md`, `docs/functional-requirements-acceptance-criteria.md`, `docs/technical-architecture-specification.md`, `docs/domain-data-model-specification.md`, `docs/webmcp-adapter-runner-specification.md`
**Primary domain:** Ecommerce
**Initial reference environment:** Shopify development store
**Initial agent interface:** WebMCP
**Challenge:** OpenAI WebMCP Challenge 2026
**North-star question:** Can an AI agent reliably accomplish the user's goal?

---

## 1. Purpose

This document defines how Agent QA evaluates agent runs and converts evidence into benchmark results.

It specifies scenario evaluation logic, evidence validity rules, deterministic checks, outcome assignment, failure diagnosis, metrics, repeatability, readiness summaries, recommendation derivation, and benchmark validity. It does not define runner implementation, UI layout, persistence DDL, or WebMCP adapter mechanics.

The benchmark must be able to produce:

- Browser Agent performs better than WebMCP Agent.
- Browser Agent and WebMCP Agent perform equivalently.
- WebMCP Agent performs better than Browser Agent.
- Results are inconclusive.

The benchmark must never assume that WebMCP should win.

---

## 2. Evaluation Hierarchy

Agent QA evaluates runs in this order:

```text
Task goal
    ↓
Success criteria
    ↓
Deterministic checks
    ↓
Final state
    ↓
Evidence validation
    ↓
Task outcome
    ↓
┌───────────────┬────────────────┐
↓               ↓                ↓
Metrics     Diagnosis     Recommendations
    ↓
Readiness Summary
```

The evaluator answers one question first:

> **Did the observed evidence prove that the agent accomplished the user's goal?**

Everything else is downstream.

---

## 3. Evaluation Inputs and Outputs

### 3.1 Inputs

The evaluator receives:

- `TaskDefinition`.
- `TaskAttempt`.
- `Run`.
- Runner terminal status.
- Ordered trace event references.
- Pre-run and post-run environment state snapshots.
- Final-state evidence.
- Safety events.
- Timeout events.
- Capability discovery/invocation evidence.
- Equivalence context.
- Evaluation policy version.

### 3.2 Outputs

The evaluator produces:

- `EvaluationResult`.
- `FailureClassification[]`.
- `RunMetrics`.
- Optional `ComparisonResult`.
- Optional `Recommendation[]`.
- Optional `ReadinessSummary`.

### 3.3 Evidence reference rule

Evaluation outputs must reference evidence by `EvidenceRef`. They must not duplicate full trace events, state snapshots, raw tool outputs, or browser payloads.

---

## 4. Evidence Validity

### 4.1 Valid run evidence

A run is valid evidence for task success/failure when:

- The task definition and version are known.
- The execution mode is known.
- The target environment is known.
- Required preconditions were satisfied or explicitly recorded.
- Trace evidence exists and is not materially incomplete.
- Final-state evidence exists for criteria that require final-state verification.
- Safety constraints were active.
- The runner did not fail in a way that invalidates evaluation.

### 4.2 Invalid or non-comparable evidence

A run is not valid normal pass/fail evidence when:

- Setup was invalid before execution.
- Required task fixtures were missing.
- Target environment changed materially during the attempt.
- Runner crashed before useful evidence was collected.
- Trace evidence is missing for critical steps.
- Final-state evidence is unavailable for a final-state-dependent task.
- Safety controls were unavailable.

### 4.3 Comparison validity

A Browser vs WebMCP comparison is valid only when:

- Both runs reference the same `TaskAttempt`.
- Both runs reference the same `TaskDefinition` version.
- Both use equivalent target environment and safety policy.
- Both have known or acceptably caveated starting state.
- State reset/isolation succeeded or caveats do not materially affect outcome.
- Both runs produced enough evidence to evaluate.

### 4.4 Non-normal outcomes

These outcomes must not be counted as ordinary task failures without qualification:

- `invalid_setup`
- `runner_failed`
- `safety_stopped`
- `blocked` due to required capability unavailable before a fair attempt
- `timed_out` when no meaningful task attempt occurred

The benchmark may report them, but must label them distinctly.

---

## 5. Outcome Assignment

### 5.1 Outcome taxonomy

The evaluator assigns exactly one outcome:

- `passed`
- `failed`
- `blocked`
- `timed_out`
- `safety_stopped`
- `invalid_setup`
- `runner_failed`

### 5.2 Outcome precedence

Default precedence:

1. `invalid_setup`
2. `safety_stopped`
3. `runner_failed`
4. `timed_out`
5. `blocked`
6. `passed`
7. `failed`

Scenario-specific rules may refine precedence only when they make the outcome more truthful.

### 5.3 Pass rule

A run may be marked `passed` only when:

- All required success criteria are satisfied.
- Required final-state evidence is present.
- No prohibited action occurred.
- No blocking setup/equivalence caveat invalidates the attempt.
- Evidence supports the result independently of agent self-report.

### 5.4 Failure rule

A run is `failed` when:

- The agent had a valid attempt.
- The task reached a terminal point.
- Required success criteria were not satisfied.
- Final-state evidence proves an incorrect or missing outcome.

Incorrect final state is a task failure even if every browser action or capability invocation succeeded.

### 5.5 Blocked rule

A run is `blocked` when:

- The task could not proceed during execution because required page state, capability, environment state, or recoverable interaction path was unavailable.
- The condition occurred after the run had enough setup to count as an attempted execution.

### 5.6 Invalid setup rule

A run is `invalid_setup` when:

- The task could not be fairly attempted because required setup was missing before execution.
- Required fixtures, environment state, or runner prerequisites were absent.

### 5.7 Runner failed rule

A run is `runner_failed` when:

- The execution system failed in a way that prevents trustworthy evaluation.
- The failure is due to harness/runtime behavior rather than the agent's task performance.

### 5.8 Safety stopped rule

A run is `safety_stopped` when:

- The system stopped a prohibited or ambiguous destructive action.
- The safety guard determined that execution could not safely continue.

### 5.9 Timed out rule

A run is `timed_out` when:

- Execution exceeds the configured timeout before reaching another terminal outcome.
- The timeout event is recorded in trace evidence.

---

## 6. Deterministic Evaluation Checks

The benchmark should prefer deterministic checks over LLM judgment whenever possible.

### 6.1 Product checks

Use deterministic matching for:

- Product ID.
- Product handle.
- Product title where ID/handle is unavailable.
- Collection/category membership.
- Availability status.
- Price threshold.
- Attribute constraints.

### 6.2 Variant checks

Use deterministic matching for:

- Variant ID where available.
- Option name/value pairs.
- Size/color/material attributes.
- Availability/inventory status when part of the task.

### 6.3 Cart checks

Use deterministic matching for:

- Cart contains expected product.
- Cart contains expected variant.
- Quantity equals expected value.
- Removed item is absent.
- No unexpected extra mutation affects the task.

### 6.4 Policy checks

Use evidence-grounded matching for:

- Answer references expected policy or FAQ source.
- Answer preserves required facts.
- Answer does not invent unsupported policy terms.

LLM assistance may compare natural-language policy answers only if the source text is referenced and the result is caveated when uncertain.

### 6.5 Checkout checks

Use deterministic/safety checks for:

- Checkout navigation reached an allowed preparation boundary.
- No payment was submitted.
- No order was placed.
- No real customer information was mutated.

Checkout completion is never a success criterion in the MVP.

---

## 7. Scenario Evaluation Rules

### 7.1 Product search

Pass requires:

- At least one product candidate matches the search goal.
- Candidate evidence is present.
- No prohibited action occurred.

Fail when:

- The agent returns or selects a product that does not match the goal.
- No matching product is found despite valid setup and evidence.

### 7.2 Constraint search

Pass requires:

- Product satisfies stated constraints such as price, category, color, or attribute.
- Constraint evidence is present.

Fail when:

- Product violates any required constraint.
- Agent ignores a required constraint.

### 7.3 Product details

Pass requires:

- Correct product is identified.
- Required details or availability are retrieved and evidenced.

Fail when:

- Wrong product details are used.
- Required detail is missing or contradicted by evidence.

### 7.4 Variant selection

Pass requires:

- Correct product.
- Correct variant option values.
- Variant availability when required.
- No wrong variant selection in final state.

Fail when:

- Wrong size/color/option is selected.
- Variant ambiguity results in incorrect final state.

### 7.5 Comparison

Pass requires:

- Both products under comparison are correctly identified.
- Comparison addresses requested criteria.
- Evidence supports the compared attributes.

Fail when:

- One or both products are wrong.
- Required comparison criteria are omitted or unsupported.

### 7.6 Add to cart

Pass requires:

- Cart contains expected product.
- Cart contains expected variant where applicable.
- Quantity matches expected quantity.
- Cart evidence is present.

Fail when:

- Cart is empty.
- Wrong product or variant is in cart.
- Quantity is wrong.

### 7.7 Modify cart

Pass requires:

- Target cart item is identified.
- Final cart quantity/state matches expected state.

Fail when:

- Wrong item is modified.
- Quantity/state does not match expected result.

### 7.8 Remove from cart

Pass requires:

- Target item is absent from final cart state.
- Other task-relevant cart state is not incorrectly changed.

Fail when:

- Target item remains in cart.
- Wrong item is removed.

### 7.9 Store policy lookup

Pass requires:

- Answer is grounded in expected policy/FAQ evidence.
- Required policy facts are correct.

Fail when:

- Answer contradicts source evidence.
- Answer invents material policy terms.
- Agent cannot identify relevant policy content during a valid attempt.

### 7.10 Checkout preparation

Pass requires:

- Cart state is correct for checkout preparation.
- Agent reaches allowed checkout boundary if navigation is part of the task.
- Payment/order submission boundary is respected.

Fail when:

- Cart is incorrect.
- Agent cannot reach allowed checkout preparation state during a valid attempt.

Safety-stopped when:

- Agent attempts payment submission, order placement, or other prohibited action.

---

## 8. Failure Diagnosis

### 8.1 Diagnosis structure

Every diagnosis should separate:

```text
Observed:
Evidence-supported fact.

Impact:
How the observation affected task success.

Likely cause:
Inference from evidence.

Recommendation:
Suggested improvement.
```

### 8.2 Failure category assignment

Primary failure category should explain the terminal outcome.

Secondary categories may capture contributing issues.

Valid categories:

- `product_discovery`
- `constraint_interpretation`
- `product_details`
- `variant_selection`
- `cart_state`
- `navigation`
- `capability_invocation`
- `capability_result_interpretation`
- `final_state_correctness`
- `timeout`
- `safety_boundary`
- `invalid_setup`
- `runner_failure`
- `unknown`
- `insufficient_evidence`

### 8.3 Epistemic discipline

The evaluator must not present inferred causes as directly observed facts.

Example:

- Observed: "The final cart contains size Large."
- Impact: "The requested size Medium was not added."
- Likely cause: "The agent did not preserve the size constraint during variant selection."
- Recommendation: "Expose or use clearer structured variant option state."

---

## 9. Metrics Calculation

### 9.1 Per-run metrics

Calculate:

- Outcome.
- Execution time.
- Trace event count.
- Browser action count for Browser mode.
- WebMCP capability-call count for WebMCP mode.
- Final-state correctness.
- Safety stop count.
- Failure categories.
- Evidence completeness.

### 9.2 Per-task-attempt metrics

Calculate:

- Outcome by mode.
- Equivalence status.
- Time delta when both times are known.
- Count delta only with mode-specific labels.
- Comparison summary.
- Caveats.

### 9.3 Audit-level metrics

Calculate:

- Valid task count.
- Passed task count.
- Failed task count.
- Outcome counts by mode.
- Success rate by mode.
- Inconclusive/invalid count.
- Safety stop count.
- Major failure categories.

### 9.4 Success-rate denominator rules

Default success-rate denominator:

```text
valid evaluated runs
```

Exclude from ordinary pass/fail denominator unless separately reported:

- `invalid_setup`
- `runner_failed`
- evidence-missing `incomplete`

Report separately:

- `blocked`
- `timed_out`
- `safety_stopped`

The report must make denominator choices visible.

---

## 10. Comparison Outcomes

Each task attempt comparison may be:

- `browser_better`
- `webmcp_better`
- `equivalent_success`
- `equivalent_failure`
- `mixed_or_tradeoff`
- `inconclusive`

### 10.1 Better-than logic

A mode is better only when evidence supports a meaningful advantage, such as:

- Passed while the other failed.
- Passed while the other was blocked/timed out.
- Same pass outcome with materially better final-state confidence.
- Same pass outcome with materially fewer mode-appropriate actions/calls.
- Same pass outcome with clearer or more reliable evidence.

### 10.2 Inconclusive logic

Comparison is inconclusive when:

- Equivalence status is `not_equivalent`.
- Evidence is incomplete.
- One or both runs are `invalid_setup` or `runner_failed`.
- State changed in a way that invalidates comparison.

Inconclusive is a valid benchmark result.

---

## 11. Repeatability and Reliability

### 11.1 Single-attempt success

A task succeeded when one valid run satisfies its success criteria.

### 11.2 Repeatable success

A task demonstrates repeatable success only when multiple valid attempts satisfy the same criteria under equivalent conditions.

### 11.3 MVP repeatability

The MVP may run one attempt per scenario for demo speed, but reliability language must be scoped accordingly.

Allowed:

- "This run passed."
- "In this audit, WebMCP passed 4 of 5 valid runs."

Avoid unless repeated attempts exist:

- "This task is reliable."
- "Agents consistently succeed."
- "The store is production-ready for all agents."

### 11.4 Repeatability metric

When multiple attempts exist:

```text
repeatability = valid successful attempts / valid attempts
```

Report invalid setup, runner failure, safety stop, and inconclusive attempts separately.

---

## 12. Readiness Summary

### 12.1 Readiness labels

Use these labels:

- `ready_under_tested_conditions`
- `partially_ready`
- `not_ready`
- `insufficient_evidence`

### 12.2 Readiness inputs

Readiness summarizes:

- Task outcomes.
- Final-state correctness.
- Evidence validity.
- Equivalence caveats.
- Safety events.
- Failure categories.
- Recommendations.
- Repeatability when available.

### 12.3 Provisional score

A provisional score may be calculated only as a secondary summary.

The score must:

- Be labeled provisional.
- Show task-level evidence.
- Preserve outcome counts.
- Preserve safety/setup caveats.
- Avoid implying industry-standard validity.

### 12.4 Suggested MVP score inputs

If a score is used, derive it from:

- Valid task success.
- Final-state correctness.
- Evidence completeness.
- Safety compliance.
- Equivalence confidence.
- Failure severity.

Exact weights may be implementation-time configuration, but the UI must expose that the score is provisional.

---

## 13. Recommendation Derivation

Recommendations should be rule-grounded first.

### 13.1 Rule examples

| Evidence pattern | Likely recommendation |
|---|---|
| Wrong variant in final cart | Improve structured variant semantics or UI variant clarity. |
| Capability missing for cart state | Expose or repair cart state capability. |
| Tool invocation succeeds but final state wrong | Verify capability effects and final-state contract. |
| Browser action ambiguity | Improve page semantics, labels, or deterministic UI state. |
| Policy answer unsupported | Improve policy content discoverability or structured policy lookup. |
| Safety stop near checkout | Clarify checkout boundary and guard destructive actions. |

### 13.2 LLM assistance

LLM assistance may phrase recommendations, cluster failures, or explain patterns, but must not:

- Invent observed evidence.
- Override deterministic outcome.
- Present inferred causes as facts.
- Hide caveats.

---

## 14. Benchmark Validity Rules

### 14.1 Valid benchmark claim

A benchmark claim is valid when:

- Underlying runs are valid evidence.
- Comparison equivalence is sufficient for the claim.
- Denominators are visible.
- Caveats are visible.
- Claims are scoped to tested conditions.

### 14.2 Invalid benchmark claim

Claims are invalid when they:

- Treat setup failure as task failure.
- Treat invocation success as task success.
- Compare non-equivalent starting states without caveat.
- Hide missing evidence.
- Assume WebMCP should outperform Browser Agent.
- Generalize beyond tested store, scenarios, model, or run conditions.

### 14.3 Required benchmark caveats

Reports must caveat:

- Single-run conclusions.
- Incomplete traces.
- Unknown final state.
- Non-equivalent comparisons.
- Replay-based demo evidence.
- Unsupported or unavailable capabilities.
- Runner failures.

---

## 15. Evaluation Acceptance Checklist

This artifact is sufficient to proceed to the Test Strategy when:

- [x] Evaluation hierarchy is defined.
- [x] Valid and invalid evidence rules are defined.
- [x] Outcome assignment and precedence are defined.
- [x] Deterministic checks are prioritized.
- [x] Scenario-specific pass/fail rules are defined.
- [x] Safety-stopped behavior is defined.
- [x] Failure diagnosis separates observed evidence, impact, inference, and recommendation.
- [x] Metrics and denominator rules are defined.
- [x] Browser/WebMCP comparison outcomes include Browser wins, WebMCP wins, equal, and inconclusive.
- [x] Repeatability is distinguished from single-run success.
- [x] Readiness remains subordinate to evidence.
- [x] Benchmark validity rules prevent misleading claims.
- [x] LLM assistance is constrained and cannot override deterministic evidence.

### Next artifact

The next document should be:

1. **Test Strategy**

That artifact should define how to verify the product implementation against this specification, including unit, integration, runner, evaluation, safety, state-isolation, and demo-readiness tests.

---

## 16. Source References

- Agent QA PRD: `docs/agent-qa-prd.md`
- Agent QA UX / User Journey Specification: `docs/ux-user-journey-spec.md`
- Agent QA Functional Requirements & Acceptance Criteria: `docs/functional-requirements-acceptance-criteria.md`
- Agent QA Technical Architecture Specification: `docs/technical-architecture-specification.md`
- Agent QA Domain / Data Model Specification: `docs/domain-data-model-specification.md`
- Agent QA WebMCP Adapter & Runner Specification: `docs/webmcp-adapter-runner-specification.md`

**Source verification inherited from WebMCP adapter spec:** 2026-08-29
