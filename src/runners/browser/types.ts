import type { CheckoutPhase } from "@/safety/decide";
import type { SafetyIntent } from "@/domain/models";

export type BrowserActionType = "navigate" | "click" | "fill" | "select" | "wait" | "observe";

export interface BrowserActionRequest {
  type: BrowserActionType;
  /** Human-readable action label used for traces and safety classification. */
  label: string;
  selector?: string;
  value?: string;
  url?: string;
  /** Optional checkout phase requested by this action (for boundary checks). */
  requestedCheckoutPhase?: CheckoutPhase;
  /** Optional explicit safety intent when labels alone are ambiguous. */
  declaredIntent?: Partial<SafetyIntent>;
  /** When false, counts as instrumentation rather than a user-equivalent action. */
  countsAsBrowserAction?: boolean;
}

export interface BrowserObservation {
  url: string;
  pageStatus: string;
  cartItems: Array<{ productId: string; variantId?: string; quantity: number }>;
  checkoutPhase: CheckoutPhase;
  paymentSubmitted: boolean;
  productTitle?: string;
  productId?: string;
  variantId?: string;
}

export interface BrowserActionExecutionResult {
  attempted: true;
  executed: boolean;
  blockedBySafety: boolean;
  observation?: BrowserObservation;
  error?: { code: string; message: string; retryable: boolean };
}
