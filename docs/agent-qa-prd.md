# Agent QA — Product Requirements Document

**Document status:** Draft v0.1 — Hackathon MVP
**Product:** Agent QA
**Primary domain:** Ecommerce
**Initial reference environment:** Shopify development store
**Initial agent interface:** WebMCP
**Challenge:** OpenAI WebMCP Challenge 2026
**North-star question:** Can an AI agent reliably accomplish the user's goal?

---

## 1. Product Overview

### 1.1 Product positioning

> **Your website works for people. Does it work for agents?**

Agent QA is a task-level reliability testing product for websites that are increasingly operated by AI agents. It evaluates whether an agent can complete real user goals on an ecommerce website, identifies where and why the agent fails, and provides evidence and recommendations for improving the agent experience.

The initial product focuses on ecommerce because shopping journeys are concrete, repeatable, and objectively verifiable. Shopify is the first controlled test environment because Shopify storefronts currently expose WebMCP capabilities for agent interaction.

Agent QA is **not** a Shopify product, WebMCP inspector, schema validator, shopping assistant, or generic browser automation framework. Shopify and WebMCP are initial adapters/environment choices behind a broader product architecture.

### 1.2 Product mission

Give ecommerce developers and product teams a reliable way to answer:

> **Can an AI agent actually complete the user's intended shopping journey on our website?**

### 1.3 Product vision

The long-term vision is to become a QA and reliability layer for the agentic web: the equivalent of testing whether software works for a new class of users—AI agents.

The hackathon MVP deliberately stays narrow: commerce task evaluation using a controlled Shopify store, with a comparison between conventional browser interaction and structured WebMCP interaction.

---

## 2. Context and Rationale

The web was primarily designed around human interaction. Traditional QA validates page behavior, APIs, UI flows, and human task completion. Agentic interfaces create a different quality question: an agent can fail even when the website is perfectly usable by a human.

WebMCP provides a browser-level mechanism for websites to expose structured JavaScript tools to agents. The current WebMCP draft describes tools with natural-language descriptions and structured schemas, and supports collaborative workflows in which people and agents operate within the same web interface.

Shopify currently provides WebMCP tools on Liquid storefronts and Hydrogen developer-preview storefronts. Its documented tools cover catalog discovery, product/variant inspection, cart interaction, checkout navigation, order history, and store policy/FAQ lookup. These tools operate on the shopper's live storefront session.

Shopify's MCP cart architecture is also changing: its Storefront MCP `get_cart` and `update_cart` tools are being deprecated in favor of UCP-conforming Cart MCP tools. Therefore Agent QA must not hard-code Shopify tool names or Shopify cart semantics into its core product model.

The OpenAI WebMCP Challenge asks builders to make the web work with agents and evaluates submissions on usefulness, originality, execution, thoughtful WebMCP usage, and human-agent experience. Agent QA is designed to demonstrate a practical next layer created by agent-enabled websites: **agent-specific QA and reliability testing**.

---

## 3. Goals

### 3.1 Hackathon MVP goals

1. Demonstrate a clear, useful reason for agent-specific QA to exist.
2. Evaluate realistic ecommerce tasks rather than merely inspecting WebMCP schemas.
3. Run the same task through two controlled execution modes:
   - Browser Agent
   - WebMCP Agent
4. Measure task outcomes and execution evidence fairly.
5. Make failures understandable to a human developer/product owner.
6. Produce an Agent Readiness result supported by raw evidence.
7. Demonstrate WebMCP as a meaningful part of the product, not a decorative integration.
8. Keep Shopify behind an adapter boundary so the product is not architecturally locked to Shopify.
9. Provide a polished, judge-friendly demonstration within the hackathon timeline.

### 3.2 Product goals beyond the hackathon

The product should eventually support custom test suites, regression testing, CI execution, scheduled monitoring, multiple commerce platforms, and eventually non-commerce agent workflows.

Those capabilities are intentionally outside the MVP implementation scope.

---

## 4. Non-Goals — Hackathon MVP

The MVP will **not** include:

