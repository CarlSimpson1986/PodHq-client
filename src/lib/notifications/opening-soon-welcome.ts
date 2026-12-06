import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { isOpeningSoon } from "@/lib/gym";
import { appUrl, notifyFireAndForget } from "./core";
import { openingSoonWelcomeEmail } from "./templates";

/**
 * Thank-you email for a member who has just confirmed their email at a gym
 * that hasn't opened yet. Called from the same first-confirmed-sign-in
 * hooks as the Brevo lead sync (confirm-email, complete-callback). A gym
 * with no Resend account of its own uses the shared fallback account.
 *
 * Sent once: skipped if notification_log already has a "sent" row for this
 * member, so later email-link sign-ins don't resend it, but a failed send
 * is tried again on the next one. Two callbacks at exactly the same moment
 * could both send; a duplicate thank-you is harmless, and this avoids a
 * schema change on the shared database. Never throws.
 */
export async function sendOpeningSoonWelcome(authUserId: string, email: string): Promise<void> {
  try {
    const admin = createAdminClient();
    const { data: member, error } = await admin
      .from("members")
      .select("id, name, gym")
      .eq("auth_user_id", authUserId)
      .maybeSingle();
    if (error || !member || !isOpeningSoon(member.gym)) return;

    const { count, error: logError } = await admin
      .from("notification_log")
      .select("id", { count: "exact", head: true })
      .eq("member_id", member.id)
      .eq("event_type", "opening_soon_welcome")
      .eq("status", "sent");
    if (logError || (count ?? 0) > 0) return;

    const { subject, html } = openingSoonWelcomeEmail({ memberName: member.name, gym: member.gym, appUrl: appUrl() });
    await notifyFireAndForget({ eventType: "opening_soon_welcome", to: email, subject, html, gym: member.gym, memberId: member.id });
  } catch (err) {
    console.error("[opening-soon-welcome] failed", { error: err instanceof Error ? err.message : String(err) });
  }
}
