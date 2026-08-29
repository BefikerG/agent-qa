import { describe, expect, it } from "vitest";
import { OUTCOMES, RUN_STATUSES } from "@/domain/enums";
import { highestPrecedenceOutcome } from "@/evaluation/outcome";
import { addToCartTaskDefinition, loadDomainFixtures } from "@/fixtures/domain-fixtures";
import { roundTripJson, validateTaskDefinition } from "@/domain/validation";

describe("domain contracts", () => {
  it("defines outcome and run status taxonomies", () => {
    expect(OUTCOMES).toEqual([
      "passed",
      "failed",
      "blocked",
      "timed_out",
      "safety_stopped",
      "invalid_setup",
      "runner_failed"
    ]);

    expect(RUN_STATUSES).toContain("runner_failed");
    expect(RUN_STATUSES).toContain("safety_stopped");
  });

  it("keeps TaskDefinition, TaskAttempt, and Run distinct in fixtures", () => {
    const fixtures = loadDomainFixtures();
    const run = fixtures.taskAttempt.runIds[0];

    expect(fixtures.task.taskDefinitionId).toBe("task_add_black_medium_tshirt");
    expect(fixtures.taskAttempt.taskDefinitionRef.id).toBe(fixtures.task.taskDefinitionId);
    expect(run).toBe("run_fixture_browser");
  });

  it("round-trips serializable domain objects", () => {
    const serialized = roundTripJson(addToCartTaskDefinition);

    expect(serialized).toEqual(addToCartTaskDefinition);
    expect(validateTaskDefinition(serialized)).toEqual([]);
  });

  it("preserves outcome precedence", () => {
    expect(highestPrecedenceOutcome(["failed", "passed", "safety_stopped"])).toBe("safety_stopped");
    expect(highestPrecedenceOutcome(["failed", "runner_failed"])).toBe("runner_failed");
    expect(highestPrecedenceOutcome(["failed", "passed"])).toBe("passed");
  });
});