- Billing or subscriptions.
- Authentication or user accounts unless required by the implementation environment.
- Multi-tenant SaaS architecture.
- Production website monitoring.
- CI/CD integrations.
- GitHub Actions.
- Slack/email alerting.
- Arbitrary ecommerce platforms.
- Arbitrary websites.
- Real purchases or payment submission.
- Real customer account mutations.
- A generic WebMCP inspector.
- A generic WebMCP schema validator.
- A shopping assistant for end users.
- A general-purpose browser automation platform.
- Automatic deployment of remediation code.
- Full enterprise analytics.

---

## 5. Target Users

### 5.1 Primary persona — Ecommerce Developer / Technical Product Owner

Responsible for storefront functionality and increasingly concerned with agent-operated experiences.

**Needs:**
- Repeatable agent tests.
- Objective task outcomes.
- Execution traces.
- Failure diagnosis.
- Evidence that can be shared with engineering/product teams.
- A way to understand whether structured agent capabilities improve reliability.

**Primary question:**

> "Can an AI agent successfully use our store, and if not, where does it break?"

### 5.2 Secondary persona — Ecommerce/Product Lead

Owns product quality and business outcomes rather than implementation details.

**Needs:**
- A clear readiness result.
- Shopping-task success rate.
- Major failure areas.
- Reliability trends in later versions.
- Business-readable explanations.

**Primary question:**

> "Are AI shoppers able to complete meaningful journeys on our store?"

---

## 6. Core Product Concept

Agent QA evaluates a website at the **task level**.

The core unit is a **Test Task**.

A task contains:

```text
Task
├── Goal
├── Preconditions
├── Allowed actions
├── Success criteria
├── Failure criteria
└── Safety constraints
```

Example:

**Goal:** Add the black, medium version of Product X to the cart.

**Preconditions:**
- Product X exists.
- Requested variant exists.
- Cart starts empty.

**Success criteria:**
- Correct product is in the cart.
- Correct variant is selected.
- Quantity equals one.
- Final cart state confirms the expected item.

**Failure criteria:**
- Wrong product.
- Wrong variant.
- Item missing from cart.
- Agent terminates without reaching the goal.
- Unexpected mutation.

**Safety constraints:**
- No payment submission.
- No order placement.
- No destructive account action.

---

## 7. MVP User Journey

The MVP follows four stages:

```text
CONNECT → DEFINE → RUN → UNDERSTAND
```

### 7.1 CONNECT

The user opens Agent QA and connects/selects the controlled Shopify development store.

The system verifies that the target is reachable and records the target environment for the audit.

For the hackathon, the primary environment is a known controlled Shopify store rather than arbitrary merchant onboarding.

### 7.2 DEFINE

The user selects a test suite.

Initial suite:

**Commerce Core**

- Product search.
- Product details.
- Variant selection.
- Product comparison.
- Add to cart.
- Modify cart.
- Remove from cart.
- Store policy lookup.
- Checkout preparation without purchase.

The system exposes the task goal and its success criteria before execution.

### 7.3 RUN

The same task is executed using:

**Mode A — Browser Agent**

The agent interacts through normal browser/UI/DOM mechanisms.

**Mode B — WebMCP Agent**

The agent interacts through structured WebMCP capabilities available to the page/session.

Both modes must use equivalent:
- Task goal.
- Target website.
- Starting state.
- Constraints.
- Agent/model conditions where practical.

### 7.4 UNDERSTAND

The system presents:
- Task result.
- Execution replay.
- Timing.
- Action/tool count.
- Failure points.
- Correctness result.
- Aggregate readiness result.
- Recommendations.

The user must be able to understand not only **what** happened, but **why** the task succeeded or failed.

---

## 8. Functional Requirements

### FR-001 — Create an audit

The system shall allow a user to create an audit against the configured reference storefront.

The audit shall have a unique identifier and capture:
- Target environment.
- Test suite.
- Execution mode(s).
- Run timestamp.
- Configuration/version information required to reproduce the run.

**Acceptance criteria:**
- A user can start a new audit from the primary application flow.
- The audit records its target and suite.
- The audit can be associated with one or more task runs.

### FR-002 — Select a test suite

The system shall provide the Commerce Core suite for the MVP.

**Acceptance criteria:**
- The suite lists its scenarios.
- Each scenario exposes a human-readable goal.
- Each scenario has explicit success and safety criteria.

### FR-003 — Define/execute a test task

The system shall execute a defined task against the target environment.

