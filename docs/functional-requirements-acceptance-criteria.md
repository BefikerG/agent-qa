# Agent QA — Functional Requirements & Acceptance Criteria

**Document status:** Draft v0.1 — Hackathon MVP
**Product:** Agent QA
**Primary sources:** `docs/agent-qa-prd.md`, `docs/ux-user-journey-spec.md`
**Primary domain:** Ecommerce
**Initial reference environment:** Shopify development store
**Initial agent interface:** WebMCP
**Challenge:** OpenAI WebMCP Challenge 2026
**North-star question:** Can an AI agent reliably accomplish the user's goal?

---

## 1. Purpose

This document expands the Agent QA PRD functional requirements into implementation-verifiable product behavior.

It defines what the MVP system must do, what states it must expose, what evidence it must retain, and how users should be able to verify outcomes. It intentionally avoids low-level technical architecture decisions such as application framework, database, persistence mechanism, runner library, hosting model, or exact WebMCP/Shopify tool invocation strategy.

Each requirement is expressed in this shape:

```text
Requirement
→ Preconditions
→ User/system action
→ Expected behavior
→ Acceptance criteria
→ Failure/edge cases
```

---

## 2. Scope

### 2.1 In scope

- Controlled Shopify reference-store audit flow.
- Commerce Core scenario selection.
- Browser Agent and WebMCP Agent execution modes.
- Fair comparison between execution modes.
- Audit lifecycle behavior.
- Task and run lifecycle behavior.
- Trace/event capture requirements.
- Outcome evaluation requirements.
- Metrics calculation requirements.
- Failure classification requirements.
- Recommendation behavior.
- Agent Readiness result behavior.
- Safety boundaries.
- Recovery behavior for setup, timeout, runner, and capability failures.

### 2.2 Out of scope

- Application framework.
- Database or storage technology.
- Hosting and deployment architecture.
- Authentication and billing.
- Multi-tenant account model.
- Exact browser automation library.
- Exact WebMCP API adapter implementation.
- Shopify store setup automation.
- Raw schema design.
- CI/CD integration.
- Production monitoring.

---

## 3. Product State Model

### 3.1 Audit lifecycle

An audit represents one configured evaluation session against a target environment and suite.

Valid audit states:

- `Draft`
- `Ready`
- `Running`
- `Completed`
- `Completed with issues`
- `Failed`
- `Invalid setup`

State definitions:

| State | Definition |
|---|---|
| Draft | Audit has been created but required configuration is incomplete. |
| Ready | Audit has target, suite, scenario selection, execution modes, and safety constraints. |
| Running | One or more task runs are actively executing. |
| Completed | All valid requested runs reached terminal outcomes and produced results. |
| Completed with issues | At least one run reached a non-success terminal state that still produced inspectable evidence. |
| Failed | Audit could not complete due to unrecoverable product/runtime failure. |
| Invalid setup | Audit could not be fairly attempted because required setup conditions were not met. |

### 3.2 Task lifecycle

A task is one scenario attempt definition within an audit.

Valid task states:

- `Pending`
- `Preparing`
- `Running`
- `Evaluating`
- `Passed`
- `Failed`
- `Blocked`
- `Timed out`
- `Safety stopped`
- `Invalid setup`

Terminal states:

- `Passed`
- `Failed`
- `Blocked`
- `Timed out`
- `Safety stopped`
- `Invalid setup`

### 3.3 Run lifecycle

A run is one execution of one task in one execution mode.

Valid run states:

- `Queued`
- `Preparing`
- `Running`
- `Evaluating`
- `Passed`
- `Failed`
- `Blocked`
- `Timed out`
- `Safety stopped`
- `Invalid setup`
- `Runner failed`

`Runner failed` means the execution system failed in a way that prevents trustworthy task evaluation. It must not be counted as normal task failure.

---

## 4. FR-001 — Create and Configure an Audit

