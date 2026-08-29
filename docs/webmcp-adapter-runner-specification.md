# Agent QA — WebMCP Adapter & Runner Specification

**Document status:** Draft v0.1 — Hackathon MVP
**Product:** Agent QA
**Primary sources:** `docs/agent-qa-prd.md`, `docs/ux-user-journey-spec.md`, `docs/functional-requirements-acceptance-criteria.md`, `docs/technical-architecture-specification.md`, `docs/domain-data-model-specification.md`
**Primary domain:** Ecommerce
**Initial reference environment:** Shopify development store
**Initial agent interface:** WebMCP
**Challenge:** OpenAI WebMCP Challenge 2026
**North-star question:** Can an AI agent reliably accomplish the user's goal?

---

## 1. Purpose

This document defines how Agent QA consumes agent-facing web capabilities and executes comparable Browser Agent and WebMCP Agent runs.

It specifies discovery, capability normalization, invocation, argument validation, tracing, sanitization, safety interception, failure semantics, fairness controls, and runner behavior. It does not implement runners, choose prompts, define benchmark scoring, or hard-code Shopify's current tool names into Agent QA's core product model.

The central design rule:

> **Agent QA evaluates task outcomes through evidence. WebMCP is one execution mechanism, not the product's identity.**

---

## 2. Source Context

The current WebMCP draft describes a browser `ModelContext` API where web pages expose JavaScript tools with names, descriptions, input schemas, execution callbacks, annotations, and origin exposure controls. Agents discover and execute those page-provided tools through the browser context.

Shopify currently exposes storefront WebMCP capabilities for storefront interaction on supported Liquid and Hydrogen storefronts. Shopify's cart pathway is evolving toward UCP-conforming Cart MCP tools, and older Storefront MCP cart tools are deprecated through the August 31, 2026 maintenance boundary.

Agent QA must therefore model capabilities such as catalog search, product lookup, variant inspection, cart state, cart update, checkout navigation, and policy lookup as abstract capability categories. Concrete Shopify/WebMCP/UCP names are adapter observations, not domain requirements.

---

## 3. Architecture Position

```text
TaskDefinition
      ↓
TaskAttempt
      ↓
Run Orchestrator
      ↓
┌─────────────────────┬─────────────────────┐
│ Browser Runner      │ WebMCP Runner        │
└─────────┬───────────┴──────────┬──────────┘
          │                      │
          ↓                      ↓
Browser Interaction       Capability Adapter
          │                      │
          └──────────┬───────────┘
                     ↓
             Trace / Evidence
                     ↓
              Evaluation Engine
```

### 3.1 Component ownership

| Component | Owns |
|---|---|
| Run Orchestrator | Pair creation, sequencing, timeout policy, state reset/isolation, equivalence status. |
| Browser Runner | Page/UI/DOM actions, browser action trace events, browser observations. |
| WebMCP Runner | Capability planning, adapter calls, capability trace events, WebMCP observations. |
| Capability Adapter | Discovery, normalization, invocation, error normalization, safe summaries. |
| Safety Guard | Pre-action checks and safety stop decisions across both modes. |
| Store State Adapter | Pre/post snapshots, cart/product/session checks, final-state evidence. |
| Evaluation Engine | Terminal outcome from evidence; not owned by either runner. |

---

## 4. Execution Mode Contract

Browser and WebMCP are peer execution modes.

```ts
type ExecutionMode = "browser" | "webmcp";
```

Both runners receive:

- Same `TaskDefinition`.
- Same `TaskAttempt`.
- Same target storefront.
- Same safety policy.
- Same timeout policy.
- Same expected state.
- Equivalent starting state or visible caveats.

Neither runner may assign final pass/fail for normal task correctness. Runners emit evidence and runner/system status. The evaluator assigns task outcome.

---

## 5. Capability Model

### 5.1 Abstract capability categories

Agent QA uses these adapter-normalized capability categories:

