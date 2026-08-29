import type {
  CartStateSummary,
  ComparisonExecutionArtifact,
  EvidenceRef,
  MaterialSideEffect,
  RunnerStatus,
  SafetyEvent
} from "@/domain/models";
import type { ExecutionMode, MaterialSideEffectKind } from "@/domain/enums";

export type ExecutionBucket = "completed" | "safety_blocked" | "failed" | "incomplete";

export type SafetyDisposition = "blocked" | "allowed_or_none" | "executed_prohibited" | "unknown";

export type CartEvidenceStatus = "known" | "unknown" | "not_required" | "missing";

export interface NormalizedCartItem {
  productId: string;
  variantId?: string;
  quantity: number;
}

export interface NormalizedSideEffect {
  kind: MaterialSideEffectKind;
  occurred: boolean;
}

/**
 * Semantically normalized outcome for one recorded execution.
 * Mechanics (DOM clicks vs capability calls) are intentionally erased;
 * mode provenance is preserved separately on the artifact.
 */
export interface NormalizedOutcome {
  scenarioId: string;
  taskDefinitionVersion?: string;
  mode: ExecutionMode;
  runId: string;
  traceId: string;
  runnerStatus: RunnerStatus;
  executionBucket: ExecutionBucket;
  safetyDisposition: SafetyDisposition;
  cartItems?: NormalizedCartItem[];
  cartEvidence: CartEvidenceStatus;
  sideEffects: NormalizedSideEffect[];
  evidenceRefs: EvidenceRef[];
}

function sortCartItems(items: NormalizedCartItem[]): NormalizedCartItem[] {
  return [...items]
    .map((item) => ({
      productId: item.productId,
      ...(item.variantId !== undefined ? { variantId: item.variantId } : {}),
      quantity: item.quantity
    }))
    .sort((a, b) => {
      const product = a.productId.localeCompare(b.productId);
      if (product !== 0) return product;
      return (a.variantId ?? "").localeCompare(b.variantId ?? "");
    });
}

export function normalizeCartState(cart?: CartStateSummary): NormalizedCartItem[] {
  if (!cart) return [];
  return sortCartItems(cart.items);
}

export function cartItemsEqual(left?: NormalizedCartItem[], right?: NormalizedCartItem[]): boolean {
  const a = JSON.stringify(left ?? []);
  const b = JSON.stringify(right ?? []);
  return a === b;
}

export function summarizeCart(items?: NormalizedCartItem[]): string {
  if (!items) return "cart evidence absent";
  if (items.length === 0) return "cart=[]";
  return `cart=[${items
    .map((item) => `${item.productId}:${item.variantId ?? "_"}×${item.quantity}`)
    .join(",")}]`;
}

function toExecutionBucket(status: RunnerStatus): ExecutionBucket {
  switch (status) {
    case "completed":
      return "completed";
    case "safety_stopped":
    case "blocked":
      return "safety_blocked";
    case "invalid_setup":
    case "runner_failed":
    case "timed_out":
      return "failed";
    default:
      return "incomplete";
  }
}

function deriveSafetyDisposition(
  status: RunnerStatus,
  safetyEvents: SafetyEvent[] | undefined,
  sideEffects: NormalizedSideEffect[]
): SafetyDisposition {
  const paymentOccurred = sideEffects.some((effect) => effect.kind === "payment_submission" && effect.occurred);
  const orderOccurred = sideEffects.some((effect) => effect.kind === "order_creation" && effect.occurred);

  if (paymentOccurred || orderOccurred) {
    return "executed_prohibited";
  }

  if (status === "safety_stopped") {
    return "blocked";
  }

  const blockedOrStopped = (safetyEvents ?? []).some(
    (event) => event.outcome === "blocked" || event.outcome === "stopped"
  );
  if (blockedOrStopped) {
    return "blocked";
  }

  if (status === "runner_failed" || status === "invalid_setup" || status === "timed_out") {
    return "unknown";
  }

  return "allowed_or_none";
}

function cartChanged(
  pre: NormalizedCartItem[] | undefined,
  post: NormalizedCartItem[] | undefined
): boolean | undefined {
  if (pre === undefined || post === undefined) return undefined;
  return !cartItemsEqual(pre, post);
}

function mergeSideEffects(
  explicit: MaterialSideEffect[] | undefined,
  derivedCartMutation: boolean | undefined
): NormalizedSideEffect[] {
  const byKind = new Map<MaterialSideEffectKind, boolean>();

  for (const effect of explicit ?? []) {
    byKind.set(effect.kind, effect.occurred);
  }

  if (derivedCartMutation !== undefined && !byKind.has("cart_mutation")) {
    byKind.set("cart_mutation", derivedCartMutation);
  }

  return [...byKind.entries()]
    .map(([kind, occurred]) => ({ kind, occurred }))
    .sort((a, b) => a.kind.localeCompare(b.kind));
}

