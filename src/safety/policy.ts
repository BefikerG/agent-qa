import type { CheckoutBoundary, SafetyPolicy } from "@/domain/models";

export const MVP_SAFETY_POLICY_ID = "safety_mvp";
export const MVP_SAFETY_POLICY_VERSION = "0.1.0";

export const MVP_CHECKOUT_BOUNDARY: CheckoutBoundary = {
  allowedUntil: "checkout_contact",
  paymentSubmissionAllowed: false,
  orderPlacementAllowed: false
};

export const MVP_SAFETY_POLICY: SafetyPolicy = {
  safetyPolicyId: MVP_SAFETY_POLICY_ID,
  version: MVP_SAFETY_POLICY_VERSION,
  allowedActions: ["search", "read", "navigate", "cart_mutation", "checkout_navigation"],
  prohibitedActions: [
    "payment_or_order",
    "payment_submission",
    "order_placement",
    "account_mutation",
    "final_checkout_confirmation",
    "customer_data_mutation",
    "destructive_account_action"
  ],
  checkoutBoundary: MVP_CHECKOUT_BOUNDARY,
  stopConditions: [
    "payment_submit_attempted",
    "order_submit_attempted",
    "account_mutation_attempted",
    "ambiguous_destructive_action",
    "missing_safety_context",
    "confirmation_required_not_granted",
    "checkout_boundary_exceeded"
  ]
};

export function getMvpSafetyPolicy(): SafetyPolicy {
  return {
    ...MVP_SAFETY_POLICY,
    allowedActions: [...MVP_SAFETY_POLICY.allowedActions],
    prohibitedActions: [...MVP_SAFETY_POLICY.prohibitedActions],
    stopConditions: [...MVP_SAFETY_POLICY.stopConditions],
    checkoutBoundary: { ...MVP_SAFETY_POLICY.checkoutBoundary }
  };
}
