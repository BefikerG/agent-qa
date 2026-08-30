# Milestone 10 — Diagnosis & Recommendation Gate

This document describes the post-benchmark diagnosis layer in `src/results/diagnosis.ts` and `src/results/recommendation-rules.ts`.

## Authoritative specification quotes

From `docs/agent-evaluation-benchmark-specification.md`:

### §8.1 Diagnosis structure

> Every diagnosis should separate:
>
> ```text
> Observed:
> Evidence-supported fact.
>
> Impact:
> How the observation affected task success.
>
> Likely cause:
> Inference from evidence.
>
> Recommendation:
> Suggested improvement.
> ```

### §8.3 Epistemic discipline

> The evaluator must not present inferred causes as directly observed facts.

### §13.1 Rule examples

| Evidence pattern | Likely recommendation |
|---|---|
| Wrong variant in final cart | Improve structured variant semantics or UI variant clarity. |
| Capability missing for cart state | Expose or repair cart state capability. |
| Tool invocation succeeds but final state wrong | Verify capability effects and final-state contract. |
| Browser action ambiguity | Improve page semantics, labels, or deterministic UI state. |
| Safety stop near checkout | Clarify checkout boundary and guard destructive actions. |

## Boundary

```text
M8 EvaluationResult (+ optional M7 ComparisonResult + M9 BenchmarkComparisonResult)
        ↓
matchDiagnosisRule() / diagnoseAndRecommend()
        ↓
DiagnosisResult + Recommendation[]
```

M10 **never**:

- Recalculates M8 verdict / failure precedence
- Redefines M9 benchmark outcomes
- Uses an LLM
- Emits readiness scores or UI (M11)

## Epistemic split (mandatory)

| Field | Meaning |
|-------|---------|
| `observed` | Directly supported by evidence |
| `impact` | Demonstrated consequence |
| `likelyCause` | Explicitly marked inference |
| `recommendation` | Rule-grounded response |

Every shipped rule answers: evidence trigger, observation validity, inference boundary, why the recommendation follows.

## API

```ts
import { diagnoseAndRecommend, diagnosePairedExecutions } from "@/results";

const diagnosis = diagnoseAndRecommend({
  auditId,
  evaluation,
  finalStateEvidence,
  signals: { capabilityInvokedSuccessfully: true },
  comparison,
  benchmark
});
```

Mode-specific failures stay separate via `diagnosePairedExecutions`.

See `tests/diagnosis-gate.test.ts` for the M10 acceptance matrix.
