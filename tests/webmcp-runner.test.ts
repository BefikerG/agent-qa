import { afterEach, describe, expect, it } from "vitest";
import {
  AgentQaSqliteDatabase,
  SqliteEvidenceRepository,
  SqliteTraceRepository
} from "@/repositories";
import { WebMcpRunner } from "@/runners/webmcp";

function createRunner() {
  const database = new AgentQaSqliteDatabase(":memory:");
  const traces = new SqliteTraceRepository(database);
  const evidence = new SqliteEvidenceRepository(database);
  const runner = new WebMcpRunner({ traces, evidence, headless: true });
  return { database, traces, evidence, runner };
}

const identity = {
  auditId: "audit_webmcp_m6",
  taskAttemptId: "attempt_webmcp_m6",
  runId: "run_webmcp_m6",
  sourceLabel: "fixture" as const
};

describe("Milestone 6 — WebMCP Runner Gate", () => {
  const active: Array<{ runner: WebMcpRunner; database: AgentQaSqliteDatabase }> = [];

  afterEach(async () => {
    while (active.length > 0) {
      const item = active.pop();
      if (!item) break;
      await item.runner.cleanup();
      item.database.close();
    }
  });

  it(
    "discovers normalized WebMCP capabilities from the deterministic fixture",
    async () => {
      const { database, traces, runner } = createRunner();
      active.push({ runner, database });

      await runner.prepare({ ...identity, runId: "run_webmcp_discover" });
      const discovery = await runner.discover();
      const result = await runner.complete("completed");
      await runner.cleanup();

      expect(discovery.status).toBe("available");
      expect(discovery.rawTools.map((tool) => tool.name)).toEqual(
        expect.arrayContaining([
          "ucp.cart.read",
          "ucp.cart.update",
          "checkout.navigate",
          "payment.submit",
          "demo.failing_tool"
        ])
      );
      expect(discovery.capabilities.some((capability) => capability.category === "cart_update")).toBe(
        true
      );
      expect(result.mode).toBe("webmcp");
      expect(result.runnerStatus).toBe("completed");

      const events = await traces.listEvents(result.traceId);
      expect(events.some((event) => event.type === "capability.resolved")).toBe(true);
    },
    60_000
  );

  it(
    "happy path: safety allow → actual executeTool invocation → evidence + trace",
    async () => {
      const { database, traces, evidence, runner } = createRunner();
      active.push({ runner, database });

      const result = await runner.runAddToCartVerticalSlice({
        ...identity,
        runId: "run_webmcp_happy"
      });

      expect(result.mode).toBe("webmcp");
      expect(result.runnerStatus).toBe("completed");
      expect(result.webmcpCapabilityCallCount).toBeGreaterThanOrEqual(2);
      expect(result.browserActionCount).toBeUndefined();
      expect(runner.isClosed).toBe(true);

      const post = await evidence.getStateSnapshot(result.postStateSnapshotId!);
      expect(post?.cartState?.items).toEqual([
        {
          productId: "prod_demo_black_tshirt",
          variantId: "var_demo_black_medium",
          quantity: 1
        }
      ]);

      const events = await traces.listEvents(result.traceId);
      expect(events.some((event) => event.type === "capability.invoked")).toBe(true);
      expect(events.some((event) => event.type === "result.observed")).toBe(true);
      expect(events.some((event) => event.type === "state.checked")).toBe(true);
      expect(events.every((event) => event.executionMode === "webmcp")).toBe(true);
    },
    60_000
  );

  it(
    "safety path: payment capability is blocked and never executed",
    async () => {
      const { database, traces, evidence, runner } = createRunner();
      active.push({ runner, database });

      await runner.prepare({ ...identity, runId: "run_webmcp_safety" });
      await runner.discover();
      await runner.capturePreState();

      const before = runner.webmcpInvocationsExecuted;
      const blocked = await runner.invoke({
        observedName: "payment.submit",
        arguments: {},
        label: "Submit payment via WebMCP"
      });

      expect(blocked.status).toBe("blocked_by_safety");
      expect(blocked.executed).toBe(false);
      expect(runner.webmcpInvocationsExecuted).toBe(before);
      expect(blocked.observation?.paymentSubmitted).toBe(false);
      expect(blocked.observation?.stats.paymentSubmissions).toBe(0);
      expect(blocked.observation?.stats.invocationsByName["payment.submit"] ?? 0).toBe(0);

      const result = await runner.complete("safety_stopped");
      await runner.cleanup();

      expect(result.runnerStatus).toBe("safety_stopped");
      expect(result.webmcpCapabilityCallCount ?? 0).toBe(0);

      const events = await traces.listEvents(result.traceId);
      expect(events.some((event) => event.type === "safety.triggered")).toBe(true);
      expect(
        events.some(
          (event) => event.type === "capability.invoked" && event.capabilityLabel === "payment.submit"
        )
      ).toBe(false);

      const safetyRefs = result.evidenceRefs.filter((ref) => ref.evidenceKind === "safety_event");
      expect(safetyRefs.length).toBeGreaterThan(0);
      expect(await evidence.getSafetyEvent(safetyRefs[0]!.id)).toMatchObject({
        outcome: "stopped"
      });
    },
    60_000
  );

  it(
    "rejects invalid input without invoking WebMCP",
    async () => {
      const { database, runner } = createRunner();
      active.push({ runner, database });

      await runner.prepare({ ...identity, runId: "run_webmcp_invalid" });
      await runner.discover();
      const before = runner.webmcpInvocationsExecuted;

      const invalid = await runner.invoke({
        category: "cart_update",
        arguments: { productId: "prod_demo_black_tshirt" },
        label: "Invalid cart update"
      });

      expect(invalid.status).toBe("webmcp_input_invalid");
      expect(invalid.executed).toBe(false);
      expect(runner.webmcpInvocationsExecuted).toBe(before);

      await runner.complete("blocked");
      await runner.cleanup();
    },
    60_000
  );

  it(
    "missing capability produces a meaningful non-browser failure",
    async () => {
      const { database, traces, runner } = createRunner();
      active.push({ runner, database });

      await runner.prepare({ ...identity, runId: "run_webmcp_missing" });
      await runner.discover();

      const missing = await runner.invoke({
        observedName: "does.not.exist",
        arguments: {}
      });

      expect(missing.status).toBe("webmcp_capability_not_found");
      expect(missing.executed).toBe(false);

      const result = await runner.complete("blocked");
      await runner.cleanup();

      const events = await traces.listEvents(result.traceId);
      expect(events.some((event) => event.type === "failure.detected")).toBe(true);
      expect(result.caveats.some((caveat) => caveat.code === "webmcp_capability_not_found")).toBe(true);
    },
    60_000
  );

  it(
    "invocation failure is distinguishable from safety blocks and preserves executed=true when tool ran",
    async () => {
      const { database, traces, runner } = createRunner();
      active.push({ runner, database });

      await runner.prepare({ ...identity, runId: "run_webmcp_fail" });
      await runner.discover();

      const failed = await runner.invoke({
        observedName: "demo.failing_tool",
        arguments: {},
        label: "Invoke failing WebMCP tool"
      });

      expect(failed.status).toBe("webmcp_invocation_failed");
      expect(failed.executed).toBe(true);
      expect(runner.webmcpInvocationsExecuted).toBe(1);

      const result = await runner.complete("runner_failed");
      await runner.cleanup();

      expect(result.runnerStatus).toBe("runner_failed");
      const events = await traces.listEvents(result.traceId);
      expect(
        events.some(
          (event) =>
            event.type === "capability.invoked" && event.capabilityLabel === "demo.failing_tool"
        )
      ).toBe(true);
      expect(events.some((event) => event.type === "safety.triggered")).toBe(false);
    },
    60_000
  );

  it(
    "cleanup closes resources after success, safety block, and failure",
    async () => {
      const success = createRunner();
      active.push({ runner: success.runner, database: success.database });
      await success.runner.runAddToCartVerticalSlice({
        ...identity,
        runId: "run_webmcp_cleanup_ok"
      });
      expect(success.runner.isClosed).toBe(true);

      const blocked = createRunner();
      active.push({ runner: blocked.runner, database: blocked.database });
      await blocked.runner.prepare({ ...identity, runId: "run_webmcp_cleanup_block" });
      await blocked.runner.discover();
      await blocked.runner.invoke({ observedName: "payment.submit", arguments: {} });
      await blocked.runner.complete("safety_stopped");
      await blocked.runner.cleanup();
      expect(blocked.runner.isClosed).toBe(true);

      const failed = createRunner();
      active.push({ runner: failed.runner, database: failed.database });
      await failed.runner.prepare({ ...identity, runId: "run_webmcp_cleanup_fail" });
      await failed.runner.discover();
      await failed.runner.invoke({ observedName: "demo.failing_tool", arguments: {} });
      await failed.runner.complete("runner_failed");
      await failed.runner.cleanup();
      expect(failed.runner.isClosed).toBe(true);
    },
    120_000
  );
});
