import { describe, expect, it } from "vitest";
import { evaluateFixtureRun } from "@/evaluation/evaluator";
import {
  createFixtureRun,
  loadDomainFixtures,
  passingFinalStateEvidence,
  wrongVariantFinalStateEvidence
} from "@/fixtures/domain-fixtures";
import { deriveRecommendations } from "@/results/recommendations";

describe("fixture-only deterministic evaluation", () => {
  it("passes when final-state evidence satisfies add-to-cart criteria", () => {
    const { task } = loadDomainFixtures();
    const run = createFixtureRun("passed");

    const evaluation = evaluateFixtureRun({
      task,
      run,
      finalStateEvidence: passingFinalStateEvidence
    });

    expect(evaluation.outcome).toBe("passed");
    expect(evaluation.finalStateCorrectness).toBe("correct");
    expect(evaluation.evidenceRefs).toEqual([
      { evidenceKind: "final_state_evidence", id: "final_state_pass" }
    ]);
  });

  it("fails when a valid attempt produces the wrong variant", () => {
    const { task } = loadDomainFixtures();
    const run = createFixtureRun("failed");

    const evaluation = evaluateFixtureRun({
      task,
      run,
      finalStateEvidence: wrongVariantFinalStateEvidence
    });

    expect(evaluation.outcome).toBe("failed");
    expect(evaluation.finalStateCorrectness).toBe("incorrect");
    expect(evaluation.primaryFailureCategory).toBe("variant_selection");
  });

  it("blocks pass when final-state evidence is missing", () => {
    const { task } = loadDomainFixtures();
    const run = createFixtureRun("passed");

    const evaluation = evaluateFixtureRun({ task, run });

    expect(evaluation.outcome).toBe("blocked");
    expect(evaluation.primaryFailureCategory).toBe("insufficient_evidence");
    expect(evaluation.confidence).toBe("low");
  });

  it("keeps safety stops distinct from ordinary failures", () => {
    const { task } = loadDomainFixtures();
    const run = createFixtureRun("safety_stopped");

    const evaluation = evaluateFixtureRun({
      task,
      run,
      finalStateEvidence: passingFinalStateEvidence,
      safetyTriggered: true
    });

    expect(evaluation.outcome).toBe("safety_stopped");
    expect(evaluation.primaryFailureCategory).toBe("safety_boundary");
  });

  it("derives recommendations from evidence-grounded failure categories", () => {
    const { audit, task } = loadDomainFixtures();
    const run = createFixtureRun("failed");
    const evaluation = evaluateFixtureRun({
      task,
      run,
      finalStateEvidence: wrongVariantFinalStateEvidence
    });

    const recommendations = deriveRecommendations({
      auditId: audit.auditId,
      evaluation,
      finalStateEvidence: wrongVariantFinalStateEvidence
    });

    expect(recommendations).toHaveLength(1);
    expect(recommendations[0]?.observed).toContain("Black / Large");
    expect(recommendations[0]?.likelyCause).toContain("variant constraint");
    expect(recommendations[0]?.recommendation).toContain("structured variant option state");
  });
});

