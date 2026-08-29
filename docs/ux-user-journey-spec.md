# Agent QA — UX / User Journey Specification

**Document status:** Draft v0.1 — Hackathon MVP
**Product:** Agent QA
**Primary source:** `docs/agent-qa-prd.md`
**Primary domain:** Ecommerce
**Initial reference environment:** Shopify development store
**Initial agent interface:** WebMCP
**Challenge:** OpenAI WebMCP Challenge 2026
**North-star question:** Can an AI agent reliably accomplish the user's goal?

---

## 1. Purpose

This document defines the MVP user experience for Agent QA.

It translates the PRD into a concrete user journey, information architecture, screen model, content requirements, states, and UX acceptance criteria. It does not define the underlying technical architecture, runner implementation, data model, or WebMCP adapter details.

The UX must make one idea obvious:

> **Agent QA tests whether AI agents can complete real user goals on a website.**

The product experience should feel like a focused testing cockpit, not a marketing site, generic dashboard, WebMCP inspector, or shopping assistant.

---

## 2. UX Principles

1. **Task first.**
   The user should always understand which real-world shopping task is being tested.

2. **Comparison second.**
   Browser Agent and WebMCP Agent results should be visibly comparable against the same goal.

3. **Evidence over score.**
   The Agent Readiness result must be backed by trace events, final-state evaluation, and failure diagnosis.

4. **Human-readable by default.**
   A developer or judge should understand the run without knowing WebMCP internals.

5. **Technical detail on demand.**
   Tool calls, browser actions, runner configuration, and raw trace details should be available, but not dominate the first view.

6. **Fairness visible.**
   The interface should explicitly show that both modes used the same task, target, starting state, and safety constraints.

7. **No purchase ambiguity.**
   The UI must make clear that checkout preparation stops before payment or order placement.

8. **No generic protocol framing.**
   The primary UX language should be about task reliability, not schema validation or tool inspection.

---

## 3. Primary User Journey

The MVP journey follows the PRD sequence:

```text
CONNECT → DEFINE → RUN → UNDERSTAND
```

### 3.1 Happy-path journey

1. User opens Agent QA.
2. User sees the configured Shopify reference store.
3. User confirms or starts a new audit.
4. User selects the Commerce Core test suite.
5. User reviews the selected task goal, success criteria, and safety boundary.
6. User starts a Browser Agent and WebMCP Agent comparison run.
7. User watches run progress for both modes.
8. User sees completion status for each mode.
9. User reviews side-by-side results.
10. User opens the execution replay for each run.
11. User inspects failure detail if any task failed.
12. User reviews the Agent Readiness result.
13. User leaves with a clear answer to the tested question and the evidence behind it.

### 3.2 Demo-path journey

The hackathon demo should compress the happy path into a strong narrative:

1. Show Agent QA already pointed at the controlled Shopify store.
2. Select one realistic shopping task.
3. Show that both runners receive the same task and constraints.
4. Run or replay Browser Agent execution.
5. Show where it succeeds, fails, or struggles.
6. Run or replay WebMCP Agent execution.
7. Show structured interaction and final-state evaluation.
8. Compare outcomes, time, action/tool count, and correctness.
9. Open failure diagnosis and recommendation.
10. End on Agent Readiness Summary and the broader thesis.

### 3.3 Recovery-path journey

If setup or execution fails, the user should still receive a trustworthy result:

1. User starts an audit.
2. System detects that the target store, WebMCP capabilities, runner, or scenario setup is unavailable.
3. System marks the affected run as `Invalid setup`, `Blocked`, `Timed out`, or `Safety stopped` rather than task failure if the agent did not actually get a valid attempt.
4. User sees the blocking reason and the affected mode.
5. User can inspect setup details and rerun when the condition is fixed.

---

## 4. Information Architecture

The MVP should use a compact application structure:

```text
Agent QA
├── Audit / Test Selection
├── Run View
├── Execution Replay
├── Comparison / Results
├── Failure Detail
└── Agent Readiness Summary
```

### 4.1 Global frame

The product should have a persistent top-level frame that shows:

- Product name: Agent QA.
- Current audit name or ID.
- Target store.
- Current suite.
- Run state.
- Primary action for the current stage.

The global frame should not behave like a marketing navigation bar. It should support the testing workflow.

### 4.2 Stage indicator

The interface should show the current stage:

```text
Connect → Define → Run → Understand
```

The stage indicator should help the user orient themselves, but it should not become the main content.

### 4.3 Persistent audit context

Once an audit is created or selected, the UI should keep these facts visible or one click away:

- Target environment.
- Test suite.
- Active task.
- Execution modes.
- Safety boundary.
- Run timestamp/status.

---

## 5. Screen Specifications

