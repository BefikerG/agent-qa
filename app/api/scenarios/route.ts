import { NextResponse } from "next/server";
import { listDemoScenarios } from "@/orchestration";

export const runtime = "nodejs";

export function GET() {
  return NextResponse.json({
    suiteId: "commerce_core",
    suiteName: "Commerce Core",
    scenarios: listDemoScenarios()
  });
}
