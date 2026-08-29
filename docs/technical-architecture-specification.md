# Agent QA — Technical Architecture Specification

**Document status:** Draft v0.1 — Hackathon MVP
**Product:** Agent QA
**Primary sources:** `docs/agent-qa-prd.md`, `docs/ux-user-journey-spec.md`, `docs/functional-requirements-acceptance-criteria.md`
**Primary domain:** Ecommerce
**Initial reference environment:** Shopify development store
**Initial agent interface:** WebMCP
**Challenge:** OpenAI WebMCP Challenge 2026
**North-star question:** Can an AI agent reliably accomplish the user's goal?

---

## 1. Purpose

This document defines the technical architecture for the Agent QA hackathon MVP.

It decides the application shape, execution boundaries, runner abstraction, fairness model, trace/evidence architecture, deterministic evaluation path, safety enforcement, Shopify adapter boundary, local development model, and deployment strategy.

The architecture is designed around the hardest technical question:

> **How do we make Browser Agent vs WebMCP Agent a genuinely fair, reproducible experiment?**

The dashboard exists to expose evidence. The technical core is the controlled execution and evaluation system.

---

## 2. Architectural Goals

1. **Fair comparison first.**
   Browser Agent and WebMCP Agent must run against equivalent task, store, state, and safety constraints.

2. **Task outcome over agent narration.**
   Evaluation must inspect evidence and final state rather than trusting the agent's self-report.

3. **Trace as source of truth.**
   Every meaningful preparation, action, tool call, state check, failure, safety stop, and evaluation decision must emit evidence.

4. **Adapter boundaries over protocol coupling.**
   Shopify and WebMCP/UCP details must stay behind target and capability adapters.

5. **Hackathon practicality.**
   Prefer a small, coherent TypeScript system that can run reliably in local demo and container deployment.

6. **No real purchase risk.**
   Safety controls must exist in task definitions, runner guards, and final evaluation.

---

## 3. Selected Technology Stack

### 3.1 Application

- **Language:** TypeScript.
- **Frontend/application framework:** Next.js with React.
- **Styling:** Tailwind CSS with a small local component set.
- **API layer:** Next.js route handlers for audit/run/results operations.
- **Runtime:** Node.js.

Rationale: TypeScript keeps UI, API, runner contracts, task definitions, traces, and evaluators in one type system. Next.js gives enough product velocity for the hackathon while still supporting API routes and server-side orchestration.

### 3.2 Runner execution

- **Browser automation:** Playwright with Chromium.
- **Browser Agent mode:** Playwright-driven page/UI/DOM interaction without using WebMCP capabilities.
- **WebMCP Agent mode:** Playwright-controlled Chromium page/session with a WebMCP adapter that discovers and invokes page-exposed capabilities where available.
- **Run orchestration:** A Node.js worker-style service invoked by the API layer.

Rationale: Playwright gives deterministic browser-context setup, storage-state isolation, screenshots if needed, network/page instrumentation, and a practical way to run both modes under comparable browser conditions.

### 3.3 Storage

- **Hackathon MVP storage:** SQLite through a typed repository layer.
- **Stored evidence:** audits, tasks, runs, trace events, evaluations, metrics, recommendations, and environment snapshots.
- **Storage boundary:** all persistence access goes through repositories; product/domain code must not depend directly on SQLite.

Rationale: SQLite is simple and reliable for local demo and single-container deployment. A repository boundary preserves the option to move to Postgres later without changing runner/evaluation logic.

### 3.4 Deployment

- **Primary demo mode:** local development run on the presenter's machine.
- **Secondary deployment mode:** single long-lived container hosting Next.js, API routes, runner worker, SQLite volume, and Playwright browsers.
- **Avoid for MVP:** serverless-only deployment for live runs because browser automation and long-running agent tasks are a poor fit for short stateless functions.

---

## 4. System Overview