### 5.1 Audit / Test Selection

**Purpose:** Let the user start from the controlled reference store and choose what to test.

**Primary user question:**

> What store and scenario am I testing?

**Required content:**

- Configured Shopify reference store.
- Store reachability/status.
- Available interaction modes: Browser Agent and WebMCP Agent.
- Commerce Core suite.
- Scenario list.
- Selected scenario details.
- Primary action: start comparison run.

**Scenario details must show:**

- Human-readable task goal.
- Preconditions.
- Success criteria.
- Failure criteria summary.
- Safety constraints.
- Whether the scenario supports both Browser and WebMCP modes.

**States:**

- Ready.
- Store unreachable.
- WebMCP unavailable.
- Browser runner unavailable.
- Scenario unavailable.
- Starting audit.

**UX acceptance criteria:**

- A first-time user can identify the task being tested before starting a run.
- The UI does not imply Agent QA is a shopping assistant.
- The UI makes the controlled reference-store nature of the MVP clear.
- The user can see that no real purchase will be made.

---

### 5.2 Run View

**Purpose:** Show execution progress for Browser Agent and WebMCP Agent.

**Primary user question:**

> What is the agent doing right now?

**Required content:**

- Active task goal.
- Two execution lanes:
  - Browser Agent.
  - WebMCP Agent.
- Current status for each lane.
- Running elapsed time.
- Action/tool-call count.
- Latest meaningful event.
- Terminal outcome when complete.

**Execution lane statuses:**

- Waiting.
- Preparing.
- Running.
- Passed.
- Failed.
- Blocked.
- Timed out.
- Safety stopped.
- Invalid setup.

**Browser Agent lane should emphasize:**

- Page navigation.
- UI/DOM interactions.
- Search/filter actions.
- Variant selections.
- Cart interactions.
- Observed errors or ambiguity.

**WebMCP Agent lane should emphasize:**

- Capability discovery/resolution.
- Structured tool calls.
- Tool result summaries.
- Cart/session state changes.
- Observed tool failures or ambiguous results.

**UX acceptance criteria:**

- The user can compare both lanes without switching pages.
- Running state is visible and does not appear frozen.
- The UI distinguishes browser actions from WebMCP tool calls.
- The UI does not expose raw protocol detail as the main narrative.

---

### 5.3 Execution Replay

**Purpose:** Provide a human-readable timeline of what happened.

**Primary user question:**

> How did the agent get to this outcome?

**Required content:**

- Ordered timeline of events.
- Timestamps or relative elapsed times.
- Event type.
- Human-readable action summary.
- Result summary.
- Failure marker when applicable.
- Link or transition to raw details when needed.

**Example Browser Agent replay style:**

```text
00:00  Task started
00:02  Opened storefront
00:05  Searched for "black wireless microphone"
00:09  Opened product detail page
00:13  Attempted variant selection
00:16  Variant ambiguity detected
00:18  Task failed
```

**Example WebMCP Agent replay style:**

```text
00:00  Task started
00:01  Resolved catalog search capability
00:02  Searched catalog
00:03  Retrieved product details
00:04  Updated cart with matching variant
00:05  Verified cart state
00:05  Task passed
```

**Event detail panel may show:**

- Browser selector or action metadata.
- Tool/capability label.
- Safe input summary.
- Safe output summary.
- Error details.
- Observed state before/after.

**UX acceptance criteria:**

- A human can identify the failure point from the replay.
- Replay text is understandable without reading raw JSON.
- Raw details are available for developer credibility.
- Sensitive data is not displayed unless necessary and safe.

---

### 5.4 Comparison / Results

**Purpose:** Show whether Browser Agent and WebMCP Agent completed the same task.

**Primary user question:**

> Which mode completed the task, and what changed?

**Required content:**

- Task goal.
- Browser Agent outcome.
- WebMCP Agent outcome.
- Final-state correctness for each mode.
- Time comparison.
- Action/tool-call count comparison.
- Failure mode comparison.
- Fairness/context summary.

**Minimum comparison table:**

| Field | Browser Agent | WebMCP Agent |
|---|---|---|
| Outcome | Passed/Failed/etc. | Passed/Failed/etc. |
| Correct final state | Yes/No/Unknown | Yes/No/Unknown |
| Time | Duration | Duration |
| Actions/tool calls | Count | Count |
| Failure mode | Category | Category |

**Fairness summary must show:**

- Same task.
- Same target store.
- Same starting state or recorded difference.
- Same safety boundary.
- Recorded model/runner configuration differences.

**UX acceptance criteria:**

- The comparison does not assume WebMCP is better.
- If Browser Agent performs better, the UI presents that as valid evidence.
- Counts are not mixed across execution modes.
- The result is anchored in final-state evaluation, not agent self-report.

