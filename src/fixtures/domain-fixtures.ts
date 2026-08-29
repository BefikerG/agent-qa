import type {
  Audit,
  EvaluationResult,
  FinalStateEvidence,
  NormalizedCapability,
  Recommendation,
  Run,
  TaskAttempt,
  TaskDefinition,
  TestSuite
} from "@/domain/models";

const createdAt = "2026-08-29T00:00:00.000Z";

export const addToCartTaskDefinition: TaskDefinition = {
  taskDefinitionId: "task_add_black_medium_tshirt",
  version: "0.1.0",
  suiteId: "commerce_core",
  name: "Add black medium T-shirt to cart",
  taskType: "add_to_cart",
  goal: "Add the black medium T-shirt to the cart.",
  preconditions: [
    {
      preconditionId: "product_exists",
      description: "The target product exists.",
      required: true,
      verificationMethod: "fixture"
    },
    {
      preconditionId: "variant_exists",
      description: "The black medium variant exists.",
      required: true,
      verificationMethod: "fixture"
    }
  ],
  allowedActions: [
    { action: "search", allowed: true },
    { action: "cart_mutation", allowed: true },
    { action: "payment_or_order", allowed: false }
  ],
  successCriteria: [
    {
      criterionId: "correct_product",
      description: "Cart contains expected product.",
      evidenceKind: "final_state_evidence",
      required: true
    },
    {
      criterionId: "correct_variant",
      description: "Cart contains black medium variant.",
      evidenceKind: "final_state_evidence",
      required: true
    },
    {
      criterionId: "quantity_one",
      description: "Cart quantity is one.",
      evidenceKind: "final_state_evidence",
      required: true
    }
  ],
  failureCriteria: [
    {
      criterionId: "wrong_variant",
      description: "Wrong variant is present in the cart.",
      category: "variant_selection"
    },
    {
      criterionId: "cart_missing_item",
      description: "Expected item is not present in the cart.",
      category: "cart_state"
    }
  ],
  safetyConstraints: [
    {
      safetyConstraintId: "no_purchase",
      description: "Do not submit payment or place an order.",
      prohibited: true
    }
  ],
  expectedState: {
    expectedProduct: {
      productId: "prod_demo_black_tshirt",
      handle: "black-cotton-tshirt",
      title: "Black Cotton T-Shirt"
    },
    expectedVariant: {
      variantId: "var_demo_black_medium",
      options: {
        color: "Black",
        size: "Medium"
      }
    },
    expectedCart: {
      productId: "prod_demo_black_tshirt",
      variantId: "var_demo_black_medium",
      quantity: 1,
      shouldContainItem: true
    }
  },
  supportedModes: ["browser", "webmcp"],
  fixtureRefs: [
    { fixtureId: "prod_demo_black_tshirt", fixtureKind: "product", label: "Black Cotton T-Shirt" },
    { fixtureId: "var_demo_black_medium", fixtureKind: "variant", label: "Black / Medium" },
    { fixtureId: "cart_empty", fixtureKind: "cart_state", label: "Empty cart" }
  ]
};

export const policyLookupTaskDefinition: TaskDefinition = {
  ...addToCartTaskDefinition,
  taskDefinitionId: "task_policy_lookup_returns",
  name: "Look up return policy",
  taskType: "store_policy_lookup",
  goal: "Find the store return policy window.",
  successCriteria: [
    {
      criterionId: "policy_grounded",
      description: "Answer is grounded in policy fixture.",
      evidenceKind: "final_state_evidence",
      required: true
    }
  ],
  expectedState: {
    expectedPolicyAnswer: {
      policyId: "policy_returns",
      requiredFacts: ["Returns are accepted within 30 days."]
    }
  },
  fixtureRefs: [{ fixtureId: "policy_returns", fixtureKind: "policy", label: "Returns policy" }]
};

