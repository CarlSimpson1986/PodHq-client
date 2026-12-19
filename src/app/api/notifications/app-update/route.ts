import { NextResponse, type NextRequest } from "next/server";
import { sendQueuedUpdateNotices } from "@/lib/app-update/send-notices";

/**
 * Vercel Cron, every 5 minutes (2026-12-19). Sends an update announcement
 * once staff press Send in podHQ Admin; does nothing otherwise. Same
 * CRON_SECRET shape as the other notification crons.
 */
export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    console.error("[app-update] CRON_SECRET is not configured");
    return NextResponse.json({ status: "error", message: "Not configured." }, { status: 500 });
  }
  if (request.headers.get("authorization") !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ status: "error", message: "Unauthorized." }, { status: 401 });
  }

  try {
    const result = await sendQueuedUpdateNotices();
    return NextResponse.json({ status: "ok", ...result });
  } catch (error) {
    console.error("[app-update] send run failed", { error: (error as Error).message });
    return NextResponse.json({ status: "error", message: "Send run failed." }, { status: 500 });
  }
}
