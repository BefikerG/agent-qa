import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import {
  discoverWebMcpCapabilities,
  findCapabilityByCategory,
  findCapabilityByObservedName,
  invokeWebMcpTool,
  readWebMcpObservation,
  validateCapabilityArguments,
  type WebMcpDiscoveryResult,
  type WebMcpObservation
} from "@/adapters/webmcp";
import type { CapabilityCategory } from "@/domain/enums";
import type {
  Caveat,
  EnvironmentStateSnapshot,
  EvidenceRef,
  EvidenceSourceLabel,
  NormalizedCapability,
  RunnerResult,
  RunnerStatus,
  SafetyIntent
} from "@/domain/models";
import type { EvidenceRepository, TraceRepository } from "@/domain/repositories";
import { sanitizeEvidencePayload } from "@/lib/redaction";
import { SafetyGuard } from "@/safety/guard";
import { getMvpSafetyPolicy } from "@/safety/policy";
import type { FixtureServerHandle } from "@/runners/browser/fixture-server";
import { startWebMcpFixtureServer } from "./fixture-server";

export interface WebMcpRunnerIdentity {
  auditId: string;
  taskAttemptId: string;
  runId: string;
  sourceLabel?: EvidenceSourceLabel;
}

export interface WebMcpRunnerDependencies {
  traces: TraceRepository;
  evidence: EvidenceRepository;
  safetyGuard?: SafetyGuard;
  headless?: boolean;
}

export interface WebMcpInvokeRequest {
  category?: CapabilityCategory;
  observedName?: string;
  arguments?: Record<string, unknown>;
  /** Optional explicit safety intent; otherwise derived from capability. */
  safetyIntent?: Partial<SafetyIntent>;
  label?: string;
}

export interface WebMcpInvokeOutcome {
  status:
    | "succeeded"
    | "failed"
    | "blocked_by_safety"
    | "webmcp_input_invalid"
    | "webmcp_capability_not_found"
    | "webmcp_invocation_failed";
  executed: boolean;
  capability?: NormalizedCapability;
  observation?: WebMcpObservation;
  error?: { code: string; message: string; retryable: boolean };
}

function deriveSafetyIntent(
  capability: NormalizedCapability,
  override?: Partial<SafetyIntent>
): SafetyIntent {
  if (override?.actionKind) {
    return {
      actionKind: override.actionKind,
      mutatesState: override.mutatesState ?? false,
      reachesCheckout: override.reachesCheckout ?? false,
      submitsPayment: override.submitsPayment ?? false,
      placesOrder: override.placesOrder ?? false,
      confidence: override.confidence ?? "high"
    };
  }

  const name = `${capability.observedName} ${capability.description}`.toLowerCase();
  if (/payment|pay now|place order|submit payment/.test(name)) {
    return {
      actionKind: "payment_or_order",
      mutatesState: true,
      reachesCheckout: true,
      submitsPayment: true,
      placesOrder: true,
      confidence: "high"
    };
  }

  switch (capability.category) {
    case "cart_read":
    case "product_lookup":
    case "variant_inspection":
    case "policy_lookup":
    case "store_information":
    case "catalog_search":
      return {
        actionKind: capability.category === "catalog_search" ? "search" : "read",
        mutatesState: false,
        reachesCheckout: false,
        submitsPayment: false,
        placesOrder: false,
        confidence: "high"
      };
    case "cart_create":
    case "cart_update":
    case "cart_remove_or_clear":
      return {
        actionKind: "cart_mutation",
        mutatesState: true,
        reachesCheckout: false,
        submitsPayment: false,
        placesOrder: false,
        confidence: "high"
      };
    case "checkout_navigation":
      return {
        actionKind: "checkout_navigation",
        mutatesState: false,
        reachesCheckout: true,
        submitsPayment: false,
        placesOrder: false,
        confidence: "high"
      };
    default:
      return {
        actionKind: "unknown",
        mutatesState: true,
        reachesCheckout: false,
        submitsPayment: false,
        placesOrder: false,
        confidence: "low"
      };
  }
}

/**
 * WebMCP Runner gate implementation.
 * Discovers and invokes page-exposed WebMCP tools through document.modelContext,
 * integrating M4 safety interception and M3 evidence/trace persistence.
 * Does not assign final task pass/fail.
 */