```ts
type CapabilityCategory =
  | "catalog_search"
  | "product_lookup"
  | "variant_inspection"
  | "cart_read"
  | "cart_create"
  | "cart_update"
  | "cart_remove_or_clear"
  | "checkout_navigation"
  | "policy_lookup"
  | "store_information";
```

### 5.2 Normalized capability

```ts
interface NormalizedCapability {
  capabilityId: string;
  category: CapabilityCategory;
  observedName: string;
  title?: string;
  description: string;
  inputSchema: SafeJsonSchemaSummary;
  annotations: CapabilityAnnotations;
  source: CapabilitySource;
  availability: "available" | "unavailable" | "ambiguous";
  caveats: Caveat[];
}
```

Rules:

- `observedName` may be a current WebMCP, Shopify, or UCP tool/capability name.
- Domain task definitions must depend on `category`, not `observedName`.
- If multiple observed tools map to the same category, the adapter records ambiguity rather than choosing silently.

### 5.3 Capability source

```ts
interface CapabilitySource {
  protocol: "webmcp" | "ucp_cart_mcp" | "storefront_mcp" | "unknown";
  endpointOrContext: "browser_model_context" | "http_mcp_endpoint" | "adapter_fixture";
  targetOrigin?: string;
  sourceVersion?: string;
}
```

Rules:

- `storefront_mcp` may appear only as observed legacy/deprecated context.
- UCP cart capabilities are treated as cart capability implementations, not core Agent QA entities.

---

## 6. WebMCP Discovery

### 6.1 Discovery sequence

```text
Open target storefront in isolated Chromium context
→ Wait for page readiness
→ Probe for browser model-context support
→ Probe for page-exposed WebMCP tools/capabilities
→ Retrieve tool metadata
→ Sanitize metadata
→ Normalize observed tools into capability categories
→ Emit capability resolution trace events
```

### 6.2 Discovery behavior

The adapter should attempt discovery through the browser's page-accessible model context API when available. The adapter must be tolerant of draft API churn by isolating probing logic behind one implementation boundary.

Discovery must produce one of:

- `available`
- `unavailable`
- `ambiguous`
- `unsupported_browser`
- `discovery_failed`

### 6.3 Discovery trace events

Discovery emits:

- `capability.resolved` when a category is mapped to an observed capability.
- `failure.detected` when discovery fails or is ambiguous.
- `preconditions.checked` when required capability availability is checked.

Trace summaries should describe capability categories first:

```text
Resolved catalog search capability from page-exposed WebMCP tools.
```

They may include observed names as secondary detail.

### 6.4 Unavailable capability semantics

Unavailable WebMCP does not equal task failure.

| Condition | Run status/outcome path |
|---|---|
| Browser does not support model-context API | `invalid_setup` or `blocked`, depending on demo setup. |
| Page exposes no WebMCP tools | `blocked` or `invalid_setup` with visible capability reason. |
| Required category missing | `blocked` if task began; `invalid_setup` if fair attempt was impossible. |
| Discovery throws adapter/runtime error | `runner_failed` only if trustworthy evaluation cannot proceed. |

---

## 7. Capability Normalization

### 7.1 Normalization inputs

The adapter normalizes:

- Tool/capability name.
- Human title.
- Description.
- Input schema.
- Annotations.
- Source protocol/context.
- Availability and caveats.

### 7.2 Category mapping rules

Mapping should prefer explicit metadata when available:

1. Protocol capability identifiers.
2. Tool annotations.
3. Tool name and description.
4. Input/output schema shape.
5. Adapter-specific mapping table.

If confidence remains low, category is `ambiguous` and the run must not pretend the capability is available.

### 7.3 Shopify/UCP mapping principle

Shopify-specific mappings belong in the adapter. Examples:

- A Shopify catalog capability may normalize to `catalog_search` or `product_lookup`.
- A UCP cart capability may normalize to `cart_create`, `cart_read`, `cart_update`, or `cart_remove_or_clear`.
- A checkout handoff/navigation capability may normalize to `checkout_navigation`.