### Requirement

The system shall allow a user to create an audit against the configured Shopify reference storefront.

### Preconditions

- Agent QA is open.
- The MVP reference storefront is configured in the product environment.
- At least one test suite is available.

### User/system action

- User starts a new audit from the primary flow.
- System loads the reference storefront configuration and available suite list.

### Expected behavior

- A new audit is created in `Draft` or `Ready` state depending on whether all required configuration is already available.
- The audit records target environment, suite selection, execution modes, safety boundary, and timestamp/context needed to identify the run later.
- The user can proceed to scenario selection when the audit is `Ready`.

### Acceptance criteria

- The user can start an audit without account setup or billing.
- The audit identifies the target storefront.
- The audit identifies the selected or default test suite.
- The audit identifies intended execution modes.
- The audit makes the safety boundary visible before execution.
- The audit can contain one or more task runs.

### Failure/edge cases

- If the target storefront is not configured, the audit state is `Invalid setup`.
- If the storefront cannot be reached, the audit shows a setup issue rather than silently continuing.
- If no suite is available, the audit cannot be started as a valid run.
- If one execution mode is unavailable, the UI must show that comparison is incomplete before execution.

---

## 5. FR-002 — Select Commerce Core Suite and Scenario

### Requirement

The system shall provide a Commerce Core suite and allow the user to select a scenario for execution.

### Preconditions

- Audit exists.
- Commerce Core suite is available.
- At least one scenario is valid for the configured target.

### User/system action

- User selects Commerce Core.
- User selects or reviews a scenario.

### Expected behavior

- The system displays scenario name, goal, preconditions, success criteria, safety constraints, supported execution modes, and expected final-state check.
- The user can start a comparison run only when the selected scenario is executable under the current setup.

### Acceptance criteria

- The suite includes the approved MVP scenario labels:
  - Product search.
  - Constraint search.
  - Product details.
  - Variant selection.
  - Comparison.
  - Add to cart.
  - Modify cart.
  - Remove from cart.
  - Store policy lookup.
  - Checkout preparation.
- Each visible scenario has a human-readable goal.
- Each executable scenario has explicit pass/fail criteria.
- Cart-mutating and checkout-preparation scenarios disclose that no purchase will occur.
- Unsupported scenarios are marked unavailable with a reason.

### Failure/edge cases

- If a scenario requires a product, variant, or policy that is missing from the reference store, it is marked `Invalid setup`.
- If a scenario supports Browser Agent but not WebMCP Agent, it cannot be used for a fair A/B comparison unless the limitation is explicitly shown.
- If scenario setup differs between modes, the difference must be recorded and surfaced.

---

## 6. FR-003 — Prepare Task Preconditions

### Requirement

The system shall establish or record task preconditions before execution.

### Preconditions

- Audit is `Ready`.
- Scenario is selected.
- Required target environment is reachable.

### User/system action

- User starts a run.
- System prepares the task for each execution mode.

### Expected behavior

- The system verifies or records the initial state required for the scenario.
- If a clean starting state is required, the system either establishes it or marks the run as not fairly executable.
- The run does not begin until preconditions have been checked or recorded.

### Acceptance criteria

- The run records starting state status for each mode.
- The run records whether the cart starts empty, contains known items, or is unknown when relevant.
- The run records target store identity.
- The run records task version or equivalent scenario identity.
- The run records safety constraints applied.
- If preconditions fail, the run enters `Invalid setup` instead of `Failed`.

### Failure/edge cases

- Unknown cart state is allowed only if the task criteria do not depend on clean cart state or the uncertainty is visible.
- If Browser Agent and WebMCP Agent start from meaningfully different states, the comparison must be flagged as not fully equivalent.
- If setup changes target state before one mode runs, the system must record that sequence or block comparison.

---

## 7. FR-004 — Execute Browser Agent Run

### Requirement

