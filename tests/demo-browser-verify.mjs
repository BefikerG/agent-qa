/**
 * Milestone 11 browser verification against a running Next.js server.
 * Prerequisites: npm run dev
 * Run: node tests/demo-browser-verify.mjs
 */
import { chromium } from "playwright";

const BASE = process.env.AGENT_QA_DEMO_URL ?? "http://localhost:3000";

async function main() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (err) => errors.push(String(err)));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });

  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Evidence cockpit" }).waitFor();

  const defineBtn = page.getByRole("button", { name: "Continue to Define" });
  if (await defineBtn.isVisible().catch(() => false)) {
    await defineBtn.click();
  } else {
    await page.getByRole("button", { name: "define" }).click();
  }

  await page.getByRole("heading", { name: "Define" }).waitFor();
  await page.getByLabel("Select benchmark scenario").selectOption("add_to_cart_pass");
  await page.getByLabel("Select execution source").selectOption("fixture");
  await page.getByRole("button", { name: "Run Browser + WebMCP" }).click();

  await page.getByTestId("benchmark-outcome").waitFor({ timeout: 60_000 });
  const outcome = (await page.getByTestId("benchmark-outcome").innerText()).trim();
  const equivalence = (await page.getByTestId("equivalence").innerText()).trim();
  const readiness = (await page.getByTestId("readiness-label").innerText()).trim();

  await page.getByTestId("mode-lanes").waitFor();
  const lanes = await page.getByTestId("mode-lanes").innerText();
  if (!lanes.toLowerCase().includes("browser") || !lanes.toLowerCase().includes("webmcp")) {
    throw new Error("Mode lanes missing Browser/WebMCP separation.");
  }

  if (errors.length > 0) {
    throw new Error(`Console/page errors: ${errors.join(" | ")}`);
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        outcome,
        equivalence,
        readiness,
        url: BASE
      },
      null,
      2
    )
  );

  await browser.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
