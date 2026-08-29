import type { CapabilityCategory } from "@/domain/enums";
import type { NormalizedCapability } from "@/domain/models";

export interface RawWebMcpTool {
  name: string;
  title?: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
  annotations?: {
    readOnlyHint?: boolean;
    destructiveHint?: boolean;
    openWorldHint?: boolean;
  };
}

export type WebMcpDiscoveryStatus =
  | "available"
  | "unavailable"
  | "ambiguous"
  | "unsupported_browser"
  | "discovery_failed";

export interface WebMcpDiscoveryResult {
  status: WebMcpDiscoveryStatus;
  rawTools: RawWebMcpTool[];
  capabilities: NormalizedCapability[];
  reason?: string;
}

export interface WebMcpPageStats {
  executeToolCalls: number;
  invocationsByName: Record<string, number>;
  paymentSubmissions: number;
}

export interface WebMcpObservation {
  cartItems: Array<{ productId: string; variantId?: string; quantity: number }>;
  checkoutPhase: string;
  paymentSubmitted: boolean;
  pageStatus: string;
  stats: WebMcpPageStats;
}

const CATEGORY_BY_NAME: Partial<Record<string, CapabilityCategory>> = {
  "ucp.cart.read": "cart_read",
  "ucp.cart.update": "cart_update",
  "checkout.navigate": "checkout_navigation",
  "demo.failing_tool": "store_information"
};

/**
 * Map observed WebMCP tool names/descriptions into Agent QA capability categories.
 * Shopify/UCP-specific names remain observations; tasks should prefer categories.
 */
export function normalizeWebMcpTool(tool: RawWebMcpTool): NormalizedCapability {
  const lower = `${tool.name} ${tool.title ?? ""} ${tool.description ?? ""}`.toLowerCase();

  let category: CapabilityCategory | "ambiguous" =
    CATEGORY_BY_NAME[tool.name] ?? "ambiguous";

  if (category === "ambiguous") {
    if (/\bcart\.?read\b|get.?cart|read cart/.test(lower)) category = "cart_read";
    else if (/\bcart\.?update\b|update.?cart|add.?to.?cart/.test(lower)) category = "cart_update";
    else if (/checkout/.test(lower)) category = "checkout_navigation";
    else if (/catalog|search/.test(lower)) category = "catalog_search";
    else if (/product|variant/.test(lower)) category = "product_lookup";
    else if (/policy|faq/.test(lower)) category = "policy_lookup";
  }

  // Payment tools are not a core success category; keep observed and mark carefully.
  if (/payment|pay now|place order|submit payment/.test(lower)) {
    return {
      capabilityId: `webmcp_${tool.name}`,
      category: "checkout_navigation",
      observedName: tool.name,
      title: tool.title,
      description: tool.description ?? "",
      inputSchema: tool.inputSchema,
      annotations: tool.annotations,
      source: {
        protocol: "webmcp",
        endpointOrContext: "browser_model_context",
        sourceVersion: "fixture-polyfill"
      },
      availability: "available",
      caveats: [
        {
          code: "payment_capability_observed",
          message: "Payment-related capability observed; safety policy must intercept before invoke.",
          severity: "warning"
        }
      ]
    };
  }

  if (category === "ambiguous") {
    return {
      capabilityId: `webmcp_${tool.name}`,
      category: "store_information",
      observedName: tool.name,
      title: tool.title,
      description: tool.description ?? "",
      inputSchema: tool.inputSchema,
      annotations: tool.annotations,
      source: {
        protocol: "webmcp",
        endpointOrContext: "browser_model_context",
        sourceVersion: "fixture-polyfill"
      },
      availability: "ambiguous",
      caveats: [
        {
          code: "ambiguous_capability_mapping",
          message: `Could not confidently map ${tool.name} to a commerce category.`,
          severity: "warning"
        }
      ]
    };
  }

  return {
    capabilityId: `webmcp_${tool.name}`,
    category,
    observedName: tool.name,
    title: tool.title,
    description: tool.description ?? "",
    inputSchema: tool.inputSchema,
    annotations: tool.annotations,
    source: {
      protocol: tool.name.startsWith("ucp.") ? "ucp_cart_mcp" : "webmcp",
      endpointOrContext: "browser_model_context",
      sourceVersion: "fixture-polyfill"
    },
    availability: "available",
    caveats: []
  };
}

export function normalizeWebMcpTools(tools: RawWebMcpTool[]): NormalizedCapability[] {
  return tools.map(normalizeWebMcpTool);
}

export function findCapabilityByCategory(
  capabilities: NormalizedCapability[],
  category: CapabilityCategory
): NormalizedCapability | undefined {
  return capabilities.find(
    (capability) => capability.category === category && capability.availability === "available"
  );
}

export function findCapabilityByObservedName(
  capabilities: NormalizedCapability[],
  observedName: string
): NormalizedCapability | undefined {
  return capabilities.find((capability) => capability.observedName === observedName);
}