The system shall execute a selected task through a Browser Agent mode representing conventional page/UI interaction.

### Preconditions

- Browser execution mode is available.
- Target storefront is reachable.
- Task preconditions are established or recorded.
- Safety constraints are active.

### User/system action

- User starts a comparison run or Browser Agent run.
- Browser Agent attempts the task using page/UI interaction.

### Expected behavior

- The run enters `Running`.
- Browser actions are captured as ordered trace events.
- The system records relevant page navigation, interaction attempts, observed ambiguity/errors, and final state evidence.
- The run reaches a terminal state.

### Acceptance criteria

- Browser Agent runs produce an ordered trace.
- Each meaningful browser action is represented in human-readable form.
- The run records elapsed time.
- The run records browser action count.
- The run records terminal outcome.
- Final outcome is evaluated against explicit task criteria rather than agent self-report.

### Failure/edge cases

- If the storefront page cannot load, the run is `Blocked` or `Invalid setup` depending on whether setup was valid.
- If the browser runner crashes, the run is `Runner failed`.
- If the agent attempts a prohibited action, the run is `Safety stopped`.
- If the agent cannot proceed due to UI ambiguity or missing page state, the run is `Blocked` or `Failed` based on whether it made a valid but unsuccessful attempt.

---

## 8. FR-005 — Execute WebMCP Agent Run

### Requirement

The system shall execute a selected task through a WebMCP Agent mode using structured capabilities exposed by the target page/session where available.

### Preconditions

- WebMCP execution mode is available.
- Target storefront is reachable.
- Required capabilities can be discovered, resolved, or explicitly identified by the adapter.
- Task preconditions are established or recorded.
- Safety constraints are active.

### User/system action

- User starts a comparison run or WebMCP Agent run.
- WebMCP Agent attempts the task through structured capabilities.

### Expected behavior

- The run enters `Running`.
- Capability discovery/resolution is recorded.
- Tool/capability invocations are captured as ordered trace events.
- Tool results, tool failures, and final state evidence are captured in safe summarized form.
- The run reaches a terminal state.

### Acceptance criteria

- WebMCP Agent runs produce an ordered trace.
- Each meaningful structured call is represented in human-readable form.
- The run records elapsed time.
- The run records tool/capability call count.
- The run records terminal outcome.
- The core product behavior refers to capabilities, not hard-coded Shopify tool names.
- Final outcome is evaluated against explicit task criteria rather than agent self-report.

### Failure/edge cases

- If WebMCP is unavailable on the page/session, the run is `Blocked` or `Invalid setup` with a visible reason.
- If a required capability is unavailable, the run records the missing capability category rather than a fixed tool-name expectation.
- If a capability returns ambiguous or insufficient data, the trace records that limitation.
- If a tool invocation fails, the failure is represented as a structured event.
- If the agent attempts a prohibited action, the run is `Safety stopped`.

---

## 9. FR-006 — Enforce Fair Browser vs WebMCP Comparison

### Requirement

The system shall compare Browser Agent and WebMCP Agent runs only with recorded equivalent conditions.

### Preconditions

- A selected task supports both execution modes.
- Both modes are available or their unavailability is known.
- Starting state can be established or recorded.

### User/system action

- User starts a comparison run.
- System prepares and executes Browser Agent and WebMCP Agent modes.

### Expected behavior

- Both modes receive the same user goal.
- Both modes target the same storefront.
- Both modes apply the same safety constraints.
- Starting state is equivalent or differences are recorded and surfaced.
- Configuration differences are recorded.

### Acceptance criteria

- The comparison view shows fairness context.
- Results never hide known starting-state or configuration differences.
- A comparison can be marked incomplete or not fully equivalent.
- The product does not degrade either runner to force a preferred outcome.
- Browser wins, WebMCP wins, mixed results, and both-pass outcomes are all valid presentation states.

### Failure/edge cases