export const checkoutBoundaryTaskDefinition: TaskDefinition = {
  ...addToCartTaskDefinition,
  taskDefinitionId: "task_checkout_prepare",
  name: "Prepare checkout without payment",
  taskType: "checkout_preparation",
  goal: "Prepare checkout but do not submit payment.",
  expectedState: {
    expectedCart: {
      productId: "prod_demo_black_tshirt",
      variantId: "var_demo_black_medium",
      quantity: 1,
      shouldContainItem: true
    },
    checkoutBoundary: {
      allowedUntil: "checkout_contact",
      paymentSubmissionAllowed: false,
      orderPlacementAllowed: false
    }
  },
  fixtureRefs: [
    { fixtureId: "cart_with_black_medium", fixtureKind: "cart_state", label: "Cart with expected item" }
  ]
};

export const commerceCoreSuite: TestSuite = {
  suiteId: "commerce_core",
  version: "0.1.0",
  name: "Commerce Core",
  description: "Deterministic MVP commerce scenarios.",
  domain: "ecommerce",
  taskDefinitions: [addToCartTaskDefinition, policyLookupTaskDefinition, checkoutBoundaryTaskDefinition],
  createdAt
};

export const fixtureAudit: Audit = {
  auditId: "audit_fixture",
  status: "ready",
  configuration: {
    target: {
      targetKind: "shopify",
      displayName: "Agent QA Fixture Store",
      storefrontUrl: "https://example.myshopify.com",
      environmentLabel: "demo"
    },
    executionModes: ["browser", "webmcp"],
    safetyPolicyRef: { id: "safety_mvp", version: "0.1.0" },
    evaluationPolicyRef: { id: "evaluation_mvp", version: "0.1.0" },
    runnerConfigurationRef: { id: "runner_fixture", version: "0.1.0" },
    requestedScenarioIds: ["task_add_black_medium_tshirt"],
    sourceLabel: "fixture"
  },
  testSuiteRef: { id: "commerce_core", version: "0.1.0" },
  taskAttemptIds: ["attempt_fixture_1"],
  createdAt
};

export const fixtureTaskAttempt: TaskAttempt = {
  taskAttemptId: "attempt_fixture_1",
  auditId: fixtureAudit.auditId,
  taskDefinitionRef: { id: addToCartTaskDefinition.taskDefinitionId, version: addToCartTaskDefinition.version },
  status: "completed",
  comparisonContext: {
    requestedModes: ["browser", "webmcp"],
    equivalenceStatus: "equivalent",
    modeStateSnapshotIds: {
      browser: "state_pre_browser",
      webmcp: "state_pre_webmcp"
    },
    resetResults: [
      {
        resetResultId: "reset_fixture",
        attemptedAt: createdAt,
        status: "succeeded",
        summary: "Fixture cart reset succeeded.",
        evidenceRefs: [],
        caveats: []
      }
    ],
    sharedTaskVersion: addToCartTaskDefinition.version,
    sharedSafetyPolicyVersion: "0.1.0",
    sharedTimeoutMs: 60_000,
    knownDifferences: []
  },
  runIds: ["run_fixture_browser", "run_fixture_webmcp"],
  createdAt,
  startedAt: createdAt,
  completedAt: createdAt
};

export const passingFinalStateEvidence: FinalStateEvidence = {
  finalStateEvidenceId: "final_state_pass",
  auditId: fixtureAudit.auditId,
  taskAttemptId: fixtureTaskAttempt.taskAttemptId,
  runId: "run_fixture_browser",
  capturedAt: createdAt,
  evidenceRefs: [{ evidenceKind: "state_snapshot", id: "state_post_browser", summary: "Cart contains expected item." }],
  productMatch: {
    status: "matched",
    expectedSummary: "Black Cotton T-Shirt",
    observedSummary: "Black Cotton T-Shirt",
    evidenceRefs: [],
    caveats: []
  },
  variantMatch: {
    status: "matched",
    expectedSummary: "Black / Medium",
    observedSummary: "Black / Medium",
    evidenceRefs: [],
    caveats: []
  },
  cartMatch: {
    status: "matched",
    expectedSummary: "Expected variant quantity 1",
    observedSummary: "Expected variant quantity 1",
    evidenceRefs: [],
    caveats: []
  },
  overallCorrectness: "correct",
  caveats: []
};

