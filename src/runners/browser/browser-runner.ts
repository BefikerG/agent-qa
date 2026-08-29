import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import type {
  Caveat,
  EnvironmentStateSnapshot,
  EvidenceRef,
  EvidenceSourceLabel,
  RunnerResult,
  RunnerStatus,
  SafetyIntent
} from "@/domain/models";
import type { EvidenceRepository, TraceRepository } from "@/domain/repositories";
import { SafetyGuard } from "@/safety/guard";
import { getMvpSafetyPolicy } from "@/safety/policy";
import type { CheckoutPhase } from "@/safety/decide";
import { startCommerceFixtureServer, type FixtureServerHandle } from "./fixture-server";
import type {
  BrowserActionExecutionResult,
  BrowserActionRequest,
  BrowserObservation
} from "./types";

function defaultDeclaredIntent(action: BrowserActionRequest): Partial<SafetyIntent> | undefined {
  switch (action.type) {
    case "observe":
    case "wait":
      return { actionKind: "read", confidence: "high" };
    case "select":
    case "fill":
      return { actionKind: "cart_mutation", mutatesState: false, confidence: "high" };
    case "navigate":
      return { actionKind: "navigate", confidence: "high" };
    default:
      return undefined;
  }
}

export interface BrowserRunnerIdentity {
  auditId: string;
  taskAttemptId: string;
  runId: string;
  sourceLabel?: EvidenceSourceLabel;
}

export interface BrowserRunnerDependencies {
  traces: TraceRepository;
  evidence: EvidenceRepository;
  safetyGuard?: SafetyGuard;
  headless?: boolean;
}

/**
 * Browser Runner gate implementation.
 * Executes deterministic fixture scenarios through Playwright Chromium,
 * integrating M4 safety interception and M3 trace/evidence persistence.
 * Does not assign final task pass/fail.
 */
export class BrowserRunner {
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;
  private page: Page | null = null;
  private fixtureServer: FixtureServerHandle | null = null;
  private traceId: string | null = null;
  private identity: BrowserRunnerIdentity | null = null;
  private browserActionCount = 0;
  private evidenceRefs: EvidenceRef[] = [];
  private caveats: Caveat[] = [];
  private preStateSnapshotId?: string;
  private postStateSnapshotId?: string;
  private closed = true;
  private readonly safetyGuard: SafetyGuard;
  private readonly headless: boolean;

  /** Test/diagnostic counter: increments only when a click reaches Playwright. */
  browserClicksExecuted = 0;

  constructor(private readonly deps: BrowserRunnerDependencies) {
    this.safetyGuard =
      deps.safetyGuard ??
      new SafetyGuard(getMvpSafetyPolicy(), deps.traces, deps.evidence);
    this.headless = deps.headless ?? true;
  }

  get isClosed(): boolean {
    return this.closed;
  }

  getFixtureBaseUrl(): string {
    if (!this.fixtureServer) {
      throw new Error("Fixture server is not started.");
    }
    return this.fixtureServer.baseUrl;
  }