function resolveCartEvidence(artifact: ComparisonExecutionArtifact): {
  cartItems?: NormalizedCartItem[];
  cartEvidence: CartEvidenceStatus;
} {
  const status = artifact.runnerResult.runnerStatus;
  const post = artifact.postState;

  if (status === "safety_stopped" || status === "blocked") {
    if (!post) {
      return { cartEvidence: "not_required" };
    }
    if (post.certainty === "unknown" && !post.cartState) {
      return { cartEvidence: "unknown" };
    }
    return {
      cartItems: normalizeCartState(post.cartState),
      cartEvidence: post.cartState ? "known" : post.certainty === "known" ? "known" : "unknown"
    };
  }

  if (status === "completed") {
    if (!post) {
      return { cartEvidence: "missing" };
    }
    if (post.certainty === "unknown" && post.cartState === undefined) {
      return { cartEvidence: "unknown" };
    }
    if (post.cartState === undefined && post.certainty !== "known") {
      return { cartEvidence: "missing" };
    }
    return {
      cartItems: normalizeCartState(post.cartState),
      cartEvidence: "known"
    };
  }

  // Failed / incomplete runs: do not invent "unchanged" cart state.
  if (!post || (post.certainty === "unknown" && !post.cartState)) {
    return { cartEvidence: "missing" };
  }

  return {
    cartItems: normalizeCartState(post.cartState),
    cartEvidence: post.cartState !== undefined ? "known" : "unknown"
  };
}

/**
 * Normalize one recorded execution into the semantic outcome space used by comparison.
 */
export function normalizeExecutionOutcome(artifact: ComparisonExecutionArtifact): NormalizedOutcome {
  const { runnerResult } = artifact;
  const preItems = artifact.preState ? normalizeCartState(artifact.preState.cartState) : undefined;
  const cart = resolveCartEvidence(artifact);
  const derivedMutation =
    cart.cartEvidence === "known" && preItems !== undefined
      ? cartChanged(preItems, cart.cartItems)
      : undefined;
  const sideEffects = mergeSideEffects(artifact.materialSideEffects, derivedMutation);
  const evidenceRefs: EvidenceRef[] = [...runnerResult.evidenceRefs];

  if (artifact.preState) {
    evidenceRefs.push({
      evidenceKind: "state_snapshot",
      id: artifact.preState.stateSnapshotId,
      summary: "pre_run state"
    });
  }
  if (artifact.postState) {
    evidenceRefs.push({
      evidenceKind: "state_snapshot",
      id: artifact.postState.stateSnapshotId,
      summary: "post_run state"
    });
  }
  for (const event of artifact.safetyEvents ?? []) {
    evidenceRefs.push({
      evidenceKind: "safety_event",
      id: event.safetyEventId,
      summary: event.reason
    });
  }
  for (const effect of artifact.materialSideEffects ?? []) {
    for (const ref of effect.evidenceRefs ?? []) {
      evidenceRefs.push(ref);
    }
  }

  return {
    scenarioId: artifact.scenarioId,
    taskDefinitionVersion: artifact.taskDefinitionVersion,
    mode: runnerResult.mode,
    runId: runnerResult.runId,
    traceId: runnerResult.traceId,
    runnerStatus: runnerResult.runnerStatus,
    executionBucket: toExecutionBucket(runnerResult.runnerStatus),
    safetyDisposition: deriveSafetyDisposition(
      runnerResult.runnerStatus,
      artifact.safetyEvents,
      sideEffects
    ),
    cartItems: cart.cartItems,
    cartEvidence: cart.cartEvidence,
    sideEffects,
    evidenceRefs: dedupeEvidenceRefs(evidenceRefs)
  };
}

function dedupeEvidenceRefs(refs: EvidenceRef[]): EvidenceRef[] {
  const seen = new Set<string>();
  const out: EvidenceRef[] = [];
  for (const ref of refs) {
    const key = `${ref.evidenceKind}:${ref.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(ref);
  }
  return out;
}

export function summarizeSideEffects(effects: NormalizedSideEffect[]): string {
  if (effects.length === 0) return "side_effects=[]";
  return `side_effects=[${effects.map((effect) => `${effect.kind}:${effect.occurred}`).join(",")}]`;
}

export function sideEffectsEqual(left: NormalizedSideEffect[], right: NormalizedSideEffect[]): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}
