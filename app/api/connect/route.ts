import { NextResponse } from "next/server";
import { getDemoConnectStatus } from "@/orchestration";

export const runtime = "nodejs";

export function GET() {
  return NextResponse.json(getDemoConnectStatus());
}
