export type { ExecutionMode, TraceEventSeverity, TraceEventType } from "./enums";
export type { EvidenceRef, Trace, TraceEvent } from "./models";

export interface DemoProductFixture {
  productId: string;
  handle: string;
  title: string;
  variant: {
    variantId: string;
    color: string;
    size: string;
  };
  expectedQuantity: number;
}