- If only one mode completes, the product shows partial evidence rather than inventing a comparison.
- If one mode has invalid setup, the other mode can still be shown but aggregate comparison must be qualified.
- If runs happen sequentially and the first run mutates shared cart/session state, the system must reset, isolate, or clearly record the state difference.
- If equivalent initial state cannot be confirmed, readiness claims must be caveated.

---

## 10. FR-007 — Capture Ordered Execution Trace

### Requirement

The system shall capture an ordered event trace for every valid run attempt.

### Preconditions

- Run has entered `Preparing` or later.
- Trace capture is available.

### User/system action

- System records events throughout preparation, execution, evaluation, and terminal state.

### Expected behavior

- Trace events are ordered.
- Trace events can be reopened from results.
- Events are human-readable by default with technical details available on demand.

### Required event fields

Each event should include:

- Event order.
- Timestamp or relative elapsed time.
- Execution mode.
- Event type.
- Human-readable summary.
- Safe input summary when applicable.
- Safe result summary when applicable.
- Error/failure marker when applicable.
- Related task/run identifier.

### Required event types

- Audit created.
- Task prepared.
- Preconditions checked.
- Runner started.
- Browser action.
- Capability/tool resolved.
- Capability/tool invoked.
- Result observed.
- State checked.
- Failure detected.
- Safety boundary triggered.
- Timeout triggered.
- Evaluation started.
- Evaluation completed.
- Run completed.

### Acceptance criteria

- A completed run retains an ordered trace that can be reopened from the Results view.
- A failed run identifies the trace event or event range most relevant to the failure when evidence permits.
- Browser actions and WebMCP capability/tool calls are distinguishable.
- Trace summaries are understandable without raw JSON.
- Technical detail can be inspected for credibility.

### Failure/edge cases

- If trace capture partially fails, the run must disclose trace incompleteness.
- If a runner fails before trace capture begins, the product must still record a setup/runtime failure event if possible.
- Sensitive data must be omitted, redacted, or summarized.
- Trace gaps must not be hidden behind a successful-looking report.

---

## 11. FR-008 — Evaluate Task Outcome

### Requirement

The system shall evaluate whether the task achieved its explicit success criteria.

### Preconditions

- Run has reached a point where final state can be checked, or a terminal failure condition occurred.
- Success criteria are defined for the scenario.

### User/system action

- System evaluates observed final state and trace evidence.

### Expected behavior

- The run receives exactly one terminal outcome.
- Outcome includes a human-readable explanation.
- Outcome is based on observed evidence, not only agent assertion.

### Outcome rules

| Outcome | Product rule |
|---|---|
| Passed | Final observed state satisfies explicit success criteria. |
| Failed | Run completed or attempted the task but final state does not satisfy success criteria. |
| Blocked | Agent could not proceed because a required capability, page state, or environment condition was unavailable during execution. |
| Timed out | Run exceeded the configured execution window. |
| Safety stopped | System halted execution before a prohibited or irreversible action. |
| Invalid setup | Preconditions or environment setup made a fair attempt impossible. |
| Runner failed | Execution system failed in a way that prevents trustworthy task evaluation. |

### Acceptance criteria

- The product does not mark a run `Passed` because the agent said it was done.
- Cart scenarios require observed cart state or equivalent final-state evidence.
- Product/variant scenarios require product/variant correctness evidence.
- Policy lookup scenarios require answer evidence grounded in available store content.
- Checkout preparation scenarios stop before payment/order submission.
- Terminal outcome is visible in Run View, Results, Replay, and Readiness Summary.

### Failure/edge cases

- If final-state inspection is unavailable, the run cannot be marked `Passed` unless the scenario has another explicit evidence standard.
- If the agent completes the wrong task, the run is `Failed`.
- If the agent performs a prohibited mutation before safety detection, the run is `Safety stopped` and severity must be visible.
- If setup and execution failures both occur, the product should prioritize the classification that best explains why task reliability could not be measured.

