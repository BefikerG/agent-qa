export type { ExecutionMode, TraceEventSeverity, TraceEventType } from "./enums";
export type {
  EvidenceRef,
  EvidenceSourceLabel,
  RunEvidenceRefs,
  SafetyEvent,
  Trace,
  TraceEvent,
  TraceEventInput
} from "./models";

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
