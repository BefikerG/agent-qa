import type { Page } from "playwright";
import { normalizeWebMcpTools, type RawWebMcpTool, type WebMcpDiscoveryResult } from "./normalize";

/**
 * Discover page-exposed WebMCP tools through document.modelContext.
 * Isolated behind the adapter so draft API churn stays out of core evaluation.
 */
export async function discoverWebMcpCapabilities(page: Page): Promise<WebMcpDiscoveryResult> {
  try {
    const probe = await page.evaluate(() => {
      const context =
        (document as Document & { modelContext?: { getTools?: () => unknown } }).modelContext ??
        (
          navigator as Navigator & {
            modelContext?: { getTools?: () => unknown };
          }
        ).modelContext;

      if (!context || typeof context.getTools !== "function") {
        return { ok: false as const, reason: "unsupported_browser" as const, tools: [] as RawWebMcpTool[] };
      }

      const tools = context.getTools();
      if (!Array.isArray(tools)) {
        return { ok: false as const, reason: "discovery_failed" as const, tools: [] as RawWebMcpTool[] };
      }

      return {
        ok: true as const,
        reason: undefined,
        tools: tools as RawWebMcpTool[]
      };
    });

    if (!probe.ok) {
      return {
        status: probe.reason,
        rawTools: [],
        capabilities: [],
        reason:
          probe.reason === "unsupported_browser"
            ? "Browser/page does not expose document.modelContext.getTools()."
            : "WebMCP discovery failed while reading tools."
      };
    }

    if (probe.tools.length === 0) {
      return {
        status: "unavailable",
        rawTools: [],
        capabilities: [],
        reason: "Page exposes modelContext but no WebMCP tools were registered."
      };
    }

    const capabilities = normalizeWebMcpTools(probe.tools);
    const ambiguousOnly = capabilities.every((capability) => capability.availability === "ambiguous");

    return {
      status: ambiguousOnly ? "ambiguous" : "available",
      rawTools: probe.tools,
      capabilities,
      reason: ambiguousOnly ? "Discovered tools could not be confidently categorized." : undefined
    };
  } catch (error) {
    return {
      status: "discovery_failed",
      rawTools: [],
      capabilities: [],
      reason: error instanceof Error ? error.message : "WebMCP discovery threw an unexpected error."
    };
  }
}
