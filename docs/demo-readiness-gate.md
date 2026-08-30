# Milestone 11 — Demo / Readiness Gate

Product surface that exposes the frozen M5–M10 evaluation engine.

## Journey

```text
CONNECT → DEFINE → RUN → UNDERSTAND
```

## Authority

The UI/orchestration layer **renders** outputs from:

- M7 `compareExecutions`
- M8 `evaluatePairedExecutions`
- M9 `benchmarkTaskAttempt`
- M10 `diagnosePairedExecutions`

It does **not** recalculate correctness, equivalence, benchmark outcomes, denominators, or diagnosis rules.

## Readiness

Labels from `docs/agent-evaluation-benchmark-specification.md` §12.1:

- `ready_under_tested_conditions`
- `partially_ready`
- `not_ready`
- `insufficient_evidence`

Implemented in `src/results/readiness.ts` from existing evaluation/benchmark/diagnosis evidence. Provisional scores are labeled provisional.

## Evidence provenance

Demo execution uses the controlled **reference benchmark fixture** environment. Fixture/replay evidence is labeled and must not masquerade as live production.

## APIs

- `GET /api/health`
- `GET /api/connect`
- `GET /api/scenarios`
- `POST /api/demo/run`

## Browser verification

With `npm run dev` running:

```bash
node tests/demo-browser-verify.mjs
```