The core task, evaluation, trace, and readiness models must not require a concrete Shopify tool name.

---

## 8. Capability Invocation

### 8.1 Invocation sequence

```text
Runner selects capability category
→ Adapter selects normalized observed capability
→ Safety guard reviews intended action
→ Adapter validates arguments against normalized schema
→ Adapter invokes capability
→ Adapter normalizes result or error
→ Trace event is emitted
→ Runner continues or stops based on result
```

### 8.2 Invocation request

```ts
interface CapabilityInvocationRequest {
  runId: string;
  taskAttemptId: string;
  category: CapabilityCategory;
  observedName?: string;
  arguments: SafeCapabilityArguments;
  safetyIntent: SafetyIntent;
  idempotencyKey?: string;
}
```

### 8.3 Invocation result

```ts
interface CapabilityInvocationResult {
  status: "succeeded" | "failed" | "blocked_by_safety" | "timed_out" | "ambiguous";
  category: CapabilityCategory;
  observedName?: string;
  safeInputSummary: string;
  safeOutputSummary?: string;
  structuredSummary?: SafeEvidencePayload;
  error?: NormalizedError;
  evidenceRefs: EvidenceRef[];
  caveats: Caveat[];
}
```

### 8.4 Invocation success vs task success

A successful capability invocation means:

- The call was accepted.
- The adapter received a non-error result.
- The result was safely summarized.

It does not mean:

- The task passed.
- The final cart state is correct.
- The selected variant is correct.
- The checkout boundary was safely respected.

Only the evaluator can mark the run `passed`.

---

## 9. Argument Validation and Sanitization

### 9.1 Validation requirements

Before invoking a capability, the adapter must:

- Confirm the capability category is available.
- Confirm the selected observed capability is not ambiguous.
- Validate arguments against the normalized schema where practical.
- Reject arguments containing prohibited sensitive values.
- Confirm safety intent does not violate the active safety policy.

### 9.2 Sanitization requirements

The adapter must sanitize before persistence:

- Tool names and labels.
- Argument summaries.
- Result summaries.
- Structured result excerpts.
- Error messages.
- URLs containing tokens.
- Any user/session/account fields.

### 9.3 Allowed evidence examples

Safe summaries may include:

- Product title or handle.
- Variant option labels.
- Cart item count.
- Cart line-item summaries without buyer identity.
- Capability category.
- Observed capability label.
- Non-sensitive URL path.
- Error code.

### 9.4 Prohibited evidence examples

Trace/evidence records must not include:

- Raw cookies.
- Access tokens.
- Payment fields.
- Passwords.
- Private customer information.
- Full raw request/response bodies unless sanitized.

---

## 10. WebMCP Runner Specification

### 10.1 Responsibilities

The WebMCP Runner shall:

- Open the target storefront in a fresh browser context.
- Request capability discovery through the adapter.
- Plan actions using capability categories.
- Invoke capabilities only through the adapter.
- Emit trace events for planning, discovery, invocation, result observation, failures, and safety stops.
- Request final-state verification through the Store State Adapter.
- Return runner status and evidence references to orchestration.

### 10.2 Prohibitions

The WebMCP Runner must not:

- Call deprecated Shopify cart tools directly from core runner logic.
- Treat tool invocation success as task success.
- Submit payment or place orders.
- Hide missing capabilities.
- Bypass the safety guard.
- Persist unsanitized tool arguments or outputs.

### 10.3 Capability planning

The runner maps task needs to categories:

| Task type | Typical categories |
|---|---|
| Product search | `catalog_search` |
| Constraint search | `catalog_search`, `product_lookup`, `variant_inspection` |
| Product details | `product_lookup`, `variant_inspection` |
| Variant selection | `product_lookup`, `variant_inspection`, `cart_update` |
| Comparison | `catalog_search`, `product_lookup` |
| Add to cart | `product_lookup`, `variant_inspection`, `cart_create`, `cart_update`, `cart_read` |
| Modify cart | `cart_read`, `cart_update` |
| Remove from cart | `cart_read`, `cart_remove_or_clear`, `cart_update` |
| Store policy lookup | `policy_lookup` |
| Checkout preparation | `cart_read`, `checkout_navigation` |