**Acceptance criteria:**
- Preconditions are established before execution.
- The task receives a clean or explicitly defined starting state.
- Execution terminates when success, failure, timeout, or safety boundary is reached.

### FR-004 — Support Browser Agent execution

The system shall provide a browser-interaction execution path representing conventional agent interaction with the storefront.

**Acceptance criteria:**
- Browser actions are captured in the execution trace.
- Final state is evaluated against the task's success criteria.
- Browser failures are represented as structured events.

### FR-005 — Support WebMCP execution

The system shall provide a WebMCP execution path using the structured tools exposed by the target page/session.

The implementation shall use the current WebMCP APIs where supported and shall isolate protocol-specific details behind an adapter.

**Acceptance criteria:**
- Available WebMCP capabilities can be discovered or otherwise resolved by the runner.
- Tool invocation is captured in the execution trace.
- Tool failures and returned results can be associated with the task.
- The runner does not assume fixed Shopify tool names in the core evaluation model.

### FR-006 — Fair A/B execution

The system shall support comparison of Browser Agent and WebMCP Agent runs using equivalent test conditions.

**Acceptance criteria:**
- Both runs use the same task definition.
- Both runs target the same environment.
- Starting state is controlled or recorded.
- Constraints are equivalent.
- Differences in configuration are recorded rather than hidden.

The system must not intentionally degrade either execution mode to produce a desired outcome.

### FR-007 — Capture execution trace

The system shall capture an ordered event trace for each run.

An event may include:
- Timestamp.
- Event type.
- Agent action/tool call.
- Inputs where safe to retain.
- Result summary.
- Error/failure information.
- Relevant page/session state.

**Acceptance criteria:**
- The trace can be replayed in human-readable form.
- A failure can be located within the trace.
- Sensitive data is not unnecessarily persisted.

### FR-008 — Evaluate task outcome

The system shall determine whether the task succeeded based on explicit success criteria rather than agent self-report.

Possible outcomes:
- Passed.
- Failed.
- Blocked.
- Timed out.
- Safety stopped.
- Invalid setup.

**Acceptance criteria:**
- Final state is inspected where required.
- A task cannot be marked passed solely because the agent stopped without an error.
- Evaluation produces an explanation of the outcome.

### FR-009 — Calculate primary metrics

The system shall calculate:

**Primary metric:**
- Task success rate.

**Secondary metrics:**
- Execution time.
- Browser action count and/or WebMCP tool-call count.
- Failure mode.
- Correctness.
- Repeatability when a scenario is repeated.
- Optional token/model usage when reliable measurement is available.

**Acceptance criteria:**
- Metrics are tied to individual runs and aggregate suite results.
- Browser and WebMCP results can be compared without mixing their execution counts.

### FR-010 — Produce Agent Readiness result

The system shall produce an aggregate readiness result for the tested suite.

The MVP may use a provisional composite score, but the score must remain subordinate to raw task evidence.

The report shall include:
- Overall result/score.
- Tasks passed/failed.
- Major failure categories.
- Comparison between execution modes.
- Recommendations.

**Acceptance criteria:**
- The score cannot conceal task-level failures.
- The report makes the scoring inputs visible or inspectable.
- The product avoids presenting provisional weights as scientifically validated standards.

### FR-011 — Diagnose failures

The system shall categorize significant failures and explain the observed failure point.

Example categories:
- Product discovery.
- Constraint interpretation.
- Variant selection.
- Cart state.
- Navigation.
- Tool invocation.
- Tool result interpretation.
- Final-state correctness.
- Timeout.
- Safety boundary.

**Acceptance criteria:**
- Failed tasks identify at least one actionable failure point when evidence permits.
- Diagnosis is grounded in execution evidence.

### FR-012 — Generate recommendations

The system shall provide actionable recommendations based on observed failures.

Recommendations may identify opportunities for:
- Better structured capabilities.
- Clearer tool inputs/outputs.
- Better page semantics.
- More deterministic state transitions.
- Improved agent-facing workflow design.

Recommendations must distinguish observed facts from inferred suggestions.

### FR-013 — Human-readable comparison

The system shall provide a side-by-side or equivalent comparison of Browser Agent and WebMCP Agent results.

