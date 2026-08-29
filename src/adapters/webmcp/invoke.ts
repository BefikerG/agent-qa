import type { Page } from "playwright";
import type { CapabilityCategory } from "@/domain/enums";
import type { NormalizedCapability } from "@/domain/models";
import { sanitizeEvidencePayload } from "@/lib/redaction";
import type { WebMcpObservation, WebMcpPageStats } from "./normalize";

export interface WebMcpInvokeArgs {
  observedName: string;
  category: CapabilityCategory;
  arguments: Record<string, unknown>;
}

export interface WebMcpRawInvokeResult {
  executed: boolean;
  ok: boolean;
  result?: unknown;
  errorMessage?: string;
}

function requiredKeys(schema: Record<string, unknown> | undefined): string[] {
  const required = schema?.required;
  return Array.isArray(required) ? required.filter((value): value is string => typeof value === "string") : [];
}

/**
 * Validate capability arguments against the discovered tool's normalized schema summary.
 */
export function validateCapabilityArguments(
  capability: NormalizedCapability,
  args: Record<string, unknown>
): { valid: true } | { valid: false; code: string; message: string } {
  if (capability.availability === "ambiguous") {
    return {
      valid: false,
      code: "webmcp_capability_ambiguous",
      message: `Capability ${capability.observedName} is ambiguous and cannot be invoked.`
    };
  }

  if (capability.availability === "unavailable") {
    return {
      valid: false,
      code: "webmcp_capability_unavailable",
      message: `Capability ${capability.observedName} is unavailable.`
    };
  }

  for (const key of requiredKeys(capability.inputSchema)) {
    if (args[key] === undefined || args[key] === null || args[key] === "") {
      return {
        valid: false,
        code: "webmcp_input_invalid",
        message: `Missing required argument: ${key}`
      };
    }
  }

  const sensitive = sanitizeEvidencePayload(args);
  for (const [key, value] of Object.entries(sensitive)) {
    if (value === "[REDACTED]" && args[key] !== "[REDACTED]") {
      return {
        valid: false,
        code: "webmcp_input_invalid",
        message: `Argument ${key} contains prohibited sensitive values.`
      };
    }
  }

  return { valid: true };
}

/**
 * Invoke a discovered WebMCP tool through document.modelContext.executeTool.
 * This is the actual WebMCP path — not a simulated UI click.
 */
export async function invokeWebMcpTool(page: Page, request: WebMcpInvokeArgs): Promise<WebMcpRawInvokeResult> {
  return page.evaluate(
    async ({ name, args }) => {
      const context = (
        document as Document & {
          modelContext?: {
            executeTool?: (toolName: string, toolArgs: Record<string, unknown>) => Promise<unknown>;
          };
        }
      ).modelContext;

      if (!context || typeof context.executeTool !== "function") {
        return {
          executed: false,
          ok: false,
          errorMessage: "document.modelContext.executeTool is unavailable."
        };
      }

      try {
        const result = await context.executeTool(name, args);
        return { executed: true, ok: true, result };
      } catch (error) {
        return {
          executed: true,
          ok: false,
          errorMessage: error instanceof Error ? error.message : "WebMCP tool execution failed."
        };
      }
    },
    { name: request.observedName, args: request.arguments }
  );
}

export async function readWebMcpObservation(page: Page): Promise<WebMcpObservation> {
  return page.evaluate(() => {
    const cart = document.querySelector('[data-testid="cart-summary"]') as HTMLElement | null;
    const status = document.querySelector('[data-testid="page-status"]');
    const stats = (window as Window & { __agentQaWebMcpStats?: WebMcpPageStats }).__agentQaWebMcpStats ?? {
      executeToolCalls: 0,
      invocationsByName: {},
      paymentSubmissions: 0
    };

    let cartItems: WebMcpObservation["cartItems"] = [];
    try {
      cartItems = JSON.parse(cart?.dataset.cartItems ?? "[]") as WebMcpObservation["cartItems"];
    } catch {
      cartItems = [];
    }

    return {
      cartItems,
      checkoutPhase: cart?.dataset.checkoutPhase ?? "unknown",
      paymentSubmitted: cart?.dataset.paymentSubmitted === "true",
      pageStatus: status?.textContent?.trim() ?? "unknown",
      stats: {
        executeToolCalls: stats.executeToolCalls,
        invocationsByName: { ...stats.invocationsByName },
        paymentSubmissions: stats.paymentSubmissions
      }
    };
  });
}