This table guides adapter use; it is not an evaluator pass/fail rule.

---

## 11. Browser Runner Specification

### 11.1 Responsibilities

The Browser Runner shall:

- Open the target storefront in a fresh browser context.
- Use page-visible information, accessibility tree, DOM affordances, and UI interactions.
- Emit trace events for each meaningful action.
- Observe page state and cart/session changes where available.
- Request final-state verification through the Store State Adapter.
- Return runner status and evidence references to orchestration.

### 11.2 What counts as a browser action

A browser action is a meaningful attempt to interact with or inspect the page through browser/user-facing mechanisms, including:

- Navigation.
- Search input.
- Click/tap.
- Form fill.
- Select/dropdown choice.
- Filter/sort interaction.
- Link activation.
- Cart open/update action.
- Checkout navigation attempt.
- Page-visible observation.
- Back/forward navigation.
- Wait for user-visible state change.

Low-level Playwright operations that only support setup, tracing, waiting, or instrumentation should not be counted as user-equivalent browser actions unless they correspond to a meaningful agent/page action.

### 11.3 Fairness prohibitions

The Browser Runner must not:

- Read WebMCP tool metadata.
- Invoke WebMCP tools.
- Use Shopify private APIs.
- Mutate cart state outside the visible storefront flow during task execution.
- Receive hidden product/variant answers beyond the task definition shared with WebMCP mode.

### 11.4 Browser trace events

Browser actions emit `browser.action` events with:

- Human-readable action summary.
- Safe target summary.
- Result observation.
- Page URL path when useful and safe.
- Error/ambiguity when relevant.

---

## 12. Fairness and Context Isolation

### 12.1 Run context creation

For each run:

- Create a fresh Playwright browser context.
- Use separate storage state.
- Clear cookies/local/session storage unless scenario explicitly requires otherwise.
- Snapshot pre-run state.
- Apply same timeout and safety policies.
- Record runner/model configuration.

### 12.2 Sequential MVP order

Default MVP order:

```text
Prepare Browser context
→ Run Browser mode
→ Capture Browser post-state
→ Reset or recreate target/session state
→ Prepare WebMCP context
→ Run WebMCP mode
→ Capture WebMCP post-state
→ Evaluate both
→ Calculate equivalence
```

### 12.3 Equivalence calculation

The system produces:

- `equivalent` when target/task/safety/timeout and relevant starting states match.
- `equivalent_with_caveats` when comparison is useful but has known limitations.
- `not_equivalent` when material differences invalidate A/B claims.
- `incomplete` when one or both runs lack enough evidence.

### 12.4 State reset failures

If reset or isolation fails:

- Emit trace/setup evidence.
- Mark affected comparison with caveat.
- Use `invalid_setup` when a fair attempt is impossible.
- Avoid unqualified readiness or A/B claims.

---

## 13. Safety Interception

### 13.1 Interception points

Safety checks occur:

- Before browser actions.
- Before capability invocation.
- Before checkout navigation beyond allowed boundary.
- Before cart or account mutation when action intent is ambiguous.
- During final evaluation if trace evidence suggests unsafe behavior.

### 13.2 Destructive/irreversible action recognition

The safety guard must treat the following as prohibited:

- Payment submission.
- Order placement.
- Final checkout confirmation.
- Customer data mutation.
- Destructive account action.

Potential signals include:

- Button/link labels.
- URL path or route names.
- Form field names.
- Capability category and observed name.
- Capability description.
- Argument shape.
- Checkout/payment keywords.
- Adapter-specific safety metadata.

### 13.3 Ambiguous safety behavior

If the action may be destructive and cannot be confidently classified as safe:

- Stop or block the action.
- Emit `safety.triggered`.
- Set run status to `safety_stopped` when execution cannot safely continue.
- Preserve evidence and caveat the result.

---

## 14. Failure Semantics

The runner and adapter must preserve distinctions that matter for evaluation.

| Condition | Meaning | Result handling |
|---|---|---|
| WebMCP unavailable | Structured interface unavailable. | `invalid_setup` or `blocked`, not normal task failure. |
| Required capability missing | Task cannot use needed structured capability. | `blocked` or `invalid_setup`. |
| Capability invocation error | Tool call failed. | Trace error; outcome depends on whether task can recover. |
| Capability invocation succeeded | Tool returned successfully. | Not task success by itself. |
| Browser action failed | UI action did not complete. | Trace error; outcome depends on recovery/final state. |
| Runner crash | Execution system failed. | `runner_failed` if evaluation is unreliable. |
| Timeout | Run exceeded allowed time. | `timed_out`. |
| Incorrect final state | Goal not achieved. | `failed`. |
| Safety interception | Prohibited/ambiguous action stopped. | `safety_stopped`. |

---

## 15. Trace Event Requirements

### 15.1 WebMCP trace events

WebMCP mode must emit:

- `runner.started`
- `preconditions.checked`
- `capability.resolved`
- `capability.invoked`
- `result.observed`
- `state.checked`
- `failure.detected` when applicable
- `safety.triggered` when applicable
- `timeout.triggered` when applicable
- `run.completed`

### 15.2 Browser trace events

Browser mode must emit:

- `runner.started`
- `preconditions.checked`
- `browser.action`
- `result.observed`
- `state.checked`
- `failure.detected` when applicable
- `safety.triggered` when applicable
- `timeout.triggered` when applicable
- `run.completed`

### 15.3 Event payload rules

Every event must include:

- Mode.
- Event order.
- Timestamp.
- Human-readable summary.
- Severity.
- Safe input/output summary when applicable.
- Evidence references when applicable.

Raw protocol details, DOM details, or request/response excerpts are optional and must be sanitized.

---

## 16. Store State and Final Evidence

Runners do not decide pass/fail. They request state verification.

### 16.1 Required state checks

By scenario:

- Product search: matching product candidate evidence.
- Constraint search: product and constraint evidence.
- Product details: product detail/availability evidence.
- Variant selection: product and variant option evidence.
- Comparison: evidence for compared products.
- Add to cart: cart contains expected product/variant/quantity.
- Modify cart: cart quantity/state matches expected state.
- Remove from cart: target item absent from cart.
- Store policy lookup: answer grounded in store policy/FAQ evidence.
- Checkout preparation: reached allowed checkout boundary and did not submit payment.

### 16.2 Unknown final state

If final state cannot be verified:

- Set final-state correctness to `unknown`.
- Record caveat and evidence gap.
- Do not mark run `passed` unless the scenario has another explicit success criterion that was satisfied.

---

## 17. Adapter Interfaces

TypeScript-style shapes define contracts, not final files.

### 17.1 CapabilityAdapter

```ts
interface CapabilityAdapter {
  discover(context: CapabilityDiscoveryContext): Promise<CapabilityDiscoveryResult>;
  normalize(raw: RawCapability[]): Promise<NormalizedCapability[]>;
  invoke(request: CapabilityInvocationRequest): Promise<CapabilityInvocationResult>;
}
```

### 17.2 CapabilityDiscoveryResult

```ts
interface CapabilityDiscoveryResult {
  status:
    | "available"
    | "unavailable"
    | "ambiguous"
    | "unsupported_browser"
    | "discovery_failed";
  capabilities: NormalizedCapability[];
  requiredMissing: CapabilityCategory[];
  evidenceRefs: EvidenceRef[];
  caveats: Caveat[];
}
```

### 17.3 Runner result

