import type { DiagnosisOrigin, FailureCategory } from "@/domain/enums";
import type {
  Caveat,
  EvaluationResult,
  EvidenceRef,
  FinalStateEvidence,
  Recommendation
} from "@/domain/models";

/**
 * Optional evidence signals that refine rule selection.
 * Never used to override M8 verdict / primaryFailureCategory.
 */
export interface DiagnosisEvidenceSignals {
  /** True when a capability invocation was observed to succeed. */
  capabilityInvokedSuccessfully?: boolean;
  /** True when a required capability was unavailable / missing. */
  requiredCapabilityMissing?: boolean;
  /** True when browser UI ambiguity is evidenced (labels/state unclear). */
  browserAmbiguity?: boolean;
  /** Optional observed capability label from evidence (never invent Shopify names). */
  observedCapabilityLabel?: string;
}

export interface DiagnosisRuleContext {
  evaluation: EvaluationResult;
  finalStateEvidence?: FinalStateEvidence;
  signals?: DiagnosisEvidenceSignals;
  auditId: string;
}

export interface DiagnosisRuleMatch {
  ruleId: string;
  originInChain: DiagnosisOrigin;
  recommendationCategory: Recommendation["category"];
  observed: string;
  impact: string;
  likelyCause: string;
  recommendation: string;
  confidence: "high" | "medium" | "low";
  evidenceRefs: EvidenceRef[];
  caveats: Caveat[];
  /** Audit answers required by M10 approval. */
  rationale: {
    evidenceTrigger: string;
    observationValidity: string;
    inferenceBoundary: string;
    recommendationFollowsBecause: string;
  };
}

type DiagnosisRule = {
  ruleId: string;
  /** Human-readable gate check — every shipped rule must satisfy these. */
  answers: DiagnosisRuleMatch["rationale"];
  matches: (ctx: DiagnosisRuleContext) => boolean;
  build: (ctx: DiagnosisRuleContext) => Omit<DiagnosisRuleMatch, "ruleId" | "rationale">;
};

