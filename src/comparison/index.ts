export { COMPARISON_POLICY } from "./policy";
export type { ComparisonPolicy } from "./policy";
export {
  compareExecutions,
  primaryMismatchCategory,
  type ComparisonInput
} from "./compare";
export {
  normalizeExecutionOutcome,
  normalizeCartState,
  cartItemsEqual,
  summarizeCart,
  summarizeSideEffects,
  sideEffectsEqual,
  type NormalizedOutcome,
  type NormalizedCartItem,
  type NormalizedSideEffect
} from "./normalize";