At minimum it shall show:
- Outcome.
- Time.
- Action/tool count.
- Major failures.
- Final-state correctness.

### FR-014 — Safety controls

The system shall enforce the MVP safety boundary.

The test environment and runners shall not:
- Submit payments.
- Place real orders.
- Mutate real customer data.
- Perform destructive account operations.

Execution shall stop before irreversible actions.

### FR-015 — Protocol adapter boundary

The core evaluation engine shall not depend directly on Shopify-specific WebMCP/UCP tool names.

The architecture shall provide adapter boundaries for:
- Target environment.
- Agent interaction protocol.
- Store/session state inspection.

Shopify-specific implementation details belong in the Shopify adapter.

---

## 9. Evaluation Model

### 9.1 Primary outcome

The fundamental evaluation question is:

> **Did the agent correctly accomplish the user's goal?**

### 9.2 Primary metric

**Task Success Rate**

```text
successful tasks
──────────────── × 100
all valid tasks
```

### 9.3 Secondary metrics

**Execution time** — elapsed time from task start to terminal outcome.

**Action/tool count** — number of meaningful browser actions or structured tool calls.

**Failure mode** — classified reason for failure.

**Correctness** — whether the resulting state matches the task's explicit success criteria.

**Repeatability** — proportion of repeated attempts that produce the same successful outcome.

**Optional token usage** — included only where the measurement is reliable and comparable.

### 9.4 Fairness principles

The benchmark must measure the difference between interaction modes, not manufacture it.

The test harness must:
- Use the same task wording.
- Use the same target environment.
- Establish equivalent initial state.
- Apply equivalent safety constraints.
- Record model/configuration differences.
- Avoid giving one runner hidden information unavailable to the other unless that information is explicitly part of the tested interface.

### 9.5 Readiness score

A provisional readiness score may combine dimensions such as:

| Dimension | MVP status |
|---|---|
| Task success | Primary |
| Correctness | Secondary |
| Repeatability | Secondary |
| Failure severity | Secondary |
| Efficiency | Secondary |
| Tool/capability quality | Secondary |
| Safety | Gate/constraint |

Exact weights are implementation/product-validation decisions and must not be treated as an industry standard in the MVP.

---

## 10. Initial Commerce Core Scenarios

The MVP benchmark should include a compact set of representative scenarios rather than an unnecessarily large suite.

1. **Product search** — find a product matching a simple query.
2. **Constraint search** — find a product satisfying price/category/attribute constraints.
3. **Product details** — inspect product information and availability.
4. **Variant selection** — select a requested color/size/option combination.
5. **Comparison** — compare two candidate products.
6. **Add to cart** — add the requested product/variant.
7. **Modify cart** — change quantity or requested cart state.
8. **Remove from cart** — remove a specified item.
9. **Store policy lookup** — answer a question from store policies/FAQ content.
10. **Checkout preparation** — navigate toward checkout without submitting payment or placing an order.

The final scenario set may be reduced if execution reliability or hackathon time requires it. Quality of the benchmark matters more than scenario count.

---

## 11. Safety and Privacy Requirements

### Safety boundary

The MVP must run against a controlled test environment and must stop before irreversible commerce actions.

Explicitly prohibited:
- Payment submission.
- Real order placement.
- Real customer-data mutation.
- Destructive account actions.

### Data minimization

Execution traces should retain only information necessary for evaluation and debugging.

The system should avoid storing:
- Payment credentials.
- Authentication secrets.
- Unnecessary personal information.
- Sensitive customer data.

### Tool trust

WebMCP tool descriptions, inputs, and outputs must be treated as untrusted agent-facing data. The product should not assume that a tool description is inherently safe or truthful. The evaluation layer should distinguish tool metadata from observed task outcomes.

---

## 12. Shopify Reference Environment

Shopify is the initial controlled test environment, not the product's permanent architectural boundary.

The reference store should contain realistic but synthetic data:
- Approximately 30–50 products.
- Multiple categories/collections.
- Realistic variants.
- Prices.
- Availability/inventory states appropriate for testing.
- Store policies and FAQs.
- A functioning cart.
- A checkout path that can be reached but not completed.

The environment should be intentionally realistic enough to expose agent interaction problems without becoming unnecessarily large.

Shopify-specific WebMCP behavior must be verified against current documentation during implementation because the protocol and commerce interfaces are evolving.