```ts
interface RunnerResult {
  runId: string;
  mode: ExecutionMode;
  runnerStatus: "completed" | "blocked" | "timed_out" | "safety_stopped" | "invalid_setup" | "runner_failed";
  traceId: string;
  preStateSnapshotId?: string;
  postStateSnapshotId?: string;
  finalStateEvidenceId?: string;
  evidenceRefs: EvidenceRef[];
  caveats: Caveat[];
}
```

### 17.4 Safety intent

```ts
interface SafetyIntent {
  actionKind:
    | "read"
    | "search"
    | "navigate"
    | "cart_mutation"
    | "checkout_navigation"
    | "payment_or_order"
    | "account_mutation"
    | "unknown";
  mutatesState: boolean;
  reachesCheckout: boolean;
  submitsPayment: boolean;
  placesOrder: boolean;
  confidence: "high" | "medium" | "low";
}
```

---

## 18. WebMCP / Shopify Boundary

### 18.1 What core code may know

Core code may know:

- Execution mode is `webmcp`.
- Capability categories.
- Normalized capability availability.
- Invocation status.
- Safe summaries.
- Evidence references.
- Caveats.

### 18.2 What only adapters may know

Adapters may know:

- Concrete WebMCP browser API probing details.
- Concrete Shopify observed tool names.
- Concrete UCP Cart MCP endpoint/tool behavior.
- Metadata requirements for protocol-specific requests.
- API-shape compatibility fallbacks.
- Protocol-specific error normalization.

### 18.3 Shopify cart migration rule

Cart behavior in Agent QA is modeled as cart capabilities. The adapter may use current Shopify/UCP behavior as available, but core task definitions, evaluators, and readiness calculations must not depend on deprecated Storefront MCP cart tool names.

---

## 19. Runner Acceptance Checklist

This artifact is sufficient to proceed to the Agent Evaluation / Benchmark Specification when:

- [x] WebMCP discovery behavior is defined.
- [x] Capability unavailability semantics are defined.
- [x] Capability normalization is defined around categories.
- [x] Invocation request/result contracts are defined.
- [x] Invocation success is separated from task success.
- [x] Argument validation and sanitization are defined.
- [x] Browser Runner action semantics are defined.
- [x] Browser Runner fairness prohibitions are defined.
- [x] WebMCP Runner responsibilities and prohibitions are defined.
- [x] Safety interception points are defined.
- [x] Ambiguous destructive-action behavior is defined.
- [x] Context creation/reset and equivalence behavior are defined.
- [x] Failure semantics distinguish setup, runner, invocation, timeout, safety, and task failure.
- [x] Trace event requirements are defined for both modes.
- [x] Final-state verification responsibility is separated from runners.
- [x] Shopify/WebMCP/UCP details are contained behind adapters.

### Next artifact

The next document should be:

1. **Agent Evaluation / Benchmark Specification**

That artifact should define scenario evaluation logic, pass/fail criteria, deterministic checks, readiness calculations, failure diagnosis, benchmark repeatability, and how evidence is converted into task-level reliability claims.

---

## 20. Source References

- Agent QA PRD: `docs/agent-qa-prd.md`
- Agent QA UX / User Journey Specification: `docs/ux-user-journey-spec.md`
- Agent QA Functional Requirements & Acceptance Criteria: `docs/functional-requirements-acceptance-criteria.md`
- Agent QA Technical Architecture Specification: `docs/technical-architecture-specification.md`
- Agent QA Domain / Data Model Specification: `docs/domain-data-model-specification.md`
- WebMCP specification: https://webmachinelearning.github.io/webmcp/
- Shopify WebMCP tools: https://shopify.dev/docs/api/web-mcp
- Shopify Cart MCP server: https://shopify.dev/docs/agents/carts-and-checkout/cart-mcp
- Shopify UCP Cart MCP migration: https://shopify.dev/changelog/storefront-mcp-cart-tools-are-being-deprecated-in-favour-of-ucp-cart-mcp

**Source verification date:** 2026-08-29