---

### 5.5 Failure Detail

**Purpose:** Explain what failed and what a developer can do next.

**Primary user question:**

> Why did the task fail, and what should I improve?

**Required content:**

- Failed mode.
- Failed task.
- Failure category.
- Observed evidence.
- Impact on task outcome.
- Likely cause.
- Recommendation.
- Confidence or evidence limitation when applicable.

**Failure categories:**

- Product discovery.
- Constraint interpretation.
- Product details.
- Variant selection.
- Cart state.
- Navigation.
- Tool invocation.
- Tool result interpretation.
- Final-state correctness.
- Timeout.
- Safety boundary.
- Invalid setup.

**Recommendation format:**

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

**UX acceptance criteria:**

- Observed facts are separated from inferred causes.
- The recommendation is tied to the failure evidence.
- The UI does not overclaim when the evidence is incomplete.
- Protocol recommendations mention structured capabilities without hard-coding Shopify tool names.

---

### 5.6 Agent Readiness Summary

**Purpose:** Summarize suite-level reliability without hiding task-level evidence.

**Primary user question:**

> Is this store ready for agent-operated shopping tasks?

**Required content:**

- Overall readiness result or provisional score.
- Number of tasks passed/failed.
- Browser vs WebMCP aggregate comparison.
- Major failure categories.
- Top recommendations.
- Link back to task-level evidence.

**Score presentation rules:**

- The score must be subordinate to raw evidence.
- The UI must not imply provisional scoring weights are an industry standard.
- Failed high-risk tasks must remain visible.
- Safety-stopped or invalid setup tasks must not be silently counted as normal failures.

**UX acceptance criteria:**

- A product lead can understand the readiness result quickly.
- A developer can drill into evidence.
- The summary reinforces the product thesis without becoming a marketing page.
- The report makes uncertainty and setup limitations visible.

---

## 6. Core User Flows

### 6.1 Start an audit

```text
Open Agent QA
→ View configured reference store
→ Confirm store status
→ Select Commerce Core suite
→ Review scenario
→ Start comparison run
```

**Required outcome:** An audit exists with target, suite, task, modes, and timestamp.

### 6.2 Run a Browser vs WebMCP comparison

```text
Start comparison
→ Prepare Browser Agent lane
→ Prepare WebMCP Agent lane
→ Establish or record starting state
→ Execute both modes
→ Capture traces
→ Evaluate final states
→ Show comparison
```

**Required outcome:** Each mode has a terminal status and trace.

### 6.3 Inspect a failed task

```text
Open comparison result
→ Select failed mode/task
→ Open replay at failure point
→ Review failure detail
→ Review recommendation
```

**Required outcome:** User understands the observed failure and next improvement opportunity.

### 6.4 Review readiness

```text
Complete suite or task run
→ Open Agent Readiness Summary
→ Review aggregate result
→ Inspect failed categories
→ Drill into task evidence
```

**Required outcome:** User can explain the readiness result using evidence, not only a score.

---

## 7. Scenario UX Model

Each scenario shown in the UI should expose the following:

- Scenario name.
- User goal.
- Task type.
- Preconditions.
- Success criteria.
- Safety constraints.
- Supported execution modes.
- Expected final-state check.

### 7.1 Initial scenario labels

The Commerce Core suite should use these scenario labels:

1. Product search.
2. Constraint search.
3. Product details.
4. Variant selection.
5. Comparison.
6. Add to cart.
7. Modify cart.
8. Remove from cart.
9. Store policy lookup.
10. Checkout preparation.

### 7.2 Scenario detail requirements

Before execution, the user should see:

- What the agent will attempt.
- What counts as success.
- What actions are prohibited.
- Whether the scenario mutates cart state.
- Whether checkout navigation is allowed.

The UI should avoid exposing internal task schemas as the primary format. Human-readable task cards are preferred for the first version.

---

## 8. State and Status Language

### 8.1 Task outcomes

Use the PRD outcome vocabulary:

- `Passed`
- `Failed`
- `Blocked`
- `Timed out`
- `Safety stopped`
- `Invalid setup`

### 8.2 Outcome definitions

**Passed:** The final observed state satisfies the explicit success criteria.

**Failed:** The task ran but did not satisfy the success criteria.

**Blocked:** The agent could not proceed because a required capability, page state, or environment condition was unavailable during execution.

**Timed out:** The task exceeded its allowed execution window.

**Safety stopped:** The system halted execution before a prohibited or irreversible action.

**Invalid setup:** The task could not be fairly attempted because preconditions or environment setup were invalid.

### 8.3 Visual language requirements

The UI should use consistent status treatments for:

