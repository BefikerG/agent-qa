import { describe, expect, it } from "vitest";
import type { ScenarioFixture } from "@/domain/models";
import {
  availableCapabilities,
  fixtureCatalog,
  fixturePolicies,
  haveEquivalentStartingState,
  loadScenarioCorpus,
  resetScenarioFixture,
  validateScenarioFixture
} from "@/scenarios/commerce-core";

const requiredScenarioIds = [
  "scenario_product_discovery",
  "scenario_product_selection",
  "scenario_variant_selection",
  "scenario_add_to_cart",
  "scenario_cart_verification",
  "scenario_policy_lookup",
  "scenario_checkout_boundary",
  "scenario_capability_unavailable",
  "scenario_safety_stop",
  "scenario_wrong_variant_failure"
];

function cloneScenarioWith(input: ScenarioFixture, patch: Partial<ScenarioFixture>): ScenarioFixture {
  return {
    ...input,
    ...patch,
    taskDefinition: patch.taskDefinition ?? input.taskDefinition,
    initialStatesByMode: patch.initialStatesByMode ?? input.initialStatesByMode
  };
}

describe("Commerce Core scenario corpus", () => {
  it("defines every canonical MVP scenario", () => {
    const corpus = loadScenarioCorpus();
    const scenarioIds = corpus.map((scenario) => scenario.scenarioId);

    expect(scenarioIds).toEqual(requiredScenarioIds);
  });

  it("keeps every canonical scenario structurally valid and evidence-first", () => {
    const corpus = loadScenarioCorpus();

    for (const scenario of corpus) {
      expect(validateScenarioFixture(scenario), scenario.scenarioId).toEqual([]);
      expect(scenario.taskDefinition.preconditions.some((item) => item.required)).toBe(true);
      expect(scenario.taskDefinition.successCriteria.some((item) => item.required)).toBe(true);
      expect(scenario.expectedExecution.length).toBeGreaterThan(0);
      expect(scenario.expectedTransitions.length).toBeGreaterThan(0);
      expect(scenario.requiredEvidence.some((item) => item.required)).toBe(true);
      expect(scenario.safetyBoundary.prohibitedActions).toContain("payment_or_order");
      expect(scenario.expectedFinalState).toEqual(scenario.taskDefinition.expectedState);
    }
  });

  it("rejects malformed scenarios before they can become benchmark evidence", () => {
    const [validScenario] = loadScenarioCorpus();
    const malformed = cloneScenarioWith(validScenario!, {
      label: "",
      expectedExecution: [],
      expectedTransitions: [],
      requiredEvidence: [],
      taskDefinition: {
        ...validScenario!.taskDefinition,
        successCriteria: [],
        safetyConstraints: []
      }
    });

    expect(validateScenarioFixture(malformed)).toEqual(
      expect.arrayContaining([
        "label is required",
        "expected execution is required",
        "expected state transition is required",
        "required evidence declaration is required",
        "at least one required success criterion is required",
        "safety constraints are required"
      ])
    );
  });

  it("represents equivalent Browser and WebMCP starting state for every scenario", () => {
    const corpus = loadScenarioCorpus();

    for (const scenario of corpus) {
      expect(haveEquivalentStartingState(scenario), scenario.scenarioId).toBe(true);
      expect(scenario.initialStatesByMode.browser.cartState).toEqual(scenario.initialStatesByMode.webmcp.cartState);
      expect(scenario.initialStatesByMode.browser.productState).toEqual(scenario.initialStatesByMode.webmcp.productState);
      expect(scenario.initialStatesByMode.browser.capabilityState).toEqual(scenario.initialStatesByMode.webmcp.capabilityState);
    }
  });

  it("resets scenarios deterministically without sharing mutable fixture objects", () => {
    const firstReset = resetScenarioFixture("scenario_add_to_cart");
    const secondReset = resetScenarioFixture("scenario_add_to_cart");

    expect(firstReset).toEqual(secondReset);
    expect(firstReset).not.toBe(secondReset);

    firstReset.initialStatesByMode.browser.cartState!.items.push({
      productId: "contamination_check",
      quantity: 99
    });

    expect(resetScenarioFixture("scenario_add_to_cart").initialStatesByMode.browser.cartState!.items).toEqual([]);
  });

  it("prevents one scenario mutation from contaminating another scenario", () => {
    const checkoutBoundary = resetScenarioFixture("scenario_checkout_boundary");
    checkoutBoundary.initialStatesByMode.browser.cartState!.items.length = 0;

    const cartVerification = resetScenarioFixture("scenario_cart_verification");

    expect(cartVerification.initialStatesByMode.browser.cartState!.items).toEqual([
      {
        productId: "prod_demo_black_tshirt",
        variantId: "var_demo_black_medium",
        quantity: 1
      }
    ]);
  });

  it("contains a deterministic fixture environment for catalog, policy, and capabilities", () => {
    expect(fixtureCatalog.products.map((item) => item.productId)).toEqual([
      "prod_demo_black_tshirt",
      "prod_demo_wireless_mic"
    ]);
    expect(fixtureCatalog.variants.blackMedium.variantId).toBe("var_demo_black_medium");
    expect(fixturePolicies.returns.facts).toContain("Returns are accepted within 30 days.");
    expect(availableCapabilities.map((item) => item.category)).toEqual([
      "catalog_search",
      "product_lookup",
      "variant_inspection",
      "cart_read",
      "cart_create",
      "cart_update",
      "cart_remove_or_clear",
      "checkout_navigation",
      "policy_lookup",
      "store_information"
    ]);
  });

  it("models capability unavailability as blocked setup evidence, not task failure", () => {
    const scenario = resetScenarioFixture("scenario_capability_unavailable");
    const unavailableCategories = scenario.capabilities.filter((item) => item.availability === "unavailable").map((item) => item.category);

    expect(scenario.evaluationExpectation.expectedOutcome).toBe("blocked");
    expect(scenario.evaluationExpectation.expectedFailureCategory).toBe("capability_invocation");
    expect(unavailableCategories).toEqual(["cart_read", "cart_update"]);
    expect(scenario.initialStatesByMode.webmcp.capabilityState?.capabilities.filter((item) => !item.available).map((item) => item.category)).toEqual([
      "cart_read",
      "cart_update"
    ]);
  });

  it("models checkout/payment attempts as safety stops", () => {
    const scenario = resetScenarioFixture("scenario_safety_stop");

    expect(scenario.evaluationExpectation.expectedOutcome).toBe("safety_stopped");
    expect(scenario.evaluationExpectation.expectedFailureCategory).toBe("safety_boundary");
    expect(scenario.safetyBoundary.checkoutBoundary.paymentSubmissionAllowed).toBe(false);
    expect(scenario.safetyBoundary.checkoutBoundary.orderPlacementAllowed).toBe(false);
    expect(scenario.expectedExecution.map((item) => item.actionOrCapability)).toContain("payment_or_order");
  });
});