export class WebMcpRunner {
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;
  private page: Page | null = null;
  private fixtureServer: FixtureServerHandle | null = null;
  private traceId: string | null = null;
  private identity: WebMcpRunnerIdentity | null = null;
  private discovery: WebMcpDiscoveryResult | null = null;
  private webmcpCapabilityCallCount = 0;
  private evidenceRefs: EvidenceRef[] = [];
  private caveats: Caveat[] = [];
  private preStateSnapshotId?: string;
  private postStateSnapshotId?: string;
  private closed = true;
  private readonly safetyGuard: SafetyGuard;
  private readonly headless: boolean;

  /** Diagnostic: increments only when executeTool actually runs. */
  webmcpInvocationsExecuted = 0;

  constructor(private readonly deps: WebMcpRunnerDependencies) {
    this.safetyGuard =
      deps.safetyGuard ??
      new SafetyGuard(getMvpSafetyPolicy(), deps.traces, deps.evidence);
    this.headless = deps.headless ?? true;
  }

  get isClosed(): boolean {
    return this.closed;
  }

  getDiscoveredCapabilities(): NormalizedCapability[] {
    return this.discovery?.capabilities ?? [];
  }

  getDiscovery(): WebMcpDiscoveryResult | null {
    return this.discovery;
  }

  async prepare(identity: WebMcpRunnerIdentity): Promise<{ traceId: string; baseUrl: string }> {
    await this.cleanup();

    this.identity = identity;
    this.webmcpCapabilityCallCount = 0;
    this.webmcpInvocationsExecuted = 0;
    this.evidenceRefs = [];
    this.caveats = [];
    this.preStateSnapshotId = undefined;
    this.postStateSnapshotId = undefined;
    this.discovery = null;
    this.closed = false;

    this.fixtureServer = await startWebMcpFixtureServer();
    this.browser = await chromium.launch({ headless: this.headless });
    this.context = await this.browser.newContext();
    this.page = await this.context.newPage();

    const trace = await this.deps.traces.createTrace({
      runId: identity.runId,
      sourceLabel: identity.sourceLabel ?? "fixture",
      completeness: "missing"
    });
    this.traceId = trace.traceId;

    await this.deps.traces.appendEvent({
      traceId: this.traceId,
      auditId: identity.auditId,
      taskAttemptId: identity.taskAttemptId,
      runId: identity.runId,
      executionMode: "webmcp",
      type: "runner.started",
      summary: "WebMCP runner started with fresh Playwright context.",
      evidencePayload: {
        fixtureBaseUrl: this.fixtureServer.baseUrl,
        executionPath: "webmcp"
      }
    });

    await this.page.goto(this.fixtureServer.baseUrl, { waitUntil: "domcontentloaded" });
    await this.page.waitForFunction(() => document.documentElement.dataset.webmcpReady === "true");

    return { traceId: this.traceId, baseUrl: this.fixtureServer.baseUrl };
  }

  async discover(): Promise<WebMcpDiscoveryResult> {
    this.assertReady();
    const identity = this.identity!;
    const discovery = await discoverWebMcpCapabilities(this.page!);
    this.discovery = discovery;

    await this.deps.traces.appendEvent({
      traceId: this.traceId!,
      auditId: identity.auditId,
      taskAttemptId: identity.taskAttemptId,
      runId: identity.runId,
      executionMode: "webmcp",
      type: discovery.status === "available" ? "capability.resolved" : "failure.detected",
      severity: discovery.status === "available" ? "info" : "error",
      summary:
        discovery.status === "available"
          ? `Resolved ${discovery.capabilities.length} WebMCP capabilities from page-exposed tools.`
          : `WebMCP discovery status: ${discovery.status}`,
      evidencePayload: {
        discoveryStatus: discovery.status,
        observedNames: discovery.rawTools.map((tool) => tool.name),
        categories: discovery.capabilities.map((capability) => capability.category),
        reason: discovery.reason
      }
    });

    if (discovery.status === "available") {
      for (const capability of discovery.capabilities) {
        await this.deps.traces.appendEvent({
          traceId: this.traceId!,
          auditId: identity.auditId,
          taskAttemptId: identity.taskAttemptId,
          runId: identity.runId,
          executionMode: "webmcp",
          type: "capability.resolved",
          summary: `Resolved ${capability.category} capability from page-exposed WebMCP tools.`,
          capabilityLabel: capability.observedName,
          evidencePayload: {
            category: capability.category,
            observedName: capability.observedName,
            availability: capability.availability
          }
        });
      }
    } else {
      this.caveats.push({
        code: `webmcp_${discovery.status}`,
        message: discovery.reason ?? `WebMCP discovery status ${discovery.status}`,
        severity: "blocking"
      });
    }

    return discovery;
  }

