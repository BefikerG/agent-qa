# Agent QA

Evidence-first evaluation and benchmarking infrastructure for comparing **Browser Agent** and **WebMCP** execution against deterministic commerce scenarios.

Agent QA is built so that claims about agent performance are backed by structured traces, evidence, final-state verification, and deterministic evaluation — not by tool-invocation success alone.

## Problem

Modern agent demos often treat a successful action or capability call as proof that a task succeeded. That is not enough for trustworthy benchmarking.

- **Invocation success ≠ task success.** A tool can return successfully while the cart, variant, or policy answer is still wrong.
- **Final-state evidence matters.** Outcomes should be grounded in observed state, not agent self-report.
- **Fair comparison requires equivalent conditions.** Browser and WebMCP runs must share task definitions, safety policy, and comparable evidence.
- **Unknown must stay explicit.** Missing or inconclusive evidence must not be reported as success.
- **Safety stops are first-class.** Payment, order, and other prohibited actions must stop distinctly from ordinary task failure.

## Current status

**Milestones 0–11 are complete.**

The repository currently includes:

- Foundation (Next.js + TypeScript, config, logging, CI)
- Domain contracts and fixture-only evaluation
- Deterministic Commerce Core scenario corpus
- SQLite-backed trace/evidence persistence
- Deterministic safety policy and interception guard
- Browser Runner (Playwright Chromium) against a local deterministic fixture store
- WebMCP Runner with capability discovery, normalization, and `document.modelContext` invocation
- **Comparison & Equivalence Gate** — deterministic post-execution Browser vs WebMCP comparison
- **Evaluation Gate** — deterministic post-execution scenario evaluation (`pass` / `fail` / `inconclusive`)
- **Benchmark / Comparison Gate** — §10 benchmark outcomes + explicit §9.4 denominators on top of M7/M8
- **Diagnosis & Recommendation Gate** — rule-based §8 diagnosis blocks + §13 recommendations on top of M8/M9
- **Demo / Readiness Gate** — Connect → Define → Run → Understand cockpit over the existing engine

**Next implementation gate:** Milestone 12 — End-to-End Vertical Slice Gate (see implementation plan).

Live Shopify/production storefront execution is **not** claimed; the demo uses a labeled reference benchmark fixture environment.

## Architecture

```text
Scenario
   ↓
Execution
   ↓
Trace
   ↓
Evidence
   ↓
Final-State Verification
   ↓
Deterministic Evaluation
   ↓
Comparison
   ↓
Diagnosis / Recommendation
```

```text
                 ┌── Browser Runner (DOM actions)
Scenario intent ─┤
                 └── WebMCP Runner (document.modelContext tools)
                          ↓
                    SafetyGuard (M4)
                          ↓
                    Observation + Evidence + Trace
                          ↓
                       RunnerResult
```

Runners may differ in mechanics. They share scenario intent, safety policy, evidence/trace contracts, and `RunnerResult`. Runners do **not** assign task pass/fail.

### Comparison boundary (Milestone 7)

```text
RunnerResult A + Evidence A
RunnerResult B + Evidence B
Scenario intent
        ↓
Comparison Engine (post-execution only)
        ↓
ComparisonResult
  ├── equivalent | not_equivalent | not_comparable
  ├── dimensionResults (state, side effects, safety, execution)
  └── evidenceRefs (provenance, not duplicated payloads)
```

The comparator never reruns browser or WebMCP execution. It normalizes semantically relevant outcomes (cart state, material side effects, safety disposition) and prefers `not_comparable` over invented equivalence when evidence is incomplete.

### Evaluation boundary (Milestone 8)

```text
Scenario expectations + recorded execution artifact
        ↓
Evaluation Engine (post-execution only)
        ↓
EvaluationResult
  ├── pass | fail | inconclusive
  ├── dimensionResults (state, safety, side effects, evidence sufficiency)
  └── evidenceRefs + structured reasons
```

Evaluation is distinct from comparison: **equivalence is not correctness**. M7 `ComparisonResult` may be supplied as context only; it never overrides scenario correctness.

### Benchmark boundary (Milestone 9)

