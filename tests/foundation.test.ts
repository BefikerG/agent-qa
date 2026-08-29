import { describe, expect, it } from "vitest";
import { loadConfig } from "@/config/env";
import { InMemoryTrace } from "@/evidence/trace";
import { loadDemoFixture } from "@/fixtures/commerce-core";
import { sanitizeEvidencePayload } from "@/lib/redaction";

describe("foundation gate", () => {
  it("loads deterministic commerce fixture data", () => {
    const fixture = loadDemoFixture();

    expect(fixture.title).toBe("Black Cotton T-Shirt");
    expect(fixture.variant.color).toBe("Black");
    expect(fixture.variant.size).toBe("Medium");
    expect(fixture.expectedQuantity).toBe(1);
  });

  it("emits ordered sanitized trace evidence", () => {
    const fixture = loadDemoFixture();
    const trace = new InMemoryTrace("trace_foundation", "run_foundation_browser");

    trace.emit({
      auditId: "audit_foundation",
      taskAttemptId: "attempt_foundation",
      runId: "run_foundation_browser",
      executionMode: "browser",
      type: "browser.action",
      summary: "Selected product variant from fixture.",
      evidencePayload: {
        productId: fixture.productId,
        variantId: fixture.variant.variantId,
        authorization: "Bearer should-not-persist",
        nested: {
          sessionToken: "shpat_should_not_persist"
        }
      }
    });

    const artifact = trace.toArtifact();

    expect(artifact.events).toHaveLength(1);
    expect(artifact.events[0]?.order).toBe(1);
    expect(artifact.events[0]?.evidencePayload).toMatchObject({
      productId: "prod_demo_black_tshirt",
      variantId: "var_demo_black_medium",
      authorization: "[REDACTED]",
      nested: {
        sessionToken: "[REDACTED]"
      }
    });
  });

  it("sanitizes token-like text before evidence persistence", () => {
    const sanitized = sanitizeEvidencePayload({
      safe: "cart contains expected item",
      token: "sk-abc123",
      message: "Authorization Bearer abc.def should be hidden"
    });

    expect(sanitized).toEqual({
      safe: "cart contains expected item",
      token: "[REDACTED]",
      message: "Authorization [REDACTED] should be hidden"
    });
  });

  it("loads safe default configuration", () => {
    const config = loadConfig({});

    expect(config.referenceStoreUrl).toBe("https://example.myshopify.com");
    expect(config.runnerTimeoutMs).toBe(60_000);
    expect(config.logLevel).toBe("info");
  });
});