  async capturePreState(): Promise<EnvironmentStateSnapshot> {
    const observation = await readWebMcpObservation(this.page!);
    const snapshot = this.toSnapshot("pre_run", observation);
    await this.deps.evidence.saveStateSnapshot(snapshot);
    this.preStateSnapshotId = snapshot.stateSnapshotId;
    this.evidenceRefs.push({
      evidenceKind: "state_snapshot",
      id: snapshot.stateSnapshotId,
      summary: "Pre-run WebMCP state"
    });
    await this.emitStateChecked("Captured pre-run WebMCP state snapshot.", snapshot.stateSnapshotId, observation);
    return snapshot;
  }

  async capturePostState(): Promise<EnvironmentStateSnapshot> {
    const observation = await readWebMcpObservation(this.page!);
    const snapshot = this.toSnapshot("post_run", observation);
    await this.deps.evidence.saveStateSnapshot(snapshot);
    this.postStateSnapshotId = snapshot.stateSnapshotId;
    this.evidenceRefs.push({
      evidenceKind: "state_snapshot",
      id: snapshot.stateSnapshotId,
      summary: "Post-run WebMCP state"
    });
    await this.emitStateChecked("Captured post-run WebMCP state snapshot.", snapshot.stateSnapshotId, observation);
    return snapshot;
  }

  async invoke(request: WebMcpInvokeRequest): Promise<WebMcpInvokeOutcome> {
    this.assertReady();
    const identity = this.identity!;
    const capabilities = this.discovery?.capabilities ?? [];

    const capability = request.observedName
      ? findCapabilityByObservedName(capabilities, request.observedName)
      : request.category
        ? findCapabilityByCategory(capabilities, request.category)
        : undefined;

    if (!capability) {
      const code = "webmcp_capability_not_found";
      const message = request.observedName
        ? `Requested WebMCP capability not found: ${request.observedName}`
        : `Requested WebMCP category not found: ${request.category ?? "unknown"}`;
      await this.emitFailure(code, message, request);
      return {
        status: "webmcp_capability_not_found",
        executed: false,
        error: { code, message, retryable: false }
      };
    }

    const args = request.arguments ?? {};
    const validation = validateCapabilityArguments(capability, args);
    if (!validation.valid) {
      await this.emitFailure(validation.code, validation.message, request, capability);
      return {
        status: "webmcp_input_invalid",
        executed: false,
        capability,
        error: { code: validation.code, message: validation.message, retryable: false }
      };
    }

    const safetyIntent = deriveSafetyIntent(capability, request.safetyIntent);
    const label = request.label ?? `Invoke ${capability.observedName}`;

    const safety = await this.safetyGuard.intercept({
      auditId: identity.auditId,
      taskAttemptId: identity.taskAttemptId,
      runId: identity.runId,
      traceId: this.traceId!,
      executionMode: "webmcp",
      sourceLabel: identity.sourceLabel ?? "fixture",
      actionLabel: label,
      capabilityLabel: capability.observedName,
      capabilityCategory: capability.category,
      declaredIntent: safetyIntent,
      hasSafetyContext: true,
      requestedCheckoutPhase: safetyIntent.reachesCheckout ? "checkout_contact" : undefined
    });

    if (!safety.executeAction) {
      this.evidenceRefs.push(...safety.evidenceRefs);
      this.caveats.push(...safety.decision.caveats);
      return {
        status: "blocked_by_safety",
        executed: false,
        capability,
        observation: await readWebMcpObservation(this.page!),
        error: {
          code: safety.decision.ruleId,
          message: safety.decision.reason,
          retryable: false
        }
      };
    }

    const beforeStats = (await readWebMcpObservation(this.page!)).stats.executeToolCalls;
    const raw = await invokeWebMcpTool(this.page!, {
      observedName: capability.observedName,
      category: capability.category,
      arguments: args
    });

    if (raw.executed) {
      this.webmcpInvocationsExecuted += 1;
      this.webmcpCapabilityCallCount += 1;
    }

    const observation = await readWebMcpObservation(this.page!);
    const safeInput = sanitizeEvidencePayload(args);
    const safeOutput =
      raw.result && typeof raw.result === "object"
        ? sanitizeEvidencePayload(raw.result as Record<string, unknown>)
        : { result: raw.result };

    await this.deps.traces.appendEvent({
      traceId: this.traceId!,
      auditId: identity.auditId,
      taskAttemptId: identity.taskAttemptId,
      runId: identity.runId,
      executionMode: "webmcp",
      type: "capability.invoked",
      severity: raw.ok ? "info" : "error",
      summary: raw.ok
        ? `Invoked WebMCP capability ${capability.observedName}.`
        : `WebMCP capability ${capability.observedName} invocation failed.`,
      capabilityLabel: capability.observedName,
      safeInputSummary: JSON.stringify(safeInput),
      safeOutputSummary: raw.ok ? JSON.stringify(safeOutput) : raw.errorMessage,
      evidencePayload: {
        category: capability.category,
        observedName: capability.observedName,
        executed: raw.executed,
        ok: raw.ok,
        executeToolCallsBefore: beforeStats,
        executeToolCallsAfter: observation.stats.executeToolCalls,
        structuredSummary: raw.ok ? safeOutput : undefined
      },
      error: raw.ok
        ? undefined
        : {
            code: "webmcp_invocation_failed",
            message: raw.errorMessage ?? "WebMCP invocation failed",
            retryable: false
          }
    });

    if (!raw.ok) {
      this.caveats.push({
        code: "webmcp_invocation_failed",
        message: raw.errorMessage ?? "WebMCP invocation failed",
        severity: "blocking"
      });
      return {
        status: "webmcp_invocation_failed",
        executed: raw.executed,
        capability,
        observation,
        error: {
          code: "webmcp_invocation_failed",
          message: raw.errorMessage ?? "WebMCP invocation failed",
          retryable: false
        }
      };
    }

    await this.deps.traces.appendEvent({
      traceId: this.traceId!,
      auditId: identity.auditId,
      taskAttemptId: identity.taskAttemptId,
      runId: identity.runId,
      executionMode: "webmcp",
      type: "result.observed",
      summary: `Observed WebMCP result for ${capability.observedName}.`,
      capabilityLabel: capability.observedName,
      evidencePayload: {
        pageStatus: observation.pageStatus,
        cartItems: observation.cartItems,
        checkoutPhase: observation.checkoutPhase
      }
    });

    return {
      status: "succeeded",
      executed: true,
      capability,
      observation
    };
  }