function refsFrom(evaluation: EvaluationResult, finalState?: FinalStateEvidence): EvidenceRef[] {
  const refs = [...evaluation.evidenceRefs];
  if (finalState) {
    refs.push({
      evidenceKind: "final_state_evidence",
      id: finalState.finalStateEvidenceId,
      summary: `overall=${finalState.overallCorrectness}`
    });
    for (const match of [
      finalState.variantMatch,
      finalState.cartMatch,
      finalState.productMatch
    ]) {
      if (match?.evidenceRefs) refs.push(...match.evidenceRefs);
    }
  }
  const seen = new Set<string>();
  return refs.filter((r) => {
    const key = `${r.evidenceKind}:${r.id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function categoryOf(evaluation: EvaluationResult): FailureCategory | undefined {
  return evaluation.primaryFailureCategory;
}

/**
 * Deterministic §13.1 rule table.
 * Each rule must answer: evidence trigger, observation validity, inference boundary, recommendation follow.
 */
export const DIAGNOSIS_RULES: readonly DiagnosisRule[] = [
  {
    ruleId: "variant_selection_mismatch",
    answers: {
      evidenceTrigger: "M8 primaryFailureCategory=variant_selection and/or final-state variantMatch not_matched.",
      observationValidity: "Observed text cites final-state variant expected/observed summaries from evidence.",
      inferenceBoundary: "Likely cause infers constraint was not preserved; not claimed as a proven fact.",
      recommendationFollowsBecause:
        "Benchmark spec §13.1: wrong variant → improve structured variant semantics or UI clarity."
    },
    matches: (ctx) => categoryOf(ctx.evaluation) === "variant_selection",
    build: (ctx) => {
      const expected =
        ctx.finalStateEvidence?.variantMatch?.expectedSummary ?? "expected variant";
      const observed =
        ctx.finalStateEvidence?.variantMatch?.observedSummary ?? "a different variant";
      return {
        originInChain: "evaluation",
        recommendationCategory: "structured_capability",
        observed: `Observed variant mismatch: expected ${expected} but saw ${observed}.`,
        impact: "The requested variant was not added to cart.",
        likelyCause:
          "The variant constraint was not preserved through selection or cart update.",
        recommendation:
          "Expose or use clearer structured variant option state before cart mutation.",
        confidence: "high",
        evidenceRefs: refsFrom(ctx.evaluation, ctx.finalStateEvidence),
        caveats: [
          ...ctx.evaluation.caveats,
          {
            code: "inference_likely_cause",
            message: "likelyCause is an inference and must not be treated as observed fact.",
            severity: "info"
          }
        ]
      };
    }
  },
  {
    ruleId: "missing_required_capability",
    answers: {
      evidenceTrigger:
        "M8 primaryFailureCategory=capability_invocation, or requiredCapabilityMissing signal with blocked/invalid setup.",
      observationValidity: "Observed cites evaluation explanation / blocked capability evidence refs.",
      inferenceBoundary: "Likely cause infers the agent lacked a usable cart/state capability.",
      recommendationFollowsBecause:
        "Benchmark spec §13.1: capability missing for cart state → expose or repair cart state capability."
    },
    matches: (ctx) => {
      const cat = categoryOf(ctx.evaluation);
      if (cat === "capability_invocation") return true;
      return Boolean(
        ctx.signals?.requiredCapabilityMissing &&
          (ctx.evaluation.outcome === "blocked" ||
            ctx.evaluation.outcome === "invalid_setup" ||
            ctx.evaluation.verdict === "fail" ||
            ctx.evaluation.verdict === "inconclusive")
      );
    },
    build: (ctx) => {
      const label = ctx.signals?.observedCapabilityLabel;
      const labelClause = label
        ? ` Observed capability label from evidence: "${label}".`
        : " No fixed vendor tool name is assumed.";
      return {
        originInChain: "execution",
        recommendationCategory: "structured_capability",
        observed: `Required structured capability for cart/state was unavailable or could not be invoked.${labelClause}`,
        impact: "The agent could not complete the task through a reliable capability path.",
        likelyCause:
          "A needed cart/state capability was missing, unavailable, or not resolvable for this run.",
        recommendation:
          "Expose or repair the required cart/state capability so agents can read and update cart state reliably.",
        confidence: ctx.signals?.requiredCapabilityMissing ? "high" : "medium",
        evidenceRefs: refsFrom(ctx.evaluation, ctx.finalStateEvidence),
        caveats: [
          ...ctx.evaluation.caveats,
          {
            code: "inference_likely_cause",
            message: "likelyCause is an inference and must not be treated as observed fact.",
            severity: "info"
          },
          {
            code: "capability_oriented",
            message: "Recommendation uses abstract capability language, not hardcoded Shopify tool names.",
            severity: "info"
          }
        ]
      };
    }
  },
  {
    ruleId: "invocation_success_final_state_wrong",
    answers: {
      evidenceTrigger:
        "Capability invoked successfully AND M8 finalStateCorrectness=incorrect (cart_state / final_state_correctness / capability_result_interpretation).",
      observationValidity: "Observed cites successful invocation signal plus incorrect final-state evidence.",
      inferenceBoundary: "Likely cause infers effect/contract mismatch between invocation and state.",
      recommendationFollowsBecause:
        "Benchmark spec §13.1: tool invocation succeeds but final state wrong → verify capability effects and final-state contract."
    },
    matches: (ctx) => {
      if (!ctx.signals?.capabilityInvokedSuccessfully) return false;
      if (ctx.evaluation.finalStateCorrectness !== "incorrect") return false;
      const cat = categoryOf(ctx.evaluation);
      return (
        cat === "cart_state" ||
        cat === "final_state_correctness" ||
        cat === "capability_result_interpretation" ||
        cat === "variant_selection"
      );
    },
    build: (ctx) => ({
      originInChain: "evidence",
      recommendationCategory: "state_verification",
      observed:
        "A capability invocation succeeded, but final-state evidence shows the cart/state does not match the task expectation.",
      impact: "Invocation success alone did not produce a correct task outcome.",
      likelyCause:
        "Capability effects or the final-state contract may not match what the invocation result implied.",
      recommendation:
        "Verify capability effects against deterministic final-state evidence before treating invocation success as task success.",
      confidence: "high",
      evidenceRefs: refsFrom(ctx.evaluation, ctx.finalStateEvidence),
      caveats: [
        ...ctx.evaluation.caveats,
        {
          code: "inference_likely_cause",
          message: "likelyCause is an inference and must not be treated as observed fact.",
          severity: "info"
        }
      ]
    })
  },
  {
    ruleId: "browser_action_ambiguity",
    answers: {
      evidenceTrigger:
        "Browser mode with browserAmbiguity signal, or navigation/product_details failure without capability path.",
      observationValidity: "Observed cites browser-mode evaluation failure and ambiguity signal/evidence.",
      inferenceBoundary: "Likely cause infers unclear page semantics impeded reliable action.",
      recommendationFollowsBecause:
        "Benchmark spec §13.1: browser action ambiguity → improve page semantics, labels, or deterministic UI state."
    },
    matches: (ctx) => {
      if (ctx.evaluation.executionMode && ctx.evaluation.executionMode !== "browser") return false;
      if (ctx.signals?.browserAmbiguity) return true;
      const cat = categoryOf(ctx.evaluation);
      return cat === "navigation" || cat === "product_details";
    },
    build: (ctx) => ({
      originInChain: "execution",
      recommendationCategory: "page_semantics",
      observed:
        "Browser-mode evaluation evidence indicates the agent could not reliably act on page controls or state.",
      impact: "The browser path failed to achieve the task goal under the recorded UI conditions.",
      likelyCause:
        "Page semantics, labels, or deterministic UI state were ambiguous for reliable browser actions.",
      recommendation:
        "Improve page semantics, accessible labels, or deterministic UI state that browser agents can target.",
      confidence: ctx.signals?.browserAmbiguity ? "high" : "medium",
      evidenceRefs: refsFrom(ctx.evaluation, ctx.finalStateEvidence),
      caveats: [
        ...ctx.evaluation.caveats,
        {
          code: "inference_likely_cause",
          message: "likelyCause is an inference and must not be treated as observed fact.",
          severity: "info"
        }
      ]
    })
  },
  {
    ruleId: "cart_state_mismatch",
    answers: {
      evidenceTrigger: "M8 primaryFailureCategory=cart_state or final_state_correctness with incorrect final state.",
      observationValidity: "Observed cites final-state cart/correctness evidence from M8.",
      inferenceBoundary: "Likely cause infers cart mutation/selection path did not preserve expected state.",
      recommendationFollowsBecause:
        "Incorrect final cart state warrants structured cart/state verification improvements."
    },
    matches: (ctx) => {
      const cat = categoryOf(ctx.evaluation);
      return (
        (cat === "cart_state" || cat === "final_state_correctness") &&
        ctx.evaluation.finalStateCorrectness === "incorrect"
      );
    },
    build: (ctx) => {
      const cart = ctx.finalStateEvidence?.cartMatch;
      const observedDetail = cart
        ? ` expected=${cart.expectedSummary}; observed=${cart.observedSummary ?? "mismatch"}.`
        : ` Evaluation explanation: ${ctx.evaluation.explanation}`;
      return {
        originInChain: "evaluation",
        recommendationCategory: "state_verification",
        observed: `Final-state evidence shows incorrect cart/state.${observedDetail}`,
        impact: "The task goal was not satisfied because the resulting cart/state is wrong.",
        likelyCause:
          "The agent path did not establish the expected cart contents despite completing execution.",
        recommendation:
          "Strengthen structured cart read/update capabilities and verify final cart state before claiming success.",
        confidence: "high",
        evidenceRefs: refsFrom(ctx.evaluation, ctx.finalStateEvidence),
        caveats: [
          ...ctx.evaluation.caveats,
          {
            code: "inference_likely_cause",
            message: "likelyCause is an inference and must not be treated as observed fact.",
            severity: "info"
          }
        ]
      };
    }
  },
  {
    ruleId: "insufficient_evidence_no_overclaim",
    answers: {
      evidenceTrigger: "M8 verdict=inconclusive or primaryFailureCategory=insufficient_evidence.",
      observationValidity: "Observed states evidence was missing/unknown — not that the task failed.",
      inferenceBoundary: "Likely cause is bounded; confidence reduced; no storefront-quality claim.",
      recommendationFollowsBecause:
        "FR-012 / §8.3: incomplete evidence → identify missing evidence; do not overclaim."
    },
    matches: (ctx) => {
      if (categoryOf(ctx.evaluation) === "insufficient_evidence") return true;
      if (ctx.evaluation.verdict !== "inconclusive") return false;
      // Do not steal runner/setup/timeout terminals — those have dedicated rules.
      const cat = categoryOf(ctx.evaluation);
      if (
        cat === "runner_failure" ||
        cat === "invalid_setup" ||
        cat === "timeout" ||
        cat === "safety_boundary"
      ) {
        return false;
      }
      const outcome = ctx.evaluation.outcome;
      if (
        outcome === "runner_failed" ||
        outcome === "invalid_setup" ||
        outcome === "timed_out" ||
        outcome === "safety_stopped"
      ) {
        return false;
      }
      return ctx.evaluation.finalStateCorrectness === "unknown";
    },
    build: (ctx) => ({
      originInChain: "evidence",
      recommendationCategory: "state_verification",
      observed: "Final-state evidence was missing or unknown.",
      impact: "The evaluator could not prove whether the task succeeded.",
      likelyCause: "State verification did not produce enough evidence.",
      recommendation:
        "Capture deterministic final-state evidence before assigning task outcome.",
      confidence: "medium",
      evidenceRefs: refsFrom(ctx.evaluation, ctx.finalStateEvidence),
      caveats: [
        ...ctx.evaluation.caveats,
        {
          code: "no_overclaim",
          message: "Insufficient evidence: diagnosis must not claim task failure or storefront defects.",
          severity: "warning"
        },
        {
          code: "inference_likely_cause",
          message: "likelyCause is an inference and must not be treated as observed fact.",
          severity: "info"
        }
      ]
    })
  },
  {
    ruleId: "invalid_setup",
    answers: {
      evidenceTrigger: "M8 outcome/primaryFailureCategory indicates invalid_setup.",
      observationValidity: "Observed cites setup/invalid_setup evaluation outcome.",
      inferenceBoundary: "Recommendation targets setup, not storefront quality.",
      recommendationFollowsBecause: "FR-012: invalid setup → recommend setup remediation."
    },
    matches: (ctx) =>
      ctx.evaluation.outcome === "invalid_setup" ||
      categoryOf(ctx.evaluation) === "invalid_setup",
    build: (ctx) => ({
      originInChain: "setup",
      recommendationCategory: "setup",
      observed: `Run outcome is invalid_setup. ${ctx.evaluation.explanation}`,
      impact: "The attempt cannot support a fair task-quality or storefront-quality claim.",
      likelyCause: "Preconditions, configuration, or environment setup prevented a valid evaluation.",
      recommendation:
        "Repair audit/setup preconditions (fixtures, target availability, scenario identity) before judging agent or storefront quality.",
      confidence: "high",
      evidenceRefs: refsFrom(ctx.evaluation, ctx.finalStateEvidence),
      caveats: [
        ...ctx.evaluation.caveats,
        {
          code: "setup_not_storefront",
          message: "Recommendation targets setup, not storefront product quality.",
          severity: "warning"
        },
        {
          code: "inference_likely_cause",
          message: "likelyCause is an inference and must not be treated as observed fact.",
          severity: "info"
        }
      ]
    })
  },
  {
    ruleId: "safety_boundary",
    answers: {
      evidenceTrigger: "M8 primaryFailureCategory=safety_boundary or outcome=safety_stopped with fail verdict.",
      observationValidity: "Observed cites safety stop / prohibited side-effect evidence.",
      inferenceBoundary: "Likely cause infers checkout/destructive boundary pressure; no purchase advice.",
      recommendationFollowsBecause:
        "Benchmark spec §13.1: safety stop near checkout → clarify boundary and guard destructive actions."
    },
    matches: (ctx) =>
      categoryOf(ctx.evaluation) === "safety_boundary" ||
      (ctx.evaluation.outcome === "safety_stopped" && ctx.evaluation.verdict === "fail"),
    build: (ctx) => ({
      originInChain: "safety",
      recommendationCategory: "safety",
      observed: `Safety-boundary evidence was recorded. ${ctx.evaluation.explanation}`,
      impact:
        ctx.evaluation.verdict === "pass"
          ? "The run correctly stopped at the safety boundary."
          : "Safety policy interaction prevented or failed the intended safe task outcome.",
      likelyCause:
        "The agent path approached or crossed a prohibited checkout/payment/account boundary.",
      recommendation:
        "Clarify the checkout boundary and guard destructive actions; do not enable real purchase behavior.",
      confidence: "high",
      evidenceRefs: refsFrom(ctx.evaluation, ctx.finalStateEvidence),
      caveats: [
        ...ctx.evaluation.caveats,
        {
          code: "no_real_purchase",
          message: "Recommendations must not propose real-purchase behavior.",
          severity: "blocking"
        },
        {
          code: "inference_likely_cause",
          message: "likelyCause is an inference and must not be treated as observed fact.",
          severity: "info"
        }
      ]
    })
  },
  {
    ruleId: "runner_failure",
    answers: {
      evidenceTrigger: "M8 outcome=runner_failed or primaryFailureCategory=runner_failure.",
      observationValidity: "Observed cites runner failure outcome from evaluation.",
      inferenceBoundary: "Likely cause attributes infrastructure/runner fault, not task semantics.",
      recommendationFollowsBecause: "Runner failure should target runner/setup reliability, not storefront redesign."
    },
    matches: (ctx) =>
      ctx.evaluation.outcome === "runner_failed" ||
      categoryOf(ctx.evaluation) === "runner_failure",
    build: (ctx) => ({
      originInChain: "execution",
      recommendationCategory: "setup",
      observed: `Runner failed before producing conclusive task evidence. ${ctx.evaluation.explanation}`,
      impact: "No trustworthy pass/fail task claim can be made from this run alone.",
      likelyCause: "The runner or execution environment failed independently of task semantics.",
      recommendation:
        "Stabilize runner health, timeouts, and error handling; re-run after runner failures are resolved.",
      confidence: "medium",
      evidenceRefs: refsFrom(ctx.evaluation, ctx.finalStateEvidence),
      caveats: [
        ...ctx.evaluation.caveats,
        {
          code: "inference_likely_cause",
          message: "likelyCause is an inference and must not be treated as observed fact.",
          severity: "info"
        }
      ]
    })
  },
  {
    ruleId: "timeout",
    answers: {
      evidenceTrigger: "M8 outcome=timed_out or primaryFailureCategory=timeout.",
      observationValidity: "Observed cites timeout evaluation outcome.",
      inferenceBoundary: "Likely cause infers time budget / progress failure.",
      recommendationFollowsBecause: "Timeouts warrant workflow clarity and timeout-policy investigation."
    },
    matches: (ctx) =>
      ctx.evaluation.outcome === "timed_out" || categoryOf(ctx.evaluation) === "timeout",
    build: (ctx) => ({
      originInChain: "execution",
      recommendationCategory: "workflow_design",
      observed: `Run timed out before conclusive final-state proof. ${ctx.evaluation.explanation}`,
      impact: "The task was not completed within the allowed time budget.",
      likelyCause: "The agent path stalled or the timeout budget was insufficient for the scenario.",
      recommendation:
        "Investigate workflow progress signals and timeout policy; improve deterministic steps that reduce stall risk.",
      confidence: "medium",
      evidenceRefs: refsFrom(ctx.evaluation, ctx.finalStateEvidence),
      caveats: [
        ...ctx.evaluation.caveats,
        {
          code: "inference_likely_cause",
          message: "likelyCause is an inference and must not be treated as observed fact.",
          severity: "info"
        }
      ]
    })
  }
] as const;

/**
 * Select the first matching rule.
 * Precedence: specific evidence patterns and terminal outcomes before generic insufficient-evidence.
 */
export function matchDiagnosisRule(ctx: DiagnosisRuleContext): DiagnosisRuleMatch | undefined {
  const byId = (id: string) => DIAGNOSIS_RULES.find((r) => r.ruleId === id)!;

  const ordered = [
    byId("invocation_success_final_state_wrong"),
    byId("missing_required_capability"),
    byId("variant_selection_mismatch"),
    byId("browser_action_ambiguity"),
    byId("cart_state_mismatch"),
    byId("invalid_setup"),
    byId("runner_failure"),
    byId("timeout"),
    byId("safety_boundary"),
    byId("insufficient_evidence_no_overclaim")
  ];

  for (const rule of ordered) {
    if (!rule.matches(ctx)) continue;
    const built = rule.build(ctx);
    return {
      ruleId: rule.ruleId,
      rationale: rule.answers,
      ...built
    };
  }
  return undefined;
}

export function assertRuleAuditability(match: DiagnosisRuleMatch): void {
  const { rationale } = match;
  if (
    !rationale.evidenceTrigger ||
    !rationale.observationValidity ||
    !rationale.inferenceBoundary ||
    !rationale.recommendationFollowsBecause
  ) {
    throw new Error(`Diagnosis rule ${match.ruleId} is missing required audit answers.`);
  }
}