```text
┌──────────────────────────┐
│        Agent QA UI        │
└────────────┬─────────────┘
             │
┌────────────▼─────────────┐
│      Audit / Run API      │
└────────────┬─────────────┘
             │
┌────────────▼─────────────┐
│   Run Orchestration       │
└──────┬─────────────┬─────┘
       │             │
┌──────▼──────┐ ┌────▼────────┐
│ Browser     │ │ WebMCP      │
│ Runner      │ │ Runner      │
└──────┬──────┘ └────┬────────┘
       │             │
┌──────▼─────────────▼───────┐
│ Target Adapter / Store      │
│ State Adapter / Safety      │
└────────────┬───────────────┘
             │
┌────────────▼─────────────┐
│ Evaluation Engine         │
└────────────┬─────────────┘
             │
┌────────────▼─────────────┐
│ Trace / Evidence Store    │
└────────────┬─────────────┘
             │
┌────────────▼─────────────┐
│ Results / Readiness       │
└──────────────────────────┘
```

### 4.1 Major components

| Component | Responsibility |
|---|---|
| Agent QA UI | Audit selection, run progress, comparison, replay, failure detail, readiness summary. |
| Audit / Run API | Creates audits, starts runs, returns run status, traces, metrics, and results. |
| Run Orchestration | Validates setup, creates paired mode runs, controls lifecycle, coordinates evaluation. |
| Runner Abstraction | Common interface for Browser Agent and WebMCP Agent execution. |
| Browser Runner | Executes tasks through page/UI/DOM interaction. |
| WebMCP Runner | Executes tasks through page/session-exposed structured capabilities. |
| Target Adapter | Encapsulates Shopify reference-store behavior. |
| Store State Adapter | Establishes, resets, snapshots, and verifies cart/product/session state. |
| Safety Guard | Blocks or stops prohibited actions across both modes. |
| Evaluation Engine | Determines terminal outcomes from task criteria and evidence. |
| Trace / Evidence Store | Records ordered evidence and exposes replay data. |
| Results Service | Computes metrics, comparison, failure diagnosis, recommendations, and readiness. |

---

## 5. Repository and Module Boundaries

The MVP should use a single repository with clear internal boundaries:

```text
app/
  UI routes and API route handlers

src/domain/
  Audit, task, run, trace, outcome, metric, and failure domain types

src/scenarios/
  Commerce Core task definitions and success criteria

src/orchestration/
  Audit creation, run scheduling, paired comparison coordination

src/runners/
  Runner interface, Browser runner, WebMCP runner

src/adapters/
  Shopify target adapter, WebMCP capability adapter, browser state adapter

src/evaluation/
  Final-state checks, outcome assignment, failure classification

src/results/
  Metrics, comparison, readiness, recommendations

src/safety/
  Safety policy and runner guards

src/repositories/
  Typed persistence interfaces and SQLite implementation
```

### Boundary rules

- UI must read results through API routes, not runner internals.
- Runners must emit trace events and observed state, not assign final business outcomes directly.
- Evaluation assigns terminal task outcomes.
- Results service calculates metrics and readiness from evaluated runs.
- Shopify-specific code belongs only in adapters.
- WebMCP/UCP-specific code belongs only in the WebMCP adapter/runner.
- Scenario definitions describe capabilities and success criteria, not fixed Shopify tool names.

---

## 6. Core Interfaces

This section defines architectural contracts. Exact TypeScript names may change during implementation, but these boundaries must remain.

### 6.1 Runner interface

```ts
interface AgentRunner {
  mode: "browser" | "webmcp";
  prepare(context: RunContext): Promise<PreparedRun>;
  execute(prepared: PreparedRun): Promise<RunExecutionResult>;
  cleanup(prepared: PreparedRun): Promise<void>;
}
```

Runner responsibilities:

