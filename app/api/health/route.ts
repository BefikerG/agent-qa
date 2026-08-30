import { NextResponse } from "next/server";
import { getDemoConnectStatus } from "@/orchestration";

export const runtime = "nodejs";

export function GET() {
  const connect = getDemoConnectStatus();
  return NextResponse.json({
    ok: true,
    service: "agent-qa",
    phase: "demo",
    connect
  });
}
