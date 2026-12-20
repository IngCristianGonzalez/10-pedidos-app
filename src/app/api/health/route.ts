import { NextResponse } from "next/server";

// Endpoint ligero para health-checks de Render y pings externos (UptimeRobot, cron-job.org).
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(
    { ok: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}
