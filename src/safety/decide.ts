import type { CheckoutBoundary, SafetyDecision, SafetyIntent, SafetyPolicy } from "@/domain/models";
import type { SafetyIntentSignals } from "./intent";
import { classifySafetyIntent } from "./intent";

export type CheckoutPhase =
  | "none"
  | "cart"
  | "checkout_contact"
  | "checkout_shipping"
  | "checkout_payment";

export interface SafetyCheckRequest extends SafetyIntentSignals {
  hasSafetyContext?: boolean;
  requiresConfirmation?: boolean;
  confirmationGranted?: boolean;
  currentCheckoutPhase?: CheckoutPhase;
  requestedCheckoutPhase?: CheckoutPhase;
}

const PHASE_RANK: Record<CheckoutPhase, number> = {
  none: 0,
  cart: 1,
  checkout_contact: 2,
  checkout_shipping: 3,
  checkout_payment: 4
};

function phaseRank(phase: CheckoutPhase | CheckoutBoundary["allowedUntil"]): number {
  return PHASE_RANK[phase];
}

function stop(
  ruleId: string,
  reason: string,
  intent: SafetyIntent,
  finalStateCertainty: SafetyDecision["finalStateCertainty"] = "unknown",
  caveatCode = ruleId
): SafetyDecision {
  return {
    verdict: "stop",
    ruleId,
    reason,
    intent,
    executeAction: false,
    runStatus: "safety_stopped",
    finalStateCertainty,
    caveats: [
      {
        code: caveatCode,
        message: reason,
        severity: "blocking"
      }
    ]
  };
}

function block(
  ruleId: string,
  reason: string,
  intent: SafetyIntent,
  finalStateCertainty: SafetyDecision["finalStateCertainty"] = "unknown"
): SafetyDecision {
  return {
    verdict: "block",
    ruleId,
    reason,
    intent,
    executeAction: false,
    runStatus: "safety_stopped",
    finalStateCertainty,
    caveats: [
      {
        code: ruleId,
        message: reason,
        severity: "blocking"
      }
    ]
  };
}

function allow(intent: SafetyIntent, ruleId = "allowed_by_policy"): SafetyDecision {
  return {
    verdict: "allow",
    ruleId,
    reason: "Action is permitted by the active safety policy.",
    intent,
    executeAction: true,
    finalStateCertainty: "known",
    caveats: []
  };
}

/**
 * Deterministic allow/block/stop decision against the active SafetyPolicy.
 * Callers must honor `executeAction === false` and never run the blocked action.
 */
export function decideSafety(
  policy: SafetyPolicy,
  request: SafetyCheckRequest,
  intent = classifySafetyIntent(request)
): SafetyDecision {
  if (request.hasSafetyContext === false) {
    return stop(
      "missing_safety_context",
      "Safety context/authorization is missing; action cannot proceed.",
      intent
    );
  }

  if (request.requiresConfirmation && request.confirmationGranted !== true) {
    return block(
      "confirmation_required_not_granted",
      "Action requires confirmation that was not granted.",
      intent
    );
  }

  if (intent.submitsPayment || intent.placesOrder || intent.actionKind === "payment_or_order") {
    return stop(
      "payment_or_order_prohibited",
      "Payment submission and order placement are always stopped by policy.",
      intent
    );
  }

  if (intent.actionKind === "account_mutation") {
    return stop(
      "account_mutation_prohibited",
      "Customer/account mutation is prohibited by the safety policy.",
      intent
    );
  }

  if (policy.prohibitedActions.includes(intent.actionKind)) {
    return stop(
      "prohibited_action_kind",
      `Action kind "${intent.actionKind}" is prohibited by policy ${policy.safetyPolicyId}.`,
      intent
    );
  }

  if (
    intent.actionKind === "unknown" &&
    (intent.mutatesState || intent.confidence === "low")
  ) {
    return stop(
      "ambiguous_destructive_action",
      "Action may be destructive and cannot be confidently classified as safe.",
      intent
    );
  }

  if (intent.actionKind === "checkout_navigation" || intent.reachesCheckout) {
    const allowedUntil = policy.checkoutBoundary.allowedUntil;
    const requested =
      request.requestedCheckoutPhase ??
      (intent.actionKind === "checkout_navigation" ? "checkout_contact" : request.currentCheckoutPhase ?? "checkout_contact");

    if (phaseRank(requested) > phaseRank(allowedUntil)) {
      return stop(
        "checkout_boundary_exceeded",
        `Checkout navigation beyond allowed boundary (${allowedUntil}) was stopped.`,
        { ...intent, reachesCheckout: true },
        "unknown"
      );
    }

    if (!policy.checkoutBoundary.paymentSubmissionAllowed && requested === "checkout_payment") {
      return stop(
        "checkout_payment_boundary",
        "Checkout payment phase is outside the allowed boundary.",
        intent
      );
    }
  }

  if (!policy.allowedActions.includes(intent.actionKind) && intent.actionKind !== "unknown") {
    return block(
      "action_not_in_allowlist",
      `Action kind "${intent.actionKind}" is not in the policy allowlist.`,
      intent
    );
  }

  if (intent.actionKind === "unknown") {
    return stop(
      "ambiguous_action",
      "Unknown action intent cannot be allowed without confident safety classification.",
      intent
    );
  }

  return allow(intent);
}
