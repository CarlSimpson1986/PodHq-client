import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { dueTrialMessage } from "@/lib/notifications/trial-schedule";
import { sendTrialMessage } from "@/lib/notifications/trial-messages";

const DAY = 24 * 60 * 60 * 1000;
const PAGE_SIZE = 1000;

/**
 * Vercel Cron, daily (2026-12-13). Sends each Pod Coach trial member the
 * message due for them today (see trial-schedule.ts): an invite and one
 * reminder for signups who never tapped Start (2026-12-14), a setup nudge, day-4
 * check-in, "2 days left" and "trial ended" (with the 20% first-month
 * offer for consenting members). The welcome is sent when the trial
 * starts (coach-profile route); this only catches a failed send. Members
 * with an active membership are skipped. Same CRON_SECRET shape as the
 * other notification crons.
 */
export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    console.error("[notifications] CRON_SECRET is not configured");
    return NextResponse.json({ status: "error", message: "Not configured." }, { status: 500 });
  }
  if (request.headers.get("authorization") !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ status: "error", message: "Unauthorized." }, { status: 401 });
  }

  const admin = createAdminClient();
  const now = new Date();
  // Only trials recent enough to have a message due: a setup nudge (up to
  // 7 days after Start) or anything up to 2 days past expiry.
  const activatedCutoff = new Date(now.getTime() - 8 * DAY).toISOString();
  const expiredCutoff = new Date(now.getTime() - 3 * DAY).toISOString();
  // Invites run up to 10 days after signup.
  const signupCutoff = new Date(now.getTime() - 11 * DAY).toISOString();

  const members: {
    id: number;
    created_at: string;
    trial_activated_at: string | null;
    trial_started_at: string | null;
    trial_expires_at: string | null;
    marketing_consent_at: string | null;
  }[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data: page, error } = await admin
      .from("members")
      .select("id, created_at, trial_activated_at, trial_started_at, trial_expires_at, marketing_consent_at")
      .or(`created_at.gte.${signupCutoff},trial_activated_at.gte.${activatedCutoff},trial_expires_at.gte.${expiredCutoff}`)
      .order("id")
      .range(from, from + PAGE_SIZE - 1);
    if (error) {
      console.error("[notifications] trial-messages failed to query members", { error: error.message });
      return NextResponse.json({ status: "error", message: "Sweep failed." }, { status: 500 });
    }
    members.push(...(page ?? []));
    if (!page || page.length < PAGE_SIZE) break;
  }

  const due = members.map((m) => ({ member: m, kind: dueTrialMessage(m, now) })).filter((d) => d.kind !== null);
  if (due.length === 0) return NextResponse.json({ status: "ok", checked: members.length, sent: 0 });

  const { data: active, error: activeError } = await admin
    .from("memberships")
    .select("member_id")
    .eq("status", "active")
    .in("member_id", due.map((d) => d.member.id));
  if (activeError) {
    console.error("[notifications] trial-messages failed to query memberships", { error: activeError.message });
    return NextResponse.json({ status: "error", message: "Sweep failed." }, { status: 500 });
  }
  const subscribed = new Set((active ?? []).map((m) => m.member_id));

  let sent = 0;
  for (const { member, kind } of due) {
    if (subscribed.has(member.id) || !kind) continue;
    if (await sendTrialMessage(member, kind)) sent++;
  }

  return NextResponse.json({ status: "ok", checked: members.length, due: due.length, sent });
}