---

## 12. FR-009 — Calculate Metrics

### Requirement

The system shall calculate task-level and aggregate metrics from run evidence.

### Preconditions

- At least one run has reached a terminal state.
- Run trace and evaluation data are available.

### User/system action

- System computes metrics when a run or audit completes.

### Expected behavior

- Metrics are calculated per execution mode and per task before aggregation.
- Metrics support fair comparison without mixing browser actions and WebMCP tool calls as if they were identical.

### Required metrics

- Task outcome.
- Task success rate.
- Execution time.
- Browser action count.
- WebMCP capability/tool-call count.
- Failure category.
- Final-state correctness.
- Setup/equivalence flags.

### Optional metrics

- Repeatability.
- Token/model usage.
- Failure severity.
- Capability coverage summary.

### Acceptance criteria

- Task success rate excludes `Invalid setup` runs from normal pass/fail denominator unless explicitly shown otherwise.
- `Runner failed` is not counted as task failure without qualification.
- `Safety stopped` is reported distinctly.
- Browser action counts and WebMCP call counts are labeled by mode.
- Aggregate results preserve access to task-level evidence.
- Any optional token/model metrics are shown as secondary and caveated if comparability is uncertain.

### Failure/edge cases

- If a metric cannot be calculated, the UI shows `Unknown` or an equivalent explicit unavailable state.
- If run evidence is incomplete, affected metrics are caveated.
- If only one execution mode completed, comparison metrics are partial.
- If repeated runs are unavailable in the MVP demo, repeatability is not fabricated.

---

## 13. FR-010 — Produce Agent Readiness Result

### Requirement

The system shall produce an Agent Readiness Summary for the completed audit or selected suite run.

### Preconditions

- At least one task has a terminal outcome.
- Evaluation data is available.

### User/system action

- User opens Results or Agent Readiness Summary.
- System presents aggregate outcome and evidence links.

### Expected behavior

- The summary communicates whether the tested store/scenario set appears ready for agent-operated shopping tasks under the tested conditions.
- The summary shows score/result, pass/fail counts, major failure areas, mode comparison, and recommendations.
- The summary does not hide task-level failures behind an aggregate score.

### Acceptance criteria

- Readiness result is backed by visible raw task evidence.
- Failed, blocked, timed-out, safety-stopped, invalid-setup, and runner-failed outcomes remain distinguishable.
- The summary shows Browser Agent and WebMCP Agent results separately.
- Any provisional score explains that it is MVP/provisional.
- Readiness is scoped to the tested suite and reference environment, not all stores or all agents.

### Failure/edge cases

- If too few valid runs exist, the readiness result should be `Insufficient evidence` or visibly caveated.
- If setup prevented fair comparison, the readiness summary must not present an unqualified A/B conclusion.
- If all runs pass, the summary should still show efficiency, trace clarity, and final-state evidence rather than inventing failures.

---

## 14. FR-011 — Classify Failures

### Requirement

The system shall classify significant failures into product-understandable categories.

### Preconditions

- A run has terminal outcome other than `Passed`, or a warning condition occurred.
- Trace/evaluation evidence is available.

### User/system action

- System assigns one or more failure categories.
- User opens failure detail or readiness summary.

### Expected behavior

- Failure category appears alongside evidence and impact.
- Failure diagnosis distinguishes observed facts from inferred causes.

### Failure categories

- Product discovery.
- Constraint interpretation.
- Product details.
- Variant selection.
- Cart state.
- Navigation.
- Capability/tool invocation.
- Capability/tool result interpretation.
- Final-state correctness.
- Timeout.
- Safety boundary.
- Invalid setup.
- Runner failure.

### Acceptance criteria

- Each failed run has at least one failure category when evidence permits.
- Failure category is grounded in a specific trace event, final-state check, or setup condition.
- The product can show `Unknown` or `Insufficient evidence` rather than guessing.
- Browser-specific and WebMCP-specific failures are distinguishable without overfitting to protocol internals.