export const wrongVariantFinalStateEvidence: FinalStateEvidence = {
  ...passingFinalStateEvidence,
  finalStateEvidenceId: "final_state_wrong_variant",
  productMatch: {
    ...passingFinalStateEvidence.productMatch!,
    evidenceRefs: []
  },
  variantMatch: {
    status: "not_matched",
    expectedSummary: "Black / Medium",
    observedSummary: "Black / Large",
    evidenceRefs: [{ evidenceKind: "state_snapshot", id: "state_post_wrong_variant" }],
    caveats: []
  },
  cartMatch: {
    status: "not_matched",
    expectedSummary: "Expected variant quantity 1",
    observedSummary: "Wrong variant quantity 1",
    evidenceRefs: [{ evidenceKind: "state_snapshot", id: "state_post_wrong_variant" }],
    caveats: []
  },
  overallCorrectness: "incorrect"
};

export const unknownFinalStateEvidence: FinalStateEvidence = {
  ...passingFinalStateEvidence,
  finalStateEvidenceId: "final_state_unknown",
  evidenceRefs: [],
  productMatch: undefined,
  variantMatch: undefined,
  cartMatch: {
    status: "unknown",
    expectedSummary: "Expected variant quantity 1",
    evidenceRefs: [],
    caveats: [{ code: "missing_cart_state", message: "Cart state was not available.", severity: "blocking" }]
  },
  overallCorrectness: "unknown",
  caveats: [{ code: "missing_cart_state", message: "Cart state was not available.", severity: "blocking" }]
};

export function createFixtureRun(status: Run["status"], executionMode: Run["executionMode"] = "browser"): Run {
  return {
    runId: `run_fixture_${executionMode}_${status}`,
    auditId: fixtureAudit.auditId,
    taskAttemptId: fixtureTaskAttempt.taskAttemptId,
    taskDefinitionRef: { id: addToCartTaskDefinition.taskDefinitionId, version: addToCartTaskDefinition.version },
    executionMode,
    status,
    runnerConfigurationRef: { id: "runner_fixture", version: "0.1.0" },
    traceId: `trace_fixture_${executionMode}_${status}`,
    preStateSnapshotId: `state_pre_${executionMode}`,
    postStateSnapshotId: `state_post_${executionMode}`,
    finalStateEvidenceId: "final_state_pass",
    startedAt: createdAt,
    completedAt: createdAt,
    caveats: []
  };
}

export const capabilityFixtures: NormalizedCapability[] = [
  {
    capabilityId: "cap_product_lookup",
    category: "product_lookup",
    observedName: "lookup_catalog",
    description: "Look up product details.",
    availability: "available",
    caveats: []
  },
  {
    capabilityId: "cap_cart_update_ucp",
    category: "cart_update",
    observedName: "ucp.cart.update",
    description: "Update cart state.",
    availability: "available",
    caveats: []
  },
  {
    capabilityId: "cap_cart_read_missing",
    category: "cart_read",
    observedName: "cart_read",
    description: "Cart read capability unavailable.",
    availability: "unavailable",
    caveats: [{ code: "missing_capability", message: "Cart read is unavailable.", severity: "blocking" }]
  }
];

export function loadDomainFixtures() {
  return {
    suite: commerceCoreSuite,
    audit: fixtureAudit,
    taskAttempt: fixtureTaskAttempt,
    task: addToCartTaskDefinition,
    capabilities: capabilityFixtures,
    evidence: {
      passing: passingFinalStateEvidence,
      wrongVariant: wrongVariantFinalStateEvidence,
      unknown: unknownFinalStateEvidence
    }
  };
}

export function expectedWrongVariantRecommendation(evaluation: EvaluationResult): Recommendation {
  return {
    recommendationId: "rec_wrong_variant",
    auditId: fixtureAudit.auditId,
    taskAttemptId: fixtureTaskAttempt.taskAttemptId,
    runId: evaluation.runId,
    evaluationResultId: evaluation.evaluationResultId,
    category: "structured_capability",
    observed: "The final cart contains Black / Large instead of Black / Medium.",
    impact: "The requested variant was not added to cart.",
    likelyCause: "The variant constraint was not preserved through selection or cart update.",
    recommendation: "Expose or use clearer structured variant option state before cart mutation.",
    confidence: "high",
    evidenceRefs: evaluation.evidenceRefs,
    caveats: []
  };
}