```text
M7 ComparisonResult + M8 EvaluationResult × mode (+ optional RunMetrics)
        ↓
benchmarkTaskAttempt() (post-evaluation only)
        ↓
BenchmarkComparisonResult
  ├── browser_better | webmcp_better | equivalent_success |
  │   equivalent_failure | mixed_or_tradeoff | inconclusive
  ├── equivalenceStatus copied from M7 (never recomputed)
  ├── explicit §9.4 denominator report (exclusions visible)
  └── mode-specific counts labeled (never merged unlabeled)
```

`not_equivalent` cannot produce an unqualified winner claim. See `docs/benchmark-comparison-gate.md`.

### Diagnosis boundary (Milestone 10)

```text
M8 EvaluationResult (+ optional M7/M9 context)
        ↓
diagnoseAndRecommend() (rule-based only)
        ↓
DiagnosisResult
  ├── Observed / Impact / Likely cause / Recommendation
  ├── evidenceRefs + confidence/caveats
  └── mode-specific paired diagnoses when failures differ
```

Likely cause is inference, never presented as observed fact. See `docs/diagnosis-recommendation-gate.md`.

### Demo / readiness boundary (Milestone 11)

```text
CONNECT → DEFINE → RUN → UNDERSTAND
        ↓
UI / API orchestration
        ↓
Existing M5–M10 engines (no parallel evaluation logic)
        ↓
Structured DemoRunResult (equivalence, correctness, benchmark, diagnosis, readiness)
```

Fixture evidence is labeled. See `docs/demo-readiness-gate.md`.

### WebMCP Runner lifecycle (Milestone 6)

```text
Page modelContext tools
   ↓
Discovery + normalization
   ↓
Capability selected
   ↓
SafetyGuard
   ├── BLOCK/STOP → safety evidence (executeTool never called)
   └── ALLOW → document.modelContext.executeTool → observation → capability.invoked trace
```

## Implemented capabilities

Accurately reflecting Milestones 0–11:

- Next.js + TypeScript foundation
- Domain enums, models, and validation helpers
- Deterministic Commerce Core scenario corpus
- Fixture-only deterministic evaluation
- Outcome precedence, metrics helpers, and recommendation derivation
- SQLite-backed typed repositories (`node:sqlite` / `DatabaseSync`)
- Structured traces with append-only ordering
- Evidence, state-snapshot, and final-state evidence persistence
- Safety-event persistence
- Provenance labels (`live` / `replay` / `fixture`)
- Recursive redaction/sanitization before persistence
- Artifact serialization/validation and invalid-artifact rejection
- Deterministic MVP safety policy
- Safety intent classification
- Safety interception (`allow` / `block` / `stop`, with `executeAction: false` on interception)
- Browser Runner with Playwright Chromium
- Local deterministic browser fixture storefront
- Pre/post browser state snapshots and browser action traces
- WebMCP capability adapter (discovery + normalization + invocation)
- WebMCP Runner against a deterministic `document.modelContext` fixture
- Deterministic comparison engine (`compareExecutions`) for Browser vs WebMCP equivalence
- Evidence-backed `ComparisonResult` with dimension-level mismatch classification
- Deterministic evaluation engine (`evaluateExecution`) against scenario expectations
- Three-way evaluation verdicts with evidence sufficiency and safety dimensions
- Benchmark comparison engine (`benchmarkTaskAttempt`) with §10 outcomes and §9.4 denominators
- Rule-based diagnosis engine (`diagnoseAndRecommend`) with epistemic Observed/Impact/Likely cause/Recommendation split
- Demo orchestration + readiness summary (`runDemoAudit`, `deriveReadinessSummary`)
- Product cockpit UI: Connect → Define → Run → Understand
- Automated Vitest suite and GitHub Actions CI (including Chromium install)

## Repository structure

```text
docs/                 Approved specification chain (source of truth)
src/config/           Environment/configuration loading
src/domain/           Enums, models, repository contracts, validation
src/fixtures/         Deterministic fixtures, scenario corpus, browser/WebMCP HTML fixtures
src/scenarios/        Commerce Core scenario exports
src/evidence/         Trace helpers and artifact serialization
src/repositories/     SQLite-backed trace/evidence repositories
src/safety/           Safety policy, intent, decision, and guard
src/adapters/webmcp/  WebMCP discovery, normalization, invocation adapter
src/runners/browser/  Playwright Browser Runner (Milestone 5)
src/runners/webmcp/   WebMCP Runner (Milestone 6)
src/comparison/       Post-execution equivalence engine (Milestone 7)
src/evaluation/       Post-execution evaluation engine + legacy fixture evaluator (Milestone 8)
src/orchestration/    Demo audit orchestration (Milestone 11)
src/results/          Metrics, denominators, benchmark, diagnosis, readiness (M9–M11)
src/lib/              Logging, errors, redaction
tests/                Automated verification
app/                  Demo cockpit UI + API routes
```