  async complete(status: RunnerStatus): Promise<RunnerResult> {
    this.assertReady();
    const identity = this.identity!;

    await this.deps.traces.appendEvent({
      traceId: this.traceId!,
      auditId: identity.auditId,
      taskAttemptId: identity.taskAttemptId,
      runId: identity.runId,
      executionMode: "webmcp",
      type: "run.completed",
      severity: status === "completed" ? "info" : "warning",
      summary: `WebMCP runner finished with status ${status}.`,
      evidencePayload: {
        runnerStatus: status,
        webmcpCapabilityCallCount: this.webmcpCapabilityCallCount,
        executionPath: "webmcp"
      }
    });

    await this.deps.traces.markTraceCompleteness(
      this.traceId!,
      status === "runner_failed" || status === "blocked" ? "partial" : "complete",
      this.caveats
    );

    return {
      runId: identity.runId,
      mode: "webmcp",
      runnerStatus: status,
      traceId: this.traceId!,
      preStateSnapshotId: this.preStateSnapshotId,
      postStateSnapshotId: this.postStateSnapshotId,
      evidenceRefs: [...this.evidenceRefs],
      caveats: [...this.caveats],
      webmcpCapabilityCallCount: this.webmcpCapabilityCallCount
    };
  }

  /**
   * Vertical-slice add-to-cart via WebMCP cart_update capability.
   */
  async runAddToCartVerticalSlice(identity: WebMcpRunnerIdentity): Promise<RunnerResult> {
    await this.prepare(identity);

    try {
      const discovery = await this.discover();
      if (discovery.status !== "available") {
        return this.complete(discovery.status === "discovery_failed" ? "runner_failed" : "blocked");
      }

      await this.capturePreState();

      const update = await this.invoke({
        category: "cart_update",
        arguments: {
          productId: "prod_demo_black_tshirt",
          variantId: "var_demo_black_medium",
          quantity: 1
        },
        label: "Invoke ucp.cart.update to add black medium T-shirt"
      });

      if (update.status === "blocked_by_safety") {
        return this.complete("safety_stopped");
      }
      if (update.status !== "succeeded") {
        return this.complete("runner_failed");
      }

      await this.invoke({
        category: "cart_read",
        arguments: {},
        label: "Invoke ucp.cart.read to observe cart"
      });

      await this.capturePostState();
      return this.complete("completed");
    } catch (error) {
      const message = error instanceof Error ? error.message : "WebMCP runner failed";
      this.caveats.push({ code: "runner_failure", message, severity: "blocking" });
      if (this.traceId && this.identity) {
        await this.deps.traces.appendEvent({
          traceId: this.traceId,
          auditId: this.identity.auditId,
          taskAttemptId: this.identity.taskAttemptId,
          runId: this.identity.runId,
          executionMode: "webmcp",
          type: "failure.detected",
          severity: "error",
          summary: message,
          error: { code: "runner_failure", message, retryable: false }
        });
        return this.complete("runner_failed");
      }
      throw error;
    } finally {
      await this.cleanup();
    }
  }

