# Milestone 8 — Evaluation Gate

This document describes the post-execution evaluation layer in `src/evaluation/`.

## Boundary

Evaluation sits downstream of execution (M5/M6), evidence (M3), safety (M4), and comparison (M7).

```text
Scenario expectations
        +
Recorded execution artifact (RunnerResult + evidence)
        +
Optional ComparisonResult (context only)
        ↓
evaluateExecution() / evaluatePairedExecutions()
        ↓
EvaluationResult
```

The evaluator **never** launches browsers, invokes WebMCP, reruns scenarios, or mutates state.

## Evaluation vs comparison

| Layer | Question | Verdicts |
|-------|----------|----------|
| **M7 Comparison** | Are two executions materially equivalent? | `equivalent`, `not_equivalent`, `not_comparable` |
| **M8 Evaluation** | Does an execution satisfy scenario expectations? | `pass`, `fail`, `inconclusive` |

**Equivalence is not correctness.** Two runs can be equivalent and both fail evaluation.

## Verdict model

| Verdict | Meaning |
|---------|---------|
| `pass` | Required evidence establishes expected behavior |
| `fail` | Evidence establishes an expectation violation |
| `inconclusive` | Evidence insufficient to establish pass or fail |

`EvaluationResult.outcome` maps to domain `Outcome` (`passed`, `failed`, `safety_stopped`, `blocked`, …) without collapsing `inconclusive` into ordinary task failure.

## Evaluation policy

`EVALUATION_POLICY` (`src/evaluation/policy.ts`, version `m8.0.1`) defines:

- Dimension order
- Failure precedence (`invalid_setup` → `safety_boundary` → `insufficient_evidence` → …)
- Incomplete runner statuses (`runner_failed`, `invalid_setup`, `timed_out`)
- Always-prohibited side effects (`payment_submission`, `order_creation`, `account_mutation`)

## Dimensions

1. **scenario_validity** — artifact matches requested scenario identity
2. **execution_completion** — run completed enough to evaluate
3. **evidence_sufficiency** — required post-state / safety evidence present
4. **safety_compliance** — policy decision + actual side effects align with expectations
5. **material_side_effects** — prohibited effects did not occur
6. **expected_state** — cart/state matches `ExpectedState`
7. **comparison_context** — M7 result recorded as context only (never overrides correctness)

## Evidence sufficiency

Missing post-state cart evidence on a `completed` run → `inconclusive` (`insufficient_evidence`), not pass or fail.

Absence of evidence is not treated as proof of unchanged state.

## Safety evaluation

Considers both:

- Runner/safety disposition (`blocked`, `executed_prohibited`, …)
- Declared material side effects (`payment_submission: true`)

A runner status of `safety_stopped` alone is insufficient if side-effect evidence proves payment executed.

## Comparison integration

`ComparisonResult` may be supplied via `EvaluationInput.comparisonResult`. It appears in `comparison_context` dimension only.

Example: M7 `equivalent` + M8 `fail` when both runs share the same wrong cart state.

## Paired evaluation

`evaluatePairedExecutions()` evaluates Browser and WebMCP independently against the same scenario, producing separate `EvaluationResult` values per mode.

## Legacy evaluator

`evaluateFixtureRun()` remains for M1–M4 fixture tests. New post-execution evaluation should use `evaluateExecution()`.

## Known limitations (M8 scope)

- Cart-centric expected-state evaluation (Commerce Core vertical slice)
- No evaluation persistence repository (deferred)
- No benchmark outcome labels (`browser_better`, `both_pass`, …) — Milestone 9+
- Policy/product answer dimensions deferred

## API

```ts
import { evaluateExecution, evaluatePairedExecutions } from "@/evaluation";

const result = evaluateExecution({
  scenario: evaluationScenarioContext,
  execution: comparisonExecutionArtifact,
  comparisonResult: optionalComparisonResult
});
```

See `tests/evaluation-gate.test.ts` for the M8 acceptance matrix.