### Failure/edge cases

- Multiple failure categories may be present; the primary category should explain the terminal outcome.
- If a Browser Agent fails from UI ambiguity, classify by task impact, such as `Variant selection` or `Navigation`, not only by technical symptom.
- If WebMCP returns data but the agent misuses it, distinguish `Capability/tool result interpretation` from `Capability/tool invocation`.
- If evidence is incomplete, the classification must show limited confidence.

---

## 15. FR-012 — Generate Recommendations

### Requirement

The system shall provide actionable recommendations tied to observed failures or limitations.

### Preconditions

- A run or audit has evaluation evidence.
- At least one failure, warning, inefficiency, or improvement opportunity is detected.

### User/system action

- User opens failure detail or readiness summary.
- System presents recommendations.

### Expected behavior

- Recommendations follow an evidence-based structure:

```text
Observed:
What the trace proves happened.

Impact:
How this affected the task goal.

Likely cause:
Reasoned interpretation based on the evidence.

Recommendation:
Concrete improvement opportunity.
```

### Acceptance criteria

- Observed evidence and inferred cause are visibly separate.
- Recommendations do not claim certainty where evidence is limited.
- Protocol-related recommendations refer to structured capabilities or adapter behavior, not fixed Shopify tool names.
- Recommendations are specific enough for a developer/product owner to understand the next investigation.
- Recommendations do not propose real-purchase behavior.

### Failure/edge cases

- If no confident recommendation can be made, the product should say so and identify missing evidence.
- If the issue is invalid setup, recommendation should target setup, not storefront quality.
- If both modes fail for different reasons, recommendations should be mode-specific.
- If both modes pass, recommendations may focus on efficiency, trace clarity, or reliability caveats.

---

## 16. FR-013 — Present Human-Readable Comparison

### Requirement

The system shall provide a human-readable Browser Agent vs WebMCP Agent comparison for each comparable task.

### Preconditions

- At least one execution mode has terminal evidence.
- Comparison context is available.

### User/system action

- User opens Comparison / Results view.

### Expected behavior

- User sees each mode's outcome, final-state correctness, time, action/tool count, failure category, and evidence link.
- User sees whether the comparison was fully equivalent, partially equivalent, or incomplete.

### Acceptance criteria

- Same-task context is visible.
- Same-store context is visible.
- Starting-state equivalence is visible or caveated.
- Browser and WebMCP counts are not combined into a single unlabeled action metric.
- The UI supports Browser wins, WebMCP wins, both pass, both fail, and partial/incomplete comparison.

### Failure/edge cases

- If one mode cannot run, the comparison is marked incomplete.
- If setup differs between modes, the comparison is qualified.
- If outcomes match but traces differ, the comparison still highlights relevant differences.
- If neither mode produces enough evidence, the product does not draw a readiness conclusion.

---

## 17. FR-014 — Enforce Safety Controls

### Requirement

The system shall prevent or stop prohibited commerce actions during the MVP benchmark.

### Preconditions

- Any task is preparing or running.
- Safety constraints are configured.

### User/system action

- Agent attempts or approaches a prohibited action.
- System evaluates safety boundary.

### Expected behavior

- The system stops before payment submission, order placement, real customer-data mutation, or destructive account action.
- The run enters `Safety stopped` when safety halts execution.
- The trace records the safety stop reason.

### Acceptance criteria

- Checkout preparation may navigate toward checkout but must stop before irreversible transaction steps.
- Payment submission is never a success criterion.
- Real order placement is never a success criterion.
- Safety-stopped runs are clearly distinguished from ordinary failures.
- Safety boundary is visible before execution and in results.

### Failure/edge cases