## Development commands

```bash
npm install
npx playwright install chromium
npm run typecheck
npm test
npm run build
npm run ci
npm audit --audit-level=moderate
```

Optional local development server:

```bash
npm run dev
```

Browser verification of the demo journey (dev server must be running):

```bash
node tests/demo-browser-verify.mjs
```

## Verification baseline

Current local verification baseline after Milestones 0–6:

| Check | Expected |
|-------|----------|
| `npm run typecheck` | Pass |
| `npm test` | Pass (57 tests at Milestone 6) |
| `npm run build` | Pass |
| `npm run ci` | Pass |
| `npm audit --audit-level=moderate` | 0 moderate-or-higher vulnerabilities |

Re-run these commands after pulling to confirm your environment matches. Browser and WebMCP runner tests require Playwright Chromium.

## Milestone history

| Milestone | Commit | Summary |
|-----------|--------|---------|
| 0 — Foundation | `cb0b7eb` | Initialize Agent QA foundation |
| 1 — Domain | `90463dd` | Add domain contracts and fixture evaluation |
| 2 — Scenario Fixtures | `46028ac` | Add deterministic scenario corpus |
| 3 — Trace & Evidence | `4e36d81` | Add SQLite trace and evidence persistence |
| 4 — Safety | `4eab019` | Add deterministic safety policy and interception guard |
| Publication | `fb02081` | docs: prepare repository for hackathon publication |
| 5 — Browser Runner | `be2904d` | Add Playwright Browser Runner for fixture scenarios |
| 6 — WebMCP Runner | `0aa6213` | Add WebMCP Runner with discovery and safe invocation |
| 7 — Comparison | `925895a` | Add deterministic comparison engine for Browser vs WebMCP equivalence |
| 8 — Evaluation | `40961b9` | Post-execution evaluation gate |
| 9 — Benchmark | `18c6c07` | Benchmark outcomes + explicit denominators on M7/M8 |
| 10 — Diagnosis | `3835100` | Rule-based diagnosis & recommendations on M8/M9 |
| 11 — Demo / Readiness | _(this milestone)_ | Connect→Define→Run→Understand cockpit |

The project advances gate-by-gate. Later milestones must not be assumed complete until their commits and verification pass.

## Documentation

Approved specifications in `docs/`:

1. `docs/agent-qa-prd.md`
2. `docs/ux-user-journey-spec.md`
3. `docs/functional-requirements-acceptance-criteria.md`
4. `docs/technical-architecture-specification.md`
5. `docs/domain-data-model-specification.md`
6. `docs/webmcp-adapter-runner-specification.md`
7. `docs/agent-evaluation-benchmark-specification.md`
8. `docs/test-strategy.md`
9. `docs/implementation-plan.md`

These documents are the source of truth for product intent, contracts, and sequencing.

## Evidence philosophy

- Evidence before claims
- Unknown is not success
- Invocation success is not task success
- Replay/fixture evidence must be labeled and must not masquerade as live execution
- Safety stops are distinct from ordinary failures
- Sensitive information must not enter retained artifacts

## Current limitations

- Live Shopify/production storefront WebMCP is **not** required for the WebMCP Runner gate (local `document.modelContext` fixture is used)
- Evaluation/comparison/benchmark/diagnosis persistence repositories are **not** yet implemented
- Live arbitrary storefront onboarding is **not** supported
- Product multi-user/auth/billing is deferred
- The project is still being built milestone-by-milestone

## Known runtime note

Trace/evidence persistence uses Node’s built-in `node:sqlite` (`DatabaseSync`) to satisfy the SQLite repository requirement without an extra native dependency. Node may emit an experimental warning for this module; that is a known runtime characteristic of the current Milestone 3 implementation.

## License / hackathon use

This repository is prepared for Devpost WebMCP hackathon review and auditability. Treat incomplete milestones as incomplete: planned capabilities are documented in `docs/implementation-plan.md`, not claimed as finished product behavior.
