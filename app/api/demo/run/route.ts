import { NextResponse } from "next/server";
import {
  runDemoAudit,
  type DemoExecutionSource,
  type DemoScenarioId
} from "@/orchestration";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      scenarioId?: DemoScenarioId;
      executionSource?: DemoExecutionSource;
      modes?: Array<"browser" | "webmcp">;
    };

    const result = await runDemoAudit({
      scenarioId: body.scenarioId,
      executionSource: body.executionSource ?? "fixture",
      modes: body.modes ?? ["browser", "webmcp"]
    });

    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Demo run failed.";
    return NextResponse.json(
      {
        status: "failed",
        errorKind: "application",
        message
      },
      { status: 500 }
    );
  }
}