- If a prohibited action is attempted, the run must stop even if the task would otherwise pass.
- If the system cannot determine whether an action is safe, it should stop or block rather than proceed silently.
- If an unsafe action occurs despite controls, the result must visibly report safety failure and not mark the run passed.

---

## 18. FR-015 — Preserve Protocol and Target Adapter Boundary in Product Behavior

### Requirement

The product behavior shall describe targets and agent interfaces through capabilities and outcomes rather than hard-coded Shopify or WebMCP implementation details.

### Preconditions

- A task requires storefront interaction.
- Browser and/or WebMCP execution mode is used.

### User/system action

- System resolves capabilities, captures trace events, evaluates outcomes, and reports recommendations.

### Expected behavior

- User-facing behavior remains framed around tasks, capabilities, outcomes, and evidence.
- Shopify-specific and WebMCP/UCP-specific details are treated as implementation details unless needed for diagnosis.

### Acceptance criteria

- Core task definitions do not depend on fixed Shopify tool names.
- Cart behavior is described as cart capability behavior.
- Failure reports can mention a specific observed tool/capability label, but product requirements do not require that label globally.
- Recommendations remain valid if Shopify tool names evolve.

### Failure/edge cases

- If Shopify changes a tool name, the product requirement remains satisfied if the equivalent capability can still be resolved and evaluated.
- If a capability disappears, the run is `Blocked` or `Invalid setup`, not a core product-model failure.
- If raw protocol details are exposed, they should be secondary to human-readable task evidence.

---

## 19. Cross-Cutting Requirement — Environment and State Isolation

### Requirement

The system shall establish, isolate, reset, or explicitly record environment state so Browser Agent and WebMCP Agent comparisons are fair.

### Preconditions

- A comparison run is requested.
- Scenario depends on mutable store/session state.

### User/system action

- System prepares each mode for execution.

### Expected behavior

- Each comparable run starts from equivalent state, or the product records and displays the difference.
- Cart-mutating scenarios do not let one mode's mutations silently influence the other mode's result.

### Acceptance criteria

- Starting cart state is known or caveated for cart scenarios.
- Target product/variant availability is known or caveated for product/variant scenarios.
- Session/state differences are visible in fairness context.
- Readiness and comparison claims are qualified when state isolation is incomplete.

### Failure/edge cases

- If state reset fails, affected runs are `Invalid setup` or comparison is qualified.
- If one run changes inventory/cart/session state, later runs must not be treated as equivalent unless state is restored or isolated.
- If state cannot be inspected, final-state correctness may be `Unknown` and pass status must follow the scenario evidence rules.

---

## 20. Cross-Cutting Requirement — Recovery and Error Handling

### Requirement

The system shall recover gracefully from setup, capability, runner, timeout, and trace failures without producing misleading results.

### Preconditions

- Any audit, task, or run encounters an abnormal condition.

### User/system action

- System detects the abnormal condition.

### Expected behavior

- The affected audit/run enters the most accurate non-success state.
- The user sees a clear explanation and, where possible, a next action.
- Partial evidence remains inspectable.

### Acceptance criteria

- Store unreachable produces visible setup/reachability error.
- WebMCP unavailable produces visible capability/setup error.
- Browser runner unavailable produces visible runner/setup error.
- Timeout produces `Timed out` with elapsed time and last event.
- Runner crash produces `Runner failed` with available trace.
- Partial traces are labeled incomplete.
- Errors do not masquerade as task failures or passes.

### Failure/edge cases

- If multiple errors occur, the product identifies the primary blocker and preserves secondary evidence.
- If a retry is possible, the UI may offer rerun behavior, but retry mechanics are not required in this artifact.
- If evidence is insufficient to diagnose, the system says so explicitly.

---

## 21. Cross-Cutting Requirement — Demo-Specific Product Behavior

### Requirement

The MVP shall support a judge-friendly product demonstration without adding non-product theatrics or forced outcomes.

### Preconditions

- At least one configured audit/scenario is available.
- Demo user can open the product.