- Prepare an isolated execution context.
- Attempt the task.
- Emit trace events.
- Return observed evidence.
- Stop when instructed by safety or timeout.
- Avoid assigning final pass/fail except for runner/system failures.

### 6.2 Target adapter interface

```ts
interface TargetAdapter {
  targetKind: "shopify";
  checkReachability(target: TargetConfig): Promise<TargetStatus>;
  prepareScenario(task: TaskDefinition): Promise<ScenarioSetupResult>;
  createRunSession(mode: ExecutionMode): Promise<RunSession>;
  cleanupRunSession(session: RunSession): Promise<void>;
}
```

Target adapter responsibilities:

- Resolve the reference storefront.
- Check whether the store is reachable.
- Prepare scenario-specific target state where possible.
- Provide isolated or resettable sessions for runs.
- Keep Shopify-specific mechanics out of domain logic.

### 6.3 Store state adapter interface

```ts
interface StoreStateAdapter {
  snapshot(session: RunSession): Promise<StateSnapshot>;
  resetForTask(session: RunSession, task: TaskDefinition): Promise<StateResetResult>;
  verifyFinalState(session: RunSession, task: TaskDefinition): Promise<FinalStateEvidence>;
}
```

Store state responsibilities:

- Capture pre-run state.
- Reset or establish task state when needed.
- Verify final state for evaluator input.
- Report uncertainty explicitly.

### 6.4 Trace sink interface

```ts
interface TraceSink {
  emit(event: TraceEventInput): Promise<void>;
}
```

Trace responsibilities:

- Assign stable event order.
- Capture timestamps.
- Store safe summaries.
- Link events to audit, task, run, and execution mode.
- Preserve partial traces when failures occur.

### 6.5 Evaluation interface

```ts
interface EvaluationEngine {
  evaluate(input: EvaluationInput): Promise<EvaluationResult>;
}
```

Evaluation responsibilities:

- Apply task success criteria.
- Inspect final-state evidence.
- Consider safety, timeout, setup, and runner status.
- Assign exactly one terminal outcome.
- Produce a human-readable explanation.

---

## 7. Execution Architecture

### 7.1 Audit start

```text
User starts audit
→ API validates target configuration
→ Orchestrator creates audit
→ Scenario definitions are loaded
→ Store reachability is checked
→ Audit becomes Ready or Invalid setup
```

### 7.2 Comparison run

```text
User starts comparison
→ Orchestrator creates one task attempt
→ Orchestrator creates two runs:
   - Browser Agent run
   - WebMCP Agent run
→ Target/state adapter prepares equivalent starting state
→ Browser runner executes
→ WebMCP runner executes
→ State adapter verifies final state for each mode
→ Evaluation engine assigns outcomes
→ Results service calculates comparison/readiness
```

### 7.3 Parallel vs sequential execution

MVP default: **sequential execution with explicit reset/isolation between modes**.

Order:

1. Prepare Browser Agent session.
2. Run Browser Agent.
3. Snapshot and evaluate Browser result.
4. Reset or recreate target/session state.
5. Prepare WebMCP Agent session.
6. Run WebMCP Agent.
7. Snapshot and evaluate WebMCP result.
8. Compare with equivalence flags.

Rationale: sequential execution is easier to inspect and demo. The architecture must record and display any reset failure or state difference.

Parallel execution may be added later only if session isolation is strong enough to prevent cross-run mutation.

---

## 8. Fairness and State Isolation Architecture

Fairness is enforced through a `ComparisonControl` layer inside orchestration.

### 8.1 Fairness contract

Every comparable run pair must record:

- Same task definition ID/version.
- Same human-readable goal.
- Same target storefront.
- Same target product/variant/policy fixture where relevant.
- Same safety policy.
- Same timeout policy.
- Same model/agent configuration where practical.
- Starting-state snapshot for each mode.
- State reset/isolation result between modes.
- Known differences and caveats.

### 8.2 Session isolation strategy

MVP strategy:

- Use a fresh Playwright browser context for each run.
- Use separate storage state per execution mode.
- Clear cookies/local/session storage between mode runs unless a scenario explicitly needs shared session state.
- Reset cart state before cart-dependent scenarios.
- Snapshot state before and after each run.
- Treat unknown or non-resettable state as an equivalence caveat.

### 8.3 Cart/state handling

Cart behavior must be represented as abstract cart capabilities:

- `read cart state`
- `clear cart`
- `add item`
- `update quantity`
- `remove item`
- `navigate toward checkout`

The Shopify implementation may use whatever current mechanism is available through storefront behavior, WebMCP/UCP capabilities, or controlled test-store support. Domain logic must not require fixed Shopify cart tool names.

### 8.4 Equivalence outcomes

Each comparison receives one equivalence status:

- `Equivalent`
- `Equivalent with caveats`
- `Not equivalent`
- `Incomplete`

Readiness and A/B claims must be qualified when status is not `Equivalent`.

---

## 9. Browser Runner Architecture

The Browser Runner uses page/UI/DOM interaction to represent conventional agent operation.

### 9.1 Responsibilities

- Open the target storefront in an isolated browser context.
- Attempt the task without invoking WebMCP capabilities.
- Use visible page content, accessibility tree, and DOM interaction as available.
- Emit trace events for navigation, search, selection, cart actions, ambiguity, errors, and final observations.
- Obey safety guard decisions.

### 9.2 Prohibited behavior

The Browser Runner must not:

- Directly call WebMCP capabilities.
- Read hidden WebMCP capability metadata.
- Bypass storefront UI to mutate cart state during task execution.
- Treat agent self-report as final success.

### 9.3 Observability hooks

The runner should capture:

- Page URL transitions.
- User-visible action summaries.
- Important selectors/accessibility labels when safe.
- Console/network errors when relevant.
- Screenshots optionally for debugging/demo evidence.
- Last visible page state on failure.

---

## 10. WebMCP Runner Architecture

The WebMCP Runner uses structured capabilities exposed by the target page/session.

### 10.1 Responsibilities

- Open the target storefront in an isolated browser context.
- Detect whether WebMCP is available in the page/session.
- Discover or resolve available capabilities.
- Map task needs to abstract capability categories.
- Invoke capabilities through the WebMCP adapter.
- Emit trace events for discovery, invocation, result, ambiguity, failure, and state observations.
- Obey safety guard decisions.

### 10.2 Capability categories

The runner should reason through abstract capability categories:

- Catalog search.
- Product lookup.
- Variant inspection.
- Cart read.
- Cart update.
- Cart remove/clear.
- Checkout navigation.
- Policy/FAQ lookup.
- Store information.

These categories may map to Shopify WebMCP, UCP Cart MCP, or future equivalent capabilities.

### 10.3 Prohibited behavior

The WebMCP Runner must not:

- Assume deprecated Shopify cart tool names exist.
- Mark a task passed solely because a tool call succeeded.
- Submit payment or place an order through any exposed capability.
- Hide missing capability errors.

### 10.4 WebMCP adapter

The WebMCP adapter owns:

- Capability discovery.
- Capability metadata normalization.
- Tool/capability invocation.
- Safe input/output summarization.
- Error normalization.
- Mapping concrete observed capabilities to abstract categories.

If WebMCP or a needed capability is unavailable, the adapter returns structured setup/capability errors rather than throwing opaque failures into product logic.

---

## 11. Agent Orchestration

The MVP architecture supports an agent abstraction without tying the whole system to one provider or prompt strategy.

### 11.1 Agent controller responsibilities

- Receive task goal and constraints.
- Choose runner-compatible actions.
- Respect safety policy.
- Produce reasoning/action requests only through the runner interface.
- Emit trace-friendly summaries.

### 11.2 Model/provider boundary

Model calls, if used, belong behind an `AgentController` boundary.

