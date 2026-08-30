import { describe, expect, it } from "vitest";
import { GET as healthGet } from "../app/api/health/route";
import { GET as connectGet } from "../app/api/connect/route";
import { GET as scenariosGet } from "../app/api/scenarios/route";
import { POST as demoRunPost } from "../app/api/demo/run/route";

describe("Milestone 11 — API smoke", () => {
  it("GET /api/health exposes demo phase + connect payload", async () => {
    const res = healthGet();
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(json.phase).toBe("demo");
    expect(json.connect.environmentKind).toBe("reference_benchmark_fixture");
  });

  it("GET /api/connect returns readiness of reference environment", async () => {
    const res = connectGet();
    const json = await res.json();
    expect(json.readyToRun).toBe(true);
    expect(json.sourceLabel).toBe("fixture");
  });

  it("GET /api/scenarios returns Commerce Core options", async () => {
    const res = scenariosGet();
    const json = await res.json();
    expect(json.suiteId).toBe("commerce_core");
    expect(json.scenarios.length).toBeGreaterThan(0);
  });

  it("POST /api/demo/run returns structured M7–M10 results", async () => {
    const res = await demoRunPost(
      new Request("http://localhost/api/demo/run", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          scenarioId: "add_to_cart_pass",
          executionSource: "fixture"
        })
      })
    );
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.benchmark.outcome).toBe("equivalent_success");
    expect(json.lanes.browser.evaluationVerdict).toBe("pass");
    expect(json.lanes.webmcp.evaluationVerdict).toBe("pass");
    expect(json.readiness.labelDisplay).toBeTruthy();
  });

  it("POST /api/demo/run renders inconclusive honestly for divergent fixture", async () => {
    const res = await demoRunPost(
      new Request("http://localhost/api/demo/run", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          scenarioId: "add_to_cart_divergent",
          executionSource: "fixture"
        })
      })
    );
    const json = await res.json();
    expect(json.benchmark.outcome).toBe("inconclusive");
    expect(json.equivalence.status).toBe("not_equivalent");
  });
});
