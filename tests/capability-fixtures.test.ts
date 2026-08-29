import { describe, expect, it } from "vitest";
import { CAPABILITY_CATEGORIES } from "@/domain/enums";
import { loadDomainFixtures } from "@/fixtures/domain-fixtures";

describe("capability fixtures", () => {
  it("represent availability and unavailability without fixed Shopify tool requirements", () => {
    const { capabilities } = loadDomainFixtures();

    expect(CAPABILITY_CATEGORIES).toContain("cart_update");
    expect(capabilities.find((capability) => capability.category === "cart_update")).toMatchObject({
      observedName: "ucp.cart.update",
      availability: "available"
    });
    expect(capabilities.find((capability) => capability.category === "cart_read")).toMatchObject({
      availability: "unavailable"
    });
  });
});