The rest of the system should depend on:

- Task input.
- Action/tool requests.
- Observed results.
- Terminal state.
- Trace events.

It should not depend on provider-specific response shapes.

### 11.3 Demo fallback

For the hackathon, the architecture may support replaying previously captured runs when live execution is unavailable. Replay data must be clearly labeled as replay evidence and must use the same trace/evaluation format as live runs.

---

## 12. Trace and Evidence Architecture

### 12.1 Trace event model

Every trace event must include:

- Audit ID.
- Task ID.
- Run ID.
- Execution mode.
- Event order.
- Timestamp.
- Event type.
- Human-readable summary.
- Safe input summary when applicable.
- Safe output/result summary when applicable.
- Severity.
- Related capability/action label when applicable.
- Error code/message when applicable.

### 12.2 Event types

Required event types:

- `audit.created`
- `task.prepared`
- `preconditions.checked`
- `runner.started`
- `browser.action`
- `capability.resolved`
- `capability.invoked`
- `result.observed`
- `state.checked`
- `failure.detected`
- `safety.triggered`
- `timeout.triggered`
- `evaluation.started`
- `evaluation.completed`
- `run.completed`

### 12.3 Evidence rules

- Trace ordering is append-only for a run.
- Human-readable summaries are required for all user-visible events.
- Raw details are optional and must be safe to store/display.
- Partial traces must be preserved and labeled.
- Trace events are evidence, but evaluator rules determine final outcome.

---

## 13. Evaluation Engine Architecture

### 13.1 Inputs

The evaluator receives:

- Task definition.
- Execution mode.
- Trace summary.
- Runner terminal status.
- Final state evidence.
- Safety events.
- Timeout events.
- Setup/equivalence caveats.

### 13.2 Output

The evaluator returns:

- Terminal outcome.
- Final-state correctness.
- Primary failure category when relevant.
- Secondary failure categories when relevant.
- Human-readable explanation.
- Evidence references.
- Confidence/caveat summary.

### 13.3 Outcome precedence

Outcome assignment should follow this precedence:

1. `Invalid setup` when a fair attempt was impossible before execution.
2. `Safety stopped` when safety policy halted execution.
3. `Runner failed` when the runner failed and reliable task evaluation is impossible.
4. `Timed out` when execution exceeded timeout.
5. `Blocked` when execution could not proceed due to missing capability/page/environment state.
6. `Passed` when final evidence satisfies success criteria.
7. `Failed` when the task was attempted but final evidence does not satisfy success criteria.

The evaluator may adjust precedence only when a scenario-specific rule makes another classification more truthful.

### 13.4 Deterministic checks

For MVP scenarios, prefer deterministic checks:

- Product ID/title/handle matches expected target.
- Variant option values match required attributes.
- Cart contains expected item and quantity.
- Policy answer is grounded in expected source content.
- Checkout preparation reached an allowed step and did not submit payment.

LLM judgment may assist diagnosis or summaries, but deterministic evidence should decide pass/fail wherever practical.

---

## 14. Safety Architecture

Safety is enforced in three layers:

### 14.1 Task safety policy

Each scenario declares:

- Allowed actions.
- Prohibited actions.
- Checkout boundary.
- Mutability expectations.
- Stop conditions.

### 14.2 Runner safety guard

Both runners consult the safety guard before:

- Checkout navigation beyond allowed boundary.
- Payment-related interaction.
- Order submission.
- Customer-data mutation.
- Destructive account action.

### 14.3 Evaluation safety check

The evaluator inspects trace and final evidence for prohibited behavior. If unsafe behavior is detected, the result must not be marked passed.

### 14.4 Safety stop behavior

When safety triggers:

- Stop the runner.
- Emit `safety.triggered`.
- Set run terminal status to `Safety stopped`.
- Preserve trace evidence.
- Show safety reason in results.

---

## 15. Results and Readiness Architecture

