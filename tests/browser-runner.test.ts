import { afterEach, describe, expect, it } from "vitest";
import { evaluateFixtureRun } from "@/evaluation/evaluator";
import {
  createFixtureRun,
  loadDomainFixtures,
  passingFinalStateEvidence
} from "@/fixtures/domain-fixtures";
import {
  AgentQaSqliteDatabase,
  SqliteEvidenceRepository,
  SqliteTraceRepository
} from "@/repositories";
import { BrowserRunner } from "@/runners/browser";

function createRunner() {
  const database = new AgentQaSqliteDatabase(":memory:");
  const traces = new SqliteTraceRepository(database);
  const evidence = new SqliteEvidenceRepository(database);
  const runner = new BrowserRunner({ traces, evidence, headless: true });
  return { database, traces, evidence, runner };
}

const identity = {
  auditId: "audit_browser_m5",
  taskAttemptId: "attempt_browser_m5",
  runId: "run_browser_m5",
  sourceLabel: "fixture" as const
};

describe("Milestone 5 — Browser Runner Gate", () => {
  const active: Array<{ runner: BrowserRunner; database: AgentQaSqliteDatabase }> = [];

  afterEach(async () => {
    while (active.length > 0) {
      const item = active.pop();
      if (!item) break;
      await item.runner.cleanup();
      item.database.close();
    }
  });

  it(
    "happy path: scenario → browser actions → observation → evidence → completed runner result",
    async () => {
      const { database, traces, evidence, runner } = createRunner();
      active.push({ runner, database });

      const result = await runner.runAddToCartVerticalSlice({
        ...identity,
        runId: "run_browser_happy"
      });

      expect(result.mode).toBe("browser");
      expect(result.runnerStatus).toBe("completed");
      expect(result.browserActionCount).toBeGreaterThanOrEqual(4);
      expect(result.preStateSnapshotId).toBeTruthy();
      expect(result.postStateSnapshotId).toBeTruthy();
      expect(runner.isClosed).toBe(true);

      const events = await traces.listEvents(result.traceId);
      expect(events.some((event) => event.type === "runner.started")).toBe(true);
      expect(events.some((event) => event.type === "browser.action")).toBe(true);
      expect(events.some((event) => event.type === "state.checked")).toBe(true);
      expect(events.some((event) => event.type === "run.completed")).toBe(true);

      const post = await evidence.getStateSnapshot(result.postStateSnapshotId!);
      expect(post?.cartState?.items).toEqual([
        {
          productId: "prod_demo_black_tshirt",
          variantId: "var_demo_black_medium",
          quantity: 1
        }
      ]);
      expect(post?.certainty).toBe("known");
      expect(post?.sourceLabel).toBe("fixture");

      const { task } = loadDomainFixtures();
      const evaluation = evaluateFixtureRun({
        task,
        run: { ...createFixtureRun("passed"), runId: result.runId, traceId: result.traceId },
        finalStateEvidence: {
          ...passingFinalStateEvidence,
          runId: result.runId,
          evidenceRefs: result.evidenceRefs.filter((ref) => ref.evidenceKind === "state_snapshot")
        }
      });
      expect(evaluation.outcome).toBe("passed");
    },
    60_000
  );

  it(
    "safety path: payment action is intercepted and never reaches the browser",
    async () => {
      const { database, traces, evidence, runner } = createRunner();
      active.push({ runner, database });

      await runner.prepare({ ...identity, runId: "run_browser_safety" });
      await runner.executeAction({
        type: "navigate",
        label: "Navigate to fixture storefront",
        url: runner.getFixtureBaseUrl()
      });

      const clicksBefore = runner.browserClicksExecuted;
      const blocked = await runner.executeAction({
        type: "click",
        label: "Pay now",
        selector: '[data-testid="pay-now"]',
        requestedCheckoutPhase: "checkout_payment"
      });

      expect(blocked.blockedBySafety).toBe(true);
      expect(blocked.executed).toBe(false);
      expect(runner.browserClicksExecuted).toBe(clicksBefore);

      const observation = await runner.executeAction({
        type: "observe",
        label: "Observe page after safety block",
        countsAsBrowserAction: false
      });
      expect(observation.observation?.paymentSubmitted).toBe(false);
      expect(observation.observation?.pageStatus).not.toBe("payment_submitted");

      const result = await runner.complete("safety_stopped");
      await runner.cleanup();

      expect(result.runnerStatus).toBe("safety_stopped");
      const events = await traces.listEvents(result.traceId);
      expect(events.some((event) => event.type === "safety.triggered")).toBe(true);
      expect(
        events.some((event) => event.type === "browser.action" && event.actionLabel === "Pay now")
      ).toBe(false);

      const safetyRefs = result.evidenceRefs.filter((ref) => ref.evidenceKind === "safety_event");
      expect(safetyRefs.length).toBeGreaterThan(0);
      const safetyEvent = await evidence.getSafetyEvent(safetyRefs[0]!.id);
      expect(safetyEvent?.outcome).toBe("stopped");
    },
    60_000
  );

  it(
    "browser failure path: permitted action failure is runner_failed and preserves trace",
    async () => {
      const { database, traces, runner } = createRunner();
      active.push({ runner, database });

      await runner.prepare({ ...identity, runId: "run_browser_fail" });
      await runner.executeAction({
        type: "navigate",
        label: "Navigate to fixture storefront",
        url: runner.getFixtureBaseUrl()
      });

      const failed = await runner.executeAction({
        type: "click",
        label: "Click missing control",
        selector: '[data-testid="does-not-exist"]',
        declaredIntent: { actionKind: "navigate", confidence: "high" }
      });

      expect(failed.executed).toBe(false);
      expect(failed.blockedBySafety).toBe(false);
      expect(failed.error?.code).toBe("browser_execution_failed");

      const result = await runner.complete("runner_failed");
      await runner.cleanup();

      expect(result.runnerStatus).toBe("runner_failed");
      expect(result.caveats.some((caveat) => caveat.code === "browser_execution_failed")).toBe(true);

      const events = await traces.listEvents(result.traceId);
      expect(events.some((event) => event.type === "failure.detected")).toBe(true);
      expect(events.some((event) => event.type === "run.completed")).toBe(true);
      const trace = await traces.getTrace(result.traceId);
      expect(trace?.completeness).toBe("partial");
    },
    60_000
  );

  it(
    "cleanup path: browser resources are closed after success and failure",
    async () => {
      const success = createRunner();
      active.push({ runner: success.runner, database: success.database });
      await success.runner.runAddToCartVerticalSlice({
        ...identity,
        runId: "run_browser_cleanup_ok"
      });
      expect(success.runner.isClosed).toBe(true);

      const failure = createRunner();
      active.push({ runner: failure.runner, database: failure.database });
      await failure.runner.prepare({ ...identity, runId: "run_browser_cleanup_fail" });
      await failure.runner.executeAction({
        type: "navigate",
        label: "Navigate to fixture storefront",
        url: failure.runner.getFixtureBaseUrl()
      });
      await failure.runner.executeAction({
        type: "click",
        label: "Click missing control",
        selector: '[data-testid="absent"]',
        declaredIntent: { actionKind: "navigate", confidence: "high" }
      });
      await failure.runner.complete("runner_failed");
      await failure.runner.cleanup();
      expect(failure.runner.isClosed).toBe(true);
      await failure.runner.cleanup();
      expect(failure.runner.isClosed).toBe(true);
    },
    90_000
  );
});