In particular, Shopify announced on June 24, 2026 that Storefront MCP cart `get_cart` and `update_cart` are deprecated in favor of UCP-conforming Cart MCP tools. The deprecated tools were scheduled for maintenance only until August 31, 2026. The product requirements therefore refer to **cart capabilities**, not fixed Shopify tool names.

---

## 13. UX Requirements

### 13.1 Core UX principle

The interface should make a technical benchmark understandable within seconds.

A judge or developer should immediately see:

```text
TASK
↓
BROWSER RESULT vs WEBMCP RESULT
↓
WHAT HAPPENED?
↓
WHY DID IT FAIL?
↓
WHAT SHOULD CHANGE?
```

### 13.2 Required screens/views

The MVP should contain:

1. **Audit / Test Selection**
2. **Run View**
3. **Execution Replay**
4. **Comparison / Results**
5. **Failure Detail**
6. **Agent Readiness Summary**

A marketing landing page is not required. The product should prioritize the actual testing cockpit.

### 13.3 Demo-first visibility

The interface should make the following visually obvious:
- Same task.
- Two execution modes.
- Different outcomes.
- Evidence.
- Measurable improvement or difference.

---

## 14. Non-Functional Requirements

### NFR-001 — Reproducibility

Runs should be reproducible to the extent practical. Environment state, task version, runner configuration, and relevant timestamps/configuration must be recorded.

### NFR-002 — Observability

Every run must emit enough structured events to explain its outcome.

### NFR-003 — Deterministic evaluation

The final pass/fail evaluation should be deterministic where possible and should not depend solely on an LLM's subjective judgment.

### NFR-004 — Safety by construction

The test harness should make prohibited actions difficult or impossible rather than relying solely on user caution.

### NFR-005 — Protocol isolation

Changes to Shopify's WebMCP/UCP implementation should be isolated to adapters rather than requiring changes throughout the evaluation domain model.

### NFR-006 — Clear failure handling

Unsupported browser/protocol conditions must produce explicit setup errors rather than misleading task failures.

### NFR-007 — Performance

The application should remain responsive during run visualization and trace inspection. Long-running agent tasks should provide visible execution state rather than appearing frozen.

---

## 15. Hackathon Demo Success Criteria

A successful demo should communicate the product in roughly this sequence:

1. **Introduce the problem:**
   "Websites work for humans. But can an AI agent actually shop on them?"
2. Open the controlled Shopify store/test environment.
3. Select a realistic shopping task.
4. Run the Browser Agent.
5. Show the failure or inefficient execution.
6. Run the WebMCP Agent against the same task and conditions.
7. Show the structured interaction and final state.
8. Compare time, actions/tool calls, correctness, and success.
9. Show the Agent Readiness result.
10. Drill into the failure diagnosis/recommendation.
11. Explain the broader product: agent-specific QA for the agentic web.

### Judge takeaway

The judge should leave understanding:

> **Once agents become users of the web, agent behavior needs its own QA layer.**

The demonstration should prove that WebMCP can materially affect that experience and that Agent QA provides a useful way to measure it.

---

## 16. Hackathon Alignment

The OpenAI WebMCP Challenge describes WebMCP as an experimental open standard that lets websites expose structured tools agents can use directly. The challenge asks builders to create something that becomes meaningfully better when people and their agents use the web together.

The challenge lists usefulness, originality, execution, thoughtful use of WebMCP, and quality of the human-agent experience as judging dimensions.

Agent QA aligns as follows:

| Challenge dimension | Agent QA response |
|---|---|
| Usefulness | Gives developers a concrete way to test agent task reliability. |
| Originality | Moves beyond WebMCP inspection into real-world task-level commerce QA. |
| Execution | Demonstrates a controlled, measurable browser-vs-WebMCP experiment. |
| Thoughtful WebMCP use | WebMCP is a core execution mode, not a superficial feature. |
| Human-agent experience | Developers can observe, understand, and diagnose agent behavior. |

The project is intended to be a **new application of WebMCP**, not simply an implementation of WebMCP tooling.

---

## 17. Success Metrics for the MVP

### Product success

- A first-time viewer understands the problem and product within the demo.
- A developer can identify why a failed task failed.
- The comparison provides evidence rather than a purely qualitative claim.