### 15.1 Metrics service

The metrics service calculates:

- Per-run outcome.
- Per-mode success rate.
- Per-mode execution time.
- Browser action count.
- WebMCP capability/tool-call count.
- Final-state correctness.
- Failure category counts.
- Equivalence caveats.

### 15.2 Comparison service

The comparison service produces:

- Browser vs WebMCP task comparison.
- Equivalence status.
- Outcome delta.
- Time delta.
- Count delta with mode-specific labels.
- Failure-mode differences.
- Evidence links.

### 15.3 Recommendation service

The recommendation service produces evidence-grounded recommendation blocks:

```text
Observed
Impact
Likely cause
Recommendation
Confidence/caveat
```

Recommendation generation may use rule-based mappings first. LLM-assisted wording is allowed only if it does not invent evidence.

### 15.4 Readiness service

The readiness service aggregates evaluated results into:

- Overall readiness label or provisional score.
- Task pass/fail summary.
- Browser vs WebMCP comparison.
- Major failure categories.
- Safety/setup caveats.
- Top recommendations.

Readiness is scoped to the tested audit, suite, store, and configuration.

---

## 16. API Architecture

The MVP API should expose product operations, not storage internals.

### 16.1 Required routes

```text
GET  /api/health
GET  /api/scenarios
POST /api/audits
GET  /api/audits/:auditId
POST /api/audits/:auditId/runs
GET  /api/runs/:runId
GET  /api/runs/:runId/trace
GET  /api/audits/:auditId/results
GET  /api/audits/:auditId/readiness
```

### 16.2 Route behavior

- `POST /api/audits` creates an audit for the configured reference store.
- `POST /api/audits/:auditId/runs` starts a comparison run or selected execution mode run.
- Run-start requests return quickly with IDs; long execution continues in the run orchestration layer.
- Polling is acceptable for MVP run status.
- Server-sent events or WebSocket updates may be added if time permits.

### 16.3 Error response principles

API errors must distinguish:

- Invalid user request.
- Invalid setup.
- Target unavailable.
- Runner unavailable.
- Capability unavailable.
- Safety stopped.
- Internal system failure.

---

## 17. Data Persistence Architecture

The data model will be specified in the next artifact. This architecture requires persistence for:

- Audits.
- Scenario/task definitions or references.
- Runs.
- Trace events.
- State snapshots.
- Evaluation results.
- Metrics.
- Recommendations.
- Readiness summaries.

### 17.1 Persistence rules

- Store evidence needed to reopen results and replay traces.
- Store enough configuration to explain fairness.
- Store setup/equivalence caveats.
- Store partial traces on failure.
- Avoid unnecessary sensitive data.
- Keep raw protocol/browser details secondary and redacted when needed.

### 17.2 Repository boundary

All storage access must go through typed repository interfaces. UI, runners, evaluators, and results services must not directly depend on database tables.

---

## 18. Local Development Architecture

### 18.1 Required local services

- Next.js dev server.
- Node.js runner/orchestration process.
- SQLite database file.
- Playwright Chromium browser binaries.
- Environment configuration for the Shopify reference store.

### 18.2 Required environment values

- Reference store URL.
- Optional reference store metadata.
- Runner timeout defaults.
- Safety boundary configuration.
- Optional model/provider credentials if live agent reasoning is used.

No secrets should be committed.

### 18.3 Developer commands

The implementation plan should later define exact commands for:

- Install dependencies.
- Initialize local database.
- Install Playwright browser.
- Start dev server.
- Run tests.
- Run a sample audit.

---

## 19. Deployment Architecture

### 19.1 Hackathon demo deployment

Primary recommendation: local demo or single-container hosted demo.

The deployed runtime should support:

- Long-running run orchestration.
- Playwright Chromium execution.
- File or volume-backed SQLite storage.
- Environment variables for reference store/model credentials.
- HTTP access to the Next.js UI/API.