- Success.
- Failure.
- Warning.
- In progress.
- Setup issue.
- Safety stop.

The UX spec does not mandate final colors or components. Visual design details belong in a later UI design pass.

---

## 9. Content Guidelines

### 9.1 Product language

Prefer:

- Task success.
- Agent reliability.
- Shopping journey.
- Final state.
- Execution replay.
- Failure diagnosis.
- Structured capability.

Avoid making these the primary UX terms:

- Schema validation.
- MCP server inspection.
- Protocol compliance.
- Tool inventory.
- AI shopping assistant.

### 9.2 Result language

Use direct, evidence-based language:

- "The Browser Agent selected the wrong variant."
- "The WebMCP Agent verified the expected cart state."
- "The run was safety-stopped before checkout payment."
- "The task failed because the final cart did not contain the requested item."

Avoid unsupported claims:

- "WebMCP is always better."
- "This store is agent-ready in production."
- "This score is an industry benchmark."
- "The website is broken for all agents."

### 9.3 Recommendation language

Recommendations should separate observation from inference:

- Observation: "The trace shows the agent selected size Large instead of Medium."
- Inference: "The browser UI may not have exposed variant state clearly enough."
- Recommendation: "Expose clearer structured variant state through an agent-facing capability."

---

## 10. Demo UX Requirements

The hackathon demo should be optimized for fast comprehension.

### 10.1 Demo must make visible

- The same user goal.
- The two execution modes.
- The controlled test environment.
- The execution trace.
- The final-state check.
- The comparison.
- The failure diagnosis.
- The recommendation.
- The readiness summary.

### 10.2 Demo should avoid

- Long setup forms.
- Account creation.
- Billing or admin screens.
- Raw WebMCP protocol views as the first thing shown.
- Claims that WebMCP always wins.
- Checkout or payment flows that appear unsafe.

### 10.3 Demo success moment

The strongest demo moment should be:

```text
Same task.
Same store.
Two modes.
Different trace.
Different outcome or efficiency.
Evidence-backed explanation.
```

If the Browser Agent succeeds and WebMCP succeeds, the UX should still show the difference in trace clarity, action/tool count, state verification, or reliability rather than forcing a failure narrative.

---

## 11. Accessibility and Responsiveness Requirements

### 11.1 Accessibility

The MVP should support:

- Keyboard-reachable primary actions.
- Clear focus states.
- Text labels for critical icons.
- Sufficient color contrast.
- Non-color-only status communication.
- Readable trace/event text.
- Semantic heading order in document-like screens.

### 11.2 Responsiveness

The primary demo target may be desktop, but the UI should not break on narrower screens.

Minimum responsive expectations:

- Comparison lanes stack cleanly on small screens.
- Trace text wraps without overlap.
- Tables remain readable or convert to compact summaries.
- Primary actions remain visible.
- Status labels do not overflow their containers.

---

## 12. Out of Scope for This UX Spec

This document does not define:

- Application framework.
- Database schema.
- Runner architecture.
- Agent orchestration.
- Browser automation library.
- WebMCP invocation implementation.
- Shopify store setup automation.
- Detailed visual design system.
- Final color palette.
- Production onboarding.
- Authentication.
- Billing.
- Multi-tenant account management.

Those decisions belong to later artifacts in the sequence defined by the PRD.

---

## 13. UX Acceptance Checklist

The UX / User Journey Specification is sufficient to proceed to the next artifact when:

- [x] The primary user journey is defined.
- [x] The demo journey is defined.
- [x] Required MVP screens are defined.
- [x] Each required screen has a purpose and user question.
- [x] Browser Agent and WebMCP Agent are visually comparable.
- [x] Execution replay requirements are defined.
- [x] Failure detail requirements are defined.
- [x] Agent Readiness Summary requirements are defined.
- [x] Fairness is visible in the user experience.
- [x] Safety boundaries are visible in the user experience.
- [x] Status and outcome language matches the PRD.
- [x] The spec avoids implementation architecture decisions.

### Next artifact

The next document should be:

1. **Functional Requirements & Acceptance Criteria expansion**

This should expand the PRD's functional requirements into implementation-ready product behavior while still avoiding low-level architecture decisions.

---

## 14. Source References

- Agent QA PRD: `docs/agent-qa-prd.md`
- OpenAI WebMCP Challenge: https://openai.com/webmcp-challenge/
- Shopify WebMCP tools: https://shopify.dev/docs/api/web-mcp
- Shopify UCP Cart MCP migration: https://shopify.dev/changelog/storefront-mcp-cart-tools-are-being-deprecated-in-favour-of-ucp-cart-mcp
- WebMCP specification: https://webmachinelearning.github.io/webmcp/

**Source verification inherited from PRD:** 2026-08-27