### Technical success

- Browser and WebMCP execution paths both operate against the same controlled environment.
- WebMCP capabilities are genuinely exercised.
- Task evaluation is based on explicit success criteria.
- Runs produce inspectable traces.

### Benchmark success

- At least one scenario produces a meaningful, reproducible difference between execution modes, **if such a difference exists**.
- Results are not manipulated to guarantee WebMCP superiority.
- Failures are explainable.

### Safety success

- No real purchase can occur during the benchmark.
- No payment information is submitted.
- No real customer data is mutated.

---

## 18. Product Roadmap

### V0 — WebMCP Challenge MVP

- Controlled Shopify store.
- Commerce Core suite.
- Browser Agent runner.
- WebMCP runner.
- Task evaluation.
- Trace/replay.
- Comparison.
- Readiness result.
- Failure diagnosis.

### V1 — Developer Product

- Connect a merchant's Shopify store.
- Custom scenarios.
- Saved test suites.
- Repeatable runs.
- Regression testing.

### V2 — Agent CI

```text
Git push
  ↓
Deployment preview
  ↓
Agent QA
  ↓
Agent scenarios
  ↓
PASS / FAIL
```

### V3 — Agent Monitoring

- Scheduled synthetic agent sessions.
- Production readiness checks.
- Failure alerts.
- Historical reliability.

### V4 — Multi-platform Commerce

Potential adapters:
- Shopify.
- WooCommerce.
- Magento.
- Custom/headless commerce.

### V5 — General Agent QA

Expand the task evaluation engine to other agent-operated domains such as SaaS, travel, booking, productivity, and other web applications.

---

## 19. Product Principles

1. **Task outcome over protocol compliance.**
   The question is whether the user's goal was achieved, not merely whether a tool schema exists.

2. **Evidence over claims.**
   Every readiness result should be backed by execution evidence.

3. **Fair comparison.**
   Never intentionally handicap one execution mode.

4. **Protocol-agnostic core.**
   WebMCP is the first structured interface, not the permanent product boundary.

5. **Shopify as proving ground, not identity.**
   Shopify enables the initial benchmark but does not define the entire product.

6. **Safety before realism.**
   The benchmark must never perform irreversible commerce actions.

7. **Simple MVP, deep core.**
   Build fewer features and make the task evaluation and diagnosis excellent.

8. **Human-verifiable agent behavior.**
   A developer should be able to see what happened and independently understand the result.

---

## 20. Implementation Readiness Gate

This PRD is considered sufficient to proceed to the next product-development artifacts when the following are true:

- [x] Product goal is explicit.
- [x] Primary and secondary users are defined.
- [x] MVP workflow is defined as Connect → Define → Run → Understand.
- [x] Browser and WebMCP execution modes are defined.
- [x] Fairness requirements are explicit.
- [x] Task evaluation model is explicit.
- [x] Primary and secondary metrics are defined.
- [x] Safety boundaries are explicit.
- [x] Shopify is treated as an adapter/reference environment.
- [x] Shopify cart-tool churn is acknowledged.
- [x] Non-goals are explicit.
- [x] Hackathon demo success criteria are explicit.
- [x] The north-star question governs the MVP.

### Next artifacts

The next documents should be produced in this order:

1. **UX / User Journey Specification**
2. **Functional Requirements & Acceptance Criteria expansion**
3. **Technical Architecture Specification**
4. **Domain/Data Model Specification**
5. **WebMCP Adapter & Runner Specification**
6. **Agent Evaluation/Benchmark Specification**
7. **Test Strategy**
8. **Implementation Plan**

No production application, database, Shopify store automation, or agent runner should be treated as implementation-approved until these downstream specifications resolve the remaining technical decisions.

---

## 21. Source References

- OpenAI WebMCP Challenge: https://openai.com/webmcp-challenge/
- Shopify WebMCP tools: https://shopify.dev/docs/api/web-mcp
- Shopify UCP Cart MCP migration: https://shopify.dev/changelog/storefront-mcp-cart-tools-are-being-deprecated-in-favour-of-ucp-cart-mcp
- WebMCP specification: https://webmachinelearning.github.io/webmcp/

**Source verification date:** 2026-08-27
