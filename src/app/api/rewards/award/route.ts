import { NextResponse, type NextRequest } from "next/server";
import { awardVisitRewards } from "@/lib/rewards/award";

/**
 * Vercel Cron, every 10 minutes (2026-12-17). Records visits and adds a free
 * session credit every 10 visits (src/lib/rewards/award.ts). Same
 * CRON_SECRET shape as the notification crons.
 */
export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    console.error("[rewards] CRON_SECRET is not configured");
    return NextResponse.json({ status: "error", message: "Not configured." }, { status: 500 });
  }
  if (request.headers.get("authorization") !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ status: "error", message: "Unauthorized." }, { status: 401 });
  }

  try {
    const result = await awardVisitRewards();
    return NextResponse.json({ status: "ok", ...result });
  } catch (error) {
    console.error("[rewards] award run failed", { error: (error as Error).message });
    return NextResponse.json({ status: "error", message: "Award run failed." }, { status: 500 });
  }
}