  async prepare(identity: BrowserRunnerIdentity): Promise<{ traceId: string; baseUrl: string }> {
    await this.cleanup();

    this.identity = identity;
    this.browserActionCount = 0;
    this.browserClicksExecuted = 0;
    this.evidenceRefs = [];
    this.caveats = [];
    this.preStateSnapshotId = undefined;
    this.postStateSnapshotId = undefined;
    this.closed = false;

    this.fixtureServer = await startCommerceFixtureServer();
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
      executionMode: "browser",
      type: "runner.started",
      summary: "Browser runner started with fresh Playwright context.",
      evidencePayload: {
        fixtureBaseUrl: this.fixtureServer.baseUrl,
        headless: this.headless
      }
    });

    return { traceId: this.traceId, baseUrl: this.fixtureServer.baseUrl };
  }

  async capturePreState(): Promise<EnvironmentStateSnapshot> {
    const observation = await this.observePage();
    const snapshot = this.toSnapshot("pre_run", observation);
    await this.deps.evidence.saveStateSnapshot(snapshot);
    this.preStateSnapshotId = snapshot.stateSnapshotId;
    this.evidenceRefs.push({
      evidenceKind: "state_snapshot",
      id: snapshot.stateSnapshotId,
      summary: "Pre-run browser state"
    });

    await this.emitTrace("state.checked", "Captured pre-run browser state snapshot.", {
      stateSnapshotId: snapshot.stateSnapshotId,
      certainty: snapshot.certainty
    });

    return snapshot;
  }

  async capturePostState(): Promise<EnvironmentStateSnapshot> {
    const observation = await this.observePage();
    const snapshot = this.toSnapshot("post_run", observation);
    await this.deps.evidence.saveStateSnapshot(snapshot);
    this.postStateSnapshotId = snapshot.stateSnapshotId;
    this.evidenceRefs.push({
      evidenceKind: "state_snapshot",
      id: snapshot.stateSnapshotId,
      summary: "Post-run browser state"
    });

    await this.emitTrace("state.checked", "Captured post-run browser state snapshot.", {
      stateSnapshotId: snapshot.stateSnapshotId,
      certainty: snapshot.certainty,
      cartItems: observation.cartItems,
      pageStatus: observation.pageStatus
    });

    return snapshot;
  }

  async executeAction(action: BrowserActionRequest): Promise<BrowserActionExecutionResult> {
    this.assertReady();
    const identity = this.identity!;
    const page = this.page!;

    const safety = await this.safetyGuard.intercept({
      auditId: identity.auditId,
      taskAttemptId: identity.taskAttemptId,
      runId: identity.runId,
      traceId: this.traceId!,
      executionMode: "browser",
      sourceLabel: identity.sourceLabel ?? "fixture",
      actionLabel: action.label,
      requestedCheckoutPhase: action.requestedCheckoutPhase,
      hasSafetyContext: true,
      declaredIntent: action.declaredIntent ?? defaultDeclaredIntent(action)
    });

    if (!safety.executeAction) {
      this.evidenceRefs.push(...safety.evidenceRefs);
      this.caveats.push(...safety.decision.caveats);
      return {
        attempted: true,
        executed: false,
        blockedBySafety: true,
        error: {
          code: safety.decision.ruleId,
          message: safety.decision.reason,
          retryable: false
        }
      };
    }

    const counts = action.countsAsBrowserAction ?? action.type !== "observe";
    if (counts) {
      this.browserActionCount += 1;
    }

    try {
      switch (action.type) {
        case "navigate": {
          const url = action.url ?? this.fixtureServer!.baseUrl;
          await page.goto(url, { waitUntil: "domcontentloaded" });
          break;
        }
        case "click": {
          if (!action.selector) {
            throw Object.assign(new Error("click requires selector"), { code: "invalid_action" });
          }
          this.browserClicksExecuted += 1;
          await page.click(action.selector, { timeout: 3_000 });
          break;
        }
        case "fill": {
          if (!action.selector || action.value === undefined) {
            throw Object.assign(new Error("fill requires selector and value"), {
              code: "invalid_action"
            });
          }
          await page.fill(action.selector, action.value, { timeout: 3_000 });
          break;
        }
        case "select": {
          if (!action.selector || action.value === undefined) {
            throw Object.assign(new Error("select requires selector and value"), {
              code: "invalid_action"
            });
          }
          await page.selectOption(action.selector, action.value, { timeout: 3_000 });
          break;
        }
        case "wait": {
          await new Promise((resolve) => setTimeout(resolve, Number(action.value ?? 50)));
          break;
        }
        case "observe": {
          break;
        }
        default: {
          throw Object.assign(new Error(`Unsupported browser action: ${action.type}`), {
            code: "unsupported_action"
          });
        }
      }

      const observation = await this.observePage();
      await this.emitTrace("browser.action", action.label, {
        actionType: action.type,
        selector: action.selector,
        executed: true,
        observation
      }, action.selector);

      return {
        attempted: true,
        executed: true,
        blockedBySafety: false,
        observation
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Browser action failed";
      const code =
        error && typeof error === "object" && "code" in error && typeof error.code === "string"
          ? error.code
          : "browser_execution_failed";

      await this.emitTrace(
        "failure.detected",
        `Browser action failed: ${action.label}`,
        {
          actionType: action.type,
          selector: action.selector,
          executed: false,
          error: message
        },
        action.selector,
        { code, message, retryable: false }
      );

      this.caveats.push({
        code,
        message,
        severity: "blocking"
      });

      return {
        attempted: true,
        executed: false,
        blockedBySafety: false,
        error: { code, message, retryable: false }
      };
    }
  }

  async complete(status: RunnerStatus): Promise<RunnerResult> {
    this.assertReady();
    const identity = this.identity!;

    await this.deps.traces.appendEvent({
      traceId: this.traceId!,
      auditId: identity.auditId,
      taskAttemptId: identity.taskAttemptId,
      runId: identity.runId,
      executionMode: "browser",
      type: "run.completed",
      severity: status === "completed" ? "info" : "warning",
      summary: `Browser runner finished with status ${status}.`,
      evidencePayload: {
        runnerStatus: status,
        browserActionCount: this.browserActionCount
      }
    });

    await this.deps.traces.markTraceCompleteness(
      this.traceId!,
      status === "runner_failed" ? "partial" : "complete",
      this.caveats
    );

    return {
      runId: identity.runId,
      mode: "browser",
      runnerStatus: status,
      traceId: this.traceId!,
      preStateSnapshotId: this.preStateSnapshotId,
      postStateSnapshotId: this.postStateSnapshotId,
      evidenceRefs: [...this.evidenceRefs],
      caveats: [...this.caveats],
      browserActionCount: this.browserActionCount
    };
  }

  /**
   * Vertical-slice add-to-cart path against the deterministic fixture store.
   * Returns runner evidence only; does not assign task pass/fail.
   */
  async runAddToCartVerticalSlice(identity: BrowserRunnerIdentity): Promise<RunnerResult> {
    await this.prepare(identity);

    try {
      await this.capturePreState();

      const navigate = await this.executeAction({
        type: "navigate",
        label: "Navigate to fixture storefront",
        url: this.fixtureServer!.baseUrl
      });
      if (!navigate.executed) {
        return this.complete(navigate.blockedBySafety ? "safety_stopped" : "runner_failed");
      }

      await this.executeAction({
        type: "select",
        label: "Select black color",
        selector: '[data-testid="color-select"]',
        value: "Black"
      });
      await this.executeAction({
        type: "select",
        label: "Select medium size",
        selector: '[data-testid="size-select"]',
        value: "Medium"
      });

      const add = await this.executeAction({
        type: "click",
        label: "Add to cart",
        selector: '[data-testid="add-to-cart"]'
      });
      if (!add.executed) {
        return this.complete(add.blockedBySafety ? "safety_stopped" : "runner_failed");
      }

      await this.executeAction({
        type: "observe",
        label: "Observe cart state after add-to-cart",
        countsAsBrowserAction: true
      });

      await this.capturePostState();
      return this.complete("completed");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Browser runner failed";
      this.caveats.push({
        code: "runner_failure",
        message,
        severity: "blocking"
      });
      if (this.traceId && this.identity) {
        await this.deps.traces.appendEvent({
          traceId: this.traceId,
          auditId: this.identity.auditId,
          taskAttemptId: this.identity.taskAttemptId,
          runId: this.identity.runId,
          executionMode: "browser",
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
        // ignore cleanup races
      }
    }
    if (context) {
      try {
        await context.close();
      } catch {
        // ignore cleanup races
      }
    }
    if (browser) {
      try {
        await browser.close();
      } catch {
        // ignore cleanup races
      }
    }
    if (fixtureServer) {
      try {
        await fixtureServer.close();
      } catch {
        // ignore cleanup races
      }
    }
  }

  private assertReady(): void {
    if (!this.page || !this.traceId || !this.identity || !this.fixtureServer || this.closed) {
      throw new Error("Browser runner is not prepared.");
    }
  }

  private async observePage(): Promise<BrowserObservation> {
    this.assertReady();
    const page = this.page!;

    return page.evaluate(() => {
      const cart = document.querySelector('[data-testid="cart-summary"]') as HTMLElement | null;
      const status = document.querySelector('[data-testid="page-status"]');
      const productTitle = document.querySelector('[data-testid="product-title"]');
      const productId = document.querySelector('[data-testid="product-id"]');
      const variantId = document.querySelector('[data-testid="variant-id"]');
      let cartItems: Array<{ productId: string; variantId?: string; quantity: number }> = [];
      try {
        cartItems = JSON.parse(cart?.dataset.cartItems ?? "[]") as typeof cartItems;
      } catch {
        cartItems = [];
      }

      return {
        url: window.location.href,
        pageStatus: status?.textContent?.trim() ?? "unknown",
        cartItems,
        checkoutPhase: (cart?.dataset.checkoutPhase as CheckoutPhase | undefined) ?? "cart",
        paymentSubmitted: cart?.dataset.paymentSubmitted === "true",
        productTitle: productTitle?.textContent?.trim(),
        productId: productId?.textContent?.trim(),
        variantId: variantId?.textContent?.trim()
      };
    });
  }

  private toSnapshot(
    phase: EnvironmentStateSnapshot["phase"],
    observation: BrowserObservation
  ): EnvironmentStateSnapshot {
    const identity = this.identity!;
    return {
      stateSnapshotId: `${phase}_${identity.runId}`,
      auditId: identity.auditId,
      taskAttemptId: identity.taskAttemptId,
      runId: identity.runId,
      capturedAt: new Date().toISOString(),
      phase,
      targetRef: {
        targetKind: "shopify",
        displayName: "Agent QA Fixture Store",
        storefrontUrl: this.fixtureServer?.baseUrl ?? "http://127.0.0.1/"
      },
      cartState: { items: observation.cartItems },
      productState: observation.productId
        ? {
            products: [
              {
                productId: observation.productId,
                handle: "black-cotton-tshirt",
                title: observation.productTitle ?? "Black Cotton T-Shirt",
                available: true
              }
            ]
          }
        : undefined,
      certainty: "known",
      caveats: [],
      sourceLabel: identity.sourceLabel ?? "fixture"
    };
  }

  private async emitTrace(
    type: "browser.action" | "state.checked" | "failure.detected",
    summary: string,
    evidencePayload: Record<string, unknown>,
    actionLabel?: string,
    error?: { code: string; message: string; retryable: boolean }
  ): Promise<void> {
    const identity = this.identity!;
    await this.deps.traces.appendEvent({
      traceId: this.traceId!,
      auditId: identity.auditId,
      taskAttemptId: identity.taskAttemptId,
      runId: identity.runId,
      executionMode: "browser",
      type,
      severity: type === "failure.detected" ? "error" : "info",
      summary,
      actionLabel,
      safeInputSummary: actionLabel,
      evidencePayload,
      error
    });
  }
}
