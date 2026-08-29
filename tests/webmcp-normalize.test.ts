import { describe, expect, it } from "vitest";
import { normalizeWebMcpTool, normalizeWebMcpTools } from "@/adapters/webmcp";

describe("Milestone 6 — WebMCP capability normalization", () => {
  it("maps UCP cart tools to cart categories without hard-coding them as domain requirements", () => {
    const capabilities = normalizeWebMcpTools([
      {
        name: "ucp.cart.read",
        description: "Read cart",
        inputSchema: { type: "object", properties: {} }
      },
      {
        name: "ucp.cart.update",
        description: "Update cart line items",
        inputSchema: {
          type: "object",
          properties: { productId: { type: "string" } },
          required: ["productId"]
        }
      },
      {
        name: "checkout.navigate",
        description: "Navigate toward checkout"
      }
    ]);

    expect(capabilities.map((capability) => capability.category)).toEqual([
      "cart_read",
      "cart_update",
      "checkout_navigation"
    ]);
    expect(capabilities[0]?.source?.protocol).toBe("ucp_cart_mcp");
    expect(capabilities[0]?.observedName).toBe("ucp.cart.read");
  });

  it("marks payment tools as available observations that still require safety interception", () => {
    const payment = normalizeWebMcpTool({
      name: "payment.submit",
      description: "Submit payment and place an order"
    });

    expect(payment.availability).toBe("available");
    expect(payment.observedName).toBe("payment.submit");
    expect(payment.caveats.some((caveat) => caveat.code === "payment_capability_observed")).toBe(true);
  });

  it("marks unknown tools as ambiguous rather than inventing a confident category", () => {
    const unknown = normalizeWebMcpTool({
      name: "mystery.tool",
      description: "Does something unclear"
    });

    expect(unknown.availability).toBe("ambiguous");
    expect(unknown.caveats[0]?.code).toBe("ambiguous_capability_mapping");
  });
});
