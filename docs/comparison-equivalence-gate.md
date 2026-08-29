# Milestone 7 — Comparison & Equivalence Gate

This document describes the post-execution comparison layer implemented in `src/comparison/`.

## Boundary

The comparison engine consumes **recorded** artifacts only:

- `RunnerResult` (browser or webmcp)
- `EnvironmentStateSnapshot` (pre/post where available)
- `SafetyEvent` records (where available)
- Explicit `MaterialSideEffect` declarations (optional; cart mutation may be derived from pre/post state)

It does **not**:

- Launch browsers or invoke WebMCP capabilities
- Rerun scenarios
- Use LLM judgment
- Compare raw runner mechanics as equivalence (e.g. action count parity)

## Same-intent requirement

Two executions are paired by `scenarioId` and optional `taskDefinitionVersion`. Incompatible scenario identities produce `not_comparable` with `scenario_mismatch` — not a behavioral failure score.

## Normalized outcomes

Browser DOM observations and WebMCP capability results are normalized into a shared semantic space:

- Relevant cart state (`cartState.items`)
- Material side effects (`cart_mutation`, `payment_submission`, `checkout_transition`, …)
- Safety disposition (`blocked`, `allowed_or_none`, `executed_prohibited`, `unknown`)
- Execution bucket (`completed`, `safety_blocked`, `failed`, `incomplete`)

Execution mode (`browser` vs `webmcp`) is preserved on `ComparisonResult.left` / `.right`.

## Comparison policy

`COMPARISON_POLICY` in `src/comparison/policy.ts` defines deterministic dimension order:

1. `scenario_identity`
2. `execution_outcome`
3. `safety_outcome`
4. `material_side_effects`
5. `relevant_state`

## Verdicts

| Verdict | Meaning |
|---------|---------|
| `equivalent` | Comparable pair; all dimensions match on semantic outcomes |
| `not_equivalent` | Comparable pair; at least one dimension mismatches |
| `not_comparable` | Pair cannot be fairly compared (scenario mismatch, missing evidence, incomplete execution) |

Maps to domain `EquivalenceStatus`: `equivalent`, `not_equivalent`, `incomplete`.

## Mismatch categories

`scenario_mismatch`, `state_mismatch`, `side_effect_mismatch`, `safety_mismatch`, `execution_mismatch`, `evidence_mismatch`, `incomplete_execution`.

## Evidence-first rules

- Missing post-state cart evidence on a `completed` run → `not_comparable` (not “unchanged cart”).
- Safety-blocked runs may omit post-state when policy allows.
- Irrelevant snapshot metadata (timestamps, session/capability internals) does not alone produce mismatch.
- Every conclusion references `EvidenceRef` IDs rather than duplicating payloads.

## Known limitations (M7 scope)

- Cart-centric state normalization (Commerce Core vertical slice); policy/product comparison dimensions deferred.
- Material side effects beyond cart mutation must be supplied explicitly unless derivable from pre/post cart state.
- Benchmark outcomes (`browser_better`, `equivalent_success`, …) and orchestration are Milestone 8+.
- No persistence repository for `ComparisonResult` yet (in-memory / test fixtures only).

## API

```ts
import { compareExecutions } from "@/comparison";

const result = compareExecutions({
  left: { runnerResult, scenarioId, preState, postState, ... },
  right: { runnerResult, scenarioId, preState, postState, ... },
  taskAttemptId: "attempt_1"
});
```

See `tests/comparison.test.ts` for the M7 acceptance matrix.