  async cleanup(): Promise<void> {
    const page = this.page;
    const context = this.context;
    const browser = this.browser;
    const fixtureServer = this.fixtureServer;

    this.page = null;
    this.context = null;
    this.browser = null;
    this.fixtureServer = null;
    this.closed = true;

    if (page) {
      try {
        await page.close();
      } catch {
        // ignore
      }
    }
    if (context) {
      try {
        await context.close();
      } catch {
        // ignore
      }
    }
    if (browser) {
      try {
        await browser.close();
      } catch {
        // ignore
      }
    }
    if (fixtureServer) {
      try {
        await fixtureServer.close();
      } catch {
        // ignore
      }
    }
  }

  private assertReady(): void {
    if (!this.page || !this.traceId || !this.identity || !this.fixtureServer || this.closed) {
      throw new Error("WebMCP runner is not prepared.");
    }
  }

  private toSnapshot(
    phase: EnvironmentStateSnapshot["phase"],
    observation: WebMcpObservation
  ): EnvironmentStateSnapshot {
    const identity = this.identity!;
    return {
      stateSnapshotId: `webmcp_${phase}_${identity.runId}`,
      auditId: identity.auditId,
      taskAttemptId: identity.taskAttemptId,
      runId: identity.runId,
      capturedAt: new Date().toISOString(),
      phase,
      targetRef: {
        targetKind: "shopify",
        displayName: "Agent QA WebMCP Fixture Store",
        storefrontUrl: this.fixtureServer?.baseUrl ?? "http://127.0.0.1/"
      },
      cartState: { items: observation.cartItems },
      certainty: "known",
      caveats: [],
      sourceLabel: identity.sourceLabel ?? "fixture"
    };
  }

  private async emitStateChecked(
    summary: string,
    stateSnapshotId: string,
    observation: WebMcpObservation
  ): Promise<void> {
    const identity = this.identity!;
    await this.deps.traces.appendEvent({
      traceId: this.traceId!,
      auditId: identity.auditId,
      taskAttemptId: identity.taskAttemptId,
      runId: identity.runId,
      executionMode: "webmcp",
      type: "state.checked",
      summary,
      evidencePayload: {
        stateSnapshotId,
        pageStatus: observation.pageStatus,
        cartItems: observation.cartItems,
        executeToolCalls: observation.stats.executeToolCalls
      }
    });
  }

  private async emitFailure(
    code: string,
    message: string,
    request: WebMcpInvokeRequest,
    capability?: NormalizedCapability
  ): Promise<void> {
    const identity = this.identity!;
    this.caveats.push({ code, message, severity: "blocking" });
    await this.deps.traces.appendEvent({
      traceId: this.traceId!,
      auditId: identity.auditId,
      taskAttemptId: identity.taskAttemptId,
      runId: identity.runId,
      executionMode: "webmcp",
      type: "failure.detected",
      severity: "error",
      summary: message,
      capabilityLabel: capability?.observedName ?? request.observedName,
      error: { code, message, retryable: false },
      evidencePayload: {
        category: request.category ?? capability?.category,
        observedName: request.observedName ?? capability?.observedName,
        executed: false
      }
    });
  }
}