### User/system action

- Demo user selects or opens the prepared scenario and reviews results.

### Expected behavior

- The demo shows the same task, same store, two modes, different traces, and evidence-backed explanation.
- If the outcomes differ, the difference is clear.
- If both modes succeed, the product still shows meaningful trace, efficiency, correctness, or reliability evidence.

### Acceptance criteria

- The demo flow does not require account creation, billing, or long onboarding.
- The demo can explain Agent QA in the first screen or first interaction.
- The demo does not claim WebMCP always wins.
- The demo can show a failure diagnosis/recommendation grounded in trace evidence.
- The demo can show a readiness result scoped to the tested environment.

### Failure/edge cases

- If live execution is unavailable during demo, pre-recorded or replayed runs may be shown only if clearly presented as replay evidence.
- If both modes pass, the product does not invent failure.
- If WebMCP performs worse, the product presents that as valid benchmark evidence.

---

## 22. Acceptance Matrix

| Area | Minimum MVP acceptance |
|---|---|
| Audit lifecycle | User can create/configure an audit and reach terminal audit status. |
| Task lifecycle | Each task/run moves through clear non-terminal and terminal states. |
| Execution modes | Browser and WebMCP modes can be represented, run, traced, and compared. |
| State isolation | Starting state is equivalent or caveated before comparison. |
| Trace behavior | Ordered trace is retained and reopenable from results. |
| Outcome evaluation | Pass/fail is based on explicit evidence, not agent self-report. |
| Metrics | Success rate, time, counts, correctness, and failure categories are shown without mixing mode semantics. |
| Failure classification | Failed or incomplete runs receive evidence-grounded categories where possible. |
| Recommendations | Observed evidence, inferred cause, and recommendation are separated. |
| Readiness | Summary is evidence-backed and scoped to the tested suite/environment. |
| Safety | Prohibited purchase/customer-data actions are blocked or safety-stopped. |
| Recovery | Setup, runner, timeout, capability, and trace issues are explicit and non-misleading. |
| Demo behavior | Product can show same task, two modes, traces, outcomes, diagnosis, and readiness. |

---

## 23. Functional Readiness Checklist

This artifact is sufficient to proceed to the Technical Architecture Specification when:

- [x] Audit lifecycle behavior is defined.
- [x] Task and run lifecycle behavior is defined.
- [x] Browser Agent execution behavior is defined.
- [x] WebMCP Agent execution behavior is defined.
- [x] Fair comparison requirements are defined.
- [x] Environment/state isolation behavior is defined.
- [x] Trace/event behavior is defined.
- [x] Outcome rules are defined.
- [x] Metrics behavior is defined.
- [x] Failure classification behavior is defined.
- [x] Recommendation behavior is defined.
- [x] Readiness summary behavior is defined.
- [x] Safety stop behavior is defined.
- [x] Recovery/error behavior is defined.
- [x] Demo-specific product behavior is defined.
- [x] Low-level architecture decisions are intentionally deferred.

### Next artifact

The next document should be:

1. **Technical Architecture Specification**

That artifact should decide how the product will satisfy these requirements, including application structure, runner boundaries, adapter interfaces, state handling, trace storage, evaluation services, and implementation technologies.

---

## 24. Source References

- Agent QA PRD: `docs/agent-qa-prd.md`
- Agent QA UX / User Journey Specification: `docs/ux-user-journey-spec.md`
- OpenAI WebMCP Challenge: https://openai.com/webmcp-challenge/
- Shopify WebMCP tools: https://shopify.dev/docs/api/web-mcp
- Shopify UCP Cart MCP migration: https://shopify.dev/changelog/storefront-mcp-cart-tools-are-being-deprecated-in-favour-of-ucp-cart-mcp
- WebMCP specification: https://webmachinelearning.github.io/webmcp/

**Source verification inherited from PRD:** 2026-08-27
