import type { DemoProductFixture } from "@/domain/foundation";

export const demoAddToCartFixture: DemoProductFixture = {
  productId: "prod_demo_black_tshirt",
  handle: "black-cotton-tshirt",
  title: "Black Cotton T-Shirt",
  variant: {
    variantId: "var_demo_black_medium",
    color: "Black",
    size: "Medium"
  },
  expectedQuantity: 1
};

export function loadDemoFixture(): DemoProductFixture {
  return demoAddToCartFixture;
}

