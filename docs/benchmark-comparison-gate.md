# Milestone 9 — Benchmark / Comparison Gate

This document describes the post-evaluation benchmark layer in `src/results/`.

## Authoritative specification quotes

From `docs/agent-evaluation-benchmark-specification.md`:

### §9.4 Success-rate denominator rules

> Default success-rate denominator:
>
> ```text
> valid evaluated runs
> ```
>
> Exclude from ordinary pass/fail denominator unless separately reported:
>
> - `invalid_setup`
> - `runner_failed`
> - evidence-missing `incomplete`
>
> Report separately:
>
> - `blocked`
> - `timed_out`
> - `safety_stopped`
>
> The report must make denominator choices visible.

### §10 Comparison Outcomes

> Each task attempt comparison may be:
>
> - `browser_better`
> - `webmcp_better`
> - `equivalent_success`
> - `equivalent_failure`
> - `mixed_or_tradeoff`
> - `inconclusive`

### §10.1 Better-than logic

> A mode is better only when evidence supports a meaningful advantage, such as:
>
> - Passed while the other failed.
> - Passed while the other was blocked/timed out.
> - Same pass outcome with materially better final-state confidence.
> - Same pass outcome with materially fewer mode-appropriate actions/calls.
> - Same pass outcome with clearer or more reliable evidence.

### §10.2 Inconclusive logic

> Comparison is inconclusive when:
>
> - Equivalence status is `not_equivalent`.
> - Evidence is incomplete.
> - One or both runs are `invalid_setup` or `runner_failed`.
> - State changed in a way that invalidates comparison.
>
> Inconclusive is a valid benchmark result.

## Boundary

```text
M7 ComparisonResult (equivalence authority)
        +
M8 EvaluationResult × mode (correctness authority)
        +
optional RunMetrics × mode
        ↓
benchmarkTaskAttempt()
        ↓
BenchmarkComparisonResult
```

M9 **never**:

- Reruns Browser or WebMCP
- Recomputes or reinterprets M7 equivalence
- Duplicates M8 evaluation / failure precedence
- Assumes WebMCP superiority
- Merges browser action counts and WebMCP call counts into an unlabeled metric

## Authority split

| Layer | Authority | Consumed by M9 as |
|-------|-----------|-------------------|
| M7 | Equivalence | `equivalenceStatus` / `verdict` copied verbatim |
| M8 | Correctness | `EvaluationResult.verdict` / `outcome` consumed as-is |
| M9 | Benchmark claim | Six §10 outcome labels + explicit §9.4 denominators |

`not_equivalent` **must not** become a winner claim → `inconclusive`.

## Denominators

`buildDenominatorReport()` makes exclusions visible. When there are zero valid evaluated runs, `successRate` is **undefined** (incomplete evidence must not invent a percentage).

## API

```ts
import { benchmarkTaskAttempt, buildDenominatorReport } from "@/results";

const result = benchmarkTaskAttempt({
  comparison: comparisonResult,
  browserEvaluation,
  webmcpEvaluation,
  browserMetrics,
  webmcpMetrics
});
```

See `tests/benchmark-gate.test.ts` for the M9 acceptance matrix.

## Out of scope

- Diagnosis / recommendations (Milestone 10)
- Readiness summary / demo UI (Milestone 11)
- Persistence repositories for benchmark results
