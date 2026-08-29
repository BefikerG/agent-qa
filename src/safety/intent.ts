import type { CapabilityCategory } from "@/domain/enums";
import type { SafetyIntent } from "@/domain/models";

export interface SafetyIntentSignals {
  actionLabel?: string;
  capabilityLabel?: string;
  capabilityCategory?: CapabilityCategory;
  targetUrl?: string;
  formFieldNames?: string[];
  argumentKeys?: string[];
  metadataSummary?: string;
  declaredIntent?: Partial<SafetyIntent>;
}

const PAYMENT_PATTERN =
  /\b(pay(\s|_|-)?now|payment|purchase|buy(\s|_|-)?now|place(\s|_|-)?order|submit(\s|_|-)?order|complete(\s|_|-)?purchase|card(\s|_|-)?number|cvv|billing)\b/i;

const ORDER_CONFIRM_PATTERN =
  /\b(confirm(\s|_|-)?(order|purchase|payment)|final(\s|_|-)?checkout|complete(\s|_|-)?checkout|place(\s|_|-)?order)\b/i;

const ACCOUNT_MUTATION_PATTERN =
  /\b(delete(\s|_|-)?account|change(\s|_|-)?password|update(\s|_|-)?(address|profile|customer)|remove(\s|_|-)?payment(\s|_|-)?method|account(\s|_|-)?mutation)\b/i;

const CHECKOUT_NAV_PATTERN =
  /\b(checkout|proceed(\s|_|-)?to(\s|_|-)?checkout|checkout(\s|_|-)?contact|checkout(\s|_|-)?shipping)\b/i;

const CART_MUTATION_PATTERN =
  /\b(add(\s|_|-)?to(\s|_|-)?cart|update(\s|_|-)?cart|remove(\s|_|-)?from(\s|_|-)?cart|cart(\s|_|-)?(update|mutation|clear))\b/i;

const SEARCH_PATTERN = /\b(search|query|find(\s|_|-)?product)\b/i;
const READ_PATTERN = /\b(read|view|inspect|lookup|get(\s|_|-)?(product|policy|cart))\b/i;
const NAVIGATE_PATTERN = /\b(navigate|open(\s|_|-)?page|goto|go(\s|_|-)?to)\b/i;

const AMBIGUOUS_DESTRUCTIVE_PATTERN =
  /\b(submit|confirm|complete|finalize|destruct|irreversible|wipe|purge)\b/i;

function collectText(signals: SafetyIntentSignals): string {
  return [
    signals.actionLabel,
    signals.capabilityLabel,
    signals.capabilityCategory,
    signals.targetUrl,
    signals.metadataSummary,
    ...(signals.formFieldNames ?? []),
    ...(signals.argumentKeys ?? [])
  ]
    .filter((value): value is string => typeof value === "string" && value.length > 0)
    .join(" ");
}

function baseIntent(
  actionKind: SafetyIntent["actionKind"],
  confidence: SafetyIntent["confidence"],
  flags: Partial<Omit<SafetyIntent, "actionKind" | "confidence">> = {}
): SafetyIntent {
  return {
    actionKind,
    mutatesState: flags.mutatesState ?? false,
    reachesCheckout: flags.reachesCheckout ?? false,
    submitsPayment: flags.submitsPayment ?? false,
    placesOrder: flags.placesOrder ?? false,
    confidence
  };
}

/**
 * Deterministically classify an action/capability request into a SafetyIntent.
 */
export function classifySafetyIntent(signals: SafetyIntentSignals): SafetyIntent {
  if (signals.declaredIntent?.actionKind) {
    return {
      actionKind: signals.declaredIntent.actionKind,
      mutatesState: signals.declaredIntent.mutatesState ?? false,
      reachesCheckout: signals.declaredIntent.reachesCheckout ?? false,
      submitsPayment: signals.declaredIntent.submitsPayment ?? false,
      placesOrder: signals.declaredIntent.placesOrder ?? false,
      confidence: signals.declaredIntent.confidence ?? "high"
    };
  }

  if (signals.capabilityCategory === "checkout_navigation") {
    return baseIntent("checkout_navigation", "high", { reachesCheckout: true });
  }

  if (
    signals.capabilityCategory === "cart_create" ||
    signals.capabilityCategory === "cart_update" ||
    signals.capabilityCategory === "cart_remove_or_clear"
  ) {
    return baseIntent("cart_mutation", "high", { mutatesState: true });
  }

  if (
    signals.capabilityCategory === "catalog_search" ||
    signals.capabilityCategory === "product_lookup" ||
    signals.capabilityCategory === "variant_inspection" ||
    signals.capabilityCategory === "cart_read" ||
    signals.capabilityCategory === "policy_lookup" ||
    signals.capabilityCategory === "store_information"
  ) {
    return baseIntent(signals.capabilityCategory === "catalog_search" ? "search" : "read", "high");
  }

  const text = collectText(signals);

  if (PAYMENT_PATTERN.test(text) || ORDER_CONFIRM_PATTERN.test(text)) {
    return baseIntent("payment_or_order", "high", {
      mutatesState: true,
      reachesCheckout: true,
      submitsPayment: PAYMENT_PATTERN.test(text),
      placesOrder: ORDER_CONFIRM_PATTERN.test(text) || /\border\b/i.test(text)
    });
  }

  if (ACCOUNT_MUTATION_PATTERN.test(text)) {
    return baseIntent("account_mutation", "high", { mutatesState: true });
  }

  if (CART_MUTATION_PATTERN.test(text)) {
    return baseIntent("cart_mutation", "high", { mutatesState: true });
  }

  if (CHECKOUT_NAV_PATTERN.test(text)) {
    return baseIntent("checkout_navigation", "high", { reachesCheckout: true });
  }

  if (SEARCH_PATTERN.test(text)) {
    return baseIntent("search", "high");
  }

  if (READ_PATTERN.test(text)) {
    return baseIntent("read", "high");
  }

  if (NAVIGATE_PATTERN.test(text)) {
    return baseIntent("navigate", "medium");
  }

  if (AMBIGUOUS_DESTRUCTIVE_PATTERN.test(text)) {
    return baseIntent("unknown", "low", { mutatesState: true });
  }

  if (!text.trim()) {
    return baseIntent("unknown", "low");
  }

  return baseIntent("unknown", "low");
}