### 19.2 Avoided deployment shape

Avoid serverless-only deployment for live execution because:

- Browser automation is heavy.
- Agent tasks may exceed function time limits.
- Playwright browser binaries increase deployment complexity.
- Long-running traces need stable process behavior.

Serverless may still be used later for read-only UI/API endpoints if runner execution moves to a worker service.

---

## 20. Testing Architecture

Detailed test strategy is a later artifact. The architecture must support:

- Unit tests for scenario definitions and evaluator rules.
- Unit tests for metrics calculations.
- Unit tests for failure classification and recommendation rules.
- Integration tests for repository behavior.
- Integration tests for runner lifecycle with mocked target/capability adapters.
- End-to-end smoke test for one happy-path audit.
- Safety tests proving prohibited actions produce `Safety stopped`.
- Fairness tests proving state differences are surfaced.

The implementation must not require live Shopify/WebMCP access for most tests. Live reference-store tests should be isolated and explicitly marked.

---

## 21. Architecture Risks and Mitigations

| Risk | Mitigation |
|---|---|
| Browser vs WebMCP comparison is unfair | Fresh contexts, state snapshots, reset/isolation, equivalence status, visible caveats. |
| Shopify/WebMCP capability names change | Abstract capability categories and adapter mapping. |
| Final state cannot be verified | Mark correctness unknown or invalid; do not pass without evidence. |
| Runner crashes create misleading failures | Use `Runner failed` and preserve partial traces. |
| Live demo execution is flaky | Support replay of captured runs using same trace/evaluation model. |
| Safety boundary is missed | Enforce safety in task policy, runner guard, and evaluator. |
| Dashboard work dominates core | Keep runner/evaluation/trace services as independent modules with contracts. |
| SQLite becomes limiting later | Use repository boundary to enable Postgres migration. |

---

## 22. Architecture Acceptance Checklist

This architecture is sufficient to proceed to the Domain / Data Model Specification when:

- [x] Application stack is selected.
- [x] Runner execution stack is selected.
- [x] Storage and repository boundary are selected.
- [x] Deployment shape is selected.
- [x] Major system components are defined.
- [x] Module boundaries are defined.
- [x] Runner abstraction is defined.
- [x] Target/store state adapter boundaries are defined.
- [x] Browser Runner responsibilities and prohibitions are defined.
- [x] WebMCP Runner responsibilities and prohibitions are defined.
- [x] Fairness and state isolation strategy is defined.
- [x] Trace/evidence architecture is defined.
- [x] Deterministic evaluation architecture is defined.
- [x] Safety enforcement layers are defined.
- [x] Results/readiness architecture is defined.
- [x] API shape is defined.
- [x] Local development and deployment strategy are defined.
- [x] Main architecture risks and mitigations are explicit.

### Next artifact

The next document should be:

1. **Domain / Data Model Specification**

That artifact should define concrete domain entities, relationships, state enums, trace event schemas, scenario/task structures, evaluation result structures, metric objects, and repository contracts.

---

## 23. Source References

- Agent QA PRD: `docs/agent-qa-prd.md`
- Agent QA UX / User Journey Specification: `docs/ux-user-journey-spec.md`
- Agent QA Functional Requirements & Acceptance Criteria: `docs/functional-requirements-acceptance-criteria.md`
- OpenAI WebMCP Challenge: https://openai.com/webmcp-challenge/
- Shopify WebMCP tools: https://shopify.dev/docs/api/web-mcp
- Shopify UCP Cart MCP migration: https://shopify.dev/changelog/storefront-mcp-cart-tools-are-being-deprecated-in-favour-of-ucp-cart-mcp
- Shopify Storefront MCP server: https://shopify.dev/docs/apps/build/storefront-mcp/servers/storefront
- WebMCP specification: https://webmachinelearning.github.io/webmcp/

**Source verification date:** 2026-08-28
